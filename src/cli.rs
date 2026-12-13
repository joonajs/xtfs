use clap::Parser;
use std::path::PathBuf;
use std::time::Duration;

#[derive(Parser, Debug, Clone)]
#[command(
    name = "xtfs",
    version,
    about = "Ephemeral LAN drop room — share files, text, and links with zero footprint"
)]
pub struct CliArgs {
    /// Port to listen on (0 for random, busy ports try +1..+20)
    #[arg(short, long, default_value_t = 9501)]
    pub port: u16,

    /// Host interface to bind to
    #[arg(long, default_value = "0.0.0.0")]
    pub host: String,

    /// Preferred LAN IPv4 address for share links and QR code
    #[arg(long)]
    pub ip: Option<String>,

    /// Preferred network interface name (or substring) for share links and QR code
    #[arg(long)]
    pub interface: Option<String>,

    /// Auto-destroy room after duration (e.g. 90s, 30m, 2h, 1d)
    #[arg(long)]
    pub ttl: Option<String>,

    /// Total room storage quota (e.g. 500MB, 4GB)
    #[arg(long, default_value = "4GB")]
    pub max_size: String,

    /// Enable 6-digit PIN entry (auto-generated if no value given)
    #[arg(long, num_args = 0..=1, default_missing_value = "auto", value_name = "PIN")]
    pub pin: Option<String>,

    /// Disable room key authentication (for trusted LAN / local dev)
    #[arg(long)]
    pub no_key: bool,

    /// Prevent guests from uploading, posting text, deleting items, or extending TTL
    #[arg(long)]
    pub read_only: bool,

    /// Prevent guests from destroying the room remotely via the web UI or API
    #[arg(long)]
    pub no_remote_destroy: bool,

    /// Enable HTTPS with an ephemeral self-signed certificate
    #[arg(long)]
    pub tls: bool,

    /// Path to PEM certificate file for HTTPS (requires --tls-key)
    #[arg(long, requires = "tls_key")]
    pub tls_cert: Option<PathBuf>,

    /// Path to PEM private key file for HTTPS (requires --tls-cert)
    #[arg(long, requires = "tls_cert")]
    pub tls_key: Option<PathBuf>,

    /// Disable mDNS (.local) service advertisement on the LAN
    #[arg(long)]
    pub no_mdns: bool,

    /// Open the room URL in the default browser on startup
    #[arg(long)]
    pub open: bool,

    /// Override the random room name
    #[arg(long)]
    pub name: Option<String>,
}

pub fn validate_pin(raw: &str) -> Result<String, String> {
    let trimmed = raw.trim();
    if trimmed == "auto" {
        return Ok("auto".to_string());
    }
    if trimmed.len() == 6 && trimmed.bytes().all(|b| b.is_ascii_digit()) {
        return Ok(trimmed.to_string());
    }
    Err(format!(
        "PIN must be exactly 6 numeric digits (got '{raw}'), or omit the value for an auto-generated PIN"
    ))
}

pub fn parse_duration(input: &str) -> Result<Duration, String> {
    let s = input.trim().to_ascii_lowercase();
    if s.is_empty() {
        return Err("Duration cannot be empty".into());
    }

    let split_idx = s
        .find(|c: char| !c.is_ascii_digit())
        .unwrap_or(s.len());
    let num_part = &s[..split_idx];
    let unit_part = s[split_idx..].trim();

    let value: u64 = num_part
        .parse()
        .map_err(|_| format!("Invalid duration number in '{input}'"))?;
    if value == 0 {
        return Err("Duration must be greater than 0".into());
    }

    let secs = match unit_part {
        "" | "s" | "sec" | "secs" => value,
        "m" | "min" | "mins" => value.saturating_mul(60),
        "h" | "hr" | "hrs" => value.saturating_mul(3600),
        "d" | "day" | "days" => value.saturating_mul(86_400),
        _ => return Err(format!("Unknown duration unit '{unit_part}' (use s, m, h, d)")),
    };

    Ok(Duration::from_secs(secs))
}

pub fn parse_byte_size(input: &str) -> Result<u64, String> {
    let s = input.trim().to_ascii_uppercase();
    if s.is_empty() {
        return Err("Size cannot be empty".into());
    }

    let split_idx = s
        .find(|c: char| !c.is_ascii_digit() && c != '.')
        .unwrap_or(s.len());
    let num_part = &s[..split_idx];
    let unit_part = s[split_idx..].trim();

    let value: f64 = num_part
        .parse()
        .map_err(|_| format!("Invalid size number in '{input}'"))?;
    if !value.is_finite() || value <= 0.0 {
        return Err("Size must be greater than 0".into());
    }

    let mult: u64 = match unit_part {
        "" | "B" => 1,
        "K" | "KB" | "KIB" => 1024,
        "M" | "MB" | "MIB" => 1024 * 1024,
        "G" | "GB" | "GIB" => 1024 * 1024 * 1024,
        "T" | "TB" | "TIB" => 1024_u64 * 1024 * 1024 * 1024,
        _ => return Err(format!("Unknown size unit '{unit_part}' (use B, KB, MB, GB, TB)")),
    };

    Ok((value * (mult as f64)) as u64)
}
