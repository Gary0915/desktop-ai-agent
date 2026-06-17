import { builtinModules } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const rootDir = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  build: {
    target: "node22",
    outDir: "dist",
    emptyOutDir: false,
    minify: false,
    sourcemap: true,
    rollupOptions: {
      input: {
        "preload/preload": resolve(rootDir, "src/preload.ts")
      },
      external: ["electron", ...builtinModules, ...builtinModules.map((moduleName) => `node:${moduleName}`)],
      output: {
        format: "cjs",
        entryFileNames: "preload/preload.cjs"
      }
    }
  }
});
