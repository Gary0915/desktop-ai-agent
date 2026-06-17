import { readdir } from "node:fs/promises";
import { basename, extname, isAbsolute, join, relative, resolve } from "node:path";
import type { AppLaunchCandidate } from "./commandTypes";
import type { AppLaunchResult } from "./commandRunner";

export interface AppLauncherOptions {
  roots: string[];
  openPath(path: string): Promise<string>;
  openExternal?(url: string): Promise<void>;
  maxDepth?: number;
}

interface Shortcut {
  name: string;
  path: string;
}

const TARGET_ALIASES: Record<string, string> = {
  "vs code": "visual studio code",
  vscode: "visual studio code",
  team: "microsoft teams",
  teams: "microsoft teams"
};

const PROTOCOL_ALIASES: Record<string, { label: string; url: string }> = {
  steam: { label: "Steam", url: "steam://open/main" },
  "microsoft teams": { label: "Microsoft Teams", url: "msteams:" }
};

export class AppLauncher {
  private readonly maxDepth: number;

  constructor(private readonly options: AppLauncherOptions) {
    this.maxDepth = options.maxDepth ?? 4;
  }

  async open(target: string): Promise<AppLaunchResult> {
    const candidates = await this.findCandidates(target);
    const best = candidates[0];
    if (best && best.score >= 90) {
      await this.openShortcut(best.path, best.name);
      return {
        message: `已開啟 ${best.name}。`,
        confirmationRequired: false
      };
    }

    const protocol = PROTOCOL_ALIASES[normalizeTarget(target)];
    if (!candidates.length && protocol && this.options.openExternal) {
      await this.options.openExternal(protocol.url);
      return {
        message: `已嘗試開啟 ${protocol.label}。`,
        confirmationRequired: false
      };
    }

    return {
      message: candidates.length ? "找到幾個可能的 App，請選一個開啟。" : `找不到 App：${target}。`,
      candidates,
      confirmationRequired: Boolean(candidates.length),
      notFound: !candidates.length
    };
  }

  async openCandidate(path: string): Promise<string> {
    if (!this.isTrustedShortcut(path)) {
      throw new Error("不允許開啟這個 App 候選。");
    }

    const name = basename(path, extname(path));
    await this.openShortcut(path, name);
    return `已開啟 ${name}。`;
  }

  private async openShortcut(path: string, name: string): Promise<void> {
    const error = await this.options.openPath(path);
    if (error) {
      throw new Error(`無法開啟 ${name}：${error}`);
    }
  }

  private async findCandidates(target: string): Promise<AppLaunchCandidate[]> {
    const normalizedTarget = normalizeTarget(target);
    const shortcuts: Shortcut[] = [];
    for (const root of this.options.roots) {
      shortcuts.push(...(await this.readShortcuts(root, 0).catch(() => [])));
    }

    return shortcuts
      .map((shortcut) => ({
        ...shortcut,
        score: scoreShortcut(normalizedTarget, shortcut.name)
      }))
      .filter((candidate) => candidate.score > 0)
      .sort((left, right) => right.score - left.score || left.name.localeCompare(right.name))
      .slice(0, 5);
  }

  private async readShortcuts(root: string, depth: number): Promise<Shortcut[]> {
    if (depth > this.maxDepth) {
      return [];
    }

    const entries = await readdir(root, { withFileTypes: true });
    const shortcuts: Shortcut[] = [];
    for (const entry of entries) {
      const path = join(root, entry.name);
      if (entry.isDirectory()) {
        shortcuts.push(...(await this.readShortcuts(path, depth + 1).catch(() => [])));
      } else if (entry.isFile() && extname(entry.name).toLowerCase() === ".lnk") {
        shortcuts.push({
          name: basename(entry.name, ".lnk"),
          path
        });
      }
    }
    return shortcuts;
  }

  private isTrustedShortcut(path: string): boolean {
    if (extname(path).toLowerCase() !== ".lnk") {
      return false;
    }

    const resolvedPath = resolve(path);
    return this.options.roots.some((root) => {
      const resolvedRoot = resolve(root);
      const pathFromRoot = relative(resolvedRoot, resolvedPath);
      return Boolean(pathFromRoot) && !pathFromRoot.startsWith("..") && !isAbsolute(pathFromRoot);
    });
  }
}

function scoreShortcut(target: string, name: string): number {
  const normalizedName = normalize(name);
  if (normalizedName === target) {
    return 100;
  }
  if (TARGET_ALIASES[target] && normalizedName === TARGET_ALIASES[target]) {
    return 96;
  }
  if (normalizedName.includes(target)) {
    return target.length >= 5 ? 85 : 70;
  }
  if (target.includes(normalizedName)) {
    return 80;
  }
  return 0;
}

function normalizeTarget(value: string): string {
  return TARGET_ALIASES[normalize(value)] ?? normalize(value);
}

function normalize(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}
