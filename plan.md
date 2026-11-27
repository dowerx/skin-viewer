# Minecraft Skin Viewer — Plan

A static web app for displaying Minecraft skins in 3D with three.js, Blender-style navigation,
skin loading via drag & drop or URL (with optional auto-reload).

## 1. Scope

### In scope
- Render classic (Steve, 4px arms) and slim (Alex, 3px arms) skins, including the 1.8+ left
  arm/leg texture regions.
- Base layer + overlay layer (hat, jacket, sleeves, pants), each independently toggleable.
- Transparency via Minecraft-style alpha cutout (toggleable layers, not blended).
- Fast view switching: front/back/left/right/top/bottom/iso, and perspective ⇄ orthographic.
- Blender-like mouse + numpad navigation (orbit / pan / zoom / view presets).
- Load skins by drag & drop, file picker, clipboard paste, or URL.
- Optional periodic auto-reload for URL skins, with status and error handling.
- Keyboard shortcut help overlay.

### Out of scope (for now, listed as future ideas)
- Posing / animation, cape & elytra, 3D skin layers (skinview3d-style extruded overlay).
- Export to PNG / GIF turntable, share links, Mojang username lookup.
- Server-side rendering or storage.

## 2. Tech stack

- **Vite + React + TypeScript** (static build, deployable to GitHub Pages).
- **three.js** used directly, with an imperative viewer layer; React only renders the UI shell and
  controls. The viewer is created once (effect + ref) and never rebuilt on re-render.
  `@react-three/fiber` is deliberately not used — the custom camera rig and pointer handling are
  easier to own in plain three.js.
- **Vitest** for unit tests of skin parsing/conversion logic.
- Styling: one global stylesheet with CSS variables, no UI framework.
- `npm` scripts: `dev`, `build`, `preview`, `test`.

```
skin-maker/
  index.html
  package.json
  tsconfig.json
  vite.config.ts
  src/
    main.tsx
    App.tsx
    viewer/
      Viewer.ts             # renderer, scene, lights, resize, render loop
      CameraRig.ts          # persp/ortho pair, unified orbit state
      BlenderControls.ts    # pointer/wheel/keyboard input -> CameraRig
      viewPresets.ts        # view directions + framing helpers
      tween.ts              # tiny eased tween used for view transitions
      grid.ts               # optional floor grid
    skin/
      layout.ts             # part dimensions + UV table (single source of truth)
      normalize.ts          # validate, legacy convert, opaque fix, slim detection
      legacyToModern.ts     # 64x32 -> 64x64 conversion (face-by-face mirrored copy)
      SkinModel.ts          # builds BoxGeometry parts, applies UVs, layer toggles
      skinTexture.ts        # texture creation, file/URL loading, cache busting
    ui/
      ViewerContext.tsx     # creates the Viewer once, exposes its API via context
      Panel.tsx             # collapsible control panel
      ModelSection.tsx      # type, shading, background, grid
      LayerSection.tsx      # overlay toggles
      ViewSection.tsx       # projection + view preset buttons
      SkinSource.tsx        # drop zone, file picker, paste, URL + auto-reload
      StatusBar.tsx
      ShortcutsHelp.tsx
      useLocalStorage.ts
      styles.css
  tests/
    normalize.test.ts
    legacyToModern.test.ts
  public/skins/             # sample skins for dev/testing (classic, slim, legacy, asymmetric)
```

## 3. Skin format handling

### 3.1 Accepted images
- Modern: any square image that is a multiple of 64 (`64x64`, `128x128`, …).
- Legacy: `width == 2 × height` (`64x32`, `128x64`, …), converted as in 3.5.
- Anything else: reject with a readable message ("expected a square or 2:1 skin, got WxH").
- No alpha channel at all is accepted, but overlay slots are cleared (see 3.6).

### 3.2 Geometry (Minecraft units, 1 unit = 1/16 block, model is 32 units tall)

| Part      | Size (w×h×d)   | X range       | Y range | Pivot (joint)        |
|-----------|----------------|---------------|---------|----------------------|
| head      | 8 × 8 × 8      | −4 … 4        | 24 … 32 | (0, 24, 0), box +4y  |
| body      | 8 × 12 × 4     | −4 … 4        | 12 … 24 | (0, 12, 0), box +6y  |
| right arm | 4/3 × 12 × 4   | −8…−4 / −7…−4 | 12 … 24 | (−6 / −5.5, 24, 0)   |
| left arm  | 4/3 × 12 × 4   | 4…8 / 4…7     | 12 … 24 | (6 / 5.5, 24, 0)     |
| right leg | 4 × 12 × 4     | −4 … 0        | 0 … 12  | (−2, 12, 0)          |
| left leg  | 4 × 12 × 4     | 0 … 4         | 0 … 12  | (2, 12, 0)           |

