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

  // Primeira vez num PC: o mitmdump gera a CA ao iniciar; oferece instalá-la para o HTTPS funcionar.
  useEffect(() => {
    if (!proxy.running || !window.api.certStatus) return
    if (localStorage.getItem('mockxy.cert.skip') === '1') return
    let cancelled = false
    const timers = []
    const check = async (tries) => {
      const st = await window.api.certStatus()
      if (cancelled || !st.supported || st.installed) return
      if (!st.exists) {
        // o mitmdump standalone demora alguns segundos para gerar o certificado
        if (tries > 0) timers.push(setTimeout(() => check(tries - 1), 3000))
        return
      }
      cancelled = true
      const r = await dialog.fire({
        icon: 'warning',
        title: 'Instalar o certificado do HelperTTP?',
        html:
          'Para interceptar sites <b>HTTPS</b>, o Windows precisa confiar no certificado gerado pelo mitmproxy neste PC. ' +
          'Sem ele, os apps mostram erro de certificado.<br><br>' +
          'Ao confirmar, o Windows vai pedir uma confirmação de segurança: clique em <b>Sim</b>.',
        showDenyButton: true,
        showCancelButton: true,
        confirmButtonText: 'Instalar',
        denyButtonText: 'Não perguntar de novo',
        cancelButtonText: 'Agora não',
      })
      if (r.isDenied) localStorage.setItem('mockxy.cert.skip', '1')
      if (!r.isConfirmed) return
      const res = await window.api.installCert()
      dialog.fire(
        res.ok
          ? { icon: 'success', title: 'Certificado instalado', text: 'Reinicie os apps/navegadores que já estavam abertos.' }
          : { icon: 'error', title: 'Não foi possível instalar', text: res.error },
      )
    }
    timers.push(setTimeout(() => check(5), 2000))
    return () => {
      cancelled = true
      timers.forEach(clearTimeout)
    }
  }, [proxy.running])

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
        <div className="brand">
          <img src="./app-icon.png" alt="" width="28" height="28" />
          <span>HelperTTP</span>
        </div>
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
