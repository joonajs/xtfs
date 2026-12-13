use rand::seq::SliceRandom;

const ADJECTIVES: &[&str] = &[
    "velvet", "amber", "cobalt", "silent", "lunar", "crimson", "misty", "copper",
    "frost", "silver", "solar", "prism", "cedar", "coral", "ivory", "jade",
    "indigo", "linen", "mossy", "onyx", "pearl", "quartz", "scarlet", "tidal",
];

const NOUNS: &[&str] = &[
    "otter", "falcon", "lynx", "heron", "fox", "badger", "crane", "finch",
    "gecko", "harbor", "ibis", "kestrel", "lark", "marmot", "newt", "osprey",
    "puffin", "raven", "seal", "swift", "teal", "viper", "walrus", "wren",
];

pub fn generate_room_name() -> String {
    let mut rng = rand::thread_rng();
    let adj = ADJECTIVES.choose(&mut rng).copied().unwrap_or("velvet");
    let noun = NOUNS.choose(&mut rng).copied().unwrap_or("otter");
    format!("{adj}-{noun}")
}

pub fn device_from_user_agent(ua: Option<&str>) -> String {
    let Some(ua) = ua else {
        return "Browser".to_string();
    };
    let lower = ua.to_ascii_lowercase();

    if lower.contains("curl/") || lower.contains("wget/") || lower.contains("httpie") {
        return "Terminal".to_string();
    }

    let os = if lower.contains("iphone") {
        "iPhone"
    } else if lower.contains("ipad") {
        "iPad"
    } else if lower.contains("android") {
        "Android"
    } else if lower.contains("mac os x") || lower.contains("macintosh") {
        "macOS"
    } else if lower.contains("windows") {
        "Windows"
    } else if lower.contains("linux") {
        "Linux"
    } else {
        ""
    };

    let browser = if lower.contains("edg/") {
        "Edge"
    } else if lower.contains("opr/") || lower.contains("opera") {
        "Opera"
    } else if lower.contains("crios") || lower.contains("chrome/") {
        "Chrome"
    } else if lower.contains("fxios") || lower.contains("firefox/") {
        "Firefox"
    } else if lower.contains("safari/") {
        "Safari"
    } else {
        ""
    };

    match (os.is_empty(), browser.is_empty()) {
        (false, false) => format!("{os} · {browser}"),
        (false, true) => os.to_string(),
        (true, false) => browser.to_string(),
        (true, true) => "Browser".to_string(),
    }
}
