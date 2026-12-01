# Roadmap de evolução do app (planejamento de TCC)

> Registro da sessão de planejamento de 2026-08-13. Objetivo: decidir o que
> o app precisa ganhar pra virar um TCC sólido, e em que ordem construir isso
> sem travar em dependências cruzadas. Leia depois de
> [`findings.md`](./findings.md) (estado atual real, inclusive o progresso
> desta implementação sessão a sessão) e
> [`research-context.md`](./research-context.md) (de onde vêm os conceitos
> citados aqui, como o artigo de Rauber/Falcão/Spina/de Rezende 2013).
>
> **Status**: Fase A ✔️ (Sessão 8), Fase B ✔️ (Sessão 9) e Fase C ✔️ (Sessão
> 10 + correções e SAM verificado na Sessão 11 — precisa de `pip install
> pip-system-certs` nesta máquina pro download de pesos funcionar, ver
> `findings.md`/`eval/README.md`). Próxima: Fase D.

## Por que este documento existe

O usuário está com receio de que o TCC "pareça pobre" numa banca. Conclusão
da conversa: o risco não é falta de funcionalidades — é o trabalho não expor
uma pergunta de pesquisa respondida com dado. O app já tem lastro acadêmico
incomum pra um TCC (grant STIC-AmSud real, pesquisadores nomeados, recorte
artístico documentado). O que falta é **uma seção de avaliação com números**,
não mais telas. Por isso o plano abaixo prioriza dois "diferenciadores-âncora"
(seção 3) antes de qualquer polimento de produto.

## 1. Decisões fechadas nesta sessão

Registrar aqui pra sessões futuras não reabrirem essas discussões:

- **Sem Firebase Auth / login.** Motivo do usuário: nenhum real hoje (app é
  local-first, single-user). Mantido só um campo `author` (texto livre, sem
  autenticação) no formato de projeto, pra não fechar a porta se colaboração
  entre as instituições do GiMMD virar necessidade real no futuro.
- **Ideia de assistente local (Ollama + VLM) sobre Torres-García/pintura**
  fica registrada como visão de longo prazo, não fundação. Se for construída:
  modelo de visão pequeno rodando local (ex. Qwen2-VL/Qwen3-VL, testado na
  literatura como bom em identificar autor/período/estilo de pinturas) +
  RAG sobre os textos que o projeto já tem (PDF do GiMMD, material de
  pesquisa de museu), porque um VLM cru tende a alucinar sobre um artista de
  nicho relativo como Torres-García. **Fora do escopo do TCC** — item de
  pós-TCC.
- **Ferramentas voltam a ser 6 distintas**: Select (marcador FG/BG pra
  segmentação), Brush (pintar cor de verdade numa camada), Eraser (apagar
  pintura de uma camada), Magic/Auto Segment, Zoom, Pan. Isso reabre a fusão
  Select+Brush feita na Sessão 6 (`findings.md`) — na época fazia sentido
  porque não existia motor de recolor real; agora que camadas + recolor
  existem (Sessão 7), a distinção volta a fazer sentido e bate com o que o
  design doc já preveria na "beginner surface" (§33).
- **Atalhos: híbrido Blender + Photoshop.** Scroll = zoom, clique do meio +
  arrastar = pan (convenção Blender), Space+arrastar = pan temporário
  (funciona nos dois mundos), teclas únicas por ferramenta (V/B/E/M...,
  convenção Photoshop, já na tabela do design doc §24 — só a parte de
  zoom/pan muda).
- **Sidebar direita muda de conteúdo por ferramenta ativa**, não só por aba
  clicada manualmente: Select → Layers; Brush → Palette + Layers; Bake fica
  sempre visível (não escondido atrás de aba), por ser a ação que fecha o
  loop do app.
- **"Duas telas" (pedido do orientador)** resolvido reaproveitando o padrão
  `CompareView` que o design doc já especifica (§31: split/lado-a-lado/
  overlay) — implementado como toggle opcional entre visão de Seleção e
  visão de Pintura/Resultado, não como split permanente.
- **Paleta Torres-García** vira dois presets, não um: "Constructive Early"
  (primárias puras — vermelho/amarelo/azul) e "Constructive Late" (terrosos/
  cinzas baços das fases tardias), com color picker completo (design doc
  §10.2) pra escolha livre por cima.
- **Diferenciadores-âncora do TCC escolhidos: opção 2 (comparação Higra vs.
  SAM) como principal, opção 3 (recolor preservando textura) como
  secundário.** Detalhados na seção 3.

