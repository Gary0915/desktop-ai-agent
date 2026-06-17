import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { appendDailyScreenNote } from "../src/main/screen/dailyScreenNote";

describe("daily screen notes", () => {
  test("appends screen captures to the daily note", async () => {
    const root = await mkdtemp(join(tmpdir(), "agent-daily-screen-"));
    try {
      const notePath = await appendDailyScreenNote(root, {
        createdAt: new Date("2026-06-10T08:30:00.000+08:00"),
        screenNotePath: join(root, "Screens", "screen.md"),
        imagePath: join(root, "Screens", "screen.png"),
        text: "OCR text:\nError: failed to load"
      });

      const note = await readFile(notePath, "utf8");
      expect(notePath).toBe(join(root, "Daily", "2026-06-10.md"));
      expect(note).toContain("# 2026-06-10 日常紀錄");
      expect(note).toContain("## 08:30 畫面紀錄");
      expect(note).toContain("[完整畫面筆記]");
      expect(note).toContain("Error: failed to load");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
