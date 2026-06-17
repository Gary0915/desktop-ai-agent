# Desktop AI Agent

Windows 11 always-on-top daily assistant built with Electron, TypeScript, React, OpenRouter free-model guardrails, Tavily basic search, and an Obsidian-compatible local vault.

The product direction is intentionally narrow: a lightweight assistant you can summon with `Ctrl + Alt + Space` to run safe local commands, read the current screen on demand, search local files, set reminders, and keep useful notes. It is not designed to click, type, delete, move files, or control the computer without the user.

## Current MVP

- Floating always-on-top bubble and compact command panel.
- Global shortcut: `Ctrl + Alt + Space`.
- Tray menu and launch-at-login setting.
- Daily command router for:
  - Open websites, such as YouTube, Google, ChatGPT, Claude, Gemini, GitHub.
  - Open apps from Start Menu/Desktop shortcuts, with aliases for VS Code, Teams, and Steam.
  - Find files in Desktop, Documents, and Downloads.
  - Set local reminders with Electron notifications.
  - Capture the current screen and save notes.
  - Explain the current screen with OpenRouter only when a free model and key are available.
- File results include quick actions:
  - Open containing folder.
  - Copy path.
- Ambiguous app results include safe candidate actions:
  - Open trusted `.lnk` candidate.
  - Copy path.
- Obsidian-compatible vault:
  - `Documents`
  - `Screens`
  - `Daily`
  - `Searches`
  - `Conversations`
  - `Attachments`
  - `.agent`
- SQLite FTS5 sidecar index at `.agent/index.sqlite`.
- Document import for TXT, MD, CSV, DOCX, PDF, XLSX, PPTX, and images.
- Advanced mode keeps the older chat, RAG, web search, clipboard, and vault tools available.

## Safety Model

The app is read-mostly by design.

Allowed by default:

- Open a known website.
- Open a high-confidence app shortcut.
- List matching files.
- Open a file's containing folder.
- Copy text or file paths.
- Set a local reminder.
- Capture and summarize the current screen when explicitly requested.

Blocked or intentionally omitted:

- Delete files.
- Move files.
- Auto-click UI.
- Auto-type text or passwords.
- Run shell commands from natural language.
- Use OpenRouter online/web-search features.

OpenRouter requests are protected by `CostGuard`. The app only permits `openrouter/free` or `*:free` model IDs and blocks `:online`, `plugins: web`, and `openrouter:web_search`.

## Setup

Install dependencies:

```powershell
npm.cmd install
```

Run the desktop app from source:

```powershell
npm.cmd run build
npm.cmd start
```

Run renderer-only development preview:

```powershell
npm.cmd run dev
```

Package the Windows installer and unpacked app:

```powershell
npm.cmd run dist
```

The packaged executable is generated under:

```text
release/win-unpacked/Desktop AI Agent.exe
release/Desktop AI Agent Setup 0.1.0.exe
```

## Settings

Open the app settings panel and configure:

- OpenRouter API key.
- Tavily API key.
- Free model ID, default `openrouter/free`.
- Dedicated vault path, default `Documents\AI-Agent-Vault`.
- Daily request limit.
- Launch at login.

API keys are stored locally with Electron `safeStorage`; they should never be committed to GitHub.

## Verification

```powershell
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
```

Current test coverage includes command parsing, app launching, file search, reminders, OCR helpers, document import, SQLite FTS, OpenRouter cost guard, Tavily request constraints, preload packaging, and renderer API selection.

## Project Plan

The full implementation plan, architecture, roadmap, and testing strategy are in [docs/PROJECT_PLAN.md](docs/PROJECT_PLAN.md).

## Tech Stack

- Electron
- TypeScript
- React + Vite
- SQLite FTS5 through `sql.js-fts5`
- Tesseract.js OCR
- OpenRouter chat completions with free-model guardrails
- Tavily basic search
- Obsidian-compatible Markdown vault

## Status

This is an MVP prototype for personal Windows 11 use. The next planned direction is to improve speech recognition with local Whisper, then continue tightening the daily assistant command flow.
