import Swal from 'sweetalert2'

// Cores iguais às do styles.css; o resto do visual está em ".mx-*" no styles.css
const base = { background: '#1d1f25', color: '#ebe9e4' }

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
