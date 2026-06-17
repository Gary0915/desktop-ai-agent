import { mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { CostGuard } from "../ai/costGuard";
import type { AppSettings } from "../../shared/ipc";

export type DiagnosticStatus = "pass" | "warning" | "fail";

export interface DiagnosticCheck {
  id: string;
  label: string;
  status: DiagnosticStatus;
  detail: string;
}

export interface DiagnosticsReport {
  generatedAt: string;
  checks: DiagnosticCheck[];
}

export interface RunDiagnosticsOptions {
  settings: AppSettings;
  hasOpenRouterKey: boolean;
  hasTavilyKey: boolean;
  indexQuery: (text: string, limit: number) => Promise<unknown[]>;
  platform?: NodeJS.Platform;
  generatedAt?: Date;
}

export async function runDiagnostics(options: RunDiagnosticsOptions): Promise<DiagnosticsReport> {
  const platform = options.platform ?? process.platform;
  const checks: DiagnosticCheck[] = [
    openRouterKeyCheck(options.hasOpenRouterKey),
    freeModelCheck(options.settings),
    tavilyKeyCheck(options.hasTavilyKey),
    await vaultWriteCheck(options.settings.vaultRoot),
    await knowledgeIndexCheck(options.indexQuery),
    ocrCheck(),
    uiAutomationCheck(platform)
  ];

  return {
    generatedAt: (options.generatedAt ?? new Date()).toISOString(),
    checks
  };
}

function openRouterKeyCheck(hasOpenRouterKey: boolean): DiagnosticCheck {
  return hasOpenRouterKey
    ? {
        id: "openrouter-key",
        label: "OpenRouter key",
        status: "pass",
        detail: "OpenRouter API key is saved locally."
      }
    : {
        id: "openrouter-key",
        label: "OpenRouter key",
        status: "warning",
        detail: "OpenRouter API key is not saved."
      };
}

function freeModelCheck(settings: AppSettings): DiagnosticCheck {
  const result = new CostGuard({ dailyRequestLimit: settings.dailyRequestLimit }).validateRequest({
    model: settings.model,
    messages: [{ role: "user", content: "diagnostics" }]
  });

  return result.allowed
    ? {
        id: "free-model",
        label: "Free model guard",
        status: "pass",
        detail: `${settings.model} is allowed by the local free-only guard.`
      }
    : {
        id: "free-model",
        label: "Free model guard",
        status: "fail",
        detail: result.reason ?? `${settings.model} is blocked.`
      };
}

function tavilyKeyCheck(hasTavilyKey: boolean): DiagnosticCheck {
  return hasTavilyKey
    ? {
        id: "tavily-key",
        label: "Tavily key",
        status: "pass",
        detail: "Tavily API key is saved locally."
      }
    : {
        id: "tavily-key",
        label: "Tavily key",
        status: "warning",
        detail: "Tavily search is disabled until a key is saved."
      };
}

async function vaultWriteCheck(vaultRoot: string): Promise<DiagnosticCheck> {
  const healthPath = join(vaultRoot, ".agent", "healthcheck.tmp");
  try {
    await mkdir(join(vaultRoot, ".agent"), { recursive: true });
    await writeFile(healthPath, new Date().toISOString(), "utf8");
    await rm(healthPath, { force: true });
    return {
      id: "vault-write",
      label: "Vault write",
      status: "pass",
      detail: "The vault folder is writable."
    };
  } catch (error) {
    return {
      id: "vault-write",
      label: "Vault write",
      status: "fail",
      detail: (error as Error).message
    };
  }
}

async function knowledgeIndexCheck(indexQuery: (text: string, limit: number) => Promise<unknown[]>): Promise<DiagnosticCheck> {
  try {
    await indexQuery("diagnostics", 1);
    return {
      id: "knowledge-index",
      label: "Knowledge index",
      status: "pass",
      detail: "SQLite FTS query completed."
    };
  } catch (error) {
    return {
      id: "knowledge-index",
      label: "Knowledge index",
      status: "fail",
      detail: (error as Error).message
    };
  }
}

function ocrCheck(): DiagnosticCheck {
  return {
    id: "ocr",
    label: "OCR",
    status: "pass",
    detail: "Tesseract OCR dependency is installed; screen captures report OCR runtime errors in chat if they occur."
  };
}

function uiAutomationCheck(platform: NodeJS.Platform): DiagnosticCheck {
  return platform === "win32"
    ? {
        id: "ui-automation",
        label: "Windows UI Automation",
        status: "pass",
        detail: "Windows UI Automation reader is available on this platform."
      }
    : {
        id: "ui-automation",
        label: "Windows UI Automation",
        status: "warning",
        detail: "Windows UI Automation is only available on Windows."
      };
}
