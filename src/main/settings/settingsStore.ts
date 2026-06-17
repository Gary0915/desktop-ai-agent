import Store from "electron-store";
import type { AppSettings } from "../../shared/ipc";

interface SettingsSchema {
  model: string;
  dailyRequestLimit: number;
  vaultRoot: string;
  launchAtLogin: boolean;
}

export class SettingsStore {
  private readonly store = new Store<SettingsSchema>({
    name: "settings"
  });

  constructor(private readonly defaults: AppSettings) {}

  getSettings(): AppSettings {
    return {
      model: this.store.get("model", this.defaults.model),
      dailyRequestLimit: this.store.get("dailyRequestLimit", this.defaults.dailyRequestLimit),
      vaultRoot: this.store.get("vaultRoot", this.defaults.vaultRoot),
      launchAtLogin: this.store.get("launchAtLogin", this.defaults.launchAtLogin)
    };
  }

  setSettings(settings: AppSettings): AppSettings {
    this.store.set("model", settings.model);
    this.store.set("dailyRequestLimit", settings.dailyRequestLimit);
    this.store.set("vaultRoot", settings.vaultRoot);
    this.store.set("launchAtLogin", settings.launchAtLogin);
    return this.getSettings();
  }
}
