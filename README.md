# Taller — interactive recolorization of Torres-García's lost paintings

Taller is a desktop application (Electron + React + Python) for recolouring grayscale photographs of paintings by Joaquín Torres-García. It was built for cultural heritage research. Many of these works survive only as black-and-white photographs, after the 1978 fire at the Museum of Modern Art of Rio de Janeiro (MAM-Rio).

The user selects a region of the grayscale scan with a few strokes. A segmentation backend (HIGRA or SAM2) returns the region, and the user gives it colours. The application never invents colour. It recolours the existing grayscale values, so the brushwork, texture and drawn lines of the original stay as they are.

The project started as an E4 research internship at ESIEE Paris, supervised by Prof. Jean Cousty, within the GiMMD (STIC-AmSud) collaboration between ESIEE Paris, PUC Minas, UNICAMP and the Universidad de Montevideo.

![The editor: one HIGRA click selects the face of the sun, painted with a Value Ramp](docs/images/ui-higra-ramp.jpg)

---

## What it does

- **Select (HIGRA).** Marker-based segmentation on a hierarchical watershed. Left-drag adds, right-drag removes. The painter's drawn lines act as barriers, so a click inside a compartment fills that compartment and stops at the black outline. HIGRA runs in a persistent worker, at about 0.8 s per stroke.
- **Select (SAM2).** SAM2.1 with point prompts and a cached image encoding. It returns three candidate masks, chosen with the keys `1`, `2` and `3`.
- **Compare.** Runs HIGRA and SAM2 side by side on the same strokes.
- **Recolour.** Each layer gets either **Value Ramp**, the default (three colours, Lowlight, Main and Highlight, anchored on the 5th, 50th and 95th luminance percentiles of the region), or **Hue Shift** (hue and saturation moved, luminance kept). An intensity slider sets how much is applied.
- **Layers, reference image, Bake and Export.** A colour reference can be loaded next to the scan. Layers can be baked into the image and exported.
- **Auto Segment.** Splits the whole canvas into N regions (HIGRA by area), or into pieces named by objects (Grounding DINO + SAM2, *By names*).
- **Colour chat (optional).** An expert describes colours in words ("the coat is a gradient from orange to green") and the app applies them with exact arithmetic on the grayscale. It uses a local model through Ollama, and optionally the OpenAI API.

![SAM2: one click on the fish, three candidate masks](docs/images/ui-sam.jpg)

![A whole project: 255 layers, grayscale and result side by side, ΔE 4.3 against the real painting](docs/images/ui-split.jpg)

![The colour assistant: colour options from the local model, a Gradient action from GPT](docs/images/ui-assistant.jpg)

---

## Results

The test corpus has grayscale and colour versions of the same paintings, aligned pixel by pixel, so every result is measured against the real painting with CIEDE2000 (ΔE, lower is better). The method and the results are summarised in [`docs/Taller_technical_update.pdf`](docs/Taller_technical_update.pdf).

| Painting | ΔE of the grayscale | Hue Shift | Value Ramp |
|---|---:|---:|---:|
| Construtivo em ocre | 14.75 | 4.00 | **2.70** |
| Pintura constructiva (1930) | 6.49 | 3.78 | **3.26** |
| Cidade construtiva (1942) | 9.94 | 4.17 | **3.51** |

<table>
<tr>
<td><img src="docs/images/rec-input.jpg" alt="Grayscale input"></td>
<td><img src="docs/images/rec-hue.jpg" alt="Hue Shift"></td>
<td><img src="docs/images/rec-ramp.jpg" alt="Value Ramp"></td>
<td><img src="docs/images/rec-real.jpg" alt="Real painting"></td>
</tr>
<tr>
<td align="center">Grayscale input<br>ΔE 9.94</td>
<td align="center">Hue Shift, 900 regions<br>ΔE 4.36</td>
<td align="center">Value Ramp, 900 regions<br>ΔE 3.72</td>
<td align="center">Real painting</td>
</tr>
</table>

*Cidade construtiva (1942) rebuilt from its grayscale.*

A simulated user, who clicks, looks at the result and corrects the largest error, found defects in the first HIGRA and SAM2 versions. After the fixes, on *Cidade construtiva* (255 areas):

