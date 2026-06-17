import { ipcMain } from "electron";
import type { AppServices } from "./appServices";
import { IPC_CHANNELS } from "../shared/ipc";
import type { AskInput, SaveSettingsInput } from "../shared/ipc";
import type { RunCommandInput } from "./commands/commandTypes";

export interface WindowControls {
  showPanel(): void;
  togglePanel(): void;
  hidePanel(): void;
  moveBubbleTo(x: number, y: number): void;
}

export function registerIpcHandlers(services: AppServices, windowControls: WindowControls): void {
  ipcMain.handle(IPC_CHANNELS.getState, () => services.getState());
  ipcMain.handle(IPC_CHANNELS.saveSettings, (_event, input: SaveSettingsInput) => services.saveSettings(input));
  ipcMain.handle(IPC_CHANNELS.transcribeVoice, (_event, input) => services.transcribeVoice(input));
  ipcMain.handle(IPC_CHANNELS.runCommand, async (_event, input: RunCommandInput) => {
    if (!services.shouldHidePanelForCommand(input.text)) {
      return services.runCommand(input);
    }

    windowControls.hidePanel();
    await waitForOverlayToHide();
    try {
      return await services.runCommand(input);
    } finally {
      windowControls.showPanel();
    }
  });
  ipcMain.handle(IPC_CHANNELS.ask, async (_event, input: AskInput) => {
    if (!input.includeScreen) {
      return services.ask(input);
    }

    windowControls.hidePanel();
    await waitForOverlayToHide();
    try {
      return await services.ask(input);
    } finally {
      windowControls.showPanel();
    }
  });
  ipcMain.handle(IPC_CHANNELS.listConversations, (_event, includeArchived?: boolean) =>
    services.listConversations(includeArchived)
  );
  ipcMain.handle(IPC_CHANNELS.getConversation, (_event, id: string) => services.getConversation(id));
  ipcMain.handle(IPC_CHANNELS.createConversation, (_event, title?: string) => services.createConversation(title));
  ipcMain.handle(IPC_CHANNELS.pauseConversation, (_event, id: string) => services.pauseConversation(id));
  ipcMain.handle(IPC_CHANNELS.resumeConversation, (_event, id: string) => services.resumeConversation(id));
  ipcMain.handle(IPC_CHANNELS.archiveConversation, (_event, id: string) => services.archiveConversation(id));
  ipcMain.handle(IPC_CHANNELS.getDiagnostics, () => services.getDiagnostics());
  ipcMain.handle(IPC_CHANNELS.listConversationDocuments, (_event, conversationId: string) =>
    services.listConversationDocuments(conversationId)
  );
  ipcMain.handle(IPC_CHANNELS.analyzeClipboard, () => services.analyzeClipboard());
  ipcMain.handle(IPC_CHANNELS.listFreeModels, () => services.listFreeModels());
  ipcMain.handle(IPC_CHANNELS.selectFiles, () => services.selectFiles());
  ipcMain.handle(IPC_CHANNELS.importFiles, (_event, filePaths: string[], conversationId?: string) =>
    services.importFiles(filePaths, conversationId)
  );
  ipcMain.handle(IPC_CHANNELS.captureScreen, () => services.captureScreen());
  ipcMain.handle(IPC_CHANNELS.openVault, () => services.openVault());
  ipcMain.handle(IPC_CHANNELS.openFileLocation, (_event, path: string) => services.openFileLocation(path));
  ipcMain.handle(IPC_CHANNELS.copyText, (_event, text: string) => services.copyText(text));
  ipcMain.handle(IPC_CHANNELS.openAppCandidate, (_event, path: string) => services.openAppCandidate(path));
  ipcMain.handle(IPC_CHANNELS.togglePanel, () => {
    windowControls.togglePanel();
  });
  ipcMain.handle(IPC_CHANNELS.hidePanel, () => {
    windowControls.hidePanel();
  });
  ipcMain.handle(IPC_CHANNELS.moveBubbleTo, (_event, x: number, y: number) => {
    windowControls.moveBubbleTo(x, y);
  });
}

function waitForOverlayToHide(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 220));
}
