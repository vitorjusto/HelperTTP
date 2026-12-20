import { useMemo, useState } from 'react'
import { formatDuration, formatSize, getHeader, statusClass } from '../Watch/watchFormat'
import CopyField from '../../Controls/CopyField'
import { useT } from '../../i18n'

const FORMAT_LIMIT = 2 * 1024 * 1024 // acima disso mostra como chegou (reformatar fica lento)

// tenta ler o corpo como JSON (pelo Content-Type ou pela cara do texto)
function parseJson(text, type) {
  if (!text || !(/json/i.test(type) || /^\s*[[{]/.test(text))) return undefined
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

export default function ResponseView({ response }) {
  const t = useT()
  const [tab, setTab] = useState('body')
  const [mode, setMode] = useState('pretty') // pretty = indentado | minify = uma linha

  const res = response?.result
  const type = res ? getHeader(res.headers, 'content-type') : ''
  const text = res?.body?.text ?? ''
  const tooBig = text.length > FORMAT_LIMIT

  const json = useMemo(() => (tooBig ? undefined : parseJson(text, type)), [text, type, tooBig])
  const isJson = json !== undefined

  const shown = useMemo(() => {
    if (!res || res.body?.binary) return ''
    if (!isJson) return text
    return mode === 'minify' ? JSON.stringify(json) : JSON.stringify(json, null, 2)
  }, [res, isJson, json, mode, text])

  if (!response) {
    return (
      <section className="card rq-response blank">
        <p className="empty">{t('res.blank')}</p>
        <p className="empty small">{t('res.shortcuts')}</p>
      </section>
    )
  }

  if (response.loading) {
    return (
      <section className="card rq-response blank">
        <span className="spinner" aria-hidden="true" />
        <p className="empty">{t('res.sending')}</p>
      </section>
    )
  }

  if (response.error) {
    return (
      <section className="card rq-response blank">
        <p className="bad">{t('res.noResponse')}</p>
        <CopyField text={response.error} className="rq-error-wrap">
          <pre className="body mono rq-error">{response.error}</pre>
        </CopyField>
      </section>
    )
  }

  const isImage = /^image\//i.test(type) && !!res.body?.base64

  return (
    <section className="card rq-response">
      <div className="rq-res-head">
        <div className="subtabs" role="tablist">
          <button role="tab" aria-selected={tab === 'body'} className={tab === 'body' ? 'on' : ''} onClick={() => setTab('body')}>
            Body
          </button>
          <button role="tab" aria-selected={tab === 'headers'} className={tab === 'headers' ? 'on' : ''} onClick={() => setTab('headers')}>
            Headers<span className="n">{res.headers.length}</span>
          </button>
        </div>
        <div className="rq-res-meta mono">
          <span className={statusClass(res.status)}>
            {res.status} {res.statusText}
          </span>
          <span>{formatDuration(res.time)}</span>
          <span>{formatSize(res.body?.size ?? 0)}</span>
        </div>
      </div>

      {res.redirected && (
        <p className="empty small">
          {t('res.redirected')} <span className="mono">{res.url}</span>
        </p>
      )}

      {tab === 'body' && (
        <>
          {!res.body?.binary && text && (
            <div className="rq-res-tools">
              {isJson && (
                <div className="seg">
                  <button className={mode === 'pretty' ? 'on' : ''} onClick={() => setMode('pretty')} title={t('body.prettyTitle')}>
                    {t('body.pretty')}
                  </button>
                  <button className={mode === 'minify' ? 'on' : ''} onClick={() => setMode('minify')} title={t('body.minifyTitle')}>
                    {t('body.minify')}
                  </button>
                </div>
              )}
              <span className="empty small">{type.split(';')[0]}</span>
              {tooBig && <span className="empty small">· {t('res.tooBig')}</span>}
            </div>
          )}
          <div className="rq-res-body">
            {isImage ? (
              <img className="preview" alt={t('res.image')} src={`data:${type.split(';')[0]};base64,${res.body.base64}`} />
            ) : res.body?.binary ? (
              <p className="empty">{t('res.binary', { size: formatSize(res.body.size) })}</p>
            ) : text ? (
              <>
                {res.body.truncated && <p className="empty small">{t('res.truncated', { size: formatSize(res.body.size) })}</p>}
                <CopyField text={shown} className="grow-field">
                  <pre className={`body mono ${mode === 'minify' && isJson ? 'wrap' : ''}`}>{shown}</pre>
                </CopyField>
              </>
            ) : (
              <p className="empty">{t('res.noBody')}</p>
            )}
          </div>
        </>
      )}

      {tab === 'headers' && (
        <div className="rq-res-body">
          <CopyField text={() => res.headers.map(([k, v]) => `${k}: ${v}`).join('\n')} label={t('res.copyHeaders')}>
            <dl className="kv mono rq-res-headers">
              {res.headers.map(([k, v], i) => (
                <div key={i}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          </CopyField>
        </div>
      )}
    </section>
  )
}
