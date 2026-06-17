import { TavilySearchProvider } from "../src/main/search/tavilySearchProvider";

describe("TavilySearchProvider", () => {
  test("uses basic search parameters that avoid advanced paid features", async () => {
    const requests: Array<{ url: string; body: unknown }> = [];
    const fetchImpl = async (url: string | URL | Request, init?: RequestInit) => {
      requests.push({
        url: String(url),
        body: JSON.parse(String(init?.body))
      });

      return new Response(
        JSON.stringify({
          results: [
            {
              title: "OpenRouter limits",
              url: "https://openrouter.ai/docs/api-reference/limits",
              content: "Limits endpoint returns usage and rate limit data.",
              published_date: "2026-01-01"
            }
          ]
        }),
        { status: 200, headers: { "content-type": "application/json" } }
      );
    };

    const provider = new TavilySearchProvider({
      apiKey: "tvly-test",
      fetchImpl
    });

    const result = await provider.search("OpenRouter free model limits");

    expect(requests).toHaveLength(1);
    expect(requests[0].body).toMatchObject({
      query: "OpenRouter free model limits",
      search_depth: "basic",
      auto_parameters: false,
      max_results: 5,
      include_answer: false,
      include_raw_content: false
    });
    expect(result.results[0]).toMatchObject({
      title: "OpenRouter limits",
      url: "https://openrouter.ai/docs/api-reference/limits"
    });
  });

  test("reports missing API key as disabled search", async () => {
    const provider = new TavilySearchProvider({ apiKey: "" });

    await expect(provider.search("anything")).rejects.toThrow("Tavily API key is not configured");
  });
});
