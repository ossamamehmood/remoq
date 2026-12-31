// Synthetic video and a recording-only desktop bridge. No OS access.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const url = process.env.TEST_WEB || "http://127.0.0.1:5194/#connect";
(async () => {
  const b = await chromium.launch({
    executablePath: process.env.CHROME || "/usr/bin/chromium",
    args: ["--disable-background-timer-throttling"],
  });
  const h = await b.newPage(),
    g = await b.newPage();
  try {
    const traffic = { signal: 0, relay: 0, unexpected: 0 };
    for (const p of [h, g]) {
      p.on("websocket", (s) => {
        const u = new URL(s.url());
        const kind =
          u.hostname !== "127.0.0.1"
            ? "unexpected"
            : u.pathname === "/signal"
              ? "signal"
              : u.pathname === "/relay"
                ? "relay"
                : "unexpected";
        for (const event of ["framesent", "framereceived"])
          s.on(event, (e) => (traffic[kind] += Buffer.byteLength(e.payload)));
      });
      p.setDefaultTimeout(30000);
      p.on("pageerror", (e) => console.error(e.name, e.message.slice(0, 100)));
      p.on("websocket", (s) => {
        if (s.url().includes("/relay")) {
          s.on("framereceived", (e) => {
            if (typeof e.payload === "string")
              console.log(p === h ? "host" : "guest", e.payload);
          });
          s.on("socketerror", () => console.error("socket error"));
        }
      });
    }
    await g.addInitScript(() => {
      const Base = WebSocket;
      window.WebSocket = class extends Base {
        constructor(url, ...args) {
          super(url, ...args);
          if (String(url).includes("/relay")) {
            window.relaySocket = this;
            if (window.down) this.close();
          }
        }
      };
    });
    if (process.env.STARTUP) {
      // Drop synthetic frames after scope validation. This keeps the
      // underlying track alive while starving only the sender.
      await h.addInitScript(() => {
        const pipe = ReadableStream.prototype.pipeThrough;
        ReadableStream.prototype.pipeThrough = function (transform, options) {
          const output = pipe.call(this, transform, options);
          return pipe.call(
            output,
            new TransformStream({
              transform(frame, controller) {
                if (window.withhold && frame instanceof VideoFrame)
                  frame.close();
                else controller.enqueue(frame);
              },
            }),
          );
        };
      });
      for (const page of [h, g])
        await page.addInitScript(() => {
          const RTC = RTCPeerConnection;
          window.RTCPeerConnection = class extends RTC {
            constructor(...args) {
              super(...args);
              window.testPc = this;
            }
          };
          window.videoSample = async () => {
            const report = await window.testPc.getStats();
            const result = {};
            report.forEach((s) => {
              if (s.kind !== "video") return;
              if (s.type === "media-source") result.source = s.frames;
              if (s.type === "outbound-rtp")
                Object.assign(result, {
                  sent: s.framesSent,
                  encoded: s.framesEncoded,
                  limited: s.qualityLimitationReason,
                  width: s.frameWidth,
                  encoder: s.encoderImplementation,
                });
              if (s.type === "inbound-rtp")
                Object.assign(result, {
                  received: s.framesReceived,
                  decoded: s.framesDecoded,
                  dropped: s.framesDropped,
                });
            });
            return result;
          };
        });
    }
    await h.addInitScript(
      ({ hd, browserOnly, variant }) => {
        window.actions = [];
        window.captures = 0;
        if (!browserOnly)
          window.remoq = {
            name: "Test host",
            checkUpdate: async () => "",
            action() {},
            prepare(v) {
              window.control = v.control;
              return 144;
            },
            sharing: async () => window.control,
            input: (e) => window.actions.push(e),
            pause() {},
            end() {},
          };
        navigator.mediaDevices.getDisplayMedia = async (options) => {
          window.requestRate = options.video.frameRate;
          window.captures++;
          const c = document.createElement("canvas");
          c.width = hd ? 1920 : 800;
          c.height = hd ? 1080 : 450;
          const ctx = c.getContext("2d", {
            willReadFrequently: variant === "cpu",
          });
          window.processed = 0;
          window.resets = 0;
          const replace = RTCRtpSender.prototype.replaceTrack;
          if (window.captures === 1)
            RTCRtpSender.prototype.replaceTrack = function (track) {
              if (track) window.resets++;
              return replace.call(this, track);
            };
          window.draws = 0;
          const t = setInterval(
            () => {
              if (track.readyState === "ended") {
                clearInterval(t);
                return;
              }
              window.draws++;
              ctx.fillStyle = "#bcff55";
              ctx.fillRect(0, 0, c.width, c.height);
              if (hd) {
                const x = Math.floor(performance.now() / 3) % c.width;
                ctx.fillStyle = "#3a52ff";
                ctx.fillRect(x, 100, 250, 900);
                ctx.fillStyle = "#141619";
                for (let y = 100; y < 1050; y += 32)
                  ctx.fillText("Remoq test motion " + y, (x + y) % 1700, y);
              }
              ctx.fillStyle = "black";
              ctx.fillText(String(Date.now()), 100, 100);
            },
            hd ? 33 : 70,
          );
          const stream = (window.synthetic = c.captureStream(hd ? 30 : 13));
          const track = stream.getVideoTracks()[0];
          track.getSettings = () => (
            window.processed++,
            {
              displaySurface: browserOnly ? "browser" : "monitor",
              width: c.width,
              height: c.height,
            }
          );
          return stream;
        };
      },
      {
        variant: process.env.STARTUP,
        hd: !!process.env.SOAK_SECONDS,
        browserOnly: !!process.env.BROWSER_HOST,
      },
    );
    if (process.env.NO_PAIR) {
      // Exercise a real gathered offer, then make route nomination impossible.
      await g.addInitScript(() => {
        const original = RTCPeerConnection.prototype.setRemoteDescription;
        RTCPeerConnection.prototype.setRemoteDescription = function (
          description,
        ) {
          if (description.type === "answer") {
            window.unpaired = true;
            return Promise.resolve();
          }
          return original.call(this, description);
        };
      });
    }
    if (process.env.PANEL)
      await h.route("http://127.0.0.1/panel.html", (r) =>
        r.fulfill({ path: process.env.PANEL }),
      );
    await Promise.all([
      h.goto(process.env.PANEL ? "http://127.0.0.1/panel.html" : url),
      g.goto(url),
    ]);
    const click = (p, name) =>
      p.getByRole("button", { name, exact: true }).click();
    const idField = h.getByLabel("Your ID", { exact: true });
    await h
      .getByRole("button", { name: "Start invitation" })
      .click({ trial: true });
    const original = await idField.inputValue();
    assert.match(original, /^[0-9]{9}$/);
    await h.reload();
    await h
      .getByRole("button", { name: "Start invitation" })
      .click({ trial: true });
    assert.equal(await idField.inputValue(), original);
    assert.equal(await g.getByLabel(/One-time password/).count(), 0);
    await click(h, "Start invitation");
    await h.getByText("Private invitation").waitFor();
    await g.getByLabel("Your display name").fill("Denied test");
    await g.getByLabel("Connection ID").fill(original);
    if (process.env.FORCE_RELAY)
      await g.getByLabel("Use compatibility relay first").check();
    await click(g, "Connect");
    await h.getByText("Human requests access").waitFor();
    await click(h, "Deny");
    await g.getByLabel("Connection ID").waitFor();
    assert.deepEqual(
      await h.evaluate(() => [window.captures, window.actions.length]),
      [0, 0],
    );
    console.log("Denied without capture or input");
    for (const role of ["Human", "AI Agent"]) {
      await click(h, "Start invitation");
      await h.getByText("Private invitation").waitFor();
      await g.getByLabel("Your display name").fill("Test guest");
      await click(g, role);
      if (process.env.FORCE_RELAY)
        await g.getByLabel("Use compatibility relay first").check();
      for (const [src, dest] of [["Your ID", "Connection ID"]])
        await g
          .getByLabel(dest)
          .fill(await h.getByLabel(src, { exact: true }).inputValue());
      if (role === "Human" && !process.env.DIRECT && !process.env.NO_PAIR) {
        // Simulate a lost guest before approval and retry the same invitation.
        await g.evaluate(() => {
          const send = WebSocket.prototype.send;
          WebSocket.prototype.send = function (data) {
            if (this.url.includes("/relay") && data instanceof Uint8Array) {
              WebSocket.prototype.send = send;
              return this.close();
            }
            return send.call(this, data);
          };
        });
        const id = await g.getByLabel("Connection ID").inputValue();
        await click(g, "Connect");
        await h.getByText(/invitation is still active/).waitFor();
        assert.equal(
          await h.getByLabel("Your ID", { exact: true }).inputValue(),
          id,
        );
        await g.getByLabel("Connection ID").fill(id);
        if (process.env.FORCE_RELAY)
          await g.getByLabel("Use compatibility relay first").check();
      }
      if (role === "AI Agent") await click(g, "Reconnect " + original);
      else await click(g, "Connect");
      await h.getByText(role + " requests access").waitFor();
      if (!process.env.DIRECT && !process.env.NO_PAIR)
        await h.getByText(/Encrypted independent relay/).waitFor();
      assert.equal(
        await h.evaluate(() => window.captures),
        role === "Human" ? 0 : 1,
      );
      const input = role === "AI Agent" && !process.env.BROWSER_HOST;
      if (process.env.BROWSER_HOST)
        assert.equal(
          await h.getByLabel("Allow mouse and keyboard control").count(),
          0,
        );
      if (input) await h.getByLabel("Allow mouse and keyboard control").check();
      await click(h, "Accept");
      await g.waitForFunction((hd) => {
        const v = document.querySelector("video");
        if (!v || (hd ? v.videoWidth < 640 : v.videoWidth !== 800))
          return false;
        const ctx = document.createElement("canvas").getContext("2d");
        ctx.drawImage(v, 0, 0);
        return ctx.getImageData(10, 10, 1, 1).data[1] > 210;
      }, !!process.env.SOAK_SECONDS);
      if (process.env.NO_PAIR)
        assert.ok(await g.evaluate(() => window.unpaired));
      await click(g, "Connection stats");
      if (process.env.DIRECT) {
        await g
          .getByText(/Selected pair/)
          .first()
          .waitFor();
        console.log(await g.locator(".session-stats").innerText());
        assert.equal(await g.evaluate(() => !!window.relaySocket), false);
      } else await g.getByText(/superseded frames/).waitFor();
      await click(g, "Connection stats");
      await click(h, "Connection stats");
      if (!process.env.DIRECT)
        await h.getByText(/ms viewer feedback/).waitFor();
      await click(h, "Connection stats");
      await g.locator("video").click();
      await g.keyboard.press("a");
      if (input)
        await h.waitForFunction(
          () =>
            window.actions.some((e) => e.op === "button") &&
            window.actions.some((e) => e.op === "key"),
        );
      else assert.equal(await h.evaluate(() => window.actions.length), 0);
      if (input && process.env.RESTART_TEST) {
        const done = require("node:events").once(process, "message");
        process.send("restart");
        await g.getByText(/reconnecting to the approved/).waitFor();
        await done;
        await g.getByText("Live · mouse and keyboard enabled").waitFor();
        await g.locator("video").click();
        await g.keyboard.press("p");
        await h.waitForFunction(() =>
          window.actions.some((e) => e.key === "p"),
        );
        console.log("Recovered after service restart");
      }
      if (input && process.env.SOAK_SECONDS) {
        const began = Date.now();
        const end = began + Number(process.env.SOAK_SECONDS) * 1000;
        const signal = traffic.signal;
        let previous = 0,
          last = Date.now();
        while (Date.now() < end - 100) {
          await g.waitForTimeout(
            Math.min(
              Date.now() - began < 90000 ? 5000 : 30000,
              Math.max(0, end - Date.now()),
            ),
          );
          const sample = await g
            .locator("video")
            .evaluate((v) => [
              v.getVideoPlaybackQuality().totalVideoFrames,
              v.videoWidth,
              v.videoHeight,
            ]);
          if (process.env.STARTUP) {
            const sender = await h.evaluate(async () => ({
              draws: window.draws,
              resets: window.resets,
              processed: window.processed,
              muted: window.synthetic.getVideoTracks()[0].muted,
              ...(await window.videoSample()),
            }));
            const receiver = await g.evaluate(() => window.videoSample());
            console.log(
              "Pipeline",
              JSON.stringify({
                ...sender,
                ...receiver,
                played: sample[0],
                delta: sample[0] - previous,
              }),
            );
          }
          // A long stall followed by one frame must not pass a sample.
          const elapsed = Date.now() - last;
          assert.ok(
            sample[0] - previous >= Math.floor(elapsed / 1000),
            "Moving video stalled",
          );
          last = Date.now();
          previous = sample[0];
          assert.equal(traffic.signal, signal);
          console.log(
            "Playback frames and size",
            sample,
            "relay bytes",
            traffic.relay,
            "sender reattachments",
            await h.evaluate(()=>window.resets),
          );
          await g.getByText("Live · mouse and keyboard enabled").waitFor();
          await g.locator("video").click();
          const count = await h.evaluate(() => window.actions.length);
          await g.keyboard.press("k");
          await h.waitForFunction(
            (n) => window.actions.slice(n).some((e) => e.key === "k"),
            count,
          );
        }
      }
      if (input && process.env.STARTUP) {
        const previous = await h.evaluate(() => {
          window.withhold = true;
          return window.resets;
        });
        await h.waitForFunction((n) => window.resets > n, previous, {
          timeout: 10000,
        });
        await g
          .getByText(/reconnecting to the approved/)
          .waitFor({ timeout: 5000 });
        const count = await h.evaluate(() => window.actions.length);
        await g.keyboard.type("no");
        await g.waitForTimeout(300);
        assert.equal(await h.evaluate(() => window.actions.length), count);
        await h.evaluate(() => {
          window.withhold = false;
        });
        await g
          .getByText("Live · mouse and keyboard enabled")
          .waitFor({ timeout: 10000 });
        await g.locator("video").click();
        await g.keyboard.press("w");
        await h.waitForFunction(
          (n) => window.actions.slice(n).some((e) => e.key === "w"),
          count,
        );
        console.log(
          "Forced sender starvation recovered with input blocked until fresh video",
        );
      }
      if (input && !process.env.DIRECT) {
        await g.evaluate(() => {
          window.down = true;
          window.relaySocket.close(4003);
        });
        await h.getByText(/reconnecting to the approved/).waitFor();
        await g.getByText(/reconnecting to the approved/).waitFor();
        const count = await h.evaluate(() => window.actions.length);
        await g.keyboard.type("blocked");
        await g.waitForTimeout(16000);
        assert.equal(await h.evaluate(() => window.actions.length), count);
        await g.evaluate(() => {
          window.down = false;
          window.dispatchEvent(new Event("online"));
        });
        await g.getByText("Live · mouse and keyboard enabled").waitFor();
        await g.locator("video").click();
        await g.keyboard.press("r");
        await h.waitForFunction(() =>
          window.actions.some((e) => e.key === "r"),
        );
        console.log("Recovered after 16 seconds, input restored");
      }
      await click(h, "Pause");
      await g.getByText("Host paused sharing.").waitFor();
      if (input && !process.env.DIRECT) {
        await g.evaluate(() => window.relaySocket.close(4003));
        await h.getByText(/reconnecting to the approved/).waitFor();
        await g.getByText("Host paused sharing.").waitFor();
      }
      await click(h, "Resume");
      await g
        .getByText(
          input ? "Live · mouse and keyboard enabled" : "Live · view only",
        )
        .waitFor();
      if (input) {
        await g.locator("video").click();
        await g.keyboard.press("z");
        await h.waitForFunction(() =>
          window.actions.some((e) => e.key === "z"),
        );
      }
      await click(h, "Disconnect");
      await g.getByLabel("Connection ID").waitFor();
      assert.equal(
        await h.evaluate(() => window.synthetic.getVideoTracks()[0].readyState),
        "ended",
      );
      console.log(
        role,
        "approval, verified pixels, permission scope, pause and disconnect passed",
      );
    }
    await click(g, "Favorite " + original);
    await g.locator(".device-list summary").click();
    const alias = g.getByLabel("Local alias for " + original);
    await alias.fill("My computer");
    await alias.blur();
    await g.reload();
    await g.locator(".device-list summary").click();
    await alias.waitFor();
    assert.equal(await alias.inputValue(), "My computer");
    assert.equal(
      await g
        .getByRole("button", { name: "Favorite " + original })
        .getAttribute("aria-pressed"),
      "true",
    );
    if (!process.env.BROWSER_HOST)
      assert.deepEqual(await h.evaluate(() => window.requestRate), {ideal:144});
    if (process.env.DIRECT && !process.env.SOAK_SECONDS) {
      assert.equal(await g.getByLabel("Your display name").inputValue(), "Test guest");
      const before = await h.evaluate(() => window.captures);
      await click(h, "Start invitation");
      await h.getByText("Private invitation").waitFor();
      await click(g, "Reconnect " + original);
      await h.getByText("Human requests access").waitFor();
      await click(h, "Deny");
      await g.getByLabel("Connection ID").waitFor();
      assert.equal(await h.evaluate(() => window.captures), before);
      console.log("Recents requested fresh approval after reload. Denial started no capture.");
    }
    await click(g, "Forget");
    assert.equal(await alias.count(), 0);
    console.log("WebSocket application bytes across both clients", traffic);
    assert.equal(traffic.unexpected, 0);
    assert.equal(traffic.relay === 0, !!process.env.DIRECT);
  } catch (e) {
    for (const p of [h, g])
      console.log(
        (await p.locator('[role="status"]').allTextContents()).map((s) =>
          s.slice(0, 135),
        ),
      );
    throw e;
  } finally {
    await b.close();
  }
})();
