// BotArena bot interface: a bot is a plain object whose bidForOrder(visibleState)
// returns one hidden integer bid, or null to pass. The visible state is everything a
// bot may see on an order: its size, the price ceiling, and the bot's OWN remaining
// capacity and score. A bid is valid only above cost (3 points per capacity unit),
// not above the ceiling, and with enough capacity left; the engine enforces that.

export const COST_PER_UNIT = 3;
export const START_CAPACITY = 24;
export const ORDERS_PER_DUEL = 30;

/**
 * Define a BotArena bot from a bidding function.
 * @param {{id:string,name:string,tagline:string,color:string,
 *          bidForOrder:(visibleState:object)=>number|null}} spec
 * visibleState: { seed, leg, seat, orderIndex, ordersLeft, orderSize, ceiling,
 *                 ownCapacity, ownScore, cost }
 */
export function defineBot(spec) {
  if (!spec || typeof spec.bidForOrder !== 'function') {
    throw new Error('defineBot: bidForOrder(visibleState) function is required');
  }
  return Object.freeze({ version: 'v1', ...spec });
}

/** Clamp a desired bid into the legal window, or pass when no legal bid exists. */
export function legalBidOrPass(desired, visibleState) {
  const { orderSize, ceiling, ownCapacity } = visibleState;
  if (ownCapacity < orderSize) return null;
  const lowest = COST_PER_UNIT * orderSize + 1;
  if (lowest > ceiling) return null;
  return Math.max(lowest, Math.min(ceiling, Math.round(desired)));
}
