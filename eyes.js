/* Bowling Tool: 👀 Second set of eyes. Short, evidence-backed signals for Game Day from tonight's reads and your
   history at this house and pair: lane vs lane (tonight and over time), when the lanes usually change here, a ball
   that fades late, and the lines that have worked here (the lane map). Every signal names its evidence; with thin
   data it says nothing. It describes what has happened; it never predicts a score.
   Exposes window.BTEyes. */
(function (root) {
  'use strict';
  const H = () => root.BTHistory, P = () => root.BTPinPal, BT = () => root.BT;
  const MIRROR = { 1: 1, 2: 3, 3: 2, 4: 6, 5: 5, 6: 4, 7: 10, 8: 9, 9: 8, 10: 7 };
  const LIGHT_R = new Set(['10', '6-10', '1-2-4-10', '1-2-4-7', '2-4-5-8', '2-8', '1-2-10', '1-2-4-7-10', '6', '3-6-10']);
  const HIGH_R = new Set(['4', '4-9', '4-6', '4-6-7-10', '4-6-10', '4-7-10', '4-6-7', '8-10', '4-10', '4-7-9', '7', '4-7', '2-4-5-8-10']);
  const mir = (k) => k.split('-').map(Number).map(p => MIRROR[p]).sort((a, b) => a - b).join('-');
  const leaveSide = (key, lefty) => { if (!key) return ''; const k = lefty ? mir(key) : key; return HIGH_R.has(k) ? 'high' : LIGHT_R.has(k) ? 'light' : ''; };
  const pairOf = (s) => (String(s || '').match(/\d+/g) || []).map(String);
  const gm = (n) => `${n} game${n === 1 ? '' : 's'}`, nt = (n) => `${n} night${n === 1 ? '' : 's'}`;
  const r1 = (x) => Math.round(x * 10) / 10;

  // ---------- tonight: which lane is hooking more? (from your reads; poor shots only when you said they told you something)
  function shotSide(s, lefty) {
    const pk = String(s.pocket || ''), obs = Array.isArray(s.obs) ? s.obs : [];
    let v = 0;
    if (pk === 'Pocket high' || pk === 'Brooklyn' || pk === (lefty ? 'Missed right' : 'Missed left')) v += 1;
    if (pk === 'Pocket light' || pk === (lefty ? 'Missed left' : 'Missed right')) v -= 1;
    if (obs.includes('Too early')) v += 1; if (obs.includes('Too long')) v -= 1;
    // A flush hit that leaves the 10 (ringing, kickback, flat) is a carry / energy read, not a hook read.
    if (!v && (pk === 'Pocket flush' || s.leaveTag === 'Ringing 10' || s.leaveTag === 'Flat 10' || ['wrap', 'kickback', 'weak'].includes(s.keyPin))) return 0;
    if (!v) { const lv = BT().standingPins(s).sort((a, b) => a - b).join('-'), sd = leaveSide(lv, lefty); v = sd === 'high' ? 1 : sd === 'light' ? -1 : 0; }
    return v;
  }
  const counts = (s) => s.laneInfo === true || !(Number(s.executionQuality) === 1 || s.miss === 'rightMiss' || s.miss === 'leftMiss');
  function tonightLanes(shots, lanes, lefty) {
    const pr = pairOf(lanes); if (pr.length < 2) return null;
    const by = {}; pr.forEach(l => { by[l] = { n: 0, hi: 0, lo: 0 }; });
    shots.filter(s => s && s.type !== 'gameStart' && by[String(s.lane)] && counts(s)).forEach(s => { const b = by[String(s.lane)], v = shotSide(s, lefty); b.n++; if (v > 0) b.hi++; if (v < 0) b.lo++; });
    const [a, b] = pr.map(l => ({ l, ...by[l], idx: by[l].n ? (by[l].hi - by[l].lo) / by[l].n : 0 }));
    if (a.n < 4 || b.n < 4) return null;
    const d = a.idx - b.idx; if (Math.abs(d) < 0.35) return { same: true, a, b };
    const more = d > 0 ? a : b, less = d > 0 ? b : a;
    return { more, less };
  }

  // ---------- corner-pin spares (the 10, or the 7 for lefties): makes, and which way you miss it
  function cornerSpares(shots, lefty) {
    const C = lefty ? 7 : 10, o = { pin: C, att: 0, made: 0, missed: 0, inside: 0, channel: 0, thin: 0, unknown: 0, missBalls: {} };
    (shots || []).forEach(x => { if (!x || x.type === 'gameStart' || !x.second || !Array.isArray(x.second.left)) return;
      const lv = BT().standingPins(x); const single = lv.length === 1 && lv[0] === C;
      const leftC = x.second.left.length === 1 && x.second.left[0] === C;
      if (single) { o.att++; if (!x.second.left.length) o.made++; }
      if (leftC && single) { o.missed++; const m = x.second.miss; if (m === 'inside' || m === 'channel' || m === 'thin') o[m]++; else o.unknown++; const bl = x.second.ball || x.ball || '?'; o.missBalls[bl] = (o.missBalls[bl] || 0) + 1; } });
    const sides = [['channel', o.channel], ['inside', o.inside], ['thin', o.thin]].sort((a, b) => b[1] - a[1]);
    o.pattern = sides[0][1] >= 2 && sides[0][1] > sides[1][1] ? sides[0][0] : '';
    o.tip = o.pattern === 'channel' ? `Missing the ${C} to the channel points to alignment: check your feet and target on the ${C} (you may be lined up too thin or drifting).`
      : o.pattern === 'inside' ? (() => { const spare = Object.keys(o.missBalls).filter(b => { try { return BT().isSpareBall(b); } catch (_e) { return false; } }).reduce((s, b) => s + o.missBalls[b], 0);
          // Already on the spare ball: it isn't the ball hooking, it's the line. Same target, feet left (righty) sends it farther right.
          return spare >= Math.ceil(o.inside / 2) ? `Missing the ${C} inside with your spare ball means the line, not the ball: keep your target and move your feet ${lefty ? 'right' : 'left'} 1–2 boards, and check you're not pulling it at the line.`
            : `Missing the ${C} inside means the ball is hooking: flatten your release or use your spare ball, and if it keeps happening move your feet.`; })()
      : o.pattern === 'thin' ? `Chopping the ${C}: you're close. Aim a half board more toward the middle of the pin.` : '';
    return o;
  }

  // ---------- tonight: is one lane tougher to get to the pocket / to strike? (all shots, with poor shots split out)
  function tonightTough(shots, lanes) {
    const pr = pairOf(lanes); if (pr.length < 2) return null;
    const by = {}; pr.forEach(l => { by[l] = { l, n: 0, p: 0, x: 0, miss: 0, poorMiss: 0, good: 0, goodP: 0 }; });
    shots.filter(s => s && s.type !== 'gameStart' && by[String(s.lane)]).forEach(s => { const b = by[String(s.lane)], ph = BT().isPocketHit(s), x = !BT().standingPins(s).length;
      const poor = !counts(s); b.n++; if (ph) b.p++; if (x) b.x++; if (!ph) { b.miss++; if (poor) b.poorMiss++; } if (!poor) { b.good++; if (ph) b.goodP++; } });
    const [a, b] = pr.map(l => by[l]); if (a.n < 5 || b.n < 5) return null;
    const pp = (o) => o.p / o.n, sx = (o) => o.x / o.n, cy = (o) => o.p ? o.x / o.p : 0;
    let tough = null, kind = '';
    if (Math.abs(pp(a) - pp(b)) >= 0.25 && Math.abs(a.p - b.p) >= 2) { tough = pp(a) < pp(b) ? a : b; kind = 'pocket'; }
    else if (Math.abs(sx(a) - sx(b)) >= 0.3 && Math.abs(a.x - b.x) >= 2) { tough = sx(a) < sx(b) ? a : b; kind = 'strike'; }
    const easy = tough ? (tough === a ? b : a) : null;
    const noCarry = [a, b].filter(o => o.p >= 5 && pp(o) >= 0.8 && cy(o) <= 0.45);
    return { a, b, tough, easy, noCarry, kind };
  }

  // ---------- history at this pair (PinPal): each frame's lane from the game's starting lane
  function pairHistory(house, lanes, lefty) {
    const h = H() && H().load ? H().load() : null; if (!h) return null;
    const hn = H().matchHouse(house); const pr = pairOf(lanes); if (!hn || pr.length < 2) return null;
    const G = H().filter({ house: hn }).filter(g => g.lanes === pr.join('-'));
    const by = {}; pr.forEach(l => { by[l] = { f: 0, x: 0, hi: 0, lo: 0 }; });
    let used = 0;
    G.forEach(g => { const st = String(g.start || ''); if (!pr.includes(st)) return; used++; const other = st === pr[0] ? pr[1] : pr[0];
      g.f.filter(x => x[0] <= 9).forEach(x => { const l = x[0] % 2 ? other : st, b = by[l]; b.f++; if (x[2] === 10) { b.x++; return; } const sd = leaveSide(P().pinsOf(x[4]).join('-'), lefty); if (sd === 'high') b.hi++; if (sd === 'light') b.lo++; }); });
    const L = pr.map(l => { const b = by[l], idx = b.f ? (b.hi - b.lo) / b.f : 0, ex2 = b.f ? (b.hi + b.lo) / b.f : 0; return { l, ...b, idx, v: Math.max(1e-6, ex2 - idx * idx), xp: b.f ? b.x / b.f : 0 }; });
    // Is one lane really different, or is it chance? z = difference / its standard error (|z| ≥ 2 ≈ 95%).
    const z = L[0].f && L[1].f ? (L[0].idx - L[1].idx) / Math.sqrt(L[0].v / L[0].f + L[1].v / L[1].f) : 0;
    return { games: used, all: G.length, L, z, house: hn, G };
  }

  // ---------- when the lanes usually change here: game 1 → 3 at this pair (PinPal), and your past Game Day moves
  function transition(house, lanes, sessions) {
    const out = {};
    const ph = H() && H().load && H().load() ? pairHistory(house, lanes, false) : null;
    const G = ph ? ph.G : [];
    const byGn = (n) => { const gs = G.filter(g => g.gn === n); return gs.length ? { n: gs.length, avg: gs.reduce((a, g) => a + g.s, 0) / gs.length } : null; };
    const g1 = byGn(1), g3 = byGn(3); if (g1 && g3 && g1.n >= 6 && g3.n >= 6) out.drop = { g1, g3, d: g3.avg - g1.avg };
    // Past Game Day nights here: the frame of your first move in game 2
    const hk = String(house || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const nights = (sessions || []).filter(s => s && String(s.house || '').toLowerCase().replace(/[^a-z0-9]/g, '') === hk && (!lanes || s.lanes === lanes));
    const firsts = [];
    nights.forEach(s => { const g2 = (s.shots || []).filter(x => x && x.type !== 'gameStart' && !x.isFill && Number(x.gameNo) === 2).sort((a, b) => (a.at || 0) - (b.at || 0));
      const g1l = (s.shots || []).filter(x => x && x.type !== 'gameStart' && !x.isFill && Number(x.gameNo) === 1).sort((a, b) => (a.at || 0) - (b.at || 0)).pop();
      let prev = g1l; for (const x of g2) { if (prev && x.feet != null && prev.feet != null && (x.feet !== prev.feet || x.arrows !== prev.arrows)) { firsts.push({ frame: Number(x.frame) || 0, d: (x.feet - prev.feet) }); break; } prev = x; } });
    if (firsts.length >= 2) { const fr = Math.round(firsts.reduce((a, f) => a + f.frame, 0) / firsts.length), dv = r1(firsts.reduce((a, f) => a + f.d, 0) / firsts.length); out.move = { n: firsts.length, nights: nights.length, frame: fr, boards: dv }; }
    return out;
  }

  // ---------- a ball that fades late here (PinPal games matched to your arsenal names)
  function ballFade(house, ball) {
    const h = H() && H().load ? H().load() : null; if (!h || !ball) return null;
    const hn = H().matchHouse(house); if (!hn) return null;
    const map = H().ballMap([ball]); const pps = Object.keys(map).filter(p => map[p] === ball); if (!pps.length) return null;
    const G = H().filter({ house: hn }).filter(g => pps.includes(H().mainBall(g, h)));
    const by = (n) => { const gs = G.filter(g => g.gn === n); return gs.length ? { n: gs.length, avg: gs.reduce((a, g) => a + g.s, 0) / gs.length } : null; };
    const a = by(1), c = by(3); if (!a || !c || a.n < 4 || c.n < 4) return null;
    return { g1: a, g3: c, d: c.avg - a.avg };
  }

  // ---------- 🗺️ Lane map: the lines that have worked here (Game Day nights), overall and by game
  function laneMap(house, lanes, sessions) {
    const hk = String(house || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const nights = (sessions || []).filter(s => s && String(s.house || '').toLowerCase().replace(/[^a-z0-9]/g, '') === hk && (s.shots || []).filter(x => x && x.type !== 'gameStart' && !x.isFill && Number(x.shotNo || 1) < 2).length >= 5);
    const onPair = nights.filter(s => !lanes || s.lanes === lanes), use = onPair.length ? onPair : nights;
    const m = {};
    use.forEach(s => (s.shots || []).forEach(x => { if (!x || x.type === 'gameStart' || x.feet == null || x.arrows == null) return;
      const k = `${x.ball || '?'}|${x.feet}|${x.arrows}`, g = Number(x.gameNo) || 1; const o = m[k] = m[k] || { ball: x.ball || '?', feet: x.feet, arrows: x.arrows, n: 0, x: 0, p: 0, bp: {}, games: {}, nights: new Set() };
      o.n++; o.nights.add(s.id); if (!BT().standingPins(x).length) o.x++; if (BT().isPocketHit(x)) o.p++; if (x.bp != null) o.bp[x.bp] = (o.bp[x.bp] || 0) + 1; const gg = o.games[g] = o.games[g] || { n: 0, x: 0 }; gg.n++; if (!BT().standingPins(x).length) gg.x++; }));
    const rows = Object.values(m).filter(o => o.n >= 5).map(o => ({ ...o, nights: o.nights.size, bp: Object.entries(o.bp).sort((a, b) => b[1] - a[1])[0] ? Number(Object.entries(o.bp).sort((a, b) => b[1] - a[1])[0][0]) : null, sc: (o.x + 0.25 * (o.p - o.x)) / (o.n + 2) })) // strikes first, a little credit for pocket hits that didn't carry
      .sort((a, b) => b.sc - a.sc);
    // Best line in each game (4+ shots in that game): how your line has moved with the lanes here.
    const byGame = {}; [1, 2, 3].forEach(g => { const c = Object.values(m).map(o => ({ o, gg: o.games[g] })).filter(x => x.gg && x.gg.n >= 4).sort((a, b) => (b.gg.x + 0.5) / (b.gg.n + 1) - (a.gg.x + 0.5) / (a.gg.n + 1))[0]; if (c) byGame[g] = { ball: c.o.ball, feet: c.o.feet, arrows: c.o.arrows, x: c.gg.x, n: c.gg.n }; });
    return { rows, byGame, pair: onPair.length > 0, nights: use.length };
  }

  // ---------- 📒 House book: what you did here before, on one page (from your Game Day nights)
  // 🛣️ Lane by lane: each lane's line story for one night (start, moves with game/frame, end), results, and whether the two lanes played different lines.
  function laneStory(sess, lefty) {
    const m = String((sess && sess.lanes) || '').match(/(\d{1,3})\D+(\d{1,3})/); if (!m) return null;
    const pair = [m[1], m[2]], inW = lefty ? 'right' : 'left', outW = lefty ? 'left' : 'right';
    const fr = ((sess && sess.shots) || []).filter(z => z && z.type !== 'gameStart' && !z.isFill && !(Number(z.shotNo) >= 2)).sort((a, b) => (a.at || 0) - (b.at || 0));
    const has = (z) => z.feet != null && z.feet !== '' && z.arrows != null && z.arrows !== '';
    const fmt = (z) => z ? `${z.feet}/${z.arrows}` : '';
    const lanes = {};
    pair.forEach(ln => {
      const all = fr.filter(z => String(z.lane || '') === ln), seq = all.filter(has); if (!all.length) return;
      const moves = []; for (let i = 1; i < seq.length; i++) { const a = seq[i - 1], b = seq[i]; if (Number(a.feet) !== Number(b.feet) || Number(a.arrows) !== Number(b.arrows)) { const d = Number(b.feet) - Number(a.feet); moves.push({ g: Number(b.gameNo) || 1, f: b.frame, at: b.at || 0, from: fmt(a), to: fmt(b), d, dir: d ? (d > 0 ? inW : outW) : '' }); } }
      const X = all.filter(z => !BT().standingPins(z).length).length, P = all.filter(z => BT().isPocketHit(z)).length;
      const hi = all.filter(z => /high|Brooklyn/i.test(String(z.pocket || ''))).length, lo = all.filter(z => /light/i.test(String(z.pocket || ''))).length;
      const net = seq.length >= 2 ? Number(seq[seq.length - 1].feet) - Number(seq[0].feet) : 0;
      lanes[ln] = { n: all.length, X, P, hi, lo, calls: all.filter(z => z.who === 'lane' || z.who === 'match').length, start: fmt(seq[0]), end: fmt(seq[seq.length - 1]), moves, net, netDir: net ? (net > 0 ? inW : outW) : '' };
    });
    if (!lanes[pair[0]] || !lanes[pair[1]]) return null;
    // Did the two lanes ever play lines 2+ boards apart?
    // Counts only when it lasts: 3+ shots in a row with the two lanes' lines 2+ boards apart (one move carried a frame late doesn't count).
    const cur = {}; let differ = false, run = 0; fr.forEach(z => { if (!has(z)) return; cur[String(z.lane || '')] = z; const a = cur[pair[0]], b = cur[pair[1]]; if (a && b && (Math.abs(a.feet - b.feet) >= 2 || Math.abs(a.arrows - b.arrows) >= 2)) { if (++run >= 3) differ = true; } else run = 0; });
    const m0 = lanes[pair[0]].moves[0], m1 = lanes[pair[1]].moves[0];
    const first = m0 && (!m1 || m0.at <= m1.at) ? pair[0] : m1 ? pair[1] : '';
    return { pair, lanes, differ, first, inW, outW };
  }
  function laneStoryText(st) {
    if (!st) return '';
    const one = (ln) => { const o = st.lanes[ln]; if (!o.moves.length) return `${ln} held ${o.start || 'its line'} all night`;
      const m = o.moves[0]; return `${ln} moved ${m === o.moves[0] && st.first === ln ? 'first ' : ''}at G${m.g} F${m.f}${o.net ? ` and finished ${Math.abs(o.net)} ${o.netDir}` : ''} (${o.start} → ${o.end})`; };
    return `${one(st.pair[0])}; ${one(st.pair[1])}.`;
  }
  function houseBook(house, lanes, sessions, lefty) {
    const hk = String(house || '').toLowerCase().replace(/[^a-z0-9]/g, ''); if (!hk) return null;
    const nights = (sessions || []).filter(s => s && String(s.house || '').toLowerCase().replace(/[^a-z0-9]/g, '') === hk).sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
    if (!nights.length) return null;
    const onPair = lanes ? nights.filter(s => s.lanes === lanes) : [];
    const use = onPair.length ? onPair : nights;
    const deep = (d) => (d > 0) !== !!lefty ? 'deeper' : 'out'; // righty: higher board = deeper (left)
    const isX = (x) => !BT().standingPins(x).length, isP = (x) => BT().isPocketHit(x);
    const rows = use.map(s => {
      const ch = (s.shots || []).filter(x => x && x.type !== 'gameStart').sort((a, b) => (a.at || 0) - (b.at || 0)), fr = ch.filter(x => !x.isFill);
      if (fr.length < 5) return null; // a stray night (a shot or two logged by mistake) isn't a night
      const g1 = fr.filter(x => (Number(x.gameNo) || 1) === 1), first = fr[0];
      let mv = null, sw = null;
      for (let i = 1; i < fr.length; i++) { const a = fr[i - 1], b = fr[i];
        if (!mv && a.feet != null && b.feet != null && (a.feet !== b.feet || a.arrows !== b.arrows)) { const nx = fr.slice(i, i + 3); mv = { g: Number(b.gameNo) || 1, f: b.frame, d: (b.feet - a.feet) || (b.arrows - a.arrows), boards: Math.abs(b.feet - a.feet), eyes: Math.abs(b.arrows - a.arrows), to: `${b.feet}/${b.arrows}`, ok: nx.filter(isP).length >= 2 && nx.filter(isX).length >= 1 }; }
        if (!sw && a.ball && b.ball && a.ball !== b.ball) { const nx = fr.slice(i, i + 4); sw = { g: Number(b.gameNo) || 1, f: b.frame, from: a.ball, to: b.ball, x: nx.filter(isX).length, n: nx.length }; } }
      return { s, date: new Date(s.savedAt), scores: s.scores || [], open: { ball: first.ball, line: first.feet != null && first.arrows != null ? `${first.feet}/${first.arrows}${first.bp != null ? '/' + first.bp : ''}` : '(line not logged)', x: g1.filter(x => x.ball === first.ball).filter(isX).length, n: g1.filter(x => x.ball === first.ball).length, sw1: g1.some(x => x.ball && x.ball !== first.ball) }, mv, sw };
    }).filter(Boolean);
    let lm = null; try { lm = laneMap(house, lanes, sessions); } catch (_e) {}
    let cs = null; try { cs = cornerSpares(use.flatMap(s => s.shots || []), lefty); } catch (_e) {}
    let tough = null; try { const all = use.flatMap(s => s.shots || []); tough = lanes ? tonightTough(all, lanes) : null; } catch (_e) {}
    let mix = null; try { const pl = (() => { const P = (root.BT && BT().lsGet) ? (BT().lsGet('bt_oil_patterns_v1', []) || []) : []; const pn = (use.find(s => s.pattern) || {}).pattern; const m = P.find(p => pn && p.name === pn && p.length) || P.find(p => String(p.center || '').toLowerCase().replace(/[^a-z0-9]/g, '') === hk && p.length); return m ? Number(m.length) : null; })();
      const per = use.map(s => tenMix(s.shots, lefty, pl)).filter(Boolean); if (per.length >= 2) { const all = tenMix(use.flatMap(s => s.shots || []), lefty, pl); if (all) mix = Object.assign(all, { nights: per.length, of: use.length }); } } catch (_e) {}
    let cd = null; try { const T = use.map(s => ({ t: trafficOf(s), c: carrySign(s.shots, lefty) })).filter(o => o.t && o.t.carry >= 1 && o.c); if (T.length) cd = { n: T.length, signs: T.filter(o => o.c.sign).length, carry: Math.max(...T.map(o => o.t.carry)), plastic: Math.max(...T.map(o => o.t.plastic || 0)), est: T.some(o => o.t.est), drift: T.map(o => o.c.drift).filter(Number.isFinite) }; } catch (_e) {}
    // 🔁 Repeats over your last nights here (newest 3): which way pocket hits missed, and the poor-shot reason you felt most.
    let rep = null; try { const last = nights.slice().sort((a, b) => b.savedAt - a.savedAt).slice(0, 3);
      const lean = last.map(s => { const sh = (s.shots || []).filter(z => z && z.type !== 'gameStart'); const nx = sh.filter(z => BT().isPocketHit(z) && BT().standingPins(z).length); const hi = nx.filter(z => /high/i.test(String(z.pocket || ''))).length, lo = nx.filter(z => /light/i.test(String(z.pocket || ''))).length; return hi + lo >= 3 ? (hi >= lo * 2 ? 'high' : lo >= hi * 2 ? 'light' : '') : ''; });
      const faults = last.map(s => { const m = {}; (s.shots || []).forEach(z => { if (z && z.fault) m[z.fault] = (m[z.fault] || 0) + 1; }); const t = Object.entries(m).sort((a, b) => b[1] - a[1])[0]; return t && t[1] >= 2 ? t[0] : ''; });
      const runOf = (a) => { if (!a[0]) return null; let n = 0; while (n < a.length && a[n] === a[0]) n++; return n >= 2 ? { v: a[0], n } : null; };
      rep = { lean: runOf(lean), fault: runOf(faults) }; } catch (_e) {}
    const moves = rows.filter(r => r.mv), worked = moves.filter(r => r.mv.ok);
    const avgMove = moves.length ? { g: Math.round(moves.reduce((a, r) => a + r.mv.g, 0) / moves.length), deeper: moves.filter(r => deep(r.mv.d) === 'deeper').length } : null;
    // 🛣️ Lane by lane on this pair, across your nights: which lane moved first, when, and where each finished.
    let lanesBy = null; try { if (onPair.length >= 2) { const st = onPair.map(s => laneStory(s, lefty)).filter(Boolean);
      if (st.length >= 2) { const pr = st[0].pair, agg = {}; pr.forEach(ln => { const mv = st.map(x => x.lanes[ln].moves[0]).filter(Boolean), nets = st.map(x => x.lanes[ln].net);
          agg[ln] = { first: st.filter(x => x.differ && x.first === ln).length, moved: mv.length, g: mv.length ? Math.round(mv.reduce((a, m) => a + m.g, 0) / mv.length) : null, net: Math.round(nets.reduce((a, b) => a + b, 0) / nets.length * 2) / 2, X: st.reduce((a, x) => a + x.lanes[ln].X, 0), n: st.reduce((a, x) => a + x.lanes[ln].n, 0), hi: st.reduce((a, x) => a + x.lanes[ln].hi, 0), lo: st.reduce((a, x) => a + x.lanes[ln].lo, 0) }; });
        lanesBy = { pair: pr, nights: st.length, differ: st.filter(x => x.differ).length, agg, inW: st[0].inW, outW: st[0].outW }; } } } catch (_e) {}
    return { house, lanes, pair: onPair.length > 0, nights: rows, lm, cs, tough, moves, worked, avgMove, deep, mix, cd, rep, lanesBy };
  }

  function houseBookHtml(hb, lefty, opt) {
    opt = opt || {};
    if (!hb) return '';
    const esc = (t) => String(t ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const dt = (d) => d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
    const L = [];
    const best = hb.lm && (hb.lm.byGame[1] || hb.lm.rows[0]);
    if (best && !opt.noLines) L.push(`<li><b>Open with:</b> ${esc(best.ball)} ${esc(best.feet)}/${esc(best.arrows)}: ${best.x} strikes in ${best.n}${hb.lm.byGame[1] ? ' in game 1s' : ''}.</li>`);
    if (!opt.noLines) [2, 3].forEach(g => { const b = hb.lm && hb.lm.byGame[g]; if (b && (!best || b.feet !== best.feet || b.arrows !== best.arrows || b.ball !== best.ball)) L.push(`<li><b>Game ${g}:</b> ${esc(b.ball)} ${esc(b.feet)}/${esc(b.arrows)} has worked best (${b.x} in ${b.n}).</li>`); });
    if (hb.avgMove) L.push(`<li><b>First move:</b> ${hb.moves.length >= 3 ? 'usually' : `${hb.moves.length === 1 ? 'one night' : 'two nights'} (low confidence):`} in game ${hb.avgMove.g}; ${hb.avgMove.deeper} of ${hb.moves.length} nights you went deeper. ${hb.worked.length} of ${hb.moves.length} first moves worked (2 of the next 3 in the pocket).</li>`);
    if (hb.lanesBy) { const B = hb.lanesBy, w = (n) => n ? `${Math.abs(n)} ${n > 0 ? B.inW : B.outW}` : 'no net move';
      const lane = (ln) => { const a = B.agg[ln]; return `<b>${esc(ln)}</b>: ${B.differ ? `moved first ${a.first} of ${B.differ} two-line nights, ` : ''}${a.g ? `first move about game ${a.g}, ` : ''}finished ${w(a.net)} on average · ${a.X} X in ${a.n}${a.hi + a.lo ? ` · misses ${a.hi} high, ${a.lo} light` : ''}`; };
      L.push(`<li><b>🛣️ Lane by lane:</b> ${lane(B.pair[0])}; ${lane(B.pair[1])}.${B.differ ? ` You played different lines on the two lanes ${B.differ} of ${B.nights} nights: turn on ↔️ Different line on each lane.` : ''}</li>`); }
    if (hb.tough && hb.tough.tough) L.push(`<li><b>Lanes:</b> ${esc(hb.tough.tough.l)} has been tougher ${hb.tough.kind === 'pocket' ? 'to get to the pocket' : 'to strike'} (pocket ${hb.tough.tough.p}/${hb.tough.tough.n} vs ${hb.tough.easy.p}/${hb.tough.easy.n}).</li>`);
    if (hb.rep && (hb.rep.lean || hb.rep.fault)) { const r = hb.rep, inW = lefty ? 'right' : 'left', outW = lefty ? 'left' : 'right';
      const parts = [];
      if (r.lean) parts.push(r.lean.v === 'high' ? `your pocket misses were <b>high</b> your last ${r.lean.n} nights here: start 1 ${inW} with feet and eyes, or with a later ball` : `your pocket misses were <b>light</b> your last ${r.lean.n} nights here: start 1 ${outW}, or with an earlier ball`);
      if (r.fault) { let fl = r.fault.v; try { fl = root.BTCoach && root.BTCoach.faultLabel ? root.BTCoach.faultLabel(fl) : fl; } catch (_e) {} parts.push(`"${esc(fl)}" was your top poor-shot reason ${r.fault.n} nights running: that's the one to fix first`); }
      L.unshift(`<li><b>🔁 Repeating here:</b> ${parts.join('; ')}.</li>`); }
    if (hb.cd && hb.cd.signs >= 1) { const c = hb.cd, dOut = lefty ? 'left' : 'right';
      L.push(`<li><b>🛢️ Possible carrydown:</b> ${c.plastic ? 'plastic' : 'urethane'} on the pair${c.est ? ' (from your league roster)' : ''}, and on ${c.signs} of ${c.n} of those nights the ball held later: you ended up moving ${dOut}, not in. Expect the back end to get weaker by game 2: don't chase it ${lefty ? 'right' : 'left'}; get outside the track (${dOut}) or go to an earlier-reading ball, and a touch less speed lets it read.${opt.surface !== false ? ' Before you go: a ball that reads earlier (more surface) is the one to bring.' : ''}</li>`); }
    if (hb.mix) { const m = hb.mix, deepD = lefty ? 'right' : 'left', outD = lefty ? 'left' : 'right';
      const where = m.zone === 'outside' ? ` Your breakpoint (about board ${m.bp}) is well outside the exit board (about ${m.exB}: app estimate from the ${m.patLen} ft you entered), so the ball is finishing out in the dry: start 2 and 1 ${deepD} of your usual line.`
        : m.zone === 'inside' ? ` Your breakpoint (about board ${m.bp}) is at or inside the exit board (about ${m.exB}: app estimate from the ${m.patLen} ft you entered): the ball is turning in the mud. Let it travel further out before it turns.`
        : m.lean === 'flat' ? ` Mostly flat: start a little deeper (${deepD}) so it keeps its energy.` : m.lean === 'ring' ? ` Mostly ringing: start a little straighter (${outD}).` : '';
      L.push(`<li><b>⚠️ Possible carry over/under:</b> ringing and flat ${m.pin}s on good shots from the same line (about ${m.feet} at the feet) on ${m.nights} of ${m.of} nights: ${m.ring} ringing, ${m.flat} flat. The line is close; the reaction isn't repeating.${where} On Game Day: don't chase a single ${m.pin}; open with your smoothest, most predictable ball.${opt.surface !== false ? ` Before you go: a smoother shape helps here (a symmetric ball, shine knocked down a step).` : ''}</li>`); }
    if (hb.cs && (hb.cs.att || hb.cs.missed)) L.push(`<li><b>${hb.cs.pin}-pin spares:</b> ${hb.cs.made} of ${hb.cs.att}${hb.cs.missed ? `; missed ${hb.cs.missed}${['channel', 'inside', 'thin'].filter(k => hb.cs[k]).map(k => `, ${hb.cs[k]} ${k}`).join('')}` : ''}.</li>`);
    const nightLi = hb.nights.slice(0, 4).map(r => `<li><b>${dt(r.date)}</b>${r.scores.length ? ` · ${r.scores.join(' · ')}` : ''}${r.s.lanes && !hb.pair ? ` · ${esc(r.s.lanes)}` : ''}<br><span class="small">Opened ${esc(r.open.ball || '?')} ${esc(r.open.line)} (${r.open.x}X in ${r.open.n}${r.open.sw1 ? ' before the switch' : ' in game 1'}).${r.mv ? ` First move G${r.mv.g} F${r.mv.f}: ${r.mv.boards}&${r.mv.eyes} ${hb.deep(r.mv.d)} → ${esc(r.mv.to)}${r.mv.ok ? ' ✅ worked' : ' ✗ didn\'t settle it'}.` : ' No line move.'}${r.sw ? ` Ball switch G${r.sw.g} F${r.sw.f}: ${esc(r.sw.from)} → ${esc(r.sw.to)} (${r.sw.x}X in next ${r.sw.n}).` : ''}</span></li>`).join('');
    return `<div class="hb"><div class="hb-h">📒 House book: ${esc(hb.house)}${hb.lanes ? ` · ${esc(hb.lanes)}` : ''}</div><div class="small dim">${hb.nights.length} night${hb.nights.length === 1 ? '' : 's'} logged ${hb.pair ? 'on this pair' : 'here'}.</div>${L.length ? `<ul class="hb-l">${L.join('')}</ul>` : ''}<div class="hb-sub">Last nights here</div><ul class="hb-l">${nightLi}</ul></div>`;
  }



  // ---------- 🛢️ Carrydown: plastic / urethane on the pair push oil down the lane; the ball holds and goes long later in the night ----------
  // Who was on the pair: saved with the night (traffic), or estimated from the league roster (your teammates only).
  function trafficOf(sess) {
    if (!sess) return null;
    if (sess.traffic) return Object.assign({ est: false }, sess.traffic);
    try { const L = (BT().getLeagues ? BT().getLeagues() : []) || []; const k = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      let lg = sess.leagueId ? L.find(l => l.id === sess.leagueId) : null;
      if (!lg) { const at = L.filter(l => l.roster && k(l.houseId) && (k(l.houseId) === k(sess.house) || k(sess.house).startsWith(k(l.houseId)) || k(l.houseId).startsWith(k(sess.house)))); if (at.length === 1) lg = at[0]; }
      if (!lg || !Array.isArray(lg.roster)) return null;
      const mates = lg.roster.filter(p => !p.me), ure = mates.filter(p => p.ball === 'urethane').length, plastic = mates.filter(p => p.ball === 'plastic').length;
      return { est: true, ure, plastic, carry: ure + plastic };
    } catch (_e) { return null; }
  }
  // How the night moved: feet drift (+ = moved in, the usual breakdown; − = moved out, the ball holding) and light / flat share after game 1.
  function carrySign(shots, lefty) {
    const sh = (shots || []).filter(z => z && z.type !== 'gameStart');
    const g = (z) => Number(z.gameNo) || 1, md = (a) => { const b = a.filter(Number.isFinite).sort((x, y) => x - y); return b.length ? b[Math.floor(b.length / 2)] : null; };
    const games = [...new Set(sh.map(g))].sort((a, b) => a - b); if (games.length < 2) return null;
    const ft = (G) => md(sh.filter(z => g(z) === G).map(z => Number(z.feet)));
    const f1 = ft(games[0]), fL = ft(games[games.length - 1]);
    const weak = (z) => /light/i.test(String(z.pocket || '')) || z.leaveTag === 'Flat 10' || z.leaveTag === 'Flat 7' || z.keyPin === 'weak' || z.laneRead === 'less' || (Array.isArray(z.obs) && z.obs.includes('Carrydown'));
    const rate = (a) => a.length ? a.filter(weak).length / a.length : 0;
    const early = sh.filter(z => g(z) === games[0]), late = sh.filter(z => g(z) !== games[0]);
    const drift = f1 != null && fL != null ? fL - f1 : null, wE = rate(early), wL = rate(late);
    const sign = (drift != null && drift <= -1) || (drift != null && drift <= 0 && wL >= wE + 0.08);
    return { drift, f1, fL, weakEarly: Math.round(wE * 100), weakLate: Math.round(wL * 100), wEn: early.filter(weak).length, eN: early.length, wLn: late.filter(weak).length, lN: late.length, sign };
  }
  // Nights with vs without plastic / urethane on the pair.
  function carryCompare(sessions, lefty) {
    const W = [], O = [];
    (sessions || []).forEach(s => { const t = trafficOf(s), c = carrySign(s.shots, lefty); if (!c) return; const sh = (s.shots || []).filter(z => z && z.type !== 'gameStart' && !z.isFill), ph = sh.filter(z => BT().isPocketHit(z)), x = ph.filter(z => !BT().standingPins(z).length).length;
      const row = { house: s.house, at: s.savedAt, drift: c.drift, sign: c.sign, weakLate: c.weakLate, carry: ph.length ? x / ph.length : null, est: t ? t.est : null };
      (t && t.carry >= 1 ? W : O).push(row); });
    const avg = (a, k) => { const v = a.map(r => r[k]).filter(Number.isFinite); return v.length ? v.reduce((p, q) => p + q, 0) / v.length : null; };
    const sum = (a) => ({ n: a.length, drift: avg(a, 'drift'), carry: avg(a, 'carry'), weakLate: avg(a, 'weakLate'), signs: a.filter(r => r.sign).length, est: a.filter(r => r.est).length });
    return { with: sum(W), without: sum(O), withHouses: W.map(r => r.house) };
  }

  // ---------- 🔔 Carry over/under: ringing AND flat corner pins on good pocket shots, about the same line ----------
  // Ringing 10 (6 wraps around) = too much energy / angle; flat 10 (6 lies down) = too little. Both off one line = the reaction isn't repeating.
  function tenMix(shots, lefty, patLen) {
    const C = lefty ? 7 : 10, good = (z) => !(Number(z.executionQuality) === 1 || z.miss === 'leftMiss' || z.miss === 'rightMiss');
    const R = [], F = [];
    (shots || []).filter(z => z && z.type !== 'gameStart' && good(z) && BT().isPocketHit(z)).forEach(z => {
      const lv = BT().standingPins(z); if (!(lv.length === 1 && lv[0] === C)) return;
      const t = String(z.leaveTag || ''), k = String(z.keyPin || '');
      if (t === 'Ringing 10' || t === 'Ringing 7' || k === 'wrap') R.push(z); else if (t === 'Flat 10' || t === 'Flat 7' || k === 'weak') F.push(z);
    });
    if (R.length < 2 || F.length < 2) return null; // 2+ of each: one of each is just two shots
    const nf = (a, f) => a.map(f).map(Number).filter(Number.isFinite), md = (a) => { if (!a.length) return null; const b = a.slice().sort((x, y) => x - y); return b[Math.floor(b.length / 2)]; };
    const fR = md(nf(R, z => z.feet)), fF = md(nf(F, z => z.feet)), bp = md(nf(R.concat(F), z => z.bp));
    const same = fR == null || fF == null || Math.abs(fR - fF) <= 2;
    if (!same) return null;
    const exB = patLen ? Math.max(3, Math.min(20, Math.round(patLen - 31))) : null;
    const zone = exB == null || bp == null ? '' : bp >= exB ? 'inside' : bp <= exB - 4 ? 'outside' : 'window';
    return { ring: R.length, flat: F.length, n: R.length + F.length, pin: C, feet: fR ?? fF, bp, exB, patLen: patLen || null, zone, lean: R.length > F.length ? 'ring' : F.length > R.length ? 'flat' : 'even' };
  }

  // ---------- the signals Game Day shows, most useful first (each: id, text, why)
  function signals(ctx) {
    const out = [], lefty = !!ctx.lefty, shots = ctx.shots || [], game = ctx.gameNow || 1;
    const real = shots.filter(s => s && s.type !== 'gameStart');
    const tl = tonightLanes(shots, ctx.lanes, lefty);
    // 🐢 Game 1, in the pocket but not carrying with this ball: switch now, don't wait (3+ pocket hits, ≤1 strike)
    if (game === 1 && ctx.ball) {
      const mine = real.filter(s => (Number(s.gameNo) || 1) === 1 && s.ball === ctx.ball);
      const P = mine.filter(s => BT().isPocketHit(s)), X = mine.filter(s => !BT().standingPins(s).length);
      if (P.length >= 3 && X.length <= 1 && P.length - X.length >= 3) {
        let alt = null; try { const lm = laneMap(ctx.house, ctx.lanes, ctx.sessions); const rows = lm ? lm.rows.filter(r => r.ball !== ctx.ball) : []; alt = rows.sort((a, b) => (b.x / b.n) - (a.x / a.n))[0] || null; } catch (_e) {}
        out.push({ id: `g1carry:${ctx.ball}:${P.length}`, text: `🐢 Game 1: ${ctx.ball} is in the pocket (${P.length}×) but ${X.length ? 'only 1 strike' : 'not carrying'}. Change balls now, don't wait for game 2.${alt ? ` Best here: ${alt.ball} ${alt.feet}/${alt.arrows} (${alt.x} strikes in ${alt.n}).` : ''}`, why: 'Pocket hits that leave pins mean the ball isn\'t matching the pattern. A ball change fixes carry faster than a line move.' });
      }
    }
    // 🔁 Your past switches from this ball (all houses), shown when it's gone quiet: 1 or 0 strikes in its last 3.
    try { if (ctx.ball && window.BTCoach && BTCoach.switchRecord) {
      const mine = real.filter(s => s.ball === ctx.ball && !(Number(s.shotNo) >= 2)).slice(-3);
      const isX = (s) => !BT().standingPins(s).length;
      if (mine.length === 3 && mine.filter(isX).length <= 1) {
        const R = BTCoach.switchRecord(ctx.sessions || [], { handedness: lefty ? 'L' : 'R' }).filter(o => o.from === ctx.ball && o.n >= 2 && o.ok);
        if (R.length) out.push({ id: `swrec:${ctx.ball}:${game}`, text: `🔁 When you've switched off ${ctx.ball} before: ${R.slice(0, 2).map(o => BTCoach.switchLine(o).replace(`${ctx.ball} → `, '→ ')).join(' · ')}.`, why: 'Your Game Day logs, all houses: next 5 shots vs the last 5 with the old ball. Your record, not a rule.' });
      }
    } } catch (_e) {}
    // 🏆 Moving pairs: a new pair is a fresh read. Start from your last line; what carries over is how each ball moved.
    if (ctx.tourney && game >= 2) {
      const inGame = real.filter(s => (Number(s.gameNo) || 1) === game).length;
      if (inGame <= 1) { let pm = []; try { pm = window.BTCoach && BTCoach.pairMotions ? BTCoach.pairMotions(real.filter(s => (Number(s.gameNo) || 1) < game), ctx.bowler || {}) : []; } catch (_e) {}
        out.push({ id: `tpair:${game}`, text: `🏆 New pair${ctx.pairNow ? ` (${ctx.pairNow})` : ''}: start from your last line, then let your first 2 good shots on this pair tell you. Nothing from the last pair counts against this one.${pm.length ? ` So far: ${pm.slice(0, 3).map(o => o.text).join(' · ')}.` : ''}`, why: 'Tournament, moving pairs: each pair has its own breakdown. The ball\'s motion carries over from pair to pair; your line and move count don\'t.' }); }
    }
    // 🖐️ Fit check live: 2+ "thumb hung" or "dropped it" in your last 6 shots.
    { const L6 = real.slice(-6), th = L6.filter(s => s.fault === 'thumb').length, dr = L6.filter(s => s.fault === 'dropped').length;
      if (th >= 2) out.push({ id: `fit:thumb:${game}`, text: `🖐️ Thumb hung ${th} of your last 6: check the fit before you move. Take a piece of tape out.`, why: 'A swelling thumb makes the ball hang and pull left; that looks like the lane but it isn\'t.' });
      else if (dr >= 2) out.push({ id: `fit:drop:${game}`, text: `🖐️ Dropped it ${dr} of your last 6: the fit has gone loose or your grip is tiring. Add a piece of tape.`, why: 'Hands shrink and tire late; tape fixes the fit before you start squeezing.' }); }
    // 🧭 Game 3 plan: the decision you made in the Plan, shown before the late-night spiral can start.
    // Your bag's roles (If it reads early / carry drops → X; If it goes long / light → Y), one change at a time, not deeper.
    if (game >= 3 && ctx.setRoles) {
      const inGame = real.filter(s => (Number(s.gameNo) || 1) === game).length;
      if (inGame <= 1) {
        const R = ctx.setRoles, early = Object.keys(R).find(n => /reads early|carry drops/i.test(R[n])), long = Object.keys(R).find(n => /goes long|light/i.test(R[n]));
        const parts = []; if (early && early !== ctx.ball) parts.push(`reads early / carry drops → ${early}`); if (long && long !== ctx.ball) parts.push(`goes long / light → ${long}`);
        if (parts.length) out.push({ id: `g3plan:${game}`, text: `🧭 Game ${game} plan (you decided this before you bowled): if it ${parts.join('; if it ')}. One change, then give it 2 good shots; try a ball change before moving deeper.`, why: 'From the roles in tonight\'s bag (built in the Plan). Late games are where the extra moves and ball hopping have cost you most.' });
      }
    }
    // 🔀 Over/under: good shots with this ball going high, then light, then high. The reaction isn't repeating,
    // so a line move won't fix it; change balls (not a surface change: that's for the Plan and the review).
    if (ctx.ball) {
      const good = (z) => !(Number(z.executionQuality) === 1 || z.miss === 'leftMiss' || z.miss === 'rightMiss');
      const seq = real.filter(s => s.ball === ctx.ball && !(Number(s.shotNo) >= 2) && good(s) && BT().standingPins(s).length).slice(-6)
        .map(s => /high|brooklyn/i.test(String(s.pocket || '')) ? 'H' : /light/i.test(String(s.pocket || '')) ? 'L' : '').filter(Boolean);
      const h = seq.filter(x => x === 'H').length, l = seq.length - h; let flips = 0; for (let i = 1; i < seq.length; i++) if (seq[i] !== seq[i - 1]) flips++;
      // Second sign: the same ball both ringing and finishing flat / weak on good shots (strong vs weak at the pins).
      const G6 = real.filter(s => s.ball === ctx.ball && !(Number(s.shotNo) >= 2) && good(s) && BT().standingPins(s).length).slice(-6);
      const strongF = G6.filter(s => s.leaveTag === 'Ringing 10' || s.keyPin === 'wrap' || s.keyPin === 'kickback' || s.exit === (lefty ? 'Exit right' : 'Exit left')).length;
      const weakF = G6.filter(s => /flat/i.test(String(s.leaveTag || '')) || s.keyPin === 'weak' || s.exit === (lefty ? 'Exit left' : 'Exit right')).length;
      const ouA = h >= 2 && l >= 2 && flips >= 2, ouB = strongF >= 2 && weakF >= 2;
      if (ouA || ouB) {
        let pick = null; try { const names = ctx.setRoles ? Object.keys(ctx.setRoles) : (ctx.setBalls || []).map(x => x.name || x); pick = window.BTCoach && BTCoach.smootherPick ? BTCoach.smootherPick(ctx.ball, names, ctx.bowler) : null; } catch (_e) {}
        const go = pick ? `Try ${pick.n} (${pick.label}): smoother and more predictable.` : 'Change balls to a smoother, more predictable one.';
        const what = ouA ? `good shots are going high, then light (${seq.join(' ')})` : `good shots are both ringing (${strongF}) and finishing flat / weak (${weakF})`;
        out.push({ id: `ou:${ctx.ball}:${ouA ? seq.length : 'f' + G6.length}`, text: `🔀 ${ctx.ball}: ${what}. That's over/under, not slow burn: the reaction isn't repeating, so a move won't fix it. ${go}`, why: ouA ? `Last ${seq.length} good shots with ${ctx.ball} that left pins: ${h} high, ${l} light, ${flips} switches. Pulls and misses are left out.` : `Last ${G6.length} good shots with ${ctx.ball} that left pins: ${strongF} strong finishes, ${weakF} weak. Slow burn would be weak every time.` });
      }
    }
    // 📉 Your low game: past 3-game nights show this game runs 8+ pins under the others; heads-up for its first 2 frames
    if (game >= 2) {
      const inG = real.filter(s => (Number(s.gameNo) || 1) === game).length;
      if (inG < 2) { const G = { 1: [], 2: [], 3: [] }; (ctx.sessions || []).forEach(s => { const sc = s && ((Array.isArray(s.scores) && s.scores.length) ? s.scores : (s.pinpal && s.pinpal.scores)); if (Array.isArray(sc) && sc.length >= 3) [1, 2, 3].forEach(i => G[i].push(Number(sc[i - 1]) || 0)); });
        if (G[1].length >= 3 && G[game]) { const av = [1, 2, 3].map(i => G[i].reduce((a, b) => a + b, 0) / G[i].length), me = av[game - 1], oth = av.filter((_, i) => i !== game - 1);
          if (oth.every(v => v - me >= 8)) out.push({ id: `lowgame:${game}`, text: `📉 Game ${game} is your low game (${Math.round(me)} vs ${oth.map(Math.round).join('/')}). Watch the first 2 frames for transition; have your first move ready.`, why: `Averages over ${G[1].length} three-game nights: ${av.map((v, i) => `G${i + 1} ${Math.round(v)}`).join(' · ')}.` }); } }
    }
    let ph = null; try { ph = pairHistory(ctx.house, ctx.lanes, lefty); } catch (_e) {}
    let usual = null;
    if (ph && ph.games >= 10) { const [a, b] = ph.L; if (a.f >= 60 && b.f >= 60 && Math.abs(ph.z) >= 2) { const more = a.idx > b.idx ? a : b, less = more === a ? b : a; usual = { more, less }; } }
    if (tl && tl.more) {
      const vs = usual ? (usual.more.l === tl.more.l ? ' Same as usual here.' : ` Not the usual: over ${gm(ph.games)} it's been lane ${usual.more.l} that hooks more.`) : '';
      const ur = ctx.userRead === 'more' ? ' You called it hooking more this game.' : ctx.userRead === 'less' ? ' You called it hooking less this game.' : '';
      out.push({ id: `tl:${tl.more.l}`, text: `👀 Lane ${tl.more.l} is hooking more than ${tl.less.l} tonight.${vs}${ur}`, why: `High hits / early reads on ${tl.more.l}: ${tl.more.hi} of ${tl.more.n}; on ${tl.less.l}: ${tl.less.hi} of ${tl.less.n}. Light hits: ${tl.more.lo} vs ${tl.less.lo}. Poor shots count only when you tap "Still told me about the lane".` });
    }
    if (usual && real.length <= 2 && game === 1) out.push({ id: 'usual', text: `🗺️ On ${ctx.lanes} lane ${usual.more.l} has hooked more than ${usual.less.l}.`, why: `Over ${gm(ph.games)} here: high-hit leaves ${Math.round(usual.more.hi / usual.more.f * 100)}% of frames on ${usual.more.l} vs ${Math.round(usual.less.hi / usual.less.f * 100)}% on ${usual.less.l}; light-hit leaves ${Math.round(usual.more.lo / usual.more.f * 100)}% vs ${Math.round(usual.less.lo / usual.less.f * 100)}%. From PinPal leaves, so a tendency, not proof.` });
    let tr = {}; try { tr = transition(ctx.house, ctx.lanes, ctx.sessions); } catch (_e) {}
    if (game === 2 && real.filter(s => Number(s.gameNo) === 2).length <= 2) {
      if (tr.move) out.push({ id: 'move2', text: `⏱️ Here you've ${tr.move.n >= 3 ? 'usually made' : `made (${tr.move.n} nights, low confidence)`} your first move in game 2 around frame ${tr.move.frame} (${Math.abs(tr.move.boards)} board${Math.abs(tr.move.boards) === 1 ? '' : 's'} ${(tr.move.boards > 0) !== lefty ? 'left' : 'right'} with your feet).`, why: `From ${nt(tr.move.n)} you logged here.` });
    }
    if (game === 3 && real.filter(s => Number(s.gameNo) === 3).length <= 2 && tr.drop && tr.drop.d <= -8) out.push({ id: 'drop3', text: `⏱️ On this pair your game 3s average ${Math.round(-tr.drop.d)} less than game 1s. Watch for the lanes changing.`, why: `Game 1: ${r1(tr.drop.g1.avg)} over ${gm(tr.drop.g1.n)}; game 3: ${r1(tr.drop.g3.avg)} over ${gm(tr.drop.g3.n)} (PinPal).` });
    if (game >= 2 && ctx.ball) { let bf = null; try { bf = ballFade(ctx.house, ctx.ball); } catch (_e) {} if (bf && bf.d <= -10) { const tn = real.filter(s => s.ball === ctx.ball && !s.isSpare && !(Number(s.shotNo) >= 2)), tx = tn.filter(s => !BT().standingPins(s).length).length; const ok = tn.length >= 6 && tx / tn.length >= 0.5;
      out.push({ id: 'fade', text: `🎳 ${ctx.ball} fades here: its game 3s average ${Math.round(-bf.d)} below its game 1s.${ok ? ` Tonight it's ${tx} of ${tn.length}: keep it while it's working.` : ' Change for a reason (reads early, carry drops), not the game number.'}`, why: `Game 1: ${r1(bf.g1.avg)} over ${gm(bf.g1.n)}; game 3: ${r1(bf.g3.avg)} over ${gm(bf.g3.n)} (PinPal).` }); } }
    // 📝 Your notes on this ball: tonight first, then past nights here
    const NM = root.BTCoach && root.BTCoach.noteMix;
    if (NM && ctx.ball) {
      const mine = real.filter(s => s.ball === ctx.ball);
      const tn = NM(mine, lefty);
      if (tn && tn.read !== 'mixed') out.push({ id: `notes:${tn.read}:${tn.n}`, text: `📝 Your notes on ${ctx.ball} tonight: ${tn.say}. ${tn.text}`, why: `From ${tn.n} shot notes with this ball tonight. Coach weighs them with your pocket and mark reads.` });
      if (!tn && real.length <= 2) {
        const hk = String(ctx.house || '').toLowerCase().replace(/[^a-z0-9]/g, '');
        const past = (ctx.sessions || []).filter(s => s && String(s.house || '').toLowerCase().replace(/[^a-z0-9]/g, '') === hk);
        const hn = NM(past.flatMap(s => (s.shots || []).filter(x => x && x.ball === ctx.ball)), lefty);
        if (hn && hn.read !== 'mixed') out.push({ id: `notesh:${ctx.ball}`, text: `📝 Past notes on ${ctx.ball} here: ${hn.say}. ${hn.read === 'strong' ? 'It has entered strong here.' : hn.text}`, why: `From ${hn.n} shot notes over ${nt(past.length)} here.`, late: true });
      }
    }
    { let tt = null; try { tt = tonightTough(shots, ctx.lanes); } catch (_e) {}
      if (tt && tt.tough) { const t = tt.tough, e = tt.easy, pl = (n, w) => `${n} ${w}${n === 1 ? '' : 'es'}`;
        const why = !t.miss ? '' : t.poorMiss === t.miss ? ` ${t.miss === 1 ? 'The miss' : `All ${t.miss} misses`} on ${t.l} ${t.miss === 1 ? 'was a poor shot' : 'were poor shots'}: on good shots it was ${t.goodP} of ${t.good} to the pocket, so that part is execution.`
          : t.poorMiss * 2 >= t.miss ? ` ${t.poorMiss} of the ${pl(t.miss, 'miss')} on ${t.l} were poor shots; on good shots it was ${t.goodP} of ${t.good} to the pocket.`
          : ` Most of the misses on ${t.l} were good shots, so it's the lane.`;
        const exec = t.miss && t.poorMiss === t.miss && t.good && t.goodP === t.good;
        if (exec) out.push({ id: `tough:${t.l}:${tt.kind}:${Math.floor(t.n / 4)}`, text: `👀 Lane ${t.l}: the misses were execution. Good shots got to the pocket (${t.goodP} of ${t.good}). Repeat the shot; don't change the line or ball for it.`, why: `Pocket ${t.p} of ${t.n} on ${t.l} vs ${e.p} of ${e.n} on ${e.l}, strikes ${t.x} vs ${e.x}. All ${t.miss} misses on ${t.l} were poor shots. Every shot counts here (fill balls too); pocket = a pocket read or a strike.` });
        else out.push({ id: `tough:${t.l}:${tt.kind}:${Math.floor(t.n / 4)}`, text: `👀 Lane ${t.l} is tougher ${tt.kind === 'pocket' ? 'to get to the pocket' : 'to strike'} tonight: pocket ${t.p} of ${t.n} vs ${e.p} of ${e.n} on ${e.l}, strikes ${t.x} vs ${e.x}.${why}`, why: `Every shot counts here (fill balls too). Pocket = a pocket read or a strike.` }); }
      if (tt) tt.noCarry.filter(o => !tt.tough || o !== tt.tough).forEach(o => out.push({ id: `nocarry:${o.l}:${Math.floor(o.p / 3)}`, text: `👀 Lane ${o.l} gets you to the pocket (${o.p} of ${o.n}) but only ${o.x} carried. Pocket access is good; carry isn't. On the next good shots, watch high or light and what the corner pin does before changing anything.`, why: 'A pocket hit can still be high or light. Flat or soft corner pin: weak / light. Ringing or kickback 10 on a high hit: too much angle.' })); }
    { let cs = null; try { cs = cornerSpares(shots, lefty); } catch (_e) {}
      if (cs && cs.pattern) { const n = cs[cs.pattern], side = cs.pattern === 'channel' ? 'to the channel' : cs.pattern === 'inside' ? 'inside' : 'thin'; out.push({ id: `corner:${cs.pattern}:${n}`, text: `🎯 ${n} missed ${cs.pin}s ${side} tonight. ${cs.tip}`, why: `${cs.pin}-pin spares tonight: made ${cs.made} of ${cs.att} single ${cs.pin}s. Misses: ${cs.channel} channel, ${cs.inside} inside, ${cs.thin} thin${cs.unknown ? `, ${cs.unknown} not noted` : ''}.` }); } }
    let lm = null; try { lm = laneMap(ctx.house, ctx.lanes, ctx.sessions); } catch (_e) {}
    const best = lm && lm.rows[0];
    const bg = lm && lm.byGame[game], inGame = real.filter(s => (Number(s.gameNo) || 1) === game).length;
    if (bg && inGame <= 1 && (game > 1 || !best || bg.feet !== best.feet || bg.arrows !== best.arrows)) out.push({ id: `mapg${game}`, text: `🗺️ Game ${game} here: ${bg.ball} ${bg.feet}/${bg.arrows} has worked best (${bg.x} strikes in ${bg.n}).`, why: `From ${nt(lm.nights)} you logged ${lm.pair ? 'on this pair' : 'at this house'}.`, angle: { slide: bg.feet, target: bg.arrows } });
    if (best && real.length <= 1 && game === 1) out.push({ id: 'map', text: `🗺️ Your best line here: ${best.ball} ${best.feet}/${best.arrows}${best.bp != null ? '/' + best.bp : ''}: ${best.x} strikes in ${best.n}.`, why: `From ${nt(best.nights)} you logged ${lm.pair ? 'on this pair' : 'at this house'}: pocket ${Math.round(best.p / best.n * 100)}%.`, angle: { slide: best.feet, target: best.arrows, bp: best.bp } });
    return out.filter(x => !x.late).concat(out.filter(x => x.late));
  }
  root.BTEyes = { laneStory, laneStoryText, signals, tenMix, trafficOf, carrySign, carryCompare, houseBook, houseBookHtml, cornerSpares, tonightLanes, tonightTough, pairHistory, transition, ballFade, laneMap, leaveSide };
})(typeof window !== 'undefined' ? window : globalThis);
