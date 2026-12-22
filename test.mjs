// BotArena self-test: node test.mjs — rules, determinism, league, compare, log import.
import assert from 'node:assert';
import { runDuel, runRoundRobinLeague, compareBotVersions, ordersForSeed } from './game/duel-engine.js';
import { builtinBots, botById } from './game/builtin-bots.js';
import { exportDuelLogJson, importDuelLogJson } from './game/replay-log-export-import.js';

const orders = ordersForSeed('arena-42');
assert.equal(orders.length, 30);
assert.ok(orders.every((o) => o.size >= 1 && o.size <= 5 && o.ceiling >= 8 && o.ceiling <= 28 && o.cost === 3 * o.size));

const a = runDuel('arena-42', botById('taktik-v2'), botById('sprint'));
const b = runDuel('arena-42', botById('taktik-v2'), botById('sprint'));
assert.equal(JSON.stringify(a), JSON.stringify(b), 'same seed must give identical log');
assert.equal(a.legs.length, 2);
assert.equal(a.legs[1].seatABotId, 'sprint', 'leg 2 seats swapped');
for (const leg of a.legs) {
  assert.equal(leg.events.length, 30);
  for (const e of leg.events) {
    assert.ok(e.after.A.capacity >= 0 && e.after.B.capacity >= 0);
    if (e.winnerSeat) {
      const bid = e.winnerSeat === 'A' ? e.seatA.bid : e.seatB.bid;
      assert.ok(bid > e.cost && bid <= e.ceiling && e.profit === bid - e.cost);
    }
    assert.ok(e.why.length > 10, 'every order explains why');
  }
}
const tie = a.legs[0].events[6];
assert.equal(tie.seatA.bid, tie.seatB.bid);
assert.equal(tie.winnerSeat, 'A', 'Seat A wins equal bids');

const league = runRoundRobinLeague(builtinBots, ['league-1', 'league-2', 'league-3']);
assert.equal(league.table.length, builtinBots.length);
assert.ok(league.table.every((r) => r.played === 18 && r.wins + r.draws + r.losses === 18));
assert.ok(league.table[0].points >= league.table.at(-1).points);

const cmp = compareBotVersions(botById('taktik-v1'), botById('taktik-v2'),
  ['sprint', 'marge', 'zufall-fix'].map(botById), ['cmp-1', 'cmp-2']);
assert.ok(cmp.changedCount > 0 && cmp.perOpponent.length === 3);

const round = importDuelLogJson(exportDuelLogJson(a));
assert.ok(round.ok && round.log.hash === a.hash, 'export/import round-trip');
const tampered = JSON.parse(exportDuelLogJson(a));
tampered.totals['taktik-v2'] += 1;
assert.equal(importDuelLogJson(JSON.stringify(tampered)).ok, false, 'tampered log rejected');

console.log(`ALL TESTS PASS · hash ${a.hash} · totals ${JSON.stringify(a.totals)} · league leader ${league.table[0].bot.name} ${league.table[0].points}pts · compare diff ${cmp.totalDiff}, ${cmp.changedCount} changed orders`);
