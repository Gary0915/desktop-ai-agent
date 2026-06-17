import { createHash, randomUUID } from "node:crypto";
import { copyFile, mkdir, readFile } from "node:fs/promises";
import { basename, extname, join } from "node:path";
import { lookup } from "mime-types";
import { chunkText } from "./chunker";
import type { KnowledgeIndex } from "./knowledgeIndex";
import { createMarkdownNote, ensureVaultStructure } from "./vault";
import { recognizeImageTextSafely } from "../ocr/ocr";

export interface ImportedDocument {
  id: string;
  title: string;
  notePath: string;
  attachmentPath: string;
  sourcePath: string;
  sourceHash: string;
  mimeType: string;
  chunkCount: number;
}

export interface DocumentImporterOptions {
  vaultRoot: string;
  index: KnowledgeIndex;
}

export class DocumentImporter {
  private readonly vaultRoot: string;
  private readonly index: KnowledgeIndex;

  constructor(options: DocumentImporterOptions) {
    this.vaultRoot = options.vaultRoot;
    this.index = options.index;
  }

  async import(filePath: string): Promise<ImportedDocument> {
    await ensureVaultStructure(this.vaultRoot);

    const bytes = await readFile(filePath);
    const sourceHash = sha256(bytes);
    const mimeType = detectMimeType(filePath);
    const title = titleFromPath(filePath);
    const attachmentPath = await this.copyAttachment(filePath, sourceHash);
    const text = await extractText(filePath, mimeType, this.vaultRoot);
    const chunks = chunkText(text);
    const body = [
      `Original file: [[${basename(attachmentPath)}]]`,
      "",
      text || "_No extractable text was found._"
    ].join("\n");

    const notePath = await createMarkdownNote(this.vaultRoot, {
      type: "document",
      title,
      body,
      sourcePath: filePath,
      sourceHash,
      mimeType,
      tags: ["imported"],
      folder: "Documents"
    });

    const id = sourceHash || randomUUID();
    await this.index.upsertDocument({
      id,
      title,
      notePath,
      sourcePath: filePath,
      sourceHash,
      mimeType,
      chunks
    });

    return {
      id,
      title,
      notePath,
      attachmentPath,
      sourcePath: filePath,
      sourceHash,
      mimeType,
      chunkCount: chunks.length
    };
  }

  private async copyAttachment(filePath: string, sourceHash: string): Promise<string> {
    const attachmentsRoot = join(this.vaultRoot, "Attachments");
    await mkdir(attachmentsRoot, { recursive: true });
    const safeName = basename(filePath).replace(/[<>:"/\\|?*\u0000-\u001f]/g, "");
    const attachmentPath = join(attachmentsRoot, `${sourceHash.slice(0, 12)}-${safeName}`);
    await copyFile(filePath, attachmentPath);
    return attachmentPath;
  }
}

async function extractText(filePath: string, mimeType: string, vaultRoot: string): Promise<string> {
  const extension = extname(filePath).toLowerCase();

  if (mimeType.startsWith("text/") || [".md", ".txt"].includes(extension)) {
    return readFile(filePath, "utf8");
  }

  if (extension === ".csv") {
    return extractCsv(filePath);
  }

  if (extension === ".docx") {
    return extractDocx(filePath);
  }

  if (extension === ".pdf") {
    return extractPdf(filePath);
  }

  if ([".xlsx", ".xls"].includes(extension)) {
    return extractWorkbook(filePath);
  }

  if (extension === ".pptx") {
    return extractPresentation(filePath);
  }

  if (mimeType.startsWith("image/") || [".png", ".jpg", ".jpeg", ".webp"].includes(extension)) {
    return extractImageText(filePath, vaultRoot);
  }

  throw new Error(`Unsupported file type: ${extension || mimeType}`);
}

async function extractCsv(filePath: string): Promise<string> {
  const { parse } = await import("csv-parse/sync");
  const csv = await readFile(filePath, "utf8");
  const records = parse(csv, { relaxColumnCount: true, skipEmptyLines: true }) as string[][];
  return records.map((row) => row.join(" | ")).join("\n");
}

async function extractDocx(filePath: string): Promise<string> {
  const mammoth = await import("mammoth");
  const result = await mammoth.extractRawText({ path: filePath });
  return result.value;
}

async function extractPdf(filePath: string): Promise<string> {
  const pdfParseModule = await import("pdf-parse");
  const pdfParse = pdfParseModule.default;
  const data = await pdfParse(await readFile(filePath));
  return data.text;
}

async function extractWorkbook(filePath: string): Promise<string> {
  const [{ default: JSZip }, { XMLParser }] = await Promise.all([import("jszip"), import("fast-xml-parser")]);
  const zip = await JSZip.loadAsync(await readFile(filePath));
  const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "" });
  const sharedStrings = await readSharedStrings(zip, parser);
  const worksheetFiles = Object.keys(zip.files)
    .filter((name) => /^xl\/worksheets\/sheet\d+\.xml$/.test(name))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

