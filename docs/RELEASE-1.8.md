# Remoq 1.8.0

## Connect from a restricted browser

Remoq now tries an encrypted WebSocket relay when the guest browser gathers no WebRTC candidates. Human and AI Agent guests use the same invitation. No TURN account is required for this fallback.

1. Update the desktop host with **Check for updates** and **Update and restart**, or install the matching package below. Refresh [Connect](https://remoq.vercel.app/#connect) on the guest.
2. Click **Start invitation** and keep **Private invitation** open. Share the current ID and one-time password privately.
3. Have the guest enter a name and the invitation details. Select **Use compatibility relay first** to skip the direct route check on a restricted network.
4. Verify the caller separately. On a supported single-display desktop host, check **Allow mouse and keyboard control** only if needed, then accept and confirm the system prompt. Browser hosts share video only. Stay present and disconnect before entering secrets.

A failed relay handshake before the request arrives leaves the host invitation available until it expires. A verified request consumes it. Denial or disconnect requires a new invitation.

## Limits

The compatibility relay allows up to four minutes including approval, 64 MiB of host traffic and 4 MiB of guest traffic, subject to shared capacity. It streams up to 1280 × 900 at up to 10 frames per second. Use direct WebRTC or private TURN for longer sessions of up to eight hours. Relay availability depends on both clients reaching the same service instance. PeerJS signaling, WebSocket access, compatible browser APIs and permission to interact with live video are required. Agent providers can restrict those capabilities.

Windows x64 users can use Setup or extract the portable ZIP. Extract the matching macOS or Linux archive before launch. Windows packages lack Authenticode signing and macOS builds use ad hoc signing. Verify SHA256SUMS.txt against your download. The separate remoq.exe is the command line tool.
