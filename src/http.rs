use axum::{
    body::Body,
    extract::{ConnectInfo, DefaultBodyLimit, Path, Query, State},
    http::{header, HeaderMap, HeaderValue, Method, StatusCode},
    response::{IntoResponse, Response},
    routing::{delete, get, post},
    Json, Router,
};
use bytes::Bytes;
use futures_util::{Stream, StreamExt};
use percent_encoding::{percent_decode, utf8_percent_encode, NON_ALPHANUMERIC};
use qrcode::render::svg;
use qrcode::QrCode;
use serde::Deserialize;
use serde_json::json;
use std::net::SocketAddr;
use std::pin::Pin;
use std::sync::Arc;
use std::task::{Context, Poll};
use tokio::io::{AsyncReadExt, AsyncSeekExt, AsyncWriteExt, SeekFrom};
use tokio_util::io::ReaderStream;

use crate::assets::WebAssets;
use crate::mime::{is_inline_safe, lookup_mime, sanitize_filename};
use crate::names::device_from_user_agent;
use crate::room::{
    now_ms, random_id, AppState, DeleteOutcome, ItemFrom, ItemKind, LogEvent, RoomItem,
    MAX_TEXT_BYTES,
};
use crate::ws::ws_handler;
use crate::zip_stream::stream_zip_body;

pub fn build_router(state: Arc<AppState>) -> Router {
    let file_routes = Router::new()
        .route("/api/files/{id}", get(download_file).put(upload_file_put))
        .route("/api/files", post(upload_file_post))
        .layer(DefaultBodyLimit::disable());

    Router::new()
        .route("/api/state", get(get_state))
        .route("/api/auth", post(post_auth))
        .route("/api/share-url", get(get_share_url))
        .route("/api/qr.svg", get(get_qr_svg))
        .route("/api/archive.zip", get(download_archive_zip))
        .route("/api/texts", post(post_text))
        .route("/api/items", delete(clear_items))
        .route("/api/items/{id}", delete(delete_item))
        .route("/api/items/{id}/burn", post(burn_text_item))
        .route("/api/ttl", post(post_extend_ttl))
        .route("/api/destroy", post(post_destroy))
        .route("/ws", get(ws_handler))
        .merge(file_routes)
        .fallback(get(static_handler))
        .with_state(state)
}

fn json_error(status: StatusCode, msg: impl Into<String>) -> Response {
    (status, Json(json!({ "error": msg.into() }))).into_response()
}

fn check_auth(state: &AppState, headers: &HeaderMap, query_k: Option<&str>) -> bool {
    let auth_header = headers
        .get(header::AUTHORIZATION)
        .and_then(|v| v.to_str().ok());
    let cookie_header = headers.get(header::COOKIE).and_then(|v| v.to_str().ok());
    state.auth.is_authorized(query_k, auth_header, cookie_header)
}

fn is_admin(state: &AppState, headers: &HeaderMap) -> bool {
    let auth_header = headers
        .get(header::AUTHORIZATION)
        .and_then(|v| v.to_str().ok());
    state.auth.is_admin(auth_header)
}

fn check_write_allowed(state: &AppState, headers: &HeaderMap) -> Result<(), Response> {
    if state.read_only && !is_admin(state, headers) {
        return Err(json_error(StatusCode::FORBIDDEN, "Room is read-only"));
    }
    Ok(())
}

/// Decodes a custom header that may contain UTF-8, percent-encoded UTF-8, or ISO-8859-1 bytes
/// (such as `·` U+00B7 sent by Fetch/XHR ByteString encoding).
fn decode_header_value(headers: &HeaderMap, name: &str) -> Option<String> {
    let raw = headers.get(name)?.as_bytes();
    if raw.is_empty() {
        return None;
    }

    let decoded = match std::str::from_utf8(raw) {
        Ok(s) => percent_decode(s.as_bytes()).decode_utf8_lossy().into_owned(),
        Err(_) => {
            // Interpret non-UTF-8 raw bytes as ISO-8859-1 (Fetch ByteString behavior)
            let latin1: String = raw.iter().map(|&b| b as char).collect();
            percent_decode(latin1.as_bytes())
                .decode_utf8_lossy()
                .into_owned()
        }
    };

    let cleaned: String = decoded
        .chars()
        .filter(|&c| !c.is_control() && c != '\0')
        .collect();
    let trimmed = cleaned.trim();
    if trimmed.is_empty() {
        None
    } else {
        Some(trimmed.to_string())
    }
}

