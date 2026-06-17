import { formatClipboardAnalysisQuestion, summarizeClipboardForMessage } from "../src/main/clipboard/clipboardAnalysis";

describe("clipboard analysis helpers", () => {
  test("formats clipboard text into an analysis prompt", () => {
    const prompt = formatClipboardAnalysisQuestion("TypeError: recognize is not a function");

    expect(prompt).toContain("TypeError: recognize is not a function");
    expect(prompt).toContain("分析");
  });

  test("summarizes long clipboard content for chat messages", () => {
    const summary = summarizeClipboardForMessage("a".repeat(500));

    expect(summary).toHaveLength(163);
    expect(summary.endsWith("...")).toBe(true);
  });
});
