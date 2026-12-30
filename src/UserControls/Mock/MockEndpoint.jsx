import { useState } from 'react'
import { COLORS, hasScriptCall, METHODS, regexProblem } from './mockModel'
import CopyField from '../../Controls/CopyField'
import RenameInput from '../../Controls/RenameInput'
import MockHeaders from './MockHeaders'
import ColorPicker from './ColorPicker'
import InfoTip from './InfoTip'
import { useT } from '../../i18n'

function statusClass(s) {
  const n = Number(s)
  if (!s || Number.isNaN(n)) return ''
  return n < 400 ? 'ok' : 'bad'
}

// Uma requisição (regra) da aba: título, o que casar e o que responder.
export default function MockEndpoint({ endpoint: ep, tabName, scriptCalls, canRemove, onChange, onRemove, dnd }) {
  const t = useT()
  const [editingTitle, setEditingTitle] = useState(false)
  const title = ep.title || tabName || t('rule.titlePh')
  const methods = [...new Set([...METHODS, ...scriptCalls, ep.method])]
  const color = COLORS.find((c) => c.id === ep.color)
  const rx = !!ep.regex
  const fieldCls = (v) => `field mono ${rx ? 'rx' : ''} ${rx && regexProblem(v) ? 'invalid' : ''}`

  // ao desligar o regex, o método volta a ser um dos valores da lista
  const toggleRegex = (on) =>
    onChange(
      on
        ? { regex: true }
        : { regex: false, method: METHODS.includes(ep.method) || hasScriptCall(ep.method) ? ep.method : 'GET' },
    )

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
          title={t('rule.dragHint')}
          aria-label={t('rule.dragAria')}
        >
          <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="currentColor">
            {[4, 8, 12].flatMap((y) => [5.5, 10.5].map((x) => <circle key={`${x}-${y}`} cx={x} cy={y} r="1.2" />))}
          </svg>
        </span>
        {editingTitle ? (
          <RenameInput
            value={title}
            onDone={(name) => {
              setEditingTitle(false)
              if (name !== title) onChange({ title: name })
            }}
          />
        ) : (
          <span
            className="endpoint-title"
            role="button"
            tabIndex={0}
            title={t('rule.titleHint')}
            onDoubleClick={() => setEditingTitle(true)}
            onKeyDown={(e) => {
              if (e.key !== 'Enter') return
              e.preventDefault()
              setEditingTitle(true)
            }}
          >
            {title}
          </span>
        )}
        <ColorPicker value={ep.color} onChange={(c) => onChange({ color: c })} />
        {canRemove && (
          <button className="ghost" onClick={onRemove} aria-label={t('rule.remove')}>
            ×
          </button>
        )}
      </div>

      <div className="regex-row">
        <label className="switch mini">
          <span>{t('rule.regex')}</span>
          <input type="checkbox" checked={rx} onChange={(e) => toggleRegex(e.target.checked)} />
          <i aria-hidden="true" />
        </label>
        <InfoTip text={t('rule.regexHelp')} />
      </div>

      <div className="row">
        {rx ? (
          <input
            className={`${fieldCls(ep.method)} method`}
            value={ep.method}
            onChange={(e) => onChange({ method: e.target.value })}
            list="mx-methods"
            placeholder={t('rule.methodRegex')}
            aria-label={t('rule.methodRegexAria')}
            spellCheck="false"
          />
        ) : (
          <select
            className="field method"
            value={ep.method}
            onChange={(e) => onChange({ method: e.target.value })}
            aria-label={t('rule.methodAria')}
          >
            {methods.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        )}
        <input
          className={`${fieldCls(ep.url)} grow`}
          value={ep.url}
          onChange={(e) => onChange({ url: e.target.value })}
          placeholder={rx ? t('rule.urlRegex') : 'URL'}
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
        placeholder={rx ? t('rule.bodyRegex') : t('rule.body')}
        aria-label={t('rule.body')}
        spellCheck="false"
      />
      </CopyField>

      <hr />

      <div className="result">
        <div className="result-head">
          <input
            className={`status ${statusClass(ep.status)} ${ep.status.includes('{') ? 'call' : ''}`}
            value={ep.status}
            onChange={(e) => onChange({ status: e.target.value })}
            placeholder="200"
            aria-label={t('rule.status')}
            disabled={ep.offline}
          />
          <label
            className="switch"
            title={t('rule.offlineHint')}
          >
            <span>{t('rule.offline')}</span>
            <input
              type="checkbox"
              checked={!!ep.offline}
              onChange={(e) => onChange({ offline: e.target.checked })}
            />
            <i aria-hidden="true" />
          </label>
        </div>
        <MockHeaders
          title={t('rule.responseHeaders')}
          rows={ep.responseHeaders}
          onChange={(responseHeaders) => onChange({ responseHeaders })}
        />
        <CopyField text={ep.response}>
        <textarea
          className="field response mono"
          rows={5}
          value={ep.response}
          onChange={(e) => onChange({ response: e.target.value })}
          placeholder={ep.offline ? t('rule.offlinePh') : t('rule.response')}
          aria-label={t('rule.response')}
          spellCheck="false"
          disabled={ep.offline}
        />
        </CopyField>
      </div>
    </section>
  )
}
