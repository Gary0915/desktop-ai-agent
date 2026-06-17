import { CommandRunner } from "../src/main/commands/commandRunner";
import type { ReminderRecord } from "../src/main/commands/commandTypes";

describe("daily command runner", () => {
  test("runs local daily commands with readable Traditional Chinese feedback", async () => {
    const openedUrls: string[] = [];
    const reminder: ReminderRecord = {
      id: "reminder-1",
      label: "休息",
      dueAt: "2026-06-09T12:30:00.000Z",
      createdAt: "2026-06-09T12:00:00.000Z",
      status: "pending"
    };
    const runner = new CommandRunner({
      openUrl: async (target) => {
        openedUrls.push(target);
        return "已開啟 YouTube。";
      },
      openApp: async () => ({ message: "已開啟 Visual Studio Code。" }),
      findFiles: async () => [
        {
          name: "DTC_期末報告.docx",
          path: "C:\\Users\\USER\\Downloads\\DTC_期末報告.docx",
          directory: "C:\\Users\\USER\\Downloads",
          size: 12,
          modifiedAt: "2026-06-09T12:00:00.000Z"
        }
      ],
      createReminder: async () => reminder,
      captureScreen: async () => ({
        notePath: "C:\\Users\\USER\\Documents\\AI-Agent-Vault\\Screens\\screen.md",
        text: "screen text"
      })
    });

    await expect(runner.run({ text: "打開 YouTube", source: "typed" })).resolves.toMatchObject({
      status: "success",
      intent: "open_url",
      message: "已開啟 YouTube。"
    });
    expect(openedUrls).toEqual(["youtube"]);
    await expect(runner.run({ text: "找 DTC", source: "typed" })).resolves.toMatchObject({
      status: "success",
      intent: "find_file",
      message: "找到 1 個檔案。",
      results: [expect.objectContaining({ name: "DTC_期末報告.docx" })]
    });
    await expect(runner.run({ text: "30 分鐘後提醒我休息", source: "typed" })).resolves.toMatchObject({
      status: "success",
      intent: "set_timer",
      message: expect.stringContaining("已設定提醒：休息"),
      reminder
    });
    await expect(runner.run({ text: "把現在畫面記下來", source: "typed" })).resolves.toMatchObject({
      status: "success",
      intent: "capture_screen_note",
      message: "已記錄目前畫面。",
      notePath: "C:\\Users\\USER\\Documents\\AI-Agent-Vault\\Screens\\screen.md"
    });
  });

  test("keeps a screen note when no explainer is available", async () => {
    const runner = new CommandRunner({
      openUrl: async () => "已開啟。",
      openApp: async () => ({ message: "已開啟 App。" }),
      findFiles: async () => [],
      createReminder: async () => {
        throw new Error("unused");
      },
      captureScreen: async () => ({
        notePath: "C:\\vault\\Screens\\screen.md",
        text: "Error: failed to load"
      })
    });

    await expect(runner.run({ text: "這個錯誤是什麼意思", source: "typed" })).resolves.toMatchObject({
      status: "success",
      intent: "explain_screen",
      message: "已保存畫面截圖，但需要設定 OpenRouter key 才能解釋畫面。",
      notePath: "C:\\vault\\Screens\\screen.md"
    });
  });

  test("returns app candidates when the match is ambiguous", async () => {
    const runner = new CommandRunner({
      openUrl: async () => "已開啟。",
      openApp: async () => ({
        message: "找到幾個可能的 App，請選一個開啟。",
        confirmationRequired: true,
        candidates: [
          { name: "Code Helper", path: "C:\\Menu\\Code Helper.lnk", score: 70 },
          { name: "Code Review Tool", path: "C:\\Menu\\Code Review Tool.lnk", score: 70 }
        ]
      }),
      findFiles: async () => [],
      createReminder: async () => {
        throw new Error("unused");
      },
      captureScreen: async () => ({
        notePath: "C:\\vault\\Screens\\screen.md",
        text: "screen text"
      })
    });

    await expect(runner.run({ text: "打開 code", source: "typed" })).resolves.toMatchObject({
      status: "needs_confirmation",
      intent: "open_app",
      message: "找到幾個可能的 App，請選一個開啟。",
      results: expect.arrayContaining([expect.objectContaining({ name: "Code Helper" })]),
      confirmationRequired: true
    });
  });

  test("reports app not found as unknown instead of success", async () => {
    const runner = new CommandRunner({
      openUrl: async () => "已開啟。",
      openApp: async () => ({ message: "找不到 App：team。", notFound: true }),
      findFiles: async () => [],
      createReminder: async () => {
        throw new Error("unused");
      },
      captureScreen: async () => ({
        notePath: "C:\\vault\\Screens\\screen.md",
        text: "screen text"
      })
    });

    await expect(runner.run({ text: "打開 Steam", source: "typed" })).resolves.toMatchObject({
      status: "unknown",
      intent: "open_app",
      message: "找不到 App：team。"
    });
  });
});
