# Remoq 1.5.0

The native host now supports live mouse and keyboard control for an approved person or interactive browser agent. Start an invitation on the desktop. The guest chooses Human or AI Agent on the [Connect page](https://remoq.vercel.app/#connect), enters a name, the nine-digit ID and the single-use password. Verify the caller independently. Names and roles are self-reported.

Select **Allow mouse and keyboard control**, then **Accept** and confirm **Allow live control**. Leave the box clear for viewing only. Click inside the video to focus input. The toolbar shows the guest name and offers Pause, Resume and Disconnect. Ctrl+Shift+X ends the session on Windows and Linux. On macOS use Command+Shift+X.

## Downloads

- Windows x64 — run Remoq-Setup-x64.exe as a standard user, or extract the entire Windows ZIP and launch Remoq.exe. Close the old app and MCP client first. The 1.4 updater has a 32 MB limit, so install this upgrade manually. Later Windows installers can be downloaded from the new app after confirmation and digest verification.
- macOS — use arm64 for Apple silicon or x64 for Intel. Extract and open Remoq.app. Grant Screen Recording and Accessibility when needed. Apple silicon was cross-built and architecture checked. The live test used Intel.
- Linux x64 — extract and run ./Remoq on X11. Live control requires one display and does not support Wayland.
- Agents — use the browser viewer, or use remoq.exe for a local Windows MCP client. macOS bundles the CLI in Contents/MacOS and Linux in resources. The local MCP server keeps its separate ten-minute, per-action approval model.
- Remoq Voice — extract the ZIP and follow its README to dictate in your selected chat tab. Confirm before submission. Chat layouts and browser speech recognition vary. Use manual submission if needed.

## Safety and compatibility

Live access can operate applications with your user permissions and reveal everything displayed. Close private windows. Do not leave a session unattended. Invitations expire in five minutes. Live sessions last up to eight hours. Reconnect with a fresh invitation. There is no unattended login or network relay. Browser hosts share video only. Some system shortcuts remain local.

The agent role was tested with an automated Chrome guest and an isolated editor. A named provider must offer an interactive browser capable of WebRTC and targeting video. A chat account alone does not grant that capability. No provider-specific certification or automatic account selection is implied.

Check SHA256SUMS.txt before installation. Windows packages lack publisher signing. Mac bundles use ad hoc signatures without Apple notarization. Keep OS protections enabled.
