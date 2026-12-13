use mdns_sd::{ServiceDaemon, ServiceInfo};
use std::collections::HashMap;
use std::net::{IpAddr, Ipv4Addr};

pub fn sanitize_mdns_label(room_name: &str) -> String {
    let mut out = String::new();
    let mut prev_dash = false;
    for ch in room_name.to_ascii_lowercase().chars() {
        if ch.is_ascii_alphanumeric() {
            out.push(ch);
            prev_dash = false;
        } else if (ch == '-' || ch == '_' || ch == ' ') && !prev_dash && !out.is_empty() {
            out.push('-');
            prev_dash = true;
        }
    }
    let trimmed = out.trim_matches('-');
    let capped: String = trimmed.chars().take(63).collect();
    let final_label = capped.trim_matches('-');
    if final_label.is_empty() {
        "xtfs".to_string()
    } else {
        final_label.to_string()
    }
}

pub struct MdnsGuard {
    daemon: Option<ServiceDaemon>,
    fullname: String,
    pub hostname: String,
}

impl MdnsGuard {
    pub fn start(room_name: &str, port: u16, ips: &[Ipv4Addr], tls: bool) -> Option<Self> {
        if ips.is_empty() {
            return None;
        }

        let label = sanitize_mdns_label(room_name);
        let hostname = format!("{label}.local");
        let host_fqdn = format!("{hostname}.");
        let service_type = if tls {
            "_https._tcp.local."
        } else {
            "_http._tcp.local."
        };

        let daemon = ServiceDaemon::new().ok()?;
        let ip_addrs: Vec<IpAddr> = ips.iter().copied().map(IpAddr::V4).collect();
        let mut props = HashMap::new();
        props.insert("room".to_string(), room_name.to_string());
        props.insert("app".to_string(), "xtfs".to_string());

        let info = ServiceInfo::new(
            service_type,
            &format!("xtfs-{label}"),
            &host_fqdn,
            ip_addrs.as_slice(),
            port,
            Some(props),
        )
        .ok()?;

        let fullname = info.get_fullname().to_string();
        if daemon.register(info).is_err() {
            let _ = daemon.shutdown();
            return None;
        }

        Some(Self {
            daemon: Some(daemon),
            fullname,
            hostname,
        })
    }

    pub fn stop(&mut self) {
        if let Some(daemon) = self.daemon.take() {
            let _ = daemon.unregister(&self.fullname);
            let _ = daemon.shutdown();
        }
    }
}

impl Drop for MdnsGuard {
    fn drop(&mut self) {
        self.stop();
    }
}
