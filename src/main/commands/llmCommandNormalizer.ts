import type { ChatMessage } from "../ai/costGuard";
import type { LLMProvider } from "../ai/openRouterProvider";
import type { ParsedCommand } from "./commandTypes";

const ALLOWED_INTENTS = new Set([
  "open_url",
  "open_app",
  "find_file",
  "set_timer",
  "capture_screen_note",
  "explain_screen"
]);

export interface LlmCommandNormalizerOptions {
  llm: LLMProvider;
  model: string;
}

export class LlmCommandNormalizer {
  constructor(private readonly options: LlmCommandNormalizerOptions) {}

  async normalize(text: string): Promise<ParsedCommand> {
    const response = await this.options.llm.chat({
      model: this.options.model,
      messages: buildMessages(text)
    });
    return parseLlmCommandJson(response.content, text);
  }
}

export function parseLlmCommandJson(content: string, transcript: string): ParsedCommand {
  const payload = parseJsonObject(content);
  const intent = typeof payload.intent === "string" ? payload.intent : "";

  if (!ALLOWED_INTENTS.has(intent)) {
    if (unsafeIntent(intent)) {
      return {
        status: "blocked",
        intent: "blocked",
        transcript,
        message: "這個動作可能修改或控制你的電腦，日常助手第一版不會執行。"
      };
    }

    return unknown(transcript);
  }

  if (intent === "open_url" || intent === "open_app") {
    const target = stringValue(payload.target);
    if (!target) {
      return unknown(transcript);
    }
    return {
      status: "ready",
      intent,
      transcript,
      target
    };
  }

  if (intent === "find_file") {
    const query = stringValue(payload.query);
    if (!query) {
      return unknown(transcript);
    }
    const directoryHint = directoryHintValue(payload.directoryHint);
    return {
      status: "ready",
      intent,
      transcript,
      query,
      ...(directoryHint ? { directoryHint } : {}),
      recentOnly: Boolean(payload.recentOnly)
    };
  }

  if (intent === "set_timer") {
    const minutes = Number(payload.minutes);
    if (!Number.isFinite(minutes) || minutes <= 0) {
      return unknown(transcript);
    }
    return {
      status: "ready",
      intent,
      transcript,
      minutes,
      label: stringValue(payload.label) || "提醒"
    };
  }

  if (intent === "capture_screen_note" || intent === "explain_screen") {
    return {
      status: "ready",
      intent,
      transcript
    };
  }

  return unknown(transcript);
}

function buildMessages(text: string): ChatMessage[] {
  return [
    {
      role: "system",
      content:
        "Convert one user command into JSON only. Allowed intents: open_url, open_app, find_file, set_timer, capture_screen_note, explain_screen, unknown. Never create delete/move/click/type/control actions. Output only a compact JSON object."
    },
    {
      role: "user",
      content: [
        `Command: ${text}`,
        "",
        "Schema examples:",
        '{"intent":"open_app","target":"vscode"}',
        '{"intent":"open_url","target":"youtube"}',
        '{"intent":"find_file","query":"report.pdf","directoryHint":"downloads","recentOnly":false}',
        '{"intent":"set_timer","minutes":30,"label":"喝水"}',
        '{"intent":"capture_screen_note"}'
      ].join("\n")
    }
  ];
}

function parseJsonObject(content: string): Record<string, unknown> {
  const cleaned = content.trim().replace(/^```(?:json)?/i, "").replace(/```$/i, "").trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start < 0 || end < start) {
    return {};
  }

  try {
    const parsed = JSON.parse(cleaned.slice(start, end + 1));
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function stringValue(value: unknown): string {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

function directoryHintValue(value: unknown): "desktop" | "documents" | "downloads" | undefined {
  if (value === "desktop" || value === "documents" || value === "downloads") {
    return value;
  }
  return undefined;
}

function unsafeIntent(intent: string): boolean {
  return /(delete|remove|move|click|type|password|shutdown|restart|control)/i.test(intent);
}

function unknown(transcript: string): ParsedCommand {
  return {
    status: "unknown",
    intent: "unknown",
    transcript,
    message: "我還不會處理這種指令。"
  };
}
