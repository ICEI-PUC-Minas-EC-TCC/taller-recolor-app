# GIMMD Visual Design System — Taller Constructivo

**Status:** Design System v2.0 — benchmarked and implementation-ready
**Product type:** Desktop image-analysis and editing application
**Primary theme:** Dark
**Visual reference:** Joaquín Torres-García / Universalismo Construtivo
**Product reference class:** Photoshop, GIMP, Adobe-style creative tools, scientific image-analysis software

> Fornecido pelo usuário em 2026-08-13, fonte da reforma de UI/UX
> documentada em `findings.md` (Sessão 6). Salvo aqui na íntegra pra
> sessões futuras não dependerem de achar de novo — 64 seções, cobre desde
> paleta de cor até governança de design system. `architecture.md` referencia
> seções específicas (ex. "§8" = seção 8, arquitetura do shell).

---

## 1. Design thesis

GIMMD should feel like a **digital atelier for image analysis**: a professional, dense and capable work environment whose visual identity is unmistakably connected to Joaquín Torres-García, without turning the interface into a decorative reproduction of a painting.

The central rule is:

> **Construction first, expression second.**

Torres-García's influence should appear through **structure, proportion, rhythm, line, symbolic language, materiality and controlled color**, not through constant ornamental references.

The application must be able to grow from a small editor into a tool with multiple documents, selections, segmentation, masks, layers, graph overlays, inpainting, color labels, history, inspectors and technical parameters without losing clarity.

### Product personality

The product should feel:

- **Artistic**, but not playful.
- **Technical**, but not sterile.
- **Dense**, but not claustrophobic.
- **Distinctive**, but not themed to the point of reducing usability.
- **Modern**, without erasing the tactile/manual character of Torres-García's work.
- **Latin American in identity**, without using cultural motifs superficially.

### Experience statement

> A serious image-processing workstation built like a constructive composition: dark neutral surfaces form the workbench; black lines organize the interface; warm primary colors mark hierarchy and action; the image remains the protagonist.

---

# 2. Product and research context

The interface is not a generic paint application. It must be compatible with workflows related to image/video analysis and graph-based processing, including hierarchical segmentation, interactive markers, superpixels/supervoxels, saliency, inpainting and object removal.

This has direct implications for the UI:

1. The canvas must support **precise selections and overlays**.
2. The application needs space for **parameter-heavy inspectors**.
3. It must scale to **multiple views or result tabs**.
4. Color may represent user paint, labels, segmentation classes or interface state; these concepts must never be conflated.
5. Layers and analytical outputs must remain understandable even when a project becomes complex.
6. Long-running processing must have explicit states: queued, processing, complete, warning and failed.
7. The product should accommodate both **manual intervention** and **algorithmic operations**.

### Likely functional families

The visual system should be able to house these categories even if they are implemented gradually:

- File / project management
- Image navigation
- Selection
- Brush / marker placement
- Eraser
- Automatic segmentation
- Region labeling
- Superpixel visualization
- Hierarchy level navigation
- Saliency-map visualization
- Graph / region overlay
- Inpainting / object removal
- Layers
- Masks
- Color/class palette
- Properties
- Processing history
- Export / save / bake

---

# 3. Artistic foundation

## 3.1 Principles extracted from Torres-García

### A. Grid as construction

The grid is a structural principle, not wallpaper.

In the UI this becomes:

- Strong alignment.
- Clear columns.
- Nested panels.
- Repeated module dimensions.
- Deliberate vertical and horizontal separators.
- Occasional asymmetric subdivision inside branded areas.

Do **not** place a Torres-García-style grid behind every screen. The working interface should *behave* like the grid before it visibly references it.

### B. Irregular rhythm inside order

The work should not feel mathematically sterile. Torres-García often retained visible human irregularity instead of pursuing mechanical perfection.

Digital translation:

- The app shell is precise.
- Brand compositions may use unequal modules and slightly irregular hand-drawn motifs.
- Decorative lines can have a subtly organic character.
- Functional controls remain pixel-perfect.

**Rule:** irregularity belongs to identity assets, never to alignment-sensitive controls.

### C. Primary and earthen color

Color is expressive but compartmentalized. The interface should therefore avoid covering large operational surfaces in saturated color.

Use color in:

- active tools;
- small status indicators;
- selected tabs;
- swatches;
- graphic identity moments;
- empty states;
- onboarding;
- output labels;
- controlled visualizations.

The canvas and inspectors remain predominantly neutral.

### D. Black line as organizer

A dark structural line is one of the strongest recurring visual devices in the visual language.

Digital translation:

- Borders are more important than shadows.
- Section division is explicit.
- Selected elements may use a heavier edge.
- Floating cards can use a solid border plus restrained shadow.

### E. Symbols as language

Torres-García used schematic signs and pictograms as a universal visual vocabulary.

The application should echo this idea through a **two-level icon system**:

1. **Functional icons:** conventional, consistent and immediately understandable.
2. **Identity symbols:** custom pictographic motifs inspired by the visual grammar of the artist, used in brand surfaces and optional contextual illustrations.

Never replace an obvious functional icon with an artistic symbol if comprehension becomes weaker.

### F. Material presence

The original work often retains the material evidence of paint, brush and support.

Digital translation:

- Brand artwork may contain subtle paper/canvas grain.
- The logo can preserve its imperfect, hand-painted quality.
- Large empty-state graphics may use slightly imperfect filled regions.
- Normal UI surfaces must remain clean.

### G. Proportion and harmony

The system should privilege deliberate proportions rather than arbitrary panels.

Use:

- a **4 px foundational spacing unit** for dense component internals;
- an **8 px macro rhythm** for panel and layout relationships;
- modular panel widths;
- stable toolbar heights;
- proportional canvas margins;
- intentional asymmetry in large compositions.

The golden section may inspire hero/brand compositions, but it is **not a mandatory layout formula** for daily application UI.

---

# 4. Expression zoning — 85 / 15 heuristic

To prevent the interface from becoming visually exhausting, use **85 / 15 as a directional heuristic, not a measurable quota**:

- roughly **85% = professional neutral editor behavior and surfaces**
- roughly **15% = Torres-García identity and expressive moments**

The rule exists to protect task focus. It must never be implemented as a literal percentage of colored pixels, branded components, or decorative area.

The identity should be strongest where the image is *not* competing for attention.

### High-expression zones

- App icon
- Splash screen
- Start / empty screen
- New project modal
- About screen
- Onboarding
- Loading illustrations
- Selected top-level workspace
- Small accent moments

### Low-expression zones

- Canvas background
- Properties panel
- Layers panel
- Numeric inputs
- Sliders
- Context menus
- Long lists
- Precision dialogs
- Selection outlines

---

# 5. Color system

## 5.1 Brand palette

The following digital palette is derived from the visual direction and the current application icon. It is a **product palette**, not a claim of exact historical pigment values.

| Token | Hex | Role |
|---|---:|---|
| `constructive-ink` | `#191610` | Main structural black, dark text on light accents |
| `constructive-sun` | `#F9B907` | Primary brand accent / active tool |
| `constructive-ochre` | `#F69A0A` | Hover accents / secondary brand warmth |
| `constructive-vermilion` | `#E52B08` | High-energy brand accent |
| `constructive-terracotta` | `#E95619` | Secondary warm accent |
| `constructive-ocean` | `#026097` | Cool accent / informational visualization |
| `constructive-teal` | `#14A684` | Alternative class / visualization accent |
| `constructive-bone` | `#F5D9A9` | Warm light surface / illustration field |

### Primary UI accent

Use **Constructive Sun `#F9B907`** as the default active UI accent.

Why:

- It is distinctive against a dark editor shell.
- It connects strongly with the logo.
- It avoids the generic blue accent common to software tools.
- Dark foreground text has excellent readability on it.

**On yellow/ochre buttons use dark text**, never white.

```text
Active background: #F9B907
Active foreground: #191610
```

## 5.2 Neutral dark theme

| Token | Hex | Usage |
|---|---:|---|
| `bg-app` | `#141414` | Window background / deepest app chrome |
| `bg-canvas` | `#1A1A1A` | Canvas well |
| `bg-surface-1` | `#1E1E1E` | Main panel surface |
| `bg-surface-2` | `#252525` | Raised controls / inactive tab |
| `bg-surface-3` | `#2D2D2D` | Hovered surfaces / group background |
| `bg-surface-4` | `#393939` | Strong hover / pressed neutral |
| `border-subtle` | `#343434` | Default divider |
| `border-strong` | `#4A4A46` | Emphasized divider |
| `text-primary` | `#F5F2E9` | Main text |
| `text-secondary` | `#B9B6AE` | Secondary text |
| `text-muted` | `#85827B` | Low priority metadata |
| `text-disabled` | `#66635E` | Disabled content |

The current app already uses a useful neutral base close to `#1E1E1E`, `#2D2D2D` and `#393939`; the redesign should retain that basic dark-editor logic while giving it a stronger visual hierarchy.

## 5.3 Semantic colors

Semantic state colors must be **separate from artistic color meaning**.

| State | Color | Notes |
|---|---:|---|
| Success | `#42B883` | Use icon + label, not color alone |
| Warning | `#D9A521` | Distinct from primary yellow by context and icon |
| Danger | `#E05A4F` | Deletion/error only |
| Info | `#4A90C2` | System information |