Total: 32 units tall; 16 wide classic, 14 wide slim. Camera target defaults to (0, 16, 0).

- Scene front is **+Z**, up is **+Y**. The model's own right side is **−X** (so a skin's "right
  arm" appears on the viewer's left in the front view, as in Minecraft).
- Overlay geometry is inflated in size while its UVs use the *base* dimensions:
  hat box `9×9×9`, jacket `8.5×12.5×4.5`, sleeves/pants `4.5×12.5×4.5` (slim sleeve `3.5` wide),
  but UVs are always computed with `w/h/d` of the base part. This matches vanilla
  `CubeDeformation` (0.5 hat, 0.25 everything else) and avoids z-fighting without render-order
  tricks or polygon offset.
- Inner faces of arms/torso and the two legs are coplanar but face opposite directions, so
  backface culling makes them harmless — no gap or offset hacks needed.
- Each part is a `Group` positioned at its joint with the box offset inside, so poses/animations
  can be added later without restructuring.
- Switching classic ⇄ slim rebuilds only the two arm meshes (geometry + UVs, `dispose()` the old
  ones) and repositions the arm pivots; head, body, and legs are untouched.

### 3.3 UV mapping
For a box whose texture slot starts at `(u, v)` with width `w`, height `h`, depth `d`
(all in skin pixels, 64px space), the four side regions in layout order are:

```
r1 = (u,             v + d, d, h)   part's right side (character's right)
r2 = (u + d,         v + d, w, h)   front
r3 = (u + d + w,     v + d, d, h)   part's left side (character's left)
r4 = (u + d + w + d, v + d, w, h)   back
top    = (u + d,       v,     w, d)
bottom = (u + d + w,   v,     w, d)
```

Face assignment (`BoxGeometry` order `[+X, −X, +Y, −Y, +Z, −Z]`):

```
+X (character's left)  <- r3      −X (character's right) <- r1
+Y (top)               <- top     −Y (bottom)            <- bottom
+Z (front)             <- r2      −Z (back)              <- r4
```

Note `r1` is the character's right, which is the **−X** face, and `r3` is the character's left
(**+X**) — this is the order in which skin editors unfold the model, not the order of the box's
faces. Getting this backwards mirrors every asymmetric skin.

UV corners for a rect `(x, y, w, h)`, with the image origin top-left and three.js UV origin
bottom-left:

```
TL = (x,     1 − y/64)         TR = (x + w, 1 − y/64)
BL = (x,     1 − (y + h)/64)   BR = (x + w, 1 − (y + h)/64)
```

`BoxGeometry`'s default winding expects, per face: `[TL, TR, BL, BR]` for `+X, −X, +Y, +Z, −Z`
and `[BL, BR, TL, TR]` for `−Y` (the bottom face is rotated 180° relative to the others).
This is the winding used by skinview3d; deviating from it produces mirrored or upside-down
faces on individual sides.

Texture slot origins:

| Part         | Base (u,v) | Overlay (u,v) |
|--------------|-----------|----------------|
| head / hat   | 0,0       | 32,0           |
| body / jacket| 16,16     | 16,32          |
| right arm    | 40,16     | 40,32          |
| right leg    | 0,16      | 0,32           |
| left arm     | 32,48     | 48,48          |
| left leg     | 16,48     | 0,48           |

This formula covers slim arms automatically (w=3, d=4): side faces stay 4px wide, front/back
become 3px wide, and the slot still ends at u+14 = 54 < 56.

Implementation: build a `BoxGeometry(w, h, d)` and overwrite its `uv` attribute per face group.
Texture `flipY` stays at the default `true`, which is what the `1 − y/64` convention assumes.

> Verification step: load an asymmetric test skin (different left/right sleeve colors, a watch on
> one wrist) and confirm the sides are not swapped and each face is upright.

### 3.4 Model type detection ("auto")
1. `64x32` → classic, convert to modern (see 3.5).
2. `64x64` → slim if any of the four unused 2×4 / 2×12 areas in the arm slots contains a
   transparent pixel: `(50,16,2,4)`, `(54,20,2,12)`, `(42,48,2,4)`, `(46,52,2,12)`.
   Fallback for skins saved without alpha: slim if all four areas are entirely black, or all four
   entirely white. Otherwise classic. (This is skinview3d's heuristic; transparent pixels are not
   allowed in layer 1, which is why it works.)
3. Manual override in the UI always wins.

