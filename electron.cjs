// electron.cjs
// Main process. Owns everything privileged: BrowserWindow, the open-image
// dialog, and the whole segmentation pipeline (writing temp files, spawning
// Python). preload.cjs is intentionally a thin IPC bridge with zero Node
// built-ins — see the sandbox note below for why.

const { app, BrowserWindow, Menu, session, ipcMain, dialog } = require("electron");
const path = require("path");
const fs = require("fs");
const os = require("os");
const { execFile, execFileSync, spawn } = require("child_process");
const { fileURLToPath } = require("url");
const aiMain = require("./ai-main.cjs");

const IMAGE_MIME_BY_EXT = { png: "png", jpg: "jpeg", jpeg: "jpeg", bmp: "bmp" };

// GPU acceleration is intentionally left ON. It was disabled defensively for
// a blank/flashing window that turned out to be caused entirely by the
// userData-path issue below (now fixed) — software rendering was never the
// actual fix, and it made every CSS transition/animation visibly less
// smooth. If a GPU-driver-specific flash ever resurfaces on some machine,
// re-add app.disableHardwareAcceleration() here before app.whenReady().

// NEVER point app.setPath("userData", ...) inside the project folder. It used
// to (process.cwd()/user_data), which put it right where Vite's dev server
// watches by default. Chromium rewrites cache/leveldb/session files there
// continuously while the app runs, so every write triggered a Vite reload,
// which made Electron rewrite session state again on reload — an infinite
// reload loop that looked exactly like a blinking/flashing window. Electron's
// OS-default userData path (e.g. %APPDATA%\<app name> on Windows) is outside
// any watched project folder.
app.commandLine.appendSwitch("disable-http-cache");
app.commandLine.appendSwitch("disable-gpu-shader-disk-cache");

