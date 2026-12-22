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
    assert.equal(candidate({ ...release, ...props }, "1.5.0"), null);
});
test("Verify size and digest before staging an installer", async (t) => {
  const folder = await fs.mkdtemp(
    require("node:path").join(require("node:os").tmpdir(), "remoq-test-"),
  );
  t.after(() => fs.rm(folder, { recursive: true, force: true }));
  const info = candidate(release, "1.5.0");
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
