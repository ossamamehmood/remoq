// Matched loopback workload. Synthetic motion, in-frame timestamps, and
// key-down acknowledgements stamped on the host. No operating system input.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const requestedHz = Number(process.env.SOURCE_HZ || 60);
const legacy = process.env.BASELINE === "1";
const click = (p, name) => p.getByRole("button", { name, exact: true }).click();
function distribution(values) {
  const a = values.slice().sort((x, y) => x - y);
  return [50, 95, 99].map((n) => a[Math.ceil((a.length * n) / 100) - 1]);
}
async function run() {
  const b = await chromium.launch({
    executablePath: process.env.CHROME || "/usr/bin/chromium",
    args: ["--disable-background-timer-throttling"],
  });
  const h = await b.newPage(),
    g = await b.newPage();
  try {
    let bytes = 0;
    g.on("websocket", (s) => {
      if (s.url().endsWith("/relay"))
        s.on("framereceived", (e) => (bytes += Buffer.byteLength(e.payload)));
    });
    await g.addInitScript(() => {
      window.RTCPeerConnection = class extends RTCPeerConnection {
        constructor(...args) { super(...args); window.pc = this; }
      };
    });
    await h.addInitScript((hz) => {
      window.sequence = 0;
      window.remoq = {
        name: "Bench",
        checkUpdate: async () => "",
        action() {},
        prepare() {return hz;},
        sharing: async () => true,
        pause() {},
        end() {},
        input(e) {
          if (e.op === "key" && e.key === "k" && e.down) window.sequence++;
        },
      };
      navigator.mediaDevices.getDisplayMedia = async () => {
        const c = document.createElement("canvas");
        c.width = 1920;
        c.height = 1080;
        const ctx = c.getContext("2d", { alpha: false });
        ctx.font = "20px monospace";
        setInterval(() => {
          const t = Date.now();
          ctx.fillStyle = "#151a24";
          ctx.fillRect(0, 0, 1920, 1080);
          for (let y = 0; y < 30; y++) {
            ctx.fillStyle = y % 2 ? "#aaebe5" : "#f0e0e1";
            ctx.fillText(
              "Workspace " + y + "    Review changes     " + y * 1337,
              72,
              100 + y * 36 - (Math.floor(t / 16) % 36),
            );
          }
          ctx.fillStyle = "#76aabb";
          ctx.fillRect(600 + (Math.floor(t / 4) % 900), 104, 300, 750);
          const stamp = (t & 0xffffff) + window.sequence * 16777216;
          for (let i = 0; i < 32; i++) {
            ctx.fillStyle = stamp & (1 << i) ? "white" : "black";
            ctx.fillRect(i * 60, 0, 60, 50);
          }
        }, Math.floor(1000 / hz));
        const stream = c.captureStream(hz);
        stream.getVideoTracks()[0].getSettings = () => ({
          displaySurface: "monitor",
          width: 1920,
          height: 1080,
        });
        return stream;
      };
    }, requestedHz);
    const url = process.env.TEST_WEB || "http://127.0.0.1:" + (legacy ? 5178 : 5194) + "/#connect";
    await Promise.all([h.goto(url), g.goto(url)]);
    await click(h, "Start invitation");
    await h.getByText("Private invitation").waitFor();
    await g.getByLabel("Your display name").fill("Bench");
    await click(g, "AI Agent");
    await g
      .getByLabel("Connection ID")
      .fill(await h.getByLabel("Your ID", { exact: true }).inputValue());
    if (legacy)
      await g
        .getByLabel("One-time password")
        .fill(
          await h.getByLabel("One-time password", { exact: true }).inputValue(),
        );
    if (!process.env.DIRECT) await g.getByLabel("Use compatibility relay first").check();
    await click(g, "Connect");
    await h.getByLabel("Allow mouse and keyboard control").check();
    await click(h, "Accept");
    await g.getByText("Live · mouse and keyboard enabled").waitFor();
    await g.locator("video").click();
    await g.waitForTimeout(2000);
    await g.evaluate(() => {
      const v = document.querySelector("video"),
        c = document.createElement("canvas");
      c.width = 32;
      c.height = 1;
      const ctx = c.getContext("2d", { willReadFrequently: true });
      window.samples = [];
      window.delays = [];
      window.widths = [];
      document.addEventListener(
        "keydown",
        (e) => {
          if (e.key === "k") window.sentAt = Date.now();
        },
        true,
      );
      const frame = () => {
        const t = Date.now();
        ctx.drawImage(
          v,
          0,
          0,
          v.videoWidth,
          Math.round((v.videoHeight * 50) / 1080),
          0,
          0,
          32,
          1,
        );
        const pixels = ctx.getImageData(0, 0, 32, 1).data;
        let bits = 0;
        for (let i = 0; i < 32; i++) if (pixels[4 * i] > 127) bits += 2 ** i;
        window.samples.push((t - bits) & 0xffffff);
        window.widths.push(v.videoWidth);
        if (bits >>> 24 === window.delays.length + 1 && window.sentAt) {
          window.delays.push(t - window.sentAt);
          window.sentAt = 0;
        }
        v.requestVideoFrameCallback(frame);
      };
      v.requestVideoFrameCallback(frame);
    });
    async function mediaStats() {
      if (!process.env.DIRECT) return {frames:0, bytes:0};
      return g.evaluate(async () => {
        const stats = await window.pc.getStats();
        const video = Array.from(stats.values()).find(item =>
          item.type === "inbound-rtp" && item.kind === "video");
        return {frames:video.framesDecoded, bytes:video.bytesReceived};
      });
    }
    const initial = await mediaStats();
    bytes = 0;
    const start = Date.now();
    for (let i = 0; i < 100; i++) {
      await g.keyboard.press("k");
      await g.waitForFunction((n) => window.delays.length === n, i + 1, {
        timeout: 5000,
      });
      await g.waitForTimeout(100);
    }
    const seconds = (Date.now() - start) / 1000;
    const end = await mediaStats();
    const { samples, delays, widths } = await g.evaluate(() => ({
      samples,
      delays,
      widths,
    }));
    assert.equal(await h.evaluate(() => window.sequence), 100);
    if (process.env.DIRECT) assert.equal(bytes, 0);
    console.log(
      JSON.stringify({
        legacy,
        requestedHz,
        decodedFps: (end.frames-initial.frames)/seconds,
        directVideoMbps: 8*(end.bytes-initial.bytes)/seconds/1e6,
        seconds,
        frames: samples.length,
        width: distribution(widths),
        fps: samples.length / seconds,
        frameAgeMs: distribution(samples),
        keyToVideoMs: distribution(delays),
        relayMbps: (8 * bytes) / seconds / 1e6,
      }),
    );
    await click(h, "Disconnect");
  } catch (e) {
    for (const page of [h, g])
      console.error(await page.getByRole("status").allTextContents());
    throw e;
  } finally {
    await b.close();
  }
}
run();
