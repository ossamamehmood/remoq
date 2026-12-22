# Remoq

> [Connect by ID](https://remoq.vercel.app/#connect) to share a tab, window or desktop with an approved human or browser agent. [Session guide](docs/sessions/README.md)

[![Remoq motion preview. Click to play the film with sound.](apps/web/public/film/highlight.webp)](https://remoq.vercel.app/#film)

[Play the film](https://remoq.vercel.app/#film) · [Try the interface](https://remoq.vercel.app/#interface) · [Downloads](https://github.com/ossamamehmood/remoq/releases/tag/v1.4.0) · [Security](SECURITY.md)

Remoq connects a local MCP client to an attended desktop. You approve the connection and each screenshot, click or line of text separately. Sessions expire after ten minutes. The browser preview demonstrates setup without connecting to your computer.

## Install Remoq

Download your package and compare its SHA-256 with the release checksums before running it.

| Platform | Package | Start |
| --- | --- | --- |
| Windows x64 | [Setup](https://github.com/ossamamehmood/remoq/releases/download/v1.4.0/Remoq-Setup-x64.exe) or [portable CLI](https://github.com/ossamamehmood/remoq/releases/download/v1.4.0/remoq.exe) | Install for the current user, open Remoq, then choose Start invitation or enter the other person’s ID and password. The installer is unsigned. |
| macOS Intel and Apple silicon | [Universal archive](https://github.com/ossamamehmood/remoq/releases/download/v1.4.0/Remoq-macOS-universal.tar.gz) | Extract, move Remoq.app to Applications and open it. Ad hoc signing does not provide Apple notarization. Gatekeeper may block the build. Check Accessibility, Screen Recording and Automation permissions. |
| Linux x64, X11 | [Linux archive](https://github.com/ossamamehmood/remoq/releases/download/v1.4.0/Remoq-Linux-x64.tar.gz) | Extract and run `./desktop` in the folder. Install xdg-utils, zenity, imagemagick and xdotool. Requires a modern glibc distribution. Wayland sessions are unsupported. |

## Connect on Windows, macOS, Linux or the web

1. Open Remoq. Your ID and one-time password appear on the left. Add an optional display name. Select **Start invitation** or **Create invitation** and keep the browser session page open. Wait for the private invitation to appear before sharing the details over a trusted channel.
2. On the other computer, enter both values on the right. Select **Join as AI Agent** only for an agent-operated browser. Click **Connect**. Guests can also join on the [website](https://remoq.vercel.app/#connect).
3. The host verifies the caller, approves the request and chooses a tab. To share a window or screen, opt in before opening the picker. Guests can select **Full screen**. Sharing starts view-only. Use Chrome or Edge as the default browser. Invitations expire in five minutes, and sessions last up to ten minutes.
4. Disconnect on the session page before starting over. **New ID** prepares another invitation and does not revoke a running session. Closing the Windows launcher alone does not end a browser session.

Mac and Linux open a bundled connection panel in the system browser. A one-use loopback page server closes after serving the panel. Restart the launcher to reload it.

The Windows app passes the ID and password to a bundled session page through a temporary loopback listener. It accepts a single authenticated handoff and closes after use or timeout. The URL contains a short-lived launch key. Never share that URL.

## Local MCP setup

1. Choose **MCP setup and permissions** on Windows or run `remoq setup`. This generates a local HTML file in the user's .remoq directory and opens it in the system browser. No local web service is required.
2. Copy the JSON and merge the remoq entry into the MCP settings of a local stdio client. Restart it. The client should launch the absolute path to the executable with arguments `agent mcp`.
3. Request `remoq_connect`, then `remoq_status`. Reject unexpected prompts. Screenshots are unmasked and can include multiple monitors on Linux.
4. Use `remoq_screenshot`, `remoq_click` with x and y, or `remoq_type` with 1–256 printable ASCII characters. Review the target and exact text before approving. Focus, display scaling and keyboard layouts can affect input.
5. Use `remoq_disconnect` or stop the server process in your client. Closing the setup page alone leaves the server running.

For individual click and text requests, follow the [optional companion guide](docs/sessions/README.md). This requires Node 22 and separate host approval per action. Hosted chats need interactive browser access to join. The installed Windows launcher checks stable GitHub releases only. Portable and Unix upgrades are manual.

## Build

Use stable Rust and the committed lockfile. Run `cargo test --locked --workspace` followed by `cargo build --release --locked`. On Linux x64 or macOS, run `bash packaging/unix.sh` to create the archive. The universal Mac package needs Xcode tools. For Windows, run `npm ci && npm run build:desktop` in apps/web before compiling Rust. Use the MinGW-w64 and Debian 13 NSIS steps in [CI](.github/workflows/ci.yml). Run `npm ci && npm run build` inside apps/web. The Vercel project builds that directory and links directly to release assets.

The film uses Remotion, Geist, synthesized English narration and an original score. In video, install dependencies with npm ci and run npm run render with Chromium, FFmpeg, Python 3, NumPy and piper-tts 1.9.2 available. Set PIPER_MODEL to the local path of the [en_US-lessac-medium](https://huggingface.co/rhasspy/piper-voices/tree/main/en/en_US/lessac/medium) ONNX file with its .onnx.json beside it. Set CHROME if Chromium is installed elsewhere. Review Remotion's licensing terms before commercial production.

See [engineering and verification notes](docs/RELEASE-1.2.md).
