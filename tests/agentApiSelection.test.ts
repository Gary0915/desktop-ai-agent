import type { DesktopAgentApi } from "../src/shared/ipc";
import { selectAgentApi } from "../src/renderer/agentApi";

function makeApi(label: string): DesktopAgentApi {
  return {
    getState: async () => {
      throw new Error(label);
    },
    saveSettings: async () => {
      throw new Error(label);
    },
    runCommand: async () => {
      throw new Error(label);
    },
    transcribeVoice: async () => {
      throw new Error(label);
    },
    ask: async () => {
      throw new Error(label);
    },
    listConversations: async () => {
      throw new Error(label);
    },
    getConversation: async () => {
      throw new Error(label);
    },
    createConversation: async () => {
      throw new Error(label);
    },
    pauseConversation: async () => {
      throw new Error(label);
    },
    resumeConversation: async () => {
      throw new Error(label);
    },
    archiveConversation: async () => {
      throw new Error(label);
    },
    getDiagnostics: async () => {
      throw new Error(label);
    },
    listConversationDocuments: async () => {
      throw new Error(label);
    },
    analyzeClipboard: async () => {
      throw new Error(label);
    },
    listFreeModels: async () => {
      throw new Error(label);
    },
    selectFiles: async () => {
      throw new Error(label);
    },
    importFiles: async () => {
      throw new Error(label);
    },
    getDroppedFilePath: () => {
      throw new Error(label);
    },
    captureScreen: async () => {
      throw new Error(label);
    },
    onClipboardAnalysisShortcut: () => {
      throw new Error(label);
    },
    onCommandShortcut: () => {
      throw new Error(label);
    },
    togglePanel: async () => {
      throw new Error(label);
    },
    hidePanel: async () => {
      throw new Error(label);
    },
    moveBubbleTo: async () => {
      throw new Error(label);
    },
    openVault: async () => {
      throw new Error(label);
    },
    openFileLocation: async () => {
      throw new Error(label);
    },
    copyText: async () => {
      throw new Error(label);
    },
    openAppCandidate: async () => {
      throw new Error(label);
    }
  };
}

describe("agent API selection", () => {
  test("uses the injected Electron preload API when it exists", () => {
    const injected = makeApi("injected");
    const preview = makeApi("preview");
    const missing = makeApi("missing");

    expect(selectAgentApi(injected, "file:", preview, missing)).toBe(injected);
  });

  test("does not silently use the preview API in packaged file mode", () => {
    const preview = makeApi("preview");
    const missing = makeApi("missing");

    expect(selectAgentApi(undefined, "file:", preview, missing)).toBe(missing);
  });

  test("keeps the preview API available for browser-only Vite development", () => {
    const preview = makeApi("preview");
    const missing = makeApi("missing");

    expect(selectAgentApi(undefined, "http:", preview, missing)).toBe(preview);
  });
});
