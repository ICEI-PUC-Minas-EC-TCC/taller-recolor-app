// ai-main.cjs
// The AI colour assistant, main-process side: the API key and the call to the
// language model. Lives in the main process so the key never reaches the
// renderer -- the page can ask "is there a key?" and "plan this sentence",
// nothing else.
//
// The request is the one tested in docs/TCC/experimentos/llm_plano.py (T2:
// right action 44-47/48, region 48/48, typed hex kept 12/12), plus two
// fields that test did not need: `areas` (which of the expert's numbered
// selected areas an action is about -- the expert selects with Ctrl/Shift-
// click and the model only decides what to do with them) and
// `nome_detector` (an English noun for Auto Segment > By names). Keep the two
// instruction texts in step.
//
// TALLER_AI_REPLAY=<file.json> answers from recorded plans instead of the
// network: {"entries": [{"match": "<sentence>", "plan": {"acoes": [...]}}]}.
// That is how the app is tested end to end without spending tokens.
//
// When a local model is installed (Ollama, qwen2.5:7b), the conversation goes
// to it first, free, with the Taller's documented rules in its prompt; GPT is
// called only when the expert confirms the drafted request ("chat" below).

const { safeStorage } = require("electron");
const fs = require("fs");
const path = require("path");

const MODEL = process.env.TALLER_AI_MODEL || "gpt-6-astra";
const URL = "https://api.openai.com/v1/responses";
const PRICE_IN = 10 / 1e6;   // USD per token, GPT-6 Astra (Roboflow / OpenAI price list, 2026-09)
const PRICE_OUT = 50 / 1e6;

const BASE_INSTRUCTIONS = `Você é o assistente de cor do Taller, um aplicativo em que especialistas em arte \
devolvem a cor a fotografias em preto e branco de pinturas. Você NÃO vê a imagem e NÃO pinta: \
você transforma o que o especialista escreve num plano de ações que o aplicativo executa. O \
aplicativo preserva a luz e a sombra do cinza de cada pixel; as cores do plano só decidem o matiz.

O especialista costuma SELECIONAR antes as áreas de que fala (clicando nelas); elas chegam \
numeradas, com posição e tamanho. Quando houver áreas selecionadas, a frase é sobre elas: use \
"areas" para dizer a quais números cada ação se aplica (lista vazia = todas as selecionadas).

Ações:
- rampa: uma região pintada com três valores de pintor (sombra, meio, luz). Se o especialista \
der uma cor só, use-a como meio e proponha sombra e luz coerentes.
- correcao: uma parte que ficou com a cor errada recebe outra cor (campo cor).
- degrade: a cor muda ao longo da região (cor_inicio, cor_fim, direcao).
- agrupar: várias regiões são da mesma tinta (alvos com todas elas).
- ajuste: mudança relativa sem cor nova ("mais quente", "mais escuro"); campo ajuste, e \
fatia (sombra/meio/luz) se ele disser.
- pergunta: o pedido é ambíguo demais para executar com segurança; escreva a pergunta.

Cores: toda cor é um objeto {hex, origem}. Hex que o especialista escreveu vai EXATAMENTE \
como está, com origem "usuario". Cor dita em palavras: proponha um hex com origem "proposta", \
pensando numa pintura a óleo de tons terrosos e apagados, não em cores puras de tela. Campos \
que não se aplicam ficam null. Um pedido pode gerar mais de uma ação. Em nome_detector, quando \
o alvo for uma coisa com nome, escreva-o em inglês, curto (ex.: "shop sign", "hat"); senão null.`;

// Measured on the SALE E TABACCHI sign (docs/TCC/experimentos/gradiente.py):
// its top-left to bottom-right change keeps one hue and only darkens and
// dulls, and one three-value ramp fits it better than a diagonal gradient
// (dE 3.15 vs 3.68) -- the darkening is already in the grey of each pixel.
// A gradient is for a change of HUE. Tested in regra_degrade.cjs.
const GRADIENT_RULE = `

Degradê ou rampa: use degrade quando o especialista nomeia DUAS cores diferentes ao longo da \
região (laranja → verde, vermelho → ocre, bege → marrom), mesmo que uma seja mais escura. \
Quando nomeia UMA cor que só fica mais clara, mais escura ou mais apagada de um lado para o \
outro ("um vermelho que escurece para baixo à direita"), use rampa: o aplicativo já tira a \
claridade do cinza de cada pixel, e a sombra e a luz da rampa cobrem o escurecimento. Em \
degrade, escreva em direcao as posições de início e fim com palavras de lugar (ex.: "do alto \
à esquerda para baixo à direita").`;

