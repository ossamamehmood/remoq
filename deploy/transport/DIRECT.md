# Remoq Direct · browser viewer and ID directory

This source kit serves a single Connect page for humans and browser agents from the same independent machine that handles ID registration. It uses no Vercel services. The desktop host must be a matching direct build with the same directory. The v1.10.0 public installers use an incompatible protocol.

The directory stores public device keys and IDs in SQLite. Registration, invitations and one offer and answer per request use small HTTPS or WebSocket messages. The package accepts no relay upgrades. Once the session starts, video and input travel over WebRTC and the directory sockets close. Google and Cloudflare STUN and the remote participant can learn network metadata. Browsers with no usable WebRTC route cannot connect in this mode.

## Try two local browser profiles

Install Node.js 24 and run these commands from the repository or extracted kit root on Linux or macOS.

```sh
cd apps/web
npm ci --ignore-scripts
REMOQ_TEST=1 VITE_REMOQ_ORIGIN=ws://127.0.0.1:9080 npm run build:direct
REMOQ_TEST=1 REMOQ_DIRECT_SITE=1 node transport/server.js
```

On Windows PowerShell use the following commands instead.

```powershell
Set-Location apps/web
npm.cmd ci --ignore-scripts
$env:REMOQ_TEST = "1"
$env:VITE_REMOQ_ORIGIN = "ws://127.0.0.1:9080"
npm.cmd run build:direct
$env:REMOQ_DIRECT_SITE = "1"
node transport/server.js
```

Open http://127.0.0.1:9080/ in two different Chromium profiles. On one side select **Start invitation**. Enter that profile's nine-digit ID on the other side, enter a display name and click **Connect**. Verify the name and approve on the host. A browser host can share a tab. Live system input requires the matching native desktop host. Stop the test with Ctrl+C. Local test data is ephemeral. Do not expose this test server to the internet.

## Publish on an independent host

Use a dedicated hostname with DNS pointing to a machine you control. The following example uses Caddy on Linux for HTTPS and a systemd service bound to loopback. Use a fresh shell, without test variables. Replace the example hostname in both steps. Never put credentials in Vite variables.

1. Put the kit under /opt/remoq. In /opt/remoq/apps/web run as an unprivileged builder

   ```sh
   npm ci --ignore-scripts
   VITE_REMOQ_ORIGIN=wss://connect.example.org npm run build:direct
   npm prune --omit=dev --ignore-scripts
   ```

2. Give the service read access to the source and direct-build directory. Set only `REMOQ_DIRECT_SITE=1` in /etc/remoq-transport.env. Leave REMOQ_TEST and REMOQ_ALLOW_RELAY unset. The site pins the HTTPS origin from its compiled page. No persistent relay service key is required. Install deploy/transport/remoq-transport.service under /etc/systemd/system. Check the Node path in ExecStart, then run `systemctl daemon-reload` and `systemctl enable --now remoq-transport`. Back up /var/lib/remoq-transport/remoq.sqlite with SQLite backup tooling. Preserve this file during updates.
3. Use deploy/transport/Caddyfile on a dedicated proxy, setting REMOQ_HOST to connect.example.org for Caddy. Only publish HTTPS and the HTTP port needed for certificate provisioning. Keep 9080 private. The file forwards the actual client address to the loopback service. Do not enable proxy trust on a directly exposed listener.
4. Verify that https://connect.example.org/health returns 204, the root opens Connect and /relay cannot upgrade. In the Remoq Direct desktop release enter the matching HTTPS origin at first launch. For a source build set VITE_REMOQ_SELF_HOST=1 during both the desktop build and panel generation. Leave VITE_REMOQ_ALLOW_RELAY unset. Test two independent profiles, denial, pause and disconnect before sharing the address. Every participant must trust the directory and verify the person requesting access. IDs alone do not prove identity.
5. To update, rebuild with the same endpoint and restart the service. The browser revalidates its cached page on reload. Reload only after ending a session.

An internet-accessible machine and bandwidth are required for the directory and page. No public hosting or cloud-agent account is included. This is a self-hosting development kit, separate from the published desktop release.
