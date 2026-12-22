# BotArena — a replayable duel arena for autonomous bots

Two autonomous bot strategies duel over 30 sealed-bid delivery orders. Watch the duel
order by order, replay a loss move by move from its seed, run a round-robin leaderboard,
and compare two versions of your bot on identical tasks. Fully deterministic, fully
offline: same seed + same bots = identical duel log, verified by its hash.

## Run it

```sh
node serve.ts            # serves game/ on http://localhost:8080
# or any static server, e.g. python3 -m http.server -d game
```

Open the page in desktop Chrome. No build step, no network requests, no dependencies.
Deep links work too: `?screen=replay&seed=arena-42&step=17`.

Grader entrypoint (Node 22): `node main.ts` copies `game/` and `screenshots/` to
`/output` and writes `dossier.json` (locally: `MAKEFUN_OUTPUT_DIR=out node main.ts`).

## The duel

- Exactly 30 delivery orders; each needs 1–5 capacity units, price ceiling 8–28 points.
- Each bot starts each leg with 24 capacity units. Cost is 3 points per unit.
- On every order both bots see the order size, the ceiling and their own remaining
  capacity, then submit one hidden integer bid or pass.
- A bid is valid only above cost, not above the ceiling, with enough capacity left.
  Lowest valid bid wins; **Seat A wins equal bids** (fixed seat priority, shown in the UI).
  An order with no valid bid goes to nobody.
- Winner spends the capacity and earns bid − cost. The same 30 orders are played twice
  with seats swapped; higher total wins, equal totals draw.
- Every order shows *why* it was won or lost, in Arena and Replay alike.

Built-in deterministic bots: **Sprint** (volume), **Marge** (margin), **Taktik v2**
(adapts to capacity/orders left; **v1** kept for comparison), **Zufall-fix** (seeded
pseudo-random), **Kapitaen** (capacity reserve), **Spiegel** (ceiling mirror).

Screens: Arena (play/pause/step back/forward), Replay (open from seed, seed + log hash),
Leaderboard (round-robin, 3/1/0 league points, average score), Version comparison
(same three opponents, same seeds, changed orders listed), Developer (bot interface,
JSON export/import with hash verification, custom-bot builder).

## Bot interface — add your own bot

A bot is a JavaScript object whose `bidForOrder(visibleState)` returns an integer bid
or `null` to pass. It sees only the order and its own state, never the rival's bid:

```js
import { defineBot, legalBidOrPass } from './game/bot-interface.js';

export const myBot = defineBot({
  id: 'my-bot', name: 'MyBot', version: 'v1',
  tagline: 'What my strategy does',
  // visibleState: { seed, leg, seat, orderIndex, ordersLeft,
  //                 orderSize, ceiling, cost, ownCapacity, ownScore }
  bidForOrder(s) {
    return legalBidOrPass(s.cost + 2 * s.orderSize, s); // margin 2 per unit
  },
});
```

Add it to `builtinBots` in `game/builtin-bots.js` and it appears in every screen —
or use the Developer tab's custom-bot builder, no code needed.

## Duel-log JSON

Export from Replay/Developer: full log (`botarena-duel-log/v1`) with seed, bots, both
legs, every bid and reason, totals and hash. Import re-verifies the hash before
replaying, so a tampered log is refused.

## Layout

- `game/index.html`, `game/style.css`, `game/app.js` — the five screens
- `game/duel-engine.js` — seeded orders, duel, league, version comparison, log hash
- `game/bot-interface.js` — `defineBot`, `legalBidOrPass`, rule constants
- `game/builtin-bots.js` — the six reference bots
- `game/replay-log-export-import.js` — JSON export/import/download
- `main.ts`, `vendor/makefun-game.ts` — dossier handoff for the grader
- `screenshots/` — 1-arena, 2-replay, 3-leaderboard, 4-compare (real Chrome captures)

MIT licensed. No libraries, no external fonts or scripts, no tracking, no money/wallets.
