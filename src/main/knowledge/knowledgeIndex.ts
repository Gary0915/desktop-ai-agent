import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname } from "node:path";
import initSqlJs from "sql.js-fts5";

export interface IndexedDocument {
  id: string;
  title: string;
  notePath: string;
  sourcePath: string;
  sourceHash: string;
  mimeType: string;
  chunks: string[];
}

export interface KnowledgeSearchResult {
  documentId: string;
  title: string;
  text: string;
  notePath: string;
  sourcePath: string;
  chunkIndex: number;
}

export interface AttachedDocument {
  documentId: string;
  title: string;
  notePath: string;
  sourcePath: string;
  sourceHash: string;
  mimeType: string;
  attachedAt: string;
}

interface QueryRow {
  document_id: string;
  title: string;
  text: string;
  note_path: string;
  source_path: string;
  chunk_index: number;
}

interface AttachedDocumentRow {
  document_id: string;
  title: string;
  note_path: string;
  source_path: string;
  source_hash: string;
  mime_type: string;
  attached_at: string;
}

export class KnowledgeIndex {
  private db?: SqlJsDatabase;

  constructor(private readonly dbPath: string) {}

  async initialize(): Promise<void> {
    await mkdir(dirname(this.dbPath), { recursive: true });
    const SQL = await loadSqlJs();
    const existingDatabase = await readExistingDatabase(this.dbPath);
    this.db = existingDatabase ? new SQL.Database(existingDatabase) : new SQL.Database();
    this.db.run(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS documents (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        note_path TEXT NOT NULL,
        source_path TEXT NOT NULL,
        source_hash TEXT NOT NULL,
        mime_type TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS chunks (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        document_id TEXT NOT NULL,
        chunk_index INTEGER NOT NULL,
        text TEXT NOT NULL,
        note_path TEXT NOT NULL,
        source_path TEXT NOT NULL,
        FOREIGN KEY(document_id) REFERENCES documents(id) ON DELETE CASCADE
      );
      CREATE TABLE IF NOT EXISTS conversation_documents (
        conversation_id TEXT NOT NULL,
        document_id TEXT NOT NULL,
        attached_at TEXT NOT NULL,
        PRIMARY KEY(conversation_id, document_id),
        FOREIGN KEY(document_id) REFERENCES documents(id) ON DELETE CASCADE
      );
      CREATE VIRTUAL TABLE IF NOT EXISTS fts_chunks USING fts5(
        document_id UNINDEXED,
        chunk_index UNINDEXED,
        title,
        text,
        note_path UNINDEXED,
        source_path UNINDEXED
      );
      CREATE TABLE IF NOT EXISTS conversations (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS messages (
        id TEXT PRIMARY KEY,
        conversation_id TEXT NOT NULL,
        role TEXT NOT NULL,
        content TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS search_cache (
        query TEXT PRIMARY KEY,
        response_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
    `);
    await this.persist();
  }

  async upsertDocument(document: IndexedDocument): Promise<void> {
    const db = this.requireDb();
    const now = new Date().toISOString();
    db.run("BEGIN");
    try {
      db.run("DELETE FROM documents WHERE id = ?", [document.id]);
      db.run("DELETE FROM chunks WHERE document_id = ?", [document.id]);
      db.run("DELETE FROM fts_chunks WHERE document_id = ?", [document.id]);

      db.run(
        `INSERT INTO documents (id, title, note_path, source_path, source_hash, mime_type, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          document.id,
          document.title,
          document.notePath,
          document.sourcePath,
          document.sourceHash,
          document.mimeType,
          now
        ]
      );

      document.chunks.forEach((chunk, index) => {
        db.run(
          `INSERT INTO chunks (document_id, chunk_index, text, note_path, source_path)
           VALUES (?, ?, ?, ?, ?)`,
          [document.id, index, chunk, document.notePath, document.sourcePath]
        );
        db.run(
          `INSERT INTO fts_chunks (document_id, chunk_index, title, text, note_path, source_path)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [document.id, index, document.title, chunk, document.notePath, document.sourcePath]
        );
      });

      db.run("COMMIT");
      await this.persist();
    } catch (error) {
      db.run("ROLLBACK");
      throw error;
    }
  }

  async query(text: string, limit = 5): Promise<KnowledgeSearchResult[]> {
    const db = this.requireDb();
    const match = toFtsQuery(text);
    if (!match) {
      return [];
    }

    const statement = db.prepare(
      `SELECT document_id, chunk_index, title, text, note_path, source_path
       FROM fts_chunks
       WHERE fts_chunks MATCH ?
       ORDER BY rank
       LIMIT ?`
    );

    const rows: QueryRow[] = [];
    try {
      statement.bind([match, limit]);
      while (statement.step()) {
        rows.push(statement.getAsObject() as unknown as QueryRow);
      }
    } finally {
      statement.free();
    }

    return rows.map((row) => ({
      documentId: row.document_id,
      title: row.title,
      text: row.text,
      notePath: row.note_path,
      sourcePath: row.source_path,
      chunkIndex: row.chunk_index
    }));
  }

  async attachDocumentToConversation(conversationId: string, documentId: string, attachedAt = new Date()): Promise<void> {
    const db = this.requireDb();
    db.run(
      `INSERT OR REPLACE INTO conversation_documents (conversation_id, document_id, attached_at)
       VALUES (?, ?, ?)`,
      [conversationId, documentId, attachedAt.toISOString()]
    );
    await this.persist();
  }

  async listConversationDocuments(conversationId: string): Promise<AttachedDocument[]> {
    const statement = this.requireDb().prepare(
      `SELECT cd.document_id, d.title, d.note_path, d.source_path, d.source_hash, d.mime_type, cd.attached_at
       FROM conversation_documents cd
       JOIN documents d ON d.id = cd.document_id
       WHERE cd.conversation_id = ?
       ORDER BY cd.attached_at DESC`
    );

    const rows: AttachedDocumentRow[] = [];
    try {
      statement.bind([conversationId]);
      while (statement.step()) {
        rows.push(statement.getAsObject() as unknown as AttachedDocumentRow);
      }
    } finally {
      statement.free();
    }

    return rows.map(attachedDocumentFromRow);
  }

  async conversationDocumentChunks(conversationId: string, limit = 12): Promise<KnowledgeSearchResult[]> {
    const statement = this.requireDb().prepare(
      `SELECT c.document_id, c.chunk_index, d.title, c.text, c.note_path, c.source_path
       FROM conversation_documents cd
       JOIN documents d ON d.id = cd.document_id
       JOIN chunks c ON c.document_id = d.id
       WHERE cd.conversation_id = ?
       ORDER BY c.chunk_index ASC, cd.attached_at DESC
       LIMIT ?`
    );

    const rows: QueryRow[] = [];
    try {
      statement.bind([conversationId, limit]);
      while (statement.step()) {
        rows.push(statement.getAsObject() as unknown as QueryRow);
      }
    } finally {
      statement.free();
    }

    return rows.map(searchResultFromRow);
  }

  async queryConversationDocuments(conversationId: string, text: string, limit = 8): Promise<KnowledgeSearchResult[]> {
    const match = toFtsQuery(text);
    if (!match) {
      return [];
    }

    const statement = this.requireDb().prepare(
      `SELECT f.document_id, f.chunk_index, f.title, f.text, f.note_path, f.source_path
       FROM fts_chunks f
       JOIN conversation_documents cd ON cd.document_id = f.document_id
       WHERE cd.conversation_id = ? AND fts_chunks MATCH ?
       ORDER BY rank
       LIMIT ?`
    );

    const rows: QueryRow[] = [];
    try {
      statement.bind([conversationId, match, limit]);
      while (statement.step()) {
        rows.push(statement.getAsObject() as unknown as QueryRow);
      }
    } finally {
      statement.free();
    }

    return rows.map(searchResultFromRow);
  }

  async recentDocumentChunks(limit = 5): Promise<KnowledgeSearchResult[]> {
    const db = this.requireDb();
    const statement = db.prepare(
      `SELECT c.document_id, c.chunk_index, d.title, c.text, c.note_path, c.source_path
       FROM chunks c
       JOIN documents d ON d.id = c.document_id
       WHERE d.mime_type != 'image/png'
       ORDER BY d.created_at DESC, c.chunk_index ASC
       LIMIT ?`
    );

    const rows: QueryRow[] = [];
    try {
      statement.bind([limit]);
      while (statement.step()) {
        rows.push(statement.getAsObject() as unknown as QueryRow);
      }
    } finally {
      statement.free();
    }

    return rows.map(searchResultFromRow);
  }

  async close(): Promise<void> {
    this.db?.close();
    this.db = undefined;
  }

  private async persist(): Promise<void> {
    const db = this.requireDb();
    await writeFile(this.dbPath, Buffer.from(db.export()));
  }

  private requireDb(): SqlJsDatabase {
    if (!this.db) {
      throw new Error("KnowledgeIndex is not initialized");
    }
    return this.db;
  }
}

function toFtsQuery(text: string): string {
  const terms = text
    .split(/[^\p{L}\p{N}_]+/u)
    .map((term) => term.trim())
    .filter(Boolean)
    .slice(0, 12);

  return terms.map((term) => `"${term.replace(/"/g, '""')}"`).join(" ");
}

function searchResultFromRow(row: QueryRow): KnowledgeSearchResult {
  return {
    documentId: row.document_id,
    title: row.title,
    text: row.text,
    notePath: row.note_path,
    sourcePath: row.source_path,
    chunkIndex: row.chunk_index
  };
}

function attachedDocumentFromRow(row: AttachedDocumentRow): AttachedDocument {
  return {
    documentId: row.document_id,
    title: row.title,
    notePath: row.note_path,
    sourcePath: row.source_path,
    sourceHash: row.source_hash,
    mimeType: row.mime_type,
    attachedAt: row.attached_at
  };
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

type InitSqlJs = () => Promise<SqlJsStatic>;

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
