# Remoq

[Project memory](PROJECT_MEMORY.md) · [Latest field report](docs/memory/2027-01-01-dot-1212.md) · Run `python3 tools/memory.py` before development.

The 1.21.2 Dot session maintained approval through eight relay changes. Windowed playback averaged only 0.24 decoded FPS. See the [regression gates](docs/memory/REGRESSIONS.md) for the next build. For private troubleshooting, export session statistics explicitly. Desktop images are unnecessary for this report.

> [Remoq Direct 1.21.2](docs/RELEASE-1.21.2.md) · Use matching clients on both sides. The optional [private directory](deploy/transport/DIRECT.md) is for operators running their own service.

See the [input and relay test report](docs/HARDENING-1.20.md) for work after 1.20.0, measured limits and instructions for reproducing the tests. Use matching 1.21.2 clients for these changes.

See the [Muse baseline and retest plan](Remoq-Real-World-Agent-Benchmark.md) for typing, pointer takeover, motion and recovery checks.

**Remote desktop for people and browser agents.** Host from your computer and invite a guest by ID. You decide when they can see the screen and when they can control it.

[Connect by ID](https://remoq.vercel.app/#connect) · [Download the desktop app](https://remoq.vercel.app/#downloads) · [Read the session guide](docs/sessions/README.md)

[![Remoq motion preview. Click to play the film with sound.](apps/web/public/film/highlight.webp)](https://remoq.vercel.app/#film)

[Play the film](https://remoq.vercel.app/#film) · [Try the interface](https://remoq.vercel.app/#interface) · [Downloads](https://github.com/ossamamehmood/remoq/releases/latest) · [Security](SECURITY.md)

## Connect by ID

Copy **Your ID** and keep Connect open. Paste the nine digits on the other device and click **Connect**. The host verifies and approves each request. Names and roles are self-reported. Recent devices keeps identity keys locally. Version 1.21.0 added optional saved previews, device styles and Reconnect. See the [session controls guide](docs/sessions/README.md#session-controls-in-development-builds).

PeerJS Cloud handles discovery. Google and Cloudflare STUN help establish a direct WebRTC path. Direct video and input stay off Vercel. If the guest has no local ICE candidates, the updated desktop app and official viewer can use an encrypted room through Vercel. When Connect shows **Direct only**, both networks must permit direct WebRTC.

**If Connect stays disabled**, check whether your network permits secure WebSockets to `0.peerjs.com`. Opening the HTTPS page alone does not test discovery. Changing the nine-digit ID or selecting Human instead of AI Agent cannot fix a blocked network route. For the public room, allow secure WebSockets to remoq.vercel.app and keep the latest desktop host open. The separate [independent HTTPS fallback](deploy/transport/PUBLIC.md) requires a deployed operator service. Check the route label before testing a restricted browser.

## Which side needs the app?

| What you want to do | Use | Access |
| --- | --- | --- |
| Let someone operate your computer | Desktop app on a single display | Explicit approval for live input. The guest can act as you until you pause or disconnect. |
| Help someone remotely | [Browser viewer](https://remoq.vercel.app/#connect) or desktop app | Send a request using the host’s ID. Click the video to focus input. |
| Show a tab or window | Browser host | Video only. The guest cannot control the operating system. |
| Ask a local agent to act | [Local MCP](#local-mcp-setup) | Separate approval for each screenshot, click or text request. |

[Adaptive streaming](docs/sessions/PERFORMANCE.md) uses feedback from the receiving browser to adjust video quality and pacing. Update both sides to enable it.

**Desktop updates** · Remoq checks for updates at startup. Choose **Update and restart** or use **Check for updates** on the idle desktop panel. [Upgrade instructions](docs/RELEASE-1.7.md#getting-170)

Open **Connection stats** during a session to check video resolution, frame rate and round-trip time when available. [Performance and testing](docs/sessions/PERFORMANCE.md) explains the readings. See the [direct WebRTC benchmark](docs/DIRECT-BENCHMARK.md) for development results and limitations.

## Get started

[All downloads and checksums](https://github.com/ossamamehmood/remoq/releases/latest) · [Release notes](docs/RELEASE-1.21.2.md) · [Voice setup](apps/voice/README.md)

| Platform | Download | Start |
| --- | --- | --- |
| Windows x64 | [Setup](https://github.com/ossamamehmood/remoq/releases/latest/download/Remoq-Setup-x64.exe) · [Portable](https://github.com/ossamamehmood/remoq/releases/latest/download/Remoq-Windows-x64.zip) | Close the old app and run Setup. For the ZIP, extract everything and launch Remoq.exe. |
| macOS | [Apple silicon](https://github.com/ossamamehmood/remoq/releases/latest/download/Remoq-macOS-arm64.tar.gz) · [Intel](https://github.com/ossamamehmood/remoq/releases/latest/download/Remoq-macOS-x64.tar.gz) | Open Remoq.app and check Screen Recording and Accessibility. |
| Linux X11 | [x64 archive](https://github.com/ossamamehmood/remoq/releases/latest/download/Remoq-Linux-x64.tar.gz) | Extract and run `./Remoq`. Wayland is unsupported. |
| Native agent guest | [Desktop packages](docs/RELEASE-1.21.2.md) | Requires permission to launch and operate the graphical desktop app and a working network route. Select AI Agent. |
| Browser guest | [Connect](https://remoq.vercel.app/#connect) | Use an interactive Chrome or Edge browser. |
| Voice | [Chrome and Edge extension](https://github.com/ossamamehmood/remoq/releases/latest/download/Remoq-Voice.zip) | Dictate a draft for the selected chat and confirm before sending. |

Compare SHA-256 checksums before installing. Windows packages are unsigned. Mac apps are ad hoc signed without notarization. Keep OS protections enabled. Install 1.7 manually once on older Mac and Linux builds or on Windows 1.4 and earlier.

1. Open Connect on the desktop host and share **Your ID** privately.
2. The guest enters their display name and the host ID, chooses **Human** or **AI Agent**, then selects **Connect**. Verify their identity independently.
3. For control, select **Allow mouse and keyboard control**, then **Accept** and **Allow live control**. A guest can see private content and perform destructive actions. Only grant control to a trusted guest.
4. Click the video to focus keyboard input. Choose **Full screen** to expand. Use the host toolbar to pause or disconnect. Ctrl+Shift+X ends sharing on Windows and Linux. Mac uses Command+Shift+X.

Approved sessions continue while connected. Stay present and disconnect when done. Browser hosts share video only. Direct WebRTC connections may fail on restrictive networks. Browser agents need a cloud browser with video and input support. A named provider account alone does not establish compatibility. See [architecture and boundaries](docs/sessions/NATIVE.md).

## Local MCP setup

The local client runs on the computer being controlled. Remoq uses standard input and output with no video stream, connection ID or relay. A cloud-only chat cannot reach this process. Your client may send screenshots and text to its AI provider. Every action needs local approval. Ten minutes without a successful approved action ends the session.

1. In a desktop build from this revision, open **Connect a local AI agent**. Choose [Codex](https://developers.openai.com/codex/mcp/) or [Claude Desktop](https://modelcontextprotocol.io/docs/develop/connect-local-servers). For the older CLI setup, run `remoq setup` to open the local JSON configuration page.
2. Copy the configuration and merge the Remoq entry into `~/.codex/config.toml` or the client's JSON MCP settings. Keep other servers intact. Restart it. The client should launch the absolute path to the executable with arguments `agent mcp`.
3. Request `remoq_connect`, then `remoq_status`. Reject unexpected prompts. Screenshots are unmasked and can include multiple monitors on Linux.
4. Use `remoq_screenshot`, `remoq_click` with x and y, or `remoq_type` with 1–256 printable ASCII characters. Review the target and exact text before approving. Focus, display scaling and keyboard layouts can affect input.
5. Use `remoq_disconnect` or stop the server process in your client. Closing the setup page alone leaves the server running.

For individual click and text requests, follow the [optional companion guide](docs/sessions/README.md). This requires Node 22 and separate host approval per action. Hosted chats need interactive browser access to join. The installed Windows launcher checks stable GitHub releases only. Portable and Unix upgrades are manual.

## Build

Follow the [desktop build instructions](apps/native/README.md). Use stable Rust and run `cargo test --locked --workspace`. The [native workflow](.github/workflows/native.yml) builds the packages and exercises approved live input. The [session workflow](.github/workflows/sessions.yml) covers web pairing and Linux X11.

The film uses Remotion, Geist, synthesized English narration and an original score. In video, install dependencies with npm ci and run npm run render with Chromium, FFmpeg, Python 3, NumPy and piper-tts 1.9.2 available. Set PIPER_MODEL to the local path of the [en_US-lessac-medium](https://huggingface.co/rhasspy/piper-voices/tree/main/en/en_US/lessac/medium) ONNX file with its .onnx.json beside it. Set CHROME if Chromium is installed elsewhere. Review Remotion's licensing terms before commercial production.

See [native architecture](docs/sessions/NATIVE.md), [current release notes](docs/RELEASE-1.21.2.md) and the [security policy](SECURITY.md).

## Connect with a nine-digit ID

Open **Connect** on the desktop and copy **Your ID**. Leave the panel open. In the browser viewer or desktop client, select **AI Agent** or **Human**, enter the nine digits under **Connection ID**, then select **Connect**. No invitation link or password is needed. Check the caller before accepting. Enable mouse and keyboard control only if needed.

The ID locates the device. Both peers must still have a working network route. **Direct only** requires WebRTC. **Direct first** on the official viewer and updated desktop can use an encrypted Remoq room. The host can disconnect at any time. Matching desktop hosts and viewers can rejoin the same approved participant while both clients remain open. Permanent WebRTC failure can switch an approved direct session to an encrypted Vercel room. Ending a session requires fresh approval for the next one. See the [deployment guide](deploy/transport/PUBLIC.md).

### Phones and tablets

Open Connect on your phone and enter the desktop ID. After the desktop owner grants live control, tap the shared image to click, drag to move and use **Remote keyboard** to send short text. The touch keyboard supports printable ASCII and separate Enter, Tab, Backspace and arrow buttons. **Full screen** expands the viewer within the page when the browser has no fullscreen API.

Portrait video automatically fits a narrow viewer on desktop. Drag the handle sideways or focus it and use the arrow keys. Double-click to center.

When a browser lacks screen capture, both clients now receive a refusal before approval. Hosting requires a system screen picker exposed by the browser. Mobile browsers without that capability can join as viewers. This build has no native Android MediaProjection service or iOS ReplayKit extension and cannot control the phone operating system. Mobile checks use Chromium touch emulation.

**Share a mirrored phone window** from a desktop browser with screen capture support. First mirror Android or iPhone into a separate window on the computer. Keep Connect open and give the guest the computer’s nine-digit ID. Check the guest, choose **Mirrored phone · one window only**, accept and select the correct window. Remoq rejects full displays and tabs in this mode. It cannot distinguish a phone mirror from another window, so check the picker preview carefully. Sharing is view-only. Stop sharing before closing the mirror.
