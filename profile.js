/* 🏠 House profile: what kind of friction each house has, read from your own history.
   - PinPal games (last 3 years): how pearls vs solids / hybrids, and short pins vs the rest, score against that house's average;
     game 3 vs game 1.
   - Game Day shots (good shots only): where you play (feet / arrows) compared with your other houses, and whether good pocket
     hits miss light (ball holds) or high (reads early).
   Nothing is stored: it's worked out from what's already in the app. It describes what happened, not a prediction. */
(function (root) {
  'use strict';
  const BT = () => root.BT, H = () => root.BTHistory;
  const k = (x) => String(x || '').toLowerCase().replace(/\s+lanes?$/, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const same = (a, b) => { const A = k(a), B = k(b); return !!A && !!B && (A === B || A.startsWith(B) || B.startsWith(A)); };
  const mean = (a) => a.reduce((t, x) => t + x, 0) / a.length;
  const r1 = (x) => Math.round(x * 10) / 10;
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const sgn = (x) => (x >= 0 ? '+' : '−') + Math.abs(r1(x));

  // House facts you enter once per house (lane surface, oil, league format…). Stored by house name.
  const FACTS_KEY = 'bt_house_facts_v1';
  const factsAll = () => { try { return BT().lsGet(FACTS_KEY, {}) || {}; } catch (_e) { return {}; } };
  function factsFor(house) { const A = factsAll(), key = Object.keys(A).find(x => same(x, house)); return key ? A[key] || {} : {}; }
  function setFact(house, f, v) { const A = factsAll(), key = Object.keys(A).find(x => same(x, house)) || String(house || '').replace(/\s+lanes?$/i, '').trim(); A[key] = Object.assign({}, A[key] || {}, { [f]: v }); if (v === '' || v == null) delete A[key][f]; BT().lsSet(FACTS_KEY, A); }

  // Ball type from your arsenal: cover (pearl vs solid / hybrid) and short pin.
  function ballInfo() {
    const m = new Map();
    try { const c = BT().lsGet(BT().KEYS.CSV_CACHE, null); BT().withCustomBalls((c && c.rows) || []).forEach(r => { const n = String(BT().ballName(r) || '').trim(); if (n) m.set(n, r); }); } catch (_e) {}
    const info = (name) => {
      const row = m.get(name) || [...m.entries()].find(([n]) => k(n) === k(name))?.[1] || null;
      const cov = String((row && BT().ballCover(row)) || '') + ' ' + String(name || '');
      const cover = /urethane|plastic|polyester/i.test(cov) ? '' : /pearl/i.test(cov) ? 'pearl' : /solid|hybrid|reactive|sanded/i.test(cov) || row ? 'solid' : '';
      let sp = /\bSP\d*\b|pin ?down/i.test(String(name || '')); try { if (!sp && row) sp = BT().layoutTypeFromRow(row) === 'short'; } catch (_e) {}
      let sym = null; try { const core = String((row && BT().ballCore ? BT().ballCore(row) : '') || ''); if (core) sym = /^sym/i.test(core); } catch (_e) {}
      // 🎯 For "what this house wants": surface and flare from your arsenal specs.
      let surf = '', diff = null, grit = null; try { const sf = String(BT().ballSurface(row) || ''), gn = parseInt(sf.replace(/,/g, '').match(/\d{3,5}/)?.[0] || '', 10);
        surf = /polish|shine|factory p/i.test(sf) ? 'pol' : gn >= 4000 ? 'fine' : gn >= 500 ? 'sand' : ''; grit = /polish|shine|factory p/i.test(sf) ? null : gn || null; const d0 = BT().ballDiff(row); diff = Number.isFinite(d0) && d0 > 0 ? d0 : null; } catch (_e) {}
      return { cover, sp, sym, surf, diff, grit, known: !!row };
    };
    return { info, names: [...m.keys()] };
  }

  // One row per house with everything the profile needs.
  function collect() {
    const B = ballInfo(), out = {};
    const get = (h) => { const key = Object.keys(out).find(x => same(x, h)) || String(h || '').replace(/\s+lanes?$/i, '').trim(); return (out[key] = out[key] || { house: key, games: [], shots: [], nights: new Set() }); };
    // PinPal: last 3 years, main ball per game
    try { const h = H() && H().load ? H().load() : null; if (h && h.games) {
      const map = H().ballMap ? H().ballMap(B.names) : {}, cut = new Date(Date.now() - 3 * 365 * 864e5).toISOString().slice(0, 10);
      h.games.filter(g => g.done && g.s && g.d >= cut && g.h).forEach(g => { const pp = H().mainBall(g, h) || '', ball = map[pp] || pp; get(g.h).games.push({ s: Number(g.s), gn: Number(g.gn) || 0, ball, src: 'pp' }); }); } } catch (_e) {}
    // Game Day: good first-ball shots
    try { (BT().lsGet(BT().KEYS.GAME_SESSIONS, []) || []).forEach(s => { if (!s || !s.house || !Array.isArray(s.shots)) return; const o = get(s.house); o.nights.add(s.id || s.savedAt);
      s.shots.forEach(x => { if (!x || x.type === 'gameStart' || x.isFill || Number(x.shotNo) >= 2) return; if (Number(x.executionQuality) <= 1 || (x.miss && x.miss !== 'noMiss')) return; o.shots.push(x); }); }); } catch (_e) {}
    return { rows: Object.values(out), B };
  }

  function profileOf(o, B, allArrows) {
    const G = o.games, P = { house: o.house, nGames: G.length, nNights: o.nights.size, nShots: o.shots.length };
    if (G.length >= 20) {
      const avg = mean(G.map(g => g.s)); P.avg = r1(avg);
      const grp = (f) => { const a = G.filter(f).map(g => g.s); return a.length >= 8 ? { d: r1(mean(a) - avg), n: a.length } : null; };
      P.pearl = grp(g => B.info(g.ball).cover === 'pearl'); P.solid = grp(g => B.info(g.ball).cover === 'solid');
      P.sp = grp(g => B.info(g.ball).sp); P.lp = grp(g => { const i = B.info(g.ball); return !i.sp && !!i.cover; });
      const g1 = G.filter(g => g.gn === 1).map(g => g.s), g3 = G.filter(g => g.gn === 3).map(g => g.s);
      if (g1.length >= 6 && g3.length >= 6) P.g31 = r1(mean(g3) - mean(g1));
      const byBall = {}; G.forEach(g => { if (g.ball) (byBall[g.ball] = byBall[g.ball] || []).push(g.s); });
      P.best = Object.entries(byBall).filter(([b, a]) => a.length >= 6 && !(BT().isRetired && BT().isRetired(b))).map(([b, a]) => ({ ball: b, d: r1(mean(a) - avg), n: a.length })).sort((a, z) => z.d - a.d).slice(0, 3).filter(x => x.d > 0);
    }
    const S = o.shots;
    if (S.length >= 12) {
      const ar = S.map(x => Number(x.arrows)).filter(Number.isFinite), ft = S.map(x => Number(x.feet)).filter(Number.isFinite);
      if (ar.length >= 8) { P.arrows = r1(mean(ar)); if (allArrows != null) P.lineVs = r1(P.arrows - allArrows); }
      if (ft.length >= 8) P.feet = r1(mean(ft));
      P.light = S.filter(x => /light/i.test(String(x.pocket || ''))).length; P.high = S.filter(x => /high/i.test(String(x.pocket || ''))).length;
      const obs = (re) => S.filter(x => (x.obs || []).some(o2 => re.test(o2))).length; P.early = obs(/early/i); P.long = obs(/long|late|held|skid/i);
    }
    // Score tiers: what your better games here (210+) had in common, against your low games (under 195).
    if (G.length >= 20) {
      const best = G.filter(g => g.s >= 210), low = G.filter(g => g.s < 195), tier = (s) => s >= 225 ? 'excellent' : s >= 210 ? 'good' : s >= 195 ? 'matched' : 'low';
      P.tiers = { low: 0, matched: 0, good: 0, excellent: 0 }; G.forEach(g => { P.tiers[tier(g.s)]++; });
      const share = (A, f) => { const v = A.map(g => f(B.info(g.ball))).filter(x => x != null); return v.length >= 6 ? Math.round(v.filter(Boolean).length / v.length * 100) : null; };
      const T = { pearl: (i) => i.cover ? i.cover === 'pearl' : null, sp: (i) => i.cover || i.sp ? i.sp : null, sym: (i) => i.sym };
      P.lean = {}; if (best.length >= 6 && low.length >= 6) Object.entries(T).forEach(([key, f]) => { const a = share(best, f), b = share(low, f); if (a != null && b != null) P.lean[key] = { best: a, low: b, d: a - b }; });
      const bb = {}; best.forEach(g => { if (g.ball && !(BT().isRetired && BT().isRetired(g.ball))) bb[g.ball] = (bb[g.ball] || 0) + 1; });
      P.bestBalls = Object.entries(bb).sort((a, z) => z[1] - a[1]).slice(0, 3).filter(x => x[1] >= 2).map(x => x[0]); P.nBest = best.length;
    }
    // Verdict, from the strongest signal
    const pa = P.pearl && P.solid ? r1(P.pearl.d - P.solid.d) : null; P.pearlAdv = pa;
    const right = P.lineVs != null && P.lineVs <= -2, deep = P.lineVs != null && P.lineVs >= 2;
    const holds = P.light != null && P.light >= 5 && P.light >= 2 * Math.max(1, P.high), early = P.high != null && P.high >= 5 && P.high >= 2 * Math.max(1, P.light);
    if ((pa != null && pa >= 4) || (right && holds)) P.verdict = { k: 'clean', t: 'Low friction on your line: a clean, smooth ball wins here (pearl / short pin).' };
    else if (pa != null && pa <= -4) P.verdict = { k: 'traction', t: 'Wants traction: solids / hybrids win here; pearls and short pins skid through and arrive weak.' };
    else if (deep && early) P.verdict = { k: 'friction', t: 'More friction: you play deeper and still miss high. Cleaner / later ball, or move left.' };
    else if (pa != null || P.lineVs != null) P.verdict = { k: 'balanced', t: 'Balanced: cover type makes little difference here.' };
    P.late = P.g31 == null ? '' : P.g31 >= 3 ? 'holds up late' : P.g31 <= -3 ? 'breaks down late' : 'steady through the night';
    // 🎯 What this house wants: your games here by core, surface and flare, vs your average here (8+ games a group, 5+ pins apart).
    if (G.length >= 20) { const avg = mean(G.map(g => g.s)), W = [];
      // One ball can carry a whole group: if it is 40%+ of the games, or the group falls under +1 / the gap under 5 without it, say "mostly <ball>".
      const dim = (lab, f) => { const gr = {}; G.forEach(g => { const v = f(B.info(g.ball)); if (v) (gr[v] = gr[v] || []).push(g); });
        const A = Object.entries(gr).filter(([, a]) => a.length >= 8).map(([v, a]) => ({ v, d: r1(mean(a.map(g => g.s)) - avg), n: a.length, gs: a })).sort((a, z) => z.d - a.d);
        if (!(A.length >= 2 && A[0].d - A[A.length - 1].d >= 5 && A[0].d >= 1)) return;
        // The carrier is the ball whose games, taken out, drop the group the most (3+ games).
        const b0 = A[0], w0 = A[A.length - 1], byB = {}; b0.gs.forEach(g => { (byB[g.ball] = byB[g.ball] || []).push(g.s); });
        let top = null, tn = 0, td = 0, rd = null, low = Infinity; Object.entries(byB).forEach(([b, a]) => { if (a.length < 3) return; const r = b0.gs.filter(g => g.ball !== b); if (r.length < 5) return; const d = mean(r.map(g => g.s)) - avg; if (d < low) { low = d; top = b; tn = a.length; td = r1(mean(a) - avg); rd = r1(d); } });
        const carried = top && (rd <= 0 || rd - w0.d < 5);
        W.push({ lab, best: { v: b0.v, d: b0.d, n: b0.n }, worst: { v: w0.v, d: w0.d, n: w0.n }, carried: carried ? { ball: top, n: tn, d: td, rest: rd } : null }); };
      dim('core', i => i.sym == null ? '' : i.sym ? 'symmetric' : 'asymmetric');
      dim('surface', i => ({ pol: 'polished', fine: '4000–5000 grit', sand: '3000 grit or rougher' })[i.surf] || '');
      dim('flare', i => i.diff == null ? '' : i.diff < 0.040 ? 'low flare (diff under .040)' : i.diff <= 0.052 ? 'medium flare (diff .040–.052)' : 'high flare (diff over .052)');
      if (W.length) P.wants = W; }
    P.ok = !!(P.verdict || P.late || (P.lean && Object.keys(P.lean).length) || P.wants);
    return P;
  }

  function all() {
    const { rows, B } = collect();
    const ar = []; rows.forEach(o => o.shots.forEach(x => { const a = Number(x.arrows); if (Number.isFinite(a)) ar.push(a); }));
    const allArrows = ar.length >= 20 ? mean(ar) : null;
    return rows.map(o => profileOf(o, B, allArrows)).filter(p => p.ok).sort((a, z) => (z.nGames + z.nShots) - (a.nGames + a.nShots));
  }
  function forHouse(house) { if (!house) return null; return all().find(p => same(p.house, house)) || null; }

  function lines(P) {
    const L = [];
    if (P.pearl && P.solid) L.push(`Pearls ${sgn(P.pearl.d)} · solids / hybrids ${sgn(P.solid.d)} pins vs your average here <span class="dim">(${P.pearl.n} / ${P.solid.n} games)</span>`);
    if (P.sp) L.push(`Short pins ${sgn(P.sp.d)}${P.lp ? ` · others ${sgn(P.lp.d)}` : ''} <span class="dim">(${P.sp.n} games)</span>`);
    if (P.arrows != null) L.push(`You play ${P.feet != null ? P.feet + ' / ' : ''}${P.arrows}${P.lineVs != null && Math.abs(P.lineVs) >= 1 ? `: <b>${Math.abs(P.lineVs)} boards ${P.lineVs < 0 ? 'right' : 'left'}</b> of your usual` : ', about your usual'}`);
    if (P.light != null && P.light + P.high >= 4) L.push(`Good pocket hits that missed: ${P.light} light, ${P.high} high${P.light >= 2 * Math.max(1, P.high) && P.light >= 4 ? ' (the ball holds here)' : P.high >= 2 * Math.max(1, P.light) && P.high >= 4 ? ' (it reads early here)' : ''}`);
    if (P.g31 != null) L.push(`Game 3 vs game 1: ${sgn(P.g31)} (${P.late})`);
    if (P.best && P.best.length) L.push(`Best here: ${P.best.map(b => `${esc(b.ball)} ${sgn(b.d)} (${b.n})`).join(' · ')}`);
    return L;
  }
  // Plain-words read: what your better games had in common, what that says about the house, what to bring.
  function story(P, F) {
    const L = P.lean || {}, have = [], says = [], bring = [];
    const big = (o, up) => o && (up ? o.d >= 12 : o.d <= -12) && (up ? o.best >= 50 : true);
    if (big(L.pearl, true)) have.push('mostly pearls'); else if (big(L.pearl, false)) have.push('solids / hybrids more than pearls');
    if (big(L.sp, true)) have.push('more short pins'); else if (L.sp && L.sp.best <= 5 && L.sp.low >= 8) have.push('no short pins');
    if (L.sym && L.sym.best >= 70) have.push('symmetric cores'); else if (big(L.sym, true)) have.push('more symmetric cores'); else if (big(L.sym, false)) have.push('more asymmetric cores');
    if (P.bestBalls && P.bestBalls.length) have.push(`${have.length ? 'led by' : 'led by'} ${P.bestBalls.slice(0, 2).map(esc).join(' and ')}`);
    const k = P.verdict && P.verdict.k;
    // Two different signals, kept apart: your reads say the ball arrives light / long (→ it needs an EARLIER read),
    // or your best games came with cleaner balls (→ pearls / short pins worked). A pearl goes longer, so it is
    // not the fix for long / light. When both show up, say so and let practice decide.
    const longLight = P.light != null && P.light >= 2 * Math.max(1, P.high) && P.light >= 5;
    const cleanWon = big(L.pearl, true) || big(L.sp, true) || k === 'clean';
    if (longLight && cleanWon) { says.push(`Mixed signals here: your reads lean long / light (${P.light} vs ${P.high} early / high), which asks for an earlier read, but your best games came with ${big(L.pearl, true) ? 'pearls' : 'short pins'}. Let practice decide between them.`); bring.push(`a ball with more surface to start${big(L.sp, true) ? ', a short pin if it still skids' : ''}, and a ${big(L.pearl, true) ? 'pearl' : 'short pin'} ready if the front is cleaner than it looks`); }
    else if (longLight && P.early != null && P.early + (P.long || 0) >= 8 && Math.abs(P.early - (P.long || 0)) <= Math.max(2, (P.early + (P.long || 0)) * 0.25)) { says.push(`Over / under here: pocket hits that didn't strike lean light (${P.light} vs ${P.high} high), but your reads split (${P.early} early vs ${P.long || 0} long). One ball can do both on this pattern. Your smoothest ball, and let practice decide which way.`); bring.push('your smoothest, most predictable ball'); }
    else if (longLight && P.early != null && P.early >= 5 && P.early >= 1.5 * Math.max(1, P.long || 0)) { says.push(`The ball reads early here and arrives weak (your reads: ${P.early} early vs ${P.long || 0} long; pocket hits that didn't strike: ${P.light} light vs ${P.high} high): it burns up before the pins. It wants a smoother / cleaner ball that saves energy, not more surface.`); bring.push('a smoother ball that saves energy (polished solid or pearl)'); }
    else if (longLight) { says.push(`The ball arrives light / long here (${P.light} long / light reads vs ${P.high} early / high): more oil on your line than your ball reads. It wants an earlier read: more surface or a shorter pin, so it arrives rolling instead of still skidding.`); bring.push('more surface (a solid or sanded cover) to start'); }
    else if (cleanWon) { says.push(`Your better games here came with ${big(L.pearl, true) ? 'pearls' : 'short pins'}: a cleaner front / smoother read saved energy for the pins.`); bring.push(big(L.pearl, true) ? 'a pearl' : 'a short pin'); }
    else if (k === 'traction' || big(L.pearl, false)) { says.push('It takes traction to make the ball turn here: more oil volume. Pearls and short pins skid through and arrive weak.'); bring.push('your grippiest solid / hybrid'); }
    else if (k === 'friction') { says.push('Friction comes early here: you play deeper and still miss high.'); bring.push('a cleaner / later ball, or move left'); }
    if (L.sym && (L.sym.best >= 70 || big(L.sym, true))) says.push('Smooth, predictable motion wins: the backends or the lane shape punish an angular reaction.');
    if (P.late === 'breaks down late') says.push('It breaks down as the night goes on: have your second ball and your move ready by game 2.'); else if (P.late === 'holds up late') says.push('It holds up late: your opening look usually lasts.');
    // House facts
    const yr = parseInt(String(F.year || '').replace(/[^0-9]/g, ''), 10), old = F.surface === 'synthetic' && (Number.isFinite(yr) && (yr < 100 ? yr >= 80 : yr <= 2005));
    if (old) says.push('Older synthetic lanes are usually worn and uneven in the track: the ball reacts differently lane to lane, so trust two good shots before you change.');
    else if (F.surface === 'wood') says.push('Wood lanes change faster than synthetic as oil moves: expect transition sooner.');
    if (F.oil === 'heavy') says.push('Heavy oil makes the front slick: early-rolling balls do the work at first.');
    const n = Number(F.team) * 2, pr = Number(F.practice);
    if ((Number.isFinite(n) && n >= 10) || (Number.isFinite(pr) && pr >= 15)) says.push(`${Number.isFinite(n) && n >= 10 ? `${n} bowlers on a pair` : ''}${Number.isFinite(n) && n >= 10 && pr >= 15 ? ' and ' : ''}${pr >= 15 ? `${pr} minutes of practice` : ''}: the lanes are already moving by game 1 and break down faster. Move early, not late.`);
    if (F.oiled === 'earlier') says.push('Oiled earlier in the day: the oil has spread and soaked in, so it plays drier than a fresh shot.');
    if (F.traffic === 'busy') says.push('A busy session before yours: you start on a transitioned lane, not a fresh one.');
    if (F.approach === 'sticky') says.push('Sticky approaches: shorten the slide; a stuck foot shows up as pulled shots.');
    return { have, says, bring };
  }
  const OPTS = { surface: [['', 'Lane surface?'], ['synthetic', 'Synthetic'], ['wood', 'Wood']], oil: [['', 'Oil?'], ['heavy', 'Heavy'], ['medium', 'Medium'], ['light', 'Light']], oiled: [['', 'When oiled?'], ['before', 'Right before league'], ['earlier', 'Earlier in the day']], traffic: [['', 'Before you?'], ['busy', 'Busy session'], ['quiet', 'Quiet']], approach: [['', 'Approaches?'], ['normal', 'Normal'], ['sticky', 'Sticky'], ['slick', 'Slick']] };
  function factsForm(house) {
    const F = factsFor(house), sel = (f) => `<select class="input" data-hf="${f}" style="padding:6px">${OPTS[f].map(([v, l]) => `<option value="${v}"${F[f] === v ? ' selected' : ''}>${l}</option>`).join('')}</select>`;
    const inp = (f, ph, w) => `<input class="input" data-hf="${f}" placeholder="${ph}" value="${esc(F[f] || '')}" style="padding:6px;max-width:${w}px" ${f === 'team' || f === 'practice' ? 'inputmode="numeric"' : ''}/>`;
    return `<details class="small" style="margin-top:6px" data-hfhouse="${esc(house)}"><summary>✏️ House facts${Object.keys(F).length ? ` (${Object.keys(F).length} set)` : ': help the app explain this house'}</summary>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:6px">${sel('surface')}${inp('year', 'Installed (e.g. 1990s)', 400)}${sel('oil')}${inp('pattern', 'Pattern / length', 400)}${inp('team', 'Bowlers per team', 400)}${inp('practice', 'Practice minutes', 400)}${sel('oiled')}${sel('traffic')}${sel('approach')}</div>
      <div class="dim" style="margin-top:4px">Saved as you go. Used in the house read above.</div></details>`;
  }
  function numbers(P) {
    const L = [], sgn2 = sgn;
    if (P.tiers) L.push(`Games: ${P.tiers.excellent} excellent (225+) · ${P.tiers.good} good (210–224) · ${P.tiers.matched} matched (195–209) · ${P.tiers.low} under 195`);
    const lean = P.lean || {}, nm = { pearl: 'Pearls', sp: 'Short pins', sym: 'Symmetric' };
    Object.entries(lean).forEach(([key, o]) => L.push(`${nm[key]}: ${o.best}% of your 210+ games vs ${o.low}% of your games under 195`));
    if (P.pearl && P.solid) L.push(`Pearls ${sgn2(P.pearl.d)} · solids / hybrids ${sgn2(P.solid.d)} pins vs your average here (${P.pearl.n} / ${P.solid.n} games)`);
    if (P.arrows != null) L.push(`Your line on Game Day: ${P.feet != null ? P.feet + ' / ' : ''}${P.arrows}${P.lineVs != null ? ` (${Math.abs(P.lineVs)} boards ${P.lineVs < 0 ? 'right' : 'left'} of your usual)` : ''}`);
    if (P.light != null) L.push(`Good pocket hits that missed: ${P.light} light, ${P.high} high`);
    if (P.g31 != null) L.push(`Game 3 vs game 1: ${sgn2(P.g31)}`);
    if (P.best && P.best.length) L.push(`Best balls vs your average here: ${P.best.map(b => `${esc(b.ball)} ${sgn2(b.d)} (${b.n})`).join(' · ')}`);
    return L;
  }
  // 🎳 Your balls that fit: every trait on the 🎯 line (your record here), and, on an over / under house, the theory fit
  // (symmetric, 2000–4000 grit, differential .050 or less). Active balls only; no spare / plastic balls.
  function fitList(P, ou) {
    if (!P || !P.wants) return ''; let Bi; try { Bi = ballInfo(); } catch (_e) { return ''; }
    const act = Bi.names.filter(n => { try { return !(BT().isRetired && BT().isRetired(n)); } catch (_e) { return true; } }).map(n => ({ n, i: Bi.info(n) })).filter(o => o.i.known && o.i.cover);
    const val = (i, lab) => lab === 'core' ? (i.sym == null ? '' : i.sym ? 'symmetric' : 'asymmetric') : lab === 'surface' ? (({ pol: 'polished', fine: '4000–5000 grit', sand: '3000 grit or rougher' })[i.surf] || '') : (i.diff == null ? '' : i.diff < 0.040 ? 'low flare (diff under .040)' : i.diff <= 0.052 ? 'medium flare (diff .040–.052)' : 'high flare (diff over .052)');
    const rec = act.filter(o => P.wants.every(w => val(o.i, w.lab) === w.best.v)).map(o => o.n);
    const th = ou ? act.filter(o => o.i.sym === true && o.i.grit >= 2000 && o.i.grit <= 4000 && o.i.diff != null && o.i.diff <= 0.050).sort((a, z) => a.i.diff - z.i.diff).map(o => o.n) : [];
    const ln = (t, a) => a.length ? `<div class="small" style="margin-top:2px"><b>${t}:</b> ${a.map(esc).join(', ')}</div>` : '';
    return (rec.length || th.length) ? `<div style="margin-top:4px">🎳 <b>Your balls that fit</b></div>${ln('Your record here', rec.map(n => P.wants.some(w => w.carried && w.carried.ball === n) && rec.length === 1 ? `${n} (the ball behind the trend)` : n))}${ln('Theory for over / under (symmetric, 2000–4000, diff .050 or less)', th)}` : '';
  }
  function html(P, opts) {
    const house = (P && P.house) || (opts && opts.house) || ''; if (!house) return '';
    const F = factsFor(house);
    if (!P) return `<div class="hp"><b>🏠 House profile</b><div class="small dim" style="margin-top:4px">Not enough games here yet. House facts give the app a starting read.</div>${factsForm(house)}</div>`;
    const S = story(P, F), N = numbers(P);
    const sg = (d) => (d > 0 ? '+' : '') + d;
    // ⚖️ Theory check: over / under (reads split) punishes polished covers and high flare (both misses get bigger).
    const ou = P.early != null && P.early + (P.long || 0) >= 8 && Math.abs(P.early - (P.long || 0)) <= Math.max(2, (P.early + (P.long || 0)) * 0.25);
    const clash = ou && P.wants ? P.wants.filter(w => /polished|high flare/.test(w.best.v)) : [];
    const wants = P.wants ? `<div style="margin-top:4px">🎯 <b>${esc(house.replace(/\s+lanes?$/i, ''))} wants:</b> ${P.wants.map(w => esc(w.best.v) + (w.carried ? ` <span class="dim">(mostly ${esc(w.carried.ball)})</span>` : '')).join(' · ')}</div><div class="small dim">${P.wants.map(w => `${esc(w.best.v)} ${sg(w.best.d)} pins a game (${w.best.n} g) vs ${esc(w.worst.v)} ${sg(w.worst.d)} (${w.worst.n} g)${w.carried ? `; ${esc(w.carried.ball)} ${sg(w.carried.d)} in ${w.carried.n} g, the rest ${w.carried.rest == null ? 'too few' : sg(w.carried.rest)}: that's the ball's record, not a rule` : ''}`).join(' · ')}. Your PinPal games here, last 3 years, vs your average here.</div>${clash.length ? `<div class="small" style="margin-top:2px">⚖️ <b>Theory check:</b> your reads here split (${P.early} early vs ${P.long || 0} long): over / under. ${clash.map(w => w.best.v.replace(/ \(.*\)/, '')).join(' and ')} make both misses bigger there. Theory favors symmetric, a medium surface (2000–4000) and lower flare, played with less angle.</div>` : ''}${fitList(P, clash.length > 0)}` : '';
    return `<div class="hp"><div><b>🏠 House profile${opts && opts.title === false ? '' : `: ${esc(house)}`}</b></div>
      ${wants}
      ${S.have.length ? `<div style="margin-top:4px"><b>Your best games here (210+):</b> ${S.have.join(', ').replace(/^led by/, 'Led by')}.</div>` : ''}
      ${S.says.length ? `<div style="margin-top:4px"><b>What it says about the house:</b> ${S.says.join(' ')}</div>` : ''}
      ${S.bring.length ? `<div style="margin-top:4px"><b>Bring:</b> ${S.bring.join('; ')}${P.bestBalls && P.bestBalls.length ? `. Your best here: ${P.bestBalls.slice(0, 2).map(esc).join(', ')}` : ''}.</div>` : ''}
      ${N.length ? `<details class="small" style="margin-top:6px"><summary>Show the numbers</summary><ul style="margin:4px 0 0;padding-left:18px">${N.map(x => `<li>${x}</li>`).join('')}</ul><div class="dim" style="margin-top:4px">PinPal games from the last 3 years (the main ball each game) and your good Game Day shots. Balls change with resurfacing and re-drills.</div></details>` : ''}
      ${factsForm(house)}</div>`;
  }
  function tableHtml(list) {
    const L = (list || all()).filter(p => p.verdict || p.lean); if (!L.length) return '';
    return `<ul class="sr-l small">${L.map(p => { const S = story(p, factsFor(p.house)); return `<li><b>${esc(p.house)}:</b> ${S.have.length ? `best games: ${S.have.join(', ')}. ` : ''}${S.says[0] ? esc(S.says[0]) : ''}</li>`; }).join('')}</ul>`;
  }
  // Save house facts as you type / pick (any page that shows the form).
  if (typeof document !== 'undefined') document.addEventListener('change', (e) => { const t = e.target; if (!t || !t.dataset || !t.dataset.hf) return; const d = t.closest('[data-hfhouse]'); if (!d) return; setFact(d.dataset.hfhouse, t.dataset.hf, String(t.value || '').trim()); const s = d.querySelector('summary'); if (s) s.textContent = '✏️ House facts (saved)'; });

  root.BTHouseProfile = { all, forHouse, html, tableHtml, factsFor, setFact };
})(typeof window !== 'undefined' ? window : globalThis);
