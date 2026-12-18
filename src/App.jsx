import { useEffect, useState } from 'react'
import MockBase from './UserControls/Mock/MockBase'
import WatchBase from './UserControls/Watch/WatchBase'
import BlockBase from './UserControls/Block/BlockBase'
import RequestBase from './UserControls/Request/RequestBase'
import { useProxyStatus } from './Helpers/useProxyStatus'
import { dialog } from './Helpers/swal'
import './styles.css'
import './themes.css'

export default function App() {
  const [view, setView] = useState('request') // 'request' | 'mock' | 'watch' | 'block'
  const proxy = useProxyStatus()

  // proxy que caiu sozinho (ex.: sem permissão de administrador): mostra o final do log
  useEffect(() => {
    if (!proxy.exit) return
    dialog.fire({
      icon: 'error',
      title: 'O proxy foi encerrado',
      text: proxy.exit.message || `Código de saída: ${proxy.exit.code}`,
    })
  }, [proxy.exit])

  const nav = (id, label) => (
    <button className={`nav ${view === id ? 'on' : ''}`} onClick={() => setView(id)}>
      {label}
      {proxy.running && proxy.owner === id && <span className="dot" title="Em execução" />}
    </button>
  )

  // As telas ficam montadas (só escondidas) para não perder abas nem a lista capturada.
  return (
    <div className="shell">
      <aside className="sidebar" aria-label="Seções">
        {nav('request', 'Request')}
        {nav('mock', 'Mock')}
        {nav('watch', 'Watch')}
        {nav('block', 'Block')}
      </aside>

      <main className="main">
        <div className="view" hidden={view !== 'request'}>
          <RequestBase />
        </div>
        <div className="view" hidden={view !== 'mock'}>
          <MockBase proxy={proxy} />
        </div>
        <div className="view" hidden={view !== 'watch'}>
          <WatchBase proxy={proxy} />
        </div>
        <div className="view" hidden={view !== 'block'}>
          <BlockBase proxy={proxy} />
        </div>
      </main>
    </div>
  )
}
