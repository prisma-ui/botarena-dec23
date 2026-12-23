// Duel-log export/import, the round-robin leaderboard and version
// comparison. All three run the real engine — no cached or canned results.

import { runDuel, verifyDuelLog } from './engine.js';
import { BOTS, BOTS_BY_ID } from './bots.js';

export function exportDuelLogJson(log) {
  return JSON.stringify(log, null, 2);
}

export function importDuelLogJson(text) {
  let log;
  try {
    log = JSON.parse(text);
  } catch {
    return { ok: false, reason: 'That is not valid JSON.' };
  }
  if (log?.app !== 'BotArena' || !Array.isArray(log.events) || typeof log.seed !== 'number') {
    return { ok: false, reason: 'That JSON is not a BotArena duel log.' };
  }
  const check = verifyDuelLog(log, BOTS_BY_ID);
  return { ok: check.ok, log, reason: check.reason, expectedHash: check.expectedHash };
}

// Round-robin: every pair duels twice — once listed X-vs-Y, once swapped —
// on fixed league seeds, so the table is identical on every load.
// League points: 3 per win, 1 per draw. Average score = mean duel total.
export function roundRobinLeaderboard(bots = BOTS, baseSeed = 20261228) {
  const rows = new Map(bots.map((b) => [b.id, {
    botId: b.id, name: b.name, played: 0, wins: 0, draws: 0, losses: 0,
    points: 0, scoreTotal: 0,
  }]));
  const duels = [];
  let pairIndex = 0;
  for (let i = 0; i < bots.length; i++) {
    for (let j = i + 1; j < bots.length; j++) {
      for (const [x, y, seedOffset] of [[bots[i], bots[j], 0], [bots[j], bots[i], 500]]) {
        const log = runDuel(x, y, baseSeed + pairIndex * 17 + seedOffset);
        duels.push(log);
        const rx = rows.get(x.id), ry = rows.get(y.id);
        rx.played++; ry.played++;
        rx.scoreTotal += log.totals[x.id];
        ry.scoreTotal += log.totals[y.id];
        if (log.draw) {
          rx.draws++; ry.draws++; rx.points += 1; ry.points += 1;
        } else if (log.winnerBotId === x.id) {
          rx.wins++; ry.losses++; rx.points += 3;
        } else {
          ry.wins++; rx.losses++; ry.points += 3;
        }
      }
      pairIndex++;
    }
  }
  const table = [...rows.values()]
    .map((r) => ({ ...r, avgScore: r.played ? r.scoreTotal / r.played : 0 }))
    .sort((a, b) => b.points - a.points || b.avgScore - a.avgScore || a.name.localeCompare(b.name));
  return { table, duels };
}

// Version comparison: bot X and bot Y each face the same three opponents on
// the same seeds. Reports the score difference per opponent and every order
// whose outcome changed between the two versions' duels.
export function compareBotVersions(botX, botY, opponents, seeds) {
  const perOpponent = [];
  const changedOrders = [];
  let totalX = 0, totalY = 0;
  for (const opponent of opponents) {
    let scoreX = 0, scoreY = 0, scoreOppVsX = 0, scoreOppVsY = 0;
    for (const seed of seeds) {
      const logX = runDuel(botX, opponent, seed);
      const logY = runDuel(botY, opponent, seed);
      scoreX += logX.totals[botX.id];
      scoreY += logY.totals[botY.id];
      scoreOppVsX += logX.totals[opponent.id];
      scoreOppVsY += logY.totals[opponent.id];
      for (let e = 0; e < logX.events.length; e++) {
        const a = logX.events[e], b = logY.events[e];
        const outcomeA = a.winnerBotId === botX.id ? `won +${a.profit}`
          : a.winnerBotId === opponent.id ? 'lost' : 'nobody';
        const outcomeB = b.winnerBotId === botY.id ? `won +${b.profit}`
          : b.winnerBotId === opponent.id ? 'lost' : 'nobody';
        if (outcomeA !== outcomeB) {
          changedOrders.push({
            opponent: opponent.name, seed,
            playing: a.playing, orderIndex: a.orderIndex,
            size: a.size, ceiling: a.ceiling,
            versionX: outcomeA, versionY: outcomeB,
          });
        }
      }
    }
    totalX += scoreX;
    totalY += scoreY;
    perOpponent.push({
      opponent: opponent.name, scoreX, scoreY,
      scoreOppVsX, scoreOppVsY, diff: scoreY - scoreX,
    });
  }
  return { botX, botY, opponents, seeds, perOpponent, changedOrders, totalX, totalY, diff: totalY - totalX };
}
