<p align="center">
  <img src="public/Logo.png" alt="HelperTTP" width="120" />
</p>

<h1 align="center">HelperTTP</h1>

<p align="center">
  App de desktop para Windows para testar, simular, observar e bloquear tráfego HTTP.<br/>
  Cliente REST no estilo do Postman + mock de respostas + monitor de requisições + firewall por aplicativo.
</p>

---

## Funcionalidades

### Request: cliente REST
Faz requisições HTTP.

- **Coleções** na lateral, com **pastas e subpastas**. Dá para arrastar e soltar, renomear com duplo clique, duplicar, excluir e filtrar. A largura da lateral é ajustável arrastando a borda.
- **Variáveis de ambiente por coleção** (`{{baseUrl}}`, `{{token}}`…), aceitas na URL, nos params, nos headers, na auth e no body. O app avisa quando falta alguma.
- Configuração da requisição em abas: **Params** (sincronizado com a URL), **Auth** (Bearer, Basic, API Key no header ou no query), **Headers** e **Body** (raw JSON/Text/XML/HTML/JS, x-www-form-urlencoded, form-data).
- **Resposta** com status, tempo, tamanho, body JSON em **Pretty** (indentado) ou **Minify** (uma linha), prévia de imagem e headers (inclusive vários `Set-Cookie`). O editor de body também tem Pretty/Minify, mantendo as `{{variáveis}}`.
- **GET com body** é permitido (como no Postman). Só HEAD é enviado sem corpo.
- Várias requisições abertas em **abas**, com aviso de alterações não salvas. **Ctrl+Enter** envia, **Ctrl+S** salva e dá para **cancelar** uma requisição em andamento.
- **Importar/exportar** no formato do HelperTTP ou **Postman Collection v2.1**.
- As requisições saem do processo principal do Electron (`fetch` do Node; GET com body usa o módulo `http`/`https`), então não esbarram em CORS. Não passam pelo mitmproxy nem pelo Python.

### Mock: respostas simuladas
Intercepta o tráfego de aplicativos escolhidos e devolve respostas definidas por você.

- **Abas de regras**, cada uma com nome e chave de ativa/inativa.
- Um campo **Aplicativo** único (no rodapé, ex.: `chrome, Postman`; vazio = todos) define quem passa pelo proxy. As regras de todas as abas ativas valem para esses aplicativos.
- As abas e regras são **salvas automaticamente** em `%APPDATA%\HelperTTP\temp\mock-state.json` e voltam ao abrir o app.
- Cada regra diz o que procurar na requisição (método, URL e, se quiser, headers e body) e o que devolver (status e body). Tem também título e cor para organizar.
- Quando mais de uma regra serve para a mesma requisição, vale a mais específica (a que também confere headers ou body).
- Modo **regex** para método, URL, headers e body.
- Body em JSON é comparado pela estrutura, então espaços e ordem das chaves não importam.
- Modo **"sem internet"**, que derruba a conexão em vez de responder.
- As regras são recarregadas enquanto o proxy roda, sem reiniciar.
- Importar/exportar as abas em JSON.

### Watch: monitor de tráfego
Mostra em tempo real as requisições de um aplicativo (ou de todos): método, URL, status, tempo, tamanho, headers e body da requisição e da resposta, e o **aplicativo** que fez cada requisição. Requisições que falham (servidor fora do ar, conexão recusada) também aparecem, como erro. A lista pode ser filtrada, inclusive pelo nome do app.

### Block: firewall por aplicativo
Corta toda a rede (TCP, UDP, DNS e HTTP) dos aplicativos escolhidos e lista o que foi bloqueado. O resto da máquina não é afetado.

### Outros
- **Instalação do certificado** HTTPS do mitmproxy com um clique, na primeira vez que um proxy roda num PC novo.
- **Configurações** (menu lateral): idioma (**inglês**, padrão, ou **português**) e **tema** (8 opções), salvos neste computador.
- Ficam salvos entre as sessões: coleções e abas da aba Request, abas e regras do Mock, idioma e tema. A lista do Block **ainda não é salva**.

