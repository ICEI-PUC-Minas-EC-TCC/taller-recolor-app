# Arquitetura atual do app

Stack: **Electron** (processo principal em Node) + **React 19 + Vite** (renderer,
TypeScript estrito de verdade — ver seção de tooling) + **Tailwind CSS** +
backend de segmentação em **Python** (scikit-image), chamado via IPC pro
processo principal, que roda o script como subprocesso. Testes com **Vitest**
+ **@testing-library/react**.

## Visão geral do fluxo (caso de uso: marcar região com a ferramenta Select → ver overlay de seleção)

```text
Usuário arrasta no <canvas> com a ferramenta "select" (BrushOverlay — nome de
        arquivo não mudou, mas visualmente é uma seleção, não um pincel de
        pintura; ver findings.md Sessão 6)
        │  onPaint(x, y, value, radius) — drag=adicionar(1), botão direito=subtrair(2)
        ▼
useBrush.ts  — atualiza Uint8ClampedArray (mask, W×H, copy-on-write)
        │  onChange(mask)
        ▼
RecolorFrame.tsx — onMaskChanged(mask)
        │  debounce 120ms
        │  maskToPNG(mask) → dataURL (verde=FG, vermelho=BG, resto transparente —
        │  esse é só o formato de fio pro Python; a APARÊNCIA na tela é
        │  amarelo/vermelho translúcido, ver BrushOverlay.tsx)
        ▼
services/electronAPI.ts → window.electronAPI.runSegmentation(imgDataUrl, markerDataUrl)
        │  (exposto via preload.cjs / contextBridge — preload é SÓ isso, ver nota de sandbox abaixo)
        ▼
preload.cjs — ipcRenderer.invoke("segmentation:run", { imgDataUrl, markerDataUrl })
        ▼  (IPC até o processo principal — preload não tem fs/child_process disponível)
electron.cjs (ipcMain.handle) — resolvePython() escolhe/cacheia o interpretador
        (py -3.13 → python3 → python, testando "import imageio, skimage, numpy";
        override via env RECOLOR_PYTHON), salva os 2 PNGs em tmpdir, roda:
        <python> src/backend/segment_cli.py <input.png> <marker.png> <output.png>
        │  execFile (subprocesso, não é servidor)
        ▼
segment_cli.py — Sobel + watershed (scikit-image) → overlay PNG
        (constructive-sun #F9B907, alpha 90 — era ciano antes da Sessão 6)
        │  lido de volta como dataURL, retornado pelo handle (resolve/reject vira a Promise do invoke())
        ▼
RecolorFrame.tsx — setOverlaySrc(dataUrl)
        ▼
RecolorCanvas.tsx — desenha <img> base + <img> overlay, ambos posicionados
        via o MESMO `rect` (getScaledRect, que já engloba getContainedRect —
        ver seção de zoom abaixo) que o BrushOverlay usa
```

Existe também um **caminho alternativo via HTTP** que não é o usado por padrão
e que nada no app importa hoje: `src/services/segmentationService.ts` faz
`fetch("http://127.0.0.1:5000/segment")` para um servidor Flask
(`src/backend/segment.py`), com decodificação de marcador diferente da do
CLI. Ver detalhes em [`findings.md`](./findings.md).

## Mapa de componentes (`src/`)

