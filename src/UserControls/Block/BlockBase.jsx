import { useState } from 'react'
import BlockApps from './BlockApps'
import { buildBlockApps, newAppRow } from './blockModel'
import { useBlockEvents } from './useBlockEvents'
import { dialog } from '../../Helpers/swal'
import { useT } from '../../i18n'

// Aba "Block": firewall por aplicativo. Enquanto estiver em execução, toda conexão
// dos apps listados é derrubada (o resto da máquina não é afetado).
export default function BlockBase({ proxy }) {
  const t = useT()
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
        title: t('block.noneTitle'),
        text: t('block.noneText'),
      })
      return
    }

    setBusy(true)
    try {
      clear()
      const res = await window.api.startProxy({ owner: 'block', processes: apps })
      if (!res.ok) dialog.fire({ icon: 'error', title: t('block.startFailed'), text: res.error })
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
          <h2>{t('block.title')}</h2>
          <p className="empty">{t('block.help')}</p>
        </div>
        <BlockApps rows={rows} onChange={setRows} disabled={running} />
      </section>

      <section className="card watch-list">
        {items.length === 0 ? (
          <p className="empty">
            {running ? t('block.noAttempts') : t('block.idle')}
          </p>
        ) : (
          <div className="flows">
            <table>
              <thead>
                <tr>
                  <th className="c-m">{t('block.colType')}</th>
                  <th>{t('block.colTarget')}</th>
                  <th className="c-z">{t('block.colCount')}</th>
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
            {t('proxy.stop')}
          </button>
        ) : (
          <button
            className="btn primary"
            onClick={run}
            disabled={busy || blocked}
            title={blocked ? t('proxy.inUse') : undefined}
          >
            {t('proxy.run')}
          </button>
        )}
        {running && <span className="live">{t('block.blocking')}</span>}
        <span className="spacer" />
        <button className="btn" onClick={clear} disabled={items.length === 0}>
          {t('block.clear')}
        </button>
      </footer>
    </>
  )
}
