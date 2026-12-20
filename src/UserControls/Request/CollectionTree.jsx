import { useEffect, useRef, useState } from 'react'
import { countRequests } from './requestModel'
import { useT } from '../../i18n'

const Caret = ({ open }) => (
  <svg className={`caret ${open ? 'open' : ''}`} viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
    <path d="M6 4l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
)

const FolderIcon = ({ open }) => (
  <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" className="ico">
    <path
      d={open ? 'M1.5 4.5v8h11l2-5.5h-11l-2 5.5M1.5 4.5V3h4l1.5 1.5h5.5V7' : 'M1.5 3h4L7 4.5h7.5v8h-13z'}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.3"
      strokeLinejoin="round"
    />
  </svg>
)

const CollectionIcon = () => (
  <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" className="ico">
    <rect x="2" y="2.5" width="12" height="11" rx="2" fill="none" stroke="currentColor" strokeWidth="1.3" />
    <path d="M2 6h12" stroke="currentColor" strokeWidth="1.3" />
  </svg>
)

export const MethodBadge = ({ method }) => (
  <span className={`mbadge m-${method.toLowerCase()}`}>{method === 'DELETE' ? 'DEL' : method === 'OPTIONS' ? 'OPT' : method}</span>
)

// menu "⋯" de cada item
function Menu({ items, onClose }) {
  const ref = useRef(null)
  useEffect(() => {
    const away = (e) => !ref.current?.contains(e.target) && onClose()
    const esc = (e) => e.key === 'Escape' && onClose()
    document.addEventListener('mousedown', away)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', away)
      document.removeEventListener('keydown', esc)
    }
  }, [onClose])
  return (
    <div className="tree-menu" ref={ref} role="menu">
      {items.map((it, i) =>
        it === '-' ? (
          <hr key={`sep-${i}`} />
        ) : (
          <button
            key={it.label}
            role="menuitem"
            className={it.danger ? 'danger' : ''}
            onClick={() => {
              onClose()
              it.run()
            }}
          >
            {it.label}
          </button>
        ),
      )}
    </div>
  )
}

function RenameInput({ value, onDone }) {
  const t = useT()
  const [text, setText] = useState(value)
  const ref = useRef(null)
  useEffect(() => {
    ref.current?.focus()
    ref.current?.select()
  }, [])
  const commit = () => onDone(text.trim() || value)
  return (
    <input
      ref={ref}
      className="field rename"
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') commit()
        if (e.key === 'Escape') onDone(value)
      }}
      onClick={(e) => e.stopPropagation()}
      spellCheck="false"
      aria-label={t('common.name')}
    />
  )
}

// filtro: mantém requisições que casam e as pastas que as contêm
function matches(node, q) {
  if (!q) return true
  if (node.type === 'request') return `${node.name} ${node.url} ${node.method}`.toLowerCase().includes(q)
  return node.name.toLowerCase().includes(q) || (node.items ?? []).some((n) => matches(n, q))
}

