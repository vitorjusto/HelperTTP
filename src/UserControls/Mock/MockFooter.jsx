import { useT } from '../../i18n'

export default function MockFooter({ apps, onAppsChange, running, blocked, busy, onRun, onStop, onReload, onExport, onImport }) {
  const t = useT()
  return (
    <footer className="card actions">
      <input
        className="field app mono"
        value={apps}
        onChange={(e) => onAppsChange(e.target.value)}
        placeholder={t('apps.placeholder')}
        aria-label={t('mock.appsAria')}
        title={running ? `${t('apps.hint')} ${t('mock.appsLockedHint')}` : t('apps.hint')}
        spellCheck="false"
      />
      {running ? (
        <button className="btn danger" onClick={onStop} disabled={busy}>
          {t('proxy.stop')}
        </button>
      ) : (
        <button
          className="btn primary"
          onClick={onRun}
          disabled={busy || blocked}
          title={blocked ? t('proxy.inUse') : undefined}
        >
          {t('proxy.run')}
        </button>
      )}
      {running && (
        <button className="btn" onClick={onReload} disabled={busy} title={t('mock.reloadTitle')}>
          {t('mock.reload')}
        </button>
      )}
      {running && <span className="live">{t('proxy.running')}</span>}
      <span className="spacer" />
      <button className="btn" onClick={onExport}>{t('common.export')}</button>
      <button className="btn" onClick={onImport}>{t('common.import')}</button>
    </footer>
  )
}
