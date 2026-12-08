/* Gemeinsame Helfer für alle Mini-Games: Codes, Einladungslinks, App-Links, Teilen. */
window.FG = (() => {
  const SITE = 'https://elisagiuriato14-svg.github.io/Pokrerrunde';
  const ROOT = (() => { try { return new URL('.', document.currentScript.src).href; } catch { return location.origin + '/'; } })();
  const C = window.Capacitor;
  const IS_APP = !!(C && C.isNativePlatform && C.isNativePlatform());
  const GAMES = { P: { page: ROOT + 'poker/index.html', name: 'Poker' }, W: { page: ROOT + 'wett/index.html', name: 'Wettbüro' }, R: { page: ROOT + 'rubbel/index.html', name: 'Rubbellos' }, M: { page: ROOT + 'werwolf/index.html', name: 'Werwolf' }, T: { page: ROOT + 'rennen/index.html', name: 'Tierrennen' } };
  const codeFrom = u => { const m = String(u || '').match(/(?:join\/|#)([A-Za-z0-9]{5})(?![A-Za-z0-9])/); return m ? m[1].toUpperCase() : null; };
  const gameOf = c => GAMES[c && c[0]] || GAMES.P;
  const rand = () => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] / 4294967296; };
  const newCode = prefix => { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let c = prefix; for (let i = 0; i < 4; i++) c += A[Math.floor(rand() * A.length)]; return c; };
  const shareLink = c => (IS_APP || !/^https?:$/.test(location.protocol) ? SITE + '/' : ROOT) + '#' + c;
  const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
  async function invite(c, btn, label) {
    const url = shareLink(c), text = 'Spiel mit mir ' + gameOf(c).name + '! Code ' + c + ' oder Link: ' + url;
    const Share = C && C.Plugins && C.Plugins.Share;
    try {
      if (IS_APP && Share) { await Share.share({ title: gameOf(c).name, text, url }); return; }
      if (navigator.share && matchMedia('(pointer: coarse)').matches) { await navigator.share({ title: gameOf(c).name, text, url }); return; }
    } catch (e) { if (e && e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(url); if (btn) { btn.textContent = 'Link kopiert'; setTimeout(() => btn.textContent = label || 'Freunde einladen', 1800); } }
    catch { if (btn) btn.textContent = url; }
  }
  const ICE = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }]
    .concat(Array.isArray(window.POKER_TURN) ? window.POKER_TURN : [])
    .concat([{ urls: ['turn:eu-0.turn.peerjs.com:3478', 'turn:us-0.turn.peerjs.com:3478'], username: 'peerjs', credential: 'peerjsp' }]);
  const PS = new URLSearchParams(location.search).get('ps');
  const PEER_OPTS = Object.assign(PS ? { host: PS.split(':')[0], port: +PS.split(':')[1], path: '/', secure: false } : {}, { config: { iceServers: ICE } });
  if (IS_APP && C.Plugins && C.Plugins.App) {
    C.Plugins.App.addListener('appUrlOpen', e => { const c = codeFrom(e && e.url); if (c) location.href = gameOf(c).page + '#' + c; });
  }
  return { SITE, ROOT, IS_APP, GAMES, codeFrom, gameOf, rand, newCode, shareLink, invite, store, PEER_OPTS };
})();
