const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME || "/usr/bin/chromium",
  });
  const proc = spawn(process.env.PANEL, ["--print-url"]);
  try {
    const page = await browser.newPage({
      viewport: { width: 1220, height: 970 },
    });
    page.setDefaultTimeout(10000);
    page.on("pageerror", console.error);
    page.on("console", (m) => {
      if (m.type() === "error") console.error(m.text().slice(0, 160));
    });
    await page.routeWebSocket("wss://0.peerjs.com/**", (socket) =>
      socket.send(JSON.stringify({ type: "OPEN" })),
    );
    const lines = require("node:readline")
      .createInterface({ input: proc.stdout })
      [Symbol.asyncIterator]();
    const url = (await lines.next()).value;
    assert.match(url, /^http:\/\/127\.0\.0\.1:\d+\/$/);
    await page.goto(url);
    await assert.rejects(fetch(url));
    const input = (name) => page.getByLabel(name, { exact: true });
    const button = (name) => page.getByRole("button", { name, exact: true });
    const id = await input("Your ID").inputValue();
    const password = await input("Your invitation password").inputValue();
    assert.match(id, /^[a-f0-9]{20}$/);
    assert.match(password, /^[a-f0-9]{32}$/);
    await button("New ID").click();
    const next = await input("Your ID").inputValue();
    assert.notEqual(id, next);
    assert.notEqual(
      password,
      await input("Your invitation password").inputValue(),
    );
    if (process.env.SHOT)
      await page.screenshot({ path: process.env.SHOT, fullPage: true });
    await page.getByLabel(/Your display name/).fill("Test host");
    await button("AI Agent").click();
    await input("Connection ID").fill(id);
    await input("One-time password").fill(password);
    assert.equal(await button("AI Agent").getAttribute("aria-pressed"), "true");
    await button("Create invitation").click();
    await page.getByText("Private invitation").waitFor();
    assert.equal(await input("Your ID").inputValue(), next);
    await button("Disconnect").click();
    assert.notEqual(await input("Your ID").inputValue(), next);
    console.log(
      "Standalone panel passed generation, rotation, guest form, invitation and disconnect",
    );
  } finally {
    proc.kill();
    await browser.close();
  }
})();
