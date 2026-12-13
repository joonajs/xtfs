pub mod assets;
pub mod auth;
pub mod cli;
pub mod http;
pub mod mdns;
pub mod mime;
pub mod names;
pub mod net;
pub mod room;
pub mod terminal;
pub mod tls;
pub mod ws;
pub mod zip_stream;

use std::net::{IpAddr, Ipv4Addr, SocketAddr};
use std::path::PathBuf;
use std::sync::Arc;
use std::time::Duration;
use tokio::net::TcpListener;
use tokio::sync::{broadcast, oneshot};

use auth::AuthManager;
use cli::validate_pin;
use http::build_router;
use mdns::{sanitize_mdns_label, MdnsGuard};
use names::generate_room_name;
use net::get_lan_interfaces;
use room::{now_ms, AppState, AppStateConfig, LogEvent, ShareUrlEntry, TempDirGuard};
use tls::{build_tls_acceptor, serve_https, TlsConfig};

#[derive(Debug, Clone)]
pub struct RoomConfig {
    pub port: u16,
    pub host: String,
    pub ip: Option<String>,
    pub interface: Option<String>,
    pub ttl: Option<Duration>,
    pub max_size: u64,
    pub pin: Option<String>,
    pub no_key: bool,
    pub read_only: bool,
    pub no_remote_destroy: bool,
    pub tls: TlsConfig,
    pub mdns: bool,
    pub name: Option<String>,
}

impl Default for RoomConfig {
    fn default() -> Self {
        Self {
            port: 9501,
            host: "0.0.0.0".to_string(),
            ip: None,
            interface: None,
            ttl: None,
            max_size: 4 * 1024 * 1024 * 1024,
            pin: None,
            no_key: false,
            read_only: false,
            no_remote_destroy: false,
            tls: TlsConfig::Disabled,
            mdns: false,
            name: None,
        }
    }
}

pub struct RoomHandle {
    pub url: String,
    pub local_url: String,
    pub lan_urls: Vec<String>,
    pub mdns_url: Option<String>,
    pub share_urls: Vec<ShareUrlEntry>,
    pub port: u16,
    pub key: String,
    pub admin_key: String,
    pub pin: Option<String>,
    pub room_name: String,
    pub dir: PathBuf,
    pub tls: bool,
    pub self_signed_tls: bool,
    pub state: Arc<AppState>,
    shutdown_tx: Option<oneshot::Sender<()>>,
    server_task: Option<tokio::task::JoinHandle<()>>,
    ttl_task: Option<tokio::task::JoinHandle<()>>,
    mdns_guard: Option<MdnsGuard>,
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
        self.state.request_destroy();
        tokio::time::sleep(Duration::from_millis(120)).await;

