use axum::{extract::ConnectInfo, Router};
use hyper::body::Incoming;
use hyper::server::conn::http1;
use hyper::service::service_fn;
use hyper_util::rt::TokioIo;
use rcgen::{CertificateParams, DistinguishedName, DnType, KeyPair, SanType};
use rustls::pki_types::{CertificateDer, PrivateKeyDer};
use rustls::ServerConfig;
use std::fs::File;
use std::io::{self, BufReader};
use std::net::{IpAddr, Ipv4Addr, Ipv6Addr};
use std::path::{Path, PathBuf};
use std::sync::Arc;
use tokio::net::TcpListener;
use tokio::sync::oneshot;
use tokio_rustls::TlsAcceptor;
use tower::ServiceExt;

#[allow(deprecated)]
fn ring_provider() -> Arc<rustls::crypto::CryptoProvider> {
    Arc::new(rustls::crypto::ring::default_provider())
}

#[derive(Debug, Clone, Default)]
pub enum TlsConfig {
    #[default]
    Disabled,
    SelfSigned,
    Custom {
        cert_path: PathBuf,
        key_path: PathBuf,
    },
}

impl TlsConfig {
    pub fn is_enabled(&self) -> bool {
        !matches!(self, TlsConfig::Disabled)
    }

    pub fn is_self_signed(&self) -> bool {
        matches!(self, TlsConfig::SelfSigned)
    }
}

pub fn build_tls_acceptor(
    config: &TlsConfig,
    room_name: &str,
    lan_ips: &[Ipv4Addr],
    mdns_hostname: Option<&str>,
) -> io::Result<Option<TlsAcceptor>> {
    match config {
        TlsConfig::Disabled => Ok(None),
        TlsConfig::SelfSigned => {
            let (certs, key) = generate_self_signed(room_name, lan_ips, mdns_hostname)?;
            let mut server_cfg = ServerConfig::builder_with_provider(ring_provider())
                .with_safe_default_protocol_versions()
                .map_err(|e| io::Error::new(io::ErrorKind::InvalidInput, format!("TLS protocol error: {e}")))?
                .with_no_client_auth()
                .with_single_cert(certs, key)
                .map_err(|e| io::Error::new(io::ErrorKind::InvalidInput, format!("TLS config error: {e}")))?;
            server_cfg.alpn_protocols = vec![b"http/1.1".to_vec()];
            Ok(Some(TlsAcceptor::from(Arc::new(server_cfg))))
        }
        TlsConfig::Custom {
            cert_path,
            key_path,
        } => {
            let (certs, key) = load_pem_files(cert_path, key_path)?;
            let mut server_cfg = ServerConfig::builder_with_provider(ring_provider())
                .with_safe_default_protocol_versions()
                .map_err(|e| io::Error::new(io::ErrorKind::InvalidInput, format!("TLS protocol error: {e}")))?
                .with_no_client_auth()
                .with_single_cert(certs, key)
                .map_err(|e| io::Error::new(io::ErrorKind::InvalidInput, format!("TLS cert/key mismatch: {e}")))?;
            server_cfg.alpn_protocols = vec![b"http/1.1".to_vec()];
            Ok(Some(TlsAcceptor::from(Arc::new(server_cfg))))
        }
    }
}

fn generate_self_signed(
    room_name: &str,
    lan_ips: &[Ipv4Addr],
    mdns_hostname: Option<&str>,
) -> io::Result<(Vec<CertificateDer<'static>>, PrivateKeyDer<'static>)> {
    let mut params = CertificateParams::default();
    let mut dn = DistinguishedName::new();
    dn.push(DnType::CommonName, format!("xtfs-{room_name}"));
    params.distinguished_name = dn;

    params.subject_alt_names = vec![
        SanType::DnsName(
            "localhost"
                .try_into()
                .map_err(|e| io::Error::other(format!("Invalid DNS SAN: {e}")))?,
        ),
        SanType::IpAddress(IpAddr::V4(Ipv4Addr::LOCALHOST)),
        SanType::IpAddress(IpAddr::V6(Ipv6Addr::LOCALHOST)),
    ];

    for &ip in lan_ips {
        params.subject_alt_names.push(SanType::IpAddress(IpAddr::V4(ip)));
    }

    if let Some(host) = mdns_hostname {
        if let Ok(dns) = host.trim_end_matches('.').try_into() {
            params.subject_alt_names.push(SanType::DnsName(dns));
        }
    }

    let key_pair = KeyPair::generate()
        .map_err(|e| io::Error::other(format!("Failed generating TLS keypair: {e}")))?;
    let cert = params
        .self_signed(&key_pair)
        .map_err(|e| io::Error::other(format!("Failed generating self-signed cert: {e}")))?;

    let cert_der = cert.der().clone();
    let key_der = PrivateKeyDer::Pkcs8(key_pair.serialize_der().into());
    Ok((vec![cert_der], key_der))
}

fn load_pem_files(
    cert_path: &Path,
    key_path: &Path,
) -> io::Result<(Vec<CertificateDer<'static>>, PrivateKeyDer<'static>)> {
    let cert_file = File::open(cert_path).map_err(|e| {
        io::Error::new(
            e.kind(),
            format!("Failed to open TLS certificate '{}': {e}", cert_path.display()),
        )
    })?;
    let mut cert_reader = BufReader::new(cert_file);
    let certs: Vec<CertificateDer<'static>> = rustls_pemfile::certs(&mut cert_reader)
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| {
            io::Error::new(
                io::ErrorKind::InvalidData,
                format!("Invalid PEM certificate '{}': {e}", cert_path.display()),
            )
        })?;
    if certs.is_empty() {
        return Err(io::Error::new(
            io::ErrorKind::InvalidData,
            format!("No certificates found in '{}'", cert_path.display()),
        ));
    }

    let key_file = File::open(key_path).map_err(|e| {
        io::Error::new(
            e.kind(),
            format!("Failed to open TLS private key '{}': {e}", key_path.display()),
        )
    })?;
    let mut key_reader = BufReader::new(key_file);
    let key = rustls_pemfile::private_key(&mut key_reader)
        .map_err(|e| {
            io::Error::new(
                io::ErrorKind::InvalidData,
                format!("Invalid PEM private key '{}': {e}", key_path.display()),
            )
        })?
        .ok_or_else(|| {
            io::Error::new(
                io::ErrorKind::InvalidData,
                format!("No private key found in '{}'", key_path.display()),
            )
        })?;

    Ok((certs, key))
}

pub async fn serve_https(
    listener: TcpListener,
    acceptor: TlsAcceptor,
    router: Router,
    mut shutdown_rx: oneshot::Receiver<()>,
) {
    loop {
        tokio::select! {
            _ = &mut shutdown_rx => {
                break;
            }
            accepted = listener.accept() => {
                let Ok((tcp_stream, peer_addr)) = accepted else {
                    continue;
                };
                let acceptor = acceptor.clone();
                let router = router.clone();
                tokio::spawn(async move {
                    let Ok(tls_stream) = acceptor.accept(tcp_stream).await else {
                        return;
                    };
                    let io = TokioIo::new(tls_stream);
                    let svc = service_fn(move |mut req: hyper::Request<Incoming>| {
                        let router = router.clone();
                        async move {
                            req.extensions_mut().insert(ConnectInfo(peer_addr));
                            let axum_req = req.map(axum::body::Body::new);
                            router.oneshot(axum_req).await
                        }
                    });

                    let _ = http1::Builder::new()
                        .serve_connection(io, svc)
                        .with_upgrades()
                        .await;
                });
            }
        }
    }
}
