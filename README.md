[![competition](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/yudhisutawan/best-soccer-game-20261207-1600/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/yudhisutawan/best-soccer-game-20261207-1600/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)

# Neon Strikers — Pocket League Soccer

A complete, original 5-a-side soccer game that plays offline in a desktop
browser from its own files. No network requests, no libraries, no build step:
open `game/index.html` and play. Floodlit neon night: a dark pitch, glowing
lines, and a crowd that bounces when the net ripples.

## How it plays

- **Pick your club** from four invented Pocket League sides, then kick off.
- **WASD / arrows** to move, **Shift** to sprint (stamina is real — it drains
  and recovers), **Space** or **click** to pass (the pass leads your teammate's
  run), **hold K** to charge a shot — release to strike, and a hard shot rises
  off the grass (watch the power meter), **X** to tackle,
  **Tab** to switch player, **P** to pause, **M** to mute.
- **A real match:** two 45-minute halves on the scoreboard clock, kick-offs,
  throw-ins, corners, goal kicks, half-time and full time with match stats
  (shots, passes, tackles, possession).
- **Team play, not ball-chasing:** teammates hold a 5-a-side shape, make runs
  into the box, and press as a unit; the keeper tracks the ball and dives at
  shots. Passes can be cut out, hard shots can be parried — goals have to be
  earned.
- **Feel:** a crowd that bounces when the net ripples, confetti and screen
  shake on goals, synthesized whistle/kick/cheer sounds (Web Audio, no files).

## Run it

```sh
node serve.ts            # serves game/ at http://localhost:8080
```

or open `game/index.html` directly from disk.

## Hand in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` (Node 22, standard library only) copies `game/` and `screenshots/`
to the output directory and writes `dossier.json` with `buildDossier` from
`vendor/makefun-game.ts`.

## Layout

- `game/index.html` — the page; `game/src/` holds the game, one file per job:
  `config.js` (tunables, clubs, themes), `match.js` (match state machine),
  `physics.js` (ball and bodies), `ai.js` (carrier, defending, keeper),
  `tactics.js` (formations, passing lanes), `render.js` (pitch, players, HUD,
  screens), `input.js` (keyboard + mouse), `audio.js` (synthesized sounds),
  `main.js` (boot and frame loop).
- `screenshots/` — four real renders of the game's own code.
- `vendor/makefun-game.ts` — the kit's library, copied unchanged.

## License

MIT — see `LICENSE`.
