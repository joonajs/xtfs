use futures_util::{SinkExt, StreamExt};
use reqwest::{header, redirect::Policy, Client, StatusCode};
use serde_json::{json, Value};
use std::net::{IpAddr, Ipv4Addr};
use std::time::Duration;
use tokio_tungstenite::{connect_async, tungstenite::Message};
use xtfs::auth::AuthManager;
use xtfs::{start_room, RoomConfig};

fn base_http(port: u16) -> String {
    format!("http://127.0.0.1:{port}")
}

#[tokio::test]
async fn auth_key_cookie_and_bearer() {
    let handle = start_room(RoomConfig {
        port: 0,
        host: "127.0.0.1".into(),
        ..Default::default()
    })
    .await
    .expect("start_room");

    let base = base_http(handle.port);
    let no_redirect_client = Client::builder()
        .redirect(Policy::none())
        .cookie_store(true)
        .build()
        .unwrap();

    // 401 without key
    let res = no_redirect_client
        .get(format!("{base}/api/state"))
        .send()
        .await
        .unwrap();
    assert_eq!(res.status(), StatusCode::UNAUTHORIZED);
    let body: Value = res.json().await.unwrap();
    assert_eq!(body["pinEnabled"], json!(false));

    // 200 with ?k=
    let res = no_redirect_client
        .get(format!("{base}/api/state?k={}", handle.key))
        .send()
        .await
        .unwrap();
    assert_eq!(res.status(), StatusCode::OK);

    // 200 with Authorization: Bearer
    let res = no_redirect_client
        .get(format!("{base}/api/state"))
        .bearer_auth(&handle.key)
        .send()
        .await
        .unwrap();
    assert_eq!(res.status(), StatusCode::OK);

    // GET /?k=KEY sets cookie & redirects to /
    let res = no_redirect_client
        .get(format!("{base}/?k={}", handle.key))
        .send()
        .await
        .unwrap();
    assert_eq!(res.status(), StatusCode::FOUND);
    assert_eq!(res.headers().get(header::LOCATION).unwrap(), "/");

    // Cookie unlocks /api/state
    let res = no_redirect_client
        .get(format!("{base}/api/state"))
        .send()
        .await
        .unwrap();
    assert_eq!(res.status(), StatusCode::OK);

    handle.close().await;
}

#[tokio::test]
async fn upload_state_and_download_roundtrip() {
    let handle = start_room(RoomConfig {
        port: 0,
        host: "127.0.0.1".into(),
        no_key: true,
        ..Default::default()
    })
    .await
    .unwrap();

    let client = Client::new();
    let base = base_http(handle.port);
    let payload: Vec<u8> = (0..=255).cycle().take(4096).collect();

    let res = client
        .put(format!("{base}/api/files/hello%20world.bin"))
        .body(payload.clone())
        .send()
        .await
        .unwrap();
    assert_eq!(res.status(), StatusCode::CREATED);
    let item: Value = res.json().await.unwrap();
    let id = item["id"].as_str().unwrap();
    assert_eq!(item["name"], "hello world.bin");
    assert_eq!(item["size"], 4096);

    // Stored on disk by random ID only
    assert!(handle.dir.join(id).exists());
    assert!(!handle.dir.join("hello world.bin").exists());

    let state: Value = client
        .get(format!("{base}/api/state"))
        .send()
        .await
        .unwrap()
        .json()
        .await
        .unwrap();
    assert_eq!(state["items"].as_array().unwrap().len(), 1);
    assert_eq!(state["room"]["usedBytes"], 4096);

    let downloaded = client
        .get(format!("{base}/api/files/{id}"))
        .send()
        .await
        .unwrap()
        .bytes()
        .await
        .unwrap();
    assert_eq!(downloaded.as_ref(), payload.as_slice());

    handle.close().await;
}

#[tokio::test]
async fn filename_traversal_is_sanitized() {
    let handle = start_room(RoomConfig {
        port: 0,
        host: "127.0.0.1".into(),
        no_key: true,
        ..Default::default()
    })
    .await
    .unwrap();

    let client = Client::new();
    let base = base_http(handle.port);

    let res = client
        .post(format!("{base}/api/files"))
        .header("X-Filename", "../../etc/passwd")
        .body("safe contents")
        .send()
        .await
        .unwrap();
    assert_eq!(res.status(), StatusCode::CREATED);
    let item: Value = res.json().await.unwrap();
    let name = item["name"].as_str().unwrap();
    assert!(!name.contains('/'));
    assert!(!name.contains('\\'));
    assert!(!name.contains(".."));

    let id = item["id"].as_str().unwrap();
    assert!(handle.dir.join(id).exists());

    handle.close().await;
}

