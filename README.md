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

`xtfs` starts an ephemeral local HTTP + WebSocket server on your machine, prints a LAN URL and terminal QR code, and serves an embedded web UI for dropping files, images, code snippets, links, and notes between devices on the same network.

When you stop the process (`Ctrl+C`), hit the `--ttl` timer, or destroy the room from the UI, all connected browsers are notified over WebSocket and the temporary storage directory is deleted from disk.

### Current capabilities

- **Single binary**: The React + Vite frontend is compiled and embedded directly into the Rust executable via `rust-embed`.
- **Live sync**: Connected devices receive uploads, text snippets, deletions, and peer presence over WebSockets.
- **Burn-after-read**: Mark files or text notes as one-time so they are removed immediately after the first download or reveal.
- **Direct CLI uploads**: Stream files straight into a running room with `curl`.
- **Range requests & previews**: Inline previews for safe image, audio, and video types with HTTP `Range` support.
- **Automatic cleanup**: Files are written to an isolated `xtfs-*` folder inside the OS temp directory using random IDs. Stale temp directories from crashed runs are swept on the next startup.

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

On startup, `xtfs` picks a random room name (e.g. `cobalt-seal`), detects your LAN IPv4 address, generates a room key, and prints a scannable QR code in the terminal.

## CLI options

| Flag | Default | Description |
| :--- | :--- | :--- |
| `-p, --port <PORT>` | `9501` | Port to bind (`0` for OS-assigned; busy ports probe `+1..+20`) |
| `--host <HOST>` | `0.0.0.0` | Interface address to listen on |
| `--ttl <DURATION>` | none | Auto-destroy room after duration (`90s`, `30m`, `2h`, `1d`) |
| `--max-size <SIZE>` | `4GB` | Total room storage quota (`500MB`, `4GB`) |
| `--pin [PIN]` | off | Enable 6-digit PIN login (`--pin` generates one, `--pin 123456` sets a fixed code) |
| `--no-key` | off | Disable room key authentication (local dev / trusted LAN only) |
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

If the server was started with `--no-key`, omit the `Authorization` header.

## Security & limitations

What is implemented today:

- **Room key & cookie exchange**: Every room generates a 16-byte URL-safe key included in the invite URL and QR code. Opening `/?k=<KEY>` exchanges the key for an `HttpOnly; SameSite=Lax` cookie and redirects to `/` so the key is not left in browser history.
- **PIN rate limiting**: When `--pin` is enabled, failed attempts are rate-limited per IP (5 failures per minute returns `429`).
- **Path isolation & safe headers**: User filenames are sanitized and never used as disk paths. Active content types (`.html`, `.svg`, `.js`, etc.) are forced to `Content-Disposition: attachment` with `X-Content-Type-Options: nosniff`, and HTML pages send a strict Content Security Policy.
- **Burn text redaction**: One-time text notes are redacted in state snapshots and WebSocket broadcasts until explicitly revealed once via `POST /api/items/:id/burn`.

Known limitations:

- **Plain HTTP**: Traffic on the LAN is unencrypted HTTP. Do not run `xtfs` on untrusted or public networks.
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