Do not use saturated pure `#FF0000`, `#00FF00` or `#0000FF` as UI states. Those colors may exist as **user-selected image colors**, but not as interface chrome.

## 5.4 User colors vs interface colors

This distinction is critical.

A red swatch in the palette means **the user's paint/label color**. A red system banner means **error or destructive action**. They must not look interchangeable.

Use different containers:

- User color = square/circular swatch.
- System status = tinted pill, icon and text.

## 5.5 Optional light theme

A light theme may be created later using warm neutrals instead of pure white:

- App background: `#E9E4D8`
- Surface: `#F7F2E8`
- Elevated surface: `#FFF9EE`
- Ink: `#191610`
- Border: `#C8C0B2`

Dark mode remains the reference experience because it protects visual focus on image content.

---

# 6. Typography

## 6.1 Typeface system

### UI typeface — IBM Plex Sans

Recommended for:

- menus;
- labels;
- buttons;
- panel headings;
- tabs;
- dialogs;
- body copy.

Reason: neutral enough for dense software, slightly more authored than generic system sans-serif, and compatible with technical/scientific content.

Fallback:

```css
font-family: "IBM Plex Sans", Inter, "Segoe UI", system-ui, sans-serif;
```

### Technical typeface — IBM Plex Mono

Use only for:

- X/Y coordinates;
- RGB / HEX values;
- dimensions;
- percentages;
- graph parameters;
- IDs;
- debug or processing metadata.

```css
font-family: "IBM Plex Mono", "Cascadia Mono", monospace;
```

### Brand/display typography

Do **not** add a decorative pseudo-handwritten font to simulate the artist.

For splash/title compositions, use the same sans-serif with stronger scale and spacing. The artistic identity should come from composition, not typographic costume.

## 6.2 Type scale

| Style | Size | Line-height | Weight | Use |
|---|---:|---:|---:|---|
| Display | 32 | 38 | 600 | Empty state / onboarding |
| H1 | 24 | 30 | 600 | Main project/dialog title |
| H2 | 18 | 24 | 600 | Major panel/section |
| H3 | 14 | 20 | 600 | Inspector section title |
| Body | 13 | 19 | 400 | Standard UI copy |
| Label | 12 | 16 | 500 | Form labels / tabs |
| Small | 11 | 15 | 400 | Metadata / status |
| Micro | 10 | 14 | 500 | Rare technical annotation |

### Rules

- Do not use body text below 11 px.
- Default interface copy should be 12–13 px.
- Numeric values may use mono at the same visual size.
- Avoid uppercase for long labels.
- Uppercase is acceptable only for short category headings such as `LAYERS`, `MASK`, `GRAPH` when needed.

---

# 7. Spacing, density and geometry

## 7.1 Base spacing

Use an 8 px system with 4 px half-steps.

```text
2  = optical correction only
4  = micro gap
8  = default compact gap
12 = dense control group gap
16 = standard component spacing
24 = section spacing
32 = large panel spacing
48 = page-level separation
```

## 7.2 Control heights

| Component | Height |
|---|---:|
| Compact icon button | 28 px |
| Standard control | 32 px |
| Prominent control | 36 px |
| Toolbar item hit area | 40 px |
| Left tool slot | 48 px |
| Document tab | 36 px |
| Top application bar | 48 px |
| Context/options bar | 40 px |
| Bottom status bar | 28 px |

## 7.3 Corner radius

The product should not adopt the overly rounded visual language of consumer SaaS.

| Token | Radius |
|---|---:|
| `radius-xs` | 3 px |
| `radius-sm` | 5 px |
| `radius-md` | 7 px |
| `radius-lg` | 10 px |
| `radius-brand` | 12 px |

Use square/near-square geometry for editor chrome. Larger radius is reserved for modals, onboarding cards and branded moments.

## 7.4 Borders

Borders are an essential part of the visual language.

- Default: 1 px.
- Selected structural edge: 2 px.
- Never use 3–4 px borders throughout the editor.
- Avoid excessive soft shadows as substitutes for hierarchy.

---

# 8. Application shell

## 8.1 Recommended desktop architecture

```text
┌──────────────────────────────────────────────────────────────────────────┐
│ APP BAR  logo | menu | project | undo/redo | processing | save/export    │ 48
├──────┬─────────────────────────────────────────────────────────────┬─────┤
│      │ DOCUMENT TABS: image_01  image_02*  segmentation  result    │     │ 36
│ TOOL ├─────────────────────────────────────────────────────────────┤INSPE│
│ RAIL │ CONTEXT OPTIONS: size / mode / tolerance / opacity ...      │ TOR │ 40
│      ├─────────────────────────────────────────────────────────────┤     │
│      │                                                             │     │
│      │                       CANVAS                                │     │
│      │                                                             │     │
│      │                                                             │     │
│      │                                                             │     │
├──────┴─────────────────────────────────────────────────────────────┴─────┤
│ STATUS: x/y | selection | dimensions | processing | zoom                  │ 28
└────────────────────────────────────────────────────────────────────────────┘
```

This architecture is closer to professional editing tools than the current large, permanently labeled tool buttons.

## 8.2 App bar

Height: **48 px**.

Left to right:

1. App logo — 28–30 px.
2. Main menu / hamburger when needed.
3. Project name.
4. Unsaved indicator.
5. Flexible spacer.
6. Undo / redo.
7. Processing indicator.
8. Save.
9. Primary action: **Export** or **Bake**, depending on product vocabulary.

Do not place every action in the top bar.

## 8.3 Document tabs

Multiple tabs are mandatory for project growth.

Each tab may represent:

- source image;
- result;
- segmentation view;
- mask;
- comparison;
- graph visualization.

Tab anatomy:

```text
[thumbnail optional] filename.ext   •   ×
```

- `•` = unsaved modification.
- `×` appears on hover or active tab.
- Active tab receives a **2 px Constructive Sun edge**.
- Inactive tab remains neutral.
- Drag to reorder.
- Middle-click closes when desktop conventions allow.
- Overflow becomes a searchable document list.

Do not fill the whole active tab with yellow; the accent should remain narrow to avoid visual fatigue.

## 8.4 Left tool rail

Recommended width: **56 px**.

Use icon-first tools, not large text buttons.

Suggested groups:

### Interaction
- Pointer / Select
- Pan
- Zoom

### Marking
- Brush / Marker
- Eraser

### Analysis
- Automatic Segment
- Region / Label tool
- Optional superpixel tool

### Transform / crop
Only if implemented.

Use thin dividers between groups.

### Tool selected state

```text
background: #F9B907
foreground: #191610
border: none
```

A tooltip appears after 400–500 ms:

```text
Brush
B
```

Keyboard shortcut appears on the second line or right side.

## 8.5 Context options bar

A selected tool often needs parameters. Do not send users to the right inspector for every small change.

For Brush:

```text
Brush | Size 24 px | Hardness 80% | Opacity 100% | Label: Tumor ▾
```

For Magic / segmentation:

```text
Magic | Mode Region | Tolerance 18 | Connectivity 8 | Preview ☑ | Run
```

For Eraser:

```text
Eraser | Size 32 px | Hardness 100% | Affect: Active Mask
```

The bar may horizontally scroll at narrow widths.

## 8.6 Right inspector

Recommended width:

- Default: **320 px**.
- Minimum: 280 px.
- Maximum useful: ~420 px.
- Resizable by drag.
- Collapsible.

Top-level inspector tabs:

- **Properties**
- **Layers**
- **Palette / Labels**
- **History**

For a research-heavy mode, add:

- **Analysis**

Avoid showing all sections simultaneously as independent sidebars.

---

# 9. Canvas system

The canvas is sacred. It is where the application should become visually quiet.

## 9.1 Canvas well

```text
background: #1A1A1A
```

No Torres-García grid behind an open image.

When no image is open, the empty canvas may use a low-contrast brand construction.

## 9.2 Artboard/image surface

- 1 px dark border.
- Minimal shadow only when needed to separate image from background.
- Checkerboard transparency uses warm-neutral checks instead of blue/white.

Suggested checkerboard:

```text
check-a: #D8D3C8
check-b: #BEB9AF
```

## 9.3 Zoom

Bottom status controls:

```text
−   67%   +    Fit    1920 × 1080
```

Zoom can also support Ctrl/Cmd + wheel.

## 9.4 Pan

- Space + drag = temporary pan.
- Pan tool remains available for discoverability.
- Cursor changes visibly.

## 9.5 Selection

Selections need stronger visual treatment than a single brand color.

Use:

1. marching-ant boundary or alternating high/low contrast edge;
2. optional translucent mask overlay;
3. selection status in bottom bar.

Default mask overlay:

```text
#E52B08 at 18–24% opacity
```

But allow mask color to be changed because source images may contain similar colors.

## 9.6 Segmentation overlays

Class/region colors are **data colors**, not brand UI colors.

Requirements:

- Palette supports many labels.
- Overlay opacity can be adjusted.
- Boundaries can be toggled independently from fill.
- Each label has name + swatch + visibility.
- Selected region receives a structural outline, not only a different fill.

---

# 10. Palette and color interaction

