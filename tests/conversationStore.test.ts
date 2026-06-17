import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ConversationStore } from "../src/main/conversations/conversationStore";

describe("ConversationStore", () => {
  test("creates, pauses, resumes, archives, and lists conversations", async () => {
    const root = await mkdtemp(join(tmpdir(), "agent-conversations-"));
    const store = new ConversationStore({
      dbPath: join(root, ".agent", "conversations.sqlite"),
      vaultRoot: root,
      now: () => new Date("2026-06-09T09:00:00.000Z"),
      idFactory: (() => {
        let id = 0;
        return () => `id-${++id}`;
      })()
    });

    try {
      await store.initialize();
      const first = await store.ensureActiveConversation();
      await store.addMessage({
        conversationId: first.id,
        role: "user",
        content: "Why did the build fail?"
      });

      const second = await store.createConversation("Debug session");
      expect((await store.getConversation(first.id)).conversation.status).toBe("paused");
      expect(second.status).toBe("active");

      await store.pauseConversation(second.id);
      expect((await store.getConversation(second.id)).conversation.status).toBe("paused");

      await store.resumeConversation(first.id);
      expect((await store.getConversation(first.id)).conversation.status).toBe("active");

      await store.archiveConversation(first.id);
      const visible = await store.listConversations();
      expect(visible.map((conversation) => conversation.id)).toEqual([second.id]);

      const all = await store.listConversations({ includeArchived: true });
      expect(all.map((conversation) => conversation.status)).toContain("archived");
    } finally {
      await store.close();
      await rm(root, { recursive: true, force: true });
    }
  });

  test("stores message metadata and exports an Obsidian markdown conversation note", async () => {
    const root = await mkdtemp(join(tmpdir(), "agent-conversation-note-"));
    const store = new ConversationStore({
      dbPath: join(root, ".agent", "conversations.sqlite"),
      vaultRoot: root,
      now: () => new Date("2026-06-09T10:00:00.000Z"),
      idFactory: (() => {
        let id = 0;
        return () => `msg-${++id}`;
      })()
    });

    try {
      await store.initialize();
      const conversation = await store.createConversation();
      await store.addMessage({
        conversationId: conversation.id,
        role: "user",
        content: "Explain this error",
        contextItems: [{ id: "ctx-1", type: "screen", title: "Screen", content: "TypeError", source: "screen://latest" }]
      });
      await store.addMessage({
        conversationId: conversation.id,
        role: "assistant",
        content: "The function is missing.",
        sources: [{ title: "Current screen capture", url: "screen://latest", type: "screen" }]
      });

      const loaded = await store.getConversation(conversation.id);
      expect(loaded.messages).toHaveLength(2);
      expect(loaded.messages[0].contextItems?.[0]).toMatchObject({ title: "Screen" });

      const notePath = await store.exportConversationMarkdown(conversation.id);
      const note = await readFile(notePath, "utf8");
      expect(note).toContain("type: conversation");
      expect(note).toContain("# Explain this error");
      expect(note).toContain("## user");
      expect(note).toContain("## assistant");
      expect(note).toContain("The function is missing.");
    } finally {
      await store.close();
      await rm(root, { recursive: true, force: true });
    }
  });
});
