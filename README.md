<div align="center">
  <br />
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="assets/logo-light.svg" />
    <img src="assets/logo-dark.svg" alt="xtfs" width="56" height="56" />
  </picture>

  <h1>xtfs</h1>

  <p>
    Temporary LAN file and clipboard drop room compiled into a single Rust binary.
  </p>

  <p>
    <a href="https://github.com/joonajs/xtfs/actions/workflows/ci.yml">
      <img src="https://img.shields.io/github/actions/workflow/status/joonajs/xtfs/ci.yml?style=flat-square&label=ci" alt="CI status" />
    </a>
    <img src="https://img.shields.io/badge/status-under%20construction-ff4500?style=flat-square" alt="Status: Under Construction" />
    <img src="https://img.shields.io/badge/rust-2021-1a1a1f?style=flat-square" alt="Rust 2021" />
    <a href="LICENSE">
      <img src="https://img.shields.io/badge/license-MIT-1a1a1f?style=flat-square" alt="MIT License" />
    </a>
  </p>
</div>

> [!WARNING]
> **Under active construction. Testing only.**
>
> `xtfs` is still early in development. APIs, CLI flags, and UI behavior are changing regularly, and the codebase has not undergone a security audit. Do not use it for sensitive data, production workflows, or anything you cannot afford to lose.

---

## Overview

`xtfs` starts an ephemeral local HTTP/HTTPS + WebSocket server on your machine, announces `<room-name>.local` over mDNS, prints LAN URLs and a terminal QR code, and serves an embedded web UI for dropping files, folders, images, code snippets, links, and notes between devices on the same network.

When you stop the process (`Ctrl+C`), hit the `--ttl` timer, or destroy the room from the UI, all connected browsers are notified over WebSocket and the temporary storage directory is deleted from disk.

<p align="center">
  <img src="assets/screenshot-explorer.png" alt="xtfs desktop UI — file explorer rows view and right chat sidebar" width="100%" />
</p>

### Current capabilities

- **Single binary**: The React + Vite frontend is compiled and embedded directly into the Rust executable via `rust-embed`.
- **Desktop split workspace & mobile two-screen UI**: On desktop, files and media live in the main stage while a resizable right sidebar houses room info, live connected devices, a newest-at-bottom chat/links/code stream, composer, storage meter, and room controls. On mobile, dedicated **Files** and **Chat** tabs mirror the same split with unread indicators.
- **File explorer Rows & Grid views**: Switch between sortable file-explorer rows (default, with hover thumbnail previews and folder grouping/breadcrumbs) and a visual media grid from the bottom-left toggle.
- **Multi-select & batch actions**: Select files or whole folders (`Shift+click`, `Ctrl/Cmd+A`) to download subsets as a `.zip` or delete them in one step, alongside full-room streaming `.zip` archives.
- **Live sync & presence**: Connected devices receive uploads, text snippets, download counters, deletions, editable device nicknames, and automatic lag resync over WebSockets.
- **Burn-after-read**: Mark files or text notes as one-time so they are removed immediately after the first download or reveal.
- **Folder drop & upload queue**: Drag-and-drop or pick entire folders, queue concurrent uploads with retry on error, and browse nested folders with breadcrumbs.
- **Rich inline previews**: Image gallery lightbox with keyboard (`←`/`→`) navigation and copy-to-clipboard, HTTP `Range` audio/video playback, inline PDF and text/code file preview modals, and syntax-highlighted code snippets.
- **Direct CLI uploads**: Stream files straight into a running room with `curl`.
- **Multi-interface & mDNS discovery**: Switch between detected LAN interfaces and `<room-name>.local` right from the Share sheet or via `--ip` / `--interface`.
- **Optional HTTPS & room permissions**: Run over HTTPS with `--tls` (ephemeral self-signed cert) or `--tls-cert`/`--tls-key`, and restrict guest actions with `--read-only` and `--no-remote-destroy`.
- **Automatic cleanup**: Files are written to an isolated `xtfs-*` folder inside the OS temp directory using random IDs. Stale temp directories from crashed runs are swept on the next startup.

### Screenshots

<table>
  <tr>
    <td align="center" width="72%">
      <img src="assets/screenshot-desktop.png" alt="xtfs desktop radar drop-zone and right sidebar" />
      <br />
      <sub><b>Desktop</b> — ASCII radar drop-zone &amp; resizable chat/snippets sidebar</sub>
    </td>
    <td align="center" width="28%">
      <img src="assets/screenshot-mobile.png" alt="xtfs mobile split Files and Chat UI" width="240" />
      <br />
      <sub><b>Mobile</b> — dedicated Files &amp; Chat tabs</sub>
    </td>
  </tr>
</table>

## Installation

