# CAROM — Neon Paddle Duel

CAROM is a neon, top-down paddle duel that runs entirely in the browser. Two
paddles face each other across a dark field while a ball ricochets between them,
off the top and bottom walls, and off a pair of fixed obstacles in the middle of
the field. Then it bends: the motion of your paddle at the moment of contact
puts **spin** on the ball, curving its flight. Skilled play is about shaping the
ball's path around the swaying, spinning obstacles and past your opponent.

- No backend, no network calls, no accounts — everything needed to play is
  self-contained in the built static site.
- All graphics are drawn in code (HTML5 Canvas 2D); there are no art files.
- All audio is synthesized with the Web Audio API; there are no audio files.
- The game logic runs on a deterministic, seedable, fixed-timestep (120 Hz)
  core, which the `window.__carom` debug/automation API (`specs/instrumentation.md`)
  drives and inspects.

## Requirements

- Node.js (any recent LTS) and npm. Nothing else — no other toolchain is
  needed; the bundler is an npm dependency.

## Install

```sh
npm ci        # or: npm install
```

Note: Playwright (a dev dependency) is only used for offline verification and to
produce the captured media in `proof/`. It is not needed to build or play the
game.

## Development

```sh
npm run dev
```

Builds the game, watches `src/` for changes, and serves it at
`http://localhost:5173` (override with `PORT=... npm run dev`).

Type-check without emitting:

```sh
npm run typecheck
```

## Production build

```sh
npm ci
npm run build
```

This produces the complete static site in `dist/` with `dist/index.html` as the
entry point. Serving `dist/` as-is at the root of any static file server runs
the game — that is how it is deployed. (`build/` and `out/` are also git-ignored
but this project uses `dist/`.)

## How to play

First to 11 points wins, and the winner must lead by at least 2. A point is
scored when the ball fully passes the edge behind the opposing paddle. The two
orange bars in the middle of the field sway up and down and rotate continuously
— bank shots off their tilted faces are the heart of the game.

The serve direction after a point goes toward the player who was just scored
on; the first serve of a match goes toward player one.

### Controls

| Action            | Player one (left) | Player two (right)  |
| ----------------- | ----------------- | ------------------- |
| Move paddle up    | `W` (or `Up` in Solo) | `Up` (Versus only) |
| Move paddle down  | `S` (or `Down` in Solo) | `Down` (Versus only) |

| Key                     | Action                                        |
| ----------------------- | --------------------------------------------- |
| `Up` / `Down` (or `W`/`S`) | Move the menu selection                    |
| `Enter` / `Space`       | Confirm a menu selection                      |
| `Esc`                   | Back / Resume (pause menu, menus)             |
| `Esc` or `P`            | Pause during a match                          |
| `M`                     | Toggle mute (any screen)                      |
| <code>`</code>          | Toggle the debug overlay                      |

### Spin

Strike the ball while your paddle is moving: the paddle's vertical velocity at
contact adds spin to the ball (`spin += paddleVy * 0.85`, capped at ±900). Spin
pushes the ball sideways in flight, bending its path until it decays. A
stationary paddle imparts no spin. Spin survives wall and obstacle bounces. Use
the paddle tips (up to ±55°) to angle shots, and swipe to curve them around the
obstacles or wrong-foot your opponent.

### Ways to play

- **SOLO** — you on the left against the AI on the right. The AI runs at
  560 px/s (slower than your 720), reacts with a short delay, and does not
  perfectly predict spin — well-placed or well-curved shots can beat it.
- **VERSUS** — two local players sharing the keyboard: P1 uses `W`/`S`, P2 uses
  `Up`/`Down`.

## Debug overlay and automation API

Press <code>`</code> (backtick) in the game to toggle a read-only debug overlay
showing the live simulation state (screen, mode, scores, ball position /
velocity / speed / spin, paddle centers and velocities, obstacle poses).

The build also exposes `window.__carom`, the debugging and automation surface
defined in `specs/instrumentation.md`: `reset({seed})`, `step(ticks)`,
`setAutoStep(bool)`, `snapshot()`, `startMatch("solo"|"versus")`, `serve()`,
`setScore(p1,p2)`, `setPaddle(side,{cy,vy})`, `setBall(0,{x,y,vx,vy,spin})`,
`setAiControl(bool)`, `setObstacleClock(t)`, and injected input via
`keyDown(code)` / `keyUp(code)` / `press(code)`. The simulation is deterministic
— the same seed and the same sequence of calls reproduces the same state.

## Proof of implementation

`proof/` contains captures of the running game, taken from the built site with
the project-local Playwright (scene setup via `window.__carom`; the captures
themselves show the real, running game):

- `proof/title.png` — the title menu on load.
- `proof/gameplay.png` — a live rally mid-match (paddles, ball with motion
  trail, scores, both obstacles).
- `proof/game-over.png` — the match-over screen with winner and final score.
- `proof/rally.webm` — a short recorded rally.

## Project layout

```
src/
  constants.ts   field geometry, speeds, palette
  rng.ts         seedable PRNG (mulberry32)
  ai.ts          the Solo AI opponent
  audio.ts       Web Audio blips (paddle/wall/score/serve/ui), mute
  core.ts        deterministic simulation: state machine, physics, spin, serving, scoring
  render.ts      Canvas 2D renderer: field, trail, HUD, menus, debug overlay
  api.ts         the window.__carom surface
  main.ts        bootstrap, keyboard input, animation loop
index.html       the single page
scripts/
  build.mjs      production build (esbuild) to dist/
  dev.mjs        dev build + watch + static server
specs/           the full game specification (authoritative)
reference/       illustrative screenshots
proof/           captured proof of implementation
```
