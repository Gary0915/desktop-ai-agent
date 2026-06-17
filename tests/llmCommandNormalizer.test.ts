import { LlmCommandNormalizer, parseLlmCommandJson } from "../src/main/commands/llmCommandNormalizer";

describe("LLM command normalizer", () => {
  test("parses safe structured JSON into a command", () => {
    expect(
      parseLlmCommandJson(
        JSON.stringify({
          intent: "find_file",
          query: "srep11928.pdf",
          directoryHint: "downloads"
        }),
        "幫我從下載資料夾裡面找 srep11928.pdf"
      )
    ).toMatchObject({
      status: "ready",
      intent: "find_file",
      query: "srep11928.pdf",
      directoryHint: "downloads"
    });
  });

  test("refuses unsafe normalized commands", () => {
    expect(parseLlmCommandJson(JSON.stringify({ intent: "delete_file", query: "Downloads" }), "刪除檔案")).toMatchObject({
      status: "blocked",
      intent: "blocked"
    });
  });

  test("asks the LLM for JSON-only normalization", async () => {
    const normalizer = new LlmCommandNormalizer({
      model: "openrouter/free",
      llm: {
        async chat(request) {
          expect(request.model).toBe("openrouter/free");
          expect(request.messages[0].content).toContain("JSON");
          return {
            model: request.model,
            content: JSON.stringify({ intent: "open_app", target: "vscode" })
          };
        }
      }
    });

    await expect(normalizer.normalize("幫我啟動 vscode")).resolves.toMatchObject({
      status: "ready",
      intent: "open_app",
      target: "vscode"
    });
  });
});