function createWindow() {
    session.defaultSession.clearCache().catch(() => {});
    const win = new BrowserWindow({
        width: 1280,
        height: 800,
        // Taller's own mark, not Electron's default — the .ico (not the .png
        // used inside the UI) is what Windows actually reads for the window/
        // taskbar icon.
        icon: path.join(__dirname, "src/assets/app-icon2.ico"),
        // No OS titlebar — the redesign's own TopBar (WindowControls.tsx) IS
        // the titlebar, with its own minimize/maximize/close glyphs. The
        // renderer marks it as the drag region via -webkit-app-region: drag
        // (and marks its own buttons/tabs no-drag) — see TopBar.tsx.
        frame: false,
        // Dark background matching the app shell (--color-bg in index.css)
        // instead of the Chromium default white, so if there's ever a frame
        // before content paints, it isn't a jarring white flash.
        backgroundColor: "#0D0C0A",
        // Don't show the window until the page has actually painted — avoids
        // the blank/white flash of an empty window while Vite/React load.
        show: false,
        webPreferences: {
            preload: path.join(__dirname, "preload.cjs"),
            contextIsolation: true,
            nodeIntegration: false,
            // Explicit and intentional: preload.cjs only uses
            // contextBridge/ipcRenderer (from the "electron" module, which is
            // always available), so it works fully sandboxed. Sandboxed
            // preload scripts do NOT have Node builtins like fs/os/
            // child_process available via require() — that used to be why
            // preload.cjs failed to load entirely ("module not found:
            // child_process"), which silently broke window.electronAPI and
            // every feature depending on it (segmentation included). All
            // privileged work now lives here in the main process instead,
            // reached over IPC (see ipcMain.handle("segmentation:run", ...)
            // below).
            sandbox: true,
            devTools: true
        }
    });

    // Menu.setApplicationMenu(null) removes Electron's default app menu — and
    // with it, the default keyboard accelerators (Ctrl+Shift+I / F12 for
    // DevTools, Ctrl+R to reload, etc.), since those are normally registered
    // as menu item accelerators. Without a menu there is no shortcut unless
    // we bind one ourselves, hence the before-input-event listener below.
    Menu.setApplicationMenu(null);

    win.once("ready-to-show", () => win.show());

    // Diagnostics: if the page or the preload script fails to load, or the
    // renderer crashes, log it to the terminal instead of leaving a silent
    // blank/white window.
    win.webContents.on("did-fail-load", (_event, errorCode, errorDescription, validatedURL) => {
        console.error(`[electron] did-fail-load: ${errorCode} ${errorDescription} (${validatedURL})`);
    });
    win.webContents.on("render-process-gone", (_event, details) => {
        console.error("[electron] render-process-gone:", details);
    });
    win.webContents.on("preload-error", (_event, preloadPath, error) => {
        console.error(`[electron] preload-error in ${preloadPath}:`, error);
    });

    // Manually restore DevTools shortcuts (F12 and Ctrl/Cmd+Shift+I) since
    // the app menu (which normally owns them) is disabled above.
    win.webContents.on("before-input-event", (_event, input) => {
        const isToggleCombo =
            input.key === "F12" ||
            ((input.control || input.meta) && input.shift && input.key.toLowerCase() === "i");
        if (isToggleCombo) {
            win.webContents.toggleDevTools();
        }
    });

    // Custom titlebar (frame: false above) needs the window-control buttons
    // it draws to actually do something — three thin wrappers around the
    // BrowserWindow methods a native titlebar would call for you. Registered
    // per-window (not once globally) because each renderer's buttons should
    // only ever affect ITS OWN window, and closures over `win` are the
    // simplest way to guarantee that without threading window ids through.
    ipcMain.handle("window:minimize", () => win.minimize());
    ipcMain.handle("window:toggleMaximize", () => {
        if (win.isMaximized()) win.unmaximize(); else win.maximize();
    });
    ipcMain.handle("window:close", () => win.close());
    ipcMain.handle("window:isMaximized", () => win.isMaximized());
    // Pushed to the renderer (not polled) so the maximize/restore glyph can
    // react to the window being maximized via any path — the button, a
    // double-click on the drag region, or the OS (Win+Up, snap, etc).
    win.on("maximize", () => win.webContents.send("window:maximizedChanged", true));
    win.on("unmaximize", () => win.webContents.send("window:maximizedChanged", false));

    // Installed build (electron-builder): no Vite server, load the built
    // renderer from dist/ (vite.config.js uses base "./" so its asset URLs
    // resolve under file://). Dev keeps the live server.
    if (app.isPackaged) {
        win.loadFile(path.join(__dirname, "dist", "index.html"));
        return;
    }
    win.loadURL("http://localhost:5173");
    // Auto-open on launch (detached window) so console/preload errors are
    // visible immediately without depending on the shortcut above. Remove
    // once the app is stable / before a real demo.
    win.webContents.once("did-finish-load", () => {
        win.webContents.openDevTools({ mode: "detach" });
    });
}

app.whenReady().then(createWindow);
app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
app.on("activate", () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });

// ---------------------------------------------------------------------------
// IPC: open image dialog (retorna { src: data:URL, name })
// ---------------------------------------------------------------------------

ipcMain.handle("dialog:openImage", async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog({
        properties: ["openFile"],
        filters: [{ name: "Images", extensions: ["png", "jpg", "jpeg", "bmp"] }]
    });
    if (canceled) return null;
    const file = filePaths[0];

    // Devolve sempre uma data: URL, nunca file://. Duas razões:
    // 1) `file://${file}` no Windows gera uma URL malformada (barra invertida,
    //    sem a 3ª barra), e mesmo com uma URL bem formada, o Chromium bloqueia
    //    por padrão carregar sub-recursos file:// dentro de uma página servida
    //    de http://localhost:5173 ("Not allowed to load local resource").
    // 2) data: URL é o mesmo formato que o fallback de navegador já produz
    //    (FileReader.readAsDataURL), então o pipeline de segmentação abaixo
    //    fica uniforme não importa como a imagem foi aberta.
    const ext = path.extname(file).slice(1).toLowerCase();
    const mime = IMAGE_MIME_BY_EXT[ext] || "png";
    const dataUrl = `data:image/${mime};base64,${fs.readFileSync(file).toString("base64")}`;
    return { src: dataUrl, name: path.basename(file) };
});

// ---------------------------------------------------------------------------
// IPC: segmentation (moved here from preload.cjs — see sandbox note above)
// ---------------------------------------------------------------------------

function saveDataURLToFile(dataUrl, outPath) {
    const parts = dataUrl.split(",");
    const b64 = parts.length > 1 ? parts[1] : parts[0];
    fs.writeFileSync(outPath, Buffer.from(b64, "base64"));
}

