// Isolated copies only. Neither fixture is included in a release archive.
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync, spawn } = require("node:child_process");
const assert = require("node:assert/strict");
const mac = process.platform === "darwin";
const root = fs.realpathSync(fs.mkdtempSync(path.join(require("node:os").tmpdir(), "remoq-restart-")));
const folder = mac ? "Remoq-darwin-x64" : "Remoq-linux-x64";
const bundle = mac ? folder + "/Remoq.app" : folder;
const binary = mac ? "Contents/MacOS/Electron" : "Remoq";
const archive = path.join(root, "test.tar.gz");
const marker = path.join(root, "started");
const target = path.join(root, bundle);
const exe = path.join(target, binary);
const version = require("./package.json").version;
const fixture = path.join(root, "incoming");
const quote = JSON.stringify;
async function run() {
  for (const [dir, next] of [[root,false],[fixture,true]]) {
    const dest = path.join(dir,bundle);
    fs.cpSync(path.resolve("dist",bundle), dest, { recursive:true, verbatimSymlinks:true });
    const app = path.join(dest, mac ? "Contents/Resources/app" : "resources/app");
    const config = {...require("./package.json"), version:next ? version : "1.6.0"};
    fs.writeFileSync(path.join(app,"package.json"), quote(config));
    const code = next
      ? `require("node:fs").writeFileSync(${quote(marker)}, app.getVersion());`
      : `await require("./update.cjs").swapUnix({tag:${quote("v"+version)}},
           ${quote(archive)}, process.execPath, () => true,
           execPath => app.relaunch({execPath, args:[]}));`;
    fs.writeFileSync(path.join(app,"main.cjs"), `
      const {app} = require("electron");
      app.setPath("userData", ${quote(root)});
      app.whenReady().then(async () => {
        ${code}
        app.quit();
      }).catch(err=>{ console.error(err); app.exit(1); });
    `);
    if (mac) execFileSync("/usr/bin/codesign",["--force","--deep","-s","-",dest]);
  }
  execFileSync("/usr/bin/tar",["-czf",archive,"-C",fixture,folder]);
  // Ubuntu 24 restricts unprivileged user namespaces. Allow Chromium's
  // namespace sandbox only for this exact fixture on a disposable runner.
  if (!mac && process.env.RUNNER_ENVIRONMENT === "github-hosted" &&
      fs.existsSync("/proc/sys/kernel/apparmor_restrict_unprivileged_userns")) {
    assert.match(exe, /^\/tmp\/remoq-restart-[a-zA-Z0-9]+\/Remoq-linux-x64\/Remoq$/);
    const profile = `abi <abi/4.0>,
profile remoq-restart-test ${exe} flags=(unconfined) {
  userns,
}
`;
    execFileSync("sudo", ["apparmor_parser", "-r"], { input:profile });
    process.on("exit", () => execFileSync("sudo", ["apparmor_parser", "-R"], {input:profile}));
  }
  const child = spawn(exe, [], {stdio:"inherit"});
  const exit = new Promise((resolve,reject) => {
    child.once("error",reject);
    child.once("exit",resolve);
  });
  assert.equal(await exit, 0);
  for (let i=0;i<120 && !fs.existsSync(marker);i++)
    await new Promise(resolve => setTimeout(resolve,250));
  assert.equal(fs.readFileSync(marker,"utf8"),version);
  console.log("Verified replacement and Electron restart into",version);
}
run().finally(() => fs.rmSync(root,{recursive:true,force:true,maxRetries:3}));
