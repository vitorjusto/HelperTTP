import { app, BrowserWindow, dialog, ipcMain } from 'electron'
import { fileURLToPath } from 'node:url'
import { spawn, execSync, execFile, ChildProcess } from 'node:child_process'
import { cpSync, existsSync } from 'node:fs'
import os from 'node:os'
import { X509Certificate } from 'node:crypto'
import fs from 'node:fs/promises' // mkdir, writeFile, rm (com await)
import path from 'node:path'
import http from 'node:http'
import https from 'node:https'
import zlib from 'node:zlib'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

// ---------------------------------------------------------------
// Nome do app: HelperTTP (antes "Mockxy")
//
// A pasta de dados (localStorage com coleções, abas etc.) segue o nome do app.
// Na primeira execução com o nome novo, copia a pasta antiga para não perder nada.
// ---------------------------------------------------------------
export const APP_NAME = 'HelperTTP'
app.setName(APP_NAME)
if (process.platform === 'win32') app.setAppUserModelId('com.helperttp.app') // ícone/agrupamento na barra de tarefas
{
  const userData = path.join(app.getPath('appData'), APP_NAME)
  const legacy = ['Mockxy', 'mockxy'].map((n) => path.join(app.getPath('appData'), n)).find((p) => existsSync(p))
  if (!existsSync(userData) && legacy) {
    try {
      cpSync(legacy, userData, { recursive: true })
    } catch {
      /* arquivos em uso: segue com a pasta nova vazia */
    }
  }
  app.setPath('userData', userData)
}

// The built directory structure
//
// ├─┬─┬ dist
// │ │ └── index.html
// │ │
// │ ├─┬ dist-electron
// │ │ ├── main.js
// │ │ └── preload.cjs
// │
process.env.APP_ROOT = path.join(__dirname, '..')

export const VITE_DEV_SERVER_URL = process.env['VITE_DEV_SERVER_URL']
export const MAIN_DIST = path.join(process.env.APP_ROOT, 'dist-electron')
export const RENDERER_DIST = path.join(process.env.APP_ROOT, 'dist')

process.env.VITE_PUBLIC = VITE_DEV_SERVER_URL
  ? path.join(process.env.APP_ROOT, 'public')
  : RENDERER_DIST

let win: BrowserWindow | null

type Owner = 'mock' | 'watch' | 'block'
type Running = { proc: ChildProcess; owner: Owner; stopping: boolean; tail: string[] }
let current: Running | null = null

// ---------------------------------------------------------------
// Idioma das mensagens do processo principal (o renderer avisa pelo set-language)
// ---------------------------------------------------------------
const MAIN_STRINGS: Record<string, [string, string]> = {
  'dlg.export': ['Export', 'Exportar'],
  'dlg.import': ['Import', 'Importar'],
  'http.timeout': ['Timed out: the server did not respond.', 'Tempo esgotado: o servidor não respondeu.'],
  'http.tooManyRedirects': ['Too many redirects.', 'Redirecionamentos demais.'],
  'proxy.inUse': ['The proxy is already in use by another tab. Stop it before starting this one.', 'O proxy já está em uso por outra aba. Pare-o antes de iniciar este.'],
  'proxy.noRules': ['Rules file not provided.', 'Arquivo de regras não informado.'],
  'proxy.noApps': ['Add at least one application to block.', 'Informe ao menos um aplicativo para bloquear.'],
  'proxy.noMitmdump': ['mitmdump not found. Run "npm run mitm:fetch" (or install mitmproxy and add it to PATH).', 'mitmdump não encontrado. Rode "npm run mitm:fetch" (ou instale o mitmproxy e adicione ao PATH).'],
  'cert.windowsOnly': ['Available on Windows only.', 'Disponível só no Windows.'],
  'cert.notYet': ['Certificate not generated yet. Start the proxy once.', 'Certificado ainda não gerado. Inicie o proxy uma vez.'],
  'cert.exitCode': ['certutil exited with code {code}', 'certutil saiu com código {code}'],
}
let lang: 'en' | 'pt' = 'en'
function tm(key: string, vars?: Record<string, string | number>) {
  let text = MAIN_STRINGS[key]?.[lang === 'pt' ? 1 : 0] ?? key
  if (vars) text = text.replace(/\{(\w+)\}/g, (all, k) => (vars[k] != null ? String(vars[k]) : all))
  return text
}
ipcMain.handle('set-language', (_event, value: string) => {
  lang = value === 'pt' ? 'pt' : 'en'
  return { ok: true }
})

