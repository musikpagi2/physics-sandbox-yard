# 🏗️ Wreck Yard — Physics Sandbox

[![Wreck Yard](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![Rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/musikpagi2/physics-sandbox-yard/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![Reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/musikpagi2/physics-sandbox-yard/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)

**Wreck Yard** is a complete 2D physics sandbox that runs offline in a desktop
browser from static files — no libraries, no network requests. Build timber
structures with your mouse, then break them with a wrecking ball, a powder
keg, or gravity itself. Every beam groans and glows red before it snaps.

## How to play

- **Build** — pick a tool from the toolbar (keys 1–9) and drag on the yard:
  beams, stiff planks, steel balls, rolling wheels, ropes, motor carts,
  powder kegs, and a wrecking ball on a crane.
- **Place precisely** — a dashed ghost preview follows your drag, with the
  length in pixels, so beams land exactly where you mean them to.
- **Drive** — press **Send Cart** (or ← →) to roll a motor cart across your
  bridge. If it falls in the gap, build stronger.
- **Break** — swing the wrecker, light a keg (2.2 s fuse), or crank the wind
  and watch the stress meter. Snapped beams score points.
- **Challenges** — Bridge the Gap, Tallest Tower, Demolition Day, or Free
  Play. Crossing the gap intact scores +150 (+50 bonus if nothing breaks);
  holding a 100+ px tower scores every 3 seconds; every snapped beam +10.
- **Controls** — Space pauses, C clears, 1–9 pick tools, gravity and wind
  sliders bend the world. Sound is synthesized in code (WebAudio) — no
  audio files.

## Under the hood

A hand-written verlet point-mass engine (`game/src/physics.js`): points,
distance constraints with break strain, circle/segment collisions, blast
impulses. Parts are assembled in `parts.js`, drawn with material textures
and live stress coloring in `renderer.js`, scored in `challenges.js`, and
driven by the toolbar in `toolbar.js`. Deterministic showcase scenes live in
`scenes.js` — open `?shot=collapse`, `?shot=cart`, `?shot=bridge` or
`?shot=tower` (with `&seed=`) to reproduce them.

## Run it

```sh
node serve.ts        # serves game/ on http://localhost:8080
```

## Hand in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Entry for the [best physics sandbox game bounty](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300).
License: MIT.