```text
App.tsx                         — estado global: tabs (com layers/activeLayerId por aba), tool ativo,
                                     orquestra addLayerFromSelection/updateActiveLayer*/handleBake
├─ types/
│   ├─ app.ts                     — ToolType ("select"|"autoSegment"|"zoom"|"pan"), Layer, TabInfo
│   ├─ global.d.ts                — declaração ambient única de Window.electronAPI
│   └─ images.d.ts                — módulo *.png como string
├─ components/
│   └─ ErrorBoundary.tsx          — class component envolvendo <App/> em main.tsx;
│                                    erro de render vira uma tela de erro recuperável,
│                                    não uma tela branca muda
├─ features/topbar/
│   └─ TopBar.tsx                 — AppBar 48px (logo/menu/nome/Bake/Export) + faixa de abas 36px
├─ features/toolbar/
│   ├─ LeftToolbar.tsx            — rail 56px, 4 ferramentas (Select/Auto Segment/Zoom/Pan), agrupadas
│   └─ ToolButton.tsx             — botão 40px com tooltip (nome+atalho, delay), estado active/disabled
├─ features/frame/                — a área central de edição ("EditorArea" no vocabulário do design doc)
│   ├─ Placeholder.tsx            — empty state (mark + título + CTA primário/secundário)
│   ├─ ContextOptionsBar.tsx      — 40px, parâmetros da ferramenta ativa (Select: tamanho + Add Layer + Clear)
│   ├─ StatusBar.tsx              — 28px, dimensões + zoom real (−/%/+/Fit)
│   ├─ RecolorFrame.tsx           — forwardRef (getCompositeDataUrl); orquestra nat + containerSize + zoom
│   │                                → rect único, debounce/segmentação, composição de camadas num <canvas>
│   ├─ RecolorCanvas.tsx          — <img> base + <img> overlay, posicionados via `rect` recebido por prop
│   ├─ BrushOverlay.tsx           — <canvas> de seleção (nome do arquivo não mudou; visual mudou — ver findings.md)
│   ├─ utils/
│   │   ├─ containedRect.ts       — getContainedRect/getContainScale/getScaledRect: geometria PURA
│   │   │                            (fonte única de verdade de "onde a imagem está na tela"; testada)
│   │   ├─ containedRect.test.ts
│   │   ├─ recolor.ts             — kMeansColors/recolorPixel/recolorRegion: motor de recolorização PURO
│   │   │                            (cluster de cor, preserva variação/"volume" — ver findings.md Sessão 7)
│   │   └─ recolor.test.ts
│   └─ hooks/
│       ├─ useBrush.ts            — estado da máscara (Uint8ClampedArray); testado
│       └─ useBrush.test.ts
├─ features/sidebar/
│   ├─ RightSidebar.tsx           — Inspector com abas Properties/Layers/Palette, 320px
│   ├─ PropertiesSection.tsx      — nome do arquivo aberto (era ImageSection.tsx com botões Save — mudaram pra AppBar)
│   ├─ PaletteSection.tsx         — swatches aplicam cor na camada ativa de verdade + slider de Intensity
│   ├─ palette.ts                 — DEFAULT_SWATCHES compartilhado (PaletteSection + App.tsx default de nova camada)
│   └─ LayersSection.tsx          — lista real (olho/cor/nome/lixeira) — ver findings.md Sessão 7
├─ features/colorpicker/ColorPickerModal.tsx  — ainda placeholder (TODO: picker de saturação/matiz)
├─ services/
│   ├─ electronAPI.ts             — wrapper fino de window.electronAPI (caminho Electron/IPC, o usado de fato)
│   └─ segmentationService.ts     — fetch para Flask local (caminho HTTP alternativo — não importado por nenhum componente hoje)
├─ test/setup.ts                 — carregado antes da suíte (vite.config.js `test.setupFiles`), só importa jest-dom
└─ backend/
    ├─ segment_cli.py             — script CLI de segmentação (watershed), chamado por electron.cjs — CAMINHO REAL usado pelo app
    └─ segment.py                 — servidor Flask (watershed), alimenta só segmentationService.ts (caminho morto)

electron.cjs                      — processo principal: BrowserWindow, dialog de abrir imagem, E TODA a
                                     lógica de segmentação (fs/child_process/resolvePython/execFile),
                                     exposta via ipcMain.handle("dialog:openImage" | "segmentation:run", ...)
preload.cjs                       — ponte fina: só contextBridge + ipcRenderer.invoke(...), nada de Node
                                     builtins (roda sandboxed — ver findings.md Sessão 4)
```

