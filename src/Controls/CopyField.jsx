import { useEffect, useRef, useState } from 'react'
import { useT } from '../i18n'

const CopyIcon = () => (
  <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
    <rect x="5.5" y="5.5" width="8" height="8" rx="1.6" fill="none" stroke="currentColor" strokeWidth="1.3" />
    <path d="M10.5 3.5v-.4A1.6 1.6 0 0 0 8.9 1.5H3.1A1.6 1.6 0 0 0 1.5 3.1v5.8a1.6 1.6 0 0 0 1.6 1.6h.4" fill="none" stroke="currentColor" strokeWidth="1.3" />
  </svg>
)

const CheckIcon = () => (
  <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
    <path d="M3 8.5l3.2 3L13 4.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
)

// Envolve um campo de várias linhas (pre ou textarea) e mostra um botão de
// copiar no canto superior direito ao passar o mouse, como nos blocos de código do Notion.
// `text` pode ser a string ou uma função que devolve a string (lida na hora do clique).
export default function CopyField({ text, children, className = '', label }) {
  const t = useT()
  label ??= t('copy.copy')
  const [state, setState] = useState('idle') // idle | done | fail
  const timer = useRef(null)
  useEffect(() => () => clearTimeout(timer.current), [])

  const copy = async (e) => {
    e.preventDefault()
    e.stopPropagation()
    const value = typeof text === 'function' ? text() : text
    try {
      await navigator.clipboard.writeText(value ?? '')
      setState('done')
    } catch {
      setState('fail')
    }
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setState('idle'), 1500)
  }

  const empty = !(typeof text === 'function' ? true : text)
  const tip = state === 'done' ? t('copy.done') : state === 'fail' ? t('copy.fail') : label

  return (
    <div className={`copyfield ${className}`}>
      {children}
      {!empty && (
        <div className={`copyfield-bar ${state !== 'idle' ? 'show' : ''}`}>
          {state !== 'idle' && <span className={`copyfield-tip ${state}`}>{tip}</span>}
          <button
            type="button"
            className={`copyfield-btn ${state}`}
            onClick={copy}
            onMouseDown={(e) => e.preventDefault()} // não tira o foco do textarea
            title={tip}
            aria-label={label}
          >
            {state === 'done' ? <CheckIcon /> : <CopyIcon />}
          </button>
        </div>
      )}
    </div>
  )
}
