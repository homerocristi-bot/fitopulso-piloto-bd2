import { defineConfig } from "vite";
export default defineConfig({
  base: "./", optimizeDeps: { exclude: ["@powersync/web"] }, worker: { format: "es" },
  build: { target: "es2022", outDir: "../ps", emptyOutDir: true, modulePreload: false,
    rollupOptions: { input: "fp-medir.js", preserveEntrySignatures: "exports-only",
      output: { entryFileNames: "fp-medir.js", chunkFileNames: "[name]-[hash].js", assetFileNames: "[name]-[hash][extname]" } } },
});
