import { useEffect, useState } from 'react'

// Estado do proxy vindo do processo principal: { running, owner: 'mock'|'watch'|null, exit? }
// `exit` só aparece quando o proxy caiu sozinho (não quando o usuário parou).
export function useProxyStatus() {
  const [status, setStatus] = useState({ running: false, owner: null })

  useEffect(() => {
    let alive = true
    window.api.getProxyStatus().then((s) => alive && setStatus(s))
    const off = window.api.onProxyStatus(setStatus)
    return () => {
      alive = false
      off()
    }
  }, [])

  return status
}
