import KeyValueTable from './KeyValueTable'
import { countRequests } from './requestModel'

// Configurações da coleção: nome e variáveis de ambiente ({{nome}}).
// As alterações valem na hora (não precisa salvar).
export default function CollectionSettings({ collection, onChange, onExport }) {
  if (!collection) return <p className="empty">Coleção não encontrada.</p>
  const n = countRequests(collection)

  return (
    <div className="rq-editor">
      <section className="card rq-settings">
        <div className="rq-settings-head">
          <div>
            <h2>Configurações da coleção</h2>
            <p className="empty small">
              {n} requisição(ões). As alterações são salvas automaticamente.
            </p>
          </div>
          <button className="btn" onClick={onExport}>
            Exportar coleção
          </button>
        </div>

        <label className="rq-label">
          Nome
          <input
            className="field"
            value={collection.name}
            onChange={(e) => onChange({ name: e.target.value })}
            placeholder="Nome da coleção"
            spellCheck="false"
          />
        </label>

        <div className="rq-vars">
          <div className="headers-title">Variáveis de ambiente</div>
          <p className="empty small">
            Use <code className="mono">{'{{nome}}'}</code> na URL, params, headers, auth ou body de qualquer requisição desta
            coleção. Ex.: <code className="mono">{'{{baseUrl}}/users'}</code>. Desmarque a caixa para desativar uma variável.
          </p>
          <KeyValueTable
            rows={collection.variables}
            onChange={(variables) => onChange({ variables })}
            keyLabel="Variável"
            valueLabel="Valor"
            ariaLabel="Variáveis da coleção"
          />
        </div>
      </section>
    </div>
  )
}
