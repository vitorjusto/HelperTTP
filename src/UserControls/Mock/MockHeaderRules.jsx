// Cabeçalho da aba: nome da aba, aplicativo alvo e liga/desliga.
export default function MockHeaderRules({ tab, onChange }) {
  return (
    <section className="card app-bar">
      <div className="fields">
        <input
          className="field name"
          value={tab.name}
          onChange={(e) => onChange({ name: e.target.value })}
          placeholder="Nome da aba"
          aria-label="Nome da aba"
        />
        <input
          className="field app mono"
          value={tab.app}
          onChange={(e) => onChange({ app: e.target.value })}
          placeholder="Aplicativo (vazio = todos)"
          aria-label="Aplicativo alvo do proxy"
          title="Nome do processo, ex.: Postman ou chrome. Separe vários por vírgula. Vazio = todos os aplicativos."
          spellCheck="false"
        />
      </div>
      <label className="switch">
        <span>Ativa</span>
        <input
          type="checkbox"
          checked={tab.active}
          onChange={(e) => onChange({ active: e.target.checked })}
        />
        <i aria-hidden="true" />
      </label>
    </section>
  )
}
