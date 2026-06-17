import { mkdir } from "node:fs/promises";

interface OcrWorker {
  recognize(imagePath: string): Promise<{
    data: {
      text?: string;
    };
  }>;
  terminate(): Promise<unknown>;
}

interface TesseractLike {
  createWorker(languages?: string | string[], oem?: number, options?: Record<string, unknown>): Promise<OcrWorker>;
}

export interface OcrResult {
  text: string;
  error?: string;
}

export interface RecognizeImageTextOptions {
  languages?: string[];
  cachePath?: string;
  tesseract?: TesseractLike;
}

const DEFAULT_OCR_LANGUAGES = ["eng", "chi_tra"];

export async function recognizeImageText(imagePath: string, options: RecognizeImageTextOptions = {}): Promise<string> {
  if (options.cachePath) {
    await mkdir(options.cachePath, { recursive: true });
  }

  const tesseract = options.tesseract ?? ((await import("tesseract.js")) as TesseractLike);
  let worker: OcrWorker | undefined;

  try {
    worker = await tesseract.createWorker(options.languages ?? DEFAULT_OCR_LANGUAGES, 1, {
      ...(options.cachePath ? { cachePath: options.cachePath } : {})
    });
    const result = await worker.recognize(imagePath);
    return (result.data.text ?? "").trim();
  } finally {
    await worker?.terminate().catch(() => undefined);
  }
}

export async function recognizeImageTextSafely(
  imagePath: string,
  options: RecognizeImageTextOptions = {}
): Promise<OcrResult> {
  try {
    return {
      text: await recognizeImageText(imagePath, options)
    };
  } catch (error) {
    return {
      text: "",
      error: (error as Error).message
    };
  }
}

export function formatOcrBody(result: OcrResult): string {
  if (result.text.trim()) {
    return result.text;
  }

  if (result.error) {
    return `_OCR failed: ${result.error}_`;
  }

  return "_No OCR text was detected._";
}
