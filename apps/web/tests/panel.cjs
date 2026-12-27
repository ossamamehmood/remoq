const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME || "/usr/bin/chromium",
  });
  const processes = [];
  async function openPanel() {
    const proc = spawn(process.env.PANEL, ["--print-url"]);
    processes.push(proc);
    const page = await browser.newPage({
      viewport: { width: 1220, height: 970 },
    });
    page.setDefaultTimeout(10000);
    page.on("pageerror", console.error);
    page.on("console", (m) => {
      if (m.type() === "error") console.error(m.text().slice(0, 160));
    });
    const lines = require("node:readline")
      .createInterface({ input: proc.stdout })
      [Symbol.asyncIterator]();
    const url = (await lines.next()).value;
    assert.match(url, /^http:\/\/127\.0\.0\.1:\d+\/$/);
    await page.goto(url);
    await assert.rejects(fetch(url));
    await page.getByRole("button", {name:"Start invitation"}).click({trial:true});
    const id = await page.getByLabel("Your ID", {exact:true}).inputValue();
    assert.match(id, /^[0-9]{9}$/);
    assert.equal(await page.getByLabel(/password/i).count(), 0);
    return {page, id};
  }
  try {
    const {page:host, id} = await openPanel();
    const {page:guest, id:other} = await openPanel();
    assert.notEqual(id, other);
    if (process.env.SHOT)
      await host.screenshot({path: process.env.SHOT, fullPage:true});
    const click = (page, name) => page.getByRole("button", {name, exact:true}).click();
    await click(host, "Start invitation");
    await host.getByText("Private invitation").waitFor();
    await guest.getByLabel("Your display name").fill("Test guest");
    await click(guest, "AI Agent");
    await guest.getByLabel("Connection ID").fill(id);
    await guest.getByLabel("Use compatibility relay first").check();
    await click(guest, "Connect");
    await host.getByText("AI Agent requests access").waitFor();
    await click(host, "Deny");
    await guest.getByLabel("Connection ID").waitFor();
    await host.getByRole("button", {name:"Start invitation"}).click({trial:true});
    assert.equal(await host.getByLabel("Your ID", {exact:true}).inputValue(), id);
    console.log("Standalone panels passed registration, invitation, denial and stable ID");
  } finally {
    for (const proc of processes) proc.kill();
    await browser.close();
  }
})();