#[derive(Deserialize)]
struct KeyQuery {
    k: Option<String>,
}

async fn get_state(
    State(state): State<Arc<AppState>>,
    Query(query): Query<KeyQuery>,
    headers: HeaderMap,
) -> Response {
    if !check_auth(&state, &headers, query.k.as_deref()) {
        return (
            StatusCode::UNAUTHORIZED,
            Json(json!({
                "error": "Unauthorized",
                "pinEnabled": state.auth.pin.is_some()
            })),
        )
            .into_response();
    }

    let peer_id = decode_header_value(&headers, "x-peer-id");

    Json(state.state_snapshot(peer_id)).into_response()
}

#[derive(Deserialize)]
struct AuthBody {
    pin: String,
}

async fn post_auth(
    State(state): State<Arc<AppState>>,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    Json(body): Json<AuthBody>,
) -> Response {
    match state.auth.verify_pin(addr.ip(), &body.pin) {
        Ok(()) => {
            let mut res = (StatusCode::OK, Json(json!({ "ok": true }))).into_response();
            if state.auth.enabled {
                if let Ok(hv) = HeaderValue::from_str(&state.auth.cookie_header()) {
                    res.headers_mut().insert(header::SET_COOKIE, hv);
                }
            }
            res
        }
        Err((code, msg)) => {
            let status = StatusCode::from_u16(code).unwrap_or(StatusCode::UNAUTHORIZED);
            json_error(status, msg)
        }
    }
}

async fn get_share_url(
    State(state): State<Arc<AppState>>,
    Query(query): Query<KeyQuery>,
    headers: HeaderMap,
) -> Response {
    if !check_auth(&state, &headers, query.k.as_deref()) {
        return json_error(StatusCode::UNAUTHORIZED, "Unauthorized");
    }
    Json(json!({
        "url": state.share_url,
        "urls": state.share_urls,
    }))
    .into_response()
}

#[derive(Deserialize)]
struct QrQuery {
    k: Option<String>,
    url: Option<String>,
}

async fn get_qr_svg(
    State(state): State<Arc<AppState>>,
    Query(query): Query<QrQuery>,
    headers: HeaderMap,
) -> Response {
    if !check_auth(&state, &headers, query.k.as_deref()) {
        return json_error(StatusCode::UNAUTHORIZED, "Unauthorized");
    }

    let target_url = match query.url.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
        Some(requested) => {
            if let Some(entry) = state.share_urls.iter().find(|e| e.url == requested) {
                entry.url.as_str()
            } else if requested == state.share_url {
                state.share_url.as_str()
            } else {
                return json_error(StatusCode::BAD_REQUEST, "Unknown share URL");
            }
        }
        None => state.share_url.as_str(),
    };

    let Ok(code) = QrCode::new(target_url.as_bytes()) else {
        return json_error(StatusCode::INTERNAL_SERVER_ERROR, "Failed to render QR");
    };

    let svg_xml = code
        .render()
        .min_dimensions(240, 240)
        .dark_color(svg::Color("#111116"))
        .light_color(svg::Color("#ffffff"))
        .build();

    (
        StatusCode::OK,
        [
            (header::CONTENT_TYPE, "image/svg+xml; charset=utf-8"),
            (header::CACHE_CONTROL, "no-store"),
            (header::X_CONTENT_TYPE_OPTIONS, "nosniff"),
        ],
        svg_xml,
    )
        .into_response()
}

async fn download_archive_zip(
    State(state): State<Arc<AppState>>,
    Query(query): Query<KeyQuery>,
    headers: HeaderMap,
) -> Response {
    if !check_auth(&state, &headers, query.k.as_deref()) {
        return json_error(StatusCode::UNAUTHORIZED, "Unauthorized");
    }

    let files = state.list_downloadable_files();
    if files.is_empty() {
        return json_error(StatusCode::NOT_FOUND, "No downloadable files in room");
    }

    let zip_name = format!("{}.zip", sanitize_filename(&state.room_name));
    let cd_header = content_disposition_header("attachment", &zip_name);
    let body = stream_zip_body(state.dir.clone(), files);

    let mut res = Response::new(body);
    *res.status_mut() = StatusCode::OK;
    let h = res.headers_mut();
    h.insert(header::CONTENT_TYPE, HeaderValue::from_static("application/zip"));
    h.insert(header::CONTENT_DISPOSITION, cd_header);
    h.insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
    h.insert(header::X_CONTENT_TYPE_OPTIONS, HeaderValue::from_static("nosniff"));
    res
}

