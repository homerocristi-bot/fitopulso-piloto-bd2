import { defineConfig } from "vite";
// Empaqueta el adaptador como módulo ES que sync.js carga bajo demanda: pwa/ps/fp-powersync.js (+ worker, wasm de SQLite).
export default defineConfig({
  base: "./",
  optimizeDeps: { exclude: ["@powersync/web"] },
  worker: { format: "es" },
  build: {
    target: "es2022", outDir: "../piloto/ps", emptyOutDir: true, modulePreload: false,
    rollupOptions: { input: "src/fp-powersync.js", preserveEntrySignatures: "exports-only",
      output: { entryFileNames: "fp-powersync.js", chunkFileNames: "[name]-[hash].js", assetFileNames: "[name]-[hash][extname]" } },
  },
});
