// vite.config.js
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export default defineConfig({
  plugins: [react()],
  // Relative asset URLs so the built index.html also works when the installed
  // app loads it from disk (file://), not only from the dev server.
  base: "./",
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
    },
  },
  server: {
    port: 5173,
    watch: {
      // user_data/ is Electron's own userData dir (cache, leveldb, session
      // storage) sitting inside the project root — Chromium rewrites files in
      // there continuously while the app runs. Without this, Vite's watcher
      // sees that churn, triggers a reload, which makes Electron rewrite
      // session/cache state again, which triggers another reload... a
      // feedback loop that looks exactly like a blinking/flashing window.
      //
      // docs/ and src/backend/ for the same reason with a slower fuse: Vite
      // does a FULL page reload on a change to any watched file, graph or not,
      // and a reload drops every open painting back to the Start screen. The
      // experiments in docs/TCC/experimentos write their CSVs there as they
      // run, and the end-to-end test that drives the app with Playwright was
      // reloading the very app it was clicking on — "page reload
      // docs/TCC/experimentos/usuario_resumo_cidade1942.csv" in the Vite log,
      // every 25 targets. Nothing in either folder is part of the renderer:
      // docs/ is text and data, src/backend/ is Python spawned per call.
      // electron.cjs and preload.cjs likewise: they belong to the main
      // process and only take effect on an app restart, but saving either one
      // reloaded the renderer mid-session (Vite log, 2026-10-09: "page reload
      // electron.cjs" while a Playwright run was 12 areas in).
      ignored: ["**/user_data/**", "**/.dist/**", "**/docs/**", "**/src/backend/**",
                "**/electron.cjs", "**/preload.cjs", "**/ai-main.cjs"],
    },
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
  },
});