        if let Some(task) = self.ttl_task.take() {
            task.abort();
        }
        if let Some(mut mdns) = self.mdns_guard.take() {
            mdns.stop();
        }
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

pub fn format_url(scheme: &str, host: &str, port: u16, key: &str) -> String {
    let formatted_host = if host.contains(':') && !host.starts_with('[') {
        format!("[{host}]")
    } else {
        host.to_string()
    };
    if key.is_empty() {
        format!("{scheme}://{formatted_host}:{port}")
    } else {
        format!("{scheme}://{formatted_host}:{port}/?k={key}")
    }
}

fn spawn_ttl_watcher(state: Arc<AppState>) -> tokio::task::JoinHandle<()> {
    tokio::spawn(async move {
        loop {
            if state.is_destroyed() {
                break;
            }
            let Some(expires_at) = state.current_expires_at() else {
                state.wait_ttl_changed().await;
                continue;
            };
            let now = now_ms();
            if now >= expires_at {
                state.request_destroy();
                break;
            }
            let remaining = Duration::from_millis(expires_at.saturating_sub(now));
            tokio::select! {
                _ = tokio::time::sleep(remaining) => {
                    if let Some(exp) = state.current_expires_at() {
                        if now_ms() >= exp {
                            state.request_destroy();
                            break;
                        }
                    }
                }
                _ = state.wait_ttl_changed() => {
                    // Recalculate with updated expires_at or exit if destroyed
                }
            }
        }
    })
}

pub async fn start_room(config: RoomConfig) -> std::io::Result<RoomHandle> {
    let validated_pin = match config.pin.as_deref() {
        Some(raw) => Some(validate_pin(raw).map_err(|e| {
            std::io::Error::new(std::io::ErrorKind::InvalidInput, e)
        })?),
        None => None,
    };

    let preferred_ip: Option<Ipv4Addr> = match config.ip.as_deref() {
        Some(raw) => {
            let parsed: Ipv4Addr = raw.trim().parse().map_err(|_| {
                std::io::Error::new(
                    std::io::ErrorKind::InvalidInput,
                    format!("Invalid --ip address '{raw}' (expected IPv4)"),
                )
            })?;
            Some(parsed)
        }
        None => None,
    };

    let temp_guard = TempDirGuard::create()?;
    let dir = temp_guard.path.clone();

    let (listener, port) = bind_listener(&config.host, config.port).await?;

    let room_name = config
        .name
        .filter(|n| !n.trim().is_empty())
        .unwrap_or_else(generate_room_name);

    let tls_enabled = config.tls.is_enabled();
    let self_signed_tls = config.tls.is_self_signed();
    let scheme = if tls_enabled { "https" } else { "http" };

    let auth = AuthManager::new(config.no_key, validated_pin, port).with_secure_cookie(tls_enabled);
    let key = auth.key.clone();
    let admin_key = auth.admin_key.clone();
    let pin = auth.pin.clone();

    let mut lan_ifaces = get_lan_interfaces(config.interface.as_deref());
    if let Some(pref) = preferred_ip {
        if let Some(pos) = lan_ifaces.iter().position(|e| e.ip == pref) {
            let entry = lan_ifaces.remove(pos);
            lan_ifaces.insert(0, entry);
        } else {
            lan_ifaces.insert(
                0,
                net::LanInterface {
                    name: "Custom".to_string(),
                    ip: pref,
                },
            );
        }
    }

    let lan_ips: Vec<Ipv4Addr> = lan_ifaces.iter().map(|e| e.ip).collect();
    let mdns_label = sanitize_mdns_label(&room_name);
    let mdns_expected_host = format!("{mdns_label}.local");

    let tls_acceptor = build_tls_acceptor(
        &config.tls,
        &room_name,
        &lan_ips,
        config.mdns.then_some(mdns_expected_host.as_str()),
    )?;

    let mdns_guard = if config.mdns {
        MdnsGuard::start(&room_name, port, &lan_ips, tls_enabled)
    } else {
        None
    };

    let mdns_url = mdns_guard
        .as_ref()
        .map(|g| format_url(scheme, &g.hostname, port, &key));

    let lan_urls: Vec<String> = lan_ifaces
        .iter()
        .map(|entry| format_url(scheme, &entry.ip.to_string(), port, &key))
        .collect();

    let local_host = if config.host == "::1" || config.host == "::" {
        "::1"
    } else {
        "127.0.0.1"
    };
    let local_url = format_url(scheme, local_host, port, &key);
    let primary_url = lan_urls
        .first()
        .cloned()
        .or_else(|| mdns_url.clone())
        .unwrap_or_else(|| local_url.clone());

    let mut share_urls: Vec<ShareUrlEntry> = lan_ifaces
        .iter()
        .map(|entry| ShareUrlEntry {
            label: format!("{} · {}", entry.name, entry.ip),
            url: format_url(scheme, &entry.ip.to_string(), port, &key),
        })
        .collect();

    if let (Some(ref guard), Some(ref m_url)) = (&mdns_guard, &mdns_url) {
        share_urls.push(ShareUrlEntry {
            label: format!("mDNS · {}", guard.hostname),
            url: m_url.clone(),
        });
    }

    if share_urls.is_empty() {
        share_urls.push(ShareUrlEntry {
            label: format!("Local · {local_host}"),
            url: local_url.clone(),
        });
    }

    let ttl_ms = config.ttl.map(|d| d.as_millis() as u64);
    let expires_at = ttl_ms.map(|ms| now_ms().saturating_add(ms));

    let state = AppState::new(AppStateConfig {
        room_name: room_name.clone(),
        expires_at,
        ttl_ms,
        max_size: config.max_size,
        read_only: config.read_only,
        allow_remote_destroy: !config.no_remote_destroy,
        dir: dir.clone(),
        auth,
        share_url: primary_url.clone(),
        share_urls: share_urls.clone(),
    });

    let ttl_task = spawn_ttl_watcher(Arc::clone(&state));

    let router = build_router(Arc::clone(&state));
    let (shutdown_tx, shutdown_rx) = oneshot::channel::<()>();

    let server_task = if let Some(acceptor) = tls_acceptor {
        tokio::spawn(async move {
            serve_https(listener, acceptor, router, shutdown_rx).await;
        })
    } else {
        tokio::spawn(async move {
            let svc = router.into_make_service_with_connect_info::<SocketAddr>();
            let _ = axum::serve(listener, svc)
                .with_graceful_shutdown(async move {
                    let _ = shutdown_rx.await;
                })
                .await;
        })
    };

    Ok(RoomHandle {
        url: primary_url,
        local_url,
        lan_urls,
        mdns_url,
        share_urls,
        port,
        key,
        admin_key,
        pin,
        room_name,
        dir,
        tls: tls_enabled,
        self_signed_tls,
        state,
        shutdown_tx: Some(shutdown_tx),
        server_task: Some(server_task),
        ttl_task: Some(ttl_task),
        mdns_guard,
        temp_guard: Some(temp_guard),
    })
}
