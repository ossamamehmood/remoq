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
});
