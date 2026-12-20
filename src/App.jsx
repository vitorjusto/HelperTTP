import { useEffect, useState } from 'react'
import MockBase from './UserControls/Mock/MockBase'
import WatchBase from './UserControls/Watch/WatchBase'
import BlockBase from './UserControls/Block/BlockBase'
import RequestBase from './UserControls/Request/RequestBase'
import SettingsBase from './UserControls/Settings/SettingsBase'
import { useProxyStatus } from './Helpers/useProxyStatus'
import { dialog } from './Helpers/swal'
import { useT } from './i18n'
import './styles.css'
import './themes.css'

const GearIcon = () => (
  <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
    <circle cx="8" cy="8" r="2.2" fill="none" stroke="currentColor" strokeWidth="1.3" />
    <path
      d="M8 1.5v1.8M8 12.7v1.8M14.5 8h-1.8M3.3 8H1.5M12.6 3.4l-1.3 1.3M4.7 11.3l-1.3 1.3M12.6 12.6l-1.3-1.3M4.7 4.7L3.4 3.4"
      stroke="currentColor"
      strokeWidth="1.3"
      strokeLinecap="round"
    />
  </svg>
)

export default function App() {
  const t = useT()
  const [view, setView] = useState('request') // 'request' | 'mock' | 'watch' | 'block' | 'settings'
  const proxy = useProxyStatus()

  // proxy que caiu sozinho (ex.: sem permissão de administrador): mostra o final do log
  useEffect(() => {
    if (!proxy.exit) return
    dialog.fire({
      icon: 'error',
      title: t('proxy.exitedTitle'),
      text: proxy.exit.message || t('proxy.exitCode', { code: proxy.exit.code }),
    })
  }, [proxy.exit, t])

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
        title: t('cert.askTitle'),
        html: t('cert.askHtml'),
        showDenyButton: true,
        showCancelButton: true,
        confirmButtonText: t('cert.install'),
        denyButtonText: t('cert.dontAsk'),
        cancelButtonText: t('cert.notNow'),
      })
      if (r.isDenied) localStorage.setItem('mockxy.cert.skip', '1')
      if (!r.isConfirmed) return
      const res = await window.api.installCert()
      dialog.fire(
        res.ok
          ? { icon: 'success', title: t('cert.installed'), text: t('cert.installedText') }
          : { icon: 'error', title: t('cert.failed'), text: res.error },
      )
    }
    timers.push(setTimeout(() => check(5), 2000))
    return () => {
      cancelled = true
      timers.forEach(clearTimeout)
    }
  }, [proxy.running, t])

  const nav = (id, label, icon) => (
    <button className={`nav ${view === id ? 'on' : ''}`} onClick={() => setView(id)}>
      <span className="nav-label">
        {icon}
        {label}
      </span>
      {proxy.running && proxy.owner === id && <span className="dot" title={t('proxy.running')} />}
    </button>
  )

  // As telas ficam montadas (só escondidas) para não perder abas nem a lista capturada.
  return (
    <div className="shell">
      <aside className="sidebar" aria-label={t('nav.sections')}>
        <div className="brand">
          <img src="./app-icon.png" alt="" width="28" height="28" />
          <span>HelperTTP</span>
        </div>
        {nav('request', 'Request')}
        {nav('mock', 'Mock')}
        {nav('watch', 'Watch')}
        {nav('block', 'Block')}
        <span className="sidebar-spacer" />
        {nav('settings', t('nav.settings'), <GearIcon />)}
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
        <div className="view" hidden={view !== 'settings'}>
          <SettingsBase />
        </div>
      </main>
    </div>
  )
}