Não existe `src/hooks/` (useFrame.ts, useLayers.ts, usePalette.ts) nem
`src/services/projectService.ts` — eram stubs vazios (só comentário TODO,
zero código, nada importava). `useLayers`/`usePalette` acabaram implementados
direto em `App.tsx` (Sessão 7) — sem hook dedicado, o estado é simples o
bastante pra viver junto de `tabs`. `useFrame` (pan de verdade) e
`projectService` (persistência em disco) continuam sem implementação — ver
`findings.md` "Planejado, não implementado".

## Tooling (typecheck / lint / test) — agora real, não decorativo

Até a sessão anterior, `tsconfig.json` tinha `strict: true` mas **não havia
`typescript` instalado** e o ESLint só cobria `.js/.jsx` — ou seja, quase todo
o app (`.tsx`) nunca era checado por nada. Isso mudou:

- `npm run typecheck` → `tsc --noEmit`. Roda de verdade agora.
- `npm run lint` → ESLint cobre `.js/.jsx`, `.ts/.tsx` (via `typescript-eslint`)
  e `.cjs` (Electron main/preload, Node/CommonJS globals) — três blocos
  separados em `eslint.config.js`, cada um com o parser/globals certos.
- `npm run test` → `vitest run` (config em `vite.config.js`, bloco `test`,
  `environment: "jsdom"`). Testes reais para a lógica pura já implementada:
  `containedRect.test.ts`, `useBrush.test.ts`.
- `npm run verify` → typecheck + lint + test + build, nessa ordem. Rodar isso
  antes de considerar qualquer mudança "pronta".

## Como reproduzir bugs de UI/renderer de verdade neste ambiente (Sessão 11)

Nunca deu pra abrir uma janela Electron real neste ambiente sandboxed — mas
isso **não significa que nenhuma reprodução visual é possível**. A maior
parte dos bugs de UI/renderer (canvas, layout, estado do React) não têm
nada a ver com o Electron em si — só precisam do Vite servindo o app e um
browser real renderizando. Receita que funcionou (achou e confirmou o fix
de um bug real, não só leitura de código, ver Sessão 11 em `findings.md`):

1. `npm install playwright` (sem `--save`, é uma ferramenta de diagnóstico,
   não dependência do projeto) + `npx playwright install chromium`.
2. Subir só o Vite (`npx vite --port 5173`), sem o Electron.
3. Um script Node/Playwright que abre a página, injeta
   `window.electronAPI` mockado via `page.addInitScript()` (as mesmas
   funções que `preload.cjs` exporia — `openImageDialog`, `runSegmentation`
   etc. — retornando dados sintéticos fixos em vez de chamar Python de
   verdade), e então dirige o app normalmente: clica botões, arrasta o
   mouse pra pintar marcador, tira screenshot, inspeciona
   `getBoundingClientRect()`/pixels de canvas via `page.evaluate()`.

Isso cobre qualquer bug que viva no React/canvas/CSS — que é a maioria dos
bugs de "a imagem ficou esquisita" reportados até agora. **Não** cobre o
que só existe dentro do processo Electron de verdade (diálogos nativos,
`ipcMain`/`ipcRenderer`, ou o pipeline Python de verdade — esses ainda
exigem `npm run dev` numa sessão com GUI de verdade). Lembrar de matar o
processo do Vite de teste (`Get-CimInstance Win32_Process -Filter
"Name = 'node.exe'"` + filtrar por `CommandLine` no PowerShell, já que
`pkill`/`taskkill` por nome simples também mata qualquer `npm run dev`
real que já estivesse rodando — aconteceu nesta sessão, ver Sessão 11) ao
terminar.

## Convenção de imports

`@/` (alias pra `src/`, configurado igual em `tsconfig.json` e
`vite.config.js`) para qualquer import que cruza pastas de feature/nível
(ex.: `@/types/app`, `@/services/electronAPI`, `@/components/ErrorBoundary`).
Import relativo (`./`, `../`) só para mesma pasta ou sub-pasta local (ex.:
`RecolorFrame.tsx` importando `./RecolorCanvas` ou
`./utils/containedRect`). Antes disso a maioria dos imports cruzando feature
usava caminho relativo tipo `../../App` mesmo com o alias já configurado e
correto — inconsistente sem motivo.