### 3.5 Legacy 64×32 conversion
Draw the 64×32 image into a 64×64 transparent canvas, then mirror the right limb texture into the
left limb slots **face by face**. The face order is not symmetric: the left limb's outer side is
region `r3`, while the right limb's outer side is `r1`, so left/right regions must swap:

| Source (right limb) | Destination (left limb) |
|---|---|
| top `(4,16,4,4)`    | `(20,48,4,4)`  |
| bottom `(8,16,4,4)` | `(24,48,4,4)`  |
| outer `(0,20,4,12)` | `(24,52,4,12)` |
| front `(4,20,4,12)` | `(20,52,4,12)` |
| inner `(8,20,4,12)` | `(16,52,4,12)` |
| back `(12,20,4,12)` | `(28,52,4,12)` |

Same pattern for the right arm slot `(40,16)` → left arm slot `(32,48)`: top `(44,16)`→`(36,48)`,
bottom `(48,16)`→`(40,48)`, outer `(40,20)`→`(40,52)`, front `(44,20)`→`(36,52)`,
inner `(48,20)`→`(32,52)`, back `(52,20)`→`(44,52)`.

Each copy is horizontally flipped (`ctx.scale(-1, 1)` + negative destination width, or
`ctx.translate(dx + w, dy); ctx.scale(-1, 1)`). All overlay regions stay transparent.
A naive whole-16×16-block mirror is wrong — it lands the front face in the left-side region.

### 3.6 Skins with an opaque background
Common failure mode: skins re-saved by an editor that drops alpha. Then every "unused" pixel in
the overlay slots is opaque black/white, and the model grows ugly black slabs around the hat,
jacket, sleeves, and pants.

