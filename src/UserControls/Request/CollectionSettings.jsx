import KeyValueTable from './KeyValueTable'
import { countRequests } from './requestModel'
import { useT } from '../../i18n'

// Configurações da coleção: nome e variáveis de ambiente ({{nome}}).
// As alterações valem na hora (não precisa salvar).
export default function CollectionSettings({ collection, onChange, onExport }) {
  const t = useT()
  if (!collection) return <p className="empty">{t('colset.notFound')}</p>
  const n = countRequests(collection)

  return (
    <div className="rq-editor">
      <section className="card rq-settings">
        <div className="rq-settings-head">
          <div>
            <h2>{t('colset.title')}</h2>
            <p className="empty small">{t('colset.count', { n })}</p>
          </div>
          <button className="btn" onClick={onExport}>
            {t('colset.export')}
          </button>
        </div>

        <label className="rq-label">
          {t('common.name')}
          <input
            className="field"
            value={collection.name}
            onChange={(e) => onChange({ name: e.target.value })}
            placeholder={t('colset.namePh')}
            spellCheck="false"
          />
        </label>

        <div className="rq-vars">
          <div className="headers-title">{t('colset.vars')}</div>
          <p className="empty small">
            {t('colset.varsHelp1')} <code className="mono">{'{{name}}'}</code> {t('colset.varsHelp2')}{' '}
            <code className="mono">{'{{baseUrl}}/users'}</code>. {t('colset.varsHelp3')}
          </p>
          <KeyValueTable
            rows={collection.variables}
            onChange={(variables) => onChange({ variables })}
            keyLabel={t('colset.variable')}
            ariaLabel={t('colset.varsAria')}
          />
        </div>
      </section>
    </div>
  )
}
