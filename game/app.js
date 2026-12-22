// BotArena app: five screens (Arena, Replay, Leaderboard, Version compare, Developer)
// all driven by the real duel engine. Deep links: ?screen=replay&seed=arena-42&step=17

import { builtinBots, botById, botLabel } from './builtin-bots.js';
import { runDuel, runRoundRobinLeague, compareBotVersions } from './duel-engine.js';
import { defineBot, legalBidOrPass, COST_PER_UNIT } from './bot-interface.js';
import { exportDuelLogJson, importDuelLogJson, downloadDuelLogJson } from './replay-log-export-import.js';

const q = new URLSearchParams(location.search);
const bots = [...builtinBots];
const state = {
  screen: q.get('screen') || 'arena',
  botAId: q.get('a') || 'taktik-v2',
  botBId: q.get('b') || 'sprint',
  seed: q.get('seed') || 'arena-42',
  cursor: Math.max(-1, Math.min(59, Number(q.get('step') ?? 17))),
  playing: false, timer: null,
  replayLog: null,
  compareX: 'taktik-v1', compareY: 'taktik-v2',
  devMsg: '', devErr: false,
};
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const bot = (id) => bots.find((b) => b.id === id) || botById(id);
const duel = () => runDuel(state.seed, bot(state.botAId), bot(state.botBId));
const flat = (log) => [...log.legs[0].events, ...log.legs[1].events];

function botOptions(selected) {
  return bots.map((b) => `<option value="${b.id}" ${b.id === selected ? 'selected' : ''}>${esc(botLabel(b))}</option>`).join('');
}

/** Running totals per bot (both legs) after event index `cursor` (-1 = before order 1). */
function totalsAt(log, cursor) {
  const t = { [log.botA.id]: { score: 0, won: 0 }, [log.botB.id]: { score: 0, won: 0 } };
  flat(log).slice(0, cursor + 1).forEach((e) => {
    if (e.winnerBotId) { t[e.winnerBotId].score += e.profit; t[e.winnerBotId].won++; }
  });
  return t;
}

function botCard(log, seat, event, totals) {
  const leg = event ? log.legs[event.leg - 1] : log.legs[0];
  const id = seat === 'A' ? leg.seatABotId : leg.seatBBotId;
  const b = bot(id);
  const cap = event ? event.after[seat].capacity : 24;
  const bid = event ? (seat === 'A' ? event.seatA.bid : event.seatB.bid) : null;
  const won = event && event.winnerSeat === seat;
  return `<section class="botcard ${won ? 'winner' : ''}">
    <div class="crown">★ WINS ORDER +${event ? event.profit : 0}</div>
    <div class="seat">SEAT ${seat}${seat === 'A' ? ' · tie priority' : ''}</div>
    <h2><span class="dot" style="background:${b.color}"></span>${esc(b.name)} <small>${esc(b.version)}</small></h2>
    <div class="tag">${esc(b.tagline)}</div>
    <div class="scoreRow"><div><small>SCORE (BOTH LEGS)</small><div class="score">${totals[id].score}</div></div>
    <div style="text-align:right"><small>ORDERS WON</small><div class="score" style="font-size:40px">${totals[id].won}</div></div></div>
    <div class="capbar">${Array.from({ length: 24 }, (_, i) => `<i class="${i < cap ? 'full' : ''}"></i>`).join('')}</div>
    <div class="caplabel">Capacity left this leg: <b>${cap} / 24</b> units</div>
    <div class="bid ${won ? 'win' : ''}"><small>SEALED BID →</small><b>${bid === null ? 'PASS' : bid}</b></div>
  </section>`;
}