## 2. Em aberto (retomar quando houver resposta)

- Formato de avaliação do TCC (defesa com demo ao vivo? artigo escrito?
  o que o orientador espera ver?) — muda quanto peso dar pra seção de
  avaliação quantitativa vs. polimento de produto.
- Decomposição intrínseca (recolor preservando textura, opção 3): decidir
  entre método clássico determinístico (Ordinal Shading, rápido, sem GPU,
  alinhado com a filosofia determinística que o projeto já adotou pro motor
  de recolor atual) vs. modelo de diffusion (RGB↔X/IC-Light, mais pesado,
  mais generativo, precisa GPU). Recomendação registrada: começar pelo
  método clássico.

## 3. Os dois diferenciadores-âncora

### 3.1 Comparação Higra vs. SAM2/SAM3 (prioridade 1)

**O que já existe pra aproveitar:** o app já implementa o padrão de
interação de marcador positivo/negativo (`BrushOverlay.tsx`/`useBrush.ts`) —
é literalmente o mesmo formato de prompt que SAM2/SAM3 aceitam (pontos
positivos/negativos), então a UI muda pouco.

**O que precisa ser construído:**

1. Backend Higra de verdade, substituindo o placeholder Sobel+watershed em
   `segment_cli.py` (o comentário no código já pede isso). Construir a
   hierarquia **uma vez por imagem** (não reprocessar do zero a cada
   marcador, que é como o backend funciona hoje) e cortar por nível/marcador
   depois — ver nota de performance em `architecture.md`.
2. Segundo backend usando SAM2 (ou SAM3) via `transformers`, aceitando o
   mesmo formato de marcador.
3. Modo de comparação na UI, reaproveitando `CompareView` (ver decisão
   acima): mesma imagem, mesmo conjunto de marcadores, os dois resultados
   lado a lado.
4. **Harness de avaliação quantitativa** — o que realmente vira seção de
   TCC: métrica de "cliques até atingir qualidade aceitável" (IoU contra
   máscara de referência), a mesma metodologia do artigo seminal já citado
   em `research-context.md` (Rauber/Falcão/Spina/de Rezende 2013). Precisa
   de um pequeno conjunto de imagens de teste com máscara de referência
   (pode ser um subconjunto de obras/reproduções do próprio Torres-García) e
   um script que roda os dois métodos e registra cliques × IoU.

**Por que isso resolve o medo do "pareça pobre":** vira uma pergunta de
pesquisa fechada com número, não opinião — "método X precisou de N cliques
em média pra atingir IoU>0.9, método Y precisou de M" — e está diretamente
ancorado na literatura que o próprio grant já cita.

### 3.2 Recolor preservando textura de tinta (prioridade 2)

**Problema real, não estético:** o motor atual (`recolor.ts`) já preserva
luminosidade por pixel ao deslocar o matiz (Sessão 7), mas isso é uma
aproximação que degrada em trocas de cor grandes — luminância sozinha não
separa "isso é textura da pincelada" de "isso é o pigmento".

**Solução tecnicamente correta:** decomposição intrínseca — separar a
imagem em *albedo* (cor base do pigmento) e *shading* (luz/sombra/relevo da
superfície), recolorir só o albedo, remultiplicar o shading original por
cima sem tocar nele. Preserva a textura exatamente, não importa o quão
grande a mudança de cor.

**O que precisa ser construído:**

1. Decompor a imagem em albedo/shading uma vez (método clássico —
   ver "Ordinal Shading" — mantém a filosofia determinística/sem-GPU que o
   projeto já escolheu pro motor de recolor; ver item em aberto acima).
2. Motor de recolor v2: aplicar a troca de cor no canal de albedo, recombinar
   com o shading intocado.
3. Comparação qualitativa (antes/depois) contra o motor atual — mais fraco
   que a métrica de cliques×IoU da seção 3.1, mas ainda reforça a seção de
   avaliação, especialmente se acompanhado de um pequeno teste de preferência
   com poucas pessoas ("qual versão parece mais natural").

## 4. Backlog geral (fora dos dois diferenciadores-âncora)

Organizado por tema, não por prioridade — a ordem de execução real está na
seção 5.

**Shell/UX**
- Reconciliar Select/Brush/Eraser/Magic como ferramentas distintas
- Sidebar direita contextual por ferramenta ativa
- Atalhos Blender+Photoshop (scroll zoom, meio-clique pan)
- Menu completo na topbar (File/Edit/Image/Selection/Layer/Analysis/View/Help)
  — hoje é só um hambúrguer sem função
