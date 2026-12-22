// BotArena duel engine: 30 seeded delivery orders, played twice with seats swapped.
// Pure and deterministic — runDuel(seed, botA, botB) always returns the identical log,
// and hashDuelLog(log) fingerprints it for the replay screen.

import { COST_PER_UNIT, START_CAPACITY, ORDERS_PER_DUEL } from './bot-interface.js';
import { seededUnitInterval } from './builtin-bots.js';

/** The 30 orders of a seed: size 1-5 units, price ceiling 8-28 points. */
export function ordersForSeed(seed) {
  const orders = [];
  for (let i = 0; i < ORDERS_PER_DUEL; i++) {
    const size = 1 + Math.floor(seededUnitInterval(`${seed}|order|${i}|size`) * 5);
    const ceiling = 8 + Math.floor(seededUnitInterval(`${seed}|order|${i}|ceiling`) * 21);
    orders.push({ index: i, size, ceiling, cost: COST_PER_UNIT * size });
  }
  return orders;
}

function judgeBids(order, bidA, bidB, capA, capB, nameA, nameB) {
  const valid = (bid, cap) =>
    Number.isInteger(bid) && bid > order.cost && bid <= order.ceiling && cap >= order.size;
  const okA = valid(bidA, capA), okB = valid(bidB, capB);
  const whyInvalid = (bid, cap, name) => bid === null || bid === undefined
    ? `${name} passed`
    : cap < order.size ? `${name} bid ${bid} but only ${cap} capacity left`
    : bid <= order.cost ? `${name} bid ${bid}, not above cost ${order.cost}`
    : `${name} bid ${bid}, above ceiling ${order.ceiling}`;
  if (!okA && !okB) return { winnerSeat: null, why: `No valid bid — ${whyInvalid(bidA, capA, nameA)}; ${whyInvalid(bidB, capB, nameB)}. Order goes to nobody.` };
  if (okA && !okB) return { winnerSeat: 'A', why: `${nameA} wins unopposed at ${bidA} — ${whyInvalid(bidB, capB, nameB)}.` };
  if (okB && !okA) return { winnerSeat: 'B', why: `${nameB} wins unopposed at ${bidB} — ${whyInvalid(bidA, capA, nameA)}.` };
  if (bidA === bidB) return { winnerSeat: 'A', why: `Equal bids ${bidA} = ${bidB} — fixed seat priority gives the order to Seat A (${nameA}).` };
  return bidA < bidB
    ? { winnerSeat: 'A', why: `${nameA} wins: lowest valid bid ${bidA} beats ${bidB}.` }
    : { winnerSeat: 'B', why: `${nameB} wins: lowest valid bid ${bidB} beats ${bidA}.` };
}

function playLeg(seed, leg, seatABot, seatBBot, orders) {
  const state = {
    A: { bot: seatABot, capacity: START_CAPACITY, score: 0, won: 0 },
    B: { bot: seatBBot, capacity: START_CAPACITY, score: 0, won: 0 },
  };
  const events = orders.map((order) => {
    const visible = (seat) => ({
      seed, leg, seat, orderIndex: order.index, ordersLeft: ORDERS_PER_DUEL - order.index,
      orderSize: order.size, ceiling: order.ceiling, cost: order.cost,
      ownCapacity: state[seat].capacity, ownScore: state[seat].score,
    });
    const bidA = seatABot.bidForOrder(visible('A'));
    const bidB = seatBBot.bidForOrder(visible('B'));
    const { winnerSeat, why } = judgeBids(order, bidA, bidB, state.A.capacity, state.B.capacity, seatABot.name, seatBBot.name);
    let profit = 0;
    if (winnerSeat) {
      const winBid = winnerSeat === 'A' ? bidA : bidB;
      profit = winBid - order.cost;
      state[winnerSeat].capacity -= order.size;
      state[winnerSeat].score += profit;
      state[winnerSeat].won += 1;
    }
    return {
      leg, orderIndex: order.index, size: order.size, ceiling: order.ceiling, cost: order.cost,
      seatA: { botId: seatABot.id, bid: bidA ?? null },
      seatB: { botId: seatBBot.id, bid: bidB ?? null },
      winnerSeat, winnerBotId: winnerSeat ? state[winnerSeat].bot.id : null, profit, why,
      after: {
        A: { capacity: state.A.capacity, score: state.A.score },
        B: { capacity: state.B.capacity, score: state.B.score },
      },
    };
  });
  return { leg, seatABotId: seatABot.id, seatBBotId: seatBBot.id, events,
           totals: { A: state.A.score, B: state.B.score } };
}

