export interface TavilySearchResult {
  title: string;
  url: string;
  content: string;
  publishedDate?: string;
}

export interface TavilySearchResponse {
  query: string;
  results: TavilySearchResult[];
}

interface TavilyApiResult {
  title?: string;
  url?: string;
  content?: string;
  published_date?: string;
}

interface TavilyApiResponse {
  results?: TavilyApiResult[];
}

export interface TavilySearchProviderOptions {
  apiKey: string;
  endpoint?: string;
  fetchImpl?: typeof fetch;
}

export class TavilySearchProvider {
  private readonly apiKey: string;
  private readonly endpoint: string;
  private readonly fetchImpl: typeof fetch;

  constructor(options: TavilySearchProviderOptions) {
    this.apiKey = options.apiKey.trim();
    this.endpoint = options.endpoint ?? "https://api.tavily.com/search";
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  async search(query: string): Promise<TavilySearchResponse> {
    if (!this.apiKey) {
      throw new Error("Tavily API key is not configured");
    }

    const normalizedQuery = query.trim();
    if (!normalizedQuery) {
      return { query: "", results: [] };
    }

    const response = await this.fetchImpl(this.endpoint, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${this.apiKey}`
      },
      body: JSON.stringify({
        query: normalizedQuery,
        search_depth: "basic",
        auto_parameters: false,
        max_results: 5,
        include_answer: false,
        include_raw_content: false
      })
    });

    if (!response.ok) {
      const message = await response.text();
      throw new Error(`Tavily search failed (${response.status}): ${message}`);
    }

    const payload = (await response.json()) as TavilyApiResponse;
    return {
      query: normalizedQuery,
      results: (payload.results ?? []).map((result) => ({
        title: result.title ?? "Untitled result",
        url: result.url ?? "",
        content: result.content ?? "",
        publishedDate: result.published_date
      }))
    };
  }
}
