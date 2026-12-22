# Remoq

> [Connect by ID](https://remoq.vercel.app/#connect) to share a tab, window or desktop with an approved human or browser agent. [Session guide](docs/sessions/README.md)

[![Remoq motion preview. Click to play the film with sound.](apps/web/public/film/highlight.webp)](https://remoq.vercel.app/#film)

[Play the film](https://remoq.vercel.app/#film) · [Try the interface](https://remoq.vercel.app/#interface) · [Downloads](https://github.com/ossamamehmood/remoq/releases/tag/v1.5.0) · [Security](SECURITY.md)

Remoq lets a trusted person or an interactive browser agent operate a single desktop with your approval. Choose view only or allow live mouse and keyboard input. Your floating toolbar can pause, resume or end the connection.

## Get started

[All downloads and checksums](https://github.com/ossamamehmood/remoq/releases/latest) · [Release notes](docs/RELEASE-1.5.md) · [Voice setup](apps/voice/README.md)

| Platform | Download | Start |
| --- | --- | --- |
| Windows x64 | [Setup](https://github.com/ossamamehmood/remoq/releases/latest/download/Remoq-Setup-x64.exe) · [Portable](https://github.com/ossamamehmood/remoq/releases/latest/download/Remoq-Windows-x64.zip) | Close the old app and run Setup. For the ZIP, extract everything and launch Remoq.exe. |
| macOS | [Apple silicon](https://github.com/ossamamehmood/remoq/releases/latest/download/Remoq-macOS-arm64.tar.gz) · [Intel](https://github.com/ossamamehmood/remoq/releases/latest/download/Remoq-macOS-x64.tar.gz) | Open Remoq.app and check Screen Recording and Accessibility. |
| Linux X11 | [x64 archive](https://github.com/ossamamehmood/remoq/releases/latest/download/Remoq-Linux-x64.tar.gz) | Extract and run `./Remoq`. Wayland is unsupported. |
| Browser guest | [Connect](https://remoq.vercel.app/#connect) | Use an interactive Chrome or Edge browser. |
| Voice | [Chrome and Edge extension](https://github.com/ossamamehmood/remoq/releases/latest/download/Remoq-Voice.zip) | Dictate a draft for the selected chat and confirm before sending. |

Compare SHA-256 checksums before installing. Windows packages are unsigned. Mac apps are ad hoc signed without notarization. Keep OS protections enabled. The 1.4 updater cannot handle the larger package. Install this upgrade manually.

1. On the host desktop, select **Start invitation**. Privately share the nine-digit ID and one-time password. Invitations expire after five minutes.
2. The guest enters their name and credentials, chooses **Human** or **AI Agent**, then selects **Connect**. Verify their identity independently.
3. For control, select **Allow mouse and keyboard control**, then **Accept** and **Allow live control**. A guest can see private content and perform destructive actions. Only grant control to a trusted guest.
4. Click the video to focus keyboard input. Choose **Full screen** to expand. Use the host toolbar to pause or disconnect. Ctrl+Shift+X ends sharing on Windows and Linux. Mac uses Command+Shift+X.

Sessions end after eight hours or connection loss. Browser hosts share video only. Direct WebRTC connections may fail on restrictive networks. Browser agents need a cloud browser with video and input support. A named provider account alone does not establish compatibility. See [architecture and boundaries](docs/sessions/NATIVE.md).

## Local MCP setup

1. Run `remoq setup`. This generates a local HTML file in the user's .remoq directory and opens it in the system browser. No local web service is required.
2. Copy the JSON and merge the remoq entry into the MCP settings of a local stdio client. Restart it. The client should launch the absolute path to the executable with arguments `agent mcp`.
3. Request `remoq_connect`, then `remoq_status`. Reject unexpected prompts. Screenshots are unmasked and can include multiple monitors on Linux.
4. Use `remoq_screenshot`, `remoq_click` with x and y, or `remoq_type` with 1–256 printable ASCII characters. Review the target and exact text before approving. Focus, display scaling and keyboard layouts can affect input.
5. Use `remoq_disconnect` or stop the server process in your client. Closing the setup page alone leaves the server running.

For individual click and text requests, follow the [optional companion guide](docs/sessions/README.md). This requires Node 22 and separate host approval per action. Hosted chats need interactive browser access to join. The installed Windows launcher checks stable GitHub releases only. Portable and Unix upgrades are manual.

## Build

Follow the [desktop build instructions](apps/native/README.md). Use stable Rust and run `cargo test --locked --workspace`. The [native workflow](.github/workflows/native.yml) builds the packages and exercises approved live input. The [session workflow](.github/workflows/sessions.yml) covers web pairing and Linux X11.

The film uses Remotion, Geist, synthesized English narration and an original score. In video, install dependencies with npm ci and run npm run render with Chromium, FFmpeg, Python 3, NumPy and piper-tts 1.9.2 available. Set PIPER_MODEL to the local path of the [en_US-lessac-medium](https://huggingface.co/rhasspy/piper-voices/tree/main/en/en_US/lessac/medium) ONNX file with its .onnx.json beside it. Set CHROME if Chromium is installed elsewhere. Review Remotion's licensing terms before commercial production.

See [engineering and verification notes](docs/RELEASE-1.2.md).
