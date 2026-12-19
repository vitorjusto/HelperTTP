import { COLORS, METHODS, regexProblem } from './mockModel'
import CopyField from '../../Controls/CopyField'
import MockHeaders from './MockHeaders'
import ColorPicker from './ColorPicker'
import InfoTip from './InfoTip'

function statusClass(s) {
  const n = Number(s)
  if (!s || Number.isNaN(n)) return ''
  return n < 400 ? 'ok' : 'bad'
}

const REGEX_HELP =
  'Com este botão ligado, Método, URL, Headers e Body desta regra passam a ser expressões regulares ' +
  '(sintaxe do Python). A resposta não muda. ' +
  'Método e nome do header precisam casar por inteiro, sem diferenciar maiúsculas (ex.: GET|POST). ' +
  'URL (inclui a query string), valor do header e body casam se o padrão aparecer em qualquer ponto; ' +
  'use ^ e $ para exigir o texto inteiro. ' +
  'Ex.: ^https://api\\.site\\.com/users/\\d+$ . Dica: (?i) no começo ignora maiúsculas. ' +
  'Se duas regras casarem, vale a que estiver mais acima.'

// Uma requisição (regra) da aba: título, o que casar e o que responder.
export default function MockEndpoint({ endpoint: ep, tabName, canRemove, onChange, onRemove, dnd }) {
  const color = COLORS.find((c) => c.id === ep.color)
  const rx = !!ep.regex
  const fieldCls = (v) => `field mono ${rx ? 'rx' : ''} ${rx && regexProblem(v) ? 'invalid' : ''}`

  // ao desligar o regex, o método volta a ser um dos valores da lista
  const toggleRegex = (on) =>
    onChange(on ? { regex: true } : { regex: false, method: METHODS.includes(ep.method) ? ep.method : 'GET' })

  return (
    <section
      className={`card endpoint ${color ? 'tinted' : ''} ${rx ? 'regex-on' : ''} ${dnd.dragging ? 'dragging' : ''} ${dnd.over ? 'drop-over' : ''}`}
      style={color ? { '--tint': color.hex } : undefined}
      onDragOver={dnd.onDragOver}
      onDrop={dnd.onDrop}
    >
      <div className="endpoint-head">
        <span
          className="grip"
          draggable
          onDragStart={dnd.onDragStart}
          onDragEnd={dnd.onDragEnd}
          title="Arraste para reordenar"
          aria-label="Arrastar para reordenar"
        >
          <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="currentColor">
            {[4, 8, 12].flatMap((y) => [5.5, 10.5].map((x) => <circle key={`${x}-${y}`} cx={x} cy={y} r="1.2" />))}
          </svg>
        </span>
        <input
          className="field title"
          value={ep.title ?? tabName}
          onChange={(e) => onChange({ title: e.target.value })}
          placeholder={tabName || 'Título da regra'}
          aria-label="Título da regra"
          spellCheck="false"
        />
        <ColorPicker value={ep.color} onChange={(c) => onChange({ color: c })} />
        {canRemove && (
          <button className="ghost" onClick={onRemove} aria-label="Remover requisição">
            ×
          </button>
        )}
      </div>

      <div className="regex-row">
        <label className="switch mini">
          <span>Regular expression</span>
          <input type="checkbox" checked={rx} onChange={(e) => toggleRegex(e.target.checked)} />
          <i aria-hidden="true" />
        </label>
        <InfoTip text={REGEX_HELP} />
      </div>

      <div className="row">
        {rx ? (
          <input
            className={`${fieldCls(ep.method)} method`}
            value={ep.method}
            onChange={(e) => onChange({ method: e.target.value })}
            list="mx-methods"
            placeholder="Método (regex)"
            aria-label="Método HTTP (regex)"
            spellCheck="false"
          />
        ) : (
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
        )}
        <input
          className={`${fieldCls(ep.url)} grow`}
          value={ep.url}
          onChange={(e) => onChange({ url: e.target.value })}
          placeholder={rx ? 'URL (regex)' : 'URL'}
          aria-label="URL"
          spellCheck="false"
        />
      </div>

      <MockHeaders rows={ep.headers} regex={rx} onChange={(headers) => onChange({ headers })} />
      <CopyField text={ep.body}>
      <textarea
        className={fieldCls(ep.body)}
        rows={3}
        value={ep.body}
        onChange={(e) => onChange({ body: e.target.value })}
        placeholder={rx ? 'Body (regex)' : 'Body'}
        aria-label="Body"
        spellCheck="false"
      />
      </CopyField>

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
        <CopyField text={ep.response}>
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
        </CopyField>
      </div>
    </section>
  )
}