function duelView(log, cursor, bigSeedHash) {
  const events = flat(log);
  const event = cursor >= 0 ? events[cursor] : null;
  const totals = totalsAt(log, cursor);
  const order = event || { leg: 1, orderIndex: 0, size: log.orders[0].size, ceiling: log.orders[0].ceiling, cost: log.orders[0].cost };
  const done = cursor >= 59;
  const winnerName = log.winnerBotId ? botLabel(bot(log.winnerBotId)) : 'Draw';
  return `
  <div class="seedhash ${bigSeedHash ? 'big' : ''}" style="margin:0 0 12px auto;width:fit-content">
    <small>SEED&nbsp;&nbsp;·&nbsp;&nbsp;DUEL-LOG HASH</small>
    <b>${esc(log.seed)}&nbsp;&nbsp;#${log.hash}</b></div>
  <div class="duel">
    ${botCard(log, 'A', event, totals)}
    <section class="ordercard">
      <div class="leg">LEG ${order.leg} OF 2 ${order.leg === 2 ? '· SEATS SWAPPED' : ''}</div>
      <div class="big">Order ${order.orderIndex + 1}<small style="font-size:26px;color:var(--mut)"> / 30</small></div>
      <div class="units">${'▦'.repeat(order.size)}${'▢'.repeat(5 - order.size)}</div>
      <div style="font-weight:800">needs ${order.size} capacity unit${order.size > 1 ? 's' : ''}</div>
      <div class="nums">
        <div><small>CEILING</small><b>${order.ceiling}</b></div>
        <div><small>COST 3×${order.size}</small><b>${order.cost}</b></div>
        <div><small>VALID BID</small><b style="font-size:24px">${order.cost + 1}–${order.ceiling}</b></div>
      </div>
      <div style="color:var(--mut);font-weight:700">lowest valid bid wins · profit = bid − cost</div>
    </section>
    ${botCard(log, 'B', event, totals)}
  </div>
  <div class="why ${event && !event.winnerSeat ? 'none' : ''}">${done
    ? `🏁 Duel finished — ${esc(winnerName)} ${log.winnerBotId ? 'wins' : ''} ${log.totals[log.botA.id]} : ${log.totals[log.botB.id]} over both legs. Replay it any time from seed “${esc(log.seed)}”.`
    : event ? esc(event.why) : 'Press ▶ Play or Step: both bots bid blind, then the bids are revealed.'}</div>
  <div class="strip" title="All 60 orders (2 legs × 30)">${events.map((e, i) =>
    `<i data-step="${i}" class="${e.winnerSeat ? e.winnerSeat.toLowerCase() : 'n'} ${i === cursor ? 'cur' : ''}">${e.orderIndex + 1}</i>`).join('')}</div>
  <div class="log">${events.slice(Math.max(0, cursor - 5), cursor + 1).reverse().map((e) =>
    `<div>Leg ${e.leg} · #${e.orderIndex + 1} size ${e.size} ceil ${e.ceiling} — <b>${e.seatA.bid ?? 'pass'} vs ${e.seatB.bid ?? 'pass'}</b> → ${e.winnerBotId ? `<b>${esc(bot(e.winnerBotId).name)} +${e.profit}</b>` : 'nobody'}</div>`).join('') || '<div>No orders played yet.</div>'}</div>`;
}

function transport() {
  return `<div class="transport">
    <button class="btn" id="t-start">⏮</button>
    <button class="btn" id="t-back">◀ Step back</button>
    <button class="btn primary" id="t-play">${state.playing ? '⏸ Pause' : '▶ Play'}</button>
    <button class="btn" id="t-fwd">Step forward ▶</button>
    <button class="btn" id="t-end">⏭</button>
    <input type="range" id="t-range" min="-1" max="59" value="${state.cursor}">
    <b>${state.cursor + 1} / 60 orders</b></div>`;
}

function bindTransport() {
  const go = (c) => { state.cursor = Math.max(-1, Math.min(59, c)); render(); };
  $('#t-start').onclick = () => go(-1);
  $('#t-back').onclick = () => go(state.cursor - 1);
  $('#t-fwd').onclick = () => go(state.cursor + 1);
  $('#t-end').onclick = () => go(59);
  $('#t-range').oninput = (e) => go(Number(e.target.value));
  $('#t-play').onclick = () => {
    state.playing = !state.playing;
    clearInterval(state.timer);
    if (state.playing) {
      if (state.cursor >= 59) state.cursor = -1;
      state.timer = setInterval(() => {
        if (state.cursor >= 59) { state.playing = false; clearInterval(state.timer); }
        else state.cursor++;
        render();
      }, 650);
    }
    render();
  };
  document.querySelectorAll('.strip i').forEach((el) => el.onclick = () => go(Number(el.dataset.step)));
}

