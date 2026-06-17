import { Notification, app, clipboard, dialog, shell } from "electron";
import { join } from "node:path";
import { AgentOrchestrator } from "./agent/agentOrchestrator";
import { CostGuard } from "./ai/costGuard";
import { OpenRouterModelsProvider } from "./ai/openRouterModels";
import { AppLauncher } from "./commands/appLauncher";
import { CommandRouter } from "./commands/commandRouter";
import { CommandRunner } from "./commands/commandRunner";
import { FileFinder } from "./commands/fileFinder";
import { LlmCommandNormalizer } from "./commands/llmCommandNormalizer";
import { ReminderScheduler } from "./commands/reminderScheduler";
import { UrlLauncher } from "./commands/urlLauncher";
import { getImportFileDialogOptions } from "./fileDialog";
import { OpenRouterProvider } from "./ai/openRouterProvider";
import { formatClipboardAnalysisQuestion, summarizeClipboardForMessage } from "./clipboard/clipboardAnalysis";
import { ConversationStore } from "./conversations/conversationStore";
import { runDiagnostics } from "./diagnostics/diagnostics";
import { isGenericDocumentQuestion } from "./knowledge/documentQuestion";
import { DocumentImporter } from "./knowledge/documentImporter";
import { KnowledgeIndex } from "./knowledge/knowledgeIndex";
import { ensureVaultStructure } from "./knowledge/vault";
import { ScreenReader } from "./screen/screenReader";
import { TavilySearchProvider } from "./search/tavilySearchProvider";
import { SecretStore } from "./settings/secretStore";
import { SettingsStore } from "./settings/settingsStore";
import { WindowsSpeechTranscriber } from "./voice/windowsSpeechTranscriber";
import { getVaultOpenError } from "./vaultOpen";
import type { FreeModelOption } from "./ai/openRouterModels";
import type { ConversationDetail, ConversationSummary } from "./conversations/conversationStore";
import type { DiagnosticsReport } from "./diagnostics/diagnostics";
import type { AttachedDocument } from "./knowledge/knowledgeIndex";
import type { RunCommandInput, RunCommandResult } from "./commands/commandTypes";
import type { VoiceTranscriptionInput, VoiceTranscriptionResult } from "./voice/windowsSpeechTranscriber";
import type { AppSettings, AppState, AskInput, ClipboardAnalysisResult, SaveSettingsInput } from "../shared/ipc";

export class AppServices {
  private readonly settingsStore: SettingsStore;
  private readonly secretStore = new SecretStore();
  private readonly commandRouter = new CommandRouter();
  private index?: KnowledgeIndex;
  private conversationStore?: ConversationStore;
  private reminderScheduler?: ReminderScheduler;

  constructor() {
    const defaultSettings: AppSettings = {
      model: "openrouter/free",
      dailyRequestLimit: 1000,
      vaultRoot: join(app.getPath("documents"), "AI-Agent-Vault"),
      launchAtLogin: false
    };
    this.settingsStore = new SettingsStore(defaultSettings);
  }

  async initialize(): Promise<void> {
    const vaultRoot = this.settingsStore.getSettings().vaultRoot;
    await this.initializeIndex(vaultRoot);
    await this.initializeConversationStore(vaultRoot);
    await this.initializeReminderScheduler(vaultRoot);
  }

  async getState(): Promise<AppState> {
    const activeConversation = await this.requireConversationStore().ensureActiveConversation();
    return {
      settings: this.settingsStore.getSettings(),
      hasOpenRouterKey: this.secretStore.hasSecret("openRouterKey"),
      hasTavilyKey: this.secretStore.hasSecret("tavilyKey"),
      activeConversationId: activeConversation.id
    };
  }

