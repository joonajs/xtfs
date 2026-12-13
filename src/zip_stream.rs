use axum::body::Body;
use bytes::Bytes;
use crc32fast::Hasher;
use futures_util::Stream;
use std::collections::HashSet;
use std::path::PathBuf;
use std::pin::Pin;
use std::task::{Context, Poll};
use tokio::io::AsyncReadExt;
use tokio::sync::mpsc;

use crate::room::RoomItem;

const FLAG_DATA_DESCRIPTOR_UTF8: u16 = 0x0008 | 0x0800;
const METHOD_STORE: u16 = 0;

struct CentralDirEntry {
    name_bytes: Vec<u8>,
    crc32: u32,
    size: u64,
    local_offset: u64,
    zip64: bool,
}

fn deduplicate_name(raw: &str, used: &mut HashSet<String>) -> String {
    let base_name = raw.replace(['/', '\\'], "_");
    let key = base_name.to_ascii_lowercase();
    if used.insert(key) {
        return base_name;
    }

    let (stem, ext) = match base_name.rfind('.') {
        Some(idx) if idx > 0 && base_name.len() - idx <= 10 => (&base_name[..idx], &base_name[idx..]),
        _ => (base_name.as_str(), ""),
    };

    let mut counter = 2usize;
    loop {
        let candidate = format!("{stem} ({counter}){ext}");
        let cand_key = candidate.to_ascii_lowercase();
        if used.insert(cand_key) {
            return candidate;
        }
        counter += 1;
    }
}

fn build_local_header(name_bytes: &[u8], zip64: bool) -> Vec<u8> {
    let mut buf = Vec::with_capacity(30 + name_bytes.len());
    buf.extend_from_slice(&0x0403_4b50u32.to_le_bytes());
    buf.extend_from_slice(&(if zip64 { 45u16 } else { 20u16 }).to_le_bytes());
    buf.extend_from_slice(&FLAG_DATA_DESCRIPTOR_UTF8.to_le_bytes());
    buf.extend_from_slice(&METHOD_STORE.to_le_bytes());
    buf.extend_from_slice(&0u16.to_le_bytes()); // mod time
    buf.extend_from_slice(&0u16.to_le_bytes()); // mod date
    buf.extend_from_slice(&0u32.to_le_bytes()); // crc32 (in data descriptor)
    buf.extend_from_slice(&0u32.to_le_bytes()); // compressed size (in data descriptor)
    buf.extend_from_slice(&0u32.to_le_bytes()); // uncompressed size (in data descriptor)
    buf.extend_from_slice(&(name_bytes.len() as u16).to_le_bytes());
    buf.extend_from_slice(&0u16.to_le_bytes()); // extra len
    buf.extend_from_slice(name_bytes);
    buf
}

fn build_data_descriptor(crc32: u32, size: u64, zip64: bool) -> Vec<u8> {
    let mut buf = Vec::with_capacity(if zip64 { 24 } else { 16 });
    buf.extend_from_slice(&0x0807_4b50u32.to_le_bytes());
    buf.extend_from_slice(&crc32.to_le_bytes());
    if zip64 {
        buf.extend_from_slice(&size.to_le_bytes());
        buf.extend_from_slice(&size.to_le_bytes());
    } else {
        let s32 = size as u32;
        buf.extend_from_slice(&s32.to_le_bytes());
        buf.extend_from_slice(&s32.to_le_bytes());
    }
    buf
}

