// Exportar / importar coleções (formato do HelperTTP ou Postman v2.1).
import { dialog, toast } from '../../Helpers/swal'
import { fromPostman, isPostman, serializeCollection, toPostman } from './requestModel'

const fail = (title, text) => dialog.fire({ icon: 'error', title, text })

const slug = (s) => (s || 'colecao').trim().replace(/[^\p{L}\p{N}_-]+/gu, '_').replace(/^_+|_+$/g, '') || 'colecao'

// list: coleções a exportar (uma ou todas)
export async function exportCollections(list) {
  if (!list.length) return
  const single = list.length === 1

  const choice = await dialog.fire({
    title: single ? `Exportar "${list[0].name}"` : `Exportar ${list.length} coleções`,
    text: single
      ? 'Em qual formato?'
      : 'Em qual formato? No formato Postman é gerado um arquivo por coleção.',
    showDenyButton: true,
    showCancelButton: true,
    confirmButtonText: 'HelperTTP',
    denyButtonText: 'Postman v2.1',
    cancelButtonText: 'Cancelar',
  })
  if (choice.isDismissed) return

  const files = choice.isConfirmed
    ? [
        {
          name: single ? `${slug(list[0].name)}.helperttp.json` : 'helperttp-collections.json',
          data: { app: 'HelperTTP', kind: 'collections', version: 1, collections: list.map(serializeCollection) },
        },
      ]
    : list.map((c) => ({ name: `${slug(c.name)}.postman_collection.json`, data: toPostman(c) }))

  let saved = 0
  for (const f of files) {
    const res = await window.api.exportFile(f.name, JSON.stringify(f.data, null, 2))
    if (res.canceled) continue
    if (!res.ok) return fail('Falha ao exportar', res.error)
    saved++
  }
  if (saved) toast.fire({ icon: 'success', title: saved === 1 ? 'Exportado' : `${saved} arquivos exportados` })
}

// devolve a lista de coleções (ainda sem normalizar) ou null
export async function importCollections() {
  const res = await window.api.importFile()
  if (res.canceled) return null
  if (!res.ok) {
    await fail('Falha ao importar', res.error)
    return null
  }

  let data
  try {
    data = JSON.parse(res.data)
  } catch {
    await fail('Arquivo inválido', 'O arquivo não é um JSON válido.')
    return null
  }

  let list = null
  if (isPostman(data)) list = [fromPostman(data)]
  else if (Array.isArray(data?.collections)) list = data.collections
  else if (data?.name && Array.isArray(data?.items)) list = [data] // uma coleção solta

  if (!list?.length) {
    await fail('Formato não reconhecido', 'Use um arquivo exportado pelo HelperTTP (ou Mockxy) ou uma coleção do Postman (v2.1).')
    return null
  }

  toast.fire({ icon: 'success', title: `${list.length} coleção(ões) importada(s)` })
  return list
}
