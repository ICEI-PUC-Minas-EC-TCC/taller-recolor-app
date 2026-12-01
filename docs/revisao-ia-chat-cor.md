# Revisão: IA conversacional para colorir pinturas em cinza

> Leitura do catálogo de 13/10/2026 ("Biblioteca de artigos: GPT-6, SAM 3 e
> colorização de pinturas", 32 PDFs + 9 complementos), com um objetivo: extrair
> **métodos que sirvam ao chat de cor do Taller** — o especialista descreve as
> cores ("o casaco é um degradê laranja→verde", "estas manchas são da mesma
> tinta"), a IA entende, e o app pinta com conta exata sobre o cinza.
>
> Lido junto com o que já medimos: [`TCC/experimentos/RESULTADOS-IA.md`](./TCC/experimentos/RESULTADOS-IA.md)
> (E18–E19), E20 (semente do especialista, preparado e não executado) e E21
> (degradê calculado, abaixo). Complementa a revisão clássica de
> [`TCC/revisao-bibliografica-colorizacao-por-valor.md`](./TCC/revisao-bibliografica-colorizacao-por-valor.md).

## 1. Conferência do catálogo

O catálogo foi conferido artigo a artigo, porque esse tipo de lista às vezes traz
referências que não existem.

- **31 dos 32 itens existem.** Tabela completa na seção 6.
- **Tarot-SAM3 (arXiv 2604.07916) foi retirado pelo autor** em 04/08/2026 (v2 é um
  esboço de 1 KB). Não citar.
- **"Statuario-40k" não foi encontrado.** A busca só devolve outros trabalhos de
  SAM em patrimônio cultural. Não citar sem a referência exata.
- **Nenhum artigo avalia GPT-6 + SAM 3 juntos.** O catálogo diz isso, e a busca
  confirma. O mais próximo continua sendo o relato técnico da Roboflow.

## 2. O que a literatura diz, em sete regras

Artigos de linhas diferentes chegam às mesmas regras. Cada uma vem com a fonte e
com o que já medimos aqui.

**R1. O modelo de linguagem escolhe e planeja; quem desenha a máscara e pinta é
outro módulo.** Seg-Agent (Qwen2.5-VL + SAM2), os vencedores do MeViS-Text
(Gemini → SAM3-agent → verificador) e o próprio SAM 3 Agent separam os papéis.
O Seg-Agent chega a 70,6 gIoU **sem treino**, empatando com métodos treinados
(Seg-Zero, 70,0), com 3 a 5 chamadas por pedido. *Aqui:* E18 mostrou o mesmo
na prática. O LLM desenhando caixas não ganha do HIGRA; o recorte tem que ser
de outro.

**R2. Para o LLM escolher regiões, as regiões vão desenhadas e numeradas na
imagem (Set-of-Mark).** Com marcas, o GPT-4V superou um modelo treinado de
referência (75,6 contra 67,2 mIoU no RefCOCOg). Regras práticas do artigo:
- número **e** contorno juntos funcionam melhor que só um dos dois (89,2% contra
  84,4% de recall);
- regiões ordenadas da menor para a maior;
- número no ponto mais interno de cada região (transformada de distância);
- marcas amontoadas confundem o modelo.

O maior gargalo medido foi a **qualidade das regiões candidatas**: usar as
máscaras corretas rende +14,5 mIoU. *Aqui:* os recortes do E19 já seguem o
Set-of-Mark. O que falhou ali foi a pergunta (pedimos matiz a quem só vê
cinza), não o formato.

**R3. A cor final mantém o L\* do cinza; o método só decide o matiz.** É o caso
do iColoriT (prevê só *ab*), do laço de cor (concatena o L original) e do Control
Color (substitui o L reconstruído pelo L de entrada). É o princípio do Value Ramp,
e é o que torna o resultado aceitável para patrimônio: luz, sombra e textura da
obra não mudam.

Os métodos generativos guiados por texto (MT-Color, SketchDeco, DiffColor,
L-CAD, MagicColor, ColorizeDiffusion) **redesenham** a imagem. A revisão de
colorização por linguagem mostra que eles variam muito conforme a semente
aleatória. O MT-Color precisa de 18 GB de VRAM e 68 s por imagem; o SketchDeco
admite perda de fidelidade de cor em regiões pequenas. **Não servem como motor
do Taller.** No máximo, como comparação no TCC.

**R4. Cor indicada pelo usuário precisa de um limite.** No artigo do laço de cor,
uma dica pontual vaza para áreas parecidas ("color collapse"). Restringir a dica a
um laço desenhado pelo usuário equivale a **4,18 dicas pontuais e economiza 30% do
tempo**; 85,7% dos participantes preferiram assim. *Aqui:* toda instrução de cor
vale dentro de uma seleção ou camada, como o app já faz. O chat não deve aplicar
cor "na pintura toda".

**R5. Tom igual com cor diferente é o caso difícil, e todo mundo confirma.**
- O iColoriT escreve isso como limitação: sem rótulo semântico, ele *"não distingue
  objetos próximos com a mesma intensidade de cinza"*.
- L-CoIns e a revisão de colorização por linguagem mostram que os modelos aprendem
  a correlação "claro = amarelo" e erram ("cenoura vira inhame").
- *Aqui:* o E19 mediu exatamente isso no GPT. Sem a cor vinda de fora, ele agrupa
  pelo tom e responde "cinza" para o que é marrom.
- Consequência: **o matiz tem que vir do especialista** (cor dita ou cor de uma
  mancha-semente), e a semântica do LLM só é útil para **propagar** esse matiz
  para onde o tom engana. É o desenho do E20.

**R6. Um plano explícito e editável é melhor que atenção implícita.** O LUCSS
(segmentar → legendar → o usuário edita a legenda → colorir) descobriu que
descrições longas falham com atenção implícita e passou a mapear frase→instância
**explicitamente**, por template. O UniColor faz texto, traço e exemplo virarem a
mesma coisa: **pontos de dica**, uma representação intermediária única.
*Aqui:* o chat não deve pintar direto. Ele **escreve e altera um "Plano de cor"**
visível (região → tipo → cores) que o especialista também pode editar à mão, e o
motor executa o plano.

**R7. O sistema pode dizer onde a próxima dica rende mais.** O GuidingPainter
prioriza as regiões em que o modelo mais precisa de dica e reduz o número de
interações. *Aqui:* o chat pode pedir "marque a cor da mancha 7"; é por ela que o
tom mais erra.

## 3. O E21: a conta do degradê, validada antes do chat

Antes de qualquer token, implementamos o degradê pedido ("laranja→verde") como
extensão do Value Ramp (`docs/TCC/experimentos/gradiente.py`). O pixel mantém o
L\*, e o matiz vem de duas rampas misturadas pela posição. A posição é dada por
uma direção ou por dois pontos com distância medida por dentro da região.

| Teste (ΔE na região, com as cores certas) | Uma rampa | Degradê |
|---|---:|---:|
| Degradê sintético laranja→verde (Homem, maior região) | 10,35 | **3,14** |
| Regiões reais do Pizzicagnolo (melhor direção) | 4,03 | 4,01 |
| Regiões reais do Dos hombres (melhor direção) | 4,56 | 4,67 |

**A conta funciona** (3× melhor num degradê de verdade). **Estas duas obras não
têm degradês:** uma variação suave no espaço explica, em média, 10% da cor de
cada região (no máximo 40%). Torres-García pinta por manchas justapostas, então
o degradê é uma ferramenta para quando o especialista *diz* que há degradê, não
um modo padrão.

## 4. A arquitetura que sai disso

```
especialista (texto)        ┌──────────── Plano de cor (visível, editável) ────────────┐
   │                        │ casaco    → degradê   laranja #D9822B → verde #5E8C4A, ↓  │
   ▼                        │ chapéu    → mesma tinta do casaco (grupo)                 │
 LLM (planeja) ── edita ──▶ │ fundo     → faixas por tom, k=3: ocre / terra / cinza     │
   │  ▲                     │ manga dir → tinta A nas manchas 3,5; B nas 7,9 (sementes) │
   │  │ imagem com peças    └───────────────────────────┬───────────────────────────────┘
   │  │ numeradas (SoM)                                 ▼
   ▼  │                                   motor determinístico do app
 ferramentas do app ───────────────────▶  (Value Ramp, degradê E21, faixas por tom)
 listar_pecas · selecionar · unir ·        L* do cinza preservado (R3)
 separar_por_tom · degradê · semente            │
                                                ▼
                                   prévia na tela → aceitar / desfazer / ajustar
```

Uma regra por componente:
- **LLM:** só interpreta a frase e propõe ou edita o plano (R1, R6). Nunca vê nem
  decide a cor sozinho (R5).
- **Seleção por linguagem** ("o casaco e o chapéu"): peças do HIGRA, By names ou
  SAM, numeradas no padrão Set-of-Mark (R2), num laço de 3 a 5 chamadas como o
  Seg-Agent.
- **Cor:** vem das palavras do especialista ("laranja" → hex proposto, que ele
  ajusta) ou de uma mancha-semente. É sempre restrita a uma seleção (R4).
- **Assistência ativa:** o chat sugere a próxima mancha a marcar (R7).

## 5. Testes antes de gastar tokens, do mais barato ao mais caro

| # | Teste | Custo | Pergunta que responde |
|---|---|---|---|
| T1 | **Curva de sementes** no protocolo do iColoriT: ΔE contra nº de manchas marcadas pelo especialista (1, 2, 3, 5) por região, propagando por tom e com o teto | 0 (local) | Quantas cores o especialista precisa dar por região; quanto o tom sozinho já resolve |
| T2 | **Frase → plano**: frases reais de especialista (escritas por você) e o plano esperado; mede-se se o LLM gera o plano certo | centavos (só texto) | O LLM entende o especialista? |
| T3 | **Seleção por linguagem com SoM**: "o casaco e o chapéu" → ids das peças; acerto contra a intenção | ~US$ 0,03 por pedido | O laço Seg-Agent funciona em pintura? |
| T4 | **E20, semente semântica** (já preparado) | ~US$ 1,50 | O LLM propaga a cor melhor que o tom onde o tom engana (R5)? |
| T5 | Chat no app real, dirigido como humano (Playwright) | depende do uso | O fluxo inteiro, com prévia e desfazer |

T1 não gasta nada e define o tamanho do problema. T2 e T3 testam a parte em que os
artigos dizem que o LLM é bom (entender a frase e escolher entre peças
numeradas), e não a parte em que já sabemos que ele falha (ver cor no cinza).

### Resultado do T1 (2026-10-13, `curva_sementes.py`)

Nas 16 regiões grandes do E19, com as cores certas (o especialista perfeito),
ΔE na região:

| Fluxo | Pizzicagnolo | Dos hombres |
|---|---:|---:|
| Pintar a partir de sementes, propagando pelo tom: 1 / 3 / 5 manchas | 4,98 / 4,68 / 4,36 | 5,19 / 4,86 / 4,78 |
| Idem, propagando pela cor real (teto): 1 / 3 / 5 | 4,98 / 4,24 / 3,79 | 5,19 / 4,57 / 4,35 |
| **Rampa da região** (três valores: sombra, meio-tom, luz) | **4,03** | **4,56** |
| Rampa + **corrigir** as 5 manchas que a prévia errou mais (cada uma vira camada) | **3,59** | **4,20** |
| Idem + a **melhor propagação possível** dessas 5 cores | 3,50 | 4,11 |

O que isso decide:

1. **A melhor forma de o especialista dar cor é descrever a rampa da região**
   ("sombras em terra, meio-tom ocre, luzes quase brancas"). As três âncoras
   já capturam tintas diferentes em faixas de tom diferentes, e um punhado de
   sementes não chega lá. É a prática de ateliê dos três valores.
2. **Depois, corrigir onde a prévia erra** traz quase todo o ganho que resta
   (−0,44 e −0,36).
3. **Propagar as correções, mesmo com propagação perfeita, só acrescenta −0,09.**
   É o máximo que o E20 poderia mostrar, então **o E20 foi cancelado**
   (economia de ~US$ 1,50). A semântica do LLM não entra na propagação de cor.
4. Marcar primeiro as cores mais diferentes, sem a prévia, não é a estratégia
   certa: com propagação por tom, foi pior que sementes sorteadas (4,36 contra
   4,17).

**O chat de cor fica, então, com dois trabalhos, ambos de linguagem:**
- **frase → rampa por região:** "o casaco: sombras terra, meio-tom ocre, luzes
  brancas" → três cores numa região selecionada (T2);
- **frase → correção local:** "a mancha 7 é vermelha", "a manga direita é mais
  verde" → uma camada com a nova cor (T2/T3).

O degradê (E21) fica como terceira ferramenta, para quando o especialista diz
que há degradê.

### Resultado do T2 (2026-10-13, `llm_plano.py` + `avaliar_t2.py`)

16 frases (8 por obra) escritas olhando as pinturas coloridas, com o gabarito
fixado antes das chamadas (`ia/t2/frases.json`). Cada frase foi enviada sozinha,
3 vezes, ao GPT-6 Astra (só texto, esforço low): 48 chamadas, **US$ 0,70**.

| Medida | Resultado |
|---|---|
| Ação certa (rampa, correção, degradê, agrupar, ajuste, pergunta) | **44/48** pelo gabarito; 47/48 descontando a h3 (abaixo) |
| Região certa | **48/48** |
| Hex do especialista preservado exatamente, no campo certo | **12/12** |
| Cor dita em palavras → hex proposto: ΔE até a cor real | **12,9** (as cores-padrão do app: 27,6) |

- **A h3 ("No peito dele tem uma mancha…") recebeu uma pergunta nas 3
  repetições:** "esquerda ou direita?". A frase foi escrita como continuação
  da h2, mas enviada sem a conversa anterior, e com dois homens na pintura a
  pergunta é a resposta certa. O gabarito foi mantido. No app, o histórico da
  conversa vai junto.
- **A h6 ("pinta o homem") recebeu sempre a pergunta certa:** "Qual homem: o da
  esquerda ou o da direita? Quais partes e com quais cores?".
- **Hex é exato; palavras não.** As palavras ainda deixam ΔE ≈ 13, que é
  visível. Parte disso é a própria palavra: "verde-oliva" para persianas que,
  medidas, são marrom-oliva (#534936). Por isso, na interface, cor dita em
  palavras aparece como amostra "proposta" para o especialista conferir; hex e
  conta-gotas entram direto.

**Critério para seguir para a interface: atingido** (hex 100%, ações ≥ 80%).

## 6. Os artigos, um a um

Profundidade de leitura: **T** = texto completo, **R** = resumo e dados
principais. Aplicabilidade ao Taller: **alta**, **média**, **baixa** (exige treino
ou GPU grande, ou altera a obra).

### A. SAM 3, instruções e agentes

| Artigo | Leitura | O que tira daqui | Aplic. |
|---|---|---|---|
| [SAM 3](https://arxiv.org/abs/2511.16719) (Meta, 2025) | R | Conceitos por texto, exemplo visual e SAM 3 Agent. Pesos restritos (acesso pedido em 09/10) | alta |
| [SAM3-I](https://arxiv.org/abs/2512.04585) | T | Instruções compostas: 54,0 contra 41,6 gIoU do agente SAM3+Qwen3-VL-8B, mas exige treino (16 H100) e ajuste ao domínio | baixa |
| [InstructSAM](https://arxiv.org/abs/2605.26102) | R | VLM 2B ligado ao SAM 3, várias instâncias em uma passada. Requisitos de GPU não informados | média |
| ~~Tarot-SAM3~~ (2604.07916) | — | **Retirado pelo autor.** Não citar | — |
| [Seg-Agent](https://arxiv.org/abs/2605.12953) | T | Laço gerar→selecionar (SoM)→refinar, sem treino, 3–5 chamadas; 70,6 gIoU contra 70,0 de método treinado. **Modelo do laço do chat** | **alta** |
| [Few-Shot Seg. meets SAM3](https://arxiv.org/abs/2604.05433) | R | Exemplo e alvo lado a lado no mesmo quadro, SAM 3 congelado. Serve para "ache as manchas parecidas com esta" | média |
| [SAM2→SAM3 gap](https://arxiv.org/abs/2512.06032) | R | Por que prompt geométrico (SAM2) e conceito (SAM3) são paradigmas diferentes. Útil para justificar no texto | apoio |
| [MeViS-Text 1º lugar](https://arxiv.org/abs/2604.00404) | R | Gemini decompõe → SAM3-agent cria a máscara-semente → outro MLLM verifica. Padrão de **verificação** | média |
| [VOS-Agent](https://arxiv.org/abs/2608.12721) | R | Agentes especializados para alvos pequenos e ambíguos (vídeo) | baixa |
| [Key-Frame Reasoning + SAM3](https://arxiv.org/abs/2608.17279) | R | Gemini por API + SAM3 local numa RTX 4090. Arquitetura híbrida nuvem/local parecida com a nossa | média |

### B. LLM e segmentação com raciocínio

| Artigo | Leitura | O que tira daqui | Aplic. |
|---|---|---|---|
| [Set-of-Mark](https://arxiv.org/abs/2310.11441) | T | Regras de marcação (R2): número + contorno, menor primeiro, ponto mais interno; gargalo nas regiões candidatas | **alta** |
| [LISA](https://arxiv.org/abs/2308.00692) | R | Segmentação por raciocínio com token [SEG]; exige treino | baixa |
| [GLaMM](https://arxiv.org/abs/2311.03356) | R | Resposta em texto ligada a máscaras; exige treino | baixa |
| [LENS](https://arxiv.org/abs/2508.14153) | R | Raciocínio + máscara com RL (VLM 3B); exige treino | baixa |

### C. Colorização controlada

| Artigo | Leitura | O que tira daqui | Aplic. |
|---|---|---|---|
| [MT-Color](https://arxiv.org/abs/2505.08705) | T | Máscara + texto por instância, sem vazamento. Generativo: 18 GB, 68 s; dataset GPT-color feito com GPT-4 | baixa (motor) / alta (ideia do texto por região) |
| [SketchDeco](https://arxiv.org/abs/2405.18716) | T | Paleta hex → nome de cor → prompt; sem treino; 30 s numa 4090; perde fidelidade em regiões pequenas | baixa |
| [MagicColor](https://arxiv.org/abs/2503.16948) | R | Várias instâncias de uma vez em line art; generativo | baixa |
| [Control Color](https://arxiv.org/abs/2402.10855) | T | Texto, traço e exemplo; **mantém o L original**; corrige vazamento com as cores vizinhas; edição por região | média |
| [Laço de cor (AAAI 2025)](https://arxiv.org/abs/2412.13469) | T | Dica limitada por laço = 4,18 pontos, 30% mais rápido; **mantém L** (R4) | **alta** |
| [CCC++](https://arxiv.org/abs/2403.11494) | R | SAM para harmonizar a cor por objeto depois da colorização | média |
| [L-CoIns](https://openaccess.thecvf.com/content/CVPR2023/html/Chang_L-CoIns_Language-Based_Colorization_With_Instance_Awareness_CVPR_2023_paper.html) | R | Quebra a correlação luminância↔palavra de cor (R5); PDF bloqueado para leitura automática | média (argumento) |
| [DiffColor](https://arxiv.org/abs/2308.01655) | R | Texto→cor por difusão | baixa |
| [Diffusing Colors](https://arxiv.org/abs/2312.04145) | R | Texto granular + difusão | baixa |
| [Benchmark de colorização por linguagem](https://arxiv.org/abs/2503.14974) | T | Taxonomia, métrica HI-FID, instabilidade por semente aleatória, falha luminância↔cor. **Base para a revisão do TCC** | **alta** (texto) |
| [L-CAD](https://arxiv.org/abs/2305.15217) | R | Aceita descrições parciais (só algumas regiões) | baixa |
| [UniColor](https://arxiv.org/abs/2209.11223) | T | Tudo vira "pontos de dica": representação intermediária única (R6); só a crominância é quantizada | **alta** (ideia) |
| [iColoriT](https://arxiv.org/abs/2207.06831) | T | Propaga dicas; prevê só *ab*; **protocolo de dicas simuladas** (1→200 dicas, PSNR); limitação = tom igual (R5) | **alta** (protocolo T1) |
| [GuidingPainter](https://arxiv.org/abs/2210.14270) | R | Sugere onde dar a próxima dica (R7) | média |
| [TIC](https://arxiv.org/abs/2208.02843) | R | Primeira colorização condicionada a texto | baixa |
| [ColorizeDiffusion](https://arxiv.org/abs/2401.01456) | R | Referência + texto para sketches; generativo | baixa |
| [LUCSS](https://arxiv.org/abs/1808.10544) | T | Segmentar → legendar → **editar a legenda** → colorir; mapeamento explícito por template (R6). **Antecedente direto do chat** | **alta** |
| [Semantic-driven Colorization](https://arxiv.org/abs/2006.07587) | R | Reconhecer o objeto antes de colorir reduz erro | média (argumento) |

### D. Complementos técnicos

| Item | Situação |
|---|---|
| Roboflow, GPT-6 Astra for Segmentation e benchmark | Relatos técnicos. Já replicados aqui (E18) |
| LearnOpenCV, RF-DETR + Astra | Relato técnico; não lido |
| SAM 3 (repositório) | Pesos restritos; acesso pedido |
| SAM3-I e SketchDeco (código) | Exigem treino ou GPU grande; ver acima |
| [Line Art Colorization by Explicit Region Segmentation](https://diglib.eg.org/handle/10.1111/cgf14396) (Pacific Graphics 2021) | Existe. Segmentação explícita "plug-and-play" contra vazamento. Mesma ideia da R4 |
| Statuario-40k | **Não encontrado** |
| Cubo mágico / robótica | Demonstração, sem artigo; fora do escopo |

## 7. No aplicativo (2026-10-13)

O que foi construído, seguindo as regras da seção 2 e o pedido do usuário
("selecionar N áreas com Ctrl+clique e mandar a frase sobre elas"):

- **A pintura já vem dividida.** O Auto Segment voltou ao critério por área
  (o critério por dinâmica deixava 99,6–99,8% da tela numa região só) e abre
  com 80 peças. O By names subdivide o resto sem nome.
- **Seleção por Ctrl/Shift+clique, numerada na tela** (Set-of-Mark, R2). A
  frase vai ao modelo com a lista das áreas em texto: posição, tamanho e tom.
  O modelo não recebe a imagem, porque o T2 mediu o pedido só com texto.
- **Bloco "AI colour" no inspetor** (`src/features/ai/`): conversa → cartões
  de ação com as amostras de cor (hex digitado = exato; cor dita em palavras =
  marcada como "proposed") → **Apply** só com a área ou a camada certa →
  camada Value Ramp, degradê (motor do E21 portado para `recolor.ts`) ou
  ajuste. "Find" leva ao By names. Pedido ambíguo vira pergunta, sem nada
  para aplicar.
- **Chave e chamada no processo principal** (`ai-main.cjs`): chave cifrada
  com o `safeStorage`; o renderer só pergunta se existe uma. Mesmo pedido e
  mesmo esquema do T2, com dois campos novos (`areas`, `nome_detector`) e o
  histórico da conversa.
- **Teste como humano no app real** (`playwright/dirigir_ia.cjs`, com
  respostas gravadas, sem token): **21/21 passos**. Inclui: a pintura abre
  em 80 peças; um clique pega 2,9% da tela; Ctrl+clique numera 1, 2, 3; cada
  área vira a camada pedida; a placa sai exatamente com as cores do plano;
  o "mais quente" muda a camada; "pinta o homem" vira pergunta; o degradê
  aparece no inspetor. Testes de unidade: 115.
- **Ainda não testado com o GPT de verdade dentro do app.** O replay usa
  respostas reais do T2, mas as duas frases com várias áreas foram montadas
  (marcadas em `ia/t2/replay_app.json`). Falta uma rodada com a chave,
  disparada pelo usuário.

## 8. Regras do Taller, modelo local e o GPT só ao confirmar (2026-10-13/14)

Três decisões do usuário, nesta ordem: a paleta do Taller sugerida ao lado
das cores da IA; a regra do degradê testada com a chave dele; um modelo
local e gratuito para conversar, com o GPT chamado só quando ele confirma.
Gasto total do ciclo: US$ 1,14 (T3 v1 0,288 + T4b 0,287 + T4b' 0,304 + T3 v2
0,207 + dois testes no app 0,046).

**Base de regras** (`docs/TCC/fontes/regras_pictoricas.json`, 10 regras com
fonte, página, tipo de fonte e período). A mais útil é o depoimento de
Morassi (2004, p. 107): cinco tubos (branco, preto, vermelho-siena,
azul-ultramar, amarelo-ocre) e "todas as cores misturadas com cinza na
proporção de claridade e escuridão do objeto", que é o princípio do Value
Ramp. E22 (`paleta_taller.py`): as cores reais das 5 obras cabem nessas
misturas melhor que numa paleta terrosa de controle nos 10% mais difíceis
(p90 2,8–6,4 contra 3,4–9,8), e encaixar nelas as cores que o GPT propõe
reduz o erro (mediana 12,9 → 10,4). No app: cada cartão com cor proposta
tem "Proposed | Taller", com a receita da mistura ("8 red sienna + 1 white
+ 1 ultramarine"); o painel da camada tem seis matizes do Taller.

**T3, regra do degradê** (`regra_degrade.cjs`, prompt e esquema do app).
Origem: a placa SALE E TABACCHI, que escurece do alto à esquerda para baixo
à direita sem mudar de matiz; uma rampa acerta mais que um degradê diagonal
(ΔE 3,15 contra 3,68). Sem a regra, o GPT fez degradê em 6 de 6 frases de
"uma cor que escurece". Com a regra v1 ("degradê só quando o matiz muda"):
0 de 6 degradês indevidos, os 4 degradês reais com a direção certa (inclusive
a diagonal) e os hex do controle exatos. A v1 transformou em rampa o "bege
claro no alto para um marrom mais escuro embaixo" do T2, que o especialista
quer degradê; a v2 ("duas cores nomeadas = degradê; uma cor que escurece =
rampa") acerta as 5 frases de degradê e as 6 de uma cor só. A frase do
chapéu ("aba bem mais escura") vira rampa + ajuste nas duas versões; não é
degradê, mas o ajuste escureceria o chapéu inteiro.

**T4a, o modelo local planejando** (`llm_plano_local.py`, qwen2.5:7b numa
RTX 3050 de 6 GB, 48 pedidos do T2, grátis, ~8 s cada): ação certa 38/48
(GPT 44/48), cor por palavras ΔE 17,1 (GPT 12,9) e hex do especialista
exato só 8/12 (GPT 12/12). Não serve para montar o plano.

**T4b, o modelo local reescrevendo o pedido** (`local_para_gpt.cjs`): a
conversa local produzia um rascunho e só o rascunho ia ao GPT. Ação certa
caiu para 8/16 e alvo certo para 7/16: "mais quente", "marrom demais" e
"todas da mesma tinta" viraram rampas simples, "persianas" virou "Área 1" e
apareceram hex que o especialista nunca escreveu. **Desenho corrigido**: o
modelo local só conversa; o GPT recebe as palavras do próprio especialista,
com as respostas locais marcadas como "Assistente local". Resultado: 13/16
ações, 16/16 alvos, 4/4 hex, ΔE 12,8. Das 3 diferenças, duas o GPT direto
também errava (h3, h4) e a terceira (p6) veio da regra v1, corrigida na v2.

**No app:**
- O painel direito tem duas abas, **Colour** e **Assistant**: exceção pedida
  pelo usuário à regra do inspetor sem abas. O assistente fica montado
  enquanto a outra aba está aberta, para não perder texto ou escolha.
- Com o Ollama instalado, a conversa é local e gratuita e cita as regras
  ("[R1] Roberto Morassi, 2004, p. 107", com a afirmação ao passar o mouse).
  Cada resposta que fala de cor traz um **estudo de cores** de 1 a 3 opções,
  que se aplicam direto, sem GPT. Se o modelo de 7B deixa o estudo vazio,
  uma segunda chamada local pede só as cores.
- "Send to GPT" mostra o que vai (as mensagens do especialista e a foto
  cinza com as áreas contornadas e numeradas) e o custo (~US$ 0,02).
- As áreas valem para qualquer ferramenta, não só o Auto Segment: a seleção
  do pincel ou do laço é a área 1, com número na tela. Sem seleção, o alvo é
  a camada ativa, e o botão diz qual ("Apply to layer "Placa""), porque ela
  pode não ser a coisa de que a frase fala.
- Testes no app real: `dirigir_local.cjs` (Ollama e GPT de verdade) 21/21,
  US$ 0,023; `dirigir_ia.cjs` (respostas gravadas) 25/25; 133 testes de
  unidade.
- Limite visto: o modelo de 7B às vezes propõe cor de tela viva (#F58020
  para "ocre alaranjado"). O "Taller" do cartão leva para a mistura dos
  cinco tubos.

**E23, Auto Segment** (`auto_segment_qualidade.py`). A queixa: bordas em
degraus e peças atravessando objetos. Medido contra as 5 obras em cor, o
corte atual já é bom onde importa (92% das fronteiras a até 2 px de uma
borda real de cor, contra 50% ao acaso; superpixels Felzenszwalb e SLIC não
melhoram). O defeito é de desenho: a escada em áreas lisas e as tiras finas
ao longo de traços escuros (a que subia da placa). Uma votação gaussiana
nas fronteiras (σ 2,5, escalado ao tamanho da imagem) deixa as fronteiras
17% mais curtas com 80 peças, com a mesma pureza e o mesmo teto de ΔE;
entrou em `higra_segment_cli.run_hierarchy`. As linhas desenhadas ficaram
mais finas (2 px).

**P1, o teste replicável** (2026-10-14; protocolo em `protocolo-teste-ia.md`,
resultados em `TCC/experimentos/protocolo/RESULTADOS-P1.md`). Onze tarefas nas
duas obras, executadas no app real pelo robô seguindo o roteiro escrito
para pessoas. ΔE2000 das áreas pintadas, contra a pintura em cor:

| Condição | Pizzicagnolo | Dos hombres | Custo | Tempo de máquina |
|---|---|---|---|---|
| foto cinza | 14,74 | 12,46 | — | — |
| M, sem IA (matiz do Taller escolhido pelas palavras) | 7,66 | 7,97 | 0 | ~20 s |
| L, IA local (2 rodadas) | 10,17 | 10,34 | 0 | ~135 s |
| LT, IA local + Taller (2 rodadas) | 8,60 | 7,57 | 0 | ~130 s |
| G, local + GPT (3 rodadas) | 8,48 | 8,23 | US$ 0,14 / 0,11 | ~140 s |
| GT, local + GPT + Taller (3 rodadas) | **7,25** (6,93–7,65) | **7,33** (7,11–7,46) | US$ 0,14 / 0,11 | ~130 s |

Leituras: o GT ficou abaixo do M em 5 das 6 rodadas (a sexta empatou:
7,65 contra 7,66), em média 0,4 e 0,6 abaixo. O GPT varia pouco entre
rodadas (até 0,7); a IA local varia muito (2,9 entre duas rodadas iguais).
Sem o Taller, o GPT ficou acima do M nas 6 rodadas: quem faz a diferença é
encaixar as cores propostas nas misturas dos cinco tubos. O ganho vem de
tarefas em que as palavras dizem pouco (cavalo, persianas, rosto e mãos,
paletó); nos degradês e nas placas, o M empata ou ganha. O M é uma linha de
base forte e não neutra: os matizes foram escolhidos por quem já tinha
visto as obras em cor. A garrafa (h8) mostra um limite das próprias frases:
o hex "digitado" #2F3A2A deixa a área pior que a foto cinza (10,7–15,4
contra 7,5).
pior que a foto cinza (10,7–15,1 contra 7,5).