Rule (same as skinview3d's `fixOpaqueSkin`): if the image has **no** transparent pixel anywhere,
clear the entire overlay slots before uploading:
hat `x 32…64, y 0…16`; jacket, right sleeve, right pant, left pant, left sleeve at their overlay
origins with the `top/bottom/r1..r4` rects from 3.3. Do this after legacy conversion, on the
normalized 64×64 canvas. Unit-test with a fully opaque fixture.

## 4. Materials, layers, transparency

Cutout only — this is exactly what Minecraft does, and it removes every transparency-sorting
problem.

- One `CanvasTexture` (from the normalized 64×64 canvas) shared by all parts.
  `magFilter = NearestFilter`, `minFilter = NearestFilter`, `generateMipmaps = false`,
  `colorSpace = SRGBColorSpace`; renderer `outputColorSpace = SRGBColorSpace`.
- **One shared material** for base and overlay meshes:
  `alphaTest = 0.1`, `transparent = false`, `depthWrite = true`, `side = FrontSide`.
  Pixels with alpha < 0.1 are cut away; everything else renders fully opaque. No blending, no
  sorting, no render-order hacks, no black boxes.
- Shading mode: `MeshBasicMaterial` ("flat", authentic Minecraft look) or `MeshLambertMaterial`
  ("shaded", better readability). Toggle rebuilds nothing — just swaps the material instance on
  all meshes.
- Toggles (each independent, plus a master "all overlays" switch):
  `hat`, `jacket`, `right sleeve`, `left sleeve`, `right pant`, `left pant`, `show base layer`.
  Implementation: `mesh.visible = flag`; no material rebuilds needed.
- Through a cut-out hat you see the head, not the inside of the hat (`FrontSide`).
  skinview3d uses `DoubleSide` for overlays; that is only needed when posing.
- No blended transparency mode, by decision. Semi-transparent pixels in a skin therefore render
  opaque above the cutout threshold — same as in-game.

## 5. Camera & navigation

### 5.1 Unified camera rig
Single state: `target: Vec3`, `azimuth`, `elevation`, `distance`.
- Perspective camera at `target + spherical(distance, azimuth, elevation)`, fov 45.
- Orthographic camera at the *same* position; `halfHeight = distance * tan(fov/2)`
  (times aspect for width), `zoom = 1`.
- Because the ortho frustum is derived from `distance`, toggling projection is seamless and both
  modes share zoom, pan, and orbit state. Wheel always changes `distance` (clamped to 15…1000;
  framing the model lands around 50–60).
- Elevation clamped to ±89.9° during drag (turntable orbit, no roll, no gimbal flip).
- Pan: move `target` along the camera's right/up vectors, scaled by distance so drag speed feels
  constant at any zoom.
- Zoom: multiplicative (`distance *= 1 ± 0.1`), clamped; smooth per-frame application with
  damping toward the target values (short, ~80 ms) so it feels responsive but not steppy.
- Resize via `ResizeObserver`, `setPixelRatio(min(devicePixelRatio, 2))`.

### 5.2 Blender shortcuts (exact mapping)

Mouse (default "Blender" mode):
| Input | Action |
|---|---|
| MMB drag | Orbit |
| Shift + MMB drag | Pan |
| Ctrl + MMB drag (vertical) | Zoom |
| Wheel | Zoom |
| Alt + LMB drag | Orbit (emulate 3-button mouse) |
| Shift + Alt + LMB | Pan |
| Ctrl + Alt + LMB | Zoom |

A "trackpad friendly" setting additionally enables plain LMB drag = orbit (off by default so the
default is strictly Blender-like; can be flipped).

Keyboard (use `event.code`, so NumLock state doesn't matter; ignore when focus is in an input):
| Key | Action |
|---|---|
| Numpad 1 / 3 / 7 | Front / Right / Top |
| Ctrl + Numpad 1 / 3 / 7 | Back / Left / Bottom |
| Numpad 9 | Opposite of current view |
| Numpad 5 | Toggle perspective ⇄ orthographic |
| Numpad 2 / 8 | Orbit down / up 15° |
| Numpad 4 / 6 | Orbit left / right 15° |
| Ctrl + Numpad 2 / 4 / 6 / 8 | Pan down / left / right / up |
| Numpad . or Home | Frame model (fit view) |
| `?` | Toggle shortcut help |

- Blender's numpad orbit step is a preference (`Preferences → Navigation → Orbit`, 15° default);
  expose it as a constant, defaulting to 15°.
- Numpad 0 (camera view) has no meaning here — leave it unbound rather than inventing a behaviour.
- View roll (Shift+Numpad) is intentionally omitted: a turntable viewer has no roll.

Also: on-screen view buttons (front/back/left/right/top/bottom/iso) and a projection toggle for
users without a numpad — same actions as the keys. Optional polish: a small axis gizmo in the
corner whose faces are clickable view presets (Blender's navigation gizmo).

View changes animate (~180 ms ease-in-out) by tweening azimuth/elevation (taking the shortest
angular path) and distance; dragging cancels the tween. "Front" puts the camera on +Z looking back
at the model (azimuth 0, elevation 0). Top/bottom presets set elevation to exactly ±90° and fix
azimuth explicitly, bypassing the drag clamp (otherwise the spherical formula is degenerate at the
pole).

### 5.3 Optional floor grid
Off by default, toggle in the panel.

- `GridHelper(64, 32)` at `y = -0.01` (just below the feet so it doesn't z-fight with the leg
  bottoms), low-contrast theme colours, `depthWrite = false`, no fog, no shadows.
- Purely a spatial reference; it must not affect framing (`frame()` fits the model, not the grid).

## 6. Loading skins

### 6.1 Sources
1. **Drag & drop** onto the viewport (full-window drop target with a visible highlight).
   Accept a single image file (png/jpg/webp); reject multiple files with a message.
2. **File picker** button.
3. **Clipboard paste** (Ctrl/Cmd+V) — reads `image/*` from `ClipboardEvent`.
4. **URL field** — load via `Image` with `crossOrigin = "anonymous"`, then draw into a canvas to
   normalize. CORS failures surface as a clear message explaining the server must allow
   cross-origin reads (no silent failure, no broken texture).
   Edge case: if the canvas ends up tainted (`getImageData` throws), skip slim detection and the
   opaque-slot fix, fall back to classic, and show a "limited CORS" warning instead of failing.
   Optional setting: a user-provided CORS proxy prefix for hosts that don't allow it.

### 6.2 Texture swap
Load into an offscreen canvas → normalize (legacy conversion → opaque-slot fix → slim detection)
→ build a new `CanvasTexture` → assign to all materials → dispose the previous texture. Never
mutate a live texture (avoids flicker/partial uploads). On any failure, keep the current skin and
show the error. Texture is uploaded from a canvas, so `texture.needsUpdate = true` on creation.

### 6.3 Auto-reload (URL only)
- Toggle + interval field (seconds, default 60, allowed 1–86400).
- On each tick: fetch with cache-busting (`?t=<timestamp>` appended, preserving existing query
  params; skipped for URLs that look signed), decode, and swap only on success. Show "last
  refreshed hh:mm:ss", "next in Ns", and the last error without spamming toasts.
- Pause while the tab is hidden (`visibilitychange`) and refresh immediately on return if overdue.
- Manual "Reload now" button; auto-reload state persists in `localStorage` per URL.
- Reload only if the fetched bytes differ from the previous fetch (cheap `ArrayBuffer` compare) —
  avoids pointless GPU re-uploads and texture churn for a static skin.

## 7. UI layout

Single page, canvas fills the window, floating React panel top-right (collapsible), small status bar
bottom-left. One `settings` state object in `App` (persisted to `localStorage`), passed down as
props — no state library.

- **Model**: type `Auto / Classic / Slim`, shading `Flat / Shaded`, background `colour /
  transparent`, **grid on/off** (default off).
- **Layers**: master overlay switch + per-layer switches; base layer switch.
- **View**: projection toggle, 7 view buttons, "Frame" button, shortcut help button.
- **Skin source**: drop zone / file button, URL input + Load, auto-reload toggle + interval,
  reload-now, status line.
- Persist settings in `localStorage` (model type, layer flags, shading, projection, grid, last URL)
  — but not the skin image itself.
- Viewer API exposed through `ViewerContext`: `loadFile`, `loadUrl`, `setModelType`, `setLayer`,
  `setShading`, `setProjection`, `setGrid`, `setBackground`, `frame`, `snapView`, `dispose`.
  React never touches three.js objects directly.
- Styling: dark neutral theme, compact, monospace-ish labels; the viewer is the hero.
- Empty state: sample skin loaded automatically so the app never shows a blank canvas.
- Drag & drop and paste are registered once in `App` (window-level), not per component, so they work
  anywhere on the page.

## 8. Implementation phases

0. **Scaffold** — `git init`, Vite + React + TS + three, canvas mounted by `ViewerContext`,
   resize loop, empty-state message.
1. **Model** — `layout.ts` + `SkinModel.ts` with the UV table and winding; render the default skin;
   verify all 6 faces of every part against vanilla (front/back/left/right/top/bottom) and both
   arm widths, including an asymmetric skin for left/right sanity.
2. **Layers & cutout** — overlay geometry with correct inflation, per-layer toggles,
   legacy conversion + slim detection + opaque-slot fix, with unit tests.
3. **Camera & controls** — `CameraRig` + `BlenderControls`, all mouse and numpad bindings,
   animated presets, frame-view, projection toggle.
4. **Loading** — drop zone, file picker, paste, URL loading with CORS handling, texture swap.
5. **Auto-reload** — interval loop, visibility pause, change detection, status display, persistence.
6. **UI & polish** — React panel, shortcut overlay, optional grid, empty/error states, mobile/touch
   (1 finger orbit, 2 finger pan/pinch), sample skins, optional view gizmo, build check.

## 9. Testing / acceptance criteria

- [ ] Classic and slim skins render correctly; slim arms are 3px wide with correct UVs.
- [ ] Asymmetric skin: left/right sides are not swapped, every face is upright, no mirrored faces.
- [ ] Legacy 64×32 skins render identically to their modern conversion; left limbs mirrored.
- [ ] HD skin (128×128, 256×256) renders identically to its 64×64 downscale.
- [ ] Fully opaque skin (alpha stripped) shows no black/white slabs around hat, jacket, sleeves,
      pants; overlay slots are cleared.
- [ ] Every overlay layer toggles independently; hat inflation is visibly larger than the head.
- [ ] Cutout only: transparent overlay pixels are cut away, semi-transparent pixels render opaque,
      no blending/sorting artifacts, no black boxes.
- [ ] Numpad 1/3/7 and Ctrl variants, Numpad 5, 9, 2/4/6/8, Ctrl+Numpad pan, `.`/Home all work
      with NumLock on/off.
- [ ] MMB orbit, Shift+MMB pan, Ctrl+MMB zoom, wheel zoom match Blender feel; LMB-orbit setting
      works when enabled and never interferes with UI clicks.
- [ ] Switching perspective ⇄ ortho does not change apparent model size or framing.
- [ ] Grid toggles on/off and does not affect framing; off by default.
- [ ] Drag & drop, paste, file picker, and URL all load; bad files/dimensions show clear errors;
      a CORS-blocked URL shows a useful message and keeps the current skin.
- [ ] Auto-reload swaps the texture at the interval, survives a 404 (keeps old skin), skips
      unchanged bytes, and pauses when the tab is hidden.
- [ ] Unit tests: dimension validation, slim detection, legacy mirrored conversion, opaque fix.
- [ ] `npm run build` produces a static bundle that works from a plain file server.

## 10. Decisions

1. **Mouse**: Blender-style by default (MMB orbit, Shift+MMB pan, Ctrl+MMB zoom, wheel zoom), with
   an optional "LMB drag orbits" setting for trackpads — **off by default**.
2. **Transparency**: Minecraft cutout only. No blended mode.
3. **Grid**: optional floor grid, **off by default**.
4. **UI**: React (Vite + React + TS), three.js driven imperatively from a single viewer instance.
