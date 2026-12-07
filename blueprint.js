/* My Game Blueprint: one page of who you are on the lane, what you do well, what to play around, how you score,
   and the one or two things to work on now. The numbers come from your data (Witsee throws, Game Day nights,
   the season review); the rules and notes are yours and stay the same week to week. */
(function (root) {
  const KEY = 'bt_blueprint_v1';
  const BT = () => root.BT;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const DEFAULTS = {
    assets: ['Game knowledge: I can read a lane and understand why a ball does what it does.',
      'My arsenal and my drill press: I can build the right matchup instead of hoping for it.'],
    limits: ['I score most comfortably from fairly direct angles: moving deeper needs evidence that it helps.',
      'Every shot is information; I change only when two good shots agree.',
      'Every ball in the bag has one job.'],
    ideal: ['Front of the lane: clean and predictable.', 'Midlane: controlled traction.', 'Breakpoint: predictable, not twitchy.',
      'Pin deck: strong continuation, little deflection.', 'Forgiving: a couple of boards either way still gets there.', 'Lets me swing freely without steering.'],
    rules: ['Play a fairly direct line with angle into the pocket.',
      'Pick balls that get down the lane and keep their energy.',
      'When hits go high, change to a cleaner, later ball before moving deeper.',
      'Spares first: T-Zone for the right side, same 10-pin line every time.',
      'One change, then judge it on the next 2 good shots.'],
    physical: ['Patient right shoulder, free arm swing.', 'No forced hand rotation: let it go naturally.'],
    strategy: ['10-pin and right-side spares.', 'Comfortable launch angle and a forgiving ball, not chasing deeper.'],
  };
  // Starting text from the first version: replaced with the new starting text only if you never edited it.
  const OLD = {
    limits: ['I can\u2019t create angle from deep inside: moving deeper costs me entry angle and carry.', 'After a bad shot my reads stop: no reads and no changes off a bad shot.', 'Too many ball choices can cloud a decision: every ball in the bag needs one job.'],
    rules: ['Play a fairly direct line with angle into the pocket.', 'Pick balls that get down the lane and keep their energy.', 'When the lane changes, change balls before depth: 2 boards deeper is my checkpoint.', 'Spares first: T-Zone for the right side, same 10-pin line every time.', 'One change, then judge it on the next 2 good shots.'],
    focus: ['10-pin and right-side spares.', 'Keep the ball in front of me instead of chasing deeper.'],
  };
  const same = (a, b) => Array.isArray(a) && a.length === b.length && a.every((x, i) => x === b[i]);
  const load = () => { const o = BT().lsGet(KEY, null) || {};
    ['limits', 'rules'].forEach(k => { if (same(o[k], OLD[k])) delete o[k]; });
    if (Array.isArray(o.focus)) { if (!same(o.focus, OLD.focus) && !Array.isArray(o.strategy)) o.strategy = o.focus; delete o.focus; } // your edited focus lines carry over as lane strategy
    Object.keys(DEFAULTS).forEach(k => { if (!Array.isArray(o[k])) o[k] = DEFAULTS[k].slice(); }); return o; };
  const save = (o) => BT().lsSet(KEY, o);

  // Every Witsee throw with a league ball (spare ball left out): sensor-only sessions plus shots matched on Game Day nights.
  function throws(sinceDays) {
    const since = Date.now() - (sinceDays || 120) * 864e5, out = [], seen = new Set();
    const spare = (b) => { try { return !!b && BT().isSpareBall(b); } catch (_e) { return false; } };
    const add = (x, ball) => { if (!x || !x.t || seen.has(x.t) || x.t < since || spare(ball)) return; seen.add(x.t); out.push(x); };
    try { (root.BTSensor ? root.BTSensor.sessions() : []).forEach(s => (s.throws || []).forEach(x => add(x, s.ball))); } catch (_e) {}
    (BT().lsGet(BT().KEYS.GAME_SESSIONS, []) || []).forEach(s => (s.shots || []).forEach(sh => { if (sh && sh.sensor) add(sh.sensor, sh.ball); }));
    return out;
  }

  // How repeatable each part of the release is: spread (1 standard deviation) against a step that's big enough to change the ball's reaction.
  const REL = [['speed', 'Speed', 'mph', 1, 0.3], ['rpm', 'Rev rate', 'rpm', 0, 10], ['tilt', 'Axis tilt', '°', 0, 3], ['rot', 'Axis rotation', '°', 0, 5]];
  function release(T) {
    if (!T.length || !root.BTSensor) return null;
    const S = root.BTSensor.stats(T), rows = [];
    REL.forEach(([f, label, u, dp, step]) => { const o = S[f]; if (!o || o.n < 8) return;
      const r = o.sd / step, word = r <= 1.5 ? 'small spread' : r <= 2.5 ? 'medium spread' : 'wide spread';
      rows.push({ f, label, u, avg: o.avg.toFixed(dp), sd: o.sd.toFixed(dp), word, cls: r <= 1.5 ? 'ok' : r <= 2.5 ? 'mid' : 'bad', n: o.n }); });
    return rows.length ? { n: T.length, rows } : null;
  }

  // Witsee release in game 1 vs game 3, from shots matched on Game Day nights: a fatigue check that needs no extra logging.
  function byGame() {
    const g = { 1: [], 3: [] };
    (BT().lsGet(BT().KEYS.GAME_SESSIONS, []) || []).forEach(s => (s.shots || []).forEach(sh => { if (!sh || !sh.sensor || sh.isFill) return; const n = Number(sh.gameNo); if (g[n]) g[n].push(sh.sensor); }));
    if (g[1].length < 8 || g[3].length < 8 || !root.BTSensor) return null;
    const a = root.BTSensor.stats(g[1]), b = root.BTSensor.stats(g[3]), rows = [];
    [['speed', 'Speed', 'mph', 1, 0.3], ['rpm', 'Rev rate', 'rpm', 0, 10]].forEach(([f, l, u, dp, step]) => { if (!a[f] || !b[f]) return; const d = b[f].avg - a[f].avg; rows.push({ l, u, g1: a[f].avg.toFixed(dp), g3: b[f].avg.toFixed(dp), d: (d > 0 ? '+' : d < 0 ? '−' : '±') + Math.abs(d).toFixed(dp), big: Math.abs(d) >= step }); });
    return { n1: g[1].length, n3: g[3].length, rows };
  }

  function build() {
    const bw = BT().lsGet(BT().KEYS.BOWLER, {}) || {}, mine = load();
    const T = throws(120), rel = release(T);
    let season = null; try { season = root.BTSeason ? root.BTSeason.build(BT().lsGet(BT().KEYS.GAME_SESSIONS, []) || [], bw) : null; } catch (_e) {}
    return { mine, rel, season, bw, gm: byGame() };
  }

  function listEdit(key, items, ph) {
    return `<ul class="bp-l" data-k="${key}">${items.map((t, i) => `<li><span class="bp-t" contenteditable="true" data-i="${i}">${esc(t)}</span><button class="bp-x" data-i="${i}" aria-label="Remove">×</button></li>`).join('')}</ul>
      <button class="btn secondary bp-add" data-k="${key}" type="button">+ ${ph}</button>`;
  }

  function html(B) {
    const { mine, rel, season, bw, gm } = B, ul = (a) => a.length ? `<ul class="bp-d">${a.map(x => `<li>${x}</li>`).join('')}</ul>` : '';
    const spd = bw.mphLine || bw.mph, rpm = bw.rpm;
    // 1. Who I am on the lane
    const who = rel ? `<table class="bp-rel"><thead><tr><th></th><th>Average</th><th>Shot to shot</th><th></th></tr></thead><tbody>${rel.rows.map(r => `<tr><td>${r.label}</td><td><b>${r.avg}</b> ${r.u}</td><td>±${r.sd}</td><td><span class="bp-chip ${r.cls}">${r.word}</span></td></tr>`).join('')}</tbody></table>
        <div class="small dim">${rel.n} Witsee throws with league balls, last 120 days. "Shot to shot" is the typical spread (one standard deviation). A small spread rarely moves enough to change the ball's reaction; it's a guide, not a standard grade. What this doesn't measure yet: your launch direction and where the ball actually crosses the arrows.</div>`
      : `<div class="small">${spd || rpm ? `From your Bowler profile: ${spd ? `<b>${esc(spd)} mph</b>` : ''}${spd && rpm ? ' · ' : ''}${rpm ? `<b>${esc(rpm)} rpm</b>` : ''}. ` : ''}Import Witsee files (Scores → Sensor) and this shows how repeatable each part of your release is.</div>`;
    // 2. Assets: your own + what the data says is going right
    const assetsData = [];
    if (rel) { const good = rel.rows.filter(r => r.cls === 'ok').map(r => r.label.toLowerCase()); if (good.length) assetsData.push(`<b>Repeatable release:</b> ${good.join(', ')} barely change from shot to shot. Build on it.`); }
    if (season && season.enough) assetsData.push(...(season.right || []).slice(0, 4));
    // 3. Limits: your own + what the data says keeps going wrong
    const limitsData = season && season.enough ? (season.wrong || []).slice(0, 4) : [];
    if (rel) { const loose = rel.rows.filter(r => r.cls === 'bad').map(r => r.label.toLowerCase()); if (loose.length) limitsData.unshift(`<b>Release:</b> ${loose.join(', ')} ${loose.length > 1 ? 'vary' : 'varies'} enough to change the reaction: one thing to steady.`); }
    // Carry by where the ball hits: the biggest scoring lever is often which side of the pocket you miss to.
    let carry = '';
    if (season && season.enough && season.byType) { const T = season.byType, pc = (a, b) => b ? Math.round(100 * a / b) : null, rowsC = ['high', 'flush', 'light'].filter(k => T[k] && T[k].n);
      if (rowsC.length) { const hi = T.high && T.high.n >= 10 ? pc(T.high.x, T.high.n) : null, li = T.light && T.light.n >= 10 ? pc(T.light.x, T.light.n) : null;
        carry = `<div class="bp-h">Carry by where it hits (good shots)</div><table class="bp-rel"><tbody>${rowsC.map(k => `<tr><td>${k[0].toUpperCase() + k.slice(1)}</td><td><b>${pc(T[k].x, T[k].n)}%</b> strike</td><td class="dim">${T[k].x} of ${T[k].n}</td></tr>`).join('')}</tbody></table>`
          + (hi != null && li != null && li >= hi + 15 ? `<div class="small">Light hits strike far more than high ones for you: a light miss is the better miss. When hits go high, go cleaner and later before moving deeper.</div>` : hi != null && li != null && hi >= li + 15 ? `<div class="small">High hits carry better than light ones for you: when hits go light, a stronger, earlier ball before moving.</div>` : ''); } }
    const fat = gm && gm.rows.length ? `<div class="bp-h">Release in game 1 vs game 3 (fatigue check)</div><table class="bp-rel"><thead><tr><th></th><th>Game 1</th><th>Game 3</th><th></th></tr></thead><tbody>${gm.rows.map(r => `<tr><td>${r.l}</td><td>${r.g1} ${r.u}</td><td>${r.g3} ${r.u}</td><td>${r.d}</td></tr>`).join('')}</tbody></table>
      <div class="small">${gm.rows.some(r => r.big) ? 'Your release changes by game 3: fatigue may be part of the game-3 drop.' : 'Your release holds steady into game 3: the game-3 drop is more likely the lane or the matchup than your body.'} <span class="dim">${gm.n1} and ${gm.n3} Witsee-matched shots.</span></div>` : '';
    // 5. Focus: your own + the season review's biggest pin-savers
    const work = season && season.enough ? (season.work || []).slice(0, 2).map(w => `${esc(w.t)}${w.pins ? ` <span class="dim">(~${w.pins} pins a night; an opportunity, not a promise)</span>` : ''}`) : [];
    const sec = (n, t, sub, body) => `<div class="panel bp-sec"><h2><span class="bp-n">${n}</span>${t}</h2>${sub ? `<div class="small dim">${sub}</div>` : ''}${body}</div>`;
    const dataNote = season && season.enough ? `From ${season.nights} Game Day nights.` : 'Log 3 or more Game Day nights and your data fills in here.';
    return `<div class="panel"><h1 style="margin:0">My Game Blueprint</h1><div class="small">Play within my natural game: build on my strengths, understand my variations, learn from what I actually see. The numbers update from your data; the words are yours and change only when you change them. Tap any line to edit it.</div>
      <div class="bp-h">How this app thinks</div>
      <div class="small"><b>Observe → Understand → Match up → Execute → Learn.</b></div>
      <ul class="bp-d small">
        <li><b>Mo Pinel (match up):</b> put your feet in the right spot with the right ball in your hands.</li>
        <li><b>Rick Benoit (friction):</b> you can't change directions in the mud. Know where the ball can turn.</li>
        <li><b>Brad Angelo (observe):</b> your best ball is your eyeball. The data supports your eyes; it doesn't replace them.</li>
        <li>A bad score isn't automatically a bad shot, and a good shot can still miss a bad matchup. Watch both the lane and yourself.</li>
      </ul></div>
      ${sec(1, 'Who I am on the lane', 'Facts, not judgments.', who)}
      ${sec(2, 'My assets', dataNote, (assetsData.length ? `<div class="bp-h">What the data says</div>${ul(assetsData)}` : '') + `<div class="bp-h">In my words</div>${listEdit('assets', mine.assets, 'Add an asset')}`)}
      ${sec(3, 'My current challenges', 'Some may be temporary. Work with them, and keep testing them.', (limitsData.length ? `<div class="bp-h">What the data says</div>${ul(limitsData)}` : '') + carry + fat + `<div class="bp-h">In my words</div>${listEdit('limits', mine.limits, 'Add a challenge')}`)}
      ${sec(4, 'My ideal ball reaction', 'The motion that lets me bowl my best. Pick equipment for this, not just history.', listEdit('ideal', mine.ideal, 'Add a line'))}
      ${sec(5, 'How I score', 'A few rules. These stay the same week to week.', listEdit('rules', mine.rules, 'Add a rule'))}
      ${sec(6, 'Right now', 'One or two things each, no more.', (work.length ? `<div class="bp-h">Biggest pin-savers in your data</div>${ul(work)}` : '') + `<div class="bp-h">Physical</div>${listEdit('physical', mine.physical, 'Add a physical focus')}<div class="bp-h">Lane strategy</div>${listEdit('strategy', mine.strategy, 'Add a strategy focus')}`)}
      <div class="panel no-print" style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn secondary" id="bpPrint" type="button">Print / save as PDF</button><button class="btn secondary" id="bpReset" type="button">Reset my words to the starting text</button></div>`;
  }

  function render(box) {
    if (!box) return;
    box.innerHTML = html(build());
    const mine = load();
    box.querySelectorAll('.bp-l').forEach(ulEl => { const k = ulEl.dataset.k;
      ulEl.querySelectorAll('.bp-t').forEach(el => el.addEventListener('blur', () => { const t = el.textContent.trim(), i = +el.dataset.i; if (t) mine[k][i] = t; else mine[k].splice(i, 1); save(mine); render(box); }));
      ulEl.querySelectorAll('.bp-x').forEach(b => b.addEventListener('click', () => { mine[k].splice(+b.dataset.i, 1); save(mine); render(box); })); });
    box.querySelectorAll('.bp-add').forEach(b => b.addEventListener('click', () => { const k = b.dataset.k; mine[k].push('New line: tap to edit'); save(mine); render(box);
      const last = box.querySelector(`.bp-l[data-k="${k}"] li:last-child .bp-t`); if (last) { last.focus(); try { document.getSelection().selectAllChildren(last); } catch (_e) {} } }));
    const p = box.querySelector('#bpPrint'); if (p) p.onclick = () => window.print();
    const r = box.querySelector('#bpReset'); if (r) r.onclick = () => { if (confirm('Put your words back to the starting text? The data parts don’t change.')) { BT().lsSet(KEY, null); render(box); } };
  }

  root.BTBlueprint = { build, render, throws, release, DEFAULTS };
})(typeof window !== 'undefined' ? window : globalThis);
