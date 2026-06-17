import { CostGuard } from "../src/main/ai/costGuard";
import { OpenRouterProvider } from "../src/main/ai/openRouterProvider";

describe("OpenRouterProvider failures", () => {
  test("reports empty assistant responses instead of looking stuck", async () => {
    const provider = new OpenRouterProvider({
      apiKey: "sk-or-test",
      costGuard: new CostGuard({ dailyRequestLimit: 1000 }),
      fetchImpl: async () =>
        new Response(JSON.stringify({ choices: [{ message: { content: "" } }] }), {
          status: 200,
          headers: { "content-type": "application/json" }
        })
    });

    await expect(
      provider.chat({
        model: "openrouter/free",
        messages: [{ role: "user", content: "hello" }]
      })
    ).rejects.toThrow("empty response");
  });

  test("accepts OpenRouter content arrays by joining text parts", async () => {
    const provider = new OpenRouterProvider({
      apiKey: "sk-or-test",
      costGuard: new CostGuard({ dailyRequestLimit: 1000 }),
      fetchImpl: async () =>
        new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: [
                    { type: "text", text: "第一段" },
                    { type: "text", text: "第二段" }
                  ]
                }
              }
            ]
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        )
    });

    const response = await provider.chat({
      model: "openrouter/free",
      messages: [{ role: "user", content: "hello" }]
    });

    expect(response.content).toBe("第一段\n第二段");
  });
});
