use axum::{
    extract::{
        ws::{Message, WebSocket, WebSocketUpgrade},
        Query, State,
    },
    http::{header, HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    Json,
};
use futures_util::{SinkExt, StreamExt};
use serde::Deserialize;
use serde_json::json;
use std::sync::Arc;
use std::time::Duration;

use crate::names::device_from_user_agent;
use crate::room::{AppState, ServerEvent};

#[derive(Deserialize)]
pub struct WsQuery {
    pub k: Option<String>,
}

#[derive(Deserialize)]
#[serde(tag = "type")]
enum ClientMsg {
    #[serde(rename = "hello")]
    Hello {
        #[serde(rename = "peerId")]
        peer_id: String,
        device: Option<String>,
    },
    #[serde(rename = "rename")]
    Rename { device: String },
}

pub async fn ws_handler(
    ws: WebSocketUpgrade,
    State(state): State<Arc<AppState>>,
    Query(query): Query<WsQuery>,
    headers: HeaderMap,
) -> Response {
    let auth_header = headers
        .get(header::AUTHORIZATION)
        .and_then(|v| v.to_str().ok());
    let cookie_header = headers.get(header::COOKIE).and_then(|v| v.to_str().ok());

    if !state
        .auth
        .is_authorized(query.k.as_deref(), auth_header, cookie_header)
    {
        return (
            StatusCode::UNAUTHORIZED,
            Json(json!({ "error": "Unauthorized" })),
        )
            .into_response();
    }

    let ua_device = device_from_user_agent(
        headers.get(header::USER_AGENT).and_then(|v| v.to_str().ok()),
    );

    ws.on_upgrade(move |socket| handle_socket(socket, state, ua_device))
}

fn sanitize_device_label(raw: &str) -> Option<String> {
    let cleaned: String = raw
        .chars()
        .filter(|&c| !c.is_control() && c != '\0')
        .collect();
    let trimmed = cleaned.trim();
    if trimmed.is_empty() {
        None
    } else {
        Some(trimmed.chars().take(64).collect())
    }
}

async fn handle_socket(socket: WebSocket, state: Arc<AppState>, ua_device: String) {
    let (mut sender, mut receiver) = socket.split();
    let mut events_rx = state.events_tx.subscribe();
    let mut ping_interval = tokio::time::interval(Duration::from_secs(15));
    ping_interval.tick().await; // consume initial immediate tick

    let mut registered_peer_id: Option<String> = None;
    let mut awaiting_pong = false;

    loop {
        tokio::select! {
            ev = events_rx.recv() => {
                match ev {
                    Ok(server_ev) => {
                        let is_closed = matches!(server_ev, ServerEvent::RoomClosed);
                        if let Ok(payload) = serde_json::to_string(&server_ev) {
                            if sender.send(Message::Text(payload.into())).await.is_err() {
                                break;
                            }
                        }
                        if is_closed {
                            let _ = sender.close().await;
                            break;
                        }
                    }
                    Err(tokio::sync::broadcast::error::RecvError::Lagged(_)) => {
                        if let Ok(payload) = serde_json::to_string(&ServerEvent::Resync) {
                            if sender.send(Message::Text(payload.into())).await.is_err() {
                                break;
                            }
                        }
                    }
                    Err(tokio::sync::broadcast::error::RecvError::Closed) => break,
                }
            }

            incoming = receiver.next() => {
                match incoming {
                    Some(Ok(Message::Text(txt))) => {
                        match serde_json::from_str::<ClientMsg>(&txt) {
                            Ok(ClientMsg::Hello { peer_id, device }) => {
                                let clean_id = peer_id.trim();
                                if !clean_id.is_empty() && clean_id.len() <= 64 {
                                    let label = device
                                        .as_deref()
                                        .and_then(sanitize_device_label)
                                        .unwrap_or_else(|| ua_device.clone());
                                    if registered_peer_id.as_deref() != Some(clean_id) {
                                        if let Some(prev) = registered_peer_id.take() {
                                            state.unregister_peer(&prev);
                                        }
                                        registered_peer_id = Some(clean_id.to_string());
                                        state.register_peer(clean_id.to_string(), label);
                                    } else {
                                        state.rename_peer(clean_id, label);
                                    }
                                }
                            }
                            Ok(ClientMsg::Rename { device }) => {
                                if let Some(ref peer_id) = registered_peer_id {
                                    if let Some(label) = sanitize_device_label(&device) {
                                        state.rename_peer(peer_id, label);
                                    }
                                }
                            }
                            Err(_) => {}
                        }
                    }
                    Some(Ok(Message::Pong(_))) => {
                        awaiting_pong = false;
                    }
                    Some(Ok(Message::Ping(data))) => {
                        if sender.send(Message::Pong(data)).await.is_err() {
                            break;
                        }
                    }
                    Some(Ok(Message::Close(_))) | None | Some(Err(_)) => {
                        break;
                    }
                    Some(Ok(_)) => {}
                }
            }

            _ = ping_interval.tick() => {
                if awaiting_pong {
                    // Client missed previous heartbeat
                    break;
                }
                awaiting_pong = true;
                if sender.send(Message::Ping(Vec::new().into())).await.is_err() {
                    break;
                }
            }
        }
    }

    if let Some(peer_id) = registered_peer_id {
        state.unregister_peer(&peer_id);
    }
}
