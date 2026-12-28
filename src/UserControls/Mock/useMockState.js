import { useCallback, useEffect, useRef, useState } from 'react'
import { newEndpoint, newScript, newTab,normalizeImport, serializeTabs } from './mockModel'

const SAVE_FILE = 'mock-state.json' // fica em %APPDATA%\HelperTTP\temp

// Todo o estado e as operações das abas/requisições ficam aqui.
// Os componentes só recebem dados e callbacks.
// O estado é salvo na pasta temp do app e recarregado ao abrir.
export function useMockState() {
  const [tabs, setTabs] = useState(() => [newTab(1), newTab(2)])
  const [apps, setApps] = useState('') // aplicativos-alvo do Mock inteiro (vazio = todos)
  const [selectedId, setSelectedId] = useState(() => tabs[0].id)
  const [loaded, setLoaded] = useState(false)

  const selectedTab = tabs.find((t) => t.id === selectedId) ?? tabs[0]
  const tabId = selectedTab.id

  // ------------------------------------------------------------- salvar / carregar
  useEffect(() => {
    let alive = true
    ;(async () => {
      try {
        const res = await window.api.loadTempFile?.(SAVE_FILE)
        if (!alive || !res?.ok || !res.data) return
        const saved = JSON.parse(res.data)
        const restored = normalizeImport(saved)
        setTabs(restored)
        setApps(typeof saved.apps === 'string' ? saved.apps : '')
        const i = Number.isInteger(saved.selectedIndex) ? saved.selectedIndex : 0
        setSelectedId(restored[Math.min(Math.max(i, 0), restored.length - 1)].id)
      } catch (e) {
        console.error('[mock] não foi possível carregar o estado salvo:', e)
      } finally {
        if (alive) setLoaded(true)
      }
    })()
    return () => {
      alive = false
    }
  }, [])

  // grava com atraso (não a cada tecla), só depois de carregar para não apagar o salvo
  const timer = useRef(null)
  useEffect(() => {
    if (!loaded) return
    clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      const selectedIndex = Math.max(0, tabs.findIndex((t) => t.id === selectedId))
      const data = { app: 'HelperTTP', version: 2, apps, selectedIndex, tabs: serializeTabs(tabs) }
      window.api.saveTempFile?.(SAVE_FILE, JSON.stringify(data, null, 2))
    }, 400)
    return () => clearTimeout(timer.current)
  }, [tabs, apps, selectedId, loaded])

  // ------------------------------------------------------------- abas e regras
  const patchTab = useCallback(
    (id, patch) => setTabs((all) => all.map((t) => (t.id === id ? { ...t, ...patch } : t))),
    [],
  )

  const patchEndpoint = (epId, patch) =>
    setTabs((all) =>
      all.map((t) =>
        t.id !== tabId
          ? t
          : { ...t, endpoints: t.endpoints.map((e) => (e.id === epId ? { ...e, ...patch } : e)) },
      ),
    )

  const addEndpoint = () =>
    setTabs((all) =>
      all.map((t) => (t.id === tabId ? { ...t, endpoints: [...t.endpoints, newEndpoint()] } : t)),
    )

  const removeEndpoint = (epId) =>
    setTabs((all) =>
      all.map((t) =>
        t.id !== tabId || t.endpoints.length === 1
          ? t
          : { ...t, endpoints: t.endpoints.filter((e) => e.id !== epId) },
      ),
    )

  const patchScripts = (change) =>
    setTabs((all) => all.map((t) => (t.id === tabId ? { ...t, scripts: change(t.scripts) } : t)))

  const addScript = () => patchScripts((list) => [...list, newScript()])

  const patchScript = (scriptId, patch) =>
    patchScripts((list) => list.map((s) => (s.id === scriptId ? { ...s, ...patch } : s)))

  const removeScript = (scriptId) => patchScripts((list) => list.filter((s) => s.id !== scriptId))

  // arrasta a regra `fromId` para a posição da regra `toId`
  const moveEndpoint = (fromId, toId) =>
    setTabs((all) =>
      all.map((t) => {
        if (t.id !== tabId) return t
        const from = t.endpoints.findIndex((e) => e.id === fromId)
        const to = t.endpoints.findIndex((e) => e.id === toId)
        if (from < 0 || to < 0 || from === to) return t
        const endpoints = [...t.endpoints]
        const [moved] = endpoints.splice(from, 1)
        endpoints.splice(to, 0, moved)
        return { ...t, endpoints }
      }),
    )

  const addTab = () => {
    const t = newTab(tabs.length + 1)
    setTabs([...tabs, t])
    setSelectedId(t.id)
  }

  const closeTab = (id) => {
    if (tabs.length === 1) return
    const idx = tabs.findIndex((t) => t.id === id)
    const rest = tabs.filter((t) => t.id !== id)
    setTabs(rest)
    if (id === selectedTab.id) setSelectedId(rest[Math.max(0, idx - 1)].id)
  }

  // importação
  const replaceTabs = (next) => {
    setTabs(next)
    setSelectedId(next[0].id)
  }
  const appendTabs = (next) => {
    setTabs((all) => [...all, ...next])
    setSelectedId(next[0].id)
  }

  return {
    tabs,
    apps,
    setApps,
    selectedTab,
    selectTab: setSelectedId,
    patchTab,
    patchEndpoint,
    addEndpoint,
    removeEndpoint,
    moveEndpoint,
    addScript,
    patchScript,
    removeScript,
    addTab,
    closeTab,
    replaceTabs,
    appendTabs,
  }
}
