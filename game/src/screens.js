// BotArena screens: arena (live duel), replay, leaderboard, version
// comparison and the developer page. Pure render functions over app state;
// main.js owns state and wires the buttons. Every number shown comes from
// running the real engine in engine.js / logio.js.

import { BOTS, BOTS_BY_ID, BOT_INTERFACE_EXAMPLE } from './bots.js';
import { START_CAPACITY, ORDERS_PER_DUEL, SEAT_PRIORITY } from './engine.js';
import { exportDuelLogJson } from './logio.js';

export function esc(text) {
  return String(text).replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[ch]));
}

function botOptions(selectedId) {
  return BOTS.map((b) =>
    `<option value="${b.id}"${b.id === selectedId ? ' selected' : ''}>${esc(b.name)}</option>`).join('');
}

export function renderHeader(state) {
  const tabs = [
    ['arena', '⚔ Arena'], ['replay', '⏪ Replay'], ['leaderboard', '🏆 Leaderboard'],
    ['compare', '⇄ Compare versions'], ['dev', '🛠 Developer'],
  ];
  return `
  <header class="topbar">
    <div class="logo">BOT<span class="arena">ARENA</span>
      <small>SEALED-BID DUELS · DETERMINISTIC REPLAYS</small></div>
    <nav class="tabs">
      ${tabs.map(([id, label]) =>
        `<button data-action="tab" data-screen="${id}" class="${state.screen === id ? 'active' : ''}">${label}</button>`).join('')}
    </nav>
  </header>
  <div class="rules-strip">
    <b>The duel:</b> 30 delivery orders (1–5 capacity units, ceiling 8–28 pts).
    Each bot starts each playing with <b>24 capacity</b>. A bid is valid only
    <b>above cost (3 pts/unit)</b>, at or below the ceiling, with capacity to spare.
    <b>Lowest valid bid wins</b> and earns bid − cost; equal bids go to
    <b>seat ${SEAT_PRIORITY}</b> (fixed priority). No valid bid, nobody gets the order.
    The same orders are played <b>twice, seats swapped</b> — higher total wins.
  </div>`;
}

function seedHashChips(log, big = false) {
  return `<div class="seedhash">
    <div class="chip${big ? ' big' : ''}"><div class="k">SEED</div><div class="v">${log.seed}</div></div>
    <div class="chip${big ? ' big' : ''}"><div class="k">LOG HASH</div><div class="v">#${log.hash}</div></div>
  </div>`;
}

// Where a duel stands after `step` events (0 = before order 1).
export function duelStateAt(log, step) {
  const botX = BOTS_BY_ID[log.bots.X];
  const botY = BOTS_BY_ID[log.bots.Y];
  const event = step > 0 ? log.events[step - 1] : null;
  const playing = event ? event.playing : 1;
  const seatOf = (botId) => (playing === 1
    ? (botId === log.bots.X ? 'A' : 'B')
    : (botId === log.bots.X ? 'B' : 'A'));
  const shown = log.events.slice(0, step);
  const scoreOf = (botId) => shown
    .filter((e) => e.winnerBotId === botId)
    .reduce((sum, e) => sum + e.profit, 0);
  const wonOf = (botId) => shown.filter((e) => e.winnerBotId === botId).length;
  const capacityOf = (botId) => {
    if (!event || (step % ORDERS_PER_DUEL === 0 && step < log.events.length)) {
      // Between playings (or before the start) capacity resets to 24.
      if (step === 0 || step === ORDERS_PER_DUEL) return START_CAPACITY;
    }
    return event.capacityAfter[seatOf(botId)];
  };
  const nextOrder = step < log.events.length ? log.events[step] : null;
  return { botX, botY, event, playing, seatOf, scoreOf, wonOf, capacityOf, nextOrder };
}

function botCard(log, state, bot) {
  const seat = state.seatOf(bot.id);
  const capacity = state.capacityOf(bot.id);
  const bid = state.event?.bids.find((b) => b.botId === bot.id);
  const isWinner = state.event?.winnerBotId === bot.id;
  const pips = Array.from({ length: START_CAPACITY }, (_, i) =>
    `<span class="pip${i < capacity ? '' : ' spent'}"></span>`).join('');
  let bidLine = '<span class="invalid">bid sealed…</span>';
  if (bid) {
    bidLine = bid.bid === null
      ? '<span class="invalid">passed</span>'
      : `<span class="bid-num">${bid.bid}</span> pts${bid.valid ? '' : ` <span class="invalid">invalid — ${esc(bid.reason)}</span>`}`;
  }
  return `<section class="card bot-card${isWinner ? ' winner-glow' : ''}">
    <span class="seat-tag${seat === SEAT_PRIORITY ? ' priority' : ''}">SEAT ${seat}${seat === SEAT_PRIORITY ? ' · WINS TIES' : ''}</span>
    <div class="bot-name">${esc(bot.name)}</div>
    <div class="bot-tagline">${esc(bot.tagline)}</div>
    <div class="bot-score">${state.scoreOf(bot.id)} <small>PTS</small></div>
    <div class="capacity-label">CAPACITY ${capacity} / ${START_CAPACITY} · ORDERS WON ${state.wonOf(bot.id)}</div>
    <div class="pips">${pips}</div>
    <div class="bid-line">${bidLine}</div>
  </section>`;
}

