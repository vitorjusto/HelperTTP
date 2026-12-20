import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { uid } from '../../Helpers/uid'
import {
  cloneWithNewIds,
  findNode,
  isDescendant,
  mapTree,
  newCollection,
  newFolder,
  newRequest,
  normalizeCollection,
} from './requestModel'
import { t } from '../../i18n'

const KEY_COLLECTIONS = 'mockxy.request.collections'
const KEY_TABS = 'mockxy.request.tabs'

const load = (key, fallback) => {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : fallback
  } catch {
    return fallback
  }
}

const save = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* sem espaço / modo privado: segue só em memória */
  }
}

function exampleCollection() {
  const c = newCollection(t('sample.collection'))
  const r1 = { ...newRequest(t('sample.list')), url: '{{baseUrl}}/posts' }
  const r2 = {
    ...newRequest(t('sample.create')),
    method: 'POST',
    url: '{{baseUrl}}/posts',
    body: { ...newRequest().body, mode: 'raw', rawType: 'json', raw: `{\n  "title": "${t('sample.title')}",\n  "body": "HelperTTP",\n  "userId": 1\n}` },
  }
  const folder = { ...newFolder('Posts'), items: [r1, r2] }
  return { ...c, items: [folder] }
}

// tab = { id, kind: 'request' | 'collection', refId, collectionId, draft, dirty }
const tabForRequest = (node, collectionId) => ({
  id: uid(),
  kind: 'request',
  refId: node.id,
  collectionId,
  draft: structuredClone(node),
  dirty: false,
})

