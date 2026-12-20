import { useT } from '../../i18n'

export default function WatchToolbar({
  app, onAppChange, filter, onFilterChange,
  running, blocked, busy, onRun, onStop, onClear, total, shown,
}) {
  const t = useT()
  return (
    <section className="card watch-bar">
      <input
        className="field app mono"
        value={app}
        onChange={(e) => onAppChange(e.target.value)}
        placeholder={t('apps.placeholder')}
        aria-label={t('watch.appAria')}
        title={t('apps.hint')}
        disabled={running}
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
      {running && <span className="live">{t('watch.watching')}</span>}

      <span className="spacer" />

      <input
        className="field filter"
        value={filter}
        onChange={(e) => onFilterChange(e.target.value)}
        placeholder={t('watch.filterPh')}
        aria-label={t('watch.filterAria')}
        spellCheck="false"
      />
      <span className="count">{shown === total ? total : `${shown}/${total}`}</span>
      <button className="btn" onClick={onClear} disabled={total === 0}>
        {t('watch.clear')}
      </button>
    </section>
  )
}
