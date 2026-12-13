use if_addrs::IfAddr;
use std::net::Ipv4Addr;

const VIRTUAL_PREFIXES: &[&str] = &[
    "veth", "docker", "br-", "virbr", "vmnet", "vboxnet", "tun", "tap", "tailscale", "wg",
    "zt", "utun", "llw", "awdl", "lo",
];

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct LanInterface {
    pub name: String,
    pub ip: Ipv4Addr,
}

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

pub fn get_lan_interfaces(interface_filter: Option<&str>) -> Vec<LanInterface> {
    let Ok(ifaces) = if_addrs::get_if_addrs() else {
        return Vec::new();
    };

    let filter_lower = interface_filter
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_ascii_lowercase);

    let mut candidates: Vec<(u8, Ipv4Addr, String)> = Vec::new();

    for iface in ifaces {
        if iface.is_loopback() {
            continue;
        }
        if let Some(ref f) = filter_lower {
            if !iface.name.to_ascii_lowercase().contains(f) {
                continue;
            }
        } else if is_virtual_iface(&iface.name) {
            continue;
        }
        if let IfAddr::V4(v4) = iface.addr {
            let ip = v4.ip;
            if ip.is_loopback() || ip.is_link_local() || ip.is_unspecified() {
                continue;
            }
            candidates.push((lan_priority(ip), ip, iface.name));
        }
    }

    candidates.sort_by(|(p1, ip1, n1), (p2, ip2, n2)| {
        p1.cmp(p2).then_with(|| ip1.cmp(ip2)).then_with(|| n1.cmp(n2))
    });

    let mut out: Vec<LanInterface> = Vec::with_capacity(candidates.len());
    for (_, ip, name) in candidates {
        if !out.iter().any(|entry| entry.ip == ip) {
            out.push(LanInterface { name, ip });
        }
    }
    out
}

pub fn get_lan_addresses() -> Vec<Ipv4Addr> {
    get_lan_interfaces(None)
        .into_iter()
        .map(|entry| entry.ip)
        .collect()
}
