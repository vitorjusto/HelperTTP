import { METHODS } from './mockModel'
import MockHeaders from './MockHeaders'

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

      <MockHeaders rows={ep.headers} onChange={(headers) => onChange({ headers })} />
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
        <div className="result-head">
          <input
            className={`status ${statusClass(ep.status)}`}
            value={ep.status}
            onChange={(e) => onChange({ status: e.target.value })}
            placeholder="200"
            aria-label="Status da resposta"
            inputMode="numeric"
            maxLength={3}
            disabled={ep.offline}
          />
          <label
            className="switch"
            title="Derruba a conexão sem responder nada, como se o aparelho estivesse sem internet"
          >
            <span>Sem internet</span>
            <input
              type="checkbox"
              checked={!!ep.offline}
              onChange={(e) => onChange({ offline: e.target.checked })}
            />
            <i aria-hidden="true" />
          </label>
        </div>
        <textarea
          className="field response mono"
          rows={5}
          value={ep.response}
          onChange={(e) => onChange({ response: e.target.value })}
          placeholder={ep.offline ? 'A conexão será derrubada, sem resposta' : 'Resposta'}
          aria-label="Resposta"
          spellCheck="false"
          disabled={ep.offline}
        />
      </div>
    </section>
  )
}
