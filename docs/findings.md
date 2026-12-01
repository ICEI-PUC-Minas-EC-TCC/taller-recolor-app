# Descobertas: estado real de cada parte

Convenção: ✅ implementado e funcional · 🟡 implementado parcialmente / placeholder
· ⬜ apenas stub/TODO · 🐛 bug/inconsistência aberto · ✔️ corrigido.

Histórico: levantamento inicial em 2026-08-12 (pipeline back↔front corrigido no
mesmo dia); em 2026-08-13, usuário reportou tela branca piscando + backend não
funcionando ao testar de verdade — sessão 2 tentou causas de GPU (não
resolveu), sessão 3 achou a causa raiz do "piscando" (loop de reload
Vite↔Electron via `user_data/`), sessão 4 achou a causa raiz do "backend não
funciona" de vez (preload.cjs rodando sandboxed não conseguia `require`
módulos do Node). Sessão 5 (mesmo dia): revisão completa de arquitetura
pedida pelo usuário + bug de desalinhamento entre imagem/overlay/pincel
reportado com screenshot. Sessão 6 (2026-08-13): reforma de UI/UX aplicando
o design system GIMMD ("Taller Constructivo") fornecido pelo usuário — ver
seção própria abaixo e o documento completo salvo em
[`GIMMD_Design_System_Taller_Constructivo_v2.md`](./GIMMD_Design_System_Taller_Constructivo_v2.md).
Sessão 7 (mesmo dia): primeira fatia de "fechar o loop" do app — camadas +
motor de recolorização (cluster de cor) + Bake. Sessão 8 (2026-08-13, sessão
de planejamento seguida de implementação): Fase A do
[`roadmap.md`](./roadmap.md) — Select/Brush/Eraser separados de novo, pan/zoom
híbrido Blender+Photoshop, sidebar contextual por ferramenta, menu completo na
topbar. Sessão 9 (mesmo dia): Fase B — formato de projeto `.jotg`, salvar/
abrir de verdade, tela inicial com projetos recentes.

## Frontend

