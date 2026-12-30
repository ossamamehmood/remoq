## Official Remoq rooms

See [1.18 room limits and transfer](../../docs/RELEASE-1.18.md). The independent server instructions below apply only to separately operated deployments.

## Independent compatibility deployment

For the Remoq operator only. No end user supplies a relay URL. Configure this route only for independent builds.

Use a single instance with HTTPS and WebSocket upgrades, a hard zero-spend account limit and permission to relay encrypted desktop traffic. Verify transfer, compute and build allowances with the provider. Do not enable automatic paid overages. No permanent free capacity is guaranteed. Keep the relay outside Vercel and avoid any Vercel reverse proxy.

Build from apps/web with the Dockerfile at transport/Dockerfile. The unprivileged process reads PORT (9080 by default). Terminate TLS before exposing /signal and /relay and use /health for HTTP health checks. The default browser origin is https://remoq.vercel.app. Desktop requests use file://. Set REMOQ_ORIGINS only for additional verified browser deployments, including the production site in the comma-separated list. Only set REMOQ_TRUST_PROXY=1 when a trusted proxy overwrites X-Real-IP and blocks direct traffic.

The public service checks signatures and derives nine-digit routing IDs from the same device public keys as 1.12. It holds pairing and lease state in memory. An instance restart invalidates outstanding relay tickets. Both clients must connect to the same instance. A free service can go to sleep or exhaust its quota. Direct connectivity via PeerJS remains available when independent discovery is offline, provided both peers have WebRTC and can reach PeerJS.

## Networks that allow HTTPS requests only

Expose `/poll/signal/` and `/poll/relay/` on the same independent TLS origin as the WebSockets. Preserve trailing slashes, the query string, Origin and custom headers. Allow GET, POST and OPTIONS with a timeout of at least 40 seconds. Disable caching and request logging, including query strings, headers and bodies. Keep the process on a single instance because routing and session keys live in memory.

When an independent WebSocket fails to open within five seconds, the client tries Engine.IO long polling. Each transport has a separate random session header. The desktop panel can omit Origin on local file requests and uses a desktop marker that web CORS does not permit. These headers do not authenticate a person. The signed device exchange, relay tickets, host approval, control grant and encrypted records still apply. Media stays direct when WebRTC succeeds. Polling uses more requests and bandwidth than WebSockets and cannot promise equivalent latency.

## Agent transfer budget

Both WebSocket and HTTPS polling use image pacing for AI Agent sessions, including reconnects. The host requests WebP when supported, reduces oversized frames, and skips identical images. The target for sustained image payload is 20,000 bytes per second (72 MB/hour per stream) with a short burst allowance. Authentication, control records, transport overhead, and delivery in both directions add traffic. This is neither a billing estimate nor an account-wide quota. Human sessions and direct WebRTC use separate adaptation.

For an isolated benchmark use the Public ID workflow's fallback job. It forces a guest offer with no candidates, checks that host approval and authorized input work, samples motion and idle payload separately, and measures the visible effect of a click. WebSocket measurements are received application payload. HTTPS measurements count encoded polling responses. Neither is a provider transfer meter.

A successful HTTPS GET to PeerJS does not demonstrate working WebSocket discovery or a usable ICE path. Verify that the operator and guest network permit the service and trust its certificate chain. Never disable TLS checks. If the guest cannot reach that origin or the service runs out of quota, the relay is unavailable.

## Verification before release

1. Build the Dockerfile, start the image on loopback with REMOQ_ORIGINS=http://127.0.0.1:5194 and test its /health endpoint. Use the Public ID workflow to check direct sessions, no ICE, disabled WebRTC, failure after approval and native input.
2. Deploy behind independent TLS. Use isolated profiles with synthetic capture for a cross-network test on the actual endpoint. Check no relay media on the healthy route, approval before capture, denial, same-ID retry, control, pause and stop. Check provider usage. Do not use third-party IDs.
3. Verify control of the assigned Render hostname and the production TLS service before setting the single `origin` in `deploy/transport/public-v1.json` on main. Only the exact WSS host remoq-transport.onrender.com or a Render suffix of 1–32 lowercase letters and digits is supported. The website and public desktop panel read this file once on opening Connect. Both ends must reload after propagation. Clear the value **before** decommissioning the service. Keep control of the hostname until cached responses and old sessions expire. Never put credentials or paths in this file.
4. Validate the deployed browser and packaged desktop on the same origin before publishing. To roll back, restore the prior deployment and client release. Do not route sessions through the website.

## ID-only verification

Use separate guest and host profiles. With the local test service and preview running as in the Public ID workflow, run these checks from `apps/web`.

```sh
ROUTE=direct node tests/public.cjs
HTTP_ONLY=guest ROUTE=none node tests/public.cjs
HTTP_ONLY=1 ROUTE=none node tests/public.cjs
```

Check that a denied request never starts capture. Then use the same nine digits for a new AI Agent request and verify that the host is prompted again. The isolated agent comparison workflow adds a native Linux host and a browser guest using HTTPS polling. These fixtures cannot establish Muse or Dots compatibility.

Before release, use the packaged host and deployed viewer in an actual provider session. Record the selected transport, approval, first visible frame, scratch-editor input, pause and disconnect. Check the independent endpoint's transfer counters and confirm that no session requests go through Vercel. Keep links, device IDs, screen contents and credentials out of the report.

## Render operator deployment

Use the repository's `render.yaml` in a dedicated free Hobby workspace **without a payment method**. Verify this in Billing before deploying. Render [suspends free services after the included allowance is exhausted](https://render.com/docs/free) when no payment method is attached. With a payment method, outbound overages can be billable. The [included bandwidth](https://render.com/docs/outbound-bandwidth) is shared across the workspace. Site visitors need no Render account.

Deploy one instance from the tested commit. Auto-deploy is off because restarts invalidate in-memory sessions. Verify the assigned HTTPS hostname, including a cold start, before pinning the matching WSS origin. Serve only the static viewer from Vercel. Do not use a rewrite to reach the transport. Compare service egress with session diagnostics, which exclude HTTP headers and polling overhead. Free hosting can sleep and has no guaranteed availability or frame rate.
