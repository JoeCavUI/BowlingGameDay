/* Bowling Tool — History (imported PinPal games): storage, queries and insights for Scores + Coach.
   Needs BTPinPal (pinpal.js) for frame stats. Exposes window.BTHistory. */
(function (root) {
  'use strict';
  const KEY = 'bt_history_v1';
  const MAP_KEY = 'bt_history_ballmap_v1';
  let cache = null;

  function load() {
    if (cache) return cache;
    try { cache = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (_e) { cache = null; }
    try { if (cache && cache.games) fillLanes(cache.games); } catch (_e) {}
    return cache;
  }
  // 🛣️ PinPal often has no lane pair; your Game Day night at the same house on the same date does. Borrow the pair and each
  // game's starting lane (in memory only; the saved PinPal history isn't changed).
  function fillLanes(games) {
    let S = []; try { S = JSON.parse(localStorage.getItem('bt_game_sessions_v1') || '[]') || []; } catch (_e) { return; }
    const hk = (h) => String(h || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
    const day = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
    const pair = (v) => { const m = String(v || '').match(/(\d+)\D+(\d+)/); if (!m) return ''; const a = Math.min(+m[1], +m[2]), b = Math.max(+m[1], +m[2]); return `${a}-${b}`; };
    const by = {};
    S.forEach(s0 => { if (!s0 || !s0.lanes || !s0.house) return; const sh = (s0.shots || []).filter(z => z && z.at); const t = sh.length ? Math.min(...sh.map(z => z.at)) : s0.savedAt; if (!t) return; const p = pair(s0.lanes); if (!p) return;
      const st = {}; sh.filter(z => z.type !== 'gameStart' && z.lane).sort((a, b) => a.at - b.at).forEach(z => { const n = Number(z.gameNo) || 1; if (!st[n]) st[n] = String(z.lane); });
      by[hk(s0.house) + '|' + day(t)] = { p, st }; });
    if (!Object.keys(by).length) return;
    games.forEach(g => { if (g.lanes) return; const o = by[hk(g.h) + '|' + g.d]; if (!o) return; g.lanes = o.p; if (!g.start && o.st[Number(g.gn) || 1]) g.start = o.st[Number(g.gn) || 1]; g.lanesFrom = 'gameday'; });
  }
  function save(h) { localStorage.setItem(KEY, JSON.stringify(h)); cache = h; }
  function clear() { localStorage.removeItem(KEY); cache = null; }
  function has() { const h = load(); return !!(h && h.games && h.games.length); }

  // ---------- ball names: PinPal → your arsenal ----------
  const norm = (s) => String(s || '').toLowerCase()
    .replace(/\(.*?\)/g, ' ')          // (Gone), (pin down)…
    .replace(/\s-\s.*$/, ' ')          // "HyRoad 40 - 5 5/8" x 3 1/2""
    .replace(/\s\d+(\s\d+\/\d+)?\s*["”″]\s*(pin)?/g, ' ') // 5" pin, 5 5/8"
    .replace(/["'’`.,]/g, ' ').replace(/\s+/g, ' ').trim();
  // true when a and b differ by at most one letter (added, dropped or changed)
  function lev1(a, b) { if (a === b) return true; if (Math.abs(a.length - b.length) > 1) return false; let i = 0, j = 0, e = 0;
    while (i < a.length && j < b.length) { if (a[i] === b[j]) { i++; j++; continue; } if (++e > 1) return false; if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; } }
    return e + (a.length - i) + (b.length - j) <= 1; }
  function ballMap(arsenalNames) {
    let saved = {}; try { saved = JSON.parse(localStorage.getItem(MAP_KEY) || '{}') || {}; } catch (_e) {}
    const h = load(); const out = {};
    let covers = null; const coverOf = (n) => { if (!covers) { covers = {}; try { const B = root.BT, c = B.lsGet(B.KEYS.CSV_CACHE, null); (B.withCustomBalls ? B.withCustomBalls((c && c.rows) || []) : ((c && c.rows) || [])).forEach(r => { covers[B.ballName(r)] = String(B.ballCover(r) || '').toLowerCase(); }); } catch (_e) {} } return covers[n] || ''; };
    const byNorm = {}; (arsenalNames || []).forEach(n => { byNorm[norm(n)] = n; });
    (h ? h.balls : []).forEach(pp => {
      if (Object.prototype.hasOwnProperty.call(saved, pp)) { out[pp] = saved[pp]; return; }
      const k = norm(pp);
      if (byNorm[k]) { out[pp] = byNorm[k]; return; }
      // "Zen Master" in PinPal vs "Zen Master #1" in the arsenal: match only when there's exactly one.
      const numbered = (arsenalNames || []).filter(n => norm(n).startsWith(k + ' #') || norm(n).startsWith(k + ' 1') && /#/.test(n));
      if (numbered.length === 1) { out[pp] = numbered[0]; return; }
      // "Defender Hyb." vs "Defender": drop cover words (hyb / hybrid / pearl / solid) and match when exactly one ball fits,
      // then allow one typo ("Denfender") under the same one-ball rule.
      const bare = (x) => norm(x).replace(/\b(hyb|hybrid|pearl|solid|sld|prl)\b/g, ' ').replace(/\s+/g, ' ').trim();
      // A cover word in the PinPal name must agree with the arsenal ball's cover ("Phaze 2 Pearl" is not your solid Phaze 2).
      const word = (norm(pp).match(/\b(hyb|hybrid|pearl|solid|sld|prl)\b/) || [])[1] || '', want = /^hyb/.test(word) ? 'hybrid' : /^(pearl|prl)$/.test(word) ? 'pearl' : /^(solid|sld)$/.test(word) ? 'solid' : '';
      const okCover = (n) => { if (!want) return true; const c = coverOf(n); return !c || c.includes(want); };
      const kb = bare(pp); let hit = kb ? (arsenalNames || []).filter(n => bare(n) === kb && okCover(n)) : [];
      if (hit.length !== 1 && kb.length >= 5) hit = (arsenalNames || []).filter(n => { const b = bare(n); return Math.abs(b.length - kb.length) <= 1 && lev1(b, kb) && okCover(n); });
      out[pp] = hit.length === 1 ? hit[0] : '';
    });
    return out;
  }
  function setBallMap(ppName, arsenalName) {
    let saved = {}; try { saved = JSON.parse(localStorage.getItem(MAP_KEY) || '{}') || {}; } catch (_e) {}
    saved[ppName] = arsenalName || '';
    localStorage.setItem(MAP_KEY, JSON.stringify(saved));
  }

  // ---------- query ----------
  const yearOf = (g) => g.d ? Number(g.d.slice(0, 4)) : null;
  function filter(f) {
    const h = load(); if (!h) return [];
    f = f || {};
    return h.games.filter(g => g.done
      && (!f.house || g.h === f.house)
      && (!f.lanes || g.lanes === f.lanes)
      && (!f.start || String(g.start) === String(f.start))
      && (!f.league || g.lg === f.league)
      && (!f.year || yearOf(g) === Number(f.year))
      && (!f.gn || g.gn === Number(f.gn))
      && (!f.ball || ballUsed(g, h).includes(f.ball))
      && (!f.since || (g.d && g.d >= f.since)));
  }
  // Balls used in a game (frame-level, so mid-game changes count). Returned as PinPal names.
  function ballUsed(g, h) { h = h || load(); const s = new Set(g.f.filter(x => x[0] <= 9 && x[1] >= 0).map(x => h.balls[x[1]])); if (!s.size && g.b >= 0) s.add(h.balls[g.b]); return [...s]; }
  // Main ball of a game = the ball thrown in the most frames.
  function mainBall(g, h) { h = h || load(); const c = {}; g.f.filter(x => x[0] <= 9 && x[1] >= 0).forEach(x => { c[x[1]] = (c[x[1]] || 0) + 1; }); const best = Object.entries(c).sort((a, b) => b[1] - a[1])[0]; return best ? h.balls[best[0]] : (g.b >= 0 ? h.balls[g.b] : ''); }

  function summary(games) {
    const n = games.length;
    if (!n) return { n: 0 };
    const sc = games.map(g => g.s);
    const tot = sc.reduce((a, b) => a + b, 0);
    const st = games.map(g => root.BTPinPal.gameStats(g)).reduce((a, s) => { for (const k of ['frames', 'strikes', 'spareChances', 'spares', 'singles', 'singlesMade', 'splits', 'opens', 'firstBall']) a[k] = (a[k] || 0) + s[k]; return a; }, {});
    const pct = (a, b) => b ? Math.round(1000 * a / b) / 10 : null;
    return {
      n, avg: Math.round(tot / n * 10) / 10, high: Math.max(...sc), low: Math.min(...sc),
      p200: pct(sc.filter(s => s >= 200).length, n),
      strike: pct(st.strikes, st.frames), spare: pct(st.spares, st.spareChances), single: pct(st.singlesMade, st.singles),
      split: pct(st.splits, st.frames), opens: Math.round(st.opens / n * 10) / 10, firstBall: Math.round(st.firstBall / st.frames * 10) / 10,
    };
  }
  const DIMS = {
    house: { label: 'House', key: g => g.h },
    lanes: { label: 'Lane pair', key: g => g.lanes || '' },
    start: { label: 'Starting lane', key: g => g.start ? String(g.start) : '' },
    gn: { label: 'Game #', key: g => g.gn ? 'Game ' + g.gn : '' },
    ball: { label: 'Ball (most frames)', key: g => mainBall(g) },
    year: { label: 'Year', key: g => String(yearOf(g) || '') },
    league: { label: 'League', key: g => g.lg },
  };
  function groupBy(games, dim, minN) {
    const d = DIMS[dim]; if (!d) return [];
    const m = {};
    games.forEach(g => { const k = d.key(g); if (!k) return; (m[k] = m[k] || []).push(g); });
    return Object.entries(m).map(([k, gs]) => ({ key: k, ...summary(gs) })).filter(r => r.n >= (minN || 1));
  }
  function leaves(games, top) {
    const m = {};
    games.forEach(g => g.f.filter(x => x[0] <= 9 && x[2] < 10).forEach(x => {
      const k = root.BTPinPal.pinsOf(x[4]).join('-'); if (!k) return;
      const o = m[k] = m[k] || { leave: k, n: 0, made: 0 }; o.n++; if (x[3] === 10) o.made++;
    }));
    return Object.values(m).sort((a, b) => b.n - a.n).slice(0, top || 12).map(o => ({ ...o, pct: Math.round(100 * o.made / o.n) }));
  }

  // ---------- Coach: what history says about tonight ----------
  // house: Game Day house name (matched loosely); lanes: "23-24"; bag: arsenal names in tonight's bag
  function houseKey(name) { return String(name || '').toLowerCase().replace(/[^a-z0-9]/g, ''); }
  function matchHouse(name) {
    const h = load(); if (!h || !name) return '';
    const k = houseKey(name);
    const names = [...new Set(h.games.map(g => g.h))];
    return names.find(n => houseKey(n) === k) || names.find(n => houseKey(n).startsWith(k) || k.startsWith(houseKey(n))) || '';
  }
  function insights(opts) {
    const h = load(); if (!h) return null;
    const house = matchHouse(opts.house); if (!house) return null;
    const G = filter({ house });
    if (G.length < 9) return null;
    const out = { house, n: G.length, lines: [], byGame: {} };
    const all = summary(G);
    out.lines.push(`📚 PinPal history at ${house}: ${G.length} games, ${all.avg} average, ${all.strike}% strikes, ${all.spare}% spares.`);
    // Game 1 → 3
    const gm = groupBy(G, 'gn', 6).filter(r => /Game [123]$/.test(r.key)).sort((a, b) => a.key.localeCompare(b.key));
    gm.forEach(r => { out.byGame[Number(r.key.slice(5))] = r.avg; });
    if (gm.length >= 2) {
      const g1 = gm[0], gl = gm[gm.length - 1], d = Math.round(gl.avg - g1.avg);
      out.transition = d;
      if (d <= -6) out.lines.push(`📉 Your ${gl.key.toLowerCase()} here averages ${Math.abs(d)} pins below game 1 (${gl.avg} vs ${g1.avg}). The lanes usually transition on you here: plan your first move early.`);
      else if (d >= 6) out.lines.push(`📈 You get better as the night goes here: ${gl.key.toLowerCase()} averages ${d} pins above game 1. Don't force game 1.`);
    }
    // Lanes
    if (opts.lanes) {
      const L = G.filter(g => g.lanes === opts.lanes);
      if (L.length >= 6) {
        const s = summary(L);
        const dd = Math.round(s.avg - all.avg);
        out.lines.push(`🛣️ On lanes ${opts.lanes}: ${L.length} games, ${s.avg} average (${Math.abs(dd) < 3 ? `about the same as your ${house} average` : `${dd > 0 ? '+' : ''}${dd} vs your ${house} average`}).`);
        const byStart = groupBy(L, 'start', 3);
        if (byStart.length === 2) { const [a, b] = byStart.sort((x, y) => y.avg - x.avg); if (a.avg - b.avg >= 6) out.lines.push(`   Starting on ${a.key}: ${a.avg} vs starting on ${b.key}: ${b.avg}.`); }
      }
    }
    // Balls: best history balls here, and how tonight's bag has done here
    const map = ballMap(opts.arsenal || []);
    const rev = {}; Object.entries(map).forEach(([pp, ar]) => { if (ar) (rev[ar] = rev[ar] || []).push(pp); });
    const byBall = groupBy(G, 'ball', 6).sort((a, b) => b.avg - a.avg);
    if (byBall.length) out.lines.push(`🎳 Best balls here (6+ games): ${byBall.slice(0, 3).map(r => `${r.key} ${r.avg} (${r.n})`).join(', ')}.`);
    const bag = (opts.bag || []).map(n => { const pps = rev[n] || []; const gs = G.filter(g => pps.includes(mainBall(g, h))); return { n, s: summary(gs) }; }).filter(x => x.s.n >= 3).sort((a, b) => b.s.avg - a.s.avg);
    if (bag.length) { out.lines.push(`🎒 Tonight's bag here before: ${bag.map(x => `${x.n} ${x.s.avg} (${x.s.n} games)`).join(', ')}.`); out.bestInBag = bag[0].n; }
    // Spares worth a heads-up
    // Single-pin spares: the most costly one (tries × misses) if it's below 80%.
    const lv = leaves(G, 60).filter(l => l.n >= 15 && !l.leave.includes('-')).map(l => ({ ...l, missed: l.n - l.made })).sort((a, b) => b.missed - a.missed)[0];
    if (lv && lv.pct < 80) { out.spare = lv; out.lines.push(`🎯 Spare to practice: the ${lv.leave}-pin. You've made ${lv.pct}% here (${lv.made} of ${lv.n}); missing about ${Math.round(lv.missed / G.length * 3 * 10) / 10} per 3-game night costs you roughly ${Math.round(lv.missed / G.length * 3 * 10)} pins a night.`); }
    try { if (opts.rows) { out.cond = byCondition({ house, rows: opts.rows, bowler: opts.bowler, sessions: opts.sessions }); } } catch (_e) {}
    return out;
  }
  // ---------- Lane conditions: what works for you when the lanes are fresh, transitioning, or burning ----------
  // Fresh = game 1 (freshest oil of the night). Transition = games 2–3. Burn = Game Day games where your reads
  // said the ball was hooking early / high (PinPal alone can't see burn). Looks at cover, core, layout, surface and
  // the balls themselves, at this house when there's enough, otherwise across all houses.
  const surfClass = (s) => { const t = String(s || '').toLowerCase(); if (/polish/.test(t)) return 'Polished'; const n = parseFloat(t); if (Number.isFinite(n)) return n >= 3000 ? '3000–4000 grit' : 'Sanded ≤2000'; if (/compound/.test(t)) return 'Compound'; return ''; };
  function traitOf(row, bowler) {
    const B = root.BT; if (!B || !row) return null;
    const cov = String(B.ballCover(row) || '').toLowerCase();
    const coreS = String(B.getField(row, ['Core'], '') || '').toLowerCase();
    let layout = ''; try { layout = { short: 'Short pin', long: 'Long pin', xlong: 'Very long pin', flare: 'High flare', control: 'Pin down', benchmark: 'Layout not entered' }[B.motionVector(row, bowler || {}).layoutType] || ''; } catch (_e) {}
    return {
      cover: /ure/.test(cov) ? 'Urethane' : /pearl/.test(cov) ? 'Pearl' : /hybrid/.test(cov) ? 'Hybrid' : /solid/.test(cov) ? 'Solid' : '',
      core: /asym/.test(coreS) ? 'Asym' : /sym/.test(coreS) ? 'Sym' : '',
      layout, surface: surfClass(B.ballSurface(row)),
    };
  }
  function byCondition(opts) {
    opts = opts || {};
    const h = load(); if (!h || !root.BT) return null;
    const rows = (opts.rows || []).filter(r => root.BT.ballName(r) && !root.BT.isRetired(r));
    if (!rows.length) return null;
    const byName = {}; rows.forEach(r => { byName[root.BT.ballName(r)] = { row: r, t: traitOf(r, opts.bowler) }; });
    const map = ballMap(rows.map(r => root.BT.ballName(r)));
    const house = opts.house ? matchHouse(opts.house) : '';
    const K = 6;
    const LBL = { cover: 'Cover', core: 'Core', layout: 'Layout', surface: 'Surface' };
    function analyze(games) {
      const tg = games.map(g => { const ar = map[mainBall(g, h)]; return ar && byName[ar] ? { g, ar, t: byName[ar].t } : null; }).filter(Boolean);
      if (tg.length < 15) return null;
      const base = summary(tg.map(x => x.g)).avg;
      const traits = [];
      for (const tr of ['cover', 'core', 'layout', 'surface']) {
        const m = {}; tg.forEach(x => { const k = x.t && x.t[tr]; if (k) (m[k] = m[k] || []).push(x.g); });
        const gr = Object.entries(m).filter(([, gs]) => gs.length >= 6).map(([k, gs]) => { const s = summary(gs); return { k, n: gs.length, avg: s.avg, strike: s.strike }; }).sort((a, b) => b.avg - a.avg);
        if (gr.length >= 2 && gr[0].avg - gr[gr.length - 1].avg >= 5) traits.push({ tr, label: LBL[tr], groups: gr });
      }
      const bm = {}; tg.forEach(x => { (bm[x.ar] = bm[x.ar] || []).push(x.g); });
      const balls = Object.entries(bm).filter(([, gs]) => gs.length >= 5).map(([n, gs]) => { const s = summary(gs); return { n, games: gs.length, avg: s.avg, strike: s.strike, score: (s.avg * gs.length + base * K) / (gs.length + K) }; }).sort((a, b) => b.score - a.score).slice(0, 3);
      return { n: tg.length, base, traits, balls };
    }
    const all = filter({});
    const pick = (fn) => { const hg = house ? all.filter(g => g.h === house && fn(g)) : []; const a = analyze(hg); if (a) return { scope: house, ...a }; const b = analyze(all.filter(fn)); return b ? { scope: 'all houses', ...b } : null; };
    const out = { house, fresh: pick(g => g.gn === 1), transition: pick(g => g.gn === 2), late: pick(g => g.gn >= 3), burn: null };
    // Burn from Game Day: games where 40%+ of tracked shots read early / high. Rated by strikes and pocket hits.
    try {
      const sess = (opts.sessions || []).filter(s => !house || matchHouse(s.house) === house || !s.house);
      const games = [];
      sess.forEach(s => { const by = {}; (s.shots || []).filter(x => x && x.type !== 'gameStart' && !x.isFill).forEach(x => { (by[x.gameNo || 1] = by[x.gameNo || 1] || []).push(x); }); Object.values(by).forEach(arr => games.push(arr)); });
      const isEarly = (x) => (Array.isArray(x.obs) && x.obs.includes('Too early')) || /high|Missed left/i.test(x.pocket || '');
      const isRead = (x) => isEarly(x) || (Array.isArray(x.obs) && x.obs.includes('Too long')) || /light|flush|Missed right/i.test(x.pocket || '');
      const burnShots = games.filter(arr => { const r = arr.filter(isRead); return r.length >= 6 && r.filter(isEarly).length / r.length >= 0.4; }).flat();
      if (burnShots.length >= 12) {
        const strike = (x) => (x.leaves || []).includes('Strike') || x.leaveTag === 'Strike';
        const bm = {}; burnShots.forEach(x => { if (x.ball) (bm[x.ball] = bm[x.ball] || []).push(x); });
        const balls = Object.entries(bm).filter(([, a]) => a.length >= 6).map(([n, a]) => ({ n, shots: a.length, strike: Math.round(100 * a.filter(strike).length / a.length), early: Math.round(100 * a.filter(isEarly).length / a.length) })).sort((a, b) => (b.strike - b.early / 2) - (a.strike - a.early / 2)).slice(0, 3);
        out.burn = { shots: burnShots.length, balls };
      }
    } catch (_e) {}
    return out;
  }
  // One line per condition, for Coach and the Game Plan.
  function conditionLines(bc) {
    if (!bc) return [];
    const t = (a) => a.traits.slice(0, 2).map(x => `<li>${x.groups[0].k} ${x.groups[0].avg} <span class="dim">vs</span> ${x.groups[x.groups.length - 1].k.toLowerCase()} ${x.groups[x.groups.length - 1].avg}</li>`).join('');
    const b = (a) => a.balls.length ? `<li><b>Best:</b> ${a.balls.map(x => `${x.n} ${x.avg} <span class="dim">(${x.games})</span>`).join(' · ')}</li>` : '';
    const sub = (a) => `<ul class="pl-sub">${t(a)}${b(a)}</ul>`;
    const L = [];
    if (bc.fresh) L.push(`🧪 <b>Fresh (game 1)</b>${bc.fresh.scope !== bc.house ? ' across all houses' : ''}${sub(bc.fresh)}`);
    if (bc.transition) L.push(`🔄 <b>Transition (game 2)</b>${bc.transition.scope !== bc.house ? ' across all houses' : ''}${sub(bc.transition)}`);
    // Burn from PinPal: game 3 is where the lanes are most worn on a league night.
    if (bc.late) L.push(`🔥 <b>Burn (game 3)</b>${bc.late.scope !== bc.house ? ' across all houses' : ''}${sub(bc.late)}`);
    // Sharper: Game Day games where the ball actually read early.
    if (bc.burn && bc.burn.balls.length) L.push(`🔥 <b>Reading early (Game Day)</b>: ${bc.burn.balls.map(x => `${x.n} ${x.strike}% strikes, ${x.early}% early (${x.shots} shots)`).join(', ')}.`);
    else if (!bc.late) L.push('🔥 <b>Burn</b>: not enough game 3s here yet. When the ball reads early in Game Day, tap <b>Early</b> (or High / Left of pocket) and Coach will learn what gets you through it.');
    return L;
  }

  // One ball's record (arsenal name) across history.
  function ballRecord(arsenalName, arsenal) {
    const h = load(); if (!h) return null;
    const map = ballMap(arsenal || [arsenalName]);
    const pps = Object.entries(map).filter(([, a]) => a === arsenalName).map(([p]) => p);
    if (!pps.length) return null;
    const G = filter({}).filter(g => pps.includes(mainBall(g, h)));
    if (!G.length) return { names: pps, n: 0 };
    const s = summary(G);
    const best = groupBy(G, 'house', 5).sort((a, b) => b.avg - a.avg)[0];
    return { names: pps, ...s, bestHouse: best ? `${best.key} (${best.avg}, ${best.n} games)` : '' };
  }

  // ---------- Game Day night vs PinPal: scores, and frames that don't agree ----------
  // A Game Day shot is the first ball of a frame. PinPal frames are 0-based (9 = 10th frame, 10/11 = fill racks).
  const ymd = (ms) => { const x = new Date(ms); const p = (n) => String(n).padStart(2, '0'); return `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}`; };
  function standingOf(shot) {
    const L = shot.leaves || [];
    if (L.includes('Strike') || L.includes('Brooklyn') || (!(shot.leavePins || []).length && !shot.leaveTag)) return [];
    if ((shot.leavePins || []).length) return shot.leavePins.map(Number).sort((a, b) => a - b);
    if (shot.leaveTag === 'Flat 10' || shot.leaveTag === 'Ringing 10') return [10];
    return [];
  }
  function reconcile(session, h) {
    h = h || load(); if (!h || !session || !session.house) return null;
    const hk = houseKey(session.house);
    const shots = (session.shots || []).filter(s => s && s.type !== 'gameStart' && Number.isFinite(Number(s.frame)));
    if (!shots.length) return null;
    const t0 = Math.min(...shots.map(s => s.at || session.savedAt)), t1 = session.savedAt || Math.max(...shots.map(s => s.at || 0));
    // League night can cross midnight: try the day the first shot was thrown, then the day it was saved.
    const days = [...new Set([ymd(t0), ymd(t1)])];
    let games = [];
    for (const d of days) { games = h.games.filter(g => g.d === d && g.done && (houseKey(g.h) === hk || houseKey(g.h).startsWith(hk) || hk.startsWith(houseKey(g.h)))); if (games.length) break; }
    if (!games.length) return null;
    games.sort((a, b) => (a.wk - b.wk) || (a.gn - b.gn));
    const gdGames = [...new Set(shots.map(s => Number(s.gameNo) || 1))].sort((a, b) => a - b);
    const mismatches = [];
    let compared = 0;
    gdGames.forEach((gno, i) => {
      const pg = games[i]; if (!pg) return;
      const mine = shots.filter(s => (Number(s.gameNo) || 1) === gno).sort((a, b) => (a.at || 0) - (b.at || 0));
      const fills = mine.filter(s => s.isFill);
      mine.forEach(s => {
        const fr = Number(s.frame);
        const idx = s.isFill ? 9 + fills.indexOf(s) + 1 : fr - 1;
        const pf = pg.f.find(x => x[0] === idx); if (!pf) return;
        const pp = BTPinPal.pinsOf(pf[4]);
        const gd = standingOf(s);
        compared++;
        if (pp.join('-') !== gd.join('-')) mismatches.push({ id: s.id, game: gno, frame: fr, fill: !!s.isFill, gd, pp });
      });
    });
    const scores = games.slice(0, Math.max(gdGames.length, 1)).map(g => g.s);
    return { date: games[0].d, scores, series: scores.reduce((a, b) => a + b, 0), compared, mismatches, checkedAt: Date.now() };
  }
  // Run the check on every saved Game Day night (after a PinPal import). Returns how many nights matched / disagree.
  function reconcileAll(sessions) {
    const h = load(); let matched = 0, off = 0;
    (sessions || []).forEach(s => {
      const r = reconcile(s, h); if (!r) return;
      s.pinpal = r; matched++;
      if (!Array.isArray(s.scores) || !s.scores.length) s.scores = r.scores;
      if (r.mismatches.length && !s.pinpalFixed) off++;
    });
    return { matched, off };
  }
  // Replace the first-ball pins Game Day has with PinPal's for the frames that disagree (keeps the old pins on the shot).
  function applyPinPalPins(session) {
    const r = session && session.pinpal; if (!r || !r.mismatches.length) return 0;
    let n = 0;
    r.mismatches.forEach(m => {
      const s = (session.shots || []).find(x => x && x.id === m.id); if (!s) return;
      s.ppWas = { leavePins: s.leavePins || [], leaves: s.leaves || [], leaveTag: s.leaveTag || '' };
      s.leavePins = m.pp.slice();
      s.leaveTag = m.pp.length ? '' : 'Strike';
      s.leaves = m.pp.length ? [m.pp.length === 1 ? String(m.pp[0]) : m.pp.join('-')] : ['Strike'];
      n++;
    });
    session.pinpalFixed = Date.now();
    r.mismatches = [];
    return n;
  }

  root.BTHistory = { KEY, load, save, clear, has, reconcile, reconcileAll, applyPinPalPins, filter, summary, groupBy, leaves, DIMS, ballUsed, mainBall, ballMap, setBallMap, insights, matchHouse, ballRecord, norm, byCondition, conditionLines };
})(typeof window !== 'undefined' ? window : globalThis);
