// The built-in reference bots. A bot is a plain object with an id, a name,
// a one-line strategy note and bid(state) -> whole-number bid or null (pass).
// state is the visible state from engine.js: order size and ceiling, own
// capacity and score, orders left, seat, and a deterministic random stream.
// Every bot here is deterministic: same seed, same bids, same log.

function clampBid(state, bid) {
  if (state.capacityLeft < state.size) return null;
  if (bid <= state.cost) return null;              // never bid at/below cost
  return Math.min(bid, state.ceiling);
}

export const BOTS = [
  {
    id: 'sprint',
    name: 'Sprint',
    tagline: 'Bids a whisker above cost to win volume.',
    bid(state) {
      return clampBid(state, state.cost + 2 + (state.size >= 4 ? 1 : 0));
    },
  },
  {
    id: 'marge',
    name: 'Marge',
    tagline: 'Bids for margin: near the ceiling or not at all.',
    bid(state) {
      const margin = state.ceiling - state.cost;
      if (margin < 6) return null;
      return clampBid(state, state.cost + Math.round(margin * 0.5));
    },
  },
  {
    id: 'taktik-v1',
    name: 'Taktik v1',
    tagline: 'Adapts margin to remaining capacity and orders left.',
    bid(state) {
      const pressure = state.capacityLeft / Math.max(1, state.ordersLeft);
      const marginShare = pressure > 1.1 ? 0.55 : pressure > 0.7 ? 0.38 : 0.22;
      const bid = state.cost + Math.max(1, Math.round((state.ceiling - state.cost) * marginShare));
      return clampBid(state, bid);
    },
  },
  {
    id: 'taktik-v2',
    name: 'Taktik v2',
    tagline: 'v1 plus endgame urgency and a size discount on big orders.',
    bid(state) {
      const pressure = state.capacityLeft / Math.max(1, state.ordersLeft);
      let marginShare = pressure > 1.1 ? 0.62 : pressure > 0.7 ? 0.45 : 0.26;
      if (state.ordersLeft <= 6 && state.capacityLeft >= state.size) marginShare *= 0.45;
      if (state.size >= 4) marginShare *= 0.8;
      if (state.ceiling - state.cost <= 3 && state.ordersLeft > 8) return null;
      const bid = state.cost + Math.max(1, Math.round((state.ceiling - state.cost) * marginShare));
      return clampBid(state, bid);
    },
  },
  {
    id: 'sparsam',
    name: 'Sparsam',
    tagline: 'Hoards capacity for small, rich orders; passes the rest.',
    bid(state) {
      const marginPerUnit = (state.ceiling - state.cost) / state.size;
      if (state.size >= 4 && state.ordersLeft > 5) return null;
      if (marginPerUnit < 1.6 && state.ordersLeft > 4) return null;
      return clampBid(state, state.cost + Math.max(1, Math.floor((state.ceiling - state.cost) * 0.3)));
    },
  },
  {
    id: 'zufall-fix',
    name: 'Zufall-fix',
    tagline: 'Seeded pseudo-random margins — chaotic but replayable.',
    bid(state) {
      if (state.random() < 0.12) return null;
      const span = state.ceiling - state.cost;
      if (span < 2) return null;
      return clampBid(state, state.cost + 1 + Math.floor(state.random() * span));
    },
  },
];

export const BOTS_BY_ID = Object.fromEntries(BOTS.map((b) => [b.id, b]));

// The example shown on the developer page, kept as a real string so the
// page and the docs can never drift apart.
export const BOT_INTERFACE_EXAMPLE = `// A BotArena bot: receives the visible state, returns a bid or null.
export const myBot = {
  id: 'my-bot',
  name: 'My Bot',
  bid(state) {
    // state: { orderIndex, ordersLeft, size, ceiling, cost,
    //          costPerUnit, capacityLeft, score, seat, random }
    if (state.capacityLeft < state.size) return null;  // pass
    const margin = Math.round((state.ceiling - state.cost) * 0.35);
    const bid = state.cost + Math.max(1, margin);
    return Math.min(bid, state.ceiling);  // must be > cost, <= ceiling
  },
};`;
