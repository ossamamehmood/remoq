# Week 2 • transport decision record

Baseline 3ee4b83 (v1.10.0). Evidence collected 27 December 2026. Production release is blocked pending deployment and field validation.

## Current path

PeerJS previously carried a pairing channel in addition to the WebRTC media connection. When no guest candidate was found, the encrypted JPEG and input path defaulted to the Vercel project at /api/relay. That server requested 300 seconds. [Vercel](https://vercel.com/docs/functions/websockets) documents the socket lifetime. The application mapped most counterpart closures to 4003. Its 1008 covered invalid framing, duplicate state, teardown races and data arriving after the opposite socket closed. Neither proves a billing event. The Hobby log window excluded the December 23 event. No historical per-route byte attribution was available. No relay credentials appeared in the Vercel environment listing. GitHub Actions secrets could not be listed. The test Chromium policy restricts non-proxied UDP. A completed gather without candidates is evidence of no browser route at that moment, not evidence of a specific NAT type.

## Upstream review

No source imported. GitHub metadata snapshot below gives stars / forks and latest release returned by GitHub. Upstream performance claims were not reproduced. Repositories showed recent pushes in December 2026. Tests in upstream trees are not evidence of passing Remoq tests.

| Project, revision and path | Metadata | Observations and decision |
|---|---|---|
| [RustDesk](https://github.com/rustdesk/rustdesk/blob/8cf22665d/src/client.rs) and [server](https://github.com/rustdesk/rustdesk-server/blob/691a45e85/src/rendezvous_server.rs) | AGPL-3.0, 137843 / 22815, 1.5.5 and 11071 / 2982, 1.1.16 | Client attempts traversal and verifies the channel binding. Server registers device keys separately from src/relay_server.rs. Keep discovery separate from forwarding. |
| [FluxDesk](https://github.com/Fluxdeskk/FluxDesk/blob/e1f45a4c5/net/src/routes.rs) | AGPL-3.0, 279 / 36, v1.0.1 | iroh route probes rank relays. src/screenlink.cpp sends screen requests. src/mcp.cpp implements tools/list and tests/mcp.cpp exists. No interoperability, file transfer, TLS or performance claim inferred from its README. |
| [TailRemote](https://github.com/LewisOrton/tailremote/blob/aeb64bb4d/tailrtc/src/bwe.c) | AGPL-3.0, 17888 / 1512, v2.5.1 | Native bandwidth estimation uses loss, delay trend and rate. Its LAN/Tailscale model and HEVC assumptions do not solve arbitrary browser reachability. Linux includes local and peer auth tests. |
| [Sunshine](https://github.com/LizardByte/Sunshine/blob/c3b0557a2/src/video.cpp) and [Moonlight](https://github.com/moonlight-stream/moonlight-common-c/blob/b9260364c/src/VideoStream.c) | GPL-3.0, 45520 / 2636, v2026.914.23361 and 595 / 488, no common-c release returned | Hardware encoder probing and RTP reordering are valuable. Retain the browser's native WebRTC stack first. |
| [Pion](https://github.com/pion/webrtc/blob/a9a0c4e5d/peerconnection.go) | MIT, 17000 / 1942, v4.2.31 | Peer connection owns data channel creation and media. Avoid adding a Go runtime for the same facility. |
| [coturn](https://github.com/coturn/coturn/blob/6a498675a/examples/etc/turnserver.conf) | BSD style, GitHub NOASSERTION, 14647 / 2295, docker/4.19.2-r | Supports shared-secret temporary credentials. Keep service keys off clients. TURN requires an actual accessible server. |

[AnyDesk](https://support.anydesk.com/docs/settings) documents optional direct connections and [firewall settings](https://support.anydesk.com/firewall). [TeamViewer](https://www.teamviewer.com/en/global/support/knowledge-base/teamviewer-remote/troubleshooting/ports-used-by-teamviewer/) prefers UDP/TCP 5938 with fallback 443. [Chrome Remote Desktop](https://support.google.com/chrome/answer/1649523?hl=en) requires local sharing consent. These are product documents, not evidence about private source or measured performance.

## Target flow

    Local device key → authenticated registration → private host listening
    Guest ID request → bind fresh session to both device keys
      → WebRTC offer with ICE candidates → host consent → answer → direct WebRTC
      → no usable candidate → stop before dialing in direct-only builds
      → optional deployment only → TURN or independent relay with consent
    Live → pause on loss → same authorized pair plus fresh frame → live
    Deny, stop, permission loss or failed authentication → closed

The independent Connect page needs no Vercel assets or functions. The separate marketing site can still serve static assets. A self-hosted Node service with persistent SQLite storage handles enrollment and bounded signaling. TLS and a trusted registry bind IDs to device keys. The operator must protect this registry from key substitution. No public directory. Names are self-reported. A device key cannot grant remote access. Local consent remains mandatory. Keep the working release intact until the new service is provisioned. Do not use another project's public relay.

## Cost and gates

A 5 Mbps stream sends approximately 2.25 GB per hour through each relay direction (ingress and egress), excluding overhead. Direct sessions have zero broker media egress. Two 48 KB descriptions per pairing are roughly 96 MB per 1000 calls plus registration and framing. Self-hosting has no new software subscription but the operator supplies connectivity, storage and bandwidth.

Reproduce candidate gathering, route nomination, host gating, request contention, wrong keys, reset, denial, revocation and reconnect on isolated desktops. Test short clicks, exact text, real movement, file bytes and both directions across distinct networks. Measure static downloads separately from signal and transport traffic. Require independent relay proof from a restricted browser, 45-minute active and overnight runs, matched low/high hardware latency and resource measurements, and signed-package checks before release. Do not extrapolate from local synthetic video.