function orderCard(log, state, step) {
  const ev = state.event ?? state.nextOrder;
  if (!ev) return '<section class="card order-card"><div class="order-big">🏁</div></section>';
  const boxes = Array.from({ length: ev.size }, () => `<span class="size-box">▣</span>`).join('');
  return `<section class="card order-card">
    <div class="order-title">PLAYING ${ev.playing} OF 2 · SEATS ${ev.playing === 1 ? 'AS DRAWN' : 'SWAPPED'}</div>
    <div class="order-big">Order ${ev.orderIndex + 1}<span style="color:#93a7c0;font-size:26px"> / ${ORDERS_PER_DUEL}</span></div>
    <div class="size-boxes">${boxes}</div>
    <div style="color:#a9bcd4;font-weight:700">${ev.size} capacity unit${ev.size > 1 ? 's' : ''}</div>
    <div class="order-facts">
      <div class="fact"><div class="k">CEILING</div><div class="v">${ev.ceiling}</div></div>
      <div class="fact"><div class="k">COST</div><div class="v">${ev.cost}</div></div>
      <div class="fact"><div class="k">STEP</div><div class="v">${step}<span style="font-size:19px;color:#93a7c0">/60</span></div></div>
    </div>
  </section>`;
}

function transport(step, playing, prefix) {
  return `<div class="transport">
    <button data-action="${prefix}-start" title="Back to start">⏮</button>
    <button data-action="${prefix}-back" title="Step back">◀</button>
    <button data-action="${prefix}-play" title="Play / pause">${playing ? '⏸' : '▶'}</button>
    <button data-action="${prefix}-fwd" title="Step forward">▶|</button>
    <button data-action="${prefix}-end" title="Jump to end">⏭</button>
    <div class="progress"><div style="width:${(step / 60) * 100}%"></div></div>
    <span class="step-label">${step} / 60 orders</span>
  </div>`;
}

function eventRows(log, step, limit) {
  const shown = log.events.slice(0, step);
  const rows = (limit ? shown.slice(-limit) : shown).map((e) => {
    const bidText = e.bids.map((b) =>
      `${esc(BOTS_BY_ID[b.botId].name)} ${b.bid ?? 'pass'}${b.valid ? '' : ' ✗'}`).join(' · ');
    const winner = e.winnerBotId
      ? `${esc(BOTS_BY_ID[e.winnerBotId].name)} +${e.profit}` : 'nobody';
    const isCurrent = e === log.events[step - 1];
    return `<tr class="${isCurrent ? 'current' : ''}">
      <td>${e.playing}.${e.orderIndex + 1}</td>
      <td class="num">${e.size}u</td><td class="num">${e.ceiling}</td>
      <td>${bidText}</td><td>${winner}</td></tr>`;
  }).join('');
  return `<table><thead><tr><th>Order</th><th class="num">Size</th>
    <th class="num">Ceiling</th><th>Sealed bids revealed</th><th>Winner</th></tr></thead>
    <tbody>${rows || '<tr><td colspan="5">No orders played yet — press ▶.</td></tr>'}</tbody></table>`;
}

function finalBanner(log, step) {
  if (step < log.events.length) return '';
  const text = log.draw
    ? `🤝 Draw — ${log.totals[log.bots.X]} : ${log.totals[log.bots.Y]}. Equal totals, honours shared.`
    : `🏆 ${esc(BOTS_BY_ID[log.winnerBotId].name)} wins the duel ${log.totals[log.bots.X]} : ${log.totals[log.bots.Y]}!`;
  return `<div class="why final">${text}</div>`;
}

