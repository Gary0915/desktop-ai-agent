# Conversations Context Diagnostics Import Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add multi-chat conversation controls, context inspection, diagnostics, and a visible file import queue to the Windows desktop agent.

**Architecture:** Keep persistence and Windows capability checks in Electron main process, expose typed IPC through preload, and keep renderer responsible for UI state and per-file import queue orchestration. Store conversations and messages in the existing SQLite database and write conversation markdown notes into the Obsidian-compatible vault.

**Tech Stack:** Electron IPC/preload, React/TypeScript, sql.js FTS database, Obsidian markdown notes, Vitest.

---

### Task 1: Conversation Store

**Files:**
- Create: `src/main/conversations/conversationStore.ts`
- Test: `tests/conversationStore.test.ts`

- [x] **Step 1: Write failing tests**

Create tests for creating an active conversation, adding messages, pausing/resuming, archiving, listing newest first, and exporting markdown.

- [x] **Step 2: Run tests**

Run: `npm.cmd test -- tests\conversationStore.test.ts`
Expected: fail because `ConversationStore` does not exist.

- [x] **Step 3: Implement store**

Implement `initialize()`, `ensureActiveConversation()`, `createConversation()`, `listConversations()`, `getConversation()`, `addMessage()`, `pauseConversation()`, `resumeConversation()`, `archiveConversation()`, and markdown export.

- [x] **Step 4: Run tests**

Run: `npm.cmd test -- tests\conversationStore.test.ts`

### Task 2: Context Inspector Data

**Files:**
- Modify: `src/main/agent/agentOrchestrator.ts`
- Test: `tests/orchestrator.test.ts`

- [x] **Step 1: Write failing tests**

Verify `AgentAnswer` includes `contextItems` for documents, web results, and screen context, and `contextText` contains the final context sent to the LLM.

- [x] **Step 2: Run tests**

Run: `npm.cmd test -- tests\orchestrator.test.ts`

- [x] **Step 3: Implement context formatting**

Return structured context items while keeping the existing answer/source behavior.

- [x] **Step 4: Run tests**

Run: `npm.cmd test -- tests\orchestrator.test.ts`

### Task 3: Diagnostics

**Files:**
- Create: `src/main/diagnostics/diagnostics.ts`
- Test: `tests/diagnostics.test.ts`

- [x] **Step 1: Write failing tests**

Verify diagnostics reports OpenRouter key presence, free-model guard result, Tavily key presence, vault writable status, index status, OCR availability, and platform UIA support.

- [x] **Step 2: Run tests**

Run: `npm.cmd test -- tests\diagnostics.test.ts`

- [x] **Step 3: Implement diagnostics provider**

Implement local-only checks without making paid API calls.

- [x] **Step 4: Run tests**

Run: `npm.cmd test -- tests\diagnostics.test.ts`

### Task 4: IPC and App Services

**Files:**
- Modify: `src/shared/ipc.ts`
- Modify: `src/preload.ts`
- Modify: `src/main/ipc.ts`
- Modify: `src/main/appServices.ts`
- Test: `tests/agentApiSelection.test.ts`

- [x] **Step 1: Write failing API selection test updates**

Update `DesktopAgentApi` test doubles with conversation and diagnostics methods.

- [x] **Step 2: Run tests**

Run: `npm.cmd test -- tests\agentApiSelection.test.ts`

- [x] **Step 3: Implement IPC**

Expose `listConversations`, `createConversation`, `pauseConversation`, `resumeConversation`, `archiveConversation`, `getConversation`, and `getDiagnostics`.

- [x] **Step 4: Run tests**

Run: `npm.cmd test -- tests\agentApiSelection.test.ts tests\conversationStore.test.ts tests\diagnostics.test.ts`

### Task 5: Renderer UI

**Files:**
- Modify: `src/renderer/App.tsx`
- Modify: `src/renderer/agentApi.ts`
- Modify: `src/renderer/styles.css`

- [x] **Step 1: Add UI states**

Add chat list/history, pause/resume/new chat controls, context inspector panel, diagnostics panel, and import queue state.

- [x] **Step 2: Wire actions**

On ask, save user and assistant messages to the selected conversation; on file import, process selected files sequentially and display per-file status.

- [x] **Step 3: Run typecheck**

Run: `npm.cmd run typecheck`

### Task 6: Full Verification and Packaging

**Files:**
- Update package output in `release/`

- [x] **Step 1: Run all tests**

Run: `npm.cmd test`

- [x] **Step 2: Build**

Run: `npm.cmd run build`

- [x] **Step 3: Package**

Run: `$env:ELECTRON_BUILDER_CACHE='D:\Gary\desktop agent\.electron-builder-cache'; npm.cmd run dist`

- [x] **Step 4: Inspect package**

Verify `release/win-unpacked/resources/app.asar` contains conversation, diagnostics, context, and import queue strings.
