import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname } from "node:path";
import initSqlJs from "sql.js-fts5";
import type { AgentContextItem, AgentSource } from "../agent/agentOrchestrator";
import { createMarkdownNote, ensureVaultStructure } from "../knowledge/vault";

export type ConversationStatus = "active" | "paused" | "archived";
export type ConversationMessageRole = "system" | "user" | "assistant";

export interface ConversationSummary {
  id: string;
  title: string;
  status: ConversationStatus;
  createdAt: string;
  updatedAt: string;
  messageCount: number;
}

export interface StoredConversationMessage {
  id: string;
  conversationId: string;
  role: ConversationMessageRole;
  content: string;
  sources?: AgentSource[];
  contextItems?: AgentContextItem[];
  contextText?: string;
  createdAt: string;
}

export interface ConversationDetail {
  conversation: ConversationSummary;
  messages: StoredConversationMessage[];
}

export interface AddConversationMessageInput {
  conversationId: string;
  role: ConversationMessageRole;
  content: string;
  sources?: AgentSource[];
  contextItems?: AgentContextItem[];
  contextText?: string;
}

export interface ConversationStoreOptions {
  dbPath: string;
  vaultRoot: string;
  now?: () => Date;
  idFactory?: () => string;
}

interface ConversationRow {
  id: string;
  title: string;
  status: ConversationStatus;
  created_at: string;
  updated_at: string;
  message_count: number;
}

interface MessageRow {
  id: string;
  conversation_id: string;
  role: ConversationMessageRole;
  content: string;
  sources_json: string;
  context_items_json: string;
  context_text: string;
  created_at: string;
}

export class ConversationStore {
  private db?: SqlJsDatabase;
  private readonly now: () => Date;
  private readonly idFactory: () => string;

  constructor(private readonly options: ConversationStoreOptions) {
    this.now = options.now ?? (() => new Date());
    this.idFactory = options.idFactory ?? randomId;
  }

  async initialize(): Promise<void> {
    await mkdir(dirname(this.options.dbPath), { recursive: true });
    await ensureVaultStructure(this.options.vaultRoot);
    const SQL = await loadSqlJs();
    const existingDatabase = await readExistingDatabase(this.options.dbPath);
    this.db = existingDatabase ? new SQL.Database(existingDatabase) : new SQL.Database();
    this.db.run(`
      CREATE TABLE IF NOT EXISTS conversation_threads (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        status TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS conversation_messages (
        id TEXT PRIMARY KEY,
        conversation_id TEXT NOT NULL,
        role TEXT NOT NULL,
        content TEXT NOT NULL,
        sources_json TEXT NOT NULL,
        context_items_json TEXT NOT NULL,
        context_text TEXT NOT NULL,
        created_at TEXT NOT NULL,
        FOREIGN KEY(conversation_id) REFERENCES conversation_threads(id) ON DELETE CASCADE
      );
    `);
    await this.persist();
  }

  async ensureActiveConversation(): Promise<ConversationSummary> {
    const active = this.firstConversation(
      `SELECT c.*, COUNT(m.id) AS message_count
       FROM conversation_threads c
       LEFT JOIN conversation_messages m ON m.conversation_id = c.id
       WHERE c.status = 'active'
       GROUP BY c.id
       ORDER BY c.updated_at DESC
       LIMIT 1`
    );
    return active ?? this.createConversation();
  }

  async createConversation(title = "New chat"): Promise<ConversationSummary> {
    const db = this.requireDb();
    const now = this.now().toISOString();
    const id = this.idFactory();
    db.run("BEGIN");
    try {
      db.run("UPDATE conversation_threads SET status = 'paused', updated_at = ? WHERE status = 'active'", [now]);
      db.run(
        `INSERT INTO conversation_threads (id, title, status, created_at, updated_at)
         VALUES (?, ?, 'active', ?, ?)`,
        [id, title, now, now]
      );
      db.run("COMMIT");
      await this.persist();
    } catch (error) {
      db.run("ROLLBACK");
      throw error;
    }

    return (await this.getConversation(id)).conversation;
  }

