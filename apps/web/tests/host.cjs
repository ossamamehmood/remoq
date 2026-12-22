// Isolated Linux runner without a display. The real Rust process must fail closed.
const { spawn } = require("node:child_process");
const assert = require("node:assert/strict");
const { createInterface } = require("node:readline");
(async () => {
  const child = spawn(
    process.execPath,
    [
      process.env.PACKAGED
        ? "../../Remoq-Linux-x64/reviewed-host.mjs"
        : "host.mjs",
    ],
    {
      env: { ...process.env, DISPLAY: "", WAYLAND_DISPLAY: "" },
      stdio: ["ignore", "pipe", "inherit"],
    },
  );
  try {
    const lines = createInterface({ input: child.stdout })[
      Symbol.asyncIterator
    ]();
    const origin = new URL((await lines.next()).value.split(" ")[1]).origin;
    const key = (await lines.next()).value.split(" ").pop();
    assert.match(key, /^[a-f0-9]{48}$/);
    async function post(kind, headers = {}) {
      return (
        await fetch(origin + "/action", {
          method: "POST",
          headers: {
            origin,
            "x-remoq": key,
            "content-type": "application/json",
            ...headers,
          },
          body: JSON.stringify({ kind, x: 1, y: 1 }),
        })
      ).status;
    }
    const res = await fetch(origin);
    assert.equal(res.status, 200);
    if (process.env.PACKAGED) {
      assert.match(await res.text(), /data-panel="reviewed"/);
      assert.equal((await fetch(origin + "/remoq")).status, 404);
    }
    assert.equal(
      await post("connect", { origin: "https://invalid.example" }),
      403,
    );
    assert.equal(await post("connect", { "x-remoq": "invalid" }), 403);
    assert.equal(await post("click"), 403);
    assert.equal(await post("connect"), 403);
    assert.equal(await post("connect"), 403);
    assert.equal(await post("click"), 403);
    assert.equal(await post("stop"), 204);
    console.log(
      "Origin, token, missing native approval and token reuse rejected",
    );
  } finally {
    child.kill();
  }
})();
