import { join } from "node:path";
import mainConfig from "../vite.main.config";
import preloadConfig from "../vite.preload.config";
import { getPreloadPath } from "../src/main/preloadPath";

describe("preload packaging", () => {
  test("builds the Electron preload as a CommonJS file", () => {
    const rollupOptions = preloadConfig.build?.rollupOptions as {
      output?: {
        format?: string;
        entryFileNames?: string;
      };
    };

    expect(rollupOptions.output).toMatchObject({
      format: "cjs",
      entryFileNames: "preload/preload.cjs"
    });
  });

  test("BrowserWindow preload path points at the packaged CommonJS preload", () => {
    expect(getPreloadPath("C:\\DesktopAgent")).toBe(join("C:\\DesktopAgent", "dist", "preload", "preload.cjs"));
  });

  test("main build cleans stale dist artifacts before the preload and renderer builds run", () => {
    expect(mainConfig.build?.emptyOutDir).toBe(true);
  });
});
