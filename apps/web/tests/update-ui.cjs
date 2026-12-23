// Exercise only the desktop panel with a simulated preload bridge.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME || "/usr/bin/chromium" });
  try {
    const p = await browser.newPage();
    p.setDefaultTimeout(7000);
    await p.addInitScript(() => {
      window.prompts = 0;
      window.next = location.search ? "" : "v1.8.0";
      window.remoq = {
        name: "Fixture", action() {}, checkUpdate: async () => window.next,
        installUpdate: async () => { window.prompts++; return false; },
      };
    });
    const url = "http://127.0.0.1/panel.html";
    await p.route(url + "**", route => route.fulfill({ path: "build/panel.html" }));
    await p.goto(url);
    await p.waitForFunction(() => window.prompts === 1);
    const button = name => p.getByRole("button", {name, exact:true});
    await button("Update and restart").click();
    assert.equal(await p.evaluate(() => window.prompts), 2);
    await p.goto(url + "?current");
    await p.getByText("Up to date").waitFor();
    await p.evaluate(() => Object.defineProperty(window, "next", {value:"offline"}));
    await button("Check for updates").click();
    await p.getByText("Could not check for updates").waitFor();
    assert.equal(await p.evaluate(() => window.prompts), 0);
    console.log("Startup prompt, Later, manual retry and offline state passed");
  } finally { await browser.close(); }
})();
