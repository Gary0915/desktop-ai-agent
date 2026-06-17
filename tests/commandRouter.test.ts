import { CommandRouter } from "../src/main/commands/commandRouter";

describe("daily command router", () => {
  const router = new CommandRouter();

  test("parses common daily commands in Traditional Chinese and English", () => {
    expect(router.parse("打開 YouTube")).toMatchObject({
      intent: "open_url",
      status: "ready",
      target: "youtube"
    });
    expect(router.parse("幫我打開vscode")).toMatchObject({
      intent: "open_app",
      status: "ready",
      target: "vscode"
    });
    expect(router.parse("找最近的 PDF")).toMatchObject({
      intent: "find_file",
      status: "ready",
      query: "pdf",
      recentOnly: true
    });
    expect(router.parse("30 分鐘後提醒我休息")).toMatchObject({
      intent: "set_timer",
      status: "ready",
      minutes: 30,
      label: "休息"
    });
    expect(router.parse("把現在畫面記下來")).toMatchObject({
      intent: "capture_screen_note",
      status: "ready"
    });
  });

  test("extracts file names and directory hints from natural requests", () => {
    expect(router.parse("幫我從下載資料夾裡面找 srep11928.pdf")).toMatchObject({
      intent: "find_file",
      status: "ready",
      query: "srep11928.pdf",
      directoryHint: "downloads"
    });
    expect(router.parse("在桌面找 DTC 報告")).toMatchObject({
      intent: "find_file",
      status: "ready",
      query: "dtc 報告",
      directoryHint: "desktop"
    });
  });

  test("parses screen explanation requests", () => {
    expect(router.parse("這個錯誤是什麼意思")).toMatchObject({
      intent: "explain_screen",
      status: "ready"
    });
    expect(router.parse("幫我看目前畫面為什麼失敗")).toMatchObject({
      intent: "explain_screen",
      status: "ready"
    });
  });

  test("blocks destructive or unsafe computer control commands", () => {
    expect(router.parse("幫我刪除下載資料夾的檔案")).toMatchObject({
      intent: "blocked",
      status: "blocked"
    });
    expect(router.parse("幫我輸入我的密碼")).toMatchObject({
      intent: "blocked",
      status: "blocked"
    });
  });

  test("returns unknown for unsupported requests", () => {
    expect(router.parse("幫我煮一杯咖啡")).toMatchObject({
      intent: "unknown",
      status: "unknown"
    });
  });
});
