# Remoq

> **Development on main · Week 2** · [Transport design](docs/week2/ARCHITECTURE.md) · [Verification results](docs/week2/VERIFICATION.md) · [Independent hosting and tests](docs/week2/HOSTING.md). The new protocol requires a configured directory and matching clients. Public links below still serve v1.10.0. For that release use its [original setup instructions](https://github.com/ossamamehmood/remoq/blob/v1.10.0/README.md).

**Remote desktop for people and browser agents.** Host from your computer and invite a guest by ID. You decide when they can see the screen and when they can control it.

[Connect by ID](https://remoq.vercel.app/#connect) · [Download the desktop app](https://remoq.vercel.app/#downloads) · [Read the session guide](docs/sessions/README.md)

[![Remoq motion preview. Click to play the film with sound.](apps/web/public/film/highlight.webp)](https://remoq.vercel.app/#film)

[Play the film](https://remoq.vercel.app/#film) · [Try the interface](https://remoq.vercel.app/#interface) · [Downloads](https://github.com/ossamamehmood/remoq/releases/latest) · [Security](SECURITY.md)

## Remoq Direct · self-hosted edition

[Read the v1.11.0 setup and download guide](docs/RELEASE-1.11.md). Each desktop needs the HTTPS address of a trusted Remoq Direct directory once. Browser guests open that same address. The public v1.10.0 website and desktop release use their own protocol.


[Run the standalone Connect page and ID directory](deploy/transport/DIRECT.md) on one independent host. This deployment serves the same viewer for people and browser agents and disables relay traffic.

Both desktop and browser guests can request a host by its nine-digit ID. An ID alone never grants access. Start an invitation on the host, verify the named guest and approve the specific session. **Recent desktops** stores names and device keys locally without screen images. Requesting a previous desktop still requires approval.

The default build uses [an independent directory](docs/week2/HOSTING.md) for IDs and signaling. Once connected, video and input travel over WebRTC between the participants. No media relay runs by default. Networks that block direct WebRTC cannot use this mode. See [agent setup and limits](docs/sessions/README.md#browser-agents-and-recent-desktops).

## Which side needs the app?

| What you want to do | Use | Access |
| --- | --- | --- |
| Let someone operate your computer | Desktop app on a single display | Explicit approval for live input. The guest can act as you until you pause or disconnect. |
| Help someone remotely | [Browser viewer](https://remoq.vercel.app/#connect) or desktop app | Send a request using the host’s ID. Click the video to focus input. |
| Show a tab or window | Browser host | Video only. The guest cannot control the operating system. |
| Ask a local agent to act | [Local MCP](#local-mcp-setup) | Separate approval for each screenshot, click or text request. |

**New in 1.10.0** · [Adaptive streaming](docs/sessions/PERFORMANCE.md) uses feedback from the receiving browser to adjust video quality and pacing. Update both sides to enable it.

**Desktop updates** · Remoq checks for updates at startup. Choose **Update and restart** or use **Check for updates** on the idle desktop panel. [Upgrade instructions](docs/RELEASE-1.7.md#getting-170)

Open **Connection stats** during a session to check video resolution, frame rate and round-trip time when available. [Performance and testing](docs/sessions/PERFORMANCE.md) explains the readings. Restricted networks can use an [optional private TURN relay](docs/sessions/README.md#optional-relay).

## Get started

[All downloads and checksums](https://github.com/ossamamehmood/remoq/releases/latest) · [Release notes](docs/RELEASE-1.10.md) · [Voice setup](apps/voice/README.md)

| Platform | Download | Start |
| --- | --- | --- |
| Windows x64 | [Setup](https://github.com/ossamamehmood/remoq/releases/latest/download/Remoq-Setup-x64.exe) · [Portable](https://github.com/ossamamehmood/remoq/releases/latest/download/Remoq-Windows-x64.zip) | Close the old app and run Setup. For the ZIP, extract everything and launch Remoq.exe. |
| macOS | [Apple silicon](https://github.com/ossamamehmood/remoq/releases/latest/download/Remoq-macOS-arm64.tar.gz) · [Intel](https://github.com/ossamamehmood/remoq/releases/latest/download/Remoq-macOS-x64.tar.gz) | Open Remoq.app and check Screen Recording and Accessibility. |
| Linux X11 | [x64 archive](https://github.com/ossamamehmood/remoq/releases/latest/download/Remoq-Linux-x64.tar.gz) | Extract and run `./Remoq`. Wayland is unsupported. |
| Browser guest | [Connect](https://remoq.vercel.app/#connect) | Use an interactive Chrome or Edge browser. |
| Voice | [Chrome and Edge extension](https://github.com/ossamamehmood/remoq/releases/latest/download/Remoq-Voice.zip) | Dictate a draft for the selected chat and confirm before sending. |

Compare SHA-256 checksums before installing. Windows packages are unsigned. Mac apps are ad hoc signed without notarization. Keep OS protections enabled. Install 1.7 manually once on older Mac and Linux builds or on Windows 1.4 and earlier.

1. On the host desktop, select **Start invitation**. Wait for **Private invitation**, then share only the nine-digit ID. Invitations expire after five minutes.
2. The guest enters their display name and the host ID, chooses **Human** or **AI Agent**, then selects **Connect**. Verify their identity independently.
3. For control, select **Allow mouse and keyboard control**, then **Accept** and **Allow live control**. A guest can see private content and perform destructive actions. Only grant control to a trusted guest.
4. Click the video to focus keyboard input. Choose **Full screen** to expand. Use the host toolbar to pause or disconnect. Ctrl+Shift+X ends sharing on Windows and Linux. Mac uses Command+Shift+X.

Approved sessions continue while connected. Stay present and disconnect when done. Browser hosts share video only. Direct WebRTC connections may fail on restrictive networks. Browser agents need a cloud browser with video and input support. A named provider account alone does not establish compatibility. See [architecture and boundaries](docs/sessions/NATIVE.md).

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

See [native architecture](docs/sessions/NATIVE.md), [current release notes](docs/RELEASE-1.10.md) and the [security policy](SECURITY.md).
