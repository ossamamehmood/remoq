// Run against the loopback-only PeerServer described in docs/sessions.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
(async () => {
  const url = "http://127.0.0.1:5178/#connect";
  const browser = await chromium.launch({
    executablePath: process.env.CHROME || "/usr/bin/chromium",
    args: ["--disable-background-timer-throttling"],
  });
  try {
    const h = await browser.newPage(),
      g = await browser.newPage();
    for (const p of [h, g]) {
      p.setDefaultTimeout(14000);
      p.on("pageerror", (e) => console.error(e));
      p.on("console", (m) => {
        if (m.type() === "error") console.error(m.text().slice(0, 160));
      });
    }
    await h.addInitScript(() => {
      window.captures = 0;
      const Peer = RTCPeerConnection;
      window.RTCPeerConnection = class extends Peer {
        addTrack(...args) {
          window.mediaConnection = this;
          return super.addTrack(...args);
        }
      };
      Object.defineProperty(screen, "isExtended", {
        get: () => !!window.multiDisplay,
      });
      navigator.mediaDevices.getDisplayMedia = async () => {
        window.captures++;
        const canvas = document.createElement("canvas");
        canvas.width = 800;
        canvas.height = 450;
        const c = canvas.getContext("2d");
        setInterval(() => {
          c.fillStyle = "#bcff55";
          c.fillRect(0, 0, 800, 450);
          c.fillStyle = "black";
          c.fillText("Test " + Date.now(), 100, 200);
        }, 80);
        window.synthetic = canvas.captureStream(12);
        const track = window.synthetic.getVideoTracks()[0];
        track.getSettings = () => ({
          displaySurface: window.surface || "browser",
          width: screen.width,
          height: screen.height,
        });
        return window.synthetic;
      };
    });
    const calls = [];
    await h.route("**/action", async (route) => {
      assert.equal(route.request().headers()["x-remoq"], "a".repeat(48));
      calls.push(route.request().postDataJSON());
      await route.fulfill({ status: 204 });
    });
    const ui = await browser.newPage({ reducedMotion: "reduce" });
    ui.setDefaultTimeout(12000);
    try {
      await ui.goto(url.split("#")[0]);
      await ui.locator("h1").waitFor();
      assert.equal(await ui.locator("iframe").getAttribute("loading"), "lazy");
      assert.equal(await ui.evaluate(() => performance.getEntriesByType("resource")
        .some(r => /\/Connect-[^/]+\.js/.test(r.name))), false);
      for (const width of [360, 768, 1024, 1440]) {
        await ui.setViewportSize({width, height: 820});
        if (width === 360) {
          const toggle = ui.getByRole("button", { name: "Open navigation" });
          await toggle.click();
          await ui.getByRole("navigation").waitFor();
          await ui.keyboard.press("Escape");
          await toggle.waitFor();
          assert.equal(await toggle.getAttribute("aria-expanded"), "false");
        }
        for (const route of ["product", "interface", "downloads", "setup", "security", "connect"]) {
          await ui.evaluate(route => {location.hash = route}, route);
          await ui.waitForFunction(route => document.title.toLowerCase().endsWith(route), route);
          if (route === "connect") await ui.getByLabel("Connection ID").waitFor();
          await ui.evaluate(() => document.fonts.ready);
          assert.ok(await ui.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1),
            "Unexpected horizontal overflow on " + route + " at " + width);
        }
      }
      console.log("Route loading and viewport checks passed");
    } finally { await ui.close(); }
    await Promise.all([h.goto(url), g.goto(url)]);
    const click = (p, name) =>
      p.getByRole("button", { name, exact: true }).click();
    async function pair(role, bad = false, advance = 0) {
      const before = await h
        .getByLabel("Your ID", { exact: true })
        .inputValue();
      await h.getByLabel(/Your display name/).fill("Test host");
      await g.getByLabel(/Your display name/).fill("Test guest");
      await click(h, "Start invitation");
      await h.getByText("Private invitation").waitFor();
      if (advance) await h.clock.fastForward(advance);
      const id = await h.getByLabel("Your ID", { exact: true }).inputValue();
      assert.equal(id, before);
      const secret = await h
        .getByLabel("One-time password", { exact: true })
        .inputValue();
      await click(g, role);
      await g.getByLabel("Connection ID").fill(id);
      await g
        .getByLabel("One-time password")
        .fill(bad ? "0".repeat(32) : secret);
      await click(g, "Connect");
      return {id, secret};
    }
    // Close just the first pairing channel before the signed offer leaves.
    async function interrupt() {
      await g.evaluate(() => {
        const send = RTCDataChannel.prototype.send;
        RTCDataChannel.prototype.send = function (data) {
          RTCDataChannel.prototype.send = send;
          this.close();
        };
      });
    }
    async function waiting() {
      await h.getByText(/invitation is still active/).waitFor();
      await g.getByLabel("Connection ID").waitFor();
    }
    try {
      await interrupt();
      const {id, secret} = await pair("AI Agent");
      await waiting();
      assert(id === await h.getByLabel("Your ID", {exact: true}).inputValue());
      assert(secret === await h.getByLabel("One-time password", {exact:true}).inputValue());
      await h.getByText("Connection diagnostics").click();
      const log = h.locator("details pre").filter({hasText:"host still listening"});
      await log.waitFor();
      const text = await log.innerText();
      for (const item of [id, secret, "Test guest", "a=candidate:", "127.0.0.1"])
        assert(!text.includes(item));
      await g.getByLabel("Connection ID").fill(id);
      await g.getByLabel("One-time password").fill(secret);
      await click(g, "Connect");
      await h.getByText("AI Agent requests access").waitFor();
      await h.getByText("Test guest", {exact:false}).first().waitFor();
      await click(h, "Deny");
      await g.getByLabel("Connection ID").waitFor();
      assert(id !== await h.getByLabel("Your ID", {exact:true}).inputValue());
      console.log("Interrupted route retained invitation, named AI retry reached approval, denial rotated ID");
      await pair("AI Agent", true);
      await h.getByText(/Connection failed/).waitFor();
      await g.getByLabel("Connection ID").waitFor();
      console.log("Invalid password rejected");
      await pair("Human");
      await click(h, "Deny");
      await g.getByLabel("Connection ID").waitFor();
      assert.equal(await h.evaluate(() => window.captures), 0);
      console.log("Decline before capture passed");
      for (const role of ["Human", "AI Agent"]) {
        const input = role === "AI Agent";
        await h.evaluate(
          (value) => (window.surface = value),
          input ? "monitor" : "browser",
        );
        if (input) {
          await h.getByText("Optional local input companion").click();
          await h.getByLabel("Launcher token").fill("a".repeat(48));
        }
        await pair(role);
        await h.getByText(role + " requests access").waitFor();
        await h.locator(".bar bdi").filter({ hasText: "Test guest" }).waitFor();
        if (input) await h.getByLabel("Allow a window or an entire screen for this session").check();
        await click(h, "Accept");
        await g.waitForFunction(
          () => document.querySelector("video")?.videoWidth === 800,
        );
        await g.locator(".bar bdi").filter({ hasText: "Test host" }).waitFor();
        await click(g, "Connection stats");
        await g.getByRole("group", {name: "Connection measurements"}).waitFor();
        await g.locator(".session-stats span").first().waitFor();
        await click(g, "Connection stats");
        assert.equal(await g.locator(".session-stats").count(), 0);
        await click(g, "Full screen");
        await g.waitForFunction(() => !!document.fullscreenElement);
        await click(g, "Exit full screen");
        await g.waitForFunction(() => !document.fullscreenElement);
        const request = async () => {
          await g.getByRole("textbox").fill("sample");
          await click(g, "Request typing");
          await h.getByText("Review input").waitFor();
        };
        if (input) {
          await click(h, "Enable reviewed input");
          await request();
          await click(h, "Deny");
          await g.getByText("Input denied or unavailable.").waitFor();
          await request();
          await click(h, "Review on desktop");
        }
        await click(h, "Pause");
        await g.getByText("Host paused sharing.").waitFor();
        assert.equal(
          await h.evaluate(() => window.synthetic.getVideoTracks()[0].enabled),
          false,
        );
        await click(h, "Resume");
        await g
          .getByText(
            input ? "Live · input requires approval" : "Live · view only",
          )
          .waitFor();
        if (input) {
          await request();
          await click(h, "Review on desktop");
          await g.getByText("Input sent.").waitFor();
          assert.deepEqual(calls, [
            { kind: "connect" },
            { kind: "type", text: "sample" },
          ]);
          g.once("dialog", (dialog) => dialog.accept());
          await g.locator("video").click();
          await h.getByText("Review input").waitFor();
          await click(h, "Review on desktop");
          await g.getByText("Input sent.").waitFor();
          assert.equal(calls[2].kind, "click");
          const [cx, cy] = await h.evaluate(() => [
            screen.width / 2,
            screen.height / 2,
          ]);
          assert.ok(
            Math.abs(calls[2].x - cx) <= 2 && Math.abs(calls[2].y - cy) <= 2,
          );
          await h.evaluate(() => (window.multiDisplay = true));
          await g.getByRole("textbox").fill("blocked");
          await click(g, "Request typing");
          await g.waitForTimeout(300);
          assert.equal(await h.getByText("Review input").count(), 0);
          console.log(
            "Mock companion denied, interrupted and accepted requests passed",
          );
        }
        await h.keyboard.press("Control+Shift+X");
        await g.getByLabel("Connection ID").waitFor();
        assert.equal(
          await h.evaluate(
            () => window.synthetic.getVideoTracks()[0].readyState,
          ),
          "ended",
        );
        console.log(role, "pair, stream, pause, resume and disconnect passed");
      }
      await pair("Human");
      await click(h, "Accept");
      await h.getByText(/Only browser tabs/).waitFor();
      await g.getByLabel("Connection ID").waitFor();
      assert.equal(
        await h.evaluate(() => window.synthetic.getVideoTracks()[0].readyState),
        "ended",
      );
      await pair("Human");
      await h.getByLabel("Allow a window or an entire screen for this session").check();
      await click(h, "Accept");
      await g.waitForFunction(
        () => document.querySelector("video")?.videoWidth === 800,
      );
      assert.equal(await h.getByText("Enable reviewed input").count(), 0);
      await h.evaluate(() => (window.surface = "window"));
      await g.getByLabel("Connection ID").waitFor();
      console.log(
        "Explicit monitor approval, full screen and source switch cutoff passed",
      );
      await h.evaluate(() => (window.surface = "browser"));
      await pair("Human");
      await click(h, "Accept");
      await g.waitForFunction(
        () => document.querySelector("video")?.videoWidth === 800,
      );
      await h.evaluate(() => document.dispatchEvent(new Event("freeze")));
      await g.getByLabel("Connection ID").waitFor();
      assert.equal(
        await h.evaluate(() => window.synthetic.getVideoTracks()[0].readyState),
        "ended",
      );
      console.log("Page freeze stopped the capture");
      await pair("AI Agent");
      await click(h, "Accept");
      await g.waitForFunction(
        () => document.querySelector("video")?.videoWidth === 800,
      );
      // Simulate ICE state transitions on the actual authenticated channel.
      await h.evaluate(() => {
        const pc = window.mediaConnection;
        Object.defineProperty(pc,"connectionState",{configurable:true,value:"disconnected"});
        pc.dispatchEvent(new Event("connectionstatechange"));
      });
      await h.getByText(/reconnecting to the approved/).waitFor();
      await h.evaluate(() => {
        const pc = window.mediaConnection;
        delete pc.connectionState;
        pc.dispatchEvent(new Event("connectionstatechange"));
      });
      await h.getByText("Live · view only").waitFor();
      await g.getByText("Live · view only").waitFor();
      console.log("Original WebRTC channel recovered with a decoded frame");
      await h.evaluate(() => {
        window.originalNow = Date.now;
        Date.now = () => window.originalNow() + 601000;
      });
      await h.waitForTimeout(550);
      assert.equal(
        await h.evaluate(() => window.synthetic.getVideoTracks()[0].readyState),
        "live",
      );
      await h.evaluate(() => {
        Date.now = () => window.originalNow() + 8 * 3600000 + 1000;
      });
      await h.waitForTimeout(550);
      assert.equal(await h.evaluate(() => window.synthetic.getVideoTracks()[0].readyState),"live");
      await click(h,"Disconnect");
      await g.getByLabel("Connection ID").waitFor();
      await h.evaluate(() => {
        Date.now = window.originalNow;
      });
      console.log(
        "Approved session survived the previous eight-hour cutoff",
      );
      await h.clock.install();
      // Use part of the five-minute window before the interrupted attempt.
      const issue = h.getByRole("button", {name:"Start invitation",exact:true});
      await issue.waitFor();
      await interrupt();
      await pair("AI Agent", false, 240000);
      await waiting();
      await h.clock.fastForward(61000);
      await h.getByText("Invitation expired.").waitFor();
      console.log("Interrupted invitation expired on its original schedule");
    } catch (e) {
      console.error("Pairing regression failed. Session contents omitted.");
      throw e;
    }
  } finally {
    await browser.close();
  }
})();
