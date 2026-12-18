import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('api', {
  saveTempFile: (name, data) => ipcRenderer.invoke('save-temp-file', { name, data }),
})