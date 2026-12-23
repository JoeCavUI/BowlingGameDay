/* 🔮 What-if ball (Arsenal): how might a ball (often a new one, or a new layout) do at each house?
   Not a physics simulation. It looks for YOUR balls most like it (same core type, close RG / differential, cover, surface, pin, buffer)
   and asks how they struck at each house compared with your own strike rate THAT season, recent seasons weighted most.
   Split by stage: fresh (game 1, frames 1-5), transition (rest of game 1 + game 2), burned (game 3+).
   No close match → "untested matchup" (no number). The ball's own results phase in as it's thrown (n / (n + 60)).
   Game Day nights replace the PinPal games from the same house and date (no double counting). Exposes window.BTWhatIf. */
(function (root) {
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const num = (v) => { const x = parseFloat(String(v == null ? '' : v).replace(/[^0-9.\-]/g, '')); return Number.isFinite(x) ? x : null; };
  const hk = (h) => String(h || '').toLowerCase().replace(/\s+lanes?\s*$/, '').replace(/[^a-z0-9]+/g, '');
  const season = (d) => { const t = new Date(typeof d === 'number' ? d : String(d) + 'T12:00:00'); return t.getFullYear() - (t.getMonth() < 7 ? 1 : 0); };
  const stageOf = (gn, fr) => (Number(gn) || 1) >= 3 ? 'burned' : (Number(gn) || 1) === 1 && fr <= 4 ? 'fresh' : 'transition';

  function specRows() { const B = root.BT; try { return B.withCustomBalls(((B.lsGet(B.KEYS.CSV_CACHE, null) || {}).rows) || []); } catch (_e) { return []; } }
  function specOf(r) { if (!r) return null; const B = root.BT;
    return { n: B.ballName(r), sym: /^sym/i.test(String(r.Core || '')), asym: /asym/i.test(String(r.Core || '')), rg: num(r.RG), diff: num(r.Diff),
      cover: String(r.Cover || '').toLowerCase(), polished: /polish|compound|shine|factory|crown/i.test(String(r.Surface || '')), surface: String(r.Surface || ''),
      pin: num(r['PAP#1']) || num(r.PAP), psa: num(r['PSA#1']), buf: num(r['Val#1']), val: num(r.Val) }; }
  // Distance between two balls (0 = twin). Different core type = no match at all.
  function sim(a, b) {
    if (!a || !b || a.sym !== b.sym) return 0;
    let d = 0;
    d += a.rg != null && b.rg != null ? Math.abs(a.rg - b.rg) / 0.02 : 1;
    d += a.diff != null && b.diff != null ? Math.abs(a.diff - b.diff) / 0.01 : 1;
    const cv = (c) => /solid/.test(c) ? 'solid' : /pearl/.test(c) ? 'pearl' : /hyb/.test(c) ? 'hybrid' : /ureth/.test(c) ? 'urethane' : c;
    d += cv(a.cover) === cv(b.cover) ? 0 : 1;
    d += a.polished === b.polished ? 0 : 1;
    d += a.pin != null && b.pin != null ? Math.abs(a.pin - b.pin) / 1.0 : 1;
    d += a.buf != null && b.buf != null ? Math.abs(a.buf - b.buf) / 1.5 : 0.5;
    return Math.exp(-d);
  }

  // Every first ball, both sources: { ball, house, season, stage, x }.
  function shots() {
    const B = root.BT, out = [], gdKeys = new Set();
    const day = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
    let S = []; try { S = B.lsGet(B.KEYS.GAME_SESSIONS, []) || []; } catch (_e) {}
    S.forEach(s0 => { const A = ((s0 && s0.shots) || []).filter(z => z && z.type !== 'gameStart' && !z.isFill && !(Number(z.shotNo) >= 2) && z.ball && z.at);
      if (!A.length) return; gdKeys.add(hk(s0.house) + '|' + day(A[0].at));
      const fno = {}; A.sort((a, z) => a.at - z.at).forEach(z => { const g = Number(z.gameNo) || 1; fno[g] = (fno[g] || 0) + 1;
        const L = z.leaves || [], x = L.includes('Strike') || L.includes('Brooklyn') || z.leaveTag === 'Strike';
        out.push({ ball: z.ball, house: hk(s0.house), season: season(z.at), stage: stageOf(g, fno[g] - 1), x: x ? 1 : 0, gd: true }); }); });
    try { const H = root.BTHistory && root.BTHistory.load(); if (H && H.games) { let map = {}; try { map = root.BTHistory.ballMap(specRows().map(r => B.ballName(r))); } catch (_e) {}
      H.games.forEach(g => { if (gdKeys.has(hk(g.h) + '|' + g.d)) return; (g.f || []).filter(x => x[0] <= 9 && x[1] >= 0).forEach(x => { const pp = H.balls[x[1]]; const nm = map[pp] || pp;
        out.push({ ball: nm, house: hk(g.h), season: season(g.d), stage: stageOf(g.gn, x[0]), x: x[2] === 10 ? 1 : 0, gd: false }); }); }); } } catch (_e) {}
    return out;
  }

  function run(ballName) {
    const rows = specRows(), specs = rows.map(specOf).filter(o => o && o.n), T = specs.find(o => o.n === ballName); if (!T) return { error: 'No specs for that ball in your arsenal.' };
    const all = shots(), nowS = season(Date.now());
    const base = {}; all.forEach(s => { const k = s.season; base[k] = base[k] || [0, 0]; base[k][0] += s.x; base[k][1]++; });
    const simOf = {}; specs.forEach(o => { if (o.n !== T.n) simOf[o.n] = sim(T, o); });
    const houses = {}; all.forEach(s => { if (s.house) houses[s.house] = (houses[s.house] || 0) + 1; });
    const nameOf = {}; try { (root.BT.lsGet(root.BT.KEYS.GAME_SESSIONS, []) || []).forEach(s0 => { if (s0 && s0.house) nameOf[hk(s0.house)] = String(s0.house).trim(); }); } catch (_e) {}
    try { const HH = root.BTHistory && root.BTHistory.load(); ((HH && HH.games) || []).forEach(g => { const k = hk(g.h); if (k && !nameOf[k]) nameOf[k] = String(g.h).trim(); }); } catch (_e) {}
    const H = Object.entries(houses).filter(([, n]) => n >= 300).sort((a, z) => z[1] - a[1]).map(([h]) => h).slice(0, 8);
    const res = H.map(h => {
      const one = (stage) => { const grp = {}; all.filter(s => s.house === h && (!stage || s.stage === stage)).forEach(s => { const k = s.ball + '|' + s.season; (grp[k] = grp[k] || { ball: s.ball, season: s.season, x: 0, n: 0 }); grp[k].x += s.x; grp[k].n++; });
        let num0 = 0, den = 0; const used = [];
        Object.values(grp).forEach(o => { if (o.ball === T.n || o.n < 12) return; const sm = simOf[o.ball] || 0; if (sm < 0.05) return; const b = base[o.season]; if (!b || b[1] < 200) return;
          const rel = o.x / o.n - b[0] / b[1], w = sm * Math.sqrt(o.n) * Math.pow(0.5, Math.max(0, nowS - o.season) / 2); num0 += w * rel; den += w; used.push({ ball: o.ball, season: o.season, n: o.n, rel, sm, w }); });
        // The ball itself, against your season, phased in by sample.
        const own = Object.values(grp).filter(o => o.ball === T.n); const on = own.reduce((t, o) => t + o.n, 0);
        const orel = on ? own.reduce((t, o) => { const b = base[o.season]; return t + (b ? (o.x - o.n * b[0] / b[1]) : 0); }, 0) / on : null;
        const sEst = den >= 0.5 ? num0 / den : null, k = on / (on + 60);
        const est = sEst == null && orel == null ? null : sEst == null ? (on >= 20 ? orel : null) : orel == null ? sEst : (1 - k) * sEst + k * orel;
        const conf = den + on / 30 >= 3 ? 'good' : den + on / 30 >= 1.5 ? 'medium' : den >= 0.5 || on >= 20 ? 'low' : 'none';
        used.sort((a, z) => z.w - a.w); return { est, conf, used: used.slice(0, 3), own: on }; };
      return { house: nameOf[h] || h, all: one(''), fresh: one('fresh'), trans: one('transition'), burned: one('burned') }; });
    return { T, res, theory: theory(T) };
  }

  // Theory from the specs (not measured): what the cover, surface and layout should do.
  function theory(T) {
    const t = [];
    t.push(['Front-lane clearance', T.polished && (T.rg || 2.5) >= 2.52 ? 'good (polished, higher RG)' : T.polished ? 'good (polished)' : /solid/.test(T.cover) ? 'reads early (sanded solid)' : 'medium']);
    t.push(['Midlane traction', /solid/.test(T.cover) && !T.polished ? 'strong' : /pearl/.test(T.cover) && T.polished ? 'light' : 'medium']);
    t.push(['Flare / downlane', T.pin == null ? 'unknown (layout not entered)' : T.pin >= 2.75 && T.pin <= 4.5 ? `strong (${T.pin}" pin, near max flare)` : T.pin > 5.5 ? `low (${T.pin}" pin, long)` : T.pin < 2 ? `low (${T.pin}" pin, very short)` : `medium-strong (${T.pin}" pin)`]);
    t.push(['Transition (pin buffer)', T.buf == null ? (T.val != null ? `VAL ${T.val}°` : 'unknown') : T.buf < 2 ? `quick, angular (${T.buf}")` : T.buf <= 3 ? `progressive (${T.buf}")` : `smooth, early roll (${T.buf}")`]);
    t.push(['Over/under risk', T.polished && T.pin != null && T.pin <= 4.5 ? 'higher on short / dry patterns' : 'normal']);
    return t;
  }

  function html(R) {
    if (!R) return ''; if (R.error) return `<div class="small dim">${esc(R.error)}</div>`;
    const f = (v) => v == null ? '–' : `${v >= 0 ? '+' : '−'}${Math.abs(Math.round(v * 100))}`;
    const cl = (c) => c === 'good' ? '🟢 good' : c === 'medium' ? '🟡 medium' : c === 'low' ? '🟠 low' : '⚪ untested';
    const rows = R.res.map(r => { const a = r.all;
      const by = a.used.length ? `<div class="small dim">${a.est == null ? 'Closest, not close enough: ' : 'Like: '}${a.used.map(u => `${esc(u.ball)} ${u.season}–${String(u.season + 1).slice(2)} (${u.n} shots, ${f(u.rel)})`).join(' · ')}${a.own ? ` · its own: ${a.own} shots` : ''}</div>` : (a.own ? `<div class="small dim">Its own: ${a.own} shots</div>` : '');
      return `<div style="padding:6px 0;border-bottom:1px solid rgba(127,127,127,.2)"><div><b>${esc(r.house)}</b>: ${a.est == null ? '<b>untested matchup</b> (nothing close enough to compare)' : `<b>${f(a.est)} strike pts</b> vs your season`} · ${cl(a.conf)}</div>
        ${a.est == null ? '' : `<div class="small" style="opacity:1">Fresh ${f(r.fresh.est)} · Transition ${f(r.trans.est)} · Burned ${f(r.burned.est)}</div>`}${by}</div>`; }).join('');
    const th = `<div style="margin-top:8px"><b>Theory from the specs</b> <span class="small dim">(not measured)</span><div class="small" style="opacity:1">${R.theory.map(([k, v]) => `${k}: <b>${esc(v)}</b>`).join(' · ')}</div></div>`;
    return `<div class="small" style="margin-top:4px">📐 ${esc(R.T.sym ? 'Symmetric' : 'Asymmetric')} · RG ${R.T.rg ?? '–'} / ${R.T.diff ?? '–'} · ${esc(R.T.cover || '–')} ${esc(R.T.surface || '')}${R.T.pin ? ` · pin ${R.T.pin}"` : ''}${R.T.buf ? ` · buffer ${R.T.buf}"` : ''}</div>${rows}${th}
      <div class="small dim" style="margin-top:6px">Estimate, not a simulation: your balls most like it (same core type, similar specs and layout), their strike rate at each house vs your own strike rate that season, recent seasons counted most. Its own results take over as you throw it. Pocket, carry and forgiveness come from 🛟 and Ball scores once it has Game Day shots.</div>`;
  }

  root.BTWhatIf = { run, html, sim, specOf };
})(window);