#[tokio::test]
async fn quota_exceeded_deletes_partial_and_keeps_used_bytes() {
    let handle = start_room(RoomConfig {
        port: 0,
        host: "127.0.0.1".into(),
        no_key: true,
        max_size: 100,
        ..Default::default()
    })
    .await
    .unwrap();

    let client = Client::new();
    let base = base_http(handle.port);

    // 1. Pre-checked via Content-Length
    let res = client
        .put(format!("{base}/api/files/too-big.bin"))
        .body(vec![b'a'; 150])
        .send()
        .await
        .unwrap();
    assert_eq!(res.status(), StatusCode::PAYLOAD_TOO_LARGE);

    // 2. Streaming without Content-Length (chunked)
    let stream = futures_util::stream::iter(vec![
        Ok::<_, std::io::Error>(bytes::Bytes::from(vec![b'x'; 60])),
        Ok::<_, std::io::Error>(bytes::Bytes::from(vec![b'y'; 60])),
    ]);
    let res = client
        .put(format!("{base}/api/files/streamed-big.bin"))
        .body(reqwest::Body::wrap_stream(stream))
        .send()
        .await
        .unwrap();
    assert_eq!(res.status(), StatusCode::PAYLOAD_TOO_LARGE);

    let state: Value = client
        .get(format!("{base}/api/state"))
        .send()
        .await
        .unwrap()
        .json()
        .await
        .unwrap();
    assert_eq!(state["room"]["usedBytes"], 0);
    assert_eq!(state["items"].as_array().unwrap().len(), 0);

    // Confirm no partial f_* files exist in temp dir
    let leftover_files: Vec<_> = std::fs::read_dir(&handle.dir)
        .unwrap()
        .flatten()
        .filter(|e| e.file_name().to_string_lossy().starts_with("f_"))
        .collect();
    assert!(leftover_files.is_empty());

    handle.close().await;
}

#[tokio::test]
async fn html_and_svg_served_as_attachment_with_nosniff() {
    let handle = start_room(RoomConfig {
        port: 0,
        host: "127.0.0.1".into(),
        no_key: true,
        ..Default::default()
    })
    .await
    .unwrap();

    let client = Client::new();
    let base = base_http(handle.port);

    for (name, body) in [
        ("xss.html", "<script>alert(1)</script>"),
        ("pic.svg", "<svg onload='alert(1)'/>"),
    ] {
        let item: Value = client
            .put(format!("{base}/api/files/{name}"))
            .body(body)
            .send()
            .await
            .unwrap()
            .json()
            .await
            .unwrap();
        let id = item["id"].as_str().unwrap();

        let dl = client
            .get(format!("{base}/api/files/{id}"))
            .send()
            .await
            .unwrap();
        assert_eq!(dl.status(), StatusCode::OK);
        let cd = dl
            .headers()
            .get(header::CONTENT_DISPOSITION)
            .unwrap()
            .to_str()
            .unwrap();
        assert!(cd.starts_with("attachment;"), "unexpected CD: {cd}");
        assert_eq!(
            dl.headers().get("x-content-type-options").unwrap(),
            "nosniff"
        );
    }

    handle.close().await;
}

#[tokio::test]
async fn range_request_returns_206_slice() {
    let handle = start_room(RoomConfig {
        port: 0,
        host: "127.0.0.1".into(),
        no_key: true,
        ..Default::default()
    })
    .await
    .unwrap();

    let client = Client::new();
    let base = base_http(handle.port);

    let item: Value = client
        .put(format!("{base}/api/files/video.mp4"))
        .body("0123456789abcdef")
        .send()
        .await
        .unwrap()
        .json()
        .await
        .unwrap();
    let id = item["id"].as_str().unwrap();

    let res = client
        .get(format!("{base}/api/files/{id}"))
        .header(header::RANGE, "bytes=2-5")
        .send()
        .await
        .unwrap();
    assert_eq!(res.status(), StatusCode::PARTIAL_CONTENT);
    assert_eq!(res.headers().get(header::CONTENT_RANGE).unwrap(), "bytes 2-5/16");
    let body = res.bytes().await.unwrap();
    assert_eq!(body.as_ref(), b"2345");

    handle.close().await;
}

