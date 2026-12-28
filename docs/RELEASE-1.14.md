# Remoq Direct 1.14.0

**Direct WebRTC is required.** This release adds single-use AI invitation links. It does not include a public tunnel or an HTTPS relay. A cloud browser with no usable ICE candidates still cannot reach the host. Muse and ChatGPT Dots have not been verified end to end.

## Send an invitation

1. Open Connect on the host and choose **Create five-minute invitation**, then **Copy private invitation**. Keep the panel open.
2. Send the link privately to the intended guest. Opening it selects AI Agent and fills the host ID. The guest enters a display name and selects **Connect**.
3. Look for **One-time invitation verified**. Confirm the caller independently. Approve only the permissions you intend to share. Use the toolbar to pause or disconnect.

The first verified request consumes the invitation even if denied. You can revoke an unused invitation. Expiry limits new connections. Disconnect ends active access. Separate ID requests still require their own approval.

## Other changes

- The desktop panel can generate settings for a local MCP client. Each action still needs approval. Successful approved activity refreshes the ten-minute idle timeout.
- The viewer discards outdated pointer movements when input backs up.
- Discovery errors now distinguish a stalled connection from an offline ID.

## Downloads

- Windows x64 users can run Remoq-Setup-x64.exe or extract Remoq-Windows-x64.zip and run Remoq.exe. The standalone remoq.exe is the CLI.
- Use Remoq-macOS-arm64.tar.gz for Apple silicon or Remoq-macOS-x64.tar.gz for Intel Macs. Grant screen recording and accessibility access as needed.
- Extract Remoq-Linux-x64.tar.gz and run Remoq on X11.
- Remoq-Voice.zip is optional. Remoq-Direct-Source.zip contains the source. Compare downloads against SHA256SUMS.txt before installing.

Windows packages are unsigned. macOS packages are ad hoc signed and not notarized. Existing desktop users can check for updates from the idle Connect panel.
