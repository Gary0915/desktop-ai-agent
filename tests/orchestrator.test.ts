import type { LLMProvider } from "../src/main/ai/openRouterProvider";
import type { SearchProvider } from "../src/main/search/searchProvider";
import { AgentOrchestrator } from "../src/main/agent/agentOrchestrator";

describe("AgentOrchestrator", () => {
  test("combines knowledge, Tavily results, and screen context before calling the LLM", async () => {
    const calls: string[] = [];
    const llm: LLMProvider = {
      async chat(request) {
        calls.push(request.messages.map((message) => message.content).join("\n"));
        return { content: "Use Tavily basic search and cite sources.", model: request.model };
      }
    };
    const search: SearchProvider = {
      async search() {
        return {
          query: "OpenRouter",
          results: [
            {
              title: "OpenRouter limits",
              url: "https://openrouter.ai/docs/api-reference/limits",
              content: "Limits endpoint explains usage.",
              publishedDate: "2026-01-01"
            }
          ]
        };
      }
    };

    const orchestrator = new AgentOrchestrator({
      llm,
      search,
      defaultModel: "openrouter/free",
      retrieveKnowledge: async () => [
        {
          documentId: "doc-1",
          title: "Cost Guard",
          text: "The agent must block OpenRouter web search.",
          notePath: "vault/Documents/cost.md",
          sourcePath: "C:/docs/cost.md",
          chunkIndex: 0
        }
      ]
    });

    const answer = await orchestrator.answer({
      question: "What should the agent use for web search?",
      useWebSearch: true,
      screenText: "OCR text: OpenRouter web plugin is visible"
    });

    expect(answer.content).toBe("Use Tavily basic search and cite sources.");
    expect(answer.sources).toEqual([
      { title: "Cost Guard", url: "C:/docs/cost.md", type: "document" },
      {
        title: "OpenRouter limits",
        url: "https://openrouter.ai/docs/api-reference/limits",
        type: "web"
      },
      { title: "Current screen capture", url: "screen://latest", type: "screen" }
    ]);
    expect(answer.contextItems?.map((item) => item.type)).toEqual(["document", "web", "screen"]);
    expect(answer.contextText).toContain("[D1] Cost Guard");
    expect(answer.contextText).toContain("[W1] OpenRouter limits");
    expect(answer.contextText).toContain("[S1] Current screen");
    expect(calls[0]).toContain("The agent must block OpenRouter web search.");
    expect(calls[0]).toContain("Limits endpoint explains usage.");
    expect(calls[0]).toContain("OCR text: OpenRouter web plugin is visible");
  });
});