#[tokio::test]
async fn burn_item_deleted_after_one_download() {
    let handle = start_room(RoomConfig {
        port: 0,
        host: "127.0.0.1".into(),
        no_key: true,
        ..Default::default()
    })
    .await
    .unwrap();

    let client = Client::new();
    let base = base_http(handle.port);

    let item: Value = client
        .put(format!("{base}/api/files/secret.txt?burn=1"))
        .body("top secret payload")
        .send()
        .await
        .unwrap()
        .json()
        .await
        .unwrap();
    let id = item["id"].as_str().unwrap();
    assert_eq!(item["burn"], json!(true));

    // Inline refused
    let inline_res = client
        .get(format!("{base}/api/files/{id}"))
        .send()
        .await
        .unwrap();
    assert_eq!(inline_res.status(), StatusCode::BAD_REQUEST);

    // Range refused
    let range_res = client
        .get(format!("{base}/api/files/{id}?dl=1"))
        .header(header::RANGE, "bytes=0-3")
        .send()
        .await
        .unwrap();
    assert_eq!(range_res.status(), StatusCode::BAD_REQUEST);

    // First ?dl=1 succeeds
    let first = client
        .get(format!("{base}/api/files/{id}?dl=1"))
        .send()
        .await
        .unwrap();
    assert_eq!(first.status(), StatusCode::OK);
    assert_eq!(first.text().await.unwrap(), "top secret payload");

    // Second ?dl=1 -> 404 and file removed from disk
    let second = client
        .get(format!("{base}/api/files/{id}?dl=1"))
        .send()
        .await
        .unwrap();
    assert_eq!(second.status(), StatusCode::NOT_FOUND);
    assert!(!handle.dir.join(id).exists());

    handle.close().await;
}

#[tokio::test]
async fn text_item_create_and_delete() {
    let handle = start_room(RoomConfig {
        port: 0,
        host: "127.0.0.1".into(),
        no_key: true,
        ..Default::default()
    })
    .await
    .unwrap();

    let client = Client::new();
    let base = base_http(handle.port);

    let res = client
        .post(format!("{base}/api/texts"))
        .json(&json!({ "text": "hello room", "burn": false }))
        .send()
        .await
        .unwrap();
    assert_eq!(res.status(), StatusCode::CREATED);
    let item: Value = res.json().await.unwrap();
    let id = item["id"].as_str().unwrap();
    assert_eq!(item["kind"], "text");
    assert_eq!(item["text"], "hello room");

    let del = client
        .delete(format!("{base}/api/items/{id}"))
        .send()
        .await
        .unwrap();
    assert_eq!(del.status(), StatusCode::OK);

    let state: Value = client
        .get(format!("{base}/api/state"))
        .send()
        .await
        .unwrap()
        .json()
        .await
        .unwrap();
    assert_eq!(state["items"].as_array().unwrap().len(), 0);
    assert_eq!(state["room"]["usedBytes"], 0);

    handle.close().await;
}

#[tokio::test]
async fn websocket_receives_item_add_and_room_closed_and_removes_dir() {
    let handle = start_room(RoomConfig {
        port: 0,
        host: "127.0.0.1".into(),
        ..Default::default()
    })
    .await
    .unwrap();

    let dir = handle.dir.clone();
    let base = base_http(handle.port);
    let ws_url = format!("ws://127.0.0.1:{}/ws?k={}", handle.port, handle.key);

    let (mut ws, _) = connect_async(&ws_url).await.expect("ws connect");
    ws.send(Message::Text(
        json!({ "type": "hello", "peerId": "p1", "device": "Test Runner" })
            .to_string()
            .into(),
    ))
    .await
    .unwrap();

    // Expect peers event
    let first = tokio::time::timeout(Duration::from_secs(3), ws.next())
        .await
        .unwrap()
        .unwrap()
        .unwrap();
    let first_json: Value = serde_json::from_str(first.to_text().unwrap()).unwrap();
    assert_eq!(first_json["type"], "peers");

    // Upload via HTTP
    let client = Client::new();
    let up = client
        .put(format!("{base}/api/files/live.txt?k={}", handle.key))
        .body("live ws test")
        .send()
        .await
        .unwrap();
    assert_eq!(up.status(), StatusCode::CREATED);

    // Expect item:add event
    let second = tokio::time::timeout(Duration::from_secs(3), ws.next())
        .await
        .unwrap()
        .unwrap()
        .unwrap();
    let second_json: Value = serde_json::from_str(second.to_text().unwrap()).unwrap();
    assert_eq!(second_json["type"], "item:add");
    assert_eq!(second_json["item"]["name"], "live.txt");

    // Close room -> WS gets room:closed and temp dir is removed
    let close_task = tokio::spawn(async move { handle.close().await });

    let mut saw_closed = false;
    while let Ok(Some(Ok(msg))) = tokio::time::timeout(Duration::from_secs(3), ws.next()).await {
        if let Message::Text(txt) = msg {
            if let Ok(v) = serde_json::from_str::<Value>(&txt) {
                if v["type"] == "room:closed" {
                    saw_closed = true;
                    break;
                }
            }
        }
    }
    assert!(saw_closed, "expected room:closed event");

    close_task.await.unwrap();
    assert!(!dir.exists(), "temp dir should be deleted on close");
}