const TEMP_DIR = path.join(app.getPath('userData'), 'temp')
const MITMDUMP_EXE = process.platform === 'win32' ? 'mitmdump.exe' : 'mitmdump'

// ---------------------------------------------------------------
// Arquivo temporário
// ---------------------------------------------------------------
ipcMain.handle(
  'save-temp-file',
  async (_event, { name, data }: { name: string; data: string | ArrayBuffer }) => {
    await fs.mkdir(TEMP_DIR, { recursive: true })

    const filePath = path.join(TEMP_DIR, path.basename(name)) // basename evita path traversal
    const content = typeof data === 'string' ? data : Buffer.from(data)
    await fs.writeFile(filePath, content)

    return filePath
  },
)

// lê um arquivo da pasta temp (ex.: o estado salvo do Mock). Sem arquivo = { ok: true, data: null }
ipcMain.handle('load-temp-file', async (_event, name: string) => {
  try {
    const data = await fs.readFile(path.join(TEMP_DIR, path.basename(name)), 'utf-8')
    return { ok: true, data: data.replace(/^\uFEFF/, '') }
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return { ok: true, data: null }
    return { ok: false, error: (e as Error).message }
  }
})

// ---------------------------------------------------------------
// Exportar / importar (diálogos nativos do sistema)
// ---------------------------------------------------------------
ipcMain.handle(
  'export-file',
  async (_event, { defaultName, data }: { defaultName: string; data: string }) => {
    try {
      const options = {
        title: tm('dlg.export'),
        defaultPath: defaultName,
        filters: [{ name: 'JSON', extensions: ['json'] }],
      }
      const r = win
        ? await dialog.showSaveDialog(win, options)
        : await dialog.showSaveDialog(options)
      if (r.canceled || !r.filePath) return { ok: false, canceled: true }

      await fs.writeFile(r.filePath, data, 'utf-8')
      return { ok: true, path: r.filePath }
    } catch (e) {
      return { ok: false, error: (e as Error).message }
    }
  },
)

ipcMain.handle('import-file', async () => {
  try {
    const options = {
      title: tm('dlg.import'),
      properties: ['openFile' as const],
      filters: [{ name: 'JSON', extensions: ['json'] }],
    }
    const r = win
      ? await dialog.showOpenDialog(win, options)
      : await dialog.showOpenDialog(options)
    if (r.canceled || r.filePaths.length === 0) return { ok: false, canceled: true }

    const text = await fs.readFile(r.filePaths[0], 'utf-8')
    return { ok: true, path: r.filePaths[0], data: text.replace(/^\uFEFF/, '') }
  } catch (e) {
    return { ok: false, error: (e as Error).message }
  }
})

// ---------------------------------------------------------------
// Cliente REST (aba Request)
//
// A requisição sai daqui, e não do renderer: assim não há CORS nem headers
// proibidos pelo navegador. Não passa pelo Python.
//
// Normalmente usa o fetch do Node. O fetch recusa GET com corpo (regra da
// especificação), então GET com corpo vai pelo módulo http/https do Node,
// como o Postman faz.
// ---------------------------------------------------------------
type HttpBody = { kind: 'text'; text: string } | { kind: 'form'; fields: [string, string][] } | null
type HttpRequest = {
  id: string
  method: string
  url: string
  headers: [string, string][]
  body: HttpBody
  timeoutMs?: number
}
type RawResponse = {
  status: number
  statusText: string
  url: string
  redirected: boolean
  headers: [string, string][]
  body: Buffer
}

const pendingHttp = new Map<string, AbortController>()
const MAX_TEXT = 10 * 1024 * 1024 // corpo de texto devolvido ao front (o resto é cortado)
const MAX_IMAGE = 15 * 1024 * 1024
const MAX_REDIRECTS = 20
const TEXT_TYPES = /text|json|xml|javascript|html|x-www-form-urlencoded|graphql|yaml|csv|event-stream/i

