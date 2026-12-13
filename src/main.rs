use clap::Parser;
use std::process;
use xtfs::cli::{parse_byte_size, parse_duration, CliArgs};
use xtfs::terminal::{print_banner, print_destroyed, print_log_event, BannerInfo};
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

    let config = RoomConfig {
        port: args.port,
        host: args.host,
        ttl,
        max_size,
        pin: args.pin,
        no_key: args.no_key,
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
        local_url: &handle.local_url,
        primary_url: &handle.url,
        pin: handle.pin.as_deref(),
        ttl,
        max_size,
        bearer_key: bearer,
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
        _ = async {
            if let Some(d) = ttl {
                tokio::time::sleep(d).await;
            } else {
                std::future::pending::<()>().await;
            }
        } => {}
    }

    log_task.abort();
    let wiped = handle.close().await;
    print_destroyed(wiped);
}
