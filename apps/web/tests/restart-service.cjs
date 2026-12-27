// Spawn and interrupt only the loopback child owned by this test. No OS input.
const { spawn } = require("node:child_process");
const { once } = require("node:events");
const { mkdtempSync, rmSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const { randomBytes } = require("node:crypto");
const { setTimeout: delay } = require("node:timers/promises");
const state = mkdtempSync(join(tmpdir(), "remoq-restart-"));
const env = {
  ...process.env,
  REMOQ_DB: join(state, "test.sqlite"),
  REMOQ_SERVICE_KEY: randomBytes(32).toString("hex"),
  REMOQ_TEST: "1",
  REMOQ_ALLOW_RELAY: "1",
  PORT: "9085",
};
let server;
async function start() {
  server = spawn(process.execPath, ["transport/server.js"], {
    env,
    stdio: "inherit",
  });
  for (let i = 0; i < 50; i++) {
    await delay(100);
    if (server.exitCode !== null) throw Error("Service start failed");
    if (
      await fetch("http://127.0.0.1:9085/health")
        .then((r) => r.status === 204)
        .catch(() => false)
    )
      return;
  }
  throw Error("Service unavailable");
}
async function stop() {
  if (server && server.exitCode === null && !server.signalCode) {
    const exited = once(server, "exit");
    server.kill();
    await exited;
  }
}
(async () => {
  try {
    await start();
    const test = spawn(process.execPath, ["tests/registered.cjs"], {
      env: { ...process.env, FORCE_RELAY: "1", RESTART_TEST: "1" },
      stdio: ["ignore", "inherit", "inherit", "ipc"],
    });
    test.once("message", async (m) => {
      if (m !== "restart") return;
      try {
        await stop();
        await delay(process.env.REMOQ_LONG_OUTAGE === "1" ? 90000 : 2500);
        await start();
        test.send("restarted");
      } catch (e) {
        console.error(e);
        test.kill();
      }
    });
    const [code] = await once(test, "exit");
    if (code !== 0) throw Error("Restart test failed");
  } finally {
    await stop();
    rmSync(state, { force: true, recursive: true });
  }
})();
