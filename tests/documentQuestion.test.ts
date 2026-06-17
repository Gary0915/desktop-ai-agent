import { isGenericDocumentQuestion } from "../src/main/knowledge/documentQuestion";

describe("isGenericDocumentQuestion", () => {
  test("detects generic Chinese questions about the uploaded file", () => {
    expect(isGenericDocumentQuestion("檔案在講什麼")).toBe(true);
    expect(isGenericDocumentQuestion("這份文件的重點是什麼")).toBe(true);
    expect(isGenericDocumentQuestion("幫我摘要剛剛上傳的報告")).toBe(true);
  });

  test("detects generic English questions about documents", () => {
    expect(isGenericDocumentQuestion("what is this file about?")).toBe(true);
    expect(isGenericDocumentQuestion("summarize the uploaded document")).toBe(true);
  });

  test("does not treat unrelated questions as document fallback requests", () => {
    expect(isGenericDocumentQuestion("今天是幾號")).toBe(false);
    expect(isGenericDocumentQuestion("OpenRouter 429 是什麼")).toBe(false);
  });
});
