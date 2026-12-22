// Only for the dedicated, disposable GitHub Actions desktop fixture.
const path = require("node:path");
const dir = path.resolve(__dirname, "../../native");
const { _electron, chromium } = require("playwright");
const assert = require("node:assert/strict");
const { execFileSync, spawn } = require("node:child_process");
const fs = require("node:fs");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
assert.equal(process.env.RUNNER_ENVIRONMENT, "github-hosted");
assert.equal(process.env.GITHUB_ACTIONS, "true");
const linux = process.platform === "linux";
if (linux)
  assert.match(
    execFileSync("pgrep", ["-af", "^Xvfb "], { encoding: "utf8" }),
    new RegExp("Xvfb " + process.env.DISPLAY + " "),
  );
const x = (...args) => execFileSync("xdotool", args).toString().trim();
const button = (p, name) =>
  p.getByRole("button", { name, exact: true }).click();
let host, guest, editor;
(async () => {
  try {
    const a = (host = await _electron.launch({
      executablePath: require(path.join(dir, "node_modules/electron")),
      args: [dir],
    }));
    const h = await a.firstWindow();
    await h.getByLabel("Your ID", { exact: true }).waitFor();
    if (process.platform === "darwin")
      console.log(
        await a.evaluate(({ systemPreferences: p }) => ({
          screen: p.getMediaAccessStatus("screen"),
          accessibility: p.isTrustedAccessibilityClient(false),
        })),
      );
    a.on("console", (m) => {
      if (m.type() === "error") console.log("main", m.text().slice(0, 180));
    });
    h.on("console", (m) => {
      if (m.type() === "error") console.log("renderer", m.text().slice(0, 180));
    });
    await h.evaluate(() => {
      const get = navigator.mediaDevices.getDisplayMedia.bind(
        navigator.mediaDevices,
      );
      navigator.mediaDevices.getDisplayMedia = async (options) => {
        try {
          const stream = await get(options);
          const track = stream.getVideoTracks()[0];
          console.error(
            "source",
            track.getSettings().displaySurface,
            track.readyState,
          );
          track.addEventListener("ended", () => console.error("capture ended"));
          return stream;
        } catch (e) {
          console.error("capture failure", e.name, e.message);
          throw e;
        }
      };
    });
    await a.evaluate(({ dialog, screen, globalShortcut }) => {
      console.error("Displays " + screen.getAllDisplays().length);
      const shortcut = globalShortcut.register.bind(globalShortcut);
      globalShortcut.register = (...args) => {
        const ok = shortcut(...args);
        console.error("Shortcut registered " + ok);
        return ok;
      };
      dialog.showErrorBox = (title) => console.error("Host error " + title);
      dialog.showMessageBox = async (_parent, options) => ({
        response:
          options.message.includes("Test guest") &&
          options.buttons[1] === "Allow live control"
            ? 1
            : 0,
      });
    });
    guest = await chromium.launch({ channel: "chrome" });
    const g = await guest.newPage();
    await g.goto("http://127.0.0.1:5178/#connect");
    await h.getByLabel("Your display name").fill("Studio");
    await g.getByLabel("Your display name").fill("Test guest");
    await button(h, "Start invitation");
    await h.getByText("Private invitation").waitFor();
    await g
      .getByLabel("Connection ID")
      .fill(await h.getByLabel("Your ID", { exact: true }).inputValue());
    await g
      .getByLabel("One-time password")
      .fill(
        await h.getByLabel("One-time password", { exact: true }).inputValue(),
      );
    await button(g, "AI Agent");
    await button(g, "Connect");
    await h.getByText("AI Agent requests access").waitFor();
    console.log("Pair reached permission dialog");
    await h.getByRole("checkbox").check();
    await button(h, "Accept");
    await g
      .getByText("Live · mouse and keyboard enabled")
      .waitFor()
      .catch(async (e) => {
        for (const page of [h, g])
          console.log(await page.getByRole("status").allTextContents());
        console.log(
          "windows",
          a.windows().map((page) => page.url().split("/").pop()),
        );
        throw e;
      });
    await g.waitForFunction(
      () => document.querySelector("video")?.videoWidth > 0,
    );
    console.log("Real desktop stream and active control");
    if (linux) {
      editor = spawn("/usr/bin/python3", [path.join(__dirname, "scratch.py")], {
        stdio: "inherit",
      });
      await wait(500);
      const edit = execFileSync("timeout", [
        "10",
        "xdotool",
        "search",
        "--sync",
        "--onlyvisible",
        "--name",
        "Synthetic scratch",
      ])
        .toString()
        .split("\n")[0];
      x("windowfocus", edit);
    } else {
      await a.evaluate(async ({ BrowserWindow, screen }) => {
        const { x, y, width, height } = screen.getPrimaryDisplay().workArea;
        const w = (global.scratchWindow = new BrowserWindow({
          x: x + Math.floor(width / 2) - 240,
          y: y + Math.floor(height / 2) - 140,
          width: 480,
          height: 280,
          frame: false,
          webPreferences: { sandbox: true, nodeIntegration: false },
        }));
        await w.loadURL(
          "data:text/html," +
            encodeURIComponent(
              '<title>Scratch</title><textarea onclick="this.value+=&quot;click&quot;" style="position:fixed;inset:0;width:100%;height:100%"></textarea>',
            ),
        );
        w.show();
        w.focus();
      });
      await wait(800);
    }
    const read = async () =>
      linux
        ? fs.readFileSync("/tmp/inputresult", "utf8")
        : a.evaluate(() =>
            global.scratchWindow.webContents.executeJavaScript(
              'document.querySelector("textarea").value',
            ),
          );
    const v = g.locator("video");
    await v.click();
    await wait(450);
    await g.keyboard.type("remoq", { delay: 90 });
    await wait(2600);

    console.log("editor received", await read());
    assert.match(await read(), /click.*remoq/);
    if (process.env.REMOQ_DURATION_TEST === "1") {
      console.log("Checking the live session after the previous ten-minute boundary");
      await wait(610000);
      await v.click();
      await wait(450);
      await g.keyboard.type("later", { delay: 90 });
      await wait(1200);
      assert.match(await read(), /later/);
      console.log("Input still works beyond ten minutes");
    }
    const bar = a.windows().find((w) => w.url().endsWith("toolbar.html"));
    await button(bar, "Pause");
    await g.getByText("Host paused sharing.").waitFor();
    await g.keyboard.type("blocked");
    await wait(400);
    assert.doesNotMatch(await read(), /blocked/);
    await button(bar, "Resume");
    await g.getByText("Live · mouse and keyboard enabled").waitFor();
    await v.click();
    await wait(450);
    await g.keyboard.type("again", { delay: 90 });
    await wait(800);
    assert.match(await read(), /again/);
    await button(bar, "Disconnect");
    await g.getByLabel("Connection ID").waitFor();
    console.log("Toolbar pause, resume, end OK");
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  } finally {
    editor?.kill();
    await guest?.close();
    await host?.close();
  }
})();
