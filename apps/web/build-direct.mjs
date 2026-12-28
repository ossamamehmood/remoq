// Keep the desktop distribution separate. This static page only speaks to
// the directory on its own HTTPS origin and never takes a host from a link.
import { build } from "vite";
import { transportOrigin } from "./transport/origin.mjs";
if (process.env.VERCEL) throw Error("Use an independent HTTPS host");
const endpoint = transportOrigin(process.env.VITE_REMOQ_ORIGIN, process.env.REMOQ_TEST !== "1");
if (!endpoint) throw Error("Missing VITE_REMOQ_ORIGIN");
process.env.VITE_REMOQ_ALLOW_RELAY = "0";
process.env.VITE_SIGNAL_HOST = "";
process.env.VITE_RELAY_URL = "";
process.env.VITE_REMOQ_DIRECT_SITE = "1";
await build({ configFile: "desktop.config.ts", build: { outDir: "direct-build" } });
await import("./panel.mjs");
