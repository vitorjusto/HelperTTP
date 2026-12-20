import { useLayoutEffect, useRef } from 'react'
import { formatDuration, formatSize, shortType, statusClass } from './watchFormat'
import { useT } from '../../i18n'

function displayUrl(f) {
  return `${f.host}${f.path}`
}

export default function WatchList({ flows, selectedId, onSelect }) {
  const t = useT()
  const box = useRef(null)
  const stick = useRef(true) // acompanha o fim da lista, a menos que o usuário tenha subido

  const onScroll = () => {
    const el = box.current
    stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40
  }

  useLayoutEffect(() => {
    const el = box.current
    if (el && stick.current) el.scrollTop = el.scrollHeight
  }, [flows.length])

  // setas ↑/↓ trocam a seleção
  const onKeyDown = (e) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    e.preventDefault()
    const i = flows.findIndex((f) => f.id === selectedId)
    const next = flows[e.key === 'ArrowDown' ? Math.min(i + 1, flows.length - 1) : Math.max(i - 1, 0)]
    if (next) onSelect(next.id)
  }

  return (
    <div className="flows" ref={box} onScroll={onScroll} onKeyDown={onKeyDown}>
      <table>
        <thead>
          <tr>
            <th className="c-n">#</th>
            <th className="c-m">{t('watch.colMethod')}</th>
            <th>URL</th>
            <th className="c-s">{t('watch.colStatus')}</th>
            <th className="c-t">{t('watch.colType')}</th>
            <th className="c-z">{t('watch.colSize')}</th>
            <th className="c-d">{t('watch.colTime')}</th>
          </tr>
        </thead>
        <tbody>
          {flows.map((f) => {
            const status = f.res?.status
            return (
              <tr
                key={f.id}
                className={f.id === selectedId ? 'on' : ''}
                onClick={() => onSelect(f.id)}
                tabIndex={f.id === selectedId ? 0 : -1}
              >
                <td className="c-n">{f.seq}</td>
                <td className="c-m mono">{f.method}</td>
                <td className="c-u mono" title={f.url}>{displayUrl(f)}</td>
                <td className={`c-s mono ${f.error ? 'bad' : statusClass(status)}`}>
                  {f.error ? t('watch.error') : status ?? '…'}
                </td>
                <td className="c-t">{f.res ? shortType(f.res.headers) : ''}</td>
                <td className="c-z">{f.res ? formatSize(f.res.body.size) : ''}</td>
                <td className="c-d">{formatDuration(f.duration)}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
