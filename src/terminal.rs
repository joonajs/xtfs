use qrcode::render::unicode;
use qrcode::QrCode;
use std::time::Duration;

use crate::room::LogEvent;

const RESET: &str = "\x1b[0m";
const BOLD: &str = "\x1b[1m";
const DIM: &str = "\x1b[2m";
const CYAN: &str = "\x1b[36m";
const GREEN: &str = "\x1b[32m";
const YELLOW: &str = "\x1b[33m";
const MAGENTA: &str = "\x1b[35m";
const RED: &str = "\x1b[31m";

pub fn format_bytes(bytes: u64) -> String {
    if bytes == 0 {
        return "0 B".to_string();
    }
    const UNITS: &[&str] = &["B", "KB", "MB", "GB", "TB"];
    let mut val = bytes as f64;
    let mut idx = 0;
    while val >= 1024.0 && idx < UNITS.len() - 1 {
        val /= 1024.0;
        idx += 1;
    }
    if idx == 0 {
        format!("{bytes} B")
    } else if val >= 100.0 {
        format!("{val:.0} {}", UNITS[idx])
    } else if val >= 10.0 {
        format!("{val:.1} {}", UNITS[idx])
    } else {
        format!("{val:.2} {}", UNITS[idx])
    }
}

pub fn format_duration_short(d: Duration) -> String {
    let secs = d.as_secs();
    if secs < 60 {
        format!("{secs}s")
    } else if secs < 3600 {
        format!("{}m", secs / 60)
    } else {
        format!("{}h", secs / 3600)
    }
}

pub struct BannerInfo<'a> {
    pub room_name: &'a str,
    pub lan_urls: &'a [String],
    pub local_url: &'a str,
    pub primary_url: &'a str,
    pub pin: Option<&'a str>,
    pub ttl: Option<Duration>,
    pub max_size: u64,
    pub bearer_key: Option<&'a str>,
}

pub fn print_banner(info: &BannerInfo<'_>) {
    println!();
    println!("  {BOLD}{MAGENTA}xtfs{RESET} {DIM}·{RESET} {BOLD}{}{RESET}", info.room_name);
    println!();

    for url in info.lan_urls {
        println!("  {GREEN}➜{RESET}  {BOLD}{CYAN}{url}{RESET}");
    }
    println!("  {DIM}➜  {}{RESET}", info.local_url);

    if let Ok(code) = QrCode::new(info.primary_url.as_bytes()) {
        let qr = code
            .render::<unicode::Dense1x2>()
            .dark_color(unicode::Dense1x2::Light)
            .light_color(unicode::Dense1x2::Dark)
            .quiet_zone(true)
            .build();
        println!();
        for line in qr.lines() {
            println!("  {line}");
        }
    }

    println!();
    if let Some(pin_code) = info.pin {
        println!("  {YELLOW}PIN:{RESET}    {BOLD}{pin_code}{RESET}");
    }

    let ttl_str = info
        .ttl
        .map(format_duration_short)
        .unwrap_or_else(|| "none".to_string());
    println!(
        "  {DIM}Quota: {}  TTL: {ttl_str}{RESET}",
        format_bytes(info.max_size)
    );

    let curl_base = info
        .lan_urls
        .first()
        .map(|u| u.split('?').next().unwrap_or(u.as_str()))
        .unwrap_or_else(|| info.local_url.split('?').next().unwrap_or(info.local_url));

    if let Some(key) = info.bearer_key {
        println!(
            "  {DIM}curl -T file.txt -H \"Authorization: Bearer {key}\" {curl_base}/api/files/file.txt{RESET}"
        );
    } else {
        println!("  {DIM}curl -T file.txt {curl_base}/api/files/file.txt{RESET}");
    }

    println!();
    println!("  {DIM}Ctrl+C to destroy the room{RESET}");
    println!();
}

pub fn print_log_event(ev: &LogEvent) {
    match ev {
        LogEvent::Joined { device } => {
            println!("  {GREEN}+{RESET} {device} {DIM}joined{RESET}");
        }
        LogEvent::Uploaded { name, size, device } => {
            println!(
                "  {CYAN}↑{RESET} {name} {DIM}{} from {device}{RESET}",
                format_bytes(*size)
            );
        }
        LogEvent::Downloaded { name } => {
            println!("  {MAGENTA}↓{RESET} {name} {DIM}downloaded{RESET}");
        }
        LogEvent::Burned { name } => {
            println!("  {RED}🔥{RESET} {name} {DIM}burned{RESET}");
        }
        LogEvent::Deleted { name } => {
            println!("  {DIM}× {name} deleted{RESET}");
        }
    }
}

pub fn print_destroyed(items_wiped: usize) {
    println!();
    println!(
        "  {RED}🔥 Room destroyed{RESET} {DIM}— {items_wiped} {} wiped{RESET}",
        if items_wiped == 1 { "item" } else { "items" }
    );
}
