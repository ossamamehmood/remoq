import pkg from "./package.json";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

import {transportOrigin,releaseCompatibility} from "./transport/origin.mjs";
if (process.env.VERCEL_ENV === "production" &&
  ["VITE_REMOQ_ORIGIN","VITE_REMOQ_TEST_PEER","VITE_SIGNAL_HOST","VITE_REMOQ_ALLOW_RELAY","VITE_REMOQ_SELF_HOST","VITE_REMOQ_DIRECT_SITE"].some(key=>process.env[key]))
  throw Error("Production requires the public ID build.");
transportOrigin(process.env.VITE_REMOQ_ORIGIN);
if (process.env.VERCEL_ENV === "production" && process.env.VITE_REMOQ_COMPATIBILITY !== undefined && process.env.VITE_REMOQ_COMPATIBILITY !== releaseCompatibility)
  throw Error("Production must use the same relay origin as the desktop release.");
if(process.env.VITE_REMOQ_COMPATIBILITY || releaseCompatibility)
  transportOrigin(process.env.VITE_REMOQ_COMPATIBILITY ?? releaseCompatibility,process.env.VERCEL_ENV==="production");

export default defineConfig({
  plugins: [react()],
  define: {
    "import.meta.env.REMOQ_PREVIEW": JSON.stringify(process.env.VERCEL_ENV==="preview" ? process.env.VERCEL_URL || "" : ""),
    "import.meta.env.REMOQ_VERSION": JSON.stringify(pkg.version),
    "import.meta.env.REMOQ_REVISION": JSON.stringify((process.env.VERCEL_GIT_COMMIT_SHA || process.env.GITHUB_SHA || "").slice(0,7)),
  },
  build: {
    outDir: "dist",
    sourcemap: false
  }
});
