import type { AgentAnswer } from "../main/agent/agentOrchestrator";
import type { FreeModelOption } from "../main/ai/openRouterModels";
import type { ConversationDetail, ConversationSummary } from "../main/conversations/conversationStore";
import type { DiagnosticsReport } from "../main/diagnostics/diagnostics";
import type { AttachedDocument } from "../main/knowledge/knowledgeIndex";
import type { ImportedDocument } from "../main/knowledge/documentImporter";
import type { RunCommandInput, RunCommandResult } from "../main/commands/commandTypes";
import type { VoiceTranscriptionInput, VoiceTranscriptionResult } from "../main/voice/windowsSpeechTranscriber";

export interface AppSettings {
  model: string;
  dailyRequestLimit: number;
  vaultRoot: string;
  launchAtLogin: boolean;
}

export interface AppState {
  settings: AppSettings;
  hasOpenRouterKey: boolean;
  hasTavilyKey: boolean;
  activeConversationId?: string;
}

export interface SaveSettingsInput {
  openRouterKey?: string;
  tavilyKey?: string;
  model: string;
  dailyRequestLimit: number;
  vaultRoot: string;
  launchAtLogin: boolean;
}

export interface AskInput {
  question: string;
  useWebSearch: boolean;
  includeScreen: boolean;
  conversationId?: string;
}

export interface ScreenCaptureResult {
  notePath: string;
  imagePath: string;
  text: string;
  layers?: {
    screenshotPath: string;
    ocrText: string;
    uiAutomationText: string;
    uiAutomationError?: string;
  };
}

export interface ClipboardAnalysisResult {
  preview: string;
  answer: AgentAnswer;
}

export interface DesktopAgentApi {
  getState(): Promise<AppState>;
  saveSettings(input: SaveSettingsInput): Promise<AppState>;
  runCommand(input: RunCommandInput): Promise<RunCommandResult>;
  transcribeVoice(input?: VoiceTranscriptionInput): Promise<VoiceTranscriptionResult>;
  ask(input: AskInput): Promise<AgentAnswer>;
  listConversations(includeArchived?: boolean): Promise<ConversationSummary[]>;
  getConversation(id: string): Promise<ConversationDetail>;
  createConversation(title?: string): Promise<ConversationSummary>;
  pauseConversation(id: string): Promise<ConversationSummary>;
  resumeConversation(id: string): Promise<ConversationSummary>;
  archiveConversation(id: string): Promise<ConversationSummary>;
  getDiagnostics(): Promise<DiagnosticsReport>;
  listConversationDocuments(conversationId: string): Promise<AttachedDocument[]>;
  analyzeClipboard(): Promise<ClipboardAnalysisResult>;
  listFreeModels(): Promise<FreeModelOption[]>;
  selectFiles(): Promise<string[]>;
  importFiles(filePaths: string[], conversationId?: string): Promise<ImportedDocument[]>;
  getDroppedFilePath(file: File): string;
  captureScreen(): Promise<ScreenCaptureResult>;
  onClipboardAnalysisShortcut(callback: () => void): () => void;
  onCommandShortcut(callback: () => void): () => void;
  togglePanel(): Promise<void>;
  hidePanel(): Promise<void>;
  moveBubbleTo(x: number, y: number): Promise<void>;
  openVault(): Promise<void>;
  openFileLocation(path: string): Promise<void>;
  copyText(text: string): Promise<void>;
  openAppCandidate(path: string): Promise<string>;
}

export const IPC_CHANNELS = {
  getState: "agent:get-state",
  saveSettings: "agent:save-settings",
  runCommand: "agent:run-command",
  transcribeVoice: "agent:transcribe-voice",
  ask: "agent:ask",
  listConversations: "agent:list-conversations",
  getConversation: "agent:get-conversation",
  createConversation: "agent:create-conversation",
  pauseConversation: "agent:pause-conversation",
  resumeConversation: "agent:resume-conversation",
  archiveConversation: "agent:archive-conversation",
  getDiagnostics: "agent:get-diagnostics",
  listConversationDocuments: "agent:list-conversation-documents",
  analyzeClipboard: "agent:analyze-clipboard",
  listFreeModels: "agent:list-free-models",
  selectFiles: "agent:select-files",
  importFiles: "agent:import-files",
  captureScreen: "agent:capture-screen",
  clipboardAnalysisShortcut: "agent:clipboard-analysis-shortcut",
  commandShortcut: "agent:command-shortcut",
  togglePanel: "agent:toggle-panel",
  hidePanel: "agent:hide-panel",
  moveBubbleTo: "agent:move-bubble-to",
  openVault: "agent:open-vault",
  openFileLocation: "agent:open-file-location",
  copyText: "agent:copy-text",
  openAppCandidate: "agent:open-app-candidate"
} as const;
