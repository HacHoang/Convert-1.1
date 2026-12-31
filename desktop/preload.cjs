const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('hermesFileSystem', Object.freeze({
  chooseDirectory: () => ipcRenderer.invoke('file-export:choose-directory'),
  writeFile: (name, bytes) => ipcRenderer.invoke('file-export:write-file', name, bytes),
  finish: () => ipcRenderer.invoke('file-export:finish'),
}));
