# skin-maker

A browser-based 3D Minecraft skin viewer and editor built with Vite, React, TypeScript, and three.js.

## Features

- Render classic (Steve) and slim (Alex) skins, including HD skins.
- Base + overlay layers with per-layer toggles and Minecraft-style cutout transparency.
- Blender-style camera navigation (orbit, pan, zoom, view presets, numpad shortcuts).
- Load skins by drag & drop, file picker, clipboard paste, or URL, with optional auto-reload.
- Automatic model detection (classic/slim), legacy 64×32 conversion, opaque-skin fix.
- Selectable poses/animations: idle, sneak, swim, run, punch (hold Shift to sneak).
- Armor display with per-slot type selection, whole-set apply, and leather color tinting.
- Sample skins (Steve, Alex) and load by Minecraft player name.

## Getting started

```bash
npm install
npm run dev
```

Open the printed local URL. Build a static bundle with:

```bash
npm run build
npm run preview
```

Run tests:

```bash
npm test
```

## Controls

- Mouse: left-drag orbit, right-drag pan, wheel zoom.
- Numpad 1/3/7 (+Ctrl for opposite): view presets; 5 toggles projection; 2/4/6/8 orbit; Ctrl+2/4/6/8 pan; `.`/Home frames the model.
- Hold Shift: sneak pose.

## License

MIT
```