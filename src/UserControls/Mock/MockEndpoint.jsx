import { METHODS } from './mockModel'

function statusClass(s) {
  const n = Number(s)
  if (!s || Number.isNaN(n)) return ''
  return n < 400 ? 'ok' : 'bad'
}

// Uma requisição (regra) da aba: o que casar + o que responder.
export default function MockEndpoint({ endpoint: ep, canRemove, onChange, onRemove }) {
  return (
    <section className="card endpoint">
      <div className="row">
        <select
          className="field method"
          value={ep.method}
          onChange={(e) => onChange({ method: e.target.value })}
          aria-label="Método HTTP"
        >
          {METHODS.map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
        <input
          className="field grow mono"
          value={ep.url}
          onChange={(e) => onChange({ url: e.target.value })}
          placeholder="URL"
          aria-label="URL"
          spellCheck="false"
        />
        {canRemove && (
          <button className="ghost" onClick={onRemove} aria-label="Remover requisição">
            ×
          </button>
        )}
      </div>

      <textarea
        className="field mono"
        rows={3}
        value={ep.headers}
        onChange={(e) => onChange({ headers: e.target.value })}
        placeholder="Headers (Chave: valor, um por linha)"
        aria-label="Headers"
        spellCheck="false"
      />
      <textarea
        className="field mono"
        rows={3}
        value={ep.body}
        onChange={(e) => onChange({ body: e.target.value })}
        placeholder="Body"
        aria-label="Body"
        spellCheck="false"
      />

      <hr />

      <div className="result">
        <input
          className={`status ${statusClass(ep.status)}`}
          value={ep.status}
          onChange={(e) => onChange({ status: e.target.value })}
          placeholder="200"
          aria-label="Status da resposta"
          inputMode="numeric"
          maxLength={3}
        />
        <textarea
          className="field response mono"
          rows={5}
          value={ep.response}
          onChange={(e) => onChange({ response: e.target.value })}
          placeholder="Resposta"
          aria-label="Resposta"
          spellCheck="false"
        />
      </div>
    </section>
  )
}
