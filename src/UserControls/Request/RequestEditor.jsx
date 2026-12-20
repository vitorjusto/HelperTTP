import { useState } from 'react'
import KeyValueTable from './KeyValueTable'
import CopyField from '../../Controls/CopyField'
import ResponseView from './ResponseView'
import {
  AUTH_TYPES,
  BODY_MODES,
  METHODS,
  RAW_TYPES,
  jsonProblem,
  paramsFromUrl,
  reformatJson,
  unresolvedVars,
  urlFromParams,
} from './requestModel'
import { useT } from '../../i18n'

const count = (rows) => rows?.filter((r) => r.enabled && r.key).length ?? 0

function AuthPanel({ auth, onChange }) {
  const t = useT()
  const set = (patch) => onChange({ ...auth, ...patch })
  return (
    <div className="rq-auth">
      <label className="rq-label">
        {t('auth.type')}
        <select className="field" value={auth.type} onChange={(e) => set({ type: e.target.value })}>
          {AUTH_TYPES.map((id) => (
            <option key={id} value={id}>
              {t(`auth.${id}`)}
            </option>
          ))}
        </select>
      </label>

      {auth.type === 'none' && <p className="empty">{t('auth.noneText')}</p>}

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
            {t('auth.user')}
            <input className="field mono" value={auth.username} onChange={(e) => set({ username: e.target.value })} spellCheck="false" />
          </label>
          <label className="rq-label">
            {t('auth.password')}
            <input className="field mono" type="password" value={auth.password} onChange={(e) => set({ password: e.target.value })} />
          </label>
        </>
      )}

      {auth.type === 'apikey' && (
        <>
          <label className="rq-label">
            {t('auth.key')}
            <input className="field mono" value={auth.key} onChange={(e) => set({ key: e.target.value })} placeholder="x-api-key" spellCheck="false" />
          </label>
          <label className="rq-label">
            {t('auth.value')}
            <input className="field mono" value={auth.value} onChange={(e) => set({ value: e.target.value })} placeholder="{{apiKey}}" spellCheck="false" />
          </label>
          <label className="rq-label">
            {t('auth.sendIn')}
            <select className="field" value={auth.in} onChange={(e) => set({ in: e.target.value })}>
              <option value="header">{t('auth.inHeader')}</option>
              <option value="query">{t('auth.inQuery')}</option>
            </select>
          </label>
        </>
      )}

      {auth.type !== 'none' && (
        <p className="empty small">
          {t('auth.tip1')} <code className="mono">{'{{token}}'}</code>. {t('auth.tip2')}
        </p>
      )}
    </div>
  )
}

function BodyPanel({ body, method, onChange }) {
  const t = useT()
  const set = (patch) => onChange({ ...body, ...patch })

  // Pretty (indentado) ou Minify (uma linha), mantendo as {{variaveis}}
  const reformat = (indent) => {
    const out = reformatJson(body.raw, indent)
    if (out != null) set({ raw: out })
  }

  const jsonError = body.mode === 'raw' && body.rawType === 'json' && body.raw.trim() ? jsonProblem(body.raw) : null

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
            <select className="field compact" value={body.rawType} onChange={(e) => set({ rawType: e.target.value })} aria-label={t('body.contentType')}>
              {RAW_TYPES.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.label}
                </option>
              ))}
            </select>
            {body.rawType === 'json' && (
              <div className="seg">
                <button type="button" onClick={() => reformat(2)} disabled={!!jsonError || !body.raw.trim()} title={t('body.prettyTitle')}>
                  {t('body.pretty')}
                </button>
                <button type="button" onClick={() => reformat(0)} disabled={!!jsonError || !body.raw.trim()} title={t('body.minifyTitle')}>
                  {t('body.minify')}
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {method === 'HEAD' && body.mode !== 'none' && <p className="warn small">{t('body.headNoBody')}</p>}

      {body.mode === 'none' && <p className="empty">{t('body.none')}</p>}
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
              placeholder={body.rawType === 'json' ? t('body.jsonPh') : ''}
              spellCheck="false"
              aria-label={t('body.aria')}
            />
          </CopyField>
          {jsonError && <p className="bad small">{t('body.invalidJson', { msg: jsonError })}</p>}
        </>
      )}
      {body.mode === 'urlencoded' && (
        <KeyValueTable rows={body.urlencoded} onChange={(urlencoded) => set({ urlencoded })} ariaLabel={t('body.formAria')} />
      )}
      {body.mode === 'formdata' && (
        <KeyValueTable rows={body.formdata} onChange={(formdata) => set({ formdata })} ariaLabel={t('body.multipartAria')} />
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
  const t = useT()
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
            {t('editor.unsaved')}
            <select
              className="field compact"
              value={collectionId ?? ''}
              onChange={(e) => onCollectionChange(e.target.value || null)}
            >
              <option value="">{t('editor.none')}</option>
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
          placeholder={t('editor.namePh')}
          aria-label={t('editor.namePh')}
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
          aria-label={t('editor.method')}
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
          placeholder={t('editor.urlPh')}
          aria-label="URL"
          spellCheck="false"
        />
        {loading ? (
          <button type="submit" className="btn danger">
            {t('editor.cancel')}
          </button>
        ) : (
          <button type="submit" className="btn primary" title={t('editor.sendTitle')}>
            {t('editor.send')}
          </button>
        )}
        <button type="button" className="btn" onClick={onSave} title={t('editor.saveTitle')} disabled={!dirty && path.length > 0}>
          {t('editor.save')}
        </button>
      </form>

      {missing.length > 0 && (
        <p className="warn small rq-missing">
          {t('editor.missingVars', { list: missing.map((m) => `{{${m}}}`).join(', ') })}
        </p>
      )}

      <div className="rq-split">
        <section className="card rq-config">
          <div className="subtabs" role="tablist">
            {tabs.map((x) => (
              <button key={x.id} role="tab" aria-selected={tab === x.id} className={tab === x.id ? 'on' : ''} onClick={() => setTab(x.id)}>
                {x.label}
                {x.n ? <span className="n">{x.n}</span> : null}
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
                  {t('editor.contentTypeAuto')}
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