## Design system / tokens (`src/index.css`)

Desde a Sessão 6 (findings.md), a UI segue o design system GIMMD fornecido
pelo usuário — documento completo salvo em
[`GIMMD_Design_System_Taller_Constructivo_v2.md`](./GIMMD_Design_System_Taller_Constructivo_v2.md).
Tokens entram via bloco `@theme` do Tailwind v4 em `src/index.css`:

- **Cor**: `sun` (accent primário, amarelo `#F9B907` — **nunca azul**, o doc
  é explícito sobre isso), `ochre`/`vermilion`/`terracotta`/`ocean`/`teal`/
  `bone` (paleta constructive), `ink` (quase-preto). Superfícies:
  `bg`/`canvas`/`surface`/`surface-2/3/4`. Texto: `fg`/`fg-secondary`/
  `fg-muted`/`fg-disabled`. Semânticas: `success`/`warning`/`danger`/`info`
  — deliberadamente separadas da paleta de marca (um swatch vermelho do
  usuário não pode parecer um erro de sistema).
- **Raio**: `xs`(3px)/`sm`(5px)/`md`(7px)/`lg`(10px)/`brand`(12px) —
  geometria quase-quadrada por padrão (chrome de editor), nada de
  `rounded-2xl` genérico de SaaS.
- **Tipografia**: `font-ui` (IBM Plex Sans) / `font-mono` (IBM Plex Mono),
  self-hosted via `@fontsource/ibm-plex-sans`/`-mono` — **não** Google
  Fonts. Isso importa aqui especificamente: uma sessão anterior já tinha
  removido uma dependência de rede de fonte por deixar o app lento/frágil
  pra carregar; usar um pacote que empacota os arquivos localmente resolve
  visual E robustez ao mesmo tempo.

**Regra**: componentes consomem classes Tailwind geradas pelos tokens
(`bg-surface-2`, `text-fg-muted`, `bg-sun`...), nunca hex cru
(`bg-[#2C2C2C]`). Se precisar de uma cor nova, ela entra no `@theme` — não
direto no componente.

## Convenções importantes para manter consistência

- **Posicionamento da imagem/overlay/pincel tem UMA fonte de verdade:**
  `getContainedRect`/`getContainScale`/`getScaledRect` em
  `features/frame/utils/containedRect.ts` — funções puras, testadas.
  `RecolorFrame.tsx` mede o **container** (não o `<img>`) via
  `ResizeObserver`, mantém um estado `zoom: "fit" | number` (`"fit"` usa
  `getContainScale`, um número explícito é zoom real do usuário — `1` =
  pixel natural = "100%"), computa `rect` uma vez via `getScaledRect`, e
  passa esse MESMO objeto pra `RecolorCanvas` (base + overlay `<img>`) e
  pra `BrushOverlay` (`<canvas>`).
  **Antes disso os três tinham lógica de posicionamento independente**
  (`max-width/max-height:100%` implícito no `<img>` base, `w-full h-full` +
  `object-fit:contain` no overlay, `getBoundingClientRect()` próprio no
  canvas) — três formas distintas de responder "onde a imagem está", fáceis
  de divergir sempre que a proporção da imagem não batia com a do frame. Foi
  exatamente isso que causou o bug relatado de "seleção desalinhada com a
  imagem" (ver `findings.md`). **Qualquer camada nova que precise se
  posicionar sobre a imagem deve receber `rect` como prop, não recalcular
  por conta própria.**
- **Resolução de trabalho da máscara/overlay = resolução natural da imagem**
  (`naturalWidth` × `naturalHeight`), não o tamanho exibido em tela.
