// Duel-log JSON export and import for the developer page. Export is the full log
// (seed, bots, both legs, every bid and reason, totals, hash). Import re-verifies
// the hash, so a tampered or truncated log is rejected instead of replayed.

import { hashDuelLog } from './duel-engine.js';

/** Serialize a duel log to pretty JSON text for download or copy-paste. */
export function exportDuelLogJson(log) {
  return JSON.stringify(log, null, 2);
}

/** Parse and verify an imported duel log. Returns { ok, log } or { ok:false, error }. */
export function importDuelLogJson(text) {
  let log;
  try { log = JSON.parse(text); } catch { return { ok: false, error: 'Not valid JSON.' }; }
  if (!log || log.format !== 'botarena-duel-log/v1') {
    return { ok: false, error: 'Missing format "botarena-duel-log/v1" — not a BotArena duel log.' };
  }
  if (!Array.isArray(log.legs) || log.legs.length !== 2 ||
      log.legs.some((l) => !Array.isArray(l.events) || l.events.length !== 30)) {
    return { ok: false, error: 'Log must hold 2 legs of 30 orders.' };
  }
  const recomputed = hashDuelLog(log);
  if (recomputed !== log.hash) {
    return { ok: false, error: `Hash mismatch: log says ${log.hash}, contents hash to ${recomputed}. Refusing to replay a tampered log.` };
  }
  return { ok: true, log };
}

/** Trigger a browser download of the duel log JSON (no network, Blob only). */
export function downloadDuelLogJson(log) {
  const blob = new Blob([exportDuelLogJson(log)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `botarena-duel-seed-${log.seed}-${log.hash}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
}
