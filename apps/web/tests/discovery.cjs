const { chromium } = require("playwright");
const assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME || "/usr/bin/chromium",
  });
  try {
    const context = await browser.newContext();
    const page = await context.newPage();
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
    const other = await page.context().newPage();
    const sockets = [];
    other.on("websocket", socket => sockets.push(socket.url()));
    await other.addInitScript(() => {
      const desc = Object.getOwnPropertyDescriptor(RTCPeerConnection.prototype,"localDescription");
      Object.defineProperty(RTCPeerConnection.prototype,"localDescription", {
        get() {
          const offer = desc.get.call(this);
          return offer && {type: offer.type, sdp: offer.sdp.replace(/^a=candidate:.*$/gm, "")};
        }
      });
    });
    await other.goto(page.url());
    await other.getByText(/Another tab is using this ID/).waitFor({timeout:5000});
    assert.equal(sockets.length,0);
    assert.equal(await id.inputValue(),first);
    await page.close();
    assert.equal(await other.getByLabel("Your ID",{exact:true}).inputValue({timeout:12000}),first);
    console.log("Second tab recovered the same ID without reset or reload");
    await other.getByRole("button",{name:"AI Agent",exact:true}).click();
    const target = first === "123456789" ? "987654321" : "123456789";
    await other.getByLabel("Connection ID",{exact:true}).fill(target);
    await other.getByRole("button",{name:"Connect",exact:true}).click();
    await other.getByRole("status").filter({hasText:/no local ICE candidates.*host was not contacted/i}).waitFor({timeout:12000});
    await other.getByText("Connection diagnostics",{exact:true}).click();
    // The details toggle event runs asynchronously after the click.
    const panel = other.locator("details[open] pre").filter({hasText:/No local ICE candidates/});
    await panel.waitFor({timeout:5000});
    const trace = await panel.innerText();
    assert.match(trace,/Remoq v[0-9]+\.[0-9]+\.[0-9]+/);
    assert.match(trace,/No local ICE candidates/);
    assert.ok(!trace.includes(target) && !trace.includes(first));
    console.log("Zero-candidate failure identified before host contact, build shown and IDs redacted");
  } finally {
    await browser.close();
  }
})();
