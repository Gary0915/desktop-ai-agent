import { contextBridge, ipcRenderer, webUtils } from "electron";
import type { AskInput, DesktopAgentApi, SaveSettingsInput } from "./shared/ipc";
import type { RunCommandInput } from "./main/commands/commandTypes";
import type { VoiceTranscriptionInput } from "./main/voice/windowsSpeechTranscriber";
import { IPC_CHANNELS } from "./shared/ipc";

const api: DesktopAgentApi = {
  getState: () => ipcRenderer.invoke(IPC_CHANNELS.getState),
  saveSettings: (input: SaveSettingsInput) => ipcRenderer.invoke(IPC_CHANNELS.saveSettings, input),
  runCommand: (input: RunCommandInput) => ipcRenderer.invoke(IPC_CHANNELS.runCommand, input),
  transcribeVoice: (input?: VoiceTranscriptionInput) => ipcRenderer.invoke(IPC_CHANNELS.transcribeVoice, input),
  ask: (input: AskInput) => ipcRenderer.invoke(IPC_CHANNELS.ask, input),
  listConversations: (includeArchived?: boolean) => ipcRenderer.invoke(IPC_CHANNELS.listConversations, includeArchived),
  getConversation: (id: string) => ipcRenderer.invoke(IPC_CHANNELS.getConversation, id),
  createConversation: (title?: string) => ipcRenderer.invoke(IPC_CHANNELS.createConversation, title),
  pauseConversation: (id: string) => ipcRenderer.invoke(IPC_CHANNELS.pauseConversation, id),
  resumeConversation: (id: string) => ipcRenderer.invoke(IPC_CHANNELS.resumeConversation, id),
  archiveConversation: (id: string) => ipcRenderer.invoke(IPC_CHANNELS.archiveConversation, id),
  getDiagnostics: () => ipcRenderer.invoke(IPC_CHANNELS.getDiagnostics),
  listConversationDocuments: (conversationId: string) => ipcRenderer.invoke(IPC_CHANNELS.listConversationDocuments, conversationId),
  analyzeClipboard: () => ipcRenderer.invoke(IPC_CHANNELS.analyzeClipboard),
  listFreeModels: () => ipcRenderer.invoke(IPC_CHANNELS.listFreeModels),
  selectFiles: () => ipcRenderer.invoke(IPC_CHANNELS.selectFiles),
  importFiles: (filePaths: string[], conversationId?: string) => ipcRenderer.invoke(IPC_CHANNELS.importFiles, filePaths, conversationId),
  getDroppedFilePath: (file: File) => webUtils.getPathForFile(file),
  captureScreen: () => ipcRenderer.invoke(IPC_CHANNELS.captureScreen),
  onClipboardAnalysisShortcut: (callback: () => void) => {
    const listener = () => callback();
    ipcRenderer.on(IPC_CHANNELS.clipboardAnalysisShortcut, listener);
    return () => ipcRenderer.removeListener(IPC_CHANNELS.clipboardAnalysisShortcut, listener);
  },
  onCommandShortcut: (callback: () => void) => {
    const listener = () => callback();
    ipcRenderer.on(IPC_CHANNELS.commandShortcut, listener);
    return () => ipcRenderer.removeListener(IPC_CHANNELS.commandShortcut, listener);
  },
  togglePanel: () => ipcRenderer.invoke(IPC_CHANNELS.togglePanel),
  hidePanel: () => ipcRenderer.invoke(IPC_CHANNELS.hidePanel),
  moveBubbleTo: (x: number, y: number) => ipcRenderer.invoke(IPC_CHANNELS.moveBubbleTo, x, y),
  openVault: () => ipcRenderer.invoke(IPC_CHANNELS.openVault),
  openFileLocation: (path: string) => ipcRenderer.invoke(IPC_CHANNELS.openFileLocation, path),
  copyText: (text: string) => ipcRenderer.invoke(IPC_CHANNELS.copyText, text),
  openAppCandidate: (path: string) => ipcRenderer.invoke(IPC_CHANNELS.openAppCandidate, path)
};

contextBridge.exposeInMainWorld("desktopAgent", api);
