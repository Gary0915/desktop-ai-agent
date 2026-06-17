import { CommandRouter } from "./commandRouter";
import type {
  AppLaunchCandidate,
  CommandFileResult,
  ParsedCommand,
  ReminderRecord,
  RunCommandInput,
  RunCommandResult
} from "./commandTypes";

export interface AppLaunchResult {
  message: string;
  candidates?: AppLaunchCandidate[];
  confirmationRequired?: boolean;
  notFound?: boolean;
}

export interface ScreenCommandResult {
  notePath: string;
  text: string;
}

export interface CommandRunnerOptions {
  router?: CommandRouter;
  openUrl(target: string): Promise<string>;
  openApp(target: string): Promise<AppLaunchResult>;
  findFiles(query: string, options?: { directoryHint?: string; recentOnly?: boolean }): Promise<CommandFileResult[]>;
  createReminder(input: { minutes: number; label: string }): Promise<ReminderRecord>;
  captureScreen(): Promise<ScreenCommandResult>;
  explainScreen?(screen: ScreenCommandResult, transcript: string): Promise<string>;
  normalizeCommand?(text: string): Promise<ParsedCommand | undefined>;
}

export class CommandRunner {
  private readonly router: CommandRouter;

  constructor(private readonly options: CommandRunnerOptions) {
    this.router = options.router ?? new CommandRouter();
  }

  async run(input: RunCommandInput): Promise<RunCommandResult> {
    let parsed = this.router.parse(input.text);
    if (parsed.status === "unknown" && this.options.normalizeCommand) {
      parsed = (await this.options.normalizeCommand(input.text)) ?? parsed;
    }

    if (parsed.status === "blocked") {
      return {
        status: "blocked",
        intent: "blocked",
        transcript: parsed.transcript,
        message: parsed.message
      };
    }

    if (parsed.status === "unknown") {
      return {
        status: "unknown",
        intent: "unknown",
        transcript: parsed.transcript,
        message: parsed.message
      };
    }

    if (parsed.intent === "open_url") {
      return {
        status: "success",
        intent: parsed.intent,
        transcript: parsed.transcript,
        message: await this.options.openUrl(parsed.target)
      };
    }

    if (parsed.intent === "open_app") {
      const result = await this.options.openApp(parsed.target);
      return {
        status: result.notFound ? "unknown" : result.confirmationRequired ? "needs_confirmation" : "success",
        intent: parsed.intent,
        transcript: parsed.transcript,
        message: result.message,
        results: result.candidates,
        confirmationRequired: result.confirmationRequired
      };
    }

    if (parsed.intent === "find_file") {
      const results = await this.options.findFiles(parsed.query, {
        directoryHint: parsed.directoryHint,
        recentOnly: parsed.recentOnly
      });
      return {
        status: "success",
        intent: parsed.intent,
        transcript: parsed.transcript,
        message: results.length ? `找到 ${results.length} 個檔案。` : "找不到符合的檔案。",
        results
      };
    }

    if (parsed.intent === "set_timer") {
      const reminder = await this.options.createReminder({ minutes: parsed.minutes, label: parsed.label });
      return {
        status: "success",
        intent: parsed.intent,
        transcript: parsed.transcript,
        message: `已設定提醒：${reminder.label}，${formatDueAt(reminder.dueAt)} 提醒你。`,
        reminder
      };
    }

    const screen = await this.options.captureScreen();
    if (parsed.intent === "explain_screen") {
      const explanation = this.options.explainScreen
        ? await this.options.explainScreen(screen, parsed.transcript)
        : "已保存畫面截圖，但需要設定 OpenRouter key 才能解釋畫面。";
      return {
        status: "success",
        intent: parsed.intent,
        transcript: parsed.transcript,
        message: explanation,
        notePath: screen.notePath
      };
    }

    return {
      status: "success",
      intent: parsed.intent,
      transcript: parsed.transcript,
      message: "已記錄目前畫面。",
      notePath: screen.notePath
    };
  }
}

function formatDueAt(value: string): string {
  return new Date(value).toLocaleString("zh-TW", {
    hour: "2-digit",
    minute: "2-digit"
  });
}
