const { createHash } = require("node:crypto");
const fs = require("node:fs/promises");
const path = require("node:path");
const repo = "ossamamehmood/remoq";
const { execFile, spawn } = require("node:child_process");
const run = require("node:util").promisify(execFile);
function packageName(platform, arch) {
  if (platform === "win32" && arch === "x64") return "Remoq-Setup-x64.exe";
  if (platform === "linux" && arch === "x64") return "Remoq-Linux-x64.tar.gz";
  if (platform === "darwin" && ["arm64", "x64"].includes(arch))
    return "Remoq-macOS-" + arch + ".tar.gz";
  return null;
}
const base = "https://github.com/" + repo + "/releases/";
function candidate(data, version, platform = process.platform, arch = process.arch) {
  const asset = packageName(platform, arch);
  if (!asset) return null;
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
  return { asset, tag: data.tag_name, size: file.size, hash: file.digest.slice(7) };
}
async function download(info, temp) {
  const { asset } = info;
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
// Stage on the same volume. Only replace a recognized Remoq bundle, never
// a parent such as Applications, Downloads or the user's home directory.
async function swapUnix(info, archive, executable, idle, restart) {
  const mac = process.platform === "darwin";
  const target = mac ? path.resolve(executable, "../../..") : path.dirname(executable);
  const parent = path.dirname(target);
  const relative = mac ? "Contents/MacOS/Electron" : "Remoq";
  const metadata = mac ? "Contents/Resources/app/package.json" : "resources/app/package.json";
  const root = mac ? "Remoq-darwin-" + process.arch + "/Remoq.app" : "Remoq-linux-x64";
  if (path.join(target, relative) !== executable ||
      (mac ? !target.endsWith(".app") : path.basename(target) !== root) ||
      await fs.realpath(target) !== target)
    throw Error("Unsupported app location");
  const read = async dir => JSON.parse(await fs.readFile(path.join(dir, metadata), "utf8"));
  const old = await read(target);
  if (old.name !== "remoq-desktop") throw Error("Unexpected app");
  const stage = await fs.mkdtemp(path.join(parent, ".remoq-stage-"));
  const next = path.join(stage, root);
  const backup = path.join(parent, ".remoq-previous-" + path.basename(stage).slice(-6));
  try {
    const options = { timeout: 180000, env: { PATH: "/usr/bin:/bin" } };
    await run("/usr/bin/tar", ["-xzf", archive, "-C", stage], options);
    const pkg = await read(next);
    if (pkg.name !== old.name || "v" + pkg.version !== info.tag ||
        await fs.realpath(next) !== next ||
        !(await fs.lstat(path.join(next, relative))).isFile())
      throw Error("Unexpected update contents");
    await fs.access(path.join(next, relative), fs.constants.X_OK);
    if (mac) await run("/usr/bin/codesign", ["--verify", "--deep", next], options);
    if (!idle() || (await read(target)).version !== old.version)
      throw Error("Application changed during update");
    await fs.rename(target, backup);
    let replaced = false;
    try {
      await fs.rename(next, target);
      replaced = true;
      restart(executable);
    } catch (err) {
      if (replaced) await fs.rename(target, next);
      await fs.rename(backup, target);
      throw err;
    }
    return backup;
  } finally {
    await fs.rm(stage, { recursive: true, force: true }).catch(() => {});
  }
}

function directRelease(items) {
  return items.find(item => item.draft === false && item.prerelease === false &&
    typeof item.name === "string" && item.name.startsWith("Remoq Direct ") &&
    /^v\d+\.\d+\.\d+$/.test(item.tag_name));
}
function register(trusted, idle) {
  const { app, ipcMain, dialog, BrowserWindow } = require("electron");
  let current, busy = false;
  ipcMain.handle("update-check", async (e) => {
    if (!app.isPackaged || !trusted(e) || !idle() || busy) return "";
    busy = true;
    current = null;
    try {
      const r = await fetch("https://api.github.com/repos/" + repo + "/releases?per_page=50", {
        signal: AbortSignal.timeout(15000),
        headers: { "User-Agent": "Remoq-Desktop", "Cache-Control": "no-cache" },
      });
      if (!r.ok) throw Error("Release check failed");
      const data = directRelease(await r.json());
      if (!data) return "offline";
      current = candidate(data, app.getVersion());
      if (!current && !candidate(data, "0.0.0")) return "offline";
      return current?.tag || "";
    } catch {
      return "offline";
    } finally {
      busy = false;
    }
  });
  ipcMain.handle("update-install", async (e) => {
    if (!trusted(e) || !idle() || !current || busy) return false;
    busy = true;
    const info = current;
    const windows = process.platform === "win32";
    let file, launched = false;
    const ready = () => idle() && trusted(e);
    try {
      const result = await dialog.showMessageBox(BrowserWindow.fromWebContents(e.sender), {
        title: "Remoq update",
        message: "Remoq " + info.tag + " is available",
        detail: "Installed version " + app.getVersion() +
          ". Remoq will download and verify the update, then restart. " +
          (windows ? "The unsigned Windows installer runs automatically in your user account." :
            "Keep the app in a writable folder. The previous copy will be kept alongside it for recovery."),
        buttons: ["Later", "Update and restart"],
        defaultId: 1,
        cancelId: 0,
      });
      if (result.response !== 1 || !ready()) return false;
      file = await download(info, app.getPath("temp"));
      if (!ready()) return false;
      if (windows) {
        await new Promise((resolve, reject) => {
          const child = spawn(file, ["/S", "/UPDATE"], { stdio: "ignore", detached: true });
          child.once("error", reject);
          child.once("spawn", () => { child.unref(); resolve(); });
        });
      } else {
        await swapUnix(info, file, process.execPath, ready, execPath =>
          app.relaunch({ execPath, args: [] }));
      }
      launched = true;
      return true;
    } catch {
      dialog.showErrorBox("Update failed", windows
        ? "Check your connection, close other Remoq processes and try again."
        : "Check your connection and disk space. Keep Remoq in a writable folder with its original app or folder name.");
      return false;
    } finally {
      if (file && !(windows && launched))
        await fs.rm(path.dirname(file), { recursive: true, force: true }).catch(() => {});
      if (launched) app.quit();
      else busy = false;
    }
  });
}
module.exports = { directRelease, register, candidate, download, swapUnix };
