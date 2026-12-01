# Plano de ação: IA + SAM para separar e colorir (GPT-6 Astra × SAM 3)

> Registro da sessão de 2026-10-09. Ponto de partida: o artigo da Roboflow
> que junta o GPT-6 Astra (OpenAI) com o SAM 3 (Meta). Objetivo: decidir se
> e como trazer essa receita para o Taller, sem quebrar o que já foi medido.
> Leia depois de [`roadmap.md`](./roadmap.md) (Fase F) e de
> [`TCC/experimentos/RESULTADOS-USUARIO.md`](./TCC/experimentos/RESULTADOS-USUARIO.md).
>
> **Status (2026-10-09, fim da sessão)**: Etapas 0 e 1 ✔️, medidas como um
> usuário faria e conferidas no app real — resultados em
> [`TCC/experimentos/RESULTADOS-IA.md`](./TCC/experimentos/RESULTADOS-IA.md).
> Etapa 2 ✔️ com o **GPT-6 Astra** (2026-10-09, 18 chamadas, US$ 0,94):
> **não passou no portão**. O melhor modo (caixas de *manchas*) empata com o
> HIGRA local em pureza e teto, e como fluxo deixa metade das áreas sem peça;
> listando nomes, empata com a lista humana e oscila muito entre execuções.
> O Claude Opus 5.5 não foi medido (só houve crédito na OpenAI).
> Etapa 3 **parcial**: entrou no app só o que a Etapa 1 justificou — o modo
> *By names* do Auto Segment, 100% local. Chamada a LLM e tela de chave no
> app **não** entraram, pelo resultado da Etapa 2. Também saiu daqui uma
> correção no app: as linhas só viram barreira quando fecham áreas.
>
> Mudanças em relação ao plano original:
> - **SAM 3 → Grounding DINO + SAM2.** Os pesos do SAM 3 são restritos no
>   Hugging Face (aceitar a licença da Meta com uma conta); não foram
>   contornados. O caminho do SAM 3 está pronto e entra quando houver acesso.
> - **Intenção por cor em vez de anotação à mão** (seção 5): sem a pessoa
>   disponível, as áreas vieram da pintura colorida (`figurativas.py`), com
>   sensibilidade em três limiares. A anotação à mão continua sendo o
>   padrão-ouro.

## 1. A ideia, em uma frase

**A IA propõe a divisão da região; o especialista escolhe as cores.** A IA
não adivinha cor nenhuma, porque o acervo do Torres-García é quase todo em
P&B e qualquer "cor original" sugerida por um modelo seria alucinação. Ela
ataca o ponto em que o Value Ramp aperta: regiões com vermelho, cinza e
branco misturados. Em P&B, um vermelho e um cinza podem ter o mesmo L\*,
e o ramp, que só olha o L\* ([`recolor.ts`](../src/features/frame/utils/recolor.ts),
`sampleRamp`), pinta os dois da mesma cor. O que distingue os dois é o
contexto (forma da pincelada, posição, o que está em volta), e é isso que
um modelo de visão enxerga.

Isso responde dois itens abertos da Fase F: **F12** (sub-área dentro de um
compartimento) e **F13** (obras sem contorno fechado).

## 2. O que a pesquisa encontrou

### 2.1 A receita da Roboflow (Astra + SAM 3)

Dois estágios ([Roboflow, set/2026][rf-seg]):

1. **O Astra detecta**: uma chamada devolve as caixas de todos os objetos,
   com a classe de cada um (ex.: caju vs. avelã na mesma chamada). Coordenadas
   em pixels, imagem reduzida a no máximo 2048 px no lado maior, saída em
   JSON com esquema estrito.
