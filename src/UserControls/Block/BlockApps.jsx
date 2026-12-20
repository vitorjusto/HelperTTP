import { newAppRow, withTrailingBlank } from './blockModel'
import { useT } from '../../i18n'

// Lista de apps no mesmo estilo dos headers: um nome por linha, e digitar na
// última linha (vazia) cria a próxima.
export default function BlockApps({ rows, onChange, disabled }) {
  const t = useT()
  const update = (id, patch) =>
    onChange(withTrailingBlank(rows.map((r) => (r.id === id ? { ...r, ...patch } : r))))

  const remove = (id) => {
    const rest = rows.filter((r) => r.id !== id)
    onChange(withTrailingBlank(rest.length ? rest : [newAppRow()]))
  }

  const lastId = rows[rows.length - 1]?.id

  return (
    <div className="headers" role="group" aria-label={t('block.listAria')}>
      {rows.map((r) => {
        const isNew = r.id === lastId
        return (
          <div key={r.id} className={`hrow single ${r.enabled ? '' : 'off'}`}>
            <input
              type="checkbox"
              checked={r.enabled}
              disabled={isNew || disabled}
              onChange={(e) => update(r.id, { enabled: e.target.checked })}
              aria-label={t('block.rowCheck')}
            />
            <input
              className="field mono"
              value={r.name}
              onChange={(e) => update(r.id, { name: e.target.value })}
              placeholder={t('block.namePh')}
              aria-label={t('block.nameAria')}
              spellCheck="false"
              disabled={disabled}
            />
            <button
              className="ghost"
              onClick={() => remove(r.id)}
              disabled={isNew || disabled}
              aria-label={t('block.remove')}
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
