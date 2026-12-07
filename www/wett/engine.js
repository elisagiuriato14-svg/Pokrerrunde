/* Wettbüro – Regel-Engine (rein, ohne DOM). Läuft im Browser des Gastgebers und in Node-Tests.
   Ablauf pro Runde: bet (Wetten) -> duel (zwei Spieler duellieren sich) -> result (Auszahlung). */
(function (root) {
  const TYPES = ['reaction', 'taps', 'estimate', 'stopwatch'];
  const NAMES = { reaction: 'Reaktionstest', taps: 'Schnelltippen', estimate: 'Schätzfrage', stopwatch: 'Stoppuhr auf 5,00 s' };
  const HOW = {
    reaction: 'Wer schneller tippt, sobald der Bildschirm grün wird. Zu früh getippt = verloren.',
    taps: 'Wer in 5 Sekunden öfter auf den Knopf tippt.',
    estimate: 'Wer mit seiner Schätzung näher an der richtigen Zahl liegt.',
    stopwatch: 'Wer die unsichtbare Uhr näher an 5,00 Sekunden stoppt.'
  };
  // Schätzfragen: [Frage, Antwort, Einheit]
  const QUESTIONS = [
    ['Wie viele Kantone hat die Schweiz?', 26, ''],
    ['Wie hoch ist das Matterhorn?', 4478, 'm'],
    ['Wie viele Knochen hat ein erwachsener Mensch?', 206, ''],
    ['Wie viele Tasten hat ein Klavier?', 88, ''],
    ['Wie viele Minuten hat eine Woche?', 10080, ''],
    ['Wie gross ist der Durchmesser der Erde?', 12742, 'km'],
    ['In welchem Jahr fiel die Berliner Mauer?', 1989, ''],
    ['In welchem Jahr wurde der Bundesbrief der Eidgenossen datiert?', 1291, ''],
    ['Wie viele Felder hat ein Schachbrett?', 64, ''],
    ['Wie viele Herzen hat ein Oktopus?', 3, ''],
    ['Wie hoch ist der Mount Everest?', 8849, 'm'],
    ['An wie viele Länder grenzt die Schweiz?', 5, ''],
    ['Wie lang ist ein Marathon?', 42195, 'm'],
    ['Wie viele Sekunden hat ein Tag?', 86400, ''],
    ['Wie viele Karten hat ein Jass-Kartenspiel?', 36, ''],
    ['Wie gross ist die Fläche der Schweiz?', 41285, 'km²'],
    ['In welchem Jahr landeten Menschen zum ersten Mal auf dem Mond?', 1969, ''],
    ['Wie viele Zähne hat ein Erwachsener mit Weisheitszähnen?', 32, ''],
    ['Wie viele Beine hat eine Spinne?', 8, ''],
    ['Wie lang ist der Gotthard-Basistunnel?', 57, 'km'],
    ['Wie viele Sterne hat die Flagge der EU?', 12, ''],
    ['Wie viele Tage hat ein Schaltjahr?', 366, ''],
    ['In welchem Jahr wurde der Schweizer Bundesstaat gegründet?', 1848, ''],
    ['Bei wie viel Grad Fahrenheit kocht Wasser auf Meereshöhe?', 212, '°F'],
    ['Wie weit ist der Mond im Durchschnitt von der Erde entfernt?', 384400, 'km'],
    ['Wie viele Spieler stehen bei einem Fussballteam auf dem Platz?', 11, ''],
    ['Wie viele Stunden hat ein Jahr (ohne Schaltjahr)?', 8760, ''],
    ['Wie viele Saiten hat eine normale Gitarre?', 6, ''],
    ['Wie viele Ecken hat ein Würfel?', 8, ''],
    ['Wie viele Planeten hat unser Sonnensystem?', 8, '']
  ];
  const BONUS = 0.1; // Anteil der verlorenen Einsätze für den Sieger des Duells
  const isDuelist = (st, id) => !!st.duel && (st.duel.a === id || st.duel.b === id);
  const log = (st, t) => { st.log.push(t); if (st.log.length > 30) st.log.shift(); };
  const nameOf = (st, id) => (st.players.find(p => p.id === id) || { name: '?' }).name;

  function newRoom(cfg) {
    return { game: 'wett', v: 1, phase: 'lobby', round: 0, cfg: Object.assign({ start: 1000, minBet: 10 }, cfg || {}), players: [], duel: null, bets: {}, scores: {}, raws: {}, result: null, log: [], seen: {} };
  }
  function addPlayer(st, id, name, chips) {
    if (st.players.some(p => p.id === id)) return true;
    if (st.players.length >= 8) return false;
    st.players.push({ id, name, chips, duels: 0, wins: 0, away: false });
    return true;
  }
  function removePlayer(st, id) {
    const i = st.players.findIndex(p => p.id === id);
    if (i < 0) return;
    if (st.phase === 'bet' || st.phase === 'duel') { st.players[i].away = true; return; }
    st.players.splice(i, 1);
  }

  function startRound(st, rand) {
    rand = rand || Math.random;
    const act = st.players.filter(p => !p.away);
    if (act.length < 3) return { error: 'Mindestens 3 Spieler nötig' };
    const pick = act.map(p => ({ p, k: p.duels + rand() })).sort((x, y) => x.k - y.k).slice(0, 2).map(x => x.p);
    if (rand() < 0.5) pick.reverse();
    pick.forEach(p => p.duels++);
    const type = TYPES[Math.floor(rand() * TYPES.length)];
    const duel = { a: pick[0].id, b: pick[1].id, type, name: NAMES[type], how: HOW[type] };
    const sec = { round: st.round + 1, answer: null };
    if (type === 'reaction') duel.delay = 1500 + Math.floor(rand() * 3000);
    if (type === 'taps') duel.ms = 5000;
    if (type === 'stopwatch') duel.target = 5000;
    if (type === 'estimate') { const q = QUESTIONS[Math.floor(rand() * QUESTIONS.length)]; duel.q = q[0]; duel.unit = q[2]; sec.answer = q[1]; }
    st.round++; st.phase = 'bet'; st.duel = duel; st.bets = {}; st.scores = {}; st.raws = {}; st.result = null;
    log(st, 'Runde ' + st.round + ': ' + pick[0].name + ' gegen ' + pick[1].name + ' (' + duel.name + ')');
    return { sec };
  }

  function placeBet(st, id, side, amt) {
    if (st.phase !== 'bet') return { error: 'Die Wetten sind geschlossen' };
    if (isDuelist(st, id)) return { error: 'Wer duelliert, wettet nicht' };
    const p = st.players.find(q => q.id === id);
    if (!p) return { error: 'Unbekannter Spieler' };
    amt = Math.floor(Number(amt) || 0);
    if (amt <= 0) { delete st.bets[id]; return { ok: true }; }
    if (side !== 'a' && side !== 'b') return { error: 'Ungültige Seite' };
    if (amt < st.cfg.minBet) return { error: 'Mindesteinsatz ' + st.cfg.minBet };
    if (amt > p.chips) return { error: 'So viele Chips hast du nicht' };
    st.bets[id] = { side, amt };
    return { ok: true };
  }

  function totals(st) {
    const t = { a: 0, b: 0 };
    for (const b of Object.values(st.bets)) t[b.side] += b.amt;
    return t;
  }
  function odds(st) { // Auszahlung pro gesetztem Chip, falls diese Seite gewinnt (nie unter 1)
    const t = totals(st), pot = t.a + t.b;
    const q = (w, l) => w ? (w + l - Math.floor(l * BONUS)) / w : null;
    return { a: q(t.a, t.b), b: q(t.b, t.a), pot, ta: t.a, tb: t.b };
  }

  function closeBets(st) {
    if (st.phase !== 'bet') return;
    for (const [id, b] of Object.entries(st.bets)) {
      const p = st.players.find(q => q.id === id);
      if (!p) { delete st.bets[id]; continue; }
      b.amt = Math.min(b.amt, p.chips);
      if (b.amt <= 0) { delete st.bets[id]; continue; }
      p.chips -= b.amt;
    }
    st.phase = 'duel';
    const o = odds(st);
    log(st, 'Wetten geschlossen: Topf ' + o.pot);
  }

  function scoreOf(type, raw, sec) {
    raw = Number(raw);
    if (!isFinite(raw)) return null;
    if (type === 'reaction') return raw < 0 ? 1e9 : Math.round(raw);       // Fehlstart = verloren
    if (type === 'taps') return Math.max(0, Math.floor(raw));               // mehr ist besser
    if (type === 'estimate') return Math.abs(raw - sec.answer);
    if (type === 'stopwatch') return Math.abs(Math.round(raw) - 5000);
    return null;
  }

  function submit(st, sec, id, raw) {
    if (st.phase !== 'duel') return { error: 'Kein Duell aktiv' };
    if (!isDuelist(st, id)) return { error: 'Du bist nicht im Duell' };
    if (id in st.scores) return { error: 'Schon abgegeben' };
    const s = scoreOf(st.duel.type, raw, sec);
    if (s === null) return { error: 'Ungültiger Wert' };
    st.scores[id] = s; st.raws[id] = Number(raw);
    if (st.duel.a in st.scores && st.duel.b in st.scores) resolve(st, sec);
    return { ok: true };
  }

  function timeout(st, sec) { // fehlende Ergebnisse zählen als verloren
    if (st.phase !== 'duel') return;
    const worst = st.duel.type === 'taps' ? -1 : 1e12;
    for (const id of [st.duel.a, st.duel.b]) if (!(id in st.scores)) { st.scores[id] = worst; st.raws[id] = null; }
    resolve(st, sec);
  }

  function resolve(st, sec) {
    const { a, b, type } = st.duel;
    const sa = st.scores[a], sb = st.scores[b];
    const higher = type === 'taps';
    let winner = null;
    if (sa !== sb) winner = (higher ? sa > sb : sa < sb) ? a : b;
    const t = totals(st), pot = t.a + t.b;
    const payouts = {};
    const pay = (id, x) => { const p = st.players.find(q => q.id === id); if (p) p.chips += x; payouts[id] = (payouts[id] || 0) + x; };
    let note = '';
    if (!winner) {
      for (const [id, bt] of Object.entries(st.bets)) pay(id, bt.amt);
      note = 'Unentschieden: alle Einsätze zurück';
    } else {
      const side = winner === a ? 'a' : 'b';
      const winStake = t[side];
      if (!winStake) {
        if (pot) pay(winner, pot);
        note = pot ? 'Niemand hat richtig gewettet: ' + nameOf(st, winner) + ' kassiert den ganzen Topf' : 'Keine Wetten in dieser Runde';
      } else {
        const bonus = Math.floor((pot - winStake) * BONUS);
        if (bonus) pay(winner, bonus);
        const rest = pot - bonus;
        const ws = Object.entries(st.bets).filter(([, bt]) => bt.side === side).sort((x, y) => y[1].amt - x[1].amt);
        let given = 0;
        for (const [id, bt] of ws) { const g = Math.floor(rest * bt.amt / winStake); pay(id, g); given += g; }
        if (rest - given > 0) pay(ws[0][0], rest - given);
        note = nameOf(st, winner) + ' gewinnt' + (bonus ? ' und bekommt ' + bonus + ' Chips Siegprämie' : '');
      }
      const wp = st.players.find(q => q.id === winner); if (wp) wp.wins++;
    }
    // Nettoergebnis je Wetter (Auszahlung minus Einsatz)
    const net = {};
    for (const [id, bt] of Object.entries(st.bets)) net[id] = (payouts[id] || 0) - bt.amt;
    for (const id of [a, b]) if (payouts[id] && !(id in st.bets)) net[id] = payouts[id];
    st.result = { winner, tie: !winner, pot, answer: sec.answer, raws: Object.assign({}, st.raws), net, note };
    st.phase = 'result';
    log(st, winner ? nameOf(st, winner) + ' gewinnt das Duell. ' + note : note);
  }

  function rebuy(st, id) {
    const p = st.players.find(q => q.id === id);
    if (!p || p.chips > 0) return false;
    if (st.phase === 'bet' && st.bets[id]) return false;
    p.chips = st.cfg.start; p.rebuys = (p.rebuys || 0) + 1; log(st, p.name + ' holt neue Chips');
    return true;
  }

  const api = { TYPES, NAMES, QUESTIONS, BONUS, newRoom, addPlayer, removePlayer, startRound, placeBet, odds, totals, closeBets, submit, timeout, rebuy, scoreOf, isDuelist };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.WettEngine = api;
})(this);