  async listConversations(options: { includeArchived?: boolean } = {}): Promise<ConversationSummary[]> {
    const where = options.includeArchived ? "" : "WHERE c.status != 'archived'";
    return this.allConversations(
      `SELECT c.*, COUNT(m.id) AS message_count
       FROM conversation_threads c
       LEFT JOIN conversation_messages m ON m.conversation_id = c.id
       ${where}
       GROUP BY c.id
       ORDER BY c.updated_at DESC`
    );
  }

  async getConversation(id: string): Promise<ConversationDetail> {
    const conversation = this.firstConversation(
      `SELECT c.*, COUNT(m.id) AS message_count
       FROM conversation_threads c
       LEFT JOIN conversation_messages m ON m.conversation_id = c.id
       WHERE c.id = ?
       GROUP BY c.id`,
      [id]
    );

    if (!conversation) {
      throw new Error(`Conversation not found: ${id}`);
    }

    return {
      conversation,
      messages: this.allMessages(
        `SELECT * FROM conversation_messages WHERE conversation_id = ? ORDER BY created_at ASC`,
        [id]
      )
    };
  }

  async addMessage(input: AddConversationMessageInput): Promise<StoredConversationMessage> {
    const db = this.requireDb();
    const now = this.now().toISOString();
    const id = this.idFactory();
    db.run("BEGIN");
    try {
      db.run(
        `INSERT INTO conversation_messages
           (id, conversation_id, role, content, sources_json, context_items_json, context_text, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          input.conversationId,
          input.role,
          input.content,
          JSON.stringify(input.sources ?? []),
          JSON.stringify(input.contextItems ?? []),
          input.contextText ?? "",
          now
        ]
      );
      if (input.role === "user") {
        db.run(
          `UPDATE conversation_threads
           SET title = CASE WHEN title = 'New chat' THEN ? ELSE title END,
               updated_at = ?
           WHERE id = ?`,
          [titleFromMessage(input.content), now, input.conversationId]
        );
      } else {
        db.run("UPDATE conversation_threads SET updated_at = ? WHERE id = ?", [now, input.conversationId]);
      }
      db.run("COMMIT");
      await this.persist();
    } catch (error) {
      db.run("ROLLBACK");
      throw error;
    }

    return this.allMessages("SELECT * FROM conversation_messages WHERE id = ?", [id])[0];
  }

  async pauseConversation(id: string): Promise<ConversationSummary> {
    return this.setConversationStatus(id, "paused");
  }

  async resumeConversation(id: string): Promise<ConversationSummary> {
    const db = this.requireDb();
    const now = this.now().toISOString();
    db.run("BEGIN");
    try {
      db.run("UPDATE conversation_threads SET status = 'paused', updated_at = ? WHERE status = 'active'", [now]);
      db.run("UPDATE conversation_threads SET status = 'active', updated_at = ? WHERE id = ?", [now, id]);
      db.run("COMMIT");
      await this.persist();
    } catch (error) {
      db.run("ROLLBACK");
      throw error;
    }
    return (await this.getConversation(id)).conversation;
  }

  async archiveConversation(id: string): Promise<ConversationSummary> {
    return this.setConversationStatus(id, "archived");
  }

  async exportConversationMarkdown(id: string): Promise<string> {
    const detail = await this.getConversation(id);
    const body = detail.messages
      .map((message) => {
        const sources = message.sources?.length
          ? ["", "Sources:", ...message.sources.map((source) => `- ${source.title}: ${source.url}`)].join("\n")
          : "";
        return `## ${message.role}\n\n${message.content}${sources}`;
      })
      .join("\n\n");

    return createMarkdownNote(this.options.vaultRoot, {
      type: "conversation",
      title: detail.conversation.title,
      body,
      sourcePath: "",
      sourceHash: id,
      mimeType: "text/markdown",
      tags: ["conversation", detail.conversation.status],
      folder: "Conversations",
      createdAt: new Date(detail.conversation.createdAt)
    });
  }

