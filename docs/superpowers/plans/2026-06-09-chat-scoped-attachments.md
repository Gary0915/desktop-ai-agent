# Chat Scoped Attachments Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make uploaded documents behave like Claude-style chat attachments, where each conversation has its own attached files and RAG reads multiple files from the current chat first.

**Architecture:** Store all imported documents in the existing vault-wide SQLite index, then add a `conversation_documents` join table in the same index database. Renderer import calls pass the active `conversationId`; main attaches imported document ids to that conversation; RAG retrieval first searches current conversation attachments, then global FTS only when appropriate.

**Tech Stack:** Electron IPC/preload, React/TypeScript, sql.js FTS, Vitest.

---

### Task 1: Knowledge Index Attachment API

**Files:**
- Modify: `src/main/knowledge/knowledgeIndex.ts`
- Test: `tests/vaultAndIndex.test.ts`

- [x] **Step 1: Write failing tests**

Add tests that attach two documents to one conversation, attach a third document to another conversation, verify `conversationDocumentChunks()` returns only current-chat documents, and verify `queryConversationDocuments()` does not leak other-chat documents.

- [x] **Step 2: Run tests**

Run: `npm.cmd test -- tests\vaultAndIndex.test.ts`

- [x] **Step 3: Implement attachment API**

Add table `conversation_documents`, methods `attachDocumentToConversation`, `listConversationDocuments`, `conversationDocumentChunks`, and `queryConversationDocuments`.

- [x] **Step 4: Run tests**

Run: `npm.cmd test -- tests\vaultAndIndex.test.ts`

### Task 2: Chat-Scoped Import and Retrieval

**Files:**
- Modify: `src/shared/ipc.ts`
- Modify: `src/preload.ts`
- Modify: `src/main/ipc.ts`
- Modify: `src/main/appServices.ts`
- Modify: `src/renderer/agentApi.ts`
- Modify: `src/renderer/App.tsx`
- Test: `tests/agentApiSelection.test.ts`

- [x] **Step 1: Update API types and test doubles**

Allow `importFiles(filePaths, conversationId)` and add `listConversationDocuments(conversationId)`.

- [x] **Step 2: Run tests**

Run: `npm.cmd test -- tests\agentApiSelection.test.ts`

- [x] **Step 3: Wire services and renderer**

Pass active conversation id during imports, attach each imported document to that conversation, show attached file count in the panel, and make RAG retrieval use current-chat attached docs first.

- [x] **Step 4: Run typecheck**

Run: `npm.cmd run typecheck`

### Task 3: Full Verification and Packaging

**Files:**
- Update package output in `release/`

- [x] **Step 1: Run all tests**

Run: `npm.cmd test`

- [x] **Step 2: Build**

Run: `npm.cmd run build`

- [x] **Step 3: Package**

Run: `$env:ELECTRON_BUILDER_CACHE='D:\Gary\desktop agent\.electron-builder-cache'; npm.cmd run dist`

- [x] **Step 4: Inspect package**

Verify packaged renderer/main output contains `conversation_documents`, `Attached to chat`, and chat document count behavior.