The current palette of red, blue, green and a plus button is too primitive for the intended growth of the product.

## 10.1 Compact palette

Top area:

```text
Foreground / current label
┌────┐
│    │  #F9B907   100%
└────┘
```

Below:

- Recent colors
- Project colors
- Add color

## 10.2 Full color picker

Popover or inspector mode containing:

- Saturation/value square
- Hue strip
- HEX
- RGB
- Opacity/alpha
- Recent colors
- Project swatches

Do not permanently show a huge color picker unless the user is actively editing a color.

## 10.3 Segmentation label palette

This is a separate mode from ordinary painting color.

Each label row:

```text
■ Tumor              eye   ⋮
■ Background         eye   ⋮
■ Uncertain          eye   ⋮
```

The swatch is editable. Clicking the row changes active class.

---

# 11. Layers and analytical hierarchy

## 11.1 Layer row

Height: 36–40 px.

```text
[eye] [thumb] Region Mask        [lock] [⋮]
```

Selected layer:

- slightly lighter neutral surface;
- 2 px yellow bar on left;
- primary text.

Do not use a full saturated yellow background on every selected row.

## 11.2 Layer types

Different layer types may have small conventional icons:

- Image
- Mask
- Segmentation
- Graph overlay
- Saliency map
- Generated result
- Annotation

## 11.3 Hierarchy tree

If hierarchical segmentation is exposed, use a real nested tree.

```text
▾ Segmentation hierarchy
  ▾ Level 04
      Region 14
      Region 18
  ▸ Level 03
  ▸ Level 02
```

Use indentation and disclosure arrows rather than color alone.

## 11.4 Opacity and blend

When relevant:

```text
Opacity [ 65% ]
Blend   [ Normal ▾ ]
```

These should be available in properties, not permanently repeated in every row.

---

# 12. Tool design

## 12.1 Select

Icon: conventional pointer or dashed rectangle depending on behavior.

Do not label simply `Select` if multiple selection modes later exist. Prefer an umbrella tool with options:

- Rectangle
- Lasso
- Region
- Select by label

## 12.2 Brush / Marker

For scientific segmentation, **Marker** may be a more accurate internal term, while Brush remains understandable to users.

Recommended label:

**Brush / Marker** in documentation, **Brush** in compact UI.

Properties:

- size;
- hardness if relevant;
- opacity;
- active class;
- foreground/background marker mode if an algorithm needs both.

## 12.3 Eraser

Eraser should clearly state *what it erases*:

- pixels;
- mask;
- marker;
- current label.

Never allow destructive ambiguity.

## 12.4 Automatic Segment

`Magic` is approachable but vague. Use visual hierarchy to reveal the scientific meaning.

Possible UI label:

```text
Auto Segment
```

Tooltip:

```text
Automatic / graph-assisted segmentation
M
```

If the academic context prefers a method-specific name, the method should appear in the options panel, not replace the friendly tool name.

## 12.5 Zoom and Pan

These are utility tools and should be visually grouped at the bottom of the rail.

---

# 13. Buttons

## 13.1 Primary

Use only one primary action per local area.

```text
BG: #F9B907
FG: #191610
Hover: #F6A90A
Pressed: #DB9400
```

Examples:

- Run segmentation
- Create image
- Export
- Confirm processing

## 13.2 Secondary

```text
BG: #2D2D2D
Border: #474742
FG: #F5F2E9
```

## 13.3 Ghost

For toolbar and low-emphasis actions.

## 13.4 Destructive

Use semantic red and explicit text:

```text
Delete layer
Remove object
Discard changes
```

Do not use Torres-García vermilion as a generic primary button because it would conflict with destructive semantics.

---

# 14. Inputs, sliders and controls

## 14.1 Text / numeric input

- Height: 32 px.
- Dark neutral field.
- Border visible at rest.
- Focus ring: 2 px yellow outer ring.
- Numeric inputs may include stepper arrows only on hover/focus.

## 14.2 Slider

Use a neutral track with a small active segment.

Do not make every slider rainbow-colored. Hue is the exception.

## 14.3 Checkbox

Selected:

- yellow fill;
- dark check.

## 14.4 Toggle

On state:

- yellow track;
- dark thumb or dark indicator.

Do not use green for generic on/off.

## 14.5 Dropdown / select

- Height: 32 px.
- Chevron right aligned.
- Searchable when list > 8–10 items.

---

# 15. Panels and sections

## 15.1 Inspector section

```text
▾ BRUSH
  Size             24 px
  Hardness          80%
  Opacity           100%
──────────────────────────
▾ LABEL
  ■ Tumor
```

Section header:

- 12 px / 600;
- optional uppercase;
- 32 px high;
- clickable full width;
- disclosure icon.

## 15.2 Panel separators

Use borders, not large blank gaps.

The aesthetic should feel like carefully partitioned construction.

## 15.3 Floating popovers

- 1 px strong border.
- 8 px radius.
- Compact shadow.
- No glassmorphism.
- No huge blur.

---

# 16. Iconography

## 16.1 Functional icon library

Recommended: **Lucide** as the baseline icon set.

Alternative: Phosphor if a slightly more expressive family is preferred.

### Functional icon rules

- Canvas: 24 × 24.
- Common rendered size: 18–20 px.
- Stroke: 1.75–2 px.
- Rounded line caps are acceptable, but avoid cartoonish filled glyphs.
- Keep optical weight consistent.
- Active icon uses dark ink on yellow.
- Inactive icon uses neutral light gray.

## 16.2 Custom constructive symbol set

Create a small secondary library inspired by the visual vocabulary associated with Torres-García.

Potential motifs:

- sun;
- fish;
- clock;
- ship;
- person;
- house;
- star;
- compass/arrow;
- geometric vessel;
- key.

Use cases:

- empty-state illustrations;
- loading state;
- about screen;
- project category illustrations;
- onboarding;
- subtle brand pattern.

Do not use these symbols as arbitrary replacements for standard editing commands.

## 16.3 Icon container

Toolbar icons should not always sit inside visible rounded squares. The container appears on hover/selected state.

---

# 17. Brand graphics and motifs

## 17.1 Constructive mosaic

The logo already provides a strong direction: colored rectangular fields organized by dark structural lines, with a brush silhouette crossing the construction.

This should become the main brand motif.

Applications:

- splash;
- welcome screen;
- thumbnail placeholder;
- about;
- loading frame;
- export success illustration.

## 17.2 Grid fragments

Use only partial fragments, not full-screen repeated grids.

Example:

```text
┌──────────┬─────┐
│          │     │
├────┬─────┤     │
│    │     ├─────┤
│    ├─────┤     │
└────┴─────┴─────┘
```

The modules may be unequal to avoid looking like a generic CSS dashboard.

## 17.3 Hand-made texture

Allowed only at 1–4% perceived intensity.

Suitable:

- tiny paper grain;
- slight edge variation in brand illustration;
- imperfect pigment field.

Not suitable:

- grunge textures on controls;
- distressed body text;
- noisy canvas background.

---

# 18. Empty state redesign

The current empty state is functionally clear but visually generic.

## Proposed composition

Center block:

1. Large simplified logo / mosaic mark.
2. Title: **No image open**.
3. Supporting sentence.
4. Primary: **New Image**.
5. Secondary: **Open Project**.
6. Recent projects below when available.

Suggested visual structure:

```text
        [constructive mosaic mark]

             No image open
    Create a new canvas or continue a project.

       [ New Image ] [ Open Project ]

        RECENT
        project-a.gimmd
        segmentation-test.gimmd
```

The mosaic may occupy a warm bone panel behind the mark while the rest of the workspace remains dark.

Avoid giant generic photo icons.

---

# 19. Menus and command architecture

As the app grows, discoverability becomes a larger problem than visual styling.

Recommended desktop menu groups:

```text
File
Edit
Image
Selection
Layer
Analysis
View
Help
```

### Analysis menu

Potential future items:

- Run segmentation
- Generate superpixels
- Compute saliency
- Graph view
- Hierarchy view
- Inpainting
- Remove object

This keeps scientific features from polluting generic editing menus.

## Command palette

Optional but valuable for complex growth:

```text
Ctrl/Cmd + K
```

Search commands, tools and views.

---

# 20. Dialogs

## 20.1 New image

Use a focused modal with:

- width;
- height;
- units;
- background;
- optional preset;
- color mode if relevant.

Primary action: **Create**.

## 20.2 Processing dialog

Long-running tasks must show:

```text
Segmenting image…
▓▓▓▓▓▓▓▓░░ 78%
Building region graph

[ Run in background ] [ Cancel ]
```

When exact progress is unavailable, use an indeterminate bar and current stage text rather than a fake percentage.

## 20.3 Destructive confirmation

State exactly what is affected.

Bad:

> Are you sure?

Good:

> Delete "Tumor Mask"? This removes the layer from the project. The source image will not be changed.

---

# 21. Status, feedback and processing

## 21.1 Toasts

Short lived:

- saved;
- export complete;
- copied value;
- operation queued.

## 21.2 Persistent banners

Use for:

- processing error;
- unsupported file;
- project recovery;
- missing dependency.

## 21.3 Processing indicator

Top bar can show a compact state:

```text
◐ Segmenting 42%
```

