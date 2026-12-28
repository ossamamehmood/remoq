const { chromium } = require("playwright");
const assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME || "/usr/bin/chromium",
  });
  try {
    const page = await browser.newPage();
    await page.addInitScript(() => {
      const Real = window.WebSocket;
      window.WebSocket = class extends Real {
        constructor(...args) {
          if (window.stall)
            return Object.assign(new EventTarget(), {
              readyState: 0,
              close() {},
            });
          super(...args);
        }
      };
      window.stall = sessionStorage.stall === "yes";
    });
    await page.goto("http://127.0.0.1:5194/#connect");
    const id = page.getByLabel("Your ID", { exact: true });
    const first = await id.inputValue();
    await page.evaluate(() => {
      sessionStorage.stall = "yes";
    });
    await page.reload();
    await page.getByText(/Discovery timed out/).waitFor({ timeout: 14000 });
    assert.ok(
      await page
        .getByRole("button", { name: "Connect", exact: true })
        .isDisabled(),
    );
    await page.evaluate(() => {
      window.stall = false;
    });
    assert.equal(await id.inputValue({ timeout: 13000 }), first);
    console.log("Stalled discovery reported, original ID recovered");
  } finally {
    await browser.close();
  }
})();
