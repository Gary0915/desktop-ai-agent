const CHINESE_DOCUMENT_TERMS = ["檔案", "文件", "文檔", "報告", "資料"];
const CHINESE_SUMMARY_TERMS = ["講什麼", "說什麼", "內容", "重點", "摘要", "總結", "在講", "在說"];
const ENGLISH_DOCUMENT_TERMS = ["file", "document", "report", "uploaded"];
const ENGLISH_SUMMARY_TERMS = ["about", "summarize", "summary", "explain", "contents", "highlights"];

export function isGenericDocumentQuestion(question: string): boolean {
  const normalized = question.trim().toLowerCase();
  if (!normalized) {
    return false;
  }

  const hasChineseDocument = CHINESE_DOCUMENT_TERMS.some((term) => normalized.includes(term));
  const hasChineseSummary = CHINESE_SUMMARY_TERMS.some((term) => normalized.includes(term));
  if (hasChineseDocument && hasChineseSummary) {
    return true;
  }

  const tokens = normalized.split(/[^\p{L}\p{N}_]+/u).filter(Boolean);
  const hasEnglishDocument = ENGLISH_DOCUMENT_TERMS.some((term) => tokens.includes(term));
  const hasEnglishSummary = ENGLISH_SUMMARY_TERMS.some((term) => tokens.includes(term));
  return hasEnglishDocument && hasEnglishSummary;
}
