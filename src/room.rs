use rand::RngCore;
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use std::fs::{self, File};
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tokio::sync::{broadcast, Notify};

use crate::auth::AuthManager;

pub const MAX_TEXT_BYTES: usize = 1024 * 1024; // 1 MB per text snippet

pub fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as u64
}

pub fn random_id(prefix: &str, bytes_len: usize) -> String {
    let mut buf = vec![0u8; bytes_len];
    rand::thread_rng().fill_bytes(&mut buf);
    let mut out = String::with_capacity(prefix.len() + bytes_len * 2);
    out.push_str(prefix);
    for b in buf {
        out.push_str(&format!("{b:02x}"));
    }
    out
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Peer {
    pub peer_id: String,
    pub device: String,
    pub joined_at: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ItemFrom {
    pub peer_id: String,
    pub device: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ItemKind {
    File,
    Text,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RoomItem {
    pub id: String,
    pub kind: ItemKind,
    pub name: String,
    pub size: u64,
    pub mime: String,
    pub created_at: u64,
    pub from: ItemFrom,
    pub burn: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub text: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RoomInfo {
    pub name: String,
    pub expires_at: Option<u64>,
    pub max_size: u64,
    pub used_bytes: u64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct YouInfo {
    pub peer_id: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RoomStateSnapshot {
    pub room: RoomInfo,
    pub items: Vec<RoomItem>,
    pub peers: Vec<Peer>,
    pub you: YouInfo,
}

#[derive(Debug, Clone, Serialize)]
#[serde(tag = "type")]
pub enum ServerEvent {
    #[serde(rename = "peers")]
    Peers { peers: Vec<Peer> },
    #[serde(rename = "item:add")]
    ItemAdd { item: RoomItem },
    #[serde(rename = "item:remove")]
    ItemRemove { id: String, reason: String },
    #[serde(rename = "room")]
    Room { room: RoomInfo },
    #[serde(rename = "room:closed")]
    RoomClosed,
}

#[derive(Debug, Clone)]
pub enum LogEvent {
    Joined { device: String },
    Uploaded { name: String, size: u64, device: String },
    Downloaded { name: String },
    Burned { name: String },
    Deleted { name: String },
}

pub struct TempDirGuard {
    pub path: PathBuf,
    lock_file: Option<File>,
}

impl TempDirGuard {
    pub fn create() -> std::io::Result<Self> {
        let base = std::env::temp_dir();
        let dir_name = random_id("xtfs-", 6);
        let path = base.join(&dir_name);
        fs::create_dir_all(&path)?;

        let pid_path = path.join(".pid");
        if let Ok(mut f) = File::create(&pid_path) {
            let _ = writeln!(f, "{}", std::process::id());
        }

        let lock_path = path.join(".lock");
        let lock_file = File::options()
            .create(true)
            .read(true)
            .write(true)
            .truncate(false)
            .open(&lock_path)?;
        let _ = lock_file.try_lock();

        sweep_stale_dirs(&base, &path);

        Ok(Self {
            path,
            lock_file: Some(lock_file),
        })
    }

    pub fn cleanup(&mut self) {
        // Drop the lock handle BEFORE remove_dir_all (required on Windows)
        self.lock_file.take();
        let _ = fs::remove_dir_all(&self.path);
    }
}

impl Drop for TempDirGuard {
    fn drop(&mut self) {
        self.cleanup();
    }
}

fn sweep_stale_dirs(base: &Path, current: &Path) {
    let Ok(entries) = fs::read_dir(base) else {
        return;
    };

    for entry in entries.flatten() {
        let path = entry.path();
        if path == current || !path.is_dir() {
            continue;
        }
        let Some(name) = path.file_name().and_then(|n| n.to_str()) else {
            continue;
        };
        if !name.starts_with("xtfs-") {
            continue;
        }

        let lock_path = path.join(".lock");
        if lock_path.exists() {
            if let Ok(file) = File::options().read(true).write(true).open(&lock_path) {
                if file.try_lock().is_ok() {
                    drop(file);
                    let _ = fs::remove_dir_all(&path);
                }
            }
        } else if let Ok(meta) = entry.metadata() {
            if let Ok(modified) = meta.modified() {
                if SystemTime::now()
                    .duration_since(modified)
                    .unwrap_or(Duration::ZERO)
                    > Duration::from_secs(10)
                {
                    let _ = fs::remove_dir_all(&path);
                }
            }
        }
    }
}

struct RoomInner {
    used_bytes: u64,
    reserved_bytes: u64,
    items: Vec<RoomItem>,
    burning_claims: HashSet<String>,
    peers: HashMap<String, Peer>,
    peer_connections: HashMap<String, usize>,
}

pub struct AppState {
    pub room_name: String,
    pub expires_at: Option<u64>,
    pub max_size: u64,
    pub dir: PathBuf,
    pub auth: AuthManager,
    pub share_url: String,
    pub events_tx: broadcast::Sender<ServerEvent>,
    pub log_tx: broadcast::Sender<LogEvent>,
    destroy_notify: Notify,
    destroyed: AtomicBool,
    inner: Mutex<RoomInner>,
}

impl AppState {
    pub fn new(
        room_name: String,
        expires_at: Option<u64>,
        max_size: u64,
        dir: PathBuf,
        auth: AuthManager,
        share_url: String,
    ) -> Arc<Self> {
        let (events_tx, _) = broadcast::channel(256);
        let (log_tx, _) = broadcast::channel(256);
        Arc::new(Self {
            room_name,
            expires_at,
            max_size,
            dir,
            auth,
            share_url,
            events_tx,
            log_tx,
            destroy_notify: Notify::new(),
            destroyed: AtomicBool::new(false),
            inner: Mutex::new(RoomInner {
                used_bytes: 0,
                reserved_bytes: 0,
                items: Vec::new(),
                burning_claims: HashSet::new(),
                peers: HashMap::new(),
                peer_connections: HashMap::new(),
            }),
        })
    }

    pub fn request_destroy(&self) {
        self.destroyed.store(true, Ordering::SeqCst);
        let _ = self.events_tx.send(ServerEvent::RoomClosed);
        self.destroy_notify.notify_waiters();
    }

    pub fn is_destroyed(&self) -> bool {
        self.destroyed.load(Ordering::SeqCst)
    }

    pub async fn wait_destroyed(&self) {
        loop {
            let fut = self.destroy_notify.notified();
            if self.is_destroyed() {
                return;
            }
            fut.await;
        }
    }

    pub fn room_info(&self) -> RoomInfo {
        let inner = self.inner.lock().unwrap_or_else(|e| e.into_inner());
        RoomInfo {
            name: self.room_name.clone(),
            expires_at: self.expires_at,
            max_size: self.max_size,
            used_bytes: inner.used_bytes,
        }
    }

    pub fn state_snapshot(&self, peer_id: Option<String>) -> RoomStateSnapshot {
        let inner = self.inner.lock().unwrap_or_else(|e| e.into_inner());
        let mut items: Vec<RoomItem> = inner
            .items
            .iter()
            .map(|item| {
                // Never expose burn-after-read text content in bulk state listings
                if item.burn && item.kind == ItemKind::Text {
                    let mut redacted = item.clone();
                    redacted.text = None;
                    redacted
                } else {
                    item.clone()
                }
            })
            .collect();
        items.sort_by_key(|a| std::cmp::Reverse(a.created_at));

        let mut peers: Vec<Peer> = inner.peers.values().cloned().collect();
        peers.sort_by_key(|p| p.joined_at);

        RoomStateSnapshot {
            room: RoomInfo {
                name: self.room_name.clone(),
                expires_at: self.expires_at,
                max_size: self.max_size,
                used_bytes: inner.used_bytes,
            },
            items,
            peers,
            you: YouInfo { peer_id },
        }
    }

    pub fn can_accept_content_length(&self, len: u64) -> bool {
        let inner = self.inner.lock().unwrap_or_else(|e| e.into_inner());
        inner
            .used_bytes
            .saturating_add(inner.reserved_bytes)
            .saturating_add(len)
            <= self.max_size
    }

    pub fn try_reserve_chunk(&self, bytes: u64) -> bool {
        let mut inner = self.inner.lock().unwrap_or_else(|e| e.into_inner());
        let projected = inner
            .used_bytes
            .saturating_add(inner.reserved_bytes)
            .saturating_add(bytes);
        if projected > self.max_size {
            return false;
        }
        inner.reserved_bytes = inner.reserved_bytes.saturating_add(bytes);
        true
    }

    pub fn release_reserved(&self, bytes: u64) {
        let mut inner = self.inner.lock().unwrap_or_else(|e| e.into_inner());
        inner.reserved_bytes = inner.reserved_bytes.saturating_sub(bytes);
    }

    pub fn commit_file_item(&self, item: RoomItem, reserved_bytes: u64) {
        let room_info = {
            let mut inner = self.inner.lock().unwrap_or_else(|e| e.into_inner());
            inner.reserved_bytes = inner.reserved_bytes.saturating_sub(reserved_bytes);
            inner.used_bytes = inner.used_bytes.saturating_add(item.size);
            inner.items.push(item.clone());
            RoomInfo {
                name: self.room_name.clone(),
                expires_at: self.expires_at,
                max_size: self.max_size,
                used_bytes: inner.used_bytes,
            }
        };

        let _ = self.log_tx.send(LogEvent::Uploaded {
            name: item.name.clone(),
            size: item.size,
            device: item.from.device.clone(),
        });
        let _ = self.events_tx.send(ServerEvent::ItemAdd { item });
        let _ = self.events_tx.send(ServerEvent::Room { room: room_info });
    }

    pub fn add_text_item(&self, item: RoomItem) -> Option<RoomItem> {
        let room_info = {
            let mut inner = self.inner.lock().unwrap_or_else(|e| e.into_inner());
            let projected = inner
                .used_bytes
                .saturating_add(inner.reserved_bytes)
                .saturating_add(item.size);
            if projected > self.max_size {
                return None;
            }
            inner.used_bytes = inner.used_bytes.saturating_add(item.size);
            inner.items.push(item.clone());
            RoomInfo {
                name: self.room_name.clone(),
                expires_at: self.expires_at,
                max_size: self.max_size,
                used_bytes: inner.used_bytes,
            }
        };

        let _ = self.log_tx.send(LogEvent::Uploaded {
            name: item.name.clone(),
            size: item.size,
            device: item.from.device.clone(),
        });

        let broadcast_item = if item.burn {
            let mut redacted = item.clone();
            redacted.text = None;
            redacted
        } else {
            item.clone()
        };

        let _ = self
            .events_tx
            .send(ServerEvent::ItemAdd { item: broadcast_item.clone() });
        let _ = self.events_tx.send(ServerEvent::Room { room: room_info });
        Some(broadcast_item)
    }

    pub fn get_item(&self, id: &str) -> Option<RoomItem> {
        let inner = self.inner.lock().unwrap_or_else(|e| e.into_inner());
        inner.items.iter().find(|i| i.id == id).cloned()
    }

    pub fn try_claim_burn(&self, id: &str) -> Option<RoomItem> {
        let mut inner = self.inner.lock().unwrap_or_else(|e| e.into_inner());
        if inner.burning_claims.contains(id) {
            return None;
        }
        let item = inner.items.iter().find(|i| i.id == id)?.clone();
        inner.burning_claims.insert(id.to_string());
        Some(item)
    }

    pub fn release_burn_claim(&self, id: &str) {
        let mut inner = self.inner.lock().unwrap_or_else(|e| e.into_inner());
        inner.burning_claims.remove(id);
    }

    pub fn finalize_burn_item(&self, id: &str) -> Option<RoomItem> {
        let (removed, room_info) = {
            let mut inner = self.inner.lock().unwrap_or_else(|e| e.into_inner());
            inner.burning_claims.remove(id);
            let idx = inner.items.iter().position(|i| i.id == id)?;
            let item = inner.items.remove(idx);
            inner.used_bytes = inner.used_bytes.saturating_sub(item.size);
            let info = RoomInfo {
                name: self.room_name.clone(),
                expires_at: self.expires_at,
                max_size: self.max_size,
                used_bytes: inner.used_bytes,
            };
            (item, info)
        };

        if removed.kind == ItemKind::File {
            let _ = fs::remove_file(self.dir.join(&removed.id));
        }

        let _ = self.log_tx.send(LogEvent::Burned {
            name: removed.name.clone(),
        });
        let _ = self.events_tx.send(ServerEvent::ItemRemove {
            id: removed.id.clone(),
            reason: "burned".to_string(),
        });
        let _ = self.events_tx.send(ServerEvent::Room { room: room_info });
        Some(removed)
    }

    pub fn delete_item(&self, id: &str) -> Option<RoomItem> {
        let (removed, room_info) = {
            let mut inner = self.inner.lock().unwrap_or_else(|e| e.into_inner());
            inner.burning_claims.remove(id);
            let idx = inner.items.iter().position(|i| i.id == id)?;
            let item = inner.items.remove(idx);
            inner.used_bytes = inner.used_bytes.saturating_sub(item.size);
            let info = RoomInfo {
                name: self.room_name.clone(),
                expires_at: self.expires_at,
                max_size: self.max_size,
                used_bytes: inner.used_bytes,
            };
            (item, info)
        };

        if removed.kind == ItemKind::File {
            let _ = fs::remove_file(self.dir.join(&removed.id));
        }

        let _ = self.log_tx.send(LogEvent::Deleted {
            name: removed.name.clone(),
        });
        let _ = self.events_tx.send(ServerEvent::ItemRemove {
            id: removed.id.clone(),
            reason: "deleted".to_string(),
        });
        let _ = self.events_tx.send(ServerEvent::Room { room: room_info });
        Some(removed)
    }

    pub fn register_peer(&self, peer_id: String, device: String) {
        let (is_new, peers) = {
            let mut inner = self.inner.lock().unwrap_or_else(|e| e.into_inner());
            let count = inner.peer_connections.entry(peer_id.clone()).or_insert(0);
            *count += 1;
            let is_new = !inner.peers.contains_key(&peer_id);
            inner.peers.entry(peer_id.clone()).or_insert(Peer {
                peer_id,
                device: device.clone(),
                joined_at: now_ms(),
            });
            let mut peers: Vec<Peer> = inner.peers.values().cloned().collect();
            peers.sort_by_key(|p| p.joined_at);
            (is_new, peers)
        };

        if is_new {
            let _ = self.log_tx.send(LogEvent::Joined { device });
        }
        let _ = self.events_tx.send(ServerEvent::Peers { peers });
    }

    pub fn unregister_peer(&self, peer_id: &str) {
        let peers = {
            let mut inner = self.inner.lock().unwrap_or_else(|e| e.into_inner());
            if let Some(count) = inner.peer_connections.get_mut(peer_id) {
                *count = count.saturating_sub(1);
                if *count == 0 {
                    inner.peer_connections.remove(peer_id);
                    inner.peers.remove(peer_id);
                }
            }
            let mut peers: Vec<Peer> = inner.peers.values().cloned().collect();
            peers.sort_by_key(|p| p.joined_at);
            peers
        };
        let _ = self.events_tx.send(ServerEvent::Peers { peers });
    }

    pub fn item_count(&self) -> usize {
        let inner = self.inner.lock().unwrap_or_else(|e| e.into_inner());
        inner.items.len()
    }
}
