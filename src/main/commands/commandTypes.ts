export type CommandIntent =
  | "open_url"
  | "open_app"
  | "find_file"
  | "set_timer"
  | "capture_screen_note"
  | "explain_screen"
  | "blocked"
  | "unknown";

export type ParsedCommand =
  | {
      status: "ready";
      intent: "open_url" | "open_app";
      transcript: string;
      target: string;
    }
  | {
      status: "ready";
      intent: "find_file";
      transcript: string;
      query: string;
      directoryHint?: string;
      recentOnly?: boolean;
    }
  | {
      status: "ready";
      intent: "set_timer";
      transcript: string;
      minutes: number;
      label: string;
    }
  | {
      status: "ready";
      intent: "capture_screen_note" | "explain_screen";
      transcript: string;
    }
  | {
      status: "blocked";
      intent: "blocked";
      transcript: string;
      message: string;
    }
  | {
      status: "unknown";
      intent: "unknown";
      transcript: string;
      message: string;
    };

export type CommandSource = "voice" | "typed" | "shortcut";

export interface RunCommandInput {
  text: string;
  source: CommandSource;
}

export interface CommandFileResult {
  name: string;
  path: string;
  directory: string;
  size: number;
  modifiedAt: string;
}

export interface ReminderRecord {
  id: string;
  label: string;
  dueAt: string;
  createdAt: string;
  status: "pending" | "fired" | "canceled";
}

export interface RunCommandResult {
  status: "success" | "needs_confirmation" | "blocked" | "unknown" | "error";
  intent: CommandIntent;
  transcript: string;
  message: string;
  results?: CommandFileResult[] | AppLaunchCandidate[];
  notePath?: string;
  reminder?: ReminderRecord;
  confirmationRequired?: boolean;
}

export interface AppLaunchCandidate {
  name: string;
  path: string;
  score: number;
}