/** Run a full duel: same 30 orders twice, seats swapped, capacity reset to 24 each leg. */
export function runDuel(seed, botA, botB) {
  const orders = ordersForSeed(seed);
  const leg1 = playLeg(seed, 1, botA, botB, orders);
  const leg2 = playLeg(seed, 2, botB, botA, orders);
  const totalA = leg1.totals.A + leg2.totals.B;
  const totalB = leg1.totals.B + leg2.totals.A;
  const log = {
    format: 'botarena-duel-log/v1', seed: String(seed),
    botA: { id: botA.id, name: botA.name, version: botA.version },
    botB: { id: botB.id, name: botB.name, version: botB.version },
    seatPriority: 'Seat A wins equal bids',
    orders, legs: [leg1, leg2],
    totals: { [botA.id]: totalA, [botB.id]: totalB },
    winnerBotId: totalA === totalB ? null : totalA > totalB ? botA.id : botB.id,
  };
  log.hash = hashDuelLog(log);
  return log;
}

/** Short stable fingerprint of a duel log (canonical JSON, FNV-1a 64-bit style pair). */
export function hashDuelLog(log) {
  const { hash, ...rest } = log;
  const text = JSON.stringify(rest);
  let h1 = 2166136261, h2 = 42424242;
  for (let i = 0; i < text.length; i++) {
    h1 = Math.imul(h1 ^ text.charCodeAt(i), 16777619);
    h2 = Math.imul(h2 ^ text.charCodeAt(i), 1597334677);
  }
  return (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(4, '0');
}

/** Round-robin league: every pair duels on each seed (each duel already swaps seats). */
export function runRoundRobinLeague(bots, seeds) {
  const rows = new Map(bots.map((b) => [b.id, { bot: b, played: 0, wins: 0, draws: 0, losses: 0, points: 0, scoreFor: 0 }]));
  const duels = [];
  for (let i = 0; i < bots.length; i++) for (let j = i + 1; j < bots.length; j++) {
    for (const seed of seeds) {
      const log = runDuel(seed, bots[i], bots[j]);
      duels.push(log);
      const ra = rows.get(bots[i].id), rb = rows.get(bots[j].id);
      ra.played++; rb.played++;
      ra.scoreFor += log.totals[bots[i].id]; rb.scoreFor += log.totals[bots[j].id];
      if (!log.winnerBotId) { ra.draws++; rb.draws++; ra.points++; rb.points++; }
      else if (log.winnerBotId === bots[i].id) { ra.wins++; rb.losses++; ra.points += 3; }
      else { rb.wins++; ra.losses++; rb.points += 3; }
    }
  }
  const table = [...rows.values()]
    .map((r) => ({ ...r, avgScore: r.played ? r.scoreFor / r.played : 0 }))
    .sort((a, b) => b.points - a.points || b.avgScore - a.avgScore);
  return { table, duels };
}

/** Compare bot version X vs Y against the same opponents on the same seeds. */
export function compareBotVersions(botX, botY, opponents, seeds) {
  const perOpponent = opponents.map((opp) => {
    let xScore = 0, yScore = 0, xWins = 0, yWins = 0, changedOrders = [];
    for (const seed of seeds) {
      const lx = runDuel(seed, botX, opp), ly = runDuel(seed, botY, opp);
      xScore += lx.totals[botX.id]; yScore += ly.totals[botY.id];
      if (lx.winnerBotId === botX.id) xWins++;
      if (ly.winnerBotId === botY.id) yWins++;
      for (let leg = 0; leg < 2; leg++) for (let k = 0; k < ORDERS_PER_DUEL; k++) {
        const ex = lx.legs[leg].events[k], ey = ly.legs[leg].events[k];
        const xWon = ex.winnerBotId === botX.id, yWon = ey.winnerBotId === botY.id;
        if (xWon !== yWon || (xWon && ex.profit !== ey.profit)) {
          changedOrders.push({ seed, leg: leg + 1, orderIndex: k, size: ex.size, ceiling: ex.ceiling,
            x: xWon ? `won +${ex.profit}` : 'lost/passed', y: yWon ? `won +${ey.profit}` : 'lost/passed' });
        }
      }
    }
    return { opponent: opp, xScore, yScore, diff: yScore - xScore, xWins, yWins, changedOrders };
  });
  return { botX, botY, seeds, perOpponent,
           totalDiff: perOpponent.reduce((s, r) => s + r.diff, 0),
           changedCount: perOpponent.reduce((s, r) => s + r.changedOrders.length, 0) };
}
