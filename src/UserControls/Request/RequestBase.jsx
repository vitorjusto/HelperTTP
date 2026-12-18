import { useEffect, useRef } from 'react'
import CollectionTree, { MethodBadge } from './CollectionTree'
import RequestEditor from './RequestEditor'
import CollectionSettings from './CollectionSettings'
import { useRequestState } from './useRequestState'
import { buildHttpRequest, destinations, findNode, varMap } from './requestModel'
import { exportCollections, importCollections } from './collectionIO'
import { dialog } from '../../Helpers/swal'
import { uid } from '../../Helpers/uid'
import './request.css'

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

// Aba "Request": cliente REST no estilo do Postman.
// As requisições saem do processo principal do Electron (sem CORS e sem passar pelo Python).
export default function RequestBase() {
  const m = useRequestState()
  const rootRef = useRef(null)
  const tab = m.selectedTab
  const collection = m.collectionOf(tab)
  const vars = varMap(collection)

  // ------------------------------------------------------------- enviar
  const send = async () => {
    if (!tab || tab.kind !== 'request') return
    let req
    try {
      req = buildHttpRequest(tab.draft, vars)
    } catch (e) {
      m.setResponse(tab.id, { error: e.message })
      return
    }
    const reqId = uid()
    const tabId = tab.id
    m.setResponse(tabId, { loading: true, reqId })
    let res
    try {
      res = await window.api.httpRequest({ ...req, id: reqId })
    } catch (e) {
      res = { ok: false, error: e.message }
    }
    // ignora a resposta se outra requisição foi disparada nesta aba depois
    m.finishResponse(tabId, reqId, res.ok ? { result: res } : res.canceled ? null : { error: res.error })
  }

  const cancel = () => {
    const r = m.responses[tab?.id]
    if (r?.reqId) window.api.cancelHttpRequest(r.reqId)
  }

  // ------------------------------------------------------------- salvar
  const askDestination = async (defaultName) => {
    let list = destinations(m.collections)
    if (!list.length) {
      const c = m.addCollection()
      list = [{ id: c.id, collectionId: c.id, label: c.name }]
    }
    const preferred = list.find((d) => d.collectionId === tab.collectionId)?.id ?? list[0].id
    const r = await dialog.fire({
      title: 'Salvar requisição',
      html: `
        <div class="mx-form">
          <label>Nome<input id="mx-save-name" class="field" value="${esc(defaultName)}" spellcheck="false"></label>
          <label>Salvar em<select id="mx-save-dest" class="field">
            ${list.map((d) => `<option value="${d.id}|${d.collectionId}" ${d.id === preferred ? 'selected' : ''}>${esc(d.label)}</option>`).join('')}
          </select></label>
        </div>`,
      showCancelButton: true,
      confirmButtonText: 'Salvar',
      cancelButtonText: 'Cancelar',
      focusConfirm: false,
      didOpen: () => {
        const el = document.getElementById('mx-save-name')
        el?.focus()
        el?.select()
      },
      preConfirm: () => {
        const name = document.getElementById('mx-save-name').value.trim()
        if (!name) {
          dialog.showValidationMessage('Dê um nome para a requisição.')
          return false
        }
        const [parentId, collectionId] = document.getElementById('mx-save-dest').value.split('|')
        return { name, parentId, collectionId }
      },
    })
    return r.isConfirmed ? r.value : null
  }

  const saveTab = async (t = tab) => {
    if (!t || t.kind !== 'request') return false
    if (t.refId && findNode(m.collections, t.refId)) return m.saveTab(t.id)
    const dest = await askDestination(t.draft.name === 'Sem título' ? '' : t.draft.name)
    return dest ? m.saveTab(t.id, dest) : false
  }

  const closeTab = async (t) => {
    if (t.dirty) {
      const r = await dialog.fire({
        title: 'Alterações não salvas',
        text: `Salvar "${m.tabTitle(t)}" antes de fechar?`,
        showDenyButton: true,
        showCancelButton: true,
        confirmButtonText: 'Salvar',
        denyButtonText: 'Descartar',
        cancelButtonText: 'Cancelar',
      })
      if (r.isDismissed) return
      if (r.isConfirmed && !(await saveTab(t))) return
    }
    m.closeTab(t.id)
  }

  // ------------------------------------------------------------- árvore
  const confirmDelete = async (id) => {
    const hit = findNode(m.collections, id)
    if (!hit) return
    const what = { collection: 'a coleção', folder: 'a pasta', request: 'a requisição' }[hit.node.type]
    const r = await dialog.fire({
      icon: 'warning',
      title: 'Excluir?',
      text: `Excluir ${what} "${hit.node.name}"${hit.node.items?.length ? ' e tudo o que está dentro dela' : ''}? Não dá para desfazer.`,
      showCancelButton: true,
      confirmButtonText: 'Excluir',
      cancelButtonText: 'Cancelar',
    })
    if (r.isConfirmed) m.deleteNode(id)
  }

  const onImport = async () => {
    const list = await importCollections()
    if (list) m.importCollections(list)
  }

  // ------------------------------------------------------------- atalhos
  useEffect(() => {
    const onKey = (e) => {
      if (!rootRef.current || rootRef.current.offsetParent === null) return // aba escondida
      const mod = e.ctrlKey || e.metaKey
      if (mod && e.key === 'Enter') {
        e.preventDefault()
        send()
      } else if (mod && e.key.toLowerCase() === 's') {
        e.preventDefault()
        saveTab()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const activeRefId = tab?.kind === 'request' ? tab.refId : null
  const path = tab?.refId ? (findNode(m.collections, tab.refId)?.path.slice(0, -1).map((n) => n.name) ?? []) : []

  return (
    <div className="rq" ref={rootRef}>
      <CollectionTree
        collections={m.collections}
        activeId={activeRefId}
        onOpen={m.openRequest}
        onAddCollection={m.addCollection}
        onNewRequest={m.addRequest}
        onNewFolder={m.addFolder}
        onRename={m.renameNode}
        onDelete={confirmDelete}
        onDuplicate={m.duplicateNode}
        onSettings={m.openCollectionSettings}
        onExport={(id) => exportCollections(m.collections.filter((c) => c.id === id))}
        onExportAll={() => exportCollections(m.collections)}
        onImport={onImport}
        onMove={m.moveNode}
        onMoveCollection={m.moveCollection}
      />

      <div className="rq-main">
        <div className="tabs rq-tabs" role="tablist">
          {m.tabs.map((t) => (
            <div
              key={t.id}
              className={`tab ${t.id === tab?.id ? 'on' : ''}`}
              onAuxClick={(e) => e.button === 1 && closeTab(t)}
              title={m.tabTitle(t)}
            >
              <button role="tab" aria-selected={t.id === tab?.id} onClick={() => m.selectTab(t.id)}>
                {t.kind === 'request' ? <MethodBadge method={t.draft.method} /> : <span className="mbadge m-col">COL</span>}
                {m.tabTitle(t)}
              </button>
              {t.dirty && <span className="dirty" title="Alterações não salvas" />}
              <button className="x" aria-label={`Fechar ${m.tabTitle(t)}`} onClick={() => closeTab(t)}>
                ×
              </button>
            </div>
          ))}
          <button className="tab add" onClick={m.newTab} aria-label="Nova requisição" title="Nova requisição">
            +
          </button>
        </div>

        {!tab && (
          <div className="card rq-welcome">
            <h2>Nenhuma requisição aberta</h2>
            <p className="empty">Abra uma requisição de uma coleção à esquerda ou crie uma nova.</p>
            <button className="btn primary" onClick={m.newTab}>
              Nova requisição
            </button>
          </div>
        )}

        {tab?.kind === 'request' && (
          <RequestEditor
            key={tab.id}
            draft={tab.draft}
            dirty={tab.dirty}
            path={path}
            vars={vars}
            collections={m.collections}
            collectionId={tab.collectionId}
            onCollectionChange={(collectionId) => m.patchTab(tab.id, { collectionId })}
            response={m.responses[tab.id]}
            onChange={(patch) => m.patchDraft(tab.id, patch)}
            onSend={send}
            onCancel={cancel}
            onSave={() => saveTab()}
          />
        )}

        {tab?.kind === 'collection' && (
          <CollectionSettings
            collection={m.collections.find((c) => c.id === tab.refId)}
            onChange={(patch) => m.patchCollection(tab.refId, patch)}
            onExport={() => exportCollections(m.collections.filter((c) => c.id === tab.refId))}
          />
        )}
      </div>
    </div>
  )
}
