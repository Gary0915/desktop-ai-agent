import type { DesktopAgentApi } from "../shared/ipc";

const previewApi: DesktopAgentApi = {
  async getState() {
    return {
      settings: {
        model: "openrouter/free",
        dailyRequestLimit: 1000,
        vaultRoot: "C:\\Users\\USER\\Documents\\AI-Agent-Vault",
        launchAtLogin: false
      },
      hasOpenRouterKey: false,
      hasTavilyKey: false
    };
  },
  async saveSettings(input) {
    return {
      settings: {
        model: input.model,
        dailyRequestLimit: input.dailyRequestLimit,
        vaultRoot: input.vaultRoot,
        launchAtLogin: input.launchAtLogin
      },
      hasOpenRouterKey: Boolean(input.openRouterKey),
      hasTavilyKey: Boolean(input.tavilyKey)
    };
  },
  async runCommand(input) {
    return {
      status: "success",
      intent: input.text.toLowerCase().includes("youtube") ? "open_url" : "unknown",
      transcript: input.text,
      message: `Preview command: ${input.text}`
    };
  },
  async transcribeVoice() {
    return {
      engine: "windows-speech",
      text: "打開 YouTube",
      confidence: 0.9,
      language: "zh-TW"
    };
  },
  async ask(input) {
    return {
      content: `Preview response for: ${input.question}`,
      sources: input.useWebSearch
        ? [
            {
              title: "Tavily preview source",
              url: "https://docs.tavily.com",
              type: "web"
            }
          ]
        : []
    };
  },
  async listConversations() {
    return [
      {
        id: "preview-chat",
        title: "Preview chat",
        status: "active",
        createdAt: new Date(0).toISOString(),
        updatedAt: new Date(0).toISOString(),
        messageCount: 1
      }
    ];
  },
  async getConversation(id) {
    return {
      conversation: {
        id,
        title: "Preview chat",
        status: "active",
        createdAt: new Date(0).toISOString(),
        updatedAt: new Date(0).toISOString(),
        messageCount: 1
      },
      messages: [
        {
          id: "preview-message",
          conversationId: id,
          role: "system",
          content: "Preview conversation",
          createdAt: new Date(0).toISOString()
        }
      ]
    };
  },
  async createConversation(title = "New chat") {
    return {
      id: `preview-${Date.now()}`,
      title,
      status: "active",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      messageCount: 0
    };
  },
  async pauseConversation(id) {
    return {
      id,
      title: "Preview chat",
      status: "paused",
      createdAt: new Date(0).toISOString(),
      updatedAt: new Date().toISOString(),
      messageCount: 1
    };
  },
  async resumeConversation(id) {
    return {
      id,
      title: "Preview chat",
      status: "active",
      createdAt: new Date(0).toISOString(),
      updatedAt: new Date().toISOString(),
      messageCount: 1
    };
  },
  async archiveConversation(id) {
    return {
      id,
      title: "Preview chat",
      status: "archived",
      createdAt: new Date(0).toISOString(),
      updatedAt: new Date().toISOString(),
      messageCount: 1
    };
  },
  async getDiagnostics() {
    return {
      generatedAt: new Date().toISOString(),
      checks: [
        { id: "preview", label: "Preview", status: "pass", detail: "Preview diagnostics are available." }
      ]
    };
  },
  async listConversationDocuments(conversationId) {
    return [
      {
        documentId: "preview-doc",
        title: "Preview attachment",
        notePath: "preview-vault/Documents/preview.md",
        sourcePath: "preview.docx",
        sourceHash: "preview",
        mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        attachedAt: new Date(0).toISOString()
      }
    ].filter(() => Boolean(conversationId));
  },
  async analyzeClipboard() {
    return {
      preview: "Preview clipboard",
      answer: {
        content: "Preview clipboard analysis",
        sources: []
      }
    };
  },
  async listFreeModels() {
    return [
      { id: "openrouter/free", name: "OpenRouter Free Router" },
      { id: "google/gemini-flash:free", name: "Google Gemini Flash Free" }
    ];
  },
  async selectFiles() {
    return [];
  },
  async importFiles(filePaths) {
    return filePaths.map((filePath, index) => ({
      id: `preview-${index}`,
      title: filePath.split(/[\\/]/).pop() ?? "preview",
      notePath: `preview-vault/Documents/${index}.md`,
      attachmentPath: `preview-vault/Attachments/${index}`,
      sourcePath: filePath,
      sourceHash: "0".repeat(64),
      mimeType: "text/plain",
      chunkCount: 1
    }));
  },
  getDroppedFilePath(file) {
    return (file as File & { path?: string }).path ?? "";
  },
  async captureScreen() {
    return {
      notePath: "preview-vault/Screens/latest.md",
      imagePath: "preview-vault/Screens/latest.png",
      text: "Preview screen text"
    };
  },
  onClipboardAnalysisShortcut() {
    return () => {};
  },
  onCommandShortcut() {
    return () => {};
  },
  async togglePanel() {},
  async hidePanel() {},
  async moveBubbleTo() {},
  async openVault() {},
  async openFileLocation() {},
  async copyText() {},
  async openAppCandidate(path) {
    return `Preview opened ${path}`;
  }
};