Click opens processing queue/history.

This is preferable to blocking the canvas for every analysis.

---

# 22. Motion

The interface should feel precise, not animated for entertainment.

| Interaction | Duration |
|---|---:|
| Hover | 80–120 ms |
| Button press | 80 ms |
| Tooltip | 120 ms after delay |
| Inspector collapse | 160 ms |
| Tab transition | 120 ms |
| Modal enter | 180 ms |
| Large panel resize | direct / no decorative animation |

Easing:

```css
cubic-bezier(0.2, 0.8, 0.2, 1)
```

Avoid:

- bounce;
- elastic motion;
- floating cards;
- constant glowing;
- animated gradients.

A subtle line-drawing animation inspired by constructive diagrams may be used on the splash screen only.

---

# 23. Accessibility

A professional editing tool must not rely on artistic color alone.

## Requirements

- Text contrast should target WCAG AA.
- Yellow controls use dark foreground.
- Focus is visible on every keyboard-focusable control.
- Tool state uses color **plus** background/shape/edge change.
- Segmentation classes can be renamed.
- User can alter overlay colors.
- Avoid red/green-only distinctions.
- Tooltips expose tool names and shortcuts.
- Minimum practical pointer hit target: 32 px; preferred toolbar target: 40 px.
- Do not hide important actions behind hover only.
- Provide keyboard equivalents for core tools.
- Respect reduced-motion preferences.

## Suggested focus style

```css
outline: 2px solid #F9B907;
outline-offset: 2px;
```

---

# 24. Keyboard and professional-editor behavior

Recommended conventions:

| Action | Shortcut |
|---|---|
| Select | `V` or `S` |
| Brush | `B` |
| Eraser | `E` |
| Auto Segment | `M` |
| Zoom | `Z` |
| Pan | `H` or Space-drag |
| Undo | `Ctrl/Cmd + Z` |
| Redo | `Ctrl/Cmd + Shift + Z` |
| Save | `Ctrl/Cmd + S` |
| Open | `Ctrl/Cmd + O` |
| New | `Ctrl/Cmd + N` |
| Fit image | `Ctrl/Cmd + 0` |
| 100% zoom | `Ctrl/Cmd + 1` |

Shortcuts must be editable later if the application becomes a serious daily-use tool.

---

# 25. Responsive desktop behavior

The application is desktop-first.

## ≥ 1440 px

- Left rail visible.
- Right inspector 320–360 px.
- Context bar full.
- Document tabs full.

## 1100–1439 px

- Inspector 280–320 px.
- Some text buttons collapse to icons.
- Document tabs truncate.

## 900–1099 px

- Inspector can become overlay/drawer.
- Toolbar remains fixed.
- Context options may horizontally scroll.

## < 900 px

Not a primary production target. A simplified viewer may be considered separately.

---

# 26. Component states

Every interactive component must define at least:

```text
Default
Hover
Pressed
Focus-visible
Selected
Disabled
Loading (when relevant)
Error (when relevant)
```

Never design only the default state.

---

# 27. Design tokens

Suggested CSS token foundation:

```css
:root {
  /* Brand */
  --jtc-ink: #191610;
  --jtc-sun: #F9B907;
  --jtc-ochre: #F69A0A;
  --jtc-vermilion: #E52B08;
  --jtc-terracotta: #E95619;
  --jtc-ocean: #026097;
  --jtc-teal: #14A684;
  --jtc-bone: #F5D9A9;

  /* Dark surfaces */
  --ui-bg-app: #141414;
  --ui-bg-canvas: #1A1A1A;
  --ui-surface-1: #1E1E1E;
  --ui-surface-2: #252525;
  --ui-surface-3: #2D2D2D;
  --ui-surface-4: #393939;

  /* Borders */
  --ui-border-subtle: #343434;
  --ui-border-strong: #4A4A46;

  /* Text */
  --ui-text-primary: #F5F2E9;
  --ui-text-secondary: #B9B6AE;
  --ui-text-muted: #85827B;
  --ui-text-disabled: #66635E;

  /* Interaction */
  --ui-accent: var(--jtc-sun);
  --ui-accent-hover: #F6A90A;
  --ui-accent-pressed: #DB9400;
  --ui-on-accent: var(--jtc-ink);

  /* Semantic */
  --ui-success: #42B883;
  --ui-warning: #D9A521;
  --ui-danger: #E05A4F;
  --ui-info: #4A90C2;

  /* Radius */
  --radius-xs: 3px;
  --radius-sm: 5px;
  --radius-md: 7px;
  --radius-lg: 10px;
  --radius-brand: 12px;

  /* Spacing */
  --space-1: 4px;
  --space-2: 8px;
  --space-3: 12px;
  --space-4: 16px;
  --space-6: 24px;
  --space-8: 32px;

  /* Layout */
  --appbar-h: 48px;
  --doc-tabs-h: 36px;
  --contextbar-h: 40px;
  --toolrail-w: 56px;
  --inspector-w: 320px;
  --statusbar-h: 28px;
}
```

## Semantic token rule

Components should consume semantic tokens such as:

```css
background: var(--ui-surface-2);
color: var(--ui-text-primary);
```

Do not scatter raw `#F9B907` values throughout components.

---

# 28. Suggested React component hierarchy

The design system can map cleanly to the application architecture.

```text
AppShell
├── AppBar
│   ├── BrandMark
│   ├── ProjectTitle
│   ├── HistoryControls
│   └── PrimaryActions
├── DocumentTabs
├── Workspace
│   ├── ToolRail
│   │   └── ToolButton
│   ├── EditorArea
│   │   ├── ContextBar
│   │   ├── CanvasViewport
│   │   └── StatusBar
│   └── Inspector
│       ├── InspectorTabs
│       ├── PropertiesPanel
│       ├── LayersPanel
│       ├── PalettePanel
│       └── HistoryPanel
└── OverlayLayer
    ├── Menu
    ├── Popover
    ├── Tooltip
    ├── Dialog
    └── ToastViewport
```

Potential analysis components:

```text
SegmentationPanel
LabelPalette
HierarchyTree
OverlayControls
GraphViewControls
ProcessingQueue
SaliencyLegend
```

---

# 29. Visual hierarchy rules

A dense application becomes readable when hierarchy comes from several quiet signals, not one loud signal.

Priority order:

1. Canvas / open content.
2. Current active tool and direct options.
3. Selected object/layer/label.
4. Primary action.
5. Inspector content.
6. Secondary utilities.
7. Metadata.

### Never allow

- brand illustrations to overpower an open image;
- three simultaneous yellow primary buttons;
- equal contrast on every panel heading;
- every separator to be bright;
- every panel to have a card background.

---

# 30. Light, shadow and depth

The visual identity should be mostly **planar**.

Depth order:

```text
Canvas well
Panel surfaces
Hovered/selected rows
Popover
Dialog
System blocking overlay
```

Use shadow only for floating objects.

Recommended popover shadow:

```css
box-shadow:
  0 8px 24px rgb(0 0 0 / 0.32),
  0 2px 6px rgb(0 0 0 / 0.24);
```

Do not use neon glows.

---

# 31. Image comparison

For analysis results, a before/after mode is strongly recommended.

Patterns:

### Split comparison

```text
Original | Result
```

- draggable vertical divider;
- clear handle;
- keyboard nudge possible.

### Side-by-side

Useful when exact pixel alignment is less important.

### Overlay comparison

Opacity slider between source and result.

These should share one `CompareView` component.

---

# 32. Graph and scientific overlays

If graph information is visualized over the image:

- nodes and edges must have a legend;
- opacity must be adjustable;
- node size and edge width must be visually bounded;
- selected graph element must remain visible regardless of underlying image;
- graph labels use a compact mono type style;
- visualization palettes must not use the UI accent as their only highlight.

Recommended selected graph node:

- outer white ring;
- inner class/data color;
- optional yellow focus ring when keyboard selected.

This preserves a distinction between **data selection** and **UI focus**.

---

# 33. Progressively disclosed complexity

The first release should remain simple.

### Beginner surface

- Select
- Brush
- Eraser
- Auto Segment
- Zoom
- Pan
- Palette
- Layers
- Save / Export

### Advanced capability appears when relevant

- Hierarchy
- Graph parameters
- Saliency
- Superpixels
- Processing queue
- Inpainting methods
- Advanced selection configuration

Do not expose empty advanced panels simply because they may exist later.

---

# 34. Naming and language

Interface terms should be short and concrete.

Prefer:

- `Layers`
- `Labels`
- `Properties`
- `History`
- `Brush`
- `Eraser`
- `Auto Segment`
- `Selection`
- `Overlay`
- `Run`
- `Preview`
- `Bake`
- `Export`

Avoid academic language in primary navigation when a common editing term exists.

Method names can appear in advanced properties:

```text
Segmentation method
[ Graph-based hierarchical ▾ ]
```

---

# 35. Do / Don't

## Do

- Let Torres-García influence **structure before decoration**.
- Keep the canvas neutral.
- Use yellow as a precise active-state accent.
- Use black/dark separators to create constructive rhythm.
- Support dense panels with good typography.
- Use conventional editing icons.
- Preserve the handmade quality in brand assets.
- Separate user/data colors from interface colors.
- Build for multiple documents and analysis outputs from the start.
- Make resize/collapse behavior part of the system.

