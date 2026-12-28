const test = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs/promises");
const { candidate, download } = require("./update.cjs");
const release = {
  tag_name: "v1.6.0",
  draft: false,
  prerelease: false,
  assets: [
    {
      name: "Remoq-Setup-x64.exe",
      size: 3,
      digest:
        "sha256:ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    },
  ],
};
test("Publish only newer stable releases with a bounded installer and GitHub digest", () => {
  for (const props of [
    { draft: true },
    { prerelease: true },
    { tag_name: "v2/../bad" },
    { tag_name: "v1.4.1" },
    { tag_name: "v1.5.0" },
    { assets: [] },
    { assets: [{ ...release.assets[0], size: 1e9 }] },
    { assets: [{ ...release.assets[0], digest: null }] },
  ])
    assert.equal(candidate({ ...release, ...props }, "1.5.0", "win32", "x64"), null);
});
test("Verify size and digest before staging an installer", async (t) => {
  const folder = await fs.mkdtemp(
    require("node:path").join(require("node:os").tmpdir(), "remoq-test-"),
  );
  t.after(() => fs.rm(folder, { recursive: true, force: true }));
  const info = candidate(release, "1.5.0", "win32", "x64");
  for (const data of ["abcde", "def", "ab", "abc"]) {
    global.fetch = async () => ({
      url: "https://example.org",
      ok: true,
      body: [Buffer.from(data)],
    });
    if (data === "abc")
      assert.equal(
        await fs.readFile(await download(info, folder), "utf8"),
        data,
      );
    else await assert.rejects(download(info, folder));
  }
});

test("Select only the platform's own release file", () => {
  const platforms = [
    ["darwin", "arm64", "Remoq-macOS-arm64.tar.gz"],
    ["darwin", "x64", "Remoq-macOS-x64.tar.gz"],
    ["linux", "x64", "Remoq-Linux-x64.tar.gz"],
    ["win32", "x64", "Remoq-Setup-x64.exe"],
  ];
  const data = { ...release, assets: platforms.map(([, , name]) => ({ ...release.assets[0], name })) };
  for (const [os, cpu, file] of platforms) {
    assert.equal(candidate(data, "1.5.0", os, cpu).asset, file);
    assert.equal(candidate(data, "1.6.0", os, cpu), null);
  }
  assert.equal(candidate(data, "1.5.0", "linux", "arm64"), null);
});

test("Unix swap rejects mismatches, rechecks idle and restores the previous app on failure",
  { skip: process.platform !== "linux" }, async t => {
    const path = require("node:path");
    const { swapUnix } = require("./update.cjs");
    const root = await fs.mkdtemp(path.join(require("node:os").tmpdir(), "remoq-test-"));
    t.after(() => fs.rm(root, {recursive:true, force:true}));
    const name = "Remoq-linux-x64";
    const live = path.join(root, name);
    const dir = path.join(root, "source");
    for (const [parent, version] of [[root,"1.6.0"], [dir,"1.7.0"]]) {
      const dest = path.join(parent,name);
      await fs.mkdir(path.join(dest,"resources/app"), {recursive:true});
      await fs.writeFile(path.join(dest,"resources/app/package.json"), JSON.stringify({name:"remoq-desktop", version}));
      await fs.writeFile(path.join(dest,"Remoq"), version, {mode:0o755});
    }
    const archive = path.join(root, "update.tar.gz");
    require("node:child_process").execFileSync("/usr/bin/tar",["-czf",archive,"-C",dir,name]);
    const exe = path.join(live,"Remoq");
    const attempt = (tag, idle, launch) => swapUnix({tag}, archive, exe, idle, launch);
    await assert.rejects(attempt("v9.0.0", () => true, assert.fail), /contents/);
    await assert.rejects(attempt("v1.7.0", () => false, assert.fail), /changed/);
    await assert.rejects(attempt("v1.7.0", () => true, () => { throw Error("restart"); }), /restart/);
    assert.equal(await fs.readFile(exe, "utf8"), "1.6.0");
    const backup = await attempt("v1.7.0", () => true, binary => assert.equal(binary, exe));
    assert.equal(await fs.readFile(exe, "utf8"), "1.7.0");
    assert.equal(await fs.readFile(path.join(backup,"Remoq"), "utf8"), "1.6.0");
  });

test("Direct releases exclude hosted editions, drafts and prereleases", () => {
  const { directRelease } = require("./update.cjs");
  const direct = {...release, name:"Remoq Direct 1.11.0", tag_name:"v1.11.0"};
  const other = [{...release, name:"Remoq 1.12.0"}, {...direct,draft:true}, {...direct,prerelease:true}];
  assert.equal(directRelease(other),undefined);
  assert.equal(directRelease([...other,direct]),direct);
});
