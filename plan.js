/* Bowling Tool: Pregame Game Plan.
   Builds tonight's plan from PinPal history (BTHistory), Game Day sessions, the arsenal, the bag and the bowler.
   Every line comes from the bowler's own data; a section with too little data says so instead of guessing.
   Exposes window.BTPlan. */
(function (root) {
  'use strict';
  const MIN_HOUSE = 9, MIN_BALL = 6, MIN_PAIR = 6, MIN_SPARE = 15;
  const r1 = (x) => Math.round(x * 10) / 10;
  // Recency weight of a game: last 12 months 1, 1–2 years ago 0.6, older 0.35.
  const ageW = (d, today) => { const y = (Date.parse(today) - Date.parse(d)) / (365 * 864e5); return !(y > 1) ? 1 : y <= 2 ? 0.6 : 0.35; };
  const monYr = (d) => { if (!d) return ''; const [y, m] = d.split('-').map(Number); return `${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1]} ${y}`; };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const MIRROR = { 1: 1, 2: 3, 3: 2, 4: 6, 5: 5, 6: 4, 7: 10, 8: 9, 9: 8, 10: 7 };
  // Leave signatures for a right-hander (mirrored for lefties).
  const LIGHT_R = ['10', '6-10', '1-2-4-10', '1-2-4-7', '2-4-5-8', '2-8', '1-2-10', '1-2-4-7-10'];
  const HIGH_R = ['4', '4-9', '4-6', '4-6-7-10', '4-6-10', '4-7-10', '4-6-7', '8-10', '4-10', '4-7-9'];
  const mirrorLeave = (k) => k.split('-').map(Number).map(p => MIRROR[p]).sort((a, b) => a - b).join('-');
  // "13-14", "13 & 14", "13/14" → "13-14". The iPhone number pad has no dash, so "1314" → "13-14" (split where the
  // second lane = first + 1) and a single lane "13" or "14" → its pair "13-14".
  const pairKey = (s) => {
    const k = String(s || '').trim().replace(/\s*(?:[\/&,.]|and)\s*|\s+/gi, '-').replace(/[^0-9-]/g, '').replace(/-+/g, '-').replace(/^-|-$/g, '');
    if (!/^\d+$/.test(k)) return k;
    for (let i = 1; i < k.length; i++) { const a = Number(k.slice(0, i)), b = Number(k.slice(i)); if (k[i] !== '0' && b === a + 1) return `${a}-${b}`; }
    const n = Number(k); if (k.length <= 3 && n > 0) return n % 2 ? `${n}-${n + 1}` : `${n - 1}-${n}`;
    return k;
  };
  const fmtDate = (d) => { if (!d) return ''; const [y, m, dd] = d.split('-').map(Number); return `${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1]} ${dd}, ${y}`; };
  const BT = () => root.BT, H = () => root.BTHistory;

  function bowler() { try { return BT().lsGet(BT().KEYS.BOWLER, {}) || {}; } catch (_e) { return {}; } }
  function isLefty(b) { return String(b.handedness || b.hand || 'R').toUpperCase().startsWith('L'); }
  function arsenalNames() {
    try { const c = BT().lsGet(BT().KEYS.CSV_CACHE, null); return BT().withCustomBalls((c && c.rows) || []).map(r => BT().ballName(r)).filter(Boolean); } catch (_e) { return []; }
  }
  // Plastic / polyester spare balls are never strike-ball picks (bag, first ball, lane conditions).
  const isSpareBall = (r) => { try { return BT().isSpareBall ? BT().isSpareBall(r) : /polyester|plastic|spare/i.test(String(BT().ballCover(r) || '')); } catch (_e) { return false; } };
  function spareBalls() {
    try { if (BT().spareBallNames) return BT().spareBallNames(); const c = BT().lsGet(BT().KEYS.CSV_CACHE, null); return BT().withCustomBalls((c && c.rows) || []).filter(r => BT().ballName(r) && !BT().isRetired(r) && isSpareBall(r)).map(r => BT().ballName(r)); } catch (_e) { return []; }
  }
  function arsenalRows() {
    try { const c = BT().lsGet(BT().KEYS.CSV_CACHE, null); return BT().withCustomBalls((c && c.rows) || []).filter(r => BT().ballName(r) && !BT().isRetired(r) && !isSpareBall(r)); } catch (_e) { return []; }
  }
  // Ball traits used to look for patterns: cover family, core, layout type, Barnes box.
  function traitsOf(row, b) {
    const cov = String(BT().ballCover(row) || '').toLowerCase();
    const cover = /ure/.test(cov) ? 'Urethane' : /pearl/.test(cov) ? 'Pearl' : /hybrid/.test(cov) ? 'Hybrid' : /solid/.test(cov) ? 'Solid' : '';
    const coreS = String(BT().getField(row, ['Core'], '') || '').toLowerCase();
    const core = /asym/.test(coreS) ? 'Asymmetric' : /sym/.test(coreS) ? 'Symmetric' : '';
    const v = BT().motionVector(row, b);
    const layout = { short: 'Short pin', long: 'Long pin', xlong: 'Very long pin', flare: 'High flare', control: 'Pin down', benchmark: '' }[v.layoutType] || '';
    let box = '', x = null;
    try { const p = root.BTChart.place([row], b)[0]; box = root.BTChart.label(p.rowKey); x = p.x; } catch (_e) {}
    return { cover, core, layout, box, x, v };
  }

  // Recommended bag for this house / pair: how have your covers, cores and layouts done here, then pick N balls
  // that score well AND cover different timings (Early → Late), so there's a ball to start with and one to move to.
  function recommendBag(ctx) {
    const { hist, G, lanes, S, b, count, lean, today } = ctx;
    const rows = arsenalRows(); if (!rows.length) return null;
    const names = rows.map(r => BT().ballName(r));
    const map = hist.ballMap(names);
    const byName = {}; rows.forEach(r => { byName[BT().ballName(r)] = { row: r, t: traitsOf(r, b) }; });
    const pairG = lanes ? G.filter(g => g.lanes === lanes) : [];
    const K = 8, MIN_OWN = 3, TR = ['cover', 'core', 'layout', 'box'];
    const LBL = { cover: 'Cover', core: 'Core', layout: 'Layout', box: 'Barnes box' };
    const tag = (gs) => gs.map(g => { const ar = map[hist.mainBall(g)]; return ar && byName[ar] ? { g, ar, t: byName[ar].t } : null; }).filter(Boolean);
    // Trait patterns: average by cover / core / layout / box, pulled toward the overall average for small groups.
    function patterns(gs) {
      const tg = tag(gs), base = gs.length ? hist.summary(gs).avg : null, eff = {}, lines = [];
      if (tg.length < 12 || base == null) return { tg, base, eff, lines };
      for (const tr of TR) {
        const m = {}; tg.forEach(x => { const k = x.t[tr]; if (k) (m[k] = m[k] || []).push(x.g); });
        const groups = Object.entries(m).filter(([, x]) => x.length >= 6).map(([k, x]) => { const s = hist.summary(x); return { k, n: x.length, avg: s.avg, strike: s.strike, eff: (s.avg - base) * x.length / (x.length + K) }; }).sort((p, q) => q.avg - p.avg);
        eff[tr] = {}; groups.forEach(gp => { eff[tr][gp.k] = gp; });
        if (groups.length >= 2 && groups[0].avg - groups[groups.length - 1].avg >= 5) lines.push(`${LBL[tr]}: <b>${esc(groups[0].k)}</b> ${groups[0].avg} <span class="dim">(${groups[0].n} g)</span> vs ${esc(groups[groups.length - 1].k).toLowerCase()} ${groups[groups.length - 1].avg}`);
      }
      return { tg, base, eff, lines };
    }
    const H = patterns(G), P = pairG.length >= 12 ? patterns(pairG) : null;
    const items = [];
    const pairNote = lanes ? (P && P.tg.length >= 12 ? '' : ` Lanes ${lanes} have ${pairG.length} game${pairG.length === 1 ? '' : 's'}${pairG.length ? ` (${tag(pairG).length} with balls in your arsenal)` : ''}, so patterns come from the whole house and the pair only adjusts them.`) : '';
    if (P && P.lines.length) items.push(`<b>What works on ${esc(lanes)}:</b> ${P.lines.join(' · ')}`);
    if (H.lines.length) items.push(`<b>What works at the house:</b> ${H.lines.join(' · ')}`);
    // Pair over house: with 30+ games on the pair, its cover leader beats the house-wide one when they disagree.
    { const top = (pt) => { const g = pt && pt.eff.cover ? Object.values(pt.eff.cover).sort((a, z) => z.avg - a.avg) : []; return g.length >= 2 ? g[0] : null; };
      const pt = pairG.length >= 30 ? top(P) : null, ht = top(H);
      if (pt && ht && pt.k !== ht.k) items.push(`<b>Pair over house:</b> on ${esc(lanes)}, <b>${esc(pt.k)}</b> leads (${pt.avg} over ${pt.n} g) while ${esc(ht.k).toLowerCase()} leads house-wide. With ${pairG.length} games on this pair, trust the pair.`); }
    if (!H.lines.length && !(P && P.lines.length) && H.tg.length < 12) items.push('Match more ball names (Scores → History → Ball names) to see cover / layout trends.');
    // Score: what the traits predict at the house (+ pair where it has data), blended with the ball's own record.
    const yrCut = new Date(Date.parse(today) - 365 * 864e5).toISOString().slice(0, 10);
    const predict = (pt, t) => { if (!pt || pt.base == null) return null; const e = TR.map(tr => pt.eff[tr] && pt.eff[tr][t[tr]] ? pt.eff[tr][t[tr]].eff : null).filter(x => x != null); return { v: pt.base + (e.length ? e.reduce((a, x) => a + x, 0) / e.length : 0), k: e.length }; };
    const scored = names.map(n => {
      const t = byName[n].t, pps = Object.keys(map).filter(p => map[p] === n);
      const ph = predict(H, t); const pred = ph ? ph.v : (S ? S.avg : 0);
      const own = G.filter(g => pps.includes(hist.mainBall(g))), os = own.length >= MIN_OWN ? hist.summary(own) : null;
      const rec = own.filter(g => g.d >= yrCut), rs = rec.length >= MIN_OWN && rec.length < own.length ? hist.summary(rec) : null;
      let score = pred;
      // Own record here, recency-weighted (see ageW), pulled toward the trait prediction for small samples.
      if (os) { let w = 0, t = 0; own.forEach(g => { const a = ageW(g.d, today); w += a; t += a * g.s; }); score = (t + pred * K) / (w + K); }
      const lastD = own.length ? own.reduce((m, g) => g.d > m ? g.d : m, '') : '';
      // Pair adjustment: how this ball (or its traits) did on the pair compared with the pair's own average.
      let pAdj = 0, po = null;
      if (pairG.length >= 6) {
        const pbase = hist.summary(pairG).avg, mine = pairG.filter(g => pps.includes(hist.mainBall(g)));
        if (mine.length >= MIN_OWN) { po = hist.summary(mine); pAdj += (po.avg - pbase) * mine.length / (mine.length + K) * 0.6; }
        const pp = P ? predict(P, t) : null; if (pp && pp.k) pAdj += (pp.v - P.base) * 0.4;
      }
      return { n, t, os, rs, po, pred, lastD, ownN: own.length, predK: ph ? ph.k : 0, score: score + pAdj };
    }).sort((p, q) => q.score - p.score);
    if (!scored.length) return null;
    // Pick by job, from your own results here: the start ball (fresh, game 1), then the ball that has scored best
    // in game 2s (transition) and game 3s (burn). A ball needs 4+ games in that condition to count; otherwise
    // Coach falls back to motion spread. Every ball still sits 10+ points from the others on the Early → Late scale.
    const fbI = ctx.firstBall ? scored.findIndex(s => s.n === ctx.firstBall) : -1;
    if (fbI > 0) scored.unshift(scored.splice(fbI, 1)[0]); // same first ball as the Ball section
    const COND = { fresh: g => g.gn === 1, transition: g => g.gn === 2, burn: g => g.gn >= 3 };
    const CL = { fresh: 'game 1s', transition: 'game 2s', burn: 'game 3s' };
    const cBase = {}; Object.keys(COND).forEach(c => { const gs = G.filter(COND[c]); cBase[c] = gs.length ? hist.summary(gs).avg : null; });
    scored.forEach(sc => {
      const pps = Object.keys(map).filter(p => map[p] === sc.n); sc.cond = {};
      Object.keys(COND).forEach(c => {
        const gs = G.filter(g => COND[c](g) && pps.includes(hist.mainBall(g)));
        if (gs.length >= 4 && cBase[c] != null) { const s2 = hist.summary(gs); const last = gs.map(g => g.d).sort().slice(-1)[0] || ''; sc.cond[c] = { n: gs.length, avg: s2.avg, last, rel: (s2.avg - cBase[c]) * gs.length / (gs.length + K) }; }
      });
    });
    const picked = [scored[0]], x0 = scored[0].t.x ?? 50; const job = new Map([[scored[0], 'fresh']]);
    const spaced = (s) => !picked.includes(s) && s.t.x != null && Math.min(...picked.map(p => Math.abs((p.t.x ?? 50) - s.t.x))) >= 10;
    const order = lean === 1 ? ['earlier', 'later'] : ['later', 'earlier']; // reads early (-1) or neutral: the later / smoother ball comes first
    const bySide = (want, pool) => { const side = pool.filter(s => want === 'earlier' ? s.t.x < x0 : s.t.x > x0); const P2 = side.length ? side : pool; return P2.sort((p, q) => (q.score + (picked.some(z => z.t.box === q.t.box) ? 0 : 2)) - (p.score + (picked.some(z => z.t.box === p.t.box) ? 0 : 2)))[0]; };
    for (const c of ['transition', 'burn']) {
      if (picked.length >= Math.min(count, scored.length)) break;
      const ok = scored.filter(spaced); if (!ok.length) break;
      const proven = ok.filter(s => s.cond[c] && s.cond[c].rel > 0).sort((p, q) => (q.cond[c].rel + q.score * 0.1) - (p.cond[c].rel + p.score * 0.1));
      const okP = ok.filter(s => s.os); // balls with games here before untested ones
      const pick = proven.length ? proven[0] : bySide(order[(picked.length - 1) % 2], okP.length ? okP : ok);
      picked.push(pick); job.set(pick, proven.length ? c : c + '?');
    }
    while (picked.length < Math.min(count, scored.length)) {
      const ok = scored.filter(spaced); if (!ok.length) break;
      const okP = ok.filter(s => s.os);
      picked.push(bySide(order[(picked.length - 1) % 2], okP.length ? okP : ok));
    }
    // A ball you've been throwing here isn't cut for looking like another: it rides along as that ball's backup.
    (ctx.keepBalls || []).forEach(nm => { const s = scored.find(x => x.n === nm); if (s && !picked.includes(s)) { if (picked.length >= count && picked.length > 1) { const out = picked.slice(1).reverse().find(q => job.get(q) !== 'recent'); if (out) picked.splice(picked.indexOf(out), 1); } picked.push(s); job.set(s, 'recent'); } });
    // Your switch record's ball from the start ball rides along (helped 60%+ of 3+ switches), even if this house's history never picked it.
    let switchHere = null;
    if (ctx.switchBall) { const s = scored.find(x => x.n === ctx.switchBall.to);
      // This house wins when it has a real record: 10+ games here, 5+ below your average here = the other-house switch record doesn't add it.
      const weakHere = s && s.os && s.os.n >= 10 && ctx.S && s.os.avg <= ctx.S.avg - 5;
      if (weakHere && picked.includes(s)) { /* already in the bag for its own record here (e.g. a game 2 ball): no "Not added" note */ }
      else if (weakHere) switchHere ={ n: s.n, avg: s.os.avg, games: s.os.n, base: ctx.S.avg };
      else if (s && !picked.includes(s)) { picked.push(s); job.set(s, 'switch'); } else if (s && job.get(s) === 'recent') job.set(s, 'switch'); }
    // The bag is the size you asked for: if keep / switch balls pushed it over, the lowest-scored change-up comes out first, then the lowest recent ball.
    while (picked.length > count) { const pool = picked.slice(1).filter(q => job.get(q) !== 'switch'); const rm = pool.filter(q => job.get(q) !== 'recent').sort((a, z) => a.score - z.score)[0] || pool.sort((a, z) => a.score - z.score)[0]; if (!rm) break; picked.splice(picked.indexOf(rm), 1); }
    const first = picked[0];
    const ordered = picked.slice().sort((p, q) => (p.t.x ?? 50) - (q.t.x ?? 50));
    const motion = (p) => (p.t.x ?? 50) < x0 ? 'earlier / more ball' : 'later / cleaner';
    const role = (p) => { const j = job.get(p);
      if (j === 'fresh') return 'Start with';
      if (j === 'switch') { const o = ctx.switchBall, H2 = Object.entries(o.houses || {}), good = H2.filter(([, h]) => h.ok * 2 >= h.n && h.ok).map(([k]) => k), bad = H2.filter(([, h]) => !h.ok).map(([k]) => k);
        return `Your switch from ${o.from}, other houses (helped ${o.ok} of ${o.n}${good.length ? `: ${good.join(', ')}` : ''}${bad.length ? `; not ${bad.join(', ')}` : ''})${p.os ? ` · here ${p.os.avg} over ${gm(p.os.n)}` : ''}`; }
      if (j === 'recent') return ctx.keepAway ? 'Your recent workhorse (other houses; untested here)' : 'Your recent ball here (backup)';
      // Change-ups are named for what they fix, not a game number: change for a reason, not a frame count.
      const early = (p.t.x ?? 50) < x0, side = picked.filter(q => q !== picked[0] && ((q.t.x ?? 50) < x0) === early).sort((a, z) => Math.abs((a.t.x ?? 50) - x0) - Math.abs((z.t.x ?? 50) - x0)), k = side.indexOf(p);
      // A ball picked for game 2 / game 3 here with a clearly better record in that game is named for that job.
      { const jj = String(job.get(p) || '').replace('?', ''), cc = p.cond && p.cond[jj]; if ((jj === 'transition' || jj === 'burn') && cc && cc.n >= 4 && cBase[jj] != null && cc.avg >= cBase[jj] + 10) return jj === 'transition' ? 'Game 2 ball here (when it changes)' : 'Game 3 ball here (when it changes)'; }
      if (k > 0) { const last = k === side.length - 1 && k >= 2; return early ? (last ? 'Strongest' : k === 1 ? 'Stronger still' : 'Even stronger') : (last ? 'Cleanest' : k === 1 ? 'Cleaner still' : 'Even cleaner'); }
      return early ? 'If it goes long / light' : 'If it reads early / carry drops'; };
    const roleTag = (p) => role(p) + (p.os ? '' : ctx.gdHere && ctx.gdHere[p.n] && ctx.gdHere[p.n].n >= 3 ? ` · Game Day here ${ctx.gdHere[p.n].x} X in ${ctx.gdHere[p.n].n}` : p.ownN ? ` · only ${gm(p.ownN)} here` : ' · untested here'); // Game Day shots count before a thin PinPal record
    const gm = (n) => `${n} game${n === 1 ? '' : 's'}`;
    const condWhy = (p) => { const j = String(job.get(p) || '').replace('?', ''); const c = p.cond && p.cond[j]; return c ? `${CL[j]} here: ${c.avg} over ${gm(c.n)} (your ${CL[j]} here average ${cBase[j]})` : (job.get(p) || '').endsWith('?') ? `no ball that fits the bag has beaten your ${CL[j]} average here (4+ games), so this one is picked for its motion` : ''; };
    const why = (p) => [condWhy(p), p.os ? `${p.os.avg} over ${gm(p.os.n)} here${p.rs ? ` (${p.rs.avg} in the last 12 months)` : ''}` : `${p.predK ? `no games on it here; other balls with its cover / core / layout averaged about ${Math.round(p.pred)} (not this ball's own result)` : 'no record here yet'}`, p.po ? `${p.po.avg} over ${gm(p.po.n)} on this pair` : ''].filter(Boolean).join('; ');
    items.push('<span class="pl-h"><b>The bag</b> · early → late</span>');
    const whyList = (p) => why(p).split('; ').filter(Boolean).map(w => `<li>${w}</li>`).join('');
    const GN = { fresh: 'G1s', transition: 'G2s', burn: 'G3s' };
    const shortWhy = (p) => { const j = String(job.get(p) || '').replace('?', ''), c = p.cond && p.cond[j];
      const gd = ctx.gdHere && ctx.gdHere[p.n];
      // 🧽 The record here is from before your last resurface (or a different logged surface): flag it.
      const rsN = (() => { try { const L = BT().resurfaceLog(p.n), last = L[L.length - 1], row = byName[p.n] && byName[p.n].row, now = row ? BT().ballSurface(row) : '';
        if (last && gd && gd.n >= 3 && gd.last && last.at > gd.last && (!c || !p.os)) return `🧽 resurfaced since this record${last.surface ? ` (now ${last.surface})` : now ? ` (now ${now})` : ''}`;
        if (gd && gd.surfs && gd.surfs.size && now && ![...gd.surfs].includes(now)) return `🧽 surface changed since this record (now ${now})`; } catch (_e) {} return ''; })();
      return [rsN, c ? `${GN[j]} here ${c.avg} (${c.n}${c.last ? `, last ${c.last.slice(0, 4)}` : ''}) vs your ${cBase[j]}${c.last && c.last < new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10) ? ' <span class="dim">· older evidence: this season may differ</span>' : ''}` : p.os ? `${p.os.avg} over ${gm(p.os.n)} here` : gd && gd.n >= 3 ? `Game Day here: ${gd.x} strikes in ${gd.n} (${Math.round(gd.x / gd.n * 100)}%)` : p.ownN ? `only ${gm(p.ownN)} here; picked mostly for its specs` : p.predK ? 'untested here; picked for its specs' : 'no record here', p.po ? `pair ${p.po.avg} (${p.po.n})` : ''].filter(Boolean).join(' · '); };
    ordered.forEach(p => items.push(`<b>${role(p)}: ${esc(p.n)}</b> <span class="dim">${[p.t.cover, p.t.core && p.t.core.replace(/metric(al)?/i, '').trim(), (() => { let d = null; try { d = BT().ballPAP(byName[p.n].row); } catch (_e) {} return p.t.layout ? p.t.layout + (Number.isFinite(d) && d > 0 ? ` ${d}″` : '') : 'layout not entered'; })()].filter(Boolean).map(esc).join(' · ')}</span><br>${shortWhy(p)}`));
    items.push('<span class="dim">Keep the start ball while it\'s working. Change balls for a reason (reads early, goes long, carry drops), not a game number.</span>');
    if (picked.length < count) items.push(`Only ${picked.length} of your balls read far enough apart to be worth bringing; more would overlap.`);
    if (switchHere) items.push(`<span class="dim">Not added: <b>${esc(switchHere.n)}</b>. Your switch record at other houses says go to it from ${esc(ctx.switchBall.from)} (helped ${ctx.switchBall.ok} of ${ctx.switchBall.n}), but here it averages ${switchHere.avg} over ${switchHere.games} games vs your ${switchHere.base}. This house's record wins; test it in practice if you want to settle it.</span>`);
    { const sp = spareBalls(); const dual = (BT().dualSpareNames ? BT().dualSpareNames() : []).filter(n => ordered.some(p => p.n === n)); if (dual.length) items.push(`<b>${esc(dual[0])}</b> doubles as your spare ball${sp.length ? `, so you can leave ${esc(sp[0])} home` : ''}.`); else items.push(sp.length ? `Spare ball: <b>${esc(sp[0])}</b>.` : 'Spare ball: none marked (Arsenal → ball → 🎯 Spare ball).'); }
    const roles = {}; ordered.forEach(q => { roles[q.n] = roleTag(q); });
    // One short reason per ball for the bag screen.
    const short = {}; ordered.forEach(q => { const j = String(job.get(q) || '').replace('?', ''), c = q.cond && q.cond[j];
      const onP = q.po && q.po.n >= 6; short[q.n] = [onP ? `Lanes ${lanes}: ${q.po.avg} over ${gm(q.po.n)}` : '', onP ? '' : c ? `${CL[j][0].toUpperCase() + CL[j].slice(1)} here: ${c.avg} over ${gm(c.n)}` : q.os ? `${q.os.avg} over ${gm(q.os.n)} here` : ctx.gdHere && ctx.gdHere[q.n] && ctx.gdHere[q.n].n >= 3 ? `Game Day here: ${ctx.gdHere[q.n].x} strikes in ${ctx.gdHere[q.n].n} (${Math.round(ctx.gdHere[q.n].x / ctx.gdHere[q.n].n * 100)}%)` : q.ownN ? 'Picked mostly from its cover / core / layout' : 'Picked from its cover / core / layout',
        q.lastD && q.lastD < yrCut ? `last thrown here ${monYr(q.lastD)}` : ''].filter(Boolean).join(' · '); });
    // 🏅 Best averages here: your top balls by average at this house, and why any of them isn't in the bag.
    const noteOf = (s) => {
      const inBag = ordered.includes(s);
      let note = '';
      if (inBag) note = `in the bag: ${roleTag(s)}`;
      else {
        const near = ordered.filter(p => p.t.x != null && s.t.x != null && Math.abs(p.t.x - s.t.x) < 10).sort((a, z) => Math.abs(a.t.x - s.t.x) - Math.abs(z.t.x - s.t.x))[0];
        const rec = s.rs && s.rs.avg <= s.os.avg - 8;
        if (s.lastD && s.lastD < yrCut) note = `not thrown here since ${monYr(s.lastD)}${near ? `; plays like ${esc(near.n)}` : ''}`;
        else if (near && s.os && near.os && s.os.avg >= near.os.avg + 3) note = `same look as ${esc(near.n)} but higher here (${s.os.avg} vs ${near.os.avg}): not in tonight's bag; consider it in place of ${esc(near.n)}`;
        else if (near) { const j = String(job.get(near) || '').replace('?', ''), c = near.cond && near.cond[j]; note = `plays like ${esc(near.n)}, already in the bag`; }
        else if (rec) note = `lower lately (${s.rs.avg} in the last 12 months)`;
        else note = 'others scored higher for each job';
      }
      return { inBag, note };
    };
    // On the pair first (3+ games there), then across the house (6+ games).
    const pairBase = pairG.length ? hist.summary(pairG).avg : null;
    const bestPair = lanes ? scored.filter(s => s.po && !BT().isRetired(s.n)).sort((p, q) => q.po.avg - p.po.avg || q.po.n - p.po.n).slice(0, 4).map(s => Object.assign({ n: s.n, avg: s.po.avg, games: s.po.n }, noteOf(s))) : [];
    const best = scored.filter(s => s.os && s.os.n >= 6 && !BT().isRetired(s.n)).sort((p, q) => q.os.avg - p.os.avg).slice(0, 4).map(s => Object.assign({ n: s.n, avg: s.os.avg, games: s.os.n, pairN: s.po ? s.po.n : 0 }, noteOf(s)));
    const bestLi = (x, i) => `${i + 1}. ${x.inBag ? '✅ ' : ''}<b>${esc(x.n)}</b> ${x.avg} <span class="dim">(${x.games} g) · ${x.note}</span>`;
    const head = [];
    if (bestPair.length) head.push(`<span class="pl-h"><b>🏅 Your history on lanes ${esc(lanes)}</b> · pair avg ${pairBase} · ✅ = in tonight\'s bag (the bag itself is below)</span>`, ...bestPair.map(bestLi));
    if (best.length) head.push(`<span class="pl-h"><b>🏅 Your history at the house</b> · 6+ games</span>`, ...best.map(bestLi));
    if (head.length) items.unshift(...head);
    // 🐎 Dark horse: a ball you've hardly thrown here whose cover / core / layout match what has worked here,
    // with a surface change toward the grit your best balls here are on. A theory to test in practice, not a pick.
    let dark = null;
    try { dark = darkHorse({ hist, G, H, P, scored, picked: ordered, byName, map, b }); } catch (e) { console.error(e); }
    if (dark) items.push(dark.head, dark.body);
    return { dark, items, best, bestPair, pairBase, short, picked: ordered.map(p => p.n), first: first.n, roles, why: scored.map(s => ({ n: s.n, score: Math.round(s.score * 10) / 10, pred: Math.round(s.pred * 10) / 10, predK: s.predK, own: s.os ? [s.os.avg, s.os.n] : null, pair: s.po ? [s.po.avg, s.po.n] : null, t: s.t, cond: s.cond, job: job.get(s) || "" })), traits: { house: H.eff, pair: P ? P.eff : null, base: H.base } };
  }

  // ---------- 🐎 Dark horse ----------
  const GRIT_BANDS = [
    { k: '1000–1500 grit', lo: 0, hi: 1750, to: '1500 Abralon' },
    { k: '2000 grit', lo: 1750, hi: 2500, to: '2000 Abralon' },
    { k: '3000 grit', lo: 2500, hi: 3500, to: '3000 Abralon' },
    { k: '4000 grit', lo: 3500, hi: 4999, to: '4000 Abralon' },
    { k: 'polished', lo: 5000, hi: 1e9, to: 'a polish over 1500–2000 grit' },
  ];
  // Polished only when the surface says polish (a 5000 Abralon finish is still a sanded 4000+ surface).
  const bandOf = (g, surf) => /polish/i.test(String(surf || '')) ? GRIT_BANDS[4] : g == null ? null : GRIT_BANDS.slice(0, 4).find(x => g >= x.lo && g < x.hi) || GRIT_BANDS[3];
  function darkHorse(ctx) {
    const { hist, G, H, P, scored, picked, byName, map } = ctx;
    if (!H || H.base == null || H.tg.length < 12) return null;
    const MAX_OWN = 5; // a dark horse has fewer than 6 games here
    const pickedN = new Set(picked.map(p => p.n));
    const ownG = (n) => { const pps = Object.keys(map).filter(p => map[p] === n); return G.filter(g => pps.includes(hist.mainBall(g))); };
    const ownN = (n) => ownG(n).length;
    const ownAvg = (n) => { const gs = ownG(n); return gs.length ? hist.summary(gs).avg : null; };
    // Traits of this ball that beat the house average here (house, then the pair when it has data).
    const good = (t) => ['cover', 'core', 'layout', 'box'].map(tr => { const pe = P && P.eff[tr] && P.eff[tr][t[tr]], e = pe || (H.eff[tr] && H.eff[tr][t[tr]]), base = pe ? P.base : H.base; return e && e.eff > 0 && e.avg - base >= 1 ? { tr, k: t[tr], avg: e.avg, n: e.n, strike: e.strike, pair: !!pe, base } : null; }).filter(Boolean);
    const cands = scored.filter(s => !pickedN.has(s.n) && ownN(s.n) <= MAX_OWN).map(s => ({ s, g: good(s.t), own: ownN(s.n), oa: ownAvg(s.n) })).filter(x => x.g.length >= 2 && Math.max(x.s.pred, x.s.score) > H.base + 0.5 && !(x.own >= 2 && x.oa < H.base - 8)) // a ball that already struggled here isn't a dark horse
      .sort((a, z) => (Math.max(z.s.pred, z.s.score) + z.g.length) - (Math.max(a.s.pred, a.s.score) + a.g.length));
    const c = cands[0]; if (!c) return null;
    // Surface: which grit band have your games here gone best on (the balls' surfaces as they are now in the app)?
    const surfOf = (n) => { const r = byName[n] && byName[n].row; return r ? String(BT().ballSurface(r) || '') : ''; };
    const bandFor = (n) => { const sf = surfOf(n); return sf ? bandOf(BT().surfaceToGrit(sf), sf) : null; };
    const bands = {}; H.tg.forEach(x => { const bd = bandFor(x.ar); if (bd) (bands[bd.k] = bands[bd.k] || []).push(x.g); });
    const bandRows = Object.entries(bands).filter(([, gs]) => gs.length >= 8).map(([k, gs]) => { const sm = hist.summary(gs); return { k, n: gs.length, avg: sm.avg, strike: sm.strike }; }).sort((a, z) => z.avg - a.avg);
    const myBand = bandFor(c.s.n);
    const row = byName[c.s.n] && byName[c.s.n].row, surfNow = row ? (BT().ballSurface(row) || '') : '';
    let surf = '';
    const best = bandRows[0];
    if (best && bandRows.length >= 2 && best.avg - bandRows[bandRows.length - 1].avg >= 4) {
      const mine = myBand ? bandRows.find(r => r.k === myBand.k) : null;
      // Only suggest sanding when the gap is real: 5+ pins over the ball's current surface band, 20+ games on each side.
      if (myBand && myBand.k !== best.k && mine && best.n >= 20 && mine.n >= 20 && best.avg - mine.avg >= 5) { const to = GRIT_BANDS.find(x => x.k === best.k); surf = `<li><b>Surface: take it to ${esc(to.to)}</b> (it's ${esc(surfNow || myBand.k)} now). Your balls on ${esc(best.k)} have averaged <b>${best.avg}</b> here over ${best.n} games${bandRows.find(r => r.k === myBand.k) ? ` vs ${bandRows.find(r => r.k === myBand.k).avg} on ${esc(myBand.k)}` : ''} (surfaces as they're set in the app now; PinPal doesn't record surface). A pro shop operator can do it, or use pads at home.</li><li class="dim">A surface change moves it on the Barnes chart (${best.k === 'polished' || (myBand && GRIT_BANDS.indexOf(GRIT_BANDS.find(x => x.k === best.k)) > GRIT_BANDS.indexOf(myBand)) ? 'higher grit or polish: later and sharper' : 'lower grit: earlier and smoother'}), so check it doesn't overlap the bag afterward.${(() => { try { const rw = byName[c.s.n] && byName[c.s.n].row, rough = BT().surfaceToGrit(to.to) < BT().surfaceToGrit(surfNow || '4000'), nt = BT().surfaceNote(rw, rough); return nt ? ` 🧠 ${esc(nt)}` : ''; } catch (_e) { return ''; } })()}</li>`; }
      else if (myBand && myBand.k === best.k) surf = `<li>Surface: keep it at ${esc(surfNow || myBand.k)}: that's been your best surface here (${best.avg} over ${best.n} games).</li>`;
      else if (myBand) surf = `<li>Surface: keep it at ${esc(surfNow || myBand.k)} for now. ${esc(best.k)} has scored a little higher here (${best.avg} over ${best.n} games${mine ? ` vs ${mine.avg} over ${mine.n}` : ''}), but not by enough${mine && mine.n >= 20 && best.n >= 20 ? '' : ' or over enough games'} to change it.</li>`;
    }
    const nm = { cover: (k) => `${k} covers`, core: (k) => `${k} cores`, layout: (k) => `${k} layouts`, box: (k) => `Balls in the ${k} Barnes box` };
    const traitLis = c.g.map(x => `<li>${esc(nm[x.tr](x.k))}: <b>${x.avg}</b> average over ${x.n} games ${x.pair ? 'on this pair' : 'here'}, ${Math.round(x.strike)}% strikes (your ${x.pair ? 'pair' : 'house'} average: ${x.base}).</li>`).join('');
    // Where it sits next to tonight's bag on the Early → Late scale
    const near = picked.filter(p => p.t.x != null && c.s.t.x != null).map(p => ({ p, d: Math.abs(p.t.x - c.s.t.x) })).sort((a, z) => a.d - z.d)[0];
    const fit = near ? (near.d < 10 ? `<li>It reads close to <b>${esc(near.p.n)}</b>, so try it <b>in place of</b> that ball rather than as an extra.</li>` : `<li>It reads ${c.s.t.x < near.p.t.x ? 'earlier' : 'later'} than ${esc(near.p.n)}, so it could fill a gap in the bag.</li>`) : '';
    const top = Math.max(...c.g.map(x => x.avg - x.base));
    const odds = top < 3 ? `<li class="dim">The edges here are small (${c.g.map(x => '+' + r1(x.avg - x.base)).join(', ')} pins over your average), so it's a long shot.</li>` : '';
    const head = `<span class="pl-h"><b>🐎 Dark horse</b> · a theory, not a pick</span>`;
    const body = `<b>${esc(c.s.n)}</b><ul class="pl-sub"><li class="dim">${[c.s.t.cover, c.s.t.core && c.s.t.core + ' core', c.s.t.layout, c.s.t.box].filter(Boolean).map(esc).join(' · ')}</li><li>${c.own ? `Only ${c.own} game${c.own === 1 ? '' : 's'} on it here (${c.oa} avg)` : 'You haven\'t thrown it here'}, but it shares what has worked here:</li>${traitLis}${surf}${fit}${odds}</ul>`;
    const html = `<div style="font-weight:900;margin-bottom:4px">🐎 Dark horse <span class="small dim">· a theory, not a pick</span></div>${body}`;
    return { head, body, n: c.s.n, pred: Math.round(c.s.pred), own: c.own, traits: c.g, surface: surf ? surf.replace(/<[^>]+>/g, '') : '', html };
  }

  function sets() { try { return BT().lsGet(BT().KEYS.ARSENAL_SETS, []) || []; } catch (_e) { return []; } }
  function setBalls(name) {
    const s = sets().find(x => x.name === name); if (!s || !Array.isArray(s.balls)) return [];
    return s.balls.map(b => typeof b === 'string' ? b : (b && b.name) || '').map(x => String(x).trim()).filter(Boolean).filter(n => !BT().isRetired(n));
  }
  function patterns() { try { return BT().lsGet(BT().KEYS.OIL_PATTERNS, []) || []; } catch (_e) { return []; } }
  function sessionsAt(house) {
    const k = String(house || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    let all = []; try { all = BT().lsGet(BT().KEYS.GAME_SESSIONS, []) || []; } catch (_e) {}
    // A night needs 5+ first balls: a shot or two logged by mistake isn't a night.
    const fb = (s) => (s.shots || []).filter(x => x && x.type !== 'gameStart' && !x.isFill && Number(x.shotNo || 1) < 2).length;
    return all.filter(s => { const h = String(s.house || '').toLowerCase().replace(/[^a-z0-9]/g, ''); return h && k && (h === k || h.startsWith(k) || k.startsWith(h)) && fb(s) >= 5; });
  }

  // Houses the bowler can pick: PinPal houses (by games) + houses saved in the app.
  function houseOptions() {
    const out = [];
    if (H() && H().has()) H().groupBy(H().filter({}), 'house', 1).sort((a, b) => b.n - a.n).forEach(r => out.push({ name: r.key, n: r.n }));
    try { (BT().lsGet(BT().KEYS.HOUSES, []) || []).forEach(h => { const n = typeof h === 'string' ? h : (h && h.name) || ''; if (n && !out.some(o => o.name.toLowerCase() === n.toLowerCase())) out.push({ name: n, n: 0 }); }); } catch (_e) {}
    return out;
  }


  // 🎒 Job bag: six balls, one job each (Start · Switch · Game 3 · Alternative · Control · Spares), each picked by evidence at this house,
  // plus the balls to leave home and why. Used when no bag is picked, and shown next to a picked bag for comparison.
  function jobBag(ctx) {
    const { hist, G, lanes, house, today } = ctx; const B = BT();
    const c = B.lsGet(B.KEYS.CSV_CACHE, null), rows = B.withCustomBalls((c && c.rows) || []), bw = B.lsGet(B.KEYS.BOWLER, {}) || {};
    const info = {}; rows.forEach(r => { const n = B.ballName(r); if (!n) return; let mv = null; try { mv = B.motionVector(r, bw); } catch (_e) {} info[n] = { r, mv, spare: isSpareBall(r) }; });
    const names = Object.keys(info).filter(n => !B.isRetired(n)); const map = hist.ballMap(Object.keys(info));
    const r1 = (v) => Math.round(v * 10) / 10, avgS = (gs) => gs.length ? gs.reduce((a, g) => a + g.s, 0) / gs.length : null;
    const hAvg = avgS(G) || 0, own = {}; G.forEach(g => { const n = map[hist.mainBall(g)]; if (n) (own[n] = own[n] || []).push(g); });
    const K = 6, shrink = (gs, base) => gs.length ? (avgS(gs) * gs.length + base * K) / (gs.length + K) : base;
    const gAvg = (k) => avgS(G.filter(g => g.gn === k)) || hAvg;
    // Game Day here: first balls by ball, per game, the last night each ball was thrown, and its last bring-back answer.
    const k0 = (x) => String(x || '').toLowerCase().replace(/[^a-z0-9]/g, ''), hk = k0(house);
    const S = (B.lsGet(B.KEYS.GAME_SESSIONS, []) || []).filter(x => { const h = k0(x.house); return h && hk && (h === hk || h.startsWith(hk) || hk.startsWith(h)); }).sort((a, z) => (a.savedAt || 0) - (z.savedAt || 0));
    const isX = (q) => { const L = q.leaves || []; return L.includes('Strike') || L.includes('Brooklyn') || q.leaveTag === 'Strike'; };
    const gd = {}; S.forEach(x => (x.shots || []).forEach(q => { if (!q || q.type === 'gameStart' || q.isFill || Number(q.shotNo) >= 2 || !q.ball) return; const o = gd[q.ball] = gd[q.ball] || { n: 0, x: 0, g1n: 0, g1x: 0, pair: { n: 0, x: 0 }, last: 0 };
      o.n++; if (isX(q)) o.x++; if ((Number(q.gameNo) || 1) === 1) { o.g1n++; if (isX(q)) o.g1x++; } if (lanes && x.lanes === lanes) { o.pair.n++; if (isX(q)) o.pair.x++; } o.last = Math.max(o.last, x.savedAt || 0); }));
    const back = {}; S.forEach(x => Object.entries(x.ballNotes || {}).forEach(([n, v]) => { const bk = v && (v.back || ({ great: 'yes', good: 'yes', ok: 'maybe', poor: 'no' })[v.grade]); if (bk) back[n] = bk; }));
    const allX = Object.values(gd).reduce((a, o) => a + o.x, 0), allN = Object.values(gd).reduce((a, o) => a + o.n, 0), xr = allN ? allX / allN : 0.4;
    const pct = (x, n) => Math.round(x / n * 100);
    const yrs = (n) => { const gs = own[n] || []; return gs.length ? gs.map(g => g.d).sort().slice(-1)[0].slice(0, 4) : ''; };
    const stale = (n) => { const gs = own[n] || [], last = gs.length ? gs.map(g => g.d).sort().slice(-1)[0] : ''; const g0 = gd[n]; return !(g0 && g0.n) && last && last < new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10); };
    // Leave home: thrown enough here on Game Day and well below your strike rate, or your last answer here was "no".
    const leave = [], cautions = {}; names.forEach(n => { if (info[n].spare) return; const o = gd[n];
      if (back[n] === 'no') leave.push({ n, why: 'your last "bring it back here?" was no' });
      else if (o && o.n >= 8 && o.x / o.n < xr - 0.12) { const gs = own[n] || []; if ((gs.length >= 8 && avgS(gs) >= hAvg + 3) || [1, 2, 3].some(k => { const gk = gs.filter(g => g.gn === k); return gk.length >= 8 && avgS(gk) >= gAvg(k) + 5; })) cautions[n] = `Game Day here only ${o.x} X in ${o.n}${o.g1n >= o.n / 2 ? ', mostly as your opener' : ''}: not a starter`; else leave.push({ n, why: `${o.x} X in ${o.n} here on Game Day` }); } });
    const out = new Set(leave.map(o => o.n)), pool = names.filter(n => !info[n].spare && !out.has(n));
    const picked = [], used = new Set(), close = (a, z) => { const A = info[a] && info[a].mv, Z = info[z] && info[z].mv; return A && Z && Math.abs(A.length - Z.length) < 0.06 && Math.abs(A.hook - Z.hook) < 0.06; };
    // Older evidence counts for less: not thrown here in 1–2 years ×0.7, 2–4 years ×0.4, 4+ years ×0.25 (Game Day here counts as recent).
    const fac = (n) => { if (gd[n] && gd[n].n) return 1; const gs = own[n] || []; if (!gs.length) return 1; const last = gs.map(g => g.d).sort().slice(-1)[0], age = (Date.now() - Date.parse(last + 'T12:00:00')) / (365 * 864e5); return age >= 4 ? 0.25 : age >= 2 ? 0.4 : age >= 1 ? 0.7 : 1; };
    const pick = (job, cands, why) => { cands.forEach(o => { if (o && o.sc > 0 && !o.own) o.sc *= fac(o.n); }); const c0 = cands.filter(o => o && !used.has(o.n) && !picked.some(p => close(p.n, o.n))).sort((a, z) => z.sc - a.sc)[0]; if (c0) { used.add(c0.n); picked.push({ n: c0.n, job, why: why(c0) + (cautions[c0.n] ? ` <span class="dim">· ${cautions[c0.n]}</span>` : '') + (stale(c0.n) ? (() => { const gs = (own[c0.n] || []).map(g => g.d).sort(), y0 = gs.length ? gs[0].slice(0, 4) : '', y1 = yrs(c0.n), old2 = y1 && Number(y1) <= new Date().getFullYear() - 2; return old2 ? ` <b>· ⚠️ its record here is from ${y0 === y1 ? y1 : `${y0}–${y1}`}: old evidence, a different you. A test ball, not a sure thing.</b>` : ` <span class="dim">· not thrown here since ${y1}: throw it in practice first</span>`; })() : '') }); } return c0; };
    // 1) Start: Game Day game 1 strikes on this pair / here, then PinPal game 1s here.
    pick('Start', pool.filter(n => !cautions[n]).map(n => { const o = gd[n], g1 = (own[n] || []).filter(g => g.gn === 1), pr = lanes ? (own[n] || []).filter(g => g.lanes === lanes) : [];
      // PinPal game 1s count by age (half every 2 years): a 224 from 2023 is a different you. Game Day game 1s here that went badly (6+ shots, 15 pts under your rate) mark it down.
      const agew = (g) => Math.pow(0.5, Math.max(0, (Date.now() - Date.parse(g.d + 'T12:00:00')) / (365 * 864e5)) / 2), w1 = g1.reduce((t, g) => t + agew(g), 0), wa = w1 ? g1.reduce((t, g) => t + g.s * agew(g), 0) / w1 : 0;
      const g1Old = g1.length >= 3 ? (wa * w1 + gAvg(1) * K) / (w1 + K) - gAvg(1) : 0, gdWeak = o && o.g1n >= 6 && o.g1x / o.g1n <= xr - 0.15;
      const sc = (o && o.pair.n >= 6 ? (o.pair.x + 4 * xr) / (o.pair.n + 4) * 300 : 0) + (o && o.g1n >= 6 ? (o.g1x + 4 * xr) / (o.g1n + 4) * 200 : 0) + g1Old + (pr.length >= 2 ? (shrink(pr, hAvg) - hAvg) / 2 : 0) - (gdWeak ? 40 : 0);
      // 🛟 You need a ball that makes an imperfect shot look good: forgiving +25, great-when-perfect-only −40 (Game Day, all houses).
      let fg = null; try { fg = B.ballForgiveness(B.lsGet(B.KEYS.GAME_SESSIONS, []) || [], n, house); } catch (_e) {}
      const fsc = fg && fg.tag === 'forgiving' ? 25 : fg && fg.tag === 'perfect-only' ? -40 : 0;
      return (o && (o.pair.n >= 6 || o.g1n >= 6)) || g1.length >= 3 ? { n, sc: sc + fsc, o, g1, pr, fg } : null; }).filter(Boolean),
      (c0) => [c0.o && c0.o.pair.n >= 6 ? `${c0.o.pair.x} X in ${c0.o.pair.n} on ${lanes} (Game Day)` : '', c0.o && c0.o.g1n >= 6 ? `game 1s here ${c0.o.g1x} X in ${c0.o.g1n}` : '', c0.g1.length >= 3 ? `PinPal game 1s ${r1(avgS(c0.g1))} (${c0.g1.length} g)` : ''].filter(Boolean).join(' · '));
    // 2) Switch: best Game Day strike rate here (10+ shots), else game 2s.
    pick('Switch (if the start ball reads early, or game 2)', pool.map(n => { const o = gd[n], g2 = (own[n] || []).filter(g => g.gn === 2);
      const sc = o && o.n >= 8 ? (o.x + 6 * xr) / (o.n + 6) * 300 : g2.length >= 3 ? shrink(g2, gAvg(2)) - gAvg(2) : -999; return sc > -999 ? { n, sc, o, g2 } : null; }).filter(Boolean),
      (c0) => c0.o && c0.o.n >= 8 ? `your best Game Day ball here: ${c0.o.x} X in ${c0.o.n} (${pct(c0.o.x, c0.o.n)}%)` : `game 2s here ${r1(avgS(c0.g2))} (${c0.g2.length} g)`);
    // 3) Game 3: best game 3 average here.
    pick('Game 3', pool.map(n => { const g3 = (own[n] || []).filter(g => g.gn === 3); return g3.length >= 4 ? { n, sc: shrink(g3, gAvg(3)) - gAvg(3), g3 } : null; }).filter(Boolean),
      (c0) => `${r1(avgS(c0.g3))} over ${c0.g3.length} game 3s here (your game 3 average here ${r1(gAvg(3))})`);
    // 4) Alternative: best on this pair, else best here.
    pick('Alternative (game 3 backup, or if nothing else fits)', pool.map(n => { const gs = own[n] || [], pr = lanes ? gs.filter(g => g.lanes === lanes) : []; if (gs.length < 4 && pr.length < 3) return null; const o2 = gd[n]; return { n, sc: (pr.length >= 2 ? shrink(pr, hAvg) - hAvg : 0) + shrink(gs, hAvg) - hAvg + (o2 && o2.n >= 6 ? ((o2.x + 4 * xr) / (o2.n + 4) - xr) * 60 : 0), gs, pr, o2 }; }).filter(Boolean),
      (c0) => [c0.o2 && c0.o2.n >= 6 ? `Game Day here ${c0.o2.x} X in ${c0.o2.n}` : '', c0.pr.length >= 2 ? `${r1(avgS(c0.pr))} on ${lanes} (${c0.pr.length} g)` : '', c0.gs.length ? `${r1(avgS(c0.gs))} here (${c0.gs.length} g)` : ''].filter(Boolean).join(' · ') + (c0.sc < 3 ? ' <span class="dim">· thin evidence: nothing else here stands out</span>' : ''));
    // 5) The sixth job follows the house: where your reads run long / light (1.5× the early reads, 10+), a stronger ball for when it holds;
    //    otherwise a calm ball for a dry midlane.
    let rE = 0, rL = 0; S.forEach(x => (x.shots || []).forEach(q => { if (!q || q.type === 'gameStart' || q.isFill || Number(q.shotNo) >= 2) return; const ob = (q.obs || []).join(' '), pk = String(q.pocket || '');
      if (/Too early|Midlane wall/.test(ob) || /high|Brooklyn/i.test(pk)) rE++; else if (/Too long|Skid/i.test(ob) || /light/i.test(pk)) rL++; }));
    const longHouse = rL >= 10 && rL >= rE * 1.5;
    if (longHouse) { const st = picked[0] && info[picked[0].n] && info[picked[0].n].mv, h0 = st ? st.hook : 0.4;
      pick('Stronger (if it holds / goes long)', pool.filter(n => info[n].mv && info[n].mv.hook > h0).map(n => { const o = gd[n], gs = own[n] || []; if (!(o && o.n >= 6) && gs.length < 3) return null;
        return { n, sc: (o && o.n >= 6 ? (o.x + 4 * xr) / (o.n + 4) * 300 : 0) + (gs.length >= 3 ? shrink(gs, hAvg) - hAvg : 0), o, gs }; }).filter(Boolean),
        (c0) => [`your reads here run long / light (${rL} vs ${rE} early)`, c0.o && c0.o.n >= 6 ? `Game Day here ${c0.o.x} X in ${c0.o.n}` : '', c0.gs.length >= 3 ? `${r1(avgS(c0.gs))} here (${c0.gs.length} g)` : ''].filter(Boolean).join(' · ')); }
    else
    // 5) Calm: for a dry midlane ("hit a wall"): polished first, then low flare and length. Polished keeps energy for the pins;
    //    a dull weak ball can roll out. A ball that has scored badly here (3+ games, 5+ under your average) is skipped.
    { const C = B.calmBalls ? B.calmBalls(pool) : [];
      pick('Calm ball (midlane wall / dry spot)', C.map(o => { const gs = own[o.n] || [], g0 = gd[o.n]; if (gs.length >= 3 && avgS(gs) < hAvg - 5) return null; if (g0 && g0.n >= 8 && g0.x / g0.n < xr - 0.08) return null; return { n: o.n, sc: o.score * 40 + (gs.length >= 3 ? (shrink(gs, hAvg) - hAvg) * fac(o.n) : 0), gs, tag: o.tag, own: true }; }).filter(Boolean),
        (c0) => `${c0.tag || 'calmest ball you own'}: gets through dry boards without reacting${c0.gs.length >= 3 ? ` · ${r1(avgS(c0.gs))} here (${c0.gs.length} g)` : ''}`); }
    // Fill any empty job with the best remaining ball here.
    while (picked.length < 5) { const c0 = pick('Extra (best remaining here)', pool.map(n => { const gs = own[n] || []; return gs.length >= 3 ? { n, sc: shrink(gs, hAvg) - hAvg, gs } : null; }).filter(Boolean), (c1) => `${r1(avgS(c1.gs))} here (${c1.gs.length} g)`); if (!c0) break; }
    const sp = names.find(n => info[n].spare); if (sp) picked.push({ n: sp, job: 'Spares', why: '' });
    // Game 3 note: when game 3 is your lowest game here on recent Game Day nights.
    let g3note = '', g3recent = null; try { const rec = S.slice(-5).map(x => (x.scores || []).map(Number)).filter(a => a.length >= 3); if (rec.length >= 3) { const m = (i) => rec.reduce((a, s0) => a + s0[i], 0) / rec.length; if (m(2) < Math.min(m(0), m(1)) - 8) { g3recent = { n: rec.length, avg: Math.round(m(2)) }; g3note = `Game 3 has slipped here lately: your last ${rec.length} game 3s were ${rec.map(a => a[2]).join(', ')} (about ${Math.round(m(2))}), even if your season game 3s look better. Decide your game 3 ball before you bowl.`; } } } catch (_e) {}
    return { picked, leave: leave.slice(0, 5), g3note, g3recent, hAvg: r1(hAvg), reads: { early: rE, long: rL, longHouse } };
  }
  function build(opts) {
    opts = opts || {};
    const b = bowler(), lefty = isLefty(b);
    const hist = H() && H().has() ? H() : null;
    const house = hist ? (hist.matchHouse(opts.house) || '') : '';
    const houseLabel = house || String(opts.house || '').trim();
    const lanes = pairKey(opts.lanes);
    const event = opts.event === 'tournament' ? 'tournament' : 'league';
    // How the inside plays on this league (the bowler's own read): 'opens' | 'holds' | ''.
    let wear = opts.wear || '';
    try { if (!wear && opts.league && BT().leagueByName) { const lgO = BT().leagueByName(opts.league, opts.house); wear = (lgO && lgO.wear) || ''; } } catch (_e) {}
    try { if (!wear && BT().houseRead) wear = BT().houseRead(opts.house, '') || ''; } catch (_e) {}
    const today = opts.date || BT().localDate();
    let JB; // 🎒 the bag card's job bag (computed once, below): its Start ball is the plan's start ball everywhere
    const getJB = () => { if (JB === undefined) { JB = null; try { if (G.length >= MIN_HOUSE) JB = jobBag({ hist, G, lanes, house, today }); } catch (e) { console.error(e); } } return JB; };
    const sess = sessionsAt(houseLabel);
    const out = { title: `Game Plan: ${houseLabel || 'pick a house'}`, sub: [], sections: [], house: houseLabel, lefty };
    const sec = (icon, h, items, lead) => { if ((items && items.length) || lead) out.sections.push({ icon, h, lead: lead || '', items: items || [] }); };

    let G = house ? hist.filter({ house }) : [];
    // 🛣️ PinPal games often have no lane pair; a Game Day night at this house on the same date does. Borrow it, so a night
    // like Nov 18 on 63-64 counts in this pair's numbers (copies only; your PinPal history isn't changed).
    try { const byDay = {}; sess.forEach(s0 => { if (!s0 || !s0.lanes) return; const ts = (s0.shots || []).map(z => z && z.at).filter(Boolean); const d = BT().localDate(ts.length ? Math.min(...ts) : s0.savedAt); if (!d) return; const st = {}; (s0.shots || []).filter(z => z && z.type !== 'gameStart' && z.lane).sort((a, b) => (a.at || 0) - (b.at || 0)).forEach(z => { const n = Number(z.gameNo) || 1; if (!st[n]) st[n] = String(z.lane); }); byDay[d] = { pair: pairKey(s0.lanes), st }; });
      if (Object.keys(byDay).length) G = G.map(g => (!g.lanes && byDay[g.d]) ? Object.assign({}, g, { lanes: byDay[g.d].pair, start: g.start || byDay[g.d].st[Number(g.gn) || 1] || '', lanesFrom: 'gameday' }) : g); } catch (_e) {}
    // 🏁 Sport pattern picked (ratio 3:1 or less, USBC's line): house-shot records don't transfer.
    // Use PinPal games on this pattern (any house), else games on any named tournament pattern; else warn.
    const patPick = (opts.patternName && patterns().find(p => p.name === opts.patternName)) || null;
    const rmP = String((patPick && patPick.ratio) || '').match(/(\d+(?:\.\d+)?)\s*(?::|to|-|\/)\s*(\d+(?:\.\d+)?)/i);
    const ratioP = rmP ? Number(rmP[1]) / (Number(rmP[2]) || 1) : null;
    const sport = ratioP != null && ratioP <= 3;
    out.sport = sport;
    if (sport && hist) {
      const pk = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      const want = pk(patPick.name);
      const allG = hist.filter({});
      const onPat = allG.filter(g => g.p && want && (pk(g.p).includes(want) || want.includes(pk(g.p))) && !/house/i.test(g.p));
      const onSport = allG.filter(g => g.p && !/house/i.test(g.p));
      const pool = onPat.length >= MIN_HOUSE ? onPat : onSport.length >= MIN_HOUSE ? onSport : null;
      if (pool) { G = pool; out.sportFrom = pool === onPat ? `your ${pool.length} PinPal games on ${patPick.name}` : `your ${pool.length} PinPal games on tournament patterns (${[...new Set(pool.map(g => g.p))].slice(0, 3).join(', ')})`; }
      out.sub.push(`Sport pattern ${Math.round(ratioP * 10) / 10}:1`);
    }
    out.games = G.length;
    // Game Day nights here that are newer than your PinPal history: their scores count in the average, the game-by-game
    // split and "last time here", so the plan isn't stale between PinPal imports. Strikes, spares and ball records stay PinPal-only.
    const gdX = [], histThru = G.reduce((m, g) => (g.d > m ? g.d : m), '');
    if (house && !sport) {
      sessionsAt(houseLabel).forEach(s0 => {
        const sc = (Array.isArray(s0.scores) ? s0.scores : []).map(Number).filter(v => v > 0 && v <= 300); if (!sc.length) return;
        const ts = (s0.shots || []).map(z => z && z.at).filter(Boolean), d = BT().localDate(ts.length ? Math.min(...ts) : s0.savedAt);
        if (!d || (histThru && d <= histThru) || gdX.some(g => g.d === d)) return;
        sc.forEach((v, i) => gdX.push({ d, s: v, gn: i + 1, lanes: s0.lanes ? pairKey(s0.lanes) : '', gd: true }));
      });
    }
    const avgOf = (arr) => arr.length ? r1(arr.reduce((t, g) => t + g.s, 0) / arr.length) : null;
    out.dataThru = { pinpal: histThru, gameDay: [...new Set(gdX.map(g => g.d))].sort() };
    if (lanes) out.sub.push(`Lanes ${lanes}`);
    // A league named for another weekday ("Monday Night Mens" on a Friday) isn't tonight's: flag it instead of printing it as fact.
    let planDate = today;
    if (opts.league) { const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'], dn = DAYS[new Date(today + 'T12:00:00').getDay()], named = DAYS.find(dd => new RegExp('\\b' + dd.slice(0, 3), 'i').test(opts.league));
      // Planning ahead (Wednesday night for Thursday's league): date the plan for the league's next day instead of warning.
      if (named && named !== dn) { const gap = (DAYS.indexOf(named) - DAYS.indexOf(dn) + 7) % 7; const t = new Date(today + 'T12:00:00'); t.setDate(t.getDate() + gap); planDate = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`; out.sub.push(opts.league); }
      else out.sub.push(opts.league); }
    out.sub.push(event === 'tournament' ? 'Tournament' : 'League night');
    out.sub.push(planDate !== today ? `${fmtDate(planDate)} (planned ${fmtDate(today)})` : fmtDate(today));

    if (!houseLabel) { out.empty = 'Pick where you\'re bowling.'; return out; }
    if (G.length < MIN_HOUSE && !sess.length) {
      out.empty = hist ? `${G.length ? `Only ${G.length}` : 'No'} PinPal game${G.length === 1 ? '' : 's'} at ${esc(houseLabel)} so far, so there's no house history to plan from yet. Use the general starting plan below and log tonight in Game Day.` : 'Import your PinPal history (Scores → History) or log nights in Game Day, and Coach can plan from them.';
    }

    const all = hist ? hist.filter({}) : [];
    const S = G.length ? hist.summary(G) : null;
    const life = all.length ? hist.summary(all) : null;

    if (sport) {
      const items = [];
      items.push(out.sportFrom ? `Records below come from ${esc(out.sportFrom)}, not the house shot here.` : `No PinPal games on sport patterns to plan from, so the records below are from the <b>house shot</b> here: they show which balls you like at this house, not how they play on a sport shot.`);
      items.push('Little room to miss: start with your <b>smoothest, most controllable</b> ball, ' + (opts.r31 === false ? 'stay on your mark' : 'play close to the exit point (rule of 31)') + ', and make <b>smaller moves</b> (1-and-1 or 2-and-1, not big jumps).');
      items.push('A miss outside won\'t come back and a miss inside won\'t hook: hitting your mark matters more than the ball.');
      sec('🏁', `Sport pattern (${Math.round(ratioP * 10) / 10}:1)`, items);
    }
    // ---- Where you stand
    if (G.length >= MIN_HOUSE) {
      const items = [];
      // This house only: other houses don't help tonight.
      const gdN = gdX.length, gdNights = out.dataThru.gameDay;
      items.push(`${out.sportFrom ? 'On sport patterns' : esc(house)}: <b>${gdN ? avgOf(G.concat(gdX)) : S.avg}</b> average over ${S.n + gdN} games${gdN ? ` (incl. ${gdN} from Game Day)` : ''}, ${S.strike}% strikes, ${S.spare}% spares.`);
      if (gdN) items.push(`<span class="dim">PinPal history here runs through ${fmtDate(histThru)}. ${gdNights.map(fmtDate).join(', ')} ${gdNights.length > 1 ? 'are' : 'is'} from Game Day: counted in the averages and game-by-game, but not yet in strikes, spares or ball records. Import your latest PinPal backup to include ${gdNights.length > 1 ? 'them' : 'it'} fully.</span>`);
      // This season = the latest league here (6+ games), else the last 12 months.
      const latest = G.slice().sort((a, b) => (a.d < b.d ? 1 : -1))[0];
      const lgKey = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      const wantLg = opts.league ? [...new Set(G.map(g => g.lg))].filter(l => l && (lgKey(l).includes(lgKey(opts.league).slice(0, 8)) || lgKey(opts.league).includes(lgKey(l).slice(0, 8)))).sort((a, b2) => { const la = G.filter(g => g.lg === a).map(g => g.d).sort().pop(), lb = G.filter(g => g.lg === b2).map(g => g.d).sort().pop(); return la < lb ? 1 : -1; })[0] : '';
      const seasonLg = wantLg || (latest && latest.lg) || '';
      let season = seasonLg ? G.filter(g => g.lg === seasonLg) : [];
      let seasonLabel = seasonLg ? `This season (${esc(seasonLg)})` : '';
      if (season.length < 6) { const cut = new Date(Date.parse(today) - 365 * 864e5).toISOString().slice(0, 10); season = G.filter(g => g.d >= cut); seasonLabel = 'The last 12 months'; }
      if (season.length >= 6 && season.length < G.length) {
        const s2 = hist.summary(season), sAvg = gdX.length ? avgOf(season.concat(gdX)) : s2.avg, d = r1(sAvg - (gdX.length ? avgOf(G.concat(gdX)) : S.avg));
        items.push(`${seasonLabel}: <b>${sAvg}</b> over ${s2.n + gdX.length} games, ${s2.strike}% strikes${Math.abs(d) >= 4 ? ` (${d > 0 ? '+' : ''}${d} vs your ${out.sportFrom ? 'sport-pattern' : esc(house)} average)` : ''}.`);
        out.season = { games: season, label: seasonLabel, sum: s2, gd: gdX };
      }
      const gdLast = gdX.length ? gdX.reduce((m, g) => (g.d > m ? g.d : m), '') : '';
      if (gdLast && (!latest || gdLast > latest.d)) { const last = gdX.filter(g => g.d === gdLast); items.push(`Last time here (${fmtDate(gdLast)}${last[0].lanes ? `, lanes ${last[0].lanes}` : ''}, Game Day): ${last.map(g => g.s).join(', ')}.`); }
      else { const lastDate = latest && latest.d; if (lastDate) { const last = G.filter(g => g.d === lastDate).sort((a, b) => a.gn - b.gn); items.push(`Last time here (${fmtDate(lastDate)}${last[0].lanes ? `, lanes ${last[0].lanes}` : ''}): ${last.map(g => g.s).join(', ')}.`); } }
      const GGm = out.season && out.season.games && out.season.games.length >= 9 ? out.season.games : G, gmWho = GGm === G ? '' : 'This season: ';
      const gm = hist.groupBy(GGm, 'gn', 3).filter(r => /Game [123]$/.test(r.key)).sort((a, b) => a.key.localeCompare(b.key));
      // Game Day games newer than PinPal count in the by-game averages (scores only).
      if (gdX.length) gm.forEach(r => { const n = Number(r.key.slice(5)), xs = gdX.filter(g => g.gn === n); if (xs.length) { const tot = r.avg * r.n + xs.reduce((t, g) => t + g.s, 0); r.n += xs.length; r.avg = r1(tot / r.n); } });
      if (gm.length >= 2) {
        const spread = Math.max(...gm.map(r => r.avg)) - Math.min(...gm.map(r => r.avg));
        const d31 = r1(gm[gm.length - 1].avg - gm[0].avg);
        if (spread < 4) items.push(`${gmWho}Games 1–3 all about ${Math.round(gm.reduce((t, r) => t + r.avg, 0) / gm.length)}: <b>get the right ball and line from frame 1.</b>`);
        else if (gm.length >= 3 && gm[1].avg <= gm[0].avg - 5 && gm[1].avg < gm[2].avg) items.push(`${gmWho}Game 2 is your low game here, <b>${r1(gm[0].avg - gm[1].avg)} pins below game 1</b> (${gm.map(r => `G${r.key.slice(5)} ${r.avg}`).join(', ')}). A theory to test: the lanes change early here (or traffic changes them). Decide your game 2 change before you bowl. One change, then 2 good shots. Try a ball change before moving deeper.`);
        else if (d31 <= -5) items.push(`${gmWho}Game 3 is <b>${Math.abs(d31)} pins below game 1</b> (${gm.map(r => `G${r.key.slice(5)} ${r.avg}`).join(', ')}): decide your game 3 change before you bowl. One change, then 2 good shots. Try a ball change before moving deeper.`);
        else if (d31 >= 5) { const jb = getJB(); items.push(`${gmWho}You finish stronger (${gm.map(r => `G${r.key.slice(5)} ${r.avg}`).join(', ')}): find the line faster in practice.${jb && jb.g3recent ? ` <b>But lately here game 3 has slipped</b> (last ${jb.g3recent.n}: about ${jb.g3recent.avg}): decide your game 3 ball before you bowl.` : ''}`); }
        else items.push(`${gmWho}By game: ${gm.map(r => `G${r.key.slice(5)} ${r.avg}`).join(', ')}.`);
        out.flat = spread < 4; out.drop = d31 <= -5; out.lowG = gm.length >= 3 && gm[1].avg <= gm[0].avg - 5 && gm[1].avg < gm[2].avg ? 2 : d31 <= -5 ? 3 : 0;
      }
      sec('📊', 'Where you stand', items);
    }
    // 🏠 House profile: what kind of friction this house has, from your own games.
    try { if (root.BTHouseProfile && opts.house) { const P = root.BTHouseProfile.forHouse(opts.house);
      // One read for the whole plan: the house profile uses the same Game Day early / long counts as the traction section below.
      const sh0 = sess.flatMap(s => s.shots || []).filter(s => s && s.type !== 'gameStart'), rE = sh0.filter(s => (Array.isArray(s.obs) && s.obs.includes('Too early')) || /high|Missed left/i.test(s.pocket || '')).length, rL = sh0.filter(s => (Array.isArray(s.obs) && s.obs.includes('Too long')) || /light|Missed right/i.test(s.pocket || '')).length;
      sec('🏠', 'House profile', [root.BTHouseProfile.html(P && rE + rL >= 8 ? Object.assign({}, P, { early: rE, long: rL }) : P, { title: false, house: opts.house })]); } } catch (e) { console.error(e); }

    // ---- What the lanes are telling you (leave signatures here vs everywhere)
    let lean = 0; // +1 arriving weak (needs more), -1 arriving strong (needs less)
    if (G.length >= 30 && all.length > G.length) {
      const LIGHT = lefty ? LIGHT_R.map(mirrorLeave) : LIGHT_R, HIGH = lefty ? HIGH_R.map(mirrorLeave) : HIGH_R;
      const lvH = hist.leaves(G, 400), lvA = hist.leaves(all, 600);
      const rate = (lv, keys, n) => keys.reduce((a, k) => a + ((lv.find(x => x.leave === k) || {}).n || 0), 0) / n;
      const lh = rate(lvH, LIGHT, G.length), la = rate(lvA, LIGHT, all.length), hh = rate(lvH, HIGH, G.length), ha = rate(lvA, HIGH, all.length);
      const items = [];
      // The single most over-represented signature leave (5+ times here).
      const sig = [...LIGHT.map(k => [k, 'light']), ...HIGH.map(k => [k, 'high'])].map(([k, t]) => { const h = lvH.find(x => x.leave === k), a = lvA.find(x => x.leave === k); return h && a && h.n >= 8 && h.n / G.length >= 0.08 ? { k, t, h: h.n / G.length, a: a.n / all.length, pct: h.pct } : null; }).filter(Boolean).sort((x, y) => (y.h / y.a) - (x.h / x.a))[0];
      const washout = lefty ? mirrorLeave('1-2-4-10') : '1-2-4-10';
      const nm = (k) => k === washout ? `${k} washout` : k === '10' || k === '7' ? `${k} pin` : k;
      // Game Day reads here say WHICH kind of weak it is: "Too early" / high = read early and burned up;
      // "Too long" / light = never hooked. PinPal leaves alone can't tell the two apart.
      const shots = sess.flatMap(s => s.shots || []).filter(s => s && s.type !== 'gameStart');
      const early = shots.filter(s => (Array.isArray(s.obs) && s.obs.includes('Too early')) || /high|Missed left/i.test(s.pocket || '')).length;
      const long = shots.filter(s => (Array.isArray(s.obs) && s.obs.includes('Too long')) || /light|Missed right/i.test(s.pocket || '')).length;
      const gdSays = early + long >= 8 ? (early >= long * 1.3 ? 'early' : long >= early * 1.3 ? 'long' : 'mixed') : '';
      // This season vs the house's own history: weak AND high both up = reads early, then rolls out.
      let seasonBoth = false;
      if (out.season && out.season.games.length >= 9) {
        const SG = out.season.games, prior = G.filter(g => !SG.includes(g));
        if (prior.length >= 30) {
          const lvS = hist.leaves(SG, 400), lvP = hist.leaves(prior, 400);
          const sl = rate(lvS, LIGHT, SG.length), pl = rate(lvP, LIGHT, prior.length), sh = rate(lvS, HIGH, SG.length), ph = rate(lvP, HIGH, prior.length);
          if (sl > pl * 1.15 && sh > ph * 1.15) { seasonBoth = true; items.push(`${out.season.label.replace(/ \(.*\)$/, '')}: weak-hit leaves <b>up</b> (${r1(sl)}/game vs ${r1(pl)}) and high-hit leaves <b>up</b> (${r1(sh)} vs ${r1(ph)})${gdSays === 'long' ? '.' : ': the ball reading early and losing energy, or release / speed variation.'}`); }
        }
      }
      const lightUp = lh > la * 1.12 && lh - la > 0.08, highUp = hh > ha * 1.12 && hh - ha > 0.06;
      out.gdSays = gdSays; out.gdReads = { early, long };
      // What you saw beats leave counts: when your Game Day reads clearly say long / light, the plan follows them.
      if (gdSays === 'long' && (lightUp || seasonBoth)) {
        lean = 1;
        items.push(`Weak-hit leaves are up, and your Game Day reads say <b>long / light</b> (${long} vs ${early} early / high): here the ball has been holding and not hooking enough (carrydown fits), not burning up early. Leaves alone can't tell those apart; your reads can.`);
      } else if (seasonBoth || (lightUp && highUp) || (lightUp && gdSays === 'early') || (highUp && !lightUp)) {
        lean = -1;
        if (!seasonBoth) items.push(lightUp && highUp ? `Weak-hit (${r1(lh)}/game vs ${r1(la)} elsewhere) and high-hit leaves (${r1(hh)} vs ${r1(ha)}) both run high here: fits a ball reading early.` : lightUp ? `Weak-hit leaves run high here (${r1(lh)} a game vs ${r1(la)}), and your Game Day reads say <b>early</b>: likely reading early and arriving flat.` : `Your leaves here lean to <b>high hits</b> (${r1(hh)} a game vs ${r1(ha)} everywhere), which fits the ball reading early.`);
      } else if (lightUp && gdSays === 'long') {
        lean = 1;
        items.push(`Weak-hit leaves run high here (${r1(lh)} a game vs ${r1(la)}), and your Game Day reads say <b>long / light</b>: the ball isn't getting enough hook.`);
      } else if (lightUp) {
        items.push(`Weak-hit leaves run high here (${r1(lh)}/game vs ${r1(la)}): never hooked, or read early and burned up. Tap Early / Long in Game Day to tell which.`);
      } else items.push('Leaves here match your leaves everywhere: no high or weak signature.');
      if (sig && sig.h / sig.a >= 1.4) items.push(`The ${nm(sig.k)} shows up <b>${r1(sig.h / sig.a)}×</b> as often here as anywhere else (${sig.h.toFixed(2)} a game vs ${sig.a.toFixed(2)}).`);
      if (early + long >= 8) items.push(`Game Day reads here: ${early} early / high, ${long} long / light.`);
      // ⚖️ Your reads split about evenly: that's over/under (a friction boundary), not one direction. Don't pick earlier or later ahead of time.
      if (early + long >= 8 && Math.abs(early - long) <= Math.max(2, (early + long) * 0.25)) {
        lean = 0;
        items.push(`⚖️ <b>Mixed signals</b>: your Game Day reads split ${early} early / high vs ${long} long / light${highUp || lightUp ? `, while leaves lean ${highUp && !lightUp ? 'high' : lightUp && !highUp ? 'light' : 'both ways'}` : ''}, and the house profile may point another way. Read together, that fits <b>over / under</b> (a friction boundary) more than one direction. Treat each as a theory: in practice, note where your misses go and what the ball did (Your Eye). If a small line change swings the reaction a lot, play one side of the boundary or use your smoothest ball.`);
      }
      if (lean === -1) items.push('<b>Test in practice:</b> a ball that reads later and/or smoother at the back.' + (wear === 'holds' ? ` The ${lefty ? 'right' : 'left'} stays oily here: moving in is safe.` : wear === 'opens' ? ` The ${lefty ? 'right' : 'left'} opens up here: weigh a ball change, not just a move.` : ''));
      if (lean === 1) items.push(`<b>If it holds / goes long</b> (most nights here): start with more ball, or move ${lefty ? 'left' : 'right'} to find friction. <b>If it reads early and dies</b> instead: use the slow-burn steps below.`);
      sec('🛣️', 'What the lanes are telling you', items);
    }
    out.lean = lean;

    // ---- Ball
    const arsenal = arsenalNames();
    const bag = opts.setName ? setBalls(opts.setName) : [];
    if (G.length >= MIN_HOUSE) {
      const map = hist.ballMap(arsenal);
      const owned = (pp) => { const a = map[pp]; return a && !BT().isRetired(a) ? a : ''; };
      // Rank: all-time average here, pulled toward the house average for small samples, blended 50/50 with the
      // last 12 months when the ball has 3+ recent games here (so a ball that's fallen off doesn't lead).
      const K = 6, shrunk = (avg, n) => (avg * n + S.avg * K) / (n + K);
      const yrCut = new Date(Date.parse(today) - 365 * 864e5).toISOString().slice(0, 10);
      const lately = (r) => { const gs = G.filter(g => g.d >= yrCut && hist.mainBall(g) === r.key); return gs.length >= 3 && gs.length < r.n ? hist.summary(gs) : null; };
      // Recency: games in the last 12 months count fully, 1–2 years ago 0.6, older 0.35 (so a ball you haven't thrown
      // here in years doesn't lead on old games, and a recent night is evidence, not a penalty).
      const score = (r) => { let w = 0, t = 0; G.forEach(g => { if (hist.mainBall(g) !== r.key) return; const a = ageW(g.d, today); w += a; t += a * g.s; }); return w ? (t + S.avg * K) / (w + K) : S.avg; };
      const byBall = hist.groupBy(G, 'ball', MIN_BALL).sort((a, b) => score(b) - score(a));
      const items = [];
      let pool = byBall.map(r => ({ ...r, ar: owned(r.key) })).filter(r => r.ar || !arsenal.length);
      if (bag.length) { const inBag = pool.filter(r => bag.includes(r.ar)); if (inBag.length) pool = inBag; else items.push(`None of tonight's bag (${bag.map(esc).join(', ')}) has ${MIN_BALL}+ games here, so these come from your whole arsenal.`); }
      const recentCut = out.season ? out.season.games : [];
      const usedRecently = new Set(recentCut.map(g => hist.mainBall(g)));
      if (pool.length) {
        // Fresh lanes: the start ball is the one with the best game 1 record here (4+ game 1s), not just the best overall.
        const g1All = G.filter(g => g.gn === 1), base1 = g1All.length ? hist.summary(g1All).avg : null;
        // 8+ game 1s, and thrown here this season or in the last 12 months: a few old game 1s don't pick tonight's opener.
        const g1Of = (r) => { const gs = g1All.filter(g => hist.mainBall(g) === r.key); return gs.length >= 8 && base1 != null && (usedRecently.has(r.key) || lately(r)) ? { s: hist.summary(gs), n: gs.length } : null; };
        const fresh = pool.map(r => ({ r, g1: g1Of(r) })).filter(x => x.g1 && x.g1.s.avg > base1).sort((a, z) => ((z.g1.s.avg - base1) * z.g1.n / (z.g1.n + 8) + (score(z.r) - S.avg) * 0.1) - ((a.g1.s.avg - base1) * a.g1.n / (a.g1.n + 8) + (score(a.r) - S.avg) * 0.1))[0];
        if (fresh && fresh.r !== pool[0]) { pool = [fresh.r, ...pool.filter(r => r !== fresh.r)]; }
        // On the pair you're bowling: a ball with 6+ games there, clearly above your average on that pair, leads.
        const pG = lanes ? G.filter(g => g.lanes === lanes) : [], pBase = pG.length >= 12 ? hist.summary(pG).avg : null;
        const onPair = pBase == null ? null : pool.map(r => { const gs = pG.filter(g => hist.mainBall(g) === r.key); return gs.length >= 6 ? { r, s: hist.summary(gs), n: gs.length } : null; }).filter(x => x && x.s.avg >= pBase + 5)
          .sort((a, z) => (z.s.avg - pBase) * z.n / (z.n + 6) - (a.s.avg - pBase) * a.n / (a.n + 6))[0];
        if (onPair && onPair.r !== pool[0]) { pool = [onPair.r, ...pool.filter(r => r !== onPair.r)]; }
        // Your recent Game Day opener here (2+ nights) is tonight's start ball; the history pick becomes a practice test.
        const roOK = (ro0) => ro0 && ro0.ball && (ro0.shots >= 8 || ro0.nights >= 2);
        let ro = opts.recentOpener;
        { const jb = getJB(), st = jb && jb.picked.find(p => p.job === 'Start'); if (st && (!bag.length || bag.includes(st.n))) ro = { ball: st.n, nights: 9, shots: 99, x: null, fromBag: true, why: String(st.why || '').replace(/<[^>]+>/g, '').split(' · ')[0] }; }
        const roR = roOK(ro) ? pool.find(r => (r.ar || r.key) === ro.ball) : null;
        let histPick = null;
        if (roOK(ro) && (pool[0].ar || pool[0].key) !== ro.ball && (roR || arsenal.includes(ro.ball)) && !BT().isRetired(ro.ball)) {
          histPick = pool[0];
          pool = roR ? [roR, ...pool.filter(r => r !== roR)] : [{ key: ro.ball, ar: ro.ball, avg: '–', n: 0, strike: '–', __recent: true }, ...pool];
        }
        const first = pool[0], fl = first.__recent ? null : lately(first), f1 = fresh && fresh.r === first ? fresh.g1 : null, fp = onPair && onPair.r === first ? onPair : null;
        out.firstBall = first.ar || first.key;
        if (histPick) { items.push(ro.fromBag ? `<b>First ball: ${esc(first.ar || first.key)}</b>: the bag card's Start${ro.why ? `: ${esc(ro.why)}` : ''}${first.__recent ? '' : `; ${first.avg} over ${first.n} games here`}.` : `<b>First ball: ${esc(first.ar || first.key)}</b>: your best game 1 ball on Game Day here${ro.x != null ? ` (${ro.x} strikes on ${ro.shots} game 1 shots)` : ''}${first.__recent ? '' : `; ${first.avg} over ${first.n} games here`}.`);
          if (histPick !== pool[1]) items.push(`<span class="dim">History pick to test in practice: ${esc(histPick.ar || histPick.key)} (${histPick.avg} over ${histPick.n} games here${recentCut.length && !usedRecently.has(histPick.key) ? ', not thrown this season' : ''}).</span>`); }
        else
        if (fp) items.push(`<b>First ball: ${esc(first.ar || first.key)}</b>: best on lanes ${esc(lanes)}, <b>${fp.s.avg}</b> over ${fp.n} (pair avg ${pBase}); ${first.avg} at the house over ${first.n}${fl ? `; ${fl.avg} in its ${fl.n} games here in the last 12 months` : ''}.`);
        else if (f1) items.push(`<b>First ball: ${esc(first.ar || first.key)}</b>: best game 1s here, <b>${f1.s.avg}</b> over ${f1.n} (your G1 avg ${base1}); ${first.avg} overall, ${first.strike}% strikes${fl ? `; ${fl.avg} in its ${fl.n} games here in the last 12 months` : ''}${recentCut.length && !usedRecently.has(first.key) ? `. <b>Not thrown ${out.season.label.toLowerCase().startsWith('this season') ? 'this season' : 'in 12 months'}.</b>` : '.'}`);
        else items.push(`<b>First ball: ${esc(first.ar || first.key)}</b>: ${first.avg} over ${first.n} games here, ${first.strike}% strikes${fl ? `; ${fl.avg} in its ${fl.n} games here in the last 12 months` : ''}${recentCut.length && !usedRecently.has(first.key) ? `. <b>Not thrown ${out.season.label.toLowerCase().startsWith('this season') ? 'this season' : 'in 12 months'}.</b>` : '.'}`);
        const second = pool[1];
        out._ballPool = pool.map(r => ({ name: r.ar || r.key, avg: r.avg, n: r.n }));
        if (second) {
          const rs = lately(second);
          items.push(`<b data-backup>Backup: ${esc(second.ar || second.key)}</b> (${second.avg} over ${second.n} games${rs ? `; ${rs.avg} in its ${rs.n} games here in the last 12 months` : ''}).`);
        }
        const picked = new Set([first.ar || first.key, second && (second.ar || second.key)].filter(Boolean));
        const avoid = hist.groupBy(G, 'ball', 4).filter(r => r.avg <= S.avg - 12 && owned(r.key) && !picked.has(owned(r.key)) && (!bag.length || bag.includes(owned(r.key)))).sort((a, b) => a.avg - b.avg).slice(0, 2);
        if (avoid.length) { const jb = getJB(), jobOf = (n) => { const q = jb && jb.picked.find(p => p.n === n); return q ? q.job.split(' (')[0] : ''; };
          items.push(`Avoid opening with ${avoid.map(r => `${esc(owned(r.key))} (${r.avg} over ${r.n})`).join(' or ')}: ${avoid.length > 1 ? 'both have' : 'it has'} struggled as an opener here.${avoid.filter(r => jobOf(owned(r.key))).map(r => ` ${esc(owned(r.key))} still has its bag card job (${esc(jobOf(owned(r.key)))}): just not first.`).join('')}`); }
      } else if (byBall.length) items.push(`Your best balls here (${byBall.slice(0, 3).map(r => `${esc(r.key)} ${r.avg}`).join(', ')}) aren't matched to balls in your arsenal yet. Match them under Scores → History → Ball names.`);
      if (bag.length && pool.length) {
        const rows = bag.map(n => { const pps = Object.keys(map).filter(p => map[p] === n); const gs = G.filter(g => pps.includes(hist.mainBall(g))); return { n, s: gs.length ? hist.summary(gs) : null }; });
        const none = rows.filter(x => !x.s).map(x => x.n);
        if (none.length) items.push(`<span class="dim">No games here for ${none.map(esc).join(', ')} (match names under Scores → History).</span>`);
      }
      sec('🎳', 'Ball', items);
    } else if (bag.length) sec('🎳', 'Ball', [`Tonight's bag: ${bag.map(esc).join(', ')}. No history here yet to rank them; start with the ball that matches the pattern length and adjust from your first reads.`]);

    // ---- Recommended bag (count balls) for this house / pair
    if (opts.count && G.length >= MIN_HOUSE && hist) {
      try {
        // Balls you've actually been throwing here (Game Day: 10+ shots over your last 4 nights, on 2+ nights) stay in the bag.
        let keepBalls = [], keepAway = false;
        try { const k = (x) => String(x || '').toLowerCase().replace(/\s+lanes?$/, '').trim(); const ALL = (BT().lsGet(BT().KEYS.GAME_SESSIONS, []) || []).filter(s => s && Array.isArray(s.shots)).sort((a, z) => (z.savedAt || 0) - (a.savedAt || 0));
          let GS = ALL.filter(s => k(s.house) && (k(s.house) === k(opts.house) || k(s.house).startsWith(k(opts.house)) || k(opts.house).startsWith(k(s.house)))).slice(0, 4);
          // Thin or old Game Day history here (fewer than 2 nights, or last one 60+ days ago): your workhorses from any house ride along.
          if (GS.length < 2 || (Date.now() - (GS[0].savedAt || 0)) > 60 * 864e5) { GS = ALL.slice(0, 4); keepAway = true; }
          const per = {}; GS.forEach(s => { const seen = new Set(); (s.shots || []).forEach(z => { if (!z || z.type === 'gameStart' || !z.ball) return; const o = per[z.ball] = per[z.ball] || { n: 0, nights: 0 }; o.n++; if (!seen.has(z.ball)) { seen.add(z.ball); o.nights++; } }); });
          keepBalls = Object.entries(per).filter(([n, o]) => o.n >= 10 && o.nights >= 2 && !BT().isRetired(n)).map(([n]) => n); } catch (_e) {}
        // Game Day record here per ball (so a ball you've thrown here isn't called "untested"), and the ball your switch record says to go to from the start ball.
        let gdHere = {}, switchBall = null;
        try { const k = (x) => String(x || '').toLowerCase().replace(/\s+lanes?$/, '').trim(), ALL = BT().lsGet(BT().KEYS.GAME_SESSIONS, []) || [];
          ALL.filter(s => s && Array.isArray(s.shots) && k(s.house) && (k(s.house) === k(opts.house) || k(s.house).startsWith(k(opts.house)) || k(opts.house).startsWith(k(s.house)))).forEach(s => s.shots.forEach(z => { if (!z || z.type === 'gameStart' || !z.ball || z.isFill || Number(z.shotNo) >= 2) return; const o = gdHere[z.ball] = gdHere[z.ball] || { n: 0, x: 0, last: 0, surfs: new Set() }; o.n++; if (!BT().standingPins(z).length) o.x++; o.last = Math.max(o.last, Number(s.savedAt) || Number(z.at) || 0); if (z.surf) o.surfs.add(z.surf); }));
          if (root.BTCoach && root.BTCoach.switchRecord && out.firstBall) { const R = root.BTCoach.switchRecord(ALL, b).filter(o => o.from === out.firstBall && o.n >= 3 && o.ok / o.n >= 0.6 && !BT().isRetired(o.to)).sort((a, z) => z.ok - a.ok); if (R[0]) switchBall = R[0]; } } catch (_e) {}
        const rb = recommendBag({ hist, G, lanes, S, b, count: Math.max(1, Math.min(6, Number(opts.count) || 3)), lean, today, firstBall: out.firstBall, keepBalls, keepAway, gdHere, switchBall });
        if (rb) { out.darkHorse = rb.dark; out.recWhy = rb.why; out.recTraits = rb.traits; out.recRoles = rb.roles; out.recFirst = rb.first; out.recBest = rb.best; out.recBestPair = rb.bestPair; out.recPairBase = rb.pairBase; out.recShort = rb.short; sec('🎒', `Your ball history ${lanes ? 'on lanes ' + lanes + ' and ' : ''}at this house`, rb.items); out.recBag = rb.picked;
          try { const bagN = new Set(rb.picked), ballSec = out.sections.find(x => x.h === 'Ball'); const bi = ballSec ? ballSec.items.findIndex(t => /data-backup/.test(t)) : -1;
            if (bi >= 0 && out._ballPool) { const cur = out._ballPool[1]; if (cur && !bagN.has(cur.name) && !((getJB() || {}).picked || []).some(p => p.n === cur.name)) { const alt = out._ballPool.slice(2).find(x => bagN.has(x.name));
              ballSec.items[bi] = alt ? `<b data-backup>Backup: ${esc(alt.name)}</b> (${alt.avg} over ${alt.n} games here; ${esc(cur.name)} scores a little higher here but isn't in tonight's bag).` : ballSec.items[bi] + ` <span class="dim">Not in tonight's bag.</span>`; } } } catch (_e) {} }
      } catch (e) { console.error(e); }
    }

    // ---- By lane condition: fresh / transition / burn, from your own results
    if (hist) {
      try {
        let sessAll = []; try { sessAll = BT().lsGet(BT().KEYS.GAME_SESSIONS, []) || []; } catch (_e) {}
        const bc = hist.byCondition({ house: houseLabel, rows: arsenalRows(), bowler: b, sessions: sessAll });
        const L = hist.conditionLines(bc);
        if (L.length) sec('🌡️', 'By lane condition', L);
      } catch (e) { console.error(e); }
    }

    // ---- 🔁 Your ball switches, all houses (what helped, where, and where it didn't)
    if (root.BTCoach && root.BTCoach.switchRecord) {
      try {
        const all = BT().lsGet(BT().KEYS.GAME_SESSIONS, []) || [], R = root.BTCoach.switchRecord(all, b), bag = new Set(out.recBag ? out.recBag.map(x => x.n || x.name || x) : []);
        const top = R.filter(o => o.n >= 2).sort((a, z) => ((bag.has(z.from) || bag.has(z.to)) - (bag.has(a.from) || bag.has(a.to))) || z.n - a.n).slice(0, 4);
        if (top.length) sec('🔁', 'Your ball switches (all houses)', ['<span class="dim">Next 5 shots vs the last 5 with the old ball. Dropping the new ball after 1–2 shots counts as didn\'t help.</span>', ...top.map(o => esc(root.BTCoach.switchLine(o)))]);
      } catch (e) { console.error(e); }
    }

    // ---- 🎯 Short pin here: does it play, and on what kind of night (lane motion from your opening ball)
    if (root.BTCoach && root.BTCoach.shortPinRecord) {
      try {
        let all = []; try { all = BT().lsGet(BT().KEYS.GAME_SESSIONS, []) || []; } catch (_e) {}
        const tH = root.BTCoach.shortPinRecordText(root.BTCoach.shortPinRecord(sess, b)), tA = root.BTCoach.shortPinRecordText(root.BTCoach.shortPinRecord(all, b));
        const items = ['<span class="dim">Your rule: a short pin needs the lane to give a downlane motion. Read it from your opening ball\'s first good shots: strong / turning hard = short-pin look; early read or gave up = not tonight.</span>'];
        const hist = root.BTCoach.shortPinHistoryLines(house);
        if (hist.length) { items.push('<span class="dim">Your history (PinPal, first-ball strike %): fresh tournament shots are where short pins have won.</span>'); hist.forEach(l => items.push(esc(l))); }
        if (tH) items.push(`<b>Here (nights you logged a read):</b> ${esc(tH)}`); if (tA && tA !== tH) items.push(`<b>All houses:</b> ${esc(tA)}`);
        if (tH || tA || hist.length) sec('🎯', 'Short pin: when it plays', items);
      } catch (e) { console.error(e); }
    }

    // ---- 🕯️ If slow burn shows up here: your own record first, then the bag's cleaner ball
    if (root.BTCoach && root.BTCoach.whyLearn) {
      try {
        let all = []; try { all = BT().lsGet(BT().KEYS.GAME_SESSIONS, []) || []; } catch (_e) {}
        const merge = (L) => { const o = {}; ['slowBurn', 'gaveUp'].forEach(w => Object.entries((L[w] || {}).kinds || {}).forEach(([k, q]) => { const t = o[k] = o[k] || { ok: 0, n: 0 }; t.ok += q.ok; t.n += q.n; })); return o; };
        const LBL = { loft: 'Loft', feet: 'Aim (feet / eyes)', speed: 'Speed', ball: 'Equipment (ball)', hand: 'Release (hand)' };
        const A = merge(root.BTCoach.whyLearn(all, b)), Hh = merge(root.BTCoach.whyLearn(sess, b));
        const items = [];
        Object.entries(A).filter(([k, q]) => LBL[k] && q.ok && q.ok * 2 >= q.n && !(Hh[k] && Hh[k].n >= 2 && Hh[k].ok * 2 < Hh[k].n)).sort((x, y) => y[1].ok / y[1].n - x[1].ok / x[1].n)
          .forEach(([k, q]) => items.push(`<b>${LBL[k]}</b>: fixed "gave up / slow burn" (${q.ok} of ${q.n})`));
        // Balls you ruled out here in your ball notes (read early / rolled flat / slow burn) are skipped and named.
        const ruled = {}; sess.forEach(S => Object.entries(S.ballNotes || {}).forEach(([bn, nt]) => { if (nt && (nt.read === 'fronts' || nt.read === 'mid' || nt.finish === 'burn' || nt.finish === 'flat')) { const d = S.savedAt ? new Date(S.savedAt) : null; ruled[bn] = `you saw it ${nt.finish === 'burn' ? 'slow burn' : nt.finish === 'flat' && !nt.read ? 'roll flat' : 'read early'}${d ? ` (${d.getMonth() + 1}/${d.getDate()})` : ''}`; } }));
        // Every bag ball but the opener, spare balls and balls ruled out here; the ones the plan already ranks as cleaner / for an early read come first.
        const isSp = (n) => { try { return BT().isSpareBall && BT().isSpareBall(n); } catch (_e) { return false; } };
        const fit = (r) => /reads early|carry drops|Cleaner/i.test(r || '') ? 0 : 1;
        const cleaner0 = out.recRoles ? Object.entries(out.recRoles).filter(([n]) => n !== out.firstBall && !ruled[n] && !isSp(n) && (!bag.length || bag.includes(n))).sort((a, z) => fit(a[1]) - fit(z[1])).map(([n]) => n) : [];
        // A slow-burn ball has to go longer than your opener: keep only bag balls that do, and name one from the arsenal if none.
        let cleaner = cleaner0, bring = '';
        try { const byN = {}; arsenalRows().forEach(r => { byN[BT().ballName(r)] = r; }); const op = byN[out.firstBall];
          if (op) { const ov = BT().motionVector(op, b); cleaner = cleaner0.filter(n => byN[n] && BT().motionVector(byN[n], b).length >= ov.length + 0.05);
            if (!cleaner.length) { const cand = Object.keys(byN).filter(n => n !== out.firstBall && !ruled[n] && !BT().isRetired(n) && !(BT().isSpareBall && BT().isSpareBall(byN[n])))
              .map(n => ({ n, v: BT().motionVector(byN[n], b) })).filter(o => o.v.length >= ov.length + 0.08 && o.v.backend >= ov.backend - 0.05).sort((a, z) => (z.v.length + z.v.backend * 0.5) - (a.v.length + a.v.backend * 0.5))[0];
              if (cand) bring = cand.n; } } } catch (_e) { cleaner = cleaner0; }
        if (bring) items.push(`<b>Not in tonight's bag: ${esc(bring)}</b>. Nothing in this bag goes longer than ${esc(out.firstBall)}, and slow burn needs a ball that does: swap it in for the change-up you trust least, or use LASER below.`);
        if (!cleaner.length && !bring) { const L = (b && b.laser) || {}; const order = ['Loft', 'Speed', 'Release'].map(k => ({ k, r: Number(L[k] ?? 3) + (k === 'Loft' ? 2 : 0) })).filter(o => Number(L[o.k] ?? 3) > 1).sort((a, z) => z.r - a.r).map(o => o.k);
          items.push(`<b>No ball in your arsenal goes longer than ${esc(out.firstBall)}</b>: use LASER instead, in this order for you: ${order.map(k => k === 'Loft' ? 'more loft (past the dry front)' : k === 'Speed' ? 'a touch more speed' : 'a bit more hand').join(', then ')}. Try these before moving deeper: deeper may add dry boards here, unless your inside misses are still holding.`); }
        if (cleaner.length) items.push(`<b>${esc(cleaner[0])}</b>: the bag's cleaner ball (saves energy for the pins)${cleaner[1] ? `; then ${esc(cleaner[1])}` : ''}`);
        Object.entries(ruled).forEach(([bn, why]) => items.push(bn === out.firstBall
          ? `<span class="dim">${esc(bn)} stays your start ball; it just isn't the slow-burn fix here: ${esc(why)}.</span>`
          : `<span class="dim">Not ${esc(bn)} as the slow-burn fix here: ${esc(why)}.</span>`));
        Object.entries(Hh).filter(([k, q]) => LBL[k] && q.n >= 2 && q.ok * 2 < q.n).forEach(([k, q]) => items.push(`<span class="dim">Not ${LBL[k].toLowerCase()} here: it fixed it only ${q.ok} of ${q.n}.</span>`));
        if (items.length) {           items.unshift('<span class="dim">Alarm: bucket (2-4-5 / 2-4-5-8), a lone 2 or 2-10, flat 10s, a weak 6 on good pocket shots (not the 2-8: that\'s the ball finishing late). Diagnosis: watch the next good shot. Picked up early and straightened = burn, use these steps; skidded long = it needs an earlier read instead.</span>'); if (out.gdSays === 'long' && out.gdReads) items.unshift(`<b>Less common here:</b> your Game Day reads lean long / light (${out.gdReads.long} vs ${out.gdReads.early} early). Use these steps only when you see the ball pick up early and die.`); sec('🕯️', 'If slow burn shows up here: next steps in order', items); }
      } catch (e) { console.error(e); }
    }

    // ---- 📝 Your ball notes from past nights here (latest per ball), with how many shots backed them
    if (root.BTCoach && root.BTCoach.ballNoteText) {
      try {
        const last = {};
        sess.slice().sort((a, z) => (a.savedAt || 0) - (z.savedAt || 0)).forEach(S => Object.entries(S.ballNotes || {}).forEach(([bn, nt]) => { const t = root.BTCoach.ballNoteText(nt); if (t) last[bn] = { t, nt, S }; }));
        const items = Object.entries(last).map(([bn, o]) => { const ck = root.BTCoach.ballNoteCheck(o.nt, o.S.shots, bn, b); const d = o.S.savedAt ? new Date(o.S.savedAt) : null;
          return `<b>${esc(bn)}</b>${d ? ` <span class="dim">(${d.getMonth() + 1}/${d.getDate()}, ${ck.n} shot${ck.n === 1 ? '' : 's'})</span>` : ''}: ${esc(o.t)}${ck.n < 3 ? ' <span class="dim">· a lead, not proof yet</span>' : ''}`; });
        if (items.length) sec('📝', 'Your ball notes here', items);
      } catch (e) { console.error(e); }
    }

    // ---- 🗣️ Your eye: what you saw when you changed, and which kind of change fixed it (all houses)
    if (root.BTCoach && root.BTCoach.whyLearn) {
      try {
        let sessAll = []; try { sessAll = BT().lsGet(BT().KEYS.GAME_SESSIONS, []) || []; } catch (_e) {}
        const L = root.BTCoach.whyLearn(sessAll, b), items = [];
        Object.keys(L).sort((x, y) => L[y].n - L[x].n).forEach(w => { const o = L[w]; const t = root.BTCoach.whyLearnText(w, L); if (!t && o.n < 2) return;
          const eye = o.agree + o.against >= 2 ? ` <span class="dim">(logs agreed ${o.agree} of ${o.agree + o.against})</span>` : '';
          items.push((t || `"${esc(root.BTCoach.whyLabel(w))}": ${o.n} changes, not enough shots after to judge yet.`) + eye); });
        if (items.length) sec('🗣️', 'Your eye: what fixed what you saw', items);
      } catch (e) { console.error(e); }
    }

    // ---- 🗺️ Lane map: the lines that have worked here, from the nights you logged in Game Day
    if (root.BTEyes) {
      try {
        let sessAll = []; try { sessAll = BT().lsGet(BT().KEYS.GAME_SESSIONS, []) || []; } catch (_e) {}
        const lm = root.BTEyes.laneMap(houseLabel, lanes, sessAll);
        if (lm && lm.rows.length) {
          const pat0 = opts.patternName ? `&pattern=${encodeURIComponent(opts.patternName)}` : '';
          const items = [`<span class="dim">${lm.nights} night${lm.nights === 1 ? '' : 's'} logged ${lm.pair && lanes ? 'on ' + esc(lanes) : 'here'}, lines with 5+ shots</span>`];
          lm.rows.slice(0, 4).forEach((o, i) => { const g = Object.entries(o.games).filter(([, v]) => v.n >= 3).map(([k, v]) => `G${k} ${v.x}/${v.n}`).join(' · ');
            items.push(`${i === 0 ? '⭐ ' : ''}<b>${esc(o.ball)} ${o.feet}/${o.arrows}${o.bp != null ? '/' + o.bp : ''}</b>: ${o.x} strikes in ${o.n}, pocket ${Math.round(o.p / o.n * 100)}%${g ? ` <span class="dim">(${g})</span>` : ''} · <a href="angle.html?slide=${o.feet}&target=${o.arrows}${o.bp != null ? '&bp=' + o.bp : ''}${pat0}">📐 Angles</a>`); });
          const bgs = [1, 2, 3].filter(g => lm.byGame[g]).map(g => { const o = lm.byGame[g]; return `G${g} <b>${o.feet}/${o.arrows}</b> (${o.x}/${o.n})`; });
          if (bgs.length >= 2) items.splice(1, 0, `<b>How your line has moved here:</b> ${bgs.join(' → ')}`);
          sec('🗺️', 'Lane map: where it has worked', items);
        }
      } catch (e) { console.error(e); }
    }

    // ---- Starting line
    {
      const items = [];
      const pat = (opts.patternName && patterns().find(p => p.name === opts.patternName)) || null;
      // Pattern length: the one picked, else what you've used for this house (Game Day tonight / last night here), else a saved pattern named for the house.
      let patSrc = pat ? `${pat.name}` : '';
      let pat2 = pat;
      if (!pat2) {
        const hk = String(houseLabel || '').toLowerCase().replace(/[^a-z0-9]/g, '');
        const pats = patterns();
        const byName = (n) => n && pats.find(p => p.name === n);
        let tn = null; try { const t = BT().lsGet('bt_gameday_tonight_v1', null); if (t && t.pattern && String(t.house || '').toLowerCase().replace(/[^a-z0-9]/g, '').startsWith(hk.slice(0, 5))) tn = byName(t.pattern); } catch (_e) {}
        const sp = sess.map(s => byName(s.pattern)).find(Boolean);
        const nm = pats.find(p => hk && String(p.name || '').toLowerCase().replace(/[^a-z0-9]/g, '').includes(hk.replace(/lanes?$/, '').slice(0, 6)));
        pat2 = tn || sp || nm || null;
        if (pat2) patSrc = `your saved pattern "${pat2.name}"`;
      }
      const len = Number(opts.patLen) || (pat2 && Number(pat2.length)) || null;
      // Game Day: the line that opened game 1 last time, and the line in the best game here.
      const withLine = sess.map(s => ({ s, shots: (s.shots || []).filter(x => x && x.type !== 'gameStart' && Number.isFinite(x.feet) && Number.isFinite(x.arrows)).slice().reverse() })).filter(x => x.shots.length);
      if (withLine.length) {
        const last = withLine[0], f = last.shots[0], end = last.shots[last.shots.length - 1];
        const d = BT().localDate(last.s.savedAt || f.at || Date.now());
        const allS = (last.s.shots || []).filter(x => x && x.type !== 'gameStart' && !x.isFill && !(Number(x.shotNo) >= 2)).slice().sort((a, z) => (a.at || 0) - (z.at || 0)), op = allS[0];
        const opTxt = op && op !== f && (op.ball !== f.ball || !Number.isFinite(op.feet)) ? `opened with ${esc(op.ball || 'a ball')}${Number.isFinite(op.feet) ? ` at ${op.feet}/${op.arrows}` : ' (line not logged)'}; first logged line: ` : '';
        items.push(`Last Game Day (${fmtDate(d)}): ${opTxt}${opTxt ? '' : 'started '}slide ${f.feet}, target ${f.arrows}${f.targetFt && f.targetFt !== 15 ? ` (at ${f.targetFt} ft)` : ''}${Number.isFinite(f.bp) ? `, breakpoint ${f.bp}` : ''}${f.ball ? ` with ${esc(f.ball)}` : ''} → finished ${end.feet}/${end.arrows}${end.targetFt && end.targetFt !== 15 ? ` (at ${end.targetFt} ft)` : ''}${Number.isFinite(end.bp) ? `, breakpoint ${end.bp}` : ''}.`);
      }
      const lines = G.filter(g => g.lines && g.lines.length).sort((a, b) => (a.d < b.d ? 1 : -1));
      if (lines.length) {
        const seen = []; lines.forEach(g => g.lines.forEach(l => { const k = l.join('/'); if (!seen.some(x => x.k === k) && seen.length < 3) seen.push({ k, l, d: g.d }); }));
        const yr = lines[0].d.slice(0, 4);
        items.push(`PinPal note lines (latest ${yr}): ${seen.map(x => `${x.l[0]} over ${x.l[1]}`).join(', ')}.`);
      }
      const r31 = opts.r31 !== false || (sport && !opts.patternName); // unchecked = no exit-point advice (a sport pattern found for the house still turns it on)
      if (r31 && len) items.push(`Exit area: about <b>board ${Math.max(1, Math.round(len - 31))}</b> (${len} ft, rule of 31).`);
      else if (r31) items.push('Exit area: save a pattern length for this house on the Oil page.');
      const lay = Number(b.laydownOffset);
      items.push(`Line up the <b>ball's path</b> (slide − ${Number.isFinite(lay) && lay > 0 ? lay : 'laydown'}), not your foot.`);
      sec('🎯', 'Starting line', items);
    }

    // ---- If / then
    {
      const fb = out.firstBall ? esc(out.firstBall) : 'your first ball';
      const items = [];
      const dIn = lefty ? 'right' : 'left', dOut = lefty ? 'left' : 'right';
      if (wear === 'holds') {
        items.push(`<b>Reads early</b> (on your mark): 2 & 1 ${dIn}. The ${dIn} stays oily here.`);
        items.push(`<b>Later</b>: the outside dries first. Small moves ${dIn}, don't chase it ${dOut}.`);
        items.push('<b>Going long</b> after a move in: come back half, or the stronger ball.');
      } else if (lean === 1) {
        items.push('<b>Light hits keep coming</b> (10s, washouts, buckets): don\'t chase it with your feet first. Play a stronger line in, or keep ' + fb + ' and move ' + dOut + ' 1–2.');
        items.push('<b>If ' + fb + ' reads early</b> instead (high, ' + dIn + ' of the pocket, on shots where you hit your mark): move 2 ' + dIn + ' with your feet and 1 with your eyes. Still early: go to the switch ball.');
      } else if (lean === -1) {
        items.push(`<b>Reads early</b> (on your mark): a move ${dIn}, or a ball that reads later.${wear === 'opens' ? ` The ${dIn} opens up here: keep moves small.` : ''}`);
        items.push('<b>Trapped</b> (moved in, still early): straighter from farther right, or a ball that gets through the front.');
        items.push('<b>Already 2 deeper than your start?</b> Usually a ball change beats moving in again here, unless your inside misses are still holding.');
        items.push('<b>Going long</b> late: come back half the move, or the stronger ball.');
      } else {
        items.push(`<b>Reads early</b> (on your mark): 2 & 1 ${dIn}.${wear === 'opens' ? ` The ${dIn} opens up here: keep moves small.` : ''}`);
        items.push(`<b>Goes long</b>: 2 & 1 ${dOut}, or a stronger ball.`);
      }
      { const HR = { easy: '<b>House read: plays easy.</b> Room to miss: pick the line that carries, not the safest one.', sport: '<b>House read: tight, sport-like.</b> Small moves (1 & ½), accuracy over hook, and your most predictable ball.', dry: `<b>House read: dry backends.</b> Expect a hard turn late: keep it in front of you, and a smoother / later ball if it jumps.`, burn: `<b>House read: burns up fast.</b> Plan your first move ${dIn} early (game 1 to 2) and keep a weaker ball ready.`, carry: `<b>House read: carrydown.</b> Late in the night it holds and goes long: move ${dOut} or go stronger, not ${dIn}.` };
        if (HR[wear]) items.unshift(HR[wear].replace('</b>', '</b> <span class="dim">(your read)</span>')); }
      items.push('<b>Pocket but not carrying</b>: check entry angle and where it hits the pocket (line), then release, then a ball change or a small move.');
      items.push('<b>Missed your mark</b>: if it was you (🙋 Me), repeat the shot. If the miss showed you something (where it held, where it didn\'t), use it.');
      const mv = sess.map(s => s.summary && s.summary.moves && s.summary.moves.text).filter(Boolean)[0];
      if (mv) items.push(`Last Game Day night here: ${esc(mv)}`);
      if (out.lowG === 2) items.push('Game 2 drops here: have your game 2 change decided before you bowl. One change, then 2 good shots.');
      else if (out.lowG === 3) items.push('Game 3 drops here: decide your game 3 change before you bowl. One change, then 2 good shots. Try a ball change before moving deeper.');
      sec('🔀', 'If / then', items);
    }

    // ---- Spares
    if (G.length >= MIN_HOUSE) {
      const lv = hist.leaves(G, 200);
      const singles = lv.filter(l => l.n >= MIN_SPARE && !l.leave.includes('-')).map(l => ({ ...l, miss: l.n - l.made })).sort((a, b) => b.miss - a.miss);
      const lifeLv = hist.leaves(all, 400);
      const items = [];
      const top = singles[0];
      if (top && top.pct < 85) {
        const lifeTop = lifeLv.find(x => x.leave === top.leave);
        items.push(`<b>${top.leave} pin: ${top.pct}% here</b> (${top.made} of ${top.n})${lifeTop && lifeTop.pct - top.pct >= 3 ? ` vs ${lifeTop.pct}% everywhere` : ''}. Your costliest spare: <b>practice it tonight.</b>`);
      }
      const combos = lv.filter(l => l.n >= MIN_SPARE && l.leave.includes('-') && l.pct < 65 && l.pct >= 20).sort((a, b) => (b.n - b.made) - (a.n - a.made)).slice(0, 2);
      combos.forEach(c => items.push(`${c.leave}: ${c.pct}% (${c.made} of ${c.n}).`));
      if (S) items.push(`Single-pin spares here: ${S.single}% · all spares: ${S.spare}%.`);
      sec('🧹', 'Spares', items);
    }

    // ---- Lanes
    if (G.length >= MIN_HOUSE) {
      const items = [];
      const pairs = hist.groupBy(G, 'lanes', MIN_PAIR).sort((a, b) => b.avg - a.avg);
      if (lanes) {
        const L = G.filter(g => g.lanes === lanes);
        if (L.length >= MIN_PAIR) {
          const s = hist.summary(L), d = r1(s.avg - S.avg);
          items.push(`Lanes ${lanes}: <b>${s.avg}</b> over ${s.n} games (${Math.abs(d) < 3 ? 'about your house average' : `${d > 0 ? '+' : ''}${d} vs your house average`}), ${s.strike}% strikes.`);
          const st = hist.groupBy(L, 'start', 3).sort((a, b) => b.avg - a.avg);
          if (st.length === 2 && st[0].avg - st[1].avg >= 6) items.push(`Starting on ${st[0].key}: ${st[0].avg} (${st[0].n}) vs starting on ${st[1].key}: ${st[1].avg} (${st[1].n}), from the games where the starting lane is known.`);
        } else items.push(L.length ? `Only ${L.length} game${L.length === 1 ? '' : 's'} on lanes ${lanes} so far: not enough to read.` : `No games on lanes ${lanes} yet.`);
      }
      if (pairs.length >= 3) items.push(`Best pairs here: ${pairs.slice(0, 2).map(r => `${r.key} (${r.avg})`).join(', ')}. Toughest: ${pairs.slice(-2).reverse().map(r => `${r.key} (${r.avg})`).join(', ')}.`);
      if (!lanes && pairs.length) items.push('Enter tonight\'s pair to see your record on it.');
      sec('↔️', 'Lanes', items);
    }

    // ---- Tournament: practice plan
    if (event === 'tournament') {
      sec('⏱️', 'Practice session', [
        `2 shots with ${out.firstBall ? esc(out.firstBall) : 'your first ball'} on the starting line. Find the breakpoint before you move.`,
        '1 shot with the backup on the same line, to see the difference.',
        'Last 2 shots: your two most-missed spares.',
      ]);
    }

    // ---- Focus
    sec('🧠', 'Focus', [
      'Hit your mark; after 15 feet you only observe.',
      lean === 1 ? 'Watch the exit off the deck: is it arriving weak? That\'s the read tonight.' : lean === -1 ? 'Watch where it starts to hook; tap Early / Long in Game Day.' : 'Watch the exit off the deck: it tells you ball vs line.',
    ]);

    const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
    if (opts.setName) { const dn = DAYS.find(d => String(opts.setName).toLowerCase().includes(d)); const td = DAYS[new Date(today + 'T12:00:00').getDay()]; if (dn && dn !== td) out.sub.push(`⚠️ Bag "${opts.setName}" on a ${td[0].toUpperCase() + td.slice(1)}: is that the right bag?`); }
    // Wrong bag: the bag's name names another house you've logged, not this one.
    if (opts.setName) { const first = (h) => (String(h || '').toLowerCase().match(/[a-z0-9]+/) || [''])[0]; const nm = String(opts.setName).toLowerCase(), me = first(house);
      let hs = []; try { hs = houseOptions().map(o => o.name); } catch (_e) {}
      const other = hs.map(first).filter(w => w.length >= 4 && w !== me).find(w => new RegExp('\\b' + w + '\\b').test(nm));
      if (other && me && !nm.includes(me)) out.sub.push(`⚠️ Built from your "${opts.setName}" bag: pick tonight's bag above and build again`); }
    out.jobBag = getJB();
    out.basedOn = [G.length ? `${G.length} PinPal games at ${house}` : '', sess.length ? `${sess.length} Game Day night${sess.length === 1 ? '' : 's'} here` : '', arsenal.length ? `${arsenal.length} balls in your arsenal` : '', bag.length ? `bag "${opts.setName}"` : ''].filter(Boolean);
    return out;
  }

  // Plain text (for sharing / copying).
  function toText(p) {
    const strip = (s) => String(s).replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"');
    const lines = [p.title, p.sub.join(' · '), ''];
    if (p.empty) lines.push(strip(p.empty), '');
    p.sections.forEach(s => { lines.push(`${s.icon} ${s.h.toUpperCase()}`); if (s.lead) lines.push(strip(s.lead)); s.items.forEach(i => { const t = String(i).replace(/<li[^>]*>/g, '\n   – ').replace(/<span class="pl-h">/g, ''); const isH = /^<span class="pl-h">/.test(i); lines.push((isH ? '' : '• ') + strip(t)); }); lines.push(''); });
    if (p.basedOn && p.basedOn.length) lines.push('Based on ' + p.basedOn.join(', ') + '.');
    return lines.join('\n');
  }

  // One answer for the whole app: the Game Plan's pick for a house / lanes / league / pattern (+ bag).
  // Game Day's Coach and the Arsenal's "Suggest my bag" call this so all three say the same thing.
  const _cache = {};
  function forContext(ctx) {
    ctx = ctx || {};
    let wr = ctx.wear || ''; try { if (!wr && ctx.league && BT().leagueByName) { const l = BT().leagueByName(ctx.league, ctx.house); wr = (l && l.wear) || ''; } } catch (_e) {}
    const key = JSON.stringify([ctx.house, pairKey(ctx.lanes), ctx.league, wr, ctx.setName, ctx.patternName, ctx.count, BT().localDate()]);
    if (_cache[key]) return _cache[key];
    let r = null; try { r = build(ctx); } catch (e) { console.error(e); }
    _cache[key] = r; return r;
  }
  root.BTPlan = { build, forContext, toText, houseOptions, sets, setBalls, patterns, pairKey };
})(typeof window !== 'undefined' ? window : globalThis);