- Modo de comparação (Seleção vs. Pintura/Resultado), reaproveitando
  `CompareView`

**Projeto/persistência**
- Formato `.jotg`: bundle (zip) com `manifest.json` (título, autor, data,
  versão de schema), imagem-fonte **embutida** (não caminho de arquivo — tem
  que ser compartilhável entre máquinas/instituições), `layers/` (máscara
  PNG + JSON de cor/intensidade/blend por camada), `palette.json`,
  `provenance.json` (método de segmentação usado, parâmetros, versão —
  o que dá valor de reprodutibilidade acadêmica ao arquivo), `thumbnail.png`
- Tela Home/menu: Novo, Abrir projeto, Recentes (lendo thumbnails de
  `.jotg`) — sem login, tudo local
- Salvar/carregar `.jotg` de verdade (hoje `projectService.ts` nem existe)

**Cor**
- Presets "Constructive Early"/"Constructive Late" na paleta
- Color picker completo (popover, já especificado no design doc §10.2)

**Fora do escopo do TCC (registrar, não construir agora)**
- Assistente local Ollama/VLM sobre Torres-García
- Undo/redo real
- Operações booleanas de seleção (união/subtração/interseção)
- Pan arrastando o canvas de verdade
- i18n

## 5. Ordem de execução recomendada

A ordem segue dependência técnica, não importância — cada fase deixa a
próxima mais barata.

### Fase A — Reestruturação de base (pequena, destrava o resto)
1. Separar Select/Brush/Eraser/Magic como ferramentas distintas + tipos
2. Sidebar direita contextual por ferramenta
3. Atalhos híbridos (scroll zoom, meio-clique pan)
4. Menu completo na topbar (mesmo que a maioria dos itens fique desabilitada
   por enquanto — o objetivo é o esqueleto de navegação existir)

*Por que primeiro:* tudo daqui pra frente (comparação, recolor v2) precisa
de um lugar coerente na UI pra aparecer; sem isso cada feature nova vira
mais uma gambiarra em cima da UI atual.

### Fase B — Persistência (`.jotg` + tela de projetos)
5. Definir e implementar o schema `.jotg`
6. Salvar/carregar projeto local
7. Tela Home com Recentes

*Por que aqui:* a partir daqui, cada teste/experimento da Fase C pode ser
salvo como projeto de referência — importante pra montar o conjunto de
imagens de teste da avaliação quantitativa.

### Fase C — Diferenciador-âncora 1: Higra vs. SAM (prioridade do TCC)
8. Higra real no backend (hierarquia construída uma vez por imagem)
9. Backend SAM2/SAM3 como segunda opção, mesmo formato de marcador
10. Modo de comparação na UI (`CompareView` reaproveitado)
11. Harness de avaliação (cliques × IoU) + conjunto de imagens de teste
12. Slider de nível de hierarquia (quase gratuito uma vez que a hierarquia
    real do Higra já existe da etapa 8)

*Por que aqui:* é a peça que efetivamente vira "seção de resultados" do
TCC — deve ficar pronta com folga antes do prazo de entrega, não ser deixada
pro fim.

### Fase D — Diferenciador-âncora 2: recolor preservando textura
13. Decomposição albedo/shading (método clássico determinístico)
14. Motor de recolor v2 usando a decomposição
15. Comparação qualitativa v1 (hue-shift) vs. v2 (intrínseco)

*Por que depois da Fase C:* é tecnicamente mais arriscado (decomposição
intrínseca de qualidade é mais difícil de acertar que trocar backend de
segmentação) e rende uma seção de avaliação mais fraca (qualitativa, não
uma métrica limpa como cliques×IoU) — não deveria bloquear a entrega do
diferenciador principal se o tempo apertar.

### Fase E — Polimento (se sobrar tempo antes da entrega)
16. Presets de paleta Torres-García + color picker completo
17. Undo/redo
18. Pan arrastando o canvas de verdade
19. Operações booleanas de seleção

*Não bloqueia a defesa do TCC* — é o que dá acabamento de produto, mas as
Fases C e D já sustentam a argumentação de pesquisa sozinhas.

---

**Nota de escopo:** se o prazo do TCC apertar, o corte recomendado é: Fase A
e B são pré-requisito de qualquer coisa (não dá pra cortar); Fase C é
inegociável (é a seção de avaliação); Fase D pode ficar só no nível
qualitativo (mostrar antes/depois sem terminar a decomposição perfeita) ou
ser adiada pra pós-TCC se necessário; Fase E é inteiramente opcional.

