# Screen Clipboard Models Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add layered screen reading, clipboard analysis, and selectable OpenRouter free models to the Windows desktop agent.

**Architecture:** Keep Windows capabilities in Electron main process, expose only safe IPC through preload, and keep renderer as UI/event orchestration. Screen context combines screenshot path, OCR text, and read-only Windows UI Automation structure into one context string for the existing RAG answer flow.

**Tech Stack:** Electron `clipboard`, `globalShortcut`, `desktopCapturer`; PowerShell/.NET UI Automation; OpenRouter `/api/v1/models`; React settings UI; Vitest.

---

### Task 1: Screen Context Layers

**Files:**
- Create: `src/main/screen/uiAutomationReader.ts`
- Modify: `src/main/screen/screenReader.ts`
- Test: `tests/uiAutomationReader.test.ts`

- [x] **Step 1: Write tests**

```ts
import { formatUiAutomationContext, parseUiAutomationJson } from "../src/main/screen/uiAutomationReader";

test("formats UI Automation tree text for LLM context", () => {
  const context = formatUiAutomationContext({
    title: "Calculator",
    root: {
      name: "Calculator",
      controlType: "Window",
      className: "ApplicationFrameWindow",
      automationId: "",
      value: "",
      boundingRectangle: { x: 1, y: 2, width: 300, height: 400 },
      children: [{ name: "Display is 42", controlType: "Text", className: "", automationId: "display", value: "42", boundingRectangle: { x: 10, y: 20, width: 50, height: 30 }, children: [] }]
    }
  });
  expect(context).toContain("Window: Calculator");
  expect(context).toContain("Text: Display is 42");
});

test("parses valid UI Automation JSON and reports invalid JSON errors", () => {
  expect(parseUiAutomationJson("{\"title\":\"App\",\"root\":null}")).toMatchObject({ title: "App" });
  expect(() => parseUiAutomationJson("not json")).toThrow("Could not parse Windows UI Automation output");
});
```

- [x] **Step 2: Run failing tests**

Run: `npm.cmd test -- tests\uiAutomationReader.test.ts`

- [x] **Step 3: Implement UIA reader and integrate with screen reader**

Implement a read-only PowerShell UI Automation script invoked with `execFile("powershell.exe", ...)`, parse JSON, format a compact tree, and append screenshot/OCR/UIA sections to screen notes.

- [x] **Step 4: Run tests**

Run: `npm.cmd test -- tests\uiAutomationReader.test.ts tests\ocr.test.ts`

### Task 2: Clipboard Analysis

**Files:**
- Create: `src/main/clipboard/clipboardAnalysis.ts`
- Modify: `src/shared/ipc.ts`
- Modify: `src/preload.ts`
- Modify: `src/main/ipc.ts`
- Modify: `src/main/appServices.ts`
- Modify: `src/main/windows.ts`
- Modify: `src/renderer/App.tsx`
- Test: `tests/clipboardAnalysis.test.ts`

- [x] **Step 1: Write tests**

```ts
import { formatClipboardAnalysisQuestion, summarizeClipboardForMessage } from "../src/main/clipboard/clipboardAnalysis";

test("formats clipboard text into an analysis prompt", () => {
  expect(formatClipboardAnalysisQuestion("TypeError: x is not a function")).toContain("TypeError");
});

test("summarizes long clipboard content for chat", () => {
  expect(summarizeClipboardForMessage("a".repeat(500))).toHaveLength(163);
});
```

- [x] **Step 2: Run failing tests**

Run: `npm.cmd test -- tests\clipboardAnalysis.test.ts`

- [x] **Step 3: Implement clipboard IPC and shortcut**

Add `analyzeClipboard()` IPC, `onClipboardAnalysisShortcut()` renderer subscription, and register `Ctrl+Alt+V` to show the panel and send a shortcut event.

- [x] **Step 4: Run tests**

Run: `npm.cmd test -- tests\clipboardAnalysis.test.ts tests\agentApiSelection.test.ts`

### Task 3: Free Model Selection

**Files:**
- Create: `src/main/ai/openRouterModels.ts`
- Modify: `src/shared/ipc.ts`
- Modify: `src/preload.ts`
- Modify: `src/main/ipc.ts`
- Modify: `src/main/appServices.ts`
- Modify: `src/renderer/App.tsx`
- Test: `tests/openRouterModels.test.ts`

- [x] **Step 1: Write tests**

```ts
import { filterFreeOpenRouterModels } from "../src/main/ai/openRouterModels";

test("keeps only openrouter/free and :free models", () => {
  expect(filterFreeOpenRouterModels([{ id: "openrouter/free", name: "Free Router" }, { id: "google/gemini:free", name: "Gemini Free" }, { id: "openai/gpt-4o-mini", name: "Paid" }]).map((model) => model.id)).toEqual(["openrouter/free", "google/gemini:free"]);
});
```

- [x] **Step 2: Run failing tests**

Run: `npm.cmd test -- tests\openRouterModels.test.ts`

- [x] **Step 3: Implement models provider and settings dropdown**

Call `https://openrouter.ai/api/v1/models`, filter to `openrouter/free` and `:free`, sort by name, expose via IPC, and render a select with manual input fallback.

- [x] **Step 4: Run full verification**

Run: `npm.cmd run typecheck`, `npm.cmd test`, `npm.cmd run build`, `npm.cmd run dist`.
