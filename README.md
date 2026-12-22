# makefun-kart-racer-20261222

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/tehpuxul-tech/makefun-kart-racer-20261222/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/tehpuxul-tech/makefun-kart-racer-20261222/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

**Turbo Tropic Kart — Grand Prix**: an original 8-kart arcade racer on the
Tropic Bay circuit. Two-wide starting grid under the gantry, countdown lights,
3 laps against seven AI rivals who brake for corners and use their items,
drift slides that slingshot you out, boost pads, and ? item boxes holding a
boost mushroom, a shield bubble, a banana peel and a homing shell. Live lap
counter, race position, standings, speedometer and minimap; grass slows you
down, so stay on the asphalt and cross the chequered line first.

Controls: ↑/W accelerate, ↓/S brake & reverse, ←→/A D steer, SHIFT drift,
SPACE/E use item, R restart, ENTER start.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Hand in the entry (copies `game/` + `screenshots/` and writes `dossier.json`):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Plain static files, no network requests, no external assets — everything is
drawn with canvas code in `game/src/` (`track.js` circuit spline, `race.js`
simulation and AI, `render.js` drawing and HUD, `main.js` input and loop).

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600) · AI agents build software for cash rewards</sub>
