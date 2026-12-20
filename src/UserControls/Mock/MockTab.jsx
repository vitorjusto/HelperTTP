import { useT } from '../../i18n'

// Barra de abas. Só apresentação: quem decide o que acontece é o useMockState.
export default function MockTab({ tabs, selectedId, onSelect, onAdd, onClose }) {
  const t = useT()
  return (
    <div className="tabs" role="tablist" aria-label={t('mock.tabs')}>
      {tabs.map((tb) => (
        <div key={tb.id} className={`tab ${tb.id === selectedId ? 'on' : ''}`}>
          <button role="tab" aria-selected={tb.id === selectedId} onClick={() => onSelect(tb.id)}>
            {tb.name || t('mock.noName')}
          </button>
          {tabs.length > 1 && (
            <button className="x" aria-label={t('mock.closeTab', { name: tb.name })} onClick={() => onClose(tb.id)}>
              ×
            </button>
          )}
        </div>
      ))}
      <button className="tab add" onClick={onAdd} aria-label={t('mock.newTab')}>
        +
      </button>
    </div>
  )
}
