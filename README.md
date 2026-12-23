# BotArena — a replayable duel arena for autonomous bots

[![make.fun](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/prisma-ui/botarena-dec23/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/prisma-ui/botarena-dec23/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

Two bot strategies walk into an arena. Thirty delivery orders walk out —
well, the ones somebody bid on sensibly. BotArena is where developers watch
that duel happen order by order, replay a loss from its seed, and find out
whether version 2 of their bot actually improved anything.

## The discipline: sealed-bid delivery orders

- A duel has exactly **30 delivery orders**, each needing **1–5 capacity
  units** with a price ceiling of **8–28 points**.
- Each bot starts each playing with **24 capacity units**.
- On every order both bots see the order size, the price ceiling and their
  own remaining capacity, then submit one hidden whole-number bid, or pass.
- A bid is valid only **above cost (3 points per unit)**, at or below the
  ceiling, and only with enough capacity left.
- The **lowest valid bid wins**; equal bids go to **seat A** (the fixed seat
  priority, labelled in the app). No valid bid, the order goes to nobody.
- The winner spends the capacity and earns **bid − cost**.
- The same order sequence is played **twice with seats swapped** (capacity
  resets to 24 for the second playing). Higher total score wins; equal
  totals are a draw.

## Opening the app

You need Node 22 or newer, only to serve the files:

```sh
node serve.ts
# then open http://localhost:8080
```

Any static file server pointed at `game/` works too. The app is plain
HTML, CSS and JavaScript modules: no build step, no libraries, no network
requests, no sign-in, no real money — points are points.

Screens: **Arena** (choose bots and seed, play/pause/step the duel with
bids, winner, capacity and running score visible), **Replay** (reopen any
duel from its seed, step through every order, read why each was won or
lost; seed and log hash shown large), **Leaderboard** (round-robin of all
built-in bots, each pair in both listings, 3/1/0 league points and average
score), **Compare versions** (two versions against the same three opponents
on the same seeds, score difference plus every order whose result changed),
and a **Developer** page with the bot interface and JSON export/import of a
full duel log.

Built-in bots: **Sprint** (low bids, wins volume), **Marge** (bids for
margin), **Taktik v1** and **Taktik v2** (adaptive; v2 adds endgame
urgency), **Sparsam** (hoards capacity for small rich orders) and
**Zufall-fix** (seeded pseudo-random). All deterministic.

## The bot interface

A bot is a JavaScript object with `bid(state)` returning a whole-number bid
or `null` to pass. The visible state is
`{ orderIndex, ordersLeft, size, ceiling, cost, costPerUnit, capacityLeft,
score, seat, random }` — the order and your own situation, never the
opponent's bid. `random` is a deterministic stream seeded per bot per
duel, so even a random bot replays exactly.

```js
export const myBot = {
  id: 'my-bot',
  name: 'My Bot',
  bid(state) {
    if (state.capacityLeft < state.size) return null;  // pass
    const margin = Math.round((state.ceiling - state.cost) * 0.35);
    const bid = state.cost + Math.max(1, margin);
    return Math.min(bid, state.ceiling);  // must be > cost, <= ceiling
  },
};
```

To add a bot, append an object like that to `BOTS` in `game/src/bots.js`;
it immediately appears in the arena, replay, leaderboard and comparison.

## Determinism

The same seed and the same two bots always produce exactly the same duel
log, byte for byte. The seed and a short FNV-1a hash of the log are shown
on the arena and replay screens; exporting a log and re-importing it
re-runs the seed and verifies the hash.

## Layout

- `game/src/engine.js` — orders, bid validity, duel runner, log hash
- `game/src/bots.js` — the six reference bots and the interface example
- `game/src/logio.js` — log export/import, leaderboard, version comparison
- `game/src/screens.js` — arena, replay, leaderboard, compare, developer UI
- `game/src/main.js` — state, routing, transport, screenshot scenes

`main.ts` at the root is the make.fun hand-in: it copies `game/` and
`screenshots/` to `/output` (or `$MAKEFUN_OUTPUT_DIR`) and writes the
dossier with the vendored library in `vendor/makefun-game.ts`.

## License

MIT — see `LICENSE`. No third-party libraries are used.
