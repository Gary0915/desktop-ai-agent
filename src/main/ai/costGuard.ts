export type ChatRole = "system" | "user" | "assistant" | "tool";

export interface ChatMessage {
  role: ChatRole;
  content: string;
}

export interface OpenRouterTool {
  type?: string;
  function?: {
    name?: string;
  };
  [key: string]: unknown;
}

export interface OpenRouterPlugin {
  id?: string;
  [key: string]: unknown;
}

export interface OpenRouterRequest {
  model: string;
  messages: ChatMessage[];
  tools?: OpenRouterTool[];
  plugins?: OpenRouterPlugin[];
  now?: Date;
}

export interface CostGuardOptions {
  dailyRequestLimit: number;
}

export interface ValidationResult {
  allowed: boolean;
  reason?: string;
}

export class CostGuard {
  private readonly dailyRequestLimit: number;
  private readonly allowedRequestTimes: Date[] = [];

  constructor(options: CostGuardOptions) {
    this.dailyRequestLimit = options.dailyRequestLimit;
  }

  validateRequest(request: OpenRouterRequest): ValidationResult {
    if (request.model.includes(":online")) {
      return {
        allowed: false,
        reason: "OpenRouter :online models are blocked because they can trigger paid web search."
      };
    }

    if (!this.isFreeModel(request.model)) {
      return {
        allowed: false,
        reason: `Only openrouter/free or models ending in :free are allowed. Received: ${request.model}`
      };
    }

    const webToolName = this.findOpenRouterWebSearchTool(request.tools);
    if (webToolName) {
      return {
        allowed: false,
        reason: `OpenRouter web search tool ${webToolName} is blocked. Use Tavily free search instead.`
      };
    }

    if (request.plugins?.length) {
      return {
        allowed: false,
        reason: "OpenRouter plugins are blocked because plugins can add paid behavior."
      };
    }

    if (this.requestsToday(request.now ?? new Date()) >= this.dailyRequestLimit) {
      return {
        allowed: false,
        reason: `Local daily request limit reached (${this.dailyRequestLimit}).`
      };
    }

    return { allowed: true };
  }

  recordAllowedRequest(now = new Date()): void {
    this.allowedRequestTimes.push(now);
  }

  private isFreeModel(model: string): boolean {
    return model === "openrouter/free" || model.endsWith(":free");
  }

  private findOpenRouterWebSearchTool(tools?: OpenRouterTool[]): string | undefined {
    if (!tools?.length) {
      return undefined;
    }

    for (const tool of tools) {
      const serializedTool = JSON.stringify(tool);
      const functionName = tool.function?.name;
      if (functionName === "openrouter:web_search" || serializedTool.includes("openrouter:web_search")) {
        return functionName ?? "openrouter:web_search";
      }
    }

    return undefined;
  }

  private requestsToday(now: Date): number {
    return this.allowedRequestTimes.filter((requestTime) => isSameLocalDate(requestTime, now)).length;
  }
}

function isSameLocalDate(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}
