import { app, ipcMain, dialog, BrowserWindow } from "electron";
import { fileURLToPath } from "node:url";
import { spawn, execSync, execFile } from "node:child_process";
import { existsSync, cpSync } from "node:fs";
import os from "node:os";
import { X509Certificate } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import http from "node:http";
import https from "node:https";
import zlib from "node:zlib";
const __dirname$1 = path.dirname(fileURLToPath(import.meta.url));
const APP_NAME = "HelperTTP";
app.setName(APP_NAME);
if (process.platform === "win32") app.setAppUserModelId("com.helperttp.app");
{
  const userData = path.join(app.getPath("appData"), APP_NAME);
  const legacy = ["Mockxy", "mockxy"].map((n) => path.join(app.getPath("appData"), n)).find((p) => existsSync(p));
  if (!existsSync(userData) && legacy) {
    try {
      cpSync(legacy, userData, { recursive: true });
    } catch {
    }
  }
  app.setPath("userData", userData);
}
process.env.APP_ROOT = path.join(__dirname$1, "..");
const VITE_DEV_SERVER_URL = process.env["VITE_DEV_SERVER_URL"];
const MAIN_DIST = path.join(process.env.APP_ROOT, "dist-electron");
const RENDERER_DIST = path.join(process.env.APP_ROOT, "dist");
process.env.VITE_PUBLIC = VITE_DEV_SERVER_URL ? path.join(process.env.APP_ROOT, "public") : RENDERER_DIST;
let win;
let current = null;
const MAIN_STRINGS = {
  "dlg.export": ["Export", "Exportar"],
  "dlg.import": ["Import", "Importar"],
  "http.timeout": ["Timed out: the server did not respond.", "Tempo esgotado: o servidor não respondeu."],
  "http.tooManyRedirects": ["Too many redirects.", "Redirecionamentos demais."],
  "proxy.inUse": ["The proxy is already in use by another tab. Stop it before starting this one.", "O proxy já está em uso por outra aba. Pare-o antes de iniciar este."],
  "proxy.noRules": ["Rules file not provided.", "Arquivo de regras não informado."],
  "proxy.noApps": ["Add at least one application to block.", "Informe ao menos um aplicativo para bloquear."],
  "proxy.noMitmdump": ['mitmdump not found. Run "npm run mitm:fetch" (or install mitmproxy and add it to PATH).', 'mitmdump não encontrado. Rode "npm run mitm:fetch" (ou instale o mitmproxy e adicione ao PATH).'],
  "cert.windowsOnly": ["Available on Windows only.", "Disponível só no Windows."],
  "cert.notYet": ["Certificate not generated yet. Start the proxy once.", "Certificado ainda não gerado. Inicie o proxy uma vez."],
  "cert.exitCode": ["certutil exited with code {code}", "certutil saiu com código {code}"]
};
let lang = "en";
function tm(key, vars) {
  var _a;
  let text = ((_a = MAIN_STRINGS[key]) == null ? void 0 : _a[lang === "pt" ? 1 : 0]) ?? key;
  if (vars) text = text.replace(/\{(\w+)\}/g, (all, k) => vars[k] != null ? String(vars[k]) : all);
  return text;
}
ipcMain.handle("set-language", (_event, value) => {
  lang = value === "pt" ? "pt" : "en";
  return { ok: true };
});
const TEMP_DIR = path.join(app.getPath("userData"), "temp");
const MITMDUMP_EXE = process.platform === "win32" ? "mitmdump.exe" : "mitmdump";
ipcMain.handle(
  "save-temp-file",
  async (_event, { name, data }) => {
    await fs.mkdir(TEMP_DIR, { recursive: true });
    const filePath = path.join(TEMP_DIR, path.basename(name));
    const content = typeof data === "string" ? data : Buffer.from(data);
    await fs.writeFile(filePath, content);
    return filePath;
  }
);
ipcMain.handle("load-temp-file", async (_event, name) => {
  try {
    const data = await fs.readFile(path.join(TEMP_DIR, path.basename(name)), "utf-8");
    return { ok: true, data: data.replace(/^\uFEFF/, "") };
  } catch (e) {
    if (e.code === "ENOENT") return { ok: true, data: null };
    return { ok: false, error: e.message };
  }
});
ipcMain.handle(
  "export-file",
  async (_event, { defaultName, data }) => {
    try {
      const options = {
        title: tm("dlg.export"),
        defaultPath: defaultName,
        filters: [{ name: "JSON", extensions: ["json"] }]
      };
      const r = win ? await dialog.showSaveDialog(win, options) : await dialog.showSaveDialog(options);
      if (r.canceled || !r.filePath) return { ok: false, canceled: true };
      await fs.writeFile(r.filePath, data, "utf-8");
      return { ok: true, path: r.filePath };
    } catch (e) {
      return { ok: false, error: e.message };
    }
  }
);
ipcMain.handle("import-file", async () => {
  try {
    const options = {
      title: tm("dlg.import"),
      properties: ["openFile"],
      filters: [{ name: "JSON", extensions: ["json"] }]
    };
    const r = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options);
    if (r.canceled || r.filePaths.length === 0) return { ok: false, canceled: true };
    const text = await fs.readFile(r.filePaths[0], "utf-8");
    return { ok: true, path: r.filePaths[0], data: text.replace(/^\uFEFF/, "") };
  } catch (e) {
    return { ok: false, error: e.message };
  }
});
const pendingHttp = /* @__PURE__ */ new Map();
const MAX_TEXT = 10 * 1024 * 1024;
const MAX_IMAGE = 15 * 1024 * 1024;
const MAX_REDIRECTS = 20;
const TEXT_TYPES = /text|json|xml|javascript|html|x-www-form-urlencoded|graphql|yaml|csv|event-stream/i;
async function encodeBody(body) {
  if (!body) return {};
  if (body.kind === "text") return { data: Buffer.from(body.text, "utf-8") };
  const fd = new FormData();
  for (const [k, v] of body.fields) fd.append(k, v);
  const r = new Response(fd);
  return { data: Buffer.from(await r.arrayBuffer()), contentType: r.headers.get("content-type") ?? void 0 };
}
async function viaFetch(req, signal) {
  var _a, _b, _c, _d;
  const headers = new Headers();
  for (const [k, v] of req.headers) headers.append(k, v);
  let body;
  if (((_a = req.body) == null ? void 0 : _a.kind) === "text") body = req.body.text;
  if (((_b = req.body) == null ? void 0 : _b.kind) === "form") {
    const fd = new FormData();
    for (const [k, v] of req.body.fields) fd.append(k, v);
    body = fd;
  }
  const res = await fetch(req.url, {
    method: req.method,
    headers,
    body: ["GET", "HEAD"].includes(req.method) ? void 0 : body,
    signal,
    redirect: "follow"
  });
  const out = [];
  res.headers.forEach((v, k) => {
    if (k !== "set-cookie") out.push([k, v]);
  });
  const cookies = ((_d = (_c = res.headers).getSetCookie) == null ? void 0 : _d.call(_c)) ?? [];
  for (const c of cookies) out.push(["set-cookie", c]);
  return {
    status: res.status,
    statusText: res.statusText,
    url: res.url,
    redirected: res.redirected,
    headers: out,
    body: Buffer.from(await res.arrayBuffer())
  };
}
async function viaNodeHttp(req, signal) {
  const { data, contentType } = await encodeBody(req.body);
  const has = (name) => req.headers.some(([k]) => k.toLowerCase() === name);
  const baseHeaders = [...req.headers];
  if (contentType && !has("content-type")) baseHeaders.push(["Content-Type", contentType]);
  if (!has("accept-encoding")) baseHeaders.push(["Accept-Encoding", "gzip, deflate, br"]);
  let url = new URL(req.url);
  let method = req.method;
  let body = data;
  let redirected = false;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const headers = baseHeaders.filter(([k]) => k.toLowerCase() !== "content-length");
    if (body) headers.push(["Content-Length", String(body.length)]);
    const res = await new Promise((resolve, reject) => {
      const lib = url.protocol === "https:" ? https : http;
      const r = lib.request(url, { method, headers: Object.fromEntries(groupHeaders(headers)), signal }, resolve);
      r.on("error", reject);
      r.end(body);
    });
    const status = res.statusCode ?? 0;
    const location = res.headers.location;
    if ([301, 302, 303, 307, 308].includes(status) && location) {
      res.resume();
      url = new URL(location, url);
      redirected = true;
      if ([301, 302, 303].includes(status) && method !== "GET" && method !== "HEAD") method = "GET";
      if ([301, 302, 303].includes(status)) body = void 0;
      continue;
    }
    const chunks = [];
    for await (const chunk of res) chunks.push(chunk);
    const raw = Buffer.concat(chunks);
    const encoding = String(res.headers["content-encoding"] ?? "").toLowerCase();
    const decoded = encoding === "gzip" ? zlib.gunzipSync(raw) : encoding === "br" ? zlib.brotliDecompressSync(raw) : encoding === "deflate" ? zlib.inflateSync(raw) : raw;
    const out = [];
    for (let i = 0; i < res.rawHeaders.length; i += 2) out.push([res.rawHeaders[i].toLowerCase(), res.rawHeaders[i + 1]]);
    return { status, statusText: res.statusMessage ?? "", url: url.toString(), redirected, headers: out, body: decoded };
  }
  throw new Error(tm("http.tooManyRedirects"));
}
function groupHeaders(list) {
  const map = /* @__PURE__ */ new Map();
  for (const [k, v] of list) map.set(k, [...map.get(k) ?? [], v]);
  return [...map].map(([k, v]) => [k, v.length === 1 ? v[0] : v]);
}
ipcMain.handle("http-request", async (_event, req) => {
  var _a;
  const ctrl = new AbortController();
  pendingHttp.set(req.id, ctrl);
  const timer = setTimeout(() => ctrl.abort("timeout"), req.timeoutMs ?? 12e4);
  const started = performance.now();
  try {
    const getWithBody = req.method === "GET" && !!req.body;
    const res = getWithBody ? await viaNodeHttp(req, ctrl.signal) : await viaFetch(req, ctrl.signal);
    const time = Math.round(performance.now() - started);
    const buf = res.body;
    const type = ((_a = res.headers.find(([k]) => k === "content-type")) == null ? void 0 : _a[1]) ?? "";
    const isText = TEXT_TYPES.test(type) || !type && !buf.subarray(0, 1024).includes(0);
    const out = isText ? { size: buf.length, text: buf.subarray(0, MAX_TEXT).toString("utf-8"), truncated: buf.length > MAX_TEXT } : {
      size: buf.length,
      binary: true,
      base64: /^image\//i.test(type) && buf.length <= MAX_IMAGE ? buf.toString("base64") : void 0
    };
    return {
      ok: true,
      status: res.status,
      statusText: res.statusText,
      url: res.url,
      redirected: res.redirected,
      headers: res.headers,
      body: out,
      time
    };
  } catch (e) {
    if (ctrl.signal.aborted) {
      if (ctrl.signal.reason === "timeout") return { ok: false, error: tm("http.timeout") };
      return { ok: false, canceled: true };
    }
    const err = e;
    const cause = err.cause ? ` (${err.cause.code ?? ""} ${err.cause.message ?? ""})`.replace("( ", "(") : "";
    return { ok: false, error: `${err.message}${cause}` };
  } finally {
    clearTimeout(timer);
    pendingHttp.delete(req.id);
  }
});
ipcMain.handle("http-cancel", (_event, id) => {
  var _a;
  (_a = pendingHttp.get(id)) == null ? void 0 : _a.abort("canceled");
  return { ok: true };
});
const WATCH_PREFIX = "@@MOCKXY@@";
const SCRIPTS = { mock: "Proxy.py", watch: "Watch.py", block: "Block.py" };
function mitmDir() {
  return app.isPackaged ? path.join(process.resourcesPath, "mitm") : path.join(process.env.APP_ROOT, "resources", "mitm");
}
function mitmdumpPath() {
  const bundled = path.join(mitmDir(), "bin", MITMDUMP_EXE);
  return existsSync(bundled) ? bundled : MITMDUMP_EXE;
}
function send(channel, payload) {
  if (win && !win.isDestroyed()) win.webContents.send(channel, payload);
}
const publicStatus = () => ({ running: !!current, owner: (current == null ? void 0 : current.owner) ?? null });
ipcMain.handle("get-proxy-status", () => publicStatus());
ipcMain.handle(
  "start-proxy",
  async (_event, { owner, jsonPath, processes = [] }) => {
    var _a, _b;
    if (current) {
      if (current.owner === owner) return { ok: true, alreadyRunning: true };
      return {
        ok: false,
        error: tm("proxy.inUse")
      };
    }
    if (owner === "mock" && !jsonPath) return { ok: false, error: tm("proxy.noRules") };
    const names = processes.map((p) => p.trim().replace(/\.exe$/i, "")).filter(Boolean);
    if (owner === "block" && names.length === 0) {
      return { ok: false, error: tm("proxy.noApps") };
    }
    const args = [
      "-s",
      path.join(mitmDir(), SCRIPTS[owner]),
      "--mode",
      names.length > 0 ? `local:${names.join(",")}` : "local"
    ];
    if (owner !== "mock") args.push("--set", "flow_detail=0");
    if (owner !== "block") args.push("--set", "connection_strategy=lazy");
    if (owner !== "block") args.push("--set", "tls_version_client_min=TLS1");
    const env = { ...process.env };
    if (jsonPath) env.MOCKXY_JSON = jsonPath;
    const proc = spawn(mitmdumpPath(), args, {
      env,
      windowsHide: true
      // sem janela de console no Windows
    });
    const me = { proc, owner, stopping: false, tail: [] };
    current = me;
    const remember = (line) => {
      me.tail.push(line);
      if (me.tail.length > 8) me.tail.shift();
    };
    let buffer = "";
    (_a = proc.stdout) == null ? void 0 : _a.on("data", (chunk) => {
      buffer += chunk.toString();
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const raw of lines) {
        const line = raw.trimEnd();
        if (!line) continue;
        if (line.startsWith(WATCH_PREFIX)) {
          try {
            const ev = JSON.parse(line.slice(WATCH_PREFIX.length));
            send(ev.type === "blocked" ? "block-event" : "watch-event", ev);
          } catch {
            console.error("[mitm] evento inválido:", line.slice(0, 200));
          }
        } else {
          console.log("[mitm]", line);
          remember(line);
        }
      }
    });
    (_b = proc.stderr) == null ? void 0 : _b.on("data", (d) => {
      const text = d.toString().trimEnd();
      console.error("[mitm]", text);
      text.split("\n").forEach((l) => l.trim() && remember(l.trim()));
    });
    proc.on("exit", (code) => {
      if (current !== me) return;
      current = null;
      const unexpected = !me.stopping;
      send("proxy-status", {
        ...publicStatus(),
        exit: unexpected ? { owner, code, message: me.tail.join("\n"), at: Date.now() } : void 0
      });
    });
    return new Promise((resolve) => {
      proc.once("error", (err) => {
        if (current === me) current = null;
        resolve({
          ok: false,
          error: err.code === "ENOENT" ? tm("proxy.noMitmdump") : err.message
        });
      });
      proc.once("spawn", () => {
        send("proxy-status", publicStatus());
        resolve({ ok: true });
      });
    });
  }
);
ipcMain.handle("stop-proxy", async () => {
  await stopMitm();
  return { ok: true };
});
function stopMitm() {
  const me = current;
  if (!(me == null ? void 0 : me.proc.pid)) return Promise.resolve();
  me.stopping = true;
  const exited = new Promise((resolve) => {
    if (me.proc.exitCode !== null) return resolve();
    me.proc.once("exit", () => resolve());
    setTimeout(resolve, 3e3);
  });
  if (process.platform === "win32") {
    try {
      execSync(`taskkill /pid ${me.proc.pid} /T /F`);
    } catch {
    }
  } else {
    me.proc.kill("SIGTERM");
  }
  return exited;
}
const CA_FILE = path.join(os.homedir(), ".mitmproxy", "mitmproxy-ca-cert.cer");
const run = (file, args) => new Promise((resolve) => {
  execFile(
    file,
    args,
    { windowsHide: true },
    (err, stdout, stderr) => resolve({ code: err ? typeof err.code === "number" ? err.code : 1 : 0, out: `${stdout}${stderr}` })
  );
});
async function caThumbprint() {
  try {
    const cert = new X509Certificate(await fs.readFile(CA_FILE));
    return cert.fingerprint.replace(/:/g, "").toLowerCase();
  } catch {
    return null;
  }
}
ipcMain.handle("cert-status", async () => {
  if (process.platform !== "win32") return { supported: false };
  if (!existsSync(CA_FILE)) return { supported: true, exists: false, installed: false };
  const thumb = await caThumbprint();
  if (!thumb) return { supported: true, exists: true, installed: false };
  const r = await run("certutil", ["-verifystore", "Root", thumb]);
  return { supported: true, exists: true, installed: r.code === 0 };
});
ipcMain.handle("install-cert", async () => {
  if (process.platform !== "win32") return { ok: false, error: tm("cert.windowsOnly") };
  if (!existsSync(CA_FILE)) return { ok: false, error: tm("cert.notYet") };
  const r = await run("certutil", ["-addstore", "Root", CA_FILE]);
  return r.code === 0 ? { ok: true } : { ok: false, error: r.out.trim() || tm("cert.exitCode", { code: r.code }) };
});
app.on("before-quit", () => {
  stopMitm();
});
function createWindow() {
  win = new BrowserWindow({
    title: APP_NAME,
    icon: path.join(process.env.VITE_PUBLIC, "app-icon.png"),
    webPreferences: {
      preload: path.join(__dirname$1, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });
  win.menuBarVisible = false;
  win.setMinimumSize(700, 700);
  win.webContents.on("did-finish-load", () => {
    win == null ? void 0 : win.webContents.send("main-process-message", (/* @__PURE__ */ new Date()).toLocaleString());
  });
  if (VITE_DEV_SERVER_URL) {
    win.loadURL(VITE_DEV_SERVER_URL);
  } else {
    win.loadFile(path.join(RENDERER_DIST, "index.html"));
  }
}
app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
    win = null;
  }
});
app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});
app.whenReady().then(createWindow);
export {
  APP_NAME,
  MAIN_DIST,
  RENDERER_DIST,
  VITE_DEV_SERVER_URL
};
