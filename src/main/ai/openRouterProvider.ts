import type { CostGuard, OpenRouterRequest, ChatMessage } from "./costGuard";

export interface LLMResponse {
  content: string;
  model: string;
}

export interface LLMProvider {
  chat(request: OpenRouterRequest): Promise<LLMResponse>;
}

interface OpenRouterApiResponse {
  choices?: Array<{
    message?: {
      content?: string | Array<{ type?: string; text?: string }>;
    };
  }>;
  error?: {
    message?: string;
  };
}

export interface OpenRouterProviderOptions {
  apiKey: string;
  costGuard: CostGuard;
  endpoint?: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

export class OpenRouterProvider implements LLMProvider {
  private readonly apiKey: string;
  private readonly costGuard: CostGuard;
  private readonly endpoint: string;
  private readonly fetchImpl: typeof fetch;
  private readonly timeoutMs: number;

  constructor(options: OpenRouterProviderOptions) {
    this.apiKey = options.apiKey.trim();
    this.costGuard = options.costGuard;
    this.endpoint = options.endpoint ?? "https://openrouter.ai/api/v1/chat/completions";
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.timeoutMs = options.timeoutMs ?? 45_000;
  }

  async chat(request: OpenRouterRequest): Promise<LLMResponse> {
    if (!this.apiKey) {
      throw new Error("OpenRouter API key is not configured");
    }

    const validation = this.costGuard.validateRequest(request);
    if (!validation.allowed) {
      throw new Error(validation.reason ?? "OpenRouter request blocked by cost guard");
    }

    const response = await withTimeout(this.timeoutMs, (signal) =>
      this.fetchImpl(this.endpoint, {
        method: "POST",
        signal,
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${this.apiKey}`,
          "http-referer": "https://local.desktop-ai-agent",
          "x-title": "Desktop AI Agent"
        },
        body: JSON.stringify({
          model: request.model,
          messages: normalizeMessages(request.messages)
        })
      })
    );

    if (!response.ok) {
      const message = await response.text();
      throw new Error(`OpenRouter chat failed (${response.status}): ${message}`);
    }

    const payload = (await response.json()) as OpenRouterApiResponse;
    if (payload.error?.message) {
      throw new Error(`OpenRouter chat failed: ${payload.error.message}`);
    }

    const content = normalizeContent(payload.choices?.[0]?.message?.content);
    if (!content) {
      throw new Error("OpenRouter returned an empty response. Try again or choose another free model.");
    }

    this.costGuard.recordAllowedRequest();

    return {
      content,
      model: request.model
    };
  }
}

async function withTimeout<T>(timeoutMs: number, run: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await run(controller.signal);
  } catch (error) {
    if ((error as Error).name === "AbortError") {
      throw new Error(`OpenRouter request timed out after ${Math.round(timeoutMs / 1000)} seconds.`);
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

type OpenRouterContent = string | Array<{ type?: string; text?: string }> | undefined;

function normalizeContent(content: OpenRouterContent): string {
  if (typeof content === "string") {
    return content.trim();
  }

  if (Array.isArray(content)) {
    return content
      .map((part) => (typeof part.text === "string" ? part.text.trim() : ""))
      .filter(Boolean)
      .join("\n");
  }

  return "";
}

function normalizeMessages(messages: ChatMessage[]): ChatMessage[] {
  return messages.map((message) => ({
    role: message.role,
    content: message.content
  }));
}
