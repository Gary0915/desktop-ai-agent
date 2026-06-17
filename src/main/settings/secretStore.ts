import { safeStorage } from "electron";
import Store from "electron-store";

type SecretKey = "openRouterKey" | "tavilyKey";

interface SecretSchema {
  openRouterKey?: string;
  tavilyKey?: string;
}

export class SecretStore {
  private readonly store = new Store<SecretSchema>({
    name: "secrets"
  });

  setSecret(key: SecretKey, value: string): void {
    const trimmed = value.trim();
    if (!trimmed) {
      this.store.delete(key);
      return;
    }

    if (!safeStorage.isEncryptionAvailable()) {
      throw new Error("Electron safeStorage encryption is not available on this machine.");
    }

    this.store.set(key, safeStorage.encryptString(trimmed).toString("base64"));
  }

  getSecret(key: SecretKey): string {
    const encrypted = this.store.get(key);
    if (!encrypted) {
      return "";
    }

    return safeStorage.decryptString(Buffer.from(encrypted, "base64"));
  }

  hasSecret(key: SecretKey): boolean {
    return Boolean(this.store.get(key));
  }
}
