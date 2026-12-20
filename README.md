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
Faz requisições HTTP. A interface segue o estilo do Postman.

- **Coleções** na lateral, com **pastas e subpastas**. Dá para arrastar e soltar, renomear com duplo clique, duplicar, excluir e filtrar. A largura da lateral é ajustável arrastando a borda (de 290 a 640 px; duplo clique volta ao mínimo).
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
- **Botão de copiar** nos campos de várias linhas (aparece ao passar o mouse, como nos blocos de código do Notion).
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
| Rodar Mock/Watch/Block em desenvolvimento | `mitmdump.exe` em `resources/mitm/bin` (`npm run mitm:fetch`) **ou** mitmproxy instalado no PATH |

---

## Desenvolvimento

```bash
npm install
npm run mitm:fetch   # baixa o mitmdump para resources/mitm/bin (uma vez só)
npm run dev          # abre o app com hot reload
```

> Para Mock, Watch e Block funcionarem, abra o terminal **como administrador** antes do `npm run dev`.

### Scripts

| Comando | O que faz |
|---|---|
| `npm run dev` | Sobe o Vite + Electron em modo desenvolvimento |
| `npm run build` | Baixa o mitmdump (se faltar), compila e gera o instalador |
| `npm run mitm:fetch` | Baixa o mitmproxy standalone (veja as opções abaixo) |
| `npm run lint` | ESLint |

### Opções do `mitm:fetch`

```bash
npm run mitm:fetch                                   # versão padrão (pula se já existir)
npm run mitm:fetch -- --force                        # baixa de novo
npm run mitm:fetch -- --version 12.3.1               # outra versão
npm run mitm:fetch -- --from "C:\Program Files\mitmproxy\bin"   # copia de uma instalação local (inicia mais rápido)
npm run mitm:fetch -- --zip "C:\Downloads\mitmproxy-12.3.1-windows-x86_64.zip"  # usa um zip já baixado
```

Se o download automático falhar, baixe `mitmproxy-<versão>-windows-x86_64.zip` em <https://mitmproxy.org/downloads/> e use a opção `--zip`.

---

## Gerar o instalador

```bash
npm run build
```

Resultado em `release/<versão>/`:

| Arquivo | Uso |
|---|---|
| `HelperTTP-Windows-<versão>-Setup.exe` | Instalador. É o único arquivo que precisa ir para outros PCs |
| `win-unpacked/` | App já montado. Funciona copiando a pasta **inteira** e abrindo `HelperTTP.exe` |

Para gerar só o instalador a partir do `win-unpacked` (sem recompilar):

```bash
npx electron-builder --win nsis --prepackaged release/0.0.0/win-unpacked
```

A versão vem do campo `version` do `package.json`.

---

## Primeiro uso em um PC novo

1. Instale com o `Setup.exe`. Se o Windows mostrar o aviso do SmartScreen, clique em **Mais informações → Executar assim mesmo** (o instalador não é assinado).
2. Abra o HelperTTP e aceite o pedido de administrador.
3. Na primeira vez que Mock, Watch ou Block rodar, o app oferece instalar o **certificado do mitmproxy**. Clique em **Instalar** e depois em **Sim** na confirmação do Windows. Sem ele, os apps mostram erro de certificado em sites HTTPS.

> **Firefox** usa o próprio repositório de certificados. Para capturar HTTPS nele, importe `%USERPROFILE%\.mitmproxy\mitmproxy-ca-cert.cer` em *Configurações → Certificados*.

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

## Estrutura

```
├─ electron/
│  ├─ main.ts            processo principal: janela, IPC, mitmdump, cliente HTTP, certificado
│  └─ preload.ts         window.api exposto ao React
├─ src/
│  ├─ App.jsx            menu lateral e troca de telas
│  ├─ Controls/          componentes compartilhados (CopyField)
│  ├─ Helpers/           swal, uid, status do proxy
│  ├─ i18n/              idioma e tema (index.jsx) e traduções (strings.js)
│  └─ UserControls/
│     ├─ Request/        cliente REST (coleções, editor, resposta, import/export)
│     ├─ Mock/           regras de mock
│     ├─ Watch/          monitor de tráfego
│     ├─ Block/          firewall por aplicativo
│     └─ Settings/       idioma e tema
├─ resources/mitm/
│  ├─ Proxy.py           addon do Mock
│  ├─ Watch.py           addon do Watch
│  ├─ Block.py           addon do Block
│  └─ bin/               mitmdump.exe (baixado pelo mitm:fetch, fora do git)
├─ scripts/
│  └─ fetch-mitmproxy.mjs
├─ build/icon.ico        ícone do app e do instalador
├─ public/               logo e ícone da janela
└─ electron-builder.json5
```

**Dados do usuário**: `%APPDATA%\HelperTTP` (coleções, abas, idioma e tema no armazenamento do app; regras do Mock em `temp\mock-state.json`).

---

## Solução de problemas

| Problema | Solução |
|---|---|
| `mitmdump não encontrado` | Rode `npm run mitm:fetch` ou instale o mitmproxy e coloque-o no PATH |
| `npm run build` falha com `winCodeSign`, `symbolic link` ou `privilege` | Ative o **Modo de Desenvolvedor** do Windows (*Configurações → Sistema → Para desenvolvedores*) ou rode o terminal como administrador |
| Mock/Watch não capturam nada | Confirme que o app está como administrador e que o nome do aplicativo está certo (ex.: `chrome`, `curl.exe`) |
| Mock/Watch não capturam `localhost` | Limitação do modo local do mitmproxy no Windows. Teste com um endereço externo; para APIs locais use a aba **Request** |
| Erro de certificado em HTTPS | Instale o certificado (veja *Primeiro uso*). No Firefox, importe manualmente |
| O primeiro start do proxy demora | O `mitmdump.exe` standalone descompacta na primeira execução. Para iniciar mais rápido, use `mitm:fetch -- --from` com uma instalação local do mitmproxy |

---

## Tecnologias

Electron 30 · React 18 · Vite 5 · TypeScript · SweetAlert2 · mitmproxy · electron-builder

## Licenças de terceiros

O HelperTTP distribui o **mitmproxy** ([licença MIT](https://github.com/mitmproxy/mitmproxy/blob/main/LICENSE)) junto com o instalador. Ao redistribuir o app, mantenha o aviso de copyright do mitmproxy. Postman é marca registrada da Postman, Inc.; o HelperTTP é um projeto independente, apenas compatível com o formato de coleção.