function screenArena() {
  const log = duel();
  $('#app').innerHTML = `
    <div class="controls">
      <label>Bot A<select id="sel-a">${botOptions(state.botAId)}</select></label>
      <label>Bot B<select id="sel-b">${botOptions(state.botBId)}</select></label>
      <label>Seed<input type="text" id="inp-seed" value="${esc(state.seed)}" size="14"></label>
      <button class="btn primary" id="btn-new">↻ New duel</button>
      <button class="btn" id="btn-random">🎲 Random seed</button>
      <span style="color:var(--mut);font-weight:700">Same seed + same bots = identical log, every time.</span>
    </div>
    ${duelView(log, state.cursor, false)}${transport()}`;
  $('#sel-a').onchange = (e) => { state.botAId = e.target.value; state.cursor = -1; render(); };
  $('#sel-b').onchange = (e) => { state.botBId = e.target.value; state.cursor = -1; render(); };
  $('#btn-new').onclick = () => { state.seed = $('#inp-seed').value.trim() || 'arena-42'; state.cursor = -1; render(); };
  $('#btn-random').onclick = () => { state.seed = 'seed-' + Math.floor(Math.random() * 100000); state.cursor = -1; render(); };
  bindTransport();
}

function screenReplay() {
  const log = state.replayLog || duel();
  $('#app').innerHTML = `
    <h1 class="screen">⏪ Replay — reopen any duel from its seed</h1>
    <div class="sub">Step order by order; every order says <b>why</b> it was won or lost. Verify: seed + hash below must match the live duel.</div>
    <div class="controls">
      <label>Bot A<select id="sel-a">${botOptions(state.botAId)}</select></label>
      <label>Bot B<select id="sel-b">${botOptions(state.botBId)}</select></label>
      <label>Seed<input type="text" id="inp-seed" value="${esc(state.seed)}" size="14"></label>
      <button class="btn primary" id="btn-load">Open replay</button>
      <button class="btn" id="btn-export">⬇ Export log JSON</button>
      ${state.replayLog ? '<span class="msg ok">Showing imported log (hash verified ✓)</span>' : ''}
    </div>
    ${duelView(log, state.cursor, true)}${transport()}`;
  $('#sel-a').onchange = (e) => { state.botAId = e.target.value; state.replayLog = null; render(); };
  $('#sel-b').onchange = (e) => { state.botBId = e.target.value; state.replayLog = null; render(); };
  $('#btn-load').onclick = () => { state.seed = $('#inp-seed').value.trim() || 'arena-42'; state.replayLog = null; state.cursor = 0; render(); };
  $('#btn-export').onclick = () => downloadDuelLogJson(log);
  bindTransport();
}

function screenLeague() {
  const seeds = ['league-1', 'league-2', 'league-3'];
  const { table } = runRoundRobinLeague(bots, seeds);
  $('#app').innerHTML = `
    <h1 class="screen">🏆 Leaderboard — round-robin of all built-in bots</h1>
    <div class="sub">Every pair duels on seeds ${seeds.join(', ')}; each duel plays both seat orders. League points: 3 per win, 1 per draw.</div>
    <table><tr><th>#</th><th>Bot</th><th class="num">Played</th><th class="num">Wins</th><th class="num">Draws</th>
      <th class="num">Losses</th><th class="num">League pts</th><th class="num">Avg score</th></tr>
    ${table.map((r, i) => `<tr><td class="rank">${i + 1}</td>
      <td><span class="dot" style="background:${r.bot.color}"></span><b>${esc(botLabel(r.bot))}</b>
      <div style="color:var(--mut);font-size:13.5px">${esc(r.bot.tagline)}</div></td>
      <td class="num">${r.played}</td><td class="num">${r.wins}</td><td class="num">${r.draws}</td>
      <td class="num">${r.losses}</td><td class="num"><b style="font-size:26px">${r.points}</b></td>
      <td class="num">${r.avgScore.toFixed(1)}</td></tr>`).join('')}
    </table>
    <div class="devstrip">&lt;/&gt; <b>Developer:</b> a bot is <code>bidForOrder(visibleState) → integer bid | null</code> —
      full interface, JSON log export/import and a custom-bot builder on the Developer tab.</div>`;
}

