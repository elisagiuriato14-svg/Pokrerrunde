/* Realistischer Pokertisch mit Dealerin Lina: Darstellung, Animationen (Austeilen, Chips, Pot) und Kommentare. */
window.PokerTable = (() => {
  const SUIT = { s: '♠', h: '♥', d: '♦', c: '♣' };
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = n => Number(n || 0).toLocaleString('de-CH');
  const card = (c, cls = '') => !c ? `<div class="c back ${cls}"></div>` : c === '?' ? `<div class="c ghost ${cls}"></div>` :
    `<div class="c ${'hd'.includes(c[1]) ? 'red' : ''} ${cls}"><span class="r">${c[0] === 'T' ? '10' : esc(c[0])}</span>${SUIT[c[1]] || ''}</div>`;
  const cardTxt = c => (c[0] === 'T' ? '10' : c[0]) + SUIT[c[1]];
  // Casino-Chips: Farbe, Kantenstreifen, Mitte
  const DEN = [[1000, '#d9a520', '#5a3a00', '#fff3c4'], [500, '#6b3fc4', '#fff', '#e9ddff'], [100, '#1d1d1f', '#fff', '#e8e8e8'],
               [25, '#13894a', '#fff', '#d9f5e6'], [5, '#c62828', '#fff', '#ffe1e1'], [1, '#f2f2ee', '#1f5fbf', '#ffffff']];
  const shade = (hex, k) => { const n = parseInt(hex.slice(1), 16); const f = v => Math.max(0, Math.min(255, Math.round(v * k))); return `rgb(${f(n >> 16)},${f(n >> 8 & 255)},${f(n & 255)})`; };
  const RX = 20, RY = 9, T = 4.2, GAP = 41;
  function chipCol(x, base, n, [, c, e, m], top) {
    let g = `<ellipse cx="${x + RX}" cy="${base + T + 1.5}" rx="${RX + 1.5}" ry="${RY + 1}" fill="rgba(0,0,0,.38)"/>`;
    for (let k = 0; k < n; k++) {
      const y = base - k * T, jit = ((k * 7) % 3 - 1) * .5, cx = x + RX + jit;
      g += `<path d="M${cx - RX},${y} v${T} a${RX},${RY} 0 0 0 ${2 * RX},0 v${-T} z" fill="${shade(c, .72)}"/>`;
      for (const th of [-62, -22, 18, 58]) { const r = th * Math.PI / 180, sx = cx + RX * Math.sin(r), w = 5.2 * Math.cos(r), sy = y + RY * Math.cos(r);
        g += `<rect x="${(sx - w / 2).toFixed(2)}" y="${(sy - .2).toFixed(2)}" width="${w.toFixed(2)}" height="${T}" fill="${e}" opacity=".92"/>`; }
      g += `<path d="M${cx - RX},${y} v${T} a${RX},${RY} 0 0 0 ${2 * RX},0 v${-T} z" fill="url(#chS)"/>`;
      g += `<ellipse cx="${cx}" cy="${y}" rx="${RX}" ry="${RY}" fill="${c}" stroke="${shade(c, .6)}" stroke-width=".5"/>`;
      if (k === n - 1 || top) {
        g += `<ellipse cx="${cx}" cy="${y}" rx="${RX - 2.2}" ry="${RY - 1}" fill="none" stroke="${e}" stroke-width="2.6" stroke-dasharray="4.2 3.6" opacity=".95"/>`
          + `<ellipse cx="${cx}" cy="${y}" rx="${RX - 7}" ry="${RY - 3.2}" fill="${m}" stroke="${shade(c, .8)}" stroke-width=".8"/>`
          + `<ellipse cx="${cx}" cy="${y}" rx="${RX - 9.5}" ry="${RY - 4.4}" fill="none" stroke="${c}" stroke-width=".7" opacity=".7"/>`
          + `<ellipse cx="${cx - 4}" cy="${y - 3}" rx="${RX - 6}" ry="${RY - 5}" fill="url(#chH)"/>`;
      }
    }
    return g;
  }
  function stack(v, cols = 4, rack) {
    v = Math.max(0, Math.floor(v || 0)); const out = rack ? DEN.map((d, i) => [7 + (i % 3), d]) : [];
    if (!rack) for (const d of DEN) { const n = Math.floor(v / d[0]); if (n) { v -= n * d[0]; out.push([Math.min(n, 12), d]); } if (out.length >= cols) break; }
    if (!out.length) return '';
    const maxN = Math.max(...out.map(o => o[0])), H = maxN * T + 2 * RY + 6, W = (out.length - 1) * GAP + 2 * RX + 4;
    const base = H - RY - T - 3;
    const body = out.map(([n, d], j) => chipCol(2 + j * GAP, base, n, d)).join('');
    return `<svg class="stk" viewBox="0 0 ${W} ${H}" style="width:calc(var(--cu) * ${W})" aria-hidden="true"><defs>`
      + `<linearGradient id="chS" x1="0" x2="1"><stop offset="0" stop-color="#000" stop-opacity=".45"/><stop offset=".35" stop-color="#fff" stop-opacity=".12"/><stop offset=".55" stop-color="#fff" stop-opacity=".05"/><stop offset="1" stop-color="#000" stop-opacity=".5"/></linearGradient>`
      + `<radialGradient id="chH"><stop offset="0" stop-color="#fff" stop-opacity=".45"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>${body}</svg>`;
  }
  const hue = s => { let h = 0; for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) % 360; return h; };
  const pick = a => a[Math.floor(Math.random() * a.length)];

  // Geometrie in Prozent der Bühne
  const geo = narrow => narrow ? { cx: 50, cy: 63, rx: 44, ry: 26, top: 37, deal: [50, 39], board: 58, pot: 69 }
                               : { cx: 50, cy: 61, rx: 41, ry: 27, top: 34, deal: [50, 36], board: 56, pot: 68 };
  function slotAngles(n) {
    const span = 250 * Math.PI / 180, step = Math.min(span / Math.max(1, n - 1), 52 * Math.PI / 180);
    const c = Math.floor(n / 2), shift = (n % 2 ? 0 : step / 2);
    return Array.from({ length: n }, (_, j) => Math.PI / 2 + (j - c) * step + shift);
  }

  let warnKey = '', warnT = null;
  let stage, prev = null, queue = [], talking = false, voice = false, lastCommentN = null;
  try { voice = localStorage.getItem('poker-voice') === '1'; } catch {}

  function init(el) {
    stage = el;
    const v = document.getElementById('voiceBtn');
    if (v) { const upd = () => { v.textContent = voice ? '🔊' : '🔇'; v.setAttribute('aria-label', voice ? 'Stimme aus' : 'Stimme an'); }; upd();
      v.onclick = () => { voice = !voice; try { localStorage.setItem('poker-voice', voice ? '1' : '0'); } catch {} upd(); if (voice) speak('Hallo, ich bin Lina. Viel Glück!'); }; }
  }

  /* ---------- Kommentare ---------- */
  function say(text, prio) {
    if (!text) return;
    text = text[0].toUpperCase() + text.slice(1);
    queue.push({ text, prio });
    while (queue.length > 4) { const k = queue.findIndex(q => !q.prio); queue.splice(k < 0 ? 0 : k, 1); }
    if (!talking) next();
  }
  function next() {
    const q = queue.shift(); const el = document.getElementById('dealerSay');
    if (!q || !el) { talking = false; return; }
    talking = true; el.textContent = q.text;
    el.parentElement.classList.remove('pop'); void el.offsetWidth; el.parentElement.classList.add('pop');
    speak(q.text);
    setTimeout(next, Math.max(1700, Math.min(3500, q.text.length * 55)));
  }
  function speak(t) {
    if (!voice || !window.speechSynthesis) return;
    try { const u = new SpeechSynthesisUtterance(t.replace(/[♠♥♦♣]/g, m => ({ '♠': ' Pik', '♥': ' Herz', '♦': ' Karo', '♣': ' Kreuz' }[m]))); u.lang = 'de-DE'; u.rate = 1.05; u.pitch = 1.1;
      const de = speechSynthesis.getVoices().find(x => /^de/.test(x.lang) && /female|anna|helena|petra|marlene|vicki/i.test(x.name)) || speechSynthesis.getVoices().find(x => /^de/.test(x.lang)); if (de) u.voice = de;
      speechSynthesis.cancel(); speechSynthesis.speak(u); } catch {}
  }
  function commentLog(line, st, myId) {
    const me = (st.seats.find(p => p.id === myId) || {}).name;
    const who = n => n === me ? 'du' : n;
    let m;
    if ((m = line.match(/^(.+?): Fold$/))) return pick([`${who(m[1])} passt. Vernünftig.`, `${who(m[1])} wirft die Karten weg.`, `Und ${who(m[1])} steigt aus.`, `${who(m[1])}: Fold. Nächstes Mal!`]);
    if ((m = line.match(/^(.+?): Check$/))) return pick([`${who(m[1])} checkt.`, `Check von ${who(m[1])}.`, `${who(m[1])} klopft auf den Tisch: Check.`]);
    if ((m = line.match(/^(.+?): Call (\d+)$/))) return pick([`${who(m[1])} geht mit, ${fmt(m[2])} Chips.`, `${who(m[1])} bezahlt ${fmt(m[2])}.`, `Call von ${who(m[1])}. Neugierig?`]);
    if ((m = line.match(/^(.+?): Setzt (\d+)$/))) return pick([`${who(m[1])} eröffnet mit ${fmt(m[2])}!`, `${who(m[1])} setzt ${fmt(m[2])}. Wer geht mit?`]);
    if ((m = line.match(/^(.+?): Erhöht auf (\d+)$/))) return pick([`${who(m[1])} erhöht auf ${fmt(m[2])}! Druck auf den Tisch.`, `Raise von ${who(m[1])} auf ${fmt(m[2])}. Mutig!`, `Oha, ${who(m[1])} legt nach: ${fmt(m[2])}.`]);
    if ((m = line.match(/^(.+?): All-in (\d+)$/))) return pick([`ALL-IN! ${who(m[1])} schiebt alles rein: ${fmt(m[2])}!`, `${who(m[1])} geht All-in! Jetzt wird's spannend.`]);
    if ((m = line.match(/^(.+?) gewinnt (\d+) \(alle anderen ausgestiegen\)$/))) return `Alle raus! ${m[1] === me ? 'Du holst' : m[1] + ' holt'} sich ${fmt(m[2])} ohne Showdown.`;
    if ((m = line.match(/^(.+?) gewinnt (\d+) mit (.+)$/))) return `${m[1] === me ? 'Glückwunsch! Du gewinnst' : 'Glückwunsch, ' + m[1] + '! Du gewinnst'} ${fmt(m[2])} mit ${m[3]}.`;
    if ((m = line.match(/^Hand #(\d+)/))) return pick(['Neue Hand! Ich teile aus.', 'Karten kommen. Viel Glück!', `Hand Nummer ${m[1]}. Ich mische und teile aus.`]);
    if ((m = line.match(/^(.+?) setzt sich an den Tisch$/))) return `Willkommen, ${m[1]}! Nimm Platz.`;
    if ((m = line.match(/^(.+?) holt neue Chips$/))) return `Frische Chips für ${m[1]}. Auf ein Neues!`;
    if ((m = line.match(/^(.+?): Zeit abgelaufen$/))) return pick([`Zeit ist um, ${who(m[1])}!`, `${who(m[1])} war zu langsam. Ich mache weiter.`]);
    if ((m = line.match(/^(.+?) übernimmt als Geber/))) return `${m[1]} ist jetzt Geber. Es geht gleich weiter!`;
    if ((m = line.match(/^(.+?) ist nicht da$/))) return `${m[1]} ist nicht da. Ich werfe für ${m[1]} weg.`;
    return '';
  }

  /* ---------- Animationen ---------- */
  const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  function center(el) { const r = el.getBoundingClientRect(), s = stage.getBoundingClientRect(); return [r.left + r.width / 2 - s.left, r.top + r.height / 2 - s.top]; }
  function pt(xp, yp) { const s = stage.getBoundingClientRect(); return [s.width * xp / 100, s.height * yp / 100]; }
  function flyIn(el, from, opt = {}) {
    if (!el || reduce()) return; const [x, y] = center(el);
    const base = getComputedStyle(el).transform; const b = base && base !== 'none' ? base : '';
    el.animate([{ transform: `translate(${from[0] - x}px,${from[1] - y}px) ${b} rotate(${opt.rot ?? -35}deg) scale(${opt.scale ?? .55})`, opacity: opt.op ?? .2 },
                { transform: b || 'none', opacity: 1 }],
      { duration: opt.dur || 420, delay: opt.delay || 0, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' });
  }
  // fliegende Kopie (Chips/Karten) von A nach B, mit kleinem Bogen
  function ghost(html, from, to, opt = {}) {
    if (reduce()) return; const fx = document.getElementById('fx'); if (!fx) return;
    const g = document.createElement('div'); g.className = 'flyer ' + (opt.cls || ''); g.innerHTML = html;
    g.style.left = from[0] + 'px'; g.style.top = from[1] + 'px'; fx.appendChild(g);
    const dx = to[0] - from[0], dy = to[1] - from[1], lift = opt.lift ?? Math.min(40, Math.hypot(dx, dy) * .18);
    const a = g.animate([
      { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: 0 },
      { transform: `translate(calc(-50% + ${dx / 2}px),calc(-50% + ${dy / 2 - lift}px)) scale(1.12)`, opacity: 1, offset: .5 },
      { transform: `translate(calc(-50% + ${dx}px),calc(-50% + ${dy}px)) ${opt.endT || 'scale(1)'}`, opacity: opt.fade ? 0 : 1, offset: 1 }],
      { duration: opt.dur || 520, delay: opt.delay || 0, easing: 'cubic-bezier(.45,.05,.25,1)', fill: 'both' });
    a.onfinish = () => g.remove();
    return (opt.delay || 0) + (opt.dur || 520);
  }
  // Zahl hochzählen (Gewinn auf dem Namensschild)
  function countUp(el, from, to, delay) {
    if (!el || reduce() || from === to) return; const t0 = performance.now() + delay;
    el.textContent = fmt(from);
    const step = t => { const k = Math.min(1, Math.max(0, (t - t0) / 900)); el.textContent = fmt(Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3)))); if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }
  // Element erst nach einer Weile einblenden (z. B. Pot-Stapel, wenn die Chips angekommen sind)
  function appear(el, delay) { if (!el || reduce()) return; el.animate([{ opacity: 0, transform: getComputedStyle(el).transform === 'none' ? 'scale(.8)' : getComputedStyle(el).transform }, { opacity: 1 }], { duration: 220, delay, fill: 'backwards' }); }

  /* ---------- Darstellung ---------- */
  function render(st, ctx) {
    if (!stage || !st) return;
    const { myId, myHole, streets } = ctx;
    const narrow = (stage.parentElement.clientWidth || innerWidth) < 640, G = geo(narrow);
    stage.classList.toggle('narrow', narrow);
    const n = st.seats.length, meI = Math.max(0, st.seats.findIndex(p => p.id === myId));
    const angs = slotAngles(Math.max(n, 2));
    const live = streets.includes(st.phase), done = st.phase === 'done';
    const pos = {};
    let html = '';
    st.seats.forEach((p, i) => {
      const rel = (i - meI + n) % n, j = (rel + Math.floor(n / 2)) % n, a = angs[j];
      const cos = Math.cos(a), sin = Math.sin(a);
      const P = k => [G.cx + G.rx * k * cos, G.cy + G.ry * k * sin];
      const isSelf = p.id === myId, seat = P(1.13), hole = isSelf ? P(.6) : P(.8), bet = isSelf ? [G.cx - G.rx * .3, P(.72)[1]] : P(.6), stk = [G.cx + G.rx * .9 * Math.cos(a + .34), G.cy + G.ry * .86 * Math.sin(a + .34)];
      pos[p.id] = { seat, hole, bet };
      const isMe = p.id === myId, out = (!p.inHand && st.phase !== 'lobby') || p.folded;
      const turn = live && i === st.turn, win = done && p.won > 0;
      const shown = p.show || (isMe && p.inHand && !p.folded && myHole ? myHole : null);
      if (p.inHand && !p.folded) html += `<div class="hole${isMe ? ' mine' : ''}" data-hole="${esc(p.id)}" style="left:${hole[0]}%;top:${hole[1]}%">${shown ? card(shown[0]) + card(shown[1]) : card() + card()}</div>`;
      if (!narrow && p.chips > 0) html += `<div class="pstk" style="left:${stk[0]}%;top:${stk[1]}%">${stack(p.chips, 3)}</div>`;
      if (p.bet > 0) html += `<div class="bet" data-bet="${esc(p.id)}" style="left:${bet[0]}%;top:${bet[1]}%">${stack(p.bet, 3)}<span>${fmt(p.bet)}</span></div>`;
      if (i === st.dealer && st.phase !== 'lobby') { const d = [G.cx + G.rx * .74 * Math.cos(a - .28), G.cy + G.ry * .74 * Math.sin(a - .28)]; html += `<div class="dbtn" style="left:${d[0]}%;top:${d[1]}%">D</div>`; }
      const lab = win ? '+' + fmt(p.won) + (p.hand ? ' · ' + p.hand : '') : p.away ? 'abwesend' : p.chips === 0 && !p.inHand && st.phase !== 'lobby' ? 'ohne Chips' : live ? (p.last || '') : '';
      html += `<div class="seat${turn ? ' turn' : ''}${out ? ' out' : ''}${win ? ' win' : ''}${isMe ? ' self' : ''}" data-seat="${esc(p.id)}" style="left:${seat[0]}%;top:${seat[1]}%">
        ${lab ? `<div class="act${/All-in/.test(lab) ? ' allin' : /Fold/.test(lab) ? ' fold' : ''}">${esc(lab)}</div>` : ''}
        <div class="av" style="--h:${hue(p.name)}">${esc((p.name || '?')[0].toUpperCase())}${turn && ctx.turnMs ? `<svg class="ring" viewBox="0 0 36 36"><circle cx="18" cy="18" r="17" pathLength="100" style="animation-duration:${ctx.turnMs}ms;animation-delay:-${Math.max(0, Math.min(ctx.turnMs, Date.now() - (ctx.turnStart || Date.now())))}ms"/></svg>` : ''}</div>
        <div class="plate"><div class="nm">${esc(p.name)}${isMe ? ' (du)' : ''}</div><div class="ch">${fmt(p.chips)}</div></div></div>`;
    });
    document.getElementById('seats').innerHTML = html;
    const board = st.phase === 'lobby' ? [] : st.board;
    document.getElementById('board').innerHTML = [0, 1, 2, 3, 4].map(i => card(board[i] || '?')).join('');
    document.getElementById('board').style.top = G.board + '%';
    const potEl = document.getElementById('potBox'); potEl.style.top = G.pot + '%';
    potEl.innerHTML = st.phase === 'lobby' ? `<span class="potv">${n} von 8 am Tisch</span>` : (st.pot ? stack(st.pot, 5) : '') + `<span class="potv">Pot ${fmt(st.pot || 0)}</span>`;
    const tray = document.getElementById('tray'); tray.style.top = (G.top + 1.5) + '%'; if (!tray.firstChild) tray.innerHTML = stack(0, 6, true);

    /* Ereignisse seit dem letzten Bild */
    const dealPt = pt(...G.deal), potPt = pt(50, G.pot);
    const P = prev;
    if (P && P.code === ctx.code) {
      const newHand = st.handNo !== P.hand && live;
      // Kommentare zu neuen Protokollzeilen
      const N = st.logN || 0;
      const fresh = lastCommentN !== null && N > lastCommentN ? st.log.slice(-Math.min(N - lastCommentN, 6)) : [];
      fresh.filter(l => !/ gewinnt /.test(l)).forEach(l => say(commentLog(l, st, myId)));
      lastCommentN = N;
      if (newHand) {
        // austeilen: zwei Runden, links vom Geber beginnend
        const order = []; for (let k = 1; k <= n; k++) { const q = st.seats[(st.dealer + k) % n]; if (q && q.inHand) order.push(q.id); }
        order.forEach((id, k) => { const h = stage.querySelector(`[data-hole="${CSS.escape(id)}"]`); if (!h) return; const cs = h.querySelectorAll('.c');
          flyIn(cs[0], dealPt, { delay: k * 110, rot: -60 }); flyIn(cs[1], dealPt, { delay: (order.length + k) * 110, rot: 60 }); });
        st.seats.forEach(p => { if (p.bet > 0 && pos[p.id]) { const el = stage.querySelector(`[data-bet="${CSS.escape(p.id)}"]`); if (el) flyIn(el, pt(...pos[p.id].seat), { rot: 0, scale: .9, op: 1, dur: 480 }); } });
        const mine = document.getElementById('myCards'); if (mine) mine.querySelectorAll('.c').forEach((c, k) => flyIn(c, dealPt, { delay: 250 + k * order.length * 110, dur: 520 }));
      } else {
        if (board.length > P.board) {
          const bs = document.getElementById('board').querySelectorAll('.c');
          for (let k = P.board; k < board.length; k++) flyIn(bs[k], dealPt, { delay: (k - P.board) * 180 + 300, rot: 0, dur: 460 });
          const nm = { 3: 'Der Flop', 4: 'Der Turn', 5: 'Der River' }, ks = [];
          if (P.board < 3 && board.length >= 3) ks.push([3, board.slice(0, 3)]);
          for (let k = Math.max(4, P.board + 1); k <= board.length; k++) ks.push([k, [board[k - 1]]]);
          ks.forEach(([k, cs]) => say(`${nm[k]}: ${cs.map(cardTxt).join(' ')}`));
        }
        // Wie viele Chips hat jeder seit dem letzten Bild in die Mitte geschoben?
        const ended = board.length > P.board || (done && P.phase !== 'done');
        const put = p => Math.max(0, ((P.chips[p.id] ?? p.chips) - (P.won[p.id] || 0)) - (p.chips - (p.won || 0)));
        let arrive = 0;
        st.seats.forEach(p => {
          const add = put(p); if (!add || !pos[p.id] || !P.pos[p.id]) return;
          const from = pt(...pos[p.id].seat);
          if (!ended) { const el = stage.querySelector(`[data-bet="${CSS.escape(p.id)}"]`); if (el) flyIn(el, from, { rot: 0, scale: .9, op: 1, dur: 480 }); }
          else arrive = Math.max(arrive, ghost(stack(add, 3), from, pt(...P.pos[p.id].bet), { dur: 420 }));
        });
        // Ende der Setzrunde: Dealerin schiebt alle Einsätze in den Pot
        if (ended) {
          const startAt = arrive ? arrive + 120 : 0; let last = 0;
          st.seats.forEach(p => { const b = (P.bets[p.id] || 0) + (P.pos[p.id] ? put(p) : 0); if (b > 0 && P.pos[p.id]) last = Math.max(last, ghost(stack(b, 3), pt(...P.pos[p.id].bet), potPt, { delay: startAt, dur: 560, lift: 10 })); });
          const ps = document.querySelector('#potBox .stk'); if (ps && last) appear(ps, last - 60);
        }
        // Fold: Karten zurück zur Dealerin
        st.seats.forEach(p => { if (p.folded && !P.folded[p.id] && P.pos[p.id]) ghost(card() + card(), pt(...P.pos[p.id].hole), dealPt, { cls: 'hole', fade: true, dur: 560, endT: 'rotate(25deg) scale(.6)' }); });
        // Gewinner: Lina schiebt den Pot hinüber, Zähler läuft hoch
        fresh.filter(l => / gewinnt /.test(l)).forEach(l => say(commentLog(l, st, myId), true));
        if (done && P.phase !== 'done') {
          const potBefore = Object.values(P.tot).reduce((x, y) => x + y, 0) + st.seats.reduce((x, p) => x + (P.pos[p.id] ? put(p) : 0), 0);
          const delay = (arrive ? arrive + 120 : 0) + 900;
          const ps = document.querySelector('#potBox .stk'); if (ps) ps.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 150, delay, fill: 'forwards' });
          st.seats.forEach(p => { if (p.won > 0 && pos[p.id]) {
            ghost(stack(p.won || potBefore, 5), potPt, pt(...pos[p.id].seat), { delay, dur: 900, lift: 30, endT: 'scale(.8)', fade: true });
            const ch = stage.querySelector(`[data-seat="${CSS.escape(p.id)}"] .ch`); countUp(ch, p.chips - p.won, p.chips, delay + 500);
          } });
        }
      }
    } else {
      lastCommentN = st.logN || 0;
      say(st.phase === 'lobby' ? 'Willkommen am Tisch! Ich bin Lina und teile heute aus.' : 'Willkommen zurück am Tisch!');
    }
    const turnP = live && st.seats[st.turn];
    // Lina warnt 10 Sekunden vor Ablauf der Zugzeit
    const tKey = turnP ? st.handNo + ':' + st.turn + ':' + st.turnAt : '';
    if (tKey !== warnKey) {
      warnKey = tKey; clearTimeout(warnT);
      if (turnP && ctx.turnMs) { const left = ctx.turnMs - (Date.now() - (ctx.turnStart || Date.now()));
        if (left > 10500) warnT = setTimeout(() => say(turnP.id === myId ? 'Noch 10 Sekunden, du bist dran!' : `Noch 10 Sekunden, ${turnP.name}!`), left - 10000); }
    }
    const status = document.getElementById('dealerHint');
    if (status) status.textContent = st.phase === 'lobby' ? (ctx.isHost ? 'Wenn alle da sind: Spiel starten.' : 'Der Gastgeber startet, sobald alle da sind.') : done ? (st.paused ? 'Pause' : 'Nächste Hand gleich …') : turnP ? (turnP.id === myId ? 'Du bist am Zug' : turnP.name + ' ist am Zug') : '';
    prev = { code: ctx.code, hand: st.handNo, board: board.length, phase: st.phase, pos,
      bets: Object.fromEntries(st.seats.map(p => [p.id, p.bet || 0])), tot: Object.fromEntries(st.seats.map(p => [p.id, p.total || 0])),
      chips: Object.fromEntries(st.seats.map(p => [p.id, p.chips])), won: Object.fromEntries(st.seats.map(p => [p.id, p.won || 0])), folded: Object.fromEntries(st.seats.map(p => [p.id, !!p.folded])) };
  }
  // Emoji-Reaktion über einem Platz
  function emote(id, e) {
    if (!stage) return; const seat = stage.querySelector(`[data-seat="${CSS.escape(String(id))}"] .av`); const fx = document.getElementById('fx'); if (!seat || !fx) return;
    const [x, y] = center(seat), g = document.createElement('div'); g.className = 'emote'; g.textContent = e;
    g.style.left = (x + (Math.random() * 20 - 10)) + 'px'; g.style.top = y + 'px'; fx.appendChild(g);
    const a = g.animate([{ transform: 'translate(-50%,-50%) scale(.3)', opacity: 0 }, { transform: 'translate(-50%,-120%) scale(1.25)', opacity: 1, offset: .2 },
      { transform: 'translate(-50%,-260%) scale(1)', opacity: 1, offset: .75 }, { transform: 'translate(-50%,-330%) scale(.9)', opacity: 0 }], { duration: reduce() ? 1200 : 2200, easing: 'ease-out' });
    a.onfinish = () => g.remove();
  }
  return { init, render, say, card, emote };
})();
