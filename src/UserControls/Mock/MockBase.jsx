import { useState } from 'react'
import MockTab from './MockTab'
import MockHeaderRules from './MockHeaderRules'
import MockEndpoint from './MockEndpoint'
import MockFooter from './MockFooter'
import { useMockState } from './useMockState'
import { buildRules } from './mockModel'
import { exportTabs, importTabs } from './mockIO'
import { dialog } from '../../Helpers/swal'

// Aba "Mock": só compõe os componentes e liga as ações (executar/parar/exportar/importar).
export default function MockBase({ proxy }) {
  const m = useMockState()
  const [busy, setBusy] = useState(false)

  const running = proxy.running && proxy.owner === 'mock'
  const blocked = proxy.running && proxy.owner !== 'mock'

  // salva as regras das abas ativas na pasta temp e sobe o proxy
  const run = async () => {
    const { rules, apps } = buildRules(m.tabs)
    if (rules.length === 0) {
      dialog.fire({
        icon: 'info',
        title: 'Nada para executar',
        text: 'Deixe ao menos uma aba ativa com uma requisição que tenha URL.',
      })
      return
    }

    setBusy(true)
    try {
      const jsonPath = await window.api.saveTempFile('rules.json', JSON.stringify(rules, null, 2))
      const res = await window.api.startProxy({ owner: 'mock', jsonPath, processes: apps })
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

  const onImport = async () => {
    const result = await importTabs()
    if (!result) return
    if (result.mode === 'replace') m.replaceTabs(result.tabs)
    else m.appendTabs(result.tabs)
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

      <div className="scroll">
        {tab.endpoints.map((ep) => (
          <MockEndpoint
            key={ep.id}
            endpoint={ep}
            canRemove={tab.endpoints.length > 1}
            onChange={(patch) => m.patchEndpoint(ep.id, patch)}
            onRemove={() => m.removeEndpoint(ep.id)}
          />
        ))}

        <button className="add-endpoint" onClick={m.addEndpoint} aria-label="Adicionar requisição">
          +
        </button>
      </div>

      <MockFooter
        running={running}
        blocked={blocked}
        busy={busy}
        onRun={run}
        onStop={stop}
        onExport={() => exportTabs(m.tabs, tab)}
        onImport={onImport}
      />
    </>
  )
}
