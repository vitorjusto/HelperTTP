export function formatSize(bytes) {
  if (bytes == null) return ''
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} kB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

export function formatDuration(ms) {
  if (ms == null) return ''
  return ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(2)} s`
}

export function statusClass(code) {
  if (!code) return ''
  if (code >= 500) return 'bad'
  if (code >= 400) return 'warn'
  return 'ok'
}

export const getHeader = (headers, name) =>
  headers?.find(([k]) => k.toLowerCase() === name)?.[1] ?? ''

// "application/json; charset=utf-8" -> "json"
export function shortType(headers) {
  const ct = getHeader(headers, 'content-type').split(';')[0].trim()
  return ct ? ct.split('/').pop() : ''
}

// JSON vira indentado; o resto é mostrado como veio
export function prettyBody(text, contentType) {
  if (!text) return ''
  if (/json/i.test(contentType) || /^\s*[[{]/.test(text)) {
    try {
      return JSON.stringify(JSON.parse(text), null, 2)
    } catch {
      /* texto cortado ou não-JSON */
    }
  }
  return text
}
