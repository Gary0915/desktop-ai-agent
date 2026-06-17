import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runDiagnostics } from "../src/main/diagnostics/diagnostics";

describe("runDiagnostics", () => {
  test("reports local health checks without making paid API calls", async () => {
    const root = await mkdtemp(join(tmpdir(), "agent-diagnostics-"));

    try {
      const report = await runDiagnostics({
        settings: {
          model: "openrouter/free",
          dailyRequestLimit: 1000,
          vaultRoot: root,
          launchAtLogin: false
        },
        hasOpenRouterKey: true,
        hasTavilyKey: false,
        indexQuery: async () => [],
        platform: "win32",
        generatedAt: new Date("2026-06-09T11:00:00.000Z")
      });

      expect(report.generatedAt).toBe("2026-06-09T11:00:00.000Z");
      expect(report.checks.find((check) => check.id === "openrouter-key")).toMatchObject({ status: "pass" });
      expect(report.checks.find((check) => check.id === "free-model")).toMatchObject({ status: "pass" });
      expect(report.checks.find((check) => check.id === "tavily-key")).toMatchObject({ status: "warning" });
      expect(report.checks.find((check) => check.id === "vault-write")).toMatchObject({ status: "pass" });
      expect(report.checks.find((check) => check.id === "knowledge-index")).toMatchObject({ status: "pass" });
      expect(report.checks.find((check) => check.id === "ui-automation")).toMatchObject({ status: "pass" });
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  test("flags paid or online OpenRouter models", async () => {
    const root = await mkdtemp(join(tmpdir(), "agent-diagnostics-cost-"));

    try {
      const report = await runDiagnostics({
        settings: {
          model: "openai/gpt-4o-mini:online",
          dailyRequestLimit: 1000,
          vaultRoot: root,
          launchAtLogin: false
        },
        hasOpenRouterKey: false,
        hasTavilyKey: true,
        indexQuery: async () => [],
        platform: "linux",
        generatedAt: new Date("2026-06-09T11:05:00.000Z")
      });

      expect(report.checks.find((check) => check.id === "openrouter-key")).toMatchObject({ status: "warning" });
      expect(report.checks.find((check) => check.id === "free-model")).toMatchObject({ status: "fail" });
      expect(report.checks.find((check) => check.id === "ui-automation")).toMatchObject({ status: "warning" });
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
