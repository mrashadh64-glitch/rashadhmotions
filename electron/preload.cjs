const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('techmanDesktop', {
  isDesktopApp: true,
  platform: process.platform,
  saveExportFile: (options) => ipcRenderer.invoke('techman:save-export', options),
});
