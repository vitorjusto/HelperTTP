// Exportar / importar abas: diálogos (swal2) + seletor de arquivo do sistema.
import { dialog, toast } from '../../Helpers/swal'
import { t } from '../../i18n'
import { importedApps, normalizeImport, serializeTabs } from './mockModel'

const fail = (title, text) => dialog.fire({ icon: 'error', title, text })

const slug = (s) =>
  (s || 'tab').trim().replace(/[^\p{L}\p{N}_-]+/gu, '_').replace(/^_+|_+$/g, '') || 'tab'

export async function exportTabs(tabs, selectedTab, apps) {
  const choice = await dialog.fire({
    title: t('mockio.exportTitle'),
    text: t('mockio.whatExport'),
    showDenyButton: true,
    showCancelButton: true,
    confirmButtonText: t('mockio.currentTab'),
    denyButtonText: t('mockio.allTabs'),
    cancelButtonText: t('common.cancel'),
  })
  if (choice.isDismissed) return

  const current = choice.isConfirmed
  // versão 2: o aplicativo-alvo é um campo só, fora das abas
  const payload = { app: 'HelperTTP', version: 2, apps: apps ?? '', tabs: serializeTabs(current ? [selectedTab] : tabs) }
  const fileName = current ? `${slug(selectedTab.name)}.json` : 'helperttp-mock.json'

  const res = await window.api.exportFile(fileName, JSON.stringify(payload, null, 2))
  if (res.canceled) return
  if (!res.ok) return fail(t('io.exportFailed'), res.error)

  toast.fire({ icon: 'success', title: t('io.exported'), text: res.path })
}

// Devolve { mode: 'replace' | 'append', tabs, apps } ou null se o usuário desistiu.
export async function importTabs() {
  const res = await window.api.importFile()
  if (res.canceled) return null
  if (!res.ok) {
    await fail(t('io.importFailed'), res.error)
    return null
  }

  let tabs, apps
  try {
    const parsed = JSON.parse(res.data)
    tabs = normalizeImport(parsed)
    apps = importedApps(parsed)
  } catch (e) {
    await fail(t('io.invalidFile'), e instanceof SyntaxError ? t('io.notJson') : e.message)
    return null
  }

  const question = t('mockio.importQuestion', { n: tabs.length })
  const hasScripts = tabs.some((tab) => tab.scripts.length > 0)

  const choice = await dialog.fire({
    title: t('mockio.importTitle'),
    text: hasScripts ? `${question} ${t('mockio.importScripts')}` : question,
    showDenyButton: true,
    showCancelButton: true,
    confirmButtonText: t('mockio.overwrite'),
    denyButtonText: t('mockio.add'),
    cancelButtonText: t('common.cancel'),
  })
  if (choice.isDismissed) return null

  toast.fire({ icon: 'success', title: t('mockio.imported', { n: tabs.length }) })
  return { mode: choice.isConfirmed ? 'replace' : 'append', tabs, apps }
}
