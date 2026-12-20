import { LANGS, THEMES, useSettings, useT } from '../../i18n'
import './settings.css'

// Tela de configurações: idioma e tema. Tudo é salvo na hora.
export default function SettingsBase() {
  const t = useT()
  const { lang, theme, update } = useSettings()

  return (
    <div className="settings">
      <section className="card settings-card">
        <header>
          <h2>{t('settings.language')}</h2>
          <p className="empty small">{t('settings.languageHint')}</p>
        </header>
        <div className="lang-options" role="radiogroup" aria-label={t('settings.language')}>
          {LANGS.map((l) => (
            <label key={l.id} className={`lang-option ${lang === l.id ? 'on' : ''}`}>
              <input
                type="radio"
                name="lang"
                value={l.id}
                checked={lang === l.id}
                onChange={() => update({ lang: l.id })}
              />
              <span className="lang-code mono">{l.id.toUpperCase()}</span>
              <span>{l.label}</span>
            </label>
          ))}
        </div>
      </section>

      <section className="card settings-card">
        <header>
          <h2>{t('settings.theme')}</h2>
          <p className="empty small">{t('settings.themeHint')}</p>
        </header>
        <div className="theme-grid" role="radiogroup" aria-label={t('settings.theme')}>
          {THEMES.map((id) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={theme === id}
              className={`theme-card ${theme === id ? 'on' : ''}`}
              onClick={() => update({ theme: id })}
            >
              {/* a prévia recebe as cores do tema pelo atributo data-theme-preview (themes.css) */}
              <span className="theme-preview" data-theme-preview={id} aria-hidden="true">
                <span className="tp-side">
                  <i className="tp-nav on" />
                  <i className="tp-nav" />
                  <i className="tp-nav" />
                </span>
                <span className="tp-main">
                  <i className="tp-line w60" />
                  <i className="tp-line w90" />
                  <i className="tp-btn" />
                  <span className="tp-dots">
                    <i style={{ background: 'var(--ok)' }} />
                    <i style={{ background: 'var(--warn)' }} />
                    <i style={{ background: 'var(--bad)' }} />
                  </span>
                </span>
              </span>
              <span className="theme-name">{t(`theme.${id}`)}</span>
            </button>
          ))}
        </div>
      </section>
    </div>
  )
}