| Method | Clicks to IoU 90% | One click is enough |
|---|---:|---:|
| HIGRA, first version | 8.05 | 18% |
| HIGRA, fixed | **2.89** | **75%** |
| SAM2, first version | 10.31 | 2% |
| SAM2, fixed | **3.36** | **40%** |

The real application, driven by Playwright with the same decision rules, reproduces the simulated user click for click.

---

## Installation

### Requirements

- **Node.js** (LTS) — https://nodejs.org/
- **Python 3.13** with the packages for the HIGRA method:

  ```bash
  pip install numpy scipy imageio scikit-image higra
  ```

- **Optional, for SAM2 and Auto Segment › By names:**

  ```bash
  pip install torch transformers
  ```

  The models (`facebook/sam2.1-hiera-tiny`, `facebook/sam2.1-hiera-large`, `IDEA-Research/grounding-dino-base`) are downloaded from Hugging Face on first use.

- **Optional, for the colour chat:** [Ollama](https://ollama.com/) with `qwen2.5:7b` (`ollama pull qwen2.5:7b`), and/or an `OPENAI_API_KEY` environment variable.

### Run

```bash
git clone https://github.com/ICEI-PUC-Minas-EC-TCC/taller-recolor-app
cd taller-recolor-app
npm install
npm run dev
```

`npm run dev` starts Vite on `http://localhost:5173` and opens the Electron window.

On Windows you can double-click **`iniciar-taller.bat`** instead. It checks the Python packages, runs `npm install` if needed, starts Ollama, frees port 5173 and opens the app.

### Choosing the Python interpreter

The app tries `python3` and then `python`. To use another interpreter, set `RECOLOR_PYTHON`:

```bash
# Windows (PowerShell)
$env:RECOLOR_PYTHON = "py -3.13"; npm run dev
```

### Other commands

```bash
npm run typecheck   # TypeScript
npm run lint        # ESLint
npm run test        # Vitest
npm run verify      # all of the above + build
```

---

## How to use

1. **Open painting** and load a grayscale scan (for example from `test paintings/`).
2. Choose the **Select** tool and a method (**HIGRA** or **SAM2**). Set the brush with **Size**.
3. Left-drag inside the area you want; right-drag over what should not be included.
4. In the right panel, choose **Value Ramp** or **Hue Shift** and pick the colours. Use **Intensity** to blend.
5. Repeat for the other areas. Each selection is a layer.
6. **Bake** to merge the layers, then **Export**.

---

## Project structure

```text
electron.cjs, preload.cjs   Electron main process and the bridge to the renderer
ai-main.cjs                 Colour chat (local model + optional OpenAI)
src/
  App.tsx
  features/                 frame (canvas, recolour), sidebar, toolbar, topbar, ai, …
  backend/
    higra_segment_cli.py    HIGRA marker-based segmentation (lines as barriers)
    higra_worker.py         persistent HIGRA worker, one per image
    sam_segment_cli.py      SAM2 point prompts
    sam_worker.py           persistent SAM2 worker (cached encoding)
    names_segment.py        Grounding DINO + SAM2 (Auto Segment › By names)
    segmentation_io.py      shared I/O and drawn-line detection
docs/
  architecture.md, findings.md, roadmap.md
  images/                   figures used in this README
  fontes/regras_pictoricas.json   rule base read by the colour chat
  Taller_technical_update.pdf
test paintings/             grayscale / colour pairs
```

---

## Troubleshooting

- **`electronAPI … is not available`**: you opened the Vite page in a browser. Use `npm run dev`, which opens Electron.
- **Segmentation fails or Python is not found**: check that `py -3.13 -c "import higra, skimage, imageio"` works, and set `RECOLOR_PYTHON` if needed.
- **SAM2 is slow the first time**: the model is downloaded and loaded on first use. The status bar shows "Loading SAM2 model…". After that, calls take less than a second.
- **The app opens an old version**: another Vite process is holding port 5173. Close it, or use `iniciar-taller.bat`, which frees the port.

---

## Acknowledgements

Supervised by Prof. Jean Cousty (ESIEE Paris / LIGM), within the GiMMD (STIC-AmSud) collaboration. Segmentation uses [HIGRA](https://github.com/higra/Higra) and [SAM2](https://github.com/facebookresearch/sam2).