// corpo da requisição em bytes (form-data: o Response gera o multipart e o boundary)
async function encodeBody(body: HttpBody): Promise<{ data?: Buffer; contentType?: string }> {
  if (!body) return {}
  if (body.kind === 'text') return { data: Buffer.from(body.text, 'utf-8') }
  const fd = new FormData()
  for (const [k, v] of body.fields) fd.append(k, v)
  const r = new Response(fd)
  return { data: Buffer.from(await r.arrayBuffer()), contentType: r.headers.get('content-type') ?? undefined }
}

async function viaFetch(req: HttpRequest, signal: AbortSignal): Promise<RawResponse> {
  const headers = new Headers()
  for (const [k, v] of req.headers) headers.append(k, v)

  let body: string | FormData | undefined
  if (req.body?.kind === 'text') body = req.body.text
  if (req.body?.kind === 'form') {
    const fd = new FormData()
    for (const [k, v] of req.body.fields) fd.append(k, v)
    body = fd // o fetch gera o Content-Type com o boundary
  }

  const res = await fetch(req.url, {
    method: req.method,
    headers,
    body: ['GET', 'HEAD'].includes(req.method) ? undefined : body,
    signal,
    redirect: 'follow',
  })

  // set-cookie pode vir repetido: lê separadamente
  const out: [string, string][] = []
  res.headers.forEach((v, k) => {
    if (k !== 'set-cookie') out.push([k, v])
  })
  const cookies: string[] = (res.headers as unknown as { getSetCookie?: () => string[] }).getSetCookie?.() ?? []
  for (const c of cookies) out.push(['set-cookie', c])

  return {
    status: res.status,
    statusText: res.statusText,
    url: res.url,
    redirected: res.redirected,
    headers: out,
    body: Buffer.from(await res.arrayBuffer()),
  }
}

// GET com corpo: módulo http/https (segue redirecionamentos e descomprime gzip/br/deflate)
async function viaNodeHttp(req: HttpRequest, signal: AbortSignal): Promise<RawResponse> {
  const { data, contentType } = await encodeBody(req.body)
  const has = (name: string) => req.headers.some(([k]) => k.toLowerCase() === name)
  const baseHeaders: [string, string][] = [...req.headers]
  if (contentType && !has('content-type')) baseHeaders.push(['Content-Type', contentType])
  if (!has('accept-encoding')) baseHeaders.push(['Accept-Encoding', 'gzip, deflate, br'])

  let url = new URL(req.url)
  let method = req.method
  let body = data
  let redirected = false

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const headers = baseHeaders.filter(([k]) => k.toLowerCase() !== 'content-length')
    if (body) headers.push(['Content-Length', String(body.length)])

    const res = await new Promise<http.IncomingMessage>((resolve, reject) => {
      const lib = url.protocol === 'https:' ? https : http
      const r = lib.request(url, { method, headers: Object.fromEntries(groupHeaders(headers)), signal }, resolve)
      r.on('error', reject)
      r.end(body)
    })

    const status = res.statusCode ?? 0
    const location = res.headers.location
    if ([301, 302, 303, 307, 308].includes(status) && location) {
      res.resume() // descarta o corpo do redirecionamento
      url = new URL(location, url)
      redirected = true
      // 301/302/303: o navegador troca para GET sem corpo; 307/308 repetem igual
      if ([301, 302, 303].includes(status) && method !== 'GET' && method !== 'HEAD') method = 'GET'
      if ([301, 302, 303].includes(status)) body = undefined
      continue
    }

    const chunks: Buffer[] = []
    for await (const chunk of res) chunks.push(chunk as Buffer)
    const raw = Buffer.concat(chunks)
    const encoding = String(res.headers['content-encoding'] ?? '').toLowerCase()
    const decoded =
      encoding === 'gzip' ? zlib.gunzipSync(raw)
      : encoding === 'br' ? zlib.brotliDecompressSync(raw)
      : encoding === 'deflate' ? zlib.inflateSync(raw)
      : raw

    const out: [string, string][] = []
    for (let i = 0; i < res.rawHeaders.length; i += 2) out.push([res.rawHeaders[i].toLowerCase(), res.rawHeaders[i + 1]])
    return { status, statusText: res.statusMessage ?? '', url: url.toString(), redirected, headers: out, body: decoded }
  }
  throw new Error(tm('http.tooManyRedirects'))
}