export function renderArena(state) {
  const log = state.log;
  const at = duelStateAt(log, state.step);
  return `
  <div class="controls">
    <label>Bot X <select data-field="botXId">${botOptions(state.botXId)}</select></label>
    <label>Bot Y <select data-field="botYId">${botOptions(state.botYId)}</select></label>
    <label>Seed <input type="number" data-field="seed" value="${state.seed}" style="width:150px"></label>
    <button class="action" data-action="new-duel">⚔ New duel</button>
    ${seedHashChips(log)}
  </div>
  <div class="duel-grid">
    ${botCard(log, at, at.botX)}
    ${orderCard(log, at, state.step)}
    ${botCard(log, at, at.botY)}
  </div>
  ${at.event ? `<div class="why">${esc(at.event.why)}</div>` : '<div class="why">Bids are sealed. Press ▶ to reveal order 1.</div>'}
  ${finalBanner(log, state.step)}
  ${transport(state.step, state.playing, 'arena')}
  <section class="card">${eventRows(log, state.step, 8)}</section>
  <footer class="note">Same seed + same two bots always produce this exact log
  (hash <span class="mono">#${log.hash}</span>) — open the Replay tab and step through it,
  or export the JSON on the Developer page and re-import it to verify.</footer>`;
}

export function renderReplay(state) {
  const log = state.replayLog;
  const at = duelStateAt(log, state.replayStep);
  return `
  <h2 class="screen-title">⏪ Replay a duel from its seed</h2>
  <p class="lede">The engine regenerates every order and bid from the seed alone.
  Step through and read <b>why</b> each order was won, lost, or left to nobody.</p>
  <div class="controls">
    <label>Bot X <select data-field="replayBotXId">${botOptions(state.replayBotXId)}</select></label>
    <label>Bot Y <select data-field="replayBotYId">${botOptions(state.replayBotYId)}</select></label>
    <label>Seed <input type="number" data-field="replaySeed" value="${state.replaySeed}" style="width:150px"></label>
    <button class="action" data-action="load-replay">Load replay</button>
    ${seedHashChips(log, true)}
  </div>
  <div class="duel-grid">
    ${botCard(log, at, at.botX)}
    ${orderCard(log, at, state.replayStep)}
    ${botCard(log, at, at.botY)}
  </div>
  ${at.event ? `<div class="why">Why: ${esc(at.event.why)}</div>` : '<div class="why">Step forward to reveal the first sealed bids.</div>'}
  ${finalBanner(log, state.replayStep)}
  ${transport(state.replayStep, state.replayPlaying, 'replay')}
  <section class="card scroll-list">${eventRows(log, state.replayStep, 0)}</section>`;
}

export function renderLeaderboard(state) {
  const { table } = state.leaderboard;
  const rows = table.map((r, i) => `<tr class="${i === 0 ? 'champion' : ''}">
    <td>${i + 1}. ${i === 0 ? '👑 ' : ''}<b>${esc(r.name)}</b></td>
    <td class="num">${r.played}</td><td class="num">${r.wins}</td>
    <td class="num">${r.draws}</td><td class="num">${r.losses}</td>
    <td class="num"><b>${r.points}</b></td>
    <td class="num">${r.avgScore.toFixed(1)}</td></tr>`).join('');
  return `
  <h2 class="screen-title">🏆 Round-robin leaderboard</h2>
  <p class="lede">Every built-in bot duels every other bot twice — once listed X-vs-Y,
  once swapped — on fixed league seeds, each duel playing the order sequence in both
  seatings. League points: <b>3 per win, 1 per draw</b>. The table is recomputed by the
  real engine on load, so it is identical every visit.</p>
  <section class="card"><table>
    <thead><tr><th>Bot</th><th class="num">Played</th><th class="num">W</th>
    <th class="num">D</th><th class="num">L</th><th class="num">League pts</th>
    <th class="num">Avg score</th></tr></thead><tbody>${rows}</tbody></table></section>
  <footer class="note">${state.leaderboard.duels.length} duels played by the engine just now.
  Pick any pairing and seed in the Arena to watch one of them order by order.</footer>`;
}

