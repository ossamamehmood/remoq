# Remoq 1.7.0

## Update and restart

The desktop app checks for newer stable versions on startup and every six hours while idle. Choose **Update and restart** in the startup prompt, or choose **Later** and use the button above Connect when you are ready. Use **Check for updates** to retry at any time outside a session.

Remoq downloads the platform package, checks the size and SHA-256 digest, then installs it and restarts. No manual download or setup wizard is needed for future updates in a supported writable installation. Finish any open session and close other copies and local MCP clients first.

## Getting 1.7.0

- **Windows x64** — Use the update button in the installed 1.5 or 1.6 app, or run Remoq-Setup-x64.exe. Updates use the silent per-user installer. Updating from the portable ZIP creates a standard installation. The original ZIP folder stays unchanged.
- **Mac** — Choose arm64 for Apple silicon or x64 for Intel. Extract the archive and put Remoq.app in a writable folder, such as Applications inside your home directory.
- **Linux x64** — Extract the full archive to a writable location. Keep the Remoq-linux-x64 folder name and run ./Remoq inside it. Live input requires X11. Linux needs a working Chromium sandbox. On systems that restrict user namespaces, ask your administrator for a per-application policy before starting Remoq.
- **Mac and Linux users on 1.6 or earlier** — Install 1.7 manually once. Previous builds can only open the downloads page on those platforms. Future updates keep the previous copy in a hidden .remoq-previous-* directory alongside the app for recovery.
- **Other downloads** — remoq.exe is the standalone Windows CLI. Remoq-Voice.zip is the optional browser extension. Install standalone tools separately.

The updater trusts GitHub release metadata. Windows executables are unsigned. Mac bundles are ad hoc signed without Apple notarization. Keep OS protections enabled. See SHA256SUMS.txt for manual verification.

[Connect in the browser](https://remoq.vercel.app/#connect) · [Desktop guide](https://github.com/ossamamehmood/remoq/blob/v1.7.0/apps/native/README.md)