## Don't

- Do not turn every panel into a colored rectangle.
- Do not create a Mondrian imitation.
- Do not cover the application in pictograms.
- Do not use pure RGB colors as default chrome.
- Do not use giant rounded cards everywhere.
- Do not use glassmorphism or neon cyberpunk effects.
- Do not give every feature equal visual weight.
- Do not put artistic texture behind an open image.
- Do not use decorative custom icons for critical commands.
- Do not make the artist reference more important than the work being edited.

---

# 36. Proposed redesign of the current screen

The current screen has the right macro-regions—top bar, left tools, center canvas, right palette/layers—but each region can become considerably more mature.

## Current → proposed

### Top bar

**Current:** logo, hamburger and plus occupying a large dark strip.
**Proposed:** 48 px application bar with compact logo, project title, history controls and save/export actions.

### Left toolbar

**Current:** tall labeled cards for Select, Brush, Eraser, Magic, Zoom and Pan.
**Proposed:** 56 px icon rail with 40 px hit targets, grouping, shortcuts and tooltip labels. The selected tool uses Constructive Sun.

### Center

**Current:** generic empty icon and large buttons.
**Proposed:** branded constructive empty state; once an image opens, all decorative art disappears from the canvas well.

### Right side

**Current:** palette, layers and image actions coexist vertically regardless of context.
**Proposed:** inspector tabs for Properties / Layers / Palette / History. Save/export leaves this panel and goes to the top bar.

### Information density

**Current:** very large UI elements leave little room for future tools.
**Proposed:** Photoshop/GIMP-like compact density with 12–13 px typography and 32–40 px controls.

---

# 37. Signature interactions

To make the product memorable without reducing usability, use a few distinctive interactions.

## 37.1 Constructive active edge

Selected tabs, layers and inspector sections may use a 2 px accent line reminiscent of a structural segment.

## 37.2 Mosaic loading state

During project initialization, a small sequence of rectangular cells can fill in irregular order.

Keep it under ~1.5 seconds when used decoratively; use real progress indicators for actual long operations.

## 37.3 Symbolic empty states

Instead of generic SaaS illustrations, use minimal black pictographic drawings inside restrained constructive modules.

## 37.4 Canvas-first transition

When an image is opened from the welcome state, branded elements should recede quickly and the image should take over the visual field.

---

# 38. Figma/design-library organization

If a formal component library is built, organize it as:

```text
00 Foundations
  Color
  Typography
  Grid
  Spacing
  Radius
  Elevation
  Motion

01 Primitives
  IconButton
  Button
  Input
  Select
  Slider
  Checkbox
  Toggle
  Divider
  Tooltip
  Badge

02 Editor
  ToolButton
  ToolRail
  ContextBar
  DocumentTab
  CanvasViewport
  ZoomControl
  StatusBar

03 Inspector
  InspectorTabs
  InspectorSection
  PropertyRow
  LayerRow
  LayerTree
  ColorSwatch
  LabelRow
  HistoryRow

04 Analysis
  OverlayLegend
  HierarchyTree
  SegmentationControls
  ProcessingState
  GraphControls
  CompareView

05 Overlays
  Menu
  Popover
  Dialog
  Toast

06 Brand
  Logo
  ConstructivePattern
  PictogramSet
  EmptyState
```

---

# 39. Acceptance criteria for the visual redesign

The redesign is successful when:

1. A user can recognize the app as an image editor without instruction.
2. The visual identity is recognizable even if the logo is hidden.
3. The interface remains calm with a colorful image open.
4. Six or more document tabs do not break the layout.
5. A 320 px right inspector can contain advanced controls without feeling oversized.
6. The same palette component can support ordinary colors and named segmentation classes without confusion.
7. Active tool, selected layer, data label and error state are distinguishable.
8. Keyboard focus is always visible.
9. New advanced image-analysis features can be added without redesigning the shell.
10. The application feels connected to Torres-García through construction and rhythm—not through imitation.

---

# 40. Recommended first implementation pass

For the next UI iteration, implement the design system in this order:

### Phase 1 — Shell

1. Replace the tall left tool cards with a compact icon rail.
2. Reduce top bar to 48 px.
3. Add document-tab region.
4. Create a 40 px context/options bar.
5. Convert the right side into tabbed inspector.
6. Add 28 px bottom status bar.

### Phase 2 — Foundations

7. Install typography tokens.
8. Replace current raw RGB interface accents with the constructive palette.
9. Implement consistent focus, hover, selected and disabled states.
10. Add spacing/radius/border tokens.

### Phase 3 — Editor components

11. Rebuild Palette.
12. Rebuild Layers.
13. Add color picker.
14. Add selection overlay styling.
15. Add resizable inspector.

### Phase 4 — Brand expression

16. Redesign empty state.
17. Create constructive brand pattern component.
18. Create 6–10 custom identity pictograms.
19. Add restrained branded loading/splash behavior.

### Phase 5 — Research features

20. Segmentation labels.
21. Overlay opacity/boundary controls.
22. Hierarchy tree.
23. Compare view.
24. Processing queue.
25. Graph/saliency visualization controls as required by implementation.

---

# 41. Reference basis

This design direction was developed from three complementary inputs:

### Product/research basis

The GiMMD proposal frames image and video processing around graph-based representation, segmentation/cosegmentation, hierarchical processing, superpixels/supervoxels, interactive markers, inpainting and object removal. The design therefore anticipates dense parameter panels, multiple analytical outputs and precise canvas interaction rather than treating the product as a basic drawing app.

### Joaquín Torres-García research basis

Museum and exhibition material consistently emphasizes:

- construction and geometry;
- grid structures;
- primary-color organization;
- universal symbolic vocabulary;
- synthesis of modern geometric language with traditions of the Americas;
- deliberate rawness/manual facture rather than mechanically perfect geometry;
- a search for a locally rooted American art with broader universal aspirations.

Sources consulted include The Museum of Modern Art (MoMA), Pinacoteca de São Paulo, Centro Cultural Banco do Brasil / Museo Torres García exhibition material, and MoMA's research publication on the artist.

### Visual product references supplied for this project

The supplied inspiration images establish the desired product category:

- dark professional editing shells;
- left tool rails;
- large central canvas;
- right properties/inspector panels;
- compact color controls;
- layers and media management;
- multiple editing states;
- dense but orderly configuration panels.

The final direction intentionally combines those professional conventions with a warmer and more authored Constructive identity.

---

# 42. One-sentence rule for future decisions

When a new screen or component is created, ask:

> **Would this still work as a serious professional image-analysis tool if the Torres-García decoration were removed—and does its underlying structure still feel constructive when the decoration is present?**

If the answer to both is yes, the component belongs in this design system.

---

# 43. Professional design-system benchmark

Version 2.0 was audited against mature professional design systems to move the document from a **visual direction document** into an actual **product design system**.

The benchmark is intentionally cross-industry. Creative software, enterprise systems, developer tools, public services and branded digital products solve different problems, but mature systems repeatedly share the same structural qualities: foundations, semantic tokens, components, patterns, accessibility, content guidance, behavior, implementation rules, testing and governance.

## 43.1 Systems reviewed

| # | System | What we extract for GIMMD | Official source |
|---:|---|---|---|
| 1 | Material Design 3 | Foundations, interaction states, accessibility and adaptive structure | https://m3.material.io/ |
| 2 | Apple Human Interface Guidelines | Hierarchy, platform behavior, icon clarity, input and accessibility | https://developer.apple.com/design/human-interface-guidelines/ |
| 3 | Adobe Spectrum | Creative-tool relevance, focused UI, component anatomy, inclusive design, color semantics | https://spectrum.adobe.com/ |
| 4 | IBM Carbon | Patterns as goal-oriented flows, accessibility testing, motion and dense enterprise UI | https://carbondesignsystem.com/ |
| 5 | Microsoft Fluent 2 | Global/alias tokens, 4 px spacing, hierarchy, adaptive layout and motion | https://fluent2.microsoft.design/ |
| 6 | Atlassian Design System | Foundations + components + patterns + content design + release maturity | https://atlassian.design/ |
| 7 | GitHub Primer | Stable foundations, responsive behavior, semantic tokens and accessibility as an ongoing program | https://primer.style/ |
| 8 | Shopify Polaris | Unified product surfaces and consistent component use across app contexts | https://polaris.shopify.com/ |
| 9 | Salesforce Lightning Design System | Pattern vs component distinction, component blueprints and interaction guidance | https://www.lightningdesignsystem.com/ |
| 10 | SAP Fiori | Framework-level vs app-level accessibility, keyboard structure, messaging and large-function products | https://experience.sap.com/fiori-design-web/ |
| 11 | Ant Design | Restraint, certainty, task-oriented interaction and progressive product growth | https://ant.design/ |
| 12 | PatternFly | Enterprise complexity, component lifecycle, beta/deprecation and contribution governance | https://www.patternfly.org/ |
| 13 | Elastic UI | Dense tools, composable patterns, data-heavy products and component-level accessibility | https://eui.elastic.co/ |
| 14 | GOV.UK Design System | Evidence-based patterns, strict use conventions and research-backed task flows | https://design-system.service.gov.uk/ |
| 15 | U.S. Web Design System | Explicit design principles, accessibility, component UX guidance and research practice | https://designsystem.digital.gov/ |
| 16 | GitLab Pajamas | Core vs extended layers, semantic/contextual tokens, documented philosophy and release notes | https://design.gitlab.com/ |
| 17 | Zendesk Garden | Detailed component anatomy, usage/not-for guidance, flows, localization and accessible form structure | https://garden.zendesk.com/ |
| 18 | Workday Canvas | Theming, layout primitives and adaptable enterprise UI | https://canvas.workday.com/ |
| 19 | Porsche Design System | Brand fit + framework-agnostic implementation + accessibility Definition of Done | https://designsystem.porsche.com/ |
| 20 | Morningstar Design System | Visual language, chart guidance, writing rules, contribution and versioning | https://designsystem.morningstar.com/ |

