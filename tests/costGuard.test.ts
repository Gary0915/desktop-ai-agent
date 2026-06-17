import { CostGuard } from "../src/main/ai/costGuard";

describe("CostGuard", () => {
  test("allows OpenRouter free model requests without web tools", () => {
    const guard = new CostGuard({ dailyRequestLimit: 1000 });

    const result = guard.validateRequest({
      model: "openrouter/free",
      messages: [{ role: "user", content: "整理這段文字" }]
    });

    expect(result.allowed).toBe(true);
  });

  test("allows model ids ending in :free", () => {
    const guard = new CostGuard({ dailyRequestLimit: 1000 });

    const result = guard.validateRequest({
      model: "meta-llama/llama-3.3-70b-instruct:free",
      messages: [{ role: "user", content: "hello" }]
    });

    expect(result.allowed).toBe(true);
  });

  test("rejects online models because they can trigger paid OpenRouter search", () => {
    const guard = new CostGuard({ dailyRequestLimit: 1000 });

    const result = guard.validateRequest({
      model: "openai/gpt-4o-mini:online",
      messages: [{ role: "user", content: "search the web" }]
    });

    expect(result.allowed).toBe(false);
    expect(result.reason).toContain(":online");
  });

  test("rejects OpenRouter web search server tool", () => {
    const guard = new CostGuard({ dailyRequestLimit: 1000 });

    const result = guard.validateRequest({
      model: "openrouter/free",
      messages: [{ role: "user", content: "search" }],
      tools: [{ type: "function", function: { name: "openrouter:web_search" } }]
    });

    expect(result.allowed).toBe(false);
    expect(result.reason).toContain("openrouter:web_search");
  });

  test("rejects plugin web search payloads", () => {
    const guard = new CostGuard({ dailyRequestLimit: 1000 });

    const result = guard.validateRequest({
      model: "openrouter/free",
      messages: [{ role: "user", content: "search" }],
      plugins: [{ id: "web" }]
    });

    expect(result.allowed).toBe(false);
    expect(result.reason).toContain("plugins");
  });

  test("enforces a local daily request limit", () => {
    const guard = new CostGuard({ dailyRequestLimit: 1 });
    guard.recordAllowedRequest(new Date("2026-06-09T03:00:00Z"));

    const result = guard.validateRequest({
      model: "openrouter/free",
      messages: [{ role: "user", content: "hello" }],
      now: new Date("2026-06-09T04:00:00Z")
    });

    expect(result.allowed).toBe(false);
    expect(result.reason).toContain("daily");
  });
});