  async saveSettings(input: SaveSettingsInput): Promise<AppState> {
    const settings = this.settingsStore.setSettings({
      model: input.model,
      dailyRequestLimit: input.dailyRequestLimit,
      vaultRoot: input.vaultRoot,
      launchAtLogin: input.launchAtLogin
    });

    if (input.openRouterKey !== undefined) {
      this.secretStore.setSecret("openRouterKey", input.openRouterKey);
    }
    if (input.tavilyKey !== undefined) {
      this.secretStore.setSecret("tavilyKey", input.tavilyKey);
    }

    app.setLoginItemSettings({
      openAtLogin: settings.launchAtLogin
    });
    await this.initializeIndex(settings.vaultRoot);
    await this.initializeConversationStore(settings.vaultRoot);
    await this.initializeReminderScheduler(settings.vaultRoot);
    return this.getState();
  }

  async runCommand(input: RunCommandInput): Promise<RunCommandResult> {
    return this.createCommandRunner().run(input);
  }

  async transcribeVoice(input: VoiceTranscriptionInput = {}): Promise<VoiceTranscriptionResult> {
    return new WindowsSpeechTranscriber().transcribe(input);
  }

  shouldHidePanelForCommand(text: string): boolean {
    const parsed = this.commandRouter.parse(text);
    return parsed.status === "ready" && (parsed.intent === "capture_screen_note" || parsed.intent === "explain_screen");
  }

  async ask(input: AskInput) {
    const settings = this.settingsStore.getSettings();
    const index = this.requireIndex();
    const conversationStore = this.requireConversationStore();
    const conversation = input.conversationId
      ? await conversationStore.resumeConversation(input.conversationId)
      : await conversationStore.ensureActiveConversation();
    await conversationStore.addMessage({
      conversationId: conversation.id,
      role: "user",
      content: input.question
    });
    const screen = input.includeScreen ? await this.captureScreen() : undefined;
    const costGuard = new CostGuard({ dailyRequestLimit: settings.dailyRequestLimit });
    const llm = new OpenRouterProvider({
      apiKey: this.secretStore.getSecret("openRouterKey"),
      costGuard
    });
    const tavilyKey = this.secretStore.getSecret("tavilyKey");
    const search = tavilyKey ? new TavilySearchProvider({ apiKey: tavilyKey }) : undefined;

    const orchestrator = new AgentOrchestrator({
      llm,
      search,
      defaultModel: settings.model,
      retrieveKnowledge: (question) => this.retrieveKnowledge(question, conversation.id)
    });

    const answer = await orchestrator.answer({
      question: input.question,
      useWebSearch: input.useWebSearch,
      screenText: screen?.text
    });
    answer.conversationId = conversation.id;
    await conversationStore.addMessage({
      conversationId: conversation.id,
      role: "assistant",
      content: answer.content,
      sources: answer.sources,
      contextItems: answer.contextItems,
      contextText: answer.contextText
    });
    await conversationStore.exportConversationMarkdown(conversation.id);
    return answer;
  }

  async listConversations(includeArchived = false): Promise<ConversationSummary[]> {
    return this.requireConversationStore().listConversations({ includeArchived });
  }

  async getConversation(id: string): Promise<ConversationDetail> {
    return this.requireConversationStore().getConversation(id);
  }

  async createConversation(title?: string): Promise<ConversationSummary> {
    const conversation = await this.requireConversationStore().createConversation(title);
    await this.requireConversationStore().exportConversationMarkdown(conversation.id);
    return conversation;
  }

  async pauseConversation(id: string): Promise<ConversationSummary> {
    const conversation = await this.requireConversationStore().pauseConversation(id);
    await this.requireConversationStore().exportConversationMarkdown(id);
    return conversation;
  }

  async resumeConversation(id: string): Promise<ConversationSummary> {
    return this.requireConversationStore().resumeConversation(id);
  }

  async archiveConversation(id: string): Promise<ConversationSummary> {
    const conversation = await this.requireConversationStore().archiveConversation(id);
    await this.requireConversationStore().exportConversationMarkdown(id);
    return conversation;
  }

  async getDiagnostics(): Promise<DiagnosticsReport> {
    const settings = this.settingsStore.getSettings();
    return runDiagnostics({
      settings,
      hasOpenRouterKey: this.secretStore.hasSecret("openRouterKey"),
      hasTavilyKey: this.secretStore.hasSecret("tavilyKey"),
      indexQuery: (text, limit) => this.requireIndex().query(text, limit)
    });
  }