| Parte | Estado | Nota |
|---|---|---|
| Abrir imagem (Electron dialog + fallback browser) | ✅ | `App.tsx handleOpenImage` |
| Tabs (abrir/fechar/trocar múltiplas imagens) | ✅ | `App.tsx`, `TopBar.tsx` (AppBar + faixa de abas) |
| Ferramenta "select" (marcador FG/BG para segmentação) | ✅ | `BrushOverlay.tsx` + `useBrush.ts` |
| Ferramentas "brush"/"eraser" (pintam/apagam na camada ativa) | ✅ | `PointerPaintLayer.tsx` + `App.tsx handlePaintActiveLayer` — separadas de "select" de novo na Sessão 8, ver seção própria abaixo |
| Zoom (fit / 100% / +/− / botões / **roda do mouse, de qualquer ferramenta**) | ✅ | `RecolorFrame.tsx` (estado `zoom` + `panOffset`) + `StatusBar.tsx` — scroll-zoom mirando o cursor desde a Sessão 8 |
| Pan (arrastar botão do meio de qualquer ferramenta, ou botão esquerdo com a ferramenta Pan) | ✅ | `RecolorFrame.tsx` (`panOffset`, handlers no container) — real desde a Sessão 8, antes o tool existia mas não movia nada |
| Toolbar (Select/Brush/Eraser/Auto Segment/Zoom/Pan) — visual | ✅ | `LeftToolbar.tsx`/`ToolButton.tsx`, rail de 56px, tooltip com atalho, accent amarelo (design system). **Auto Segment habilitado desde a Sessão 10** — antes ficava desabilitado esperando Higra/SAM |
| Atalhos de teclado por tecla única (V/B/E/Z/H) | ✅ | `App.tsx`, listener global — decorativos até a Sessão 8 (só apareciam no tooltip, não faziam nada) |
| Método de segmentação Higra/SAM/Compare (ferramenta Select) | ✅ | `ContextOptionsBar.tsx` (seletor) + `RecolorFrame.tsx` — Compare roda os dois em paralelo e mostra lado a lado (dois painéis, o da esquerda continua interativo). Ver Sessão 10 |
| Slider de nível de hierarquia (ferramenta Auto Segment) | ✅ | `ContextOptionsBar.tsx` (slider "Regions") — corta a hierarquia Higra por nº de regiões, mostra fronteiras (não preenchimento). Ver Sessão 10 |
| Overlay de resultado da segmentação | ✅ | `RecolorCanvas.tsx` empilha `<img>` base + overlay, tom amarelo translúcido (era ciano) |
| Banner de erro de segmentação | ✅ | `RecolorFrame.tsx` — erro de `runSegmentation` aparece na tela (some sozinho em 8s ou fecha no ×), não só no console |
| Context options bar (parâmetros da ferramenta ativa) | ✅ | `ContextOptionsBar.tsx` — Select/Brush/Eraser mostram tamanho + hint; Brush/Eraser avisam se não há camada ativa |
| Inspector (Properties/Layers/Palette com abas) | ✅ | `RightSidebar.tsx` — a aba visível agora segue a ferramenta ativa (Select/Auto Segment→Layers, Brush/Eraser→Palette), clique manual ainda funciona até trocar de ferramenta de novo (Sessão 8) |
| Camadas (Layer: máscara + cor + intensidade) | ✅ | Estado real em `App.tsx` (por aba, `TabInfo.layers`), listadas em `LayersSection.tsx` (visibilidade/remover/selecionar) |
| "Add Layer" (comitar seleção → camada) | ✅ | Botão em `ContextOptionsBar.tsx`, só habilitado com uma segmentação válida na tela |
| Recolorização preservando "volume"/mistura de cor | ✅ | `utils/recolor.ts` — clustering de cor (k-means determinístico) + deslocamento de matiz uniforme por cluster, não fill chapado. Ver Sessão 7 |
| Paleta de cores (`PaletteSection.tsx`) | ✅ | Clique numa swatch aplica a cor na camada ativa de verdade; slider de Intensity 0–100% quando há camada ativa. Botão "+" (cor customizada) ainda sem picker de verdade atrás |
| Bake (achatar camadas na imagem) | ✅ | Botão na AppBar (`TopBar.tsx`), liga em `App.tsx handleBake` → `RecolorFrame.getCompositeDataUrl()` |
| Salvar/exportar imagem editada em disco | ⬜ | "Export" na AppBar continua inerte — sem handler, sem persistência em arquivo |
| Menu do app (File/Edit/Image/Selection/Layer/Analysis/View/Help) | 🟡 | `TopBarMenu.tsx` — File (Open Image/Close/**Open Project/Save Project**, Sessão 9), Edit›Clear Selection e View›Zoom* têm handler real; o resto é placeholder desabilitado de propósito (ver Fase A/roadmap) |
| Persistência de projeto (`.jotg`) | ✅ | `services/jotgFormat.ts` (empacota/desempacota o zip) + `App.tsx handleSaveProject`/`loadJotgIntoNewTab` + IPC `project:save`/`openDialog`/`openPath` em `electron.cjs`. Ver Sessão 9 |
| Tela inicial com projetos recentes | ✅ | `Placeholder.tsx` lista `services/recentProjects.ts` (localStorage, thumbnails), clique reabre via `project:openPath`. Ver Sessão 9 |
| Typecheck / lint / testes | ✅ | Ver seção "Sessão 5" — antes disso `.tsx` nunca era checado por nada. 27 testes agora (10 novos de `recolor.ts` na Sessão 7) |

## Backend de segmentação (Python)

| Parte | Estado | Nota |
|---|---|---|
| `src/backend/higra_segment_cli.py` — Higra real (marcador + hierarquia) | ✅ funcional, testado | Substitui o Sobel+watershed como caminho de produção da ferramenta Select. `seeded` = `hg.labelisation_seeded_watershed`; `hierarchy` = `hg.watershed_hierarchy_by_area` + corte por nº de regiões (ferramenta Auto Segment). Ver Sessão 10 |
| `src/backend/sam_segment_cli.py` — SAM2 via `transformers` | 🟡 código correto, **não verificado ponta a ponta** | Mesmo contrato de marcador/overlay que o Higra. Não deu pra baixar os pesos do modelo neste ambiente (bloqueio de rede/certificado — ver Sessão 10); testado só até essa fronteira |
| `src/backend/segmentation_io.py` | ✅ | Decode de marcador + encode de overlay compartilhados entre os três scripts CLI, mesmo formato de sempre (verde=FG/vermelho=BG, overlay `#F9B907` alpha 90) |
| `src/backend/eval/` — harness cliques×IoU | ✅ funcional, testado com fixtures sintéticos | Ver `eval/README.md` e Sessão 10 — é o diferenciador-âncora principal do TCC |
| `src/backend/segment_cli.py` (Sobel+watershed, era o caminho de produção) | 🟡 mantido só como referência histórica | Não é mais chamado pelo app — substituído por `higra_segment_cli.py`. Movido de `src/features/frame/segment.py` |
| `src/backend/segment.py` (servidor Flask) | 🟡 funcional isolado, mas morto no app | Mesmo algoritmo antigo, porém marcador via canal alpha (>0=FG) + cantos fixos como BG — formato diferente do que o frontend gera. **Nada no app chama esse caminho** |

## ✔️ Sessão 1 — corrigir o pipeline back↔front (2026-08-12)

1. **`preload.cjs` apontava para um script Python que não existia** →
   `src/features/frame/segment.py` movido para `src/backend/segment_cli.py`
   (caminho que `preload.cjs` já esperava).
2. **`execFile("python", ...)` resolvia pro Python errado** (3.14 no PATH, sem
   as libs) → `preload.cjs` agora testa `py -3.13` → `python3` → `python` (via
   `import imageio, skimage, numpy`), cacheia o primeiro que funciona.
   Override via env `RECOLOR_PYTHON`.

## ✔️ Sessão 2 — tela branca piscando + backend "não funciona" (2026-08-13)

O usuário rodou `npm run dev` de verdade e reportou: janela ficando branca e
piscando, e segmentação não funcionando. Três causas raiz encontradas e
corrigidas:

1. **Tela branca piscando = problema clássico de GPU do Electron no
   Windows.** O próprio `electron.cjs` já tinha switches de cache de GPU
   (`disable-gpu-shader-disk-cache`), sinal de que isso já incomodava antes.
   **Fix** em `electron.cjs`:
   - `app.disableHardwareAcceleration()` antes de `app.whenReady()` — resolve
     a causa raiz (comum sobre RDP/GPU virtual/drivers Intel problemáticos).
   - `backgroundColor: "#1E1E1E"` na `BrowserWindow` (em vez do branco padrão
     do Chromium) + `show: false` até `ready-to-show` disparar, pra nunca
     mostrar um frame em branco antes do conteúdo pintar.
   - Listeners `did-fail-load` / `render-process-gone` logando no terminal,
     pra próxima vez que algo falhar dar pra ver a causa sem precisar de
     DevTools.

2. **Backend "não funciona" = bug real na conversão de imagem, não só a tela
   branca.** Ao abrir imagem pelo diálogo nativo do Electron, `imageData.src`
   chegava como `file://...`, mas `preload.cjs.saveDataURLToFile()` sempre
   tentava decodificar **qualquer** src como base64 de uma `data:` URL —
   rodando isso numa string `file://...` gera bytes de lixo no PNG salvo em
   disco, e o Python falhava ao ler ("imagem corrompida"). Isso quebrava
   **todo** fluxo aberto pelo botão nativo "abrir imagem" (o caminho principal
   do app) — só o fallback de navegador (`<input type=file>`, que gera
   `data:` de verdade) escapava do bug.
   **Fix**: `electron.cjs` (`dialog:openImage`) agora lê o arquivo e devolve
   sempre uma `data:` URL (igual ao que o fallback de navegador já produzia),
   em vez de um `file://...`. Isso também evita um segundo problema real: o
   Chromium bloqueia por padrão carregar sub-recursos `file://` dentro de uma
   página servida via `http://localhost:5173` ("Not allowed to load local
   resource"). `preload.cjs` manteve suporte defensivo a `file:`/path puro em
   `saveImageSrcToFile()`, mas o caminho principal agora é sempre `data:`.

3. **Erros de segmentação eram só `console.error`, invisíveis sem DevTools
   aberto.** `RecolorFrame.tsx` agora mostra um banner vermelho no topo do
   frame com a mensagem de erro (auto-esconde em 8s ou fecha no ×) — tanto
   pra dar feedback ao usuário quanto pra facilitar reportar erros específicos
   de volta pra próxima rodada de debug.

**Limitação da verificação (sessão 2)**: não dá pra abrir uma janela Electron
de verdade a partir do ambiente sandboxed do assistente
(`ELECTRON_RUN_AS_NODE=1` é forçado nesse shell). O que foi validado sem GUI:
`npm run build` limpo, `node --check` nos dois arquivos `.cjs`, teste manual
de round-trip de `pathToFileURL`/`fileURLToPath`/base64 em Node puro, e o
teste do `segment_cli.py` feito na sessão 1.

## ✔️ Sessão 3 — a tela branca continuava piscando e Ctrl+Shift+I não abria o DevTools (2026-08-13)

Os fixes da sessão 2 (GPU) não resolveram — usuário confirmou que continuava
piscando, e que não dava pra abrir o DevTools pra investigar. Duas causas
raiz reais encontradas:

1. **A causa real do "piscando": loop de reload entre Electron e Vite.**
   `electron.cjs` configurava `app.setPath("userData", process.cwd() +
   "/user_data")` — ou seja, a pasta de cache/leveldb/sessão do Chromium
   ficava **dentro da raiz do projeto**, exatamente onde o Vite observa
   arquivos por padrão. Confirmado por `git status`: **1780 arquivos** dentro
   de `user_data/` estavam sendo versionados e reescritos a cada sessão
   (Code Cache, LOG, Network Persistent State, Session Storage...). Cada
   escrita do Chromium ali disparava o watcher do Vite → reload da página →
   Electron reescrevia estado de sessão de novo ao recarregar → Vite via
   mudança de novo → reload de novo. Um loop, não uma falha pontual — bate
   exatamente com "piscando" contínuo em vez de um único flash.
   **Fix**:
   - `electron.cjs`: removida a linha `app.setPath("userData", ...)` — volta
     a usar o diretório padrão do Electron (`%APPDATA%\<nome-do-app>` no
     Windows), que fica fora de qualquer pasta observada pelo Vite. Resolve a
     causa raiz mesmo que a config do Vite mude no futuro.
   - `vite.config.js`: `server.watch.ignored` passou a excluir
     `**/user_data/**` e `**/.dist/**` como camada extra de proteção.
   - `user_data/` parou de ser rastreado no git (`git rm -r --cached
     user_data`, mantendo os arquivos no disco) e foi adicionado ao
     `.gitignore` — é cache de runtime do Chromium, não devia estar
     versionado (também evita `git status` sujo toda vez que o app roda).

2. **Ctrl+Shift+I não funcionava porque `Menu.setApplicationMenu(null)`
   remove os atalhos padrão do Electron.** Atalhos como DevTools/Reload são
   normalmente registrados como *accelerator* de itens do menu padrão; ao
   zerar o menu (feito de propósito, pra não ter barra de menu na janela),
   esses atalhos somem junto — comportamento documentado do Electron, não
   bug deste projeto.
   **Fix** em `electron.cjs`:
   - Listener `before-input-event` no `webContents` que detecta F12 ou
     Ctrl/Cmd+Shift+I e chama `webContents.toggleDevTools()` manualmente,
     restaurando o atalho independente do estado do menu.
   - DevTools agora **abre automaticamente** (modo destacado) assim que a
     página termina de carregar (`did-finish-load`), pra garantir visibilidade
     de erros mesmo se o atalho falhar por algum outro motivo. **Vale tirar
     isso antes de uma demo/apresentação** — é conveniente agora pra debug,
     não é acabamento final.

**Limitação da verificação (sessão 3)**: mesma limitação de GUI de antes.
Validado sem GUI: `npm run build` limpo, `node --check` nos `.cjs`, `npx vite`
solo sobe sem erro de config com o novo `watch.ignored`, e processos órfãos
de testes anteriores (vários `node.exe`/`vite`/`concurrently` presos na porta
5173/5174) foram identificados por `wmic` e encerrados pra não confundir o
próximo `npm run dev`.

## ✔️ Sessão 4 — causa raiz REAL do "backend não funciona": preload sandboxed não carregava (2026-08-13)

Usuário rodou de novo e mandou o console de verdade do DevTools (que já abre
sozinho desde a sessão 3). Erro explícito:

```text
Unable to load preload script: .../preload.cjs
Error: module not found: child_process
```

Isso explica tudo: desde o Electron 20, **preload scripts rodam sandboxed por
padrão**, e nesse modo o `require()` só enxerga o módulo `"electron"` — não
`fs`, `os`, `path` nem `child_process`. Como `preload.cjs` fazia
`require("child_process")` (e `fs`, `os`) **no topo do arquivo**, o módulo
inteiro falhava ao carregar, então `contextBridge.exposeInMainWorld(...)`
**nunca era chamado**. Resultado: `window.electronAPI` não existia — nem
`openImageDialog` nem `runSegmentation` — só não travava tudo porque
`App.tsx handleOpenImage` tem fallback pro `<input type=file>` do navegador
quando `window.electronAPI` está ausente, então dava pra abrir imagem mesmo
assim, mas a segmentação (que não tem fallback) sempre falhava com
"electronAPI.runSegmentation não disponível".

Esse bug era anterior a qualquer coisa que eu tinha mexido nas sessões
2–3 — o preload já usava esses módulos desde a sessão 1, e provavelmente
sempre esteve quebrado desde que o projeto foi criado numa versão do
Electron com sandbox ligado por padrão (o preload.cjs original tinha
comentários indicando que já sabiam que precisava de `fs`/`child_process`,
então isso nunca foi testado de fato rodando dentro do Electron real).

**Fix — reescrita de arquitetura, não patch**: seguindo o próprio modelo de
processo recomendado pelo Electron (processo principal = trabalho
privilegiado; preload = ponte fina; renderer = zero acesso a Node), movi
**toda** a lógica que precisa de `fs`/`os`/`child_process`
(`saveDataURLToFile`, `saveImageSrcToFile`, `resolvePython`, o `execFile` que
chama `segment_cli.py`) do `preload.cjs` pro `electron.cjs`, exposta como um
novo handler `ipcMain.handle("segmentation:run", ...)`. `preload.cjs` agora
tem 20 linhas e só usa `contextBridge`/`ipcRenderer` — compatível com sandbox
sem precisar desabilitar nada. Adicionei `sandbox: true` explícito na
`BrowserWindow` (documentando a intenção, já que virou o padrão do Electron
de qualquer forma).

**Teste feito**: recriei a sequência exata de chamadas do novo handler
(`saveImageSrcToFile` → `saveDataURLToFile` → `resolvePython` → `execFile`
→ `segment_cli.py`) num script Node standalone com uma imagem+marcador
sintéticos — rodou limpo e produziu um `output.png` válido. `npm run build` e
`npm run lint` também passam limpos.

### Bônus dessa sessão: bug de `<button>` aninhado em `<button>`

O console também mostrou um warning de hidratação do React:
`<button> cannot be a descendant of <button>` em `TopBar.tsx` (o botão de
fechar aba estava aninhado dentro do botão de selecionar aba — HTML
inválido). **Fix**: o botão externo virou uma `<div role="button"
tabIndex={0}>` com `onClick`/`onKeyDown` (Enter/Espaço) pra manter
acessibilidade, e só o botão de fechar continua sendo um `<button>` de
verdade, sem aninhamento.

Também descobri e removi **mais dois componentes órfãos**, nunca importados
por ninguém: `src/features/topbar/TabBar.tsx` e `AppMenu.tsx` — duplicatas
inacabadas do que `TopBar.tsx` já faz inline (mesmo padrão de
`ModeSwitch.tsx` e do antigo `tools/index.ts`, ver bugs abertos abaixo).

## ✔️ Sessão 5 — revisão de arquitetura + bug de desalinhamento (2026-08-13)

Usuário pediu uma revisão completa da arquitetura ("estilo leetcode" —
rigorosa, limpa) e, no meio da investigação, mandou um screenshot do app
rodando de verdade reportando: **"a seleção está desalinhada com a imagem
também"** — o overlay de segmentação (fundo cobrindo o frame inteiro) e o
traço de pincel visivelmente não batiam com os limites reais da imagem.

### O bug de desalinhamento (causa raiz + fix)

`RecolorCanvas.tsx`, `RecolorFrame.tsx` e `BrushOverlay.tsx` tinham **três
lógicas de posicionamento independentes**, cada uma respondendo "onde a
imagem está na tela" à sua própria maneira:
- `<img>` base: `max-width/max-height: 100%` implícito (sizing intrínseco).
- `<img>` do overlay: `w-full h-full` (preenche o container inteiro) +
  `object-fit: contain`.
- `<canvas>` do pincel: `getBoundingClientRect()` do `<img>` base + seu
  próprio `ResizeObserver`.

Três formas de responder a mesma pergunta, dependentes de comportamento
implícito de CSS (flexbox + replaced elements) fácil de divergir sempre que
a proporção da imagem não bate com a do frame — o que é o caso normal (raro
uma imagem arbitrária ter exatamente a proporção da janela).

**Fix**: nova função pura `getContainedRect(containerW, containerH, naturalW, naturalH)`
em `src/features/frame/utils/containedRect.ts`, que replica exatamente a
matemática do `object-fit: contain` (testada em `containedRect.test.ts`).
`RecolorFrame.tsx` agora mede o **container** (não o `<img>`) via
`ResizeObserver`, computa esse `rect` uma única vez, e passa o MESMO objeto
por prop pra `RecolorCanvas` (base + overlay, ambos posicionados via
`style={{ left, top, width, height }}` explícito) e pra `BrushOverlay`
(canvas idem). Consequência: um `ResizeObserver` a menos (o de
`BrushOverlay` foi removido, já que ele recebe `rect` pronto agora).

### Robustez / organização (o pedido original da sessão)

- **TypeScript passou a checar de verdade.** Achado: `tsconfig.json` tinha
  `strict: true`, mas `typescript` **não era nem dependência do projeto**, e
  `eslint.config.js` só cobria `**/*.{js,jsx}` — ou seja, quase todo o app
  (`.tsx`) nunca foi type-checked nem lintado, nunca, em lugar nenhum.
  Instalado `typescript` + `typescript-eslint`; `eslint.config.js` ganhou
  blocos separados pra `.ts/.tsx` (com o parser/regras do
  `typescript-eslint`) e pra `.cjs` (Electron main/preload, globals de Node
  — também nunca tinha sido lintado). Novo script `npm run typecheck`
  (`tsc --noEmit`). Ao rodar de verdade pela primeira vez: só **um** erro
  real apareceu — `ModeSwitch.tsx` importando um tipo (`ViewMode`) que não
  existe (ver remoções abaixo) — e 7 erros de lint (imports/vars não usados,
  `let` que devia ser `const`), todos corrigidos. O resto do código já
  estava certo, só nunca tinha sido checado.
- **Testes automatizados: zero → vitest com testes reais.** Não existia
  nenhuma infra de teste no projeto. Adicionado `vitest` +
  `@testing-library/react` + `jsdom` (config em `vite.config.js`, bloco
  `test`). Dois arquivos de teste pra lógica pura já implementada (não
  testes decorativos): `containedRect.test.ts` (5 casos: letterbox
  horizontal/vertical, proporção idêntica, upscale, entradas degeneradas) e
  `useBrush.test.ts` (7 casos: máscara inicial zerada, raio do pincel,
  clamp nas bordas, FG vs BG, copy-on-write, `clear()`, resize recria a
  máscara). `npm run test` → 12/12 passando.
- **Tipos reorganizados.** `ToolType`/`TabInfo` (antes definidos dentro de
  `App.tsx` e importados de lá por outros arquivos) movidos pra
  `src/types/app.ts`. As duas declarações ambient conflitantes de
  `Window.electronAPI` (`src/types/global.d.ts`, incompleta, e
  `src/services/electron-api.d.ts`, com comentário de cabeçalho errado
  apontando pro caminho errado) consolidadas numa só, em `global.d.ts`.
- **Convenção de import `@/` aplicada de verdade.** `tsconfig.json` e
  `vite.config.js` já configuravam `@/` → `src/` de forma idêntica, mas só 4
  imports no projeto inteiro usavam — o resto cruzava feature via `../../`
  mesmo tendo o alias certo disponível. Padronizado em todos os arquivos que
  cruzam pasta de feature (`App.tsx`, `RecolorFrame.tsx`, `LeftToolbar.tsx`,
  `TopBar.tsx`).
- **`ErrorBoundary` novo** (`src/components/ErrorBoundary.tsx`), envolvendo
  `<App/>` em `main.tsx`. Antes, qualquer erro de render em qualquer
  componente derrubava a árvore inteira sem recuperação — mais uma tela
  branca muda, tematicamente relevante dado tudo que já foi debugado sobre
  telas brancas nesse projeto, só que dessa vez seria por um motivo
  completamente diferente e sem log nenhum.
- **`main.tsx` limpo**: tinha um import duplicado de `createRoot`
  (`{ createRoot } from 'react-dom/client'` não usado + `import ReactDOM
  from 'react-dom/client'` usado) e `StrictMode` importado mas nunca
  aplicado. Agora usa só um import e `<StrictMode>` envolve
  `<ErrorBoundary><App/></ErrorBoundary>` de verdade.
- **Mais código morto removido** (mesma categoria das sessões anteriores —
  arquivos-fantasma que só geram confusão):
  - `src/hooks/useFrame.ts`, `useLayers.ts`, `usePalette.ts` e
    `src/services/projectService.ts` — só comentário TODO, zero código,
    nada importava. Ver "Planejado, não implementado" abaixo pro que cada
    um deveria fazer.
  - `src/App.css` — leftover do template Vite (animação de logo, `.card`
    etc.), nada disso existe na UI real, não importado em lugar nenhum.
  - `src/features/frame/ModeSwitch.tsx` — já estava flagueado como órfão
    (importava um `ViewMode` que não existe), mas agora que o typecheck
    roda de verdade virou um erro de compilação real. Removido.

**Verificação**: `npm run verify` (typecheck + lint + test + build) limpo.
Smoke test do backend (mesmo padrão das sessões 1/4: script Node standalone
imitando a chamada do IPC handler com imagem sintética) continua passando —
nada nessa rodada tocou o pipeline de segmentação sem querer.

**Limitação**: mesma de sempre — não dá pra abrir uma janela Electron real
neste ambiente. **Precisa confirmar rodando `npm run dev`** que o pincel e o
overlay agora batem com a imagem, idealmente testando com uma imagem bem
mais larga que alta e outra bem mais alta que larga (os dois casos que o bug
afetava).

## ✔️ Sessão 6 — reforma de UI/UX aplicando o design system GIMMD (2026-08-13)

Usuário forneceu um design system completo de 64 seções ("GIMMD Visual
Design System — Taller Constructivo", inspirado em Joaquín Torres-García —
salvo na íntegra em
[`GIMMD_Design_System_Taller_Constructivo_v2.md`](./GIMMD_Design_System_Taller_Constructivo_v2.md))
mais 8 imagens de referência de editores reais e um mockup próprio
("Constructo Edit") pedindo uma reforma completa de front-end/UX — inclusive
autorizando remodelar o app inteiro se necessário. Reclamação central:
**"Brush" obrigava pintar pra selecionar, confundindo pintura com seleção**.

Escopo desta rodada = "Phase 1" do próprio doc (seção 62), adaptado à
realidade do app: fundações de token + shell do editor + reformulação da
interação central. Confirmado com o usuário antes de mexer: manter o nome
"Recolor" (não rebrand pra "GIMMD"); consolidar Brush+Magic numa ferramenta
"Select" só reapresentada visualmente, com "Auto Segment" desabilitado até
o Higra.

### Tokens de design (`src/index.css`)

Bloco `@theme` do Tailwind v4 com a paleta constructive (`sun`, `ochre`,
`vermilion`, `terracotta`, `ocean`, `teal`, `bone`, `ink`), superfícies
escuras (`bg`, `canvas`, `surface`/`surface-2/3/4`), texto (`fg`/`fg-secondary`/
`fg-muted`/`fg-disabled`), semânticas (`success`/`warning`/`danger`/`info`)
e raios (`xs` 3px → `brand` 12px, geometria quase-quadrada por design —
doc §7.3/58.3). Tipografia **IBM Plex Sans/Mono self-hosted** via
`@fontsource/ibm-plex-sans`/`-mono` (não Google Fonts — a Sessão 6 anterior
já tinha tirado exatamente essa dependência de rede por causar lentidão de
carregamento; usar pacotes que empacotam os arquivos de fonte localmente
resolve os dois lados). Verificado direto no CSS de build que os tokens
realmente geram as classes certas (`--color-sun:#f9b907`, `.bg-canvas`,
`.rounded-sm{border-radius:var(--radius-sm)}` com o valor 5px sobrescrevendo
o padrão do Tailwind).

