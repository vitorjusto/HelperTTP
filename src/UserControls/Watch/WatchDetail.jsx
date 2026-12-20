import { useState } from 'react'
import CopyField from '../../Controls/CopyField'
import { formatDuration, formatSize, getHeader, prettyBody, statusClass } from './watchFormat'
import { useT } from '../../i18n'

function Headers({ headers }) {
  const t = useT()
  if (!headers?.length) return <p className="empty">{t('watch.noHeaders')}</p>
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
  const t = useT()
  if (!body || body.size === 0) return <p className="empty">{t('watch.noBody')}</p>
  const type = getHeader(headers, 'content-type')

  if (body.image) {
    return <img className="preview" alt={t('watch.preview')} src={`data:${type.split(';')[0]};base64,${body.image}`} />
  }
  if (body.binary) return <p className="empty">{t('res.binary', { size: formatSize(body.size) })}</p>

  return (
    <>
      {body.truncated && <p className="empty">{t('res.truncated', { size: formatSize(body.size) })}</p>}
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
  const t = useT()
  const [tab, setTab] = useState('res')
  const status = flow.res?.status

  return (
    <aside className="card detail" aria-label={t('watch.details')}>
      <header className="detail-head">
        <div className="detail-title">
          <span className="mono method">{flow.method}</span>
          <span className="mono url" title={flow.url}>{flow.url}</span>
        </div>
        <button className="ghost" onClick={onClose} aria-label={t('watch.closeDetails')}>×</button>
      </header>

      <div className="detail-meta">
        <span className={`mono ${flow.error ? 'bad' : statusClass(status)}`}>
          {flow.error ? t('watch.error') : status ? `${status} ${flow.res.reason}` : t('watch.waitingShort')}
        </span>
        {flow.duration != null && <span>{formatDuration(flow.duration)}</span>}
        {flow.res && <span>{formatSize(flow.res.body.size)}</span>}
        <span>{flow.httpVersion}</span>
        {/* aplicativo que fez a requisição (vem do modo local do mitmproxy) */}
        <span className="detail-app" title={flow.pid ? `PID ${flow.pid}` : undefined}>
          {t('watch.app')}: <b className="mono">{flow.app || t('watch.appUnknown')}</b>
        </span>
      </div>

      <div className="tabs sub" role="tablist">
        {[['req', t('watch.request')], ['res', t('watch.response')]].map(([id, label]) => (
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
            <CopyField text={flow.error}>
              <pre className="body mono bad">{flow.error}</pre>
            </CopyField>
          ) : flow.res ? (
            <>
              <Section title="Headers"><Headers headers={flow.res.headers} /></Section>
              <Section title="Body"><Body body={flow.res.body} headers={flow.res.headers} /></Section>
            </>
          ) : (
            <p className="empty">{t('watch.waitingResponse')}</p>
          )
        )}
      </div>
    </aside>
  )
}
