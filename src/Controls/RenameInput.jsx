import { useEffect, useRef, useState } from 'react'
import { useT } from '../i18n'

// Campo que substitui um nome enquanto ele é editado: Enter ou sair do campo confirma, Esc cancela.
export default function RenameInput({ value, onDone }) {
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