  const sheets: string[] = [];
  for (const worksheetFile of worksheetFiles) {
    const xml = await zip.files[worksheetFile].async("text");
    const parsed = parser.parse(xml);
    const rows = normalizeArray(parsed?.worksheet?.sheetData?.row)
      .map((row) => normalizeArray(row.c).map((cell) => cellValue(cell, sharedStrings)).join(" | "))
      .filter(Boolean);
    sheets.push(`# ${worksheetFile.replace("xl/worksheets/", "").replace(".xml", "")}\n${rows.join("\n")}`);
  }

  return sheets.join("\n\n");
}

async function extractPresentation(filePath: string): Promise<string> {
  const [{ default: JSZip }, { XMLParser }] = await Promise.all([import("jszip"), import("fast-xml-parser")]);
  const zip = await JSZip.loadAsync(await readFile(filePath));
  const parser = new XMLParser({ ignoreAttributes: false });
  const slideTexts: string[] = [];

  const slideFiles = Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

  for (const slideFile of slideFiles) {
    const xml = await zip.files[slideFile].async("text");
    const parsed = parser.parse(xml);
    const textNodes = collectTextNodes(parsed);
    if (textNodes.length) {
      slideTexts.push(textNodes.join("\n"));
    }
  }

  return slideTexts.join("\n\n");
}

async function extractImageText(filePath: string, vaultRoot: string): Promise<string> {
  const result = await recognizeImageTextSafely(filePath, {
    cachePath: join(vaultRoot, ".agent", "tesseract")
  });
  return result.text || (result.error ? `OCR failed: ${result.error}` : "");
}

function collectTextNodes(value: unknown): string[] {
  if (typeof value === "string") {
    return [value];
  }

  if (Array.isArray(value)) {
    return value.flatMap(collectTextNodes);
  }

  if (value && typeof value === "object") {
    return Object.entries(value as Record<string, unknown>).flatMap(([key, child]) => {
      if (key === "a:t") {
        return collectTextNodes(child);
      }
      return collectTextNodes(child);
    });
  }

  return [];
}

interface ZipLike {
  files: Record<string, { async(type: "text"): Promise<string> }>;
}

interface XmlParserLike {
  parse(xml: string): any;
}

async function readSharedStrings(zip: ZipLike, parser: XmlParserLike): Promise<string[]> {
  const file = zip.files["xl/sharedStrings.xml"];
  if (!file) {
    return [];
  }

  const parsed = parser.parse(await file.async("text"));
  return normalizeArray(parsed?.sst?.si).map((entry) => collectTextNodes(entry.t ?? entry.r).join(""));
}

function cellValue(cell: Record<string, unknown>, sharedStrings: string[]): string {
  const inlineString = isRecord(cell.is) ? cell.is.t : undefined;
  const rawValue = String(cell.v ?? inlineString ?? "");
  if (cell.t === "s") {
    return sharedStrings[Number(rawValue)] ?? "";
  }

  if (cell.t === "inlineStr") {
    return collectTextNodes(cell.is).join("");
  }

  return rawValue;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object";
}

function normalizeArray<T>(value: T | T[] | undefined): T[] {
  if (!value) {
    return [];
  }

  return Array.isArray(value) ? value : [value];
}

function detectMimeType(filePath: string): string {
  return lookup(filePath) || "application/octet-stream";
}

function titleFromPath(filePath: string): string {
  return basename(filePath, extname(filePath));
}

function sha256(bytes: Buffer): string {
  return createHash("sha256").update(bytes).digest("hex");
}
