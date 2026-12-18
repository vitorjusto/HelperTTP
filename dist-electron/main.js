import { app, ipcMain, dialog, BrowserWindow } from "electron";
import { fileURLToPath } from "node:url";
import { spawn, execSync } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
const __dirname$1 = path.dirname(fileURLToPath(import.meta.url));
process.env.APP_ROOT = path.join(__dirname$1, "..");
const VITE_DEV_SERVER_URL = process.env["VITE_DEV_SERVER_URL"];
const MAIN_DIST = path.join(process.env.APP_ROOT, "dist-electron");
const RENDERER_DIST = path.join(process.env.APP_ROOT, "dist");
process.env.VITE_PUBLIC = VITE_DEV_SERVER_URL ? path.join(process.env.APP_ROOT, "public") : RENDERER_DIST;
let win;
let current = null;
const TEMP_DIR = path.join(app.getPath("userData"), "Mockxy");
const MITMDUMP = process.platform === "win32" ? "mitmdump.exe" : "mitmdump";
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
ipcMain.handle(
  "export-file",
  async (_event, { defaultName, data }) => {
    try {
      const options = {
        title: "Exportar",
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
      title: "Importar",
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
const TEXT_TYPES = /text|json|xml|javascript|html|x-www-form-urlencoded|graphql|yaml|csv|event-stream/i;
ipcMain.handle("http-request", async (_event, req) => {
  var _a, _b, _c, _d;
  const ctrl = new AbortController();
  pendingHttp.set(req.id, ctrl);
  const timer = setTimeout(() => ctrl.abort("timeout"), req.timeoutMs ?? 12e4);
  const started = performance.now();
  try {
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
      signal: ctrl.signal,
      redirect: "follow"
    });
    const buf = Buffer.from(await res.arrayBuffer());
    const time = Math.round(performance.now() - started);
    const outHeaders = [];
    res.headers.forEach((v, k) => {
      if (k !== "set-cookie") outHeaders.push([k, v]);
    });
    const cookies = ((_d = (_c = res.headers).getSetCookie) == null ? void 0 : _d.call(_c)) ?? [];
    for (const c of cookies) outHeaders.push(["set-cookie", c]);
    const type = res.headers.get("content-type") ?? "";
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
      headers: outHeaders,
      body: out,
      time
    };
  } catch (e) {
    if (ctrl.signal.aborted) {
      if (ctrl.signal.reason === "timeout") return { ok: false, error: "Tempo esgotado: o servidor não respondeu." };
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
const LABELS = { mock: "Mock", watch: "Watch", block: "Block" };
function mitmDir() {
  return app.isPackaged ? path.join(process.resourcesPath, "mitm") : path.join(process.env.APP_ROOT, "resources", "mitm");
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
        error: `O proxy já está em uso pela aba ${LABELS[current.owner]}. Pare-o antes de iniciar este.`
      };
    }
    if (owner === "mock" && !jsonPath) return { ok: false, error: "Arquivo de regras não informado." };
    const names = processes.map((p) => p.trim().replace(/\.exe$/i, "")).filter(Boolean);
    if (owner === "block" && names.length === 0) {
      return { ok: false, error: "Informe ao menos um aplicativo para bloquear." };
    }
    const args = [
      "-s",
      path.join(mitmDir(), SCRIPTS[owner]),
      "--mode",
      names.length > 0 ? `local:${names.join(",")}` : "local"
    ];
    if (owner !== "mock") args.push("--set", "flow_detail=0");
    const env = { ...process.env };
    if (jsonPath) env.MOCKXY_JSON = jsonPath;
    const proc = spawn(MITMDUMP, args, {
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
          error: err.code === "ENOENT" ? "mitmdump não encontrado. Instale o mitmproxy e adicione ao PATH." : err.message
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
app.on("before-quit", () => {
  stopMitm();
});
function createWindow() {
  win = new BrowserWindow({
    icon: path.join(process.env.VITE_PUBLIC, "electron-vite.svg"),
    webPreferences: {
      preload: path.join(__dirname$1, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });
  win.webContents.on("did-finish-load", () => {
    win == null ? void 0 : win.webContents.send("main-process-message", (/* @__PURE__ */ new Date()).toLocaleString());
  });
  if (VITE_DEV_SERVER_URL) {
    win.loadURL(VITE_DEV_SERVER_URL);
    win.webContents.openDevTools();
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
  MAIN_DIST,
  RENDERER_DIST,
  VITE_DEV_SERVER_URL
};