// The base image can arrive as a data: URL (both the native dialog above and
// the browser-fallback "Open Image" path produce these today) or, in case
// some future code path still passes a file: URL or a plain path, handle
// those too rather than corrupting the file.
function saveImageSrcToFile(src, outPath) {
    if (src.startsWith("data:")) {
        saveDataURLToFile(src, outPath);
    } else if (src.startsWith("file:")) {
        fs.copyFileSync(fileURLToPath(src), outPath);
    } else {
        fs.copyFileSync(src, outPath);
    }
}

// Plain "python" on PATH is unreliable across machines: it may resolve to an
// interpreter that doesn't have imageio/scikit-image/numpy installed (e.g. a
// newer Python installed after this project's venv). We probe a short list
// of candidates once, cache the first one that actually imports the deps
// this backend needs, and reuse it for every segmentation call.
// Override with RECOLOR_PYTHON="cmd arg1 arg2" (e.g. "py -3.13") if your
// setup needs something else.
const PYTHON_CANDIDATES = process.env.RECOLOR_PYTHON
    ? [process.env.RECOLOR_PYTHON.split(" ")]
    : [
        ["py", ["-3.13"]], // Windows launcher, version-pinned (preferred: matches the venv this backend was set up with)
        ["python3", []],
        ["python", []],
    ];

const REQUIRED_IMPORTS = "import imageio, skimage, numpy";

let resolvedPython = null; // cached [cmd, args] once found

function resolvePython() {
    if (resolvedPython) return resolvedPython;
    const tried = [];
    for (const [cmd, args] of PYTHON_CANDIDATES) {
        tried.push([cmd, ...args].join(" "));
        try {
            execFileSync(cmd, [...args, "-c", REQUIRED_IMPORTS], {
                windowsHide: true,
                stdio: "ignore",
            });
            resolvedPython = [cmd, args];
            return resolvedPython;
        } catch {
            // candidate missing or missing required packages; try next
        }
    }
    throw new Error(
        `No Python interpreter with imageio/scikit-image/numpy found. Tried: ${tried.join(", ")}. ` +
        `Set RECOLOR_PYTHON env var to override (e.g. RECOLOR_PYTHON="py -3.13").`
    );
}

// ---------------------------------------------------------------------------
// IPC: .jotg project save/open (docs/roadmap.md Fase B). The renderer builds
// the zip bytes itself (services/jotgFormat.ts, isomorphic — no Node needed)
// and only asks the main process to do the privileged part: show a native
// dialog and touch disk, same division of labor as the image dialog above.
// ---------------------------------------------------------------------------

const PROJECT_FILE_FILTER = [{ name: "Taller Project", extensions: ["jotg"] }];

ipcMain.handle("project:save", async (_event, { bytes, suggestedName }) => {
    const { canceled, filePath } = await dialog.showSaveDialog({
        defaultPath: suggestedName,
        filters: PROJECT_FILE_FILTER,
    });
    if (canceled || !filePath) return null;
    fs.writeFileSync(filePath, Buffer.from(bytes));
    return { path: filePath };
});

// Export the flattened result as a real image file. The renderer hands over a
// PNG data URL (RecolorFrame.getCompositeDataUrl); the main process only does
// the native dialog + disk write, same split as project:save.
const EXPORT_FILTERS = [
    { name: "PNG Image", extensions: ["png"] },
    { name: "JPEG Image", extensions: ["jpg", "jpeg"] },
];

ipcMain.handle("image:export", async (_event, { dataUrl, suggestedName }) => {
    const { canceled, filePath } = await dialog.showSaveDialog({
        defaultPath: suggestedName,
        filters: EXPORT_FILTERS,
    });
    if (canceled || !filePath) return null;
    const ext = path.extname(filePath).slice(1).toLowerCase();
    if (ext === "jpg" || ext === "jpeg") {
        // nativeImage re-encodes; PNG data in, JPEG out, quality is Chromium's
        // default for toJPEG. Keeps the renderer from having to know about
        // encoding at all.
        const { nativeImage } = require("electron");
        fs.writeFileSync(filePath, nativeImage.createFromDataURL(dataUrl).toJPEG(92));
    } else {
        saveDataURLToFile(dataUrl, filePath);
    }
    return { path: filePath };
});

