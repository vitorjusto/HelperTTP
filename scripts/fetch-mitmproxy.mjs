// Baixa o mitmdump "standalone" (não precisa de Python) para resources/mitm/bin,
// que o electron-builder copia para dentro do instalador.
//
//   npm run mitm:fetch                      -> baixa a versão padrão (se ainda não tiver)
//   npm run mitm:fetch -- --force           -> baixa de novo
//   npm run mitm:fetch -- --version 12.3.1  -> outra versão
//   npm run mitm:fetch -- --from "C:\Program Files\mitmproxy\bin"
//        -> copia de uma instalação local do mitmproxy (sobe mais rápido que o standalone)
//   npm run mitm:fetch -- --zip C:\Downloads\mitmproxy-12.3.1-windows-x86_64.zip
//        -> usa um zip que você já baixou manualmente
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const DEFAULT_VERSION = '12.3.1'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const binDir = path.join(root, 'resources', 'mitm', 'bin')
const exe = process.platform === 'win32' ? 'mitmdump.exe' : 'mitmdump'
const target = path.join(binDir, exe)

const argv = process.argv.slice(2)
const opt = (name) => {
  const i = argv.indexOf(`--${name}`)
  return i >= 0 ? argv[i + 1] : undefined
}
const force = argv.includes('--force')
const version = opt('version') ?? process.env.MITM_VERSION ?? DEFAULT_VERSION
const from = opt('from')
const zipArg = opt('zip')

const log = (...a) => console.log('[mitm]', ...a)
const die = (msg) => {
  console.error(`\n[mitm] ERRO: ${msg}\n`)
  process.exit(1)
}

if (fs.existsSync(target) && !force && !from && !zipArg) {
  log(`já existe: ${path.relative(root, target)} (use --force para baixar de novo)`)
  process.exit(0)
}

const PLATFORM = { win32: 'windows-x86_64', linux: 'linux-x86_64', darwin: 'macos-universal' }[process.platform]
if (!PLATFORM) die(`plataforma não suportada: ${process.platform}`)

// acha o mitmdump dentro de uma pasta (o zip pode ter subpastas)
function findExe(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name)
    if (e.isFile() && e.name.toLowerCase() === exe) return p
    if (e.isDirectory()) {
      const hit = findExe(p)
      if (hit) return hit
    }
  }
  return null
}

function extract(zip, dest) {
  fs.mkdirSync(dest, { recursive: true })
  if (process.platform === 'win32') {
    execFileSync('powershell', ['-NoProfile', '-Command', `Expand-Archive -LiteralPath '${zip}' -DestinationPath '${dest}' -Force`], { stdio: 'inherit' })
  } else if (zip.endsWith('.tar.gz')) {
    execFileSync('tar', ['-xzf', zip, '-C', dest], { stdio: 'inherit' })
  } else {
    execFileSync('unzip', ['-q', '-o', zip, '-d', dest], { stdio: 'inherit' })
  }
}

// copia a pasta onde está o mitmdump para resources/mitm/bin.
// Instalações "onedir" têm o exe + _internal/; o standalone é um exe só.
function install(srcDir) {
  const found = findExe(srcDir)
  if (!found) die(`não encontrei ${exe} em ${srcDir}`)
  fs.rmSync(binDir, { recursive: true, force: true })
  fs.cpSync(path.dirname(found), binDir, { recursive: true })
  // só usamos o mitmdump: tira mitmproxy/mitmweb para o instalador ficar menor
  for (const extra of ['mitmproxy', 'mitmweb']) {
    for (const name of [extra, `${extra}.exe`]) fs.rmSync(path.join(binDir, name), { force: true })
  }
  if (process.platform !== 'win32') fs.chmodSync(target, 0o755)
  log(`pronto: ${path.relative(root, target)}`)
  try {
    log(execFileSync(target, ['--version'], { encoding: 'utf-8', timeout: 120_000 }).split('\n')[0])
  } catch {
    log('(não consegui rodar --version para conferir, mas o arquivo foi copiado)')
  }
}

if (from) {
  if (!fs.existsSync(from)) die(`pasta não encontrada: ${from}`)
  log(`copiando de ${from}`)
  install(from)
  process.exit(0)
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'helperttp-mitm-'))
try {
  let zip = zipArg
  if (!zip) {
    const ext = process.platform === 'win32' ? 'zip' : 'tar.gz'
    const file = `mitmproxy-${version}-${PLATFORM}.${ext}`
    const url = `https://downloads.mitmproxy.org/${version}/${file}`
    log(`baixando ${url}`)
    const res = await fetch(url)
    if (!res.ok) {
      die(
        `download falhou (HTTP ${res.status}).\n` +
          `  Baixe manualmente o arquivo "${file}" em https://mitmproxy.org/downloads/\n` +
          `  e rode: npm run mitm:fetch -- --zip "<caminho do arquivo>"`,
      )
    }
    zip = path.join(tmp, file)
    fs.writeFileSync(zip, Buffer.from(await res.arrayBuffer()))
    log(`baixado (${(fs.statSync(zip).size / 1024 / 1024).toFixed(1)} MB)`)
  }
  if (!fs.existsSync(zip)) die(`arquivo não encontrado: ${zip}`)
  const out = path.join(tmp, 'x')
  extract(path.resolve(zip), out)
  install(out)
} finally {
  fs.rmSync(tmp, { recursive: true, force: true })
}
