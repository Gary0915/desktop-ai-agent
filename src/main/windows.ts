import { BrowserWindow, Menu, Tray, app, globalShortcut, nativeImage, screen } from "electron";
import { join } from "node:path";
import { getPreloadPath } from "./preloadPath";
import { getDefaultBubbleBounds, getPanelBoundsNearBubble, getPositionedBubbleBounds } from "./windowGeometry";
import { IPC_CHANNELS } from "../shared/ipc";

const BUBBLE_SIZE = { width: 52, height: 52 };
const PANEL_SIZE = { width: 480, height: 720 };

interface AgentWindows {
  bubble: BrowserWindow;
  panel: BrowserWindow;
  tray: Tray;
  showPanel(): void;
  togglePanel(): void;
  hidePanel(): void;
  requestClipboardAnalysis(): void;
  requestCommandInput(): void;
  moveBubbleTo(x: number, y: number): void;
}

export function createAgentWindows(): AgentWindows {
  const preload = getPreloadPath(app.getAppPath());
  const bubbleBounds = getDefaultBubbleBounds(screen.getPrimaryDisplay().workArea, BUBBLE_SIZE);
  const panel = new BrowserWindow({
    width: PANEL_SIZE.width,
    height: PANEL_SIZE.height,
    show: false,
    frame: false,
    resizable: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    backgroundColor: "#f7f4ef",
    webPreferences: {
      preload,
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  const bubble = new BrowserWindow({
    width: BUBBLE_SIZE.width,
    height: BUBBLE_SIZE.height,
    x: bubbleBounds.x,
    y: bubbleBounds.y,
    show: true,
    frame: false,
    resizable: false,
    transparent: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    webPreferences: {
      preload,
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  panel.setAlwaysOnTop(true, "screen-saver");
  bubble.setAlwaysOnTop(true, "screen-saver");
  bubble.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });

  void loadRenderer(panel, "panel");
  void loadRenderer(bubble, "bubble");

  const tray = new Tray(createTrayIcon());
  tray.setToolTip("Desktop AI Agent");
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: "Toggle Agent", click: () => togglePanel() },
      { type: "separator" },
      { label: "Quit", click: () => app.quit() }
    ])
  );
  tray.on("click", () => togglePanel());

  globalShortcut.register("Control+Alt+Space", () => requestCommandInput());
  globalShortcut.register("Control+Alt+V", () => requestClipboardAnalysis());
  bubble.on("move", () => {
    if (panel.isVisible()) {
      positionPanelNearBubble();
    }
  });

  function hidePanel(): void {
    panel.hide();
  }

  function togglePanel(): void {
    if (panel.isVisible()) {
      hidePanel();
      return;
    }

    showPanel();
  }

  function showPanel(): void {
    positionPanelNearBubble();
    panel.show();
    panel.focus();
  }

  function requestClipboardAnalysis(): void {
    showPanel();
    panel.webContents.send(IPC_CHANNELS.clipboardAnalysisShortcut);
  }

  function requestCommandInput(): void {
    if (panel.isVisible()) {
      hidePanel();
      return;
    }

    showPanel();
    panel.webContents.send(IPC_CHANNELS.commandShortcut);
  }

  function positionPanelNearBubble(): void {
    const bubbleDisplay = screen.getDisplayMatching(bubble.getBounds());
    const panelBounds = getPanelBoundsNearBubble(bubble.getBounds(), PANEL_SIZE, bubbleDisplay.workArea);
    panel.setBounds(panelBounds);
  }

  function moveBubbleTo(x: number, y: number): void {
    const currentBounds = bubble.getBounds();
    const display = screen.getDisplayMatching(currentBounds);
    const nextBounds = getPositionedBubbleBounds({ x, y }, BUBBLE_SIZE, display.workArea);
    bubble.setBounds(nextBounds);

    if (panel.isVisible()) {
      positionPanelNearBubble();
    }
  }

  return {
    bubble,
    panel,
    tray,
    showPanel,
    togglePanel,
    hidePanel,
    requestClipboardAnalysis,
    requestCommandInput,
    moveBubbleTo
  };
}

async function loadRenderer(window: BrowserWindow, route: "bubble" | "panel"): Promise<void> {
  const devServerUrl = process.env.VITE_DEV_SERVER_URL;
  if (devServerUrl) {
    await window.loadURL(`${devServerUrl}#${route}`);
    return;
  }

  await window.loadFile(join(app.getAppPath(), "dist", "renderer", "index.html"), {
    hash: route
  });
}

function createTrayIcon() {
  return nativeImage.createFromDataURL(
    "data:image/svg+xml;utf8," +
      encodeURIComponent(`
        <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">
          <rect width="32" height="32" rx="8" fill="#171717"/>
          <path d="M9 20.5L15.6 7.5H17.7L24 20.5H21.1L19.8 17.7H13.2L11.9 20.5H9Z" fill="#f2ede5"/>
          <path d="M14.1 15.5H18.9L16.5 10.2L14.1 15.5Z" fill="#67a889"/>
          <rect x="8" y="23" width="16" height="2" rx="1" fill="#d36f45"/>
        </svg>
      `)
  );
}
