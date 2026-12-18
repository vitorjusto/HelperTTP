import { uid } from '../../Helpers/uid'
import { parseApps } from '../Mock/mockModel'

// Uma linha da lista de apps bloqueados: ativa/desativa + nome do processo
export const newAppRow = (name = '', enabled = true) => ({ id: uid(), name, enabled })

// A lista sempre termina com uma linha vazia, onde se digita o próximo app.
export const withTrailingBlank = (rows) =>
  rows.length > 0 && !rows[rows.length - 1].name ? rows : [...rows, newAppRow()]

// Nomes únicos das linhas ativas ("Postman", "curl.exe" -> ['Postman', 'curl'])
export const buildBlockApps = (rows) => [
  ...new Set(rows.filter((r) => r.enabled).flatMap((r) => parseApps(r.name))),
]
