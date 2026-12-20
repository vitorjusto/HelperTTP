import { useRef, useState } from 'react'
import MockTab from './MockTab'
import MockHeaderRules from './MockHeaderRules'
import MockEndpoint from './MockEndpoint'
import MockFooter from './MockFooter'
import { useMockState } from './useMockState'
import { useDragReorder } from './useDragReorder'
import { buildRules, mergeApps, METHODS } from './mockModel'
import { exportTabs, importTabs } from './mockIO'
import { dialog, toast } from '../../Helpers/swal'
import { useT } from '../../i18n'

// Aba "Mock": só compõe os componentes e liga as ações (executar/parar/exportar/importar).
export default function MockBase({ proxy }) {
  const t = useT()
  const m = useMockState()
  const dndFor = useDragReorder(m.moveEndpoint)
  const [busy, setBusy] = useState(false)
  const startedApps = useRef(null) // apps com que o proxy foi iniciado (para saber se o reload exige reiniciar)

  const running = proxy.running && proxy.owner === 'mock'
  const blocked = proxy.running && proxy.owner !== 'mock'

  // Gera as regras das abas ativas; avisa e devolve null se não houver nenhuma.
  const collect = () => {
    const built = buildRules(m.tabs, m.apps)
    if (built.rules.length > 0) return built
    dialog.fire({
      icon: 'info',
      title: t('mock.nothingTitle'),
      text: t('mock.nothingText'),
    })
    return null
  }

  // salva as regras na pasta temp e sobe o proxy
  const launch = async (rules, apps) => {
    const jsonPath = await window.api.saveTempFile('rules.json', JSON.stringify(rules, null, 2))
    const res = await window.api.startProxy({ owner: 'mock', jsonPath, processes: apps })
    if (!res.ok) {
      dialog.fire({ icon: 'error', title: t('proxy.startFailed'), text: res.error })
      return false
    }
    startedApps.current = apps
    return true
  }

  const run = async () => {
    const built = collect()
    if (!built) return
    setBusy(true)
    try {
      await launch(built.rules, built.apps)
    } finally {
      setBusy(false)
    }
  }

  // Com o proxy rodando: regrava o JSON (o Proxy.py recarrega sozinho quando o arquivo muda).
  // Se a lista de aplicativos mudou, é preciso reiniciar o proxy.
  const reload = async () => {
    const built = collect()
    if (!built) return
    setBusy(true)
    try {
      const norm = (list) => JSON.stringify([...(list ?? [])].sort())
      if (startedApps.current && norm(startedApps.current) === norm(built.apps)) {
        await window.api.saveTempFile('rules.json', JSON.stringify(built.rules, null, 2))
        toast.fire({ icon: 'success', title: t('mock.reloaded') })
      } else {
        await window.api.stopProxy()
        if (await launch(built.rules, built.apps)) {
          toast.fire({ icon: 'success', title: t('mock.restarted') })
        }
      }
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

  const onImport = async () => {
    const result = await importTabs()
    if (!result) return
    if (result.mode === 'replace') {
      m.replaceTabs(result.tabs)
      if (result.apps) m.setApps(result.apps)
    } else {
      m.appendTabs(result.tabs)
      if (result.apps) m.setApps(mergeApps(m.apps, result.apps))
    }
  }

  const tab = m.selectedTab

  return (
    <>
      <MockTab
        tabs={m.tabs}
        selectedId={tab.id}
        onSelect={m.selectTab}
        onAdd={m.addTab}
        onClose={m.closeTab}
      />

      <MockHeaderRules tab={tab} onChange={(patch) => m.patchTab(tab.id, patch)} />

      {/* sugestões para o campo de método quando a regra usa regex */}
      <datalist id="mx-methods">
        {METHODS.map((x) => (
          <option key={x} value={x} />
        ))}
      </datalist>

      <div className="scroll">
        {tab.endpoints.map((ep) => (
          <MockEndpoint
            key={ep.id}
            endpoint={ep}
            tabName={tab.name}
            dnd={dndFor(ep.id)}
            canRemove={tab.endpoints.length > 1}
            onChange={(patch) => m.patchEndpoint(ep.id, patch)}
            onRemove={() => m.removeEndpoint(ep.id)}
          />
        ))}

        <button className="add-endpoint" onClick={m.addEndpoint} aria-label={t('mock.addRule')}>
          +
        </button>
      </div>

      <MockFooter
        apps={m.apps}
        onAppsChange={m.setApps}
        running={running}
        blocked={blocked}
        busy={busy}
        onRun={run}
        onStop={stop}
        onReload={reload}
        onExport={() => exportTabs(m.tabs, tab, m.apps)}
        onImport={onImport}
      />
    </>
  )
}