const INSTRUCTIONS = BASE_INSTRUCTIONS + GRADIENT_RULE;

// Added when the expert confirms "Send to GPT" and the marked image goes
// along (src/features/ai/markedImage.ts). The text above says the model does
// not see the image; with this, it sees the grey photograph -- never colour.
const IMAGE_NOTE = `

Desta vez você recebe também a fotografia em preto e branco, com as áreas selecionadas \
contornadas em amarelo e numeradas. Use-a para saber onde está cada área e como o cinza \
corre nela (por exemplo, se escurece para um lado). Ela NÃO mostra cor: o matiz vem do \
especialista.`;

// Added when the conversation went through the local model first: its lines
// are context, the expert's are the request.
const LOCAL_NOTE = `

A conversa tem falas de um assistente local mais simples, que não vê a imagem e pode errar. \
Use-as só para entender o que o especialista aceitou ou respondeu ("sim", "essa mesma"); o \
pedido é o que o ESPECIALISTA disse ou aceitou. Hex que só o assistente local escreveu não \
contam como do especialista.`;

// --- the local model: talks colour first, for free --------------------------
//
// The expert's choice (2026-10-13): a cheap model chats about colour with the
// Taller's documented rules, and only on the expert's confirmation does the
// request go to GPT. Measured (docs/TCC/experimentos):
// - T4a, llm_plano_local.py: qwen2.5:7b as the planner on the 48 T2 requests
//   got the right action 38/48 (GPT 44/48), word colours dE 17.1 (GPT 12.9),
//   and kept the expert's typed hex only 8/12 (GPT 12/12). It does not plan.
// - T4b, local_para_gpt.cjs: with the local model REWRITING the request into
//   a draft for GPT, the right action fell to 8/16 -- "warmer", "too brown",
//   "all the same paint" all became plain ramps, object names became "Área
//   1", and it wrote hex the expert never typed. So it does not rewrite:
//   GPT gets the expert's own messages, with the local replies marked as
//   such (LOCAL_NOTE), and the local model only talks.

const OLLAMA = process.env.TALLER_OLLAMA_URL || "http://127.0.0.1:11434";
const LOCAL_MODEL = process.env.TALLER_LOCAL_MODEL || "qwen2.5:7b";
const RULES_FILE = path.join(__dirname, "docs", "TCC", "fontes", "regras_pictoricas.json");

// The rule base, numbered R1..Rn. Ten rules fit in the prompt whole; ranking
// them against the question is for when the base outgrows that.
function loadRules() {
    try {
        const { regras } = JSON.parse(fs.readFileSync(RULES_FILE, "utf8"));
        return regras.map((r, i) => ({
            id: `R${i + 1}`,
            label: `${r.author_year}${r.page ? `, p. ${r.page}` : ""}`,
            claim: r.claim,
            line: `R${i + 1} (${r.author_year}${r.page ? `, p. ${r.page}` : ""}; ${r.source_type}; vale para: ${r.artist_period}): ${r.claim}`,
        }));
    } catch {
        return [];
    }
}

const CHAT_INSTRUCTIONS = `Você é o assistente de cor do Taller e conversa com um especialista \
em arte que devolve a cor a fotografias em preto e branco de pinturas de Joaquín Torres-García. \
Você NÃO vê a imagem e NÃO pinta. Seu trabalho: conversar sobre as cores das áreas que o \
especialista selecionou e ajudar a deixar a descrição clara. Quando ele confirmar, as palavras \
dele vão para um modelo maior, que vê a fotografia e monta o plano de pintura.

Como responder ("resposta"), em português e curto (1 a 3 frases):
- Se já dá para pintar (há uma cor, em palavras ou em código, para as áreas), diga em uma \
frase o que entendeu, por área, e que ele pode aplicar uma das opções ou enviar ao GPT. Não \
pergunte o que ele já disse.
- Só pergunte quando faltar a cor, ou quando não der para saber de que área ele fala.
- Quando ajudar, lembre uma regra do Taller da lista abaixo, citando o id entre colchetes, \
ex.: [R1]. Use os nomes exatamente como estão nas regras (os tubos são branco, preto, \
vermelho-siena, azul-ultramar e amarelo-ocre). Não invente fatos sobre o artista.
- Se ele perguntar o que Torres-García usaria ou como o Taller fazia, responda com as regras \
da lista, citando-as, e diga de que período cada uma fala.
- Não decida a cor pelo especialista: sugira, e ele decide.
- Duas cores nomeadas ao longo da área (bege → marrom) é degradê; uma cor que só escurece ou \
clareia de um lado para o outro é rampa (o aplicativo já tira a claridade do cinza de cada pixel).

"cores" -- um pequeno estudo de cor: quando o especialista descreve em palavras a cor de uma \
área, proponha de 1 a 3 opções para ele escolher (a cor que ele descreveu e, se ajudar, uma \
variação mais quente, mais clara ou mais apagada), cada uma com um nome curto em português e \
um hex de tinta a óleo terrosa e apagada, não de cor pura de tela. Se ele escreveu um hex, \
repita-o exatamente como a primeira opção. Se a mensagem não fala de cor, a lista fica vazia.

Exemplos:
Especialista: "Área 1: sombra #3B2418, meio #8A3B26, luz #C98A6A."
resposta: "Área 1 com sombra #3B2418, meio #8A3B26 e luz #C98A6A. Pode enviar ao GPT."
Especialista: "a 2 é um vermelho que escurece para baixo"
resposta: "Área 2 em vermelho; como é a mesma cor escurecendo, fica uma rampa, e o escuro vem \
do próprio cinza. Quer um vermelho mais terroso, perto do vermelho-siena [R1]?"`;

