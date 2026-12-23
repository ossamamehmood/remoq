const { chromium } = require("playwright");
const { spawn } = require("node:child_process");
const { createInterface } = require("node:readline");
const assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME || "/usr/bin/chromium",
  });
  const fixture = spawn("/tmp/remoq-launch");
  try {
    const lines = createInterface({ input: fixture.stdout })[
      Symbol.asyncIterator
    ]();
    const host = (await lines.next()).value,
      guest = (await lines.next()).value;
    const { origin } = new URL(host);
    const claim = (originHeader, key) =>
      fetch(origin + "/claim", {
        method: "POST",
        headers: { Origin: originHeader, "X-Remoq-Launch": key },
      });
    assert.equal(
      (await claim("https://other.invalid", "a".repeat(48))).status,
      403,
    );
    assert.equal((await claim(origin, "b".repeat(48))).status, 403);
    const p = await browser.newPage();
    p.setDefaultTimeout(10000);
    p.on("pageerror", console.error);
    p.on("console", (msg) => {
      if (msg.type() === "error") console.error(msg.text());
    });
    let resolveOffer;
    const offer = new Promise((r) => (resolveOffer = r));
    await p.routeWebSocket("wss://0.peerjs.com/**", (socket) => {
      socket.onMessage((data) => {
        const m = JSON.parse(data);
        if (m.type === "OFFER") resolveOffer(m.dst);
      });
      socket.send(JSON.stringify({ type: "OPEN" }));
    });
    await p.goto(host);
    await p.getByLabel("Your ID", { exact: true }).waitFor();
    assert.equal(p.url(), origin + "/");
    assert.equal(
      await p.getByLabel("Your ID", { exact: true }).inputValue(),
      "0123456789abcdef0123",
    );
    assert.equal(
      await p.getByLabel("One-time password", { exact: true }).inputValue(),
      "0123456789abcdef0123456789abcdef",
    );
    await assert.rejects(claim(origin, "a".repeat(48)));
    // The mock accepts signaling but never answers the WebRTC offer. Capture
    // the initial dialog even on runners where ICE immediately finds no route.
    await p.addInitScript(() => {
      new MutationObserver((_, observer) => {
        const heading = document.querySelector("dialog[open] h3");
        if (heading) {
          window.firstGuestStage = heading.textContent;
          observer.disconnect();
        }
      }).observe(document, { childList: true, subtree: true, attributes: true });
    });
    await p.goto(guest);
    assert.equal(
      await Promise.race([
        offer,
        new Promise((resolve) => setTimeout(resolve, 5000)),
      ]),
      "remoq-0123456789abcdef0123",
    );
    assert.equal(await p.evaluate(() => window.firstGuestStage), "Connecting to host");
    assert.equal(await p.getByRole("heading", { name: "Waiting for approval" }).count(), 0);
    console.log(
      "Native launch handoff passed for host and guest with simulated signaling",
    );
  } finally {
    fixture.kill();
    await browser.close();
  }
})();
