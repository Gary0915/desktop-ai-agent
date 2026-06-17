import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

export const VAULT_FOLDERS = [
  "Inbox",
  "Documents",
  "Screens",
  "Daily",
  "Searches",
  "Conversations",
  "Attachments",
  ".agent"
] as const;

export type VaultFolder = (typeof VAULT_FOLDERS)[number];

export interface MarkdownNoteInput {
  type: string;
  title: string;
  body: string;
  sourcePath?: string;
  sourceHash?: string;
  mimeType?: string;
  tags?: string[];
  folder?: VaultFolder;
  createdAt?: Date;
}

export async function ensureVaultStructure(root: string): Promise<void> {
  await mkdir(root, { recursive: true });

  await Promise.all(VAULT_FOLDERS.map((folder) => mkdir(join(root, folder), { recursive: true })));
}

export async function createMarkdownNote(root: string, input: MarkdownNoteInput): Promise<string> {
  const folder = input.folder ?? "Inbox";
  await ensureVaultStructure(root);

  const createdAt = input.createdAt ?? new Date();
  const filename = `${toDatePrefix(createdAt)}-${slugify(input.title)}.md`;
  const notePath = join(root, folder, filename);

  const frontmatter = [
    "---",
    `type: ${yamlScalar(input.type)}`,
    `source_path: ${yamlScalar(input.sourcePath ?? "")}`,
    `source_hash: ${yamlScalar(input.sourceHash ?? "")}`,
    `mime_type: ${yamlScalar(input.mimeType ?? "")}`,
    `created_at: ${createdAt.toISOString()}`,
    `tags: [${(input.tags ?? []).map(yamlScalar).join(", ")}]`,
    "---"
  ].join("\n");

  await writeFile(notePath, `${frontmatter}\n\n# ${input.title}\n\n${input.body.trim()}\n`, "utf8");
  return notePath;
}

function toDatePrefix(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function slugify(value: string): string {
  const slug = value
    .trim()
    .toLowerCase()
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 80);

  return slug || "untitled";
}

function yamlScalar(value: string): string {
  if (/^[\p{L}\p{N}_./:\\ -]*$/u.test(value)) {
    return value;
  }

  return JSON.stringify(value);
}
