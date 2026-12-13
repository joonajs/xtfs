use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
use percent_encoding::{percent_decode_str, utf8_percent_encode, NON_ALPHANUMERIC};
use rand::Rng;
use rand::RngCore;
use std::collections::HashMap;
use std::net::IpAddr;
use std::sync::Mutex;
use std::time::{Duration, Instant};
use subtle::ConstantTimeEq;

fn constant_time_eq(a: &str, b: &str) -> bool {
    let ba = a.as_bytes();
    let bb = b.as_bytes();
    if ba.len() != bb.len() {
        return false;
    }
    bool::from(ba.ct_eq(bb))
}

fn generate_random_key() -> String {
    let mut bytes = [0u8; 16];
    rand::thread_rng().fill_bytes(&mut bytes);
    URL_SAFE_NO_PAD.encode(bytes)
}

#[derive(Debug)]
pub struct AuthManager {
    pub enabled: bool,
    pub key: String,
    pub admin_key: String,
    pub pin: Option<String>,
    pub secure_cookie: bool,
    cookie_name: String,
    failed_attempts: Mutex<HashMap<IpAddr, Vec<Instant>>>,
}

impl AuthManager {
    pub fn new(no_key: bool, pin_arg: Option<String>, port: u16) -> Self {
        let enabled = !no_key;
        let key = if enabled {
            generate_random_key()
        } else {
            String::new()
        };
        let admin_key = generate_random_key();

        let pin = pin_arg.and_then(|val| {
            let trimmed = val.trim();
            if trimmed == "auto" {
                let code: u32 = rand::thread_rng().gen_range(100_000..1_000_000);
                Some(code.to_string())
            } else if trimmed.is_empty() {
                None
            } else {
                Some(trimmed.to_string())
            }
        });

        Self {
            enabled,
            key,
            admin_key,
            pin,
            secure_cookie: false,
            cookie_name: format!("xtfs_k_{port}"),
            failed_attempts: Mutex::new(HashMap::new()),
        }
    }

    pub fn with_secure_cookie(mut self, secure: bool) -> Self {
        self.secure_cookie = secure;
        self
    }

    pub fn cookie_header(&self) -> String {
        let encoded = utf8_percent_encode(&self.key, NON_ALPHANUMERIC);
        if self.secure_cookie {
            format!(
                "{cookie}={encoded}; HttpOnly; SameSite=Lax; Secure; Path=/",
                cookie = self.cookie_name
            )
        } else {
            format!(
                "{cookie}={encoded}; HttpOnly; SameSite=Lax; Path=/",
                cookie = self.cookie_name
            )
        }
    }

    pub fn extract_cookie(&self, cookie_header: Option<&str>) -> Option<String> {
        let raw = cookie_header?;
        for part in raw.split(';') {
            let Some((k, v)) = part.split_once('=') else {
                continue;
            };
            if k.trim() == self.cookie_name {
                return Some(percent_decode_str(v.trim()).decode_utf8_lossy().into_owned());
            }
        }
        None
    }

    fn extract_bearer(auth_header: Option<&str>) -> Option<&str> {
        let auth = auth_header?;
        auth.strip_prefix("Bearer ")
            .or_else(|| auth.strip_prefix("bearer "))
            .map(str::trim)
            .filter(|s| !s.is_empty())
    }

    pub fn is_admin(&self, auth_header: Option<&str>) -> bool {
        Self::extract_bearer(auth_header)
            .is_some_and(|token| constant_time_eq(token, &self.admin_key))
    }

    pub fn is_authorized(
        &self,
        query_k: Option<&str>,
        auth_header: Option<&str>,
        cookie_header: Option<&str>,
    ) -> bool {
        if !self.enabled {
            return true;
        }
        if self.is_admin(auth_header) {
            return true;
        }
        if let Some(k) = query_k {
            if constant_time_eq(k, &self.key) {
                return true;
            }
        }
        if let Some(bearer) = Self::extract_bearer(auth_header) {
            if constant_time_eq(bearer, &self.key) {
                return true;
            }
        }
        if let Some(cookie_val) = self.extract_cookie(cookie_header) {
            if constant_time_eq(&cookie_val, &self.key) {
                return true;
            }
        }
        false
    }

    pub fn has_valid_query_key(&self, query_k: Option<&str>) -> bool {
        if !self.enabled {
            return false;
        }
        query_k.is_some_and(|k| constant_time_eq(k, &self.key))
    }

    pub fn verify_pin(&self, ip: IpAddr, candidate: &str) -> Result<(), (u16, String)> {
        let Some(expected) = &self.pin else {
            return Err((403, "PIN authentication is not enabled".into()));
        };

        let now = Instant::now();
        let window = Duration::from_secs(60);

        let mut map = self.failed_attempts.lock().unwrap_or_else(|e| e.into_inner());
        if map.len() > 128 {
            map.retain(|_, attempts| {
                attempts.retain(|t| now.duration_since(*t) < window);
                !attempts.is_empty()
            });
        }

        let attempts = map.entry(ip).or_default();
        attempts.retain(|t| now.duration_since(*t) < window);

        if attempts.len() >= 5 {
            return Err((
                429,
                "Too many failed PIN attempts. Try again in a minute.".into(),
            ));
        }

        if constant_time_eq(candidate.trim(), expected) {
            map.remove(&ip);
            return Ok(());
        }

        attempts.push(now);
        Err((401, "Incorrect PIN".into()))
    }
}