// http.request quer um objeto: headers repetidos viram lista
function groupHeaders(list: [string, string][]) {
  const map = new Map<string, string[]>()
  for (const [k, v] of list) map.set(k, [...(map.get(k) ?? []), v])
  return [...map].map(([k, v]) => [k, v.length === 1 ? v[0] : v] as [string, string | string[]])
}

ipcMain.handle('http-request', async (_event, req: HttpRequest) => {
  const ctrl = new AbortController()
  pendingHttp.set(req.id, ctrl)
  const timer = setTimeout(() => ctrl.abort('timeout'), req.timeoutMs ?? 120_000)
  const started = performance.now()

  try {
    const getWithBody = req.method === 'GET' && !!req.body
    const res = getWithBody ? await viaNodeHttp(req, ctrl.signal) : await viaFetch(req, ctrl.signal)
    const time = Math.round(performance.now() - started)
    const buf = res.body

    const type = res.headers.find(([k]) => k === 'content-type')?.[1] ?? ''
    const isText = TEXT_TYPES.test(type) || (!type && !buf.subarray(0, 1024).includes(0))
    const out = isText
      ? { size: buf.length, text: buf.subarray(0, MAX_TEXT).toString('utf-8'), truncated: buf.length > MAX_TEXT }
      : {
          size: buf.length,
          binary: true,
          base64: /^image\//i.test(type) && buf.length <= MAX_IMAGE ? buf.toString('base64') : undefined,
        }

    return {
      ok: true,
      status: res.status,
      statusText: res.statusText,
      url: res.url,
      redirected: res.redirected,
      headers: res.headers,
      body: out,
      time,
    }
  } catch (e) {
    if (ctrl.signal.aborted) {
      if (ctrl.signal.reason === 'timeout') return { ok: false, error: tm('http.timeout') }
      return { ok: false, canceled: true }
    }
    const err = e as Error & { code?: string; cause?: { code?: string; message?: string } }
    const cause = err.cause ? ` (${err.cause.code ?? ''} ${err.cause.message ?? ''})`.replace('( ', '(') : ''
    return { ok: false, error: `${err.message}${cause}` }
  } finally {
    clearTimeout(timer)
    pendingHttp.delete(req.id)
  }
})

ipcMain.handle('http-cancel', (_event, id: string) => {
  pendingHttp.get(id)?.abort('canceled')
  return { ok: true }
})

// ---------------------------------------------------------------
// mitmproxy
//
// Só existe UM proxy por vez (o modo "local" do mitmproxy aceita um único
// redirecionador por processo). `owner` diz quem iniciou: a aba Mock
// (aplica as regras do JSON) ou a aba Watch (só observa o tráfego).
// ---------------------------------------------------------------

const WATCH_PREFIX = '@@MOCKXY@@' // prefixo das linhas que o Watch.py/Block.py escrevem no stdout

const SCRIPTS: Record<Owner, string> = { mock: 'Proxy.py', watch: 'Watch.py', block: 'Block.py' }

// dev: pasta do projeto / produção: pasta resources do app empacotado
function mitmDir() {
  return app.isPackaged
    ? path.join(process.resourcesPath, 'mitm')
    : path.join(process.env.APP_ROOT!, 'resources', 'mitm')
}

// usa o mitmdump empacotado em resources/mitm/bin (npm run mitm:fetch);
// se não existir (ex.: dev sem baixar), cai no mitmdump do PATH
function mitmdumpPath() {
  const bundled = path.join(mitmDir(), 'bin', MITMDUMP_EXE)
  return existsSync(bundled) ? bundled : MITMDUMP_EXE
}

function send(channel: string, payload: unknown) {
  if (win && !win.isDestroyed()) win.webContents.send(channel, payload)
}

const publicStatus = () => ({ running: !!current, owner: current?.owner ?? null })

