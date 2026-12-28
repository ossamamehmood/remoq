# Self-hosting the Week 2 transport

This branch is for isolated testing. The current public installers use the older protocol. Match both clients and the transport to one revision. Keep the stable website and installers together until the entire migration passes. Do not put a server key in Vite, the website, an installer, an issue or a chat.

## Cost and connectivity

The software needs no subscription. An already available continuously running host with persistent local storage, a DNS name, TLS and adequate bandwidth is required for public connections. A private LAN machine alone cannot serve an arbitrary cloud browser. Check your network terms, egress allowance and firewall before deployment. Leave the desktop ports closed. Only the proxy receives public connections. No addresses from other remote desktop services are used.

A relay consumes approximately 2.25 GB of outgoing traffic per hour at 5 Mbps, plus incoming traffic and overhead. The directory is a single instance. There is no horizontal failover. Scale or limit access before accepting public traffic. The example is for a trusted test group.

## Direct-only deployment (default)

[Run the standalone Connect page and ID directory](../../deploy/transport/DIRECT.md) on one independent host. This deployment serves the same viewer for people and browser agents and disables relay traffic.

A public ID still requires a reachable directory with persistent storage and a stable HTTPS/WSS origin. One small independent host can handle signaling. No media service, video storage or relay bandwidth is needed for direct sessions. Keep both relay flags unset. The directory rejects WebSocket upgrades to /relay and issues no relay leases. Clients reject remote TURN candidates and do not open compatibility sockets. This does not govern underlying VPN routing. Static website downloads, device registration, STUN and invitation messages still use some network capacity.

For restricted-network testing only, opt into relay traffic with `VITE_REMOQ_ALLOW_RELAY=1` at build time on both clients and `REMOQ_ALLOW_RELAY=1` on the independent server. This can consume significant bandwidth. The production rollout guard still applies. Use separate builds and a private origin for relay tests.

## Run the isolated tests

Use Node 24 and current Chrome or Chromium. From the repository root, in one terminal run

```sh
cd apps/web
npm ci
export VITE_REMOQ_ORIGIN=ws://127.0.0.1:9080
# This suite also exercises relay fallback on loopback only.
export VITE_REMOQ_ALLOW_RELAY=1 REMOQ_ALLOW_RELAY=1
npm run build
REMOQ_TEST=1 node transport/server.js
```

In a second terminal run

```sh
cd apps/web
npm run preview -- --host 127.0.0.1 --port 5178
```

In a third terminal run

```sh
cd apps/web
export TEST_WEB=http://127.0.0.1:5178/#connect
export CHROME=/usr/bin/chromium
node tests/directory.mjs
FORCE_RELAY=1 node tests/registered.cjs
DIRECT=1 node tests/registered.cjs
NO_PAIR=1 node tests/registered.cjs
```

The last two tests require a browser that gathers ICE candidates. A managed browser may only support relay testing. Leave its network policy intact. For a duration run set SOAK_SECONDS=2700 alongside DIRECT=1 or FORCE_RELAY=1. For process restart testing, rebuild the web app with VITE_REMOQ_ORIGIN=ws://127.0.0.1:9085 and run `node tests/restart-service.cjs` against the preview. It starts and stops its own local process. Test mode uses ephemeral keys and storage by default. Never expose it publicly.

For the direct-only suite omit both relay exports, build and start the server, then preview on port 5194. From apps/web run `node tests/direct-only.cjs`, `DIRECT=1 node tests/registered.cjs` and `DIRECT=1 SOURCE_HZ=120 node tests/performance.cjs` without TEST_WEB. The first test works even on networks that cannot establish a direct route.

## Independent Linux host