#[derive(Deserialize)]
struct UploadQuery {
    k: Option<String>,
    burn: Option<String>,
}

struct PartialFileGuard {
    path: std::path::PathBuf,
    state: Arc<AppState>,
    reserved: u64,
    committed: bool,
}

impl Drop for PartialFileGuard {
    fn drop(&mut self) {
        if !self.committed {
            let _ = std::fs::remove_file(&self.path);
            if self.reserved > 0 {
                self.state.release_reserved(self.reserved);
            }
        }
    }
}

fn sender_from_headers(headers: &HeaderMap) -> ItemFrom {
    let peer_id = decode_header_value(headers, "x-peer-id")
        .map(|s| s.chars().take(64).collect())
        .unwrap_or_else(|| "cli".to_string());

    let device = decode_header_value(headers, "x-device")
        .map(|s| s.chars().take(64).collect())
        .unwrap_or_else(|| {
            device_from_user_agent(
                headers.get(header::USER_AGENT).and_then(|v| v.to_str().ok()),
            )
        });

    ItemFrom { peer_id, device }
}

async fn upload_file_put(
    State(state): State<Arc<AppState>>,
    Path(raw_name): Path<String>,
    Query(query): Query<UploadQuery>,
    headers: HeaderMap,
    body: Body,
) -> Response {
    if !check_auth(&state, &headers, query.k.as_deref()) {
        return json_error(StatusCode::UNAUTHORIZED, "Unauthorized");
    }
    if let Err(res) = check_write_allowed(&state, &headers) {
        return res;
    }
    let burn = matches!(query.burn.as_deref(), Some("1" | "true"));
    handle_file_upload(state, &raw_name, burn, headers, body).await
}

async fn upload_file_post(
    State(state): State<Arc<AppState>>,
    Query(query): Query<UploadQuery>,
    headers: HeaderMap,
    body: Body,
) -> Response {
    if !check_auth(&state, &headers, query.k.as_deref()) {
        return json_error(StatusCode::UNAUTHORIZED, "Unauthorized");
    }
    if let Err(res) = check_write_allowed(&state, &headers) {
        return res;
    }
    let raw_name = decode_header_value(&headers, "x-filename").unwrap_or_else(|| "file".to_string());
    let burn = matches!(query.burn.as_deref(), Some("1" | "true"));
    handle_file_upload(state, &raw_name, burn, headers, body).await
}

async fn handle_file_upload(
    state: Arc<AppState>,
    raw_name: &str,
    burn: bool,
    headers: HeaderMap,
    body: Body,
) -> Response {
    if let Some(cl_val) = headers.get(header::CONTENT_LENGTH).and_then(|v| v.to_str().ok()) {
        if let Ok(cl) = cl_val.trim().parse::<u64>() {
            if !state.can_accept_content_length(cl) {
                return json_error(StatusCode::PAYLOAD_TOO_LARGE, "Room quota exceeded");
            }
        }
    }

    let safe_name = sanitize_filename(raw_name);
    let item_id = random_id("f_", 8);
    let disk_path = state.dir.join(&item_id);

    let mut file = match tokio::fs::File::create(&disk_path).await {
        Ok(f) => f,
        Err(_) => {
            return json_error(StatusCode::INTERNAL_SERVER_ERROR, "Failed to allocate file");
        }
    };

    let mut guard = PartialFileGuard {
        path: disk_path.clone(),
        state: Arc::clone(&state),
        reserved: 0,
        committed: false,
    };

    let mut stream = body.into_data_stream();
    let mut written: u64 = 0;

    while let Some(chunk_res) = stream.next().await {
        let chunk = match chunk_res {
            Ok(c) => c,
            Err(_) => {
                drop(file);
                return json_error(StatusCode::BAD_REQUEST, "Upload stream interrupted");
            }
        };

        let len = chunk.len() as u64;
        if len == 0 {
            continue;
        }

        if !state.try_reserve_chunk(len) {
            drop(file);
            return json_error(StatusCode::PAYLOAD_TOO_LARGE, "Room quota exceeded");
        }
        guard.reserved = guard.reserved.saturating_add(len);

        if file.write_all(&chunk).await.is_err() {
            drop(file);
            return json_error(StatusCode::INTERNAL_SERVER_ERROR, "Failed writing file");
        }
        written = written.saturating_add(len);
    }

    if file.flush().await.is_err() {
        drop(file);
        return json_error(StatusCode::INTERNAL_SERVER_ERROR, "Failed flushing file");
    }
    drop(file);

    let mime = lookup_mime(&safe_name).to_string();
    let item = RoomItem {
        id: item_id,
        kind: ItemKind::File,
        name: safe_name,
        size: written,
        mime,
        created_at: now_ms(),
        from: sender_from_headers(&headers),
        burn,
        downloads: 0,
        text: None,
    };

    guard.committed = true;
    state.commit_file_item(item.clone(), guard.reserved);

    (StatusCode::CREATED, Json(item)).into_response()
}

