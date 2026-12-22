# Testing attended desktop connections

Open [Connect by ID](https://remoq.vercel.app/#connect) or use the control center link. The public site supports attended, view-only tab sharing. Skip the source build and start at step 1 below when using the website. [Research and release plan](PLAN.md) · [Review findings](REVIEW.md)

## Start a browser host or viewer

Use Node 22 in a checkout of the attended-sessions branch. Run these commands on each test machine.

```sh
cd apps/web
npm ci
npm run build
npm run preview -- --host 127.0.0.1 --port 4173
```

Open http://127.0.0.1:4173/#connect in current desktop Chrome. Each test machine opens its own local copy. Keep the server bound to loopback.

1. The host creates an invitation and sends the ID and password privately. Verify the caller over a separate trusted channel. Anyone with both values can request access. The invitation expires in five minutes or after one attempt.
2. The guest selects Human or AI Agent, enters the host ID and password, and chooses Connect. The role is a label supplied by the caller. Both roles receive identical permissions.
3. The host checks the request and chooses a dedicated browser tab in the browser picker. The guest can see and record everything shared. Audio, clipboard sync and file transfer are disabled.
4. Pause stops new visible frames. A guest may retain prior frames. Use Disconnect, the browser's stop-sharing control, or Ctrl+Shift+X while the page is focused. A dropped connection requires a new invitation. The intended limit is ten minutes.

Default discovery uses public PeerJS and Google STUN. Participants and infrastructure can observe network metadata. Direct connections can fail across restrictive networks. There is no TURN fallback. Never expose the local HTTP service to other machines.

## Experimental reviewed input for isolated local development only

On an isolated host with the existing Rust desktop prerequisites, run these commands from the checkout root.

```sh
cargo build --release --locked --bin remoq
cd apps/web
npm ci
npm run build
npm run host
```

Use the printed loopback URL on the host. Expand Optional local input companion, enter the private launcher token and hide the terminal before creating the invitation. Never send this token to a guest. Restart the launcher for a new input session.

Use a single disposable display at 100% scaling and browser zoom. Full monitor capture is required for coordinate mapping. The browser must report one non-extended screen with matching dimensions. Close private apps and disable notifications. Choose Enable reviewed input and confirm on the desktop. The guest may propose one click or up to 256 printable ASCII characters. Inspect the request, choose Deny or Review on desktop, switch to the intended window within three seconds and check the native prompt. Deny if focus or target is uncertain. Pause cancels queued requests. Actions already delivered to the OS cannot be recalled. Ctrl+C in the launcher stops the companion. Stop video separately.

## Agent compatibility

A browser agent needs its own interactive WebRTC desktop browser, video perception, form interaction and access to the invitation. The guest needs no native Remoq program when using a hosted copy of this frontend. Test with harmless synthetic data. The browser tests automate the UI, without invoking a named model. ChatGPT Dots, Claude Duet, Grok, Muse and Hermes have no verified end-to-end session here. Local MCP clients can launch `remoq agent mcp` on the same machine as the controlled desktop. Stdio alone does not bridge a hosted chat to a remote computer.

## Reproduce tests

The [workflow](../../.github/workflows/sessions.yml) starts a private loopback broker and two Chrome contexts with synthetic canvas capture and an intercepted companion. The test uses browser WebRTC and requires local ICE connectivity. No network policy changes are required by the app. After building the binary and web assets on Linux, run `node tests/host.cjs` from apps/web for the separate real companion denial checks. Test accepted native input manually on isolated OS desktops before promotion.
