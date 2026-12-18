export default function MockFooter({ running, blocked, busy, onRun, onStop, onReload, onExport, onImport }) {
  return (
    <footer className="card actions">
      {running ? (
        <button className="btn danger" onClick={onStop} disabled={busy}>
          Parar
        </button>
      ) : (
        <button
          className="btn primary"
          onClick={onRun}
          disabled={busy || blocked}
          title={blocked ? 'O proxy está em uso pela aba Watch' : undefined}
        >
          Executar
        </button>
      )}
      {running && (
        <button
          className="btn"
          onClick={onReload}
          disabled={busy}
          title="Aplica as alterações das abas sem parar o proxy"
        >
          Recarregar
        </button>
      )}
      {running && <span className="live">Em execução</span>}
      <span className="spacer" />
      <button className="btn" onClick={onExport}>Exportar</button>
      <button className="btn" onClick={onImport}>Importar</button>
    </footer>
  )
}
