import React, { useCallback, useEffect, useRef, useState } from "react";
import TopBar from "@/features/topbar/TopBar";
import type { MenuGroup } from "@/features/topbar/TopBarMenu";
import LeftToolbar from "@/features/toolbar/LeftToolbar";
import RightSidebar from "@/features/sidebar/RightSidebar";
import Home from "@/features/home/Home";
import OnboardingPanel from "@/features/onboarding/OnboardingPanel";
import RecolorFrame, { type RecolorFrameHandle } from "@/features/frame/RecolorFrame";
import { paintCircle, paintStroke } from "@/features/frame/utils/paintMask";
import { alphaMaskToDataUrl, dataUrlToAlphaMask, getImageNaturalSize, makeThumbnail, compareToReference, urlToDataUrl } from "@/features/frame/utils/imageIO";
import { buildJotgBytes, parseJotgBytes, suggestedJotgFileName } from "@/services/jotgFormat";
import { saveProject, openProjectDialog, openProjectPath, exportImage } from "@/services/electronAPI";
import { getRecentProjects, addRecentProject, removeRecentProject, type RecentProjectEntry } from "@/services/recentProjects";
import { hasSeenOnboarding, markOnboardingSeen } from "@/services/onboarding";
import { DEFAULT_SWATCHES, DEFAULT_RAMP_LOWLIGHT, DEFAULT_RAMP_HIGHLIGHT } from "@/features/sidebar/palette";
import type { ReferenceResult } from "@/features/sidebar/ReferenceSection";
import type { ToolType, TabInfo, Layer, FrameState, LayerSource } from "@/types/app";
import sampleBwMan from "@/assets/samples/BW_man.jpeg";
import { aiAvailable, aiKeyStatus, aiSetKey, aiClearKey, aiPlan, aiLocalStatus, aiChat, type AiKeyStatus, type AiLocalStatus, type AiMessage } from "@/services/ai";
import { rampForAction, gradientForAction, adjustRamp, studyAction, ACTION_LABEL } from "@/features/ai/plan";
import { unionOf, summarizeArea, type AreaSummary } from "@/features/ai/areas";
import { markedImageDataUrl } from "@/features/ai/markedImage";
import { pendingForGpt, type AiTurn, type PlanCard } from "@/features/ai/turns";

// Single-letter tool shortcuts (design doc §24 + docs/roadmap.md Fase A —
// Blender-style scroll/middle-drag for zoom/pan live in RecolorFrame; these
// are the Photoshop-style "press a letter" half of the hybrid). "m" is here
// because the Auto Segment tool it selects is live (Fase C) — its toolbar
// tooltip had been advertising the shortcut while the mapping was missing.
const TOOL_SHORTCUTS: Record<string, ToolType> = {
    v: "select",
    l: "lasso",
    b: "brush",
    e: "eraser",
    m: "autoSegment",
    z: "zoom",
    h: "pan",
};

// Used only as the default project title when saving — strips the original
// image's file extension ("painting.png" → "painting") rather than
// inventing a separate "project name" field/UI this phase doesn't need yet.
function titleFromImageName(name: string): string {
    const idx = name.lastIndexOf(".");
    return idx > 0 ? name.slice(0, idx) : name;
}

