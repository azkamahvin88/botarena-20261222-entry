// The six deterministic built-in bots shipped with BotArena. Same visible state in,
// same bid out — Zufall-fix draws from a hash of (seed, leg, seat, order), never Math.random.

import { defineBot, legalBidOrPass, COST_PER_UNIT } from './bot-interface.js';

/** Small deterministic hash -> [0,1). Used by Zufall-fix so replays never drift. */
export function seededUnitInterval(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  h ^= h >>> 15; h = Math.imul(h, 2246822519); h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

const marginBid = (marginPerUnit) => (s) =>
  legalBidOrPass(COST_PER_UNIT * s.orderSize + marginPerUnit * s.orderSize, s);

export const builtinBots = [
  defineBot({
    id: 'sprint', name: 'Sprint', color: '#ffb020',
    tagline: 'Bids cost + 1 per unit. Wins volume, thin profit, capacity gone early.',
    bidForOrder: marginBid(1),
  }),
  defineBot({
    id: 'marge', name: 'Marge', color: '#37d67a',
    tagline: 'Bids cost + 3 per unit. Only fights where the margin is worth the truck.',
    bidForOrder: marginBid(3),
  }),
  defineBot({
    id: 'taktik-v2', name: 'Taktik', version: 'v2', color: '#38bdf8',
    tagline: 'Adapts: guards capacity early, spends it late, shades big orders.',
    bidForOrder(s) {
      const pressure = s.ordersLeft > 0 ? s.ownCapacity / (s.ordersLeft * 3) : 1;
      const margin = pressure > 1.15 ? 1 : pressure > 0.75 ? 2 : 4;
      const shade = s.orderSize >= 4 ? -1 : 0;
      return legalBidOrPass(COST_PER_UNIT * s.orderSize + margin * s.orderSize + shade, s);
    },
  }),
  defineBot({
    id: 'taktik-v1', name: 'Taktik', version: 'v1', color: '#818cf8',
    tagline: 'The older Taktik: fixed cost + 2 per unit, no late-game spend-down.',
    bidForOrder: marginBid(2),
  }),
  defineBot({
    id: 'zufall-fix', name: 'Zufall-fix', color: '#f472b6',
    tagline: 'Seeded pseudo-random margin 1-4 per unit. Wild, but replayable to the bid.',
    bidForOrder(s) {
      const r = seededUnitInterval(`${s.seed}|${s.leg}|${s.seat}|${s.orderIndex}|zufall`);
      return legalBidOrPass(COST_PER_UNIT * s.orderSize + (1 + Math.floor(r * 4)) * s.orderSize, s);
    },
  }),
  defineBot({
    id: 'kapitaen', name: 'Kapitaen', color: '#facc15',
    tagline: 'Capacity captain: passes big low-ceiling orders, keeps 6 units in reserve.',
    bidForOrder(s) {
      if (s.ordersLeft > 6 && s.ownCapacity - s.orderSize < 6) return null;
      if (s.ceiling < COST_PER_UNIT * s.orderSize + 2 * s.orderSize) return null;
      return legalBidOrPass(COST_PER_UNIT * s.orderSize + 2 * s.orderSize, s);
    },
  }),
  defineBot({
    id: 'spiegel', name: 'Spiegel', color: '#2dd4bf',
    tagline: 'Mirrors the ceiling: bids just under it on rich orders, walks from poor ones.',
    bidForOrder(s) {
      const headroom = s.ceiling - COST_PER_UNIT * s.orderSize;
      if (headroom < s.orderSize) return null;
      return legalBidOrPass(s.ceiling - Math.max(1, Math.floor(headroom / 3)), s);
    },
  }),
];

export const botById = (id) => builtinBots.find((b) => b.id === id) || builtinBots[0];
export const botLabel = (bot) => `${bot.name} ${bot.version}`;