Prebuilt binaries for Windows (`.exe` / `.zip`), Linux, and macOS are published on the [Releases](https://github.com/joonajs/xtfs/releases) page whenever a `v*` tag is pushed.

### Building from source

Requires Node.js (for building the embedded web assets) and a Rust toolchain.

```bash
# 1. Build the embedded web UI
npm --prefix web ci
npm --prefix web run build

# 2. Build and run the Rust binary
cargo run --release
```

To install `xtfs` into your Cargo bin directory:

```bash
cargo install --path .
xtfs
```

On startup, `xtfs` picks a random room name (e.g. `cobalt-seal`), detects your LAN IPv4 addresses, advertises `<room-name>.local` over mDNS, generates a room key, and prints a scannable QR code in the terminal.

## CLI options

| Flag | Default | Description |
| :--- | :--- | :--- |
| `-p, --port <PORT>` | `9501` | Port to bind (`0` for OS-assigned; busy ports probe `+1..+20`) |
| `--host <HOST>` | `0.0.0.0` | Interface address to listen on |
| `--ip <IP>` | auto | Preferred LAN IPv4 address for share links and QR code |
| `--interface <NAME>` | auto | Preferred network interface name (or substring) for share links |
| `--ttl <DURATION>` | none | Auto-destroy room after duration (`90s`, `30m`, `2h`, `1d`) |
| `--max-size <SIZE>` | `4GB` | Total room storage quota (`500MB`, `4GB`) |
| `--pin [PIN]` | off | Enable 6-digit PIN login (`--pin` generates one, `--pin 123456` sets a fixed 6-digit code) |
| `--no-key` | off | Disable room key authentication (local dev / trusted LAN only) |
| `--read-only` | off | Prevent guests from uploading, posting text, deleting items, or extending TTL (host can still upload via the printed admin Bearer token) |
| `--no-remote-destroy` | off | Prevent guests from ending the room remotely from the UI or API |
| `--tls` | off | Enable HTTPS with an ephemeral self-signed certificate (SANs include LAN IPs, `localhost`, and `<room-name>.local`) |
| `--tls-cert <PATH>` | none | Path to PEM certificate chain for HTTPS (requires `--tls-key`) |
| `--tls-key <PATH>` | none | Path to PEM private key for HTTPS (requires `--tls-cert`) |
| `--no-mdns` | off | Disable mDNS (`.local`) service advertisement on the LAN |
| `--open` | off | Open the local room URL in your default browser on startup |
| `--name <NAME>` | random | Override the generated room name |
| `-h, --help` | | Show help output |
| `-V, --version` | | Print version |

## Uploading with `curl`

Grab the Bearer token printed in the startup banner and stream any file directly to `/api/files/<filename>`:

```bash
curl -T notes.txt \
  -H "Authorization: Bearer <KEY>" \
  http://192.168.1.42:9501/api/files/notes.txt
```

Upload a one-time (burn-after-read) file by appending `?burn=1`:

```bash
curl -T secret.zip \
  -H "Authorization: Bearer <KEY>" \
  "http://192.168.1.42:9501/api/files/secret.zip?burn=1"
```

If the server was started with `--no-key`, omit the `Authorization` header. If started with `--tls` (self-signed), pass `-k` to `curl`.

## Security & limitations

What is implemented today:

- **Room key & cookie exchange**: Every room generates a 16-byte URL-safe key included in the invite URL and QR code. Opening `/?k=<KEY>` exchanges the key for an `HttpOnly; SameSite=Lax` cookie (plus `Secure` when HTTPS is enabled) and redirects to `/` so the key is not left in browser history.
- **PIN validation & rate limiting**: `--pin` enforces 6 numeric digits, and failed attempts are rate-limited per IP (5 failures per minute returns `429`).
- **Host permissions**: `--read-only` and `--no-remote-destroy` block guest mutations/shutdown while keeping a host-only admin Bearer token printed exclusively in the terminal.
- **Optional HTTPS**: `--tls` generates an ephemeral self-signed TLS cert (or use `--tls-cert`/`--tls-key` for trusted certs), encrypting LAN traffic and unlocking browser secure-context APIs such as clipboard image copy.
- **Path isolation & safe headers**: User filenames are sanitized and never used as disk paths. Active content types (`.html`, `.svg`, `.js`, etc.) are forced to `Content-Disposition: attachment` with `X-Content-Type-Options: nosniff`, and HTML pages send a strict Content Security Policy.
- **Burn text redaction**: One-time text notes are redacted in state snapshots and WebSocket broadcasts until explicitly revealed once via `POST /api/items/:id/burn`.

Known limitations:

- **Plain HTTP by default**: Unless `--tls` or `--tls-cert`/`--tls-key` is passed, traffic on the LAN is unencrypted HTTP. Do not run plain HTTP `xtfs` on untrusted or public networks.
- **In-memory metadata**: Room state lives in memory only and is intentionally lost when the process exits.

## Development

Build the web UI once so `rust-embed` has `web/dist` available, then run the backend and Vite dev server in parallel:

```bash
# Terminal 1: Rust API + WebSocket server
cargo run -- --port 9501 --no-key

# Terminal 2: Vite dev server (proxies /api and /ws to :9501)
npm --prefix web run dev
```

Run checks locally before opening a PR:

```bash
npm --prefix web run typecheck
npm --prefix web run build
cargo clippy --all-targets -- -D warnings
cargo test
```

## License

[MIT](LICENSE)
