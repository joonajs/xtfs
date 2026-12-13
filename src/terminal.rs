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
    let total = d.as_secs();
    if total == 0 {
        return "0s".to_string();
    }
    let days = total / 86_400;
    let hours = (total % 86_400) / 3600;
    let mins = (total % 3600) / 60;
    let secs = total % 60;

    let mut parts = Vec::new();
    if days > 0 {
        parts.push(format!("{days}d"));
    }
    if hours > 0 {
        parts.push(format!("{hours}h"));
    }
    if mins > 0 {
        parts.push(format!("{mins}m"));
    }
    if secs > 0 && days == 0 {
        parts.push(format!("{secs}s"));
    }
    parts.join(" ")
}

pub struct BannerInfo<'a> {
    pub room_name: &'a str,
    pub lan_urls: &'a [String],
    pub mdns_url: Option<&'a str>,
    pub local_url: &'a str,
    pub primary_url: &'a str,
    pub pin: Option<&'a str>,
    pub ttl: Option<Duration>,
    pub max_size: u64,
    pub bearer_key: Option<&'a str>,
    pub admin_key: Option<&'a str>,
    pub read_only: bool,
    pub allow_remote_destroy: bool,
    pub tls: bool,
    pub self_signed_tls: bool,
}

pub fn print_banner(info: &BannerInfo<'_>) {
    println!();
    println!("  {BOLD}{MAGENTA}xtfs{RESET} {DIM}·{RESET} {BOLD}{}{RESET}", info.room_name);
    println!();

    for url in info.lan_urls {
        println!("  {GREEN}➜{RESET}  {BOLD}{CYAN}{url}{RESET}");
    }
    if let Some(mdns) = info.mdns_url {
        println!("  {GREEN}➜{RESET}  {BOLD}{CYAN}{mdns}{RESET} {DIM}(mDNS){RESET}");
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
    let mut flags = Vec::new();
    if info.tls {
        flags.push(if info.self_signed_tls {
            "HTTPS (self-signed)"
        } else {
            "HTTPS"
        });
    }
    if info.read_only {
        flags.push("read-only");
    }
    if !info.allow_remote_destroy {
        flags.push("no-remote-destroy");
    }
    let flags_str = if flags.is_empty() {
        String::new()
    } else {
        format!("  [{}]", flags.join(", "))
    };

    println!(
        "  {DIM}Quota: {}  TTL: {ttl_str}{flags_str}{RESET}",
        format_bytes(info.max_size)
    );

    let curl_base = info
        .lan_urls
        .first()
        .map(|u| u.split('?').next().unwrap_or(u.as_str()))
        .unwrap_or_else(|| info.local_url.split('?').next().unwrap_or(info.local_url));
    let curl_tls_flag = if info.self_signed_tls { "-k " } else { "" };

    if let Some(admin) = info.admin_key.filter(|_| info.read_only) {
        println!(
            "  {DIM}Host upload: curl {curl_tls_flag}-T file.txt -H \"Authorization: Bearer {admin}\" {curl_base}/api/files/file.txt{RESET}"
        );
    } else if let Some(key) = info.bearer_key {
        println!(
            "  {DIM}curl {curl_tls_flag}-T file.txt -H \"Authorization: Bearer {key}\" {curl_base}/api/files/file.txt{RESET}"
        );
    } else {
        println!("  {DIM}curl {curl_tls_flag}-T file.txt {curl_base}/api/files/file.txt{RESET}");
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
        LogEvent::Cleared { count } => {
            println!(
                "  {DIM}× {count} {} cleared{RESET}",
                if *count == 1 { "item" } else { "items" }
            );
        }
        LogEvent::TtlExtended { add_secs } => {
            println!(
                "  {YELLOW}⏱{RESET} {DIM}TTL extended by {}{RESET}",
                format_duration_short(Duration::from_secs(*add_secs))
            );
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
