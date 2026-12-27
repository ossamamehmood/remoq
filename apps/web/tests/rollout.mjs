import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {spawnSync} from "node:child_process";

const {ignoreCommand} = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url)));
// Vercel skips the deployment for exit 0 and builds for exit 1.
for (const stage of ["production", "preview"]) {
  for (const origin of ["", "wss://transport.invalid"]) {
    for (const ready of ["", "0", "1"]) {
      const result = spawnSync("sh", ["-c", ignoreCommand], {
        env: {VERCEL_ENV: stage, VITE_REMOQ_ORIGIN: origin, REMOQ_PUBLIC_READY: ready}
      });
      const skip = stage === "production" && (!origin || ready !== "1");
      assert.equal(result.status, skip ? 0 : 1, JSON.stringify({stage, origin, ready}));
    }
  }
}
