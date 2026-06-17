# Desktop AI Agent Project Plan

## 1. Product Positioning

Desktop AI Agent is a Windows 11 daily assistant. The first product goal is not to build a fully autonomous computer-control agent. The goal is to build a safe, always-available helper that can be summoned quickly, understand short commands, read context on demand, and keep useful local notes.

Primary use cases:

- Open common websites and apps.
- Find local files in common user folders.
- Set short reminders.
- Read the current screen when explicitly triggered.
- Save screen context into a local Markdown daily note.
- Answer questions with local documents, clipboard text, screen text, and basic web search when the user chooses Advanced mode.

The app should feel closer to a practical Windows Siri/Spotlight assistant than a complex automation platform.

## 2. Scope

### In Scope

- Always-on-top bubble and compact panel.
- Keyboard summon flow with `Ctrl + Alt + Space`.
- Typed command input.
- Push-to-talk voice entry as an optional input path.
- Local rule-based command parsing with LLM normalization fallback.
- Safe command execution through main-process tools.
- Obsidian-compatible Markdown vault.
- SQLite FTS5 search index.
- File import and chat-scoped document attachments.
- Manual screen capture with OCR and Windows UI Automation context.
- Daily screen note logging.
- OpenRouter free-model chat provider.
- Tavily basic web search in Advanced mode.
- Windows packaging through Electron Builder.

### Out of Scope for MVP

- Wake word always-on microphone listening.
- Autonomous clicking or typing.
- Deleting, moving, or modifying files through natural language.
- Running shell commands from user prompts.
- Paid OpenRouter web-search plugins.
- Cloud database sync.
- Multi-user accounts.

## 3. Architecture

### App Shell

- Electron main process owns Windows integration and privileged operations.
- React/Vite renderer owns UI and user interaction.
- Preload exposes a narrow typed IPC surface through `DesktopAgentApi`.
- Renderer never receives direct Node.js access.

### Main Process Modules

- `AppServices`: top-level service coordinator.
- `CommandRouter`: local command parser.
- `CommandRunner`: intent execution dispatcher.
- `UrlLauncher`: opens safe external URLs.
- `AppLauncher`: indexes Start Menu/Desktop `.lnk` files and opens trusted app candidates.
- `FileFinder`: searches Desktop, Documents, and Downloads.
- `ReminderScheduler`: persists and restores reminder notifications.
- `ScreenReader`: captures screenshot, OCR text, and UI Automation context.
- `KnowledgeIndex`: SQLite FTS5 document and chunk index.
- `DocumentImporter`: imports files into vault notes and index chunks.
- `OpenRouterProvider`: chat completion provider guarded by `CostGuard`.
- `TavilySearchProvider`: web search with low-cost basic settings.

### Renderer Modules

- `App.tsx`: daily assistant panel and Advanced chat UI.
- `agentApi.ts`: selects Electron preload API or preview fallback.
- `bubbleDragSession.ts`: stable floating bubble drag logic.
- `importQueue.ts`: file import queue UI state.
- `fileDrop.ts`: safe dropped-file path extraction.

## 4. Command Flow

1. User presses `Ctrl + Alt + Space` or clicks the floating bubble.
2. Panel opens and focuses the command box.
3. User types or uses push-to-talk voice.
4. Renderer calls `agentApi.runCommand({ text, source })`.
5. Main process parses with `CommandRouter`.
6. If parsing is unknown and an OpenRouter key exists, `LlmCommandNormalizer` may convert the text into an allowed intent.
7. `CommandRunner` dispatches to a local tool.
8. Result returns to renderer with status, intent, message, and optional results.
9. Renderer displays a result card with safe follow-up actions.

Allowed intents:

- `open_url`
- `open_app`
- `find_file`
- `set_timer`
- `capture_screen_note`
- `explain_screen`

Blocked or unknown intents are surfaced clearly and do not execute tools.

## 5. Data Model

### Vault Layout

```text
AI-Agent-Vault/
  Inbox/
  Documents/
  Screens/
  Daily/
  Searches/
  Conversations/
  Attachments/
  .agent/
    index.sqlite
    conversations.sqlite
    reminders.json
```

### Markdown Notes

Imported documents and screen captures are stored as Markdown notes with YAML frontmatter:

- `type`
- `source_path`
- `source_hash`
- `mime_type`
- `created_at`
- `tags`

Original imported files are copied into `Attachments`.

### SQLite Index

The agent keeps its own `.agent/index.sqlite` instead of depending on Obsidian internals.

Core concepts:

- `documents`: imported notes and screen notes.
- `chunks`: searchable text segments.
- `fts_chunks`: SQLite FTS5 virtual table.
- conversation-document attachments for chat-scoped RAG.

## 6. Safety and Cost Guardrails

### Local Safety

The MVP is read-mostly. It can open known things and show results, but it avoids destructive actions.

Blocked examples:

- Delete files.
- Move files.
- Type passwords.
- Auto-click UI.
- Run arbitrary commands.
- Shut down or restart the machine.

### App Candidate Safety

App candidates can only be opened when:

- They are `.lnk` files.
- They live under trusted Start Menu/Desktop roots.
- They were returned by the app launcher candidate flow.