function screenCompare() {
  const opponents = ['sprint', 'marge', 'zufall-fix'].map(bot);
  const seeds = ['cmp-1', 'cmp-2'];
  const cmp = compareBotVersions(bot(state.compareX), bot(state.compareY), opponents, seeds);
  const maxAbs = Math.max(1, ...cmp.perOpponent.map((r) => Math.abs(r.diff)));
  $('#app').innerHTML = `
    <h1 class="screen">⇄ Version comparison — same opponents, same seeds</h1>
    <div class="sub">Did the new version actually get better? Both versions face Sprint, Marge and Zufall-fix on seeds ${seeds.join(', ')}.</div>
    <div class="controls">
      <label>Version X (old)<select id="sel-x">${botOptions(state.compareX)}</select></label>
      <label>Version Y (new)<select id="sel-y">${botOptions(state.compareY)}</select></label>
      <div style="margin-left:auto;text-align:right"><small style="color:var(--mut);font-weight:800">TOTAL SCORE DIFFERENCE (Y − X)</small>
      <div class="bigdiff" style="color:${cmp.totalDiff >= 0 ? 'var(--green)' : '#ff8a8a'}">${cmp.totalDiff >= 0 ? '+' : ''}${cmp.totalDiff}</div></div>
    </div>
    <table><tr><th>Opponent</th><th class="num">${esc(botLabel(cmp.botX))} score</th><th class="num">${esc(botLabel(cmp.botY))} score</th>
      <th>Difference</th><th class="num">Duels won X → Y</th><th class="num">Changed orders</th></tr>
    ${cmp.perOpponent.map((r) => `<tr><td><span class="dot" style="background:${r.opponent.color}"></span><b>${esc(botLabel(r.opponent))}</b></td>
      <td class="num">${r.xScore}</td><td class="num"><b>${r.yScore}</b></td>
      <td><div class="diffbar"><i class="${r.diff < 0 ? 'neg' : ''}" style="width:${Math.round(Math.abs(r.diff) / maxAbs * 100)}%"></i></div>
      <b style="color:${r.diff >= 0 ? 'var(--green)' : '#ff8a8a'}">${r.diff >= 0 ? '+' : ''}${r.diff}</b></td>
      <td class="num">${r.xWins} → ${r.yWins}</td><td class="num">${r.changedOrders.length}</td></tr>`).join('')}
    </table>
    <div class="panel" style="margin-top:14px"><h3>Orders where the result changed (${cmp.changedCount}) — X result → Y result</h3>
      <div class="chips">${cmp.perOpponent.flatMap((r) => r.changedOrders.slice(0, 14).map((c) =>
        `<span class="chip">vs ${esc(r.opponent.name)} · ${esc(c.seed)} L${c.leg} #${c.orderIndex + 1} (size ${c.size}, ceil ${c.ceiling}): ${esc(c.x)} → <b>${esc(c.y)}</b></span>`)).join('')}
      </div></div>`;
  $('#sel-x').onchange = (e) => { state.compareX = e.target.value; render(); };
  $('#sel-y').onchange = (e) => { state.compareY = e.target.value; render(); };
}

function screenDeveloper() {
  const log = duel();
  $('#app').innerHTML = `
    <h1 class="screen">&lt;/&gt; Developer — bot interface &amp; duel-log JSON</h1>
    <div class="sub">Write a bot as one function. It sees only the order and its own capacity — never the rival's bid.</div>
    <div class="grid2">
      <div class="panel"><h3>Bot interface (bot-interface.js)</h3>
<pre>import { defineBot, legalBidOrPass }
  from './bot-interface.js';

export const myBot = defineBot({
  id: 'my-bot', name: 'MyBot', version: 'v1',
  tagline: 'What my strategy does',
  // visibleState: { seed, leg, seat, orderIndex,
  //   ordersLeft, orderSize, ceiling, cost,
  //   ownCapacity, ownScore }
  bidForOrder(s) {
    // return an integer bid, or null to pass.
    // Valid: cost &lt; bid &lt;= ceiling,
    // and ownCapacity &gt;= orderSize.
    return legalBidOrPass(s.cost + 2 * s.orderSize, s);
  },
});</pre>
        <h3 style="margin-top:14px">Build a custom bot (no code needed)</h3>
        <div class="controls" style="margin:0">
          <label>Name<input type="text" id="cb-name" value="MyBot" size="10"></label>
          <label>Margin / unit<input type="number" id="cb-margin" value="2" min="1" max="6" style="width:80px"></label>
          <label>Reserve capacity<input type="number" id="cb-reserve" value="0" min="0" max="18" style="width:90px"></label>
          <button class="btn primary" id="cb-add">Add bot to arena</button>
        </div>
        <div class="msg ${state.devErr ? 'err' : 'ok'}">${esc(state.devMsg)}</div>
      </div>
      <div class="panel"><h3>Duel-log export / import (hash-verified)</h3>
        <div style="color:var(--mut);margin-bottom:8px">Current duel: seed <b>${esc(log.seed)}</b> · hash <b>#${log.hash}</b> ·
        ${esc(botLabel(bot(log.botA.id)))} vs ${esc(botLabel(bot(log.botB.id)))}</div>
        <textarea id="log-json">${esc(exportDuelLogJson(log))}</textarea>
        <div class="controls" style="margin-top:10px">
          <button class="btn" id="btn-dl">⬇ Download JSON</button>
          <button class="btn primary" id="btn-import">Import &amp; replay</button>
        </div>
        <div class="msg ${state.devErr ? 'err' : 'ok'}" id="import-msg"></div>
      </div>
    </div>`;
  $('#btn-dl').onclick = () => downloadDuelLogJson(log);
  $('#btn-import').onclick = () => {
    const res = importDuelLogJson($('#log-json').value);
    if (!res.ok) { $('#import-msg').textContent = '✗ ' + res.error; $('#import-msg').className = 'msg err'; return; }
    state.replayLog = res.log; state.seed = res.log.seed; state.cursor = 0; state.screen = 'replay'; render();
  };
  $('#cb-add').onclick = () => {
    const name = $('#cb-name').value.trim() || 'MyBot';
    const margin = Number($('#cb-margin').value) || 2;
    const reserve = Number($('#cb-reserve').value) || 0;
    const id = 'custom-' + name.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-' + bots.length;
    bots.push(defineBot({
      id, name, version: 'custom', color: '#e879f9',
      tagline: `Custom bot: margin ${margin}/unit, keeps ${reserve} capacity in reserve.`,
      bidForOrder(s) {
        if (s.ordersLeft > 5 && s.ownCapacity - s.orderSize < reserve) return null;
        return legalBidOrPass(COST_PER_UNIT * s.orderSize + margin * s.orderSize, s);
      },
    }));
    state.botAId = id; state.devErr = false;
    state.devMsg = `✓ ${name} added and selected as Bot A — open Arena or Leaderboard to test it.`;
    render();
  };
}

const screens = { arena: screenArena, replay: screenReplay, league: screenLeague, compare: screenCompare, developer: screenDeveloper };
function render() {
  document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.screen === state.screen));
  (screens[state.screen] || screenArena)();
}
document.querySelectorAll('#tabs button').forEach((b) => b.onclick = () => {
  state.screen = b.dataset.screen; state.playing = false; clearInterval(state.timer); render();
});
render();
