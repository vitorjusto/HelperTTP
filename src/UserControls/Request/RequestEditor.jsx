import { useState } from 'react'
import KeyValueTable from './KeyValueTable'
import CopyField from '../../Controls/CopyField'
import ResponseView from './ResponseView'
import {
  AUTH_TYPES,
  BODY_MODES,
  METHODS,
  RAW_TYPES,
  paramsFromUrl,
  unresolvedVars,
  urlFromParams,
} from './requestModel'

const count = (rows) => rows?.filter((r) => r.enabled && r.key).length ?? 0

function AuthPanel({ auth, onChange }) {
  const set = (patch) => onChange({ ...auth, ...patch })
  return (
    <div className="rq-auth">
      <label className="rq-label">
        Tipo
        <select className="field" value={auth.type} onChange={(e) => set({ type: e.target.value })}>
          {AUTH_TYPES.map((t) => (
            <option key={t.id} value={t.id}>
              {t.label}
            </option>
          ))}
        </select>
      </label>

      {auth.type === 'none' && <p className="empty">Esta requisição não usa autenticação.</p>}

      {auth.type === 'bearer' && (
        <label className="rq-label">
          Token
          <input
            className="field mono"
            value={auth.token}
            onChange={(e) => set({ token: e.target.value })}
            placeholder="{{token}}"
            spellCheck="false"
          />
        </label>
      )}

      {auth.type === 'basic' && (
        <>
          <label className="rq-label">
            Usuário
            <input className="field mono" value={auth.username} onChange={(e) => set({ username: e.target.value })} spellCheck="false" />
          </label>
          <label className="rq-label">
            Senha
            <input className="field mono" type="password" value={auth.password} onChange={(e) => set({ password: e.target.value })} />
          </label>
        </>
      )}

      {auth.type === 'apikey' && (
        <>
          <label className="rq-label">
            Chave
            <input className="field mono" value={auth.key} onChange={(e) => set({ key: e.target.value })} placeholder="x-api-key" spellCheck="false" />
          </label>
          <label className="rq-label">
            Valor
            <input className="field mono" value={auth.value} onChange={(e) => set({ value: e.target.value })} placeholder="{{apiKey}}" spellCheck="false" />
          </label>
          <label className="rq-label">
            Enviar em
            <select className="field" value={auth.in} onChange={(e) => set({ in: e.target.value })}>
              <option value="header">Header</option>
              <option value="query">Query params</option>
            </select>
          </label>
        </>
      )}

      {auth.type !== 'none' && (
        <p className="empty small">
          Dica: use variáveis da coleção, como <code className="mono">{'{{token}}'}</code>. Um header Authorization definido
          na aba Headers tem prioridade.
        </p>
      )}
    </div>
  )
}

function BodyPanel({ body, method, onChange }) {
  const set = (patch) => onChange({ ...body, ...patch })
  const noBody = ['GET', 'HEAD'].includes(method) && body.mode !== 'none'

  const beautify = () => {
    try {
      set({ raw: JSON.stringify(JSON.parse(body.raw), null, 2) })
    } catch {
      /* JSON inválido: deixa como está */
    }
  }

  let jsonError = null
  if (body.mode === 'raw' && body.rawType === 'json' && body.raw.trim()) {
    try {
      // variáveis {{x}} fora de aspas quebram o JSON.parse: troca por 0 só para validar
      JSON.parse(body.raw.replace(/\{\{[^}]*\}\}/g, '0'))
    } catch (e) {
      jsonError = e.message
    }
  }

  return (
    <div className="rq-body">
      <div className="rq-body-modes">
        {BODY_MODES.map((m) => (
          <label key={m.id} className="radio">
            <input type="radio" name="body-mode" checked={body.mode === m.id} onChange={() => set({ mode: m.id })} />
            {m.label}
          </label>
        ))}
        {body.mode === 'raw' && (
          <>
            <select className="field compact" value={body.rawType} onChange={(e) => set({ rawType: e.target.value })} aria-label="Tipo do conteúdo">
              {RAW_TYPES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
            {body.rawType === 'json' && (
              <button className="ghost text" onClick={beautify} disabled={!!jsonError}>
                Formatar
              </button>
            )}
          </>
        )}
      </div>

      {noBody && <p className="warn small">Requisições {method} são enviadas sem corpo.</p>}

      {body.mode === 'none' && <p className="empty">Esta requisição não tem corpo.</p>}
      {body.mode === 'raw' && (
        <>
          <CopyField text={body.raw}>
          <textarea
            className="field mono rq-raw"
            value={body.raw}
            onChange={(e) => set({ raw: e.target.value })}
            onKeyDown={(e) => {
              // Tab insere 2 espaços em vez de trocar o foco
              if (e.key !== 'Tab' || e.shiftKey) return
              e.preventDefault()
              const el = e.currentTarget
              const { selectionStart: a, selectionEnd: b } = el
              const raw = body.raw.slice(0, a) + '  ' + body.raw.slice(b)
              set({ raw })
              requestAnimationFrame(() => el.setSelectionRange(a + 2, a + 2))
            }}
            placeholder={body.rawType === 'json' ? '{\n  "chave": "valor"\n}' : ''}
            spellCheck="false"
            aria-label="Corpo"
          />
          </CopyField>
          {jsonError && <p className="bad small">JSON inválido: {jsonError}</p>}
        </>
      )}
      {body.mode === 'urlencoded' && (
        <KeyValueTable rows={body.urlencoded} onChange={(urlencoded) => set({ urlencoded })} ariaLabel="Campos do formulário" />
      )}
      {body.mode === 'formdata' && (
        <KeyValueTable rows={body.formdata} onChange={(formdata) => set({ formdata })} ariaLabel="Campos multipart" />
      )}
    </div>
  )
}

