/* Bowling Tool: 🏠 House & pair card (Plan). One look at what has worked here: by game, ball × game, where your feet went,
   conditions, and one clearly-labeled forecast (the only place the app models ahead). Built from your Game Day nights. */
(function (root) {
  'use strict';
  const BT = () => root.BT, E = () => root.BTEyes;
  const esc = (t) => String(t ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const k = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const avg = (a) => { const v = a.filter(Number.isFinite); return v.length ? v.reduce((x, y) => x + y, 0) / v.length : null; };
  const md = (a) => { const v = a.filter(Number.isFinite).sort((x, y) => x - y); return v.length ? v[Math.floor(v.length / 2)] : null; };
  const sd = (a) => { const v = a.filter(Number.isFinite); if (v.length < 2) return null; const m = avg(v); return Math.sqrt(v.reduce((s, x) => s + (x - m) * (x - m), 0) / (v.length - 1)); };
  const r0 = (x) => Math.round(x);
  const scoresOf = (s) => (Array.isArray(s.scores) && s.scores.length) ? s.scores : ((s.pinpal && s.pinpal.scores) || []);

  // prefer: the plan's start ball (the bag card's Start). When given, the Forecast opens with it so the page gives one answer.
  function build(house, lanes, sessions, lefty, prefer) {
    const all = (sessions || []).filter(s => s && Array.isArray(s.shots) && s.shots.some(z => z && z.type !== 'gameStart'));
    const at = all.filter(s => { const a = k(s.house), b = k(house); return a && b && (a === b || a.startsWith(b) || b.startsWith(a)) && (s.shots || []).filter(x => x && x.type !== 'gameStart' && !x.isFill && Number(x.shotNo || 1) < 2).length >= 5; }); // 5+ first balls make a night
    if (!at.length) return null;
    const pairN = lanes ? at.filter(s => s.lanes === lanes) : [];
    const use = pairN.length >= 3 ? pairN : at, scope = pairN.length >= 3 ? 'pair' : 'house';
    const X = (z) => !BT().standingPins(z).length;
    const shotsOf = (s) => (s.shots || []).filter(z => z && z.type !== 'gameStart');
    const gOf = (z) => Number(z.gameNo) || 1;
    // by game vs your overall
    const G = { 1: [], 2: [], 3: [] }, GA = { 1: [], 2: [], 3: [] };
    use.forEach(s => scoresOf(s).forEach((v, i) => { if (G[i + 1] && Number(v)) G[i + 1].push(Number(v)); }));
    all.forEach(s => scoresOf(s).forEach((v, i) => { if (GA[i + 1] && Number(v)) GA[i + 1].push(Number(v)); }));
    const overall = avg([].concat(GA[1], GA[2], GA[3]));
    const byGame = [1, 2, 3].map(g => ({ g, avg: avg(G[g]), n: G[g].length }));
    // ball × game strike %
    const sh = use.flatMap(s => shotsOf(s));
    const allX = sh.length ? sh.filter(X).length / sh.length : 0;
    const balls = {};
    sh.forEach(z => { const b = z.ball || '?', o = balls[b] = balls[b] || { ball: b, n: 0, x: 0, g: { 1: { n: 0, x: 0 }, 2: { n: 0, x: 0 }, 3: { n: 0, x: 0 } } }; o.n++; if (X(z)) o.x++; const c = o.g[Math.min(3, gOf(z))]; c.n++; if (X(z)) c.x++; });
    const grid = Object.values(balls).filter(o => o.n >= 6).sort((a, b) => b.n - a.n).slice(0, 5);
    // where your feet went: median feet per game (and G1's first 3 shots)
    const feet = [1, 2, 3].map(g => ({ g, f: md(sh.filter(z => gOf(z) === g).map(z => Number(z.feet))) })).filter(o => o.f != null);
    const f0 = md(use.map(s => { const a = shotsOf(s).filter(z => gOf(z) === 1).sort((p, q) => (Number(p.frame) || 0) - (Number(q.frame) || 0) || (p.at || 0) - (q.at || 0)).slice(0, 3); /* first 3 frames of game 1: shots are stored newest-first */ return md(a.map(z => Number(z.feet))); }));
    // conditions
    let hb = null; try { hb = E().houseBook(house, scope === 'pair' ? lanes : '', all, lefty); } catch (_e) {}
    const chips = [];
    try { const hr = BT().houseRead ? BT().houseRead(house, '') : ''; const O = BT().houseReadOptions ? BT().houseReadOptions(lefty) : []; const t = (O.find(o => o[0] === hr) || [])[1]; if (hr && t) chips.push({ t: t.replace(/\s*\(.*\)/, '') + ' (your read)', k: '' }); } catch (_e) {}
    try { const pn = (use.slice().sort((a, b) => b.savedAt - a.savedAt).find(s => s.pattern) || {}).pattern; const P = BT().lsGet('bt_oil_patterns_v1', []) || []; const p = P.find(x => x.name === pn && x.length); if (p) chips.push({ t: `${p.length} ft (you entered) · exit ~${Math.max(3, Math.round(p.length - 31))} (estimate)`, k: '' }); } catch (_e) {}
    if (hb && hb.mix) chips.push({ t: 'Possible carry over/under', k: 'warn' });
    if (hb && hb.cd && hb.cd.signs) { let tested = ''; try { const cc = E().carryCompare(all, lefty); if (cc && cc.with && cc.without && cc.with.n >= 3 && cc.without.n >= 3 && !(cc.with.drift != null && cc.without.drift != null && cc.with.drift < cc.without.drift - 1)) tested = '; your nights: no clear effect yet'; } catch (_e) {}
      chips.push({ t: `Possible carrydown (${hb.cd.plastic ? 'plastic' : 'urethane'} on pair${tested})`, k: tested ? '' : 'warn' }); }
    if (hb && hb.tough && hb.tough.tough) chips.push({ t: `${hb.tough.tough.l} tougher`, k: '' });
    // 🎯 Corner pin (10 righty / 7 lefty) here lately: 3+ channel misses over your last 3 nights here = alignment on that spare.
    try { if (root.BTEyes && root.BTEyes.cornerSpares) { const last = use.slice().sort((a, b) => b.savedAt - a.savedAt).slice(0, 3); let att = 0, made = 0, ch = 0, nights = 0;
      last.forEach(s0 => { const c = root.BTEyes.cornerSpares(s0.shots || [], lefty); if (!c) return; att += c.att; made += c.made; ch += c.channel; if (c.channel) nights++; });
      if (ch >= 3 && nights >= 2) chips.push({ t: `${lefty ? 7 : 10} pin: made ${made} of ${att} lately, ${ch} to the channel on ${nights} nights: check your spare alignment (stand farther ${lefty ? 'right' : 'left'}, spare ball straight across)`, k: 'warn' }); } } catch (_e) {}
    const ph = sh.filter(z => BT().isPocketHit(z)); if (sh.length >= 20) chips.push({ t: `Pocket ${r0(ph.length / sh.length * 100)}% · carry ${ph.length ? r0(ph.filter(X).length / ph.length * 100) : 0}%`, k: '' });
    // 🔮 forecast (theory): best G1 ball and its usual start, first move timing, a shrunk G1 range
    let fc = null;
    { const g1 = grid.map(o => ({ o, c: o.g[1] })).filter(x => x.c.n >= 4).sort((a, b) => (b.c.x + 0.5) / (b.c.n + 1) - (a.c.x + 0.5) / (a.c.n + 1))[0];
      // The ball you've actually been opening with here (most of your last 4 nights; a tie goes to the latest) leads;
      // otherwise the best game 1 strike rate. The Plan's Ball section uses the same ball.
      const opens = use.slice().sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0)).slice(0, 4).map(s => { const f = shotsOf(s).slice().sort((a, b) => (a.at || 0) - (b.at || 0))[0]; return f && f.ball; }).filter(Boolean);
      const oc = {}; opens.forEach(b => { oc[b] = (oc[b] || 0) + 1; });
      const topOpen = Object.keys(oc).sort((a, b) => oc[b] - oc[a] || opens.indexOf(a) - opens.indexOf(b))[0];
      // Opener = the best game 1 results here (8+ game 1 shots), with a small edge for the ball you opened with last time.
      // Counting openings alone picked a ball that faded (Ion Max at Imperial).
      const lastOpen = opens[0];
      const g1b = grid.map(o => ({ o, c: o.g[1] })).filter(x => x.c.n >= 8).map(x => ({ x, s: (x.c.x + 0.5) / (x.c.n + 1) + (x.o.ball === lastOpen ? 0.05 : 0) })).sort((a, b) => b.s - a.s)[0];
      const ball = prefer ? prefer : g1b ? g1b.x.o.ball : topOpen && oc[topOpen] >= 2 ? topOpen : g1 ? g1.o.ball : (grid[0] && grid[0].ball);
      const st = ball ? sh.filter(z => z.ball === ball && gOf(z) === 1) : [];
      const line = st.length ? `${md(st.map(z => Number(z.feet)))}/${md(st.map(z => Number(z.arrows)))}` : null;
      const mv = hb && hb.moves && hb.moves.length ? hb.moves : [];
      const mG = mv.length ? r0(avg(mv.map(r => r.mv.g))) : null, mF = mv.length ? r0(avg(mv.map(r => Number(r.mv.f) || 0))) : null;
      const deeper = mv.filter(r => hb.deep(r.mv.d) === 'deeper').length, dir = mv.length ? (deeper * 2 === mv.length ? 'mixed' : deeper * 2 > mv.length ? (lefty ? 'right' : 'left') : (lefty ? 'left' : 'right')) : null; // a split goes to the read, not a coin flip
      const boards = mv.length ? Math.max(1, r0(avg(mv.map(r => r.mv.boards || 1)))) : null;
      const m = avg(G[1]), s = sd(G[1]), n = G[1].length, base = overall;
      const est = m != null && base != null ? (n * m + 3 * base) / (n + 3) : null, w = Math.min(20, Math.max(10, s || 0));
      // Nights you opened with it here (the first shot of the night), and its game 1 strikes.
      const openN = ball ? use.filter(s => { const f = shotsOf(s).slice().sort((a, b) => (a.at || 0) - (b.at || 0))[0]; return f && f.ball === ball; }).length : 0;
      fc = { ball, openN, x1: st.filter(X).length, n1: st.length, line, mG, mF, dir, boards, lo: est != null ? r0(est - w) : null, hi: est != null ? r0(est + w) : null, n: use.length };
    }
    return { house, lanes, scope, nights: use.length, overall, byGame, grid, allX, feet, f0, chips, fc };
  }

  function html(C, lefty) {
    if (!C) return '';
    const cell = (c, base) => { if (!c || c.n < 3) return '<div class="hc-c hc-na">–</div>'; const p = c.x / c.n, d = p - base; return `<div class="hc-c ${d >= 0.08 ? 'hc-up' : d <= -0.08 ? 'hc-dn' : ''}" title="${c.x} of ${c.n}">${r0(p * 100)}<small>${c.x}/${c.n}</small></div>`; };
    const gb = C.byGame.filter(o => o.avg != null);
    const lo = gb.length ? Math.min(...gb.map(o => o.avg)) : null;
    const games = gb.length ? `<div class="hc-lbl">By game <span class="dim">(vs your Game Day average ${C.overall != null ? r0(C.overall) : "–"})</span></div><div class="hc-games">${gb.map(o => { const d = C.overall != null ? r0(o.avg - C.overall) : 0; return `<div class="hc-g ${d >= 4 ? 'hc-up' : d <= -4 ? 'hc-dn' : ''}${o.avg === lo && gb.length > 1 ? ' hc-lo' : ''}"><div class="hc-gl">G${o.g}</div><div class="hc-gv">${r0(o.avg)} <span>${d > 0 ? '+' : d < 0 ? '−' : ''}${Math.abs(d) || ''}</span></div></div>`; }).join('')}</div>` : '';
    const grid = C.grid.length ? `<div class="hc-lbl">Ball × game <span class="dim">(strike %, strikes / shots)</span></div><div class="hc-t"><div></div><div class="hc-h">G1</div><div class="hc-h">G2</div><div class="hc-h">G3</div>${C.grid.map(o => `<div class="hc-b">${esc(o.ball)}</div>${[1, 2, 3].map(g => cell(o.g[g], C.allX)).join('')}`).join('')}</div>` : '';
    let drift = '';
    if (C.feet.length >= 2) {
      const pts = (C.f0 != null ? [{ g: 'start', f: C.f0 }] : []).concat(C.feet.map(o => ({ g: 'G' + o.g, f: o.f })));
      const fs = pts.map(p => p.f), mn = Math.min(...fs), mx = Math.max(...fs), span = Math.max(2, mx - mn), W = 330, x = (i) => 30 + i * (W - 60) / Math.max(1, pts.length - 1), y = (f) => 40 - (f - mn) / span * 28;
      // higher board = deeper (left for a righty): drawn higher on the chart
      drift = `<div class="hc-lbl">Where your feet went <span class="dim">(board; up = ${lefty ? 'right' : 'left'})</span></div><svg viewBox="0 0 ${W} 58" class="hc-svg" role="img" aria-label="Feet by game"><polyline points="${pts.map((p, i) => `${x(i).toFixed(1)},${y(p.f).toFixed(1)}`).join(' ')}" fill="none" stroke="#5fd3b5" stroke-width="2"/>${pts.map((p, i) => `<circle cx="${x(i).toFixed(1)}" cy="${y(p.f).toFixed(1)}" r="3" fill="#5fd3b5"/><text x="${x(i).toFixed(1)}" y="56" text-anchor="middle" class="tr-ax">${p.g} · ${p.f}</text>`).join('')}</svg>`;
    }
    const chips = C.chips.length ? `<div class="hc-chips">${C.chips.map(c => `<span class="hc-chip ${c.k === 'warn' ? 'hc-warn' : ''}">${esc(c.t)}</span>`).join('')}</div>` : '';
    const f = C.fc; const fcH = f && f.ball ? `<div class="hc-fc"><div class="hc-fcl">🔮 Forecast · theory, not history <span class="dim">(${f.n} night${f.n === 1 ? '' : 's'}${f.n < 4 ? ', low confidence' : ''})</span></div>Open ${esc(f.ball)}${f.line ? ` at ${esc(f.line)}` : ''}.${f.mG ? ` Expect your first move ${f.mF ? `around game ${f.mG} frame ${f.mF}` : `in game ${f.mG}`}, ${f.dir === 'mixed' ? `about ${f.boards}: your nights went both ways, so let the read decide (light / long → right, early / high → left)` : `about ${f.boards} ${f.dir}`}.` : ''}${f.lo != null ? ` Likely game 1: ${f.lo}–${f.hi} <span class="dim">(your game 1s here, pulled toward your overall average, ± one spread, 10–20 pins)</span>.` : ''}</div>` : '';
    return `<div class="panel hc"><div class="hc-top"><b>🏠 ${esc(C.house)}${C.scope === 'pair' && C.lanes ? ` · ${esc(C.lanes)}` : ''}</b><span class="small dim">${C.nights} night${C.nights === 1 ? '' : 's'}${C.scope === 'house' && C.lanes ? ` · whole house (under 3 on ${esc(C.lanes)})` : ''}</span></div>${games}${grid}${drift}${chips}${fcH}${(() => { try { return startHereHtml(startHere(C.house, C.lanes, BT().lsGet(BT().KEYS.GAME_SESSIONS, []) || [], lefty), lefty); } catch (_e) { return ''; } })()}</div>`;
  }


  // 🎯 Start here: the ball and line that found the pocket at this house (game 1), how much room your misses had,
  // and your PinPal strike rate by ball here. Evidence for practice to confirm, not an order.
  function startHere(house, lanes, sessions, lefty) {
    const all = (sessions || []).filter(s => s && Array.isArray(s.shots));
    const at = all.filter(s => { const a = k(s.house), b = k(house); return a && b && (a === b || a.startsWith(b) || b.startsWith(a)) && (s.shots || []).filter(x => x && x.type !== 'gameStart' && !x.isFill && Number(x.shotNo || 1) < 2).length >= 5; }); // 5+ first balls make a night
    const pairN = lanes ? at.filter(s => s.lanes === lanes) : [];
    const use = pairN.length >= 3 ? pairN : at, scope = pairN.length >= 3 ? 'pair' : 'house';
    const C = root.BTCoach; let R = null; try { R = C && C.releaseRange ? C.releaseRange(all) : null; } catch (_e) {}
    const odd = (z) => { if (!z.sensor || !R || !R.speed) return false; const v = (kk) => Number(z.sensor[kk]); const out = (kk, pad) => R[kk] && Number.isFinite(v(kk)) && (v(kk) < R[kk].lo - pad || v(kk) > R[kk].hi + pad); return out('speed', 0.1) || out('rpm', 1) || out('rot', 1) || out('tilt', 1) || out('loft', 0.1); };
    const X = (z) => !BT().standingPins(z).length, PK = (z) => X(z) || BT().isPocketHit(z);
    const sh = use.flatMap(s => (s.shots || []).filter(z => z && z.type !== 'gameStart' && !z.isFill && !(C && C.isHurtShot && C.isHurtShot(s, z))));
    // a shot reads the line if it wasn't a poor release (Witsee normal beats your tag when there's a sensor reading)
    const reads = (z) => z.sensor && R && R.speed ? !odd(z) : Number(z.executionQuality) !== 1;
    // 1) ball + line in game 1
    const L = {};
    sh.filter(z => (Number(z.gameNo) || 1) === 1 && z.ball && z.feet !== '' && z.feet != null && reads(z)).forEach(z => { const f = Math.round(Number(z.feet)), a = Math.round(Number(z.arrows)); if (!Number.isFinite(f) || f > 45) return; const key = `${z.ball}|${f}|${Number.isFinite(a) ? a : ''}`; const o = L[key] = L[key] || { ball: z.ball, f, a: Number.isFinite(a) ? a : null, n: 0, pk: 0, x: 0, nights: new Set() }; o.n++; if (PK(z)) o.pk++; if (X(z)) o.x++; o.nights.add(z.at ? new Date(z.at).toDateString() : ''); });
    const lines = Object.values(L).filter(o => o.n >= 4).map(o => ({ ...o, nights: o.nights.size, sc: 0.5 * (o.pk + 1) / (o.n + 2) + 0.5 * (o.x + 0.5) / (o.n + 1) })).sort((p, q) => q.sc - p.sc).slice(0, 3);
    // 2) room to miss (all games here): your mark miss, release normal
    const outS = lefty ? 'left' : 'right';
    const side = (m) => m === 'rightRecovered' || m === 'rightMiss' ? 'right' : m === 'leftHeld' || m === 'leftMiss' ? 'left' : m === 'noMiss' ? 'on' : '';
    const M = { on: { n: 0, pk: 0 }, right: { n: 0, pk: 0, high: 0, light: 0, eye: {} }, left: { n: 0, pk: 0, high: 0, light: 0, eye: {} } };
    sh.filter(z => !odd(z)).forEach(z => { const sd = side(z.miss); if (!sd) return; const o = M[sd]; o.n++; if (PK(z)) o.pk++; const p = String(z.pocket || ''); if (o.high != null) { if (p === 'Pocket high' || p === 'Brooklyn' || p === (lefty ? 'Missed right' : 'Missed left')) o.high++; if (p === 'Pocket light' || p === (lefty ? 'Missed left' : 'Missed right')) o.light++; (z.obs || []).forEach(t => { const k2 = String(t).toLowerCase().replace(/^long$/, 'too long'); o.eye[k2] = (o.eye[k2] || 0) + 1; }); } });
    const roomTxt = (sd) => { const o = M[sd]; if (o.n < 3) return o.n ? `${o.n} shot${o.n === 1 ? '' : 's'} so far` : 'none yet'; const r = o.pk / o.n, isOut = sd === outS; const half = Math.ceil(o.n / 2);
      const verdict = isOut ? (r >= 0.6 ? (o.light >= half ? 'came back, but light' : '<b>room to miss outside</b>') : o.light >= half ? '<b>little recovery outside</b>' : 'mixed') : (r >= 0.6 ? (o.high >= half ? 'held, but high' : '<b>room to miss inside</b>') : o.high >= half ? '<b>inside hooks: little hold</b>' : 'mixed');
      // Outside misses: why they fail. High = found friction too soon and crossed over; light / wide = never recovered. Your Eye tags say more.
      const why = isOut && o.n - o.pk >= 2 ? ` <span class="dim">· misses: ${o.high} came in high (too much friction), ${o.light} stayed light / wide (not enough)${Object.keys(o.eye).length ? ` · your Eye: ${Object.entries(o.eye).sort((a, b) => b[1] - a[1]).map(([t2, v]) => `${t2} ${v}`).join(', ')}` : ' · tap Your Eye (too early / too long) on these to learn which'}</span>` : '';
      return `${o.pk} of ${o.n} found the pocket → ${verdict}${o.n < 10 ? ' <span class="dim">(small sample)</span>' : ''}${why}`; };
    // 3) PinPal: first-ball strike % by ball here (last 3 years), balls you still throw
    let pp = [];
    try { const H = root.BTHistory, h = H && H.load ? H.load() : null; if (h && Array.isArray(h.games)) {
      const mine = [...new Set(all.flatMap(s => (s.shots || []).map(z => z && z.ball)).filter(Boolean))].filter(b => !(BT().isRetired && BT().isRetired(b)));
      const map = H.ballMap ? H.ballMap(mine) : {}; const since = new Date(Date.now() - 3 * 365 * 864e5).toISOString().slice(0, 10); const P = {};
      h.games.filter(g => g && g.d >= since && g.h && (k(g.h) === k(house) || k(g.h).startsWith(k(house)) || k(house).startsWith(k(g.h)))).forEach(g => (g.f || []).forEach(x => { if (!Array.isArray(x) || x[0] > 9 || x[1] < 0) return; const nm = map[h.balls[x[1]]]; if (!nm || !mine.includes(nm)) return; const o = P[nm] = P[nm] || { ball: nm, n: 0, x: 0 }; o.n++; if (x[2] === 10) o.x++; }));
      pp = Object.values(P).filter(o => o.n >= 30).sort((p, q) => q.x / q.n - p.x / p.n).slice(0, 4); } } catch (_e) {}
    // 4) 🎳 10s here: single 10s per pocket hit at this house (all nights here) vs everywhere, and by ball (10+ pocket hits)
    let tens = null;
    try { const is10 = (z) => { const st = BT().standingPins(z); return (st.length === 1 && Number(st[0]) === 10) || z.leaveTag === 'Flat 10' || z.leaveTag === 'Ringing 10'; };
      const ph = (L0) => L0.filter(z => z && z.type !== 'gameStart' && !z.isFill && z.ball && !BT().isSpareBall(z.ball) && BT().isPocketHit(z));
      const here = ph(at.flatMap(s => s.shots || [])), every = ph(all.flatMap(s => s.shots || []));
      if (here.length >= 20) { const byB = {}; here.forEach(z => { const o = byB[z.ball] = byB[z.ball] || { ball: z.ball, n: 0, t: 0 }; o.n++; if (is10(z)) o.t++; });
        const B = Object.values(byB).filter(o => o.n >= 10).map(o => ({ ...o, r: Math.round(o.t / o.n * 100) })).sort((p, q) => p.r - q.r);
        tens = { r: Math.round(here.filter(is10).length / here.length * 100), n: here.length, all: every.length ? Math.round(every.filter(is10).length / every.length * 100) : null, B }; } } catch (_e) {}
    // 5) 🪓 Splits here: rate per first ball vs everywhere, what led to them, and how often inside misses held
    let spl = null;
    try { const fb = (L0) => L0.flatMap(s => (s.shots || []).filter(z => z && z.type !== 'gameStart' && !z.isFill && !(Number(z.shotNo) >= 2))).length;
      const rows = at.flatMap(s => BT().splitRows(s, lefty)), rowsAll = all.flatMap(s => BT().splitRows(s, lefty)), n = fb(at), nAll = fb(all);
      if (n >= 30 && rows.length >= 3) { const c = {}; let hi = 0, lo = 0; rows.forEach(r => { c[r.cause] = (c[r.cause] || 0) + 1; if (r.cause === 'good') { const pk = String(r.z.pocket || ''); if (/high|Brooklyn/i.test(pk) || pk === (lefty ? 'Missed right' : 'Missed left')) hi++; else if (/light|Missed/i.test(pk)) lo++; } });
        const h = BT().holdCount(at, lefty), hA = BT().holdCount(all, lefty);
        spl = { r: Math.round(rows.length / n * 1000) / 10, n: rows.length, all: nAll ? Math.round(rowsAll.length / nAll * 1000) / 10 : null, made: rows.filter(r => r.made).length, c, h, hA, hi, lo }; } } catch (_e) {}
    // 6) 🏠 Your end of the house: PinPal averages by cover (pearl / hybrid / solid) on this pair, on the pairs at this end, and house-wide.
    let endR = null;
    try { const H = root.BTHistory, B = BT(); const mp = String(lanes || '').match(/(\d{1,3})\D+(\d{1,3})/);
      if (H && H.has && H.has() && mp) { const mh = H.matchHouse(house), G = mh ? H.filter({ house: mh }) : [];
        const c = B.lsGet(B.KEYS.CSV_CACHE, null), rows = B.withCustomBalls ? B.withCustomBalls((c && c.rows) || []) : ((c && c.rows) || []), cov = {}; rows.forEach(r => { cov[B.ballName(r)] = String(B.ballCover(r) || '').toLowerCase(); });
        const map = H.ballMap(Object.keys(cov)), kind = (g) => { const cv = cov[map[H.mainBall(g)]] || ''; return /pearl/.test(cv) ? 'pearl' : /hybrid/.test(cv) ? 'hybrid' : /solid/.test(cv) ? 'solid' : ''; };
        const lo = (g) => { const m2 = String(g.lanes || '').match(/(\d{1,3})\D+(\d{1,3})/); return m2 ? Math.min(+m2[1], +m2[2]) : null; };
        const maxL = G.reduce((a, g) => { const m2 = String(g.lanes || '').match(/(\d{1,3})\D+(\d{1,3})/); return m2 ? Math.max(a, +m2[1], +m2[2]) : a; }, 0), me = Math.min(+mp[1], +mp[2]);
        if (maxL >= 12) { const seg = Math.max(2, Math.round(maxL / 12)), size = Math.ceil(maxL / seg / 2) * 2, s0 = Math.floor((me - 1) / size) * size + 1, s1 = Math.min(maxL, s0 + size - 1);
          const agg = (L0) => { const o = { n: L0.length }; ['pearl', 'hybrid', 'solid'].forEach(k2 => { const a = L0.filter(g => kind(g) === k2); o[k2] = a.length ? { n: a.length, avg: Math.round(a.reduce((x, g) => x + g.s, 0) / a.length * 10) / 10 } : null; }); return o; };
          const pairG = G.filter(g => lo(g) === me), endG = G.filter(g => { const l = lo(g); return l != null && l >= s0 && l <= s1; });
          if (endG.length >= 30) endR = { s0, s1, pair: `${mp[1]}-${mp[2]}`, P: agg(pairG), E: agg(endG), A: agg(G.filter(g => lo(g) != null)) }; } } } catch (_e) {}
    if (!lines.length && !pp.length && M.right.n + M.left.n < 3) return null;
    return { house, lanes, scope, nights: use.length, lines, M, roomTxt, outS, pp, tens, spl, endR };
  }
  function startHereHtml(S, lefty) {
    if (!S) return '';
    const pct = (a, b) => b ? Math.round(a / b * 100) : 0;
    const inS = S.outS === 'right' ? 'left' : 'right';
    const L = S.lines.length ? `<ol class="nr-list" style="margin-top:4px">${S.lines.map((o, i) => `<li><b>${esc(o.ball)}</b> at ${o.f}${o.a != null ? '/' + o.a : ''}: pocket ${pct(o.pk, o.n)}%, ${o.x} X in ${o.n} shots <span class="dim">(${o.nights} night${o.nights === 1 ? '' : 's'})</span></li>`).join('')}</ol>` : '<div class="small dim">Not enough game 1 shots on one ball and line yet (4+ each).</div>';
    const room = `<div class="hc-lbl">Room to miss <span class="dim">(your mark read; poor releases left out)</span></div><div class="small" style="opacity:1">Outside (${S.outS} of mark): ${S.roomTxt(S.outS)}<br>Inside (${inS} of mark): ${S.roomTxt(inS)}${S.M.on.n >= 3 ? `<br>On your mark: ${S.M.on.pk} of ${S.M.on.n} found the pocket` : ''}</div>`;
    const T = S.tens, tens = T ? `<div class="hc-lbl">🎳 10s here <span class="dim">(single 10s per pocket hit, all your nights here)</span></div><div class="small" style="opacity:1"><b>${T.r}%</b> of ${T.n} pocket hits${T.all != null ? ` (your average ${T.all}%)` : ''}.${T.B.length >= 2 ? ` Fewest: ${T.B.slice(0, 2).map(o => `${esc(o.ball)} ${o.r}% <span class="dim">(${o.n})</span>`).join(', ')}. Most: ${esc(T.B[T.B.length - 1].ball)} ${T.B[T.B.length - 1].r}% <span class="dim">(${T.B[T.B.length - 1].n})</span>.` : ''}</div>` : '';
    const P2 = S.spl, CN = (BT().SPLIT_CAUSE || {}), spl = P2 ? `<div class="hc-lbl">🪓 Splits here <span class="dim">(first balls, all your nights here)</span></div><div class="small" style="opacity:1"><b>${P2.r}%</b> of first balls (${P2.n}, made ${P2.made})${P2.all != null ? `, your average ${P2.all}%` : ''}. What led to them: ${Object.entries(P2.c).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${esc(CN[k] || k)} ${v}${k === 'good' && (P2.hi || P2.lo) ? ` (${P2.hi} high, ${P2.lo} light)` : ''}`).join(' · ')}.${P2.h.n >= 5 ? ` Inside misses held <b>${P2.h.held} of ${P2.h.n}</b> here (${pct(P2.h.held, P2.h.n)}%${P2.hA.n >= 10 ? `, your average ${pct(P2.hA.held, P2.hA.n)}%` : ''}).` : ''}</div>` : '';
    const ER = S.endR, endH = ER ? (() => { const cell = (o) => o ? `${o.avg} <span class="dim">(${o.n})</span>` : '–';
        // A leader needs 5+ games and a 3+ pin edge over the next cover; otherwise it's a tie.
        // Covers within 3 pins of the best share the lead ("pearl/hybrid"); when every cover is that close it's a tie.
        const lead = (o) => { const L0 = ['pearl', 'hybrid', 'solid'].filter(k2 => o[k2] && o[k2].n >= 5).sort((a, b) => o[b].avg - o[a].avg); if (!L0.length) return '';
          const top = L0.filter(k2 => o[L0[0]].avg - o[k2].avg < 3); return top.length === L0.length && L0.length > 1 ? 'tie' : top.join('/'); };
        const le = lead(ER.E), la = lead(ER.A), lp = lead(ER.P);
        return `<div class="hc-lbl">🏠 Your end of the house <span class="dim">(PinPal, lanes ${ER.s0}–${ER.s1})</span></div><div style="overflow-x:auto"><table class="bs-tbl small" style="font-size:13px;margin-top:4px"><tr><th></th><th>Pearl</th><th>Hybrid</th><th>Solid</th></tr>
          <tr><td style="white-space:nowrap"><b>${esc(ER.pair)}</b></td><td>${cell(ER.P.pearl)}</td><td>${cell(ER.P.hybrid)}</td><td>${cell(ER.P.solid)}</td></tr>
          <tr><td style="white-space:nowrap">Lanes ${ER.s0}–${ER.s1}</td><td>${cell(ER.E.pearl)}</td><td>${cell(ER.E.hybrid)}</td><td>${cell(ER.E.solid)}</td></tr>
          <tr><td style="white-space:nowrap">Whole house</td><td>${cell(ER.A.pearl)}</td><td>${cell(ER.A.hybrid)}</td><td>${cell(ER.A.solid)}</td></tr></table></div>
          <div class="small" style="opacity:1">${(() => { const nice = (x) => x.split('/').join(' and '), pl = (x) => x.includes('/') ? 'lead' : 'leads';
            const a = !le ? '' : le === 'tie' ? `No cover leads at this end${la && la !== 'tie' ? ` (house-wide, ${nice(la)} ${pl(la)})` : ''}.` : le === la ? `This end plays like the house: ${nice(le)} ${pl(le)}.` : le.split('/').includes(la) ? `At this end ${nice(le)} run even; house-wide, ${la} leads.` : `This end favors <b>${nice(le)}</b>; house-wide, ${la === 'tie' ? 'no cover leads' : `${nice(la)} ${pl(la)}`}.`;
            const b = lp && lp !== 'tie' && lp !== le ? ` Your pair goes its own way: <b>${nice(lp)}</b> ${pl(lp)} on ${esc(ER.pair)}.` : ''; return a + b; })()}</div>`; })() : '';
    const pp = S.pp.length ? `<div class="hc-lbl">PinPal here, last 3 years <span class="dim">(first-ball strike %)</span></div><div class="small" style="opacity:1">${S.pp.map(o => `${esc(o.ball)} ${pct(o.x, o.n)}% <span class="dim">(${o.n})</span>`).join(' · ')}</div>` : '';
    return `<div class="hc-fc" style="border-color:rgba(99,230,210,.55)"><div class="hc-fcl" style="color:var(--accent)">🎯 Start here · from your nights ${S.scope === 'pair' && S.lanes ? 'on ' + esc(S.lanes) : 'at this house'} (${S.nights}) · practice decides</div><div class="small dim">Game 1, good releases only: ball and line that found the pocket</div>${L}${room}${pp}${tens}${spl}${endH}<div class="small dim" style="margin-top:6px">History says what to try first. If practice shows a different ball reading better, go with your eyes.</div></div>`;
  }
  root.BTHouseCard = { build, html, startHere, startHereHtml };
})(typeof window !== 'undefined' ? window : globalThis);
