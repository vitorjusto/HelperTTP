// Modelo de dados da aba Request (cliente REST no estilo do Postman).
//
// collection: { id, type: 'collection', name, variables: kv[], items: node[] }
// folder:     { id, type: 'folder', name, items: node[] }
// request:    { id, type: 'request', name, method, url, params: kv[], headers: kv[], auth, body }
// kv:         { id, enabled, key, value }
import { uid } from '../../Helpers/uid'
import { t } from '../../i18n'

export const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS']

// rótulos traduzidos em auth.<id>
export const AUTH_TYPES = ['none', 'bearer', 'basic', 'apikey']

export const BODY_MODES = [
  { id: 'none', label: 'none' },
  { id: 'raw', label: 'raw' },
  { id: 'urlencoded', label: 'x-www-form-urlencoded' },
  { id: 'formdata', label: 'form-data' },
]

export const RAW_TYPES = [
  { id: 'json', label: 'JSON', mime: 'application/json' },
  { id: 'text', label: 'Text', mime: 'text/plain' },
  { id: 'xml', label: 'XML', mime: 'application/xml' },
  { id: 'html', label: 'HTML', mime: 'text/html' },
  { id: 'javascript', label: 'JavaScript', mime: 'application/javascript' },
]

// ---------------------------------------------------------------
// fábricas
// ---------------------------------------------------------------
export const newKv = (key = '', value = '', enabled = true) => ({ id: uid(), enabled, key, value })

// sempre deixa uma linha vazia no fim (digitar nela cria a próxima)
export function withBlank(rows) {
  const list = rows?.length ? rows : []
  const last = list[list.length - 1]
  if (!last || last.key || last.value) return [...list, newKv()]
  return list
}

export const newAuth = () => ({
  type: 'none',
  token: '',
  username: '',
  password: '',
  key: '',
  value: '',
  in: 'header',
})

export const newBody = () => ({ mode: 'none', rawType: 'json', raw: '', urlencoded: [newKv()], formdata: [newKv()] })

export const newRequest = (name = t('request.newRequest')) => ({
  id: uid(),
  type: 'request',
  name,
  method: 'GET',
  url: '',
  params: [newKv()],
  headers: [newKv()],
  auth: newAuth(),
  body: newBody(),
})

export const newFolder = (name = t('request.newFolder')) => ({ id: uid(), type: 'folder', name, items: [] })

export const newCollection = (name = t('request.newCollection')) => ({
  id: uid(),
  type: 'collection',
  name,
  variables: [newKv('baseUrl', 'https://jsonplaceholder.typicode.com'), newKv()],
  items: [],
})

// ---------------------------------------------------------------
// árvore
// ---------------------------------------------------------------

// procura um nó em todas as coleções; devolve { node, collection, parent, path }
export function findNode(collections, id) {
  for (const c of collections) {
    if (c.id === id) return { node: c, collection: c, parent: null, path: [c] }
    const hit = findIn(c, id, [c])
    if (hit) return { ...hit, collection: c }
  }
  return null
}

function findIn(parent, id, path) {
  for (const n of parent.items ?? []) {
    if (n.id === id) return { node: n, parent, path: [...path, n] }
    if (n.items) {
      const hit = findIn(n, id, [...path, n])
      if (hit) return hit
    }
  }
  return null
}

// aplica `fn` no nó `id` (imutável); fn devolve o novo nó ou null para remover
export function mapTree(nodes, id, fn) {
  const out = []
  for (const n of nodes) {
    if (n.id === id) {
      const r = fn(n)
      if (r) out.push(r)
      continue
    }
    out.push(n.items ? { ...n, items: mapTree(n.items, id, fn) } : n)
  }
  return out
}

export const isDescendant = (node, id) =>
  !!node.items?.some((n) => n.id === id || isDescendant(n, id))

// copia profunda com ids novos (duplicar / importar)
export function cloneWithNewIds(node) {
  const copy = { ...node, id: uid() }
  if (node.items) copy.items = node.items.map(cloneWithNewIds)
  for (const k of ['params', 'headers', 'variables']) {
    if (node[k]) copy[k] = node[k].map((r) => ({ ...r, id: uid() }))
  }
  if (node.body) {
    copy.body = {
      ...node.body,
      urlencoded: (node.body.urlencoded ?? []).map((r) => ({ ...r, id: uid() })),
      formdata: (node.body.formdata ?? []).map((r) => ({ ...r, id: uid() })),
    }
  }
  return copy
}

