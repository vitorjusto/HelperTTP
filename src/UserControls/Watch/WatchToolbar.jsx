export default function WatchToolbar({
  app, onAppChange, filter, onFilterChange,
  running, blocked, busy, onRun, onStop, onClear, total, shown,
}) {
  return (
    <section className="card watch-bar">
      <input
        className="field app mono"
        value={app}
        onChange={(e) => onAppChange(e.target.value)}
        placeholder="Aplicativo (vazio = todos)"
        aria-label="Aplicativo a observar"
        title="Nome do processo, ex.: Postman ou chrome. Separe vários por vírgula. Vazio = todos os aplicativos."
        disabled={running}
        spellCheck="false"
      />

      {running ? (
        <button className="btn danger" onClick={onStop} disabled={busy}>
          Parar
        </button>
      ) : (
        <button
          className="btn primary"
          onClick={onRun}
          disabled={busy || blocked}
          title={blocked ? 'O proxy está em uso pela aba Mock' : undefined}
        >
          Executar
        </button>
      )}
      {running && <span className="live">Observando</span>}

      <span className="spacer" />

      <input
        className="field filter"
        value={filter}
        onChange={(e) => onFilterChange(e.target.value)}
        placeholder="Filtrar (método, URL, status)"
        aria-label="Filtrar requisições"
        spellCheck="false"
      />
      <span className="count">{shown === total ? total : `${shown}/${total}`}</span>
      <button className="btn" onClick={onClear} disabled={total === 0}>
        Limpar
      </button>
    </section>
  )
}
