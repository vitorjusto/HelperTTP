import { useMemo, useState } from 'react'
import WatchToolbar from './WatchToolbar'
import WatchList from './WatchList'
import WatchDetail from './WatchDetail'
import { useWatchFlows } from './useWatchFlows'
import { parseApps } from '../Mock/mockModel'
import { dialog } from '../../Helpers/swal'

// Aba "Watch": mostra tudo que passa pelo proxy (requisição + resposta),
// com um painel de detalhes ao lado da lista, no estilo do mitmweb.
export default function WatchBase({ proxy }) {
  const { flows, clear } = useWatchFlows()
  const [app, setApp] = useState('')
  const [filter, setFilter] = useState('')
  const [selectedId, setSelectedId] = useState(null)
  const [busy, setBusy] = useState(false)

  const running = proxy.running && proxy.owner === 'watch'
  const blocked = proxy.running && proxy.owner !== 'watch'

  const run = async () => {
    setBusy(true)
    try {
      const res = await window.api.startProxy({ owner: 'watch', processes: parseApps(app) })
      if (!res.ok) dialog.fire({ icon: 'error', title: 'Falha ao iniciar o proxy', text: res.error })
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

  const visible = useMemo(() => {
    const q = filter.trim().toLowerCase()
    if (!q) return flows
    return flows.filter((f) =>
      `${f.method} ${f.url} ${f.res?.status ?? ''}`.toLowerCase().includes(q),
    )
  }, [flows, filter])

  const selected = flows.find((f) => f.id === selectedId) ?? null

  return (
    <>
      <WatchToolbar
        app={app}
        onAppChange={setApp}
        filter={filter}
        onFilterChange={setFilter}
        running={running}
        blocked={blocked}
        busy={busy}
        onRun={run}
        onStop={stop}
        onClear={() => {
          clear()
          setSelectedId(null)
        }}
        total={flows.length}
        shown={visible.length}
      />

      <div className={`watch-split ${selected ? 'with-detail' : ''}`}>
        <section className="card watch-list">
          {flows.length === 0 ? (
            <p className="empty">
              {running
                ? 'Aguardando requisições…'
                : 'Escolha o aplicativo (ou deixe vazio para todos) e clique em Executar.'}
            </p>
          ) : (
            <WatchList flows={visible} selectedId={selectedId} onSelect={setSelectedId} />
          )}
        </section>

        {selected && <WatchDetail key={selected.id} flow={selected} onClose={() => setSelectedId(null)} />}
      </div>
    </>
  )
}
