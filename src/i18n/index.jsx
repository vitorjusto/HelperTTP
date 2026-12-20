// Idioma e tema do app.
//
//   const t = useT()          -> dentro de componentes (re-renderiza ao trocar o idioma)
//   import { t } from '...'   -> fora de componentes (diálogos, modelos)
//
// As frases ficam em ./strings.js no formato  chave: ['English', 'Português'].
// Configurações salvas no localStorage ("helperttp.settings").
import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import STRINGS from './strings'

export const LANGS = [
  { id: 'en', label: 'English' },
  { id: 'pt', label: 'Português (Brasil)' },
]

export const THEMES = ['default', 'dark-neutral', 'dark-purple', 'dark-aqua', 'dark-green', 'dark-orange', 'dark-red']

const STORAGE_KEY = 'helperttp.settings'
const DEFAULTS = { lang: 'en', theme: 'default' }
const INDEX = { en: 0, pt: 1 }

function load() {
  try {
    const saved = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) || '{}')
    return {
      lang: INDEX[saved.lang] != null ? saved.lang : DEFAULTS.lang,
      theme: THEMES.includes(saved.theme) ? saved.theme : DEFAULTS.theme,
    }
  } catch {
    return { ...DEFAULTS }
  }
}

function apply(s) {
  if (typeof document === 'undefined') return
  document.documentElement.dataset.theme = s.theme
  document.documentElement.lang = s.lang === 'pt' ? 'pt-BR' : 'en'
}

// estado do módulo: usado pelo t() fora do React
let current = load()
apply(current)

// t('chave', { nome: 'x' }) -> troca {nome} na frase
export function t(key, vars) {
  const entry = STRINGS[key]
  let text = entry ? (entry[INDEX[current.lang]] ?? entry[0]) : key
  if (!entry && import.meta.env.DEV) console.warn('[i18n] chave sem tradução:', key)
  if (vars) text = text.replace(/\{(\w+)\}/g, (all, k) => (vars[k] != null ? String(vars[k]) : all))
  return text
}

export const getLang = () => current.lang

const SettingsContext = createContext({ ...current, update: () => {} })

export function SettingsProvider({ children }) {
  const [settings, setSettings] = useState(current)

  const update = useCallback((patch) => {
    current = { ...current, ...patch }
    apply(current)
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(current))
    } catch {
      /* segue só em memória */
    }
    window.api?.setLanguage?.(current.lang)
    setSettings(current)
  }, [])

  // o processo principal também usa o idioma (diálogos de arquivo e mensagens de erro)
  useEffect(() => {
    window.api?.setLanguage?.(current.lang)
  }, [])

  return <SettingsContext.Provider value={{ ...settings, update }}>{children}</SettingsContext.Provider>
}

export const useSettings = () => useContext(SettingsContext)

// devolve o t(); a assinatura no contexto faz o componente re-renderizar ao trocar o idioma
export function useT() {
  useContext(SettingsContext)
  return t
}
