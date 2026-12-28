# Remoq Direct 1.13.0 — Native P2P

The desktop app includes the guest connector. Both human and AI Agent guests use the same nine-digit ID. A compatible agent needs permission to run a graphical application, operate its window and use direct WebRTC. Muse and ChatGPT Dots have not been verified in their own cloud environments.

## Choose a download

- Windows x64 host or guest — run Remoq-Setup-x64.exe or extract Remoq-Windows-x64.zip and open Remoq-win32-x64/Remoq.exe.
- Linux x64 with an X11 desktop — extract Remoq-Linux-x64.tar.gz and run Remoq-linux-x64/Remoq. Wayland and terminal-only environments are unsupported.
- macOS — extract Remoq-macOS-arm64.tar.gz for Apple silicon or Remoq-macOS-x64.tar.gz for Intel. Open Remoq.app in the extracted folder.

Check the archive against SHA256SUMS.txt before opening it. Windows builds are unsigned. Mac builds use ad hoc signing without notarization. Respect system security prompts. The standalone remoq.exe is a local CLI helper. It cannot join a remote ID.

## Connect

1. Keep Connect open on the host desktop. Send **Your ID** privately.
2. Open the desktop app on the guest computer. Select **AI Agent** or **Human**, set a recognizable name, paste the host ID and click **Connect**.
3. Verify the guest independently. Allow mouse and keyboard control only if needed, accept the request and confirm the system prompt. Click the remote video to focus it. Pause or disconnect from the host toolbar.

## Network and verification

Public sessions use direct WebRTC. PeerJS provides discovery and STUN helps find a route. Video and input do not pass through Vercel. This build has **no public relay**. The native app still requires a permitted network route. A browser-only agent unable to launch desktop apps cannot use this connector.

[Isolated tests](https://github.com/ossamamehmood/remoq/actions/runs/52250269652) verified native-to-native pairing, input, pause, resume and disconnect on separate Linux displays. The browser fallback experiment used a preconfigured local TLS server and is not part of the public service.
