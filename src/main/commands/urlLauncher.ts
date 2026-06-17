const URL_ALIASES: Record<string, { label: string; url: string }> = {
  youtube: { label: "YouTube", url: "https://www.youtube.com" },
  yt: { label: "YouTube", url: "https://www.youtube.com" },
  google: { label: "Google", url: "https://www.google.com" },
  gmail: { label: "Gmail", url: "https://mail.google.com" },
  chatgpt: { label: "ChatGPT", url: "https://chatgpt.com" },
  claude: { label: "Claude", url: "https://claude.ai" },
  gemini: { label: "Gemini", url: "https://gemini.google.com" },
  github: { label: "GitHub", url: "https://github.com" },
  facebook: { label: "Facebook", url: "https://www.facebook.com" },
  x: { label: "X", url: "https://x.com" },
  twitter: { label: "X", url: "https://x.com" }
};

export interface UrlLauncherOptions {
  openExternal(url: string): Promise<void>;
}

export class UrlLauncher {
  constructor(private readonly options: UrlLauncherOptions) {}

  async open(target: string): Promise<string> {
    const normalized = target.trim().toLowerCase();
    const alias = URL_ALIASES[normalized];
    const url = alias?.url ?? toUrl(target);
    await this.options.openExternal(url);
    return `已開啟 ${alias?.label ?? url}。`;
  }
}

function toUrl(target: string): string {
  const trimmed = target.trim();
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  return `https://${trimmed}`;
}
