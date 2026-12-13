# xtfs

**One command, zero footprint.** Spin up an ephemeral LAN drop room for files, photos, snippets, and links — with a live QR-joinable web UI baked straight into a single native Rust binary.

When you press `Ctrl+C` (or the `--ttl` timer expires), every connected browser sees the room self-destruct and every shared byte is wiped from disk.

<!-- Screenshot placeholder: add web UI screenshot here -->

## Quick Start

### Run from source

```bash
# 1. Build the embedded web UI
npm --prefix web install
npm --prefix web run build

# 2. Build & run the Rust server
cargo run --release
```

Or install locally into your Cargo bin directory:

```bash
cargo install --path .
xtfs
```

`xtfs` picks a random room name (e.g. `velvet-otter`), detects your LAN IP, prints a compact terminal QR code + invite URL, and opens an empty temporary workspace. Scan the QR code on your phone or open the link in any browser on the same Wi-Fi.

## CLI Flags

| Flag | Default | Description |
| --- | --- | --- |
| `-p, --port <PORT>` | `9501` | Port to listen on (`0` for random; busy ports try `+1..+20`) |
| `--host <HOST>` | `0.0.0.0` | Interface address to bind |
| `--ttl <DURATION>` | none | Auto-destroy room after duration (`90s`, `30m`, `2h`) |
| `--max-size <SIZE>` | `4GB` | Total room storage quota (`500MB`, `4GB`) |
| `--pin [PIN]` | off | Enable 6-digit PIN login (`--pin` auto-generates, `--pin 123456` sets custom) |
| `--no-key` | off | Disable room key authentication (for trusted LANs / dev) |
| `--open` | off | Open the room URL in your default browser on startup |
| `--name <NAME>` | random | Override the generated room name |
| `-h, --help` | — | Print help |
| `-V, --version` | — | Print version |

## Usage with `curl`

Upload a file straight from any terminal (grab the Bearer key printed in the `xtfs` banner):

```bash
curl -T notes.txt -H "Authorization: Bearer <KEY>" http://192.168.1.42:9501/api/files/notes.txt
```

Mark an upload as **burn-after-read** (`?burn=1`):

```bash
curl -T secret.zip -H "Authorization: Bearer <KEY>" "http://192.168.1.42:9501/api/files/secret.zip?burn=1"
```

If `--no-key` is enabled, omit the `Authorization` header.

## Security & Ephemerality

- **Random room key:** Every room generates a 16-byte URL-safe key included in the QR code and invite URL. Visiting `/?k=...` exchanges the query key for an `HttpOnly`, `SameSite=Lax` cookie and redirects to `/` so the secret key doesn't linger in browser history.
- **Optional 6-digit PIN:** `--pin` enables PIN entry in the web UI with per-IP rate limiting (5 failed attempts/minute → `429`).
- **Safe storage & serving:** Uploaded files are streamed directly to an isolated `xtfs-*` directory in your OS temp folder using random IDs—user filenames are never used as filesystem paths. Dangerous active types (`.html`, `.svg`, `.js`, etc.) are always forced to `Content-Disposition: attachment` with `X-Content-Type-Options: nosniff`, and HTML responses enforce a strict Content Security Policy.
- **Clean teardown:** `Ctrl+C` or `--ttl` broadcasts `room:closed` over WebSockets, closes the server, and deletes the temporary directory. Stale crashed `xtfs-*` temp directories are swept automatically on the next startup.

## Development

Build the web assets once so `rust-embed` compiles, then run the Rust backend and Vite dev server in two terminals:

```bash
# Terminal 1: Rust API + WebSocket server
cargo run -- --port 9501 --no-key

# Terminal 2: Vite HMR UI (proxies /api and /ws to :9501)
npm --prefix web run dev
```

Run checks and tests:

```bash
npm --prefix web run typecheck
npm --prefix web run build
cargo test
```

## License

MIT — see [LICENSE](LICENSE).