function chatSchema() {
    return {
        type: "object",
        properties: {
            resposta: { type: "string" },
            cores: {
                type: "array",
                items: {
                    type: "object",
                    properties: { nome: { type: "string" }, hex: { type: "string" } },
                    required: ["nome", "hex"],
                },
            },
        },
        required: ["resposta", "cores"],
    };
}

const HEX = /^#[0-9a-fA-F]{6}$/;

// The study's colours: valid hex only, at most three, and marked as the
// expert's own when the expert typed that exact hex (otherwise they are the
// model's proposals -- T4a: dE ~17 from the real paint, so they are shown
// to be looked at, never applied on their own).
function studyColours(cores, messages) {
    const typed = new Set(messages.filter((m) => m.role === "user")
        .flatMap((m) => m.text.match(/#[0-9a-fA-F]{6}\b/g) || []).map((h) => h.toUpperCase()));
    // Two or more hex in the latest message are one ramp (or a gradient) the
    // expert already decided, not options to pick from: no study; GPT keeps
    // typed hex exact (T2: 12/12).
    const last = [...messages].reverse().find((m) => m.role === "user");
    if (last && (last.text.match(/#[0-9a-fA-F]{6}\b/g) || []).length >= 2) return [];
    const seen = new Set();
    const out = [];
    for (const c of Array.isArray(cores) ? cores : []) {
        const hex = typeof c?.hex === "string" ? c.hex.trim().toUpperCase() : "";
        if (!HEX.test(hex) || seen.has(hex)) continue;
        seen.add(hex);
        out.push({ name: String(c.nome || "").trim() || hex, hex, typed: typed.has(hex) });
        if (out.length === 3) break;
    }
    return out;
}

const COLOUR_WORDS = /ocre|vermelh|azul|verde|amarel|marrom|castanh|bege|cinz|pret|branc|laranj|rosa|tijolo|terra|siena|ultramar|violet|roxo|dourad|creme|oliva|musgo|caqui|s[eé]pia|pele|cor\b|tom\b/i;

async function studyOnly(text) {
    const res = await fetch(`${OLLAMA}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            model: LOCAL_MODEL,
            stream: false,
            format: { type: "object", properties: { cores: chatSchema().properties.cores }, required: ["cores"] },
            options: { num_ctx: 2048, temperature: 0.1 },
            messages: [
                { role: "system", content: "Você propõe cores de tinta a óleo terrosas e apagadas, não cores puras de tela. Para a descrição do especialista, liste de 1 a 3 opções: a cor descrita e, se ajudar, uma variação mais quente, mais clara ou mais apagada. Cada uma com um nome curto em português e um hex. Se ele escreveu um hex, repita-o exatamente como a primeira opção." },
                { role: "user", content: text },
            ],
        }),
    }).catch(() => null);
    if (!res || !res.ok) return [];
    try {
        return JSON.parse((await res.json()).message.content).cores || [];
    } catch {
        return [];
    }
}

async function localStatus() {
    // TALLER_AI_LOCAL=0: straight to GPT (the recorded-answer tests).
    if (process.env.TALLER_AI_LOCAL === "0") return { available: false, model: LOCAL_MODEL };
    try {
        const res = await fetch(`${OLLAMA}/api/tags`, { signal: AbortSignal.timeout(1500) });
        if (!res.ok) return { available: false, model: LOCAL_MODEL };
        const { models } = await res.json();
        const names = (models || []).map((m) => m.name);
        return { available: names.includes(LOCAL_MODEL) || names.includes(`${LOCAL_MODEL}:latest`), model: LOCAL_MODEL };
    } catch {
        return { available: false, model: LOCAL_MODEL };
    }
}

async function chat(request) {
    const rules = loadRules();
    const system = `${CHAT_INSTRUCTIONS}\n\nRegras do Taller (fontes verificadas):\n${rules.map((r) => r.line).join("\n")}`;
    const res = await fetch(`${OLLAMA}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            model: LOCAL_MODEL,
            stream: false,
            format: chatSchema(),
            options: { num_ctx: 8192, temperature: 0.1 },
            messages: [{ role: "system", content: system }, { role: "user", content: transcript(request) }],
        }),
    });
    if (!res.ok) throw new Error(`The local model did not answer (HTTP ${res.status}). Is Ollama running?`);
    const json = await res.json();
    let out;
    try {
        out = JSON.parse(json.message.content);
    } catch {
        throw new Error("The local model returned something that is not a reply. Try again.");
    }
    // The 7B model often leaves "cores" empty in a longer conversation even
    // when the expert just described a colour (seen in dirigir_local.cjs).
    // A second, narrow call asks for the study alone. Still local and free.
    let cores = out.cores;
    const lastUser = [...request.messages].reverse().find((m) => m.role === "user")?.text || "";
    if (!(Array.isArray(cores) && cores.length) && COLOUR_WORDS.test(lastUser)) {
        cores = await studyOnly(lastUser);
    }
    // Only rules the reply actually cites, and only ones that exist.
    const cited = new Set((out.resposta || "").match(/R\d+/g) || []);
    const sources = rules.filter((r) => cited.has(r.id)).map(({ id, label, claim }) => ({ id, label, claim }));
    return {
        reply: (out.resposta || "").trim(),
        colours: studyColours(cores, request.messages),
        sources,
        model: LOCAL_MODEL,
    };
}

function schema() {
    const color = { anyOf: [{ type: "null" }, {
        type: "object",
        properties: { hex: { type: "string" }, origem: { type: "string", enum: ["usuario", "proposta"] } },
        required: ["hex", "origem"], additionalProperties: false,
    }] };
    const textOrNull = { type: ["string", "null"] };
    const action = {
        type: "object",
        properties: {
            tipo: { type: "string", enum: ["rampa", "correcao", "degrade", "agrupar", "ajuste", "pergunta"] },
            alvos: { type: "array", items: { type: "string" } },
            areas: { type: "array", items: { type: "integer" } },
            nome_detector: textOrNull,
            sombra: color, meio: color, luz: color, cor: color, cor_inicio: color, cor_fim: color,
            direcao: textOrNull, ajuste: textOrNull,
            fatia: { anyOf: [{ type: "null" }, { type: "string", enum: ["sombra", "meio", "luz"] }] },
            pergunta: textOrNull,
        },
        required: ["tipo", "alvos", "areas", "nome_detector", "sombra", "meio", "luz", "cor",
            "cor_inicio", "cor_fim", "direcao", "ajuste", "fatia", "pergunta"],
        additionalProperties: false,
    };
    return { type: "object", properties: { acoes: { type: "array", items: action } },
        required: ["acoes"], additionalProperties: false };
}

// --- the key ------------------------------------------------------------------

function keyFile(app) {
    return path.join(app.getPath("userData"), "ai-key.bin");
}

function readKey(app) {
    try {
        const buf = fs.readFileSync(keyFile(app));
        return safeStorage.decryptString(buf);
    } catch {
        return null;
    }
}

// --- the request ----------------------------------------------------------------

// What the model reads: the painting, the layers already made, the areas the
// expert has selected right now, then the conversation so far.
function transcript({ messages, context }) {
    const lines = [];
    if (context?.imageName) lines.push(`Pintura aberta: ${context.imageName}.`);
    if (context?.layers?.length) lines.push(`Camadas já pintadas: ${context.layers.join("; ")}.`);
    if (context?.areas?.length) {
        lines.push("Áreas selecionadas agora:");
        for (const a of context.areas) lines.push(`  ${a.n}: ${a.description}`);
    } else {
        lines.push("Nenhuma área selecionada agora.");
    }
    lines.push("");
    for (const m of messages) {
        lines.push(m.role === "user" ? `Especialista: ${m.text}`
            : m.from === "local" ? `Assistente local: ${m.text}` : `Você (antes): ${m.text}`);
    }
    return lines.join("\n");
}

function outputText(resp) {
    for (const item of resp.output || []) {
        if (item.type !== "message") continue;
        for (const part of item.content || []) {
            if (part.type === "output_text") return part.text;
            if (part.type === "refusal") throw new Error(`The model declined: ${part.refusal}`);
        }
    }
    throw new Error("The model returned no text");
}

function normalize(s) {
    return (s || "").toLowerCase().replace(/\s+/g, " ").trim();
}

async function plan(app, request) {
    const replay = process.env.TALLER_AI_REPLAY;
    if (replay) {
        const { entries } = JSON.parse(fs.readFileSync(replay, "utf8"));
        const last = normalize([...request.messages].reverse().find((m) => m.role === "user")?.text);
        const hit = entries.find((e) => normalize(e.match) === last);
        if (!hit) throw new Error(`No recorded plan for: "${last}" (TALLER_AI_REPLAY)`);
        return { ...hit.plan, model: "replay", costUsd: 0 };
    }
    // The key saved in the app; else the developer's environment (experiment
    // scripts and end-to-end tests run that way). Neither reaches the page.
    const key = readKey(app) || process.env.OPENAI_API_KEY || null;
    if (!key) throw new Error("No API key. Add one in the AI section.");
    const content = [{ type: "input_text", text: transcript(request) }];
    if (typeof request.image === "string" && request.image.startsWith("data:image/")) {
        content.push({ type: "input_image", image_url: request.image, detail: "auto" });
    }
    // TALLER_AI_DEBUG_DIR: keep what GPT was sent (the text and the marked
    // photo), to check it by eye.
    const debugDir = process.env.TALLER_AI_DEBUG_DIR;
    if (debugDir) {
        fs.mkdirSync(debugDir, { recursive: true });
        const stamp = Date.now();
        fs.writeFileSync(path.join(debugDir, `${stamp}_pedido.txt`), transcript(request));
        if (request.image) fs.writeFileSync(path.join(debugDir, `${stamp}_foto.jpg`), Buffer.from(request.image.split(",")[1], "base64"));
    }
    const body = {
        model: MODEL,
        reasoning: { effort: "low" },
        store: false,
        instructions: INSTRUCTIONS
            + (request.messages.some((m) => m.from === "local") ? LOCAL_NOTE : "")
            + (request.image ? IMAGE_NOTE : ""),
        input: [{ role: "user", content }],
        text: { format: { type: "json_schema", name: "taller_plano", strict: true, schema: schema() } },
    };
    const res = await fetch(URL, {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify(body),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
        const msg = json?.error?.message || `HTTP ${res.status}`;
        throw new Error(res.status === 401 ? "The API key was rejected (401). Check or replace it." : msg);
    }
    const parsed = JSON.parse(outputText(json));
    const usage = json.usage || {};
    const costUsd = (usage.input_tokens || 0) * PRICE_IN + (usage.output_tokens || 0) * PRICE_OUT;
    return { ...parsed, model: MODEL, costUsd };
}

function register(ipcMain, app) {
    ipcMain.handle("ai:keyStatus", () => ({
        hasKey: !!readKey(app) || !!process.env.OPENAI_API_KEY,
        // A key from the environment cannot be removed from inside the app.
        keyFromEnv: !readKey(app) && !!process.env.OPENAI_API_KEY,
        canEncrypt: safeStorage.isEncryptionAvailable(),
        replay: !!process.env.TALLER_AI_REPLAY,
    }));
    ipcMain.handle("ai:setKey", (_e, { key }) => {
        const k = (key || "").trim();
        if (!/^sk-[A-Za-z0-9_-]{20,}$/.test(k)) throw new Error("That does not look like an OpenAI API key (sk-...).");
        if (!safeStorage.isEncryptionAvailable()) throw new Error("This system cannot encrypt the key; not saved.");
        fs.mkdirSync(path.dirname(keyFile(app)), { recursive: true });
        fs.writeFileSync(keyFile(app), safeStorage.encryptString(k));
        return true;
    });
    ipcMain.handle("ai:clearKey", () => {
        fs.rmSync(keyFile(app), { force: true });
        return true;
    });
    ipcMain.handle("ai:plan", (_e, request) => plan(app, request));
    ipcMain.handle("ai:localStatus", () => localStatus());
    ipcMain.handle("ai:chat", (_e, request) => chat(request));
}

module.exports = {
    register, INSTRUCTIONS, BASE_INSTRUCTIONS, GRADIENT_RULE, MODEL, URL, schema, transcript, outputText,
    chat, localStatus, loadRules, LOCAL_NOTE, studyColours,
};
