const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('electronAPI', {
  isElectron: true,
  platform: process.platform
})

contextBridge.exposeInMainWorld('desktopAPI', {
  isDesktop: true,
  platform: process.platform,
  notify: (title, body) => ipcRenderer.send('desktop:notify', title, body),
  setReminder: (hour, minute) => ipcRenderer.send('desktop:setReminder', hour, minute),
  clearReminder: () => ipcRenderer.send('desktop:clearReminder'),
  getReminderTime: () => ipcRenderer.sendSync('desktop:getReminderTime'),
  saveFile: (name, data) => ipcRenderer.sendSync('desktop:saveFile', name, data),
  loadFile: (name) => ipcRenderer.sendSync('desktop:loadFile', name),
  exportProgress: (json) => ipcRenderer.sendSync('desktop:exportProgress', json),
  importProgress: () => ipcRenderer.sendSync('desktop:importProgress'),
  shareText: (subject, text) => ipcRenderer.sendSync('desktop:shareText', subject, text)
})