ipcMain.handle("project:openDialog", async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog({
        properties: ["openFile"],
        filters: PROJECT_FILE_FILTER,
    });
    if (canceled || filePaths.length === 0) return null;
    const filePath = filePaths[0];
    return { path: filePath, bytes: fs.readFileSync(filePath) };
});

// Reopens a specific path directly (the Recent Projects list in
// Placeholder.tsx), no dialog. Returns null instead of throwing when the
// file is gone (moved/deleted since it was last opened) so the renderer can
// prune the stale entry and tell the user, rather than an unhandled IPC
// rejection.
ipcMain.handle("project:openPath", async (_event, { path: filePath }) => {
    if (!fs.existsSync(filePath)) return null;
    return { bytes: fs.readFileSync(filePath) };
});

// Runs `<python> <scriptPath> <...scriptArgs>`, resolves with the output
// file re-read as a data: URL. Shared by segmentation:run and
// segmentation:hierarchy below (docs/roadmap.md Fase C) — same execFile/
// error-handling shape the segmentation pipeline already used, just no
// longer hardcoded to one script.
function runPythonToDataUrl(scriptPath, scriptArgs, outputPath) {
    const [cmd, baseArgs] = resolvePython(); // throws -> invoke() rejects on the renderer side
    return new Promise((resolve, reject) => {
        execFile(
            cmd,
            [...baseArgs, scriptPath, ...scriptArgs],
            { windowsHide: true },
            (err, _stdout, stderr) => {
                if (err) {
                    console.error("[electron] segmentation error:", stderr || err);
                    reject(new Error(String(stderr || err.message || err)));
                    return;
                }
                try {
                    const buf = fs.readFileSync(outputPath);
                    resolve("data:image/png;base64," + buf.toString("base64"));
                } catch (e) {
                    reject(e);
                }
            }
        );
    });
}

// method → which backend script runs the marker-based ("seeded") segmentation.
// "higra" is the real hierarchical-graph backend (docs/roadmap.md Fase C,
// replacing the segment_cli.py Sobel+watershed placeholder as the
// production path); "sam" is Meta's SAM2 via transformers. Both scripts
// share the exact same marker/overlay wire format (segmentation_io.py) so
// the renderer's handling of the result doesn't depend on which ran.
// In the installed build the app lives in resources/app.asar, which only
// Electron can read. Python is a separate process, so the backend scripts are
// unpacked next to it (package.json build.asarUnpack) and run from there.
const BACKEND_DIR = path.join(__dirname, "src", "backend").replace("app.asar", "app.asar.unpacked");
const SEEDED_SCRIPTS = {
    higra: { script: path.join(BACKEND_DIR, "higra_segment_cli.py"), args: (i, m, o) => ["seeded", i, m, o] },
};

// ---------------------------------------------------------------------------
// Persistent SAM worker (docs/roadmap.md Fase C follow-up). A one-shot
// `python sam_segment_cli.py ...` subprocess was measured at ~26s per call —
// almost all of it torch/transformers import + model load, not inference —
// because every call started a fresh process. This keeps ONE Python process
// alive (spawned lazily on first SAM use) with the model already loaded, and
// talks to it over stdin/stdout (one JSON object per line — see
// src/backend/sam_worker.py for the protocol). Subsequent calls only pay for
// inference (~2s on this CPU-only machine).
// ---------------------------------------------------------------------------

let samWorker = null; // { proc, ready: Promise<void>, pending: Map<id, {resolve,reject}> }
let higraWorker = null;
let namesWorker = null;

function getSamWorker() {
    if (samWorker) return samWorker;
    samWorker = spawnPythonWorker("sam_worker.py", "sam_worker", (proc) => {
        if (samWorker && samWorker.proc === proc) samWorker = null;
    });
    return samWorker;
}

