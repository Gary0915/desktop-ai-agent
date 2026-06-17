import { mkdir, writeFile, utimes } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { mkdtemp } from "node:fs/promises";
import { FileFinder } from "../src/main/commands/fileFinder";

describe("file finder", () => {
  test("finds matching files in configured roots and limits results", async () => {
    const root = await mkdtemp(join(tmpdir(), "daily-file-finder-"));
    const downloads = join(root, "Downloads");
    const documents = join(root, "Documents");
    await mkdir(downloads, { recursive: true });
    await mkdir(documents, { recursive: true });
    await writeFile(join(downloads, "DTC_期末報告.docx"), "report");
    await writeFile(join(downloads, "notes.txt"), "notes");
    await writeFile(join(documents, "DTC_budget.xlsx"), "budget");

    const finder = new FileFinder({ roots: [downloads, documents], limit: 1 });
    const results = await finder.find("DTC");

    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({
      name: "DTC_期末報告.docx",
      directory: downloads
    });
  });

  test("matches extension style queries", async () => {
    const root = await mkdtemp(join(tmpdir(), "daily-file-finder-ext-"));
    await writeFile(join(root, "receipt.pdf"), "pdf");
    await writeFile(join(root, "draft.docx"), "doc");

    const finder = new FileFinder({ roots: [root], limit: 5 });
    const results = await finder.find("pdf");

    expect(results.map((item) => item.name)).toEqual(["receipt.pdf"]);
  });

  test("sorts recent matches by modified time when requested", async () => {
    const root = await mkdtemp(join(tmpdir(), "daily-file-finder-recent-"));
    const olderRoot = join(root, "older-root");
    const newerRoot = join(root, "newer-root");
    await mkdir(olderRoot);
    await mkdir(newerRoot);
    const older = join(olderRoot, "older.pdf");
    const newer = join(newerRoot, "newer.pdf");
    await writeFile(older, "old");
    await writeFile(newer, "new");
    await utimes(older, new Date("2026-06-01T00:00:00.000Z"), new Date("2026-06-01T00:00:00.000Z"));
    await utimes(newer, new Date("2026-06-09T00:00:00.000Z"), new Date("2026-06-09T00:00:00.000Z"));

    const finder = new FileFinder({ roots: [olderRoot, newerRoot], limit: 1 });
    const results = await finder.find("pdf", { recentOnly: true });

    expect(results.map((item) => item.name)).toEqual(["newer.pdf"]);
  });
});
