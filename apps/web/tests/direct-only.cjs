// Force an empty candidate list in the guest, regardless of runner networking.
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const WebSocket = require("ws");
const url = process.env.TEST_WEB || "http://127.0.0.1:5194/#connect";
async function run() {
  const relay = new WebSocket((process.env.VITE_REMOQ_ORIGIN || "ws://127.0.0.1:9080") + "/relay", { origin: new URL(url).origin });
  await new Promise((resolve, reject) => {
    relay.once("open", () => reject(Error("Relay endpoint should be closed")));
    relay.once("error", resolve);
  });
  const browser = await chromium.launch({ executablePath: process.env.CHROME || "/usr/bin/chromium" });
  try {
    const host = await browser.newPage(), guest = await browser.newPage();
    const click = (p,name) => p.getByRole("button",{name,exact:true}).click();
    const connections = [];
    for (const p of [host,guest]) {
      p.setDefaultTimeout(15000);
      p.on("websocket", s => connections.push(new URL(s.url()).pathname));
    }
    await guest.addInitScript(() => {
      window.RTCPeerConnection = class extends RTCPeerConnection {
        get iceGatheringState() { return "complete"; }
        get localDescription() {
          return {sdp: super.localDescription.sdp.replace(/^a=candidate:.*$/gm, "")};
        }
      };
    });
    await Promise.all([host.goto(url),guest.goto(url)]);
    await click(host,"Start invitation");
    await host.getByText("Private invitation").waitFor();
    const id = host.getByLabel("Your ID",{exact:true});
    const original = await id.inputValue();
    assert.match(original,/^\d{9}$/);
    assert.equal(await guest.getByLabel(/compatibility relay|password/i).count(),0);
    for (const role of ["AI Agent","Human"]) {
      await guest.getByLabel("Your display name").fill("Guest");
      await click(guest,role);
      await guest.getByLabel("Connection ID").fill(original);
      await click(guest,"Connect");
      await guest.getByText(/Direct connection unavailable/).first().waitFor();
      await host.getByText("Private invitation").waitFor();
      assert.equal(await id.inputValue(),original);
    }
    assert.ok(connections.length && connections.every(p => p === "/signal"));
    console.log("Direct-only server refused relay. Both empty-ICE retries preserved the invitation.");
  } finally { await browser.close(); }
}
run();
