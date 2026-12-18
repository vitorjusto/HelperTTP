import { useState } from 'react'
import BlockApps from './BlockApps'
import { buildBlockApps, newAppRow } from './blockModel'
import { useBlockEvents } from './useBlockEvents'
import { dialog } from '../../Helpers/swal'

// Aba "Block": firewall por aplicativo. Enquanto estiver em execução, toda conexão
// dos apps listados é derrubada (o resto da máquina não é afetado).
export default function BlockBase({ proxy }) {
  const [rows, setRows] = useState(() => [newAppRow()])
  const [busy, setBusy] = useState(false)
  const { items, clear } = useBlockEvents()

  const running = proxy.running && proxy.owner === 'block'
  const blocked = proxy.running && proxy.owner !== 'block'

  const run = async () => {
    const apps = buildBlockApps(rows)
    if (apps.length === 0) {
      dialog.fire({
        icon: 'info',
        title: 'Nenhum aplicativo',
        text: 'Adicione ao menos um aplicativo para bloquear.',
      })
      return
    }

    setBusy(true)
    try {
      clear()
      const res = await window.api.startProxy({ owner: 'block', processes: apps })
      if (!res.ok) dialog.fire({ icon: 'error', title: 'Falha ao iniciar o bloqueio', text: res.error })
    } finally {
      setBusy(false)
    }
  }

  const stop = async () => {
    setBusy(true)
    try {
      await window.api.stopProxy()
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <section className="card block-apps">
        <div className="block-head">
          <h2>Aplicativos sem internet</h2>
          <p className="empty">
            Enquanto estiver em execução, toda conexão destes aplicativos é derrubada. Use o nome do
            processo; para parar de bloquear um deles, pare o bloqueio e desmarque ou remova a linha.
          </p>
        </div>
        <BlockApps rows={rows} onChange={setRows} disabled={running} />
      </section>

      <section className="card watch-list">
        {items.length === 0 ? (
          <p className="empty">
            {running ? 'Nenhuma tentativa de conexão até agora…' : 'As conexões barradas aparecem aqui.'}
          </p>
        ) : (
          <div className="flows">
            <table>
              <thead>
                <tr>
                  <th className="c-m">Tipo</th>
                  <th>Destino</th>
                  <th className="c-z">Tentativas</th>
                </tr>
              </thead>
              <tbody>
                {items.map((it) => (
                  <tr key={it.key}>
                    <td className="c-m mono">{it.kind}</td>
                    <td className="c-u mono" title={it.target}>{it.target}</td>
                    <td className="c-z">{it.count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <footer className="card actions">
        {running ? (
          <button className="btn danger" onClick={stop} disabled={busy}>
            Parar
          </button>
        ) : (
          <button
            className="btn primary"
            onClick={run}
            disabled={busy || blocked}
            title={blocked ? 'O proxy está em uso por outra aba' : undefined}
          >
            Executar
          </button>
        )}
        {running && <span className="live">Bloqueando</span>}
        <span className="spacer" />
        <button className="btn" onClick={clear} disabled={items.length === 0}>
          Limpar lista
        </button>
      </footer>
    </>
  )
}
