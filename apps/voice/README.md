# Remoq Voice

Extract the archive. In Chrome or Edge, open Extensions, enable Developer mode and use Load unpacked to select the extracted folder. Pin Remoq Voice.

1. On the host, use Pause on the floating bar for privacy. Text alone keeps streaming. Check the paused state before opening any private chat. You can use Windows dictation here and choose Copy for chat, or dictate in the extension instead.
2. Open the exact signed-in conversation on chatgpt.com, claude.ai, grok.com or muse.ai. Check your account. Click the extension icon on that tab. No API key, account scan, cookie access or background login is involved.
3. Paste a draft or choose Dictate. Browser speech recognition may send audio to its speech provider. Stop dictation to review all segments together. System dictation works in the text box too.
4. Choose Insert to review in the chat or Send once to confirm a single submission. If the page changes, the editor is ambiguous or the send button cannot be identified, finish manually. Check the chat for delivery before retrying. Close the panel, hide private content and resume Remoq.

A domain being supported for opening the panel does not certify the provider’s editor or computer-use tools. Sites and account tiers vary. The agent needs its own interactive cloud browser with a compatible Remoq route and the ability to join your invitation and operate a video viewer. Never send an invitation to an untrusted service. The extension does not read your session, send login details or create agent capabilities.

### Start voice in the development extension

Pause the session, open the intended conversation and click the Remoq Voice extension. **Start voice** asks for confirmation before clicking one visible, explicitly labelled provider voice control. If there is no unique match, use the provider's own UI. Check the account, microphone indicator and call state there. End the call with the provider. Resuming or disconnecting Remoq does not stop a separate provider call.

### Incoming requests in the agent viewer

The host can press **Call** during an approved AI Agent session. This does not require the extension. Remoq displays a request in the guest viewer. It cannot start another website’s microphone or access a signed-in conversation by itself. No automated Muse or Dots audio adapter ships with this change.

A provider that embeds its own integration in the guest viewer can listen on that window for `remoq:agent-call`. The event supplies these methods on `event.detail`.

- Call `started()` only after the provider confirms audio is active.
- Call `decline()` if voice is unavailable or permission is denied.
- Call `ended()` when the provider ends voice.
- Observe `signal` for cancellation. Cancel pending startup and stop only audio created for this request. Handle an abort during asynchronous startup too.

Treat this event as a UI request. Require provider authorization and microphone consent. Do not send credentials, session IDs or conversation contents to Remoq. The host sees the guest's report and cannot independently verify audio. The automated tests simulate these callbacks and check desktop input separately.

## Native Call handoff

Use the updated extension in your default browser. Select the original chat by clicking the extension icon in that tab. Leave its panel open. Only the last selected tab is eligible for one hour. A page reload, closed panel or different conversation requires selection again.

When approving an AI Agent on the desktop, enable the optional Call handoff. Call still signals the guest. It also opens a static help page without a session ID or chat address. Choose **Open selected conversation**, check the provider and confirm the microphone request. The extension clicks one unambiguous supported Start voice button. If you are logged out or the provider has no such control, sign in or use the provider directly. Verify actual audio in the provider and end it there.

This links a host-selected tab. A remote cloud viewer cannot prove which local conversation sent it. The desktop remains visible unless you explicitly pause. Only bind a conversation you are willing to share.
