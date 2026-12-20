import { useCallback, useEffect, useRef, useState } from 'react'

const KEY = 'helperttp.treeWidth'
export const TREE_MIN = 290 // largura original da lateral = mínimo
const TREE_MAX = 640

const clamp = (w, max) => Math.round(Math.min(Math.max(w, TREE_MIN), max))
// nunca passa de 55% da janela, para sobrar espaço para o editor
const maxFor = () => Math.max(TREE_MIN, Math.min(TREE_MAX, Math.floor(window.innerWidth * 0.55)))

// Largura da lateral de coleções: arrastar a alça muda, duplo clique volta ao mínimo.
// Fica salva no localStorage.
export function useTreeWidth() {
  const [width, setWidth] = useState(() => {
    const saved = Number(localStorage.getItem(KEY))
    return clamp(Number.isFinite(saved) && saved > 0 ? saved : TREE_MIN, maxFor())
  })
  const [max, setMax] = useState(maxFor)
  const [dragging, setDragging] = useState(false)
  const start = useRef(null)

  useEffect(() => {
    try {
      localStorage.setItem(KEY, String(width))
    } catch {
      /* ignora */
    }
  }, [width])

  // janela diminuiu: respeita o novo máximo
  useEffect(() => {
    const onResize = () => {
      const m = maxFor()
      setMax(m)
      setWidth((w) => clamp(w, m))
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  const onPointerDown = useCallback(
    (e) => {
      e.preventDefault()
      e.currentTarget.setPointerCapture(e.pointerId)
      start.current = { x: e.clientX, w: width }
      setDragging(true)
    },
    [width],
  )
  const onPointerMove = useCallback((e) => {
    if (!start.current) return
    setWidth(clamp(start.current.w + e.clientX - start.current.x, maxFor()))
  }, [])
  const onPointerUp = useCallback(() => {
    start.current = null
    setDragging(false)
  }, [])
  const onKeyDown = useCallback((e) => {
    if (e.key === 'ArrowLeft') setWidth((w) => clamp(w - 16, maxFor()))
    if (e.key === 'ArrowRight') setWidth((w) => clamp(w + 16, maxFor()))
  }, [])

  return {
    width,
    min: TREE_MIN,
    max,
    dragging,
    handleProps: {
      tabIndex: 0,
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel: onPointerUp,
      onDoubleClick: () => setWidth(TREE_MIN),
      onKeyDown,
    },
  }
}
