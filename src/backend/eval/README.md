# Avaliação clicks × IoU (docs/roadmap.md Fase C)

Este é o diferenciador-âncora principal do TCC: em vez de só "integramos
Higra e SAM", produz um número — quantos cliques cada método precisa para
atingir uma boa segmentação, medido por IoU (Intersection-over-Union)
contra uma máscara de referência. Mesma metodologia do artigo já citado em
[`docs/research-context.md`](../../../docs/research-context.md) (Rauber/
Falcão/Spina/de Rezende 2013).

## Como funciona

1. `click_simulation.py` simula um usuário: primeiro clique FG no centroide
   da máscara de referência, primeiro clique BG no canto mais distante;
   cada clique seguinte vai no centro da maior região de erro (onde a
   predição atual mais diverge da referência) — a estratégia de "usuário
   robô" padrão em avaliação de segmentação interativa.
2. `run_evaluation.py` roda essa sequência de cliques pra cada imagem de
   teste, chamando `higra_segment_cli.segment_seeded()` e
   `sam_segment_cli.segment_seeded()` diretamente (sem passar por
   subprocesso/PNG a cada clique — só o suficiente pra não ficar lento
   rodando várias imagens × vários cliques × 2 métodos).
3. `iou.py` mede a qualidade de cada resultado.
4. Saída: um CSV (`image,method,clicks,iou,seconds,error`) — uma linha por
   (imagem, método, número de cliques).

## Rodando com os fixtures sintéticos (já funciona, testado nesta sessão)

```bash
cd src/backend/eval
python make_synthetic_fixtures.py   # gera fixtures/*.png + *_gt.png (seed fixa, reprodutível)
python run_evaluation.py fixtures --max-clicks 6 --methods higra,sam --out results.csv
```

Os fixtures sintéticos (círculo/elipse/retângulo com ruído e contraste
propositalmente baixos — ver `make_synthetic_fixtures.py`) existem só pra
provar que o mecanismo inteiro funciona de ponta a ponta sem depender de um
dataset real. Resultado real com os dois métodos (Sessão 11, depois do fix
de certificado abaixo):

```text
image,method,clicks,iou
circle_01,higra,1,0.2903    circle_01,sam,1,0.2854
circle_01,higra,6,0.2749 ←  circle_01,sam,6,0.9823  ← SAM muito à frente
ellipse_01,higra,6,0.9945   ellipse_01,sam,6,0.9965 ← os dois convergem bem
rect_01,higra,6,0.3955   ←  rect_01,sam,6,0.9907    ← SAM muito à frente
```

Dois achados reais e reportáveis (não bugs):

1. Em regiões de baixo contraste, watershed com seed (Higra) pode
   **estabilizar num platô errado** (`circle_01`, `rect_01`) — o clique de
   correção cai numa área cuja distância mín-máx até a seed mais próxima
   não muda o vencedor. SAM não sofre desse problema nesses casos.
2. Contrapartida: SAM leva **~2s por clique** nesta máquina (CPU-only)
   contra **~0.01s** do Higra — um trade-off qualidade-vs-velocidade
   genuíno, vale discutir junto do achado acima na seção de avaliação.

## SAM precisa de `pip-system-certs` nesta máquina (resolvido — Sessão 11)

`sam_segment_cli.load_model()` falhava com `CERTIFICATE_VERIFY_FAILED` —
esta máquina tem um proxy interceptando HTTPS (antivírus Norton) cujo
certificado o OpenSSL do Python rejeita por padrão (`curl`/Node funcionam
porque usam outro verificador — o do Windows). `run_evaluation.py` já
tratava isso com elegância mesmo sem o fix (SAM é pulado, a avaliação
continua só com Higra), mas o fix de verdade é simples:

```bash
pip install pip-system-certs
```

Isso faz o `ssl` do Python usar o repositório de certificados do Windows
em vez do `certifi` embutido — mesmo comportamento que curl/Node já
tinham. **Precisa estar instalado em qualquer máquina que for rodar o
backend SAM** (não é checado por `resolvePython()` em `electron.cjs` de
propósito — SAM é opcional, Higra continua funcionando sem isso).

Com o fix, `run_evaluation.py fixtures --methods higra,sam --out
results.csv` roda os dois métodos de ponta a ponta. O primeiro run baixa
os pesos do checkpoint (`facebook/sam2.1-hiera-tiny` por padrão — o menor,
porque esta máquina só tem `torch` CPU; troque via
`RECOLOR_SAM_MODEL=facebook/sam2.1-hiera-large` se tiver GPU).

## Trocando os fixtures sintéticos por imagens reais (obras de Torres-García)

Para os números que vão de fato pro TCC:

1. Reúna reproduções de obras (ou fotos de alta resolução de pinturas do
   próprio usuário) em `fixtures/<nome>.png`.
2. Para cada uma, pinte manualmente uma máscara binária de referência
   (branco = objeto/região de interesse, preto = resto) e salve como
   `fixtures/<nome>_gt.png` — mesmas dimensões da imagem. Qualquer editor
   serve (GIMP, Photoshop, até o próprio Recolor uma vez que "Add Layer"
   exportar uma máscara — hoje não exporta, só vira camada interna).
3. Rode `run_evaluation.py fixtures --methods higra,sam --out results.csv`.

Poucas imagens (5–10) já bastam para uma seção de avaliação — o ponto não é
volume, é ter números reais em vez de só "parece que funciona".
