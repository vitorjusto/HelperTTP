// Barra de abas. Só apresentação: quem decide o que acontece é o useMockState.
export default function MockTab({ tabs, selectedId, onSelect, onAdd, onClose }) {
  return (
    <div className="tabs" role="tablist">
      {tabs.map((t) => (
        <div key={t.id} className={`tab ${t.id === selectedId ? 'on' : ''}`}>
          <button role="tab" aria-selected={t.id === selectedId} onClick={() => onSelect(t.id)}>
            {t.name || 'Sem nome'}
          </button>
          {tabs.length > 1 && (
            <button className="x" aria-label={`Fechar ${t.name}`} onClick={() => onClose(t.id)}>
              ×
            </button>
          )}
        </div>
      ))}
      <button className="tab add" onClick={onAdd} aria-label="Nova aba">
        +
      </button>
    </div>
  )
}
