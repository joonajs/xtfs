use if_addrs::IfAddr;
use std::net::Ipv4Addr;

const VIRTUAL_PREFIXES: &[&str] = &[
    "veth", "docker", "br-", "virbr", "vmnet", "vboxnet", "tun", "tap", "tailscale", "wg",
    "zt", "utun", "llw", "awdl", "lo",
];

fn is_virtual_iface(name: &str) -> bool {
    let lower = name.to_ascii_lowercase();
    if VIRTUAL_PREFIXES.iter().any(|p| lower.starts_with(p)) {
        return true;
    }
    lower.contains("hyper-v")
        || lower.contains("wsl")
        || lower.contains("virtual")
        || lower.contains("loopback")
}

fn lan_priority(ip: Ipv4Addr) -> u8 {
    let [a, b, _, _] = ip.octets();
    if a == 192 && b == 168 {
        1
    } else if a == 10 {
        2
    } else if a == 172 && (16..=31).contains(&b) {
        3
    } else {
        10
    }
}

pub fn get_lan_addresses() -> Vec<Ipv4Addr> {
    let Ok(ifaces) = if_addrs::get_if_addrs() else {
        return Vec::new();
    };

    let mut candidates: Vec<(u8, Ipv4Addr)> = Vec::new();

    for iface in ifaces {
        if iface.is_loopback() || is_virtual_iface(&iface.name) {
            continue;
        }
        if let IfAddr::V4(v4) = iface.addr {
            let ip = v4.ip;
            if ip.is_loopback() || ip.is_link_local() || ip.is_unspecified() {
                continue;
            }
            candidates.push((lan_priority(ip), ip));
        }
    }

    candidates.sort_by_key(|(prio, ip)| (*prio, *ip));
    let mut out = Vec::with_capacity(candidates.len());
    for (_, ip) in candidates {
        if !out.contains(&ip) {
            out.push(ip);
        }
    }
    out
}
