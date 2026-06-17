import { join } from "node:path";

export const PRELOAD_FILE_NAME = "preload.cjs";

export function getPreloadPath(appPath: string): string {
  return join(appPath, "dist", "preload", PRELOAD_FILE_NAME);
}
