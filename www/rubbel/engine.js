/* Rubbellos-Logik (läuft beim Gastgeber, auch in Node testbar).
   Gewinnplan nach der Vorlage: 3× gleiches Zeichen gewinnt. Erwartete Rückgabe 98 %. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RubbelEngine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  // [Zeichen, Multiplikator, Wahrscheinlichkeit]
  const SY = [['7', 20, .02], ['★', 5, .04], ['♦', 2, .08], ['♥', 1.5, .08], ['♣', 1, .10]];
  const PRICES = [10, 25, 50, 100];
  const AUTO_MS = 120000; // offene Lose werden nach 2 Minuten automatisch aufgedeckt

  function newRoom(cfg) { return { cfg: Object.assign({ start: 1000 }, cfg || {}), players: [], feed: [], feedN: 0, tickets: 0 }; }
  function addPlayer(st, id, name, chips) {
    if (st.players.find(p => p.id === id)) return false;
    if (st.players.length >= 12) return false;
    st.players.push({ id, name, chips, open: false, last: null, bought: 0, best: 0, net: 0, rebuys: 0 });
    return true;
  }
  function makeTicket(rand) {
    let x = rand(), win = null;
    for (const s of SY) { if (x < s[2]) { win = s; break; } x -= s[2]; }
    const cells = [], cnt = {};
    if (win) { cells.push(win[0], win[0], win[0]); cnt[win[0]] = 3; }
    let guard = 0;
    while (cells.length < 9 && guard++ < 1000) {
      const s = SY[Math.floor(rand() * SY.length)][0];
      if ((cnt[s] || 0) < 2 && !(win && s === win[0])) { cells.push(s); cnt[s] = (cnt[s] || 0) + 1; }
    }
    for (let i = 8; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [cells[i], cells[j]] = [cells[j], cells[i]]; }
    return { grid: cells, sym: win ? win[0] : null, mult: win ? win[1] : 0 };
  }
  function push(st, e) { st.feed.push(e); st.feedN++; if (st.feed.length > 40) st.feed.shift(); }
  function buy(st, sec, id, price, rand, now) {
    const p = st.players.find(q => q.id === id); if (!p) return { error: 'Du sitzt nicht im Raum' };
    if (!PRICES.includes(price)) return { error: 'Ungültiger Lospreis' };
    if (sec.open[id]) return { error: 'Rubbel zuerst dein aktuelles Los frei' };
    if (p.chips < price) return { error: 'Nicht genug Chips für dieses Los' };
    const t = makeTicket(rand);
    st.tickets++;
    const tk = Object.assign({ tid: st.tickets, price, at: now || Date.now() }, t);
    p.chips -= price; p.open = true; p.bought++; p.openPrice = price;
    sec.open[id] = tk;
    return { ticket: tk };
  }
  function reveal(st, sec, id) {
    const tk = sec.open[id]; const p = st.players.find(q => q.id === id);
    if (!tk || !p) return { error: 'Kein offenes Los' };
    delete sec.open[id];
    const win = Math.floor(tk.price * tk.mult);
    p.chips += win; p.open = false; p.openPrice = 0; p.net += win - tk.price;
    if (win > p.best) p.best = win;
    p.last = { sym: tk.sym, win, price: tk.price, tid: tk.tid };
    push(st, { name: p.name, id, sym: tk.sym, win, price: tk.price, mult: tk.mult });
    return { win, ticket: tk };
  }
  function expire(st, sec, now) {
    const out = [];
    for (const [id, tk] of Object.entries(sec.open)) if (now - tk.at > AUTO_MS) out.push(reveal(st, sec, id));
    return out;
  }
  function rebuy(st, id) {
    const p = st.players.find(q => q.id === id);
    if (!p || p.chips >= 10 || p.open) return false;
    p.chips += st.cfg.start; p.rebuys++;
    push(st, { name: p.name, id, rebuy: true });
    return true;
  }
  return { SY, PRICES, AUTO_MS, newRoom, addPlayer, makeTicket, buy, reveal, expire, rebuy };
});
