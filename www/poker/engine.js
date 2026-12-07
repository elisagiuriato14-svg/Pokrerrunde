/* Texas Hold'em Regel-Engine (rein, ohne DOM). Läuft im Browser des Gastgebers und in Node-Tests. */
(function (root) {
  const R = '23456789TJQKA', S = 'shdc';
  const NAMES = ['Höchste Karte', 'Paar', 'Zwei Paare', 'Drilling', 'Straße', 'Flush', 'Full House', 'Vierling', 'Straight Flush'];
  const STREETS = ['preflop', 'flop', 'turn', 'river'];

  function newDeck(rand) {
    const d = [];
    for (const r of R) for (const s of S) d.push(r + s);
    for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; }
    return d;
  }

  function eval5(cs) {
    const v = cs.map(c => R.indexOf(c[0]) + 2).sort((a, b) => b - a);
    const fl = cs.every(c => c[1] === cs[0][1]);
    let st = 0;
    if (new Set(v).size === 5) { if (v[0] - v[4] === 4) st = v[0]; else if (v[0] === 14 && v[1] === 5) st = 5; }
    const cnt = {}; v.forEach(x => cnt[x] = (cnt[x] || 0) + 1);
    const g = Object.entries(cnt).map(([k, n]) => [n, +k]).sort((a, b) => b[0] - a[0] || b[1] - a[1]);
    let cat, ks;
    if (st && fl) { cat = 8; ks = [st]; }
    else if (g[0][0] === 4) { cat = 7; ks = [g[0][1], g[1][1]]; }
    else if (g[0][0] === 3 && g[1][0] === 2) { cat = 6; ks = [g[0][1], g[1][1]]; }
    else if (fl) { cat = 5; ks = v; }
    else if (st) { cat = 4; ks = [st]; }
    else if (g[0][0] === 3) { cat = 3; ks = g.map(x => x[1]); }
    else if (g[0][0] === 2 && g[1][0] === 2) { cat = 2; ks = g.map(x => x[1]); }
    else if (g[0][0] === 2) { cat = 1; ks = g.map(x => x[1]); }
    else { cat = 0; ks = v; }
    let sc = cat;
    for (let i = 0; i < 5; i++) sc = sc * 15 + (ks[i] || 0);
    return { score: sc, cat, name: cat === 8 && st === 14 ? 'Royal Flush' : NAMES[cat] };
  }

  function best(cards) {
    let b = null; const n = cards.length;
    const go = (start, pick) => {
      if (pick.length === 5) { const e = eval5(pick); if (!b || e.score > b.score) { b = e; b.cards = pick.slice(); } return; }
      for (let i = start; i < n; i++) { pick.push(cards[i]); go(i + 1, pick); pick.pop(); }
    };
    go(0, []);
    return b;
  }

  const live = p => p.inHand && !p.folded;
  const canAct = p => live(p) && !p.allIn;
  function nextIdx(st, i, pred) {
    const n = st.seats.length;
    for (let k = 1; k <= n; k++) { const j = (((i + k) % n) + n) % n; if (pred(st.seats[j])) return j; }
    return -1;
  }
  function put(p, amt) { amt = Math.max(0, Math.min(amt, p.chips)); p.chips -= amt; p.bet += amt; p.total += amt; if (p.chips === 0) p.allIn = true; return amt; }
  function log(st, t) { st.log.push(t); st.logN = (st.logN || 0) + 1; if (st.log.length > 30) st.log.shift(); }
  const potOf = st => st.seats.reduce((s, p) => s + (p.total || 0), 0);
  const needs = st => p => canAct(p) && (!p.acted || p.bet < st.cur);

  function newTable(cfg) {
    return { v: 1, phase: 'lobby', handNo: 0, dealer: -1, cfg: Object.assign({ start: 1000, sb: 10, bb: 20 }, cfg || {}), seats: [], board: [], cur: 0, minRaise: 0, turn: -1, pot: 0, winners: null, log: [] };
  }

  function addSeat(st, id, name, chips) {
    if (st.seats.some(p => p.id === id)) return true;
    if (st.seats.length >= 8) return false;
    st.seats.push({ id, name, chips, bet: 0, total: 0, inHand: false, folded: false, allIn: false, acted: false, away: false, show: null, last: '', won: 0, hand: '' });
    return true;
  }

  function removeSeat(st, id) {
    const i = st.seats.findIndex(p => p.id === id);
    if (i < 0) return;
    if (STREETS.includes(st.phase) && st.seats[i].inHand) { st.seats[i].away = true; return; }
    st.seats.splice(i, 1);
    if (i <= st.dealer) st.dealer--;
  }

  function startHand(st, rand) {
    const el = st.seats.filter(p => p.chips > 0 && !p.away);
    if (el.length < 2) return { error: 'Mindestens 2 Spieler mit Chips nötig' };
    const deck = newDeck(rand || Math.random);
    st.handNo++;
    st.seats.forEach(p => Object.assign(p, { inHand: p.chips > 0 && !p.away, folded: false, allIn: false, bet: 0, total: 0, acted: false, show: null, last: '', won: 0, hand: '' }));
    st.board = []; st.winners = null;
    st.dealer = nextIdx(st, st.dealer, p => p.inHand);
    const sbI = el.length === 2 ? st.dealer : nextIdx(st, st.dealer, p => p.inHand);
    const bbI = nextIdx(st, sbI, p => p.inHand);
    const s = st.seats[sbI], b = st.seats[bbI];
    put(s, st.cfg.sb); s.last = 'Small Blind';
    put(b, st.cfg.bb); b.last = 'Big Blind';
    st.cur = st.cfg.bb; st.minRaise = st.cfg.bb;
    const holes = {}; let pos = 0;
    st.seats.forEach(p => { if (p.inHand) holes[p.id] = [deck[pos++], deck[pos++]]; });
    const sec = { hand: st.handNo, deck, pos, holes };
    st.phase = 'preflop';
    log(st, 'Hand #' + st.handNo + ' – Geber: ' + st.seats[st.dealer].name);
    st.turn = nextIdx(st, bbI, needs(st));
    progress(st, sec);
    return { sec };
  }

  function roundDone(st) {
    const a = st.seats.filter(canAct);
    if (a.length === 0) return true;
    if (a.length === 1 && a[0].bet >= st.cur) return true;
    return !a.some(needs(st));
  }

  function nextStreet(st, sec) {
    st.seats.forEach(p => { p.bet = 0; p.acted = false; });
    st.cur = 0; st.minRaise = st.cfg.bb;
    sec.pos++; // Brennkarte
    const n = st.phase === 'preflop' ? 3 : 1;
    for (let i = 0; i < n; i++) st.board.push(sec.deck[sec.pos++]);
    st.phase = STREETS[STREETS.indexOf(st.phase) + 1];
    st.turn = nextIdx(st, st.dealer, canAct);
  }

  function finish(st) {
    st.seats.forEach(p => { p.bet = 0; });
    st.turn = -1; st.phase = 'done'; st.cur = 0;
  }

  function progress(st, sec) {
    for (;;) {
      st.pot = potOf(st);
      const L = st.seats.filter(live);
      if (L.length === 1) {
        const w = L[0], pot = potOf(st);
        w.chips += pot; w.won = pot;
        st.winners = [{ ids: [w.id], amount: pot, hand: '' }];
        log(st, w.name + ' gewinnt ' + pot + ' (alle anderen ausgestiegen)');
        st.seats.forEach(p => { p.total = 0; });
        st.pot = 0; finish(st); return;
      }
      if (!roundDone(st)) return;
      if (st.phase === 'river') { showdown(st, sec); return; }
      nextStreet(st, sec);
    }
  }

  function showdown(st, sec) {
    const L = st.seats.filter(live);
    L.forEach(p => { p.show = sec.holes[p.id]; const e = best(p.show.concat(st.board)); p.score = e.score; p.hand = e.name; });
    const levels = [...new Set(st.seats.filter(p => p.total > 0).map(p => p.total))].sort((a, b) => a - b);
    let prev = 0, carry = 0; st.winners = [];
    const order = []; for (let k = 1; k <= st.seats.length; k++) order.push(st.seats[(st.dealer + k) % st.seats.length]);
    for (const lv of levels) {
      let amt = carry; carry = 0;
      st.seats.forEach(p => { amt += Math.max(0, Math.min(p.total, lv) - prev); });
      const el = L.filter(p => p.total >= lv);
      prev = lv;
      if (!el.length) { carry = amt; continue; }
      const top = Math.max(...el.map(p => p.score));
      const ws = order.filter(p => el.includes(p) && p.score === top);
      const share = Math.floor(amt / ws.length); let rest = amt - share * ws.length;
      ws.forEach(p => { const g = share + (rest-- > 0 ? 1 : 0); p.chips += g; p.won += g; });
      const prevW = st.winners.find(w => w.ids.join() === ws.map(p => p.id).join());
      if (prevW) prevW.amount += amt; else st.winners.push({ ids: ws.map(p => p.id), amount: amt, hand: ws[0].hand });
    }
    if (carry) { const w = st.winners[st.winners.length - 1]; const p = st.seats.find(x => x.id === w.ids[0]); p.chips += carry; p.won += carry; w.amount += carry; }
    st.winners.forEach(w => log(st, w.ids.map(id => st.seats.find(p => p.id === id).name).join(' & ') + ' gewinnt ' + w.amount + ' mit ' + w.hand));
    st.seats.forEach(p => { p.total = 0; delete p.score; });
    st.pot = 0; finish(st);
  }

  function act(st, sec, id, a) {
    if (!STREETS.includes(st.phase)) return { error: 'Keine Hand läuft' };
    const p = st.seats[st.turn];
    if (!p || p.id !== id) return { error: 'Du bist nicht am Zug' };
    const toCall = st.cur - p.bet;
    let type = a.type;
    if (type === 'allin') {
      if (p.bet + p.chips > st.cur) { type = 'raise'; a = { type, amount: p.bet + p.chips, force: true }; } else type = 'call';
    }
    if (type === 'call' && toCall <= 0) type = 'check';
    if (type === 'fold') { p.folded = true; p.last = 'Fold'; }
    else if (type === 'check') { if (toCall > 0) return { error: 'Check nicht möglich' }; p.last = 'Check'; }
    else if (type === 'call') { const x = put(p, toCall); p.last = p.allIn ? 'All-in ' + p.bet : 'Call ' + x; }
    else if (type === 'raise') {
      const max = p.bet + p.chips;
      let to = Math.floor(Number(a.amount) || 0);
      if (to >= max) to = max;
      if (to <= st.cur) return { error: 'Erhöhung muss über ' + st.cur + ' liegen' };
      const inc = to - st.cur;
      if (inc < st.minRaise && to < max) return { error: 'Mindestens auf ' + (st.cur + st.minRaise) + ' erhöhen' };
      const wasBet = st.cur === 0;
      put(p, to - p.bet);
      if (inc >= st.minRaise) st.minRaise = inc;
      st.cur = to;
      st.seats.forEach(q => { if (q !== p) q.acted = false; });
      p.last = p.allIn ? 'All-in ' + to : (wasBet ? 'Setzt ' : 'Erhöht auf ') + to;
    } else return { error: 'Unbekannte Aktion' };
    p.acted = true;
    log(st, p.name + ': ' + p.last);
    st.turn = nextIdx(st, st.turn, needs(st));
    progress(st, sec);
    return { ok: true };
  }

  const api = { newTable, addSeat, removeSeat, startHand, act, best, eval5, newDeck, potOf, STREETS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.PokerEngine = api;
})(this);
