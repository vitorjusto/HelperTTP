import Swal from 'sweetalert2'

// Cores iguais às do styles.css; o resto do visual está em ".mx-*" no styles.css
// heightAuto/scrollbarPadding: false => o swal2 não altera a altura nem o padding do body,
// senão o layout atrás do diálogo "pula" quando ele abre.
const base = { background: 'var(--panel)', color: 'var(--text)', heightAuto: false, scrollbarPadding: false }

export const dialog = Swal.mixin({
  ...base,
  buttonsStyling: false,
  customClass: {
    popup: 'mx-popup',
    confirmButton: 'mx-btn mx-primary',
    denyButton: 'mx-btn',
    cancelButton: 'mx-btn',
  },
})

export const toast = Swal.mixin({
  ...base,
  toast: true,
  position: 'bottom-end',
  showConfirmButton: false,
  timer: 3500,
  timerProgressBar: true,
  customClass: { popup: 'mx-popup' },
})