export default function RequestEditor({
  draft,
  dirty,
  path,
  vars,
  collections,
  collectionId,
  onCollectionChange,
  response,
  onChange,
  onSend,
  onCancel,
  onSave,
}) {
  const [tab, setTab] = useState('params')
  const loading = !!response?.loading

  const setUrl = (url) => onChange({ url, params: paramsFromUrl(url, draft.params) })
  const setParams = (params) => onChange({ params, url: urlFromParams(draft.url, params) })

  const missing = [
    ...new Set(
      [draft.url, ...draft.headers.filter((h) => h.enabled).flatMap((h) => [h.key, h.value])].flatMap((s) =>
        unresolvedVars(s, vars),
      ),
    ),
  ]

  const tabs = [
    { id: 'params', label: 'Params', n: count(draft.params) },
    { id: 'auth', label: 'Auth', n: draft.auth.type !== 'none' ? '•' : 0 },
    { id: 'headers', label: 'Headers', n: count(draft.headers) },
    { id: 'body', label: 'Body', n: draft.body.mode !== 'none' ? '•' : 0 },
  ]

  return (
    <div className="rq-editor">
      <div className="rq-crumbs">
        {path.length ? (
          path.map((p, i) => (
            <span key={i} className="crumb">
              {p}
            </span>
          ))
        ) : (
          <label className="crumb unsaved">
            Não salva · variáveis de
            <select
              className="field compact"
              value={collectionId ?? ''}
              onChange={(e) => onCollectionChange(e.target.value || null)}
            >
              <option value="">(nenhuma)</option>
              {collections.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <input
          className="field rq-name"
          value={draft.name}
          onChange={(e) => onChange({ name: e.target.value })}
          placeholder="Nome da requisição"
          aria-label="Nome da requisição"
          spellCheck="false"
        />
      </div>

      <form
        className="rq-urlbar"
        onSubmit={(e) => {
          e.preventDefault()
          loading ? onCancel() : onSend()
        }}
      >
        <select
          className={`field rq-method m-${draft.method.toLowerCase()}`}
          value={draft.method}
          onChange={(e) => onChange({ method: e.target.value })}
          aria-label="Método"
        >
          {METHODS.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
        <input
          className="field mono grow"
          value={draft.url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://api.exemplo.com/recurso ou {{baseUrl}}/recurso"
          aria-label="URL"
          spellCheck="false"
        />
        {loading ? (
          <button type="submit" className="btn danger">
            Cancelar
          </button>
        ) : (
          <button type="submit" className="btn primary" title="Enviar (Ctrl+Enter)">
            Enviar
          </button>
        )}
        <button type="button" className="btn" onClick={onSave} title="Salvar (Ctrl+S)" disabled={!dirty && path.length > 0}>
          Salvar
        </button>
      </form>

      {missing.length > 0 && (
        <p className="warn small rq-missing">
          Variável não definida na coleção: {missing.map((m) => `{{${m}}}`).join(', ')}
        </p>
      )}

      <div className="rq-split">
        <section className="card rq-config">
          <div className="subtabs" role="tablist">
            {tabs.map((t) => (
              <button key={t.id} role="tab" aria-selected={tab === t.id} className={tab === t.id ? 'on' : ''} onClick={() => setTab(t.id)}>
                {t.label}
                {t.n ? <span className="n">{t.n}</span> : null}
              </button>
            ))}
          </div>

          <div className="rq-config-body">
            {tab === 'params' && (
              <>
                <div className="headers-title">Query params</div>
                <KeyValueTable rows={draft.params} onChange={setParams} ariaLabel="Query params" />
              </>
            )}
            {tab === 'auth' && <AuthPanel auth={draft.auth} onChange={(auth) => onChange({ auth })} />}
            {tab === 'headers' && (
              <>
                <div className="headers-title">Headers</div>
                <KeyValueTable rows={draft.headers} onChange={(headers) => onChange({ headers })} ariaLabel="Headers" />
                <p className="empty small">
                  Content-Type é adicionado automaticamente pelo tipo do Body quando não for informado aqui.
                </p>
              </>
            )}
            {tab === 'body' && <BodyPanel body={draft.body} method={draft.method} onChange={(body) => onChange({ body })} />}
          </div>
        </section>

        <ResponseView response={response} />
      </div>
    </div>
  )
}