  async listConversationDocuments(conversationId: string): Promise<AttachedDocument[]> {
    return this.requireIndex().listConversationDocuments(conversationId);
  }

  async importFiles(filePaths: string[], conversationId?: string) {
    const settings = this.settingsStore.getSettings();
    const importer = new DocumentImporter({
      vaultRoot: settings.vaultRoot,
      index: this.requireIndex()
    });
    const conversation = conversationId
      ? await this.requireConversationStore().resumeConversation(conversationId)
      : await this.requireConversationStore().ensureActiveConversation();

    const imported = [];
    for (const filePath of filePaths) {
      const document = await importer.import(filePath);
      await this.requireIndex().attachDocumentToConversation(conversation.id, document.id);
      imported.push(document);
    }
    return imported;
  }

  async selectFiles(): Promise<string[]> {
    const result = await dialog.showOpenDialog(getImportFileDialogOptions());
    return result.canceled ? [] : result.filePaths;
  }

  async captureScreen() {
    const settings = this.settingsStore.getSettings();
    const reader = new ScreenReader({
      vaultRoot: settings.vaultRoot,
      index: this.requireIndex()
    });
    return reader.capture();
  }

  async analyzeClipboard(): Promise<ClipboardAnalysisResult> {
    const clipboardText = clipboard.readText().trim();
    const question = formatClipboardAnalysisQuestion(clipboardText);
    const answer = await this.ask({
      question,
      useWebSearch: false,
      includeScreen: false
    });

    return {
      preview: summarizeClipboardForMessage(clipboardText),
      answer
    };
  }

  async listFreeModels(): Promise<FreeModelOption[]> {
    return new OpenRouterModelsProvider().listFreeModels();
  }

  async openVault(): Promise<void> {
    const vaultRoot = this.settingsStore.getSettings().vaultRoot;
    await ensureVaultStructure(vaultRoot);
    const error = getVaultOpenError(await shell.openPath(vaultRoot));
    if (error) {
      throw new Error(error);
    }
  }

  async openFileLocation(path: string): Promise<void> {
    shell.showItemInFolder(path);
  }

  async copyText(text: string): Promise<void> {
    clipboard.writeText(text);
  }

  async openAppCandidate(path: string): Promise<string> {
    return new AppLauncher({
      roots: getStartMenuRoots(),
      openPath: (candidatePath) => shell.openPath(candidatePath)
    }).openCandidate(path);
  }

  private async initializeIndex(vaultRoot: string): Promise<void> {
    await ensureVaultStructure(vaultRoot);
    await this.index?.close();
    this.index = new KnowledgeIndex(join(vaultRoot, ".agent", "index.sqlite"));
    await this.index.initialize();
  }

  private async initializeConversationStore(vaultRoot: string): Promise<void> {
    await this.conversationStore?.close();
    this.conversationStore = new ConversationStore({
      dbPath: join(vaultRoot, ".agent", "conversations.sqlite"),
      vaultRoot
    });
    await this.conversationStore.initialize();
  }

  private async initializeReminderScheduler(vaultRoot: string): Promise<void> {
    this.reminderScheduler = new ReminderScheduler({
      storePath: join(vaultRoot, ".agent", "reminders.json"),
      notify: (reminder) => {
        if (!Notification.isSupported()) {
          return;
        }
        new Notification({
          title: "Desktop AI Agent",
          body: reminder.label
        }).show();
      }
    });
    await this.reminderScheduler.listReminders();
  }

