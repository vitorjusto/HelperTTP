// Modelo de dados da aba Mock: criação, conversão para as regras do proxy
// e (de)serialização para exportar/importar. Sem React aqui.
import { uid } from '../../Helpers/uid'
import { t } from '../../i18n'

export const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']

// Cores de fundo da regra (só visual). Guardamos o id; o hex serve para pintar.
export const COLORS = [
  // nome traduzido em color.<id>
  { id: 'red', hex: '#f07178' },
  { id: 'orange', hex: '#f5a35c' },
  { id: 'yellow', hex: '#e6c07b' },
  { id: 'green', hex: '#93d3a6' },
  { id: 'teal', hex: '#6fd0c8' },
  { id: 'blue', hex: '#7aa7ff' },
  { id: 'purple', hex: '#b69cff' },
  { id: 'pink', hex: '#f29ac8' },
]
const colorId = (v) => (COLORS.some((c) => c.id === v) ? v : null)

// Avisa (sem bloquear) quando um padrão provavelmente não é uma regex válida.
// O proxy usa a sintaxe do Python; aqui só traduzimos o básico para checar no JS.
export function regexProblem(pattern) {
  if (!pattern) return false
  const js = pattern
    .replace(/^\(\?[aiLmsux]+\)/, '')
    .replace(/\(\?P</g, '(?<')
    .replace(/\(\?P=(\w+)\)/g, '\\k<$1>')
  try {
    new RegExp(js)
    return false
  } catch {
    return true
  }
}

// Uma linha de header (como no Postman): ativa/desativa + chave + valor
export const newHeaderRow = (key = '', value = '', enabled = true) => ({
  id: uid(),
  key,
  value,
  enabled,
})

const isBlankRow = (r) => !r.key && !r.value

// A lista sempre termina com uma linha vazia, que é onde se digita o próximo header.
export const withTrailingBlank = (rows) =>
  rows.length > 0 && isBlankRow(rows[rows.length - 1]) ? rows : [...rows, newHeaderRow()]

export const newEndpoint = () => ({
  id: uid(),
  title: null, // null = acompanha o nome da aba; só para leitura, não afeta o proxy
  color: null, // cor de fundo (só visual)
  regex: false, // método, URL, headers e body da regra são expressões regulares
  method: 'GET',
  url: '',
  headers: [newHeaderRow()],
  body: '',
  status: '200',
  responseHeaders: [newHeaderRow()],
  response: '',
  offline: false, // "sem internet": derruba a conexão em vez de responder
})

export const newScript = () => ({ id: uid(), title: '', name: '', code: '' })

export const scriptKey = (name) => name.replace(/\s+/g, '')

export const hasScriptCall = (value) => /\{\{[^{}()]+\(\s*\)\s*\}\}/.test(value)

export const scriptCalls = (tabs) => [
  ...new Set(
    tabs
      .flatMap((tab) => tab.scripts)
      .map((s) => scriptKey(s.name))
      .filter(Boolean)
      .map((key) => `{{${key}()}}`),
  ),
]

// O aplicativo-alvo não é por aba: um campo só vale para o Mock inteiro (as regras de
// todas as abas ativas valem para todos os apps capturados, então um campo por aba enganava).
export const newTab = (n) => ({
  id: uid(),
  name: `Tab${n}`,
  active: true,
  endpoints: [newEndpoint()],
  scripts: [],
})

// ---------------------------------------------------------------
// Tela -> regras do proxy
// ---------------------------------------------------------------

// Linhas ativas e com chave viram [{key,value}]; sem nenhuma, null (= qualquer header).
export function buildHeaders(rows) {
  const list = (rows ?? [])
    .filter((r) => r.enabled && r.key.trim())
    .map((r) => ({ key: r.key.trim(), value: r.value }))
  return list.length ? list : null
}

// Converte o que vier num arquivo importado em linhas: array [{key,value,enabled}],
// objeto {chave: valor} ou texto "Chave: valor" por linha (formato da versão anterior).
export function headerRowsFrom(input) {
  let list = []
  if (Array.isArray(input)) {
    list = input
      .filter((h) => h && h.key != null)
      .map((h) => newHeaderRow(String(h.key), String(h.value ?? ''), h.enabled !== false))
  } else if (input && typeof input === 'object') {
    list = Object.entries(input).map(([k, v]) => newHeaderRow(k, String(v)))
  } else if (typeof input === 'string' && input.trim()) {
    list = input
      .split(/\r?\n/)
      .map((line) => {
        const i = line.indexOf(':')
        return i > 0 ? newHeaderRow(line.slice(0, i).trim(), line.slice(i + 1).trim()) : null
      })
      .filter(Boolean)
  }
  return withTrailingBlank(list)
}

// "Postman, curl.exe" -> ['Postman', 'curl']
export const parseApps = (text) =>
  (text ?? '')
    .split(',')
    .map((s) => s.trim().replace(/\.exe$/i, ''))
    .filter(Boolean)

// Só entram abas ativas e requisições com URL.
// appsText = campo "Aplicativo" do Mock; vazio = todos os aplicativos (apps = []).
export function buildRules(tabs, appsText) {
  const rules = []

  for (const tab of tabs.filter((t) => t.active)) {
    for (const ep of tab.endpoints) {
      const url = ep.url.trim()
      if (!url) continue
      rules.push({
        Method: ep.method,
        Regex: !!ep.regex,
        Url: url,
        Headers: buildHeaders(ep.headers),
        Body: ep.body.trim() ? ep.body : null,
        ResponseStatus: hasScriptCall(ep.status) ? ep.status : parseInt(ep.status, 10) || 200,
        ResponseHeaders: buildHeaders(ep.responseHeaders),
        ResponseBody: ep.response,
        Offline: !!ep.offline,
      })
    }
  }

  const scripts = tabs
    .flatMap((tab) => tab.scripts)
    .map((s) => ({ name: scriptKey(s.name), code: s.code }))
    .filter((s) => s.name)

  return { rules, scripts, apps: [...new Set(parseApps(appsText))] }
}

// ---------------------------------------------------------------
// Exportar / importar
// ---------------------------------------------------------------
const serializeHeaders = (rows) =>
  rows.filter((h) => h.key || h.value).map(({ key, value, enabled }) => ({ key, value, enabled }))

export const serializeTabs = (tabs) =>
  tabs.map(({ name, active, endpoints, scripts }) => ({
    name,
    active,
    scripts: scripts.map(({ title, name, code }) => ({ title, name, code })),
    endpoints: endpoints.map(({ title, color, regex, method, url, headers, body, status, responseHeaders, response, offline }) => ({
      title,
      color,
      regex: !!regex,
      method,
      url,
      headers: serializeHeaders(headers),
      body,
      status,
      responseHeaders: serializeHeaders(responseHeaders),
      response,
      offline: !!offline,
    })),
  }))

// Conteúdo único do arquivo exportado e do rules.json da pasta temp:
// o proxy lê "rules" e "scripts"; a importação lê "tabs" e "apps".
export function mockFile(tabs, apps) {
  const { rules, scripts } = buildRules(tabs, apps)
  const file = { app: 'HelperTTP', version: 3, apps: apps ?? '', rules, scripts, tabs: serializeTabs(tabs) }
  return JSON.stringify(file, null, 2)
}

const str = (v) => (v == null ? '' : typeof v === 'string' ? v : JSON.stringify(v, null, 2))

// Valida o arquivo importado e devolve abas novas (com ids novos).
// Aceita { tabs: [...] } ou diretamente um array de abas.
export function normalizeImport(parsed) {
  const list = Array.isArray(parsed) ? parsed : parsed?.tabs
  if (!Array.isArray(list) || list.length === 0) {
    throw new Error(t('mockio.noTabs'))
  }

  return list.map((t, i) => {
    const eps = Array.isArray(t?.endpoints) && t.endpoints.length ? t.endpoints : [{}]
    return {
      id: uid(),
      name: str(t?.name) || `Tab${i + 1}`,
      active: t?.active !== false,
      scripts: (Array.isArray(t?.scripts) ? t.scripts : []).map((s) => ({
        ...newScript(),
        title: str(s?.title),
        name: str(s?.name),
        code: str(s?.code),
      })),
      endpoints: eps.map((e) => {
        const regex = e?.regex === true
        const method = str(e?.method)
        return {
          ...newEndpoint(),
          title: typeof e?.title === 'string' ? e.title : null,
          color: colorId(e?.color),
          regex,
          // em regex o método é um padrão livre; fora dela, só os métodos da lista
          method:
            regex || hasScriptCall(method) ? method : METHODS.includes(method.toUpperCase()) ? method.toUpperCase() : 'GET',
          url: str(e?.url),
          headers: headerRowsFrom(e?.headers),
          body: str(e?.body),
          status: e?.status != null ? String(e.status) : '200',
          responseHeaders: headerRowsFrom(e?.responseHeaders),
          response: str(e?.response),
          offline: e?.offline === true,
        }
      }),
    }
  })
}

// Aplicativos de um arquivo importado: o campo "apps" (versão 2) ou, em arquivos antigos,
// a junção dos apps que cada aba tinha.
export function importedApps(parsed) {
  if (typeof parsed?.apps === 'string') return parsed.apps
  const list = Array.isArray(parsed) ? parsed : parsed?.tabs
  const names = (Array.isArray(list) ? list : []).flatMap((t) => parseApps(str(t?.app)))
  return [...new Set(names)].join(', ')
}

// junta dois textos de apps sem repetir ("Postman" + "curl, Postman" -> "Postman, curl")
export function mergeApps(a, b) {
  const seen = new Map()
  for (const n of [...parseApps(a), ...parseApps(b)]) if (!seen.has(n.toLowerCase())) seen.set(n.toLowerCase(), n)
  return [...seen.values()].join(', ')
}
