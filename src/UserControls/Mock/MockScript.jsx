import CopyField from '../../Controls/CopyField'
import { useT } from '../../i18n'

export default function MockScript({ script: s, onChange, onRemove }) {
  const t = useT()

  return (
    <section className="card endpoint">
      <div className="endpoint-head">
        <input
          className="field title"
          value={s.title}
          onChange={(e) => onChange({ title: e.target.value })}
          placeholder={t('script.title')}
          aria-label={t('script.title')}
          spellCheck="false"
        />
        <button className="ghost" onClick={onRemove} aria-label={t('script.remove')}>
          ×
        </button>
      </div>

      <input
        className="field mono"
        value={s.name}
        onChange={(e) => onChange({ name: e.target.value })}
        placeholder={t('script.name')}
        aria-label={t('script.name')}
        spellCheck="false"
      />

      <CopyField text={s.code}>
        <textarea
          className="field response mono"
          rows={8}
          value={s.code}
          onChange={(e) => onChange({ code: e.target.value })}
          placeholder={t('script.code')}
          aria-label={t('script.code')}
          spellCheck="false"
        />
      </CopyField>
    </section>
  )
}