---

## 6. Fase F — Seleção e pintura como um usuário faria (set/2026)

Aberta depois da bateria de reconstrução (`docs/TCC/experimentos/`), quando
o teste de "um clique por área cercada de preto" mostrou que o problema não
é só de medição: os métodos de seleção falham no uso real. Cada item diz o
defeito observado, o que foi feito e como foi medido. Números da tela
inteira de *Cidade construtiva* (256 áreas), usuário simulado em loop
fechado (`experimento_usuario.py`), confirmados clique a clique no app real
via Playwright (`playwright/dirigir_app.cjs`).

- [x] **F1. Verdade de referência robusta.** A verdade por limiar de L\*
      vazou pela linha do anel do sol (face + cinco raios) e fundiu o lado
      direito da tela numa área só (linhas marrons, não pretas). Trocada por
      um detector de cristas (Sato) — topologia do filtro, espessura da
      escuridão real — que mora no backend (`segmentation_io.detect_lines`)
      e é o mesmo para verdade e métodos.
- [x] **F2. Simulador de cliques em loop fechado.** `usuario.py`: clica,
      mede, corrige o maior erro (verde/vermelho), ajusta o pincel à área,
      ignora tiras de 1–2 px, para em IoU 90%. Métrica: NoC@90.
- [x] **F3. HIGRA: linhas pretas dentro da seleção.** Linhas viram barreira
      no grafo e saem do resultado. Face do sol: 100% → 0% de preto
      selecionado; IoU de um clique 0,71 → 0,97.
- [x] **F4. HIGRA: o clique de remover divide a área.** Cada traço semeia só
      o tipo de coisa sob o seu centro e só o lado da linha que apontou.
      Vermelho na boca: 8 203 px de face perdidos → 0.
      **Tela inteira: NoC@90 8,05 → 2,89; um clique basta em 18% → 75%.**
- [x] **F5. SAM2 não enche a área.** Um ponto por traço, sem borda, máscara
      anterior de volta, encaixe nas áreas das linhas.
      **NoC@90 10,31 → 3,36; um clique basta em 2% → 40%.**
- [x] **F6. SAM2 sem indicação de que está rodando.** Barra de status com
      cronômetro ao vivo e "Loading SAM2 model…" no primeiro uso; cursor de
      progresso sobre a tela enquanto o backend responde.
- [x] **F7. SAM2 lento.** Imagem codificada uma vez por sessão (verificado:
      0 pixels de diferença contra recodificar) e aquecimento ao escolher
      SAM2. No app: 0,72 → 0,41 s por chamada, e 150 → 39 chamadas para as
      15 áreas do sol.
- [ ] **F8. Pintura: rampa com mais âncoras.** 7 âncoras: ΔE 5,12 → 4,90 no
      teste por zona. Exige 7 escolhas de cor — só faz sentido com uma
      referência carregada. Não implementado.
- [ ] **F9. Pintura: cor dentro das áreas.** Com as seleções novas a tela
      chega a ΔE 4,32–4,36, praticamente o teto de uma cor por área (4,27).
      Um segundo clique de cor nas áreas grandes leva a 3,92 — é a maior
      alavanca que resta. Depende de F12.
- [x] **F10. Validação ponta a ponta com Playwright.** O app real reproduz a
      simulação exatamente nas 4 condições (HIGRA e SAM2, antes e depois).
- [x] **F11. HIGRA lento: um processo Python novo a cada traço.** Medido
      pelo Playwright: ~4 s por clique no app (24 s no primeiro). Agora um
      worker persistente (`higra_worker.py`) com imagem, linhas e grafo em
      cache, aquecido ao escolher Select: **4,01 → 0,79 s por clique, e o
      primeiro 24,7 → 1,1 s**, mesma seleção (0 px de diferença).
      `RECOLOR_HIGRA_WORKER=0` volta ao processo por traço.
- [ ] **F12. Sub-área dentro de um compartimento.** Com as linhas como
      barreira, um segundo clique verde dentro da mesma área devolve a mesma
      área — não há como marcar "esta metade é mais vermelha". Precisa de um
      modificador (ex.: Alt) que use o watershed sem barreira dentro da área.

