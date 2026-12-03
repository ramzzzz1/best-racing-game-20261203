# Golden Hour GP — Sunset Ring

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/ramzzzz1/best-racing-game-20261203/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/ramzzzz1/best-racing-game-20261203/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

A complete three.js racing game that plays offline in a desktop browser from its
own files. Five cars, three laps around a golden-hour circuit, drift chains that
charge a mini-turbo, and four AI rivals that rubber-band to keep the field close.

## How to play

Serve `game/` with any static server and open `game/index.html` in desktop
Chrome, or run `node serve.ts` from the kit and open http://localhost:8080.

- **W / ↑** — throttle, **S / ↓** — brake, **A D / ← →** — steer
- **Space** — handbrake drift (hold with steering to slide and charge the turbo)
- **P / Esc** — pause, **R** — restart, click or **Enter** — start

Race 3 laps of the Sunset Ring. Cross the checkered finish gantry after the
third lap to see the results. Drift through corners to fill the drift meter:
blue → orange → pink; release a pink drift for the biggest mini-turbo boost.
Going off the asphalt slows you down; hitting the guardrail costs speed.

## Features

- A closed Catmull-Rom circuit with a start straight, a hairpin, S-bends and a
  sweeping final corner; the road, curbs, guardrails, trees, grandstands and
  the finish gantry are all generated at run time — zero external assets.
- Golden-hour look: gradient sky-dome shader with a low sun, warm fog, glossy
  metallic paint reflecting a procedural environment map, brake-light glow.
- Feel: chase camera with speed FOV kick and shake, tyre smoke, permanent skid
  marks on the asphalt, drift stages (blue → orange → pink) with mini-turbo.
- Race depth: 4 AI rivals on pace bands with explicit rubber-banding,
  checkpoints and lap counting, lap times + best lap, live race position,
  glassmorphism HUD with a minimap, countdown start, pause and restart.
- Sound: WebAudio-synthesised engine hum, tyre hiss, countdown beeps and a
  finish fanfare — no audio files.

## Structure

- `game/index.html` — page, HUD shell and the import map for three.js
- `game/src/config.js` — every tuning number, colour and driver in one place
- `game/src/track.js` — the circuit, road, scenery, sky and environment map
- `game/src/car.js` — the race car model (boxes, wheels, spoiler, lights)
- `game/src/physics.js` — arcade driving, drift, laps, off-track, guardrail
- `game/src/opponents.js` — AI rivals and the autopilot used for screenshots
- `game/src/render.js` — three.js scene, chase camera, smoke, skid marks, minimap
- `game/src/hud.js` — DOM HUD: lap, position, speed, drift meter, panels
- `game/src/input.js` — keyboard and pointer input
- `game/src/audio.js` — synthesised sound, no audio files
- `game/src/shots.js` — staged screenshot scenes (real physics, autopilot)
- `game/src/main.js` — boot, the fixed-step loop and the screens
- `game/vendor/three.module.min.js` — vendored three.js r170 (MIT), not our source
- `main.ts` — the hand-in program; `vendor/makefun-game.ts` — the kit library

## Screenshots

Taken with headless Chromium from the game's own code (`?shot=...&seed=1`):

- `1-play.jpg` — mid-race, chasing the pack through the S-bends (cover)
- `2-drift.jpg` — a handbrake drift through a corner, smoke and skid marks
- `3-start.jpg` — the grid under the finish gantry at golden hour
- `4-finish.jpg` — the results after crossing the line