#[tokio::test]
async fn pin_auth_success_and_rate_limit_429() {
    let handle = start_room(RoomConfig {
        port: 0,
        host: "127.0.0.1".into(),
        pin: Some("246810".into()),
        ..Default::default()
    })
    .await
    .unwrap();

    let base = base_http(handle.port);
    let client = Client::builder().cookie_store(true).build().unwrap();

    let unauth = client
        .get(format!("{base}/api/state"))
        .send()
        .await
        .unwrap();
    assert_eq!(unauth.status(), StatusCode::UNAUTHORIZED);
    let body: Value = unauth.json().await.unwrap();
    assert_eq!(body["pinEnabled"], json!(true));

    // 5 failed attempts -> 401
    for _ in 0..5 {
        let res = client
            .post(format!("{base}/api/auth"))
            .json(&json!({ "pin": "000000" }))
            .send()
            .await
            .unwrap();
        assert_eq!(res.status(), StatusCode::UNAUTHORIZED);
    }

    // 6th failed attempt -> 429
    let limited = client
        .post(format!("{base}/api/auth"))
        .json(&json!({ "pin": "000000" }))
        .send()
        .await
        .unwrap();
    assert_eq!(limited.status(), StatusCode::TOO_MANY_REQUESTS);

    // Fresh IP in AuthManager is unaffected and accepts valid PIN
    let auth = AuthManager::new(false, Some("246810".into()), 9999);
    let ip_a = IpAddr::V4(Ipv4Addr::new(192, 168, 1, 10));
    let ip_b = IpAddr::V4(Ipv4Addr::new(192, 168, 1, 20));
    for _ in 0..5 {
        assert_eq!(auth.verify_pin(ip_a, "999999").unwrap_err().0, 401);
    }
    assert_eq!(auth.verify_pin(ip_a, "999999").unwrap_err().0, 429);
    assert!(auth.verify_pin(ip_b, "246810").is_ok());

    handle.close().await;

    // Also verify valid PIN over HTTP sets cookie and unlocks /api/state
    let handle2 = start_room(RoomConfig {
        port: 0,
        host: "127.0.0.1".into(),
        pin: Some("135790".into()),
        ..Default::default()
    })
    .await
    .unwrap();
    let base2 = base_http(handle2.port);
    let client2 = Client::builder().cookie_store(true).build().unwrap();

    let ok_res = client2
        .post(format!("{base2}/api/auth"))
        .json(&json!({ "pin": "135790" }))
        .send()
        .await
        .unwrap();
    assert_eq!(ok_res.status(), StatusCode::OK);

    let unlocked = client2
        .get(format!("{base2}/api/state"))
        .send()
        .await
        .unwrap();
    assert_eq!(unlocked.status(), StatusCode::OK);

    handle2.close().await;
}

#[tokio::test]
async fn destroy_endpoint_requires_auth_and_triggers_shutdown() {
    let handle = start_room(RoomConfig {
        port: 0,
        host: "127.0.0.1".into(),
        ..Default::default()
    })
    .await
    .unwrap();

    let base = base_http(handle.port);
    let client = Client::new();

    // Unauthenticated destroy is rejected
    let unauth = client
        .post(format!("{base}/api/destroy"))
        .send()
        .await
        .unwrap();
    assert_eq!(unauth.status(), StatusCode::UNAUTHORIZED);

    // Connect WS to verify room:closed broadcast
    let ws_url = format!("ws://127.0.0.1:{}/ws?k={}", handle.port, handle.key);
    let (mut ws, _) = connect_async(&ws_url).await.unwrap();

    // Authenticated destroy triggers wait_destroyed + room:closed
    let ok = client
        .post(format!("{base}/api/destroy"))
        .bearer_auth(&handle.key)
        .send()
        .await
        .unwrap();
    assert_eq!(ok.status(), StatusCode::OK);

    tokio::time::timeout(Duration::from_secs(2), handle.wait_destroyed())
        .await
        .expect("wait_destroyed should resolve");

    let mut saw_closed = false;
    while let Ok(Some(Ok(msg))) = tokio::time::timeout(Duration::from_secs(2), ws.next()).await {
        if let Message::Text(txt) = msg {
            if let Ok(v) = serde_json::from_str::<Value>(&txt) {
                if v["type"] == "room:closed" {
                    saw_closed = true;
                    break;
                }
            }
        }
    }
    assert!(saw_closed, "expected room:closed event after /api/destroy");

    let dir = handle.dir.clone();
    handle.close().await;
    assert!(!dir.exists());
}