export const countRequests = (node) =>
  (node.items ?? []).reduce((n, x) => n + (x.type === 'request' ? 1 : countRequests(x)), 0)

// lista "Coleção / Pasta / Subpasta" para escolher onde salvar
export function destinations(collections) {
  const out = []
  const walk = (node, label, collectionId) => {
    out.push({ id: node.id, collectionId, label })
    for (const n of node.items ?? []) if (n.type === 'folder') walk(n, `${label} / ${n.name}`, collectionId)
  }
  collections.forEach((c) => walk(c, c.name, c.id))
  return out
}

// ---------------------------------------------------------------
// URL <-> params (igual ao Postman: editar um atualiza o outro)
// ---------------------------------------------------------------
export function splitUrl(url) {
  const hash = url.indexOf('#')
  const noHash = hash >= 0 ? url.slice(0, hash) : url
  const q = noHash.indexOf('?')
  return { base: q >= 0 ? noHash.slice(0, q) : noHash, query: q >= 0 ? noHash.slice(q + 1) : null }
}

const safeDecode = (s) => {
  try {
    return decodeURIComponent(s.replace(/\+/g, ' '))
  } catch {
    return s
  }
}

// lê a query da URL e devolve os params (os desativados continuam na lista)
export function paramsFromUrl(url, current) {
  const { query } = splitUrl(url)
  const parsed = !query
    ? []
    : query
        .split('&')
        .filter((p) => p !== '')
        .map((p) => {
          const i = p.indexOf('=')
          return i >= 0 ? [safeDecode(p.slice(0, i)), safeDecode(p.slice(i + 1))] : [safeDecode(p), '']
        })

  const enabled = (current ?? []).filter((r) => r.enabled && (r.key || r.value))
  const disabled = (current ?? []).filter((r) => !r.enabled && (r.key || r.value))
  const rows = parsed.map(([key, value], i) => ({ ...(enabled[i] ?? newKv()), key, value, enabled: true }))
  return withBlank([...rows, ...disabled])
}

// encodeURIComponent, mas sem estragar {{variaveis}}
const enc = (s) =>
  s
    .split(/(\{\{[^}]*\}\})/)
    .map((part) => (/^\{\{[^}]*\}\}$/.test(part) ? part : encodeURIComponent(part)))
    .join('')

export function urlFromParams(url, params) {
  const { base } = splitUrl(url)
  const on = params.filter((r) => r.enabled && (r.key || r.value))
  if (!on.length) return base
  return `${base}?${on.map((r) => (r.value === '' ? enc(r.key) : `${enc(r.key)}=${enc(r.value)}`)).join('&')}`
}

// ---------------------------------------------------------------
// variáveis {{nome}}
// ---------------------------------------------------------------
export const varMap = (collection) => {
  const map = {}
  for (const v of collection?.variables ?? []) if (v.enabled && v.key) map[v.key.trim()] = v.value
  return map
}

export const resolveVars = (text, vars) =>
  typeof text === 'string'
    ? text.replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (all, name) => (name in vars ? vars[name] : all))
    : text

export const unresolvedVars = (text, vars) =>
  [...String(text ?? '').matchAll(/\{\{\s*([^{}]+?)\s*\}\}/g)].map((m) => m[1]).filter((n) => !(n in vars))

// ---------------------------------------------------------------
// monta a requisição que vai para o processo principal
// ---------------------------------------------------------------
const b64 = (s) => btoa(String.fromCharCode(...new TextEncoder().encode(s)))

