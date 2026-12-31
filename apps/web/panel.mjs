import { readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import {transportOrigin,releaseCompatibility} from "./transport/origin.mjs";
const selfHosted = process.env.VITE_REMOQ_SELF_HOST === "1";
if (selfHosted && (process.env.VITE_SIGNAL_HOST || process.env.VITE_REMOQ_ALLOW_RELAY === "1" || process.env.VITE_REMOQ_DIRECT_SITE === "1"))
  throw Error("Self-hosted desktop requires direct-only settings");
if(process.env.REMOQ_PACKAGE==="1" && process.env.VITE_REMOQ_COMPATIBILITY!==undefined && process.env.VITE_REMOQ_COMPATIBILITY!==releaseCompatibility)throw Error("Unexpected relay override in release package");
const compatibility=transportOrigin(process.env.VITE_REMOQ_COMPATIBILITY ?? releaseCompatibility, false);
if(compatibility && process.env.REMOQ_PACKAGE==="1")transportOrigin(compatibility,true);
const transport=selfHosted ? "wss: https://raw.githubusercontent.com https://*.onrender.com" : transportOrigin(process.env.VITE_REMOQ_ORIGIN || (process.env.VITE_SIGNAL_HOST==="127.0.0.1"?"ws://127.0.0.1:9099":""),process.env.REMOQ_PACKAGE==="1");
const direct = process.env.VITE_REMOQ_DIRECT_SITE === "1";
const dir = direct ? "direct-build" : "build";
const connect = direct ? transport : "https://0.peerjs.com wss://0.peerjs.com " + transport + " " + compatibility + " " + compatibility.replace(/^ws/,"http");
const js = await readFile(dir + "/session.js", "utf8");
const css = await readFile(dir + "/session.css", "utf8");
if (/<\/script/i.test(js) || /<\/style/i.test(css))
  throw Error("Unsafe inline bundle");
const digest = createHash("sha256").update(js).digest("base64");
await writeFile(
  dir + "/panel.html",
  `<!doctype html><html lang="en" data-panel="local"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'sha256-${digest}'; style-src 'unsafe-inline'; media-src blob:; img-src data:; connect-src ${connect}; base-uri 'none'; form-action 'none'"><title>Remoq · Connect</title><style>${css}</style><header><strong>Remoq</strong>Attended sharing</header><main id="root">Opening connection panel…</main><script>${js}</script></html>`,
);
