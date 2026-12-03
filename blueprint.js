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
    limits: ['I can’t create angle from deep inside: moving deeper costs me entry angle and carry.',
      'After a bad shot my reads stop: no reads and no changes off a bad shot.',
      'Too many ball choices can cloud a decision: every ball in the bag needs one job.'],
    rules: ['Play a fairly direct line with angle into the pocket.',
      'Pick balls that get down the lane and keep their energy.',
      'When the lane changes, change balls before depth: 2 boards deeper is my checkpoint.',
      'Spares first: T-Zone for the right side, same 10-pin line every time.',
      'One change, then judge it on the next 2 good shots.'],
    focus: ['10-pin and right-side spares.', 'Keep the ball in front of me instead of chasing deeper.'],
  };
  const load = () => { const o = BT().lsGet(KEY, null) || {}; Object.keys(DEFAULTS).forEach(k => { if (!Array.isArray(o[k])) o[k] = DEFAULTS[k].slice(); }); return o; };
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
      const r = o.sd / step, word = r <= 1.5 ? 'very repeatable' : r <= 2.5 ? 'repeatable' : 'varies';
      rows.push({ f, label, u, avg: o.avg.toFixed(dp), sd: o.sd.toFixed(dp), word, cls: r <= 1.5 ? 'ok' : r <= 2.5 ? 'mid' : 'bad', n: o.n }); });
    return rows.length ? { n: T.length, rows } : null;
  }

  function build() {
    const bw = BT().lsGet(BT().KEYS.BOWLER, {}) || {}, mine = load();
    const T = throws(120), rel = release(T);
    let season = null; try { season = root.BTSeason ? root.BTSeason.build(BT().lsGet(BT().KEYS.GAME_SESSIONS, []) || [], bw) : null; } catch (_e) {}
    return { mine, rel, season, bw };
  }

  function listEdit(key, items, ph) {
    return `<ul class="bp-l" data-k="${key}">${items.map((t, i) => `<li><span class="bp-t" contenteditable="true" data-i="${i}">${esc(t)}</span><button class="bp-x" data-i="${i}" aria-label="Remove">×</button></li>`).join('')}</ul>
      <button class="btn secondary bp-add" data-k="${key}" type="button">+ ${ph}</button>`;
  }

  function html(B) {
    const { mine, rel, season, bw } = B, ul = (a) => a.length ? `<ul class="bp-d">${a.map(x => `<li>${x}</li>`).join('')}</ul>` : '';
    const spd = bw.mphLine || bw.mph, rpm = bw.rpm;
    // 1. Who I am on the lane
    const who = rel ? `<table class="bp-rel"><thead><tr><th></th><th>Average</th><th>Shot to shot</th><th></th></tr></thead><tbody>${rel.rows.map(r => `<tr><td>${r.label}</td><td><b>${r.avg}</b> ${r.u}</td><td>±${r.sd}</td><td><span class="bp-chip ${r.cls}">${r.word}</span></td></tr>`).join('')}</tbody></table>
        <div class="small dim">${rel.n} Witsee throws with league balls, last 120 days. "Shot to shot" is the typical spread; "very repeatable" means it rarely moves enough to change the ball's reaction.</div>`
      : `<div class="small">${spd || rpm ? `From your Bowler profile: ${spd ? `<b>${esc(spd)} mph</b>` : ''}${spd && rpm ? ' · ' : ''}${rpm ? `<b>${esc(rpm)} rpm</b>` : ''}. ` : ''}Import Witsee files (Scores → Sensor) and this shows how repeatable each part of your release is.</div>`;
    // 2. Assets: your own + what the data says is going right
    const assetsData = [];
    if (rel) { const good = rel.rows.filter(r => r.cls === 'ok').map(r => r.label.toLowerCase()); if (good.length) assetsData.push(`<b>Repeatable release:</b> ${good.join(', ')} barely change from shot to shot. Build on it: your misses are small and predictable.`); }
    if (season && season.enough) assetsData.push(...(season.right || []).slice(0, 4));
    // 3. Limits: your own + what the data says keeps going wrong
    const limitsData = season && season.enough ? (season.wrong || []).slice(0, 4) : [];
    if (rel) { const loose = rel.rows.filter(r => r.cls === 'bad').map(r => r.label.toLowerCase()); if (loose.length) limitsData.unshift(`<b>Release:</b> ${loose.join(', ')} ${loose.length > 1 ? 'vary' : 'varies'} enough to change the reaction: one thing to steady.`); }
    // 5. Focus: your own + the season review's biggest pin-savers
    const work = season && season.enough ? (season.work || []).slice(0, 2).map(w => `${esc(w.t)}${w.pins ? ` <span class="dim">(~${w.pins} pins a night)</span>` : ''}`) : [];
    const sec = (n, t, sub, body) => `<div class="panel bp-sec"><h2><span class="bp-n">${n}</span>${t}</h2>${sub ? `<div class="small dim">${sub}</div>` : ''}${body}</div>`;
    const dataNote = season && season.enough ? `From ${season.nights} Game Day nights.` : 'Log 3 or more Game Day nights and your data fills in here.';
    return `<div class="panel"><h1 style="margin:0">My Game Blueprint</h1><div class="small">Play within your game: build on what you do well, play around what you can't change. The numbers update from your data; the words are yours. Tap any line to edit it.</div></div>
      ${sec(1, 'Who I am on the lane', 'Facts, not judgments.', who)}
      ${sec(2, 'My assets', dataNote, (assetsData.length ? `<div class="bp-h">What the data says</div>${ul(assetsData)}` : '') + `<div class="bp-h">In my words</div>${listEdit('assets', mine.assets, 'Add an asset')}`)}
      ${sec(3, 'My limits: play around them', 'Accept these; don’t fight them.', (limitsData.length ? `<div class="bp-h">What the data says</div>${ul(limitsData)}` : '') + `<div class="bp-h">In my words</div>${listEdit('limits', mine.limits, 'Add a limit')}`)}
      ${sec(4, 'How I score', 'A few rules. These stay the same week to week.', listEdit('rules', mine.rules, 'Add a rule'))}
      ${sec(5, 'Right now', 'One or two things, no more.', (work.length ? `<div class="bp-h">Biggest pin-savers in your data</div>${ul(work)}` : '') + `<div class="bp-h">My focus</div>${listEdit('focus', mine.focus, 'Add a focus')}`)}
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