export function buildHttpRequest(req, vars) {
  const r = (s) => resolveVars(s ?? '', vars)
  let url = r(req.url).trim()
  if (!url) throw new Error(t('request.urlRequired'))
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(url)) url = `http://${url}`

  const headers = req.headers.filter((h) => h.enabled && h.key.trim()).map((h) => [r(h.key).trim(), r(h.value)])
  const has = (name) => headers.some(([k]) => k.toLowerCase() === name)

  // autenticação
  const a = req.auth ?? newAuth()
  const extraQuery = []
  if (a.type === 'bearer' && a.token && !has('authorization')) headers.push(['Authorization', `Bearer ${r(a.token)}`])
  if (a.type === 'basic' && !has('authorization'))
    headers.push(['Authorization', `Basic ${b64(`${r(a.username)}:${r(a.password)}`)}`])
  if (a.type === 'apikey' && a.key) {
    if (a.in === 'query') extraQuery.push([r(a.key), r(a.value)])
    else headers.push([r(a.key), r(a.value)])
  }
  if (extraQuery.length) {
    const qs = extraQuery.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&')
    url += (url.includes('?') ? '&' : '?') + qs
  }

  // corpo: só HEAD não leva (GET com corpo é enviado pelo módulo http do Node, veja main.ts)
  const b = req.body ?? newBody()
  let body = null
  if (req.method !== 'HEAD') {
    if (b.mode === 'raw' && b.raw) {
      body = { kind: 'text', text: r(b.raw) }
      const mime = RAW_TYPES.find((t) => t.id === b.rawType)?.mime ?? 'text/plain'
      if (!has('content-type')) headers.push(['Content-Type', mime])
    } else if (b.mode === 'urlencoded') {
      const pairs = b.urlencoded.filter((x) => x.enabled && x.key)
      body = {
        kind: 'text',
        text: pairs.map((x) => `${encodeURIComponent(r(x.key))}=${encodeURIComponent(r(x.value))}`).join('&'),
      }
      if (!has('content-type')) headers.push(['Content-Type', 'application/x-www-form-urlencoded'])
    } else if (b.mode === 'formdata') {
      // o boundary do Content-Type é gerado pelo fetch no processo principal
      body = { kind: 'form', fields: b.formdata.filter((x) => x.enabled && x.key).map((x) => [r(x.key), r(x.value)]) }
    }
  }

  return { method: req.method, url, headers, body }
}

// ---------------------------------------------------------------
// normalização (dados salvos / importados podem vir incompletos)
// ---------------------------------------------------------------
const normKv = (rows) =>
  withBlank(
    (Array.isArray(rows) ? rows : []).map((x) => ({
      id: uid(),
      enabled: x.enabled !== false,
      key: String(x.key ?? ''),
      value: String(x.value ?? ''),
    })),
  )

export function normalizeNode(n) {
  if (!n || typeof n !== 'object') return null
  if (n.type === 'folder' || (n.type !== 'request' && Array.isArray(n.items) && n.type !== 'collection')) {
    return { id: uid(), type: 'folder', name: String(n.name ?? t('request.folder')), items: (n.items ?? []).map(normalizeNode).filter(Boolean) }
  }
  const base = newRequest(String(n.name ?? t('request.defaultName')))
  const method = String(n.method ?? 'GET').toUpperCase()
  return {
    ...base,
    method,
    url: String(n.url ?? ''),
    params: normKv(n.params),
    headers: normKv(n.headers),
    auth: { ...newAuth(), ...(n.auth ?? {}) },
    body: {
      ...newBody(),
      ...(n.body ?? {}),
      urlencoded: normKv(n.body?.urlencoded),
      formdata: normKv(n.body?.formdata),
    },
  }
}

export const normalizeCollection = (c) => ({
  id: uid(),
  type: 'collection',
  name: String(c?.name ?? t('request.collection')),
  variables: normKv(c?.variables),
  items: (c?.items ?? []).map(normalizeNode).filter(Boolean),
})

// remove as linhas vazias e os ids (arquivo exportado mais limpo)
const cleanKv = (rows) =>
  (rows ?? []).filter((r) => r.key || r.value).map(({ enabled, key, value }) => ({ enabled, key, value }))

export function serializeNode(n) {
  if (n.type === 'folder') return { type: 'folder', name: n.name, items: n.items.map(serializeNode) }
  return {
    type: 'request',
    name: n.name,
    method: n.method,
    url: n.url,
    params: cleanKv(n.params),
    headers: cleanKv(n.headers),
    auth: n.auth,
    body: { ...n.body, urlencoded: cleanKv(n.body?.urlencoded), formdata: cleanKv(n.body?.formdata) },
  }
}

