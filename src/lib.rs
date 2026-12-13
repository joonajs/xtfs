pub mod assets;
pub mod auth;
pub mod cli;
pub mod http;
pub mod mime;
pub mod names;
pub mod net;
pub mod room;
pub mod terminal;
pub mod ws;

use std::net::{IpAddr, Ipv4Addr, SocketAddr};
use std::path::PathBuf;
use std::sync::Arc;
use std::time::Duration;
use tokio::net::TcpListener;
use tokio::sync::{broadcast, oneshot};

use auth::AuthManager;
use http::build_router;
use names::generate_room_name;
use net::get_lan_addresses;
use room::{now_ms, AppState, LogEvent, ServerEvent, TempDirGuard};

#[derive(Debug, Clone)]
pub struct RoomConfig {
    pub port: u16,
    pub host: String,
    pub ttl: Option<Duration>,
    pub max_size: u64,
    pub pin: Option<String>,
    pub no_key: bool,
    pub name: Option<String>,
}

impl Default for RoomConfig {
    fn default() -> Self {
        Self {
            port: 9501,
            host: "0.0.0.0".to_string(),
            ttl: None,
            max_size: 4 * 1024 * 1024 * 1024,
            pin: None,
            no_key: false,
            name: None,
        }
    }
}

pub struct RoomHandle {
    pub url: String,
    pub local_url: String,
    pub lan_urls: Vec<String>,
    pub port: u16,
    pub key: String,
    pub pin: Option<String>,
    pub room_name: String,
    pub dir: PathBuf,
    pub state: Arc<AppState>,
    shutdown_tx: Option<oneshot::Sender<()>>,
    server_task: Option<tokio::task::JoinHandle<()>>,
    temp_guard: Option<TempDirGuard>,
}

impl RoomHandle {
    pub fn subscribe_logs(&self) -> broadcast::Receiver<LogEvent> {
        self.state.log_tx.subscribe()
    }

    pub async fn wait_destroyed(&self) {
        self.state.wait_destroyed().await;
    }

    pub async fn close(mut self) -> usize {
        let items_wiped = self.state.item_count();
        let _ = self.state.events_tx.send(ServerEvent::RoomClosed);
        tokio::time::sleep(Duration::from_millis(120)).await;

        if let Some(tx) = self.shutdown_tx.take() {
            let _ = tx.send(());
        }
        if let Some(task) = self.server_task.take() {
            let _ = task.await;
        }
        if let Some(mut guard) = self.temp_guard.take() {
            guard.cleanup();
        }
        items_wiped
    }
}

async fn bind_listener(host: &str, preferred_port: u16) -> std::io::Result<(TcpListener, u16)> {
    let ip: IpAddr = host
        .parse()
        .map_err(|_| std::io::Error::new(std::io::ErrorKind::InvalidInput, "Invalid host IP"))?;

    if preferred_port == 0 {
        let listener = TcpListener::bind(SocketAddr::new(ip, 0)).await?;
        let port = listener.local_addr()?.port();
        return Ok((listener, port));
    }

    let mut last_err = None;
    for offset in 0..=20u16 {
        let Some(candidate) = preferred_port.checked_add(offset) else {
            break;
        };
        match TcpListener::bind(SocketAddr::new(ip, candidate)).await {
            Ok(listener) => {
                let port = listener.local_addr()?.port();
                return Ok((listener, port));
            }
            Err(err) => last_err = Some(err),
        }
    }

    Err(last_err.unwrap_or_else(|| {
        std::io::Error::new(std::io::ErrorKind::AddrInUse, "No available port found")
    }))
}

fn format_url(host: &str, port: u16, key: &str) -> String {
    if key.is_empty() {
        format!("http://{host}:{port}")
    } else {
        format!("http://{host}:{port}/?k={key}")
    }
}

pub async fn start_room(config: RoomConfig) -> std::io::Result<RoomHandle> {
    let temp_guard = TempDirGuard::create()?;
    let dir = temp_guard.path.clone();

    let (listener, port) = bind_listener(&config.host, config.port).await?;

    let room_name = config
        .name
        .filter(|n| !n.trim().is_empty())
        .unwrap_or_else(generate_room_name);

    let auth = AuthManager::new(config.no_key, config.pin.clone(), port);
    let key = auth.key.clone();
    let pin = auth.pin.clone();

    let lan_ips: Vec<Ipv4Addr> = get_lan_addresses();
    let lan_urls: Vec<String> = lan_ips
        .iter()
        .map(|ip| format_url(&ip.to_string(), port, &key))
        .collect();
    let local_url = format_url("127.0.0.1", port, &key);
    let primary_url = lan_urls.first().cloned().unwrap_or_else(|| local_url.clone());

    let expires_at = config
        .ttl
        .map(|d| now_ms().saturating_add(d.as_millis() as u64));

    let state = AppState::new(
        room_name.clone(),
        expires_at,
        config.max_size,
        dir.clone(),
        auth,
        primary_url.clone(),
    );

    let router = build_router(Arc::clone(&state));
    let (shutdown_tx, shutdown_rx) = oneshot::channel::<()>();

    let server_task = tokio::spawn(async move {
        let svc = router.into_make_service_with_connect_info::<SocketAddr>();
        let _ = axum::serve(listener, svc)
            .with_graceful_shutdown(async move {
                let _ = shutdown_rx.await;
            })
            .await;
    });

    Ok(RoomHandle {
        url: primary_url,
        local_url,
        lan_urls,
        port,
        key,
        pin,
        room_name,
        dir,
        state,
        shutdown_tx: Some(shutdown_tx),
        server_task: Some(server_task),
        temp_guard: Some(temp_guard),
    })
}