1. Install Node 24 and Caddy from trusted packages. Copy the reviewed revision to /opt/remoq with read-only access for the service user. Run `npm ci --omit=dev --ignore-scripts` under apps/web as an unprivileged build user. Verify that /usr/bin/node is the intended runtime or adjust ExecStart.
2. Provision /etc/remoq-transport.env as root with permissions 0600. Generate a fresh 32-byte service key locally once. The file needs REMOQ_SERVICE_KEY as 64 lowercase hexadecimal characters and REMOQ_ORIGINS as an exact comma-separated list of approved HTTPS frontends without trailing slashes. Keep the key and database stable over restarts. Do not use test mode. The file must be outside the source checkout.
3. Install [the systemd unit](../../deploy/transport/remoq-transport.service) under /etc/systemd/system. Run `systemctl daemon-reload` and `systemctl enable --now remoq-transport`. The Node process binds only to 127.0.0.1. Confirm `curl -i http://127.0.0.1:9080/health` returns 204.
4. Use the [Caddy example](../../deploy/transport/Caddyfile) on a dedicated origin. Supply REMOQ_HOST to Caddy as the DNS hostname. Allow HTTPS and certificate validation. Caddy must overwrite X-Real-IP. Never trust a client-provided forwarding header. This example assumes the proxy is the first public hop. Validate the Caddy configuration, reload, verify the public certificate and 204 response on /health, then check a real WebSocket upgrade from each permitted origin. A healthy HTTP endpoint alone does not prove media delivery.
5. Set VITE_REMOQ_ORIGIN to the same wss origin without a path for the web build, the desktop bundle and panel.mjs. This variable is public. Use `npm run build && npm run build:desktop && node panel.mjs` in apps/web with the environment exported. Copy build/panel.html to apps/native/panel.html before packaging. A missing origin disables new sessions. Never route this domain through a Vercel rewrite or a serverless proxy.
6. Test with independent browser profiles and disposable desktops before admitting users. Track aggregate network bytes for each plane. Do not log raw WebSocket frames, credentials, names, device IDs, SDP, or content. Protect backups of the SQLite registry. Restoring old mappings can conflict with newer device assignments. Treat loss of database integrity as an identity incident and stop accepting connections.

## Trust and limits

- The directory maps a public ID to a signed device key. It is trusted for first contact, availability and routing. A display name or role does not authenticate a person or AI provider. Prior approved contacts pin a public key locally. Forgetting a contact clears that protection. Private browsing, clearing site data or using another profile changes the device key. IDs cannot be recovered from a display name.
- The server issues a random challenge per socket. Clients sign the operation, target, public key and fresh exchange key. Both sides verify the other signature and derive a session key using ECDH and HKDF bound to the room and ordered IDs. Direct descriptions are authenticated. The directory sees SDP, routing metadata and direct-request display names. WebRTC encrypts direct traffic. The separate WebSocket data path uses authenticated encryption and distinct directional keys. Further independent security review is required before broad deployment.
- A public ID permits only a request. Hosts must explicitly start listening and approve each connection. New invitations default to private availability. Opting in permits favorites to see availability during that invitation. The server receives challenge-scoped hashes for blocking and visibility. An operator can correlate these with stored public keys. A block applies to a device key. Clearing storage can create a different identity.
- The service applies admission, concurrency, payload, packet, backlog and per-connection bandwidth limits for abuse resistance. Per-IP limits can affect users behind shared NAT. Invitations and approval prompts expire. Relay leases renew from active traffic, with a 150-second rolling expiry and 120-second relay client recovery window. No desktop secret or video is written to the database. Ending a session clears client authorization. A relay ticket alone cannot decrypt or resume an approved stream.
- On rollback, stop new requests, end test sessions and restore the prior matching site and app artifacts. The older protocol has different credentials and may consume Vercel bandwidth. Never forward a new ID-only request to a legacy host.

## Build settings and opt-in companion

For the native package job set the GitHub Actions repository variable `VITE_REMOQ_ORIGIN`. Configure the same build variable for the Vercel site and a separate test frontend origin during staging. Both release builds reject an absent endpoint. The validator cannot detect a custom DNS alias or reverse proxy to Vercel. Verify the deployed route independently.

The optional reviewed-input companion starts on a random loopback port. To permit its origin, set REMOQ_REVIEWED_HOST=1 on the transport server. That setting accepts HTTP origins on high ports of 127.0.0.1, including other local applications. It is disabled by default. The companion uses a separate browser origin per launch and therefore cannot promise a stable device ID. Prefer the native app for continuity. Never send a companion launch token to a guest.

## Main and public rollout

The source on main can advance independently of the stable website. Vercel skips production Git builds while either the shared endpoint is missing or `REMOQ_PUBLIC_READY` is unset. A second check in Vite rejects a forced production build without approval. Preview builds still run. CI uses a reserved, non-routable test address for installer validation when GitHub has no endpoint. Never distribute TEST-ONLY artifacts.

Configure the same independent `VITE_REMOQ_ORIGIN` for the Vercel preview and GitHub builds first. Verify the [release criteria](VERIFICATION.md) with matching clients, retain the previous deployment for rollback, then update the version, draft workflow and release notes together. Only after verification set the production endpoint and `REMOQ_PUBLIC_READY=1` in Vercel and the corresponding repository variables in GitHub. Stage the installers manually and promote the matching site and downloads together. Removing the flag stops future releases but does not roll back a live deployment.