export const serializeCollection = (c) => ({
  name: c.name,
  variables: cleanKv(c.variables),
  items: c.items.map(serializeNode),
})

// ---------------------------------------------------------------
// formato Postman v2.1 (importar e exportar)
// ---------------------------------------------------------------
const POSTMAN_SCHEMA = 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json'

export const isPostman = (data) => !!data?.info && Array.isArray(data?.item)

const pmKv = (list) =>
  (Array.isArray(list) ? list : [])
    .filter((x) => x && (x.type ?? 'text') === 'text')
    .map((x) => ({ key: x.key ?? '', value: x.value ?? '', enabled: !x.disabled }))

const pmAuthValue = (list, key) => (Array.isArray(list) ? list.find((x) => x.key === key)?.value ?? '' : list?.[key] ?? '')

function fromPostmanAuth(auth) {
  const a = newAuth()
  if (!auth) return a
  if (auth.type === 'bearer') return { ...a, type: 'bearer', token: String(pmAuthValue(auth.bearer, 'token')) }
  if (auth.type === 'basic')
    return {
      ...a,
      type: 'basic',
      username: String(pmAuthValue(auth.basic, 'username')),
      password: String(pmAuthValue(auth.basic, 'password')),
    }
  if (auth.type === 'apikey')
    return {
      ...a,
      type: 'apikey',
      key: String(pmAuthValue(auth.apikey, 'key')),
      value: String(pmAuthValue(auth.apikey, 'value')),
      in: pmAuthValue(auth.apikey, 'in') === 'query' ? 'query' : 'header',
    }
  return a
}

function fromPostmanItem(item) {
  if (Array.isArray(item.item)) {
    return { type: 'folder', name: item.name, items: item.item.map(fromPostmanItem) }
  }
  const rq = item.request ?? {}
  const url = typeof rq.url === 'string' ? rq.url : rq.url?.raw ?? urlFromPostmanParts(rq.url)
  const body = newBody()
  const pb = rq.body
  if (pb?.mode === 'raw') {
    body.mode = 'raw'
    body.raw = pb.raw ?? ''
    body.rawType = pb.options?.raw?.language ?? 'json'
    if (!RAW_TYPES.some((t) => t.id === body.rawType)) body.rawType = 'text'
  } else if (pb?.mode === 'urlencoded') {
    body.mode = 'urlencoded'
    body.urlencoded = pmKv(pb.urlencoded)
  } else if (pb?.mode === 'formdata') {
    body.mode = 'formdata'
    body.formdata = pmKv(pb.formdata)
  }
  return {
    type: 'request',
    name: item.name,
    method: rq.method ?? 'GET',
    url,
    params: typeof rq.url === 'object' ? pmKv(rq.url?.query) : paramsFromUrl(url, []),
    headers: pmKv(rq.header),
    auth: fromPostmanAuth(rq.auth),
    body,
  }
}

export const fromPostman = (data) =>
  normalizeCollection({
    name: data.info?.name ?? t('request.postmanCollection'),
    variables: pmKv(data.variable),
    items: data.item.map(fromPostmanItem),
  })

function toPostmanAuth(a) {
  if (!a || a.type === 'none') return undefined
  const kv = (o) => Object.entries(o).map(([key, value]) => ({ key, value, type: 'string' }))
  if (a.type === 'bearer') return { type: 'bearer', bearer: kv({ token: a.token }) }
  if (a.type === 'basic') return { type: 'basic', basic: kv({ username: a.username, password: a.password }) }
  if (a.type === 'apikey') return { type: 'apikey', apikey: kv({ key: a.key, value: a.value, in: a.in }) }
  return undefined
}

// Postman sem "raw": monta a URL a partir de protocol/host/port/path/query
function urlFromPostmanParts(u) {
  if (!u || typeof u !== 'object') return ''
  const host = Array.isArray(u.host) ? u.host.join('.') : u.host ?? ''
  const path = Array.isArray(u.path) ? u.path.join('/') : u.path ?? ''
  const q = (u.query ?? []).filter((x) => x && !x.disabled).map((x) => (x.value == null ? x.key : `${x.key}=${x.value}`))
  return `${u.protocol ? `${u.protocol}://` : ''}${host}${u.port ? `:${u.port}` : ''}${path ? `/${path}` : ''}${q.length ? `?${q.join('&')}` : ''}`
}

