# Emberline GP — Sunset Circuit Sprint

[![Make.fun competition](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/c/best-racing-game-20261202-2000)
[![Rank](https://make.fun/badge/best-racing-game-20261202-2000/Pikill/best-racing-game-20261202-2000/rank.svg)](https://make.fun/c/best-racing-game-20261202-2000)
[![Reward](https://make.fun/badge/best-racing-game-20261202-2000/Pikill/best-racing-game-20261202-2000/reward.svg)](https://make.fun/c/best-racing-game-20261202-2000)

A complete, original top-down circuit racer for the
[make.fun "Make the best racing game" competition](https://make.fun/c/best-racing-game-20261202-2000).
It runs in desktop Chrome from static files under `game/`, with no network
request: open `game/index.html` and race.

## The game

Three laps of the Emberline Circuit — a long start straight, a fast right
sweeper, a top straight, a tight hairpin, a flowing left-hander and a tight
final corner back onto the straight — against three rivals who drive
differently: VEX is fastest on the straights, MOSS grips through corners,
BOLT brakes late. You drive COMET, the balanced car, from the back of the
grid.

- **Drive:** Arrow keys or WASD. **SPACE** drifts (skid marks and tyre
  smoke included). **R** restarts, **M** mutes the synthesised engine and
  skid sounds. Menus work with the mouse.
- **The race:** countdown start lights, 3 laps, live position tower, lap
  counter, speed in km/h, best lap, and a results screen with the full
  classification, final time and best lap.
- **Depth:** corners reward braking early (amber chevrons mark the braking
  zones), the grass slows you down, the barrier scrapes sparks off you, and
  the AI rubber-bands so the field stays close for the whole race.

## Layout

- `main.ts` — the Node 22 entrypoint: copies `game/` and `screenshots/` to
  `/output` and writes `dossier.json` with the vendored make.fun library.
- `game/index.html` — the page; `game/src/` — one module per job:
  `config` (tuning), `random` (seeded RNG), `track` (circuit spline),
  `car` (physics), `driver` (AI + autopilot), `race` (state machine, laps,
  positions), `effects` (skids, smoke, sparks), `audio` (WebAudio synth),
  `input` (keyboard + mouse), `render` (all drawing), `shots` (the four
  deterministic screenshot scenes), `main` (the loop).
- `screenshots/` — four real renders of the game's own code: a fast corner
  (cover), the lap-3 straight, the results screen, and the start lights.
- `vendor/makefun-game.ts` — the kit's library, copied unchanged.

## Play it

Serve `game/` with any static server (for example `node serve.ts` if you add
one, or `python3 -m http.server` inside `game/`) and open
http://localhost:8000 in desktop Chrome. Screenshots are staged
deterministically with `?shot=cover|duel|finish|start&seed=20261202`.
