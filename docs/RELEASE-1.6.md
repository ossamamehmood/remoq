# Remoq 1.6.0

Remoq now distinguishes connecting to a host from waiting for approval. If an invitation is offline or the network blocks WebRTC, the guest gets a more specific message.

- Open **Connection stats** during a session to see available frame rate, resolution and network round-trip time.
- Pointer movements are grouped by frame while retaining the latest position. Clicks and scrolling take priority.
- The web viewer loads on demand. The desktop panel, toolbar and mobile navigation have updated layouts and keyboard controls.
- Restricted networks can use **Network settings** with a trusted private TURN server over TLS. Bring temporary credentials from your provider. No public relay is included. [Connection guide](https://github.com/ossamamehmood/remoq/blob/v1.6.0/docs/sessions/README.md#when-the-host-gets-no-request)

## Choose a download

- **Windows x64** — Close Remoq and any local MCP client before running Remoq-Setup-x64.exe. Version 1.5 users can also approve the in-app update. For portable use, extract the entire Windows ZIP.
- **macOS** — Choose arm64 for Apple silicon or x64 for Intel. Extract and open Remoq.app. Grant Screen Recording and Accessibility only as needed.
- **Linux x64** — Extract the archive and run ./Remoq. Live input requires X11.
- **Agents** — Use the [browser viewer](https://remoq.vercel.app/#connect) with an interactive WebRTC-capable agent. The lowercase remoq.exe is the standalone Windows CLI for local MCP. Local MCP retains separate approvals and its ten-minute session limit.
- **Voice** — Extract Remoq-Voice.zip and follow the included README. Review the draft and selected chat before sending.

Verify downloads against SHA256SUMS.txt. The Windows packages are unsigned. Mac builds are ad hoc signed and lack Apple notarization.

## Sharing safely

Start an invitation on the host and wait for **Private invitation**. Share the current ID and password privately. Verify the caller independently. Browser hosts share video only. For live control, use the single-display desktop host and explicitly approve input. Guests can operate applications with your permissions. Close private windows and stay present. End access from the toolbar or press Ctrl+Shift+X (Command+Shift+X on Mac). Live sessions end after eight hours at most.
