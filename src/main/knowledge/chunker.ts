export interface ChunkOptions {
  targetSize: number;
  overlap: number;
}

const DEFAULT_OPTIONS: ChunkOptions = {
  targetSize: 1400,
  overlap: 180
};

export function chunkText(text: string, options: Partial<ChunkOptions> = {}): string[] {
  const resolved = { ...DEFAULT_OPTIONS, ...options };
  const normalized = normalizeText(text);
  if (!normalized) {
    return [];
  }

  const paragraphs = normalized.split(/\n{2,}/g).filter(Boolean);
  const chunks: string[] = [];
  let current = "";

  for (const paragraph of paragraphs) {
    if (!current) {
      current = paragraph;
      continue;
    }

    if (`${current}\n\n${paragraph}`.length <= resolved.targetSize) {
      current = `${current}\n\n${paragraph}`;
      continue;
    }

    pushChunk(chunks, current);
    current = withOverlap(current, resolved.overlap, paragraph);
  }

  pushChunk(chunks, current);

  return chunks.flatMap((chunk) => splitOversizedChunk(chunk, resolved.targetSize, resolved.overlap));
}

function normalizeText(text: string): string {
  return text.replace(/\r\n/g, "\n").replace(/[ \t]+\n/g, "\n").trim();
}

function pushChunk(chunks: string[], chunk: string): void {
  const normalized = chunk.trim();
  if (normalized) {
    chunks.push(normalized);
  }
}

function withOverlap(previous: string, overlap: number, next: string): string {
  if (overlap <= 0) {
    return next;
  }

  const suffix = previous.slice(Math.max(0, previous.length - overlap)).trim();
  return suffix ? `${suffix}\n\n${next}` : next;
}

function splitOversizedChunk(chunk: string, targetSize: number, overlap: number): string[] {
  if (chunk.length <= targetSize) {
    return [chunk];
  }

  const chunks: string[] = [];
  let cursor = 0;
  while (cursor < chunk.length) {
    const end = Math.min(chunk.length, cursor + targetSize);
    pushChunk(chunks, chunk.slice(cursor, end));
    if (end === chunk.length) {
      break;
    }
    cursor = Math.max(end - overlap, cursor + 1);
  }

  return chunks;
}
