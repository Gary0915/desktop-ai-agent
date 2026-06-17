import { UrlLauncher } from "../src/main/commands/urlLauncher";

describe("url launcher", () => {
  test("opens known website aliases", async () => {
    const opened: string[] = [];
    const launcher = new UrlLauncher({
      openExternal: async (url) => {
        opened.push(url);
      }
    });

    await expect(launcher.open("youtube")).resolves.toBe("已開啟 YouTube。");
    expect(opened).toEqual(["https://www.youtube.com"]);
  });

  test("opens explicit web addresses", async () => {
    const opened: string[] = [];
    const launcher = new UrlLauncher({
      openExternal: async (url) => {
        opened.push(url);
      }
    });

    await launcher.open("example.com");
    expect(opened).toEqual(["https://example.com"]);
  });
});
