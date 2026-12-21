# 1.1.0 preview review

## Findings and changes

The public v1.0.0 release contained zero downloadable assets at inspection. The GitHub workflow ran packaging only for a tag push, reused filenames across platforms and ignored release errors. The new workflow builds on branches, separates test and publication permissions, checks the installer on Windows, and creates a draft on a matching tag.

The existing host and connect commands printed a pairing request and exited. No transport delivered it. The MCP state could never reach live and its success branch fabricated a result. The preview removes those CLI paths and unimplemented tool claims. The real Windows adapter uses a new local consent prompt per action, bounded PNG capture and foreground checks during text entry.

The earlier Tauri folder had a UI component and configuration without a runnable Rust entry point. A native Windows settings window now ships alongside the existing Rust CLI. The website serves matching files directly and falls back to GitHub releases when binaries are absent.

## Checks performed

- All 16 workspace tests passed on Linux. Clippy passed with warnings denied for the Windows target.
- RustSec flagged RUSTSEC-2026-0620. Updated ed25519-dalek to 3.0 and curve25519-dalek to 5.1.0. A repeat scan of the lockfile against 1,673 advisories reported no vulnerabilities. The npm audit reported zero known vulnerabilities.
- Wine 10 on an isolated virtual display ran the 64-bit installer, installed binaries, GUI and CLI. Verified default rejection, approval, a left-click request, visible typing of “Remoq smoke test” in Notepad, PNG output, disconnection, upgrade, relaunch and removal. Initial input batching lost characters. Sending key pairs with a short pause fixed the observed problem.
- Used a separate test executable with simulated older version metadata and the actual HTTPS preview installer. Clicking the top update button downloaded, verified, installed and relaunched the new build. Compared installed files with the originals. The production update endpoint still needs a real newer GitHub release.
- Downloaded both files anonymously from the Vercel preview and compared SHA-256 with local output. Chromium verified the links and page width at 320, 390 and 1280 pixels.
- The Linux microbenchmark measured 1.69 µs per control encode/decode and 26.22 µs to mask 22,848 pixels in a synthetic 1080p buffer in one run. These library measurements do not measure interactive latency. Live capture is on demand and limited to 10 million pixels.

## Remaining validation

Native Windows 10/11 installation, high DPI and multi-monitor behavior, actual client compatibility, signed installation and a live GitHub upgrade remain unverified. Existing users of the earlier preview need the latest installer manually because these builds share the same version. A separately authenticated remote transport, remote human sessions, automatic redaction and hosted agent connections remain unimplemented. No access to a user's personal desktop was established.

Reviewed [RustDesk session permission handling](https://github.com/rustdesk/rustdesk/blob/master/src/ui_session_interface.rs) and [Tauri updater verification](https://github.com/tauri-apps/plugins-workspace/blob/v2/plugins/updater/src/updater.rs). The present updater checks a GitHub-provided digest. Tauri's independent signature check provides a stronger trust model.