// Same pattern for Higra (src/backend/higra_worker.py). Selections used to
// spawn higra_segment_cli.py once per stroke; measured by driving the app with
// Playwright, that was ~4 s per stroke against ~0.5 s for the segmentation
// itself — Python start-up, imports, image decode, line detection and graph
// construction, all repeated for an image that had not changed.
function getHigraWorker() {
    if (higraWorker) return higraWorker;
    higraWorker = spawnPythonWorker("higra_worker.py", "higra_worker", (proc) => {
        if (higraWorker && higraWorker.proc === proc) higraWorker = null;
    });
    return higraWorker;
}

// And for Auto Segment's "By names" mode (src/backend/names_worker.py):
// Grounding DINO + SAM2 take ~20 s to load and a proposal ~5-15 s, so the
// models stay loaded. Spawned only the first time someone asks for names --
// a session that never uses the mode never pays for (or holds GPU memory
// for) either model.
function getNamesWorker() {
    if (namesWorker) return namesWorker;
    namesWorker = spawnPythonWorker("names_worker.py", "names_worker", (proc) => {
        if (namesWorker && namesWorker.proc === proc) namesWorker = null;
    });
    return namesWorker;
}

// One persistent Python process speaking JSON lines (the protocol in
// sam_worker.py's header). `onGone` runs when it dies, so the getter spawns a
// fresh one on next use instead of writing to a dead pipe.
function spawnPythonWorker(scriptFile, label, onGone) {
    const [cmd, baseArgs] = resolvePython();
    const script = path.join(BACKEND_DIR, scriptFile);
    const proc = spawn(cmd, [...baseArgs, script], { windowsHide: true });

    const pending = new Map();
    let resolveReady;
    let rejectReady;
    const ready = new Promise((resolve, reject) => { resolveReady = resolve; rejectReady = reject; });

    let buffer = "";
    proc.stdout.on("data", (chunk) => {
        buffer += chunk.toString();
        let idx;
        while ((idx = buffer.indexOf("\n")) >= 0) {
            const line = buffer.slice(0, idx).trim();
            buffer = buffer.slice(idx + 1);
            if (!line) continue;
            let msg;
            try {
                msg = JSON.parse(line);
            } catch {
                console.error(`[electron] ${label} sent a non-JSON line:`, line);
                continue;
            }
            if (msg.ready) {
                resolveReady();
                continue;
            }
            const waiter = pending.get(msg.id);
            if (!waiter) continue;
            pending.delete(msg.id);
            if (msg.ok) waiter.resolve(msg);
            else waiter.reject(new Error(msg.error || `${label} returned an error`));
        }
    });
    proc.stderr.on("data", (chunk) => console.error(`[${label}]`, chunk.toString().trim()));
    proc.on("error", (err) => {
        console.error(`[electron] ${label} failed to start:`, err);
        rejectReady(err);
        onGone(proc);
    });
    proc.on("exit", (code) => {
        console.error(`[electron] ${label} exited unexpectedly, code`, code);
        rejectReady(new Error(`${label} exited before it was ready`));
        for (const waiter of pending.values()) waiter.reject(new Error(`${label} exited unexpectedly`));
        pending.clear();
        onGone(proc);
    });

    return { proc, ready, pending };
}

// `multi: true` asks the worker for SAM's full ranked candidate set (see
// sam_worker.py's protocol comment) instead of the single collapsed mask;
// the resolved value is `msg.scores` — undefined for a plain call, an array
// of per-candidate IoU scores (already sorted, same order as the R/G/B
// channels packed into outputPath) for a multi call.
function runSamWorker(inputPath, markerPath, outputPath, multi = false, extra = {}) {
    return sendSamRequest({ input: inputPath, marker: markerPath, output: outputPath, multi, ...extra })
        .then((msg) => msg.scores);
}

function sendSamRequest(payload) {
    return sendWorkerRequest(getSamWorker(), payload);
}

function sendWorkerRequest(worker, payload) {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    return worker.ready.then(
        () =>
            new Promise((resolve, reject) => {
                worker.pending.set(id, { resolve, reject });
                worker.proc.stdin.write(JSON.stringify({ id, ...payload }) + "\n");
            })
    );
}

// AI colour assistant (ai-main.cjs): key storage + the model call, all in
// the main process so the key never reaches the renderer.
aiMain.register(ipcMain, app);

app.on("before-quit", () => {
    if (samWorker) samWorker.proc.kill();
    if (higraWorker) higraWorker.proc.kill();
    if (namesWorker) namesWorker.proc.kill();
});

