import { useCallback, useState } from 'react'
import { newEndpoint, newTab } from './mockModel'

// Todo o estado e as operações das abas/requisições ficam aqui.
// Os componentes só recebem dados e callbacks.
export function useMockState() {
  const [tabs, setTabs] = useState(() => [newTab(1), newTab(2)])
  const [selectedId, setSelectedId] = useState(() => tabs[0].id)

  const selectedTab = tabs.find((t) => t.id === selectedId) ?? tabs[0]
  const tabId = selectedTab.id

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
    selectedTab,
    selectTab: setSelectedId,
    patchTab,
    patchEndpoint,
    addEndpoint,
    removeEndpoint,
    moveEndpoint,
    addTab,
    closeTab,
    replaceTabs,
    appendTabs,
  }
}
