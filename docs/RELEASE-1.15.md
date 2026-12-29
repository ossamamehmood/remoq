# Remoq Direct 1.15.0

Use the desktop app to host and the [browser viewer](https://remoq.vercel.app/#connect) or a matching desktop app to join. Give the guest your nine-digit ID, keep Connect open, verify the caller independently and approve only the permissions needed. Old temporary links are ignored.

## Before testing a cloud browser

**Direct only** means both networks must allow WebRTC. A guest that gathers no ICE candidates cannot reach approval in this mode. **Direct first** indicates that an independent encrypted relay is configured. No public relay was active at packaging time. Muse and Dots have not been verified in their own environments.

The public clients check a small operator configuration file on GitHub at startup. No ID or session content is included. If the file is unavailable, empty or invalid, the connection stays direct-only. A configured independent service can see network metadata. Screen content and input do not pass through Vercel.

## Changes

- Connect by ID with separate approval and control permission for humans and agents.
- Skip duplicate relay images and negotiate WebP for low-data sessions with JPEG fallback. Frame rates vary with motion, capture source, hardware and available bandwidth.
- Use touch controls, a short-text keyboard and an expanded viewer on phones. To share a phone mirrored to a desktop, select the single-window option in the computer browser. Native Android and iOS broadcast apps are not included.

## Downloads

Use **Remoq-Setup-x64.exe** on Windows. The separate remoq.exe is the CLI. On macOS select arm64 for Apple silicon or x64 for Intel. Linux x64 requires X11. Verify the archive against SHA256SUMS.txt. Windows builds are unsigned. macOS builds are ad hoc signed and not notarized.
