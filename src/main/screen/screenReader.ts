import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { desktopCapturer } from "electron";
import { chunkText } from "../knowledge/chunker";
import type { KnowledgeIndex } from "../knowledge/knowledgeIndex";
import { createMarkdownNote, ensureVaultStructure } from "../knowledge/vault";
import type { OcrResult } from "../ocr/ocr";
import { formatOcrBody, recognizeImageTextSafely } from "../ocr/ocr";
import { appendDailyScreenNote } from "./dailyScreenNote";
import { formatUiAutomationContext, readWindowsUiAutomation } from "./uiAutomationReader";
import type { ScreenCaptureResult } from "../../shared/ipc";

export interface ScreenReaderOptions {
  vaultRoot: string;
  index: KnowledgeIndex;
}

export class ScreenReader {
  constructor(private readonly options: ScreenReaderOptions) {}

  async capture(): Promise<ScreenCaptureResult> {
    await ensureVaultStructure(this.options.vaultRoot);
    const sources = await desktopCapturer.getSources({
      types: ["screen"],
      thumbnailSize: { width: 1600, height: 1000 }
    });
    const source = sources[0];
    if (!source) {
      throw new Error("No screen source is available for capture.");
    }

    const imageBuffer = source.thumbnail.toPNG();
    const createdAt = new Date();
    const imagePath = join(this.options.vaultRoot, "Screens", `${toTimestamp(createdAt)}.png`);
    await mkdir(join(this.options.vaultRoot, "Screens"), { recursive: true });
    await writeFile(imagePath, imageBuffer);

    const ocr = await recognizeImageTextSafely(imagePath, {
      cachePath: join(this.options.vaultRoot, ".agent", "tesseract")
    });
    const uiAutomation = await readWindowsUiAutomation();
    const uiAutomationText = formatUiAutomationContext(uiAutomation);
    const screenText = buildScreenText(ocr, uiAutomationText);
    const notePath = await createMarkdownNote(this.options.vaultRoot, {
      type: "screen",
      title: `Screen ${toTimestamp(createdAt)}`,
      body: screenNoteBody(imagePath, ocr, uiAutomationText),
      sourcePath: imagePath,
      sourceHash: randomUUID(),
      mimeType: "image/png",
      tags: ["screen"],
      folder: "Screens",
      createdAt
    });

    await this.options.index.upsertDocument({
      id: randomUUID(),
      title: `Screen ${toTimestamp(createdAt)}`,
      notePath,
      sourcePath: imagePath,
      sourceHash: randomUUID(),
      mimeType: "image/png",
      chunks: chunkText(screenText)
    });
    await appendDailyScreenNote(this.options.vaultRoot, {
      createdAt,
      screenNotePath: notePath,
      imagePath,
      text: screenText
    });

    return {
      notePath,
      imagePath,
      text: screenText,
      layers: {
        screenshotPath: imagePath,
        ocrText: ocr.text,
        uiAutomationText,
        uiAutomationError: uiAutomation.error
      }
    };
  }
}

function toTimestamp(date: Date): string {
  return date.toISOString().replace(/[:.]/g, "-");
}

function buildScreenText(ocr: OcrResult, uiAutomationText: string): string {
  return [screenTextFromOcr(ocr), uiAutomationText ? `Windows UI Automation:\n${uiAutomationText}` : ""]
    .filter(Boolean)
    .join("\n\n");
}

function screenNoteBody(imagePath: string, ocr: OcrResult, uiAutomationText: string): string {
  return [
    `Screenshot: ${imagePath}`,
    "",
    "## OCR",
    formatOcrBody(ocr),
    "",
    "## Windows UI Automation",
    uiAutomationText || "_No UI Automation context was detected._"
  ].join("\n");
}

function screenTextFromOcr(ocr: OcrResult): string {
  if (ocr.text.trim()) {
    return `OCR text:\n${ocr.text}`;
  }

  if (ocr.error) {
    return `OCR text unavailable: ${ocr.error}`;
  }

  return "OCR text: no text detected.";
}
