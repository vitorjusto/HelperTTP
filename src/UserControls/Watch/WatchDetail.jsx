import { useState } from 'react'
import CopyField from '../../Controls/CopyField'
import { formatDuration, formatSize, getHeader, prettyBody, statusClass } from './watchFormat'

function Headers({ headers }) {
  if (!headers?.length) return <p className="empty">Sem headers.</p>
  return (
    <dl className="kv mono">
      {headers.map(([k, v], i) => (
        <div key={i}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  )
}

function Body({ body, headers }) {
  if (!body || body.size === 0) return <p className="empty">Sem corpo.</p>
  const type = getHeader(headers, 'content-type')

  if (body.image) {
    return <img className="preview" alt="Pré-visualização" src={`data:${type.split(';')[0]};base64,${body.image}`} />
  }
  if (body.binary) return <p className="empty">Conteúdo binário ({formatSize(body.size)}).</p>

  return (
    <>
      {body.truncated && (
        <p className="empty">Corpo cortado: mostrando o início de {formatSize(body.size)}.</p>
      )}
      <CopyField text={() => prettyBody(body.text, type)}>
        <pre className="body mono">{prettyBody(body.text, type)}</pre>
      </CopyField>
    </>
  )
}

function Section({ title, children }) {
  return (
    <section className="detail-section">
      <h3>{title}</h3>
      {children}
    </section>
  )
}

export default function WatchDetail({ flow, onClose }) {
  const [tab, setTab] = useState('res')
  const status = flow.res?.status

  return (
    <aside className="card detail" aria-label="Detalhes da requisição">
      <header className="detail-head">
        <div className="detail-title">
          <span className="mono method">{flow.method}</span>
          <span className="mono url" title={flow.url}>{flow.url}</span>
        </div>
        <button className="ghost" onClick={onClose} aria-label="Fechar detalhes">×</button>
      </header>

      <div className="detail-meta">
        <span className={`mono ${flow.error ? 'bad' : statusClass(status)}`}>
          {flow.error ? 'erro' : status ? `${status} ${flow.res.reason}` : 'aguardando…'}
        </span>
        {flow.duration != null && <span>{formatDuration(flow.duration)}</span>}
        {flow.res && <span>{formatSize(flow.res.body.size)}</span>}
        <span>{flow.httpVersion}</span>
      </div>

      <div className="tabs sub" role="tablist">
        {[['req', 'Requisição'], ['res', 'Resposta']].map(([id, label]) => (
          <div key={id} className={`tab ${tab === id ? 'on' : ''}`}>
            <button role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>{label}</button>
          </div>
        ))}
      </div>

      <div className="detail-body">
        {tab === 'req' && (
          <>
            <Section title="Headers"><Headers headers={flow.headers} /></Section>
            <Section title="Body"><Body body={flow.body} headers={flow.headers} /></Section>
          </>
        )}

        {tab === 'res' && (
          flow.error ? (
            <p className="bad">{flow.error}</p>
          ) : flow.res ? (
            <>
              <Section title="Headers"><Headers headers={flow.res.headers} /></Section>
              <Section title="Body"><Body body={flow.res.body} headers={flow.res.headers} /></Section>
            </>
          ) : (
            <p className="empty">Aguardando a resposta…</p>
          )
        )}
      </div>
    </aside>
  )
}
