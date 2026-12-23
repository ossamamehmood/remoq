# Remoq 1.7.1

This patch fixes invitations that disappeared when a guest could not establish a WebRTC route.

- A single invitation accepts either Human or AI Agent guests. The host sees the guest's chosen role and display name before approval.
- Failed connections before credentials arrive release the guest attempt and preserve the original ID, password and five-minute deadline. Invalid authentication, denial and completed sessions still consume the invitation.
- The guest checks for media candidates before contacting a nine-digit host. When none are available, check network policy or configure a trusted relay.
- Open **Connection diagnostics** and choose **Copy diagnostics** to capture a local report before starting another session.
- **Network settings** includes a Cloudflare TURN address preset. It requires temporary TURN credentials. No managed relay or provider account is included. Cross-network connections can still fail.

Update the desktop host using **Check for updates** in 1.7.0 and refresh the [browser viewer](https://remoq.vercel.app/#connect). Choose Remoq-Setup-x64.exe on Windows, the arm64 or x64 Mac archive, or Linux x64 on X11. The lowercase remoq.exe is the standalone Windows CLI. Verify downloads against SHA256SUMS.txt. Windows builds are unsigned and Mac builds are ad hoc signed without notarization.

[Connection guide](https://github.com/ossamamehmood/remoq/blob/v1.7.1/docs/sessions/README.md#connection-diagnostics)
