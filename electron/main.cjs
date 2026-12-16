const { app, BrowserWindow, dialog, ipcMain } = require('electron');
const fs = require('fs');
const path = require('path');

function createMainWindow() {
  const win = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1024,
    minHeight: 700,
    backgroundColor: '#07070A',
    title: 'TECHMAN PRO STUDIO',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  const devUrl = process.env.ELECTRON_START_URL;
  if (devUrl) {
    win.loadURL(devUrl);
  } else {
    win.loadFile(path.join(__dirname, '../dist/index.html'));
  }
}

ipcMain.handle('techman:save-export', async (_event, payload) => {
  const { defaultFilename, base64Data, filters } = payload || {};
  const result = await dialog.showSaveDialog({
    title: 'Save Exported File',
    defaultPath: defaultFilename || `techman-export-${Date.now()}`,
    filters: Array.isArray(filters) ? filters : undefined,
  });

  if (result.canceled || !result.filePath) {
    return { canceled: true };
  }

  const buffer = Buffer.from(String(base64Data || ''), 'base64');
  await fs.promises.writeFile(result.filePath, buffer);
  return { canceled: false, filePath: result.filePath };
});

app.whenReady().then(() => {
  createMainWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