export default function CollectionTree({
  collections,
  activeId,
  onOpen,
  onAddCollection,
  onNewRequest,
  onNewFolder,
  onRename,
  onDelete,
  onDuplicate,
  onSettings,
  onExport,
  onExportAll,
  onImport,
  onMove,
  onMoveCollection,
}) {
  const t = useT()
  // `flip` guarda o que foi alternado: coleções começam abertas, pastas fechadas
  const [flip, setFlip] = useState(() => new Set())
  const isOpenNode = (n) => (n.type === 'collection' ? !flip.has(n.id) : flip.has(n.id))
  const [menuId, setMenuId] = useState(null)
  const [editingId, setEditingId] = useState(null)
  const [filter, setFilter] = useState('')
  const [drag, setDrag] = useState(null) // { id, type }
  const [overId, setOverId] = useState(null)
  const q = filter.trim().toLowerCase()

  const toggle = (id) =>
    setFlip((s) => {
      const n = new Set(s)
      n.has(id) ? n.delete(id) : n.add(id)
      return n
    })
  const expand = (id) =>
    setFlip((s) => {
      const n = new Set(s)
      if (collections.some((c) => c.id === id)) n.delete(id)
      else n.add(id)
      return n
    })

  const createIn = (parentId, kind) => {
    const node = kind === 'folder' ? onNewFolder(parentId) : onNewRequest(parentId)
    expand(parentId)
    if (node) setEditingId(node.id) // já abre o nome para edição
  }

  const newCollection = () => {
    const c = onAddCollection()
    expand(c.id)
    setEditingId(c.id)
  }

  const menuFor = (node, parentId) => {
    if (node.type === 'collection')
      return [
        { label: t('tree.newRequest'), run: () => createIn(node.id, 'request') },
        { label: t('tree.newFolder'), run: () => createIn(node.id, 'folder') },
        '-',
        { label: t('tree.configure'), run: () => onSettings(node.id) },
        { label: t('tree.rename'), run: () => setEditingId(node.id) },
        { label: t('tree.duplicate'), run: () => onDuplicate(node.id) },
        { label: t('tree.export'), run: () => onExport(node.id) },
        '-',
        { label: t('tree.delete'), danger: true, run: () => onDelete(node.id) },
      ]
    if (node.type === 'folder')
      return [
        { label: t('tree.newRequest'), run: () => createIn(node.id, 'request') },
        { label: t('tree.newFolder'), run: () => createIn(node.id, 'folder') },
        '-',
        { label: t('tree.rename'), run: () => setEditingId(node.id) },
        { label: t('tree.duplicate'), run: () => onDuplicate(node.id) },
        '-',
        { label: t('tree.delete'), danger: true, run: () => onDelete(node.id) },
      ]
    return [
      { label: t('tree.open'), run: () => onOpen(node.id) },
      { label: t('tree.rename'), run: () => setEditingId(node.id) },
      { label: t('tree.duplicate'), run: () => onDuplicate(node.id) },
      '-',
      { label: t('tree.delete'), danger: true, run: () => onDelete(node.id) },
    ]
  }

  // ---------- arrastar e soltar
  const dndProps = (node, parentId) => ({
    draggable: editingId !== node.id,
    onDragStart: (e) => {
      e.stopPropagation()
      e.dataTransfer.effectAllowed = 'move'
      e.dataTransfer.setData('text/plain', node.id)
      setDrag({ id: node.id, type: node.type })
    },
    onDragEnd: () => {
      setDrag(null)
      setOverId(null)
    },
    onDragOver: (e) => {
      if (!drag || drag.id === node.id) return
      // coleções só se reordenam entre si; itens não viram coleção
      if ((drag.type === 'collection') !== (node.type === 'collection') && drag.type === 'collection') return
      e.preventDefault()
      e.stopPropagation()
      setOverId(node.id)
    },
    onDragLeave: () => setOverId((o) => (o === node.id ? null : o)),
    onDrop: (e) => {
      e.preventDefault()
      e.stopPropagation()
      setOverId(null)
      if (!drag) return
      if (drag.type === 'collection') onMoveCollection(drag.id, node.id)
      else if (node.type === 'request') onMove(drag.id, parentId, node.id) // antes deste item
      else {
        onMove(drag.id, node.id) // para dentro da pasta/coleção
        expand(node.id)
      }
      setDrag(null)
    },
  })

  const renderNode = (node, depth, parentId) => {
    if (!matches(node, q)) return null
    const isOpen = q ? true : isOpenNode(node)
    const hasKids = node.type !== 'request'
    const rowCls = [
      'tree-row',
      node.type,
      node.id === activeId ? 'on' : '',
      overId === node.id ? (node.type === 'request' ? 'drop-before' : 'drop-in') : '',
      drag?.id === node.id ? 'dragging' : '',
    ].join(' ')

    return (
      <li key={node.id} role="treeitem" aria-expanded={hasKids ? isOpen : undefined}>
        <div
          className={rowCls}
          style={{ paddingLeft: 6 + depth * 14 }}
          onClick={() => (hasKids ? toggle(node.id) : onOpen(node.id))}
          onDoubleClick={(e) => {
            e.stopPropagation()
            setEditingId(node.id)
          }}
          title={node.type === 'request' ? node.url || node.name : node.name}
          {...dndProps(node, parentId)}
        >
          {hasKids ? <Caret open={isOpen} /> : <span className="caret-sp" />}
          {node.type === 'collection' && <CollectionIcon />}
          {node.type === 'folder' && <FolderIcon open={isOpen} />}
          {node.type === 'request' && <MethodBadge method={node.method} />}

          {editingId === node.id ? (
            <RenameInput
              value={node.name}
              onDone={(name) => {
                setEditingId(null)
                if (name !== node.name) onRename(node.id, name)
              }}
            />
          ) : (
            <span className="tree-name">{node.name}</span>
          )}

          {node.type === 'collection' && <span className="tree-count">{countRequests(node)}</span>}

          <span className="tree-actions" onClick={(e) => e.stopPropagation()}>
            {node.type === 'collection' && (
              <button className="ghost icon" title={t('tree.collectionSettings')} aria-label={t('tree.collectionSettings')} onClick={() => onSettings(node.id)}>
                <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
                  <path d="M2 4h7M12 4h2M2 12h2M7 12h7M9 2.5v3M7 10.5v3" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                </svg>
              </button>
            )}
            <button
              className="ghost icon"
              aria-label={t('tree.moreActions')}
              title={t('tree.moreActions')}
              onClick={() => setMenuId(menuId === node.id ? null : node.id)}
            >
              ⋯
            </button>
            {menuId === node.id && <Menu items={menuFor(node, parentId)} onClose={() => setMenuId(null)} />}
          </span>
        </div>

        {hasKids && isOpen && (
          <ul role="group">
            {node.items.map((n) => renderNode(n, depth + 1, node.id))}
            {node.items.length === 0 && !q && (
              <li className="tree-empty" style={{ paddingLeft: 26 + depth * 14 }}>
                {t('tree.folderEmpty')}{' '}
                <button className="link" onClick={() => createIn(node.id, 'request')}>
                  {t('tree.addRequest')}
                </button>
              </li>
            )}
          </ul>
        )}
      </li>
    )
  }

  return (
    <aside className="card rq-tree" aria-label={t('tree.title')}>
      <div className="rq-tree-head">
        <h2>{t('tree.title')}</h2>
        <div className="rq-tree-tools">
          <button className="ghost icon" title={t('tree.newCollection')} aria-label={t('tree.newCollection')} onClick={newCollection}>
            +
          </button>
          <button className="ghost icon" title={t('tree.import')} aria-label={t('tree.importAria')} onClick={onImport}>
            <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
              <path d="M8 2v8M4.5 6.5L8 10l3.5-3.5M2.5 11v2.5h11V11" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          <button className="ghost icon" title={t('tree.exportAll')} aria-label={t('tree.exportAllAria')} onClick={onExportAll} disabled={!collections.length}>
            <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
              <path d="M8 10V2M4.5 5.5L8 2l3.5 3.5M2.5 11v2.5h11V11" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>
      </div>

      <input
        className="field filter"
        type="search"
        placeholder={t('tree.filter')}
        value={filter}
        onChange={(e) => setFilter(e.target.value)}
        aria-label={t('tree.filterAria')}
      />

      <ul className="tree" role="tree">
        {collections.map((c) => renderNode(c, 0, null))}
      </ul>

      {collections.length === 0 && (
        <div className="tree-blank">
          <p className="empty">{t('tree.empty')}</p>
          <button className="btn" onClick={newCollection}>
            {t('tree.create')}
          </button>
          <button className="btn" onClick={onImport}>
            {t('tree.import')}
          </button>
        </div>
      )}
    </aside>
  )
}
