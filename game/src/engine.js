// BotArena duel engine: sealed-bid delivery orders, exactly as briefed.
// A duel is 30 orders (1-5 capacity units, price ceiling 8-28 points).
// Each bot starts each playing with 24 capacity units. A bid is valid only
// above cost (3 points per unit), at or below the ceiling, and only with
// enough capacity left. Lowest valid bid wins; equal bids go to seat A
// (the fixed seat priority, shown in the app). The winner spends the
// capacity and earns bid minus cost. The same order sequence is played
// twice with seats swapped; higher total score wins, equal totals draw.
// Everything is seeded: same seed + same bots = byte-identical duel log.

export const ORDERS_PER_DUEL = 30;
export const START_CAPACITY = 24;
export const COST_PER_UNIT = 3;
export const SEAT_PRIORITY = 'A';   // seat A wins equal bids, always

// mulberry32: small deterministic PRNG, identical in every browser.
export function seededRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateOrders(seed) {
  const rand = seededRng(seed);
  const orders = [];
  for (let i = 0; i < ORDERS_PER_DUEL; i++) {
    orders.push({
      index: i,
      size: 1 + Math.floor(rand() * 5),        // 1..5 capacity units
      ceiling: 8 + Math.floor(rand() * 21),    // 8..28 points
    });
  }
  return orders;
}

export function bidValidity(bid, order, capacityLeft) {
  if (bid === null || bid === undefined) return { valid: false, reason: 'passed' };
  if (!Number.isInteger(bid)) return { valid: false, reason: 'bid is not a whole number' };
  if (capacityLeft < order.size) return { valid: false, reason: 'not enough capacity left' };
  if (bid <= COST_PER_UNIT * order.size) {
    return { valid: false, reason: `bid ${bid} is not above cost ${COST_PER_UNIT * order.size}` };
  }
  if (bid > order.ceiling) return { valid: false, reason: `bid ${bid} is above ceiling ${order.ceiling}` };
  return { valid: true, reason: 'valid bid' };
}

// The visible state a bot receives. Bots never see the opponent's bid,
// capacity or score — only the order and their own remaining capacity.
export function visibleStateFor(bot, seat, order, capacityLeft, score, rand) {
  return {
    orderIndex: order.index,
    ordersTotal: ORDERS_PER_DUEL,
    ordersLeft: ORDERS_PER_DUEL - order.index,
    size: order.size,
    ceiling: order.ceiling,
    costPerUnit: COST_PER_UNIT,
    cost: COST_PER_UNIT * order.size,
    capacityLeft,
    score,
    seat,
    random: rand,   // deterministic stream, seeded per bot per duel
  };
}

function playSequence(orders, seatABot, seatBBot, seed, playing) {
  const seats = [
    { seat: 'A', bot: seatABot, capacity: START_CAPACITY, score: 0, won: 0 },
    { seat: 'B', bot: seatBBot, capacity: START_CAPACITY, score: 0, won: 0 },
  ];
  // Each bot gets its own deterministic random stream for this playing.
  const streams = seats.map((s, i) => seededRng(seed * 7919 + playing * 104729 + i * 1299709 + s.bot.id.length * 31));
  const events = [];

  for (const order of orders) {
    const bids = seats.map((s, i) => {
      const state = visibleStateFor(s.bot, s.seat, order, s.capacity, s.score, streams[i]);
      let bid = null;
      try { bid = s.bot.bid(state); } catch { bid = null; }
      const check = bidValidity(bid, order, s.capacity);
      return { seat: s.seat, botId: s.bot.id, botName: s.bot.name, bid: bid ?? null, ...check };
    });

    const valid = bids.filter((b) => b.valid);
    let winner = null;
    let why;
    if (valid.length === 0) {
      why = 'No valid bid — the order goes to nobody.';
    } else if (valid.length === 1) {
      winner = valid[0];
      why = `Only ${winner.botName} bid validly (${winner.bid}); the other seat ${bids.find((b) => !b.valid).reason}.`;
    } else if (valid[0].bid === valid[1].bid) {
      winner = valid.find((b) => b.seat === SEAT_PRIORITY);
      why = `Equal bids at ${winner.bid} — seat ${SEAT_PRIORITY} has fixed priority, so ${winner.botName} wins.`;
    } else {
      winner = valid[0].bid < valid[1].bid ? valid[0] : valid[1];
      const loser = valid.find((b) => b !== winner);
      why = `${winner.botName} underbid ${loser.botName}: ${winner.bid} beats ${loser.bid} (lowest valid bid wins).`;
    }

    let profit = 0;
    if (winner) {
      const seatState = seats.find((s) => s.seat === winner.seat);
      profit = winner.bid - COST_PER_UNIT * order.size;
      seatState.capacity -= order.size;
      seatState.score += profit;
      seatState.won += 1;
    }

    events.push({
      playing,
      orderIndex: order.index,
      size: order.size,
      ceiling: order.ceiling,
      cost: COST_PER_UNIT * order.size,
      bids,
      winnerSeat: winner ? winner.seat : null,
      winnerBotId: winner ? winner.botId : null,
      profit,
      why,
      capacityAfter: { A: seats[0].capacity, B: seats[1].capacity },
      scoreAfter: { A: seats[0].score, B: seats[1].score },
    });
  }
  return { events, seats };
}

// Run a full duel: the order sequence twice, seats swapped for playing 2.
// Returns the complete, JSON-serialisable duel log.
export function runDuel(botX, botY, seed) {
  const orders = generateOrders(seed);
  const first = playSequence(orders, botX, botY, seed, 1);
  const second = playSequence(orders, botY, botX, seed, 2);

  const scoreOf = (bot, playing, seat) =>
    playing.seats.find((s) => s.seat === seat).score;
  const totalX = scoreOf(botX, first, 'A') + scoreOf(botX, second, 'B');
  const totalY = scoreOf(botY, first, 'B') + scoreOf(botY, second, 'A');
  const winnerBotId = totalX === totalY ? null : totalX > totalY ? botX.id : botY.id;

  const log = {
    app: 'BotArena',
    version: 1,
    seed,
    rules: {
      orders: ORDERS_PER_DUEL,
      startCapacity: START_CAPACITY,
      costPerUnit: COST_PER_UNIT,
      seatPriority: SEAT_PRIORITY,
      playings: 2,
    },
    bots: { X: botX.id, Y: botY.id },
    orders,
    events: [...first.events, ...second.events],
    totals: { [botX.id]: totalX, [botY.id]: totalY },
    winnerBotId,
    draw: winnerBotId === null,
  };
  log.hash = hashDuelLog(log);
  return log;
}

// FNV-1a over the canonical log text (hash field excluded): short, stable,
// and shown big on the arena and replay screens.
export function hashDuelLog(log) {
  const { hash, ...rest } = log;
  const text = JSON.stringify(rest);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

export function verifyDuelLog(log, botsById) {
  const botX = botsById[log.bots.X];
  const botY = botsById[log.bots.Y];
  if (!botX || !botY) return { ok: false, reason: 'unknown bot in log' };
  const rerun = runDuel(botX, botY, log.seed);
  return {
    ok: rerun.hash === log.hash && hashDuelLog(log) === log.hash,
    expectedHash: rerun.hash,
    reason: rerun.hash === log.hash
      ? 'Re-running the seed reproduces this exact log.'
      : 'Re-running the seed produces a different log.',
  };
}
