import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

import {transportOrigin} from "./transport/origin.mjs";
if (process.env.VERCEL_ENV === "production" && process.env.REMOQ_PUBLIC_READY !== "1")
  throw Error("Public transport verification is pending. Keep the stable deployment.");
transportOrigin(process.env.VITE_REMOQ_ORIGIN,process.env.VERCEL_ENV==="production");

export default defineConfig({
  plugins: [react()],
  build: {
    outDir: "dist",
    sourcemap: false
  }
});
