import type { DesktopAgentApi } from "../shared/ipc";

declare global {
  interface Window {
    desktopAgent?: DesktopAgentApi;
  }
}

export {};
