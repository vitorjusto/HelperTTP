import { newHeaderRow, withTrailingBlank } from './mockModel'

// Editor de headers no estilo do Postman: uma linha por header (ativo + chave + valor).
// Digitar na última linha (vazia) cria automaticamente a próxima.
export default function MockHeaders({ rows, onChange }) {
  const update = (id, patch) =>
    onChange(withTrailingBlank(rows.map((r) => (r.id === id ? { ...r, ...patch } : r))))

  const remove = (id) => {
    const rest = rows.filter((r) => r.id !== id)
    onChange(withTrailingBlank(rest.length ? rest : [newHeaderRow()]))
  }

  const lastId = rows[rows.length - 1]?.id

  return (
    <div className="headers" role="group" aria-label="Headers">
      <div className="headers-title">Headers</div>
      {rows.map((r) => {
        const isNew = r.id === lastId
        return (
          <div key={r.id} className={`hrow ${r.enabled ? '' : 'off'}`}>
            <input
              type="checkbox"
              checked={r.enabled}
              disabled={isNew}
              onChange={(e) => update(r.id, { enabled: e.target.checked })}
              aria-label="Usar este header"
            />
            <input
              className="field mono"
              value={r.key}
              onChange={(e) => update(r.id, { key: e.target.value })}
              placeholder="Chave"
              aria-label="Chave do header"
              spellCheck="false"
            />
            <input
              className="field mono"
              value={r.value}
              onChange={(e) => update(r.id, { value: e.target.value })}
              placeholder="Valor"
              aria-label="Valor do header"
              spellCheck="false"
            />
            <button
              className="ghost"
              onClick={() => remove(r.id)}
              disabled={isNew}
              aria-label="Remover header"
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