- **Codificação de marcadores no PNG enviado ao Python**: verde puro
  `(0,255,0,255)` = foreground (valor 1), vermelho puro `(255,0,0,255)` =
  background (valor 2), resto transparente (alpha 0). Essa é a "API" entre o
  frontend e o script Python — se um dos lados mudar a codificação, o outro
  quebra silenciosamente.
- **Clique esquerdo = FG, clique direito = BG** (`BrushOverlay.onDown`, via
  `e.button === 2`). O menu de contexto do botão direito é desabilitado
  propositalmente para isso funcionar.
- **Debounce de 120ms** (`DEBOUNCE_MS` em `RecolorFrame.tsx`) entre parar de
  pintar e disparar a chamada de segmentação, para não spammar o subprocesso
  Python a cada frame de `pointermove`.
- **Todas as chamadas de segmentação hoje reprocessam a imagem inteira do
  zero** (novo processo Python por chamada) — não há estado incremental no
  backend. Isso é aceitável para o baseline atual, mas é um ponto de atenção
  de performance ao trocar para Higra (idealmente construir a hierarquia uma
  vez por imagem e só reprocessar os marcadores).
- **`imageData.src` é sempre uma `data:` URL**, nunca `file://` — tanto o
  diálogo nativo do Electron (`electron.cjs dialog:openImage`) quanto o
  fallback de navegador (`FileReader.readAsDataURL`) produzem `data:`.
  `file://` já causou um bug real (ver `findings.md`): o Chromium bloqueia
  carregar `file://` como sub-recurso de uma página `http://localhost`. Não
  reintroduza `file://` nesse caminho.
- **`electron.cjs` desabilita aceleração de hardware** (`app.disableHardwareAcceleration()`)
  e só mostra a janela depois de `ready-to-show`. Isso ataca uma causa
  possível de tela branca no Electron no Windows (GPU/driver), mas **não foi
  essa a causa raiz confirmada** — foi um loop de reload Vite↔Electron (ver
  próximo ponto e `findings.md`, Sessão 3). Mantido como boa prática mesmo
  assim.
- **Nunca aponte `app.setPath("userData", ...)` (ou qualquer diretório que o
  Electron escreve em runtime) para dentro da raiz do projeto.** Foi
  exatamente isso que causou o loop de reload que parecia "tela branca
  piscando": Chromium reescreve cache/sessão o tempo todo, o Vite observa a
  raiz do projeto por padrão, e cada escrita virava um reload. `electron.cjs`
  agora usa o diretório padrão do Electron; `vite.config.js` também ignora
  `**/user_data/**` e `**/.dist/**` como camada extra de proteção.
- **DevTools**: `Menu.setApplicationMenu(null)` remove os atalhos padrão do
  Electron (Ctrl+Shift+I, F12, Ctrl+R...). `electron.cjs` registra
  manualmente F12/Ctrl+Shift+I via `before-input-event` e abre o DevTools
  automaticamente ao carregar — tire o auto-open antes de uma
  demo/apresentação (está lá só pra facilitar debug agora).
- **`preload.cjs` NUNCA deve fazer `require()` de módulos Node além de
  `"electron"`** (nada de `fs`, `os`, `path`, `child_process`). A
  `BrowserWindow` usa `sandbox: true` (explícito em `electron.cjs`), e
  preload sandboxed simplesmente não tem esses módulos disponíveis —
  `require()` deles derruba o script inteiro sem avisar na tela, só no log
  ("Unable to load preload script... module not found"), e por tabela
  `window.electronAPI` nunca é criado. Qualquer nova feature que precise
  tocar disco/spawnar processo: implemente em `electron.cjs` atrás de um
  `ipcMain.handle(canal, ...)` novo, e só chame esse canal do preload via
  `ipcRenderer.invoke(canal, ...)`. Ver `findings.md`, Sessão 4, pro caso real
  que isso já causou (segmentação inteira quebrada).
- **Erro de render não derruba mais a árvore inteira em silêncio**:
  `main.tsx` envolve `<App/>` num `ErrorBoundary` (`src/components/ErrorBoundary.tsx`).
