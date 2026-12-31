/* 📡 Ball sensor data (Witsee and similar CSV exports).
   - Reads a sensor CSV by column name, so other sensors can be added by listing their headers below.
   - Matches each throw to the shot you logged with the same ball, in order, by time.
   - Builds the sensor part of the night review: averages and spread, game by game, strikes vs the rest,
     your feel vs the sensor, how your release drifted, and your PAP.
   Nothing here predicts scores: it reports what the sensor measured. */
(function () {
  'use strict';

  const SESS_KEY = 'bt_sensor_sessions_v1';   // sensor-only nights (practice, or nights not logged in Game Day); kept out of league stats
  const MAP_KEY = 'bt_sensor_ballmap_v1';      // { "name in the sensor app": "ball name in your arsenal" }
  const PREF_KEY = 'bt_sensor_pref_v1';        // { on, ball } remembered from night to night

  // Column names as each sensor writes them (lower case, spaces and symbols removed before matching).
  const COLS = {
    t:        ['throwmadeatutc', 'throwmadeat', 'createdatutc', 'createdat', 'timestamp', 'time', 'datetime', 'date'],
    n:        ['thrownumber', 'throw', 'shot', 'shotnumber'],
    rpm:      ['releaserpm', 'revrate', 'rpm', 'revs'],
    speed:    ['ballreleasespeedmph', 'releasespeedmph', 'releasespeed', 'ballspeed', 'speedmph', 'speed'],
    avgSpeed: ['ballaveragespeedmph', 'averagespeedmph', 'avgspeed', 'averagespeed'],
    rot:      ['axisrotation', 'rotation'],
    tilt:     ['axistilt', 'tilt'],
    loft:     ['loftft', 'loft'],
    loftAng:  ['loftangle'],
    bounce:   ['totalbounceft', 'bounce'],
    swing:    ['swingheightft', 'swingheight'],
    relH:     ['releaseheightft', 'releaseheight'],
    skid:     ['skiddistanceft', 'skid'],
    hook:     ['hookdistanceft', 'hook'],
    roll:     ['rolldistanceft', 'roll'],
    // Newer Witsee files: timing (seconds) and release reversal
    push:     ['pushawaytimes', 'pushawaytime'],
    backT:    ['backswingtimes', 'backswingtime'],
    down:     ['downswingtimes', 'downswingtime'],
    appr:     ['approachtimes', 'approachtime'],
    revr:     ['releasereversal'],
    flare:    ['trackflare', 'flare'],
    hole:     ['sensorhole'],
    sensor:   ['sensorname', 'sensor'],
    ball:     ['userballname', 'ballname', 'ball'],
    papR:     ['paprightmm', 'paphorizontalmm'],
    papD:     ['papdownmm', 'papverticalmm'],
    notes:    ['notes'],
    pins:     ['pinsstanding'],
    spare:    ['isspare'],
    foul:     ['isfoul'],
  };
  const NUM = ['n', 'rpm', 'speed', 'avgSpeed', 'rot', 'tilt', 'loft', 'loftAng', 'bounce', 'swing', 'relH', 'skid', 'hook', 'roll', 'flare', 'papR', 'papD', 'push', 'backT', 'down', 'appr', 'revr'];

  // What each number is called on screen, its unit, how to print it, and how big a change is worth mentioning.
  const M = {
    speed: { label: 'Release speed', unit: 'mph', dp: 1, step: 0.3 },
    rpm:   { label: 'Rev rate', unit: 'rpm', dp: 0, step: 10 },
    rot:   { label: 'Axis rotation', unit: '°', dp: 0, step: 5 },
    tilt:  { label: 'Axis tilt', unit: '°', dp: 0, step: 3 },
    loft:  { label: 'Loft', unit: 'ft', dp: 1, step: 0.4 },
    swing: { label: 'Swing height', unit: 'ft', dp: 1, step: 0.2 },
    skid:  { label: 'Skid', unit: 'ft', dp: 0, step: 2 },
    hook:  { label: 'Hook', unit: 'ft', dp: 0, step: 2 },
    roll:  { label: 'Roll', unit: 'ft', dp: 1, step: 2 },
    relH:  { label: 'Release height', unit: 'ft', dp: 2, step: 0.1 },
    loftAng: { label: 'Loft angle', unit: '°', dp: 0, step: 3 },
    push:  { label: 'Pushaway time', unit: 's', dp: 2, step: 0.12 },
    backT: { label: 'Backswing time', unit: 's', dp: 2, step: 0.03 },
    down:  { label: 'Downswing time', unit: 's', dp: 2, step: 0.03 },
    appr:  { label: 'Approach time', unit: 's', dp: 2, step: 0.15 },
    papO:  { label: 'PAP over', unit: 'in', dp: 2, step: 0.125 },
    papU:  { label: 'PAP up', unit: 'in', dp: 2, step: 0.125 },
  };
  const SHOW = ['speed', 'rpm', 'rot', 'tilt', 'loft', 'skid', 'hook', 'roll'];

  const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (_e) { return d; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (_e) { return false; } };
  const esc = (t) => String(t ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const key = (h) => String(h || '').toLowerCase().replace(/[^a-z0-9]/g, '');

  // ---------- CSV ----------
  function splitCSV(text) {
    const rows = []; let row = [], cur = '', q = false;
    const s = String(text || '').replace(/^﻿/, '');
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (q) { if (c === '"') { if (s[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; continue; }
      if (c === '"') q = true;
      else if (c === ',') { row.push(cur); cur = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && s[i + 1] === '\n') i++; row.push(cur); cur = ''; if (row.some(x => x.trim() !== '')) rows.push(row); row = []; }
      else cur += c;
    }
    row.push(cur); if (row.some(x => x.trim() !== '')) rows.push(row);
    return rows;
  }

  // Returns { throws, found: [field names found], missing, sensorName, ballName } or { error }
  function parse(text) {
    const rows = splitCSV(text);
    if (rows.length < 2) return { error: 'That file has no throws in it.' };
    const head = rows[0].map(key), idx = {};
    Object.entries(COLS).forEach(([f, names]) => { const i = names.map(n => head.indexOf(n)).find(i => i >= 0); if (i != null && i >= 0) idx[f] = i; });
    if (idx.t == null || (idx.speed == null && idx.rpm == null)) return { error: "This doesn't look like a sensor file: it needs a time column and speed or rev rate." };
    const tcI = ['createdatutc', 'createdat'].map(n => head.indexOf(n)).find(i => i >= 0) ?? -1;
    const throws = [];
    rows.slice(1).forEach((r, k) => {
      const o = {};
      Object.entries(idx).forEach(([f, i]) => { const v = (r[i] ?? '').trim(); o[f] = NUM.includes(f) ? (v === '' || isNaN(Number(v)) ? null : Number(v)) : v; });
      // Throw time = when you threw it (ThrowMadeAt). CreatedAt is when it reached the phone: minutes later if the sensor lost the phone.
      if (!o.t && tcI >= 0) o.t = (r[tcI] ?? '').trim();
      let t = Date.parse(o.t); if (!isFinite(t) && /^\d{9,13}$/.test(String(o.t))) t = Number(o.t) * (String(o.t).length <= 10 ? 1000 : 1);
      if (!isFinite(t)) return;
      o.t = t; if (o.n == null) o.n = k + 1;
      // PAP from millimetres to inches: over = right of the grip for a righty, up = toward the fingers (the file counts down).
      if (o.papR != null) o.papO = o.papR / 25.4;
      if (o.papD != null) o.papU = -o.papD / 25.4;
      if (o.speed != null && o.speed < 8) return; // a misread throw (e.g. 1.8 mph, 127° rotation): left out
      o.spare = /^true|1|yes$/i.test(String(o.spare || ''));
      o.foul = /^true|1|yes$/i.test(String(o.foul || ''));
      throws.push(o);
    });
    if (!throws.length) return { error: 'No throws with a time on them were found.' };
    throws.sort((a, b) => a.t - b.t);
    const most = (f) => { const c = {}; throws.forEach(x => { if (x[f]) c[x[f]] = (c[x[f]] || 0) + 1; }); return Object.entries(c).sort((a, b) => b[1] - a[1]).map(e => e[0])[0] || ''; };
    // 🔁 Ball switch: the PAP is measured from the sensor's hole, so moving the sensor to another ball makes the PAP jump (2"+) and stay.
    const segs = []; { let a = 0; const P = throws.map(x => x.papO);
      for (let i = 1; i < throws.length; i++) { if (P[i] == null) continue; const cur = P.slice(Math.max(a, i - 2), i).filter(v => v != null); if (!cur.length) continue; const m = cur.reduce((x, y) => x + y, 0) / cur.length;
        const nx = P.slice(i + 1, i + 2).filter(v => v != null); if (Math.abs(P[i] - m) >= 2 && (!nx.length || Math.abs(nx[0] - m) >= 2)) { segs.push({ a, b: i - 1 }); a = i; } }
      segs.push({ a, b: throws.length - 1 }); }
    return { throws, found: Object.keys(idx), sensorName: most('sensor'), ballName: most('ball'), hole: most('hole'), segs: segs.length > 1 ? segs : null };
  }

  // ---------- numbers ----------
  const vals = (T, f) => T.map(x => x[f]).filter(v => v != null && isFinite(v));
  const mean = (a) => a.length ? a.reduce((s, v) => s + v, 0) / a.length : null;
  const sd = (a) => { if (a.length < 2) return null; const m = mean(a); return Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / (a.length - 1)); };
  const median = (a) => { if (!a.length) return null; const b = a.slice().sort((x, y) => x - y), h = b.length >> 1; return b.length % 2 ? b[h] : (b[h - 1] + b[h]) / 2; };
  function stats(T) {
    const o = { n: T.length };
    Object.keys(M).forEach(f => { const a = vals(T, f); if (a.length) o[f] = { avg: mean(a), sd: sd(a), min: Math.min(...a), max: Math.max(...a), n: a.length }; });
    return o;
  }
  const U = (f) => M[f] ? (M[f].unit === '°' ? '°' : ' ' + M[f].unit) : '';
  const fmt = (f, v) => v == null || !isFinite(v) ? '—' : (M[f] ? v.toFixed(M[f].dp) : String(v));
  const signed = (f, v) => (v > 0 ? '+' : v < 0 ? '−' : '±') + fmt(f, Math.abs(v));
  function frac(inches) { // 5.02 → 5"; 0.31 → 5/16"
    if (inches == null || !isFinite(inches)) return '—';
    const neg = inches < 0, x = Math.abs(inches); let w = Math.floor(x), n = Math.round((x - w) * 16);
    if (n === 16) { w++; n = 0; }
    let d = 16; while (n && n % 2 === 0) { n /= 2; d /= 2; }
    return (neg ? '−' : '') + (w ? w : '') + (n ? (w ? ' ' : '') + n + '/' + d : (w ? '' : '0')) + '"';
  }

  // Bullet list of what changed between two groups of throws (only changes big enough to matter).
  function changes(A, B, fields) {
    const a = stats(A), b = stats(B), out = [];
    (fields || ['speed', 'rpm', 'rot', 'tilt', 'loft', 'swing', 'relH', 'loftAng', 'push', 'down', 'appr', 'papO', 'papU']).forEach(f => {
      if (!a[f] || !b[f]) return; const d = b[f].avg - a[f].avg;
      if (Math.abs(d) >= M[f].step) out.push({ f, d, from: a[f].avg, to: b[f].avg });
    });
    return out;
  }
  const changeText = (c) => {
    if (c.f === 'papO') return `PAP moved ${frac(Math.abs(c.d))} ${c.d < 0 ? 'in (less over)' : 'out (more over)'}`;
    if (c.f === 'papU') return `PAP moved ${frac(Math.abs(c.d))} ${c.d > 0 ? 'up' : 'down'}`;
    if (c.f === 'loftAng') return `Loft angle ${c.d < 0 ? 'steeper (coming down more)' : 'flatter (more forward)'} by ${fmt(c.f, Math.abs(c.d))}° (${fmt(c.f, c.from)} → ${fmt(c.f, c.to)})`;
    return `${M[c.f].label} ${c.d > 0 ? 'up' : 'down'} ${fmt(c.f, Math.abs(c.d))}${U(c.f)} (${fmt(c.f, c.from)} → ${fmt(c.f, c.to)})`;
  };

  // ---------- matching throws to logged shots ----------
  // Only shots thrown with the sensor ball are expected to have a throw (spare-ball shots don't).
  // You log a shot some seconds after you throw it, so the typical delay is found first, then throws and shots are paired in order.
  const ALL = '__all__';
  const isSpare = (b) => { try { return !!(window.BT && BT.isSpareBall && BT.isSpareBall(b)); } catch (_e) { return false; } };
  function match(session, throws, ball) {
    const ev = [];
    (session.shots || []).forEach(sh => {
      if (!sh || sh.type === 'gameStart') return;
      // ALL = the sensor moved with you: every ball except your spare ball counts (Game Day's ball is the truth, not the sensor app's name).
      const mine = (b) => !!b && (ball === ALL ? !isSpare(b) : b === ball);
      if (mine(sh.ball) && sh.at) ev.push({ at: sh.at, ref: sh, first: true });
      if (sh.second && mine(sh.second.ball) && sh.second.at) ev.push({ at: sh.second.at, ref: sh.second, first: false, parent: sh });
    });
    ev.sort((a, b) => a.at - b.at);
    const T = throws.slice().sort((a, b) => a.t - b.t);
    if (!ev.length) return { pairs: [], extra: T, unlogged: [], delay: null, events: 0 };
    // typical delay: for each shot, the gap back to the latest throw before it (within 3 minutes)
    const gaps = [];
    ev.forEach(e => { let best = null; T.forEach(x => { const g = e.at - x.t; if (g >= -5000 && g <= 180000 && (best == null || g < best)) best = g; }); if (best != null) gaps.push(best); });
    const delay = gaps.length ? median(gaps) : 20000;
    // Order-keeping match: shots and throws happen in the same order, but how long you take to log varies (catching up on a frame,
    // logging the spare with the first ball). Pair as many as possible in order, each log 0–6 minutes after its throw,
    // preferring gaps close to your usual delay.
    const MIN = -5000, MAX = 360000, n = ev.length, m = T.length;
    const ok = (a, b) => { const g = ev[a].at - T[b].t; return g >= MIN && g <= MAX; }, cost = (a, b) => Math.abs((ev[a].at - T[b].t) - delay) / 60000;
    const S = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(null));
    for (let a = 0; a <= n; a++) for (let b = 0; b <= m; b++) {
      if (a === 0 || b === 0) { S[a][b] = { k: 0, c: 0, mv: null }; continue; }
      let best = S[a - 1][b], mv = 'e'; const s2 = S[a][b - 1];
      if (s2.k > best.k || (s2.k === best.k && s2.c < best.c)) { best = s2; mv = 't'; }
      if (ok(a - 1, b - 1)) { const p = S[a - 1][b - 1], k2 = p.k + 1, c2 = p.c + cost(a - 1, b - 1); if (k2 > best.k || (k2 === best.k && c2 < best.c)) { best = { k: k2, c: c2 }; mv = 'm'; } }
      S[a][b] = { k: best.k, c: best.c, mv };
    }
    const pairs = [], used = new Set(); let a = n, b = m;
    while (a > 0 && b > 0) { const mv = S[a][b].mv; if (mv === 'm') { pairs.unshift({ e: ev[a - 1], x: T[b - 1] }); used.add(b - 1); a--; b--; } else if (mv === 'e') a--; else b--; }
    const realDelay = pairs.length ? median(pairs.map(p => p.e.at - p.x.t)) : delay;
    return { pairs, extra: T.filter((_, k) => !used.has(k)), unlogged: ev.filter(e => !pairs.some(p => p.e === e)), delay: realDelay, events: ev.length };
  }

  const pick = (x) => { const o = {}; ['t', 'n', 'ball', 'rpm', 'speed', 'avgSpeed', 'rot', 'tilt', 'loft', 'loftAng', 'swing', 'relH', 'appr', 'push', 'backT', 'down', 'skid', 'hook', 'roll', 'flare', 'papO', 'papU'].forEach(f => { if (x[f] != null) o[f] = x[f]; }); return o; };

  // Writes the match onto the night: each matched shot gets .sensor, the night gets .sensorData.
  function attach(session, parsed, ball, fileName) {
    const r = match(session, parsed.throws, ball);
    (session.shots || []).forEach(sh => { if (!sh) return; if (ball === ALL || sh.ball === ball) delete sh.sensor; if (sh.second && (ball === ALL || sh.second.ball === ball)) delete sh.second.sensor; }); // re-import clears only this ball's matches (or all, when the sensor moved with you)
    r.pairs.forEach(p => { p.e.ref.sensor = pick(p.x); });
    session.sensorData = Object.assign({}, session.sensorData || {}, {
      ball: ball === ALL ? '' : ball, moved: ball === ALL, file: fileName || '', importedAt: Date.now(), sensorName: parsed.sensorName || '', sensorBall: parsed.ballName || '',
      throws: parsed.throws.map(pick), matched: r.pairs.length, events: r.events, extra: r.extra.length, unlogged: r.unlogged.length,
      delaySec: r.delay != null ? Math.round(r.delay / 1000) : null,
    });
    if (parsed.ballName && ball && ball !== ALL) { const m = lsGet(MAP_KEY, {}); m[parsed.ballName] = ball; lsSet(MAP_KEY, m); }
    return r;
  }

  // Best guess for which ball the sensor was in: tonight's setting, the name you linked before, a ball with the same name, or the most-thrown ball.
  function guessBall(session, parsed) {
    const balls = {}; (session.shots || []).forEach(sh => { if (sh && sh.type !== 'gameStart' && sh.ball) balls[sh.ball] = (balls[sh.ball] || 0) + 1; });
    const names = Object.keys(balls);
    const linked = parsed && parsed.ballName ? (lsGet(MAP_KEY, {}) || {})[parsed.ballName] : '';
    const same = parsed && parsed.ballName ? names.find(n => key(n) === key(parsed.ballName) || key(n).includes(key(parsed.ballName)) || key(parsed.ballName).includes(key(n))) : '';
    const set = session.sensor && session.sensor.ball;
    const top = Object.entries(balls).sort((a, b) => b[1] - a[1]).map(e => e[0])[0] || '';
    return [set, linked, same, top].find(n => n && names.includes(n)) || top;
  }

  // ---------- review ----------
  const row = (cells, head) => `<tr>${cells.map(c => head ? `<th>${c}</th>` : `<td>${c}</td>`).join('')}</tr>`;
  const table = (head, rows) => `<div class="sn-tw"><table class="sn-t">${row(head, true)}${rows.join('')}</table></div>`;

  function summaryTable(T, base) {
    const s = stats(T), b = base ? base : null;
    const head = ['', 'Average', 'Throw to throw'].concat(b ? ['Warm-up'] : []);
    const rows = SHOW.filter(f => s[f]).map(f => row([`${M[f].label}`, `<b>${fmt(f, s[f].avg)}</b>${U(f)}`, s[f].sd != null ? '±' + fmt(f, s[f].sd) : '—'].concat(b ? [b[f] ? fmt(f, b[f].avg) : '—'] : [])));
    const sp0 = stats(papOnly(T)); if (sp0.papO) { s.papO = sp0.papO; s.papU = sp0.papU; } else { delete s.papO; delete s.papU; }
    if (s.papO) rows.push(row(['PAP', `<b>${frac(s.papO.avg)} over, ${frac(s.papU ? s.papU.avg : null)} ${s.papU && s.papU.avg < 0 ? 'down' : 'up'}</b>`, '±' + frac(s.papO.sd)].concat(b ? [b.papO ? `${frac(b.papO.avg)} over` : '—'] : [])));
    return table(head, rows);
  }

  // Your feel vs the sensor: "Speed vs normal" and "Ball reaction early / long" checked against what was measured.
  // Shape of one throw from the sensor's phases: rolled out (slow burn) vs snap (skid, then a sudden turn). Middle = no label.
  function shapeOf(x) {
    if (!x) return ''; const sk = Number(x.skid), hk = Number(x.hook), rl = Number(x.roll);
    if (!Number.isFinite(sk) || !Number.isFinite(rl)) return '';
    if (sk <= 38 || rl >= 10) return 'rolled';
    if (sk >= 43 && Number.isFinite(hk) && hk <= 10 && rl <= 5) return 'snap';
    return '';
  }
  // Only count a shape when the pins agree: rolled out + a weak leave / light; snap + a high or light miss or a strike.
  function shapeWithPins(p) {
    const s = shapeOf(p.x); if (!s || !p.sh) return '';
    const pins = (window.BT && BT.standingPins) ? BT.standingPins(p.sh) : (p.sh.leavePins || []), pk = String(p.sh.pocket || '');
    const weak = /light/i.test(pk) || (pins.length && pins.every(n => [10, 7, 4, 2, 5, 8, 9].includes(Number(n))) && /flat|weak|bucket/i.test(String(p.sh.leaveTag || '') + ' ' + String(p.sh.keyPin || ''))) || p.sh.keyPin === 'weak' || p.sh.exit === 'Exit right';
    if (s === 'rolled') return weak || /light/i.test(pk) ? 'rolled' : '';
    return 'snap';
  }
  // 🎯 Eye accuracy: were your reads right? Speed feel vs measured speed, off-the-deck vs the sensor's roll (first balls with sensor data).
  function eyeAccuracy(session) {
    const pairs = []; ((session && session.shots) || []).forEach(sh => { if (sh && sh.sensor && sh.type !== 'gameStart') pairs.push({ sh, x: sh.sensor }); });
    if (pairs.length < 5) return null;
    const lefty = (() => { try { return /^l/i.test(String((BT.lsGet(BT.KEYS.BOWLER, {}) || {}).hand || '')); } catch (_e) { return false; } })();
    const sp = median(vals(pairs.map(p => p.x), 'speed')), rl = median(vals(pairs.map(p => p.x), 'roll')), parts = []; let ok = 0, n = 0;
    const sC = pairs.filter(p => ['slower', 'same', 'faster'].includes(p.sh.speedTrend) && p.x.speed != null);
    if (sp != null && sC.length) { let k = 0; sC.forEach(p => { const d = p.x.speed - sp, real = d >= 0.3 ? 'faster' : d <= -0.3 ? 'slower' : 'same'; if (real === p.sh.speedTrend) k++; }); parts.push(`speed ${k}/${sC.length}`); ok += k; n += sC.length; }
    const eC = pairs.filter(p => /^Exit (left|right)$/.test(String(p.sh.exit || '')) && p.x.roll != null);
    if (rl != null && eC.length) { let k = 0; eC.forEach(p => { const out = p.sh.exit === (lefty ? 'Exit left' : 'Exit right'); if (out ? p.x.roll >= rl : p.x.roll < rl) k++; }); parts.push(`off the deck ${k}/${eC.length}`); ok += k; n += eC.length; }
    return n >= 3 ? { ok, n, parts } : null;
  }
  function feelChecks(pairs, T) {
    const out = [];
    const sp = median(vals(T, 'speed')), sk = median(vals(T, 'skid'));
    const sCalls = pairs.filter(p => p.first && ['slower', 'same', 'faster'].includes(p.sh.speedTrend) && p.x.speed != null);
    if (sp != null && sCalls.length) {
      let ok = 0; const misses = [];
      sCalls.forEach(p => { const d = p.x.speed - sp, real = d >= 0.3 ? 'faster' : d <= -0.3 ? 'slower' : 'same'; if (real === p.sh.speedTrend) ok++; else misses.push(`felt ${p.sh.speedTrend}, was ${signed('speed', d)} mph`); });
      out.push(`<b>Speed:</b> your feel matched the sensor on <b>${ok} of ${sCalls.length}</b> shot${sCalls.length === 1 ? '' : 's'} you marked (normal = tonight's middle, ${fmt('speed', sp)} mph).${misses.length ? ` <span class="small dim">Off: ${misses.slice(0, 3).map(esc).join('; ')}${misses.length > 3 ? '…' : ''}</span>` : ''}`);
    }
    const kCalls = pairs.filter(p => p.first && Array.isArray(p.sh.obs) && p.sh.obs.some(o => o === 'Too early' || o === 'Too long') && p.x.skid != null);
    if (sk != null && kCalls.length) {
      let ok = 0; kCalls.forEach(p => { const early = p.sh.obs.includes('Too early'); if (early ? p.x.skid <= sk - 2 : p.x.skid >= sk + 2) ok++; });
      out.push(`<b>Early / long:</b> the sensor's skid agreed with your read on <b>${ok} of ${kCalls.length}</b> (tonight's middle skid ${fmt('skid', sk)} ft; early = 2 ft shorter, long = 2 ft longer).`);
    }
    // Off the deck vs the sensor: "rolled out" (exit right for a righty) should go with a long roll; "still turning" (exit left) with a short one.
    const eCalls = pairs.filter(p => p.first && /^Exit (left|right)$/.test(String(p.sh.exit || '')) && p.x.roll != null);
    if (eCalls.length >= 3) { const lefty = (() => { try { return /^l/i.test(String((BT.lsGet(BT.KEYS.BOWLER, {}) || {}).hand || '')); } catch (_e) { return false; } })(), rl = median(vals(pairs.map(p => p.x), 'roll'));
      let ok = 0; eCalls.forEach(p => { const out2 = p.sh.exit === (lefty ? 'Exit left' : 'Exit right'); if (out2 ? p.x.roll >= rl : p.x.roll < rl) ok++; });
      out.push(`<b>Off the deck:</b> your eye agreed with the sensor's roll on <b>${ok} of ${eCalls.length}</b> (rolled out = more roll than tonight's middle, ${fmt('roll', rl)} ft). This is how you train your eye to see what the sensor sees.`); }
    if (!out.length) out.push('<span class="small dim">Mark "Speed vs normal" or "Early / Long" on a few shots and this compares your feel with the sensor.</span>');
    return out;
  }

  function strikesVsRest(pairs) {
    const F = pairs.filter(p => p.first && !p.sh.isFill);
    const isK = (sh) => (sh.leaveTag === 'Strike') || (Array.isArray(sh.leavePins) && sh.leavePins.length === 0);
    const K = F.filter(p => isK(p.sh)).map(p => p.x), R = F.filter(p => !isK(p.sh)).map(p => p.x);
    if (K.length < 3 || R.length < 3) return '';
    const a = stats(K), b = stats(R);
    const FL = ['speed', 'rpm', 'rot', 'tilt', 'loft', 'skid', 'hook', 'roll'].filter(f => a[f] && b[f]);
    const rows = FL.map(f => { const d = a[f].avg - b[f].avg, big = Math.abs(d) >= M[f].step; return row([M[f].label, fmt(f, a[f].avg), fmt(f, b[f].avg), big ? `<b>${signed(f, d)}</b>` : `<span class="dim">${signed(f, d)}</span>`]); });
    // 🔎 Patterns: say in words what the bold rows mean (strikes vs the rest). Release rows first, then ball motion.
    const up = (f) => a[f].avg - b[f].avg >= M[f].step, dn = (f) => b[f].avg - a[f].avg >= M[f].step, has = (f) => FL.includes(f);
    const P = [];
    if (has('speed') && up('speed')) P.push(`your strikes were <b>faster</b> (${fmt('speed', a.speed.avg)} vs ${fmt('speed', b.speed.avg)} mph): when you let it go at speed, it carried. Don't slow it down to make it hook.`);
    if (has('speed') && dn('speed')) P.push(`your strikes were <b>slower</b> (${fmt('speed', a.speed.avg)} vs ${fmt('speed', b.speed.avg)} mph): the faster ones went through the read. Stay slow and smooth.`);
    if (has('rpm') && up('rpm')) P.push(`more revs on your strikes (${fmt('rpm', a.rpm.avg)} vs ${fmt('rpm', b.rpm.avg)}): the better releases carried.`);
    if (has('rot') && up('rot')) P.push(`more axis rotation on your strikes: the lane wanted more turn tonight.`);
    if (has('rot') && dn('rot')) P.push(`<b>less</b> axis rotation on your strikes (${fmt('rot', a.rot.avg)}° vs ${fmt('rot', b.rot.avg)}°): coming around it cost you. Stay behind it.`);
    if (has('tilt') && dn('tilt')) P.push(`<b>less</b> tilt on your strikes (${fmt('tilt', a.tilt.avg)}° vs ${fmt('tilt', b.tilt.avg)}°): the spinnier shots didn't read.`);
    if (has('tilt') && up('tilt')) P.push(`more tilt on your strikes: a little more length helped tonight.`);
    if (has('loft') && dn('loft')) P.push(`less loft on your strikes: setting it down earlier helped.`);
    if (has('loft') && up('loft')) P.push(`more loft on your strikes (${fmt('loft', a.loft.avg)} vs ${fmt('loft', b.loft.avg)} ft): getting it out onto the lane helped.`);
    if (has('skid') && up('skid')) P.push(`<b>longer skid</b> on your strikes (${fmt('skid', a.skid.avg)} vs ${fmt('skid', b.skid.avg)} ft): the ones that read early didn't carry. Keep it clean through the front (more speed, a little more loft, or a cleaner ball).`);
    if (has('skid') && dn('skid')) P.push(`<b>shorter skid</b> on your strikes (${fmt('skid', a.skid.avg)} vs ${fmt('skid', b.skid.avg)} ft): the ones that went long didn't carry. Get it into the lane sooner (more surface or less speed).`);
    if (has('hook') && up('hook')) P.push(`<b>longer hook</b> on your strikes (${fmt('hook', a.hook.avg)} vs ${fmt('hook', b.hook.avg)} ft): when it kept turning longer, it carried.`);
    if (has('hook') && dn('hook')) P.push(`<b>shorter hook</b> on your strikes (${fmt('hook', a.hook.avg)} vs ${fmt('hook', b.hook.avg)} ft): a quick, sharp turn carried better than a long arc tonight.`);
    if (has('roll') && dn('roll')) P.push(`<b>less roll</b> on your strikes (${fmt('roll', a.roll.avg)} vs ${fmt('roll', b.roll.avg)} ft): the ones that rolled out early didn't carry. Save energy: a little more speed or a smoother ball.`);
    if (has('roll') && up('roll')) P.push(`more roll on your strikes (${fmt('roll', a.roll.avg)} vs ${fmt('roll', b.roll.avg)} ft): the ones still hooking at the pins didn't carry. Get it rolling sooner.`);
    const thin = Math.min(K.length, R.length) < 10;
    const pat = P.length ? `<div class="small" style="margin-top:6px;opacity:1">🔎 <b>Pattern${P.length > 1 ? 's' : ''}:</b> ${P.map(t => t.replace(/^(<b>)?([a-z])/, (m, b, c) => (b || '') + c.toUpperCase())).join(' ')}${thin ? ` <span class="dim">(${K.length} vs ${R.length} shots: a lead to watch, not proof.)</span>` : ''}</div>`
      : `<div class="small dim" style="margin-top:6px">🔎 No real difference between your strikes and the rest: the release and ball motion were the same. Carry came down to where it hit (pocket, line), not how you threw it.</div>`;
    return `<div style="margin-top:10px"><b>Strikes vs the rest</b> <span class="small dim">(${K.length} strikes, ${R.length} other first balls; bold = a real difference)</span>${table(['', 'Strikes', 'Other', 'Diff'], rows)}${pat}</div>`;
  }

  function byGame(pairs) {
    const g = {}; pairs.filter(p => p.first).forEach(p => { const n = Number(p.sh.gameNo) || 1; (g[n] = g[n] || []).push(p.x); });
    const nos = Object.keys(g).map(Number).sort((a, b) => a - b); if (nos.length < 2) return '';
    const all = stats(pairs.filter(p => p.first).map(p => p.x)), xf = ['swing', 'relH', 'down'].filter(f => all[f]);
    const rows = nos.map(n => { const s = stats(g[n]); return row([`Game ${n}`, String(g[n].length)].concat(['speed', 'rpm', 'rot', 'loft'].concat(xf).map(f => s[f] ? fmt(f, s[f].avg) : '—'))); });
    return `<div style="margin-top:10px"><b>Game by game</b>${table(['', 'Shots', 'mph', 'rpm', 'Rotation', 'Loft'].concat(xf.map(f => ({ swing: 'Swing', relH: 'Release ht', down: 'Downswing s' })[f])), rows)}</div>`;
  }

  function driftList(T, noPap) {
    if (T.length < 9) return [];
    const third = Math.floor(T.length / 3);
    const a0 = T.slice(0, third), z0 = T.slice(-third), papFar = papOnly(a0).length < a0.length / 2 || papOnly(z0).length < z0.length / 2;
    return changes(a0, z0).filter(c => !((noPap || papFar) && (c.f === 'papO' || c.f === 'papU'))).map(c => changeText(c) + (noPap && (c.f === 'swing' || c.f === 'relH') ? ' (may be the sensor: it moved to another ball tonight)' : ''));
  }

  // 🪟 Per ball (9+ throws with a hook distance): did the hook window shorten and stay short, and which kind?
  // Kind: skid got shorter = it started reading earlier (dry midlane); skid got longer = it skidded and turned late (oil moved down).
  function hookWatch(X) {
    const by = new Map(); X.filter(x => isFinite(x.hook) && x.t).forEach(x => { const k = x._b || ''; if (!by.has(k)) by.set(k, []); by.get(k).push(x); });
    const out = [];
    by.forEach((A, b) => { if (A.length < 9) return; A.sort((p, q) => p.t - q.t);
      const third = Math.floor(A.length / 3), H0 = median(A.slice(0, third).map(x => x.hook)), drop = Math.max(1.5, H0 * 0.2);
      const at = A.findIndex((x, i) => i >= 2 && i + 3 <= A.length && A.slice(i, i + 3).every(y => y.hook <= H0 - drop) && median(A.slice(i).map(y => y.hook)) <= H0 - drop * 0.75);
      const nm = b ? `<b>${esc(b)}:</b> ` : '', sd = Math.sqrt(A.reduce((s, x) => s + (x.hook - median(A.map(y => y.hook))) ** 2, 0) / A.length);
      if (at < 0) { const He = median(A.slice(-third).map(x => x.hook)); out.push(`${nm}${He - H0 >= drop ? 'hook window got longer' : 'held steady'}: hook about ${fmt('hook', H0)} ft at the start, ${fmt('hook', He)} ft at the end${sd >= 2 ? ` (shot to shot it varied about ±${fmt('hook', sd)} ft)` : ''}.`); return; }
      const H1 = median(A.slice(at).map(x => x.hook)), sk = A.slice(0, at).map(x => x.skid).filter(isFinite), sk1 = A.slice(at).map(x => x.skid).filter(isFinite);
      const S0 = median(sk), S1 = median(sk1), ds = S0 != null && S1 != null ? S1 - S0 : 0;
      const when = `${A[at].n ? 'throw ' + A[at].n : 'shot ' + (at + 1)} (${new Date(A[at].t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })})`;
      const kind = ds <= -3 ? ` Skid got shorter (${fmt('skid', S0)} → ${fmt('skid', S1)} ft): <b>it started reading earlier</b>, the midlane dried. Calmer, polished ball or a little right, not left.`
        : ds >= 3 ? ` Skid got longer (${fmt('skid', S0)} → ${fmt('skid', S1)} ft): <b>it skidded and turned late</b>, the oil moved down. Earlier ball or more surface.`
        : ` Skid held (about ${fmt('skid', S0)} ft): the turn itself got shorter, the back end gave up. Smoother ball or a little more speed.`;
      // Same throw, your release changed too? Then it may be you, not the lane.
      const me = ['speed', 'rpm', 'rot', 'loft'].map(f => { const a = median(A.slice(0, at).map(x => x[f]).filter(isFinite)), c = median(A.slice(at).map(x => x[f]).filter(isFinite)); return a != null && c != null && Math.abs(c - a) >= M[f].step ? `${M[f].label.toLowerCase()} ${fmt(f, a)} → ${fmt(f, c)}` : ''; }).filter(Boolean);
      const meTxt = me.length ? ` <b>But your release changed at the same time</b> (${me.join(', ')}): check that first, it may be you, not the lane.` : '';
      out.push(`${nm}hook window got shorter, about ${fmt('hook', H0)} → ${fmt('hook', H1)} ft, from ${when} and stayed short.${kind}${meTxt}`); });
    return out;
  }

  // 🧭 / 💪 From every Game Day night with Witsee readings and exit taps (first balls only).
  function continuity(sessions, cl, house) {
    const hk = (x) => String(x || '').toLowerCase().replace(/\s+lanes?$/, '').trim();
    const rows = []; const nxt = { weak: [], good: [] };
    (sessions || []).forEach(S => { const A = ((S && S.shots) || []).filter(z => z && z.type !== 'gameStart' && !z.isFill && !(Number(z.shotNo) >= 2)).sort((a, z) => (a.at || 0) - (z.at || 0));
      A.forEach((z, i) => { const f = z.sensor ? cl(z) : ''; if (z.sensor && f && isFinite(z.sensor.hook)) rows.push({ f, hook: Number(z.sensor.hook), skid: Number(z.sensor.skid), ball: z.ball || '', house: hk(S.house) });
        // The next shot after a weak or a good finish, both with a sensor reading: did your release change?
        const f0 = cl(z), n = A[i + 1]; if ((f0 === 'weak' || f0 === 'good') && n && n.sensor && z.sensor) nxt[f0].push(n.sensor); }); });
    const out = [];
    const here = rows.filter(r => r.house && r.house === hk(house)), use = here.filter(r => r.f === 'good').length >= 5 ? here : rows, where = use === here ? 'here' : 'all houses';
    const g = use.filter(r => r.f === 'good'), w = use.filter(r => r.f === 'weak'), st = use.filter(r => r.f === 'strong');
    if (g.length >= 5 && w.length + st.length >= 3) { const hm = (A) => fmt('hook', median(A.map(r => r.hook))), sm = (A) => fmt('skid', median(A.map(r => r.skid).filter(isFinite)));
      const byB = {}; g.forEach(r => { (byB[r.ball] = byB[r.ball] || []).push(r.hook); });
      const bl = Object.entries(byB).filter(([b, v]) => b && v.length >= 4).map(([b, v]) => `${esc(b)} ${fmt('hook', median(v))} ft`).slice(0, 3);
      out.push(`<li>🧭 <b>Your continuation window</b> (${where}): <b>finished right</b> at hook about <b>${hm(g)} ft</b>, skid ${sm(g)} ft (${g.length} shots)${w.length ? ` · rolled out at hook ${hm(w)} ft (${w.length})` : ''}${st.length ? ` · still turning at hook ${hm(st)} ft (${st.length})` : ''}.${bl.length ? ` By ball: ${bl.join(', ')}.` : ''}</li>`); }
    if (nxt.weak.length >= 4 && nxt.good.length >= 4) { const d = ['speed', 'rot', 'swing', 'tilt'].map(f => { const a = median(nxt.good.map(x => Number(x[f])).filter(isFinite)), b = median(nxt.weak.map(x => Number(x[f])).filter(isFinite)); return a != null && b != null && Math.abs(b - a) >= M[f].step ? `${M[f].label.toLowerCase()} ${b > a ? '+' : '−'}${fmt(f, Math.abs(b - a))}${M[f].unit === '°' ? '°' : ' ' + M[f].unit}` : ''; }).filter(Boolean);
      out.push(`<li>💪 <b>After a weak finish</b>, your next shot vs after a good one (${nxt.weak.length} vs ${nxt.good.length} shots): ${d.length ? `${d.join(', ')}. <b>That's muscling it.</b> Change the matchup (ball or line), not your release.` : 'same release. You aren\'t muscling it after a weak finish. 👍'}</li>`); }
    return out.length ? `<div style="margin-top:10px"><b>🧭 Continuation</b> <span class="small dim">(your exit taps vs the Witsee, all your nights)</span><ul class="nr-list">${out.join('')}</ul></div>` : '';
  }

  // 🏆 Success profile: every Game Day first ball with a Witsee reading, all nights. Success = strike, or a pocket hit that finished right.
  // Weight: good + free 3, good 2, free 1.5, unrated / OK 1, poor or tight 0.5. Ranges = weighted middle half of successful shots.
  function successProfile(sessions) {
    const F = ['speed', 'rpm', 'rot', 'tilt', 'loft', 'loftAng', 'swing', 'relH', 'push', 'backT', 'appr', 'down', 'skid', 'hook', 'roll'].filter(f => M[f]);
    const isX = (z) => { const L = z.leaves || []; return L.includes('Strike') || L.includes('Brooklyn') || z.leaveTag === 'Strike'; };
    const fin = (z) => { try { return window.BTCoach && window.BTCoach.classifyShot ? window.BTCoach.classifyShot(z).finish || '' : ''; } catch (_e) { return ''; } };
    const pk = (z) => { try { return window.BT && BT.isPocketHit ? BT.isPocketHit(z) : /pocket|brooklyn/i.test(z.pocket || ''); } catch (_e) { return false; } };
    const wt = (z) => { const g = Number(z.executionQuality) === 5, fr = z.swing === 'free', bad = Number(z.executionQuality) === 1 || z.swing === 'tight'; return g && fr ? 3 : g ? 2 : fr ? 1.5 : bad ? 0.5 : 1; };
    const S = [], R = [];
    (sessions || []).forEach(ss => (ss && ss.shots || []).forEach(z => { if (!z || z.type === 'gameStart' || z.isFill || Number(z.shotNo) >= 2 || !z.sensor) return; if (!(Number(z.sensor.speed) > 8)) return;
      ((isX(z) || (pk(z) && fin(z) === 'good')) ? S : R).push({ x: z.sensor, w: wt(z) }); }));
    const wq = (A, f, q) => { const B = A.filter(o => Number.isFinite(Number(o.x[f]))).map(o => ({ v: Number(o.x[f]), w: o.w })).sort((a, b) => a.v - b.v); if (B.length < 3) return null; const tot = B.reduce((t, o) => t + o.w, 0); let c = 0; for (const o of B) { c += o.w; if (c >= tot * q) return o.v; } return B[B.length - 1].v; };
    const rows = F.map(f => { const lo = wq(S, f, 0.25), md = wq(S, f, 0.5), hi = wq(S, f, 0.75), rs = wq(R, f, 0.5); if (md == null) return null;
      const st = f === 'appr' || f === 'down' || f === 'push' || f === 'backT' ? 0.06 : f === 'swing' ? 0.2 : M[f].step; return { f, lo, md, hi, rest: rs, matters: rs != null && S.length >= 8 && R.length >= 8 && Math.abs(md - rs) >= st }; }).filter(Boolean);
    const wS = S.reduce((t, o) => t + o.w, 0);
    return { n: S.length, nRest: R.length, gf: S.filter(o => o.w === 3).length, weight: wS, rows, ready: S.length >= 30 };
  }
  function successHTML(P) {
    if (!P || !P.n) return '<div class="small dim">No Game Day shots with a Witsee reading yet. Wear the Witsee on league nights (phone near the approach) and import the file in the night report.</div>';
    const u = (f) => f === 'appr' || f === 'down' || f === 'push' || f === 'backT' ? ' s' : M[f].unit === '°' ? '°' : ` ${M[f].unit}`;
    const head = P.ready ? `<b>${P.n}</b> successful shots (${P.gf} rated good + free) vs ${P.nRest} others.` : `<b>Building: ${P.n} of 30</b> successful shots so far (${P.gf} good + free). Ranges below are early reads.`;
    const tr = P.rows.map(r => `<tr><td style="text-align:left">${M[r.f].label.replace(' time', '')}</td><td>${r.lo === r.hi ? fmt(r.f, r.md) : `${fmt(r.f, r.lo)}–${fmt(r.f, r.hi)}`}${u(r.f)}</td><td>${r.rest == null ? '–' : fmt(r.f, r.rest) + u(r.f)}</td><td>${r.matters ? '<b>✔ matters</b>' : '<span class="dim">doesn\'t</span>'}</td></tr>`).join('');
    return `<div class="small" style="margin-top:4px">${head} Shots you rated good and free count 3×, good 2×, free 1.5×.</div><div class="sn-tw"><table class="sn-t"><tr><th style="text-align:left"></th><th>Your strike range</th><th>The rest</th><th></th></tr>${tr}</table></div><div class="small dim" style="margin-top:4px">✔ matters = your strikes really differ from the rest on it: aim there. "Doesn't" = no difference, don't chase it. Hook / skid / roll also depend on the ball and lane.</div>`;
  }

  // 📍 PAP readings count only near your normal PAP (your saved one on the Bowler page): the sensor can't be calibrated in every ball,
  // so a far-off reading is the sensor's seat, not your hand. The raw readings still detect ball switches.
  function papNorm() { const t = profilePap(); if (!t) return null; const nums = (str) => { const m = String(str || '').match(/(\d+)\s+(\d+)\/(\d+)|(\d+)\/(\d+)|(\d+(?:\.\d+)?)/); if (!m) return null; return m[1] ? Number(m[1]) + Number(m[2]) / Number(m[3]) : m[4] ? Number(m[4]) / Number(m[5]) : Number(m[6]); };
    const o = t.match(/([\d\s\/.]+)"?\s*over/i), u = t.match(/([\d\s\/.]+)"?\s*(up|down)/i); const ov = o ? nums(o[1]) : null, uv = u ? nums(u[1]) * (/down/i.test(u[2]) ? -1 : 1) : null;
    return ov == null ? null : { o: ov, u: uv }; }
  function papOK(x) { const N = papNorm(); if (!N || !x || !Number.isFinite(x.papO)) return Number.isFinite(x && x.papO); return Math.abs(x.papO - N.o) <= 0.75 && (N.u == null || !Number.isFinite(x.papU) || Math.abs(x.papU - N.u) <= 0.75); } // within 3/4" each way
  const papOnly = (T) => (T || []).filter(papOK);
  function profilePap() { try { const b = lsGet('bt_bowler_v1', {}) || {}; return String(b.pap || '').trim(); } catch (_e) { return ''; } }

  // The whole sensor panel for a night (or a sensor-only session when session is null).
  function reviewHTML(session, sensorOnly) {
    const D = sensorOnly || (session && session.sensorData);
    if (!D || !D.throws || !D.throws.length) return '';
    const T = D.throws;
    const pairs = [];
    if (session && !sensorOnly) (session.shots || []).forEach(sh => { if (!sh) return; if (sh.sensor) pairs.push({ sh, x: sh.sensor, first: true }); if (sh.second && sh.second.sensor) pairs.push({ sh: sh.second, x: sh.second.sensor, first: false }); });
    // Throws before your first logged shot are practice. Under 6 matched game shots, the release table uses every throw (practice included) and the game-only reads are skipped.
    let firstAt = null; if (session && !sensorOnly) (session.shots || []).forEach(sh => { if (sh && sh.at && (firstAt == null || sh.at < firstAt)) firstAt = sh.at; });
    const prac = firstAt != null ? T.filter(x => x.t < firstAt - 5000).length : 0;
    const few = !sensorOnly && pairs.length < 6;
    const used = pairs.length && !few ? pairs.map(p => p.x) : T;
    const base = session && session.sensor && session.sensor.baseline ? session.sensor.baseline.stats : null;
    const first = new Date(T[0].t), last = new Date(T[T.length - 1].t);
    const tm = (d) => d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
    const parts = [];
    parts.push(`<div class="small">${T.length} throw${T.length === 1 ? '' : 's'} from ${esc(D.sensorName || 'the sensor')}${D.sensorBall ? ` (${esc(D.sensorBall)})` : ''}, ${tm(first)}–${tm(last)}${D.moved ? ' · <b>moved with you</b> (every ball but your spare ball)' : ''}${D.ball ? ` · in <b>${esc(D.ball)}</b>` : ''}${!sensorOnly && D.events ? ` · matched <b>${D.matched} of ${D.events}</b> ${D.moved ? "strike-ball" : esc(D.ball)} shots <span class="dim">(first balls, fill balls and spare tries with that ball)</span>${D.delaySec != null && D.matched ? ` (you logged about ${D.delaySec} s after each throw)` : ''}` : ''}${!sensorOnly && prac ? ` · ${prac} practice throw${prac === 1 ? '' : 's'} before game 1` : ''}${!sensorOnly && D.extra - prac > 0 ? ` · ${D.extra - prac} throw${D.extra - prac === 1 ? '' : 's'} not matched (extra balls or a missed log)` : ''}</div>`);
    // 📶 Coverage: fewer than 60% of your shots have a reading → leads, not answers.
    if (!sensorOnly && !few && D.events && D.matched / D.events < 0.6) parts.push(`<div class="small" style="margin-top:6px">📶 Only <b>${D.matched} of ${D.events}</b> shots have a Witsee reading: treat tonight's sensor findings as leads, not answers. Keep your phone near the approach; the sensor loses it from the settee area.</div>`);
    // 📡 Practice vs games (3+ practice throws, 6+ game shots): does your delivery change when the games start?
    try { if (!sensorOnly && !few && prac >= 8) { const P = T.filter(x => x.t < firstAt - 5000), Gm = pairs.filter(q => q.first).map(q => q.x);
        const md = (A, f) => median(A.map(x => x[f]).filter(isFinite)), dd = ['speed', 'tilt', 'rot', 'loft', 'swing', 'rpm'].map(f => { const a = md(P, f), b = md(Gm, f); return a != null && b != null && Math.abs(b - a) >= M[f].step ? `${M[f].label.toLowerCase()} ${fmt(f, a)} → ${fmt(f, b)}${M[f].unit === '°' ? '°' : ' ' + M[f].unit}` : ''; }).filter(Boolean);
        if (Gm.length >= 6) parts.push(`<div class="small" style="margin-top:6px;opacity:1">📡 <b>Practice vs games</b> (${P.length} practice throws, ${Gm.length} game shots): ${dd.length ? dd.join(' · ') + '. If you strike in practice and not in the games, this is the difference: bowl the games like practice.' : 'same delivery in both. 👍'}</div>`); } } catch (_e) {}
    if (few) parts.push(`<div class="small" style="margin-top:6px">⚠️ Only <b>${pairs.length}</b> game shot${pairs.length === 1 ? '' : 's'} matched${D.events ? ` of ${D.events}` : ''}: too few to read your game release. The table below is every throw${prac ? ` (${prac} in practice)` : ''}. Keep the sensor connected all night for game reads.</div>`);
    parts.push(`<div style="margin-top:8px"><b>Your release${pairs.length && !few ? ' on the matched shots' : few ? ', every throw' : ''}</b>${summaryTable(used, base)}</div>`);
    // Tilt and the hook window: high tilt = more skid and a short, abrupt turn (the "short hook window" that needs perfect shots).
    { const tl = stats(used).tilt; if (tl && tl.avg >= 21) parts.push(`<div class="small" style="margin-top:6px">🎯 <b>Axis tilt ${fmt('tilt', tl.avg)}°:</b> high tilt tends to mean more skid and a shorter, more abrupt turn: a short hook window. If the ball is snapping or still turning at the pins, two options: a little less tilt (hand behind the ball, turn the fingers, not the elbow), or a smoother ball or more surface.</div>`); }
    const roll = stats(used).roll, skid = stats(used).skid;
    if (roll && skid && roll.avg < 4) parts.push(`<div class="small" style="margin-top:6px">The ball skidded about <b>${fmt('skid', skid.avg)} ft</b> and rolled only about <b>${fmt('roll', roll.avg)} ft</b> before the pins: it's still finishing its hook at the pins, not rolling into them.</div>`);
    // The sensor's PAP is measured from its hole in one ball: when it moved between balls tonight, PAP numbers mix balls.
    const gBalls = [...new Set(pairs.filter(p => p.sh && p.sh.ball).map(p => p.sh.ball))], mixedPap = gBalls.length > 1 || !!(D && D.segs && D.segs.length > 1);
    const dr = driftList(pairs.length && !few ? pairs.map(p => p.x).sort((a, b) => a.t - b.t) : T, mixedPap);
    if (!few) parts.push(`<div style="margin-top:10px"><b>Start to finish</b> <span class="small dim">(first third vs last third)</span>${dr.length ? `<ul class="nr-list">${dr.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : '<div class="small">Your release held steady from start to finish.</div>'}</div>`);
    // ⏱️ Timing (newer Witsee files): tonight's typical pushaway, backswing, downswing and approach, and when the swing grew.
    try { const tf = ['push', 'backT', 'down', 'appr'].filter(f => vals(T, f).length >= 5);
      if (tf.length) { const sw = T.filter(x => isFinite(x.swing)).sort((a, b) => a.t - b.t); let grew = '';
        if (sw.length >= 9) { const base = median(sw.slice(0, Math.floor(sw.length / 3)).map(x => x.swing)); const at = sw.findIndex((x, i) => i >= 2 && sw.slice(i, i + 3).length === 3 && sw.slice(i, i + 3).every(y => y.swing >= base + 0.3));
          if (at >= 0) { grew = ` Your backswing grew from about ${fmt('swing', base)} ft to ${fmt('swing', median(sw.slice(at).map(x => x.swing)))} ft from throw ${sw[at].n || at + 1} (${new Date(sw[at].t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}) and stayed there.`;
            // Which kind: got lower at the line (release height down, loft angle steeper) vs a bigger, harder swing (speed / tilt up, release height steady or up). Pushaway time shorter = a quicker, harder start.
            const B0 = sw.slice(0, at), A0 = sw.slice(at), mm = (A, f) => median(A.map(x => x[f]).filter(Number.isFinite)), dl = (f) => { const a = mm(B0, f), b = mm(A0, f); return a == null || b == null ? null : b - a; };
            // Did the sensor move to another ball right there? Swing and release height are measured from where the sensor sits in each ball.
            const bOf = (x) => { const q = pairs.find(p => p.x === x); return q && q.sh ? q.sh.ball || '' : ''; }, mode = (A) => { const c = {}; A.forEach(x => { const b = bOf(x); if (b) c[b] = (c[b] || 0) + 1; }); return Object.entries(c).sort((a, z) => z[1] - a[1])[0]; };
            const bB = mode(B0), bA = mode(A0), swapped = bB && bA && bB[0] !== bA[0];
            const dRel0 = dl('relH'), dRel = swapped ? null : dRel0, dAng = dl('loftAng'), dSp = dl('speed'), dTi = dl('tilt'), dPu = dl('push'), why = [];
            const lower = dRel != null && dRel <= -0.1 && (dAng == null || dAng <= -2), power = ((dSp != null && dSp >= 0.4) || (dTi != null && dTi >= 3)) && (dRel == null || dRel > -0.1);
            if (lower) why.push(`<b>got lower at the line</b>: release height ${fmt('relH', mm(B0, 'relH'))} → ${fmt('relH', mm(A0, 'relH'))} ft${dAng != null ? `, loft angle ${dAng > 0 ? '+' : ''}${Math.round(dAng)}° (steeper)` : ''}. Leaning forward lets the ball go higher behind you: <b>stay tall</b>`);
            if (power) why.push(`<b>a bigger, harder swing</b>: ${[dSp != null && dSp >= 0.4 ? `speed +${fmt('speed', dSp)} mph` : '', dTi != null && dTi >= 3 ? `tilt +${Math.round(dTi)}°` : ''].filter(Boolean).join(', ')}, release height ${dRel != null && dRel >= 0.1 ? 'higher' : 'steady'}. The arm is adding power: <b>same soft pushaway, let it swing</b>`);
            if (dPu != null && dPu <= -0.12) why.push(`<b>a quicker pushaway</b> (${fmt('push', mm(B0, 'push'))} → ${fmt('push', mm(A0, 'push'))} s): a harder start up and out often builds the bigger swing`);
            grew += why.length ? ` Why: ${why.join('; ')}. <span class="dim">(From the Witsee; video confirms it.)</span>` : ' Watch your pushaway height and posture (video tells which).';
            if (swapped) grew += ` ⚠️ <b>That's when the sensor moved from ${esc(bB[0])} to ${esc(bA[0])}.</b> Swing and release height are measured from where the sensor sits in each ball, so part of it may be the sensor, not you. Speed, revs and tilt aren't affected.`; } }
        // Rhythm, forced downswings, started differently, and your timing on strikes vs the rest (Witsee can't see your feet: these are your own patterns, not textbook early / late).
        const li = []; const ok = (A, f) => A.map(x => x[f]).filter(Number.isFinite);
        const ap = ok(T, 'appr'), apM = median(ap); if (ap.length >= 8) { const inB = ap.filter(v => Math.abs(v - apM) <= 0.2).length; li.push(`🥁 <b>Rhythm:</b> ${inB} of ${ap.length} approaches within ±0.2 s of your ${fmt('appr', apM)} s${inB / ap.length >= 0.75 ? ': steady.' : ': it varied. Same start every time (same pushaway, same first step) before anything else.'}`); }
        const dn = ok(T, 'down'), dM = median(dn); const isF = (x) => Number.isFinite(x.down) && dM != null && x.down <= dM - 0.06;
        const res = (x) => { const q = pairs.find(p => p.x === x); return q ? q.sh : null; }, kRes = (A) => { const S = A.map(res).filter(Boolean); if (!S.length) return ''; const k = S.filter(sh => sh.leaveTag === 'Strike' || (Array.isArray(sh.leavePins) && sh.leavePins.length === 0)).length; return ` (${k} strike${k === 1 ? '' : 's'} in ${S.length} you logged)`; };
        const FD = T.filter(isF); if (dn.length >= 8 && FD.length) li.push(`💪 <b>Forced downswing on ${FD.length} throw${FD.length === 1 ? '' : 's'}</b>: down in ${FD.map(x => fmt('down', x.down)).join(', ')} s vs your ${fmt('down', dM)} s${kRes(FD)}. A free swing falls by gravity; a quicker one means you pulled it down (helping it).`);
        // ⚡ Breakdowns: rotation 15°+ above your typical = the hand came around. What did the timing do on those throws?
        { const rM = median(ok(T, 'rot')), BK = rM == null ? [] : T.filter(x => Number.isFinite(x.rot) && x.rot >= rM + 15);
          if (BK.length && ap.length >= 8) { let ru = 0, he = 0; const desc = BK.map(x => { const quick = Number.isFinite(x.appr) && x.appr <= apM - 0.25, slow = (Number.isFinite(x.appr) && x.appr >= apM + 0.25) || !Number.isFinite(x.push), qd = Number.isFinite(x.down) && dM != null && x.down <= dM - 0.03;
              const why = quick ? (ru++, `rushed (approach ${fmt('appr', x.appr)} s${qd ? ', quick downswing' : ''})`) : slow ? (he++, `hesitated (${Number.isFinite(x.push) ? `approach ${fmt('appr', x.appr)} s` : 'no pushaway found'})`) : qd ? (ru++, `quick downswing (${fmt('down', x.down)} s)`) : 'timing normal: the hand alone';
              return `throw ${x.n} ${fmt('rot', x.rot)}°: ${why}`; });
            li.push(`⚡ <b>Breakdowns</b> (rotation 15°+ above your ${fmt('rot', rM)}°): ${desc.join(' · ')}${kRes(BK)}.${ru + he ? ` ${ru ? `${ru} rushed` : ''}${ru && he ? ', ' : ''}${he ? `${he} hesitated` : ''}: a break in rhythm gets fixed with your hand. Same unhurried rhythm every shot.` : ''}`); } }
        const ND = T.filter(x => !Number.isFinite(x.push) && Number.isFinite(x.appr)); if (ND.length >= 2 && ap.length >= 8) { const nm = median(ok(ND, 'appr')); li.push(`🚦 <b>Started differently on ${ND.length} throw${ND.length === 1 ? '' : 's'}</b>: the sensor couldn't find your pushaway${nm != null && apM != null && nm - apM >= 0.2 ? `, and those approaches ran long (${fmt('appr', nm)} s vs ${fmt('appr', apM)} s)` : ''}${kRes(ND)}. A hesitation or a different start: same start every time.`); }
        const PF = pairs.filter(p => p.first && p.sh), KK = PF.filter(p => p.sh.leaveTag === 'Strike' || (Array.isArray(p.sh.leavePins) && p.sh.leavePins.length === 0)).map(p => p.x), RR = PF.filter(p => !(p.sh.leaveTag === 'Strike' || (Array.isArray(p.sh.leavePins) && p.sh.leavePins.length === 0))).map(p => p.x);
        if (KK.length >= 5 && RR.length >= 5) { const dd = ['appr', 'push', 'down', 'swing'].map(f => { const a = median(ok(KK, f)), b = median(ok(RR, f)); const st = f === 'swing' ? 0.2 : 0.06; return a != null && b != null && Math.abs(a - b) >= st ? `${M[f].label.replace(' time', '').toLowerCase()} ${fmt(f, a)} vs ${fmt(f, b)}${f === 'swing' ? ' ft' : ' s'}` : ''; }).filter(Boolean);
          li.push(`🎳 <b>Your strikes vs the rest</b> (${KK.length} vs ${RR.length}): ${dd.length ? dd.join(' · ') + '. That\'s your good timing tonight.' : 'same timing. Timing wasn\'t the difference tonight.'}${Math.min(KK.length, RR.length) < 10 ? ' <span class="dim">(A lead, not proof.)</span>' : ''}`); }
        parts.push(`<div style="margin-top:10px"><b>⏱️ Timing</b> <span class="small dim">(typical tonight; your own patterns, the sensor can't see your feet)</span><div class="small">${tf.map(f => `${M[f].label.replace(' time', '')} ${fmt(f, median(vals(T, f)))} s`).join(' · ')}.${grew}</div>${li.length ? `<ul class="nr-list">${li.map(t => `<li>${t}</li>`).join('')}</ul>` : ''}</div>`); } } catch (_e) {}
    // 🪟 Hook window watch: each ball's hook distance from start to finish, and the throw where it got shorter and stayed short.
    try { const hw = hookWatch(pairs.length && !few ? pairs.filter(p => p.first).map(p => Object.assign({}, p.x, { _b: p.sh.ball })) : T.map(x => Object.assign({}, x, { _b: x.ball || D.sensorBall || '' })));
      if (hw.length) parts.push(`<div style="margin-top:10px"><b>🪟 Hook window</b> <span class="small dim">(hook distance, start to finish, per ball)</span><ul class="nr-list">${hw.map(t => `<li>${t}</li>`).join('')}</ul></div>`); } catch (_e) {}
    // 🔗 What moved together (15+ throws): one change upstream (the swing) often shows up as several release changes. Correlation, not proof.
    try { const U = used.filter(x => isFinite(x.swing)); if (U.length >= 15) { const r = (f, g) => { const A = U.filter(x => isFinite(x[f]) && isFinite(x[g])); if (A.length < 15) return null; const ma = A.reduce((t, x) => t + x[f], 0) / A.length, mb = A.reduce((t, x) => t + x[g], 0) / A.length; let sab = 0, sa = 0, sb = 0; A.forEach(x => { sab += (x[f] - ma) * (x[g] - mb); sa += (x[f] - ma) ** 2; sb += (x[g] - mb) ** 2; }); return sa && sb ? sab / Math.sqrt(sa * sb) : null; };
        const W = ['speed', 'rot', 'tilt', 'loft'].map(g => ({ g, c: r('swing', g) })).filter(o => o.c != null && Math.abs(o.c) >= 0.6);
        if (W.length) parts.push(`<div style="margin-top:10px"><b>🔗 What moved together</b> <span class="small dim">(${U.length} throws)</span><div class="small" style="opacity:1">When your backswing was higher, ${W.map(o => `${M[o.g].label.toLowerCase()} went ${o.c > 0 ? 'up' : 'down'}`).join(', ')} with it. One change upstream, not ${W.length + 1} separate problems: check your pushaway height and tempo before your hand. <span class="dim">(A pattern, not proof.${mixedPap ? ' The sensor moved between balls tonight, so swing height mixes two balls.' : ''})</span></div></div>`); } } catch (_e) {}
    // 🧭 Continuation profile + 💪 muscling test: your exit taps (finished right / rolled out / still turning) against the Witsee, all your nights.
    try { if (!sensorOnly && session) { const cl = (z) => { try { return window.BTCoach && window.BTCoach.classifyShot ? window.BTCoach.classifyShot(z).finish || '' : ''; } catch (_e) { return ''; } };
        let all = []; try { all = (typeof BT !== 'undefined' ? BT.lsGet(BT.KEYS.GAME_SESSIONS, []) : []) || []; } catch (_e) {}
        if (session.id && !all.some(S => S && S.id === session.id)) all = all.concat([session]);
        const ex = continuity(all, cl, session.house); if (ex) parts.push(ex); } } catch (_e) {}
    // 🎯 Target release (Bowler profile): tonight and each game against the release you're working toward.
    try { const tg = (lsGet('bt_bowler_v1', {}) || {}).target; if (tg && !sensorOnly) {
      // Rows = data points (fits a phone), columns = target, tonight, each game. Ball-motion rows are shown but not graded (ball and lane).
      const F = ['speed', 'rpm', 'tilt', 'rot', 'loft', 'loftAng', 'relH', 'swing', 'push', 'backT', 'down', 'appr', 'skid', 'hook', 'roll'].filter(f => M[f] && tg[f] != null && isFinite(tg[f]));
      const tol = { speed: 0.4, rpm: 8, tilt: 3, rot: 5, loft: 0.5, loftAng: 2, relH: 0.1, swing: 0.25, push: 0.15, backT: 0.03, down: 0.03, appr: 0.2, skid: 2, hook: 2, roll: 2 }, motion = { skid: 1, hook: 1, roll: 1 };
      const grp = few ? [['All', T]] : [['Tonight', used]].concat([1, 2, 3].map(g => [`G${g}`, pairs.filter(p => p.first && (Number(p.sh.gameNo) || 1) === g).map(p => p.x)]).filter(([, L]) => L.length >= 4));
      if (F.length && grp.length) {
        const offs = {}; const lab = (f) => ({ speed: 'Speed', rpm: 'Revs', tilt: 'Tilt', rot: 'Rotation', loft: 'Loft', loftAng: 'Loft angle', relH: 'Release ht', swing: 'Swing', push: 'Pushaway', backT: 'Backswing', down: 'Downswing', appr: 'Approach', skid: 'Skid', hook: 'Hook', roll: 'Roll' })[f];
        const rowsH = F.map(f => `<tr><td style="white-space:nowrap">${lab(f)}${motion[f] ? ' <span class="dim">·</span>' : ''}</td><td class="dim">${fmt(f, tg[f])}</td>${grp.map(([nm, L]) => { const a = median(vals(L, f)); if (a == null) return '<td>–</td>'; const d = a - tg[f], off = !motion[f] && Math.abs(d) > tol[f];
          if (off) (offs[nm] = offs[nm] || []).push(`${lab(f).toLowerCase()} ${signed(f, d)}${U(f)}`); return `<td style="white-space:nowrap">${fmt(f, a)}${off ? ` <b style="color:#f59e0b">${signed(f, d)}</b>` : motion[f] ? '' : ' ✓'}</td>`; }).join('')}</tr>`).join('');
        const gN = grp.filter(([nm]) => /^G\d/.test(nm)), lastG = gN.slice(-1)[0], firstG = gN[0], nmG = (x) => x.replace(/^G/, 'Game ');
        const line = lastG && offs[lastG[0]] ? `${nmG(lastG[0])} drifted from your target: ${offs[lastG[0]].join(', ')}.${firstG && firstG !== lastG && !offs[firstG[0]] ? ` ${nmG(firstG[0])} was on target, so it's the night wearing on you, not the plan.` : ''}` : grp.some(([nm]) => offs[nm]) ? `Off target: ${Object.entries(offs).map(([k, v]) => `${nmG(k)}: ${v.join(', ')}`).join('; ')}.` : 'On target all night. ✅';
        parts.push(`<div style="margin-top:10px"><b>🎯 Tonight vs your target release</b> <span class="small dim">(${esc(tg.from || 'Bowler profile')})</span><div style="overflow-x:auto"><table class="bs-tbl" style="font-size:13px;margin-top:4px"><tr><th></th><th>Target</th>${grp.map(([nm, L]) => `<th>${nm} <span class="dim">(${L.length})</span></th>`).join('')}</tr>${rowsH}</table></div><div class="small">${line} <span class="dim">· = ball motion: depends on ball and lane, shown, not graded.</span>${few ? ' (Few matched shots: a lead, not a verdict.)' : ''}</div></div>`);
      } } } catch (_e) {}
    if (base && !few) { const ch = changes(session.sensor.baseline.throws || [], used).map(changeText); parts.push(`<div style="margin-top:10px"><b>Tonight vs your warm-up</b>${ch.length ? `<ul class="nr-list">${ch.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : '<div class="small">Same release as your warm-up.</div>'}</div>`); }
    if (sensorOnly && !pairs.length) {
      // By ball (sensor file on its own, after a 🔁 ball switch was named): same release numbers and ball motion, ball against ball.
      const by = {}; T.forEach(x => { const b = x.ball || ''; if (b) (by[b] = by[b] || []).push(x); }); const B = Object.entries(by).filter(([, a]) => a.length >= 3);
      if (B.length >= 2) { const F = ['speed', 'rpm', 'rot', 'tilt', 'swing', 'skid', 'hook', 'roll'].filter(f => M[f]);
        parts.push(`<div style="margin-top:10px"><b>By ball</b> <span class="small dim">(middle of each ball's throws)</span>${table(['Ball', 'Throws'].concat(F.map(f => M[f].label.replace(/^Release /, ''))), B.map(([b, a]) => row([esc(b), String(a.length)].concat(F.map(f => { const v = median(a.map(x => x[f]).filter(Number.isFinite)); return v == null ? '–' : fmt(f, v); })))))}${(() => { const s0 = median(B[0][1].map(x => x.speed).filter(Number.isFinite)), s1 = median(B[1][1].map(x => x.speed).filter(Number.isFinite)); return s0 != null && s1 != null && Math.abs(s0 - s1) >= 0.6 ? `<div class="small" style="margin-top:4px;opacity:1">⚠️ You threw them at different speeds (${fmt('speed', s0)} vs ${fmt('speed', s1)} mph): part of the hook / roll difference is the speed, not the ball. Same speed next time for a clean comparison.</div>` : ''; })()}</div>`); } }
    if (pairs.length && !few) {
      // By ball (Game Day's ball for each matched shot)
      { const by = {}; pairs.forEach(p => { const b = p.sh.ball || '?'; (by[b] = by[b] || []).push(p.x); }); const B = Object.entries(by).filter(([, a]) => a.length >= 2);
        if (B.length >= 2) { const F = ['speed', 'rpm', 'rot', 'tilt', 'skid', 'hook'].filter(f => M[f]);
          parts.push(`<div style="margin-top:10px"><b>By ball</b> <span class="small dim">(the ball you logged in Game Day)</span>${table(['Ball', 'Throws'].concat(F.map(f => M[f].label.replace(/^Release /, ''))), B.map(([b, a]) => { const s2 = stats(a); return row([esc(b), String(a.length)].concat(F.map(f => s2[f] ? fmt(f, s2[f].avg) : '—'))); }))}</div>`); } }
      { const by = {}; pairs.filter(p => p.first).forEach(p => { const s = shapeWithPins(p), b = p.sh.ball || '?'; const o = by[b] = by[b] || { rolled: 0, snap: 0, n: 0 }; o.n++; if (s) o[s]++; });
        const L = Object.entries(by).filter(([, o]) => o.rolled + o.snap > 0);
        if (L.length) parts.push(`<div style="margin-top:10px"><b>Shape at the pins</b> <span class="small dim">(sensor phases, counted only when the pins agree)</span><ul class="nr-list">${L.map(([b, o]) => `<li><b>${esc(b)}:</b> ${o.rolled ? `${o.rolled} rolled out (slow burn: early read, long roll)` : ''}${o.rolled && o.snap ? ' · ' : ''}${o.snap ? `${o.snap} snap (long skid, short hook: the short window)` : ''} <span class="dim">of ${o.n}</span></li>`).join('')}</ul><div class="small dim">Rolled out → cleaner / smoother ball, more loft or speed. Snap → lower tilt, or surface on a strong core.</div></div>`); }
      parts.push(byGame(pairs));
      parts.push(strikesVsRest(pairs));
      parts.push(`<div style="margin-top:10px"><b>👁️ Your feel vs the sensor</b><ul class="nr-list">${feelChecks(pairs, used).map(t => `<li>${t}</li>`).join('')}</ul></div>`);
    }
    // PAP: after a 🔁 ball switch the sensor's PAP is only right in the ball the Witsee app has it set up in: use the first stretch (that ball).
    // PAP only from one ball: the Witsee app's ball if you threw it (else the ball with the most throws); a sensor-only file uses its first stretch.
    const papBall = gBalls.length > 1 ? (gBalls.includes(D && D.sensorBall) ? D.sensorBall : gBalls.map(b => [b, pairs.filter(p => p.sh && p.sh.ball === b).length]).sort((a, z) => z[1] - a[1])[0][0]) : '';
    const papT = D && D.segs && D.segs.length > 1 && !pairs.length ? T.slice(D.segs[0].a, D.segs[0].b + 1) : papBall ? pairs.filter(p => p.sh && p.sh.ball === papBall).map(p => p.x) : used;
    const papIn0 = papOnly(papT);
    if (papBall && papIn0.length) parts.push(`<div class="small dim" style="margin-top:10px">📍 PAP below is from your ${esc(papBall)} throws only: the sensor moved between balls tonight, and its PAP is measured from where it sits in each ball.</div>`);
    const papIn = papOnly(papT), s = stats(papIn), pp = profilePap(), papHas = papT.filter(x => Number.isFinite(x.papO)).length, papOff = papHas - papIn.length;
    if (papHas && !papIn.length && pp) parts.push(`<div class="small dim" style="margin-top:10px">📍 No PAP tonight: every reading was far from your normal (${esc(pp)}), so it's the sensor's seat in that ball, not your hand. The readings still mark ball switches.</div>`);
    if (D && D.segs && D.segs.length > 1 && !pairs.length && papIn.length) parts.push(`<div class="small dim" style="margin-top:10px">📍 PAP below is from throws ${(T[D.segs[0].a] || {}).n || 1}–${(T[D.segs[0].b] || {}).n || D.segs[0].b + 1} only: the sensor's PAP jumped when it moved to another ball, so the other throws' PAP isn't yours.</div>`);
    if (s.papO) parts.push(`<div class="small" style="margin-top:10px">📍 <b>PAP from the sensor:</b> ${frac(s.papO.avg)} over, ${frac(s.papU ? Math.abs(s.papU.avg) : null)} ${s.papU && s.papU.avg < 0 ? 'down' : 'up'} (throw to throw ±${frac(s.papO.sd)}${papOff ? `; ${papOff} reading${papOff === 1 ? '' : 's'} far from your normal left out` : ''})${pp ? ` · your saved PAP: ${esc(pp)}` : ''}. One session isn't enough to change your PAP: watch it over a few nights.</div>`);
    return parts.join('');
  }

  function throwListHTML(T) {
    const tm = (t) => new Date(t).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', second: '2-digit' });
    return table(['#', 'Time', 'mph', 'rpm', 'Rot', 'Tilt', 'Loft', 'Skid', 'Hook', 'Roll', 'PAP over'],
      T.map(x => row([String(x.n), tm(x.t), fmt('speed', x.speed), fmt('rpm', x.rpm), fmt('rot', x.rot), fmt('tilt', x.tilt), fmt('loft', x.loft), fmt('skid', x.skid), fmt('hook', x.hook), fmt('roll', x.roll), x.papO != null ? frac(x.papO) : '—'])));
  }

  // ---------- sensor-only sessions ----------
  function sessions() { return lsGet(SESS_KEY, []) || []; }
  function saveSessions(a) { return lsSet(SESS_KEY, a); }
  function newSession(parsed, fileName, ball) {
    const a = sessions(), T = parsed.throws;
    const o = { id: 'sns_' + Math.random().toString(36).slice(2, 10), savedAt: T[0].t, file: fileName || '', sensorName: parsed.sensorName, sensorBall: parsed.ballName, ball: ball || '', throws: T.map(pick), kind: 'practice', segs: parsed.segs || null };
    const dup = a.findIndex(x => x.throws && x.throws.length === o.throws.length && x.throws[0].t === o.throws[0].t);
    if (dup >= 0) a.splice(dup, 1);
    a.unshift(o); saveSessions(a); return o;
  }

  const CSS = `.sn-tw{overflow-x:auto;margin-top:6px}.sn-t{border-collapse:collapse;font-size:13px;min-width:100%}.sn-t th,.sn-t td{padding:4px 6px;text-align:right;white-space:nowrap;border-bottom:1px solid rgba(127,127,127,.2)}.sn-t th:first-child,.sn-t td:first-child{text-align:left}.sn-t th{font-weight:700;opacity:.8}.sn-pick{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:8px}.sn-pick select{flex:1;min-width:160px}`;
  function css() { if (document.getElementById('snCss')) return; const st = document.createElement('style'); st.id = 'snCss'; st.textContent = CSS; document.head.appendChild(st); }

  // Opens the phone's file picker for a CSV and hands back the text.
  function pickFile(cb) {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.csv,text/csv,text/plain'; inp.style.display = 'none';
    inp.onchange = () => { const f = inp.files && inp.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => cb(String(r.result || ''), f.name); r.readAsText(f); inp.remove(); };
    document.body.appendChild(inp); inp.click();
  }

  window.BTSensor = { successProfile, successHTML, ALL, eyeAccuracy, shapeOf, shapeWithPins, esc, parse, stats, match, attach, guessBall, reviewHTML, throwListHTML, changes, changeText, frac, fmt, sessions, saveSessions, newSession, pickFile, css, lsGet, lsSet, MAP_KEY, PREF_KEY, SESS_KEY, M };
})();
