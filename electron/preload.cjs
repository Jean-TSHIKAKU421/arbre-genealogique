const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  load: () => ipcRenderer.invoke('db:load'),
  save: (data) => ipcRenderer.invoke('db:save', data),
  exportFile: (data) => ipcRenderer.invoke('db:export', data),
  importFile: () => ipcRenderer.invoke('db:import'),
  pickPhoto: () => ipcRenderer.invoke('photo:pick'),
  getPhoto: (name) => ipcRenderer.invoke('photo:get', name),
  checkUpdate: () => ipcRenderer.invoke('update:check'),
  openExternal: (url) => ipcRenderer.invoke('shell:open', url),
  installUpdate: () => ipcRenderer.invoke('update:install'),
  onUpdateStatus: (cb) => {
    const h = (_e, s) => cb(s);
    ipcRenderer.on('update:status', h);
    return () => ipcRenderer.removeListener('update:status', h);
  },
});
