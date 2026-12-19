// Exportar / importar abas: diálogos (swal2) + seletor de arquivo do sistema.
import { dialog, toast } from '../../Helpers/swal'
import { normalizeImport, serializeTabs } from './mockModel'

const fail = (title, text) => dialog.fire({ icon: 'error', title, text })

const slug = (s) =>
  (s || 'tab').trim().replace(/[^\p{L}\p{N}_-]+/gu, '_').replace(/^_+|_+$/g, '') || 'tab'

export async function exportTabs(tabs, selectedTab) {
  const choice = await dialog.fire({
    title: 'Exportar',
    text: 'O que você quer exportar?',
    showDenyButton: true,
    showCancelButton: true,
    confirmButtonText: 'Tab atual',
    denyButtonText: 'Todas as tabs',
    cancelButtonText: 'Cancelar',
  })
  if (choice.isDismissed) return

  const current = choice.isConfirmed
  const payload = { app: 'HelperTTP', version: 1, tabs: serializeTabs(current ? [selectedTab] : tabs) }
  const fileName = current ? `${slug(selectedTab.name)}.json` : 'mockxy-tabs.json'

  const res = await window.api.exportFile(fileName, JSON.stringify(payload, null, 2))
  if (res.canceled) return
  if (!res.ok) return fail('Falha ao exportar', res.error)

  toast.fire({ icon: 'success', title: 'Exportado', text: res.path })
}

// Devolve { mode: 'replace' | 'append', tabs } ou null se o usuário desistiu.
export async function importTabs() {
  const res = await window.api.importFile()
  if (res.canceled) return null
  if (!res.ok) {
    await fail('Falha ao importar', res.error)
    return null
  }

  let tabs
  try {
    tabs = normalizeImport(JSON.parse(res.data))
  } catch (e) {
    await fail('Arquivo inválido', e instanceof SyntaxError ? 'O arquivo não é um JSON válido.' : e.message)
    return null
  }

  const choice = await dialog.fire({
    title: 'Importar',
    text: `O arquivo tem ${tabs.length} aba(s). Sobrescrever todas as regras atuais ou apenas adicionar as abas?`,
    showDenyButton: true,
    showCancelButton: true,
    confirmButtonText: 'Sobrescrever tudo',
    denyButtonText: 'Adicionar abas',
    cancelButtonText: 'Cancelar',
  })
  if (choice.isDismissed) return null

  toast.fire({ icon: 'success', title: `${tabs.length} aba(s) importada(s)` })
  return { mode: choice.isConfirmed ? 'replace' : 'append', tabs }
}