### OpenRouter Cost Safety

`CostGuard` allows:

- `openrouter/free`
- models ending in `:free`

`CostGuard` blocks:

- `:online`
- `plugins: web`
- `openrouter:web_search`
- non-free models
- requests above the configured local daily limit

Tavily is used for web search instead of OpenRouter web search.

## 7. Current Feature Status

### Daily Assistant

- Floating bubble works.
- Panel can be opened by shortcut or bubble.
- Typed command input works.
- Voice input exists through Windows Speech, but accuracy is limited.
- Open website commands work.
- Open app commands work with shortcut indexing and aliases.
- File search works across Desktop, Documents, and Downloads.
- File results support opening containing folder and copying path.
- Reminders are persisted and restored.
- Screen capture saves a screen note.
- Screen capture also appends to `Daily/YYYY-MM-DD.md`.

### Advanced Mode

- Chat UI remains available behind Advanced.
- OpenRouter chat works with free-only guardrails.
- Tavily basic search can be used when configured.
- Clipboard analysis is available.
- File upload/import is available.
- Conversation history, pause/resume, archive, and chat-scoped document context are available.

## 8. Implementation Phases

### Phase 1: Desktop Shell

- Electron main/preload/renderer split.
- Always-on-top bubble and panel.
- Tray and global shortcut.
- Safe IPC contract.

### Phase 2: Daily Command MVP

- Command router.
- URL launcher.
- App launcher.
- File finder.
- Reminder scheduler.
- Screen note tool.
- Simplified daily assistant UI.

### Phase 3: Knowledge Layer

- Obsidian-compatible vault.
- Markdown note creation.
- SQLite FTS5 index.
- File importers.
- Conversation-scoped attachments.

### Phase 4: Context Tools

- Clipboard analysis.
- Screen capture.
- OCR.
- Windows UI Automation context.
- Daily screen note logging.

### Phase 5: Model and Search Layer

- OpenRouter free-model provider.
- Free-only cost guard.
- OpenRouter model list.
- Tavily basic search.
- LLM command normalization fallback.

### Phase 6: Packaging

- Production build.
- Windows NSIS installer.
- Unpacked Windows app.
- README and GitHub project documentation.

## 9. Roadmap

### Near Term

- Replace or supplement Windows Speech with local Whisper.cpp.
- Add a setup screen for selecting Whisper executable and model files.
- Improve app alias learning from successful commands.
- Add a simple command history search.
- Add reminder list and cancel reminder UI.

### Medium Term

- Better screen summaries using OCR + UI Automation + optional free model.
- More reliable file ranking by recency, folder preference, and exact extension match.
- Daily note templates.
- User-editable website and app aliases.
- Diagnostics page for microphone, OCR, OpenRouter, Tavily, and vault status.

### Later

- Local wake word only if there is an obvious microphone status indicator and a kill switch.
- Semi-automated workflows with explicit confirmation for every click/type/open step.
- Plugin system for additional safe local tools.
- Local long-term memory notes for preferences and repeated workflows.

## 10. Test Strategy

### Unit Tests

- Command parser:
  - Chinese and English commands.
  - File query extraction.
  - Timer parsing.
  - Screen note and explanation intents.
  - Unsafe command blocking.
- App launcher:
  - High-confidence shortcut open.
  - Ambiguous candidate return.
  - Trusted shortcut candidate validation.
  - Steam and Teams fallback protocols.
- File finder:
  - Name matching.
  - Extension matching.
  - Recent sorting.
- Reminder scheduler:
  - Create.
  - List.
  - Cancel.
  - Restore pending reminders.
- Cost guard:
  - Free models allowed.
  - Online/web plugins blocked.
- Vault and index:
  - Vault structure.
  - Markdown frontmatter.
  - FTS query relevance.

### Integration Tests

- Mock OpenRouter and Tavily flows.
- Document import into vault and SQLite.
- Conversation-scoped document retrieval.
- Screen note daily logging.
- Renderer API selection and preload packaging.

### Manual Acceptance Tests

- Launch app on Windows 11.
- Drag floating bubble.
- Open and hide panel.
- Run `打開 YouTube`.
- Run `打開 VS Code`.
- Run `找最近的 PDF`.
- Use file result actions.
- Run `30 分鐘後提醒我休息`.
- Run `把現在畫面記下來`.
- Confirm `Daily/YYYY-MM-DD.md` receives a screen note.
- Confirm Advanced mode still handles file upload and chat context.

## 11. Build and Release

Development verification:

```powershell
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
```

Windows packaging:

```powershell
npm.cmd run dist
```

Generated files:

```text
release/win-unpacked/Desktop AI Agent.exe
release/Desktop AI Agent Setup 0.1.0.exe
```

Generated build folders are ignored by Git and should not be committed.

## 12. Repository Hygiene

Committed:

- Source code.
- Tests.
- README.
- Planning docs.
- Package lock.
- Build configuration.

Ignored:

- `node_modules`
- `dist`
- `release`
- local caches
- local logs
- local env files

Never commit:

- OpenRouter API keys.
- Tavily API keys.
- User vault contents.
- Screenshots with private data.
- SQLite index files from a real user vault.