// Estado e operações da aba Request (coleções salvas + abas abertas).
// Coleções e abas ficam no localStorage; as respostas ficam só em memória.
export function useRequestState() {
  const [collections, setCollections] = useState(() => {
    const saved = load(KEY_COLLECTIONS, null)
    return Array.isArray(saved) ? saved : [exampleCollection()]
  })
  const [tabs, setTabs] = useState(() => {
    const saved = load(KEY_TABS, null)
    return Array.isArray(saved?.tabs) ? saved.tabs : []
  })
  const [selectedId, setSelectedId] = useState(() => load(KEY_TABS, null)?.selectedId ?? null)
  const [responses, setResponses] = useState({}) // tabId -> { loading, result, error }

  // grava com um pequeno atraso para não escrever a cada tecla
  const timer = useRef(null)
  useEffect(() => {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      save(KEY_COLLECTIONS, collections)
      save(KEY_TABS, { tabs, selectedId })
    }, 300)
    return () => clearTimeout(timer.current)
  }, [collections, tabs, selectedId])

  const selectedTab = tabs.find((t) => t.id === selectedId) ?? tabs[0] ?? null

  // ------------------------------------------------------------- árvore
  const updateTree = useCallback((id, fn) => {
    setCollections((all) => {
      // o próprio nó pode ser uma coleção
      if (all.some((c) => c.id === id)) return all.flatMap((c) => (c.id === id ? [fn(c)].filter(Boolean) : [c]))
      return all.map((c) => ({ ...c, items: mapTree(c.items, id, fn) }))
    })
  }, [])

  const addCollection = () => {
    const c = newCollection()
    setCollections((all) => [...all, c])
    return c
  }

  const patchCollection = (id, patch) => updateTree(id, (c) => ({ ...c, ...patch }))

  const addFolder = (parentId) => {
    const f = newFolder()
    updateTree(parentId, (p) => ({ ...p, items: [...p.items, f] }))
    return f
  }

  const addRequest = (parentId) => {
    const r = newRequest()
    updateTree(parentId, (p) => ({ ...p, items: [...p.items, r] }))
    const col = findNode(collections, parentId)?.collection
    const t = tabForRequest(r, col?.id ?? null)
    setTabs((all) => [...all, t])
    setSelectedId(t.id)
    return r
  }

  const renameNode = (id, name) => {
    updateTree(id, (n) => ({ ...n, name }))
    // a aba aberta acompanha o novo nome
    setTabs((all) => all.map((t) => (t.refId === id && t.draft ? { ...t, draft: { ...t.draft, name } } : t)))
  }

  const deleteNode = (id) => {
    const hit = findNode(collections, id)
    if (!hit) return
    const gone = new Set([id])
    const collect = (n) => n.items?.forEach((x) => (gone.add(x.id), collect(x)))
    collect(hit.node)
    updateTree(id, () => null)
    setTabs((all) => all.filter((t) => !gone.has(t.refId)))
  }

  const duplicateNode = (id) => {
    const hit = findNode(collections, id)
    if (!hit) return
    const copy = { ...cloneWithNewIds(hit.node), name: `${hit.node.name} ${t('request.copySuffix')}` }
    if (hit.node.type === 'collection') {
      setCollections((all) => {
        const i = all.findIndex((c) => c.id === id)
        return [...all.slice(0, i + 1), copy, ...all.slice(i + 1)]
      })
      return
    }
    updateTree(hit.parent.id, (p) => {
      const i = p.items.findIndex((n) => n.id === id)
      return { ...p, items: [...p.items.slice(0, i + 1), copy, ...p.items.slice(i + 1)] }
    })
  }

  // arrasta `id` para dentro de `targetId` (coleção ou pasta), ou antes de um item (`beforeId`)
  const moveNode = (id, targetId, beforeId = null) => {
    if (id === targetId || id === beforeId) return
    const src = findNode(collections, id)
    const dst = findNode(collections, targetId)
    if (!src || !dst || src.node.type === 'collection') return
    if (isDescendant(src.node, targetId)) return // pasta dentro dela mesma
    setCollections((all) => {
      const without = all.map((c) => ({ ...c, items: mapTree(c.items, id, () => null) }))
      const insert = (p) => {
        const items = [...p.items]
        const i = beforeId ? items.findIndex((n) => n.id === beforeId) : -1
        items.splice(i >= 0 ? i : items.length, 0, src.node)
        return { ...p, items }
      }
      if (without.some((c) => c.id === targetId)) return without.map((c) => (c.id === targetId ? insert(c) : c))
      return without.map((c) => ({ ...c, items: mapTree(c.items, targetId, insert) }))
    })
    // a coleção (variáveis) da aba aberta pode ter mudado
    setTabs((all) => all.map((t) => (t.refId === id ? { ...t, collectionId: dst.collection.id } : t)))
  }

  const moveCollection = (id, beforeId) => {
    if (id === beforeId) return
    setCollections((all) => {
      const c = all.find((x) => x.id === id)
      if (!c) return all
      const rest = all.filter((x) => x.id !== id)
      const i = rest.findIndex((x) => x.id === beforeId)
      rest.splice(i >= 0 ? i : rest.length, 0, c)
      return rest
    })
  }

  const importCollections = (list) => {
    const normalized = list.map(normalizeCollection)
    setCollections((all) => [...all, ...normalized])
    return normalized
  }

  // ------------------------------------------------------------- abas
  const openRequest = (id) => {
    const existing = tabs.find((t) => t.refId === id && t.kind === 'request')
    if (existing) return setSelectedId(existing.id)
    const hit = findNode(collections, id)
    if (!hit || hit.node.type !== 'request') return
    const t = tabForRequest(hit.node, hit.collection.id)
    setTabs((all) => [...all, t])
    setSelectedId(t.id)
  }

  const openCollectionSettings = (id) => {
    const existing = tabs.find((t) => t.refId === id && t.kind === 'collection')
    if (existing) return setSelectedId(existing.id)
    const t = { id: uid(), kind: 'collection', refId: id, collectionId: id, draft: null, dirty: false }
    setTabs((all) => [...all, t])
    setSelectedId(t.id)
  }

  const newTab = () => {
    const t = {
      id: uid(),
      kind: 'request',
      refId: null,
      collectionId: collections[0]?.id ?? null,
      draft: newRequest(''), // sem nome: a aba mostra "Untitled"/"Sem título"
      dirty: false,
    }
    setTabs((all) => [...all, t])
    setSelectedId(t.id)
  }

  const closeTab = (tabId) => {
    const idx = tabs.findIndex((t) => t.id === tabId)
    const rest = tabs.filter((t) => t.id !== tabId)
    setTabs(rest)
    setResponses(({ [tabId]: _gone, ...keep }) => keep)
    if (tabId === selectedTab?.id) setSelectedId(rest[Math.max(0, idx - 1)]?.id ?? null)
  }

  const patchTab = (tabId, patch) => setTabs((all) => all.map((t) => (t.id === tabId ? { ...t, ...patch } : t)))

  const patchDraft = (tabId, patch) =>
    setTabs((all) => all.map((t) => (t.id === tabId ? { ...t, draft: { ...t.draft, ...patch }, dirty: true } : t)))

  // salva o rascunho na coleção. Para abas novas, `dest` = { parentId, name }
  const saveTab = (tabId, dest) => {
    const t = tabs.find((x) => x.id === tabId)
    if (!t?.draft) return false
    const exists = t.refId && findNode(collections, t.refId)
    if (exists) {
      const node = { ...structuredClone(t.draft), id: t.refId }
      updateTree(t.refId, () => node)
      patchTab(tabId, { dirty: false })
      return true
    }
    if (!dest) return false
    const node = { ...structuredClone(t.draft), id: uid(), type: 'request', name: dest.name }
    updateTree(dest.parentId, (p) => ({ ...p, items: [...p.items, node] }))
    const colId = dest.collectionId ?? findNode(collections, dest.parentId)?.collection?.id ?? null
    patchTab(tabId, { refId: node.id, collectionId: colId, draft: node, dirty: false })
    return true
  }

  const setResponse = (tabId, value) => setResponses((all) => ({ ...all, [tabId]: value }))

  // só grava se ainda for a requisição em andamento da aba (o usuário pode ter disparado outra)
  const finishResponse = (tabId, reqId, value) =>
    setResponses((all) => (all[tabId]?.reqId === reqId ? { ...all, [tabId]: value } : all))

  // coleção cujas variáveis valem para a aba
  const collectionOf = useCallback(
    (tab) => {
      if (!tab) return null
      const byRef = tab.refId ? findNode(collections, tab.refId)?.collection : null
      return byRef ?? collections.find((c) => c.id === tab.collectionId) ?? null
    },
    [collections],
  )

  const tabTitle = useMemo(
    () => (tb) => {
      if (tb.kind === 'collection') return collections.find((c) => c.id === tb.refId)?.name ?? t('request.collection')
      return tb.draft?.name || t('request.untitled')
    },
    [collections],
  )

  return {
    collections,
    tabs,
    selectedTab,
    responses,
    selectTab: setSelectedId,
    addCollection,
    patchCollection,
    addFolder,
    addRequest,
    renameNode,
    deleteNode,
    duplicateNode,
    moveNode,
    moveCollection,
    importCollections,
    openRequest,
    openCollectionSettings,
    newTab,
    closeTab,
    patchTab,
    patchDraft,
    saveTab,
    setResponse,
    finishResponse,
    collectionOf,
    tabTitle,
  }
}
