import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export interface VoiceTranscriptionInput {
  language?: string;
  timeoutMs?: number;
}

export interface VoiceTranscriptionResult {
  engine: "windows-speech";
  text: string;
  confidence?: number;
  language?: string;
  error?: string;
}

export interface WindowsSpeechTranscriberOptions {
  platform?: NodeJS.Platform;
  runner?: (script: string, timeoutMs: number) => Promise<string>;
}

export class WindowsSpeechTranscriber {
  private readonly platform: NodeJS.Platform;
  private readonly runner: (script: string, timeoutMs: number) => Promise<string>;

  constructor(options: WindowsSpeechTranscriberOptions = {}) {
    this.platform = options.platform ?? process.platform;
    this.runner = options.runner ?? runPowerShellSpeechScript;
  }

  async transcribe(input: VoiceTranscriptionInput = {}): Promise<VoiceTranscriptionResult> {
    if (this.platform !== "win32") {
      return {
        engine: "windows-speech",
        text: "",
        error: "Windows speech recognition is only available on Windows."
      };
    }

    const timeoutMs = clampTimeout(input.timeoutMs ?? 8_000);
    const output = await this.runner(
      buildWindowsSpeechScript({
        language: input.language ?? "zh-TW",
        timeoutMs
      }),
      timeoutMs + 2_000
    );
    return parseWindowsSpeechJson(output);
  }
}

export function parseWindowsSpeechJson(output: string): VoiceTranscriptionResult {
  try {
    const parsed = JSON.parse(output.trim()) as {
      text?: string;
      confidence?: number;
      language?: string;
      error?: string;
    };
    return {
      engine: "windows-speech",
      text: (parsed.text ?? "").trim(),
      ...(Number.isFinite(parsed.confidence) ? { confidence: parsed.confidence } : {}),
      ...(parsed.language ? { language: parsed.language } : {}),
      ...(parsed.error ? { error: parsed.error } : {})
    };
  } catch (error) {
    return {
      engine: "windows-speech",
      text: "",
      error: `Could not parse Windows speech output: ${(error as Error).message}`
    };
  }
}

export function buildWindowsSpeechScript(input: Required<VoiceTranscriptionInput>): string {
  const language = psString(input.language);
  const timeoutMs = clampTimeout(input.timeoutMs);
  return `
$ErrorActionPreference = "Stop"
$OutputEncoding = [System.Text.UTF8Encoding]::new()
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new()
$CultureName = '${language}'
$TimeoutMs = ${timeoutMs}

function Result($obj) {
  $obj | ConvertTo-Json -Compress -Depth 4
}

try {
  Add-Type -AssemblyName System.Speech
  $recognizers = @([System.Speech.Recognition.SpeechRecognitionEngine]::InstalledRecognizers())
  if ($recognizers.Count -eq 0) {
    Result @{ error = "No Windows speech recognizer is installed." }
    exit 0
  }

  $selected = $recognizers | Where-Object { $_.Culture.Name -eq $CultureName } | Select-Object -First 1
  if ($null -eq $selected -and $CultureName.StartsWith("zh")) {
    $selected = $recognizers | Where-Object { $_.Culture.Name.StartsWith("zh") } | Select-Object -First 1
  }
  if ($null -eq $selected) {
    $selected = $recognizers | Select-Object -First 1
  }

  $engine = New-Object System.Speech.Recognition.SpeechRecognitionEngine -ArgumentList $selected
  try {
    $grammar = New-Object System.Speech.Recognition.DictationGrammar
    $engine.LoadGrammar($grammar)
    $engine.SetInputToDefaultAudioDevice()
    $result = $engine.Recognize([TimeSpan]::FromMilliseconds($TimeoutMs))
    if ($null -eq $result) {
      Result @{ error = "No speech was recognized. Check microphone permission and try again."; language = $selected.Culture.Name }
      exit 0
    }

    Result @{
      text = $result.Text
      confidence = [double]$result.Confidence
      language = $selected.Culture.Name
    }
  } finally {
    if ($null -ne $engine) {
      $engine.Dispose()
    }
  }
} catch {
  Result @{ error = $_.Exception.Message }
}
`;
}

async function runPowerShellSpeechScript(script: string, timeoutMs: number): Promise<string> {
  const { stdout } = await execFileAsync(
    "powershell.exe",
    ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", script],
    {
      timeout: timeoutMs,
      windowsHide: true,
      maxBuffer: 1024 * 1024,
      encoding: "utf8"
    }
  );
  return stdout;
}

function clampTimeout(timeoutMs: number): number {
  return Math.min(Math.max(Math.floor(timeoutMs), 2_000), 15_000);
}

function psString(value: string): string {
  return value.replace(/'/g, "''");
}
