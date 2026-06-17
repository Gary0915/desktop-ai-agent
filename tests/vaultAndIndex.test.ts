import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chunkText } from "../src/main/knowledge/chunker";
import { KnowledgeIndex } from "../src/main/knowledge/knowledgeIndex";
import { createMarkdownNote, ensureVaultStructure } from "../src/main/knowledge/vault";

describe("Obsidian-compatible vault and SQLite FTS index", () => {
  test("creates the dedicated vault structure", async () => {
    const root = await mkdtemp(join(tmpdir(), "agent-vault-"));
    try {
      await ensureVaultStructure(root);

      const notePath = await createMarkdownNote(root, {
        type: "document",
        title: "OpenRouter Notes",
        body: "Free models must not use OpenRouter web search.",
        sourcePath: "C:/docs/openrouter.txt",
        sourceHash: "abc123",
        mimeType: "text/plain",
        tags: ["openrouter", "cost-guard"],
        folder: "Documents"
      });

      const note = await readFile(notePath, "utf8");
      expect(note).toContain("type: document");
      expect(note).toContain("source_hash: abc123");
      expect(note).toContain("# OpenRouter Notes");
      expect(note).toContain("Free models must not use OpenRouter web search.");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  test("chunks text without splitting every small paragraph", () => {
    const chunks = chunkText("第一段內容。\n\n第二段內容。\n\n第三段內容。", {
      targetSize: 20,
      overlap: 4
    });

    expect(chunks.length).toBeGreaterThanOrEqual(1);
    expect(chunks.join("\n")).toContain("第二段內容");
  });

  test("stores chunks in SQLite FTS and returns relevant sources", async () => {
    const root = await mkdtemp(join(tmpdir(), "agent-index-"));
    const index = new KnowledgeIndex(join(root, ".agent", "index.sqlite"));

    try {
      await ensureVaultStructure(root);
      await index.initialize();
      await index.upsertDocument({
        id: "doc-1",
        title: "Tavily Search Rules",
        notePath: join(root, "Documents", "tavily.md"),
        sourcePath: "C:/docs/tavily.md",
        sourceHash: "hash-1",
        mimeType: "text/markdown",
        chunks: [
          "Tavily search must use basic search_depth and disable auto_parameters.",
          "OpenRouter free models should summarize results without web plugins."
        ]
      });

      const results = await index.query("basic search_depth auto_parameters", 3);

      expect(results[0]).toMatchObject({
        documentId: "doc-1",
        title: "Tavily Search Rules"
      });
      expect(results[0].text).toContain("basic search_depth");
    } finally {
      await index.close();
      await rm(root, { recursive: true, force: true });
    }
  });

  test("returns only documents attached to the requested conversation", async () => {
    const root = await mkdtemp(join(tmpdir(), "agent-chat-docs-"));
    const index = new KnowledgeIndex(join(root, ".agent", "index.sqlite"));

    try {
      await ensureVaultStructure(root);
      await index.initialize();
      await index.upsertDocument({
        id: "doc-recent",
        title: "DTC Final Report",
        notePath: join(root, "Documents", "dtc.md"),
        sourcePath: "C:/docs/DTC_report.docx",
        sourceHash: "hash-recent",
        mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        chunks: ["The DTC report explains period-end inventory and reconciliation risks."]
      });
      await index.upsertDocument({
        id: "doc-second",
        title: "Cash Checklist",
        notePath: join(root, "Documents", "cash.md"),
        sourcePath: "C:/docs/cash.pdf",
        sourceHash: "hash-second",
        mimeType: "application/pdf",
        chunks: ["The cash checklist explains bank confirmations and cutoff testing."]
      });
      await index.upsertDocument({
        id: "doc-other-chat",
        title: "Other Chat Notes",
        notePath: join(root, "Documents", "other.md"),
        sourcePath: "C:/docs/other.md",
        sourceHash: "hash-other",
        mimeType: "text/markdown",
        chunks: ["This document belongs to another conversation."]
      });
      await index.attachDocumentToConversation("chat-1", "doc-recent", new Date("2026-06-09T09:00:00Z"));
      await index.attachDocumentToConversation("chat-1", "doc-second", new Date("2026-06-09T09:01:00Z"));
      await index.attachDocumentToConversation("chat-2", "doc-other-chat", new Date("2026-06-09T09:02:00Z"));

      const attached = await index.listConversationDocuments("chat-1");
      const chunks = await index.conversationDocumentChunks("chat-1", 5);
      const matches = await index.queryConversationDocuments("chat-1", "bank confirmations cutoff", 5);

      expect(attached.map((document) => document.title)).toEqual(["Cash Checklist", "DTC Final Report"]);
      expect(chunks.map((chunk) => chunk.title)).toEqual(["Cash Checklist", "DTC Final Report"]);
      expect(matches).toHaveLength(1);
      expect(matches[0]).toMatchObject({
        documentId: "doc-second",
        title: "Cash Checklist"
      });
      expect(chunks.map((chunk) => chunk.title)).not.toContain("Other Chat Notes");
    } finally {
      await index.close();
      await rm(root, { recursive: true, force: true });
    }
  });
});
