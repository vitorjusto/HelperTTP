import { newHeaderRow, regexProblem, withTrailingBlank } from './mockModel'
import { useT } from '../../i18n'

// Editor de headers no estilo do Postman: uma linha por header (ativo + chave + valor).
// Digitar na última linha (vazia) cria automaticamente a próxima.
export default function MockHeaders({ rows, onChange, regex, title = 'Headers' }) {
  const t = useT()
  const update = (id, patch) =>
    onChange(withTrailingBlank(rows.map((r) => (r.id === id ? { ...r, ...patch } : r))))

  const remove = (id) => {
    const rest = rows.filter((r) => r.id !== id)
    onChange(withTrailingBlank(rest.length ? rest : [newHeaderRow()]))
  }

  const lastId = rows[rows.length - 1]?.id
  const cls = (v) => `field mono ${regex ? 'rx' : ''} ${regex && regexProblem(v) ? 'invalid' : ''}`

  return (
    <div className="headers" role="group" aria-label={title}>
      <div className="headers-title">{title}</div>
      {rows.map((r) => {
        const isNew = r.id === lastId
        return (
          <div key={r.id} className={`hrow ${r.enabled ? '' : 'off'}`}>
            <input
              type="checkbox"
              checked={r.enabled}
              disabled={isNew}
              onChange={(e) => update(r.id, { enabled: e.target.checked })}
              aria-label={t('hdr.use')}
            />
            <input
              className={cls(r.key)}
              value={r.key}
              onChange={(e) => update(r.id, { key: e.target.value })}
              placeholder={regex ? t('hdr.keyRegex') : t('hdr.key')}
              aria-label={t('hdr.keyAria')}
              spellCheck="false"
            />
            <input
              className={cls(r.value)}
              value={r.value}
              onChange={(e) => update(r.id, { value: e.target.value })}
              placeholder={regex ? t('hdr.valueRegex') : t('hdr.value')}
              aria-label={t('hdr.valueAria')}
              spellCheck="false"
            />
            <button
              className="ghost"
              onClick={() => remove(r.id)}
              disabled={isNew}
              aria-label={t('hdr.remove')}
              style={isNew ? { visibility: 'hidden' } : undefined}
            >
              ×
            </button>
          </div>
        )
      })}
    </div>
  )
}
