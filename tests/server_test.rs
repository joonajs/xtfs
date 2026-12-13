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
