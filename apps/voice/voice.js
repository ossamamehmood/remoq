(() => {
  const id = "remoq-voice-panel";
  if (document.getElementById(id)) return;
  const address = location.href,
    root = document.createElement("div");
  root.id = id;
  const ui = root.attachShadow({ mode: "closed" });
  ui.innerHTML = `<style>
 :host{all:initial;position:fixed;top:20px;right:20px;z-index:2147483647;display:block;width:min(340px,92vw);background:#101615;color:#f4f8f2;border:1px solid #465346;border-radius:16px;box-shadow:0 16px 55px #0005;font:14px/1.45 system-ui;padding:18px;box-sizing:border-box}
 b{color:#beff62}button,textarea{font:inherit;border:0;border-radius:8px;padding:9px 12px;background:#28332f;color:white}button{cursor:pointer;margin:4px 3px 0 0}button:disabled{opacity:.5}textarea{display:block;width:100%;box-sizing:border-box;margin:12px 0;min-height:100px}button.send{background:#beff62;color:#102014;font-weight:650}button.close{float:right;margin:0;padding:3px 10px}p{font-size:12px;color:#c4d0c6}</style>
 <button class="close" aria-label="Close">×</button><b>Remoq Voice</b><div></div>
 <p>Check your signed-in account and conversation. Browser dictation may send audio to your browser’s speech provider. Pause sharing before dictating.</p>
 <textarea aria-label="Message" maxlength="4000" placeholder="Speak, type or paste a draft"></textarea>
 <button class="call">Start voice</button><button class="mic">Dictate</button><button class="paste">Insert</button><button class="send">Send once</button>
 <p role="status">Only the selected chat is targeted.</p>`;
  const q = (s) => ui.querySelector(s),
    draft = q("textarea"),
    mic = q(".mic"),
    status = (t) => (q("[role=status]").textContent = t);
  document.documentElement.append(root);
  q("div").textContent = location.hostname;
  const speech = window.SpeechRecognition || window.webkitSpeechRecognition;
  let rec = null,
    pending = false;
  function block(flag) {
    q(".call").disabled = q(".send").disabled = q(".paste").disabled = flag;
  }
  q(".close").onclick = () => {
    rec?.abort();
    root.remove();
  };
  mic.onclick = () => {
    if (rec) {
      rec.stop();
      return;
    }
    if (!speech) {
      status("Use system dictation in the message box.");
      draft.focus();
      return;
    }
    const r = (rec = new speech()),
      prefix = draft.value.trim();
    r.continuous = true;
    r.interimResults = true;
    r.lang = navigator.language;
    draft.readOnly = true;
    block(true);
    mic.textContent = "Stop";
    r.onresult = (e) => {
      draft.value = [
        prefix,
        ...Array.from(e.results, (x) => x[0].transcript.trim()),
      ]
        .filter(Boolean)
        .join(" ")
        .slice(0, 4000);
    };
    r.onerror = () =>
      status("Microphone unavailable. Try system dictation or type.");
    r.onend = () => {
      rec = null;
      mic.textContent = "Dictate";
      draft.readOnly = false;
      block(false);
    };
    try {
      r.start();
    } catch {
      r.onerror();
      r.onend();
    }
  };
  const visible = (el) =>
    el.getClientRects().length > 0 &&
    getComputedStyle(el).visibility === "visible";
  const one = (container, selector) => {
    const els = Array.from(container.querySelectorAll(selector)).filter(
      visible,
    );
    return els.length === 1 ? els[0] : null;
  };
  const content = (el) => (el.value ?? el.innerText).trim();
  q(".call").onclick = () => {
    if(rec || pending)return;
    const find=()=>location.href===address && document.visibilityState==="visible" &&
      one(document,'button[aria-label="Start voice mode" i],button[aria-label="Start voice chat" i],button[aria-label="Start voice conversation" i],button[aria-label="Start voice call" i]');
    const button=find();
    if(!button || button.disabled || button.getAttribute("aria-disabled")==="true")
      return status("Sign in to this conversation and check voice availability. If no single Start voice button is visible, use the provider’s controls.");
    if(!confirm("Start a voice conversation in this "+location.hostname+" tab? The provider may use your microphone."))return;
    if(find()!==button)return status("Chat changed. No call started.");
    button.click();
    status("Voice requested. Check the provider for connection and microphone permission.");
  };
  // Isolated extension world only. A reload, navigation or closed panel
  // invalidates the binding even if the browser reuses the tab number.
  globalThis.remoqVoiceAction=(start)=>{
    if(!root.isConnected || location.href!==address || pending || rec)return false;
    if(start)q(".call").click();
    return true;
  };
  async function deliver(send) {
    if (rec || pending || !draft.value.trim()) return;
    const text = draft.value.trim(),
      same = () =>
        root.isConnected &&
        location.href === address &&
        document.visibilityState === "visible";
    if (!same())
      return status("Chat changed. Close this panel and select a chat again.");
    const box = one(
      document,
      '#prompt-textarea,textarea:not([readonly]):not([disabled]),[contenteditable="true"][role="textbox"],[contenteditable="true"].ProseMirror',
    );
    if (!box || box.closest("form")?.querySelector("input[type=password]"))
      return status("No unique chat editor found. Copy the draft manually.");
    if (content(box) && content(box) !== text)
      return status("Existing message preserved. Clear the chat editor first.");
    pending = true;
    block(true);
    mic.disabled = draft.readOnly = true;
    try {
      if (!content(box)) {
        box.focus();
        document.execCommand("insertText", false, text);
      }
      await new Promise((resolve) => setTimeout(resolve, 450));
      if (!same() || !box.isConnected || content(box) !== text)
        return status("Check the chat editor. Nothing was submitted.");
      if (!send) return status("Inserted. Check the prompt before sending.");
      const form = box.closest("form");
      const button =
        form &&
        one(
          form,
          'button[data-testid="send-button"],button[aria-label="Send message" i],button[aria-label="Send" i],button[aria-label="Send prompt" i]',
        );
      if (
        !button ||
        button.disabled ||
        button.getAttribute("aria-disabled") === "true"
      )
        return status("Draft inserted. Use the chat’s own Send button.");
      if (
        !confirm(
          "Send this message in the current " +
            location.hostname +
            " chat?\n\n" +
            text,
        )
      )
        return status("Draft kept in the editor.");
      if (
        !same() ||
        !button.isConnected ||
        !box.isConnected ||
        content(box) !== text
      )
        return status("Chat changed. Nothing sent.");
      button.click();
      draft.value = "";
      status("Send clicked once. Check the chat for delivery.");
    } finally {
      pending = false;
      block(false);
      mic.disabled = draft.readOnly = false;
    }
  }
  q(".paste").onclick = () => deliver(false);
  q(".send").onclick = () => deliver(true);
})();