ipcMain.handle('get-proxy-status', () => publicStatus())

ipcMain.handle(
  'start-proxy',
  async (
    _event,
    { owner, jsonPath, processes = [] }:
      { owner: Owner; jsonPath?: string; processes?: string[] },
  ) => {
    if (current) {
      if (current.owner === owner) return { ok: true, alreadyRunning: true }
      return {
        ok: false,
        error: tm('proxy.inUse'),
      }
    }

    if (owner === 'mock' && !jsonPath) return { ok: false, error: tm('proxy.noRules') }

    // limpa os nomes: tira espaços, vazios e ".exe"
    const names = processes
      .map((p) => p.trim().replace(/\.exe$/i, ''))
      .filter(Boolean)

    // o firewall precisa de alvo explícito: bloquear "todos" derrubaria a internet da máquina inteira
    if (owner === 'block' && names.length === 0) {
      return { ok: false, error: tm('proxy.noApps') }
    }

    // sem nomes = todos os aplicativos da máquina
    const args = [
      '-s', path.join(mitmDir(), SCRIPTS[owner]),
      '--mode', names.length > 0 ? `local:${names.join(',')}` : 'local',
    ]
    if (owner !== 'mock') args.push('--set', 'flow_detail=0') // Watch.py/Block.py já reportam cada fluxo
    // "lazy": só conecta ao servidor depois de ler a requisição. Assim:
    //  - Watch: uma requisição cujo servidor não responde/recusa ainda aparece na lista (como erro);
    //    com o padrão ("eager") a conexão caía antes e nada era registrado.
    //  - Mock: responde mesmo que o servidor real esteja fora do ar (nem tenta conectar).
    if (owner !== 'block') args.push('--set', 'connection_strategy=lazy')
    // integrações antigas só falam TLS 1.0 com o proxy (o padrão do mitmproxy é 1.2)
    if (owner !== 'block') args.push('--set', 'tls_version_client_min=TLS1')

    const env = { ...process.env }
    if (jsonPath) env.MOCKXY_JSON = jsonPath // o python lê o JSON por aqui

    const proc = spawn(mitmdumpPath(), args, {
      env,
      windowsHide: true, // sem janela de console no Windows
    })
    const me: Running = { proc, owner, stopping: false, tail: [] }
    current = me

    const remember = (line: string) => {
      me.tail.push(line)
      if (me.tail.length > 8) me.tail.shift()
    }

    // stdout: linhas com o prefixo são eventos do Watch; o resto é log do mitmproxy
    let buffer = ''
    proc.stdout?.on('data', (chunk) => {
      buffer += chunk.toString()
      const lines = buffer.split('\n')
      buffer = lines.pop() ?? ''
      for (const raw of lines) {
        const line = raw.trimEnd()
        if (!line) continue
        if (line.startsWith(WATCH_PREFIX)) {
          try {
            const ev = JSON.parse(line.slice(WATCH_PREFIX.length))
            send(ev.type === 'blocked' ? 'block-event' : 'watch-event', ev)
          } catch {
            console.error('[mitm] evento inválido:', line.slice(0, 200))
          }
        } else {
          console.log('[mitm]', line)
          remember(line)
        }
      }
    })
    proc.stderr?.on('data', (d) => {
      const text = d.toString().trimEnd()
      console.error('[mitm]', text)
      text.split('\n').forEach((l: string) => l.trim() && remember(l.trim()))
    })

    proc.on('exit', (code) => {
      if (current !== me) return
      current = null
      // queda inesperada: avisa o front com o final do log para dar contexto
      const unexpected = !me.stopping
      send('proxy-status', {
        ...publicStatus(),
        exit: unexpected ? { owner, code, message: me.tail.join('\n'), at: Date.now() } : undefined,
      })
    })

    return new Promise((resolve) => {
      proc.once('error', (err: NodeJS.ErrnoException) => {
        if (current === me) current = null
        resolve({
          ok: false,
          error:
            err.code === 'ENOENT'
              ? tm('proxy.noMitmdump')
              : err.message,
        })
      })
      proc.once('spawn', () => {
        send('proxy-status', publicStatus())
        resolve({ ok: true })
      })
    })
  },
)

