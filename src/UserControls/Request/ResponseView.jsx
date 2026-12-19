import { useMemo, useState } from 'react'
import { formatDuration, formatSize, getHeader, prettyBody, statusClass } from '../Watch/watchFormat'
import CopyField from '../../Controls/CopyField'

const PRETTY_LIMIT = 2 * 1024 * 1024 // acima disso mostra cru (indentar fica lento)

export default function ResponseView({ response }) {
  const [tab, setTab] = useState('body')
  const [mode, setMode] = useState('pretty')

  const res = response?.result
  const type = res ? getHeader(res.headers, 'content-type') : ''
  const text = res?.body?.text ?? ''

  const shown = useMemo(() => {
    if (!res || res.body?.binary) return ''
    if (mode === 'raw' || text.length > PRETTY_LIMIT) return text
    return prettyBody(text, type)
  }, [res, mode, text, type])

  if (!response) {
    return (
      <section className="card rq-response blank">
        <p className="empty">Clique em Enviar para ver a resposta aqui.</p>
        <p className="empty small">Ctrl+Enter envia · Ctrl+S salva</p>
      </section>
    )
  }

  if (response.loading) {
    return (
      <section className="card rq-response blank">
        <span className="spinner" aria-hidden="true" />
        <p className="empty">Enviando…</p>
      </section>
    )
  }

  if (response.error) {
    return (
      <section className="card rq-response blank">
        <p className="bad">Não foi possível obter resposta</p>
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
          Redirecionado para <span className="mono">{res.url}</span>
        </p>
      )}

      {tab === 'body' && (
        <>
          {!res.body?.binary && text && (
            <div className="rq-res-tools">
              <div className="seg">
                <button className={mode === 'pretty' ? 'on' : ''} onClick={() => setMode('pretty')}>
                  Pretty
                </button>
                <button className={mode === 'raw' ? 'on' : ''} onClick={() => setMode('raw')}>
                  Raw
                </button>
              </div>
              <span className="empty small">{type.split(';')[0]}</span>
            </div>
          )}
          <div className="rq-res-body">
            {isImage ? (
              <img className="preview" alt="Resposta" src={`data:${type.split(';')[0]};base64,${res.body.base64}`} />
            ) : res.body?.binary ? (
              <p className="empty">Conteúdo binário ({formatSize(res.body.size)}).</p>
            ) : text ? (
              <>
                {res.body.truncated && <p className="empty small">Corpo cortado: mostrando o início de {formatSize(res.body.size)}.</p>}
                <CopyField text={shown} className="grow-field">
                  <pre className="body mono">{shown}</pre>
                </CopyField>
              </>
            ) : (
              <p className="empty">Sem corpo.</p>
            )}
          </div>
        </>
      )}

      {tab === 'headers' && (
        <div className="rq-res-body">
          <CopyField text={() => res.headers.map(([k, v]) => `${k}: ${v}`).join('\n')} label="Copiar headers">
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
