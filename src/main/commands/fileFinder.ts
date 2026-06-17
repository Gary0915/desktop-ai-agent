import { readdir, stat } from "node:fs/promises";
import { basename, dirname, extname, join } from "node:path";
import type { CommandFileResult } from "./commandTypes";

export interface FileFinderOptions {
  roots: string[];
  limit?: number;
  maxDepth?: number;
}

export interface FileFindOptions {
  recentOnly?: boolean;
}

interface Candidate {
  path: string;
  name: string;
}

export class FileFinder {
  private readonly limit: number;
  private readonly maxDepth: number;

  constructor(private readonly options: FileFinderOptions) {
    this.limit = options.limit ?? 10;
    this.maxDepth = options.maxDepth ?? 4;
  }

  async find(query: string, options: FileFindOptions = {}): Promise<CommandFileResult[]> {
    const terms = normalizeQuery(query);
    if (!terms.length) {
      return [];
    }

    const matches: CommandFileResult[] = [];
    for (const root of this.options.roots) {
      const candidates = await this.walk(root, 0).catch(() => []);
      for (const candidate of candidates) {
        if (!matchesQuery(candidate.name, terms)) {
          continue;
        }
        const fileStat = await stat(candidate.path).catch(() => undefined);
        if (!fileStat?.isFile()) {
          continue;
        }
        matches.push({
          name: candidate.name,
          path: candidate.path,
          directory: dirname(candidate.path),
          size: fileStat.size,
          modifiedAt: fileStat.mtime.toISOString()
        });
        if (!options.recentOnly && matches.length >= this.limit) {
          return matches;
        }
      }
    }

    if (options.recentOnly) {
      return matches
        .sort((left, right) => new Date(right.modifiedAt).getTime() - new Date(left.modifiedAt).getTime())
        .slice(0, this.limit);
    }

    return matches.slice(0, this.limit);
  }

  private async walk(root: string, depth: number): Promise<Candidate[]> {
    if (depth > this.maxDepth) {
      return [];
    }

    const entries = await readdir(root, { withFileTypes: true });
    const files: Candidate[] = [];

    for (const entry of entries) {
      const path = join(root, entry.name);
      if (entry.isFile()) {
        files.push({ path, name: basename(path) });
      } else if (entry.isDirectory() && !entry.name.startsWith(".")) {
        files.push(...(await this.walk(path, depth + 1).catch(() => [])));
      }
    }

    return files;
  }
}

function normalizeQuery(query: string): string[] {
  return query
    .trim()
    .toLowerCase()
    .replace(/^\./, "")
    .split(/\s+/)
    .filter(Boolean);
}

function matchesQuery(name: string, terms: string[]): boolean {
  const normalizedName = name.toLowerCase();
  const extension = extname(normalizedName).replace(".", "");
  return terms.every((term) => normalizedName.includes(term) || extension === term);
}
