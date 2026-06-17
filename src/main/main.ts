import { app } from "electron";
import { AppServices } from "./appServices";
import { registerIpcHandlers } from "./ipc";
import { createAgentWindows } from "./windows";

if (!app.requestSingleInstanceLock()) {
  app.quit();
}

let windows: ReturnType<typeof createAgentWindows> | undefined;

app.whenReady().then(async () => {
  const services = new AppServices();
  await services.initialize();
  windows = createAgentWindows();
  registerIpcHandlers(services, {
    showPanel: () => windows?.showPanel(),
    togglePanel: () => windows?.togglePanel(),
    hidePanel: () => windows?.hidePanel(),
    moveBubbleTo: (x, y) => windows?.moveBubbleTo(x, y)
  });

  app.on("second-instance", () => {
    windows?.togglePanel();
  });
});

app.on("window-all-closed", () => {});

app.on("will-quit", () => {
  app.releaseSingleInstanceLock();
});
