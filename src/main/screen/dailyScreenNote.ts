import { appendFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { join, relative } from "node:path";

export interface DailyScreenNoteInput {
  createdAt: Date;
  screenNotePath: string;
  imagePath: string;
  text: string;
}

export async function appendDailyScreenNote(vaultRoot: string, input: DailyScreenNoteInput): Promise<string> {
  const day = input.createdAt.toISOString().slice(0, 10);
  const dailyDir = join(vaultRoot, "Daily");
  const dailyPath = join(dailyDir, `${day}.md`);
  await mkdir(dailyDir, { recursive: true });

  if (!(await fileExists(dailyPath))) {
    await writeFile(dailyPath, `# ${day} 日常紀錄\n`, "utf8");
  }

  const time = input.createdAt.toLocaleTimeString("zh-TW", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  });
  const screenNoteLink = normalizeMarkdownPath(relative(dailyDir, input.screenNotePath));
  const imageLink = normalizeMarkdownPath(relative(dailyDir, input.imagePath));
  const excerpt = excerptText(input.text);

  await appendFile(
    dailyPath,
    [
      "",
      `## ${time} 畫面紀錄`,
      "",
      `- [完整畫面筆記](${screenNoteLink})`,
      `- 截圖：![](${imageLink})`,
      "",
      excerpt
    ].join("\n"),
    "utf8"
  );

  return dailyPath;
}

function excerptText(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) {
    return "_沒有辨識到可記錄的文字。_";
  }

  const lines = trimmed.split(/\r?\n/).slice(0, 12).join("\n");
  return `\`\`\`text\n${lines.slice(0, 1200)}\n\`\`\``;
}

function normalizeMarkdownPath(path: string): string {
  return path.replace(/\\/g, "/");
}

async function fileExists(path: string): Promise<boolean> {
  try {
    await readFile(path);
    return true;
  } catch {
    return false;
  }
}
