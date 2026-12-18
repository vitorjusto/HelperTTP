import { useEffect, useRef, useState } from 'react'
import { COLORS } from './mockModel'

// Botão de cor da regra: abre uma paleta fixa (sem color picker). Só estética.
export default function ColorPicker({ value, onChange }) {
  const [open, setOpen] = useState(false)
  const box = useRef(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e) => {
      if (!box.current?.contains(e.target)) setOpen(false)
    }
    const onKey = (e) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const current = COLORS.find((c) => c.id === value)
  const pick = (id) => {
    onChange(id)
    setOpen(false)
  }

  return (
    <div className="colorpick" ref={box}>
      <button
        className="ghost swatch-btn"
        onClick={() => setOpen((o) => !o)}
        aria-label="Cor da regra"
        aria-expanded={open}
        title="Cor da regra"
      >
        <span className="swatch" style={current ? { background: current.hex } : undefined} />
      </button>

      {open && (
        <div className="palette" role="menu">
          <button className="swatch none" onClick={() => pick(null)} title="Sem cor" aria-label="Sem cor" role="menuitem">
            ×
          </button>
          {COLORS.map((c) => (
            <button
              key={c.id}
              className={`swatch ${c.id === value ? 'on' : ''}`}
              style={{ background: c.hex }}
              onClick={() => pick(c.id)}
              title={c.label}
              aria-label={c.label}
              role="menuitem"
            />
          ))}
        </div>
      )}
    </div>
  )
}
