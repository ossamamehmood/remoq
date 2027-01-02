chrome.action.onClicked.addListener(async (tab) => {
  const { protocol, hostname } = new URL(tab.url || "about:blank");
  if (
    protocol !== "https:" ||
    ![
      "chatgpt.com",
      "claude.ai",
      "grok.com",
      "muse.ai",
      "www.muse.ai",
    ].includes(hostname)
  ) {
    await chrome.action.setBadgeText({ text: "N/A", tabId: tab.id });
    return;
  }
  await chrome.action.setBadgeText({ text: "", tabId: tab.id });
  await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    files: ["voice.js"],
  });
  await chrome.storage.session.set({binding:{id:tab.id,until:Date.now()+3600000}});
});

// Bind only the tab the host explicitly selected, never search open chats.
chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (sender.url !== "https://remoq.vercel.app/voice.html" || sender.frameId !== 0 ||
      message !== "request-voice") return;
  (async () => {
    const {binding} = await chrome.storage.session.get("binding");
    if (!binding || binding.until < Date.now()) return false;
    const target = {tabId: binding.id};
    const run = async start => (await chrome.scripting.executeScript({
      target, func: flag => globalThis.remoqVoiceAction?.(flag) === true, args:[start]
    }))[0]?.result;
    if (!await run(false)) return false;
    const tab = await chrome.tabs.update(binding.id,{active:true});
    await chrome.windows.update(tab.windowId,{focused:true});
    return run(true);
  })().then(reply,()=>reply(false));
  return true;
});
