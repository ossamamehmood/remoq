# Remoq attended sessions · research and release plan

## Existing product and naming

Retain Remoq. The owner controls github.com/ossamamehmood/remoq and remoq.vercel.app. GitHub already lists v1.0.0, v1.1.0 and v1.2.0. Preserve those artifacts. A successor needs a fresh tag after acceptance. Verisign RDAP reports remoq.com registered. Social handles and trademark clearance are unverified. Do not buy, reserve, rename or claim availability without evidence.

## Product research and licensing

| Source | Evidence and trade-off | Decision |
| --- | --- | --- |
| [RustDesk](https://github.com/rustdesk/rustdesk) | ID-based rendezvous, explicit permissions, relay and native capture. AGPL-3.0. | Study flow only. Do not copy source or bundle binaries. |
| [noVNC](https://github.com/novnc/noVNC) | Browser viewer, mainly MPL-2.0, requires VNC plus WebSocket server. | Avoid exposing a VNC port. |
| [FreeRDP](https://github.com/FreeRDP/FreeRDP) | Apache-2.0 RDP stack. Depends on an RDP-enabled host. | A future enterprise adapter, outside the initial transport. |
| [WebRTC samples](https://github.com/webrtc/samples) | BSD-3-Clause. Browser capture, adaptive video, ICE and encrypted data channels. | Use platform implementations. No custom media codec or crypto. |
| [PeerJS](https://github.com/peers/peerjs) and [PeerServer](https://github.com/peers/peerjs-server) | MIT, ID-based WebRTC discovery. Public service has no product SLA. | Use for rendezvous, isolate from capture and input, allow self-hosted tests. Preserve dependency attribution. |
| [MCP](https://modelcontextprotocol.io/) | Stdio clients run processes on the client computer. Browser agents can instead join a viewer. | Keep the small Rust server and its per-action authorization. Never assume a named hosted product can launch a local process. |

Design follows the owner's [Design Intelligence](https://github.com/ossamamehmood/Design-Intelligence) precision UI, anti-slop, typography, scroll and launch-film guidance. Keep Geist, dark surfaces, chartreuse actions, keyboard navigation, explicit state and a single play button. [LeadPure](https://github.com/ossamamehmood/LeadPure) pairs a film with evidence and security links. [NEXORA](https://github.com/ossamamehmood/NEXORA) puts installation and safety up front. The requested Orpath repository was unavailable under the owner's account. Keep the narrated evergreen film and README preview accurate to working capabilities.

## Architecture and delivery sequence

1. Add a connection screen for human and AI guest requests. The host creates a single-use ID and a separate random secret. Guest enters both and selects the role. No login credentials in URLs, analytics or storage. Guest labels are self-declared.
2. Broker only signaling. Bind offers, answers, role and connection ID to possession of the random secret using standard Web Crypto HMAC. WebRTC negotiates DTLS-SRTP for screen video and SCTP over DTLS for requests. Use the browser capture picker only after an explicit host click. No sound, clipboard, file transfer, shell or generic RPC. Limit sharing to a specific window where possible. Pause disables the track, stop closes connections and capture. Require new approval on session loss. Never silently restore consent.
3. Keep native input behind the existing local Rust desktop prompts. A separate, explicitly launched loopback companion can mediate allowlisted click and text requests, with origin checks, session capability and additional host approval. Browser-only hosts must be clearly labeled view-only. Remote agents use the guest surface on their own machine. Local MCP remains independently usable. Do not forward arbitrary MCP calls.
4. Test separate browser contexts against private signaling. Exercise bad secret, rejection, role, capture, pause/resume, disconnect, expiry, stale messages and a network interruption. Validate local approval on clean OS runners, compare code paths to the threat model, run the Cloudflare diff review and dependency audits. Use test desktops and synthetic content only.
5. Stage the source and evidence away from stable downloads. Deploy the frontend on HTTPS, pin dependencies, verify production headers, sign each package and validate installed updates. Roll back the website by promoting the previous deployment. Keep the previous stable artifacts intact. Do not publish any release until all gates pass.

## Security and release gates

Treat peer data, any signaling operator and remote clients as untrusted. Share secrets privately. Code delivered by the hosting origin and the local OS are trusted. A browser focus shortcut is insufficient as a global kill switch. Require native persistent session controls, permission revocation, password and private-window masking, clipboard/file isolation, replay resistance and independent audit before production. On failed negotiation, close and re-pair. For longer operation, test short-lived renewable authorization, key rotation and host revocation before adding consent-preserving recovery. Unattended access is outside this build.

Test two physical machines for each Windows/macOS/Linux pairing, LAN and mobile NAT, restrictive firewalls and relay fallback. Compare like-for-like 1080p, 30 fps scrolling, typing, static frames and video with AnyDesk, TeamViewer and Chrome Remote Desktop. Capture p50/p95 input-to-photon time, dropped frames, CPU, RSS, bandwidth, startup, installation size and reconnection time. Run 24-hour and 7-day soak tests with loss, roaming, sleep and handoff. Report raw samples and confidence intervals. No multiplier claims from microbenchmarks.

For Grok Build, check local stdio transport and actual tools. For ChatGPT Dots, Claude Duet, Muse, Hermes and other clients, separately verify browser operation, stdio configuration, image handling and host-side consent. Require evidence per product, OS and build. Ordinary hosted chat alone does not provide local execution. No claims of broad compatibility until validated.
