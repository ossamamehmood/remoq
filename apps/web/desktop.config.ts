import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
export default defineConfig({
  plugins: [react()],
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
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
