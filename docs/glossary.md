# Glossário

Termos usados nos outros documentos desta pasta e nos comentários do código.

**Marcador (marker) / FG / BG**
Interação do usuário indicando "esse pixel/região pertence ao objeto"
(foreground, FG) ou "não pertence" (background, BG). Neste app: clique
esquerdo pinta FG (verde), clique direito pinta BG (vermelho). Base teórica:
segmentação por competição de marcadores (Falcão et al., IFT).

**Watershed**
Algoritmo clássico de segmentação que trata a imagem (ou seu gradiente) como
um relevo topográfico: "água" nasce nos marcadores e "inunda" a imagem; onde
duas frentes de água de marcadores diferentes se encontram, nasce uma fronteira
de região. Usado hoje neste app via `skimage.segmentation.watershed`, com o
gradiente de Sobel como "relevo".

**Watershed hierárquico**
Em vez de uma única partição watershed, constrói-se uma sequência de
partições aninhadas (hierarquia) que vai da mais fina à mais grosseira,
formando uma árvore. É um dos temas centrais do projeto de pesquisa GiMMD
(ver `research-context.md`).

**Hierarquia de partições / Binary Partition Tree (BPT)**
Estrutura em árvore onde cada nó é uma região, e a raiz é a imagem inteira.
Nós-filhos de um nó se unem para formar o nó-pai conforme sobe a hierarquia.
Permite escolher o "nível de detalhe" cortando a árvore numa altura
específica.

**Superpixel / Supervoxel**
Agrupamento de pixels (ou voxels, no caso de vídeo) vizinhos e visualmente
homogêneos, usado como unidade básica em vez do pixel individual — reduz o
tamanho do grafo e acelera segmentação interativa.

**Grafo de adjacência (region adjacency graph)**
Grafo cujos vértices são regiões/superpixels e cujas arestas conectam regiões
vizinhas, com peso representando dissimilaridade (quanto mais diferentes,
maior o peso). É a estrutura de dados sobre a qual watershed hierárquico e
MST-based segmentation operam.

**Minimum Spanning Tree (MST)**
Árvore geradora mínima do grafo de adjacência — conecta todos os vértices
com o menor peso total de arestas, sem ciclos. Muitas hierarquias de
segmentação (ex. watershed hierárquico) podem ser construídas/entendidas via
MST.

**IFT — Image Foresting Transform**
Framework de segmentação por competição de marcadores desenvolvido por
Alexandre Falcão (UNICAMP). Cada marcador "compete" por pixels através de
caminhos de menor custo no grafo da imagem; o resultado é uma "floresta" de
caminhos ótimos enraizados nos marcadores. Base teórica citada no PDF do
GiMMD para segmentação interativa (referência [69], [27], [55], [77]).

**Higra**
Biblioteca Python/C++ de análise hierárquica de grafos (hierarchical graph
analysis), criada por Benjamin Perret e Jean Cousty (LIGM/ESIEE — dois dos
pesquisadores do GiMMD). Implementa construção e processamento de hierarquias
(watershed hierárquico, BPT, quasi-flat zones, etc.) de forma eficiente. É o
"próximo passo" planejado para o backend de segmentação deste app, no lugar
do watershed simples atual.

**Cosegmentação**
Extrair em conjunto as regiões/objetos em comum presentes em várias
imagens/vídeos ao mesmo tempo (em vez de segmentar cada um isoladamente).
Citado no PDF como um dos eixos do GiMMD, não implementado neste app.

**Gradiente de Sobel**
Operador clássico de detecção de bordas — estima a magnitude da variação de
intensidade em cada pixel. Usado hoje como "relevo" de entrada do watershed
(`filters.sobel(gray)` em `segment.py`). Nas hierarquias mais avançadas do
GiMMD, esse gradiente "aprendido" (via rede/machine learning) é um dos temas
de pesquisa — ver seção "Gradient computation" do PDF.
