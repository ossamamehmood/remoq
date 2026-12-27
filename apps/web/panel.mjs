import { readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
const transport=process.env.VITE_REMOQ_ORIGIN || (process.env.VITE_SIGNAL_HOST==="127.0.0.1"?"ws://127.0.0.1:9099":"");
if(transport && !/^(wss:\/\/[a-z0-9.-]+(:[0-9]+)?|ws:\/\/127\.0\.0\.1:[0-9]+)$/.test(transport))throw Error("Invalid service origin");
const js = await readFile("build/session.js", "utf8");
const css = await readFile("build/session.css", "utf8");
if (/<\/script/i.test(js) || /<\/style/i.test(css))
  throw Error("Unsafe inline bundle");
const digest = createHash("sha256").update(js).digest("base64");
await writeFile(
  "build/panel.html",
  `<!doctype html><html lang="en" data-panel="local"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'sha256-${digest}'; style-src 'unsafe-inline'; media-src blob:; connect-src https://0.peerjs.com wss://0.peerjs.com ${transport}; base-uri 'none'; form-action 'none'"><title>Remoq · Connect</title><style>${css}</style><header><strong>Remoq</strong>Attended sharing</header><main id="root">Opening connection panel…</main><script>${js}</script></html>`,
);
