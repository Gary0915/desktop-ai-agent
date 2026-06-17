export interface OpenRouterModel {
  id: string;
  name?: string;
  description?: string;
  context_length?: number;
  architecture?: {
    modality?: string;
  };
  pricing?: {
    prompt?: string;
    completion?: string;
  };
}

export interface FreeModelOption {
  id: string;
  name: string;
  description?: string;
  contextLength?: number;
}

interface OpenRouterModelsResponse {
  data?: OpenRouterModel[];
}

export interface OpenRouterModelsProviderOptions {
  endpoint?: string;
  fetchImpl?: typeof fetch;
}

export class OpenRouterModelsProvider {
  private readonly endpoint: string;
  private readonly fetchImpl: typeof fetch;

  constructor(options: OpenRouterModelsProviderOptions = {}) {
    this.endpoint = options.endpoint ?? "https://openrouter.ai/api/v1/models";
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  async listFreeModels(): Promise<FreeModelOption[]> {
    const response = await this.fetchImpl(this.endpoint, {
      method: "GET",
      headers: {
        accept: "application/json"
      }
    });

    if (!response.ok) {
      throw new Error(`OpenRouter models request failed (${response.status}): ${await response.text()}`);
    }

    const payload = (await response.json()) as OpenRouterModelsResponse;
    return filterFreeOpenRouterModels(payload.data ?? []);
  }
}

export function filterFreeOpenRouterModels(models: OpenRouterModel[]): FreeModelOption[] {
  return models
    .filter((model) => model.id === "openrouter/free" || model.id.endsWith(":free"))
    .map((model) => ({
      id: model.id,
      name: model.name || model.id,
      description: model.description,
      contextLength: model.context_length
    }))
    .sort((a, b) => {
      if (a.id === "openrouter/free") {
        return -1;
      }
      if (b.id === "openrouter/free") {
        return 1;
      }
      return a.name.localeCompare(b.name);
    });
}
