const { createHash } = require("node:crypto");
const fs = require("node:fs/promises");
const path = require("node:path");
const repo = "ossamamehmood/remoq";
const asset = "Remoq-Setup-x64.exe";
const base = "https://github.com/" + repo + "/releases/";
function candidate(data, version) {
  if (
    data.draft !== false ||
    data.prerelease !== false ||
    !/^v\d{1,6}\.\d{1,6}\.\d{1,6}$/.test(data.tag_name)
  )
    return null;
  const next = data.tag_name.slice(1).split(".").map(Number),
    old = version.split(".").map(Number);
  const index = next.findIndex((n, i) => n !== old[i]);
  if (index < 0 || !(next[index] > old[index])) return null;
  const file = data.assets?.find((a) => a.name === asset);
  if (
    !file ||
    !/^sha256:[a-f0-9]{64}$/.test(file.digest) ||
    !Number.isSafeInteger(file.size) ||
    file.size < 1 ||
    file.size > 512 * 1024 * 1024
  )
    return null;
  return { tag: data.tag_name, size: file.size, hash: file.digest.slice(7) };
}
async function download(info, temp) {
  const response = await fetch(base + "download/" + info.tag + "/" + asset, {
    signal: AbortSignal.timeout(300000),
  });
  if (!response.ok || !response.url.startsWith("https://"))
    throw Error("Download failed");
  const folder = await fs.mkdtemp(path.join(temp, "Remoq-"));
  const output = path.join(folder, asset);
  try {
    const handle = await fs.open(output, "wx", 0o600);
    try {
      let count = 0;
      const digest = createHash("sha256");
      for await (const chunk of response.body) {
        count += chunk.length;
        if (count > info.size) throw Error("Oversized update");
        digest.update(chunk);
        await handle.writeFile(chunk);
      }
      if (count !== info.size || digest.digest("hex") !== info.hash)
        throw Error("Invalid update");
    } finally {
      await handle.close();
    }
    return output;
  } catch (e) {
    await fs.rm(folder, { recursive: true, force: true });
    throw e;
  }
}
function register(trusted, idle) {
  const { app, ipcMain, dialog, shell } = require("electron");
  let current,
    busy = false;
  ipcMain.handle("update-check", async (e) => {
    if (!app.isPackaged || !trusted(e) || busy) return "";
    try {
      const r = await fetch(
        "https://api.github.com/repos/" + repo + "/releases/latest",
        {
          signal: AbortSignal.timeout(10000),
          headers: { "User-Agent": "Remoq-Desktop" },
        },
      );
      if (!r.ok) throw Error();
      current = candidate(await r.json(), app.getVersion());
      return current?.tag || "";
    } catch {
      return "offline";
    }
  });
  ipcMain.handle("update-install", async (e) => {
    if (!trusted(e) || !idle() || !current || busy) return false;
    busy = true;
    try {
      const info = current;
      if (process.platform !== "win32") {
        await shell.openExternal(base + "tag/" + info.tag);
        return true;
      }
      const result = await dialog.showMessageBox({
        message: "Download and install Remoq " + info.tag + "?",
        detail:
          "Remoq will verify the installer against the GitHub release digest, close and restart. The installer is unsigned.",
        buttons: ["Cancel", "Update"],
        defaultId: 0,
        cancelId: 0,
      });
      if (result.response !== 1 || !idle()) return false;
      const file = await download(info, app.getPath("temp"));
      if (!idle()) throw Error("Session started");
      await new Promise((resolve, reject) => {
        const child = require("node:child_process").spawn(
          file,
          ["/S", "/UPDATE"],
          { stdio: "ignore", detached: true },
        );
        child.once("error", reject);
        child.once("spawn", () => {
          child.unref();
          resolve();
        });
      });
      app.quit();
      return true;
    } catch {
      dialog.showErrorBox(
        "Update failed",
        "Close any active sessions and retry. Remoq has not installed this update.",
      );
      return false;
    } finally {
      busy = false;
    }
  });
}
module.exports = { register, candidate, download };
