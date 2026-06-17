import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { mkdtemp } from "node:fs/promises";
import { AppLauncher } from "../src/main/commands/appLauncher";

describe("app launcher", () => {
  test("opens a high-confidence app shortcut", async () => {
    const root = await mkdtemp(join(tmpdir(), "daily-app-launcher-"));
    const shortcut = join(root, "Visual Studio Code.lnk");
    await writeFile(shortcut, "shortcut");
    const opened: string[] = [];
    const launcher = new AppLauncher({
      roots: [root],
      openPath: async (path) => {
        opened.push(path);
        return "";
      }
    });

    await expect(launcher.open("vs code")).resolves.toMatchObject({
      confirmationRequired: false,
      message: "已開啟 Visual Studio Code。"
    });
    expect(opened).toEqual([shortcut]);
  });

  test("opens Microsoft Teams from team aliases", async () => {
    const root = await mkdtemp(join(tmpdir(), "daily-app-launcher-teams-"));
    const shortcut = join(root, "Microsoft Teams.lnk");
    await writeFile(shortcut, "shortcut");
    const opened: string[] = [];
    const launcher = new AppLauncher({
      roots: [root],
      openPath: async (path) => {
        opened.push(path);
        return "";
      }
    });

    await expect(launcher.open("team")).resolves.toMatchObject({
      confirmationRequired: false
    });
    expect(opened).toEqual([shortcut]);
  });

  test("opens Steam from its shortcut or protocol alias", async () => {
    const root = await mkdtemp(join(tmpdir(), "daily-app-launcher-steam-"));
    const shortcut = join(root, "Steam.lnk");
    await writeFile(shortcut, "shortcut");
    const opened: string[] = [];
    const launcher = new AppLauncher({
      roots: [root],
      openPath: async (path) => {
        opened.push(path);
        return "";
      }
    });

    await expect(launcher.open("steam")).resolves.toMatchObject({
      confirmationRequired: false
    });
    expect(opened).toEqual([shortcut]);
  });

  test("falls back to Steam protocol when no shortcut is indexed", async () => {
    const openedUrls: string[] = [];
    const launcher = new AppLauncher({
      roots: [],
      openPath: async () => "",
      openExternal: async (url) => {
        openedUrls.push(url);
      }
    });

    await expect(launcher.open("steam")).resolves.toMatchObject({
      confirmationRequired: false
    });
    expect(openedUrls).toEqual(["steam://open/main"]);
  });

  test("returns candidates instead of opening ambiguous matches", async () => {
    const root = await mkdtemp(join(tmpdir(), "daily-app-launcher-candidates-"));
    await mkdir(root, { recursive: true });
    await writeFile(join(root, "Code Helper.lnk"), "shortcut");
    await writeFile(join(root, "Code Review Tool.lnk"), "shortcut");
    const opened: string[] = [];
    const launcher = new AppLauncher({
      roots: [root],
      openPath: async (path) => {
        opened.push(path);
        return "";
      }
    });

    const result = await launcher.open("code");

    expect(result.confirmationRequired).toBe(true);
    expect(result.candidates?.map((item) => item.name)).toEqual(["Code Helper", "Code Review Tool"]);
    expect(result.message).toBe("找到幾個可能的 App，請選一個開啟。");
    expect(opened).toEqual([]);
  });

  test("opens only trusted shortcut candidates", async () => {
    const root = await mkdtemp(join(tmpdir(), "daily-app-launcher-candidate-open-"));
    const shortcut = join(root, "Code Helper.lnk");
    await writeFile(shortcut, "shortcut");
    const opened: string[] = [];
    const launcher = new AppLauncher({
      roots: [root],
      openPath: async (path) => {
        opened.push(path);
        return "";
      }
    });

    await expect(launcher.openCandidate(shortcut)).resolves.toBe("已開啟 Code Helper。");
    await expect(launcher.openCandidate(join(tmpdir(), "outside.lnk"))).rejects.toThrow("不允許開啟這個 App 候選");
    expect(opened).toEqual([shortcut]);
  });
});
