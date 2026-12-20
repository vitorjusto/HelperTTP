import { ipcRenderer, contextBridge } from 'electron'

// --------- Expose some API to the Renderer process ---------
contextBridge.exposeInMainWorld('ipcRenderer', {
  on(...args: Parameters<typeof ipcRenderer.on>) {
    const [channel, listener] = args
    return ipcRenderer.on(channel, (event, ...args) => listener(event, ...args))
  },
  off(...args: Parameters<typeof ipcRenderer.off>) {
    const [channel, ...omit] = args
    return ipcRenderer.off(channel, ...omit)
  },
  send(...args: Parameters<typeof ipcRenderer.send>) {
    const [channel, ...omit] = args
    return ipcRenderer.send(channel, ...omit)
  },
  invoke(...args: Parameters<typeof ipcRenderer.invoke>) {
    const [channel, ...omit] = args
    return ipcRenderer.invoke(channel, ...omit)
  },

  // You can expose other APTs you need here.
  // ...
})

// assina um canal do main e devolve a função que cancela a assinatura
const listen = <T,>(channel: string) => (cb: (payload: T) => void) => {
  const handler = (_event: unknown, payload: T) => cb(payload)
  ipcRenderer.on(channel, handler)
  return () => { ipcRenderer.off(channel, handler) }
}

contextBridge.exposeInMainWorld('api', {
  saveTempFile: (name: string, data: string | ArrayBuffer) =>
    ipcRenderer.invoke('save-temp-file', { name, data }),

  // owner: 'mock' (aplica as regras do JSON) | 'watch' (só observa) | 'block' (firewall: derruba a conexão dos apps)
  // processes: nomes dos apps; vazio = todos
  startProxy: (opts: { owner: 'mock' | 'watch' | 'block'; jsonPath?: string; processes?: string[] }) =>
    ipcRenderer.invoke('start-proxy', opts),
  stopProxy: () => ipcRenderer.invoke('stop-proxy'),
  getProxyStatus: () => ipcRenderer.invoke('get-proxy-status'),
  onProxyStatus: listen('proxy-status'),
  onWatchEvent: listen('watch-event'),
  onBlockEvent: listen('block-event'),

  exportFile: (defaultName: string, data: string) =>
    ipcRenderer.invoke('export-file', { defaultName, data }),
  importFile: () => ipcRenderer.invoke('import-file'),

  // idioma das mensagens do processo principal
  setLanguage: (lang: string) => ipcRenderer.invoke('set-language', lang),

  // arquivos da pasta temp do app (%APPDATA%\\HelperTTP\\temp)
  loadTempFile: (name: string) => ipcRenderer.invoke('load-temp-file', name),

  // certificado da CA do mitmproxy (Windows)
  certStatus: () => ipcRenderer.invoke('cert-status'),
  installCert: () => ipcRenderer.invoke('install-cert'),

  // aba Request: a requisição é feita pelo processo principal
  httpRequest: (req: {
    id: string
    method: string
    url: string
    headers: [string, string][]
    body: { kind: 'text'; text: string } | { kind: 'form'; fields: [string, string][] } | null
    timeoutMs?: number
  }) => ipcRenderer.invoke('http-request', req),
  cancelHttpRequest: (id: string) => ipcRenderer.invoke('http-cancel', id),
})
