import { app, BrowserWindow, shell } from "electron";
import { join } from "node:path";
import { WorkspaceManager } from "./workspace-manager.js";
import { registerIpcHandlers } from "./ipc-handlers.js";

const workspace = new WorkspaceManager();

function createWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 400,
    minHeight: 300,
    titleBarStyle: "hiddenInset",
    trafficLightPosition: { x: 16, y: 16 },
    backgroundColor: "#0d1117",
    webPreferences: {
      preload: join(__dirname, "../preload/index.mjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  // Open external links in browser
  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: "deny" };
  });

  // Load renderer
  if (process.env.ELECTRON_RENDERER_URL) {
    win.loadURL(process.env.ELECTRON_RENDERER_URL);
  } else {
    win.loadFile(join(__dirname, "../renderer/index.html"));
  }

  return win;
}

app.whenReady().then(async () => {
  registerIpcHandlers(workspace);

  const win = createWindow();

  win.webContents.on("did-finish-load", async () => {
    await workspace.initialize(win);
  });

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      const newWin = createWindow();
      newWin.webContents.on("did-finish-load", async () => {
        await workspace.initialize(newWin);
      });
    }
  });
});

app.on("window-all-closed", () => {
  workspace.dispose();
  if (process.platform !== "darwin") {
    app.quit();
  }
});
