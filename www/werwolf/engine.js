/* Werwolf-Logik (läuft beim Gastgeber, auch in Node testbar).
   Der Gastgeber hält den ganzen Zustand; jeder Mitspieler bekommt über view() nur, was er wissen darf. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WerwolfEngine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const ROLES = {
    wolf:   { name: 'Werwolf',     team: 'wolves', ic: '🐺', tip: 'Wählt nachts mit dem Rudel ein Opfer. Tagsüber tut ihr harmlos.' },
    villager:{ name: 'Standart Goy', team: 'village', ic: '🧑‍🌾', tip: 'Keine Spezialkraft. Finde die Werwölfe und stimme sie raus.' },
    seer:   { name: 'Seherin',     team: 'village', ic: '🔮', tip: 'Schaut jede Nacht in die Seele eines Spielers und erfährt seine Rolle.' },
    witch:  { name: 'Vodookach',   team: 'village', ic: '🧪', tip: 'Ein Heiltrank und ein Gifttrank, jeder einmal pro Spiel.' },
    hunter: { name: 'Jäger',       team: 'village', ic: '🏹', tip: 'Stirbt er, reisst er mit einem letzten Schuss jemanden mit.' },
    cupid:  { name: 'Der Coach',   team: 'village', ic: '💘', tip: 'Verliebt in der ersten Nacht zwei Spieler. Stirbt einer, stirbt der andere vor Kummer.' },
    guard:  { name: 'Leibwächter', team: 'village', ic: '🛡️', tip: 'Beschützt jede Nacht einen Spieler vor den Wölfen, nie zweimal hintereinander denselben.' },
    girl:   { name: 'Blinzelchaya', team: 'village', ic: '👀', tip: 'Darf nachts blinzeln und sieht dann vielleicht einen Werwolf. Wird sie erwischt (1 zu 4), stirbt sie. Die Wölfe wetten darauf, wer sie ist.' },
    sleeper:{ name: 'Sharaflose Binit', team: 'village', ic: '🛏️', tip: 'Schläft jede Nacht bei jemand anderem. Greifen die Wölfe ihr eigenes Haus an, ist sie nicht da. Schläft sie beim Opfer oder bei einem Werwolf, stirbt sie.' },
    idiot:  { name: 'Dorftrottel', team: 'village', ic: '🤪', tip: 'Wird er rausgewählt, lacht das Dorf nur. Er überlebt, darf aber nicht mehr abstimmen.' }
  };
  const WOLF_NAMES = ['Zirrto', 'Gundi', 'Terrech']; // jeder Werwolf bekommt einen dieser Namen
  const SPECIALS = ['seer', 'witch', 'hunter', 'girl', 'cupid', 'guard', 'idiot', 'sleeper'];
  const PTS = { win: 3, lose: -1, alive: 1 }; // Punkte pro Runde: Sieg, Niederlage, Bonus fürs Überleben
  const CATCH = 0.25; // Wahrscheinlichkeit, dass die Blinzelchaya erwischt wird
  const MIN = 4, MAX = 16, STAKES = [10, 25, 50, 100];
  const T = { night: 60000, night1: 75000, witch: 35000, news: 9000, hunter: 30000, vote: 60000 };

  const wolvesFor = n => n <= 6 ? 1 : n <= 11 ? 2 : 3;
  function newRoom(cfg) {
    return {
      cfg: Object.assign({ start: 1000, chat: true, talk: 180, roles: { seer: true, witch: true, hunter: true, girl: true, cupid: true, guard: true, idiot: true, sleeper: true } }, cfg || {}),
      players: [], phase: 'lobby', round: 0, night: 0, until: 0,
      acts: {}, votes: {}, wolfVictim: null, potions: { heal: true, poison: true }, lastGuard: null, guarded: null, witchUse: null,
      hunterQ: [], after: null, news: [], winner: null,
      log: [], chat: [], chatN: 0, bets: [], betN: 0
    };
  }
  const P = (st, id) => st.players.find(p => p.id === id);
  const alive = st => st.players.filter(p => p.alive && p.role);
  const gamers = st => st.players.filter(p => p.role);
  function addPlayer(st, id, name) {
    const p = P(st, id); if (p) { p.name = name; return true; }
    if (st.players.length >= MAX + 4) return false;
    st.players.push({ id, name, chips: st.cfg.start, net: 0, role: null, alive: false, lover: null, mute: false, seen: [], wins: 0, pts: 0, ptsLast: 0 });
    return true;
  }
  function removePlayer(st, id) { if (st.phase !== 'lobby' && st.phase !== 'end') return false; st.players = st.players.filter(p => p.id !== id); return true; }
  function setCfg(st, c) {
    if (st.phase !== 'lobby' && st.phase !== 'end') return;
    if (typeof c.chat === 'boolean') st.cfg.chat = c.chat;
    if ([60, 120, 180, 300].includes(c.talk)) st.cfg.talk = c.talk;
    if (c.roles) for (const r of SPECIALS) if (typeof c.roles[r] === 'boolean') st.cfg.roles[r] = c.roles[r];
    for (const r of SPECIALS) if (st.cfg.roles[r] === undefined) st.cfg.roles[r] = true;
  }
  // Rollenliste für n Spieler: Wölfe, dann Spezialrollen in fester Reihenfolge, Rest Dorfbewohner (mind. einer, ab 6 Spielern)
  function roleList(cfg, n) {
    const w = wolvesFor(n), list = Array(w).fill('wolf');
    const room = n - w - (n >= 6 ? 1 : 0);
    for (const r of SPECIALS) if (cfg.roles[r] && list.length - w < room) list.push(r);
    while (list.length < n) list.push('villager');
    return list;
  }
  const say = (st, t, k) => { st.log.push({ t, k: k || '' }); if (st.log.length > 60) st.log.shift(); };

  function start(st, rand, now) {
    const ps = st.players.filter(p => p.here !== false);
    if (ps.length < MIN) return { error: `Mindestens ${MIN} Spieler nötig.` };
    if (ps.length > MAX) return { error: `Höchstens ${MAX} Spieler.` };
    const roles = roleList(st.cfg, ps.length);
    for (let i = roles.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [roles[i], roles[j]] = [roles[j], roles[i]]; }
    st.players.forEach(p => { p.role = null; p.alive = false; p.lover = null; p.mute = false; p.seen = []; });
    ps.forEach((p, i) => { p.role = roles[i]; p.alive = true; p.wname = null; });
    const wn = WOLF_NAMES.slice(); for (let i = wn.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [wn[i], wn[j]] = [wn[j], wn[i]]; }
    ps.filter(p => p.role === 'wolf').forEach((p, i) => { p.wname = wn[i % wn.length]; });
    Object.assign(st, { round: st.round + 1, night: 0, potions: { heal: true, poison: true }, lastGuard: null, hunterQ: [], after: null, news: [], winner: null, log: [], chat: [], votes: {} });
    st.bets = [];
    say(st, `Runde ${st.round}: ${ps.length} Spieler, ${roles.filter(r => r === 'wolf').length} Werwölfe.`, 'sys');
    startNight(st, now);
    return { ok: true };
  }

  /* ---------- Nacht ---------- */
  function startNight(st, now) {
    st.night++; st.phase = 'night'; st.acts = {}; st.wolfVictim = null; st.guarded = null; st.witchUse = null; st.votes = {}; st.caught = null;
    st.until = now + (st.night === 1 ? T.night1 : T.night);
    say(st, `Nacht ${st.night} bricht herein. Das Dorf schläft.`, 'night');
  }
  // Was ein Spieler in dieser Nacht tun kann (Dorfbewohner tippen einen Verdacht, damit niemand am Tippen erkannt wird)
  function nightTask(st, p) {
    if (!p || !p.alive) return null;
    switch (p.role) {
      case 'wolf': return 'wolf';
      case 'seer': return 'seer';
      case 'guard': return 'guard';
      case 'cupid': return st.night === 1 ? 'cupid' : 'sleep';
      case 'girl': return 'girl';
      case 'sleeper': return 'sleeper';
      default: return 'sleep';
    }
  }
  function nightAct(st, id, a) {
    const p = P(st, id), task = nightTask(st, p); if (!task) return { error: 'Du schläfst.' };
    if (task === 'cupid') {
      const t = Array.isArray(a.targets) ? [...new Set(a.targets)] : [];
      if (t.length !== 2 || t.some(x => !P(st, x) || !P(st, x).alive)) return { error: 'Wähle genau zwei Spieler.' };
      st.acts[id] = { targets: t }; return { ok: true };
    }
    if (task === 'girl') { st.acts[id] = { peek: !!a.peek }; return { ok: true }; }
    const tg = P(st, a.target);
    if (!tg || !tg.alive) return { error: 'Wähle einen lebenden Spieler.' };
    if (task === 'wolf' && tg.role === 'wolf') return { error: 'Das ist ein Rudelmitglied.' };
    if (task === 'seer' && tg.id === id) return { error: 'Schau in eine andere Seele.' };
    if (task === 'sleeper' && tg.id === id) return { error: 'Heute Nacht schläfst du auswärts.' };
    if (task === 'guard' && tg.id === st.lastGuard) return { error: 'Denselben nicht zweimal hintereinander.' };
    if (task === 'seer') {
      if (st.acts[id]) return { error: 'Du hast heute Nacht schon geschaut.' };
      p.seen.push({ id: tg.id, role: tg.role, night: st.night });
    }
    st.acts[id] = { target: tg.id };
    return { ok: true };
  }
  function nightDone(st) { return alive(st).every(p => st.acts[p.id]); }
  function endNight(st, rand, now) {
    // Der Coach (Amor)
    for (const p of alive(st)) if (p.role === 'cupid' && st.acts[p.id] && st.acts[p.id].targets) {
      const [a, b] = st.acts[p.id].targets.map(x => P(st, x)); a.lover = b.id; b.lover = a.id;
    }
    // Wolfsopfer: Mehrheit der Wolfsstimmen, Gleichstand per Zufall
    const cnt = {};
    for (const w of alive(st).filter(p => p.role === 'wolf')) { const a = st.acts[w.id]; if (a && a.target) cnt[a.target] = (cnt[a.target] || 0) + 1; }
    const top = Math.max(0, ...Object.values(cnt)), best = Object.keys(cnt).filter(k => cnt[k] === top);
    st.wolfVictim = best.length ? best[Math.floor(rand() * best.length)] : null;
    // Blinzelchaya: sieht einen zufälligen Wolf oder wird erwischt
    const girl = alive(st).find(p => p.role === 'girl');
    if (girl && st.acts[girl.id] && st.acts[girl.id].peek) {
      if (rand() < CATCH) st.caught = girl.id;
      else { const ws = alive(st).filter(p => p.role === 'wolf'); if (ws.length) { const w = ws[Math.floor(rand() * ws.length)]; girl.seen.push({ id: w.id, role: 'wolf', night: st.night }); } }
    }
    const g = alive(st).find(p => p.role === 'guard');
    st.guarded = g && st.acts[g.id] ? st.acts[g.id].target : null;
    st.lastGuard = st.guarded;
    const witch = alive(st).find(p => p.role === 'witch');
    if (witch && (st.potions.heal || st.potions.poison)) { st.phase = 'witch'; st.until = now + T.witch; return; }
    resolveNight(st, now);
  }
  function witchAct(st, id, a) {
    const p = P(st, id); if (st.phase !== 'witch' || !p || p.role !== 'witch' || !p.alive) return { error: 'Jetzt nicht.' };
    const use = { heal: false, poison: null };
    if (a.heal) { if (!st.potions.heal || !st.wolfVictim) return { error: 'Kein Heiltrank mehr.' }; use.heal = true; }
    if (a.poison) {
      const t = P(st, a.poison);
      if (!st.potions.poison) return { error: 'Kein Gifttrank mehr.' };
      if (!t || !t.alive || t.id === id) return { error: 'Ungültiges Ziel.' };
      use.poison = t.id;
    }
    st.witchUse = use; return { ok: true };
  }
  function resolveNight(st, now) {
    const dead = [];
    const u = st.witchUse || {};
    if (u.heal) st.potions.heal = false;
    if (u.poison) st.potions.poison = false;
    const v = st.wolfVictim && P(st, st.wolfVictim);
    // Sharaflose Binit: nicht zu Hause, aber in Gefahr beim Opfer oder bei einem Wolf
    const sl = alive(st).find(p => p.role === 'sleeper'), host = sl && st.acts[sl.id] && P(st, st.acts[sl.id].target);
    const attacked = v && v.alive && st.guarded !== v.id && !u.heal;
    if (attacked && !(sl && v.id === sl.id && host)) kill(st, v.id, 'wolf', dead);
    if (sl && sl.alive && host) {
      if (host.role === 'wolf') kill(st, sl.id, 'wolfhouse', dead);
      else if (attacked && v.id === host.id) kill(st, sl.id, 'guest', dead);
    }
    if (u.poison && P(st, u.poison).alive) kill(st, u.poison, 'poison', dead);
    if (st.caught && P(st, st.caught).alive) kill(st, st.caught, 'caught', dead);
    st.news = dead.length ? dead.map(d => newsLine(st, d)) : ['Wunder! Heute Nacht ist niemand gestorben.'];
    st.news.forEach(n => say(st, n, 'death'));
    const lovers = st.players.filter(p => p.lover);
    if (st.night === 1 && lovers.length) st.news.push('Der Coach hat zwei Herzen verbunden. Die beiden wissen es.');
    st.phase = 'dawn'; st.until = now + T.news; st.after = 'day';
  }
  const DEATH = { wolf: 'wurde von den Werwölfen gerissen', poison: 'wurde vergiftet', vote: 'wurde vom Dorf hingerichtet', grief: 'stirbt vor Kummer um die grosse Liebe', shot: 'wurde vom Jäger erschossen', caught: 'wurde beim Blinzeln von den Werwölfen erwischt', wolfhouse: 'hat ausgerechnet bei einem Werwolf übernachtet und wurde gefressen', guest: 'war beim Opfer zu Gast und wurde gleich mitgerissen' };
  function newsLine(st, d) { const p = P(st, d.id); return `${p.name} ${DEATH[d.cause]}. ${p.name} war ${label(p)}.`; }
  const label = p => p.role === 'wolf' ? `${p.wname || 'ein Werwolf'}, ein Werwolf` : p.role === 'cupid' ? 'Der Coach' : `${art(p.role)} ${ROLES[p.role].name}`;
  const art = r => ['seer', 'witch', 'sleeper', 'girl'].includes(r) ? 'die' : 'der';
  function kill(st, id, cause, out) {
    const p = P(st, id); if (!p || !p.alive) return;
    p.alive = false; out.push({ id, cause });
    if (p.role === 'hunter') st.hunterQ.push(id);
    if (p.lover) { const l = P(st, p.lover); if (l && l.alive) kill(st, l.id, 'grief', out); }
  }

  /* ---------- Tag ---------- */
  function startDay(st, now) { st.phase = 'day'; st.until = now + st.cfg.talk * 1000; st.votes = {}; say(st, `Tag ${st.night}: Das Dorf diskutiert.`, 'day'); }
  function startVote(st, now) { st.phase = 'vote'; st.until = now + T.vote; st.votes = {}; }
  const voters = st => alive(st).filter(p => !p.mute);
  function vote(st, id, target) {
    const p = P(st, id); if (st.phase !== 'vote' || !p || !p.alive || p.mute) return { error: 'Du kannst nicht abstimmen.' };
    if (target !== null) { const t = P(st, target); if (!t || !t.alive) return { error: 'Ungültige Stimme.' }; }
    st.votes[id] = target; return { ok: true };
  }
  function endVote(st, rand, now) {
    const cnt = {};
    for (const v of voters(st)) if (v.id in st.votes) { const k = st.votes[v.id] === null ? '-' : st.votes[v.id]; cnt[k] = (cnt[k] || 0) + 1; }
    const top = Math.max(0, ...Object.values(cnt)), best = Object.keys(cnt).filter(k => cnt[k] === top);
    const dead = [];
    if (!top || best.length > 1 || best[0] === '-') st.news = [best.length > 1 ? 'Gleichstand! Heute wird niemand hingerichtet.' : 'Das Dorf verschont heute alle.'];
    else {
      const t = P(st, best[0]);
      if (t.role === 'idiot' && !t.mute) { t.mute = true; st.news = [`Das Dorf will ${t.name} hinrichten, doch ${t.name} ist der Dorftrottel! Alle lachen, er überlebt, darf aber nicht mehr abstimmen.`]; }
      else { kill(st, t.id, 'vote', dead); st.news = dead.map(d => newsLine(st, d)); }
    }
    st.news.forEach(n => say(st, n, 'death'));
    st.phase = 'verdict'; st.until = now + T.news; st.after = 'night';
  }
  function hunterShot(st, id, target, now) {
    if (st.phase !== 'hunter' || st.hunterQ[0] !== id) return { error: 'Jetzt nicht.' };
    st.hunterQ.shift();
    const dead = [];
    const t = target && P(st, target);
    if (t && t.alive) kill(st, t.id, 'shot', dead);
    st.news = dead.length ? dead.map(d => newsLine(st, d)) : [`${P(st, id).name} hat danebengeschossen.`];
    st.news.forEach(n => say(st, n, 'death'));
    st.phase = 'shot'; st.until = now + T.news;
    return { ok: true };
  }
  // Nach einer Nachricht (Morgen, Urteil, Schuss): Jäger? Sieg? sonst nächste Phase
  function advance(st, now) {
    if (st.hunterQ.length) { st.phase = 'hunter'; st.until = now + T.hunter; return; }
    if (checkWin(st)) return;
    if (st.after === 'day') startDay(st, now); else startNight(st, now);
  }
  function checkWin(st) {
    const al = alive(st), w = al.filter(p => p.role === 'wolf').length;
    let win = null;
    if (!al.length) win = 'none';
    else if (al.length === 2 && al[0].lover === al[1].id && ROLES[al[0].role].team !== ROLES[al[1].role].team) win = 'lovers';
    else if (!w) win = 'village';
    else if (w >= al.length - w) win = 'wolves';
    if (!win) return false;
    st.winner = win; st.phase = 'end'; st.until = 0;
    gamers(st).forEach(p => {
      const won = isWinner(st, p);
      if (won) p.wins++;
      p.ptsLast = (won ? PTS.win : PTS.lose) + (p.alive ? PTS.alive : 0);
      p.pts = (p.pts || 0) + p.ptsLast;
    });
    settleAll(st);
    say(st, WIN[win], 'end');
    return true;
  }
  const WIN = { village: 'Das Dorf hat gewonnen! Alle Werwölfe sind besiegt.', wolves: 'Die Werwölfe haben gewonnen! Das Dorf ist gefallen.', lovers: 'Das Liebespaar hat gewonnen! Gegen alle Regeln.', none: 'Niemand hat überlebt.' };
  function isWinner(st, p) {
    if (!p.role) return false;
    if (st.winner === 'lovers') return !!p.lover;
    return st.winner === ROLES[p.role].team;
  }

  /* ---------- Wetten ----------
     Dorf: „X ist ein Werwolf“. Wölfe: „X ist die Blinzelchaya“.
     Beide Quoten sind fair gerechnet (Kandidaten / Treffer) mit demselben Hausanteil von 10 %,
     also für alle gleich gut. Nur aus öffentlichem Wissen, damit die Quote niemanden verrät.
     Ausbezahlt wird erst am Spielende, und bis dahin sieht jeder nur seine eigenen Wetten:
     sonst würde eine Wette auf die Blinzelchaya den Wolf verraten. */
  const fair = (cands, hits) => hits ? Math.max(1.1, Math.round(cands / hits * 0.9 * 10) / 10) : 0;
  const unknown = st => alive(st).filter(p => !(p.role === 'idiot' && p.mute));
  function odds(st, id) {
    const me = P(st, id);
    if (me && me.role === 'wolf') {
      const cands = unknown(st).filter(p => p.role !== 'wolf');
      return fair(cands.length, cands.some(p => p.role === 'girl') ? 1 : 0);
    }
    const others = unknown(st).filter(p => p.id !== id);
    return fair(others.length, alive(st).filter(p => p.role === 'wolf').length);
  }
  function bet(st, id, target, stake) {
    const p = P(st, id), t = P(st, target);
    if (st.phase !== 'day' && st.phase !== 'vote') return { error: 'Wetten nur tagsüber.' };
    if (!p || !p.role) return { error: 'Du spielst diese Runde nicht mit.' };
    if (!STAKES.includes(stake)) return { error: 'Ungültiger Einsatz.' };
    if (!t || !t.alive || t.id === id || (t.role === 'idiot' && t.mute)) return { error: 'Auf diesen Spieler kannst du nicht wetten.' };
    const kind = p.role === 'wolf' ? 'girl' : 'wolf';
    if (kind === 'girl' && t.role === 'wolf') return { error: 'Das ist ein Rudelmitglied.' };
    const o = odds(st, id);
    if (!o) return { error: kind === 'girl' ? 'Es gibt keine Blinzelchaya mehr im Dorf.' : 'Keine Werwölfe mehr.' };
    if (st.bets.some(b => b.by === id && b.target === target)) return { error: 'Auf diesen Spieler hast du schon gesetzt.' };
    if (p.chips < stake) return { error: 'Nicht genug Chips.' };
    p.chips -= stake; p.net -= stake;
    st.bets.push({ n: ++st.betN, by: id, name: p.name, target, tname: t.name, stake, odds: o, kind, day: st.night });
    return { ok: true };
  }
  function settleAll(st) {
    for (const b of st.bets) if (b.res === undefined) {
      const t = P(st, b.target), hit = t && t.role === (b.kind === 'girl' ? 'girl' : 'wolf');
      b.res = hit ? Math.floor(b.stake * b.odds) : 0;
      const p = P(st, b.by); if (p) { p.chips += b.res; p.net += b.res; }
    }
  }
  function rebuy(st, id) { const p = P(st, id); if (!p || p.chips >= 10) return false; p.chips += st.cfg.start; p.net -= st.cfg.start; return true; }

  /* ---------- Chat ---------- */
  function chat(st, id, text) {
    const p = P(st, id); text = String(text || '').trim().slice(0, 200);
    if (!p || !text || !st.cfg.chat) return { error: 'Chat ist aus.' };
    let ch = null;
    if (st.phase === 'lobby' || st.phase === 'end' || !p.role) ch = st.phase === 'lobby' || st.phase === 'end' ? 'all' : null;
    else if (!p.alive) ch = 'dead';
    else if (['night', 'witch'].includes(st.phase)) ch = p.role === 'wolf' ? 'wolf' : null;
    else ch = 'all';
    if (!ch) return { error: 'Nachts schweigt das Dorf.' };
    st.chat.push({ n: ++st.chatN, ch, by: id, name: p.name, text });
    if (st.chat.length > 120) st.chat.shift();
    return { ok: true };
  }

  /* ---------- Aktionen und Uhr ---------- */
  function act(st, id, a, rand, now) {
    if (!a || typeof a !== 'object') return { error: 'Ungültig.' };
    switch (a.t) {
      case 'night': if (st.phase !== 'night') return { error: 'Die Nacht ist vorbei.' }; { const r = nightAct(st, id, a); if (r.ok && nightDone(st)) endNight(st, rand, now); return r; }
      case 'witch': { const r = witchAct(st, id, a); if (r.ok) resolveNight(st, now); return r; }
      case 'vote': { const r = vote(st, id, a.target === null ? null : String(a.target)); if (r.ok && voters(st).every(v => v.id in st.votes)) endVote(st, rand, now); return r; }
      case 'shoot': return hunterShot(st, id, a.target, now);
      case 'bet': return bet(st, id, String(a.target), +a.stake);
      case 'chat': return chat(st, id, a.text);
      case 'rebuy': return rebuy(st, id) ? { ok: true } : { error: 'Du hast noch Chips.' };
      default: return { error: 'Unbekannt.' };
    }
  }
  // Gastgeber-Befehle
  function hostAct(st, a, rand, now) {
    if (a.t === 'start') return start(st, rand, now);
    if (a.t === 'cfg') { setCfg(st, a.cfg || {}); return { ok: true }; }
    if (a.t === 'kick') return removePlayer(st, a.id) ? { ok: true } : { error: 'Nur vor dem Spiel.' };
    if (a.t === 'skip') {
      if (st.phase === 'day') { startVote(st, now); return { ok: true }; }
      if (['dawn', 'verdict', 'shot'].includes(st.phase)) { advance(st, now); return { ok: true }; }
      return { error: 'Jetzt nicht.' };
    }
    if (a.t === 'lobby') { if (st.phase !== 'end') return { error: 'Erst nach dem Spiel.' }; st.phase = 'lobby'; st.players.forEach(p => { p.role = null; p.alive = false; p.lover = null; }); return { ok: true }; }
    return { error: 'Unbekannt.' };
  }
  function tick(st, rand, now) {
    if (!st.until || now < st.until) return false;
    switch (st.phase) {
      case 'night': endNight(st, rand, now); break;
      case 'witch': resolveNight(st, now); break;
      case 'dawn': case 'verdict': case 'shot': advance(st, now); break;
      case 'day': startVote(st, now); break;
      case 'vote': endVote(st, rand, now); break;
      case 'hunter': hunterShot(st, st.hunterQ[0], null, now); break;
      default: return false;
    }
    return true;
  }

  /* ---------- Sicht eines Spielers ---------- */
  function view(st, id, now) {
    const me = P(st, id), end = st.phase === 'end';
    const meWolf = me && me.role === 'wolf' && st.phase !== 'lobby';
    const players = st.players.map(p => {
      const known = end || (p.role && !p.alive) || p.id === id || (meWolf && p.role === 'wolf') || (p.role === 'idiot' && p.mute);
      return {
        id: p.id, name: p.name, here: p.here !== false, chips: p.chips, net: p.net, wins: p.wins, pts: p.pts || 0, ptsLast: end ? p.ptsLast || 0 : 0,
        playing: !!p.role, alive: p.alive, mute: p.mute,
        role: known ? p.role : null, wname: known && p.role === 'wolf' ? p.wname : null,
        lover: (end || p.id === id || (me && me.lover === p.id)) ? !!p.lover : false,
        win: end ? isWinner(st, p) : false
      };
    });
    const v = {
      phase: st.phase, round: st.round, night: st.night, left: st.until ? Math.max(0, st.until - now) : 0,
      cfg: st.cfg, players, news: st.news, winner: st.winner, log: st.log.slice(-30),
      bets: (end ? st.bets : st.bets.filter(b => b.by === id)).slice(-40), betCount: st.bets.length,
      betters: end ? [] : [...new Set(st.bets.map(b => b.name))],
      chat: st.chat.filter(m => m.ch === 'all' || (m.ch === 'wolf' && (meWolf || end)) || (m.ch === 'dead' && (end || (me && me.role && !me.alive)))).slice(-60),
      chatN: st.chatN, roleCount: st.phase === 'lobby' ? countRoles(roleList(st.cfg, Math.max(MIN, st.players.filter(p => p.here !== false).length))) : countRoles(gamers(st).map(p => p.role)),
      me: null
    };
    if (me) {
      const m = v.me = { id, role: me.role, alive: me.alive, mute: me.mute, chips: me.chips, lover: me.lover, task: null, acted: !!st.acts[id], odds: me.role ? odds(st, id) : 0 };
      if (me.role === 'seer' || me.role === 'girl') m.seen = me.seen;
      if (me.role) m.betKind = me.role === 'wolf' ? 'girl' : 'wolf';
      if (st.phase === 'night') { m.task = nightTask(st, me); if (st.acts[id]) m.act = st.acts[id]; if (me.role === 'guard') m.lastGuard = st.lastGuard; }
      if (meWolf && st.phase === 'night') m.pack = Object.fromEntries(alive(st).filter(p => p.role === 'wolf').map(p => [p.id, st.acts[p.id] ? st.acts[p.id].target : null]));
      if (st.phase === 'witch' && me.role === 'witch' && me.alive) { m.task = 'witch'; m.victim = st.wolfVictim; m.potions = st.potions; }
      if (me.role === 'witch') m.potions = st.potions;
      if (st.phase === 'hunter') m.task = st.hunterQ[0] === id ? 'hunter' : null;
      if (st.phase === 'vote') { m.canVote = me.alive && !me.mute; m.vote = id in st.votes ? st.votes[id] : undefined; }
    }
    if (st.phase === 'vote' || st.phase === 'verdict') v.votes = Object.fromEntries(Object.entries(st.votes));
    if (st.phase === 'hunter') v.hunter = st.hunterQ[0];
    if (st.phase === 'night') v.nightDone = alive(st).filter(p => st.acts[p.id]).length, v.nightAll = alive(st).length;
    return v;
  }
  function countRoles(list) { const c = {}; list.forEach(r => c[r] = (c[r] || 0) + 1); return c; }

  return { ROLES, WOLF_NAMES, SPECIALS, PTS, CATCH, MIN, MAX, STAKES, T, newRoom, addPlayer, removePlayer, roleList, act, hostAct, tick, view, odds, wolvesFor, nightTask };
});
