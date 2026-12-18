// Modelo de dados da aba Mock: criação, conversão para as regras do proxy
// e (de)serialização para exportar/importar. Sem React aqui.
import { uid } from '../../Helpers/uid'

export const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']

export const newEndpoint = () => ({
  id: uid(),
  method: 'GET',
  url: '',
  headers: '',
  body: '',
  status: '200',
  response: '',
})

export const newTab = (n) => ({
  id: uid(),
  name: `Tab${n}`,
  app: '', // nome do aplicativo; vazio = todos
  active: true,
  endpoints: [newEndpoint()],
})

// ---------------------------------------------------------------
// Tela -> regras do proxy
// ---------------------------------------------------------------

// Aceita "Chave: valor" por linha, um array [{key,value}] ou um objeto JSON.
// Devolve null (= qualquer header) quando não há nada utilizável.
export function parseHeaders(text) {
  const t = (text ?? '').trim()
  if (!t) return null

  let list = null
  try {
    const json = JSON.parse(t)
    if (Array.isArray(json)) {
      list = json
        .filter((h) => h && h.key != null)
        .map((h) => ({ key: String(h.key), value: String(h.value ?? '') }))
    } else if (json && typeof json === 'object') {
      list = Object.entries(json).map(([key, value]) => ({ key, value: String(value) }))
    }
  } catch {
    // não é JSON: cai no formato por linhas
  }

  if (!list) {
    list = t
      .split(/\r?\n/)
      .map((line) => {
        const i = line.indexOf(':')
        return i > 0 ? { key: line.slice(0, i).trim(), value: line.slice(i + 1).trim() } : null
      })
      .filter(Boolean)
  }
  return list.length ? list : null
}

// "Postman, curl.exe" -> ['Postman', 'curl']
export const parseApps = (text) =>
  (text ?? '')
    .split(',')
    .map((s) => s.trim().replace(/\.exe$/i, ''))
    .filter(Boolean)

// Só entram abas ativas e requisições com URL.
// apps = [] significa "todos os aplicativos" (basta uma aba ativa sem app definido).
export function buildRules(tabs) {
  const rules = []
  const apps = new Set()
  let allApps = false

  for (const tab of tabs.filter((t) => t.active)) {
    let added = 0
    for (const ep of tab.endpoints) {
      const url = ep.url.trim()
      if (!url) continue
      rules.push({
        Method: ep.method,
        Url: url,
        Headers: parseHeaders(ep.headers),
        Body: ep.body.trim() ? ep.body : null,
        ResponseStatus: parseInt(ep.status, 10) || 200,
        ResponseBody: ep.response,
      })
      added++
    }
    if (!added) continue

    const names = parseApps(tab.app)
    if (names.length === 0) allApps = true
    names.forEach((n) => apps.add(n))
  }

  return { rules, apps: allApps ? [] : [...apps] }
}

// ---------------------------------------------------------------
// Exportar / importar
// ---------------------------------------------------------------
export const serializeTabs = (tabs) =>
  tabs.map(({ name, app, active, endpoints }) => ({
    name,
    app,
    active,
    endpoints: endpoints.map(({ method, url, headers, body, status, response }) => ({
      method, url, headers, body, status, response,
    })),
  }))

const str = (v) => (v == null ? '' : typeof v === 'string' ? v : JSON.stringify(v, null, 2))

// Valida o arquivo importado e devolve abas novas (com ids novos).
// Aceita { tabs: [...] } ou diretamente um array de abas.
export function normalizeImport(parsed) {
  const list = Array.isArray(parsed) ? parsed : parsed?.tabs
  if (!Array.isArray(list) || list.length === 0) {
    throw new Error('O arquivo não contém nenhuma aba.')
  }

  return list.map((t, i) => {
    const eps = Array.isArray(t?.endpoints) && t.endpoints.length ? t.endpoints : [{}]
    return {
      id: uid(),
      name: str(t?.name) || `Tab${i + 1}`,
      app: str(t?.app),
      active: t?.active !== false,
      endpoints: eps.map((e) => {
        const method = str(e?.method).toUpperCase()
        return {
          ...newEndpoint(),
          method: METHODS.includes(method) ? method : 'GET',
          url: str(e?.url),
          headers: str(e?.headers),
          body: str(e?.body),
          status: e?.status != null ? String(e.status) : '200',
          response: str(e?.response),
        }
      }),
    }
  })
}