2. **O SAM 3 recorta**: cada caixa vira prompt de caixa ("segmente o que está
   aqui dentro"), e o SAM devolve uma máscara precisa por caixa, na mesma ordem.

Custo e tempo medidos por eles, numa imagem de 1920×1280:

| Abordagem | Custo/imagem | Tempo |
|---|---:|---:|
| Astra gerando polígonos sozinho (low) | US$ 0,48 | 202 s |
| SAM 3 só com texto ("cashew") | US$ 0,01 | 2 s |
| **Astra caixas (low) + SAM 3** | **US$ 0,14** | **37 s** |
| Astra caixas (high) + SAM 3 | US$ 0,56 | 237 s |

Lições aproveitáveis:
- **Polígono do LLM não serve como máscara final**: sai deslocado e
  simplificado. O LLM aponta, o SAM recorta.
- **Esforço de raciocínio "low" basta para detecção**: no benchmark deles,
  low dá 82,1% mAP@50 e high dá 83,6%, pelo dobro do preço ([Roboflow][rf-vision]).
- **O SAM 3 com exemplo visual falha em classes parecidas** (97 máscaras
  para 3 exemplos de avelã num prato de castanhas). Pinceladas parecidas
  numa pintura são exatamente esse caso.
- Não há benchmark em pintura. **O nosso teste seria o primeiro.**

### 2.2 SAM 3 sozinho já aceita texto

O SAM 3 recebe um substantivo curto ("chapéu", "cavalo") e devolve uma
máscara para **cada** instância daquele conceito ([Meta, arXiv 2511.16719][sam3-paper];
[Roboflow][rf-sam3]). Tem cerca de 840 M parâmetros (≈ 3,4 GB em FP32),
licença SAM (livre). **Já está no `transformers` 5.15 instalado nesta
máquina** (`Sam3Model`), e o PyTorch daqui enxerga a RTX 3050 de 6 GB.
Há guias que dizem ser preciso pedir acesso aos pesos no Hugging Face; a
Roboflow diz que não. Conferir na instalação.

Consequência: parte do que o Astra faz (dizer *onde* está cada objeto) o
SAM 3 faz sozinho e de graça. O Astra só se justifica onde é preciso
**entender a cena**: decidir *quais* conceitos procurar, separar coisas que
o texto curto não distingue, dar nome às partes.

### 2.3 SAM 3 Agent: a versão oficial da ideia

A própria Meta publicou um modo em que um LLM multimodal comanda o SAM 3
num ciclo: pede uma segmentação, olha o resultado, corrige, até ficar
satisfeito ([guia do SAM 3 Agent][sam3-agent]). As ferramentas que o LLM
pode chamar são `segment_phrase`, `examine_each_mask`,
`select_masks_and_return` e `report_no_mask`. Aceita Qwen3-VL local (via
vLLM) ou modelos por API (Gemini, GPT, Claude).

É o mesmo protocolo do nosso usuário simulado (clica, olha, corrige), só
que com o LLM no lugar da pessoa. Serve de **referência de arquitetura**
para a Etapa 3.

### 2.4 Alternativas locais (sem API)

- **Grounded-SAM 2**: Grounding DINO ou Florence-2 dão as caixas a partir
  de texto, e o SAM 2 recorta ([PyImageSearch][gsam2]). Mesma receita do
  Astra, toda local.
- **Qwen3-VL + SAM 2** ([DebuggerCafe][qwen-sam]): o VLM local faz o papel
  do Astra. Na nossa GPU de 6 GB, um 8B não cabe junto com o SAM. Um 4B
  quantizado talvez caiba. Precisão de caixa bem abaixo do Astra.

### 2.5 Pintura não é foto

Segmentação semântica em pinturas é reconhecidamente difícil: há muito mais
variedade de cor, textura e forma, e quase não existe anotação de
referência ([Cohen et al., "Semantic Segmentation in Art Paintings"][art-seg]).
Os modelos aprenderam com fotos. Esperar queda de qualidade nas obras
figurativas, e muito mais nas construtivas (grade de símbolos).

## 3. Acesso à API: o que o plano pago cobre

**O ChatGPT Plus (≈ R$ 100/mês) não inclui crédito de API.** São produtos
separados, cobrados separadamente ([guia de API 2026][api-guide]). O Plus
dá acesso ao Astra **dentro do app do ChatGPT** ([eesel][eesel]), mas
não gera chave.

Há dois caminhos:

| Caminho | Como | Custo | Restrições |
|---|---|---|---|
| **Chave de API** | [platform.openai.com/api-keys](https://platform.openai.com/api-keys) → "Create new secret key"; crédito pré-pago, mínimo US$ 5 | Por uso. ~US$ 0,05 por imagem para detecção em low ([Roboflow][rf-vision]) | Nenhuma relevante. Controle total dos parâmetros |
| **"Sign in with ChatGPT"** (lançado em 29/09/2026) | OAuth; o app gasta a cota do Plus/Pro do usuário (escopo `chatgpt.tokens.use.direct`) | Sai da assinatura | Só Plus/Pro. A documentação é voltada a apps **open-source e locais** (o Taller se encaixa); app pago ou hospedado precisa de formulário. Exige `store: false` e `stream: true`, rejeita mensagem de sistema, não aceita `temperature` nem `max_output_tokens`. Plus tem limite de 5 h somado entre todos os apps conectados ([WorkOS][workos]) |

**Recomendação:**
- **Para os experimentos**: chave de API com US$ 5–10. Com 5 pinturas,
  3 repetições cada e esforço low, o total fica na casa de poucos dólares.
  Só a API permite fixar parâmetros e repetir a medição, o que o artigo precisa.
- **Para o app**, se a Etapa 2 aprovar: oferecer os dois na tela de
  configurações. "Entrar com ChatGPT" para quem já tem Plus (como você) e
  "colar chave" como alternativa. Confirmar na documentação da OpenAI, na
  hora de implementar, se o login aceita saída em JSON com esquema estrito,
  porque a lista de restrições acima não diz.

**Onde a chave fica no app**: nunca no `.jotg` nem no repositório. Fica no
processo principal do Electron, cifrada com `safeStorage` (usa o cofre do
Windows), e o renderer só pergunta "tem chave?". A imagem vai para a OpenAI
com `store: false`. **Confirmar com o GiMMD** se as imagens do acervo podem
sair da máquina.

## 4. Hipóteses a testar

- **H1 — Pizzicagnolo (pizzaiolo): a divisão por objeto ajuda muito.**
  As cores seguem os objetos (bonde vermelho, placa "SALE E TABACCHI",
  persianas verdes, cavalo ocre).
- **H2 — Dos hombres (homem): a divisão por objeto ajuda pouco ou piora.**
  As manchas de cor atravessam os objetos: o peito do homem mistura
  vermelho-terra, cinza e branco, e o fundo é um mosaico de ocre e vermelho.
  A divisão útil ali é por mancha, não por objeto.
- **H3 — Nas obras construtivas, a IA não ganha do HIGRA.** A §6 do
  `RESULTADOS.md` já mostrou o SAM2 automático empatando ou perdendo do
  HIGRA com o mesmo número de regiões, e a §5 explica: o gargalo é o número
  de regiões, não quais pixels entram em cada uma.

Se H1 e H2 se confirmarem juntas, o resultado é: **a granularidade certa
depende de como o pintor usa a cor**. É um bom argumento para "a IA propõe,
o especialista decide".

## 5. Regra de teste: como um humano

Todo teste deste plano segue o padrão do `RESULTADOS-USUARIO.md`: a medição
em lote serve para **triar** ideias, mas o veredito é sempre o **usuário
simulado** (clica dentro, corrige o maior erro, com as regras de pincel,
mira e paciência do `usuario.py`) e depois o **app real dirigido pelo
Playwright**. Anotar cliques, tempo e cada problema de uso encontrado, como
na seção "Anotações do teste no app real" do roadmap.

Para a IA, isso significa medir **o fluxo inteiro**: abrir a obra, selecionar
a região, pedir a divisão, aceitar/juntar/ajustar as partes, escolher as
cores, assar. Não só o ΔE das máscaras.

**Problema a resolver antes**: Dos hombres e Pizzicagnolo não têm contorno
preto, então o detector de linhas não gera a "intenção" do usuário (mesma
falha da obra de 1930). A intenção precisa ser **anotada à mão**. Proposta:
você mesmo marca, dentro do Taller, as ~20–30 áreas de cor de cada obra,
olhando a versão colorida. Isso também é teste humano, e o tempo gasto vira
dado (custo de fazer sem IA).

## 6. Etapas

Cada etapa tem um critério de saída. Não avançar sem ele.

### Etapa 0 — Linha de base nas duas obras difíceis (local, sem IA)

- [ ] Adicionar Dos hombres e Pizzicagnolo ao `bateria.py` (os pares já
      estão alinhados em `test paintings/`).
- [ ] Anotar à mão as áreas de cor das duas (§5).
- [ ] Rodar HIGRA e SAM2 automático, com o mesmo número de regiões, mais o
      teto de uma cor por região.
- [ ] Rodar o usuário simulado + Playwright nas duas, com os métodos atuais.

**Saída**: ΔE, cliques e tempo de hoje nessas obras. Sem isso, nenhum
ganho da IA pode ser medido.

### Etapa 1 — SAM 3 local, só com texto (sem LLM, sem custo)

- [ ] Instalar os pesos do SAM 3 e criar um `sam3_worker.py` no padrão do
      `sam_worker.py` (imagem codificada uma vez, aquecimento).
- [ ] Medir VRAM e tempo na RTX 3050. Se não couber junto com o SAM2,
      carregar um de cada vez.
- [ ] Gerar a lista de conceitos **à mão** (você escreve: "chapéu", "bonde",
      "placa"...) e medir no protocolo da §5.

**Saída**: o SAM 3 com texto bate a linha de base no Pizzicagnolo?
Se nem com a lista escrita por um humano ele ganha, o Astra também não vai.

### Etapa 2 — Astra + SAM local (script isolado, chave de API)

- [ ] Script em `docs/TCC/experimentos/` no formato da Roboflow:
      Astra (low, JSON estrito) devolve caixas e rótulos, e o SAM local
      recorta. **SAM rodando aqui**, não no serverless da Roboflow: só a
      imagem vai para a OpenAI.
- [ ] Três variantes de prompt: (a) "objetos da cena", (b) "manchas de cor
      distintas, mesmo dentro de um objeto", (c) dentro de uma região já
      selecionada (o caso F12).
- [ ] Variante Claude Opus 5.5 nos dois papéis: (a) caixas, igual ao Astra;
      (b) **só nomes**: o Claude lista os conceitos da cena e o SAM 3 os
      localiza pelo texto, sem caixa vinda do LLM. No benchmark da Roboflow
      (fotos, esforço low) o Astra ganha em detecção (82,1% × 74,5%) e o
      Opus 5.5 em identificação (93,8% × 89,6%), pela metade do custo
      ([comparação][rf-cmp]). A variante (b) usa cada modelo no que ele faz
      melhor.
- [ ] Repetir 3× por obra e reportar a variação (o LLM não é determinístico).
- [ ] Comparar com as Etapas 0 e 1, com o mesmo número de regiões. Medir
      custo e tempo reais.

**Saída / portão de decisão**: o Astra ganha do SAM 3 com lista humana em
pelo menos uma obra, por uma margem maior que a variação entre repetições?
Se não, registrar o resultado negativo (vale para o artigo) e parar aqui.

### Etapa 3 — No app (só se a Etapa 2 aprovar)

- [ ] Configurações: "Entrar com ChatGPT" + "colar chave", cofre do
      `safeStorage`, indicador de custo por chamada.
- [ ] No inspetor da região selecionada: ação **"Propor divisão"**. As partes
      aparecem como sub-camadas com nome; o especialista aceita, junta ou
      descarta, e cada parte ganha seu próprio ramp. Segue as regras de UI
      já fixadas: inspetor contextual, não aba nova; ocre só na decisão.
- [ ] Ciclo no estilo SAM 3 Agent (pede, olha, corrige) só se a divisão de
      uma chamada só não bastar.
- [ ] Modo sem rede: tudo continua funcionando sem chave, com o SAM 3 local.

**Saída**: o protocolo da §5 no app real. Cliques, tempo e ΔE contra a
Etapa 0, e a lista de problemas de uso encontrados.

## 7. Riscos

- **Domínio**: o Astra e o SAM aprenderam com fotos. Símbolos da grade
  construtiva (peixe, relógio, âncora) podem nem ser reconhecidos.
- **Reprodutibilidade**: a resposta do LLM varia de uma execução para outra.
  Mitigação: repetições + variância, e as máscaras aceitas salvas no projeto
  (o resultado do especialista não depende de chamar a IA de novo).
- **Privacidade e direitos**: imagens do acervo saindo da máquina. Precisa do
  aval do GiMMD antes da Etapa 2 com obras reais do acervo (as 5 de teste
  são públicas).
- **VRAM**: 6 GB é apertado para SAM2 + SAM 3 (+ um VLM local, se for o caso).
- **Escopo do TCC**: as Etapas 0–2 cabem como experimento. A Etapa 3 só
  entra se houver tempo depois da Fase D.

## Fontes

- [Roboflow — GPT-6 Astra for Segmentation][rf-seg]
- [Roboflow — GPT-6 Astra vision benchmark][rf-vision]
- [Roboflow — Claude Opus 5.5 vs GPT-6 Astra][rf-cmp]
- [Roboflow — What is SAM 3][rf-sam3]
- [SAM 3: Segment Anything with Concepts][sam3-paper]
- [SAM 3 Agent guide][sam3-agent]
- [Grounded SAM 2][gsam2]
- [Qwen3-VL + SAM2][qwen-sam]
- [Semantic Segmentation in Art Paintings][art-seg]
- [ChatGPT API key guide 2026][api-guide]
- [GPT-6 Astra pricing][eesel]
- [Sign in with ChatGPT plan usage][workos]
- [Auto-RubikAI](https://arxiv.org/pdf/2507.05607) (cubo mágico com VLM + LLM)
- [CubeRobot](https://arxiv.org/html/2503.19281v1) (cubo mágico com VLM)

[rf-seg]: https://roboflow.com/blog/gpt-6-astra-for-segmentation
[rf-vision]: https://roboflow.com/blog/gpt-6-astra-vision
[rf-cmp]: https://playground.roboflow.com/models/compare/claude-opus-5-5-vs-gpt-6-astra
[rf-sam3]: https://roboflow.com/blog/what-is-sam3
[sam3-paper]: https://arxiv.org/pdf/2511.16719
[sam3-agent]: https://mintlify.wiki/facebookresearch/sam3/guides/agent
[gsam2]: https://pyimagesearch.com/2026/01/19/grounded-sam-2-from-open-set-detection-to-segmentation-and-tracking/
[qwen-sam]: https://debuggercafe.com/grounding-qwen3-vl-detection-with-sam2/
[art-seg]: https://arxiv.org/pdf/2203.03238
[api-guide]: https://ai-toolbox.co/chatgpt-management-and-productivity/chatgpt-api-key-setup-guide-2026
[eesel]: https://www.eesel.ai/blog/gpt-6-astra-pricing
[workos]: https://workos.com/blog/sign-in-with-chatgpt-plan-usage-scope
