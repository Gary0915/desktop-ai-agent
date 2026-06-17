import { filterFreeOpenRouterModels, OpenRouterModelsProvider } from "../src/main/ai/openRouterModels";

describe("OpenRouter free models", () => {
  test("keeps only openrouter/free and model ids ending in :free", () => {
    const models = filterFreeOpenRouterModels([
      { id: "openai/gpt-4o-mini", name: "Paid" },
      { id: "google/gemini-flash:free", name: "Gemini Free" },
      { id: "openrouter/free", name: "Free Router" }
    ]);

    expect(models.map((model) => model.id)).toEqual(["openrouter/free", "google/gemini-flash:free"]);
  });

  test("fetches and filters models from OpenRouter", async () => {
    const provider = new OpenRouterModelsProvider({
      fetchImpl: async () =>
        new Response(
          JSON.stringify({
            data: [
              { id: "openrouter/free", name: "Free Router" },
              { id: "paid/model", name: "Paid Model" }
            ]
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        )
    });

    await expect(provider.listFreeModels()).resolves.toEqual([{ id: "openrouter/free", name: "Free Router" }]);
  });
});
