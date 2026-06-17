import { builtinModules } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import packageJson from "./package.json";

const rootDir = dirname(fileURLToPath(import.meta.url));
const dependencyNames = Object.keys(packageJson.dependencies);
const externals = [
  "electron",
  ...builtinModules,
  ...builtinModules.map((moduleName) => `node:${moduleName}`),
  ...dependencyNames
];

export default defineConfig({
  build: {
    target: "node22",
    outDir: "dist",
    emptyOutDir: true,
    minify: false,
    sourcemap: true,
    rollupOptions: {
      input: {
        "main/main": resolve(rootDir, "src/main/main.ts")
      },
      external: externals,
      output: {
        format: "es",
        entryFileNames: "[name].js"
      }
    }
  }
});
