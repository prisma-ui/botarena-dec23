// BotArena entry point: app state, screen routing, transport controls and
// the deterministic screenshot scenes (?shot=arena|replay|leaderboard|compare).
// All duel maths lives in engine.js; this file only drives the UI.

import { runDuel } from './engine.js';
import { BOTS, BOTS_BY_ID } from './bots.js';
import { roundRobinLeaderboard, compareBotVersions, importDuelLogJson, exportDuelLogJson } from './logio.js';
import { renderApp } from './screens.js';

const COMPARE_OPPONENT_IDS = ['sprint', 'marge', 'zufall-fix'];
const COMPARE_SEEDS = [101, 202, 303];

function runComparison(state) {
  return compareBotVersions(
    BOTS_BY_ID[state.compareXId],
    BOTS_BY_ID[state.compareYId],
    COMPARE_OPPONENT_IDS.map((id) => BOTS_BY_ID[id]),
    COMPARE_SEEDS,
  );
}

const state = {
  screen: 'arena',
  botXId: 'marge', botYId: 'taktik-v2', seed: 424242,
  log: null, step: 0, playing: false,
  replayBotXId: 'marge', replayBotYId: 'taktik-v2', replaySeed: 424242,
  replayLog: null, replayStep: 0, replayPlaying: false,
  leaderboard: null,
  compareXId: 'taktik-v1', compareYId: 'taktik-v2', compareResult: null,
  importText: '', importResult: null,
};

function refreshDuel() {
  state.log = runDuel(BOTS_BY_ID[state.botXId], BOTS_BY_ID[state.botYId], state.seed);
  state.step = 0;
  state.playing = false;
}
function refreshReplay() {
  state.replayLog = runDuel(
    BOTS_BY_ID[state.replayBotXId], BOTS_BY_ID[state.replayBotYId], state.replaySeed);
  state.replayStep = 0;
  state.replayPlaying = false;
}
refreshDuel();
refreshReplay();
state.leaderboard = roundRobinLeaderboard(BOTS);
state.compareResult = runComparison(state);

// Screenshot scenes: real engine states, frozen at a chosen step.
const shot = new URLSearchParams(location.search).get('shot');
if (shot === 'arena') { state.screen = 'arena'; state.step = 20; }
if (shot === 'replay') { state.screen = 'replay'; state.replayStep = 41; }
if (shot === 'leaderboard') state.screen = 'leaderboard';
if (shot === 'compare') state.screen = 'compare';
if (shot === 'dev') state.screen = 'dev';

const app = document.getElementById('app');
function render() { app.innerHTML = renderApp(state); }
render();
if (shot) document.title = `shot-ready:${shot}`;

let timer = null;
function setPlaying(which, on) {
  if (which === 'arena') state.playing = on; else state.replayPlaying = on;
  clearInterval(timer);
  timer = null;
  if (!on) return;
  timer = setInterval(() => {
    if (which === 'arena') {
      if (state.step >= 60) { setPlaying('arena', false); render(); return; }
      state.step += 1;
    } else {
      if (state.replayStep >= 60) { setPlaying('replay', false); render(); return; }
      state.replayStep += 1;
    }
    render();
  }, 650);
}

function transportAction(prefix, verb) {
  const stepKey = prefix === 'arena' ? 'step' : 'replayStep';
  if (verb === 'start') { setPlaying(prefix, false); state[stepKey] = 0; }
  if (verb === 'back') { setPlaying(prefix, false); state[stepKey] = Math.max(0, state[stepKey] - 1); }
  if (verb === 'fwd') { setPlaying(prefix, false); state[stepKey] = Math.min(60, state[stepKey] + 1); }
  if (verb === 'end') { setPlaying(prefix, false); state[stepKey] = 60; }
  if (verb === 'play') {
    const isPlaying = prefix === 'arena' ? state.playing : state.replayPlaying;
    if (!isPlaying && state[stepKey] >= 60) state[stepKey] = 0;
    setPlaying(prefix, !isPlaying);
  }
}

app.addEventListener('click', (event) => {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  const action = button.dataset.action;
  if (action === 'tab') { state.screen = button.dataset.screen; setPlaying('arena', false); setPlaying('replay', false); }
  else if (action === 'new-duel') refreshDuel();
  else if (action === 'load-replay') refreshReplay();
  else if (action === 'run-compare') state.compareResult = runComparison(state);
  else if (action.startsWith('arena-')) transportAction('arena', action.slice(6));
  else if (action.startsWith('replay-')) transportAction('replay', action.slice(7));
  else if (action === 'copy-export') {
    document.getElementById('export-box')?.select();
    navigator.clipboard?.writeText(exportDuelLogJson(state.log));
    return;
  } else if (action === 'download-export') {
    const blob = new Blob([exportDuelLogJson(state.log)], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `botarena-duel-seed-${state.log.seed}-${state.log.hash}.json`;
    link.click();
    URL.revokeObjectURL(link.href);
    return;
  } else if (action === 'import-log' || action === 'import-to-replay') {
    state.importText = document.getElementById('import-box')?.value ?? '';
    state.importResult = importDuelLogJson(state.importText);
    if (action === 'import-to-replay' && state.importResult.log) {
      const log = state.importResult.log;
      state.replayBotXId = log.bots.X;
      state.replayBotYId = log.bots.Y;
      state.replaySeed = log.seed;
      refreshReplay();
      state.replayStep = 60;
      state.screen = 'replay';
    }
  }
  render();
});

app.addEventListener('change', (event) => {
  const field = event.target.dataset?.field;
  if (!field) return;
  const value = event.target.value;
  if (field === 'seed' || field === 'replaySeed') {
    state[field] = Math.max(0, Math.floor(Number(value) || 0));
  } else {
    state[field] = value;
  }
  if (field === 'botXId' || field === 'botYId' || field === 'seed') refreshDuel();
  if (field.startsWith('replay')) refreshReplay();
  if (field === 'compareXId' || field === 'compareYId') state.compareResult = runComparison(state);
  render();
});

// Keyboard transport: space play/pause, arrows step (arena and replay).
window.addEventListener('keydown', (event) => {
  if (event.target.matches('input, textarea, select')) return;
  const prefix = state.screen === 'replay' ? 'replay' : 'arena';
  if (event.key === ' ') { event.preventDefault(); transportAction(prefix, 'play'); render(); }
  if (event.key === 'ArrowRight') { transportAction(prefix, 'fwd'); render(); }
  if (event.key === 'ArrowLeft') { transportAction(prefix, 'back'); render(); }
});
