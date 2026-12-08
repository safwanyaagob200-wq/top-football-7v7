[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/safwanyaagob200-wq/top-football-7v7/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/safwanyaagob200-wq/top-football-7v7/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

# Top Football 7v7

A fast, original arcade football game for the desktop browser, built for the
[make.fun best soccer game bounty](https://make.fun/bounty/best-soccer-game-20261207-1600).
Seven-a-side matches between two invented clubs — the gold-and-black
**Sahara Strikers** and the teal-and-white **Teal Waves** — under a television
broadcast camera, with a radar minimap, a TV score bug, goal celebrations and
a match that always plays to full time.

## Play

Serve the `game/` folder with any static file server and open `index.html`:

```
node serve.ts        # then open http://localhost:8077
```

Or run the hand-in program, which copies the game and its screenshots to an
output directory and writes the dossier:

```
MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Controls

- **WASD** — move the highlighted player
- **Mouse** — aim passes and shots
- **Left click** — pass (aim into space ahead of a team-mate for a through ball) ·
  while defending, a sliding tackle
- **Right click (hold & release)** — charge and shoot
- **Shift** — sprint · **Space** — switch player · **Esc** — pause · **M** — mute

## Features

- Full 7v7 matches of 3, 5 or 7 minutes with kick-offs, throw-ins, corners,
  goal kicks, goal celebrations and a full-time results screen
- Broadcast presentation: TV score bug, match clock, possession bar, radar
  minimap, player name lower-third, goal replays
- Living AI: pressing defenders, team-mates who search for space, simple
  passing combinations and a goalkeeper who reads shots
- Day, floodlit night and rain settings; synthesized whistle, kicks and crowd

## Layout

- `main.ts` — the hand-in program (copies `game/` + `screenshots/`, writes `dossier.json` via `vendor/makefun-game.ts`)
- `game/` — the playable game: `index.html`, `styles.css` and ES modules under `src/`
  (config, input, audio, pitch, ball, players, ai, match, hud, render, scenes, main)
- `screenshots/` — real renders of the game, taken in a browser
- `serve.ts` — a tiny static server for local play

MIT licensed.
