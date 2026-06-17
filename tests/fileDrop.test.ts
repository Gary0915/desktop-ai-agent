import { getDroppedFilePaths } from "../src/renderer/fileDrop";

describe("dropped file path resolution", () => {
  test("uses Electron webUtils paths for dropped files", () => {
    const files = [{ name: "report.pdf" }, { name: "notes.md" }] as File[];

    expect(getDroppedFilePaths(files, (file) => `C:\\drop\\${file.name}`)).toEqual([
      "C:\\drop\\report.pdf",
      "C:\\drop\\notes.md"
    ]);
  });

  test("falls back to legacy File.path when webUtils returns nothing", () => {
    const files = [{ name: "legacy.txt", path: "C:\\legacy\\legacy.txt" }] as Array<File & { path: string }>;

    expect(getDroppedFilePaths(files, () => "")).toEqual(["C:\\legacy\\legacy.txt"]);
  });
});