export function renderCompare(state) {
  const result = state.compareResult;
  const perOpponent = result.perOpponent.map((row) => `<tr>
    <td><b>${esc(row.opponent)}</b></td>
    <td class="num">${row.scoreX} <span style="color:#93a7c0">(opp ${row.scoreOppVsX})</span></td>
    <td class="num">${row.scoreY} <span style="color:#93a7c0">(opp ${row.scoreOppVsY})</span></td>
    <td class="num ${row.diff > 0 ? 'diff-pos' : row.diff < 0 ? 'diff-neg' : ''}">${row.diff > 0 ? '+' : ''}${row.diff}</td></tr>`).join('');
  const changed = result.changedOrders.slice(0, 12).map((c) => `<tr>
    <td>${esc(c.opponent)}</td><td class="mono">${c.seed}</td>
    <td>${c.playing}.${c.orderIndex + 1}</td>
    <td class="num">${c.size}u / ${c.ceiling}</td>
    <td>${esc(c.versionX)}</td><td>${esc(c.versionY)}</td></tr>`).join('');
  return `
  <h2 class="screen-title">⇄ Version comparison</h2>
  <p class="lede">Two versions of a bot face the <b>same three opponents</b> on the
  <b>same seeds</b> (${result.seeds.join(', ')}), so every point of difference is the
  version change, not luck. Below: the score difference per opponent and the exact
  orders where the result changed.</p>
  <div class="controls">
    <label>Version X <select data-field="compareXId">${botOptions(state.compareXId)}</select></label>
    <label>Version Y <select data-field="compareYId">${botOptions(state.compareYId)}</select></label>
    <button class="action" data-action="run-compare">Run comparison</button>
    <div class="seedhash"><div class="chip"><div class="k">TOTAL DIFF (Y − X)</div>
      <div class="v">${result.diff > 0 ? '+' : ''}${result.diff}</div></div></div>
  </div>
  <section class="card"><table>
    <thead><tr><th>Opponent</th><th class="num">${esc(result.botX.name)} total</th>
    <th class="num">${esc(result.botY.name)} total</th><th class="num">Difference</th></tr></thead>
    <tbody>${perOpponent}
    <tr class="current"><td><b>All opponents</b></td><td class="num"><b>${result.totalX}</b></td>
    <td class="num"><b>${result.totalY}</b></td>
    <td class="num ${result.diff > 0 ? 'diff-pos' : result.diff < 0 ? 'diff-neg' : ''}"><b>${result.diff > 0 ? '+' : ''}${result.diff}</b></td></tr>
    </tbody></table></section>
  <h2 class="screen-title" style="font-size:24px">Orders where the result changed (${result.changedOrders.length})</h2>
  <section class="card scroll-list"><table>
    <thead><tr><th>Opponent</th><th>Seed</th><th>Order</th><th class="num">Size / ceiling</th>
    <th>${esc(result.botX.name)}</th><th>${esc(result.botY.name)}</th></tr></thead>
    <tbody>${changed || '<tr><td colspan="6">No order changed outcome — the versions played identically.</td></tr>'}</tbody></table></section>`;
}

export function renderDev(state) {
  const log = state.log;
  const importResult = state.importResult
    ? `<p class="${state.importResult.ok ? 'verify-ok' : 'verify-bad'}">
       ${state.importResult.ok ? '✓ Verified:' : '✗ Not verified:'} ${esc(state.importResult.reason)}
       ${state.importResult.log ? `Seed ${state.importResult.log.seed}, hash <span class="mono">#${state.importResult.log.hash}</span>.` : ''}
       </p>`
    : '<p style="color:#a9bcd4">Paste an exported log and import it — the engine re-runs the seed and checks the hash.</p>';
  return `
  <h2 class="screen-title">🛠 Developer page</h2>
  <p class="lede">A bot is a JavaScript function that receives the <b>visible state</b>
  (order size and ceiling, your own capacity and score, orders left, your seat, and a
  deterministic random stream) and returns a whole-number bid or <span class="mono">null</span> to pass.
  It never sees the opponent's bid. Add it to the roster in
  <span class="mono">game/src/bots.js</span> and it appears in every screen.</p>
  <pre class="code">${esc(BOT_INTERFACE_EXAMPLE)}</pre>
  <div class="two-col">
    <section class="card">
      <h3 style="margin-top:0">Export duel log (JSON)</h3>
      <p style="color:#a9bcd4">The current arena duel: seed ${log.seed},
      hash <span class="mono">#${log.hash}</span>, ${log.events.length} order events.</p>
      <textarea id="export-box" readonly>${esc(exportDuelLogJson(log))}</textarea>
      <div class="controls">
        <button class="action secondary" data-action="copy-export">Copy JSON</button>
        <button class="action secondary" data-action="download-export">Download .json</button>
      </div>
    </section>
    <section class="card">
      <h3 style="margin-top:0">Import &amp; verify a duel log</h3>
      ${importResult}
      <textarea id="import-box" placeholder="Paste a BotArena duel log JSON here…">${esc(state.importText)}</textarea>
      <div class="controls">
        <button class="action" data-action="import-log">Import &amp; verify</button>
        <button class="action secondary" data-action="import-to-replay">Open in Replay</button>
      </div>
    </section>
  </div>
  <footer class="note">Determinism contract: the same seed and the same two bots always
  produce exactly the same duel log, byte for byte, in any browser. The log hash is
  FNV-1a over the canonical JSON (hash field excluded).</footer>`;
}

export function renderApp(state) {
  const screens = {
    arena: renderArena, replay: renderReplay, leaderboard: renderLeaderboard,
    compare: renderCompare, dev: renderDev,
  };
  return renderHeader(state) + screens[state.screen](state);
}
