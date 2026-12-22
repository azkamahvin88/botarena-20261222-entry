# Study notes — BotArena (22 Dec 2026)

## Evidence gathered before building
- `GET /api/competitions/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/requirements`:
  entry_fee = null (free), prize $28 winner-takes-all, closes 2026-12-28T00:00:00Z,
  deliverables repo_url + commit_sha + bundle + LICENSE (MIT) + main.ts; quota 5/day.
- Competition page API: blind rounds (3), ~350 submissions already, source withheld,
  leaderboard metrics withheld — no ranked entries to clone or study. Blind brief study instead.
- Judge criteria published in full (resolution.criteria): rules fidelity 30, replay/determinism 20,
  leaderboard/version comparison 20, developer usability 10, craft/clarity 20.
  Judge sees cover screenshot large (768x480), other three small (253x158), plus ~800-byte
  source outline of game/. Seed + log hash must be ~48px in a 1280px replay screenshot.
- Gate: game/ static, no network refs, 3-4 screenshots <=256KiB, long side <=1280, short >=480,
  dossier.json byte-identical via vendored buildDossier, main.ts Node 22 stdlib only, runs twice identical.

## Brainstormed approaches
1. Minimal table-only duel viewer — fast, but loses craft (20) and cover impact.
2. Canvas game-style arena with animated trucks — pretty, but bids/capacity/scores hard to read
   at 253x158; rules fidelity (30) suffers.
3. Broadcast-style "auction desk": huge bot cards, capacity bars, sealed bids revealed per order,
   winner reason sentence, 30-order strip, seed+hash banner. Every number the judge checks is
   visible at thumbnail size. CHOSEN.
4. Spreadsheet/log-first tool — strong for devs, weak cover, looks like a mock-up risk.
5. Tournament bracket focus — leaderboard strong, live duel weak; brief weights duel+replay 50.

## Decisions to beat a generic entry
- Six deterministic bots (brief asks four): Sprint, Marge, Taktik, Zufall-fix, Kapitaen, Spiegel,
  each with a one-line strategy shown in the UI; Taktik ships as v1/v2 for version comparison.
- Seat A wins ties, stated on screen; both legs (seats swapped) shown as Leg 1 / Leg 2 with
  capacity reset to 24 — the two rules clarifications most entries will fumble.
- Every order carries a plain-language "why" (lowest valid bid / tie to seat A / invalid / pass /
  no valid bid), visible in Arena and Replay.
- Replay hash is a real hash of the canonical duel log; export/import JSON re-verifies the hash.
- Developer screen: bot interface code, JSON export/import, and a no-eval custom-bot form
  (margin parameters) so a new bot joins every select immediately.
- File/function names describe the bot interface and log export/import for the source outline.
- Screenshots: 1-arena (cover), 2-replay (seed+hash ~48px), 3-leaderboard (+developer strip),
  4-compare. Real Chrome captures of the running app via ?screen= deep links.