const missingPreloadMessage =
  "Desktop Agent preload is not available. Close the old app, rebuild/reinstall, and open the packaged app again.";

const missingPreloadApi: DesktopAgentApi = {
  async getState() {
    throw new Error(missingPreloadMessage);
  },
  async saveSettings() {
    throw new Error(missingPreloadMessage);
  },
  async runCommand() {
    throw new Error(missingPreloadMessage);
  },
  async transcribeVoice() {
    throw new Error(missingPreloadMessage);
  },
  async ask() {
    throw new Error(missingPreloadMessage);
  },
  async listConversations() {
    throw new Error(missingPreloadMessage);
  },
  async getConversation() {
    throw new Error(missingPreloadMessage);
  },
  async createConversation() {
    throw new Error(missingPreloadMessage);
  },
  async pauseConversation() {
    throw new Error(missingPreloadMessage);
  },
  async resumeConversation() {
    throw new Error(missingPreloadMessage);
  },
  async archiveConversation() {
    throw new Error(missingPreloadMessage);
  },
  async getDiagnostics() {
    throw new Error(missingPreloadMessage);
  },
  async listConversationDocuments() {
    throw new Error(missingPreloadMessage);
  },
  async analyzeClipboard() {
    throw new Error(missingPreloadMessage);
  },
  async listFreeModels() {
    throw new Error(missingPreloadMessage);
  },
  async selectFiles() {
    throw new Error(missingPreloadMessage);
  },
  async importFiles() {
    throw new Error(missingPreloadMessage);
  },
  getDroppedFilePath() {
    throw new Error(missingPreloadMessage);
  },
  async captureScreen() {
    throw new Error(missingPreloadMessage);
  },
  onClipboardAnalysisShortcut() {
    throw new Error(missingPreloadMessage);
  },
  onCommandShortcut() {
    throw new Error(missingPreloadMessage);
  },
  async togglePanel() {
    throw new Error(missingPreloadMessage);
  },
  async hidePanel() {
    throw new Error(missingPreloadMessage);
  },
  async moveBubbleTo() {
    throw new Error(missingPreloadMessage);
  },
  async openVault() {
    throw new Error(missingPreloadMessage);
  },
  async openFileLocation() {
    throw new Error(missingPreloadMessage);
  },
  async copyText() {
    throw new Error(missingPreloadMessage);
  },
  async openAppCandidate() {
    throw new Error(missingPreloadMessage);
  }
};

export function selectAgentApi(
  injectedApi: DesktopAgentApi | undefined,
  protocol: string,
  browserPreviewApi: DesktopAgentApi = previewApi,
  packagedMissingPreloadApi: DesktopAgentApi = missingPreloadApi
): DesktopAgentApi {
  if (injectedApi) {
    return injectedApi;
  }

  return protocol === "file:" ? packagedMissingPreloadApi : browserPreviewApi;
}

export function getAgentApi(): DesktopAgentApi {
  return selectAgentApi(window.desktopAgent, window.location.protocol);
}