#[tokio::test]
async fn burn_text_redacts_secret_until_burned_once() {
    let handle = start_room(RoomConfig {
        port: 0,
        host: "127.0.0.1".into(),
        no_key: true,
        ..Default::default()
    })
    .await
    .unwrap();

    let client = Client::new();
    let base = base_http(handle.port);

    let created: Value = client
        .post(format!("{base}/api/texts"))
        .json(&json!({ "text": "super-secret-passphrase", "burn": true }))
        .send()
        .await
        .unwrap()
        .json()
        .await
        .unwrap();

    let id = created["id"].as_str().unwrap();
    assert_eq!(created["name"], "One-time note");
    assert!(created.get("text").is_none());

    let state: Value = client
        .get(format!("{base}/api/state"))
        .send()
        .await
        .unwrap()
        .json()
        .await
        .unwrap();
    let listed = &state["items"][0];
    assert_eq!(listed["name"], "One-time note");
    assert!(listed.get("text").is_none());

    // First burn reveals text
    let reveal = client
        .post(format!("{base}/api/items/{id}/burn"))
        .send()
        .await
        .unwrap();
    assert_eq!(reveal.status(), StatusCode::OK);
    let revealed_body: Value = reveal.json().await.unwrap();
    assert_eq!(revealed_body["text"], "super-secret-passphrase");

    // Second burn returns 404
    let second = client
        .post(format!("{base}/api/items/{id}/burn"))
        .send()
        .await
        .unwrap();
    assert_eq!(second.status(), StatusCode::NOT_FOUND);

    handle.close().await;
}

#[tokio::test]
async fn pin_validation_rejects_invalid_pins() {
    for bad in ["1234", "1234567", "abcdef", "12 456"] {
        let res = start_room(RoomConfig {
            port: 0,
            host: "127.0.0.1".into(),
            pin: Some(bad.into()),
            ..Default::default()
        })
        .await;
        assert!(res.is_err(), "expected invalid pin '{bad}' to be rejected");
    }

    let ok_handle = start_room(RoomConfig {
        port: 0,
        host: "127.0.0.1".into(),
        pin: Some("auto".into()),
        ..Default::default()
    })
    .await
    .expect("auto pin should succeed");
    let pin = ok_handle.pin.as_deref().expect("auto pin generated");
    assert_eq!(pin.len(), 6);
    assert!(pin.bytes().all(|b| b.is_ascii_digit()));
    ok_handle.close().await;
}

#[tokio::test]
async fn non_ascii_device_and_filename_headers_are_decoded() {
    let handle = start_room(RoomConfig {
        port: 0,
        host: "127.0.0.1".into(),
        no_key: true,
        ..Default::default()
    })
    .await
    .unwrap();

    let client = Client::new();
    let base = base_http(handle.port);

    // Percent-encoded UTF-8 X-Device (including middle dot · and emoji) + X-Filename
    let res = client
        .post(format!("{base}/api/files"))
        .header("X-Filename", "caf%C3%A9%20notes.txt")
        .header("X-Device", "macOS%20%C2%B7%20Safari%20%F0%9F%9A%80")
        .header("X-Peer-Id", "peer_utf8")
        .body("bonjour")
        .send()
        .await
        .unwrap();
    assert_eq!(res.status(), StatusCode::CREATED);
    let item: Value = res.json().await.unwrap();
    assert_eq!(item["name"], "café notes.txt");
    assert_eq!(item["from"]["device"], "macOS · Safari 🚀");

    // Raw ISO-8859-1 middle dot (0xB7) byte as sent by Fetch/XHR ByteString
    let raw_latin1 = header::HeaderValue::from_bytes(b"Windows \xb7 Chrome").unwrap();
    let res2 = client
        .post(format!("{base}/api/texts"))
        .header("X-Device", raw_latin1)
        .json(&json!({ "text": "hello latin1", "burn": false }))
        .send()
        .await
        .unwrap();
    assert_eq!(res2.status(), StatusCode::CREATED);
    let item2: Value = res2.json().await.unwrap();
    assert_eq!(item2["from"]["device"], "Windows · Chrome");

    handle.close().await;
}