// ---------------------------------------------------------------------------
// Image registry. The base image never changes between segmentation calls, but
// it used to be sent across IPC and rewritten to a fresh temp dir on every one
// of them — measured at 6.9 MB re-sent for a single ~2s selection drag, since
// one drag fires several calls. The renderer now registers an image once and
// passes the token, so each call carries only the marker.
// ---------------------------------------------------------------------------

const imageRegistry = new Map(); // id -> { dir, inputPath }

function disposeImage(id) {
    const entry = imageRegistry.get(id);
    if (!entry) return;
    imageRegistry.delete(id);
    fs.rm(entry.dir, { recursive: true, force: true }, () => {});
}

ipcMain.handle("segmentation:registerImage", async (_event, { imgDataUrl, previousId }) => {
    if (previousId) disposeImage(previousId);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "recolor-img-"));
    const inputPath = path.join(dir, "input.png");
    saveImageSrcToFile(imgDataUrl, inputPath);
    const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    imageRegistry.set(id, { dir, inputPath });
    return id;
});

ipcMain.handle("segmentation:releaseImage", async (_event, { imageId }) => {
    disposeImage(imageId);
    return true;
});

app.on("before-quit", () => {
    for (const id of [...imageRegistry.keys()]) disposeImage(id);
});

// Throws a recognizable error rather than a confusing ENOENT deeper in, so the
// renderer can re-register and retry instead of just showing a broken banner.
function resolveRegisteredImage(imageId) {
    const entry = imageRegistry.get(imageId);
    if (!entry || !fs.existsSync(entry.inputPath)) {
        throw new Error("IMAGE_NOT_REGISTERED");
    }
    return entry.inputPath;
}

ipcMain.handle("segmentation:run", async (_event, { imageId, markerDataUrl, method }) => {
    const inputPath = resolveRegisteredImage(imageId);
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "recolor-"));
    const markerPath = path.join(tmpDir, "marker.png");
    const outputPath = path.join(tmpDir, "output.png");
    try {
        saveDataURLToFile(markerDataUrl, markerPath);
        if (method === "sam") {
            await runSamWorker(inputPath, markerPath, outputPath);
            return "data:image/png;base64," + fs.readFileSync(outputPath).toString("base64");
        }
        // The persistent worker, with the one-shot CLI as the fallback: a
        // worker that fails to start (or dies) must never cost the user their
        // selection. RECOLOR_HIGRA_WORKER=0 forces the one-shot path.
        if (process.env.RECOLOR_HIGRA_WORKER !== "0") {
            try {
                await sendWorkerRequest(getHigraWorker(), { input: inputPath, marker: markerPath, output: outputPath });
                return "data:image/png;base64," + fs.readFileSync(outputPath).toString("base64");
            } catch (err) {
                console.error("[electron] higra_worker failed, falling back to the one-shot CLI:", err);
            }
        }
        const backend = SEEDED_SCRIPTS.higra;
        return await runPythonToDataUrl(backend.script, backend.args(inputPath, markerPath, outputPath), outputPath);
    } finally {
        fs.rm(tmpDir, { recursive: true, force: true }, () => {});
    }
});

// SAM-only: returns SAM's full ranked candidate set instead of one collapsed
// mask (see sam_segment_cli.segment_seeded_multi). A separate channel from
// segmentation:run, deliberately — that handler's single-mask contract is
// exercised everywhere (Higra too), and this one only ever makes sense for
// method === "sam", so keeping it apart means this feature can't regress the
// existing path even by accident.
// `choice` is the index of the candidate the user kept from the previous
// answer; the worker feeds that candidate's mask back to SAM along with the new
// strokes (sam_segment_cli.ImageSession), which is what lets a correction
// refine the selection instead of starting over.
ipcMain.handle("segmentation:runMulti", async (_event, { imageId, markerDataUrl, choice }) => {
    const inputPath = resolveRegisteredImage(imageId);
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "recolor-"));
    const markerPath = path.join(tmpDir, "marker.png");
    const outputPath = path.join(tmpDir, "output.png");
    try {
        saveDataURLToFile(markerDataUrl, markerPath);
        const scores = await runSamWorker(inputPath, markerPath, outputPath, true, { choice: choice ?? 0 });
        return {
            overlay: "data:image/png;base64," + fs.readFileSync(outputPath).toString("base64"),
            scores: scores || [],
        };
    } finally {
        fs.rm(tmpDir, { recursive: true, force: true }, () => {});
    }
});