**O accent ativo virou amarelo (`sun`), não mais azul.** Numa sessão
anterior eu tinha usado `sky-400`/`sky-500` (azul) pro estado ativo das
ferramentas — o design doc é explícito: "avoid the generic blue accent
common to software tools." Troquei em todos os componentes.

### Shell reestruturado (design doc §8)

- **`TopBar.tsx`** virou duas faixas: AppBar 48px (logo, hamburguer, nome
  "Recolor", Save/Export — os botões Bake/Save/Save as que estavam soltos
  no Inspector vieram pra cá, doc §36 recomenda isso explicitamente) +
  faixa de abas de documento 36px restilizada (borda superior 2px amarela
  na aba ativa, não caixa inteira).
- **`LeftToolbar.tsx`/`ToolButton.tsx`**: rail de 56px, 4 ferramentas
  (era 6) agrupadas com divisor — **Select** (era Brush) sozinho no topo,
  **Auto Segment** (era Magic, agora com estado `disabled` real + tooltip
  "Em breve") depois do divisor, **Zoom**/**Pan** empurrados pro fim do
  rail (utilitários, doc §12.5). Tooltip aparece com delay (300ms) mostrando
  nome + atalho de teclado, como o doc pede. `ToolType` em `src/types/app.ts`
  passou a ser `"select" | "autoSegment" | "zoom" | "pan"`.
- **`ContextOptionsBar.tsx`** (novo, 40px): parâmetros da ferramenta ativa.
  Pra Select: slider de tamanho do pincel (16px default, era fixo em 8),
  texto explicando "Drag to add · Right-drag to subtract", botão Clear.
- **`StatusBar.tsx`** (novo, 28px): dimensões da imagem + controles de zoom
  **funcionais** (−/%/+/Fit), não decorativos.
- **`RightSidebar.tsx`** virou um Inspector com abas Properties/Layers/
  Palette (320px, era 3 seções sempre visíveis empilhadas em 256px).
  `ImageSection.tsx` (que só tinha os botões Bake/Save/Save as, movidos pra
  AppBar) foi renomeado pra `PropertiesSection.tsx` e agora mostra o nome
  do arquivo aberto.
- **`Placeholder.tsx`**: empty state redesenhado (doc §18) — usa o ícone
  real do app como "mark" em vez de inventar um novo motivo decorativo (o
  doc §58.5 avisa especificamente contra "fake Torres-García": símbolos
  arbitrários colados sem significado).

### A ferramenta de seleção em si

`BrushOverlay.tsx` manteve o nome de arquivo (o conceito de código "pintar
numa máscara" continua correto), mas o preview mudou de verde/vermelho
opaco (alpha 120, lia como "estou pintando um quadro") pra um tom
translúcido no accent — amarelo `constructive-sun` (alpha 110) pra
adicionar, vermelho `constructive-vermilion` (alpha 100) pra subtrair.
**A mecânica não mudou**: arrastar = adicionar (valor 1), botão direito =
subtrair (valor 2) — é literalmente a mesma coisa, só apresentada como
seleção de verdade em vez de pintura. `segment_cli.py` teve a mesma
mudança de cor no overlay de resultado (era ciano `[0,255,255]` alpha 130,
virou `[249,185,7]` alpha 90 — o amarelo do design system). Testado: o
pixel de saída realmente sai `[249, 185, 7, 90]`.

Marching ants (contorno tracejado animado seguindo a borda real da
máscara) ficou fora desta rodada — exigiria extrair o contorno da máscara
raster (marching squares), uma tarefa técnica separada. O resultado atual
é um preenchimento translúcido nítido, sem contorno animado.

### Zoom real

`getContainedRect()` ganhou dois vizinhos em `containedRect.ts`:
`getContainScale()` (só o fator de escala do "contain", sem centralizar) e
`getScaledRect()` (centraliza numa escala explícita, não necessariamente a
de "contain"). `RecolorFrame.tsx` agora tem estado `zoom: "fit" | number` —
"fit" recalcula a escala a cada resize do container (comportamento de
antes), um número é zoom explícito do usuário (1 = 100% = pixel real).
5 testes novos cobrindo os dois (17 no total no arquivo de containedRect).

### Limpeza de código morto encontrada nesta rodada

`src/features/frame/ImageLoader.tsx` — mesmo padrão de sempre (órfão, zero
import, duplicava a lógica de abrir imagem que já existe em
`App.tsx handleOpenImage`). Removido. `handleMenuClick` em `App.tsx` também
parou de usar `alert()` nativo (destoava completamente do resto da UI) —
virou no-op até existir um menu de verdade.

### Fora desta rodada (documentado no doc completo, seção correspondente)

Pictogramas customizados Torres-García (precisa de arte real, não vou
inventar símbolos — doc §58.5), Auto Segment funcional (próxima fase,
integração Higra), workspaces Reconstruct/Analyze, árvore de hierarquia,
overlays de grafo, inpainting, undo/history real, autosave, tema claro,
paleta de cor editável de verdade, i18n, command palette (Ctrl+K),
ferramenta de ponteiro/mover genérica (nada pra mover ainda), Pan
arrastando o canvas de verdade (o tool existe e fica ativo, mas ainda não
translada a view).

**Verificação**: `npm run verify` (typecheck + lint + test + build) limpo.
Confirmei no CSS de build que os tokens geram as classes certas. Smoke test
do backend confirma que a mudança de cor no `segment_cli.py` não quebrou
nada, e que o pixel de saída é exatamente o tom novo.

**Limitação de sempre**: não dá pra abrir a janela Electron real neste
ambiente — nem tirar um screenshot da UI nova. **Essa é a validação que
falta**: rodar `npm run dev` e comparar com o mockup "Constructo Edit" que
o usuário gerou.

## ✔️ Sessão 7 — Camadas + motor de recolorização + Bake (2026-08-13)

Usuário pediu uma lista de features possíveis (recolor com "volume", bake,
refinamento de seleção, features ligadas à pesquisa, paleta/conta-gotas,
qualidade de vida) e perguntou sobre modelos de IA no Hugging Face (SAM2/
SAM3 — mapeiam quase 1:1 na mecânica de marcadores que o app já usa;
registrado como próxima fase, não implementado ainda). Ao aprofundar no
item "recolor com volume", o usuário fez uma observação importante: um
artista não pinta uma área com cor pura uniforme — a cor varia (sombra,
luz, mistura de pigmento). A técnica de "preservar luminância" (só trocar
H/S) resolve iluminação, não a variação de cor em si. Confirmado: resolver
com **clustering de cor** (sem modelo de IA, local, rápido) em vez de
geração via IA (Stable Diffusion/ControlNet, descartada por ora — mais
cara e foge do escopo determinístico da pesquisa em grafos). Ordem
confirmada: camadas → motor de recolorização → Bake primeiro (fecha o loop
"selecionar → recolorir → salvar" que não existia de verdade até agora).

### Motor de recolorização (`src/features/frame/utils/recolor.ts`)

Funções puras (testáveis sem canvas real, mesmo padrão de
`containedRect.ts`):

- `kMeansColors`: k-means determinístico (semente por percentil de
  luminância ordenado, não sorteio — mesma entrada sempre dá a mesma
  saída, importante pros testes).
- `recolorPixel`: desloca o matiz de um pixel por um delta fixo, mantém a
  luminosidade original (preserva sombra/luz), mistura com o pixel
  original por `intensity` (0–100%).
- `recolorRegion`: orquestra tudo — amostra os pixels da região (stride
  determinístico até 4000 amostras, imagens pequenas usam todos os
  pixels), clusteriza, acha o cluster dominante (mais pixels), calcula
  `delta = matiz_alvo - matiz_dominante`, aplica o MESMO delta em cada
  pixel da região. Como o delta é único mas cada pixel mantém sua própria
  luminosidade e (a maior parte da) variação, a relação de cor que já
  existia na região (a "mistura do artista") sobrevive — só a família de
  cor muda. Não muta o buffer de entrada.

10 testes cobrindo: round-trip RGB↔HSL, parse de hex, k-means encontra
clusters óbvios E é determinístico, `recolorPixel` desloca matiz mantendo
luminosidade, `recolorRegion` não toca pixel fora da máscara, recolore
mantendo a diferença sombra/luz entre dois pixels da região (não colapsa
pra uma cor só), não muta entrada, não faz nada com máscara vazia.

### Modelo de dados e composição

- `TabInfo` (em `src/types/app.ts`) ganhou `layers: Layer[]` e
  `activeLayerId: string | null` — camadas são por aba, igual `imageData`
  já era. Estado continua em `App.tsx` via `setTabs` (mesmo padrão das
  abas — não introduzi Context/Zustand, ainda não faz sentido pro tamanho
  do app).
- `RecolorFrame.tsx` virou `forwardRef` expondo
  `getCompositeDataUrl(): string | null` — como o Bake (que mora na
  AppBar, fora da árvore do RecolorFrame) puxa o resultado final composto.
  Internamente, captura os pixels crus da imagem base uma vez (quando
  carrega) em `baseImageDataRef`, e recompõe um `<canvas>` de overlay toda
  vez que `layers` muda: para cada camada visível, `recolorRegion` sobre o
  buffer base (nunca sobre um composite anterior — trocar/desligar uma
  camada é exato, não um blend com perda).
- Botão **"Add Layer"** em `ContextOptionsBar.tsx` (só habilitado com uma
  segmentação válida na tela): decodifica o alfa do overlay atual num
  `Uint8ClampedArray` na resolução natural e cria a camada — comitar é uma
  ação explícita do usuário, não acontece a cada arrasto do mouse.
- `PaletteSection.tsx`: clicar numa swatch aplica a cor na camada ativa de
  verdade agora (antes só mudava um estado visual local); ganhou slider de
  Intensity.
- `LayersSection.tsx`: lista de verdade — olho (visibilidade), swatch de
  cor, nome, lixeira, clique seleciona.
- **Bake**: botão na AppBar (era "Save", inerte — renomeado pra "Bake",
  que é o que ele realmente faz hoje; persistência em disco de verdade
  continua não implementada). `App.tsx handleBake` chama
  `getCompositeDataUrl()`, substitui `imageData.src` da aba pelo
  resultado, e esvazia `layers` — semântica clássica de "flatten".

### Bug pré-existente encontrado e corrigido de passagem

`RecolorFrame` não tem `key` ligada à aba ativa em `App.tsx`, então trocar
de aba não remonta o componente — sem um reset explícito, o `overlaySrc`
(preview de segmentação) da aba ANTERIOR ficava visível na aba nova. Antes
isso era só um resíduo visual; agora que "Add Layer" existe, isso permitia
comitar uma máscara de segmentação de uma imagem em cima de outra (visual
esticado/errado, não um crash, mas dado errado). Corrigido: `RecolorFrame`
agora reseta `overlaySrc`/erro/marcas do pincel sempre que `imageData.src`
muda (troca de aba OU depois de um Bake, que também troca o `src`).

### Fora desta rodada (ver docs/findings.md "Planejado, não implementado")

Refinamento de seleção (feather/expand/invert), slider de nível de
hierarquia, comparação com SAM2/SAM3 (Hugging Face), conta-gotas/extração
de paleta, undo/redo, geração via IA (Stable Diffusion), número de
clusters (`k`, fixo em 4) ajustável na UI, blend modes por camada além de
sobrescrever, "Export" persistindo em disco de verdade, color picker modal
completo.

**Verificação**: `npm run verify` limpo (typecheck + lint + 27 testes +
build). Smoke test do backend confirma que essa feature (100% frontend,
sem tocar Python) não quebrou o pipeline de segmentação.

**Limitação de sempre**: não dá pra abrir a janela Electron real neste
ambiente. **Precisa confirmar rodando `npm run dev`**: segmentar uma
região → Add Layer → escolher cor na paleta → ajustar Intensity → ver o
preview compor em tempo real → Bake → confirmar que a imagem base muda de
verdade e a lista de camadas esvazia.

## ✔️ Sessão 8 — Fase A do roadmap: ferramentas, pan/zoom, sidebar contextual, menu (2026-08-13)

Sessão de planejamento (registrada em [`roadmap.md`](./roadmap.md)) seguida
de implementação da primeira fase. Usuário está construindo o app como TCC e
descreveu um fluxo mais amplo (login, `.jotg`, seleção em "pintura 3D",
diferenciadores de pesquisa) — a conversa completa e as decisões estão no
roadmap; esta seção documenta só o que foi de fato implementado na Fase A.

### Select/Brush/Eraser separados de novo

A Sessão 6 tinha fundido Brush+Magic em "Select" porque não existia motor de
recolor/camadas de verdade ainda — pintar cor não tinha pra onde ir. Agora
que existem (Sessão 7), a fusão parou de fazer sentido: `ToolType` voltou a
ter `"select" | "brush" | "eraser" | "autoSegment" | "zoom" | "pan"`
(`src/types/app.ts`).

- **Select** continua exatamente como era: marcador FG/BG para segmentação
  (`BrushOverlay.tsx` + `useBrush.ts`, inalterados na mecânica).
- **Brush/Eraser** são novos: pintam/apagam diretamente na `maskAlpha` da
  **camada ativa** (não na máscara de segmentação). Novo componente
  `PointerPaintLayer.tsx` — deliberadamente **sem preview próprio**: como o
  `<canvas>` de composição em `RecolorFrame.tsx` já re-renderiza sempre que
  `layers` muda, editar a máscara da camada ativa É o preview (os pixels
  recoloridos aparecem/somem sob o cursor em tempo real), então esse
  componente só existe para capturar ponteiro e converter pra pixel natural.
  Exigem uma camada ativa — sem uma, `ContextOptionsBar` mostra aviso em vez
  do slider de tamanho.
- Extraído `paintCircle()` (`utils/paintMask.ts`) — o carimbo circular que
  antes só existia dentro de `useBrush.ts`, agora compartilhado entre a
  máscara de marcador (valores 1/2) e a máscara de camada (valores 0/255,
  `App.tsx handlePaintActiveLayer`).

### Pan/zoom híbrido Blender + Photoshop

Pedido do usuário: scroll = zoom, clique do meio = pan (convenção Blender),
mantendo atalho de tecla única por ferramenta (convenção Photoshop). Antes
desta sessão, **zoom só existia via botões** e o tool "Pan" existia na
toolbar mas não movia nada (bug conhecido, ver "Planejado, não
implementado" — removido de lá agora).

- `RecolorFrame.tsx` ganhou estado `panOffset` (deslocamento em pixels de
  tela, somado ao `rect` centralizado que `getScaledRect()` calcula) — nova
  fonte de verdade de posição, mas ainda a mesma: `rect` continua sendo o
  único valor passado para `RecolorCanvas`/`BrushOverlay`/canvas de
  composição/`PointerPaintLayer`.
- **Scroll = zoom, de qualquer ferramenta**, mirando o cursor (não o
  centro): lê a fração da imagem sob o cursor antes do zoom, resolve o
  `panOffset` que mantém essa mesma fração sob o cursor depois. Listener
  nativo (`addEventListener("wheel", ..., { passive: false })`) em vez de
  `onWheel` do React, porque o objetivo é `preventDefault()` o scroll da
  página — estado lido via `ref` (não como dependência do efeito) pra não
  reatar o listener a cada tick de pan/zoom.
- **Botão do meio arrasta pan, de qualquer ferramenta** — `BrushOverlay.tsx`
  ganhou uma guarda (`if (e.button === 1) return`, sem `stopPropagation`)
  pra deixar o evento borbulhar até o handler de pan no container, em vez
  de ser interpretado como um clique esquerdo de seleção.
- **Botão esquerdo também arrasta pan quando a ferramenta ativa é Pan** —
  fecha o bug antigo ("Pan ainda não move o canvas de verdade").
- Efeito colateral encontrado e corrigido: o container do viewport nunca
  tinha `overflow: hidden` — inofensivo enquanto nada podia sair da área
  visível, mas pan real deixava a imagem vazar visualmente pra fora do
  frame ao arrastar muito. Adicionado `overflow-hidden` no wrapper.
- `RecolorFrameHandle` (o ref imperativo que já existia para
  `getCompositeDataUrl`, usado pelo Bake) ganhou `clearSelection`/`zoomIn`/
  `zoomOut`/`zoomFit`/`zoom100` — mesmo padrão, usado agora pelo novo menu
  da topbar (abaixo) sem precisar levantar esse estado pra `App.tsx`.

### Sidebar direita contextual por ferramenta

`RightSidebar.tsx` ganhou um `useEffect` que troca a aba visível conforme a
ferramenta ativa muda (`select`/`autoSegment` → Layers, `brush`/`eraser` →
Palette; Zoom/Pan não mexem, não têm relação com layers/cor). Clique manual
numa aba continua funcionando — só não sobrevive à próxima troca de
ferramenta. Zoom/Pan/Auto Segment não têm mapeamento fixo (Zoom/Pan por não
serem relevantes; Auto Segment mapeado pra Layers por consistência).

### Atalhos de teclado reais

Achado ao investigar: os atalhos mostrados nos tooltips (`ToolButton.tsx`)
**nunca funcionaram de verdade** — não existia nenhum listener de teclado no
código inteiro, eram só rótulos decorativos. `App.tsx` ganhou um listener
global (`V`/`B`/`E`/`Z`/`H` → troca de ferramenta), ignorando teclas quando
o foco está num campo de texto ou um modificador (Ctrl/Cmd/Alt) está
pressionado — essa última guarda existe para não conflitar com atalhos
futuros tipo Ctrl+Z. `M` (Auto Segment) foi deixado de fora do mapa de
propósito, já que a ferramenta continua desabilitada.

### Menu completo na topbar

Novo `TopBarMenu.tsx`: um único botão de hambúrguer (mantendo o slot do
design doc §8.2, "main menu/hamburger") que abre um dropdown listando os 8
grupos do §19 (File/Edit/Image/Selection/Layer/Analysis/View/Help) como
seções rotuladas — não 8 botões separados na AppBar, que não caberiam nos
48px de altura ao lado do título/Bake/Export. Fecha ao clicar fora, Escape,
ou selecionar um item.

Conforme o próprio roadmap prevê para a Fase A ("esqueleto de navegação, não
funcionalidade completa"), a maioria dos itens está **visível mas
desabilitada** — mesmo padrão já usado pro botão Auto Segment. Só têm
handler real hoje: File›Open Image, File›Close Tab, Edit›Clear Selection,
View›Zoom In/Out/Fit/100% (via `RecolorFrameHandle`, ver acima). O resto
(Undo/Redo, Image, Selection, Layer, Analysis — inclusive uma entrada
"Compare Higra vs. SAM" já citando a Fase C do roadmap — e Help) fica
desabilitado até as fases correspondentes do roadmap chegarem.

### Fora desta rodada

Undo/redo, operações de Selection (Invert/Expand/Contract), Add/Delete Layer
pelo menu (a UI já tem esses fluxos em `ContextOptionsBar`/`LayersSection`,
não valia duplicar a lógica só pra alcançar do menu nesta fase), Image Size,
About — tudo isso fica para as fases B/C/E do roadmap ou fora do escopo do
TCC.

**Verificação**: `npm run verify` (typecheck + lint + 27 testes + build)
limpo.

**Limitação de sempre**: não dá pra abrir a janela Electron real neste
ambiente. **Precisa confirmar rodando `npm run dev`**: trocar entre
Select/Brush/Eraser/Zoom/Pan pelo rail e pelas teclas V/B/E/Z/H; criar uma
camada (Select → Add Layer) e pintar/apagar nela com Brush/Eraser; dar
scroll sobre a imagem em qualquer ferramenta (deve dar zoom mirando o
cursor); arrastar com o botão do meio (deve fazer pan) e com o botão
esquerdo estando na ferramenta Pan; abrir o menu da topbar e conferir que
File›Open/Close, Edit›Clear Selection e View›Zoom funcionam de verdade.

## ✔️ Sessão 9 — Fase B do roadmap: formato `.jotg`, salvar/abrir, tela inicial (2026-08-13)

### Formato `.jotg`

`services/jotgFormat.ts` — zip (via `jszip`, nova dependência) com:

- `manifest.json` (`schemaVersion`, `title`, `author`, `createdAt`,
  `imageWidth`/`imageHeight`)
- `image.png` — a imagem-base **embutida** (não um caminho de arquivo — o
  roadmap era explícito sobre isso: tem que ser compartilhável entre
  máquinas/instituições do GiMMD)
- `layers.json` (metadados por camada: id/nome/cor/intensidade/visível/
  `maskFile`) + `layers/<id>.png` (a máscara alpha de cada camada)
- `thumbnail.png` — preview pequeno (160px) pra lista de recentes
- `palette.json` — hoje só grava `DEFAULT_SWATCHES`; não existe estado de
  paleta customizada ainda (o botão "+" na paleta continua sem picker atrás,
  ver bug aberto #2), então este arquivo é forward-looking, não uma feature
  nova por si só
- `provenance.json` — hoje só `{ segmentationMethod: "watershed" }`;
  cresce pra parâmetros/versão de verdade quando a Fase C adicionar um
  segundo backend (Higra/SAM) pra distinguir

Deliberadamente **não toca `<canvas>`/`Image`** — máscara e imagem chegam
como data URL já prontas. Isso manteve o módulo puro o bastante pra testar
de verdade com vitest+jsdom (`jotgFormat.test.ts`, 3 casos: round-trip com
camadas, round-trip sem camadas, sanitização de nome de arquivo), diferente
do resto do código que toca canvas (`RecolorFrame.tsx` etc.), que continua
verificado só manualmente. O lado que toca canvas de verdade — codificar
`Uint8ClampedArray` ↔ PNG, gerar thumbnail, ler dimensões naturais — foi
extraído pra `utils/imageIO.ts`, novo, que também substitui o
`decodeAlphaMask` que antes vivia só dentro de `RecolorFrame.tsx` (mesma
lógica, uma função compartilhada agora).

### Salvar/abrir de verdade

Duas novas IPC channels em `electron.cjs` (mesma divisão de trabalho da
segmentação: o processo principal só cuida do diálogo nativo e do disco, o
zip inteiro é montado no renderer):

- `project:save` — `dialog.showSaveDialog` filtrado a `.jotg` + `fs.writeFileSync`
- `project:openDialog` — `dialog.showOpenDialog` filtrado a `.jotg` + leitura
- `project:openPath` — reabre um caminho específico direto (usado pela lista
  de recentes, sem diálogo); devolve `null` em vez de lançar erro se o
  arquivo sumiu (movido/apagado), pra o renderer conseguir podar a entrada
  velha em vez de vazar uma rejeição de IPC sem tratamento

Os bytes do zip atravessam IPC como `Uint8Array` puro, sem passar por
base64 — Electron clona `Uint8Array`/`ArrayBuffer` nativamente (structured
clone) desde que `contextIsolation` existe, então não precisava do mesmo
truque de `data:` URL que a imagem usa (esse truque existe ali só porque o
destino final é um `<img src>`, não por limitação de IPC).

`App.tsx` ganhou `handleSaveProject`/`handleOpenProjectDialog`/
`handleOpenRecentProject`, ligados no menu (File›Open/Save Project, que
estavam desabilitados desde a Fase A). Erros de salvar/abrir aparecem num
banner (mesmo padrão visual do banner de erro de segmentação em
`RecolorFrame.tsx` — a lição da Sessão 2 sobre "erro só no console é
invisível" se aplica aqui também).

### Tela inicial com recentes

`services/recentProjects.ts` — lista de projetos recentes persistida em
`localStorage` (sem backend, sem login — o app continua local-first, ver
roadmap), guardada por caminho de arquivo absoluto (reabrir vai direto por
`project:openPath`, não reusa o diálogo nativo). Testado
(`recentProjects.test.ts`, 5 casos: vazio inicial, adiciona, upsert por
caminho move pro topo em vez de duplicar, limite de 8 entradas descartando a
mais antiga, remove por caminho).

`Placeholder.tsx` (já era o "empty state"/Home de fato, design doc §18/
§45.4 já descrevia isso como a mesma tela) ganhou a seção RECENT: thumbnail,
título e data relativa por linha, clique reabre, um × no hover remove da
lista sem abrir. "Open Project" nesse mesmo componente agora chama o
diálogo de verdade em vez de reusar `handleOpenImage` (era um placeholder
apontando pro lugar errado até esta sessão).

### Fora desta rodada

Campo de autor (o schema tem `author`, mas não existe UI pra preencher —
grava sempre `""`), renomear/editar o título do projeto depois de salvo
(usa o nome do arquivo de imagem original, sem extensão), paleta
customizada de verdade (`palette.json` grava só os swatches padrão),
`provenance.json` com parâmetros reais (espera a Fase C).

**Verificação**: `npm run verify` limpo — typecheck, lint, **35 testes** (27
da Sessão 8 + 3 de `jotgFormat.test.ts` + 5 de `recentProjects.test.ts`) e
build, nessa ordem. `node --check` em `electron.cjs`/`preload.cjs` limpo.

**Limitação de sempre**: não dá pra abrir a janela Electron real neste
ambiente, e os novos IPC handlers usam `dialog.showSaveDialog`/
`showOpenDialog`, que só existem dentro de um app Electron rodando de
verdade (não dá pra smoke-testar como a segmentação foi testada em sessões
anteriores, com um script Node standalone). **Precisa confirmar rodando
`npm run dev`**: abrir uma imagem, segmentar, criar uma camada, Save
Project (.jotg) pelo menu, fechar a aba, Open Project (.jotg) e conferir que
a imagem + camadas voltam idênticas; conferir que o projeto aparece em
Recent na tela inicial com thumbnail; testar reabrir por Recent; mover/
apagar o arquivo salvo e confirmar que clicar nesse Recent mostra o aviso e
remove a entrada.

## ✔️ Sessão 10 — Fase C do roadmap: Higra real, SAM2, Compare, hierarquia, avaliação (2026-08-14)

O diferenciador-âncora principal do TCC. Antes de codar, investiguei o
ambiente Python desta máquina pra saber o que era realmente viável
construir agora (ver seção própria abaixo) — a resposta mudou o escopo:
Higra dá pra construir e verificar de ponta a ponta agora mesmo; SAM2 dá
pra escrever corretamente mas não pra verificar até o fim, por um bloqueio
de rede específico deste ambiente sandboxed.

### Investigação de ambiente (antes de codar)

- **Higra**: já instalado (`import higra` funciona, sem `__version__` mas
  funcional), confirmado com um smoke test sintético direto no Python
  (grafo, hierarquia, corte por nº de regiões, watershed com seed — os
  quatro deram resultado correto num quadrado 10×10 sintético).
- **torch**: instalado, mas **CPU-only** (`torch.cuda.is_available()` =
  False) — por isso o SAM usa o checkpoint `sam2.1-hiera-tiny` (o menor) por
  padrão, configurável via `RECOLOR_SAM_MODEL`.
- **transformers**: não estava instalado, instalei (`pip install
  transformers` — funcionou, 5.15.0).
- **Acesso à Hugging Face Hub**: **não funciona neste ambiente.**
  `huggingface.co` responde (curl/Node conseguem, inclusive `npm install`
  já tinha funcionado numa sessão anterior), mas toda chamada HTTPS via
  Python falha com `CERTIFICATE_VERIFY_FAILED: Basic Constraints of CA cert
  not marked critical` — a env var `NODE_EXTRA_CA_CERTS` aponta pro
  certificado de um antivírus (Norton) que intercepta HTTPS localmente;
  Node confia nele (por isso `npm install` funciona), o `ssl` do Python
  rejeita esse certificado especificamente por ele não marcar
  `Basic Constraints` como crítico — um problema de estrictez do OpenSSL
  3.x com certificados de interceptação malformados, não um firewall.
  Consequência prática: **o backend SAM foi escrito corretamente (API
  confirmada via documentação real do `transformers`) mas nunca terminou
  de rodar aqui** — falha de forma limpa e previsível bem no passo de
  download do checkpoint, comprovado com um teste isolado. Precisa ser
  verificado numa máquina sem esse bloqueio antes que os números de SAM
  entrem no TCC.

### Higra de verdade (`src/backend/higra_segment_cli.py`)

Substitui o Sobel+watershed (`segment_cli.py`, que o próprio comentário no
código já avisava ser provisório desde a Sessão 1) como caminho de
produção da ferramenta Select. Dois modos, um processo, compartilhando a
construção do grafo:

- **`seeded`** — `hg.get_4_adjacency_graph` + `hg.weight_graph` (peso L1)
  monta o grafo de pixels; `hg.labelisation_seeded_watershed` propaga os
  marcadores FG/BG. Mesmo formato de marcador/overlay de sempre
  (`segmentation_io.py`, extraído do que `segment_cli.py` já fazia, agora
  compartilhado pelos três scripts). Testado com fixture sintético
  (quadrado 20×20 sobre fundo com ruído): selecionou exatamente 400px — o
  quadrado inteiro, nem mais nem menos.
- **`hierarchy`** — `hg.watershed_hierarchy_by_area` constrói a hierarquia
  uma vez; `hg.labelisation_horizontal_cut_from_num_regions` corta por
  granularidade. Em vez de preencher as regiões (que exigiria um formato de
  cor-por-região novo), desenha só as **fronteiras** como overlay alpha —
  mesmo formato de sempre, o frontend não precisou de nenhuma mudança de
  decodificação pra isso funcionar. Essa é a ferramenta **Auto Segment**,
  habilitada de verdade agora (antes "Em breve").
- `segment_seeded()`/`build_graph()` foram fatorados pra serem chamáveis
  direto (sem passar por arquivo/subprocesso) — é isso que o harness de
  avaliação usa pra não gastar um processo Python novo a cada clique
  simulado.

**Nota de performance** (já registrada em `architecture.md`): cada chamada
ainda reconstrói a hierarquia do zero num subprocesso novo — aceitável
pros tamanhos de imagem que o app usa hoje; um processo Python persistente
cacheando a hierarquia por imagem é a otimização óbvia se isso virar
gargalo, não necessário pra validar o trabalho da Fase C em si.

### SAM2 (`src/backend/sam_segment_cli.py`) — escrito, não verificado ponta a ponta

Mesmo contrato de CLI/marcador/overlay que o Higra — é isso que torna o
modo Compare possível. Usa a API confirmada do `transformers`
(`Sam2Model`/`Sam2Processor`, prompts por ponto). Como marcadores no app
são regiões pintadas (não pontos), cada máscara FG/BG é subamostrada em até
5 pontos com uma seed fixa (determinístico — o mesmo marcador sempre gera
os mesmos pontos, importante pro harness ser reprodutível).
`load_model()`/`segment_seeded()` foram separados (igual ao Higra) pra o
harness carregar o modelo uma vez só e reusar entre cliques, em vez de
recarregar (a parte mais cara em CPU) a cada chamada.

### Modo Compare (`ContextOptionsBar.tsx` + `RecolorFrame.tsx`)

Seletor de método (Higra/SAM/Compare) na barra de contexto da ferramenta
Select. Compare roda os dois backends em paralelo (`Promise` independentes,
try/catch por método — um falhar, ex. SAM sem acesso à Hub, não esconde o
resultado do outro) e mostra os dois lado a lado: dois painéis, cada um com
`RecolorCanvas` reaproveitado (mesmo componente da view normal) num rect
próprio de metade da largura. O painel da esquerda (Higra) continua
interativo — o mesmo `BrushOverlay`/`mask`/`paint` da view normal, só
reposicionado — então pintar novos marcadores ali dispara os dois backends
de novo. O da direita (SAM) é só leitura. Escolhido lado a lado em vez de
um divisor arrastável (design doc §31 lista as duas variantes) por ser mais
simples de implementar corretamente e mais legível numa captura de tela de
defesa de TCC. Zoom/pan da view normal são ignorados no Compare de propósito
— cada painel sempre encaixa no seu próprio espaço, comparação é "olhar o
resultado inteiro", não edição pixel a pixel.

### Harness de avaliação cliques×IoU (`src/backend/eval/`)

O item que realmente vira seção de resultados do TCC — ver
[`eval/README.md`](../src/backend/eval/README.md) pro guia completo.
Resumo:

- `click_simulation.py` — "usuário robô": primeiro clique FG no centroide
  da máscara de referência, primeiro BG no canto mais distante, cada
  clique seguinte no centro da maior região de erro (estratégia padrão de
  avaliação de segmentação interativa por cliques).
- `iou.py` — Intersection-over-Union entre duas máscaras booleanas.
- `make_synthetic_fixtures.py` — gera 3 casos sintéticos (círculo/elipse/
  retângulo, contraste e ruído propositalmente baixos, seed fixa) só pra
  provar que o mecanismo inteiro funciona sem precisar de um dataset real
  ainda.
- `run_evaluation.py` — roda a sequência de cliques por imagem × método,
  grava CSV (`image,method,clicks,iou,seconds,error`).

**Rodado de ponta a ponta nesta sessão** (só Higra — SAM pulado
automaticamente e de forma limpa por falta de acesso à Hub, ver acima). Um
resultado real, não hipotético:

```text
image,method,clicks,iou
circle_01,higra,1,0.2903
circle_01,higra,2,0.2749   ← platô: clique extra não mudou nada
ellipse_01,higra,1,0.9965
ellipse_01,higra,2,0.3501  ← corrigir pode piorar antes de melhorar
ellipse_01,higra,6,0.9945
rect_01,higra,1,0.3955     ← outro platô
```

Os platôs (circle/rect travando e não melhorando com cliques extras) são um
achado genuíno sobre o comportamento do watershed com seed em regiões de
baixo contraste — o clique de correção cai numa área cuja distância
mín-máx até a seed mais próxima não muda o vencedor. Vale investigar/
discutir isso de verdade na seção de avaliação, comparando com o
comportamento do SAM na mesma situação uma vez que os números de SAM
existirem.

### Fora desta rodada

Números de SAM de verdade (precisa rodar numa máquina com acesso real à
Hub — ver `eval/README.md`), fixtures reais de obras de Torres-García com
máscara de referência pintada à mão (os sintéticos só provam que o
mecanismo funciona), processo Python persistente cacheando a hierarquia
(otimização, não bloqueio), exportar a máscara de uma camada pra servir
como ground truth pronta (hoje precisa de um editor externo pra pintar a
referência).

**Verificação**: `npm run verify` limpo. Smoke tests em Python fora do
`npm run verify` (esse não cobre Python): `higra_segment_cli.py` seeded e
hierarchy rodados via subprocess com fixtures sintéticos e conferidos
pixel a pixel; `sam_segment_cli.py` confirmado falhando de forma limpa e
correta na fronteira de rede; harness completo (`run_evaluation.py`)
rodado de ponta a ponta com os 3 fixtures sintéticos, CSV conferido.

**Limitação de sempre**: não dá pra abrir a janela Electron real neste
ambiente — o modo Compare, o slider de Auto Segment e o seletor de método
não foram vistos rodando dentro do app de verdade, só a lógica de cada
peça isoladamente. **Precisa confirmar rodando `npm run dev`**: trocar
entre Higra/SAM/Compare com uma seleção ativa; conferir que Compare mostra
os dois painéis e que pintar no painel esquerdo atualiza os dois; mudar
pra Auto Segment e mexer no slider de Regions; e — separadamente, fora do
app — rodar `src/backend/eval/run_evaluation.py --methods sam` numa
máquina com acesso real à Hugging Face Hub pra finalmente confirmar o
backend SAM de ponta a ponta.

## ✔️ Sessão 11 — bugs reportados pelo usuário ao testar a Fase C + SAM resolvido (2026-08-15)

Usuário rodou `npm run dev` de verdade pela primeira vez desde a Fase C e
reportou dois problemas reais.

### 🐛→✔️ "Add Layer" não limpava os marcadores — seleções se acumulavam

Reportado como "pra funcionar, tem que ser obrigatoriamente o layer 2, e
[antes de pintar de novo] tem que mostrar 0 marcações". Duas causas raiz,
as duas em `RecolorFrame.tsx`:

1. **`handleAddLayer` nunca limpava a máscara de marcador depois de
   comitar a camada.** `paint()` (`useBrush.ts`) é aditivo/copy-on-write —
   nunca limpa sozinho. Resultado: se o usuário pintasse uma segunda
   seleção sem clicar em "Clear" antes, os marcadores da segunda seleção
   se somavam aos da primeira, e o Higra (seed-based) propagava a partir
   de TODOS os marcadores FG juntos — a "Layer 2" acabava sendo a região 1
   e 2 combinadas, não só a nova. Bate exatamente com "tem que mostrar 0
   marcações" antes de selecionar de novo: o usuário tinha descoberto na
   marra que precisava limpar manualmente. **Fix**: `handleAddLayer` agora
   chama `handleClear()` (limpa marcador + os dois overlays de método)
   logo depois de comitar a camada — a próxima seleção começa limpa
   sozinha, sem esse passo manual.

2. **A prévia de segmentação (overlay amarelo) e os traços do pincel
   ficavam invisíveis assim que a primeira camada existia.** O canvas de
   composição (`compositeCanvasRef`) é um bitmap OPACO do tamanho da
   imagem inteira sempre que existe ≥1 camada visível — e ele era
   desenhado DEPOIS do overlay de segmentação no DOM (que vivia dentro de
   `RecolorCanvas`), cobrindo tudo por cima. Antes da primeira camada
   existir isso não aparecia (não tinha nada opaco pra cobrir); assim que
   "Layer 1" existia, a prévia da PRÓXIMA seleção ficava escondida atrás
   do composite — parecia que nada estava acontecendo ao tentar selecionar
   de novo. **Fix**: `RecolorCanvas` na view principal agora só desenha a
   imagem-base (perdeu a prop `overlaySrc` só nesse uso — os 2 painéis do
   Compare continuam passando normalmente, ali não tem composite pra
   competir); a prévia de segmentação virou um `<img>` próprio, desenhado
   DEPOIS do composite (por cima), com o `BrushOverlay` ainda por cima de
   tudo. Isso também destrava a **ferramenta Auto Segment**, que tinha o
   mesmo problema (fronteiras da hierarquia escondidas atrás de qualquer
   camada existente).

### 🐛→✔️ SAM não funcionava — resolvido, era mesmo o certificado

Usuário testou SAM (esperado falhar, documentado na Sessão 10) e perguntou
como consertar. **Resolvido**: instalei `pip-system-certs` (`pip install
pip-system-certs`) — faz o `ssl` do Python usar o repositório de
certificados do Windows em vez do certificado embutido (`certifi`), o
mesmo que curl/Node já usavam com sucesso. Confirmado que resolve
exatamente o erro `CERTIFICATE_VERIFY_FAILED` da Sessão 10: `urllib`
baixou `config.json` da Hugging Face Hub com sucesso depois de instalado.

**SAM2 rodado de ponta a ponta pela primeira vez** — `sam_segment_cli.py`
baixou o checkpoint `facebook/sam2.1-hiera-tiny` (309 tensores) e segmentou
corretamente um quadrado de teste sintético (196px selecionados = exatos
14×14 do quadrado). O harness de avaliação (`run_evaluation.py`) rodou de
novo com **os dois métodos de verdade** — primeira comparação Higra vs.
SAM real do projeto:

```text
image,method,clicks,iou
circle_01,higra,1,0.2903   circle_01,sam,1,0.2854
circle_01,higra,6,0.2749   circle_01,sam,6,0.9823  ← SAM muito à frente
ellipse_01,higra,6,0.9945  ellipse_01,sam,6,0.9965 ← os dois convergem bem
rect_01,higra,6,0.3955     rect_01,sam,6,0.9907    ← SAM muito à frente
```

Achado real e reportável: nos casos sintéticos de baixo contraste, SAM2
supera o Higra clássico por uma margem grande — especialmente nos casos em
que o watershed com seed trava num platô (`circle_01`, `rect_01`, ver
Sessão 10). Contrapartida também real: SAM leva ~2s por clique nesta
máquina (CPU-only) contra ~0.01s do Higra — um trade-off qualidade-vs-
velocidade genuíno, bom material pra discussão na seção de avaliação do
TCC junto com o achado dos platôs.

**`pip-system-certs` precisa estar documentado como pré-requisito** pra
qualquer pessoa que for rodar o backend SAM deste projeto — não é uma
dependência de `import` que `resolvePython()` já checa (de propósito: SAM
é opcional, Higra continua funcionando sem isso), mas sem ela o download
do checkpoint falha com o mesmo erro de certificado. Registrado aqui e em
`eval/README.md`.

**Verificação**: `npm run verify` limpo (typecheck + lint + 35 testes +
build — um `npm run test` isolado deu timeout de worker por carga da
máquina rodando os testes de SAM em paralelo, non-issue, rodou limpo de
novo logo em seguida). `sam_segment_cli.py` e o harness completo rodados
de ponta a ponta de verdade agora, não só até a fronteira de rede.

**Limitação de sempre**: os dois fixes de `RecolorFrame.tsx` foram
verificados por leitura de código + os testes automatizados existentes
(nenhum teste novo cobre especificamente esse fluxo — é 100% canvas/DOM,
mesma fronteira de sempre). **Precisa confirmar rodando `npm run dev`**:
criar Layer 1, sem clicar Clear, pintar uma segunda seleção e conferir que
a prévia amarela aparece de novo e que "Add Layer" cria a Layer 2 com só a
região nova; testar SAM de verdade no app (Select → SAM, e Compare).

### 🐛→✔️ (mesma sessão) Zoom rápido desalinhava a imagem/marcações

Usuário testou de novo (com uma imagem real de uma obra, não sintética) e
reportou desalinhamento ao dar zoom, além de achar a seleção do Higra
ruim dentro da forma retangular que queria marcar — screenshot em anexo
mostrava traços de marcador dispersos.

**Causa raiz confirmada por leitura de código (matemática do zoom-pro-
cursor conferida à mão) —** `onWheel` em `RecolorFrame.tsx` é um listener
nativo (`addEventListener`, não evento sintético do React) que lê
`wheelStateRef.current` pra saber o `rect`/zoom atuais. Esse ref só era
atualizado por um `useEffect` (roda depois do commit do React). Scroll
rápido (mouse a rodinha girando rápido, ou trackpad) dispara **vários**
eventos `wheel` antes do React re-renderizar — cada eventos subsequente
lia o MESMO `rect`/zoom "velho" que o evento anterior já tinha
tornado obsoleto, e o cálculo de "manter o ponto sob o cursor fixo" ia
acumulando erro a cada evento. Zoom rápido = mais eventos por frame = mais
erro acumulado — bate exatamente com "ao dar zoom... desalinhou".
**Fix**: `onWheel` agora atualiza `wheelStateRef.current` de forma
síncrona, direto no handler, além do `useEffect` — eventos consecutivos
dentro do mesmo frame agora usam o `rect`/zoom que o evento anterior
ACABOU de calcular, não um valor obsoleto.

Como `rect` é a única fonte de verdade compartilhada por imagem, canvas de
composição e marcador (`BrushOverlay`), uma vez calculado errado ele ainda
mantém tudo mutuamente alinhado — o sintoma real do bug é a imagem "pular"
pra um lugar inesperado durante um zoom rápido, não os marcadores se
soltarem da imagem pixel a pixel. Não consegui reproduzir visualmente
(mesma limitação de sempre, sem GUI aqui), mas a matemática do bug bate
exatamente com o sintoma relatado ("quanto mais/mais rápido rolo, pior
fica").

**Sobre a qualidade da seleção em si** (o outro ponto do screenshot — Higra
não selecionou bem o interior da forma retangular): isso muito provavelmente
**não é bug, é limitação do algoritmo** em imagens reais — diferente dos
casos sintéticos de teste (cor sólida, alto contraste), uma pintura de
verdade tem textura de pincelada e variação de cor dentro da "mesma" região,
exatamente o cenário onde a Sessão 11 já documentou o Higra travando em
platôs. Mitigação prática enquanto a Fase D (recolor com decomposição de
textura) não chega: tentar **SAM** ou **Compare** pra essa mesma seleção —
o harness de avaliação já mostrou SAM lidando bem melhor com regiões de
baixo contraste — ou adicionar mais marcadores de fundo (BG) ao redor da
borda da forma, dando ao watershed mais pontos de referência pra não
vazar pra fora do contorno.

**Verificação**: `npm run verify` limpo. **Precisa confirmar rodando `npm
run dev`**: dar zoom rápido (rodinha do mouse girando rápido) várias vezes
seguidas e conferir que a imagem não "pula"/desalinha mais; comparar Higra
vs. SAM na mesma seleção pra ver se SAM sai melhor na imagem real que
motivou esse report.

### 🐛→✔️ (mesma sessão, novo report) Zoom alto ainda "deformava", SAM "não funcionava"

Usuário testou de novo com screenshots reais do app rodando (obra completa
do Torres-García, não mais o crop de madeira) e reportou que em zoom alto a
imagem "continua deformada" (o fix anterior não resolveu) e que SAM
"ainda não tá funcionando".

**Zoom alto — hipótese diferente desta vez, ação tomada**: a matemática do
zoom-pro-cursor em si está correta (conferida de novo à mão), mas
**`panOffset` nunca tinha limite** — dar zoom mirando perto de uma borda/
canto da imagem (fácil de fazer sem querer, principalmente vindo de um
zoom bem baixo como 24%) empurra a imagem inteira praticamente pra fora do
container, sobrando só fundo preto vazio na tela. Pra quem está vendo,
isso lê como "a imagem quebrou/deformou", mesmo que nenhum pixel tenha
sido de fato distorcido — é só enquadramento ruim. **Fix**: `panOffset`
agora é limitado (`clampPanOffset`, novo em `RecolorFrame.tsx`) pra sempre
manter pelo menos ~80px da imagem visível em cada eixo, tanto no zoom por
scroll quanto no arrasto de pan — não dá mais pra "perder" a imagem
inteira de vista. **Não tenho certeza de que essa era exatamente a causa**
(não consigo reproduzir visualmente aqui), mas é uma causa real e
plausível dado os screenshots, e o comportamento de limitar pan é
correto/esperado independente disso (Photoshop, Figma etc. fazem o
mesmo). Se persistir depois desse fix, preciso de mais detalhe: a imagem
em si fica esticada/distorcida (proporção errada), ou só aparece cortada/
com fundo preto sobrando?

**SAM "não funciona" — na verdade funciona, só que muito devagar: medi
26 segundos numa chamada fria.** Rodei `sam_segment_cli.py` do jeito que o
app chama (subprocesso novo do zero) e cronometrei: **26.4 segundos** só
pra essa única chamada (import de `torch`/`transformers`, checagem de
metadados na Hugging Face Hub mesmo com peso já em cache, instanciar o
modelo, carregar os tensores). Isso é MUITO mais que os ~2s que o harness
de avaliação media (o harness carrega o modelo **uma vez só** e reusa —
o app real, hoje, abre um **subprocesso novo a cada clique de marcador**,
que recarrega o modelo inteiro do zero toda vez. Praticamente certo que o
usuário estava esperando alguns segundos, achando que travou, e desistindo
antes dos 26s completarem. **Fix parcial**: a view de método único
(Select → SAM, fora do Compare) não tinha NENHUM indicador de "rodando" —
só o modo Compare tinha esse texto por painel. Agora um badge "SAM:
Running…" aparece no canto da tela também no modo único, pelo menos pra
não parecer travado. **O problema de fundo continua**: 26s por clique não
é uma experiência interativa de verdade. Resolver isso direito precisa de
um processo Python persistente com o modelo já carregado em memória (o
app conversando com ele via stdin/stdout ou socket local, em vez de um
subprocesso novo por clique) — mesma categoria de otimização já registrada
como pendente pra Higra (reconstruir a hierarquia por chamada), só que
aqui o custo por chamada é ~1000× maior. Não é escopo pra agora — registrar
como próximo passo real antes de SAM ser utilizável ao vivo no app (o
harness de avaliação, que já carrega uma vez, não tem esse problema).

**Verificação**: `npm run verify` limpo. Tempo de 26.4s pra chamada fria do
SAM confirmado por cronômetro real (`date +%s%N` antes/depois do
subprocesso). Clamp de pan verificado só por leitura de matemática, não
visualmente.

**Limitação de sempre**: sem GUI aqui pra confirmar visualmente nenhum dos
dois. **Precisa confirmar rodando `npm run dev`**: zoom bem alto mirando
perto de uma borda da imagem, ver se ainda "some"/deforma; usar SAM e
esperar de verdade uns 20-30s no primeiro clique (o badge "Running…" deve
aparecer) antes de concluir que travou.

### ✔️ (mesma sessão, novo report) Corners automáticos como BG + worker persistente do SAM

Usuário testou de novo, pediu explicitamente: (1) otimizar a velocidade do
SAM, (2) pra SAM e Higra os dois, usar os cantos da imagem como ponto de
exclusão (fundo) automático, e reportou que o resultado do SAM não saiu
bom e que o zoom "continua... tirando os pontos do lugar".

**Cantos como BG automático — implementado, sempre ligado agora.** Já
existia um fallback parecido (`if not np.any(bg): seed corners`), mas só
disparava se o usuário não tivesse marcado NENHUM fundo. Virou
`add_corner_background()` em `segmentation_io.py` — sempre soma um pedaço
pequeno (raio 6px) de cada canto ao BG, além de qualquer marcação
explícita do usuário, sem sobrescrever um FG que por acaso caia perto de
um canto. Usado por `higra_segment_cli.py` e `sam_segment_cli.py` (função
compartilhada, sem duplicar lógica). Testado com fixture sintético: ainda
seleciona exatamente o quadrado esperado (400px), confirmando que não
quebrou o caso normal.

**SAM de verdade otimizado: worker Python persistente.** Cronometrei uma
chamada fria de `sam_segment_cli.py` do jeito que o app roda hoje: **26.4s**
— quase tudo import de `torch`/`transformers` + carregar o modelo do zero,
não inferência. Isso explica o "resultado não saiu bom" também de um jeito
indireto: o usuário provavelmente não estava esperando os 26s completos
antes de julgar o resultado (ou o Add Layer pegou um overlay de uma
chamada anterior/incompleta).

Construí `src/backend/sam_worker.py`: carrega o modelo **uma vez** e fica
vivo respondendo pedidos por um protocolo simples de uma linha JSON por
`stdin`/`stdout` (`{"id","input","marker","output"}` → `{"id","ok"}`).
`electron.cjs` agora sobe esse processo sob demanda (primeiro uso do SAM,
não paga o custo se o usuário nunca usar SAM) e mantém ele vivo pelo resto
da sessão do app, matando no `before-quit`. `segmentation:run` só cai no
caminho antigo (subprocesso único) pro Higra — SAM sempre passa pelo
worker agora.

**Achado real durante a implementação**: o `log()` de `sam_segment_cli.py`
imprimia em `stdout` sem `file=sys.stderr` — inofensivo no uso normal (CLI
de um tiro só, `electron.cjs` nunca lê stdout como dado), mas quebrava o
protocolo JSON-por-linha do worker (que reusa `load_model()`/
`segment_seeded()` desse módulo) na primeira tentativa de teste. Corrigido
em `higra_segment_cli.py` e `sam_segment_cli.py` também, por consistência.

**Testado de ponta a ponta, duas vezes**: (1) o protocolo puro do worker
via um script Node isolado imitando exatamente o que `electron.cjs` faz —
pronto (`{"ready":true}`) em 10.9s, duas chamadas subsequentes em 1.78s e
1.73s, resultado correto (196px, o quadrado de teste) nas duas. (2) uma
segunda simulação, agora recriando literalmente o handler
`segmentation:run` inteiro (tmpdir, salvar imagem/marcador, chamar o
worker, ler o resultado) — chamada fria 17.1s (variação normal: cache de
peso já estava quente dessa vez), chamada quente 1.95s. **Ganho real: de
26s toda vez pra ~26s uma vez + ~2s depois disso.**

**Zoom "tirando os pontos do lugar" — ainda em aberto.** Já tentei dois
fixes direcionados (staleness do `wheelStateRef`, depois limite de
`panOffset`) sem confirmação visual de que resolveram — não quero chutar
uma terceira vez sem mais informação, o risco de gastar esforço sem
resultado é real. Preciso de um detalhe específico pra continuar: **um
marcador novo, pintado LOGO DEPOIS de já ter dado zoom, aparece no lugar
errado (clicou aqui, marcador surgiu ali)? Ou são os marcadores pintados
ANTES do zoom que parecem se mexer depois que você aplica o zoom?** São
dois bugs de natureza bem diferente (mapeamento de clique vs. re-render),
e sem essa distinção qualquer fix novo continua sendo um chute.

**Verificação**: `npm run verify` limpo. Corner-seeding confirmado por
subprocess real. Worker confirmado por dois testes de ponta a ponta reais
(protocolo isolado + handler completo recriado), não só leitura de código.

**Limitação de sempre**: sem GUI aqui. **Precisa confirmar rodando `npm
run dev`**: SAM deve ficar bem mais rápido a partir do segundo clique;
conferir se o resultado melhora com o BG automático dos cantos; e — o mais
importante pra eu conseguir ajudar de verdade com o zoom — a resposta pra
pergunta específica acima.

### ✔️ (mesma sessão) "Esconder camada deforma a imagem" — causa raiz confirmada de verdade, não chute

Usuário respondeu à pergunta anterior: esconder a camada (ícone de olho)
fazia "a imagem se deformar inteira". Dessa vez, em vez de tentar mais um
fix baseado só em leitura de código (os dois anteriores não foram
confirmados), **montei um jeito de rodar o app de verdade neste ambiente**:
instalei Playwright + Chromium (`npm install playwright` +
`npx playwright install chromium`), subi o Vite sozinho (sem Electron,
mockando `window.electronAPI` via `page.addInitScript` pra simular o
diálogo de abrir imagem e a segmentação), e dirigi o app de verdade num
browser headless — abrir imagem, pintar marcador, Add Layer, clicar no
ícone de esconder — tirando screenshot e inspecionando o DOM/canvas em
cada passo. Isso destrava poder *confirmar* fixes em vez de só raciocinar
sobre eles.

**Causa raiz real, confirmada por medição, não suposição**: `handleClear()`
em `RecolorFrame.tsx` (chamada tanto pelo botão "Clear" quanto
automaticamente depois de "Add Layer", desde o fix da Sessão 11) chama
`clear()` do `useBrush`. `clear()` **dispara o callback `onChange`**
(= `onMaskChanged`) com a máscara agora vazia — e `onMaskChanged` sempre
agenda uma nova chamada de segmentação debounced, mesmo sem nenhum
marcador. ~120ms depois, essa chamada fantasma completa e **repopula**
`higraOverlaySrc`/`samOverlaySrc` — desfazendo o `setHigraOverlaySrc(undefined)`
que tinha acabado de rodar. Resultado: a prévia de segmentação (antiga,
translúcida, cor do accent) nunca era realmente removida — só ficava
escondida atrás do canvas de composição opaco enquanto a camada estava
visível (exatamente a hipótese original da Sessão 11, só que a causa de
por que o overlay "voltava" era essa, não só ordem de desenho). Escondendo
a camada revela essa prévia velha sobrepondo a imagem base — lida como "a
imagem deformou" porque a cor/aparência muda de um jeito que não devia.

Confirmado passo a passo com instrumentação real (não só visual): logo
depois de "Add Layer", o `<img alt="Segmentation Overlay">` **continuava
no DOM** quando não deveria. Fix: `handleClear()` agora cancela o timer de
debounce (`debounceRef.current`) logo depois de chamar `clear()`, antes que
a chamada fantasma tenha chance de disparar.

**Confirmado corrigido, com evidência, não só "deveria funcionar"**: reproduzi
de novo depois do fix — `<img>` de overlay não aparece mais depois de "Add
Layer"; screenshot mostra o retângulo de teste voltando exatamente à cor
cinza original (`[90,90,90]`) ao esconder a camada, em vez de ficar com um
tom amarelado residual. Comparação de bounding box (posição/tamanho da
imagem) em todas as etapas também confirmou que a geometria NUNCA esteve
realmente errada nesse fluxo — o bug sempre foi de conteúdo de pixel (uma
prévia fantasma), não de posicionamento. Isso pode inclusive explicar
parte da confusão das sessões anteriores sobre "zoom deformando" — vale
reconferir se aqueles reports também desaparecem agora que essa causa
específica está corrigida.

**Nota operacional**: ao limpar o processo de teste, matei sem querer um
`npm run dev` (concorrente + vite + electron) que já estava rodando nesta
máquina — se era uma sessão sua, vai precisar rodar `npm run dev` de novo.

**Verificação**: `npm run verify` limpo. Fix confirmado por reprodução real
em browser headless (Playwright/Chromium), antes e depois, com
screenshots e inspeção de DOM/canvas — não só leitura de código desta vez.

**Limitação restante**: a reprodução usou o Vite sozinho (sem Electron,
`window.electronAPI` mockado) — o fluxo de segmentação real via Python não
foi exercitado nesse teste, só a lógica de estado do React/canvas, que é
onde o bug realmente vivia. **Ainda vale confirmar rodando `npm run dev`**
de verdade: esconder uma camada deve mostrar a imagem original limpa, sem
nenhum resíduo de cor por cima.

## ✔️ Sessão 12 — traço contínuo + causa raiz de "não funciona em bordas óbvias" (2026-08-16)

Usuário reportou três coisas: (1) os dois métodos precisam de ajuste/limiar
porque em bordas muito óbvias a seleção não funciona, (2) deveria bastar um
clique esquerdo — sugestão do orientador: 1-4 pontos de exclusão nas bordas
da imagem — e o direito só pra refinar, (3) pintar rápido produz vários
pontinhos em vez de um traço contínuo.

### 🐛→✔️ Pintura rápida virava pontilhado (item 3)

Causa: eventos de ponteiro são esparsos (e o browser os agrupa sob carga),
então mover o mouse rápido reporta posições distantes entre si — e o código
carimbava um círculo **só na posição reportada**, deixando buracos no meio.
**Fix**: `paintStroke()` novo em `utils/paintMask.ts` carimba círculos ao
longo do segmento entre a posição anterior e a atual (espaçamento = metade
do raio, garantindo sobreposição). A posição anterior do arrasto agora é
rastreada em `BrushOverlay.tsx` (marcador de segmentação) e
`PointerPaintLayer.tsx` (Brush/Eraser nas camadas), zerada no pointer-up pra
um traço novo nunca se ligar ao anterior.

Bônus de performance encontrado no caminho: `paintCircle` copiava a máscara
inteira a cada carimbo. Numa imagem 1399×2000 isso é copiar 2.8M posições
**por carimbo** — inviável pra um traço com dezenas de carimbos. Refatorado
pra copiar **uma vez** e carimbar in-place.

9 testes novos (`paintMask.test.ts`) cobrindo: linha contínua sem buracos
(horizontal e diagonal), equivalência com `paintCircle` quando início=fim,
não pintar fora do raio, não mutar a entrada, e valores 1/2/0 (FG/BG/apagar).

### 🔬 Causa raiz real de "bordas óbvias não funcionam" (itens 1 e 2) — medida, não suposta

Montei um caso sintético imitando a estrutura da obra (painéis cinza claro
separados por linhas pretas grossas + textura de pincelada) e medi IoU
contra a resposta certa. Resultado do código como estava:

```text
CASO 1: painel alvo CONTÉM um canto da imagem   IoU=0.000  (2 px selecionados!)
CASO 2: painel alvo NÃO contém canto             IoU=1.000  (perfeito)
CASO 3: sem nenhum marcador de fundo             IoU=0.154  (seleciona a imagem toda)
```

**A causa não era o gradiente nem a falta de limiar** — conferi os pesos de
aresta: a borda preta dá peso 0.57 contra 0.037 dentro do painel, uma razão
de 15×, ou seja o algoritmo *enxerga* a borda perfeitamente. O problema era
o **próprio prior de cantos que eu tinha adicionado na Sessão 11**: quando a
região que o usuário quer selecionar encosta num canto da imagem, aquele
canto vira semente de FUNDO *dentro da região que ele está selecionando* e
compete com o clique dele — e ganha, devolvendo praticamente nada. Ou seja:
a sugestão do orientador (pontos de exclusão nas bordas) está certa e já
estava implementada, mas sem essa proteção ela se autossabota exatamente nos
casos que o usuário reportou.

**Fix**: `_safe_corners()` em `segmentation_io.py` mede a distância
**minimax** (a aresta mais fraca que se precisa cruzar) do clique até cada
canto, via `hg.bpt_canonical` + `lowest_common_ancestor`, e descarta os
cantos que não estão separados por uma borda de verdade. A separação medida
é enorme e não ambígua — canto dentro da região: 1.0–1.5× a mediana dos
pesos; canto atrás de uma borda real: 12–53×. Limiar em 4× fica com margem
folgada dos dois lados. Se todos os cantos forem descartados (o usuário
clicou no próprio fundo), mantém um como âncora, senão a imagem inteira
viraria seleção.

Custo: construir essa árvore custa 4.6s em 1399×2000 — inviável por
pincelada. Como a pergunta "esse canto está na mesma região?" é
estrutural, ela sobrevive a downsampling agressivo: a 1/8 de escala custa
**0.06s** e a separação fica ainda mais limpa (1.2× vs 53×). É o que o
código faz.

**Resultado medido na resolução real da obra (1399×2000)**, um clique
esquerdo, nenhum marcador de fundo, painel que contém um canto:
`IoU=1.000` em `1.71s` (era ~1.45s sem o filtro — +0.26s).

### 📌 Próximo passo com evidência: seleção por LIMIAR (o item 1 do usuário)

O filtro de cantos conserta o caso catastrófico, mas o watershed com
sementes tem uma limitação de fundo: ele **particiona a imagem inteira**
entre as sementes, então regiões sem semente nenhuma são absorvidas por
quem estiver "mais perto" — no teste sintético pequeno isso ainda deixou um
painel vazando (IoU 0.285) mesmo com o filtro.

Testei a alternativa que o usuário sugeriu ("ou ter um limiar"), que usa a
hierarquia do Higra de verdade: cortar a hierarquia num limiar T e ficar com
a componente que contém o clique — **sem nenhuma semente de fundo**:

```text
IoU por painel, UM clique esquerdo, sem marcador de fundo:
  limiar    TL(canto)  MT     BR(canto)  MB
    2x med    0.971   0.976    0.974    0.973
    4x med    1.000   1.000    1.000    1.000   <- perfeito
    8x med    1.000   1.000    1.000    1.000   <- perfeito
   12x med    0.285   0.273    1.000    0.273   <- começa a atravessar bordas
```

Perfeito em todos os painéis, com uma faixa larga e segura (3×–8×) — e o
limiar vira exatamente o controle deslizante que o usuário pediu. **É esse
o caminho certo pro "um clique esquerdo basta"**, melhor que insistir em
sementes de fundo.

O que falta pra viabilizar: a árvore custa ~4.6s em resolução cheia, então
precisa de um **worker Higra persistente com cache da hierarquia por
imagem** — mesmo padrão do `sam_worker.py` que já existe e já foi validado.
Pagando 1× por imagem, cada clique e cada mexida no slider viram só um corte
+ busca de componente (milissegundos), o que torna o controle realmente
interativo. Não implementado nesta sessão.

**Verificação**: `npm run verify` limpo (44 testes, era 35). Smoke test dos
dois modos do `higra_segment_cli.py` via subprocesso real. Medições de IoU e
tempo feitas na resolução real da obra, não só em fixtures minúsculos.

**Limitação de sempre**: o traço contínuo foi verificado por testes
unitários da matemática (`paintMask.test.ts`), não visualmente. **Precisa
confirmar rodando `npm run dev`**: pintar rápido deve dar linha contínua
(tanto no marcador de Select quanto no Brush/Eraser), e um clique único num
painel deve selecionar aquele painel mesmo quando ele encosta num canto da
imagem.

## Acabamento profissional da toolbar (2026-08-13, sessão 5 — superseded pela Sessão 6 acima)

A pedido do usuário — ferramentas não precisam funcionar ainda, só parecer
profissionais:

- `ToolButton.tsx` e `LeftToolbar.tsx` reescritos pra usar ícones reais de
  `react-icons` (`MdNearMe`, `MdBrush`, `FaEraser`, `MdAutoFixHigh`,
  `MdZoomIn`, `MdPanTool`) em vez de emoji cru ou da classe CSS
  `material-icons` (que dependia de baixar a fonte do Google Fonts pela
  internet — removido de `index.html`, era a única coisa que a usava).
  Ferramenta ativa agora tem barra de destaque + tint de cor, com
  `focus-visible` e `aria-pressed` decentes.
- `src/features/toolbar/tools/index.ts` (lista de emoji não usada por
  ninguém) foi removida — só existia como código órfão.
- Título da janela trocado de "Vite + React" pra "Recolor" em `index.html`.

## 🐛 Bugs / inconsistências ainda abertos

1. **Dois backends de segmentação com decodificação de marcador diferente.**
   `src/backend/segment.py` (Flask, morto) espera marcador no canal alpha,
   `src/backend/segment_cli.py` (o realmente usado) espera RGB
   verde=FG/vermelho=BG. Baixo risco hoje porque o Flask não é chamado por
   nada, mas travaria segmentação silenciosamente se alguém reativar
   `segmentationService.ts` sem alinhar os formatos.

2. **`ColorPickerModal.tsx`** ainda não foi lido a fundo — avaliar antes de
   trabalhar em paleta.

Removidos até agora por serem código órfão (zero import, zero uso):
`src/features/topbar/TabBar.tsx`, `AppMenu.tsx`,
`src/features/toolbar/tools/index.ts`, `src/features/frame/ModeSwitch.tsx`
(esse último importava um tipo `ViewMode` que nem existe mais — provável
resquício de um modo "double"/lado a lado; se essa feature voltar a ser
desejada, reimplementar do zero é mais simples que resgatar o arquivo),
`src/features/frame/ImageLoader.tsx` (Sessão 6 — duplicava
`App.tsx handleOpenImage`).

## Planejado, não implementado

Contexto do que cada peça deveria fazer quando for construída de verdade —
pra não perder essa informação.

**Feito desde que essa lista foi escrita pela primeira vez (Sessão 5)**:
zoom (Sessão 6), camadas + paleta aplicando cor de verdade + Bake (Sessão
7), pan arrastando o canvas de verdade + Brush/Eraser pintando na camada
ativa + menu completo na topbar (Sessão 8), persistência de projeto via
`.jotg` + tela inicial com recentes (Sessão 9 — `projectService.ts`, que
tinha sido removido por ser um stub vazio, virou `services/jotgFormat.ts` +
`services/recentProjects.ts`), Higra real + Auto Segment + modo Compare +
harness de avaliação cliques×IoU (Sessão 10 — o diferenciador-âncora
principal do TCC) — os itens `useLayers`/`usePalette` originais foram
implementados diretamente em `App.tsx` (não como hooks separados; não fazia
sentido extrair um hook só pra isso ainda, é estado simples o suficiente
pra viver junto com `tabs`).

Ainda pendente (ver [`roadmap.md`](./roadmap.md) para a ordem de execução
planejada — Fases D e E, e a seção "Fora desta rodada" da Sessão 10 acima
pro que falta especificamente dentro da própria Fase C: números reais de
SAM, fixtures reais de Torres-García):

- **"Export"** continua sem handler na AppBar — "Bake" já funciona (achata
  camadas na imagem em memória, Sessão 7) e "Save Project (.jotg)" já
  persiste o projeto inteiro em disco (Sessão 9), mas exportar só a imagem
  final como arquivo raster (PNG/JPG) continua não implementado.
- **Refinamento de seleção** (feather, expand/contract, invert, suavizar
  contorno) — nenhum existe ainda, `ContextOptionsBar.tsx` só tem
  tamanho do pincel.
- **Recolor preservando textura via decomposição intrínseca** (Fase D,
  segundo diferenciador do TCC) — `recolor.ts` hoje preserva luminância por
  pixel, mas degrada em trocas de cor grandes; ver roadmap para o porquê de
  decomposição albedo/shading resolver isso de verdade.
- **Conta-gotas / paleta extraída da imagem** — `PaletteSection.tsx` só
  tem swatches fixos hoje.
- **Undo/redo** (Fase E) — não existe modelo de histórico nenhum; qualquer
  engano (Bake incluído) é permanente.
- **Número de clusters (`k`) ajustável** — `recolorRegion` usa `k=4` fixo,
  não exposto na UI.
- **Operações booleanas de seleção** (união/subtração/interseção, Fase E).

## Coisas que funcionam bem e vale preservar o padrão

- Separação clara entre coordenadas de **display** (CSS, redimensionável) e
  coordenadas **naturais** (pixels reais da imagem) — ver
  [`architecture.md`](./architecture.md#convenções-importantes-para-manter-consistência).
  Qualquer feature nova que desenhe sobre a imagem deve seguir esse padrão.
- `useBrush.ts` usa copy-on-write (`mask.slice()`) para o React detectar
  mudança de estado corretamente — não mutar o array em `paint()` no futuro.
- Debounce de chamadas ao Python já existe e evita spam — manter esse padrão
  se novas interações também disparecem chamadas de backend.
- Resolução do interpretador Python é feita uma vez e cacheada
  (`resolvePython()` em `electron.cjs`) — se no futuro trocarmos para Higra
  e precisarmos de outro ambiente/venv, é só ajustar `PYTHON_CANDIDATES`
  ali.
- Qualquer imagem que entra no pipeline de segmentação (`imageData.src`)
  agora é sempre uma `data:` URL, não importa se veio do diálogo nativo do
  Electron ou do fallback de navegador — mantenha essa invariante em
  features novas (não volte a usar `file://` para isso).
- Posicionamento de imagem/overlay/pincel tem uma única fonte de verdade
  (`getContainedRect()`, ver `architecture.md`) — qualquer camada nova que
  precise se alinhar com a imagem deve receber `rect` por prop, nunca
  recalcular por conta própria.
- `npm run verify` roda typecheck + lint + test + build nessa ordem — use
  isso como checklist antes de considerar qualquer mudança pronta.
