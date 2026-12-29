import pkg from "./package.json";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig({
  plugins: [react()],
  define: {
    "import.meta.env.REMOQ_VERSION": JSON.stringify(pkg.version),
    "import.meta.env.REMOQ_REVISION": JSON.stringify((process.env.VERCEL_GIT_COMMIT_SHA || process.env.GITHUB_SHA || "").slice(0,7)),
    "process.env.NODE_ENV": JSON.stringify("production"),
  },
  publicDir: false,
  build: {
    outDir: "build",
    lib: {
      entry: "src/desktop.tsx",
      name: "Remoq",
      formats: ["iife"],
      fileName: () => "session.js",
      cssFileName: "session",
    },
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
});