  async close(): Promise<void> {
    this.db?.close();
    this.db = undefined;
  }

  private async setConversationStatus(id: string, status: ConversationStatus): Promise<ConversationSummary> {
    const db = this.requireDb();
    db.run("UPDATE conversation_threads SET status = ?, updated_at = ? WHERE id = ?", [
      status,
      this.now().toISOString(),
      id
    ]);
    await this.persist();
    return (await this.getConversation(id)).conversation;
  }

  private allConversations(sql: string, params: unknown[] = []): ConversationSummary[] {
    return this.queryRows<ConversationRow>(sql, params).map(conversationFromRow);
  }

  private firstConversation(sql: string, params: unknown[] = []): ConversationSummary | undefined {
    return this.allConversations(sql, params)[0];
  }

  private allMessages(sql: string, params: unknown[] = []): StoredConversationMessage[] {
    return this.queryRows<MessageRow>(sql, params).map(messageFromRow);
  }

  private queryRows<T>(sql: string, params: unknown[] = []): T[] {
    const statement = this.requireDb().prepare(sql);
    const rows: T[] = [];
    try {
      statement.bind(params);
      while (statement.step()) {
        rows.push(statement.getAsObject() as unknown as T);
      }
    } finally {
      statement.free();
    }
    return rows;
  }

  private async persist(): Promise<void> {
    const db = this.requireDb();
    await writeFile(this.options.dbPath, Buffer.from(db.export()));
  }

  private requireDb(): SqlJsDatabase {
    if (!this.db) {
      throw new Error("ConversationStore is not initialized");
    }
    return this.db;
  }
}

function conversationFromRow(row: ConversationRow): ConversationSummary {
  return {
    id: row.id,
    title: row.title,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    messageCount: Number(row.message_count)
  };
}

function messageFromRow(row: MessageRow): StoredConversationMessage {
  return {
    id: row.id,
    conversationId: row.conversation_id,
    role: row.role,
    content: row.content,
    sources: parseJsonArray<AgentSource>(row.sources_json),
    contextItems: parseJsonArray<AgentContextItem>(row.context_items_json),
    contextText: row.context_text || undefined,
    createdAt: row.created_at
  };
}

function parseJsonArray<T>(value: string): T[] | undefined {
  const parsed = JSON.parse(value) as T[];
  return parsed.length ? parsed : undefined;
}

function titleFromMessage(content: string): string {
  return content.trim().replace(/\s+/g, " ").slice(0, 64) || "Untitled chat";
}

function randomId(): string {
  return randomUUID();
}

async function readExistingDatabase(path: string): Promise<Uint8Array | undefined> {
  try {
    const buffer = await readFile(path);
    return new Uint8Array(buffer);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return undefined;
    }
    throw error;
  }
}

interface SqlJsStatic {
  Database: new (data?: Uint8Array) => SqlJsDatabase;
}

interface SqlJsDatabase {
  run(sql: string, params?: unknown[]): void;
  prepare(sql: string): SqlJsStatement;
  export(): Uint8Array;
  close(): void;
}

interface SqlJsStatement {
  bind(params: unknown[]): boolean;
  step(): boolean;
  getAsObject(): Record<string, unknown>;
  free(): void;
}

type InitSqlJs = (config?: { wasmBinary?: Uint8Array }) => Promise<SqlJsStatic>;

const _typecheckInitSqlJs: InitSqlJs = initSqlJs;

let sqlJsPromise: Promise<SqlJsStatic> | undefined;

function loadSqlJs(): Promise<SqlJsStatic> {
  sqlJsPromise ??= loadSqlJsFromLocalWasm();
  return sqlJsPromise;
}

async function loadSqlJsFromLocalWasm(): Promise<SqlJsStatic> {
  const require = createRequire(import.meta.url);
  const wasmPath = require.resolve("sql.js-fts5/dist/sql-wasm.wasm");
  const wasmBinary = await readFile(wasmPath);
  return initSqlJs({ wasmBinary });
}
