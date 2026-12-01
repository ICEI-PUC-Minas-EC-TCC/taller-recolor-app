// preload.cjs
// Thin IPC bridge only. Runs sandboxed (webPreferences.sandbox: true in
// electron.cjs), which means it can ONLY require() the "electron" module —
// Node builtins like fs/os/path/child_process are NOT available here. All
// privileged work (opening files, writing temp files, spawning Python) lives
// in the main process (electron.cjs) and is reached through ipcRenderer.invoke.
//
// Exposes window.electronAPI with:
// - openImageDialog(): abre diálogo nativo, retorna { src: data:URL, name }
// - registerImage(imgDataUrl, previousId)/releaseImage(imageId): a imagem base
//   é gravada UMA vez no processo principal e referenciada por token nas
//   chamadas seguintes. Antes ela viajava inteira (1,4 MB) por chamada, e um
//   único arrasto de seleção dispara várias — 6,9 MB reenviados por seleção.
// - runSegmentation(imageId, markerDataUrl, method): pede pro processo
//   principal rodar a segmentação com o backend escolhido ("higra" | "sam"
//   — docs/roadmap.md Fase C), retorna a data:URL do overlay resultante.
// - runSegmentationMulti(imageId, markerDataUrl): SAM-only — pede as 3
//   máscaras candidatas ranqueadas por IoU em vez de uma só (canal separado
//   de runSegmentation para não arriscar o caminho single-mask já em uso).
//   Retorna { overlay, scores } — overlay é um PNG com cada máscara num
//   canal (R/G/B), scores já vem ordenado do mesmo jeito. `choice` é o índice
//   da candidata que o usuário manteve da resposta anterior: o SAM a recebe
//   de volta junto com os traços novos e refina em vez de recomeçar.
// - warmSam(imageId): sobe o worker do SAM (carregar o modelo leva ~20 s) e
//   codifica a imagem antes do primeiro clique. Chamado ao escolher SAM2.
// - warmHigra(imageId): o mesmo para o Higra (worker persistente): prepara
//   imagem, linhas e grafo assim que a pintura abre. Devolve as linhas
//   detectadas como máscara PNG (data URL), ou null se estiverem desligadas.
// - runHierarchySegmentation(imageId, numRegions): idem, mas o corte por
//   granularidade da hierarquia Higra (ferramenta Auto Segment), sem marcador.
//   Retorna { overlay, labels } — o mapa de rótulos deixa um clique virar
//   seleção no renderer, sem reconstruir a hierarquia.
// - runNamesSegmentation(imageId, names): o modo "By names" do Auto Segment
//   — nomes viram peças (Grounding DINO + SAM2, src/backend/names_worker.py).
//   Mesmo { overlay, labels } do corte da hierarquia, mais { pieces, found }.
// - saveProject/openProjectDialog/openProjectPath: persistência de .jotg
//   (docs/roadmap.md Fase B) — bytes já vêm prontos (zip montado no
//   renderer via services/jotgFormat.ts), o main process só cuida do
//   diálogo nativo e do disco. Uint8Array atravessa IPC sem conversão —
//   Electron clona TypedArrays nativamente (structured clone).

const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("electronAPI", {
    openImageDialog: () => ipcRenderer.invoke("dialog:openImage"),
    registerImage: (imgDataUrl, previousId) =>
        ipcRenderer.invoke("segmentation:registerImage", { imgDataUrl, previousId }),
    releaseImage: (imageId) =>
        ipcRenderer.invoke("segmentation:releaseImage", { imageId }),
    runSegmentation: (imageId, markerDataUrl, method) =>
        ipcRenderer.invoke("segmentation:run", { imageId, markerDataUrl, method }),
    runSegmentationMulti: (imageId, markerDataUrl, choice) =>
        ipcRenderer.invoke("segmentation:runMulti", { imageId, markerDataUrl, choice }),
    warmSam: (imageId) => ipcRenderer.invoke("segmentation:warmSam", { imageId }),
    warmHigra: (imageId) => ipcRenderer.invoke("segmentation:warmHigra", { imageId }),
    runHierarchySegmentation: (imageId, numRegions) =>
        ipcRenderer.invoke("segmentation:hierarchy", { imageId, numRegions }),
    runNamesSegmentation: (imageId, names) =>
        ipcRenderer.invoke("segmentation:byNames", { imageId, names }),
    // AI colour assistant (ai-main.cjs). The key goes in once and never
    // comes back out: only whether one exists.
    aiKeyStatus: () => ipcRenderer.invoke("ai:keyStatus"),
    aiSetKey: (key) => ipcRenderer.invoke("ai:setKey", { key }),
    aiClearKey: () => ipcRenderer.invoke("ai:clearKey"),
    aiPlan: (request) => ipcRenderer.invoke("ai:plan", request),
    aiLocalStatus: () => ipcRenderer.invoke("ai:localStatus"),
    aiChat: (request) => ipcRenderer.invoke("ai:chat", request),
    exportImage: (dataUrl, suggestedName) =>
        ipcRenderer.invoke("image:export", { dataUrl, suggestedName }),
    saveProject: (bytes, suggestedName) =>
        ipcRenderer.invoke("project:save", { bytes, suggestedName }),
    openProjectDialog: () => ipcRenderer.invoke("project:openDialog"),
    openProjectPath: (path) => ipcRenderer.invoke("project:openPath", { path }),
    // Custom titlebar (TopBar.tsx / WindowControls.tsx) — frame: false in
    // electron.cjs means there's no OS titlebar to do this for us.
    minimizeWindow: () => ipcRenderer.invoke("window:minimize"),
    toggleMaximizeWindow: () => ipcRenderer.invoke("window:toggleMaximize"),
    closeWindow: () => ipcRenderer.invoke("window:close"),
    isWindowMaximized: () => ipcRenderer.invoke("window:isMaximized"),
    onWindowMaximizedChanged: (callback) => {
        const listener = (_event, isMaximized) => callback(isMaximized);
        ipcRenderer.on("window:maximizedChanged", listener);
        return () => ipcRenderer.removeListener("window:maximizedChanged", listener);
    },
});
