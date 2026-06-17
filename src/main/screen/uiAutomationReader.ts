import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export interface UiAutomationBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface UiAutomationNode {
  name: string;
  controlType: string;
  className: string;
  automationId: string;
  value: string;
  boundingRectangle: UiAutomationBounds;
  children: UiAutomationNode[];
}

export interface UiAutomationResult {
  title: string;
  root: UiAutomationNode | null;
  error?: string;
}

export interface UiAutomationReaderOptions {
  maxDepth?: number;
  maxNodes?: number;
  timeoutMs?: number;
  runner?: (script: string, timeoutMs: number) => Promise<string>;
}

export async function readWindowsUiAutomation(options: UiAutomationReaderOptions = {}): Promise<UiAutomationResult> {
  if (process.platform !== "win32") {
    return {
      title: "",
      root: null,
      error: "Windows UI Automation is only available on Windows."
    };
  }

  const maxDepth = options.maxDepth ?? 4;
  const maxNodes = options.maxNodes ?? 80;
  const timeoutMs = options.timeoutMs ?? 4_000;
  const runner = options.runner ?? runPowerShellUiAutomationScript;

  try {
    return parseUiAutomationJson(await runner(buildUiAutomationScript(maxDepth, maxNodes), timeoutMs));
  } catch (error) {
    return {
      title: "",
      root: null,
      error: (error as Error).message
    };
  }
}

export function parseUiAutomationJson(output: string): UiAutomationResult {
  try {
    return JSON.parse(output.trim()) as UiAutomationResult;
  } catch (error) {
    throw new Error(`Could not parse Windows UI Automation output: ${(error as Error).message}`);
  }
}

export function formatUiAutomationContext(result: UiAutomationResult): string {
  if (result.error) {
    return `UI Automation unavailable: ${result.error}`;
  }
  if (!result.root) {
    return "";
  }

  const lines = [`Window: ${result.title || result.root.name || "Untitled window"}`];
  appendNodeLines(result.root, lines, 0);
  return lines.join("\n");
}

function appendNodeLines(node: UiAutomationNode, lines: string[], depth: number): void {
  const label = [node.controlType || "Control", node.name].filter(Boolean).join(": ");
  const details = [
    node.value ? `value=${node.value}` : "",
    node.automationId ? `id=${node.automationId}` : "",
    node.className ? `class=${node.className}` : "",
    formatBounds(node.boundingRectangle)
  ].filter(Boolean);
  lines.push(`${"  ".repeat(depth)}- ${label}${details.length ? ` (${details.join(", ")})` : ""}`);

  for (const child of node.children.slice(0, 20)) {
    appendNodeLines(child, lines, depth + 1);
  }
}

function formatBounds(bounds: UiAutomationBounds): string {
  if (!Number.isFinite(bounds.width) || !Number.isFinite(bounds.height) || bounds.width <= 0 || bounds.height <= 0) {
    return "";
  }

  return `bounds=${Math.round(bounds.x)},${Math.round(bounds.y)},${Math.round(bounds.width)}x${Math.round(bounds.height)}`;
}

async function runPowerShellUiAutomationScript(script: string, timeoutMs: number): Promise<string> {
  const { stdout } = await execFileAsync(
    "powershell.exe",
    ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", script],
    {
      timeout: timeoutMs,
      windowsHide: true,
      maxBuffer: 1024 * 1024
    }
  );

  return stdout;
}

function buildUiAutomationScript(maxDepth: number, maxNodes: number): string {
  return `
$ErrorActionPreference = "Stop"
$MaxDepth = ${Math.max(1, Math.floor(maxDepth))}
$MaxNodes = ${Math.max(1, Math.floor(maxNodes))}
$script:NodeCount = 0

try {
  Add-Type -AssemblyName UIAutomationClient
  Add-Type -AssemblyName UIAutomationTypes
  Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class NativeMethods {
  [DllImport("user32.dll")]
  public static extern IntPtr GetForegroundWindow();
}
"@

  function SafeText($value) {
    if ($null -eq $value) { return "" }
    return ([string]$value).Trim()
  }

  function Bounds($rect) {
    return [ordered]@{
      x = [double]$rect.X
      y = [double]$rect.Y
      width = [double]$rect.Width
      height = [double]$rect.Height
    }
  }

  function ControlTypeName($element) {
    $programmaticName = SafeText $element.Current.ControlType.ProgrammaticName
    return $programmaticName.Replace("ControlType.", "")
  }

  function ValueText($element) {
    try {
      $pattern = $element.GetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern)
      if ($null -ne $pattern) { return SafeText $pattern.Current.Value }
    } catch {}
    return ""
  }

  function ToNode($element, $depth) {
    if ($null -eq $element -or $script:NodeCount -ge $MaxNodes) { return $null }
    $script:NodeCount += 1

    $node = [ordered]@{
      name = SafeText $element.Current.Name
      controlType = ControlTypeName $element
      className = SafeText $element.Current.ClassName
      automationId = SafeText $element.Current.AutomationId
      value = ValueText $element
      boundingRectangle = Bounds $element.Current.BoundingRectangle
      children = @()
    }

    if ($depth -lt $MaxDepth) {
      $walker = [System.Windows.Automation.TreeWalker]::ControlViewWalker
      $child = $walker.GetFirstChild($element)
      while ($null -ne $child -and $script:NodeCount -lt $MaxNodes) {
        $childNode = ToNode $child ($depth + 1)
        if ($null -ne $childNode) { $node.children += $childNode }
        $child = $walker.GetNextSibling($child)
      }
    }

    return $node
  }

  $handle = [NativeMethods]::GetForegroundWindow()
  $root = [System.Windows.Automation.AutomationElement]::FromHandle($handle)
  $result = [ordered]@{
    title = SafeText $root.Current.Name
    root = ToNode $root 0
  }
  $result | ConvertTo-Json -Depth 12 -Compress
} catch {
  [ordered]@{
    title = ""
    root = $null
    error = $_.Exception.Message
  } | ConvertTo-Json -Depth 4 -Compress
}
`;
}