#[tokio::test]
async fn head_requests_do_not_burn_or_count_downloads() {
    let handle = start_room(RoomConfig {
        port: 0,
        host: "127.0.0.1".into(),
        no_key: true,
        ..Default::default()
    })
    .await
    .unwrap();

    let client = Client::new();
    let base = base_http(handle.port);

    // 1. Burn file: HEAD with ?dl=1 must NOT burn it
    let burn_item: Value = client
        .put(format!("{base}/api/files/once.txt?burn=1"))
        .body("one-shot")
        .send()
        .await
        .unwrap()
        .json()
        .await
        .unwrap();
    let burn_id = burn_item["id"].as_str().unwrap();

    let head_burn = client
        .head(format!("{base}/api/files/{burn_id}?dl=1"))
        .send()
        .await
        .unwrap();
    assert_eq!(head_burn.status(), StatusCode::OK);
    assert!(handle.dir.join(burn_id).exists(), "HEAD must not burn file");

    let get_burn = client
        .get(format!("{base}/api/files/{burn_id}?dl=1"))
        .send()
        .await
        .unwrap();
    assert_eq!(get_burn.status(), StatusCode::OK);
    assert_eq!(get_burn.text().await.unwrap(), "one-shot");
    assert!(!handle.dir.join(burn_id).exists());

    // 2. Normal file: HEAD does not increment downloads, GET ?dl=1 increments downloads
    let item: Value = client
        .put(format!("{base}/api/files/doc.txt"))
        .body("hello world")
        .send()
        .await
        .unwrap()
        .json()
        .await
        .unwrap();
    let id = item["id"].as_str().unwrap();

    let head_res = client
        .head(format!("{base}/api/files/{id}?dl=1"))
        .send()
        .await
        .unwrap();
    assert_eq!(head_res.status(), StatusCode::OK);

    let state1: Value = client
        .get(format!("{base}/api/state"))
        .send()
        .await
        .unwrap()
        .json()
        .await
        .unwrap();
    assert_eq!(state1["items"][0]["downloads"], 0);

    let dl_res = client
        .get(format!("{base}/api/files/{id}?dl=1"))
        .send()
        .await
        .unwrap();
    assert_eq!(dl_res.status(), StatusCode::OK);
    let _ = dl_res.bytes().await.unwrap();

    let state2: Value = client
        .get(format!("{base}/api/state"))
        .send()
        .await
        .unwrap()
        .json()
        .await
        .unwrap();
    assert_eq!(state2["items"][0]["downloads"], 1);

    handle.close().await;
}

#[tokio::test]
async fn ipv6_url_formatting_and_mdns_labels() {
    assert_eq!(
        xtfs::format_url("https", "::1", 9501, "abc"),
        "https://[::1]:9501/?k=abc"
    );
    assert_eq!(
        xtfs::format_url("http", "192.168.1.10", 9501, ""),
        "http://192.168.1.10:9501"
    );
    assert_eq!(xtfs::mdns::sanitize_mdns_label("Cobalt Seal!"), "cobalt-seal");
    assert_eq!(xtfs::mdns::sanitize_mdns_label("___"), "xtfs");
}

#[tokio::test]
async fn ttl_enforced_by_library_and_extendable() {
    let handle = start_room(RoomConfig {
        port: 0,
        host: "127.0.0.1".into(),
        no_key: true,
        ttl: Some(Duration::from_millis(250)),
        ..Default::default()
    })
    .await
    .unwrap();

    let client = Client::new();
    let base = base_http(handle.port);

    let state: Value = client
        .get(format!("{base}/api/state"))
        .send()
        .await
        .unwrap()
        .json()
        .await
        .unwrap();
    assert!(state["room"]["serverNow"].as_u64().unwrap() > 0);
    assert_eq!(state["room"]["ttlMs"], 250);
    let orig_exp = state["room"]["expiresAt"].as_u64().unwrap();

    // Extend TTL by 60 seconds
    let ext = client
        .post(format!("{base}/api/ttl"))
        .json(&json!({ "addSeconds": 60 }))
        .send()
        .await
        .unwrap();
    assert_eq!(ext.status(), StatusCode::OK);
    let ext_body: Value = ext.json().await.unwrap();
    let new_exp = ext_body["room"]["expiresAt"].as_u64().unwrap();
    assert!(new_exp >= orig_exp + 59_000);
    handle.close().await;

    // Without extension, short TTL auto-destroys room via wait_destroyed()
    let short_handle = start_room(RoomConfig {
        port: 0,
        host: "127.0.0.1".into(),
        no_key: true,
        ttl: Some(Duration::from_millis(120)),
        ..Default::default()
    })
    .await
    .unwrap();
    tokio::time::timeout(Duration::from_secs(2), short_handle.wait_destroyed())
        .await
        .expect("TTL should auto-destroy room");
    short_handle.close().await;
}

