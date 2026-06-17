import { OpenRouterProvider } from "../src/main/ai/openRouterProvider";
import { CostGuard } from "../src/main/ai/costGuard";

describe("OpenRouterProvider", () => {
  test("does not call fetch when the cost guard rejects a request", async () => {
    let called = false;
    const provider = new OpenRouterProvider({
      apiKey: "sk-or-test",
      costGuard: new CostGuard({ dailyRequestLimit: 1000 }),
      fetchImpl: async () => {
        called = true;
        return new Response("{}");
      }
    });

    await expect(
      provider.chat({
        model: "openai/gpt-4o-mini",
        messages: [{ role: "user", content: "hello" }]
      })
    ).rejects.toThrow("Only openrouter/free");

    expect(called).toBe(false);
  });

  test("sends OpenRouter-compatible chat completion requests", async () => {
    const requests: Array<{ url: string; body: unknown; authorization?: string }> = [];
    const guard = new CostGuard({ dailyRequestLimit: 1000 });
    const provider = new OpenRouterProvider({
      apiKey: "sk-or-test",
      costGuard: guard,
      fetchImpl: async (url: string | URL | Request, init?: RequestInit) => {
        requests.push({
          url: String(url),
          body: JSON.parse(String(init?.body)),
          authorization: String((init?.headers as Record<string, string>).authorization)
        });

        return new Response(
          JSON.stringify({
            choices: [{ message: { content: "整理完成" } }]
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
    });

    const response = await provider.chat({
      model: "openrouter/free",
      messages: [{ role: "user", content: "請整理" }]
    });

    expect(response.content).toBe("整理完成");
    expect(requests[0]).toMatchObject({
      url: "https://openrouter.ai/api/v1/chat/completions",
      authorization: "Bearer sk-or-test"
    });
    expect(requests[0].body).toMatchObject({
      model: "openrouter/free",
      messages: [{ role: "user", content: "請整理" }]
    });
  });
});
