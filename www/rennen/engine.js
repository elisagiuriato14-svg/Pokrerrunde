/* Tierrennen-Logik (läuft beim Gastgeber, auch in Node testbar).
   Das Rennen wird live Schritt für Schritt gewürfelt (nichts steht vorher fest).
   Quoten = 90 % / Wahrscheinlichkeit, geschätzt mit vielen Probe-Rennen ab dem aktuellen Stand. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RennEngine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const L = 1000;          // Streckenlänge
  const BASE = 9;          // Grundtempo pro Schritt
  const TICK = 250;        // ms pro Schritt
  const N = 8;             // Tiere pro Rennen
  const MARGIN = 0.9;      // Auszahlungsanteil
  const CLOSE = 0.8;       // Wetten schliessen, wenn das führende Tier 80 % geschafft hat
  const AMOUNTS = [10, 25, 50, 100, 250];
  const BET_SECS = 30;     // Countdown nach der ersten Wette
  const DONE_SECS = 14;    // Ergebnis-Anzeige, dann nächstes Rennen

  // Tiere mit Macken. sp(f) = Tempo-Faktor je nach Fortschritt f (0..1), nz = Zufallsstärke, ev = Macke
  const ANIMALS = [
    { k: 'gepard', sc: 1.017, e: '🐆', n: 'Gepard Gustav', q: 'Rast los, geht hinten raus die Puste aus', sp: f => 1.2 - 0.38 * f, nz: .12 },
    { k: 'kamel', sc: 1.039, e: '🐪', n: 'Kamel Karl', q: 'Startet gemütlich, wird immer schneller', sp: f => 0.86 + 0.26 * f, nz: .1 },
    { k: 'schnecke', sc: 0.981, e: '🐌', n: 'Schnecke Susi', q: 'Kriecht, bis der Schleim-Turbo zündet', sp: () => 0.8, nz: .06, ev: { p: .016, len: [10, 16], m: 2.4, txt: 'zündet den Schleim-Turbo! 🚀', ic: '🚀' } },
    { k: 'kuh', sc: 1.003, e: '🐄', n: 'Kuh Rosa', q: 'Schnell, bleibt aber gern zum Grasen stehen', sp: () => 1.07, nz: .1, ev: { p: .012, len: [5, 10], m: 0, txt: 'bleibt stehen und grast. 🌱', ic: '🌱' } },
    { k: 'hase', sc: 0.963, e: '🐇', n: 'Hase Hoppel', q: 'Der Schnellste, wenn er nicht einschläft', sp: () => 1.12, nz: .1, ev: { p: .011, len: [9, 15], m: 0, txt: 'macht ein Nickerchen. 💤', ic: '💤' } },
    { k: 'schildkroete', sc: 1.05, e: '🐢', n: 'Schildkröte Trudi', q: 'Immer gleich, nie eine Überraschung', sp: () => 0.985, nz: .02 },
    { k: 'kaenguru', sc: 0.944, e: '🦘', n: 'Känguru Kurt', q: 'Hüpft völlig unberechenbar', sp: () => 1.0, nz: .55 },
    { k: 'ente', sc: 0.969, e: '🦆', n: 'Ente Erna', q: 'Watschelt, bis Rückenwind kommt', sp: () => 0.96, nz: .1, ev: { p: .02, len: [6, 9], m: 1.7, txt: 'erwischt Rückenwind! 🌬️', ic: '🌬️' } },
    { k: 'schwein', sc: 1.01, e: '🐖', n: 'Schwein Paul', q: 'Flott, aber Schlamm ist unwiderstehlich', sp: () => 1.05, nz: .1, ev: { p: .009, len: [8, 12], m: .2, txt: 'suhlt sich im Schlamm. 🟤', ic: '🟤' } },
    { k: 'lama', sc: 1.017, e: '🦙', n: 'Lama Lolo', q: 'Spuckt den Vordermann an', sp: () => 0.99, nz: .1, ev: { p: .014, len: [4, 6], m: 1, spit: true, txt: 'spuckt', ic: '💦' } },
    { k: 'geiss', sc: 1.014, e: '🐐', n: 'Geiss Heidi', q: 'Zäh und solide, ohne Macken', sp: () => 1.0, nz: .14 },
    { k: 'huhn', sc: 0.988, e: '🐓', n: 'Huhn Hilde', q: 'Flattert manchmal wild nach vorn', sp: () => 0.93, nz: .2, ev: { p: .02, len: [3, 5], m: 2.2, txt: 'flattert los! 🪶', ic: '🪶' } },
  ];
  const BYK = Object.fromEntries(ANIMALS.map(a => [a.k, a]));

  function newRoom(cfg) { return { cfg: Object.assign({ start: 1000 }, cfg || {}), players: [], feed: [], feedN: 0, race: null, raceNo: 0, history: [] }; }
  function addPlayer(st, id, name, chips) {
    if (st.players.find(p => p.id === id)) return false;
    if (st.players.length >= 16) return false;
    st.players.push({ id, name, chips, net: 0, rebuys: 0, wins: 0 });
    return true;
  }
  function push(st, e) { st.feed.push(e); st.feedN++; if (st.feed.length > 50) st.feed.shift(); }

  /* ---------- Simulation ---------- */
  function runnerSim(r) { return { pos: r.pos, m: r.m, ev: r.ev, evm: r.evm, fin: r.fin }; }
  // Ein Schritt für alle. rs: Läufer [{k, form, pos, m, ev, evm, fin}], t: Zielzähler. Gibt Ereignisse zurück.
  function step(rs, rand, order, events) {
    for (let i = 0; i < rs.length; i++) {
      const r = rs[i]; if (r.fin) continue;
      const a = BYK[r.k];
      r.m = 0.95 * r.m + 0.05 * (rand() * 2 - 1) * (a.nz * 4 + 1.2);
      let mult = a.sp(r.pos / L) * a.sc * r.form * (1 + r.m);
      if (r.ev > 0) { r.ev--; mult *= r.evm; }
      else if (a.ev && rand() < a.ev.p && r.pos > 40 && r.pos < L - 60) {
        const e = a.ev, len = e.len[0] + Math.floor(rand() * (e.len[1] - e.len[0] + 1));
        if (e.spit) {
          let tgt = -1, best = 1e9;
          for (let j = 0; j < rs.length; j++) { const d = rs[j].pos - r.pos; if (j !== i && !rs[j].fin && d > 0 && d < 80 && d < best) { best = d; tgt = j; } }
          if (tgt >= 0) { rs[tgt].ev = len; rs[tgt].evm = 0; if (events) events.push({ i, k: r.k, txt: e.txt, tgt, ic: e.ic }); }
        } else { r.ev = len; r.evm = e.m; if (events) events.push({ i, k: r.k, txt: e.txt, ic: e.ic }); }
      }
      r.pos += Math.max(0, BASE * mult);
      if (r.pos >= L) { r.fin = true; r.over = r.pos - L; }
    }
    // Zieleinlauf in diesem Schritt: wer weiter drüber ist, war schneller
    const nf = rs.map((r, i) => i).filter(i => rs[i].fin && !order.includes(i)).sort((x, y) => rs[y].over - rs[x].over);
    order.push(...nf);
  }
  function newRace(st, rand) {
    const pool = ANIMALS.map(a => a.k);
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    const runners = pool.slice(0, N).map(k => ({ k, form: +(0.94 + rand() * 0.12).toFixed(3), pos: 0, m: 0, ev: 0, evm: 1, fin: false, over: 0 }));
    st.raceNo++;
    st.race = { no: st.raceNo, phase: 'bet', deadline: null, runners, order: [], ticks: 0, bets: [], open: true, odds: null, lastEv: [] };
    st.race.odds = estimate(st.race, Math.random, 4000);
    return st.race;
  }
  // Wahrscheinlichkeiten per Probe-Rennen ab dem aktuellen Stand
  function estimate(race, rand, sims) {
    const n = race.runners.length, win = new Array(n).fill(0), plc = new Array(n).fill(0), pair = {};
    for (let s = 0; s < sims; s++) {
      const rs = race.runners.map(r => Object.assign({}, r)), order = race.order.slice();
      let g = 0;
      while (order.length < Math.min(3, n) && g++ < 600) step(rs, rand, order, null);
      win[order[0]]++; for (let j = 0; j < 3; j++) plc[order[j]]++;
      const key = order[0] + '-' + order[1]; pair[key] = (pair[key] || 0) + 1;
    }
    const od = p => { p = Math.max(p, 1 / sims); // nie gesehen: höchstens Maximalquote
      const o = Math.floor(MARGIN / p * 10) / 10; return o < 1.1 ? 0 : Math.min(o, 250); };
    const res = { win: win.map(c => od(c / sims)), plc: plc.map(c => od(c / sims)), pair: {} };
    for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) if (a !== b) {
      // seltene Paare bekommen die Maximalquote (250×)
      res.pair[a + '-' + b] = od((pair[a + '-' + b] || 0) / sims);
    }
    return res;
  }
  function oddsFor(race, kind, a, b) {
    if (!race.odds) return 0;
    if (kind === 'win') return race.odds.win[a] || 0;
    if (kind === 'plc') return race.odds.plc[a] || 0;
    if (kind === 'pair') return race.odds.pair[a + '-' + b] || 0;
    return 0;
  }
  function bet(st, id, kind, a, b, amt, now) {
    const race = st.race, p = st.players.find(q => q.id === id);
    if (!p) return { error: 'Du sitzt nicht im Raum' };
    if (!race || !race.open || race.phase === 'done') return { error: 'Die Wetten sind geschlossen' };
    a = +a; b = +b; amt = +amt;
    if (!AMOUNTS.includes(amt)) return { error: 'Ungültiger Einsatz' };
    if (!['win', 'plc', 'pair'].includes(kind)) return { error: 'Ungültige Wettart' };
    const n = race.runners.length;
    if (!(a >= 0 && a < n) || (kind === 'pair' && (!(b >= 0 && b < n) || a === b))) return { error: 'Ungültige Auswahl' };
    const o = oddsFor(race, kind, a, kind === 'pair' ? b : null);
    if (!o) return { error: 'Für diese Wette gibt es gerade keine Quote' };
    if (p.chips < amt) return { error: 'Nicht genug Chips' };
    p.chips -= amt;
    const bt = { id, name: p.name, kind, a, b: kind === 'pair' ? b : null, amt, o, live: race.phase === 'race' };
    race.bets.push(bt);
    if (race.phase === 'bet' && !race.deadline) race.deadline = (now || Date.now()) + BET_SECS * 1000;
    push(st, { bet: true, name: p.name, id, kind, a, b: bt.b, amt, o, live: bt.live, ks: race.runners.map(r => r.k) });
    return { bet: bt };
  }
  function startRace(st) { const r = st.race; if (!r || r.phase !== 'bet') return false; r.phase = 'race'; r.deadline = null; return true; }
  // Ein Renn-Schritt beim Gastgeber. Gibt true zurück, wenn das Rennen gerade fertig wurde.
  function tick(st, rand, sims) {
    const r = st.race; if (!r || r.phase !== 'race') return false;
    const evs = [];
    step(r.runners, rand, r.order, evs);
    r.ticks++;
    if (evs.length) r.lastEv = evs.map(e => Object.assign({ t: r.ticks }, e));
    const lead = Math.max(...r.runners.map(x => x.pos));
    if (r.open && lead >= CLOSE * L) { r.open = false; r.odds = null; }
    else if (r.open && sims && (r.ticks % 4 === 0 || evs.length)) r.odds = estimate(r, Math.random, sims);
    if (r.order.length === r.runners.length || r.ticks > 1500) { settle(st); return true; }
    return false;
  }
  function settle(st) {
    const r = st.race; r.phase = 'done'; r.open = false; r.odds = null;
    // Nachzügler (Notbremse) nach Position einreihen
    r.runners.map((x, i) => i).filter(i => !r.order.includes(i)).sort((x, y) => r.runners[y].pos - r.runners[x].pos).forEach(i => r.order.push(i));
    const o = r.order, res = {};
    for (const bt of r.bets) {
      const hit = bt.kind === 'win' ? o[0] === bt.a : bt.kind === 'plc' ? o.indexOf(bt.a) < 3 : (o[0] === bt.a && o[1] === bt.b);
      bt.win = hit ? Math.floor(bt.amt * bt.o) : 0;
      const p = st.players.find(q => q.id === bt.id);
      if (p) { p.chips += bt.win; p.net += bt.win - bt.amt; if (hit) p.wins++; }
      res[bt.id] = (res[bt.id] || 0) + bt.win - bt.amt;
    }
    r.result = res; r.doneAt = Date.now();
    st.history.unshift({ no: r.no, top: o.slice(0, 3).map(i => r.runners[i].k) }); st.history = st.history.slice(0, 8);
    push(st, { result: true, no: r.no, top: o.slice(0, 3).map(i => r.runners[i].k) });
    for (const [id, d] of Object.entries(res)) { const p = st.players.find(q => q.id === id); if (p && d) push(st, { pay: true, name: p.name, id, d }); }
  }
  function rebuy(st, id) {
    const p = st.players.find(q => q.id === id);
    const open = st.race && st.race.phase !== 'done' && st.race.bets.some(b => b.id === id);
    if (!p || p.chips >= 10 || open) return false;
    p.chips += st.cfg.start; p.rebuys++;
    push(st, { rebuy: true, name: p.name, id });
    return true;
  }
  return { L, TICK, N, AMOUNTS, BET_SECS, DONE_SECS, CLOSE, MARGIN, ANIMALS, BYK, newRoom, addPlayer, newRace, estimate, oddsFor, bet, startRace, tick, settle, rebuy, step };
});
