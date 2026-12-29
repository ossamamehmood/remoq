# Remoq Direct 1.16.0

Open Connect in the desktop app on the computer you want to share. Enter its nine-digit ID on the [guest page](https://remoq.vercel.app/#connect) or in another desktop app. Verify the caller separately before accepting. Mouse and keyboard access require explicit permission.

## Connection requirements

The public build needs a working WebRTC route on both sides. ID lookup uses PeerJS. No public relay is active and Vercel does not carry desktop video or input. A cloud browser reporting zero ICE candidates cannot connect this way. Changing the ID or role will not resolve that failure. Muse and Dots have not been verified in their own cloud environments.

## Changes

- AI Agent mode asks WebRTC to preserve text resolution when bandwidth drops. Frame rate can fall under load. Hover bursts keep the first and latest coordinates while clicks and drags remain immediate.
- After control is granted, agents can use the Remote keyboard field to send short printable ASCII text and special keys. Pause or disconnect stops pending text.
- Desktop viewers automatically fit portrait video. Drag the handle sideways or use the arrow keys to move it. Double-click the handle to center it.
- Browsers without screen capture now decline incoming requests automatically and explain why. A phone browser can join an approved desktop. This release cannot broadcast or operate other iOS or Android apps from a browser. A phone mirrored into a computer window can be shared view-only.
- Connect shows the build and recovers ID ownership when another tab releases it.

## Downloads

Use **Remoq-Setup-x64.exe** on Windows. The separate remoq.exe is the CLI. On macOS select arm64 for Apple silicon or x64 for Intel. Linux x64 requires X11. Verify the archive against SHA256SUMS.txt. Windows builds are unsigned. macOS builds are ad hoc signed and not notarized.
