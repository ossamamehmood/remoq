# Attended native sessions

## Implementation review

- [RustDesk connection server](https://github.com/rustdesk/rustdesk/blob/master/src/server/connection.rs) separates the initial authentication period from an authorized session and limits unauthenticated traffic. Remoq retains its own PeerJS discovery, time limits, password verification and host confirmation. RustDesk is AGPL-3.0. No code was imported.
- [noVNC RFB client](https://github.com/novnc/noVNC/blob/master/core/rfb.js) separates view-only sessions from input capture and releases input on state transitions. Remoq uses focused video events, resets held state on blur, guards pause transitions and maps the visible video rectangle into normalized display coordinates. No MPL code was copied.
- [Electron desktop capture](https://www.electronjs.org/docs/latest/api/desktop-capturer) and [display media requests](https://www.electronjs.org/docs/latest/api/session#sessetdisplaymediarequesthandlerhandler-opts) support the bundled WebRTC viewer and host. Electron is MIT-licensed and includes third-party components. It increases download size relative to the old launcher. It avoids separate browser tabs and IP-address handoffs on desktop.
- [Enigo](https://github.com/enigo-rs/enigo) is an MIT-licensed Rust adapter for desktop pointer and keyboard events. The helper receives bounded events via private pipes. It has no network listener. Live input requires a visible host toolbar, a desktop confirmation and a single display. Browser hosts do not get this bridge.

## Trust boundary

The desktop program loads a bundled panel in a sandboxed renderer. The main process checks the initiating window, applies host consent, controls the OS bridge and enforces a separate eight-hour cutoff. A WebRTC data channel carries display-relative mouse events and keys for the approved session. A nine-digit rendezvous ID is public. The separate 12-symbol random password has 60 bits of entropy. Confirm the displayed caller over a trusted channel, since a display name alone proves nothing. The remote party can act with the current user's permissions, including destructive operations. Test in a disposable account and never grant control to an unknown guest.

The host can pause or disconnect using a separate topmost toolbar. Focus loss releases held keys and buttons. Changing displays, locking the desktop, suspending or losing the renderer closes the session. A local voice or text draft goes to the connected viewer only when the user chooses Send message. Copy for chat copies the draft to the local clipboard. The optional Remoq Voice browser extension is scoped to a user-selected tab and needs confirmation before submission. It is not a provider API. No automatic Muse, Dots or Duet login or chat submission has been verified.

## Live input and diagnostics

The viewer keeps the most recent pointer sample until the next eligible animation frame. Button and wheel messages include their own position and discard pending motion. Resetting keyboard focus also clears queued movement. The host retains the session and permission checks for every forwarded input event.

[Connection stats](PERFORMANCE.md) reads numeric measurements locally. Neither candidate addresses nor the raw WebRTC report are sent to the guest as diagnostics.

## Verification limits

An isolated Linux X11 check used two independent app instances on virtual displays and private signaling. The test accepted an AI-role guest, clicked into an independent Tk text field and entered a known word. It paused, checked that further text was absent, resumed and disconnected. This does not establish compatibility with any specific AI service. The GitHub desktop fixtures also use an isolated editor on Windows, Intel macOS and Apple silicon. These tests substitute the native confirmation dialog in a disposable runner and use private signaling. They do not measure internet reliability, restricted networks, OS permission setup on a fresh machine or eight hours of continuous activity. The deadline test advances the host clock past ten minutes and eight hours.