const App: React.FC = () => {
    const [tabs, setTabs] = useState<TabInfo[]>([]);
    const [activeTabId, setActiveTabId] = useState<string | null>(null);
    const [tool, setTool] = useState<ToolType>("select");
    const recolorFrameRef = useRef<RecolorFrameHandle>(null);

    // .jotg project persistence (docs/roadmap.md Fase B). recentProjects is
    // seeded from localStorage once and kept in sync locally (see
    // services/recentProjects.ts) rather than re-read on every render.
    const [recentProjects, setRecentProjects] = useState<RecentProjectEntry[]>(() => getRecentProjects());
    const [projectError, setProjectError] = useState<string | null>(null);
    const [referenceResult, setReferenceResult] = useState<ReferenceResult>(null);

    // What the canvas frame knows and the inspector needs: image size, the
    // live selection, backend status. RecolorFrame reports it (see its
    // onFrameState prop) rather than having that state lifted up here — the
    // frame is still its only owner. useCallback because the frame reports
    // from an effect that depends on this identity.
    const [frameState, setFrameState] = useState<FrameState>({
        naturalWidth: 0,
        naturalHeight: 0,
        selection: null,
        status: null,
    });
    const handleFrameState = useCallback((next: FrameState) => setFrameState(next), []);

    // Onboarding (services/onboarding.ts) — shown automatically once, and
    // reachable anytime via Home's "Learn the two strokes" entry.
    const [onboardingOpen, setOnboardingOpen] = useState(false);
    useEffect(() => {
        if (!hasSeenOnboarding()) setOnboardingOpen(true);
    }, []);
    function closeOnboarding() {
        setOnboardingOpen(false);
        markOnboardingSeen();
    }

    // Handler de abrir imagem (Electron ou mock)
    const handleOpenImage = async () => {
        if (!window.electronAPI) {
            // Fallback: file input para navegador
            const input = document.createElement("input");
            input.type = "file";
            input.accept = "image/*";
            input.onchange = (e: Event) => {
                const file = (e.target as HTMLInputElement).files?.[0];
                if (file) {
                    const reader = new FileReader();
                    reader.onload = () => {
                        const newTab: TabInfo = {
                            id: crypto.randomUUID(),
                            name: file.name,
                            active: true,
                            imageData: { src: reader.result as string, name: file.name },
                            layers: [],
                            activeLayerId: null,
                        };
                        setTabs(prev => prev.map(t => ({ ...t, active: false })).concat(newTab));
                        setActiveTabId(newTab.id);
                    };
                    reader.readAsDataURL(file);
                }
            };
            input.click();
            return;
        }
        const file = await window.electronAPI.openImageDialog();
        if (!file) return;
        const newTab: TabInfo = {
            id: crypto.randomUUID(),
            name: file.name,
            active: true,
            imageData: file,
            layers: [],
            activeLayerId: null,
        };
        setTabs(prev => prev.map(t => ({ ...t, active: false })).concat(newTab));
        setActiveTabId(newTab.id);
    };


    // Home's "Benchmark & test corpus" entry — opens a genuine ground-truth
    // pair (a black-and-white photo with a real color record, unlike a
    // freely-picked image) as a new tab, so "try a known pair" is a real
    // action rather than a claim about running an actual benchmark (see the
    // redesign plan's scope cuts: no aggregate IoU numbers are fabricated).
    async function handleOpenSample() {
        const src = await urlToDataUrl(sampleBwMan);
        const newTab: TabInfo = {
            id: crypto.randomUUID(),
            name: "BW_man.jpeg",
            active: true,
            imageData: { src, name: "BW_man.jpeg" },
            layers: [],
            activeLayerId: null,
        };
        setTabs(prev => prev.map(t => ({ ...t, active: false })).concat(newTab));
        setActiveTabId(newTab.id);
    }

    const handleCloseTab = (id: string) => {
        const idx = tabs.findIndex(t => t.id === id);
        const newTabs = tabs.filter(t => t.id !== id);
        if (newTabs.length > 0) {
            const next = newTabs[Math.max(idx - 1, 0)];
            setActiveTabId(next.id);
            setTabs(
                newTabs.map(t =>
                    t.id === next.id ? { ...t, active: true } : { ...t, active: false }
                )
            );
        } else {
            setTabs([]);
            setActiveTabId(null);
        }
    };

    const handleSelectTab = (id: string) => {
        setTabs(prev =>
            prev.map(t =>
                t.id === id ? { ...t, active: true } : { ...t, active: false }
            )
        );
        setActiveTabId(id);
    };

    // Add new tab (abre imagem)
    const handleAddTab = handleOpenImage;

    // --- Layers ------------------------------------------------------
    // All layer state lives here (per-tab, in TabInfo), same pattern
    // already used for tabs themselves. RecolorFrame composites+renders
    // them; RightSidebar (Layers/Palette tabs) lists and edits them.

    function updateActiveTab(updater: (tab: TabInfo) => TabInfo) {
        if (!activeTabId) return;
        setTabs(prev => prev.map(t => (t.id === activeTabId ? updater(t) : t)));
    }

    // `style` lets the AI assistant create a layer already painted the way
    // the expert described it (colours, gradient, a name from the sentence)
    // instead of the default ochre that "Create layer" starts from.
    function addLayerFromSelection(maskAlpha: Uint8ClampedArray, source: LayerSource,
        style?: Partial<Pick<Layer, "name" | "color" | "rampLowlight" | "rampHighlight" | "gradientTo" | "gradientDirection">>) {
        updateActiveTab(tab => {
            const layer: Layer = {
                id: crypto.randomUUID(),
                name: `Layer ${tab.layers.length + 1}`,
                maskAlpha,
                color: DEFAULT_SWATCHES[0],
                intensity: 80,
                visible: true,
                // Value Ramp, not Hue Shift, is the default for a freshly
                // committed selection: the museum reference this app targets
                // (Torres-García) mixes distinct pigments within one nominal
                // color by stroke, which is a lightness effect a single hue
                // shift can't reproduce — see utils/recolor.ts header. Hue
                // Shift is still one click away in the Method switch for a
                // flat single-color fill.
                method: "valueRamp",
                rampLowlight: DEFAULT_RAMP_LOWLIGHT,
                rampHighlight: DEFAULT_RAMP_HIGHLIGHT,
                source,
                ...style,
            };
            return { ...tab, layers: [...tab.layers, layer], activeLayerId: layer.id };
        });
    }

    function updateActiveLayer(patch: Partial<Pick<Layer, "color" | "intensity" | "method" | "rampLowlight" | "rampHighlight" | "gradientTo" | "gradientDirection">>) {
        updateActiveTab(tab => ({
            ...tab,
            layers: tab.layers.map(l => (l.id === tab.activeLayerId ? { ...l, ...patch } : l)),
        }));
    }

    // --- Reference image + ΔE (RightSidebar's Reference tab) ---------
    // A user-loaded color photo of the same painting, compared against the
    // live composite via real CIEDE2000 (utils/deltaE.ts) — never a
    // fabricated number. Reuses the same open-a-file flow as
    // handleOpenImage, just writing into the active tab instead of
    // creating a new one.
    async function handleLoadReferenceImage() {
        if (!activeTabId) return;
        if (!window.electronAPI) {
            const input = document.createElement("input");
            input.type = "file";
            input.accept = "image/*";
            input.onchange = (e: Event) => {
                const file = (e.target as HTMLInputElement).files?.[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = () => {
                    updateActiveTab(tab => ({ ...tab, referenceImage: { src: reader.result as string, name: file.name } }));
                };
                reader.readAsDataURL(file);
            };
            input.click();
            return;
        }
        const file = await window.electronAPI.openImageDialog();
        if (!file) return;
        updateActiveTab(tab => ({ ...tab, referenceImage: file }));
    }

    const handleClearReference = () => updateActiveTab(tab => ({ ...tab, referenceImage: undefined }));

    // Brush/Eraser (RecolorFrame → PointerPaintLayer) paint directly into the
    // active layer's mask alpha — width/height come from the caller (the
    // image's natural size, which only RecolorFrame tracks) rather than
    // being stored here.
    function handlePaintActiveLayer(
        x: number,
        y: number,
        radius: number,
        width: number,
        height: number,
        erase: boolean,
        prev?: { x: number; y: number }
    ) {
        const value = erase ? 0 : 255;
        updateActiveTab(tab => {
            if (!tab.activeLayerId) return tab;
            return {
                ...tab,
                layers: tab.layers.map(l =>
                    l.id === tab.activeLayerId
                        ? {
                            ...l,
                            // `prev` present = mid-drag, so fill the gap since
                            // the last pointer event instead of leaving a dot.
                            maskAlpha: prev
                                ? paintStroke(l.maskAlpha, width, height, prev.x, prev.y, x, y, radius, value)
                                : paintCircle(l.maskAlpha, width, height, x, y, radius, value),
                        }
                        : l
                ),
            };
        });
    }

    const handleSelectColor = (hex: string) => updateActiveLayer({ color: hex });
    const handleIntensityChange = (intensity: number) => updateActiveLayer({ intensity });
    const handleMethodChange = (method: Layer["method"]) => updateActiveLayer({ method });
    const handleRampLowlightChange = (hex: string) => updateActiveLayer({ rampLowlight: hex });
    const handleRampHighlightChange = (hex: string) => updateActiveLayer({ rampHighlight: hex });

    const handleSelectLayer = (id: string) => updateActiveTab(tab => ({ ...tab, activeLayerId: id }));

    const handleToggleLayerVisibility = (id: string) => updateActiveTab(tab => ({
        ...tab,
        layers: tab.layers.map(l => (l.id === id ? { ...l, visible: !l.visible } : l)),
    }));

    const handleRemoveLayer = (id: string) => updateActiveTab(tab => ({
        ...tab,
        layers: tab.layers.filter(l => l.id !== id),
        activeLayerId: tab.activeLayerId === id ? null : tab.activeLayerId,
    }));

    // Layers used to only ever get an auto-generated "Layer N" name with no
    // way to change it — a real, if small, instance of the layer stack not
    // feeling like something the user owns. Double-click in LayersSection.
    const handleRenameLayer = (id: string, name: string) => updateActiveTab(tab => ({
        ...tab,
        layers: tab.layers.map(l => (l.id === id ? { ...l, name } : l)),
    }));

    // Flatten: pull the composited result out of RecolorFrame, make it the
    // tab's new base image, and clear the layer stack — layers become
    // permanent pixels, same semantics as "flatten image" in any editor.
    //
    // Confirmed first, because there is no Undo yet: baking replaces the base
    // image and discards every layer, so a mis-click costs the whole session's
    // work with no way back.
    function handleBake() {
        const dataUrl = recolorFrameRef.current?.getCompositeDataUrl();
        if (!dataUrl) return;
        const count = layers.length;
        const ok = window.confirm(
            `Achatar ${count} camada${count === 1 ? "" : "s"} na imagem?\n\n` +
            "As camadas viram pixels permanentes e a lista é esvaziada. " +
            "Isso ainda não pode ser desfeito — exporte ou salve o projeto antes se quiser voltar atrás."
        );
        if (!ok) return;
        updateActiveTab(tab => ({
            ...tab,
            imageData: tab.imageData ? { ...tab.imageData, src: dataUrl } : tab.imageData,
            layers: [],
            activeLayerId: null,
        }));
    }

    const activeTab = tabs.find(t => t.id === activeTabId);
    const activeImage = activeTab?.imageData;
    const layers = activeTab?.layers ?? [];
    const activeLayerId = activeTab?.activeLayerId ?? null;
    const referenceImage = activeTab?.referenceImage;

    // Recompute the ΔE reading whenever the reference or the recolored
    // result changes. Debounced: `layers` also changes on every brush
    // stroke while painting, and each comparison decodes two full-size
    // images — without this, dragging the brush would trigger a decode on
    // every pointer move.
    useEffect(() => {
        if (!referenceImage) { setReferenceResult(null); return; }
        let cancelled = false;
        const id = window.setTimeout(() => {
            const composite = recolorFrameRef.current?.getCompositeDataUrl();
            if (!composite) return;
            compareToReference(composite, referenceImage.src)
                .then(res => { if (!cancelled) setReferenceResult(res); })
                .catch(() => { if (!cancelled) setReferenceResult(null); });
        }, 400);
        return () => { cancelled = true; window.clearTimeout(id); };
        // `activeTab?.layers` (not the `layers` fallback-to-[] below) so this
        // depends on a reference that's stable unless the layers actually
        // change — `layers ?? []` would make a new array every render with
        // no active tab and re-run this on every keystroke.
    }, [referenceImage, activeTab?.layers]);

    // Thin wrappers around RecolorFrame's imperative handle — same pattern
    // as handleBake below, used by the topbar menu (View/Edit groups) so
    // frame-internal state (zoom, the in-progress marker mask) doesn't have
    // to be lifted into App just to be reachable from the menu.
    const handleClearSelection = () => recolorFrameRef.current?.clearSelection();

    // --- AI colour assistant (features/ai, ai-main.cjs) ----------------
    // One conversation per tab. The model only reads text: the painting's
    // name, the layers, and the numbered areas selected right now; it
    // answers with actions, and nothing is painted until Apply.
    const [aiStatus, setAiStatus] = useState<AiKeyStatus | null>(null);
    const [aiByTab, setAiByTab] = useState<Record<string, { turns: AiTurn[]; busy: boolean; error: string | null }>>({});
    // The free local model (Ollama), when installed: it takes the
    // conversation, and GPT is only called on the expert's "Send to GPT".
    const [aiLocal, setAiLocal] = useState<AiLocalStatus | null>(null);
    useEffect(() => {
        if (!aiAvailable()) return;
        aiKeyStatus().then(setAiStatus).catch(() => setAiStatus(null));
        aiLocalStatus().then(setAiLocal).catch(() => setAiLocal(null));
    }, []);
    const aiState = (activeTabId && aiByTab[activeTabId]) || { turns: [], busy: false, error: null };
    function setAiFor(tabId: string, f: (s: { turns: AiTurn[]; busy: boolean; error: string | null }) => { turns: AiTurn[]; busy: boolean; error: string | null }) {
        setAiByTab(prev => ({ ...prev, [tabId]: f(prev[tabId] ?? { turns: [], busy: false, error: null }) }));
    }
    async function handleAiSaveKey(key: string) {
        try {
            await aiSetKey(key);
            setAiStatus(await aiKeyStatus());
        } catch (err) {
            if (activeTabId) setAiFor(activeTabId, s => ({ ...s, error: err instanceof Error ? err.message : String(err) }));
        }
    }
    async function handleAiClearKey() {
        await aiClearKey();
        setAiStatus(await aiKeyStatus());
    }
    // What the assistant's "areas" are: the selection on the canvas (any
    // tool; Auto Segment can hold several), or -- when nothing is selected --
    // the active layer, so a layer made earlier can still be talked about
    // and repainted. The layer stays area 1 and is named in its description.
    const activeLayer = layers.find(l => l.id === activeLayerId) ?? null;
    function aiAreas(): { areas: (AreaSummary & { alpha: Uint8ClampedArray })[]; layer: Layer | null } {
        const selected = recolorFrameRef.current?.getSelectionAreas() ?? [];
        if (selected.length || !activeLayer) return { areas: selected, layer: null };
        const base = recolorFrameRef.current?.getBaseImageData() ?? null;
        if (!base) return { areas: [], layer: null };
        const s = summarizeArea(1, activeLayer.maskAlpha, base.width, base.height, base.data);
        return s
            ? { areas: [{ ...s, description: `camada "${activeLayer.name}", ${s.description}`, alpha: activeLayer.maskAlpha }], layer: activeLayer }
            : { areas: [], layer: null };
    }
    async function handleAiSend(text: string) {
        const tabId = activeTabId;
        if (!tabId) return;
        const history: AiMessage[] = (aiByTab[tabId]?.turns ?? []).filter(t => !t.sentToGpt).map(t => t.message);
        const areas = aiAreas().areas.map(a => ({ n: a.n, description: a.description }));
        const context = { imageName: activeImage?.name, layers: layers.map(l => l.name), areas };
        setAiFor(tabId, s => ({ ...s, busy: true, error: null, turns: [...s.turns, { message: { role: "user", text }, cards: [] }] }));
        if (aiLocal?.available) {
            try {
                const res = await aiChat({ messages: [...history, { role: "user", text }], context });
                // The colour study: each option is a card that paints the
                // selection directly (free), with the Taller swap like any plan.
                const study: PlanCard[] = (res.colours ?? []).map(c => ({ id: crypto.randomUUID(), action: studyAction(c.name, c.hex, c.typed), state: "open", study: true }));
                setAiFor(tabId, s => ({ ...s, busy: false, turns: [...s.turns, { message: { role: "assistant", text: res.reply || "…", from: "local" }, cards: study, sources: res.sources }] }));
            } catch (err) {
                setAiFor(tabId, s => ({ ...s, busy: false, error: err instanceof Error ? err.message : String(err) }));
            }
            return;
        }
        await planWithGpt(tabId, [...history, { role: "user", text }], context);
    }
    // The paid call, on the expert's "Send to GPT": the expert's own messages
    // since the last one (the local replies go along, marked as such), plus
    // the grey photo with the selected areas outlined and numbered, so GPT
    // can see where each area is and how its grey runs.
    async function handleAiSendToGpt() {
        const tabId = activeTabId;
        if (!tabId) return;
        const messages = pendingForGpt(aiByTab[tabId]?.turns ?? []).map(t => t.message);
        if (!messages.some(m => m.role === "user")) return;
        const selected = aiAreas().areas;
        const base = recolorFrameRef.current?.getBaseImageData() ?? null;
        const image = base && selected.length ? markedImageDataUrl(base, selected) ?? undefined : undefined;
        const context = { imageName: activeImage?.name, layers: layers.map(l => l.name), areas: selected.map(a => ({ n: a.n, description: a.description })) };
        const n = messages.filter(m => m.role === "user").length;
        const what = `${n === 1 ? "your message" : `your ${n} messages`}${image ? ` + photo, ${selected.length} area${selected.length === 1 ? "" : "s"} numbered` : ""}`;
        setAiFor(tabId, s => ({ ...s, busy: true, error: null, turns: [...s.turns, { message: { role: "user", text: what }, cards: [], sentToGpt: true }] }));
        await planWithGpt(tabId, messages, context, image);
    }
    async function planWithGpt(tabId: string, messages: AiMessage[], context: { imageName?: string; layers: string[]; areas: { n: number; description: string }[] }, image?: string) {
        try {
            const res = await aiPlan({ messages, context, image });
            const questions = res.acoes.filter(a => a.tipo === "pergunta" && a.pergunta).map(a => a.pergunta as string);
            const actions = res.acoes.filter(a => a.tipo !== "pergunta");
            const reply = [
                ...questions,
                actions.length ? `${actions.length} action${actions.length === 1 ? "" : "s"}: ${actions.map(a => ACTION_LABEL[a.tipo]).join(", ")}.` : "",
            ].filter(Boolean).join(" ");
            const cards: PlanCard[] = actions.map(action => ({ id: crypto.randomUUID(), action, state: "open" }));
            setAiFor(tabId, s => ({ ...s, busy: false, turns: [...s.turns, { message: { role: "assistant", text: reply || "No action." }, cards, costUsd: res.costUsd }] }));
        } catch (err) {
            setAiFor(tabId, s => ({ ...s, busy: false, error: err instanceof Error ? err.message : String(err) }));
        }
    }
    function markCard(card: PlanCard, state: PlanCard["state"]) {
        if (!activeTabId) return;
        setAiFor(activeTabId, s => ({ ...s, turns: s.turns.map(t => ({ ...t, cards: t.cards.map(c => (c.id === card.id ? { ...c, state } : c)) })) }));
    }
    function handleAiApply(card: PlanCard) {
        const a = card.action;
        if (a.tipo === "ajuste") {
            const layer = layers.find(l => l.id === activeLayerId);
            if (!layer || !a.ajuste) return;
            const ramp = adjustRamp({ lowlight: layer.rampLowlight ?? DEFAULT_RAMP_LOWLIGHT, main: layer.color, highlight: layer.rampHighlight ?? DEFAULT_RAMP_HIGHLIGHT }, a.ajuste, a.fatia);
            updateActiveLayer({
                color: ramp.main, rampLowlight: ramp.lowlight, rampHighlight: ramp.highlight,
                gradientTo: layer.gradientTo ? adjustRamp(layer.gradientTo, a.ajuste, a.fatia) : undefined,
            });
            markCard(card, "applied");
            return;
        }
        const { areas, layer: targetLayer } = aiAreas();
        // Nothing selected, a layer active: repaint that layer in place.
        if (targetLayer) {
            if (a.tipo === "degrade") {
                const g = gradientForAction(a);
                if (!g) return;
                updateActiveLayer({ method: "valueRamp", color: g.from.main, rampLowlight: g.from.lowlight, rampHighlight: g.from.highlight, gradientTo: g.to, gradientDirection: g.direction });
            } else {
                const ramp = rampForAction(a);
                if (!ramp) return;
                updateActiveLayer({ method: "valueRamp", color: ramp.main, rampLowlight: ramp.lowlight, rampHighlight: ramp.highlight, gradientTo: undefined });
            }
            markCard(card, "applied");
            return;
        }
        const mask = unionOf(areas, a.areas);
        if (!mask) return;
        const name = a.alvos[0] ? a.alvos[0].charAt(0).toUpperCase() + a.alvos[0].slice(1) : undefined;
        const source: LayerSource = { method: "AI", origin: "region", marks: a.areas.length || areas.length };
        if (a.tipo === "degrade") {
            const g = gradientForAction(a);
            if (!g) return;
            addLayerFromSelection(mask, source, {
                name, color: g.from.main, rampLowlight: g.from.lowlight, rampHighlight: g.from.highlight,
                gradientTo: g.to, gradientDirection: g.direction,
            });
        } else {
            const ramp = rampForAction(a);
            if (!ramp) return;
            addLayerFromSelection(mask, source, { name, color: ramp.main, rampLowlight: ramp.lowlight, rampHighlight: ramp.highlight });
        }
        markCard(card, "applied");
    }
    function handleAiFind(card: PlanCard) {
        if (!card.action.nome_detector) return;
        setTool("autoSegment");
        recolorFrameRef.current?.findByNames(card.action.nome_detector);
    }
    const handleCreateLayer = () => recolorFrameRef.current?.commitSelection();
    const handleZoomIn = () => recolorFrameRef.current?.zoomIn();
    const handleZoomOut = () => recolorFrameRef.current?.zoomOut();
    const handleZoomFit = () => recolorFrameRef.current?.zoomFit();
    const handleZoom100 = () => recolorFrameRef.current?.zoom100();
    const handleCycleViewMode = () => recolorFrameRef.current?.cycleViewMode();

    // --- .jotg project persistence (docs/roadmap.md Fase B) -----------
    // Building the zip (services/jotgFormat.ts) and encoding masks to PNG
    // (utils/imageIO.ts) both happen here in the renderer — Electron only
    // does the privileged part (native dialog + disk), same division as
    // segmentation. addRecentProject/removeRecentProject persist to
    // localStorage immediately; recentProjects state is re-read right after
    // so the UI reflects it without a page reload.

    async function handleSaveProject() {
        if (!activeTab?.imageData) return;
        try {
            const { width, height } = await getImageNaturalSize(activeTab.imageData.src);
            const compositeUrl = recolorFrameRef.current?.getCompositeDataUrl() ?? activeTab.imageData.src;
            const thumbnailDataUrl = await makeThumbnail(compositeUrl, 160);
            const title = titleFromImageName(activeTab.imageData.name);

            const bytes = await buildJotgBytes({
                title,
                author: "",
                imageWidth: width,
                imageHeight: height,
                imageDataUrl: activeTab.imageData.src,
                thumbnailDataUrl,
                layers: activeTab.layers.map((l) => ({
                    id: l.id,
                    name: l.name,
                    color: l.color,
                    intensity: l.intensity,
                    visible: l.visible,
                    method: l.method,
                    rampLowlight: l.rampLowlight,
                    rampHighlight: l.rampHighlight,
                    gradientTo: l.gradientTo,
                    gradientDirection: l.gradientDirection,
                    maskDataUrl: alphaMaskToDataUrl(l.maskAlpha, width, height),
                })),
                palette: DEFAULT_SWATCHES,
            });

            const result = await saveProject(bytes, suggestedJotgFileName(title));
            if (!result) return; // user cancelled the save dialog

            addRecentProject({ path: result.path, title, thumbnail: thumbnailDataUrl, lastOpened: new Date().toISOString(), layerCount: activeTab.layers.length });
            setRecentProjects(getRecentProjects());
            setProjectError(null);
        } catch (err) {
            console.error("Erro ao salvar projeto:", err);
            setProjectError(err instanceof Error ? err.message : String(err));
        }
    }

    async function loadJotgIntoNewTab(bytes: Uint8Array, path: string) {
        const project = await parseJotgBytes(bytes);
        // One mask at a time, not Promise.all: each decode holds a full-size
        // bitmap and canvas, and a project with a layer per area (255 on
        // Cidade construtiva) made Chromium give up with "The source image
        // cannot be decoded" when they all ran at once. 20 at once was fine.
        const layers: Layer[] = [];
        for (const l of project.layers) {
            layers.push({
                id: l.id,
                name: l.name,
                color: l.color,
                intensity: l.intensity,
                visible: l.visible,
                // Undefined on a project saved before this field existed —
                // App treats that the same as a freshly created layer.
                method: l.method ?? "hueShift",
                rampLowlight: l.rampLowlight ?? DEFAULT_RAMP_LOWLIGHT,
                rampHighlight: l.rampHighlight ?? DEFAULT_RAMP_HIGHLIGHT,
                gradientTo: l.gradientTo,
                gradientDirection: l.gradientDirection,
                maskAlpha: await dataUrlToAlphaMask(l.maskDataUrl, project.imageWidth, project.imageHeight),
            });
        }
        const newTab: TabInfo = {
            id: crypto.randomUUID(),
            name: project.title,
            active: true,
            imageData: { src: project.imageDataUrl, name: project.title },
            layers,
            activeLayerId: null,
        };
        setTabs(prev => prev.map(t => ({ ...t, active: false })).concat(newTab));
        setActiveTabId(newTab.id);

        addRecentProject({ path, title: project.title, thumbnail: project.thumbnailDataUrl, lastOpened: new Date().toISOString(), layerCount: project.layers.length });
        setRecentProjects(getRecentProjects());
        setProjectError(null);
    }

    async function handleOpenProjectDialog() {
        try {
            const result = await openProjectDialog();
            if (!result) return; // user cancelled
            await loadJotgIntoNewTab(result.bytes, result.path);
        } catch (err) {
            console.error("Erro ao abrir projeto:", err);
            setProjectError(err instanceof Error ? err.message : String(err));
        }
    }

    async function handleOpenRecentProject(path: string) {
        try {
            const result = await openProjectPath(path);
            if (!result) {
                // File moved/deleted since it was last opened — prune it
                // instead of leaving a dead entry the user would just hit
                // again.
                removeRecentProject(path);
                setRecentProjects(getRecentProjects());
                setProjectError("Esse projeto não foi encontrado — pode ter sido movido ou apagado.");
                return;
            }
            await loadJotgIntoNewTab(result.bytes, path);
        } catch (err) {
            console.error("Erro ao abrir projeto recente:", err);
            setProjectError(err instanceof Error ? err.message : String(err));
        }
    }

    function handleRemoveRecentProject(path: string) {
        removeRecentProject(path);
        setRecentProjects(getRecentProjects());
    }

    // --- Export ------------------------------------------------------
    // The flattened image, written to a file the user picks. This is the
    // product of the whole app and the button had no handler at all.
    async function handleExport() {
        if (!activeImage) return;
        const dataUrl = recolorFrameRef.current?.getCompositeDataUrl() ?? activeImage.src;
        try {
            const result = await exportImage(dataUrl, `${titleFromImageName(activeImage.name)}-recolor.png`);
            if (result) setProjectError(null);
        } catch (err) {
            console.error("Erro ao exportar imagem:", err);
            setProjectError(err instanceof Error ? err.message : String(err));
        }
    }

    // --- Keyboard ----------------------------------------------------
    // Single-letter tool shortcuts (design doc §24) AND the accelerators the
    // menu advertises. The menu has always *displayed* Ctrl+O/S/W/0/1 and +/-;
    // none of them were bound, because the only listener bailed out whenever a
    // modifier was held. Declared next to the handlers they invoke so the two
    // can't drift apart again.
    useEffect(() => {
        function onKeyDown(e: KeyboardEvent) {
            const target = e.target as HTMLElement | null;
            const typing = target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);
            if (typing) return;

            const mod = e.ctrlKey || e.metaKey;
            if (mod && !e.altKey) {
                const key = e.key.toLowerCase();
                const run = (fn: () => void) => { e.preventDefault(); fn(); };
                if (key === "o") return run(handleOpenImage);
                if (key === "s") return run(() => { if (activeImage) handleSaveProject(); });
                if (key === "w") return run(() => { if (activeTabId) handleCloseTab(activeTabId); });
                if (key === "e") return run(() => { if (activeImage) handleExport(); });
                if (key === "0") return run(handleZoomFit);
                if (key === "1") return run(handleZoom100);
                // Ctrl+D is "deselect" in every image editor people arrive
                // from; Electron's default for it (bookmark) means nothing here.
                if (key === "d") return run(handleClearSelection);
                return;
            }
            if (e.altKey) return;

            // Esc drops the current selection and its markers. Before, the
            // only ways out were the menu and the inspector's discard button,
            // and a wrong stroke is exactly when the hand wants a key. An open
            // menu or dialog owns Escape (it closes itself on the same key),
            // so this stays out of the way of those.
            if (e.key === "Escape") {
                if (onboardingOpen || document.querySelector('[role="menu"], [aria-modal="true"]')) return;
                handleClearSelection();
                return;
            }

            // Enter commits the current selection. "Create layer" moved into
            // the inspector, which is the right place for it but costs the
            // muscle memory of a button sitting next to the canvas — this
            // gives the loop back, and makes it better than it was: mark →
            // check → Enter → mark again, without the hand leaving the work.
            // Guarded on a selection existing, so Enter is inert otherwise.
            if (e.key === "Enter" && !e.shiftKey) {
                if (onboardingOpen || !frameState.selection) return;
                e.preventDefault();
                handleCreateLayer();
                return;
            }

            // "+"/"-" reach here unmodified: on most layouts "+" arrives as
            // shift+"=", so accept both spellings rather than only the literal.
            if (e.key === "+" || e.key === "=") { e.preventDefault(); handleZoomIn(); return; }
            if (e.key === "-" || e.key === "_") { e.preventDefault(); handleZoomOut(); return; }

            // Tab cycles Original -> Result -> Split, Blender's viewport-
            // shading-toggle idea applied to the canvas view (RecolorFrame's
            // cycleViewMode — a no-op with nothing to compare). preventDefault
            // is required here specifically: Tab's native behavior is to move
            // focus to the next element, which would otherwise silently steal
            // the keystroke and land focus somewhere in the toolbar.
            if (e.key === "Tab") { e.preventDefault(); handleCycleViewMode(); return; }

            // Picks one of SAM's ranked candidates (RecolorFrame's
            // selectSamCandidate — a no-op outside single-method SAM, or
            // before a candidate set has arrived, so this is safe to fire
            // unconditionally on any digit press).
            if (e.key === "1" || e.key === "2" || e.key === "3") {
                recolorFrameRef.current?.selectSamCandidate(Number(e.key) - 1);
                return;
            }

            const next = TOOL_SHORTCUTS[e.key.toLowerCase()];
            if (next) setTool(next);
        }
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [activeTabId, activeImage, frameState.selection, onboardingOpen]);

    // Full command menu (design doc §19). docs/roadmap.md Fase A: the goal
    // is the navigation skeleton existing, not every item working — most
    // entries below are disabled placeholders for subsystems later phases
    // build (Analysis → Fase C, Selection ops/Undo → Fase E, .jotg → Fase B).
    const menuGroups: MenuGroup[] = [
        {
            label: "File",
            items: [
                { label: "Open Image…", onClick: handleOpenImage, shortcut: "Ctrl+O" },
                { label: "Close Tab", onClick: () => activeTabId && handleCloseTab(activeTabId), disabled: !activeTabId, shortcut: "Ctrl+W" },
                { label: "Open Project (.jotg)…", onClick: handleOpenProjectDialog },
                { label: "Save Project (.jotg)", onClick: handleSaveProject, disabled: !activeImage, shortcut: "Ctrl+S" },
                { label: "Export Image…", onClick: handleExport, disabled: !activeImage, shortcut: "Ctrl+E" },
                { label: "Load Reference Image…", onClick: handleLoadReferenceImage, disabled: !activeImage },
            ],
        },
        {
            label: "Edit",
            items: [
                { label: "Undo", disabled: true, shortcut: "Ctrl+Z" },
                { label: "Redo", disabled: true, shortcut: "Ctrl+Shift+Z" },
                { label: "Clear Selection", onClick: handleClearSelection, disabled: !activeImage, shortcut: "Esc" },
            ],
        },
        { label: "Image", items: [{ label: "Image Size…", disabled: true }] },
        {
            label: "Selection",
            items: [
                { label: "Invert", disabled: true },
                { label: "Expand/Contract…", disabled: true },
            ],
        },
        {
            label: "Layer",
            items: [
                // Reachable from the menu now that committing a selection is
                // a single call on the frame's handle (it used to require the
                // context bar's own button and its own local state).
                { label: "Create Layer from Selection", onClick: handleCreateLayer, disabled: !frameState.selection },
                { label: "Delete Layer", disabled: true },
            ],
        },
        {
            label: "Analysis",
            items: [
                { label: "Run Segmentation", disabled: true },
                { label: "Compare Higra vs. SAM", disabled: true },
                { label: "Hierarchy View", disabled: true },
            ],
        },
        {
            label: "View",
            items: [
                { label: "Zoom In", onClick: handleZoomIn, disabled: !activeImage, shortcut: "+" },
                { label: "Zoom Out", onClick: handleZoomOut, disabled: !activeImage, shortcut: "-" },
                { label: "Zoom to Fit", onClick: handleZoomFit, disabled: !activeImage, shortcut: "Ctrl+0" },
                { label: "100%", onClick: handleZoom100, disabled: !activeImage, shortcut: "Ctrl+1" },
            ],
        },
        { label: "Help", items: [{ label: "About Recolor", disabled: true }] },
    ];

    // No document open = no editor. The Start screen used to render inside
    // the full editing chrome — tool rail, inspector tabs, Bake, Export, zoom
    // controls, all present and all inert — which announced "here is a tool
    // full of things you cannot use yet" before the user had done anything.
    // The window keeps only its titlebar (it has no OS chrome to fall back
    // on: electron.cjs runs frame:false), and entering a painting is a real
    // transition into the workshop.
    const hasDocument = !!activeImage;

    return (
        <div className="bg-bg w-screen h-screen flex flex-col">
            <TopBar
                tabs={tabs}
                onSelectTab={handleSelectTab}
                onCloseTab={handleCloseTab}
                onAddTab={handleAddTab}
                menuGroups={menuGroups}
                minimal={!hasDocument}
            />
            <div className="flex flex-1 min-h-0">
                {hasDocument && <LeftToolbar tool={tool} setTool={setTool} />}
                <main className={`flex-1 flex flex-col relative min-w-0 ${hasDocument ? "bg-canvas" : "bg-bg"}`}>
                    {projectError && (
                        <div className="absolute top-4 left-1/2 -translate-x-1/2 z-30 max-w-[80%] bg-danger/15 border border-danger/50 text-fg text-sm rounded-sm px-4 py-2 shadow-lg flex items-start gap-3">
                            <span className="font-medium text-danger shrink-0">Projeto:</span>
                            <span className="break-words">{projectError}</span>
                            <button
                                onClick={() => setProjectError(null)}
                                className="ml-2 text-fg-secondary hover:text-fg shrink-0"
                                aria-label="Fechar"
                            >
                                ×
                            </button>
                        </div>
                    )}
                    {activeImage ? (
                        <RecolorFrame
                            ref={recolorFrameRef}
                            imageData={activeImage}
                            tool={tool}
                            layers={layers}
                            activeLayerId={activeLayerId}
                            onCommitSelection={addLayerFromSelection}
                            onPaintLayer={handlePaintActiveLayer}
                            onFrameState={handleFrameState}
                        />
                    ) : (
                        <Home
                            onOpenImage={handleOpenImage}
                            onOpenProject={handleOpenProjectDialog}
                            recentProjects={recentProjects}
                            onOpenRecent={handleOpenRecentProject}
                            onRemoveRecent={handleRemoveRecentProject}
                            onOpenSample={handleOpenSample}
                            onOpenOnboarding={() => setOnboardingOpen(true)}
                        />
                    )}
                </main>
                {hasDocument && (
                    <RightSidebar
                        imageName={activeImage?.name}
                        imageWidth={frameState.naturalWidth || undefined}
                        imageHeight={frameState.naturalHeight || undefined}
                        selection={frameState.selection}
                        onCreateLayer={handleCreateLayer}
                        onClearSelection={handleClearSelection}
                        layers={layers}
                        activeLayerId={activeLayerId}
                        onSelectLayer={handleSelectLayer}
                        onToggleLayerVisibility={handleToggleLayerVisibility}
                        onRemoveLayer={handleRemoveLayer}
                        onRenameLayer={handleRenameLayer}
                        onSelectColor={handleSelectColor}
                        onIntensityChange={handleIntensityChange}
                        onMethodChange={handleMethodChange}
                        onRampLowlightChange={handleRampLowlightChange}
                        onRampHighlightChange={handleRampHighlightChange}
                        onRemoveGradient={() => updateActiveLayer({ gradientTo: undefined })}
                        referenceName={referenceImage?.name}
                        referenceResult={referenceResult}
                        onLoadReference={handleLoadReferenceImage}
                        onClearReference={handleClearReference}
                        onBake={handleBake}
                        canBake={layers.some(l => l.visible)}
                        onExport={handleExport}
                        canExport={!!activeImage}
                        ai={aiAvailable() ? {
                            status: aiStatus,
                            local: aiLocal,
                            onSendToGpt: handleAiSendToGpt,
                            turns: aiState.turns,
                            busy: aiState.busy,
                            error: aiState.error,
                            selectedAreas: frameState.selection ? (frameState.selection.areaCount ?? 1) : 0,
                            hasActiveLayer: !!activeLayerId,
                            layerTarget: !frameState.selection && activeLayer ? activeLayer.name : null,
                            costUsd: aiState.turns.reduce((s, t) => s + (t.costUsd ?? 0), 0),
                            onSaveKey: handleAiSaveKey,
                            onClearKey: handleAiClearKey,
                            onSend: handleAiSend,
                            onApply: handleAiApply,
                            onFind: handleAiFind,
                            onDismiss: (card) => markCard(card, "dismissed"),
                        } : undefined}
                    />
                )}
            </div>
            <OnboardingPanel open={onboardingOpen} onClose={closeOnboarding} />
        </div>
    );
};

export default App;

/*
    - Controls global tool state, tab navigation, and per-tab layer state
    - Passes the active tool as prop to toolbar and recolor frame
*/