ipcMain.handle('stop-proxy', async () => {
  await stopMitm() // só responde depois que o processo saiu (permite parar e iniciar em seguida)
  return { ok: true }
})

function stopMitm(): Promise<void> {
  const me = current
  if (!me?.proc.pid) return Promise.resolve()
  me.stopping = true // o handler de "exit" publica o novo status

  const exited = new Promise<void>((resolve) => {
    if (me.proc.exitCode !== null) return resolve()
    me.proc.once('exit', () => resolve())
    setTimeout(resolve, 3000) // não trava se o processo não responder
  })

  if (process.platform === 'win32') {
    // /T mata a árvore inteira (o mitmdump pode criar subprocessos)
    try { execSync(`taskkill /pid ${me.proc.pid} /T /F`) } catch {}
  } else {
    me.proc.kill('SIGTERM')
  }
  return exited
}

// ---------------------------------------------------------------
// Certificado da CA do mitmproxy
//
// O mitmdump gera a CA em ~/.mitmproxy na primeira execução. Para o HTTPS ser
// interceptado sem erro, ela precisa estar em "Autoridades de Certificação Raiz
// Confiáveis" do Windows, no repositório da máquina: serviços (LocalSystem) não
// enxergam o do usuário. Instalar exige administrador.
// ---------------------------------------------------------------
const CA_FILE = path.join(os.homedir(), '.mitmproxy', 'mitmproxy-ca-cert.cer')

const run = (file: string, args: string[]) =>
  new Promise<{ code: number; out: string }>((resolve) => {
    execFile(file, args, { windowsHide: true }, (err, stdout, stderr) =>
      resolve({ code: err ? (typeof err.code === 'number' ? err.code : 1) : 0, out: `${stdout}${stderr}` }),
    )
  })

// impressão digital (SHA-1) do certificado, para saber se ESTA CA já está instalada
// (calculada aqui: a saída do certutil muda com o idioma do Windows)
async function caThumbprint(): Promise<string | null> {
  try {
    const cert = new X509Certificate(await fs.readFile(CA_FILE))
    return cert.fingerprint.replace(/:/g, '').toLowerCase()
  } catch {
    return null
  }
}

ipcMain.handle('cert-status', async () => {
  if (process.platform !== 'win32') return { supported: false }
  if (!existsSync(CA_FILE)) return { supported: true, exists: false, installed: false }
  const thumb = await caThumbprint()
  if (!thumb) return { supported: true, exists: true, installed: false }
  const r = await run('certutil', ['-verifystore', 'Root', thumb])
  return { supported: true, exists: true, installed: r.code === 0 }
})

ipcMain.handle('install-cert', async () => {
  if (process.platform !== 'win32') return { ok: false, error: tm('cert.windowsOnly') }
  if (!existsSync(CA_FILE)) return { ok: false, error: tm('cert.notYet') }
  const r = await run('certutil', ['-addstore', 'Root', CA_FILE])
  return r.code === 0 ? { ok: true } : { ok: false, error: r.out.trim() || tm('cert.exitCode', { code: r.code }) }
})

// ---------------------------------------------------------------
// Limpeza ao sair (um único listener, síncrono)
// ---------------------------------------------------------------
app.on('before-quit', () => {
  stopMitm()
})

// ---------------------------------------------------------------
// Janela
// ---------------------------------------------------------------
function createWindow() {
  win = new BrowserWindow({
    title: APP_NAME,
    icon: path.join(process.env.VITE_PUBLIC!, 'app-icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  })

  win.menuBarVisible = false
  win.setMinimumSize(700, 700)
  
  win.webContents.on('did-finish-load', () => {
    win?.webContents.send('main-process-message', new Date().toLocaleString())
  })

  if (VITE_DEV_SERVER_URL) {
    win.loadURL(VITE_DEV_SERVER_URL)
    // win.webContents.openDevTools() // remova quando não precisar mais
  } else {
    win.loadFile(path.join(RENDERER_DIST, 'index.html'))
  }
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
    win = null
  }
})

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow()
  }
})

app.whenReady().then(createWindow)
