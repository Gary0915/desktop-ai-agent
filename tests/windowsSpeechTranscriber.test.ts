import {
  WindowsSpeechTranscriber,
  buildWindowsSpeechScript,
  parseWindowsSpeechJson
} from "../src/main/voice/windowsSpeechTranscriber";

describe("Windows speech transcriber", () => {
  test("parses successful PowerShell speech output", () => {
    expect(
      parseWindowsSpeechJson(
        JSON.stringify({
          text: "打開 YouTube",
          confidence: 0.82,
          language: "zh-TW"
        })
      )
    ).toEqual({
      engine: "windows-speech",
      text: "打開 YouTube",
      confidence: 0.82,
      language: "zh-TW"
    });
  });

  test("parses PowerShell errors as non-throwing transcription results", () => {
    expect(parseWindowsSpeechJson(JSON.stringify({ error: "No speech recognized." }))).toMatchObject({
      engine: "windows-speech",
      text: "",
      error: "No speech recognized."
    });
  });

  test("builds a script with the requested language and timeout", () => {
    const script = buildWindowsSpeechScript({ language: "zh-TW", timeoutMs: 8000 });

    expect(script).toContain("$CultureName = 'zh-TW'");
    expect(script).toContain("$TimeoutMs = 8000");
    expect(script).toContain("System.Speech");
    expect(script).toContain("SetInputToDefaultAudioDevice");
  });

  test("runs the PowerShell recognizer through an injectable runner", async () => {
    const calls: Array<{ script: string; timeoutMs: number }> = [];
    const transcriber = new WindowsSpeechTranscriber({
      platform: "win32",
      runner: async (script, timeoutMs) => {
        calls.push({ script, timeoutMs });
        return JSON.stringify({ text: "開 Steam", confidence: 0.7, language: "zh-TW" });
      }
    });

    await expect(transcriber.transcribe({ language: "zh-TW", timeoutMs: 8000 })).resolves.toMatchObject({
      engine: "windows-speech",
      text: "開 Steam"
    });
    expect(calls[0].script).toContain("$CultureName = 'zh-TW'");
    expect(calls[0].timeoutMs).toBe(10_000);
  });
});
