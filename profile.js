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

  // Ball type from your arsenal: cover (pearl vs solid / hybrid) and short pin.
  function ballInfo() {
    const m = new Map();
    try { const c = BT().lsGet(BT().KEYS.CSV_CACHE, null); BT().withCustomBalls((c && c.rows) || []).forEach(r => { const n = String(BT().ballName(r) || '').trim(); if (n) m.set(n, r); }); } catch (_e) {}
    const info = (name) => {
      const row = m.get(name) || [...m.entries()].find(([n]) => k(n) === k(name))?.[1] || null;
      const cov = String((row && BT().ballCover(row)) || '') + ' ' + String(name || '');
      const cover = /urethane|plastic|polyester/i.test(cov) ? '' : /pearl/i.test(cov) ? 'pearl' : /solid|hybrid|reactive|sanded/i.test(cov) || row ? 'solid' : '';
      let sp = /\bSP\d*\b|pin ?down/i.test(String(name || '')); try { if (!sp && row) sp = BT().layoutTypeFromRow(row) === 'short'; } catch (_e) {}
      return { cover, sp, known: !!row };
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
    // Verdict, from the strongest signal
    const pa = P.pearl && P.solid ? r1(P.pearl.d - P.solid.d) : null; P.pearlAdv = pa;
    const right = P.lineVs != null && P.lineVs <= -2, deep = P.lineVs != null && P.lineVs >= 2;
    const holds = P.light != null && P.light >= 5 && P.light >= 2 * Math.max(1, P.high), early = P.high != null && P.high >= 5 && P.high >= 2 * Math.max(1, P.light);
    if ((pa != null && pa >= 4) || (right && holds)) P.verdict = { k: 'clean', t: 'Low friction on your line: a clean, smooth ball wins here (pearl / short pin).' };
    else if (pa != null && pa <= -4) P.verdict = { k: 'traction', t: 'Wants traction: solids / hybrids win here; pearls and short pins skid through and arrive weak.' };
    else if (deep && early) P.verdict = { k: 'friction', t: 'More friction: you play deeper and still miss high. Cleaner / later ball, or move left.' };
    else if (pa != null || P.lineVs != null) P.verdict = { k: 'balanced', t: 'Balanced: cover type makes little difference here.' };
    P.late = P.g31 == null ? '' : P.g31 >= 3 ? 'holds up late' : P.g31 <= -3 ? 'breaks down late' : 'steady through the night';
    P.ok = !!(P.verdict || P.late);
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
  function html(P, opts) {
    if (!P) return '';
    const L = lines(P);
    return `<div class="hp"><div><b>🏠 House profile${opts && opts.title === false ? '' : `: ${esc(P.house)}`}</b> <span class="small dim">· ${P.nGames ? `${P.nGames} PinPal games` : ''}${P.nGames && P.nShots ? ' + ' : ''}${P.nShots ? `${P.nShots} good Game Day shots` : ''}</span></div>
      ${P.verdict ? `<div style="margin-top:4px"><b>${esc(P.verdict.t)}</b></div>` : ''}
      ${L.length ? `<ul class="small" style="margin:4px 0 0;padding-left:18px">${L.map(x => `<li>${x}</li>`).join('')}</ul>` : ''}
      <div class="small dim" style="margin-top:4px">From your own games, not a prediction. Balls change with resurfacing and re-drills, so recent nights count for more than old ones.</div></div>`;
  }
  function tableHtml(list) {
    const L = (list || all()).filter(p => p.verdict); if (!L.length) return '';
    const c = (v) => v == null ? '<span class="dim">—</span>' : sgn(v);
    return `<div style="overflow-x:auto"><table class="small" style="width:100%;border-collapse:collapse;margin-top:6px"><tr><th style="text-align:left">House</th><th>Pearl vs solid</th><th>Your line</th><th>Light / high</th><th>G3 vs G1</th><th style="text-align:left">Reads as</th></tr>
      ${L.map(p => `<tr><td style="padding:3px 4px 3px 0">${esc(p.house)}</td><td style="text-align:center">${c(p.pearlAdv)}</td><td style="text-align:center">${p.lineVs == null ? '<span class="dim">—</span>' : `${Math.abs(p.lineVs)} ${p.lineVs < 0 ? 'R' : 'L'}`}</td><td style="text-align:center">${p.light == null ? '<span class="dim">—</span>' : `${p.light} / ${p.high}`}</td><td style="text-align:center">${c(p.g31)}</td><td>${esc({ clean: 'Low friction: clean, smooth', traction: 'Wants traction: solid', friction: 'More friction: cleaner / later', balanced: 'Balanced' }[p.verdict.k])}</td></tr>`).join('')}</table></div>
      <div class="small dim" style="margin-top:4px">Pearl vs solid = how many more pins pearls average than solids / hybrids there. Your line = boards right (R) or left (L) of where you usually play, on Game Day.</div>`;
  }

  root.BTHouseProfile = { all, forHouse, html, tableHtml };
})(typeof window !== 'undefined' ? window : globalThis);