---

## Como funciona

```
┌──────────────────────────── HelperTTP (Electron) ────────────────────────────┐
│  React (src/)                          Processo principal (electron/main.ts) │
│  ├─ Request ── IPC http-request ─────▶ fetch do Node ──────▶ API de destino  │
│  ├─ Mock  ┐                                                                  │
│  ├─ Watch ├─ IPC start/stop ────────▶ mitmdump --mode local:<apps>          │
│  └─ Block ┘                             -s resources/mitm/{Proxy,Watch,Block}.py
│                                          ▲ eventos @@MOCKXY@@{json} no stdout │
└──────────────────────────────────────────┴───────────────────────────────────┘
```

- Mock, Watch e Block usam o **mitmproxy** no modo `local` (captura por aplicativo, via WinDivert). Por isso o app pede **administrador**.
- Só um desses três roda por vez. O menu lateral mostra qual está ativo.
- O instalador já traz o `mitmdump.exe`, então o PC de destino **não precisa de Python nem de mitmproxy**.

---

## Requisitos

| Para | Precisa |
|---|---|
| Usar o app instalado | Windows 10/11 x64 e permissão de administrador |
| Desenvolver | [Node.js](https://nodejs.org) 18+ (recomendado 20 ou 22) e npm |
| Rodar Mock/Watch/Block para ambientes **em desenvolvimento** | `mitmdump.exe` em `resources/mitm/bin` (`npm run mitm:fetch`) **ou** mitmproxy instalado no PATH |

---

## Formatos de arquivo

| Origem | Formato | Importa | Exporta |
|---|---|:-:|:-:|
| Request | HelperTTP (`.helperttp.json`) | ✓ | ✓ |
| Request | Postman Collection v2.1 (`.postman_collection.json`) | ✓ | ✓ |
| Mock | Abas de regras (JSON) | ✓ | ✓ |

Arquivos exportados antes da troca de nome (Mockxy) continuam sendo importados.

---

## Idioma e temas

Em **Configurações** (rodapé do menu lateral) dá para trocar o idioma (inglês ou português) e o tema. Tudo muda na hora e fica salvo.

Temas disponíveis: `default` (azul), `default-dark`, `dark-neutral` (cinza), `dark-purple`, `dark-aqua`, `dark-green`, `dark-orange` e `dark-red`. As cores ficam em `src/themes.css`.

As traduções ficam em `src/i18n/strings.js`, no formato `chave: ['English', 'Português']`. Nos componentes, use `const t = useT()` e `t('chave')`; fora de componentes, `import { t } from '../../i18n'`.

---
## Rodando em desenvolvimento

```bash
# 1. Clonar o repositório
git clone https://github.com/vitorjusto/HelperTTP.git
cd HelperTTP

# 2. Instalar as dependências
npm install

# 3. Baixar o mitmproxy (uma vez só) para resources/mitm/bin
npm run mitm:fetch

# 4. Abrir o app com hot reload
npm run dev
```

> O sistema abre normalmente sem administrador. Só as abas **Mock**, **Watch** e **Block** precisam dessa permissão para funcionar, porque elas usam o mitmproxy rodando localmente para capturar o tráfego dos aplicativos. Para usá-las, abra o terminal **como administrador** antes do `npm run dev`.

## Tecnologias

Electron 30 · React 18 · Vite 5 · TypeScript · SweetAlert2 · mitmproxy · electron-builder

## Licenças de terceiros

O HelperTTP distribui o **mitmproxy** ([licença MIT](https://github.com/mitmproxy/mitmproxy/blob/main/LICENSE)) junto com o instalador. Ao redistribuir o app, mantenha o aviso de copyright do mitmproxy. Postman é marca registrada da Postman, Inc.; o HelperTTP é um projeto independente, apenas compatível com o formato de coleção.
