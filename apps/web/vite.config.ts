import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

import {transportOrigin} from "./transport/origin.mjs";
transportOrigin(process.env.VITE_REMOQ_ORIGIN,process.env.VERCEL_ENV==="production");

export default defineConfig({
  plugins: [react()],
  build: {
    outDir: "dist",
    sourcemap: false
  }
});
