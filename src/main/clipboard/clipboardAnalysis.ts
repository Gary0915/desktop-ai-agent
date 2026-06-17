const CLIPBOARD_SUMMARY_LIMIT = 160;

export function formatClipboardAnalysisQuestion(text: string): string {
  const content = text.trim();
  if (!content) {
    throw new Error("Clipboard is empty.");
  }

  return [
    "請分析以下剪貼簿內容，判斷它可能是什麼錯誤、原因是什麼，並給出下一步處理建議。",
    "",
    "剪貼簿內容：",
    "```",
    content,
    "```"
  ].join("\n");
}

export function summarizeClipboardForMessage(text: string): string {
  const content = text.trim();
  if (content.length <= CLIPBOARD_SUMMARY_LIMIT) {
    return content;
  }

  return `${content.slice(0, CLIPBOARD_SUMMARY_LIMIT)}...`;
}
