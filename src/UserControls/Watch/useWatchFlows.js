import { useCallback, useEffect, useReducer, useRef } from 'react'

const MAX_FLOWS = 2000 // descarta os mais antigos para não crescer sem limite

function applyEvent(list, index, ev, nextSeq) {
  if (ev.type === 'request') {
    const flow = { id: ev.id, seq: nextSeq(), ...ev.flow, res: null, duration: null, error: null }
    index.set(ev.id, list.length)
    list.push(flow)
    return
  }
  const i = index.get(ev.id)
  if (i == null) return // evento de algo que já foi descartado
  const flow = list[i]
  if (ev.type === 'response') list[i] = { ...flow, res: ev.res, duration: ev.duration }
  else if (ev.type === 'error') list[i] = { ...flow, error: ev.error }
}

function reducer(state, action) {
  if (action.type === 'clear') return { list: [], seq: 0 }

  let seq = state.seq
  let list = state.list.slice()
  const index = new Map(list.map((f, i) => [f.id, i]))
  for (const ev of action.events) applyEvent(list, index, ev, () => ++seq)
  if (list.length > MAX_FLOWS) list = list.slice(list.length - MAX_FLOWS)
  return { list, seq }
}

// Recebe os eventos do Watch.py. Eles chegam em rajada, então são agrupados
// e aplicados no máximo uma vez por frame.
export function useWatchFlows() {
  const [state, dispatch] = useReducer(reducer, { list: [], seq: 0 })
  const pending = useRef([])
  const frame = useRef(0)

  useEffect(() => {
    const off = window.api.onWatchEvent((ev) => {
      pending.current.push(ev)
      if (frame.current) return
      frame.current = requestAnimationFrame(() => {
        frame.current = 0
        const events = pending.current
        pending.current = []
        dispatch({ type: 'batch', events })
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
    dispatch({ type: 'clear' })
  }, [])

  return { flows: state.list, clear }
}
