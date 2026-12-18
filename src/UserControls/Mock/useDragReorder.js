import { useState } from 'react'

// Arrastar e soltar para reordenar. `bind(id)` devolve o estado e os handlers de um item;
// o arraste começa na "alça" (onDragStart) e o item inteiro aceita o drop.
export function useDragReorder(onMove) {
  const [state, setState] = useState({ from: null, over: null })
  const reset = () => setState({ from: null, over: null })

  return (id) => ({
    dragging: state.from === id,
    over: state.over === id && state.from !== id,

    onDragStart: (e) => {
      e.dataTransfer.effectAllowed = 'move'
      e.dataTransfer.setData('text/plain', id)
      const card = e.currentTarget.closest('.endpoint')
      if (card) e.dataTransfer.setDragImage(card, 16, 16) // arrasta o card todo, não só a alça
      // adia a mudança de estado: alterar o DOM dentro do dragstart pode cancelar o arraste
      setTimeout(() => setState({ from: id, over: null }), 0)
    },
    onDragOver: (e) => {
      if (state.from == null) return // é outro tipo de arraste (texto, arquivo...)
      e.preventDefault()
      e.dataTransfer.dropEffect = 'move'
      if (state.over !== id) setState((s) => ({ ...s, over: id }))
    },
    onDrop: (e) => {
      if (state.from == null) return
      e.preventDefault()
      if (state.from !== id) onMove(state.from, id)
      reset()
    },
    onDragEnd: reset,
  })
}