## 43.2 What this benchmark changes

The key finding is that a mature design system is **not primarily a collection of colors, fonts and components**. It is a shared decision system that explains:

1. what users are trying to accomplish;
2. which patterns solve those goals;
3. when a component should or should not be used;
4. how the component behaves in every state;
5. how keyboard, pointer and assistive technology interact with it;
6. how design maps to code through tokens and implementation contracts;
7. how new patterns enter, mature and leave the system;
8. how quality is verified before shipping.

GIMMD v1 had a strong visual thesis but was incomplete in several of these dimensions. Sections 44–61 close those gaps.

---

# 44. Audit of v1 — what was missing

## 44.1 It was closer to a visual language than a full design system

V1 documented visual foundations well, but did not fully define the **behavioral system**. A professional product team still had too many decisions to invent locally.

### Missing or under-specified areas

- end-to-end user journeys;
- workspace modes and mode transitions;
- pattern library above the component layer;
- editor state model;
- undo/redo and history rules;
- autosave and dirty-state rules;
- error prevention and recovery;
- file/project lifecycle;
- component anatomy and required subparts;
- `when to use` and `when not to use` guidance;
- keyboard interaction tables per complex component;
- accessible names and announcements;
- pointer, keyboard and pen parity;
- resizable-panel behavior;
- density variants;
- token layers beyond raw visual values;
- light/dark/high-contrast strategy;
- component test criteria;
- governance, versioning, beta and deprecation;
- contribution model for research-specific components;
- content design / UX writing rules;
- localization and RTL resilience;
- explicit anti-generic / anti-AI-slop acceptance gates.

## 44.2 The shell was over-specified before the product route

V1 defined a top bar, tool rail, inspector and status bar before defining precisely **what sequence of work the user performs**. That is backwards for this product.

The shell must serve the workflows in Section 45.

## 44.3 Too many tools were treated as permanent navigation

A Photoshop-like permanent rail is familiar, but GIMMD has fewer primary jobs. The interface should expose complexity **contextually**, not reserve permanent chrome for every possible function.

## 44.4 Brand expression was strong but not yet operational

The Torres-García influence existed in colors, grid, line and pictograms, but it did not yet transform enough of the **product behavior**.

V2 therefore connects identity to:

- region construction;
- segmentation labels;
- hierarchy visualization;
- panel subdivision;
- selection geometry;
- project/home composition;
- constructive result views.

The identity must be visible even when the logo is hidden, but must never reduce precision.

---

# 45. Product architecture and user routes

The app is not a mini-Photoshop. It is a **constructive image-analysis atelier** built around selecting, segmenting, refining, reconstructing and analyzing regions.

## 45.1 Primary user route

```text
HOME
  ↓
PROJECT / IMAGE
  ↓
SELECT OR SEGMENT
  ↓
REFINE REGION
  ↓
CHOOSE ACTION
  ├── RECONSTRUCT
  ├── LABEL
  ├── ANALYZE
  └── EXPORT MASK / DATA
  ↓
COMPARE RESULT
  ↓
SAVE / EXPORT
```

The user may move backward at any point without losing previous state.

## 45.2 Top-level workspaces

Use four workspaces as the main product model:

1. **EDIT** — import, crop/basic transform if implemented, navigation and document setup.
2. **SEGMENT** — markers, auto segmentation, region creation, superpixels and boundary refinement.
3. **RECONSTRUCT** — inpainting/object removal and result comparison.
4. **ANALYZE** — hierarchy, graph, saliency, region metadata and scientific overlays.

Do not expose a top-level workspace until it contains at least one meaningful user task.

## 45.3 Contextual action after a valid region exists

When a selection/region is confirmed, the primary next-step menu should answer:

> **What do you want to do with this region?**

Available actions may include:

- Reconstruct / remove
- Label
- Analyze
- Create mask
- Export region

This replaces a generic toolbar-first model with a task-first flow.

## 45.4 Home route

The Home screen contains only:

- New image / New project
- Open project
- Recent projects
- Optional sample/tutorial project

No dashboard KPIs. No marketing hero. No generic empty-state illustration.

The layout itself may use a constructive asymmetrical composition because no active image is competing for attention.

---

# 46. Workspace and mode behavior

## 46.1 Global shell

Persistent across workspaces:

- application/project identity;
- document tabs;
- undo/redo/history access;
- save state;
- workspace switcher;
- canvas;
- status/zoom region.

Contextual:

- tool rail;
- options bar;
- inspector content;
- overlay legend;
- processing actions.

## 46.2 Mode-specific tool rail

Do not keep every tool visible at all times.

### EDIT

- Pointer / Select
- Crop or Transform, only if implemented
- Pan
- Zoom

### SEGMENT

- Region Select
- Positive Marker
- Negative Marker
- Auto Segment
- Superpixel Select
- Pan

### REFINE — contextual submode

- Add Region
- Remove Region
- Smooth
- Expand / Contract
- Boundary Clean
- Invert

### RECONSTRUCT

- Mask Edit
- Patch Guide, if implemented
- Clone/Source Guide, if implemented
- Preview result

### ANALYZE

The rail becomes minimal. Analysis is primarily controlled by view selectors and inspector parameters.

## 46.3 Escape rules

`Esc` follows a deterministic hierarchy:

1. close transient popover/menu;
2. cancel current drag;
3. cancel uncommitted region edit;
4. leave temporary submode;
5. never silently discard a committed result.

## 46.4 Mode visibility

The current mode must be perceivable by **at least two signals**:

- label/icon;
- selected structural edge/background/state marker.

Color alone is not enough.

---

# 47. Editor state model

The editor must have an explicit state model so UI does not drift into inconsistent combinations.

## 47.1 Document state

```text
empty → loading → ready → dirty → saving → saved
                         ↘ error
```

Rules:

- `dirty` is visible near the document tab/title;
- autosave never removes the explicit Save command if manual save exists;
- failed save must persist until resolved or dismissed with clear consequence;
- closing a dirty document requires safe resolution.

## 47.2 Processing state

```text
idle → configured → queued → processing → completed
                              ↘ warning
                              ↘ failed
                              ↘ cancelled
```

A real process must not use a decorative indeterminate animation when meaningful progress is available.

## 47.3 Selection state

```text
none → draft → refining → valid → committed
          ↘ cancelled
```

Only `valid` or `committed` regions can enable destructive or analytical actions.

## 47.4 Result state

Every generated result records:

- source document/version;
- operation;
- parameters;
- timestamp/session order;
- status;
- optional region/mask dependency.

This allows deterministic history and reproducible research workflows.

---

# 48. Pattern library — above components

A professional design system must document **patterns**, not only individual controls.

Each pattern combines components, interaction, order, error handling and content into a reusable solution for a user goal.

Required GIMMD patterns:

1. Open / import image
2. Create project
3. Segment a region
4. Refine a region
5. Positive / negative marker workflow
6. Choose action for a region
7. Reconstruct selected object
8. Compare before/after
9. Navigate hierarchy levels
10. Toggle scientific overlay
11. Name / label regions
12. Export image
13. Export mask / segmentation data
14. Handle long processing
15. Handle failed processing
16. Resolve unsaved changes
17. Recover previous session
18. Manage multiple document tabs

## 48.1 Pattern documentation template

Every pattern must contain:

```text
Purpose
User goal
Entry conditions
Primary route
Alternative routes
Required components
States
Keyboard behavior
Error / recovery behavior
Accessibility notes
Content rules
Responsive / resizing behavior
Analytics or telemetry hooks, if applicable
Do / Don't
```

---

# 49. Component documentation contract

No component is considered part of the Design System until it is documented beyond its appearance.

## 49.1 Required component sections

Every component page/spec must contain:

1. **Purpose**
2. **Use when**
3. **Do not use when**
4. **Anatomy**
5. **Variants**
6. **Sizes / density**
7. **States**
8. **Behavior**
9. **Keyboard interaction**
10. **Pointer interaction**
11. **Accessible name / role / properties**
12. **Focus behavior**
13. **Content guidance**
14. **Overflow / truncation**
15. **Responsive or resize behavior**
16. **Theming**
17. **Do / Don't examples**
18. **Implementation notes**
19. **Testing checklist**
20. **Status: experimental / beta / stable / deprecated**

## 49.2 Complex component requirement