- [ ] **F13. Obras sem contorno fechado.** Na *Pintura constructiva* (1930)
      as linhas são pinceladas soltas e quebradas e o detector não fecha as
      áreas (uma área cobre a maior parte da tela). As correções não pioram
      nada ali — sem linha, sem barreira —, mas também não ajudam. Medir
      exige uma verdade anotada à mão para essa obra.
      **Atualização (2026-10-09, E18):** pior do que parecia — as linhas
      soltas *atrapalhavam*: o maior "compartimento" cobria 46–64% da tela e
      o SAM2 encaixava cada clique nele (IoU 0,05 no *Dos hombres*). Agora
      `enclosing_lines_cached` só usa as linhas quando o maior compartimento
      é < 25% da tela: IoU 0,66 e ΔE 9,69 → 5,47 na simulação, confirmado no
      app real. Medido com uma intenção por cor no lugar da anotação à mão;
      ver `docs/TCC/experimentos/RESULTADOS-IA.md`.

### Anotações do teste no app real (Playwright)

Coisas que faltaram ou atrapalharam dirigindo o app como um usuário:

- **Recarga do app a cada arquivo gravado** em `docs/` ou `src/backend/` (o
  Vite recarrega a página inteira e o trabalho volta à tela inicial).
  Corrigido em `vite.config.js`.
- **Sem atalho para limpar a seleção** (Esc ou Ctrl+D). Só pelo menu ou
  pelo botão ↺ do inspetor, que só aparece com uma seleção ativa.
  Corrigido: Esc e Ctrl+D limpam (menu e diálogo abertos têm prioridade
  sobre o Esc); o menu e o botão ↺ anunciam o atalho.
- **A seleção quase não aparece** sobre cinza médio: azul-oceano a 35% some
  (uma seleção de 831 px ficou praticamente invisível). Falta um contorno.
  Corrigido: contorno em dois tons (claro por dentro, escuro por fora,
  `SelectionOutline.tsx`), calculado na resolução da tela para uma seleção
  fina não virar tracejado.
- **A barra de contexto corta a dica** ("Drag to add · Righ…") quando os
  candidatos do SAM2 aparecem, em 1280 px de largura. Corrigido: a dica tem
  várias redações e mostra a mais longa que cabe inteira, nunca um pedaço.
- **O onboarding manda "right-drag just outside it"** — com as linhas como
  barreira isso deixou de ser necessário; um clique dentro basta.
  Corrigido: o passo 1 ensina o clique dentro, o clique direito só para
  remover, e que clicar numa linha seleciona o desenho.
- **Selecionar as linhas não é descobrível**: clicar em cima de uma linha
  seleciona a armadura, mas nada na interface diz isso. Corrigido: o worker
  do Higra devolve as linhas no aquecimento, e parar o cursor ~300 ms sobre
  uma linha mostra "Black line · click selects the drawing" (só no Higra —
  o SAM2 encaixa nas áreas em vez disso).
- **"RGB" na barra de status** para uma imagem em preto e branco.
- **Projetos com muitas camadas não abriam** ("The source image cannot be
  decoded"): as máscaras eram decodificadas todas de uma vez. Com 255
  camadas (uma por área da *Cidade construtiva*) o Chromium desistia; com 20
  não. Corrigido em `App.tsx`: uma máscara de cada vez (~13 s para 255).
- **O Auto Segment usa o critério errado.** A bateria (RESULTADOS.md §3)
  mediu que `watershed_hierarchy_by_dynamics` corta a tela em uma região de
  ~99% e N−1 manchas; com 8 regiões, um clique seleciona 100% da tela
  (captura em `docs/TCC/tcc-completo/figuras/app/11b-*`). O corte por
  dinâmica *parece* seguir o desenho porque os mínimos profundos são as
  próprias linhas. Voltar a `by_area` é uma linha em
  `higra_segment_cli.run_hierarchy` — aberto, aguardando decisão.
  **Resolvido (2026-10-13):** voltou a `by_area`, decidido pelo usuário ao
  pedir "a pintura já dividida em partes para escolher". Medido de novo
  como peças clicáveis: com dinâmica, a maior região cobre 99,6–99,8% da tela
  nas quatro obras testadas; por área, 2–4% com 120 peças. O controle virou
  "Pieces" (10–200, padrão 80), e o By names subdivide o resto sem nome do
  mesmo jeito.
- **O primeiro uso do SAM2 custa 24–28 s** (carregar o modelo). Agora é
  avisado e antecipado ao escolher o método; poderia começar ao abrir a
  pintura, ao custo de memória de GPU mesmo quando o SAM2 não for usado.
