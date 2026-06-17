import type { ParsedCommand } from "./commandTypes";

const URL_TARGETS = new Set([
  "youtube",
  "yt",
  "google",
  "gmail",
  "chatgpt",
  "claude",
  "gemini",
  "github",
  "facebook",
  "x",
  "twitter"
]);

const BLOCKED_TERMS = [
  "刪除",
  "删除",
  "移動",
  "移动",
  "搬移",
  "清空",
  "格式化",
  "關機",
  "关机",
  "重開機",
  "重新開機",
  "重启",
  "點擊",
  "点击",
  "自動點",
  "自動輸入",
  "輸入我的密碼",
  "輸入密碼",
  "password",
  "delete",
  "remove",
  "move",
  "shutdown",
  "restart",
  "click",
  "type my password"
];

export class CommandRouter {
  parse(input: string): ParsedCommand {
    const transcript = input.trim();
    const normalized = normalize(transcript);

    if (!normalized) {
      return unknown(transcript);
    }

    if (BLOCKED_TERMS.some((term) => normalized.includes(normalize(term)))) {
      return {
        status: "blocked",
        intent: "blocked",
        transcript,
        message: "這個動作可能會修改或控制你的電腦。第一版只支援安全的只讀或開啟動作。"
      };
    }

    const timer = parseTimer(transcript);
    if (timer) {
      return {
        status: "ready",
        intent: "set_timer",
        transcript,
        ...timer
      };
    }

    if (isScreenExplain(normalized)) {
      return {
        status: "ready",
        intent: "explain_screen",
        transcript
      };
    }

    if (isScreenNote(normalized)) {
      return {
        status: "ready",
        intent: "capture_screen_note",
        transcript
      };
    }

    const fileQuery = parseFileQuery(transcript);
    if (fileQuery) {
      return {
        status: "ready",
        intent: "find_file",
        transcript,
        ...fileQuery
      };
    }

    const openTarget = parseOpenTarget(transcript);
    if (openTarget) {
      const target = normalizeTarget(openTarget);
      return {
        status: "ready",
        intent: isUrlTarget(target) ? "open_url" : "open_app",
        transcript,
        target
      };
    }

    return unknown(transcript);
  }
}

function parseTimer(transcript: string): { minutes: number; label: string } | undefined {
  const normalized = transcript.trim();
  const match =
    normalized.match(/(\d+)\s*(小時|小时|鐘頭|hour|hours|分鐘|分钟|分|minute|minutes)\s*(後|后|later)?\s*(提醒我|提醒|叫我)?\s*(.*)/i) ??
    normalized.match(/(?:提醒我|提醒|叫我)\s*(\d+)\s*(小時|小时|鐘頭|hour|hours|分鐘|分钟|分|minute|minutes)\s*(後|后|later)?\s*(.*)/i);

  if (!match) {
    return undefined;
  }

  const startsWithNumber = Number.isFinite(Number(match[1]));
  const number = Number(startsWithNumber ? match[1] : match[1]);
  const unit = startsWithNumber ? match[2] : match[2];
  const rawLabel = startsWithNumber ? match[5] ?? "" : match[4] ?? "";
  const minutes = /小時|小时|鐘頭|hour/i.test(unit) ? number * 60 : number;
  if (!Number.isFinite(minutes) || minutes <= 0) {
    return undefined;
  }

  return {
    minutes,
    label: cleanupLabel(rawLabel) || "提醒"
  };
}

function parseFileQuery(transcript: string): { query: string; directoryHint?: string; recentOnly?: boolean } | undefined {
  const normalized = normalize(transcript);
  if (!/(找|搜尋|搜索|find|search)/i.test(transcript)) {
    return undefined;
  }

  let query = transcript
    .replace(/^(幫我|請|麻煩|please)\s*/i, "")
    .replace(/(?:從|在)\s*(下載|download|downloads|桌面|desktop|文件|documents|document)\s*(資料夾|folder)?\s*(裡面|裏面|內|中)?/gi, "")
    .replace(/(找|搜尋|搜索|find|search)/gi, "")
    .replace(/(最近的?|最新的?|recent|latest)/gi, "")
    .replace(/(檔案|文件|資料|file|files)/gi, "")
    .trim();

  query = cleanupLabel(query).toLowerCase();

  if (!query && normalized.includes("pdf")) {
    query = "pdf";
  }

  if (!query) {
    return undefined;
  }

  const directoryHint = directoryHintFromText(normalized);
  return {
    query,
    ...(directoryHint ? { directoryHint } : {}),
    recentOnly: /(最近|最新|recent|latest)/i.test(transcript)
  };
}

function parseOpenTarget(transcript: string): string | undefined {
  const match = transcript.match(/^(?:幫我|請|麻煩|please)?\s*(?:打開|開啟|開|啟動|open|launch)\s*(.+)$/i);
  return match?.[1]?.trim();
}

function isScreenNote(normalized: string): boolean {
  return (
    /(畫面|螢幕|screen)/i.test(normalized) &&
    /(記下|記錄|紀錄|保存|存下|截圖|capture|note|save)/i.test(normalized)
  );
}

function isScreenExplain(normalized: string): boolean {
  return (
    /(錯誤|error|畫面|螢幕|screen|失敗|failed|failure)/i.test(normalized) &&
    /(什麼意思|為什麼|爲什麼|解釋|說明|看目前|看一下|explain|what does|why)/i.test(normalized)
  );
}

function isUrlTarget(target: string): boolean {
  return URL_TARGETS.has(target) || /^https?:\/\//i.test(target) || /\.[a-z]{2,}(\/|$)/i.test(target);
}

function directoryHintFromText(normalized: string): string | undefined {
  if (/下載|downloads?/.test(normalized)) {
    return "downloads";
  }
  if (/桌面|desktop/.test(normalized)) {
    return "desktop";
  }
  if (/文件|documents?/.test(normalized)) {
    return "documents";
  }
  return undefined;
}

function normalizeTarget(value: string): string {
  return normalize(value)
    .replace(/[。？！?!,，.]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function cleanupLabel(value: string): string {
  return value.replace(/[。？！?!,，.]+$/g, "").replace(/^我\s*/, "").trim();
}

function normalize(value: string): string {
  return value.trim().toLowerCase();
}

function unknown(transcript: string): ParsedCommand {
  return {
    status: "unknown",
    intent: "unknown",
    transcript,
    message: "我還不會處理這種指令。可以先試試：打開 YouTube、找 PDF、30 分鐘後提醒我、把現在畫面記下來。"
  };
}