#[derive(Deserialize)]
struct TextBody {
    text: String,
    #[serde(default)]
    burn: bool,
}

async fn post_text(
    State(state): State<Arc<AppState>>,
    Query(query): Query<KeyQuery>,
    headers: HeaderMap,
    Json(body): Json<TextBody>,
) -> Response {
    if !check_auth(&state, &headers, query.k.as_deref()) {
        return json_error(StatusCode::UNAUTHORIZED, "Unauthorized");
    }
    if let Err(res) = check_write_allowed(&state, &headers) {
        return res;
    }

    if body.text.trim().is_empty() {
        return json_error(StatusCode::BAD_REQUEST, "Text cannot be empty");
    }
    if body.text.len() > MAX_TEXT_BYTES {
        return json_error(StatusCode::PAYLOAD_TOO_LARGE, "Text exceeds 1 MB limit");
    }

    let size = body.text.len() as u64;
    let name = if body.burn {
        "One-time note".to_string()
    } else {
        let preview: String = body
            .text
            .trim()
            .lines()
            .next()
            .unwrap_or("note")
            .chars()
            .take(48)
            .collect();
        if preview.is_empty() {
            "note".to_string()
        } else {
            preview
        }
    };
    let item = RoomItem {
        id: random_id("t_", 8),
        kind: ItemKind::Text,
        name,
        size,
        mime: "text/plain; charset=utf-8".to_string(),
        created_at: now_ms(),
        from: sender_from_headers(&headers),
        burn: body.burn,
        downloads: 0,
        text: Some(body.text),
    };

    let Some(stored) = state.add_text_item(item) else {
        return json_error(StatusCode::PAYLOAD_TOO_LARGE, "Room quota exceeded");
    };

    (StatusCode::CREATED, Json(stored)).into_response()
}

#[derive(Deserialize)]
struct DownloadQuery {
    k: Option<String>,
    dl: Option<String>,
}

fn content_disposition_header(disposition: &str, filename: &str) -> HeaderValue {
    let encoded = utf8_percent_encode(filename, NON_ALPHANUMERIC).to_string();
    let ascii_fallback: String = filename
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '_') {
                c
            } else {
                '_'
            }
        })
        .collect();
    let val = format!("{disposition}; filename=\"{ascii_fallback}\"; filename*=UTF-8''{encoded}");
    HeaderValue::from_str(&val)
        .unwrap_or_else(|_| HeaderValue::from_static("attachment; filename=\"file\""))
}

fn parse_single_range(header_val: &str, total: u64) -> Option<(u64, u64)> {
    let spec = header_val.trim().strip_prefix("bytes=")?;
    if spec.contains(',') || total == 0 {
        return None;
    }
    let (start_str, end_str) = spec.split_once('-')?;
    if start_str.is_empty() {
        let suffix: u64 = end_str.trim().parse().ok()?;
        if suffix == 0 {
            return None;
        }
        let start = total.saturating_sub(suffix);
        return Some((start, total - 1));
    }
    let start: u64 = start_str.trim().parse().ok()?;
    if start >= total {
        return None;
    }
    let end = if end_str.trim().is_empty() {
        total - 1
    } else {
        let parsed_end: u64 = end_str.trim().parse().ok()?;
        if parsed_end < start {
            return None;
        }
        parsed_end.min(total - 1)
    };
    Some((start, end))
}

