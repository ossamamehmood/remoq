# Public compatibility deployment

For the Remoq operator only. No end user supplies a relay URL. Until a verified WSS origin is assigned, public builds remain direct-only.

Use a single instance with HTTPS and WebSocket upgrades, a hard zero-spend account limit and permission to relay encrypted desktop traffic. Verify transfer, compute and build allowances with the provider. Do not enable automatic paid overages. No permanent free capacity is guaranteed. Keep the relay outside Vercel and avoid any Vercel reverse proxy.

Build from apps/web with the Dockerfile at transport/Dockerfile. The unprivileged process reads PORT (9080 by default). Terminate TLS before exposing /signal and /relay and use /health for HTTP health checks. The default browser origin is https://remoq.vercel.app. Desktop requests use file://. Set REMOQ_ORIGINS only for additional verified browser deployments, including the production site in the comma-separated list. Only set REMOQ_TRUST_PROXY=1 when a trusted proxy overwrites X-Real-IP and blocks direct traffic.

The public service checks signatures and derives nine-digit routing IDs from the same device public keys as 1.12. It holds pairing and lease state in memory. An instance restart invalidates outstanding relay tickets. Both clients must connect to the same instance. A free service can go to sleep or exhaust its quota. Direct connectivity via PeerJS remains available when independent discovery is offline, provided both peers have WebRTC and can reach PeerJS.

## Verification before release

1. Build the Dockerfile, start the image on loopback with REMOQ_ORIGINS=http://127.0.0.1:5194 and test its /health endpoint. Use the Public ID workflow to check direct sessions, no ICE, disabled WebRTC, failure after approval and native input.
2. Deploy behind independent TLS. Use isolated profiles with synthetic capture for a cross-network test on the actual endpoint. Check no relay media on the healthy route, approval before capture, denial, same-ID retry, control, pause and stop. Check provider usage. Do not use third-party IDs.
3. Pin the tested WSS origin in apps/web/transport/origin.mjs as releaseCompatibility. Use the same commit for the website and installed clients. VITE_REMOQ_COMPATIBILITY is a build-time test override only. Do not use it for releases. The draft workflow refuses a blank, insecure or Vercel-hosted release origin.
4. Validate the deployed browser and packaged desktop on the same origin before publishing. To roll back, restore the prior deployment and client release. Do not route sessions through the website.
