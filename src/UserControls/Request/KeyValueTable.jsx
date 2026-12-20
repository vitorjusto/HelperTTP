import { newKv, withBlank } from './requestModel'
import { useT } from '../../i18n'

// Tabela chave/valor no estilo do Postman (params, headers, form, variáveis).
// Digitar na última linha (vazia) cria automaticamente a próxima.
export default function KeyValueTable({
  rows,
  onChange,
  keyLabel,
  valueLabel,
  ariaLabel,
  valueType = 'text',
}) {
  const t = useT()
  keyLabel ??= t('kv.key')
  valueLabel ??= t('kv.value')
  ariaLabel ??= t('kv.table')
  const update = (id, patch) => onChange(withBlank(rows.map((r) => (r.id === id ? { ...r, ...patch } : r))))

  const remove = (id) => {
    const rest = rows.filter((r) => r.id !== id)
    onChange(withBlank(rest.length ? rest : [newKv()]))
  }

  const lastId = rows[rows.length - 1]?.id

  return (
    <div className="kvt" role="group" aria-label={ariaLabel}>
      <div className="kvt-head">
        <span />
        <span>{keyLabel}</span>
        <span>{valueLabel}</span>
        <span />
      </div>
      {rows.map((r) => {
        const isNew = r.id === lastId && !r.key && !r.value
        return (
          <div key={r.id} className={`hrow ${r.enabled ? '' : 'off'}`}>
            <input
              type="checkbox"
              checked={r.enabled}
              disabled={isNew}
              onChange={(e) => update(r.id, { enabled: e.target.checked })}
              aria-label={t('kv.enabled')}
            />
            <input
              className="field mono"
              value={r.key}
              onChange={(e) => update(r.id, { key: e.target.value })}
              placeholder={keyLabel}
              aria-label={keyLabel}
              spellCheck="false"
            />
            <input
              className="field mono"
              type={valueType}
              value={r.value}
              onChange={(e) => update(r.id, { value: e.target.value })}
              placeholder={valueLabel}
              aria-label={valueLabel}
              spellCheck="false"
            />
            <button
              className="ghost"
              onClick={() => remove(r.id)}
              disabled={isNew}
              aria-label={t('kv.removeRow')}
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