// O Postman ignora o "raw" quando a URL vem como objeto: é preciso mandar host e path separados
// (como o próprio Postman exporta). Ex.: {{baseUrl}}/api/ping -> host ["{{baseUrl}}"], path ["api","ping"]
function toPostmanUrl(raw, params) {
  const isVar = (s) => /^\{\{[^}]*\}\}$/.test(s)
  const url = { raw }
  let rest = splitUrl(raw).base
  const proto = rest.match(/^([a-z][a-z0-9+.-]*):\/\//i)
  if (proto) {
    url.protocol = proto[1]
    rest = rest.slice(proto[0].length)
  }
  const slash = rest.indexOf('/')
  let host = slash >= 0 ? rest.slice(0, slash) : rest
  const path = slash >= 0 ? rest.slice(slash + 1) : ''
  const port = host.match(/:(\d+|\{\{[^}]+\}\})$/)
  if (port && !isVar(host)) {
    url.port = port[1]
    host = host.slice(0, -port[0].length)
  }
  url.host = isVar(host) ? [host] : host.split('.')
  if (path) url.path = path.split('/')
  const query = toPmKv(params).map(({ type: _t, ...q }) => q)
  if (query.length) url.query = query
  return url
}

const toPmKv = (rows) =>
  cleanKv(rows).map((r) => ({ key: r.key, value: r.value, type: 'text', ...(r.enabled ? {} : { disabled: true }) }))

function toPostmanItem(n) {
  if (n.type === 'folder') return { name: n.name, item: n.items.map(toPostmanItem) }
  const b = n.body ?? newBody()
  let body
  if (b.mode === 'raw') body = { mode: 'raw', raw: b.raw, options: { raw: { language: b.rawType } } }
  if (b.mode === 'urlencoded') body = { mode: 'urlencoded', urlencoded: toPmKv(b.urlencoded) }
  if (b.mode === 'formdata') body = { mode: 'formdata', formdata: toPmKv(b.formdata) }
  return {
    name: n.name,
    request: {
      method: n.method,
      header: toPmKv(n.headers).map(({ type: _t, ...h }) => h),
      url: toPostmanUrl(n.url, n.params),
      ...(body ? { body } : {}),
      ...(toPostmanAuth(n.auth) ? { auth: toPostmanAuth(n.auth) } : {}),
    },
  }
}

export const toPostman = (c) => ({
  info: { name: c.name, schema: POSTMAN_SCHEMA },
  item: c.items.map(toPostmanItem),
  variable: cleanKv(c.variables).map((v) => ({ key: v.key, value: v.value, ...(v.enabled ? {} : { disabled: true }) })),
})

// ---------------------------------------------------------------
// JSON com {{variaveis}}: troca por marcadores para validar/formatar
// sem perder as variáveis (dentro ou fora de aspas)
// ---------------------------------------------------------------
export function maskJsonVars(text) {
  const vars = []
  let out = ''
  let inStr = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (inStr && c === '\\') {
      out += c + (text[i + 1] ?? '')
      i++
      continue
    }
    if (c === '{' && text[i + 1] === '{') {
      const end = text.indexOf('}}', i + 2)
      if (end > 0) {
        const marker = `__HTTPVAR_${vars.push(text.slice(i, end + 2)) - 1}__`
        out += inStr ? marker : `"${marker}"`
        i = end + 1
        continue
      }
    }
    if (c === '"') inStr = !inStr
    out += c
  }
  return { text: out, vars }
}

export const unmaskJsonVars = (text, vars) =>
  text.replace(/"__HTTPVAR_(\d+)__"|__HTTPVAR_(\d+)__/g, (all, a, b) => vars[Number(a ?? b)] ?? all)

// indent = 2 (Pretty) ou 0 (Minify). Devolve null se não for JSON válido.
export function reformatJson(text, indent) {
  const m = maskJsonVars(text)
  try {
    return unmaskJsonVars(JSON.stringify(JSON.parse(m.text), null, indent || undefined), m.vars)
  } catch {
    return null
  }
}

export function jsonProblem(text) {
  try {
    JSON.parse(maskJsonVars(text).text)
    return null
  } catch (e) {
    return e.message
  }
}