  private createCommandRunner(): CommandRunner {
    const settings = this.settingsStore.getSettings();
    const urlLauncher = new UrlLauncher({
      openExternal: async (url) => {
        await shell.openExternal(url);
      }
    });
    const appLauncher = new AppLauncher({
      roots: getStartMenuRoots(),
      openPath: (path) => shell.openPath(path),
      openExternal: (url) => shell.openExternal(url)
    });
    return new CommandRunner({
      router: this.commandRouter,
      openUrl: (target) => urlLauncher.open(target),
      openApp: (target) => appLauncher.open(target),
      findFiles: (query, options) =>
        new FileFinder({
          roots: getFileFinderRoots(options?.directoryHint),
          limit: 10
        }).find(query, { recentOnly: options?.recentOnly }),
      createReminder: (input) => this.requireReminderScheduler().createReminder(input),
      captureScreen: async () => {
        const screen = await this.captureScreen();
        return {
          notePath: screen.notePath,
          text: screen.text
        };
      },
      ...(this.secretStore.hasSecret("openRouterKey")
        ? {
            explainScreen: async (screen, transcript) => this.explainScreen(settings.model, screen.text, transcript),
            normalizeCommand: async (text) => this.normalizeCommand(settings.model, text)
          }
        : {})
    });
  }

  private async normalizeCommand(model: string, text: string) {
    const costGuard = new CostGuard({ dailyRequestLimit: this.settingsStore.getSettings().dailyRequestLimit });
    const normalizer = new LlmCommandNormalizer({
      model,
      llm: new OpenRouterProvider({
        apiKey: this.secretStore.getSecret("openRouterKey"),
        costGuard,
        timeoutMs: 15_000
      })
    });

    try {
      return await normalizer.normalize(text);
    } catch {
      return undefined;
    }
  }

  private async explainScreen(model: string, screenText: string, transcript: string): Promise<string> {
    const costGuard = new CostGuard({ dailyRequestLimit: this.settingsStore.getSettings().dailyRequestLimit });
    const llm = new OpenRouterProvider({
      apiKey: this.secretStore.getSecret("openRouterKey"),
      costGuard
    });

    try {
      const response = await llm.chat({
        model,
        messages: [
          {
            role: "system",
            content:
              "You are a read-only Windows daily assistant. Explain the current screen in Traditional Chinese. Be concise and do not claim to click, type, or control the computer."
          },
          {
            role: "user",
            content: [`User request: ${transcript}`, "", "Current screen context:", screenText || "No screen text was detected."].join(
              "\n"
            )
          }
        ]
      });
      return response.content;
    } catch (error) {
      return `已記錄目前畫面，但畫面解釋失敗：${(error as Error).message}`;
    }
  }

  private requireReminderScheduler(): ReminderScheduler {
    if (!this.reminderScheduler) {
      throw new Error("Reminder scheduler is not initialized.");
    }
    return this.reminderScheduler;
  }

  private requireIndex(): KnowledgeIndex {
    if (!this.index) {
      throw new Error("Knowledge index is not initialized.");
    }
    return this.index;
  }

  private async retrieveKnowledge(question: string, conversationId: string) {
    const index = this.requireIndex();
    const conversationMatches = await index.queryConversationDocuments(conversationId, question, 8);
    if (conversationMatches.length) {
      return conversationMatches;
    }

    if (isGenericDocumentQuestion(question)) {
      return index.conversationDocumentChunks(conversationId, 12);
    }

    return index.query(question, 5);
  }

  private requireConversationStore(): ConversationStore {
    if (!this.conversationStore) {
      throw new Error("Conversation store is not initialized.");
    }
    return this.conversationStore;
  }
}

function getFileFinderRoots(hint?: string): string[] {
  if (hint === "desktop" || hint === "documents" || hint === "downloads") {
    return uniqueExistingPathNames([app.getPath(hint)]);
  }
  const pathNames = ["desktop", "documents", "downloads"] as const;
  return uniqueExistingPathNames(pathNames.map((name) => app.getPath(name)));
}

function getStartMenuRoots(): string[] {
  return uniqueExistingPathNames(
    [
      join(app.getPath("appData"), "Microsoft", "Windows", "Start Menu", "Programs"),
      app.getPath("desktop"),
      process.env.APPDATA ? join(process.env.APPDATA, "Microsoft", "Windows", "Start Menu", "Programs") : "",
      process.env.ProgramData ? join(process.env.ProgramData, "Microsoft", "Windows", "Start Menu", "Programs") : ""
    ].filter(Boolean)
  );
}

function uniqueExistingPathNames(paths: string[]): string[] {
  return Array.from(new Set(paths.filter(Boolean)));
}