// Starts the SAM worker (the ~20 s model load) and encodes the image, before
// the first click instead of after it. The renderer calls this as soon as the
// Select tool is switched to SAM2; resolves when both are done, so the status
// bar can tell "loading the model" apart from "segmenting".
ipcMain.handle("segmentation:warmSam", async (_event, { imageId }) => {
    const inputPath = imageId ? resolveRegisteredImage(imageId) : undefined;
    await sendSamRequest({ warm: true, input: inputPath });
    return true;
});

// Same idea for Higra, which is the default method: the renderer calls this
// once a painting is open, so the worker has started, decoded the image,
// found its lines and built its graph before the first stroke.
// Resolves to those lines as a mask PNG data URL (null when the worker or line
// detection is off): clicking ON a line selects the drawing rather than an
// area, and the renderer uses the mask to say so under the cursor.
ipcMain.handle("segmentation:warmHigra", async (_event, { imageId }) => {
    if (process.env.RECOLOR_HIGRA_WORKER === "0") return null;
    const inputPath = resolveRegisteredImage(imageId);
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "recolor-"));
    const linesPath = path.join(tmpDir, "lines.png");
    try {
        const msg = await sendWorkerRequest(getHigraWorker(), { warm: true, input: inputPath, lines_out: linesPath });
        if (!msg.lines) return null;
        return "data:image/png;base64," + fs.readFileSync(linesPath).toString("base64");
    } finally {
        fs.rm(tmpDir, { recursive: true, force: true }, () => {});
    }
});

// "Auto Segment" tool (docs/roadmap.md Fase C item 12): no markers, just a
// granularity — builds Higra's watershed hierarchy and cuts it at
// `numRegions`, returning region BOUNDARIES as the overlay (see
// higra_segment_cli.py's header comment for why boundaries, not fills) AND the
// region ids as a packed RGB PNG, so a click in the app can become a selection
// without paying for another hierarchy rebuild (~11s on a 1399x2000 painting).
ipcMain.handle("segmentation:hierarchy", async (_event, { imageId, numRegions }) => {
    const inputPath = resolveRegisteredImage(imageId);
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "recolor-"));
    const outputPath = path.join(tmpDir, "output.png");
    const labelsPath = path.join(tmpDir, "labels.png");
    try {
        const script = path.join(BACKEND_DIR, "higra_segment_cli.py");
        const overlay = await runPythonToDataUrl(
            script,
            ["hierarchy", inputPath, outputPath, String(numRegions), labelsPath],
            outputPath
        );
        return {
            overlay,
            labels: "data:image/png;base64," + fs.readFileSync(labelsPath).toString("base64"),
        };
    } finally {
        fs.rm(tmpDir, { recursive: true, force: true }, () => {});
    }
});

// Auto Segment, "By names" mode (docs/plano-ia-segmentacao.md, Etapa 1):
// the names a person typed become pieces -- Grounding DINO finds a box per
// name, SAM2 cuts each box -- written in the SAME two files the hierarchy
// cut writes (boundaries + packed label map), so hover, click and Create
// layer work unchanged. `found` is boxes kept per name, so the renderer can
// say which names found nothing.
ipcMain.handle("segmentation:byNames", async (_event, { imageId, names }) => {
    const inputPath = resolveRegisteredImage(imageId);
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "recolor-"));
    const outputPath = path.join(tmpDir, "output.png");
    const labelsPath = path.join(tmpDir, "labels.png");
    try {
        const msg = await sendWorkerRequest(getNamesWorker(), {
            input: inputPath, names, output: outputPath, labels_out: labelsPath,
        });
        return {
            overlay: "data:image/png;base64," + fs.readFileSync(outputPath).toString("base64"),
            labels: "data:image/png;base64," + fs.readFileSync(labelsPath).toString("base64"),
            pieces: msg.pieces,
            found: msg.found || {},
        };
    } finally {
        fs.rm(tmpDir, { recursive: true, force: true }, () => {});
    }
});
