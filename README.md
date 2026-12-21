# Remoq for Windows

**1.1.0 preview** · [Download the installer and agent CLI](https://remoq-qln1w3onf-ossamamehmoods-projects.vercel.app) · [Review the test results](docs/RELEASE-1.1.md)

Remoq lets a local AI client request a screenshot, click or line of text on a Windows PC. The person at the PC reviews each action. This unsigned x64 preview was tested under Wine. Native Windows validation is pending.

## Start on Windows

1. Download [Remoq-Setup-x64.exe](https://remoq-qln1w3onf-ossamamehmoods-projects.vercel.app/Remoq-Setup-x64.exe). Compare its SHA-256 with the [checksum file](https://remoq-qln1w3onf-ossamamehmoods-projects.vercel.app/SHA256SUMS.txt) using `Get-FileHash .\Remoq-Setup-x64.exe` in PowerShell.
2. Run setup as a normal user. It installs to `%LOCALAPPDATA%\Programs\Remoq` and adds Start menu and desktop shortcuts. Windows may warn about an unknown publisher.
3. Open Remoq. Select the configuration text and press Ctrl+A, Ctrl+C. Merge its `remoq` entry into your client's MCP server settings. Restart the client.
4. Ask the client to call `remoq_connect`. Approve only requests you expect. Each action has a separate Yes/No prompt. No is the default.
5. Use `remoq_disconnect` or stop the server from your client. Closing the configuration window leaves the separate MCP process running. Stop that process before uninstalling through Windows Settings.

### Portable agent download

The [portable Windows CLI](https://remoq-qln1w3onf-ossamamehmoods-projects.vercel.app/remoq.exe) is also included in setup. A local client that can start an MCP server using standard input and output can launch it directly. For example, save it to `C:\Tools\remoq.exe` and configure the client as follows.

```json
{
  "mcpServers": {
    "remoq": {
      "command": "C:\\Tools\\remoq.exe",
      "args": ["agent", "mcp"]
    }
  }
}
```

A hosted chat service cannot launch this binary on your PC. The preview has no public listener, remote relay or cross-device pairing. Named clients including ChatGPT, Claude, Muse and Hermes have not been certified. Check that your client supports local stdio MCP and image content.

| Tool | Behavior |
| --- | --- |
| remoq_connect | Request a ten-minute local session |
| remoq_status | Check whether the session is connected |
| remoq_screenshot | Request one PNG of the primary display, up to 10 million pixels |
| remoq_click | Request one left click at primary display pixel coordinates x and y |
| remoq_type | Request 1–256 printable ASCII characters in the focused window |
| remoq_disconnect | End the session |

**Close private windows before sharing.** Screen capture has no automatic password masking. An approved action may expose sensitive information or change data. See [security notes](SECURITY.md).

## Updates

The installed window checks the latest stable GitHub release at launch. Click the top button to check again. A newer numeric version with a matching installer and SHA-256 digest enables **Update required / Update now**. Clicking downloads the installer, checks its digest, then starts a silent per-user upgrade and relaunch. Restart your MCP client to load the new agent. Standalone copies outside the installation folder are separate. The preview and final build must use different version numbers to trigger an update.

## Build and test

Use stable Rust, the x86_64-pc-windows-gnu target, MinGW-w64 and Debian 13 NSIS 3.11 with the amd64 Unicode stub.

```sh
cargo test --locked --workspace
cargo run --release --locked --bin remoq -- bench
rustup target add x86_64-pc-windows-gnu
cargo build --release --locked --target x86_64-pc-windows-gnu
mkdir -p dist
cp target/x86_64-pc-windows-gnu/release/{desktop,remoq}.exe dist/
makensis packaging/windows.nsi
(cd dist && sha256sum Remoq-Setup-x64.exe remoq.exe > SHA256SUMS.txt)
cp dist/{Remoq-Setup-x64.exe,remoq.exe,SHA256SUMS.txt} apps/web/public/
(cd apps/web && npm ci && npm run build)
```

The [workflow](.github/workflows/ci.yml) packages on Linux, tests the exact installer on a clean Windows runner, and builds the site with the same downloads. Matching version tags create a draft release with both executables and checksums. Publish after reviewing native test results. Deploy the generated website artifact to Vercel with the downloads intact.

The Rust desktop entry point is `crates/remoq-cli/src/bin/desktop.rs`. The earlier Tauri layout in `apps/desktop`, protocol models, redaction library and launch film are design and research material. They do not establish remote connectivity or active redaction in the shipped path.
