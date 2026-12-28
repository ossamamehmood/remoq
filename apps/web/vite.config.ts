import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

import {transportOrigin} from "./transport/origin.mjs";
if (process.env.VERCEL_ENV === "production" &&
  ["VITE_REMOQ_ORIGIN","VITE_REMOQ_TEST_PEER","VITE_SIGNAL_HOST","VITE_REMOQ_ALLOW_RELAY","VITE_REMOQ_SELF_HOST","VITE_REMOQ_DIRECT_SITE"].some(key=>process.env[key]))
  throw Error("Production uses public ID discovery with direct media only.");
transportOrigin(process.env.VITE_REMOQ_ORIGIN);
if(process.env.VITE_REMOQ_COMPATIBILITY)
  transportOrigin(process.env.VITE_REMOQ_COMPATIBILITY,process.env.VERCEL_ENV==="production");

export default defineConfig({
  plugins: [react()],
  build: {
    outDir: "dist",
    sourcemap: false
  }
});