#[tokio::test]
async fn archive_zip_streams_non_burn_files_with_dedup() {
    let handle = start_room(RoomConfig {
        port: 0,
        host: "127.0.0.1".into(),
        no_key: true,
        ..Default::default()
    })
    .await
    .unwrap();

    let client = Client::new();
    let base = base_http(handle.port);

    // Empty room -> 404
    let empty_zip = client
        .get(format!("{base}/api/archive.zip"))
        .send()
        .await
        .unwrap();
    assert_eq!(empty_zip.status(), StatusCode::NOT_FOUND);

    // Upload two files with duplicate name + one burn file
    client
        .put(format!("{base}/api/files/photo.txt"))
        .body("first copy")
        .send()
        .await
        .unwrap();
    client
        .put(format!("{base}/api/files/photo.txt"))
        .body("second copy")
        .send()
        .await
        .unwrap();
    client
        .put(format!("{base}/api/files/secret.txt?burn=1"))
        .body("burn secret")
        .send()
        .await
        .unwrap();

    let res = client
        .get(format!("{base}/api/archive.zip"))
        .send()
        .await
        .unwrap();
    assert_eq!(res.status(), StatusCode::OK);
    let zip_bytes = res.bytes().await.unwrap();

    let cursor = std::io::Cursor::new(zip_bytes.as_ref());
    let mut archive = zip::ZipArchive::new(cursor).expect("valid zip archive");
    assert_eq!(archive.len(), 2, "burn file must be excluded from archive");

    let mut contents = std::collections::HashMap::new();
    for i in 0..archive.len() {
        let mut entry = archive.by_index(i).unwrap();
        let mut text = String::new();
        std::io::Read::read_to_string(&mut entry, &mut text).unwrap();
        contents.insert(entry.name().to_string(), text);
    }

    assert_eq!(contents.get("photo.txt").map(String::as_str), Some("first copy"));
    assert_eq!(
        contents.get("photo (2).txt").map(String::as_str),
        Some("second copy")
    );

    handle.close().await;
}

#[tokio::test]
async fn share_urls_and_qr_url_validation() {
    let handle = start_room(RoomConfig {
        port: 0,
        host: "127.0.0.1".into(),
        ip: Some("192.168.55.10".into()),
        ..Default::default()
    })
    .await
    .unwrap();

    let client = Client::new();
    let base = base_http(handle.port);

    let res = client
        .get(format!("{base}/api/share-url"))
        .bearer_auth(&handle.key)
        .send()
        .await
        .unwrap();
    assert_eq!(res.status(), StatusCode::OK);
    let data: Value = res.json().await.unwrap();
    let primary = data["url"].as_str().unwrap();
    assert!(primary.contains("192.168.55.10"));
    assert!(!data["urls"].as_array().unwrap().is_empty());

    // Known URL renders SVG
    let qr_ok = client
        .get(format!("{base}/api/qr.svg"))
        .query(&[("url", primary)])
        .bearer_auth(&handle.key)
        .send()
        .await
        .unwrap();
    assert_eq!(qr_ok.status(), StatusCode::OK);
    assert!(qr_ok.text().await.unwrap().contains("<svg"));

    // Arbitrary external URL rejected
    let qr_bad = client
        .get(format!("{base}/api/qr.svg"))
        .query(&[("url", "https://evil.example/phish")])
        .bearer_auth(&handle.key)
        .send()
        .await
        .unwrap();
    assert_eq!(qr_bad.status(), StatusCode::BAD_REQUEST);

    handle.close().await;
}

#[tokio::test]
async fn websocket_rename_and_clear_all_items() {
    let handle = start_room(RoomConfig {
        port: 0,
        host: "127.0.0.1".into(),
        no_key: true,
        ..Default::default()
    })
    .await
    .unwrap();

    let base = base_http(handle.port);
    let ws_url = format!("ws://127.0.0.1:{}/ws", handle.port);
    let (mut ws, _) = connect_async(&ws_url).await.unwrap();

    ws.send(Message::Text(
        json!({ "type": "hello", "peerId": "p_ren", "device": "Old Name" })
            .to_string()
            .into(),
    ))
    .await
    .unwrap();
    let _ = tokio::time::timeout(Duration::from_secs(2), ws.next()).await;

    ws.send(Message::Text(
        json!({ "type": "rename", "device": "Joona's Laptop" })
            .to_string()
            .into(),
    ))
    .await
    .unwrap();

    let renamed_msg = tokio::time::timeout(Duration::from_secs(2), ws.next())
        .await
        .unwrap()
        .unwrap()
        .unwrap();
    let parsed: Value = serde_json::from_str(renamed_msg.to_text().unwrap()).unwrap();
    assert_eq!(parsed["type"], "peers");
    assert_eq!(parsed["peers"][0]["device"], "Joona's Laptop");

    // Upload two items then clear all
    let client = Client::new();
    client
        .post(format!("{base}/api/texts"))
        .json(&json!({ "text": "one", "burn": false }))
        .send()
        .await
        .unwrap();
    client
        .put(format!("{base}/api/files/a.txt"))
        .body("abc")
        .send()
        .await
        .unwrap();

    let cleared = client
        .delete(format!("{base}/api/items"))
        .send()
        .await
        .unwrap();
    assert_eq!(cleared.status(), StatusCode::OK);
    let body: Value = cleared.json().await.unwrap();
    assert_eq!(body["removed"], 2);

    let state: Value = client
        .get(format!("{base}/api/state"))
        .send()
        .await
        .unwrap()
        .json()
        .await
        .unwrap();
    assert_eq!(state["items"].as_array().unwrap().len(), 0);
    assert_eq!(state["room"]["usedBytes"], 0);

    handle.close().await;
}

