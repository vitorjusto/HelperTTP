import { app, BrowserWindow, dialog, ipcMain } from 'electron'
import { fileURLToPath } from 'node:url'
import { spawn, execSync, ChildProcess } from 'node:child_process'
import fs from 'node:fs/promises' // mkdir, writeFile, rm (com await)
import path from 'node:path'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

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

const TEMP_DIR = path.join(app.getPath('userData'), 'Mockxy')
const MITMDUMP = process.platform === 'win32' ? 'mitmdump.exe' : 'mitmdump'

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

// ---------------------------------------------------------------
// Exportar / importar (diálogos nativos do sistema)
// ---------------------------------------------------------------
ipcMain.handle(
  'export-file',
  async (_event, { defaultName, data }: { defaultName: string; data: string }) => {
    try {
      const options = {
        title: 'Exportar',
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
      title: 'Importar',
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
// mitmproxy
//
// Só existe UM proxy por vez (o modo "local" do mitmproxy aceita um único
// redirecionador por processo). `owner` diz quem iniciou: a aba Mock
// (aplica as regras do JSON) ou a aba Watch (só observa o tráfego).
// ---------------------------------------------------------------

const WATCH_PREFIX = '@@MOCKXY@@' // prefixo das linhas que o Watch.py/Block.py escrevem no stdout

const SCRIPTS: Record<Owner, string> = { mock: 'Proxy.py', watch: 'Watch.py', block: 'Block.py' }
const LABELS: Record<Owner, string> = { mock: 'Mock', watch: 'Watch', block: 'Block' }

// dev: pasta do projeto / produção: pasta resources do app empacotado
function mitmDir() {
  return app.isPackaged
    ? path.join(process.resourcesPath, 'mitm')
    : path.join(process.env.APP_ROOT!, 'resources', 'mitm')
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
        error: `O proxy já está em uso pela aba ${LABELS[current.owner]}. Pare-o antes de iniciar este.`,
      }
    }

    if (owner === 'mock' && !jsonPath) return { ok: false, error: 'Arquivo de regras não informado.' }

    // limpa os nomes: tira espaços, vazios e ".exe"
    const names = processes
      .map((p) => p.trim().replace(/\.exe$/i, ''))
      .filter(Boolean)

    // o firewall precisa de alvo explícito: bloquear "todos" derrubaria a internet da máquina inteira
    if (owner === 'block' && names.length === 0) {
      return { ok: false, error: 'Informe ao menos um aplicativo para bloquear.' }
    }

    // sem nomes = todos os aplicativos da máquina
    const args = [
      '-s', path.join(mitmDir(), SCRIPTS[owner]),
      '--mode', names.length > 0 ? `local:${names.join(',')}` : 'local',
    ]
    if (owner !== 'mock') args.push('--set', 'flow_detail=0') // Watch.py/Block.py já reportam cada fluxo

    const env = { ...process.env }
    if (jsonPath) env.MOCKXY_JSON = jsonPath // o python lê o JSON por aqui

    const proc = spawn(MITMDUMP, args, {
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
              ? 'mitmdump não encontrado. Instale o mitmproxy e adicione ao PATH.'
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
    icon: path.join(process.env.VITE_PUBLIC!, 'electron-vite.svg'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  })

  win.webContents.on('did-finish-load', () => {
    win?.webContents.send('main-process-message', new Date().toLocaleString())
  })

  if (VITE_DEV_SERVER_URL) {
    win.loadURL(VITE_DEV_SERVER_URL)
    win.webContents.openDevTools() // remova quando não precisar mais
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