For composite editor controls such as Layer Tree, Hierarchy Tree, Canvas Viewport, Color Picker, Segmentation Controls and Compare View, include a **state diagram** and an explicit keyboard map.

## 49.3 No component-by-screenshot

A screenshot is reference material, not a specification.

If developers cannot answer how a component behaves when:

- focused;
- disabled;
- empty;
- loading;
- overflowing;
- resized;
- used by keyboard;
- used with a screen reader;
- used in dark/high-contrast mode;

then the component is not finished.

---

# 50. Token architecture v2

V1 had useful visual tokens, but V2 adopts a layered token model so visual identity can evolve without rewriting components.

## 50.1 Three token layers

### A. Constants / primitives

Raw values only. Never used directly by feature code.

```text
color.yellow.500
color.ink.950
space.4
space.8
radius.2
font.size.12
stroke.1
```

### B. Semantic tokens

Meaning across the whole product.

```text
surface.canvas
surface.panel
text.primary
text.muted
border.default
border.strong
action.primary.background
action.primary.foreground
focus.ring
status.error
```

### C. Contextual/component tokens

Specific component or pattern intent.

```text
tool.active.background
layer.selected.edge
selection.boundary.primary
selection.boundary.secondary
region.label.1
inspector.section.divider
canvas.graph.node.selected
```

## 50.2 Rule

Feature code must prefer **semantic or contextual tokens**.

Raw hex codes and primitive spacing values in components fail design review unless explicitly justified.

## 50.3 Density tokens

GIMMD supports at least two density modes:

- `compact` — default desktop editor density;
- `comfortable` — accessibility/personal preference or larger display use.

Density changes:

- control height;
- row height;
- panel padding;
- icon hit target padding;
- list spacing.

It must not change semantic hierarchy or hide functionality.

---

# 51. Layout primitives and resizing

The Constructive layout needs rules as strict as the components.

## 51.1 Structural primitives

Define reusable primitives:

- `AppFrame`
- `WorkbenchGrid`
- `DockPanel`
- `ResizableDivider`
- `InspectorStack`
- `ToolRail`
- `ContextBar`
- `CanvasViewport`
- `StatusBar`

## 51.2 Constructive asymmetry rule

Asymmetry is allowed at the **layout-region level**, but controls within each region remain aligned and systematic.

Never randomly vary:

- button width;
- field alignment;
- row heights;
- text baseline;
- icon position.

## 51.3 Resize persistence

If a user resizes the inspector or secondary panel, the application should retain the preference for the session and, when technically appropriate, across sessions.

## 51.4 Minimum widths

Each docked panel must declare:

- preferred width;
- minimum usable width;
- collapse behavior;
- overflow behavior.

No panel may simply squeeze controls until labels become unreadable.

---

# 52. Accessibility Definition of Done

Accessibility is not one section at the end of the file. It is part of every component and pattern.

## 52.1 Baseline

Target **WCAG 2.2 AA** for the web application where applicable.

## 52.2 Every stable interactive component must pass

### Automated

- axe-core or equivalent automated accessibility checks;
- semantic/ARIA linting where available;
- contrast checks;
- high-contrast mode visual regression where supported;
- 200% text zoom test for relevant UI;
- light/dark theme regression if both exist.

### Manual

- complete keyboard operation;
- visible focus verification;
- logical focus order;
- screen-reader smoke test on key routes;
- no color-only meaning;
- target size review;
- error announcement review;
- reduced-motion behavior.

## 52.3 App-level responsibility

A component may be accessible in isolation while the workflow is inaccessible.

Every pattern must therefore verify:

- focus entry and exit;
- announcement of dynamic processing/result states;
- dialog focus trapping/restoration;
- canvas alternative information where feasible;
- keyboard route through tool groups;
- no inaccessible custom replacement for a native control without documented reason.

## 52.4 Canvas-specific accessibility

Because the central experience is spatial and visual, provide alternative textual structures for information that is not inherently visual-only:

- selected region name/id;
- active operation;
- numeric geometry/bounds when relevant;
- processing state;
- list/tree representation of regions;
- hierarchy representation;
- result and error status.

Do not pretend a pixel-editing canvas can be made equivalent to nonvisual use in every operation. Document genuine limitations and provide alternative access to metadata and commands where possible.

---

# 53. Input model: mouse, keyboard and pen

The system must assume professional desktop use.

## 53.1 Mouse / trackpad

Primary for:

- direct selection;
- brush markers;
- pan;
- canvas transforms;
- drag-resize panels.

## 53.2 Keyboard

Primary acceleration layer, not an afterthought.

Required global shortcuts should include, when supported:

```text
Ctrl/Cmd + O       Open
Ctrl/Cmd + S       Save
Ctrl/Cmd + Z       Undo
Ctrl/Cmd + Shift+Z Redo
Space (hold)       Temporary pan
+ / -              Zoom
0                  Fit image
1                  100%
Esc                Cancel/exit transient mode
```

Tool-specific shortcuts must be shown in tooltips and command search.

## 53.3 Pen

If Pointer Events are used, do not assume pen input is mouse input with a different device name.

Pressure support is optional, but pen should at least support marker placement and brush interaction without broken hover assumptions.

---

# 54. History, undo, save and recovery

A creative/analysis tool must protect work.

## 54.1 Undo model

Every user-visible destructive transformation must declare whether it is:

- immediately undoable;
- reversible through history;
- destructive and requiring confirmation;
- external/non-reversible.

## 54.2 History naming

Use concrete operation names:

```text
Added positive marker
Refined Region 03
Changed segmentation tolerance
Generated reconstruction
Renamed Region 03 → Vehicle
```

Avoid generic entries such as `Changed settings`.

## 54.3 Unsaved work

The application must clearly distinguish:

- saved;
- modified/dirty;
- autosaving;
- save failed.

## 54.4 Session recovery

If technically feasible, recover:

- open documents;
- current workspace;
- panel dimensions;
- last committed operation state.

Recovery must never silently overwrite the user's explicit saved file.

---

# 55. Processing, latency and feedback

Graph-based segmentation and inpainting can be computationally expensive. Feedback is part of the design system.

## 55.1 Under ~300 ms

No dedicated progress UI needed unless state change would otherwise be ambiguous.

## 55.2 Perceptible short wait

Use a restrained progress indicator close to the affected control or canvas region.

## 55.3 Long-running process

Show:

- operation name;
- current status;
- progress when meaningful;
- cancel action when safe;
- what remains usable while processing;
- completed result location;
- failure reason and next action when known.

## 55.4 Never fake precision

Do not display `73%` unless progress is actually measurable.

## 55.5 Branded loading

The Constructive mosaic animation is allowed only as a small identity layer around a real loading state. It must not replace understandable progress feedback.

---

# 56. Content design and UX writing

The design system must govern words as well as pixels.

## 56.1 Voice

- concrete;
- calm;
- technical when needed;
- concise;
- non-promotional;
- not anthropomorphic about algorithms.

## 56.2 Naming rules

Prefer verbs for actions:

- Segment
- Refine
- Reconstruct
- Analyze
- Export

Prefer nouns for destinations/objects:

- Layers
- Regions
- Masks
- History
- Palette
- Hierarchy

## 56.3 Avoid AI marketing language

Do not use unless technically necessary and product-approved:

- Magic
- Smart
- Intelligent
- AI-powered
- Enhance with AI
- Create instantly

Name the actual operation.

## 56.4 Error message structure

```text
What happened.
What was affected.
What the user can do next.
```

Example:

```text
Reconstruction failed.
Region 04 was not changed.
Adjust the mask or try a different reconstruction method.
```

## 56.5 Labels before placeholders

Persistent labels are preferred for settings and form controls. Placeholder text is supplemental, not the primary label.

---

# 57. Scientific and segmentation color semantics

Brand color, interface state and data color are separate systems.

## 57.1 Three color domains

### Interface

Communicates UI states such as active, focus, warning and error.

### Brand

Builds recognition and Torres-García identity.

### Data

Represents labels, regions, graph categories, saliency or other analytical values.

These domains may reuse related hues only when meaning remains unambiguous.

## 57.2 Region colors

Region palettes must:

- maximize distinguishability;
- work on light and dark image content;
- support outline/pattern/label reinforcement;
- never encode meaning by hue alone;
- provide a legend when more than one region is visible.

## 57.3 Constructive View

A distinctive optional visualization mode may abstract segmentation output into constructive regions.

This is not a decorative art filter.

It is a **data representation** that:

- preserves region boundaries;
- simplifies region fills;
- can display region labels/symbols;
- can expose hierarchical relationships;
- clearly identifies itself as an analytical view rather than the source image.

This can become a signature product feature because the artistic identity emerges from the actual segmentation structure.

---

# 58. Anti-Generic Frontend Standard — AI-Slop Hard Gate

This section is normative.

The purpose is not to ban contemporary UI techniques in general. The purpose is to prevent implementation tools, templates or generative coding agents from collapsing the product into the statistically common visual language of generic AI/SaaS interfaces.

## 58.1 Master rule

> **If a component could be moved unchanged into a finance SaaS, CRM, generic AI assistant and GIMMD, it is not specific enough yet.**

Specificity must come from product function first and visual identity second.

## 58.2 Prohibited by default