fn build_central_directory(entries: &[CentralDirEntry], cd_offset: u64) -> Vec<u8> {
    let mut cd = Vec::new();
    let mut needs_zip64_eocd = entries.len() >= u16::MAX as usize || cd_offset >= u32::MAX as u64;

    for e in entries {
        let need_size64 = e.zip64 || e.size >= u32::MAX as u64;
        let need_offset64 = e.local_offset >= u32::MAX as u64;
        let mut extra = Vec::new();

        if need_size64 || need_offset64 {
            needs_zip64_eocd = true;
            let mut payload = Vec::new();
            if need_size64 {
                payload.extend_from_slice(&e.size.to_le_bytes()); // uncompressed
                payload.extend_from_slice(&e.size.to_le_bytes()); // compressed
            }
            if need_offset64 {
                payload.extend_from_slice(&e.local_offset.to_le_bytes());
            }
            extra.extend_from_slice(&0x0001u16.to_le_bytes());
            extra.extend_from_slice(&(payload.len() as u16).to_le_bytes());
            extra.extend_from_slice(&payload);
        }

        let ver = if need_size64 || need_offset64 { 45u16 } else { 20u16 };
        let size_field = if need_size64 { u32::MAX } else { e.size as u32 };
        let offset_field = if need_offset64 {
            u32::MAX
        } else {
            e.local_offset as u32
        };

        cd.extend_from_slice(&0x0201_4b50u32.to_le_bytes());
        cd.extend_from_slice(&((3u16 << 8) | ver).to_le_bytes()); // version made by (UNIX)
        cd.extend_from_slice(&ver.to_le_bytes()); // version needed
        cd.extend_from_slice(&FLAG_DATA_DESCRIPTOR_UTF8.to_le_bytes());
        cd.extend_from_slice(&METHOD_STORE.to_le_bytes());
        cd.extend_from_slice(&0u16.to_le_bytes()); // mod time
        cd.extend_from_slice(&0u16.to_le_bytes()); // mod date
        cd.extend_from_slice(&e.crc32.to_le_bytes());
        cd.extend_from_slice(&size_field.to_le_bytes());
        cd.extend_from_slice(&size_field.to_le_bytes());
        cd.extend_from_slice(&(e.name_bytes.len() as u16).to_le_bytes());
        cd.extend_from_slice(&(extra.len() as u16).to_le_bytes());
        cd.extend_from_slice(&0u16.to_le_bytes()); // comment len
        cd.extend_from_slice(&0u16.to_le_bytes()); // disk number start
        cd.extend_from_slice(&0u16.to_le_bytes()); // internal attrs
        cd.extend_from_slice(&0u32.to_le_bytes()); // external attrs
        cd.extend_from_slice(&offset_field.to_le_bytes());
        cd.extend_from_slice(&e.name_bytes);
        cd.extend_from_slice(&extra);
    }

    let cd_size = cd.len() as u64;
    if cd_size >= u32::MAX as u64 {
        needs_zip64_eocd = true;
    }

    if needs_zip64_eocd {
        let zip64_eocd_offset = cd_offset.saturating_add(cd_size);
        let count64 = entries.len() as u64;

        // Zip64 End of Central Directory Record
        cd.extend_from_slice(&0x0606_4b50u32.to_le_bytes());
        cd.extend_from_slice(&44u64.to_le_bytes()); // remaining size
        cd.extend_from_slice(&45u16.to_le_bytes()); // version made by
        cd.extend_from_slice(&45u16.to_le_bytes()); // version needed
        cd.extend_from_slice(&0u32.to_le_bytes()); // disk num
        cd.extend_from_slice(&0u32.to_le_bytes()); // cd start disk
        cd.extend_from_slice(&count64.to_le_bytes());
        cd.extend_from_slice(&count64.to_le_bytes());
        cd.extend_from_slice(&cd_size.to_le_bytes());
        cd.extend_from_slice(&cd_offset.to_le_bytes());

        // Zip64 End of Central Directory Locator
        cd.extend_from_slice(&0x0706_4b50u32.to_le_bytes());
        cd.extend_from_slice(&0u32.to_le_bytes()); // disk with zip64 eocd
        cd.extend_from_slice(&zip64_eocd_offset.to_le_bytes());
        cd.extend_from_slice(&1u32.to_le_bytes()); // total disks
    }

    let count16 = if entries.len() >= u16::MAX as usize {
        u16::MAX
    } else {
        entries.len() as u16
    };
    let cd_size32 = if cd_size >= u32::MAX as u64 {
        u32::MAX
    } else {
        cd_size as u32
    };
    let cd_offset32 = if cd_offset >= u32::MAX as u64 {
        u32::MAX
    } else {
        cd_offset as u32
    };

    // Standard End of Central Directory Record
    cd.extend_from_slice(&0x0605_4b50u32.to_le_bytes());
    cd.extend_from_slice(&0u16.to_le_bytes()); // disk num
    cd.extend_from_slice(&0u16.to_le_bytes()); // cd start disk
    cd.extend_from_slice(&count16.to_le_bytes());
    cd.extend_from_slice(&count16.to_le_bytes());
    cd.extend_from_slice(&cd_size32.to_le_bytes());
    cd.extend_from_slice(&cd_offset32.to_le_bytes());
    cd.extend_from_slice(&0u16.to_le_bytes()); // comment len

    cd
}

struct ChannelStream {
    rx: mpsc::Receiver<Result<Bytes, std::io::Error>>,
}

impl Stream for ChannelStream {
    type Item = Result<Bytes, std::io::Error>;

    fn poll_next(mut self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<Option<Self::Item>> {
        self.rx.poll_recv(cx)
    }
}

pub fn stream_zip_body(dir: PathBuf, items: Vec<RoomItem>) -> Body {
    let (tx, rx) = mpsc::channel::<Result<Bytes, std::io::Error>>(4);

    tokio::spawn(async move {
        let mut used_names = HashSet::new();
        let mut entries = Vec::with_capacity(items.len());
        let mut offset: u64 = 0;

        for item in items {
            let path = dir.join(&item.id);
            let Ok(mut file) = tokio::fs::File::open(&path).await else {
                continue;
            };
            let meta_len = file.metadata().await.map(|m| m.len()).unwrap_or(item.size);
            let zip64 = meta_len >= u32::MAX as u64;

            let unique_name = deduplicate_name(&item.name, &mut used_names);
            let name_bytes = unique_name.into_bytes();
            let local_offset = offset;

            let local_hdr = build_local_header(&name_bytes, zip64);
            offset = offset.saturating_add(local_hdr.len() as u64);
            if tx.send(Ok(Bytes::from(local_hdr))).await.is_err() {
                return;
            }

            let mut hasher = Hasher::new();
            let mut written: u64 = 0;
            let mut buf = vec![0u8; 64 * 1024];

            loop {
                match file.read(&mut buf).await {
                    Ok(0) => break,
                    Ok(n) => {
                        let slice = &buf[..n];
                        hasher.update(slice);
                        written = written.saturating_add(n as u64);
                        offset = offset.saturating_add(n as u64);
                        if tx.send(Ok(Bytes::copy_from_slice(slice))).await.is_err() {
                            return;
                        }
                    }
                    Err(err) => {
                        let _ = tx.send(Err(err)).await;
                        return;
                    }
                }
            }

            let crc32 = hasher.finalize();
            let dd = build_data_descriptor(crc32, written, zip64);
            offset = offset.saturating_add(dd.len() as u64);
            if tx.send(Ok(Bytes::from(dd))).await.is_err() {
                return;
            }

            entries.push(CentralDirEntry {
                name_bytes,
                crc32,
                size: written,
                local_offset,
                zip64,
            });
        }

        let cd = build_central_directory(&entries, offset);
        let _ = tx.send(Ok(Bytes::from(cd))).await;
    });

    Body::from_stream(ChannelStream { rx })
}
