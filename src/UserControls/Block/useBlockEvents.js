import { useCallback, useEffect, useRef, useState } from 'react'

const MAX_TARGETS = 200

// Junta as tentativas barradas pelo Block.py por destino: [{ key, kind, target, count }],
// as mais recentes primeiro. Os eventos chegam em rajada, então são agrupados por frame.
export function useBlockEvents() {
  const [items, setItems] = useState([])
  const pending = useRef([])
  const frame = useRef(0)

  useEffect(() => {
    const off = window.api.onBlockEvent((ev) => {
      pending.current.push(ev)
      if (frame.current) return
      frame.current = requestAnimationFrame(() => {
        frame.current = 0
        const events = pending.current
        pending.current = []
        setItems((prev) => {
          const map = new Map(prev.map((it) => [it.key, it]))
          for (const ev of events) {
            const key = `${ev.kind}|${ev.target}`
            const old = map.get(key)
            map.delete(key) // reinsere no fim = mais recente
            map.set(key, { key, kind: ev.kind, target: ev.target, count: (old?.count ?? 0) + 1 })
          }
          return [...map.values()].slice(-MAX_TARGETS)
        })
      })
    })
    return () => {
      off()
      cancelAnimationFrame(frame.current)
      frame.current = 0
    }
  }, [])

  const clear = useCallback(() => {
    pending.current = []
    setItems([])
  }, [])

  return { items: [...items].reverse(), clear }
}
