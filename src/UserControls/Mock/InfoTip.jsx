import { useId } from 'react'
import { useT } from '../../i18n'

// Ícone "i" com balão de ajuda (abre ao passar o mouse ou focar com Tab).
export default function InfoTip({ text }) {
  const t = useT()
  const id = useId()
  return (
    <span className="info" tabIndex={0} role="img" aria-label={t('common.help')} aria-describedby={id}>
      <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
        <circle cx="8" cy="8" r="6.8" fill="none" stroke="currentColor" strokeWidth="1.3" />
        <path d="M8 7.2v4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        <circle cx="8" cy="4.8" r=".9" fill="currentColor" />
      </svg>
      <span className="tip" role="tooltip" id={id}>
        {text}
      </span>
    </span>
  )
}