#[tokio::test]
async fn permissions_read_only_and_no_remote_destroy() {
    let handle = start_room(RoomConfig {
        port: 0,
        host: "127.0.0.1".into(),
        read_only: true,
        no_remote_destroy: true,
        ..Default::default()
    })
    .await
    .unwrap();

    let client = Client::new();
    let base = base_http(handle.port);

    // State advertises permissions
    let state: Value = client
        .get(format!("{base}/api/state"))
        .bearer_auth(&handle.key)
        .send()
        .await
        .unwrap()
        .json()
        .await
        .unwrap();
    assert_eq!(state["room"]["readOnly"], json!(true));
    assert_eq!(state["room"]["allowRemoteDestroy"], json!(false));

    // Guest upload, text, and destroy are rejected with 403
    let up_guest = client
        .put(format!("{base}/api/files/nope.txt"))
        .bearer_auth(&handle.key)
        .body("blocked")
        .send()
        .await
        .unwrap();
    assert_eq!(up_guest.status(), StatusCode::FORBIDDEN);

    let txt_guest = client
        .post(format!("{base}/api/texts"))
        .bearer_auth(&handle.key)
        .json(&json!({ "text": "blocked", "burn": false }))
        .send()
        .await
        .unwrap();
    assert_eq!(txt_guest.status(), StatusCode::FORBIDDEN);

    let destroy_guest = client
        .post(format!("{base}/api/destroy"))
        .bearer_auth(&handle.key)
        .send()
        .await
        .unwrap();
    assert_eq!(destroy_guest.status(), StatusCode::FORBIDDEN);

    // Admin Bearer key can still upload files into a read-only room, and guest can download them
    let up_admin = client
        .put(format!("{base}/api/files/announcement.txt"))
        .bearer_auth(&handle.admin_key)
        .body("from host")
        .send()
        .await
        .unwrap();
    assert_eq!(up_admin.status(), StatusCode::CREATED);
    let item: Value = up_admin.json().await.unwrap();
    let id = item["id"].as_str().unwrap();

    let dl_guest = client
        .get(format!("{base}/api/files/{id}?dl=1"))
        .bearer_auth(&handle.key)
        .send()
        .await
        .unwrap();
    assert_eq!(dl_guest.status(), StatusCode::OK);
    assert_eq!(dl_guest.text().await.unwrap(), "from host");

    // Guest cannot delete it
    let del_guest = client
        .delete(format!("{base}/api/items/{id}"))
        .bearer_auth(&handle.key)
        .send()
        .await
        .unwrap();
    assert_eq!(del_guest.status(), StatusCode::FORBIDDEN);

    // Admin can destroy
    let destroy_admin = client
        .post(format!("{base}/api/destroy"))
        .bearer_auth(&handle.admin_key)
        .send()
        .await
        .unwrap();
    assert_eq!(destroy_admin.status(), StatusCode::OK);

    handle.close().await;
}

#[tokio::test]
async fn https_self_signed_tls_serves_api_and_sets_secure_cookie() {
    let handle = start_room(RoomConfig {
        port: 0,
        host: "127.0.0.1".into(),
        tls: xtfs::tls::TlsConfig::SelfSigned,
        ..Default::default()
    })
    .await
    .expect("start_room with self-signed TLS");

    assert!(handle.tls);
    assert!(handle.local_url.starts_with("https://"));

    let client = Client::builder()
        .danger_accept_invalid_certs(true)
        .redirect(Policy::none())
        .cookie_store(true)
        .build()
        .unwrap();

    let base = format!("https://127.0.0.1:{}", handle.port);

    // Exchange ?k= for Secure HttpOnly cookie
    let exchange = client
        .get(format!("{base}/?k={}", handle.key))
        .send()
        .await
        .unwrap();
    assert_eq!(exchange.status(), StatusCode::FOUND);
    let set_cookie = exchange
        .headers()
        .get(header::SET_COOKIE)
        .unwrap()
        .to_str()
        .unwrap();
    assert!(
        set_cookie.contains("Secure"),
        "expected Secure cookie on HTTPS, got: {set_cookie}"
    );

    // Subsequent HTTPS request with cookie succeeds
    let state_res = client
        .get(format!("{base}/api/state"))
        .send()
        .await
        .unwrap();
    assert_eq!(state_res.status(), StatusCode::OK);

    handle.close().await;
}
