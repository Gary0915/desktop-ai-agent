import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DocumentImporter } from "../src/main/knowledge/documentImporter";
import { KnowledgeIndex } from "../src/main/knowledge/knowledgeIndex";
import { ensureVaultStructure } from "../src/main/knowledge/vault";

describe("DocumentImporter", () => {
  test("imports text files into the Obsidian vault and SQLite index", async () => {
    const root = await mkdtemp(join(tmpdir(), "agent-import-"));
    const filePath = join(root, "source.txt");
    const index = new KnowledgeIndex(join(root, "AI-Agent-Vault", ".agent", "index.sqlite"));

    try {
      await writeFile(filePath, "OpenRouter free models summarize Tavily search results.", "utf8");
      await ensureVaultStructure(join(root, "AI-Agent-Vault"));
      await index.initialize();

      const importer = new DocumentImporter({
        vaultRoot: join(root, "AI-Agent-Vault"),
        index
      });

      const imported = await importer.import(filePath);
      const note = await readFile(imported.notePath, "utf8");
      const results = await index.query("Tavily search results");

      expect(imported.sourceHash).toHaveLength(64);
      expect(note).toContain("OpenRouter free models summarize Tavily search results.");
      expect(results[0]).toMatchObject({
        title: "source",
        sourcePath: filePath
      });
    } finally {
      await index.close();
      await rm(root, { recursive: true, force: true });
    }
  });
});
