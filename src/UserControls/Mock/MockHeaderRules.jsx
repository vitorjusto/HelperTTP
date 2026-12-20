import { useT } from '../../i18n'

// Cabeçalho da aba: nome da aba e liga/desliga.
// (O aplicativo-alvo fica no rodapé e vale para todas as abas.)
export default function MockHeaderRules({ tab, onChange }) {
  const t = useT()
  return (
    <section className="card app-bar">
      <div className="fields">
        <input
          className="field name"
          value={tab.name}
          onChange={(e) => onChange({ name: e.target.value })}
          placeholder={t('mock.tabName')}
          aria-label={t('mock.tabName')}
        />
      </div>
      <label className="switch">
        <span>{t('mock.active')}</span>
        <input
          type="checkbox"
          checked={tab.active}
          onChange={(e) => onChange({ active: e.target.checked })}
        />
        <i aria-hidden="true" />
      </label>
    </section>
  )
}