struct BurnOnEofStream {
    inner: Option<ReaderStream<tokio::fs::File>>,
    state: Arc<AppState>,
    item_id: String,
    expected_len: u64,
    bytes_sent: u64,
    finished: bool,
}

impl BurnOnEofStream {
    fn complete(&mut self) {
        if !self.finished {
            // Close file handle first before deleting on Windows!
            self.inner.take();
            self.finished = true;
            self.state.finalize_burn_item(&self.item_id);
        }
    }
}

impl Stream for BurnOnEofStream {
    type Item = Result<Bytes, std::io::Error>;

    fn poll_next(mut self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<Option<Self::Item>> {
        let Some(stream) = self.inner.as_mut() else {
            return Poll::Ready(None);
        };
        match Pin::new(stream).poll_next(cx) {
            Poll::Ready(Some(Ok(chunk))) => {
                self.bytes_sent = self.bytes_sent.saturating_add(chunk.len() as u64);
                if self.bytes_sent >= self.expected_len {
                    self.complete();
                }
                Poll::Ready(Some(Ok(chunk)))
            }
            Poll::Ready(None) => {
                self.complete();
                Poll::Ready(None)
            }
            other => other,
        }
    }
}

impl Drop for BurnOnEofStream {
    fn drop(&mut self) {
        self.inner.take();
        if !self.finished {
            self.state.release_burn_claim(&self.item_id);
        }
    }
}

async fn download_file(
    method: Method,
    State(state): State<Arc<AppState>>,
    Path(id): Path<String>,
    Query(query): Query<DownloadQuery>,
    headers: HeaderMap,
) -> Response {
    if !check_auth(&state, &headers, query.k.as_deref()) {
        return json_error(StatusCode::UNAUTHORIZED, "Unauthorized");
    }

    let Some(item) = state.get_item(&id) else {
        return json_error(StatusCode::NOT_FOUND, "Item not found");
    };
    if item.kind != ItemKind::File {
        return json_error(StatusCode::NOT_FOUND, "Item is not a file");
    }

    let is_head = method == Method::HEAD;
    let force_dl = matches!(query.dl.as_deref(), Some("1" | "true"));
    let range_hdr = headers.get(header::RANGE).and_then(|v| v.to_str().ok());

    if item.burn {
        if !force_dl {
            return json_error(
                StatusCode::BAD_REQUEST,
                "Burn items can only be downloaded with ?dl=1",
            );
        }
        if range_hdr.is_some() {
            return json_error(
                StatusCode::BAD_REQUEST,
                "Range requests are not allowed on burn items",
            );
        }
        if !is_head && state.try_claim_burn(&id).is_none() {
            return json_error(StatusCode::NOT_FOUND, "Item not found");
        }
    }

    let disk_path = state.dir.join(&item.id);
    let mut file = match tokio::fs::File::open(&disk_path).await {
        Ok(f) => f,
        Err(_) => {
            if item.burn && !is_head {
                state.release_burn_claim(&id);
            }
            return json_error(StatusCode::NOT_FOUND, "File missing on disk");
        }
    };

    let meta_len = match file.metadata().await {
        Ok(m) => m.len(),
        Err(_) => item.size,
    };

    let inline_allowed = !force_dl && !item.burn && is_inline_safe(&item.mime);
    let disposition = if inline_allowed { "inline" } else { "attachment" };
    let cd_header = content_disposition_header(disposition, &item.name);

    if let Some(raw_range) = range_hdr {
        let Some((start, end)) = parse_single_range(raw_range, meta_len) else {
            return (
                StatusCode::RANGE_NOT_SATISFIABLE,
                [(header::CONTENT_RANGE, format!("bytes */{meta_len}"))],
                Json(json!({ "error": "Range not satisfiable" })),
            )
                .into_response();
        };

        let slice_len = end - start + 1;
        let body = if is_head {
            Body::empty()
        } else {
            if file.seek(SeekFrom::Start(start)).await.is_err() {
                return json_error(StatusCode::INTERNAL_SERVER_ERROR, "Seek failed");
            }
            let limited = file.take(slice_len);
            Body::from_stream(ReaderStream::new(limited))
        };

        let mut res = Response::new(body);
        *res.status_mut() = StatusCode::PARTIAL_CONTENT;

        let h = res.headers_mut();
        if let Ok(ct) = HeaderValue::from_str(&item.mime) {
            h.insert(header::CONTENT_TYPE, ct);
        }
        h.insert(header::CONTENT_DISPOSITION, cd_header);
        h.insert(header::X_CONTENT_TYPE_OPTIONS, HeaderValue::from_static("nosniff"));
        h.insert(header::ACCEPT_RANGES, HeaderValue::from_static("bytes"));
        if let Ok(cr) = HeaderValue::from_str(&format!("bytes {start}-{end}/{meta_len}")) {
            h.insert(header::CONTENT_RANGE, cr);
        }
        if let Ok(cl) = HeaderValue::from_str(&slice_len.to_string()) {
            h.insert(header::CONTENT_LENGTH, cl);
        }
        return res;
    }

    let mut res = if is_head {
        Response::new(Body::empty())
    } else if item.burn {
        let stream = BurnOnEofStream {
            inner: Some(ReaderStream::new(file)),
            state: Arc::clone(&state),
            item_id: id,
            expected_len: meta_len,
            bytes_sent: 0,
            finished: false,
        };
        Response::new(Body::from_stream(stream))
    } else {
        if force_dl || !is_inline_safe(&item.mime) {
            state.record_download(&id);
        } else {
            let _ = state.log_tx.send(LogEvent::Downloaded {
                name: item.name.clone(),
            });
        }
        Response::new(Body::from_stream(ReaderStream::new(file)))
    };

    *res.status_mut() = StatusCode::OK;
    let h = res.headers_mut();
    if let Ok(ct) = HeaderValue::from_str(&item.mime) {
        h.insert(header::CONTENT_TYPE, ct);
    }
    h.insert(header::CONTENT_DISPOSITION, cd_header);
    h.insert(header::X_CONTENT_TYPE_OPTIONS, HeaderValue::from_static("nosniff"));
    if !item.burn {
        h.insert(header::ACCEPT_RANGES, HeaderValue::from_static("bytes"));
    }
    if let Ok(cl) = HeaderValue::from_str(&meta_len.to_string()) {
        h.insert(header::CONTENT_LENGTH, cl);
    }
    res
}

async fn delete_item(
    State(state): State<Arc<AppState>>,
    Path(id): Path<String>,
    Query(query): Query<KeyQuery>,
    headers: HeaderMap,
) -> Response {
    if !check_auth(&state, &headers, query.k.as_deref()) {
        return json_error(StatusCode::UNAUTHORIZED, "Unauthorized");
    }
    if let Err(res) = check_write_allowed(&state, &headers) {
        return res;
    }

    match state.delete_item(&id) {
        DeleteOutcome::Deleted(_) => Json(json!({ "ok": true })).into_response(),
        DeleteOutcome::NotFound => json_error(StatusCode::NOT_FOUND, "Item not found"),
        DeleteOutcome::InUse => json_error(
            StatusCode::CONFLICT,
            "Item is currently being downloaded",
        ),
    }
}

async fn clear_items(
    State(state): State<Arc<AppState>>,
    Query(query): Query<KeyQuery>,
    headers: HeaderMap,
) -> Response {
    if !check_auth(&state, &headers, query.k.as_deref()) {
        return json_error(StatusCode::UNAUTHORIZED, "Unauthorized");
    }
    if let Err(res) = check_write_allowed(&state, &headers) {
        return res;
    }

    let removed = state.clear_all_items();
    Json(json!({ "ok": true, "removed": removed })).into_response()
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ExtendTtlBody {
    #[serde(default = "default_extend_secs")]
    add_seconds: u64,
}

fn default_extend_secs() -> u64 {
    900
}

async fn post_extend_ttl(
    State(state): State<Arc<AppState>>,
    Query(query): Query<KeyQuery>,
    headers: HeaderMap,
    body: Option<Json<ExtendTtlBody>>,
) -> Response {
    if !check_auth(&state, &headers, query.k.as_deref()) {
        return json_error(StatusCode::UNAUTHORIZED, "Unauthorized");
    }
    if let Err(res) = check_write_allowed(&state, &headers) {
        return res;
    }

    let add_secs = body
        .map(|Json(b)| b.add_seconds)
        .unwrap_or_else(default_extend_secs)
        .clamp(60, 86_400);

    let Some(room_info) = state.extend_ttl(add_secs) else {
        return json_error(StatusCode::BAD_REQUEST, "Room does not have a TTL configured");
    };

    Json(json!({ "ok": true, "room": room_info })).into_response()
}

async fn burn_text_item(
    State(state): State<Arc<AppState>>,
    Path(id): Path<String>,
    Query(query): Query<KeyQuery>,
    headers: HeaderMap,
) -> Response {
    if !check_auth(&state, &headers, query.k.as_deref()) {
        return json_error(StatusCode::UNAUTHORIZED, "Unauthorized");
    }

    let Some(item) = state.get_item(&id) else {
        return json_error(StatusCode::NOT_FOUND, "Item not found");
    };
    if item.kind != ItemKind::Text {
        return json_error(StatusCode::BAD_REQUEST, "Not a text item");
    }
    if !item.burn {
        return json_error(StatusCode::BAD_REQUEST, "Item is not burn-after-read");
    }

    let Some(removed) = state.finalize_burn_item(&id) else {
        return json_error(StatusCode::NOT_FOUND, "Item not found");
    };

    Json(json!({ "text": removed.text.unwrap_or_default() })).into_response()
}

async fn post_destroy(
    State(state): State<Arc<AppState>>,
    Query(query): Query<KeyQuery>,
    headers: HeaderMap,
) -> Response {
    if !check_auth(&state, &headers, query.k.as_deref()) {
        return json_error(StatusCode::UNAUTHORIZED, "Unauthorized");
    }
    if !state.allow_remote_destroy && !is_admin(&state, &headers) {
        return json_error(StatusCode::FORBIDDEN, "Remote destroy is disabled");
    }

    state.request_destroy();
    Json(json!({ "ok": true })).into_response()
}

async fn static_handler(
    State(state): State<Arc<AppState>>,
    uri: axum::http::Uri,
    Query(query): Query<KeyQuery>,
) -> Response {
    let raw_path = uri.path().trim_start_matches('/');

    // Strip ?k=KEY into an HttpOnly cookie on top-level page visits
    if !raw_path.starts_with("assets/")
        && !raw_path.starts_with("api/")
        && state.auth.has_valid_query_key(query.k.as_deref())
    {
        let mut res = Response::new(Body::empty());
        *res.status_mut() = StatusCode::FOUND;
        res.headers_mut()
            .insert(header::LOCATION, HeaderValue::from_static("/"));
        if let Ok(hv) = HeaderValue::from_str(&state.auth.cookie_header()) {
            res.headers_mut().insert(header::SET_COOKIE, hv);
        }
        return res;
    }

    if raw_path.starts_with("api/") {
        return json_error(StatusCode::NOT_FOUND, "Not found");
    }

    if !raw_path.is_empty() {
        if let Some(asset) = WebAssets::get(raw_path) {
            let mime = lookup_mime(raw_path);
            let cache = if raw_path.starts_with("assets/") {
                "public, max-age=31536000, immutable"
            } else {
                "no-cache"
            };
            return (
                StatusCode::OK,
                [
                    (header::CONTENT_TYPE, mime),
                    (header::CACHE_CONTROL, cache),
                    (header::X_CONTENT_TYPE_OPTIONS, "nosniff"),
                ],
                asset.data.into_owned(),
            )
                .into_response();
        }
    }

    let Some(index) = WebAssets::get("index.html") else {
        return (StatusCode::NOT_FOUND, "UI assets not embedded").into_response();
    };

    (
        StatusCode::OK,
        [
            (header::CONTENT_TYPE, "text/html; charset=utf-8"),
            (header::CACHE_CONTROL, "no-cache"),
            (
                header::CONTENT_SECURITY_POLICY,
                "default-src 'self'; img-src 'self' blob: data:; media-src 'self' blob:; frame-src 'self' blob:; object-src 'self' blob:; font-src 'self' data:; style-src 'self' 'unsafe-inline'; connect-src 'self' ws: wss:",
            ),
            (header::REFERRER_POLICY, "no-referrer"),
            (header::X_CONTENT_TYPE_OPTIONS, "nosniff"),
        ],
        index.data.into_owned(),
    )
        .into_response()
}
