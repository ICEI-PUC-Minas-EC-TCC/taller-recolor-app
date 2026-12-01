# Contexto de pesquisa: de onde vem esse app

Fonte: `Submission-form-STICAmsud-2023-GIMMD.pdf` (proposta de projeto regional
STIC-AmSud 2023, categoria Research–Innovation), compartilhado pelo usuário.

## O projeto GiMMD

**GiMMD** = *Graph-based Analysis and Understanding of Image, Video and Multimedia
Data*. É uma proposta de cooperação regional STIC-AmSud (2024–2025) entre:

- **PUC Minas** (Brasil) — Silvio Jamil Ferzoli Guimarães (coordenador
  internacional do projeto), Zenilton Kleber Gonçalves do Patrocínio Jr.,
  Cristiane Neri Nobre — grupo IMSCIENCE.
- **UNICAMP** (Brasil) — Alexandre Falcão — grupo LIDS, criadores do *Image
  Foresting Transform* (IFT).
- **UDELAR** (Uruguai) — Gregory Randall — Departamento de Processamento de
  Sinais.
- **IRISA / LinkMedia** (França, Rennes) — Simon Malinowski, Guillaume Gravier,
  Ewa Kijak.
- **LIGM / A3SI, ESIEE Paris — Université Gustave Eiffel** (França) — Jean
  Cousty, Laurent Najman, Benjamin Perret, Lara Raad. Najman e Perret são
  autores da biblioteca **Higra** (hierarchical graph analysis).

Continuação de colaborações anteriores (HiMMD, CAPES/COFECUB 2019-2023,
FAPEMIG/INRIA, STIC-AmSud 2018 "Transforming multimedia data for indexing and
retrieval purposes").

## Tema central

Em vez de segmentar uma imagem/vídeo em **uma única partição** (um conjunto de
regiões fixo), o grupo trabalha com **hierarquias de partições**: uma árvore de
regiões aninhadas, onde os níveis mais finos (mais regiões, mais detalhe) estão
contidos nos níveis mais grossos (menos regiões, mais abstratos). Isso é
representado como um grafo com pesos nas arestas (ex.: dissimilaridade entre
pixels vizinhos), e a hierarquia é construída a partir desse grafo — por
exemplo via *watershed hierárquico* ou *minimum spanning tree*.

Três objetivos gerais do projeto (seção A4/B1 do PDF):

1. **Representação hierárquica baseada em grafo** — como modelar a imagem/vídeo
   como grafo e construir a hierarquia a partir dele.
2. **Processamento de hierarquias** — como extrair, de uma hierarquia já
   construída, a informação necessária para resolver um problema aplicado
   (detecção de objeto, segmentação, inpainting, superpixels...), de forma
   eficiente e escalável.
3. **Grafos temporais** — como estender isso para séries temporais de grafos
   (vídeo).

## O pedaço que é relevante para ESTE app: segmentação interativa

Dentro do eixo "graph-based image and video segmentation" (seção B2), o PDF
descreve explicitamente **segmentação interativa por marcadores**:

> "How to interactively segment images and videos by using the smallest number
> of user's interactions? How to learn about the markers, mainly locations, to
> improve the quality and the speed up of the segmentation? How to use
> superpixels (or supervoxels) to guide and help the interactive segmentation?"

E cita como trabalho seminal (referência [69] do PDF):

> Rauber, Falcão, Spina, de Rezende — "Interactive segmentation by image
> foresting transform on superpixel graphs" (2013) — a ideia: sobre-segmentar a
> imagem em superpixels, montar um grafo com esses superpixels, o usuário
> desenha marcadores (labels) sobre alguns superpixels, e um algoritmo de
> "competição" propaga o rótulo pro resto da imagem.

Esse é exatamente o padrão de interação implementado neste app: pintar
marcador de **foreground** (verde) e **background** (vermelho) sobre a imagem e
deixar o algoritmo propagar a região.

## Por que isso explica decisões do código

- O comentário em `src/features/frame/segment.py` diz literalmente:
  > "Does Sobel + watershed as a fast baseline (...) **Keep this signature when
  > you swap the core with HIGRA later**."

  Ou seja: o watershed simples com gradiente de Sobel (via scikit-image) é
  **provisório**. O plano é trocar pelo motor de segmentação hierárquica real
  do grupo de pesquisa — **Higra**, biblioteca feita por Benjamin Perret e Jean
  Cousty (dois dos participantes do GiMMD), que implementa hierarquias
  (watershed hierárquico, BPT, quasi-flat zones) sobre grafos.

- O nome do app ("recolor") e os componentes de **paleta** (`PaletteSection`)
  e **camadas** (`LayersSection`) fazem sentido como a "aplicação prática" do
  eixo de pesquisa: segmentar interativamente uma região via hierarquia de
  grafo, e depois **recolori-la** (aplicar uma cor da paleta àquela região,
  organizada em camadas). Essa segunda metade (colorir a região segmentada)
  ainda não está implementada — ver [`findings.md`](./findings.md).

- Convenção de cores dos marcadores no código (verde=FG, vermelho=BG) é uma
  implementação direta do padrão descrito no PDF para segmentação interativa
  com marcadores positivos/negativos.

## Pessoas/relações a lembrar se o projeto crescer

- **Alexandre Falcão (UNICAMP)** — autor do IFT, base teórica da segmentação
  interativa por marcadores/competição.
- **Benjamin Perret / Jean Cousty / Laurent Najman (LIGM-ESIEE)** — autores da
  biblioteca **Higra**, candidata natural para o backend hierárquico real.
- **Silvio Jamil Guimarães (PUC Minas)** — coordenador internacional do GiMMD.
