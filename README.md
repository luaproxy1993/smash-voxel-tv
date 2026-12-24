# Smash Voxel TV

Voxel twin-stick arena shooter inspired by SEGA Genesis *Smash T.V.* — a big multi-room map, many enemies, a voxel TV-headed boss, five weapons and high-speed dashing with afterimages.

## ▶ Play online

**https://luaproxy1993.github.io/smash-voxel-tv/**

Works on desktop and mobile browsers (portrait phone layout included). You can also download `index.html` and open it directly — it is a single self-contained file.

## Controls

### Mobile (portrait, dual-stick touch)
- **Left half of the screen (lower)** — floating cyan joystick: move
- **Right half of the screen (lower)** — floating magenta joystick: aim; push past the dead zone to auto-fire
- **DASH** button — dash (invincible dash with afterimages)
- **Weapon bar** (5 slots at the bottom) — tap to switch weapons
- 🔊 / 🔇 music toggle and ⛶ fullscreen button near the top-right minimap

### Desktop (keyboard + mouse)
- **WASD** — move
- **Mouse** — 360° aim, **left click** to shoot
- **Space / Shift** — dash
- **1–5**, **mouse wheel**, **Q / E** or **right click** — switch weapons
- **M** — mute

### Gamepad (twin-stick)
- **Left stick** — move
- **Right stick** — aim and auto-fire
- **LT / A** — dash
- **LB / RB** — switch weapons

## Local development

```bash
cd game && npm install && npm run build
```

The build outputs a single-file HTML (`game/dist/index.html`, via Vite + vite-plugin-singlefile). `npm run dev` starts a local dev server.

## Tech

Three.js + Vite, procedural voxel meshes, Web Audio synthesized sound effects and multi-track Sega-style FM chiptune music.