Reject during design review unless a documented functional reason exists:

- decorative purple/blue/cyan gradients in application chrome;
- mesh gradients;
- glassmorphism;
- backdrop blur as a standard surface treatment;
- neon/glow effects;
- colored outer glows around controls;
- floating bento-card layouts as the primary editor structure;
- nested-card-on-card composition;
- large rounded cards for every group;
- `border-radius: 16–24px` as a default;
- pill buttons as the default action shape;
- icon-in-rounded-square feature tiles;
- sparkle/wand icons as generic shorthand for algorithms or AI;
- generic `Magic` naming for automatic operations;
- default dark + electric cyan "tech" identity;
- brand palette used as confetti across unrelated controls;
- decorative 3D blobs or floating spheres;
- generic AI assistant sidebars without a validated task need;
- chat as the primary architecture of an image-editing task;
- KPI dashboard cards without an actual monitoring goal;
- landing-page hero copy inside the application workspace;
- promotional slogans in task surfaces;
- giant centered empty-state icon + subtitle + two equal CTA cards;
- texture behind precision controls;
- box-shadow on every persistent panel;
- motion applied solely to make the UI feel "premium";
- copy-pasted default visual styling from component generators without GIMMD tokens;
- a component library's default theme shipped as final product identity.

## 58.3 Geometry restrictions

Default persistent editor geometry:

```text
Workspace structural panel   0 px radius
Docked toolbar               0–2 px
Input / numeric field        2 px
Button                       2–4 px
Menu / popover               4 px
Dialog                       4 px
Tag / chip                   2 px
```

Radius above `6 px` requires an explicit component-level reason.

`9999px` pills are reserved for controls whose shape communicates a real convention, such as a switch track or a rare compact status token.

## 58.4 No cardocalypse

Persistent workbench sections should be separated by:

- shared structure;
- border/divider;
- surface level;
- spacing;
- region proportion.

Do not wrap every conceptual group inside an independent floating card.

### Wrong

```text
╭───────────╮ ╭───────────╮
│ Palette   │ │ Layers    │
╰───────────╯ ╰───────────╯
╭────────────────────────╮
│ Properties             │
╰────────────────────────╯
```

### Preferred

```text
┌─────────────────────────┐
│ PALETTE                 │
├────────────────┬────────┤
│ LAYERS         │ MASK   │
│                │        │
├────────────────┴────────┤
│ PROPERTIES               │
└─────────────────────────┘
```

## 58.5 No fake Torres-García

Also reject the opposite failure mode:

- random primary-color rectangles;
- arbitrary fish/sun/house symbols used as command icons;
- Mondrian-like equal grids;
- hand-drawn distortion on precision controls;
- paper texture everywhere;
- every border made intentionally crooked;
- colored panels that compete with the canvas.

The reference must shape **construction, rhythm and information**, not become a costume.

## 58.6 Anti-slop review questions

Before approving a screen, ask:

1. Is the hierarchy caused by the user's task or by a generic template?
2. Does the screen have one obvious primary job?
3. Does each visible panel earn its place in the current mode?
4. Could at least two major layout decisions be explained by GIMMD's workflow?
5. Is color semantic rather than decorative?
6. Is the Torres-García reference structural rather than pasted on?
7. Are advanced controls progressively disclosed?
8. Are radii, gradients, glows or shadows doing functional work?
9. Could this screen be mistaken for a generic AI SaaS without its logo?
10. Would the screen still be usable if all brand decoration were removed?

If questions 1–7 cannot be answered clearly, the screen fails review.

---

# 59. Custom component policy

Custom editor components are inevitable, but custom behavior creates accessibility and maintenance risk.

## 59.1 Prefer native or proven primitives

Use native semantic controls or stable accessible primitives where they solve the interaction.

Custom implementation is justified when the product genuinely requires behavior not covered by the base primitive, for example:

- canvas viewport;
- region overlay;
- segmentation brush;
- hierarchy visualization;
- before/after scrubber;
- layer tree with GIMMD-specific semantics.

## 59.2 Custom component design review requires

- user need;
- why an existing component/pattern is insufficient;
- keyboard map;
- focus model;
- screen-reader strategy;
- resizing behavior;
- theming behavior;
- performance considerations;
- test plan;
- owner.

---

# 60. Governance, lifecycle and contribution

A design system is a maintained product.

## 60.1 Component maturity

Every reusable item has one status:

- `experimental`
- `beta`
- `stable`
- `deprecated`

### Experimental

May change without migration guarantees. Use only in controlled feature work.

### Beta

API and visual direction are mostly formed but still gathering product feedback.

### Stable

Documented, tested, accessible to the declared baseline and safe for production reuse.

### Deprecated

Still available temporarily, but a replacement/migration path is documented.

## 60.2 Ownership layers

### Core layer

Owned by the Design System:

- foundations;
- primitives;
- shell;
- common controls;
- accessibility behavior;
- core tokens.

### Extended/research layer

Owned jointly with feature/research teams:

- graph controls;
- saliency tools;
- specialized hierarchy widgets;
- scientific overlays;
- experimental segmentation views.

Extended components must still satisfy the same accessibility and anti-generic rules.

## 60.3 Change proposal

A proposed new component or pattern documents:

```text
Problem
Existing workaround
Affected workflows
Proposed solution
Why existing components are insufficient
Accessibility impact
Token impact
Implementation impact
Migration impact
Owner
Evidence / examples
```

## 60.4 Deprecation

Never remove a stable component without:

- replacement guidance or explicit reason no replacement exists;
- migration notes;
- version notice;
- removal target.

---

# 61. Design QA and Definition of Done

A screen is not complete because it visually matches a mockup.

## 61.1 Screen-level review

- [ ] primary user goal is identifiable in under a few seconds;
- [ ] current workspace/mode is clear;
- [ ] only context-relevant controls are prominent;
- [ ] keyboard focus is visible;
- [ ] primary action is unambiguous;
- [ ] error and loading states exist;
- [ ] empty state exists where needed;
- [ ] long labels and localization were considered;
- [ ] panel resize behavior is defined;
- [ ] 200% zoom does not make core actions unreachable;
- [ ] color is not the only state signal;
- [ ] destructive actions have recovery or confirmation rules;
- [ ] UI/data/brand colors are not conflated;
- [ ] no forbidden Anti-Generic pattern was introduced;
- [ ] Torres-García identity survives with the logo hidden;
- [ ] the open image remains visually dominant during editing.

## 61.2 Component-level review

- [ ] purpose / use / not-for documented;
- [ ] anatomy documented;
- [ ] all states documented;
- [ ] keyboard map documented;
- [ ] accessible naming documented;
- [ ] focus behavior documented;
- [ ] tokens used instead of local raw styling;
- [ ] compact and comfortable density checked where relevant;
- [ ] dark/light/high-contrast behavior checked as applicable;
- [ ] overflow and resize checked;
- [ ] automated tests pass;
- [ ] manual accessibility checks pass;
- [ ] maturity status assigned.

---

# 62. Updated implementation roadmap

The implementation order changes after the professional-system audit.

## Phase 0 — Product route before styling

1. Implement the project/image lifecycle state model.
2. Define the four workspaces: Edit, Segment, Reconstruct, Analyze.
3. Define selection → refinement → action route.
4. Define history and save/dirty behavior.

## Phase 1 — Foundations and token architecture

5. Build primitive → semantic → contextual token layers.
6. Implement compact density.
7. Implement focus, hover, pressed, selected, disabled and loading states.
8. Establish typography and icon system.
9. Implement structural layout primitives.

## Phase 2 — Core shell

10. App/project bar.
11. Document tabs.
12. Workspace selector.
13. Contextual tool rail.
14. Context options bar.
15. Canvas viewport.
16. Resizable inspector.
17. Status/zoom bar.

## Phase 3 — Core patterns

18. Open/import image.
19. Segment region.
20. Refine region.
21. Choose region action.
22. Before/after compare.
23. Export.
24. Unsaved-changes recovery.

## Phase 4 — Research-specific product identity

25. Region color semantics.
26. Constructive selection boundary.
27. Hierarchy view.
28. Constructive View.
29. Custom research pictograms.
30. Constructive Home composition.

## Phase 5 — Quality system

31. Accessibility test harness.
32. Component documentation pages.
33. Anti-Generic review gate.
34. Visual regression.
35. maturity status / release notes.

---

# 63. Research-derived decision summary

The benchmark produces five non-negotiable conclusions for GIMMD:

1. **Patterns before component proliferation.** Components exist to support user goals, not to fill a library.
2. **Behavior is part of visual identity.** Torres-García must shape layout and representation, not only palette.
3. **Accessibility and testing are Definition-of-Done criteria.** They cannot be a final audit section.
4. **Semantic tokens protect both brand and maintainability.** Raw styling must not leak into feature code.
5. **Governance prevents drift.** Without lifecycle, ownership and anti-generic gates, the system will regress toward whichever UI defaults a developer or coding agent reaches first.

---

# 64. Revised one-sentence product rule

> **Every screen must help the user manipulate or understand an image more clearly, and every visual decision must either support that task or strengthen the Constructive identity without competing with it.**

And for design review:

> **If the interface looks generically "good" before it looks specifically GIMMD, it is not finished.**
