"use strict";
const electron = require("electron");
electron.contextBridge.exposeInMainWorld("ipcRenderer", {
  on(...args) {
    const [channel, listener] = args;
    return electron.ipcRenderer.on(channel, (event, ...args2) => listener(event, ...args2));
  },
  off(...args) {
    const [channel, ...omit] = args;
    return electron.ipcRenderer.off(channel, ...omit);
  },
  send(...args) {
    const [channel, ...omit] = args;
    return electron.ipcRenderer.send(channel, ...omit);
  },
  invoke(...args) {
    const [channel, ...omit] = args;
    return electron.ipcRenderer.invoke(channel, ...omit);
  }
  // You can expose other APTs you need here.
  // ...
});
const listen = (channel) => (cb) => {
  const handler = (_event, payload) => cb(payload);
  electron.ipcRenderer.on(channel, handler);
  return () => {
    electron.ipcRenderer.off(channel, handler);
  };
};
electron.contextBridge.exposeInMainWorld("api", {
  saveTempFile: (name, data) => electron.ipcRenderer.invoke("save-temp-file", { name, data }),
  // owner: 'mock' (aplica as regras do JSON) | 'watch' (só observa) | 'block' (firewall: derruba a conexão dos apps)
  // processes: nomes dos apps; vazio = todos
  startProxy: (opts) => electron.ipcRenderer.invoke("start-proxy", opts),
  stopProxy: () => electron.ipcRenderer.invoke("stop-proxy"),
  getProxyStatus: () => electron.ipcRenderer.invoke("get-proxy-status"),
  onProxyStatus: listen("proxy-status"),
  onWatchEvent: listen("watch-event"),
  onBlockEvent: listen("block-event"),
  exportFile: (defaultName, data) => electron.ipcRenderer.invoke("export-file", { defaultName, data }),
  importFile: () => electron.ipcRenderer.invoke("import-file"),
  // idioma das mensagens do processo principal
  setLanguage: (lang) => electron.ipcRenderer.invoke("set-language", lang),
  // arquivos da pasta temp do app (%APPDATA%\\HelperTTP\\temp)
  loadTempFile: (name) => electron.ipcRenderer.invoke("load-temp-file", name),
  // certificado da CA do mitmproxy (Windows)
  certStatus: () => electron.ipcRenderer.invoke("cert-status"),
  installCert: () => electron.ipcRenderer.invoke("install-cert"),
  // aba Request: a requisição é feita pelo processo principal
  httpRequest: (req) => electron.ipcRenderer.invoke("http-request", req),
  cancelHttpRequest: (id) => electron.ipcRenderer.invoke("http-cancel", id)
});
