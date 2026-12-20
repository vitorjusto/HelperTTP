import { useEffect, useRef } from 'react'
import CollectionTree, { MethodBadge } from './CollectionTree'
import RequestEditor from './RequestEditor'
import CollectionSettings from './CollectionSettings'
import { useRequestState } from './useRequestState'
import { buildHttpRequest, destinations, findNode, varMap } from './requestModel'
import { exportCollections, importCollections } from './collectionIO'
import { dialog } from '../../Helpers/swal'
import { uid } from '../../Helpers/uid'
import { useT } from '../../i18n'
import { useTreeWidth } from './useTreeWidth'
import './request.css'

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

// Aba "Request": cliente REST no estilo do Postman.
// As requisições saem do processo principal do Electron (sem CORS e sem passar pelo Python).
export default function RequestBase() {
  const t = useT()
  const m = useRequestState()
  const tree = useTreeWidth()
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
      title: t('save.title'),
      html: `
        <div class="mx-form">
          <label>${esc(t('common.name'))}<input id="mx-save-name" class="field" value="${esc(defaultName)}" spellcheck="false"></label>
          <label>${esc(t('save.saveIn'))}<select id="mx-save-dest" class="field">
            ${list.map((d) => `<option value="${d.id}|${d.collectionId}" ${d.id === preferred ? 'selected' : ''}>${esc(d.label)}</option>`).join('')}
          </select></label>
        </div>`,
      showCancelButton: true,
      confirmButtonText: t('common.save'),
      cancelButtonText: t('common.cancel'),
      focusConfirm: false,
      didOpen: () => {
        const el = document.getElementById('mx-save-name')
        el?.focus()
        el?.select()
      },
      preConfirm: () => {
        const name = document.getElementById('mx-save-name').value.trim()
        if (!name) {
          dialog.showValidationMessage(t('save.nameRequired'))
          return false
        }
        const [parentId, collectionId] = document.getElementById('mx-save-dest').value.split('|')
        return { name, parentId, collectionId }
      },
    })
    return r.isConfirmed ? r.value : null
  }

  const saveTab = async (tb = tab) => {
    if (!tb || tb.kind !== 'request') return false
    if (tb.refId && findNode(m.collections, tb.refId)) return m.saveTab(tb.id)
    const dest = await askDestination(tb.draft.name)
    return dest ? m.saveTab(tb.id, dest) : false
  }

  const closeTab = async (tb) => {
    if (tb.dirty) {
      const r = await dialog.fire({
        title: t('close.title'),
        text: t('close.text', { name: m.tabTitle(tb) }),
        showDenyButton: true,
        showCancelButton: true,
        confirmButtonText: t('common.save'),
        denyButtonText: t('common.discard'),
        cancelButtonText: t('common.cancel'),
      })
      if (r.isDismissed) return
      if (r.isConfirmed && !(await saveTab(tb))) return
    }
    m.closeTab(tb.id)
  }

  // ------------------------------------------------------------- árvore
  const confirmDelete = async (id) => {
    const hit = findNode(m.collections, id)
    if (!hit) return
    const parts = [
      t(`del.${hit.node.type}`, { name: hit.node.name }),
      hit.node.items?.length ? t('del.withChildren') : '',
      t('del.noUndo'),
    ]
    const r = await dialog.fire({
      icon: 'warning',
      title: t('del.title'),
      text: parts.filter(Boolean).join(' '),
      showCancelButton: true,
      confirmButtonText: t('common.delete'),
      cancelButtonText: t('common.cancel'),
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

  // mantém a aba selecionada visível quando a barra rola na horizontal
  const tabsRef = useRef(null)
  useEffect(() => {
    tabsRef.current?.querySelector('.tab.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [tab?.id, m.tabs.length])

  return (
    <div className={`rq ${tree.dragging ? 'resizing' : ''}`} ref={rootRef} style={{ '--tree-w': `${tree.width}px` }}>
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

      <div
        className={`rq-resizer ${tree.dragging ? 'dragging' : ''}`}
        role="separator"
        aria-orientation="vertical"
        aria-valuenow={tree.width}
        aria-valuemin={tree.min}
        aria-valuemax={tree.max}
        title={t('tree.resize')}
        {...tree.handleProps}
      />

      <div className="rq-main">
        <div className="tabs rq-tabs" role="tablist" ref={tabsRef}>
          {m.tabs.map((tb) => (
            <div
              key={tb.id}
              className={`tab ${tb.id === tab?.id ? 'on' : ''}`}
              onAuxClick={(e) => e.button === 1 && closeTab(tb)}
              title={m.tabTitle(tb)}
            >
              <button role="tab" aria-selected={tb.id === tab?.id} onClick={() => m.selectTab(tb.id)}>
                {tb.kind === 'request' ? <MethodBadge method={tb.draft.method} /> : <span className="mbadge m-col">COL</span>}
                <span className="tab-name">{m.tabTitle(tb)}</span>
              </button>
              {tb.dirty && <span className="dirty" title={t('tabs.unsaved')} />}
              <button className="x" aria-label={t('tabs.close', { name: m.tabTitle(tb) })} onClick={() => closeTab(tb)}>
                ×
              </button>
            </div>
          ))}
          <button className="tab add" onClick={m.newTab} aria-label={t('tabs.new')} title={t('tabs.new')}>
            +
          </button>
        </div>

        {!tab && (
          <div className="card rq-welcome">
            <h2>{t('welcome.title')}</h2>
            <p className="empty">{t('welcome.text')}</p>
            <button className="btn primary" onClick={m.newTab}>
              {t('tabs.new')}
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
