use clap::Parser;
use std::process;
use xtfs::cli::{parse_byte_size, parse_duration, validate_pin, CliArgs};
use xtfs::terminal::{print_banner, print_destroyed, print_log_event, BannerInfo};
use xtfs::tls::TlsConfig;
use xtfs::{start_room, RoomConfig};

async fn wait_for_shutdown_signal() {
    #[cfg(unix)]
    {
        use tokio::signal::unix::{signal, SignalKind};
        let mut sigterm = signal(SignalKind::terminate()).ok();
        let mut sighup = signal(SignalKind::hangup()).ok();
        tokio::select! {
            _ = tokio::signal::ctrl_c() => {}
            _ = async {
                if let Some(s) = sigterm.as_mut() { s.recv().await; }
                else { std::future::pending::<()>().await; }
            } => {}
            _ = async {
                if let Some(s) = sighup.as_mut() { s.recv().await; }
                else { std::future::pending::<()>().await; }
            } => {}
        }
    }

    #[cfg(not(unix))]
    {
        let _ = tokio::signal::ctrl_c().await;
    }
}

#[tokio::main]
async fn main() {
    let args = CliArgs::parse();

    let ttl = match args.ttl.as_deref() {
        Some(raw) => match parse_duration(raw) {
            Ok(d) => Some(d),
            Err(err) => {
                eprintln!("Error in --ttl: {err}");
                process::exit(2);
            }
        },
        None => None,
    };

    let max_size = match parse_byte_size(&args.max_size) {
        Ok(s) => s,
        Err(err) => {
            eprintln!("Error in --max-size: {err}");
            process::exit(2);
        }
    };

    let pin = match args.pin.as_deref() {
        Some(raw) => match validate_pin(raw) {
            Ok(p) => Some(p),
            Err(err) => {
                eprintln!("Error in --pin: {err}");
                process::exit(2);
            }
        },
        None => None,
    };

    let tls = match (args.tls_cert, args.tls_key, args.tls) {
        (Some(cert_path), Some(key_path), _) => TlsConfig::Custom {
            cert_path,
            key_path,
        },
        (_, _, true) => TlsConfig::SelfSigned,
        _ => TlsConfig::Disabled,
    };

    let config = RoomConfig {
        port: args.port,
        host: args.host,
        ip: args.ip,
        interface: args.interface,
        ttl,
        max_size,
        pin,
        no_key: args.no_key,
        read_only: args.read_only,
        no_remote_destroy: args.no_remote_destroy,
        tls,
        mdns: !args.no_mdns,
        name: args.name,
    };

    let handle = match start_room(config).await {
        Ok(h) => h,
        Err(err) => {
            eprintln!("Failed to start xtfs: {err}");
            process::exit(1);
        }
    };

    let bearer = if handle.key.is_empty() {
        None
    } else {
        Some(handle.key.as_str())
    };

    print_banner(&BannerInfo {
        room_name: &handle.room_name,
        lan_urls: &handle.lan_urls,
        mdns_url: handle.mdns_url.as_deref(),
        local_url: &handle.local_url,
        primary_url: &handle.url,
        pin: handle.pin.as_deref(),
        ttl,
        max_size,
        bearer_key: bearer,
        admin_key: Some(handle.admin_key.as_str()),
        read_only: handle.state.read_only,
        allow_remote_destroy: handle.state.allow_remote_destroy,
        tls: handle.tls,
        self_signed_tls: handle.self_signed_tls,
    });

    if args.open {
        let _ = open::that(&handle.local_url);
    }

    let mut log_rx = handle.subscribe_logs();
    let log_task = tokio::spawn(async move {
        while let Ok(ev) = log_rx.recv().await {
            print_log_event(&ev);
        }
    });

    // Second Ctrl+C force exits immediately
    tokio::spawn(async {
        if tokio::signal::ctrl_c().await.is_ok() && tokio::signal::ctrl_c().await.is_ok() {
            process::exit(130);
        }
    });

    tokio::select! {
        _ = wait_for_shutdown_signal() => {}
        _ = handle.wait_destroyed() => {}
    }

    log_task.abort();
    let wiped = handle.close().await;
    print_destroyed(wiped);
}
