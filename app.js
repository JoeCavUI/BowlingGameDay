/* Bowling Tool - shared app.js (no modules)
   - One stable CSV loader used everywhere
   - Standardized localStorage keys
   - Small UI helpers
*/

(function () {
  // Bump this string each build so pages can display it and cache-bust resources.
  const APP_VERSION = 'v230-beta167';
  const KEYS = {
    CSV_CACHE: 'bt_csv_cache_v1',          // stringified { savedAt, name, rows }
    BOWLER: 'bt_bowler_v1',               // stringified object
    OIL_PATTERNS: 'bt_oil_patterns_v1',   // stringified array
    HOUSES: 'bt_houses_v1',               // stringified array
    ARSENAL_SETS: 'bt_arsenal_sets_v1',   // stringified array
    LEAGUES: 'bt_leagues_v1',             // stringified array
    GAME_SESSIONS: 'bt_game_sessions_v1', // stringified array
    BALL_TWEAKS: 'bt_ball_tweaks_v1',      // stringified { [ballName]: { hook, length, backend } } where values are ints -10..+10
  };


  // Bundled fallback CSV (works even when opening via file:// where fetch is blocked)
  const DEFAULT_DATABALLS_CSV = `#,Brand,Ball Name,Pin Location,Cover,Core,VLS,PAP,PSA,Val,Dual Angle,Drill Angle,PAP,Val,Total Angle,Specs,RG,Diff,PSA,Surface,Cover Name,Cover Strength
1,900 Global,Reality Check #1,Up,Hybrid,Asym,,4.796,4.024,1.686,,49,4.796,27,76,,2.49,0.052,0.018,4000,S84 Beta Hybrid,7
2,900 Global,Reality Check #2,Up,Hybrid,Asym,,5.291,6.302,1.253,,82,5.291,18,100,,2.49,0.052,0.018,4000,S84 Beta Hybrid,7
3,Motiv,Venom Blue Coral,Up,Hybrid,Asym,,5.506,3.063,2.766,,42,5.506,41,83,,2.47,0.036,0.013,4000,Coercion MFH Hybrid,4
4,Storm,Absolute,Up,Hybrid,Asym,,5.283,5.012,2.276,,68,5.283,35,103,,2.48,0.05,0.021,4000,R2S Deep Hybrid,7
5,Brunswick,Crown Victory,Up,Hybrid,Sym,,5.817,N/A,2.855,,75,5.817,42,117,,2.54,0.045,N/A,Compound,HK22 Savvy Hook Hybrid,4
6,Storm,HyRoad #1,Up,Hybrid,Sym,,6.117,N/A,3.073,,76,6.117,44,120,,2.57,0.046,N/A,3000,R2S Hybrid,6
7,Storm,HyRoad #2,Up,Hybrid,Sym,,6.094,N/A,3.333,,76,6.094,48,124,,2.57,0.046,N/A,4000,R2S Hybrid,6
8,Storm,All Road,Up,Hybrid,Sym,,5.258,N/A,2.666,,74,5.258,41,115,,2.57,0.046,N/A,4000,NRG Hybrid,5
9,Storm,All Road SP,Short,Hybrid,Sym,,2.707,N/A,2.270,,58,2.707,76,134,,2.57,0.046,N/A,4000,NRG Hybrid,5
10,Storm,Code Black,Up,Pearl,Asym,,4.672,3.696,1.570,,43,4.672,25,68,,2.5,0.058,0.02,Compound,R2S Pearl,6
11,Storm,Dark Code,Up,Pearl,Asym,,5.459,3.401,2.513,,46,5.459,38,84,,2.5,0.058,0.02,1500 Polish,ReX Pearl,8
12,Storm,Infinite Physix,Up,Pearl,Asym,,3.413,4.542,1.557,,49,3.413,33,82,,2.48,0.053,0.017,4000,ReX Pearl,8
13,Storm,Equinox,Up,Pearl,Asym,,5.989,3.416,3.090,,49,5.989,44,93,,2.48,0.054,0.018,4000,A1S Pearl,6
14,Storm,DNA Coil,Up,Pearl,Asym,,6.043,3.672,2.062,,49,6.043,29,78,,2.47,0.053,0.023,4000,EXO Pearl,7
15,Storm,Physix Blackout,Short,Pearl,Asym,,3.284,5.526,1.568,,70,3.284,35,105,,2.47,0.055,0.018,4000,NeX Pearl,8
16,Storm,Vitual Energy Blackout,Up,Pearl,Asym,,4.935,3.099,3.232,,42,4.935,53,95,,2.48,0.052,0.02,4000,ReX Pearl,7
17,Roto Grip,Gremlin,Up,Pearl,Asym,,5.495,3.326,2.897,,46,5.495,44,90,,2.5,0.058,0.01,Polish,V-R1 Pearl,5
18,Storm,Next Factor,Up,Pearl,Asym,,6.014,3.495,2.766,,49,6.014,40,89,,2.56,0.051,0.017,Polish,R3S Pearl,6
19,Roto Grip,Exotic Gem #1,Up,Pearl,Asym,,4.794,3.986,1.815,,49,4.794,29,78,,2.47,0.053,0.016,Polish,MicroTrax Pearl,7
20,Roto Grip,Exotic Gem #2,Down,Pearl,Asym,,4.419,5.119,3.849,,77,4.419,74,151,,2.47,0.053,0.016,Polish,MicroTrax Pearl,7
21,Motiv,Evoke Hysteria,Up,Pearl,Asym,,6.711,4.787,3.499,,69,6.711,48,117,,2.48,0.05,0.015,4000,Propulsion MXV Pearl,7
22,900 Global,Zen Gold Label,Up,Pearl,Sym,,6.043,N/A,2.062,,75,6.043,29,104,,2.49,0.051,N/A,Polish,Reserve Blend 801 Pearl,5
23,Storm,Typhoon,Up,Pearl,Sym,,5.858,N/A,4.156,,75,5.858,61,136,,2.53,0.042,N/A,Polish,Reactor Pearl,5
24,900 Global,Zen 25,Up,Pearl,Sym,,6.025,N/A,2.573,,75,6.025,37,112,,2.48,0.053,N/A,4000,Reserve Blend 83 Pearl,5
25,900 Global,Ember,Up,Pearl,Sym,,6.297,N/A,1.780,,76,6.297,25,101,,2.49,0.044,N/A,Polish,Reserve Blend 82 Pearl,5
26,Storm,HyRoad 40,Short,Pearl,Sym,,2.833,N/A,2.663,,63,2.833,90,153,,2.57,0.046,N/A,Polish,A1S Pearl,5
27,Storm,Ion Pro,Down,Solid,Asym,,5.290,3.041,4.260,,46,5.290,68,114,,2.47,0.035,0.014,5000,TX-16 Solid,9
28,900 Global,Zen Master #1,Up,Solid,Sym,,4.672,N/A,1.506,,72,4.672,24,96,,2.49,0.051,N/A,4000,S77 Response Solid,7
29,900 Global,Zen Master #2,Up,Solid,Sym,,6.162,N/A,2.302,,76,6.162,33,109,,2.49,0.051,N/A,4000,S77 Response Solid,7
30,Storm,Phaze 2,Up,Solid,Sym,,6.031,N/A,2.445,,75,6.031,35,110,,2.48,0.051,N/A,4000,TX-16 Solid,8
31,Storm,Level,Up,Solid,Sym,,5.753,N/A,2.864,,75,5.753,42,117,,2.59,0.027,N/A,4000,RPM Solid,6
32,Motiv,Venom Shock #1,Up,Solid,Sym,,5.871,N/A,2.977,,75,5.871,43,118,,2.48,0.034,N/A,4000,Turmoil MFS Solid,5
33,Motiv,Venom Shock #2,Up,Solid,Sym,,6.245,N/A,3.056,,76,6.245,43,119,,2.48,0.034,N/A,4000,Turmoil MFS Solid,5
34,Roto Grip,Hustle Camo,Up,Solid,Sym,,5.516,N/A,2.635,,75,5.516,39,114,,2.53,0.03,N/A,4000,VTC Solid,3
35,Storm,ProMotion,Up,Solid,Sym,,5.753,N/A,2.864,,75,5.753,42,117,,2.52,0.049,N/A,4000,SPEC Solid,7`;

  function $(sel, root) {
    return (root || document).querySelector(sel);
  }
  function $all(sel, root) {
    return Array.from((root || document).querySelectorAll(sel));
  }

  function safeParse(json, fallback) {
    try {
      const v = JSON.parse(json);
      return v ?? fallback;
    } catch (_e) {
      return fallback;
    }
  }

  function lsGet(key, fallback) {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return safeParse(raw, fallback);
  }

  function lsSet(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
    try { spareMemo.clear(); } catch (_e) {}
  }

  function lsMergeObject(key, patchObj) {
    const cur = lsGet(key, {});
    const next = Object.assign({}, (cur && typeof cur === 'object') ? cur : {}, patchObj || {});
    lsSet(key, next);
    return next;
  }

  
  // --- League helpers ---
  function uid(prefix) {
    return (prefix || 'id') + '_' + Math.random().toString(36).slice(2, 9) + '_' + Date.now().toString(36);
  }

  function getLeagues() {
    const arr = lsGet(KEYS.LEAGUES, []);
    return Array.isArray(arr) ? arr : [];
  }

  // 🏠 House read: one general observation about how a house plays. Saved on the house (and the league when one is picked).
  const HOUSE_READ_KEY = 'bt_house_read_v1';
  function houseReadOptions(lefty) { const dIn = lefty ? 'Right' : 'Left';
    return [['', 'Not sure / mixed'], ['easy', 'Plays easy (room to miss)'], ['sport', 'Tight (plays like a sport shot)'], ['dry', 'Dry backends (hooks hard late)'], ['burn', 'Burns up fast (moves early)'], ['carry', 'Carrydown (holds / goes long late)'], ['opens', `${dIn} opens up (two-handers, high revs)`], ['holds', `${dIn} stays oily (friction outside)`]]; }
  const hrKey = (h) => String(h || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  function houseRead(house, leagueId) { try { const l = leagueId ? getLeagueById(leagueId) : null; if (l && l.wear) return l.wear; const m = lsGet(HOUSE_READ_KEY, {}) || {}; return m[hrKey(house)] || ''; } catch (_e) { return ''; } }
  function setHouseRead(house, v, leagueId) { const m = lsGet(HOUSE_READ_KEY, {}) || {}; if (hrKey(house)) { if (v) m[hrKey(house)] = v; else delete m[hrKey(house)]; lsSet(HOUSE_READ_KEY, m); } if (leagueId) setLeague(leagueId, { wear: v }); }

  // League fields Coach uses (e.g. wear: how the inside plays on this league: 'opens' | 'holds' | '').
  function setLeague(id, patch) {
    const leagues = getLeagues();
    const l = leagues.find(x => x.id === id);
    if (!l) return null;
    Object.assign(l, patch || {});
    lsSet(KEYS.LEAGUES, leagues);
    return l;
  }
  function leagueByName(name, houseName) {
    const k = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const n = k(name); if (!n) return null;
    const hk = k(houseName);
    const L = getLeagues().filter(l => k(l.name) && (n.includes(k(l.name).slice(0, 10)) || k(l.name).includes(n.slice(0, 10))));
    return L.find(l => !hk || k(l.houseId) === hk || k(l.houseId).startsWith(hk) || hk.startsWith(k(l.houseId))) || L[0] || null;
  }

  function addLeague(name, houseId) {
    const nm = String(name || '').trim();
    if (!nm) return null;
    const leagues = getLeagues();
    const exists = leagues.find(l => String(l.name || '').toLowerCase() === nm.toLowerCase() && String(l.houseId||'')===String(houseId||''));
    if (exists) return exists;
    const obj = { id: uid('lg'), name: nm, houseId: houseId || '' , createdAt: Date.now() };
    leagues.unshift(obj);
    lsSet(KEYS.LEAGUES, leagues);
    return obj;
  }

  function getLeagueById(id) {
    const leagues = getLeagues();
    return leagues.find(l => String(l.id) === String(id)) || null;
  }

// --- CSV parsing (quoted fields supported) ---
  function parseCSV(text) {
    const rows = [];
    let row = [];
    let cur = '';
    let inQuotes = false;

    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      const next = text[i + 1];

      if (inQuotes) {
        if (ch === '"' && next === '"') {
          cur += '"';
          i++;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          cur += ch;
        }
      } else {
        if (ch === '"') {
          inQuotes = true;
        } else if (ch === ',') {
          row.push(cur);
          cur = '';
        } else if (ch === '\n') {
          row.push(cur);
          cur = '';
          if (row.some(c => String(c).trim() !== '')) rows.push(row);
          row = [];
        } else if (ch === '\r') {
          // ignore
        } else {
          cur += ch;
        }
      }
    }

    row.push(cur);
    if (row.some(c => String(c).trim() !== '')) rows.push(row);
    if (rows.length < 2) return [];

    const header0 = rows[0].map(h => String(h || '').trim());
    // Duplicate headers (VLS "PAP, PSA, Val" then Dual Angle "PAP, Val" then core "PSA"): the LAST copy keeps the
    // plain name (what the motion model reads); earlier copies are kept as "PAP#1", "PSA#1", "Val#1".
    const header = header0.map((h, i) => (h && header0.indexOf(h, i + 1) !== -1) ? `${h}#${header0.slice(0, i + 1).filter(x => x === h).length}` : h);
    const out = [];
    for (let r = 1; r < rows.length; r++) {
      const obj = {};
      for (let c = 0; c < header.length; c++) {
        const k = header[c] || `col_${c}`;
        obj[k] = rows[r][c] ?? '';
      }
      out.push(obj);
    }
    return out;
  }

  function readFileAsText(file) {
    return new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => resolve(String(fr.result || ''));
      fr.onerror = () => reject(fr.error || new Error('Failed to read file'));
      fr.readAsText(file);
    });
  }

  async function loadCSVFromUpload(file) {
    const text = await readFileAsText(file);
    const rows = parseCSV(text);
    const payload = {
      savedAt: Date.now(),
      name: file.name,
      rows
    };
    lsSet(KEYS.CSV_CACHE, payload);
    return payload;
  }

  async function loadCSVFromFetch(url) {
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) throw new Error(`CSV fetch failed: ${res.status}`);
    const text = await res.text();
    const rows = parseCSV(text);
    const payload = {
      savedAt: Date.now(),
      name: url,
      rows
    };
    lsSet(KEYS.CSV_CACHE, payload);
    return payload;
  }

  // Balls added by hand on the Arsenal page ("Save to Arsenal").
  const CUSTOM_BALLS_KEY = 'bt_custom_balls_v1';
  function customBalls() {
    const v = lsGet(CUSTOM_BALLS_KEY, []);
    return Array.isArray(v) ? v : [];
  }
  function withCustomBalls(rows) {
    const base = (Array.isArray(rows) ? rows : []).filter(r => !(r && r.__custom));
    const names = new Set(base.map(r => ballName(r).toLowerCase()));
    const extra = customBalls().filter(r => r && !names.has(ballName(r).toLowerCase()));
    return base.concat(extra);
  }

  // Returns the CSV payload with hand-added balls appended (custom balls are never written into the CSV cache).
  async function ensureCSVLoaded() {
    const p = await ensureCSVLoadedRaw();
    const rows = withCustomBalls(p && Array.isArray(p.rows) ? p.rows : []);
    if (!p && !rows.length) return null;
    return Object.assign({}, p || { name: 'my balls', savedAt: Date.now() }, { rows });
  }

  // Your ball list: whatever you uploaded (or the sample you chose to load). New installs start EMPTY:
  // each bowler uploads their own spreadsheet or adds balls by hand. (Before v82 every install auto-loaded
  // databalls.csv, which is the app owner's own arsenal.)
  async function ensureCSVLoadedRaw() {
    const cached = lsGet(KEYS.CSV_CACHE, null);
    if (cached && Array.isArray(cached.rows) && cached.rows.length) return cached;
    return null;
  }
  // "Try the sample arsenal": loads databalls.csv on purpose.
  async function loadSampleArsenal() {
    const cached = lsGet(KEYS.CSV_CACHE, null);
    if (cached && Array.isArray(cached.rows) && cached.rows.length) return cached;
    // Try fetch first (works when served over http(s)).
    try {
      return await loadCSVFromFetch('databalls.csv');
    } catch (e) {
      // Fallback to bundled CSV for file:// usage.
      try {
        if (DEFAULT_DATABALLS_CSV && DEFAULT_DATABALLS_CSV.trim().length) {
          const rows = parseCSV(DEFAULT_DATABALLS_CSV);
          const p = { savedAt: Date.now(), name: 'databalls.csv (bundled)', rows };
          lsSet(KEYS.CSV_CACHE, p);
          return p;
        }
      } catch (_e2) {}
      return null;
    }
  }

  // Retired balls stay in your history but leave your active arsenal (chart, bags, Coach).
  // Inches: "4.5", "4 1/2", "4-1/2", "4 1/2\"" → 4.5 ; blank → null ; junk → NaN
  // 🎯 Continuous improvement: one goal per night, shown before you bowl next time, graded the night after.
  const GOALS_KEY = 'bt_goals_v1';
  const hk = (h) => String(h || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  function goalsAll() { const g = lsGet(GOALS_KEY, []); return Array.isArray(g) ? g : []; }
  function goalFor(house) { const G = goalsAll().filter(g => !g.result); const k = hk(house); return G.filter(g => hk(g.house) === k).sort((a, b) => b.at - a.at)[0] || G.sort((a, b) => b.at - a.at)[0] || null; }
  function setGoal(g) { const G = goalsAll().filter(x => x.from !== g.from); G.push(g); lsSet(GOALS_KEY, G.slice(-40)); }
  function gradeGoal(id, result) { const G = goalsAll(); const g = G.find(x => x.id === id); if (g) { Object.assign(g, result); lsSet(GOALS_KEY, G); } }
  function goalBanner(house) { const g = goalFor(house); if (!g) return ''; const esc2 = (t) => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); return `<div class="goal-banner">🎯 <b>Goal from last time:</b> ${esc2(String(g.text || '').replace(/\s*\(you saw [^)]*\)/, ''))}</div>`; }

  // 📐 Storm VLS ⇄ Dual Angle. Same three points on the ball, two notations (spherical trig on a 27" ball).
  //   VLS: pin-to-PAP × PSA-to-PAP × pin buffer (pin to VAL).  Dual angle: drill angle (at the pin, PAP line → PSA line) × pin-to-PAP × VAL angle (at the PAP).
  //   pin buffer: sin(b) = sin(p)·sin(VAL);  PSA-to-PAP: cos(q) = cos(p)cos(m) + sin(p)sin(m)cos(drill), m = pin-to-PSA (from the spec sheet for asym; 5¾" default for sym).
  const BALL_R = 27 / (2 * Math.PI), D2R = Math.PI / 180;
  function daToVls(drill, pin, val, pinPsa) {
    const m = (Number(pinPsa) || symPinPsa()) / BALL_R, p = Number(pin) / BALL_R;
    if (![drill, pin, val].every(x => Number.isFinite(Number(x))) || p <= 0) return null;
    const b = Math.asin(Math.min(1, Math.sin(p) * Math.sin(Number(val) * D2R)));
    const q = Math.acos(Math.max(-1, Math.min(1, Math.cos(p) * Math.cos(m) + Math.sin(p) * Math.sin(m) * Math.cos(Number(drill) * D2R))));
    const r8 = (x) => Math.round(x * BALL_R * 8) / 8; // to the eighth, the way a pin buffer is quoted
    return { pin: Number(pin), psa: r8(q), buf: r8(b) };
  }
  function vlsToDa(pin, psa, buf, pinPsa) {
    const m = (Number(pinPsa) || symPinPsa()) / BALL_R, p = Number(pin) / BALL_R, q = Number(psa) / BALL_R, b = Number(buf) / BALL_R;
    if (![pin, psa, buf].every(x => Number.isFinite(Number(x))) || p <= 0) return null;
    const sv = Math.sin(b) / Math.sin(p), cd = (Math.cos(q) - Math.cos(p) * Math.cos(m)) / (Math.sin(p) * Math.sin(m));
    if (sv > 1.0001 || Math.abs(cd) > 1.0001) return null; // those three distances can't all be true on one ball
    return { drill: Math.round(Math.acos(Math.max(-1, Math.min(1, cd))) / D2R), pin: Number(pin), val: Math.round(Math.asin(Math.min(1, sv)) / D2R) };
  }
  // Pin-to-PSA used for symmetric balls. Default 5¾": per Mo Pinel, a drilled symmetric ball's PSA usually ends up in the thumb hole. Your own value is remembered.
  const SYM_PSA_KEY = 'bt_sym_pin_psa_v1';
  function symPinPsa() { const v = Number(lsGet(SYM_PSA_KEY, null)); return Number.isFinite(v) && v > 0 ? v : 5.75; }
  function setSymPinPsa(v) { const n = Number(v); if (Number.isFinite(n) && n > 0) lsSet(SYM_PSA_KEY, n); }
  // Wire a form: type either notation, the other fills in (and stays yours once you type in it).
  function wireLayoutConvert(f) {
    const num = (el) => { const v = parseInches(el && el.value); return Number.isFinite(v) ? v : NaN; };
    const deg = (el) => { const v = parseFloat(String(el && el.value || '').replace(/[°\s]/g, '')); return Number.isFinite(v) ? v : NaN; };
    const fmtIn = (x) => { const w = Math.floor(x + 1e-9), fr = Math.round((x - w) * 8); return fr === 0 ? String(w) : fr === 8 ? String(w + 1) : `${w ? w + ' ' : ''}${{ 1: '1/8', 2: '1/4', 3: '3/8', 4: '1/2', 5: '5/8', 6: '3/4', 7: '7/8' }[fr]}`; };
    let last = null; // 'vls' | 'da'
    const say = (t) => { if (f.note) f.note.textContent = t; };
    const pinPsa = () => { const v = num(f.pinPsa); return Number.isFinite(v) && v > 0 ? v : symPinPsa(); };
    const fill = (el, v) => { if (!el) return; if (el.value.trim() && !el.dataset.auto) return false; el.value = v; el.dataset.auto = '1'; return true; };
    const run = () => {
      const p = num(f.pin); if (!Number.isFinite(p)) { say(''); return; }
      if (last === 'vls') { const r = vlsToDa(p, num(f.psa), num(f.buf), pinPsa()); if (!r) { if (Number.isFinite(num(f.psa)) && Number.isFinite(num(f.buf))) say('Those VLS numbers don\'t fit together on one ball: check them.'); return; }
        const a = fill(f.drill, String(r.drill)), b = fill(f.val, String(r.val)); if (a || b) say(`↳ Dual angle: ${r.drill}° × ${fmtIn(p)}" × ${r.val}° (pin-to-PSA ${fmtIn(pinPsa())}")`); }
      if (last === 'da') { const r = daToVls(deg(f.drill), p, deg(f.val), pinPsa()); if (!r) return;
        const a = fill(f.psa, fmtIn(r.psa)), b = fill(f.buf, fmtIn(r.buf)); if (a || b) say(`↳ VLS: ${fmtIn(p)}" × ${fmtIn(r.psa)}" × ${fmtIn(r.buf)}" (pin-to-PSA ${fmtIn(pinPsa())}")`); }
    };
    const own = (el, side) => el && el.addEventListener('input', () => { delete el.dataset.auto; last = side; run(); });
    own(f.psa, 'vls'); own(f.buf, 'vls'); own(f.drill, 'da'); own(f.val, 'da');
    if (f.pin) f.pin.addEventListener('input', run);
    if (f.pinPsa) f.pinPsa.addEventListener('input', () => { if (f.isSym && f.isSym()) { const v = num(f.pinPsa); if (Number.isFinite(v) && v > 0) setSymPinPsa(v); } [f.psa, f.buf, f.drill, f.val].forEach(el => { if (el && el.dataset.auto) el.value = ''; }); run(); });
    // Start: whichever side is complete fills the empty side.
    if (Number.isFinite(num(f.psa)) && Number.isFinite(num(f.buf))) { last = 'vls'; run(); } else if (Number.isFinite(deg(f.drill)) && Number.isFinite(deg(f.val))) { last = 'da'; run(); }
  }
  function parseInches(s) {
    const t = String(s == null ? '' : s).trim().replace(/["″]/g, '');
    if (!t) return null;
    const m = t.match(/^(\d+(?:\.\d+)?)?[\s-]*(?:(\d+)\/(\d+))?$/);
    if (m && (m[1] || m[2])) return +((Number(m[1] || 0) + (m[2] ? Number(m[2]) / Number(m[3]) : 0)).toFixed(3));
    return NaN;
  }
  // Layout → the same columns the spreadsheet uses (VLS "PAP#1/PSA#1/Val#1" + dual-angle "PAP/Val/Drill Angle/Total Angle").
  function layoutColumns(L) {
    const out = {}; L = L || {};
    if (Number.isFinite(L.pinToPAP)) { out['PAP#1'] = String(L.pinToPAP); out['PAP'] = String(L.pinToPAP); }
    if (Number.isFinite(L.psaToPAP)) out['PSA#1'] = String(L.psaToPAP);
    if (Number.isFinite(L.pinBuffer)) out['Val#1'] = String(L.pinBuffer);
    if (Number.isFinite(L.drill)) out['Drill Angle'] = String(L.drill);
    if (Number.isFinite(L.val)) out['Val'] = String(L.val);
    if (Number.isFinite(L.drill) && Number.isFinite(L.val)) out['Total Angle'] = String(L.drill + L.val);
    return out;
  }
  // Balls added before v89 kept their layout in a hidden "__layout" note: move it into the real columns once.
  function migrateLayouts(key) {
    const arr = lsGet(key, []); if (!Array.isArray(arr)) return;
    let ch = false;
    arr.forEach(r => {
      if (!r || !r.__layout || r.__layoutMigrated) return;
      let L = {}; try { L = JSON.parse(r.__layout) || {}; } catch (_e) {}
      const cols = layoutColumns(L);
      Object.entries(cols).forEach(([k, v]) => { const cur = getField(r, [k], ''); if (!String(cur ?? '').trim()) r[k] = v; });
      r.__layoutMigrated = '1'; ch = true;
    });
    if (ch) lsSet(key, arr);
  }
  try { migrateLayouts(CUSTOM_BALLS_KEY); migrateLayouts('bt_proposed_balls_v1'); } catch (_e) {}
  // The same night saved twice (identical shots): keep the newest copy only.
  try { const ss = lsGet(KEYS.GAME_SESSIONS, []); if (Array.isArray(ss) && ss.length > 1) { const seen = new Set(), keep = [];
    ss.slice().sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0)).forEach(o => { const k = (o.shots || []).map(x => x && x.id).filter(Boolean).sort().join('|'); if (k && seen.has(k)) return; if (k) seen.add(k); keep.push(o); });
    if (keep.length < ss.length) { const ks = new Set(keep); lsSet(KEYS.GAME_SESSIONS, ss.filter(o => ks.has(o))); } } } catch (_e) {}

  // ---- Edit a ball (name, specs, layout) on the phone ----
  // patch keys: name, brand, cover, core, rg, diff, psa (intermediate diff), surface, pin (pin location),
  //             vlsPin, vlsPsa, vlsBuf (VLS inches), drill, val (dual-angle degrees). Total angle = drill + val.
  // A rename carries the ball's sliders, care/retired, bags, Game Day shots and PinPal matches to the new name.
  const EDIT_FIELDS = {
    name: ['Ball Name'], brand: ['Brand'], cover: ['Cover'], core: ['Core'], rg: ['RG'], diff: ['Diff'], psa: ['PSA'],
    surface: ['Surface'], pin: ['Pin Location'], vlsPin: ['PAP#1'], vlsPsa: ['PSA#1'], vlsBuf: ['Val#1'],
    drill: ['Drill Angle'], dualPin: ['PAP'], val: ['Val'], total: ['Total Angle'],
    coverName: ['Cover Name'], coverStrength: ['Cover Strength'],
  };
  function setFieldOn(row, names, value) {
    const keys = Object.keys(row); const want = normKey(names[0]);
    const hit = keys.find(k => normKey(k) === want);
    row[hit || names[0]] = value;
  }
  function editBall(oldName, patch) {
    const old = String(oldName || '').trim(); if (!old) return { ok: false, msg: 'No ball picked.' };
    const newName = String(patch.name == null ? old : patch.name).trim();
    if (!newName) return { ok: false, msg: 'The ball needs a name.' };
    const cache = lsGet(KEYS.CSV_CACHE, null) || null;
    const csvRows = cache && Array.isArray(cache.rows) ? cache.rows : [];
    const customs = customBalls();
    const allNames = withCustomBalls(csvRows).map(r => ballName(r).toLowerCase());
    if (newName.toLowerCase() !== old.toLowerCase() && allNames.includes(newName.toLowerCase())) return { ok: false, msg: `You already have a ball named "${newName}".` };
    const proposed = lsGet('bt_proposed_balls_v1', []) || [];
    let row = csvRows.find(r => ballName(r) === old), where = 'csv';
    if (!row) { row = customs.find(r => ballName(r) === old); where = 'custom'; }
    if (!row) { row = proposed.find(r => ballName(r) === old); where = 'proposed'; }
    if (!row) return { ok: false, msg: 'Could not find that ball.' };
    const p = Object.assign({}, patch);
    if (p.vlsPin != null) p.dualPin = p.vlsPin;            // one pin-to-PAP, written to both layout blocks
    const d = Number(p.drill), v = Number(p.val);
    if (p.drill != null || p.val != null) { const dd = Number.isFinite(d) ? d : Number(getField(row, ['Drill Angle'], '')); const vv = Number.isFinite(v) ? v : Number(getField(row, ['Val'], '')); if (Number.isFinite(dd) && Number.isFinite(vv)) p.total = String(dd + vv); }
    for (const [k, names] of Object.entries(EDIT_FIELDS)) if (p[k] != null && k !== 'name') setFieldOn(row, names, String(p[k]).trim());
    if (newName !== old) setFieldOn(row, EDIT_FIELDS.name, newName);
    if (where === 'csv') lsSet(KEYS.CSV_CACHE, Object.assign({}, cache, { rows: csvRows, editedAt: Date.now() }));
    else if (where === 'custom') lsSet(CUSTOM_BALLS_KEY, customs);
    else lsSet('bt_proposed_balls_v1', proposed);
    if (newName !== old) renameEverywhere(old, newName, withCustomBalls(csvRows).map(r => ballName(r)));
    return { ok: true, name: newName, renamed: newName !== old };
  }
  // Delete ONE ball (the first entry with that name: a double-entered ball keeps its other copy and all its data).
  // When no ball with that name is left, it also comes out of saved bags, sliders, care and PinPal matches.
  // Game Day sessions keep the shots thrown with it (that's history).
  function deleteBall(name) {
    const nm = String(name || '').trim(); if (!nm) return { ok: false, msg: 'No ball picked.' };
    const cache = lsGet(KEYS.CSV_CACHE, null) || null;
    const csvRows = cache && Array.isArray(cache.rows) ? cache.rows : [];
    const customs = customBalls();
    // A hand-added copy goes first (that's usually the double entry); then the spreadsheet copy.
    let i = customs.findIndex(r => ballName(r) === nm), where = 'custom';
    if (i < 0) { i = csvRows.findIndex(r => ballName(r) === nm); where = 'csv'; }
    if (i < 0) return { ok: false, msg: 'Could not find that ball.' };
    if (where === 'csv') { csvRows.splice(i, 1); lsSet(KEYS.CSV_CACHE, Object.assign({}, cache, { rows: csvRows, editedAt: Date.now() })); }
    else { customs.splice(i, 1); lsSet(CUSTOM_BALLS_KEY, customs); }
    const left = csvRows.some(r => ballName(r) === nm) || customs.some(r => ballName(r) === nm);
    if (!left) {
      const drop = (key) => { const o = lsGet(key, {}); if (o && typeof o === 'object' && Object.prototype.hasOwnProperty.call(o, nm)) { delete o[nm]; lsSet(key, o); } };
      drop(KEYS.BALL_TWEAKS); drop(BALL_CARE_KEY);
      const sets = lsGet(KEYS.ARSENAL_SETS, []);
      if (Array.isArray(sets)) { let ch = false; sets.forEach(s => { if (Array.isArray(s.balls)) { const n0 = s.balls.length; s.balls = s.balls.filter(b => (typeof b === 'string' ? b : b && b.name) !== nm); if (s.balls.length !== n0) ch = true; } }); if (ch) lsSet(KEYS.ARSENAL_SETS, sets); }
      try { const m = lsGet('bt_history_ballmap_v1', {}); let ch = false; Object.keys(m || {}).forEach(k => { if (m[k] === nm) { m[k] = ''; ch = true; } }); if (ch) lsSet('bt_history_ballmap_v1', m); } catch (_e) {}
    }
    return { ok: true, duplicateLeft: left };
  }

  function renameEverywhere(old, nu, arsenalNamesAfter) {
    const moveKey = (key) => { const o = lsGet(key, {}); if (o && typeof o === 'object' && Object.prototype.hasOwnProperty.call(o, old)) { o[nu] = o[old]; delete o[old]; lsSet(key, o); } };
    moveKey(KEYS.BALL_TWEAKS); moveKey(BALL_CARE_KEY);
    const sets = lsGet(KEYS.ARSENAL_SETS, []);
    if (Array.isArray(sets)) { let ch = false; sets.forEach(s => { if (Array.isArray(s.balls)) s.balls = s.balls.map(b => { if (b === old) { ch = true; return nu; } if (b && typeof b === 'object' && b.name === old) { ch = true; return Object.assign({}, b, { name: nu }); } return b; }); }); if (ch) lsSet(KEYS.ARSENAL_SETS, sets); }
    const fixShots = (arr) => { let ch = false; (arr || []).forEach(s => { if (s && s.ball === old) { s.ball = nu; ch = true; } }); return ch; };
    const sess = lsGet(KEYS.GAME_SESSIONS, []); if (Array.isArray(sess)) { let ch = false; sess.forEach(s => { if (fixShots(s.shots)) ch = true; }); if (ch) lsSet(KEYS.GAME_SESSIONS, sess); }
    const cur = lsGet('bt_current_session_v1', null); if (cur && fixShots(cur.shots)) lsSet('bt_current_session_v1', cur);
    const ll = lsGet('bt_gameday_last_line_v1', null); if (ll && ll.ball === old) { ll.ball = nu; lsSet('bt_gameday_last_line_v1', ll); }
    // PinPal matches: anything matched to the old name (by hand or automatically) now points at the new name.
    try {
      const H = (typeof window !== 'undefined' ? window : globalThis).BTHistory;
      if (H && H.has()) {
        const before = H.ballMap(arsenalNamesAfter.map(n => n === nu ? old : n));
        Object.entries(before).forEach(([pp, ar]) => { if (ar === old) H.setBallMap(pp, nu); });
      }
    } catch (_e) {}
  }

  function isRetired(nameOrRow) { const n = typeof nameOrRow === 'string' ? nameOrRow : ballName(nameOrRow); return ballCareFor(n).retired === true; }
  function activeOnly(rows) { return (rows || []).filter(r => !isRetired(r)); }
  // A blank spreadsheet with the columns the app reads, plus one example row.
  function arsenalTemplateCSV() {
    return 'Brand,Ball Name,Cover,Core,Surface,RG,Diff,PSA,Pin Location,PAP,Drill Angle,Val,Total Angle\n' +
      'Storm,Example Ball,Solid,Sym,2000,2.48,0.050,,Up,4.5,50,30,80\n';
  }

  // --- Data helpers ---
  function normKey(s) {
    return String(s || '').trim().toLowerCase().replace(/\s+/g, '').replace(/[^a-z0-9]/g, '');
  }

  function toNum(v) {
    const n = Number(String(v ?? '').trim().replace(/[^0-9.\-]/g, ''));
    return Number.isFinite(n) ? n : NaN;
  }

  function getField(row, names, fallback = '') {
    const keys = Object.keys(row);
    const map = new Map(keys.map(k => [normKey(k), k]));
    for (const n of names) {
      const hit = map.get(normKey(n));
      if (hit) return row[hit];
    }
    return fallback;
  }

  function asNum(v) {
    const n = Number(String(v ?? '').trim());
    return Number.isFinite(n) ? n : NaN;
  }

  // Accepts: "4 1/2 over, 1/2 up" / "4.5 over 0.5 up" / "4.5 x 0.5".
  // Returns inches; over/right = +x, left = -x, up = +y, down = -y.
  function parsePAP(papStr) {
    const s = String(papStr || '').toLowerCase();
    if (!s.trim()) return { x: NaN, y: NaN };

    // Convert common fractions to decimals
    const fracMap = {
      '1/8': 0.125, '1/4': 0.25, '3/8': 0.375, '1/2': 0.5,
      '5/8': 0.625, '3/4': 0.75, '7/8': 0.875
    };

    function parseMixedNumber(token) {
      const t = String(token || '').trim();
      if (!t) return NaN;
      if (fracMap[t] != null) return fracMap[t];
      const m = t.match(/^(\d+)\s+(\d\/\d)$/);
      if (m && fracMap[m[2]] != null) return Number(m[1]) + fracMap[m[2]];
      const n = toNum(t);
      return Number.isFinite(n) ? n : NaN;
    }

    const parts = s.split(/[,;]/).map(x => x.trim()).filter(Boolean);
    let x = NaN, y = NaN;

    function parseAxis(chunk, axis) {
      const m = chunk.match(/(\d+(?:\.\d+)?(?:\s+\d\/\d)?|\d\/\d)/);
      const val = m ? parseMixedNumber(m[1]) : NaN;
      if (!Number.isFinite(val)) return NaN;
      if (axis === 'x') {
        if (chunk.includes('left')) return -val;
        return val; // over/right
      }
      if (chunk.includes('down')) return -val;
      return val; // up
    }

    for (const p of parts) {
      if (p.includes('over') || p.includes('right') || p.includes('left')) x = parseAxis(p, 'x');
      if (p.includes('up') || p.includes('down')) y = parseAxis(p, 'y');
    }

    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      const mx = s.match(/(\d+(?:\.\d+)?(?:\s+\d\/\d)?|\d\/\d)\s*(?:x|\*)\s*(\d+(?:\.\d+)?(?:\s+\d\/\d)?|\d\/\d)/);
      if (mx) {
        x = Number.isFinite(x) ? x : parseMixedNumber(mx[1]);
        y = Number.isFinite(y) ? y : parseMixedNumber(mx[2]);
      }
    }

    return { x, y };
  }

  function clamp(x, a, b) {
    const n = Number(x);
    if (!Number.isFinite(n)) return a;
    return Math.max(a, Math.min(b, n));
  }

  function norm(v, a, b, fallback = 0.5) {
    if (!Number.isFinite(v)) return fallback;
    return clamp((v - a) / (b - a), 0, 1);
  }

  // Surface field can be: "4000", "1500 Polish", "Polish", "Compound", "5000".
  // Returns representative grit number.
  // Factory polishes named without the word "polish" (Reacta Gloss, Power Edge, high gloss, shine) are polished.
  const POLISH_WORDS = /polish|gloss|shine|power ?edge|reacta/;
  function surfaceToGrit(surfaceStr) {
    const s = String(surfaceStr || '').toLowerCase();
    // A sequence like "500/1000/1500 Siaair" ends at the LAST (finest) step: that's the surface the ball has.
    const all = s.match(/\d{3,4}/g); const last = all ? Number(all[all.length - 1]) : NaN;
    // "1500 Polish" = sanded to 1500 then polished: it rolls like a polished ball, not a 1500 sanded one.
    if (POLISH_WORDS.test(s)) return Number.isFinite(last) ? Math.max(5000, last + 3500) : 5500;
    // Compound over a sanded finish ("1500 + Crown Factory Compound") is shinier than the grit alone.
    if (s.includes('compound')) return Number.isFinite(last) ? Math.max(4500, last + 3000) : 4500;
    if (Number.isFinite(last)) return last;
    return 4000;
  }

  function coverDeltas(coverStr) {
    const c = String(coverStr || '').toLowerCase();
    if (c.includes('solid')) return { s: +0.25, l: -0.25, b: -0.10 };
    if (c.includes('hybrid')) return { s: +0.10, l: -0.10, b: +0.00 };
    if (c.includes('pearl')) return { s: -0.05, l: +0.25, b: +0.25 };
    if (c.includes('urethane')) return { s: +0.05, l: -0.05, b: -0.15 };
    if (c.includes('plastic') || c.includes('poly')) return { s: -0.25, l: +0.35, b: +0.05 };
    return { s: 0, l: 0, b: 0 };
  }

  // --- Per-ball perception tweaks (user sliders) ---
  // Stored as ints -10..+10 for hook/length/backend.
  // Converted to model deltas with a small scale so tweaks nudge, not replace, the math.
  const TWEAK_SCALE = 0.015; // 10 clicks => +/-0.15 in the 0..1 motion space
  const MATRIX_TWEAK = 0.03;  // Barnes box: 10 clicks => +/-0.30 (enough to cross a box edge in 2–5 clicks)

  function ballTweaksAll() {
    const v = lsGet(KEYS.BALL_TWEAKS, {});
    return (v && typeof v === 'object') ? v : {};
  }

  function ballTweaksFor(ballNameStr) {
    const nm = String(ballNameStr || '').trim();
    if (!nm) return { hook: 0, length: 0, backend: 0, surfaceOverride: '' };
    const all = ballTweaksAll();
    const t = all[nm];
    if (!t || typeof t !== 'object') return { hook: 0, length: 0, backend: 0, surfaceOverride: '' };
    const hook = Number(t.hook);
    const length = Number(t.length);
    const backend = Number(t.backend);
    return {
      hook: Number.isFinite(hook) ? clamp(hook, -10, 10) : 0,
      length: Number.isFinite(length) ? clamp(length, -10, 10) : 0,
      backend: Number.isFinite(backend) ? clamp(backend, -10, 10) : 0,
      surfaceOverride: String(t.surfaceOverride || '').trim(),
    };
  }

  function setBallTweaks(ballNameStr, tweaks) {
    const nm = String(ballNameStr || '').trim();
    if (!nm) return;
    const existing = ballTweaksFor(nm);
    const next = {
      [nm]: {
        hook: Number.isFinite(Number(tweaks?.hook)) ? clamp(Number(tweaks.hook), -10, 10) : existing.hook,
        length: Number.isFinite(Number(tweaks?.length)) ? clamp(Number(tweaks.length), -10, 10) : existing.length,
        backend: Number.isFinite(Number(tweaks?.backend)) ? clamp(Number(tweaks.backend), -10, 10) : existing.backend,
        surfaceOverride: (tweaks && Object.prototype.hasOwnProperty.call(tweaks, 'surfaceOverride')) ? String(tweaks.surfaceOverride || '').trim() : existing.surfaceOverride,
      }
    };
    lsMergeObject(KEYS.BALL_TWEAKS, next);
  }

  function clearBallTweaks(ballNameStr) {
    const nm = String(ballNameStr || '').trim();
    if (!nm) return;
    const all = ballTweaksAll();
    delete all[nm];
    lsSet(KEYS.BALL_TWEAKS, all);
  }


  function setBallSurfaceOverride(ballNameStr, surfaceStr) {
    const nm = String(ballNameStr || '').trim();
    if (!nm) return;
    const existing = ballTweaksFor(nm);
    setBallTweaks(nm, { hook: existing.hook, length: existing.length, backend: existing.backend, surfaceOverride: String(surfaceStr || '').trim() });
  }

  function clearBallSurfaceOverride(ballNameStr) {
    const nm = String(ballNameStr || '').trim();
    if (!nm) return;
    const existing = ballTweaksFor(nm);
    setBallTweaks(nm, { hook: existing.hook, length: existing.length, backend: existing.backend, surfaceOverride: '' });
  }

  // --- Ball care: weight + last resurface (kept apart from the tuning sliders) ---
  const BALL_CARE_KEY = 'bt_ball_care_v1';
  function ballCareAll() { const v = lsGet(BALL_CARE_KEY, {}); return (v && typeof v === 'object') ? v : {}; }
  function ballCareFor(name) {
    const c = ballCareAll()[String(name || '').trim()] || {};
    const w = Number(c.weight);
    return { weight: Number.isFinite(w) && w >= 6 && w <= 16 ? w : null, resurfacedAt: Number(c.resurfacedAt) || 0, retired: c.retired === true, retiredAt: Number(c.retiredAt) || 0, spare: c.spare === true ? true : c.spare === 'dual' ? 'dual' : c.spare === false ? false : null };
  }
  // 🎯 Spare ball: what you marked in Tune wins; otherwise plastic / polyester covers count as spare balls.
  // Speed: the answer is cached per ball name for a few seconds (it was being worked out thousands of times per shot,
  // re-reading your whole history each time). Saving ball care, your ball list or a night clears the cache.
  const spareMemo = new Map(); let spareMemoAt = 0;
  function isSpareBall(rowOrName) {
    const n0 = typeof rowOrName === 'string' ? rowOrName : ballName(rowOrName);
    const now = Date.now(); if (now - spareMemoAt > 4000) { spareMemo.clear(); spareMemoAt = now; }
    if (n0 && spareMemo.has(n0)) return spareMemo.get(n0);
    const v = isSpareBall0(rowOrName); if (n0) spareMemo.set(n0, v); return v;
  }
  function isSpareBall0(rowOrName) {
    const row = typeof rowOrName === 'string' ? null : rowOrName;
    const n = typeof rowOrName === 'string' ? rowOrName : ballName(row);
    const mk = ballCareFor(n).spare;
    if (mk === true) return true;
    if (mk === false || mk === 'dual') return false; // 'dual' = strike ball that doubles as your spare ball
    let r = row; if (!r && n) { try { const c = lsGet(KEYS.CSV_CACHE, null); r = withCustomBalls((c && c.rows) || []).find(x => ballName(x) === n) || null; } catch (_e) {} }
    if (r && /polyester|plastic|spare/i.test(String(ballCover(r) || ''))) return true;
    return usedOnlyOnSpares(n);
  }
  // A ball you've only ever thrown at spares (never a first ball) is a spare ball, even if it isn't marked.
  function usedOnlyOnSpares(n) {
    if (!n) return false;
    try { let first = 0, sec = 0; (lsGet(KEYS.GAME_SESSIONS, []) || []).forEach(s => (s.shots || []).forEach(z => { if (!z || z.type === 'gameStart') return; if (z.ball === n) first++; if (z.second && z.second.ball === n) sec++; }));
      return first === 0 && sec >= 2; } catch (_e) { return false; }
  }
  // Your active spare balls (marked first, then plastic / polyester), from your whole list.
  function spareBallNames() {
    try { const c = lsGet(KEYS.CSV_CACHE, null); const rows = withCustomBalls((c && c.rows) || []).filter(r => ballName(r) && !isRetired(r) && isSpareBall(r));
      return rows.sort((a, b) => (ballCareFor(ballName(b)).spare === true) - (ballCareFor(ballName(a)).spare === true)).map(r => ballName(r)).filter((x, i, a) => a.indexOf(x) === i); } catch (_e) { return []; }
  }
  // Strike balls you also shoot spares with (e.g. a urethane or a weak solid).
  function dualSpareNames() {
    try { const c = lsGet(KEYS.CSV_CACHE, null); return withCustomBalls((c && c.rows) || []).filter(r => ballName(r) && !isRetired(r) && ballCareFor(ballName(r)).spare === 'dual').map(r => ballName(r)); } catch (_e) { return []; }
  }
  // 🧽 Resurface log: every time you resurface a ball (date/time + the surface it went to). Newest last; resurfacedAt = newest.
  function resurfaceLog(name) { const c = ballCareAll()[String(name || '').trim()] || {}; const L = Array.isArray(c.resurfaceLog) ? c.resurfaceLog.filter(x => x && Number(x.at)) : [];
    if (!L.length && Number(c.resurfacedAt)) L.push({ at: Number(c.resurfacedAt), surface: '' }); return L.sort((a, b) => a.at - b.at); }
  function logResurface(name, entry) {
    const nm = String(name || '').trim(); if (!nm) return null;
    const e = { at: Number(entry && entry.at) || Date.now(), surface: String((entry && entry.surface) || '') }; if (entry && entry.dateOnly) e.dateOnly = true;
    const L = resurfaceLog(nm).filter(x => Math.abs(x.at - e.at) > 60000); L.push(e); L.sort((a, b) => a.at - b.at);
    setBallCare(nm, { resurfaceLog: L.slice(-20), resurfacedAt: L[L.length - 1].at });
    return e;
  }
  function fmtWhen(ts, withTime) { const d = new Date(ts); return d.toLocaleDateString(undefined, { weekday: withTime ? 'short' : undefined, month: 'short', day: 'numeric', year: 'numeric' }) + (withTime ? ' at ' + d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : ''); }
  function daysAgo(ts) { const d = Math.floor((Date.now() - ts) / 86400000); return d <= 0 ? 'today' : d === 1 ? 'yesterday' : d < 60 ? `${d} days ago` : `${Math.round(d / 30.4)} months ago`; }
  function setBallCare(name, patch) {
    const nm = String(name || '').trim(); if (!nm) return;
    const all = ballCareAll();
    all[nm] = Object.assign({}, all[nm] || {}, patch || {});
    lsSet(BALL_CARE_KEY, all);
  }

  // Convert foul-line speed to an estimated speed at the pins.
  // Rule of thumb: ball loses ~15–20% speed from foul line to pins.
  // We use 15% by default.
  function speedAtPinsFromFoulLine(mphAtLine) {
    const mph = Number(mphAtLine);
    if (!Number.isFinite(mph)) return null;
    return Math.max(0, mph * 0.85);
  }

  // Bowler type derived from mph and rpm when available.
  // Uses a simple ratio: higher mph per rev = speed dominant.
  function bowlerType(bowler) {
    // Prefer foul-line speed if provided; fall back to legacy `mph`.
    const mph = Number(bowler?.mphLine ?? bowler?.mph);
    const rpm = Number(bowler?.rpm);
    if (!Number.isFinite(mph) || !Number.isFinite(rpm) || rpm <= 0) return 'matched';
    const ratio = mph / (rpm / 100); // mph per 100 rpm
    if (ratio >= 5.2) return 'speed';
    if (ratio <= 4.3) return 'rev';
    return 'matched';
  }

  // Continuous bowler dynamics used by the motion model.
  // Returns a scalar in [-1, +1] where:
  //   -1 = strongly speed-dominant
  //    0 = matched
  //   +1 = strongly rev-dominant
  // Also returns normalized speed and rev components for small additional shaping.
  function bowlerDynamics(bowler) {
    const mph = Number(bowler?.mphLine ?? bowler?.mph);
    const rpm = Number(bowler?.rpm);
    if (!Number.isFinite(mph) || !Number.isFinite(rpm) || rpm <= 0) {
      return { dom: 0, speedN: 0, revN: 0 };
    }

    // Same ratio used by bowlerType(), but converted to a smooth dominance scalar.
    // Ratio is mph per 100 rpm. Typical "matched" range is ~4.3–5.2.
    const ratio = mph / (rpm / 100);
    const mid = 4.75;
    const halfRange = 0.45; // (5.2 - 4.3)/2
    const dom = clamp((mid - ratio) / halfRange, -1, 1);

    // Mild independent components so 1mph or 50rpm changes still matter
    // even if the dominance bucket wouldn't change.
    const speedN = clamp((mph - 18) / 4, -1, 1);   // 14–22 mph typical
    const revN = clamp((rpm - 375) / 175, -1, 1);  // 200–550 rpm typical
    return { dom, speedN, revN };
  }

  // Ball motion vector for THIS bowler (coaching model, not physics).
  // Returns { hook, length, backend } in [0,1].
  function motionVector(row, bowler) {
    const rg = ballRG(row);
    const diff = ballDiff(row);
    const psa = ballPSA(row);
    const cover = ballCover(row);
    const surface = ballSurface(row);

    // Layout fields live in the CSV too; use flexible header lookup.
    const drill = asNum(getField(row, ['Drill Angle', 'DrillAngle'], ''));
    const totalAngle = asNum(getField(row, ['Total Angle', 'TotalAngle'], ''));
    const val = ballVal(row);
    const pinToPAP = ballPAP(row); // in your CSV this is pin-to-PAP

    const diffN = norm(diff, 0.020, 0.060, 0.45);
    const psaN = norm(psa, 0.000, 0.020, 0.25);
    const rgN = norm(rg, 2.46, 2.60, 0.5);

    const grit = surfaceToGrit(surface);
    const rough = clamp((4000 - grit) / 3000, 0, 1); // 1000≈1, 4000≈0

    const pinN = norm(pinToPAP, 2.0, 6.0, 0.55);
    const valN = norm(val, 20, 70, 0.45);
    const drillN = norm(drill, 20, 90, 0.5);
    const taN = norm(totalAngle, 60, 150, 0.5);

    const coverInf = 1.0; // B level (20–30%) comes from the weight mix below
    const cd = coverDeltas(cover);

    const flareEff = diffN * (0.6 + 0.4 * (1 - pinN));
    const midFromLayout = (1 - taN) * 0.6 + (1 - pinN) * 0.4;
    const resp = (1 - valN) * 0.55 + (1 - drillN) * 0.45;

    // cd.* are roughly [-0.25..+0.25]. Convert to a small centered term.
    const coverStrengthTerm = cd.s * coverInf; // ~[-0.05..+0.25]
    const coverLengthTerm = cd.l * coverInf;
    const coverBackendTerm = cd.b * coverInf;

    // Cover first (v134): the USBC Ball Motion Study ranked the coverstock (chemistry + surface) as the biggest ball
    // factor, ahead of the core and layout. Cover strength (1–10) plus surface now carry most of the hook and read;
    // before, differential carried the most and also stood in for how strong the cover was.
    const cs = ballCoverStrength(row);
    const csN = clamp((cs.value - 1) / 9, 0, 1);

    let hook =
      0.30 * rough +
      0.26 * csN +
      0.18 * diffN +
      0.08 * psaN +
      0.12 * flareEff +
      0.06 * (0.5 + coverStrengthTerm);

    let length =
      0.24 * rgN +
      0.28 * (1 - rough) +
      0.12 * (0.5 + coverLengthTerm) +
      0.12 * (1 - csN) +
      0.14 * (1 - midFromLayout) +
      0.10 * (1 - diffN);

    // Retuned backend: clean/polish + diff matter more for downlane response,
    // even when PSA is small. This better matches "medium sharp" polished pearls.
    let backend =
      0.28 * resp +
      0.22 * (1 - rough) +
      0.20 * diffN +
      0.16 * (0.5 + coverBackendTerm) +
      0.10 * psaN +
      0.04 * (1 - rgN);

    // Bowler dynamics adjustment (continuous, not bucketed)
    // This preserves the old endpoints:
    //  - speed-dominant: hook×0.92, length+0.08, backend+0.06
    //  - rev-dominant:   hook×1.08, length-0.08, backend-0.05
    // while allowing small speed/rev changes to matter between those extremes.
    const dyn = bowlerDynamics(bowler);
    hook *= 1 + 0.08 * dyn.dom;
    length += -0.08 * dyn.dom;
    backend += 0.005 - 0.055 * dyn.dom;

    // Additional mild continuous effects so "mph" and "rpm" aren’t only a ratio.
    // Faster speed = a little less hook, more length, slightly sharper response.
    hook += -0.03 * dyn.speedN;
    length += 0.04 * dyn.speedN;
    backend += 0.02 * dyn.speedN;

    // Higher revs = a little more hook, earlier read, slightly rounder response.
    hook += 0.04 * dyn.revN;
    length += -0.03 * dyn.revN;
    backend += -0.015 * dyn.revN;

    // Axis tilt & rotation adjustments (personalizes motion to the bowler's release)
    // - Higher tilt generally adds length and can reduce early read
    // - Higher rotation increases downlane response / "shape"
    // These are intentionally moderate (not a physics sim) but should be noticeable.
    const pap = parsePAP(bowler?.pap);
    const tilt = Number(bowler?.tilt);
    const rot = Number(bowler?.rotation);

    // Normalize to 0..1 using typical practical ranges.
    // Tilt: 0–30°, Rotation: 0–90°.
    const tiltN = Number.isFinite(tilt) ? clamp(tilt / 30, 0, 1) : 0.5;
    const rotN = Number.isFinite(rot) ? clamp(rot / 90, 0, 1) : 0.5;
    const papX = Number.isFinite(pap.x) ? norm(Math.abs(pap.x), 3.0, 6.0, 0.5) : 0.5;

    // Apply adjustments (centered at 0.5 = neutral).
    // Max effects (roughly): length ±0.06, backend ±0.075, hook ±0.04.
    length += (tiltN - 0.5) * 0.12 + (papX - 0.5) * 0.06;
    backend += (rotN - 0.5) * 0.15;
    hook += (0.5 - tiltN) * 0.08;

    // Apply user perception tweaks (nudges, not overrides)
    const tw = ballTweaksFor(ballName(row));
    hook += tw.hook * TWEAK_SCALE;
    length += tw.length * TWEAK_SCALE;
    backend += tw.backend * TWEAK_SCALE;

    // Base shape / asymmetry channels for overlap + role logic.
    let shape = clamp(
      0.42 * backend +
      0.18 * (1 - rough) +
      0.16 * resp +
      0.14 * (0.5 + coverBackendTerm) +
      0.10 * diffN,
      0,
      1
    );
    let asym = clamp(isAsymCore(row) ? (0.35 + 0.65 * psaN) : (0.10 + 0.20 * psaN), 0, 1);

    // Layout from CSV is the source of truth for drilled motion.
    const lm = layoutMotionMods(row);
    hook += lm.hook;
    length += lm.length;
    backend += lm.backend;
    shape += lm.shape;
    asym += lm.asym;

    return {
      hook: clamp(hook, 0, 1),
      length: clamp(length, 0, 1),
      backend: clamp(backend, 0, 1),
      shape: clamp(shape, 0, 1),
      asym: clamp(asym, 0, 1),
      layoutType: lm.kind,
    };
  }

  function motionDistance(a, b, weights = { hook: 1.1, length: 1.0, backend: 1.0, shape: 0.95, asym: 0.55 }) {
    const dh = (a.hook - b.hook) * (weights.hook ?? 1);
    const dl = (a.length - b.length) * (weights.length ?? 1);
    const db = (a.backend - b.backend) * (weights.backend ?? 1);
    const ds = ((a.shape ?? 0.5) - (b.shape ?? 0.5)) * (weights.shape ?? 0);
    const da = ((a.asym ?? 0.0) - (b.asym ?? 0.0)) * (weights.asym ?? 0);
    return Math.sqrt(dh * dh + dl * dl + db * db + ds * ds + da * da);
  }

  function matrixCellForRow(row) {
    const est = estimateStrengthShape(row);
    return {
      strength: strengthBucket(est.strength),
      shape: shapeBucket(est.shape),
      strengthScore: est.strength,
      shapeScore: est.shape,
      layoutType: est.layoutType,
    };
  }

  function roleAnchorForRole(role) {
    const id = String(role && role.id || '').toLowerCase();
    if (id === 'early') return { strength: 'STRONG', shape: 'SMOOTH' };
    if (id === 'benchmark') return { strength: 'MEDIUM', shape: 'SMOOTH' };
    if (id === 'corner') return { strength: 'STRONG', shape: 'SHARP' };
    if (id === 'clean') return { strength: 'MEDIUM', shape: 'SHARP' };
    if (id === 'burn') return { strength: 'WEAK', shape: 'SHARP' };
    if (id === 'blend') return { strength: 'WEAK', shape: 'SMOOTH' };
    return { strength: 'MEDIUM', shape: 'SMOOTH' };
  }

  function matrixStrengthIndex(v) {
    const s = String(v || '').toUpperCase();
    if (s === 'STRONG') return 2;
    if (s === 'MEDIUM') return 1;
    return 0;
  }

  function matrixShapeIndex(v) {
    return String(v || '').toUpperCase() === 'SHARP' ? 1 : 0;
  }

  function roleAnchorPenalty(role, row) {
    const cell = matrixCellForRow(row);
    const want = roleAnchorForRole(role);
    const ds = Math.abs(matrixStrengthIndex(cell.strength) - matrixStrengthIndex(want.strength));
    const dh = Math.abs(matrixShapeIndex(cell.shape) - matrixShapeIndex(want.shape));
    const total = ds + dh;
    if (total === 0) return -0.05;
    if (total === 1) return 0.07;
    if (total === 2 && ds === 1 && dh === 1) return 0.15;
    return 0.24;
  }

  function tuneRealismPenalty(role, row, vec) {
    const cell = matrixCellForRow(row);
    const want = roleAnchorForRole(role);
    const rowRough = roughnessRow(row);
    const cover = String(ballCover(row) || '').toLowerCase();
    const diff = ballDiff(row);

    let p = 0;
    const ds = Math.abs(matrixStrengthIndex(cell.strength) - matrixStrengthIndex(want.strength));
    const dh = Math.abs(matrixShapeIndex(cell.shape) - matrixShapeIndex(want.shape));
    if (ds >= 2) p += 0.08;
    if (ds >= 1 && dh >= 1) p += 0.05;

    if (role.id === 'early') {
      if (rowRough < 0.08) p += 0.05;
      if (cover.includes('pearl')) p += 0.04;
      if ((vec.backend ?? 0) > 0.62) p += 0.03;
    }
    if (role.id === 'benchmark') {
      if ((vec.hook ?? 0) < 0.44 || (vec.hook ?? 0) > 0.70) p += 0.03;
      if ((vec.backend ?? 0) > 0.66) p += 0.03;
    }
    if (role.id === 'corner') {
      if (!isAsymRow(row)) p += 0.05;
      if (Number.isFinite(diff) && diff < 0.042) p += 0.04;
      if ((vec.backend ?? 0) < 0.58) p += 0.03;
    }
    if (role.id === 'clean' || role.id === 'burn') {
      if ((vec.length ?? 0) < 0.56) p += 0.03;
    }
    if (role.id === 'blend') {
      if ((vec.backend ?? 0) > 0.58) p += 0.03;
    }
    return p;
  }


  // --- Equipment (arsenal) readiness scoring ---
  // 0–100 score derived from Analyze saved sets.
  // Uses: (1) role coverage in motion space, (2) duplication/overlap penalty, (3) motion spread.
  function normalizeName(s) {
    return String(s || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  }

  function equipmentRoleDefs() {
    // Mirrors Analyze coach roles (keep stable).
    return [
      {
        id: 'early',
        label: 'Early / Control',
        tag: 'Strong + Smooth',
        when: 'Fresh / higher volume, or when you need the ball to slow down.',
        why: 'Reads earlier and smoother to control the pocket and reduce big misses.',
        target: { hook: 0.78, length: 0.42, backend: 0.36 },
        avoidPearl: true,
        minRough: 0.12,
      },
      {
        id: 'benchmark',
        label: 'Benchmark / Readable',
        tag: 'Medium + Smooth',
        when: 'First ball out of the bag to read the pattern and establish a baseline.',
        why: 'Balanced motion shows if you need earlier read, more length, or more backend.',
        target: { hook: 0.58, length: 0.55, backend: 0.48 },
      },
      {
        id: 'corner',
        label: 'Shape / Corner',
        tag: 'Strong + Sharp',
        when: 'Carrydown / flat 10s / ball not finishing through the pins.',
        why: 'More backend continuation and angle helps the ball finish and carry corners.',
        target: { hook: 0.68, length: 0.54, backend: 0.72 },
        preferAsym: true,
      },
      {
        id: 'clean',
        label: 'Clean / Angle',
        tag: 'Medium + Sharp',
        when: 'Fronts are hooking or you move left and need the ball to clear and turn the corner.',
        why: 'Cleaner through the fronts with faster response creates entry angle.',
        target: { hook: 0.52, length: 0.68, backend: 0.82 },
        preferPearl: true,
        maxRough: 0.55,
      },
      {
        id: 'burn',
        label: 'Burn / Friction',
        tag: 'Weak + Sharp',
        when: 'Lanes are hooking early and you see high pocket hits / 4-pin clusters.',
        why: 'Cleaner motion helps you stay in control as fronts go away.',
        target: { hook: 0.32, length: 0.78, backend: 0.66 },
        maxRough: 0.70,
      },
      {
        id: 'blend',
        label: 'Control / Blend',
        tag: 'Medium-Weak + Smooth',
        when: 'Wet/dry or over/under where the ball jumps off friction or skids past the spot.',
        why: 'Smoother response blends the lane and reduces overreaction.',
        target: { hook: 0.40, length: 0.62, backend: 0.34 },
      },
    ];
  }

  function coverLower(row) {
    return String(ballCover(row) || '').toLowerCase();
  }
  function isAsymRow(row) {
    const core = String(ballCore(row) || '').toLowerCase();
    return core.includes('asym');
  }
  function roughnessRow(row) {
    const grit = surfaceToGrit(ballSurface(row) || '');
    return clamp((4000 - grit) / 3000, 0, 1);
  }

  function scoreEquipmentRole(role, row, vec) {
    let d = motionDistance(role.target, vec);
    const c = coverLower(row);
    const rough = roughnessRow(row);

    d += roleAnchorPenalty(role, row);
    d += tuneRealismPenalty(role, row, vec);

    if (role.preferAsym && !isAsymRow(row)) d += 0.06;
    if (role.preferPearl && !c.includes('pearl') && !c.includes('hybrid')) d += 0.08;
    if (role.avoidPearl && c.includes('pearl')) d += 0.10;
    if (typeof role.minRough === 'number' && rough < role.minRough) d += 0.08;
    if (typeof role.maxRough === 'number' && rough > role.maxRough) d += 0.08;
    return Math.max(0, d);
  }

  // ================================
  // Execution + Reaction indices
  // ================================

  function computeIndices(shots) {
    const arr = Array.isArray(shots) ? shots : [];
    const N = arr.length;
    if (N < 3) return null;

    const stddev = (vals) => {
      const xs = vals.filter(v => typeof v === "number" && Number.isFinite(v));
      if (xs.length < 2) return 0;
      const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
      const variance = xs.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / xs.length;
      return Math.sqrt(variance);
    };

    // 1) Execution Stability Index (ESI)
    const feetVals = arr.map(s => s && s.feetBoard).filter(v => typeof v === "number");
    const arrowVals = arr.map(s => s && s.arrowsBoard).filter(v => typeof v === "number");
    const sigmaFeet = stddev(feetVals);
    const sigmaArrows = stddev(arrowVals);
    const P_scatter = clamp((sigmaFeet / 2) * 10 + (sigmaArrows / 2) * 10, 0, 30);

    const missSeq = arr.map(s => {
      const p = String((s && s.pocket) || "").toLowerCase();
      if (p === "missr") return "R";
      if (p === "missl") return "L";
      return null;
    }).filter(Boolean);
    let flips = 0;
    for (let i = 1; i < missSeq.length; i++) {
      if (missSeq[i] !== missSeq[i - 1]) flips++;
    }
    const P_flips = clamp(flips * 8, 0, 24);

    const qCount = arr.filter(s => s && s.qualityShot === true).length;
    const qRatio = qCount / N;
    const P_quality = clamp((1 - qRatio) * 20, 0, 20);

    let ESI = 100 - (P_scatter + P_flips + P_quality);
    ESI = clamp(ESI, 0, 100);

    // 2) Reaction Stability Score (RSS)
    const pocketShots = arr.filter(s => {
      const p = String((s && s.pocket) || "").toLowerCase();
      return ["flush", "light", "high"].includes(p);
    });
    const pocketRate = pocketShots.length / N;
    const P_pocket = clamp((0.7 - pocketRate) * 50, 0, 35);

    const obs = arr.map(s => String((s && s.observation) || "").toLowerCase());
    const hasEarly = obs.includes("tooearly");
    const hasLong = obs.includes("toolong");
    const hasOverUnder = obs.includes("overunder");
    let contr = 0;
    if (hasEarly && hasLong) contr++;
    if (hasOverUnder) contr++;
    const P_contra = contr * 12;

    const leaves = arr.map(s => String((s && s.leave) || "").toLowerCase()).filter(Boolean);
    const uniqueLeaves = new Set(leaves).size;
    const diversity = uniqueLeaves / N;
    const P_leaves = (diversity > 0.6 && pocketRate < 0.5) ? 10 : 0;

    let RSS = 100 - (P_pocket + P_contra + P_leaves);
    RSS = clamp(RSS, 0, 100);

    // 3) Carry Quality Index (CQI)
    const carryScores = pocketShots.map(s => {
      const leave = String((s && s.leave) || "").toLowerCase();
      if (leave === "strike") return 1.0;
      if (["flat10", "ringing10", "7"].includes(leave)) return 0.3;
      if (["9", "8", "10"].includes(leave)) return 0.6;
      if (["split", "washout", "bucket"].includes(leave)) return 0.2;
      return 0.5;
    });
    const carry = carryScores.length ? (carryScores.reduce((a, b) => a + b, 0) / carryScores.length) : 1;
    const CQI = clamp(carry * 100, 0, 100);

    return { ESI, RSS, CQI, pocketRate };
  }

  function classifySession(indices, shots) {
    if (!indices) return null;
    const arr = Array.isArray(shots) ? shots : [];
    const N = arr.length || 1;
    const { ESI, RSS, CQI } = indices;

    const pocketShots = arr.filter(s => {
      const p = String((s && s.pocket) || "").toLowerCase();
      return ["flush", "light", "high"].includes(p);
    });
    const pocketRate = pocketShots.length / N;

    if (ESI < 70 && RSS >= 60) {
      return { type: "execution", confidence: (ESI < 55) ? "high" : "medium" };
    }

    if (ESI >= 75 && RSS >= 70 && pocketRate >= 0.6 && CQI < 60) {
      return { type: "carry", confidence: "medium" };
    }

    if (ESI >= 75 && RSS < 60) {
      return { type: "mismatch", confidence: (RSS < 50) ? "high" : "medium" };
    }

    if (ESI >= 75 && RSS >= 60 && pocketRate < 0.6) {
      return { type: "transition", confidence: "medium" };
    }

    return { type: "stable", confidence: "low" };
  }

  function equipmentScoreFromRows(rows, bowler) {
    const ballRows = (Array.isArray(rows) ? rows : []).filter(Boolean);
    if (!ballRows.length) {
      return { score: 0, covered: 0, totalRoles: equipmentRoleDefs().length, overlaps: 0, spread: 0, notes: ['No balls in set.'] };
    }

    const b = bowler || lsGet(KEYS.BOWLER, {});
    const balls = ballRows.map(r => {
      const vec = motionVector(r, b);
      return { name: ballName(r), row: r, vec };
    });

    const roles = equipmentRoleDefs();
    const ROLE_OK = 0.22;
    const ROLE_WARN = 0.30;

    // Role coverage
    let covered = 0;
    let warn = 0;
    for (const role of roles) {
      let best = Infinity;
      for (const ball of balls) {
        const d = scoreEquipmentRole(role, ball.row, ball.vec);
        if (d < best) best = d;
      }
      if (best <= ROLE_OK) covered++;
      else if (best <= ROLE_WARN) warn++;
    }

    const roleCoverage = covered / roles.length;              // 0..1
    const roleAlmost = (covered + warn * 0.5) / roles.length; // partial credit

    // Overlaps (duplication)
    let overlaps = 0;
    let maxD = 0;
    for (let i = 0; i < balls.length; i++) {
      for (let j = i + 1; j < balls.length; j++) {
        const d = motionDistance(balls[i].vec, balls[j].vec);
        if (d > maxD) maxD = d;
        // Treat d <= 0.12 as a near-duplicate in motion.
        if (d <= 0.12) overlaps++;
      }
    }
    const overlapPenalty = clamp(overlaps / Math.max(1, balls.length - 1), 0, 1); // 0..1

    // Spread (arsenal range)
    // Typical useful maxD tends to land ~0.55–0.75 with a good set.
    const spread = clamp(maxD / 0.65, 0, 1);

    // Weighted score
    let score = 0;
    score += 40 * roleCoverage;
    score += 20 * roleAlmost;
    score += 25 * spread;
    score += 15 * (1 - overlapPenalty);
    score = Math.round(clamp(score, 0, 100));

    const notes = [];
    if (covered < roles.length) notes.push(`${covered}/${roles.length} key roles covered.`);
    if (overlaps) notes.push(`${overlaps} near-duplicate pair${overlaps === 1 ? '' : 's'}.`);
    if (spread < 0.55) notes.push('Set motion range is tight (may need a bigger step up/down).');

    return {
      score,
      covered,
      totalRoles: roles.length,
      overlaps,
      spread: Number(spread.toFixed(2)),
      notes,
    };
  }

  function equipmentScoreFromSavedSet(setObj, allRows, bowler) {
    const set = setObj && typeof setObj === 'object' ? setObj : null;
    if (!set || !Array.isArray(set.balls)) return null;
    const rows = Array.isArray(allRows) ? allRows : [];
    const byNorm = new Map(rows.map(r => [normalizeName(ballName(r)), r]));
    const pickedRows = set.balls
      .map(nm => byNorm.get(normalizeName(nm)))
      .filter(Boolean);
    const out = equipmentScoreFromRows(pickedRows, bowler);
    out.setId = set.id;
    out.setName = set.name;
    out.ballCount = pickedRows.length;
    return out;
  }

  function ballName(row) {
    return String(getField(row, ['Ball Name', 'Ball', 'Name'], '')).trim();
  }

  function ballBrand(row) {
    return String(getField(row, ['Brand', 'Company'], '')).trim();
  }

  function ballSurface(row) {
    const nm = ballName(row);
    const t = ballTweaksFor(nm);
    if (t && t.surfaceOverride) return String(t.surfaceOverride).trim();
    return String(getField(row, ['Surface', 'Finish'], '')).trim();
  }

  // 🧱 Calm balls for a dry midlane ("hit a wall"): polished first (keeps energy for the pins), then lower flare / hook and more length.
  // A dull, weak ball can spend its energy in the dry boards and roll out; a polished, low-flare ball skids through and still turns.
  function calmBalls(names, opts) {
    opts = opts || {}; const ex = new Set((opts.exclude || []).filter(Boolean)); let rows = [];
    try { const c = lsGet(KEYS.CSV_CACHE, null); rows = withCustomBalls((c && c.rows) || []); } catch (_e) {}
    const bw = lsGet(KEYS.BOWLER, {}) || {}, by = {}; rows.forEach(r => { by[ballName(r)] = r; });
    return (names || []).filter(n => n && !ex.has(n) && by[n] && !isSpareBall(n)).map(n => { const r = by[n], sf = String(ballSurface(r) || ''), pol = /polish|shine|glossy|compound/i.test(sf), grit = Number((sf.match(/\d{3,5}/) || [])[0]) || 0;
      let mv = null; try { mv = motionVector(r, bw); } catch (_e) {} const hook = mv && isFinite(mv.hook) ? mv.hook : 0.4, len = mv && isFinite(mv.length) ? mv.length : 0.7;
      // Pearls answer dry boards with a sharper turn ("bounces off a wall"); solids / hybrids arc. Very low differential (under .035) flares least.
      const pearl = /pearl/i.test(String(ballCover(r) || '')), diff = Number(getField(r, ['Diff', 'Differential'], '')) || 0;
      return { n, pol, sf, score: (pol ? 0.35 : grit >= 4000 ? 0.12 : 0) + (1 - hook) * 0.6 + len * 0.4 - (pearl ? 0.1 : 0) + (diff && diff < 0.035 ? 0.1 : 0), tag: [pol ? 'polished' : sf ? sf : '', pearl ? 'pearl' : String(ballCover(r) || '').toLowerCase(), diff && diff < 0.035 ? 'very low flare' : hook <= 0.3 ? 'low flare' : ''].filter(Boolean).join(', ') }; })
      .sort((a, z) => z.score - a.score);
  }

  function ballCover(row) {
    return String(getField(row, ['Cover', 'Coverstock', 'Cover Stock'], '')).trim();
  }

  // ---- Cover strength (1–10): how strong the coverstock itself is, on one cross-brand scale ----
  // 10 = strongest heavy-oil solids, 7–8 upper performance, 5–6 mid, 3–4 entry reactive, 1–2 urethane/plastic.
  // Sources: the makers' own scales where they publish one (Motiv's per-ball Hook number, 900 Global's Reserve Blend
  // number), otherwise the cover's line/tier and bowling.com's hook rating. Cover names from bowwwl.com and maker spec sheets.
  const COVER_LIB = {
    'tx-16 solid': 9, 'rex pearl': 8, 'nex pearl': 8, 'nex hybrid': 7, 'exo pearl': 7, 'exo solid': 8, 's84 beta hybrid': 7, 'r2s deep hybrid': 7,
    'microtrax pearl': 7, 'propulsion mxv pearl': 7, 'spec solid': 7, 'r2s hybrid': 6, 'r2s pearl': 6, 'a1s pearl': 6, 'r3s pearl': 6,
    's77 response solid': 7, 'rpm solid': 6, 'nrg hybrid': 5, 'nrg 2 pearl': 5, 'v-r1 pearl': 5, 'reserve blend 801 pearl': 5, 'reactor pearl': 5,
    'reserve blend 83 pearl': 5, 'reserve blend 82 pearl': 5, 'turmoil mfs solid': 5, 'coercion mfh hybrid': 4, 'hk22 savvy hook hybrid': 4, 'vtc solid': 3,
  };
  // Known balls (drilling variants like "#2" or "SP" share the ball's cover).
  const BALL_COVER = {
    'reality check': 'S84 Beta Hybrid', 'venom blue coral': 'Coercion MFH Hybrid', 'blue coral venom': 'Coercion MFH Hybrid', 'absolute': 'R2S Deep Hybrid',
    'crown victory': 'HK22 Savvy Hook Hybrid', 'hyroad': 'R2S Hybrid', 'all road': 'NRG Hybrid', 'code black': 'R2S Pearl', 'dark code': 'ReX Pearl',
    'infinite physix': 'ReX Pearl', 'equinox': 'A1S Pearl', 'dna coil': 'EXO Pearl', 'physix blackout': 'NeX Pearl', 'virtual energy blackout': 'ReX Pearl',
    'vitual energy blackout': 'ReX Pearl', 'gremlin': 'V-R1 Pearl', 'next factor': 'R3S Pearl', 'exotic gem': 'MicroTrax Pearl', 'evoke hysteria': 'Propulsion MXV Pearl',
    'zen gold label': 'Reserve Blend 801 Pearl', 'typhoon': 'Reactor Pearl', 'zen 25': 'Reserve Blend 83 Pearl', 'ember': 'Reserve Blend 82 Pearl',
    'hyroad 40': 'A1S Pearl', 'ion pro solid': 'TX-16 Solid', 'zen master': 'S77 Response Solid', 'phaze 2': 'TX-16 Solid', 'phaze ii': 'TX-16 Solid',
    'level': 'RPM Solid', 'venom shock': 'Turmoil MFS Solid', 'hustle camo': 'VTC Solid', 'promotion': 'SPEC Solid', 'pro motion': 'SPEC Solid',
  };
  const ballKey = (n) => String(n || '').toLowerCase().replace(/\s*(#\s*\d+|\bsp\b)\s*$/i, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  // Lists saved before v134 have no cover columns: a ball with the same brand and name as the bundled sample list picks up its values.
  let BUNDLED_COVERS = null;
  function bundledCover(row) {
    if (!BUNDLED_COVERS) { BUNDLED_COVERS = {}; try { parseCSV(DEFAULT_DATABALLS_CSV).forEach(r => { BUNDLED_COVERS[(ballBrand(r) + '|' + ballName(r)).toLowerCase()] = { name: String(getField(r, ['Cover Name'], '')).trim(), strength: asNum(getField(r, ['Cover Strength'], '')) }; }); } catch (_e) {} }
    return BUNDLED_COVERS[(ballBrand(row) + '|' + ballName(row)).toLowerCase()] || null;
  }
  function ballCoverName(row) {
    const own = String(getField(row, ['Cover Name', 'CoverName', 'Coverstock Name'], '')).trim();
    if (own) return own;
    const b = bundledCover(row); if (b && b.name) return b.name;
    return BALL_COVER[ballKey(ballName(row))] || '';
  }
  // { value: 1–10, source: 'ball' (typed on the ball) | 'cover' (from the cover name) | 'type' (solid/hybrid/pearl default) }
  function ballCoverStrength(row) {
    const own = asNum(getField(row, ['Cover Strength', 'CoverStrength'], ''));
    if (Number.isFinite(own) && own >= 1 && own <= 10) return { value: own, source: 'ball' };
    const bc = bundledCover(row); if (bc && Number.isFinite(bc.strength) && !String(getField(row, ['Cover Name'], '')).trim()) return { value: bc.strength, source: 'ball' };
    const cn = ballCoverName(row).toLowerCase();
    if (cn && COVER_LIB[cn] != null) return { value: COVER_LIB[cn], source: 'cover' };
    const c = ballCover(row).toLowerCase();
    const v = c.includes('solid') ? 6 : c.includes('hybrid') ? 5.5 : c.includes('pearl') ? 5 : c.includes('urethane') ? 3 : (c.includes('plastic') || c.includes('poly')) ? 1.5 : 5;
    return { value: v, source: 'type' };
  }
  // Opens a search for this ball on bowwwl.com (cover, core and specs for most balls).
  function bowwwlLink(row) {
    const q = [ballBrand(row), ballName(row).replace(/\s*(#\s*\d+|\bSP\b)\s*$/i, '')].filter(Boolean).join(' ');
    return 'https://www.google.com/search?q=' + encodeURIComponent('site:bowwwl.com ' + q);
  }

  function ballCore(row) {
    return String(getField(row, ['Core'], '')).trim();
  }

  // How a core takes surface. Strong, flaring cores (asym, or diff .045+ with RG 2.50 or lower) turn grip into continuation;
  // weak, low-diff cores (diff .035 or less, or RG 2.54+) read early and roll flat when you rough them up (the slow burn).
  function coreStrength(row) {
    if (!row) return '';
    const d = Number(String(ballDiff(row) || '').replace(/[^0-9.]/g, '')), rg = Number(String(ballRG(row) || '').replace(/[^0-9.]/g, ''));
    const core = String((typeof ballCore === 'function' ? ballCore(row) : '') || ''), asym = /^asym/i.test(core);
    if (!Number.isFinite(d) || d <= 0) return '';
    if (d <= 0.035 || (Number.isFinite(rg) && rg >= 2.54 && d < 0.045)) return 'weak';
    if ((asym && d >= 0.045) || (d >= 0.048 && (!Number.isFinite(rg) || rg <= 2.50))) return 'strong';
    return 'medium';
  }
  function surfaceNote(row, rougher) {
    const k = coreStrength(row);
    if (k === 'weak') return rougher ? 'Weak, low-flare core: more surface makes it read early and roll flat (a slow burn). Keep it smoother; it\'s your get-through-the-front ball.' : 'Weak, low-flare core: a smoother finish keeps it clean through the front so it still has something left at the pins.';
    if (k === 'strong') return rougher ? 'Strong, flaring core: the surface adds grip and the flare keeps putting fresh cover on the lane, so it keeps turning (continuation, not burn). Go one step at a time (4000 → 3000).' : 'Strong, flaring core: shining it adds length and a sharper backend.';
    if (k === 'medium') return rougher ? 'Medium core: one step rougher adds midlane; watch for "gave up" notes.' : '';
    return '';
  }
  function ballRG(row) {
    return asNum(getField(row, ['RG'], ''));
  }

  function ballDiff(row) {
    return asNum(getField(row, ['Diff', 'Differential'], ''));
  }

  function ballPSA(row) {
    return asNum(getField(row, ['PSA'], ''));
  }

  function ballVal(row) {
    return asNum(getField(row, ['Val'], ''));
  }

  function ballPAP(row) {
    return asNum(getField(row, ['PAP'], ''));
  }

  function ballPinLocation(row) {
    return String(getField(row, ['Pin Location', 'PinLocation'], '')).trim();
  }

  function isAsymCore(row) {
    return String(ballCore(row) || '').toLowerCase().includes('asym');
  }

  // Pin-to-PAP drives the layout effect on a smooth curve (no cliffs):
  //  · short (< 3″): less flare, earlier and smoother
  //  · high flare (~3⅜–4¼″): the core's maximum-flare position, the most total hook, strong but arcing
  //  · long (4¼–5½″): more length and the most angular backend, peaking around 5″
  //  · very long (past ~5½–6″): flare drops off, so the ball smooths out again (still long through the front)
  // "Pin down" (control) keeps its own effect. With no number, the Pin Location label is used.
  const PIN_CURVE = [ // [inches, hook, length, backend, shape, asym]
    [2.0, -0.06, -0.10, -0.14, -0.15, -0.04],
    [2.75, -0.02, -0.07, -0.08, -0.10, -0.02],
    [3.375, 0.07, -0.03, 0.04, -0.01, 0.01],
    [3.75, 0.08, -0.01, 0.06, 0.02, 0.02],
    [4.25, 0.06, 0.03, 0.08, 0.07, 0.02],
    [4.75, 0.04, 0.07, 0.12, 0.15, 0.03],
    [5.1, 0.02, 0.09, 0.14, 0.19, 0.03],
    [5.5, 0.00, 0.10, 0.11, 0.14, 0.03],
    [5.9, -0.02, 0.09, 0.05, 0.04, 0.02],
    [6.5, -0.04, 0.07, -0.03, -0.06, 0.00],
    [7.0, -0.06, 0.05, -0.08, -0.12, -0.01],
  ];
  function pinCurve(d) {
    const P = PIN_CURVE; const x = clamp(d, P[0][0], P[P.length - 1][0]);
    let i = 1; while (i < P.length - 1 && P[i][0] < x) i++;
    const a = P[i - 1], b = P[i], t = (x - a[0]) / (b[0] - a[0] || 1);
    const v = (k) => a[k] + (b[k] - a[k]) * t;
    return { hook: v(1), length: v(2), backend: v(3), shape: v(4), asym: v(5) };
  }
  function layoutTypeFromRow(row) {
    const pinLoc = ballPinLocation(row).toLowerCase();
    const pin = ballPAP(row);
    if (pinLoc.includes('down')) return 'control';
    if (Number.isFinite(pin) && pin > 0) return pin < 3.0 ? 'short' : pin <= 4.25 ? 'flare' : pin <= 5.6 ? 'long' : 'xlong';
    if (pinLoc.includes('short')) return 'short';
    return 'benchmark';
  }

  function layoutMotionMods(row) {
    const kind = layoutTypeFromRow(row);
    if (kind === 'control') return { kind, hook: +0.05, length: -0.15, backend: -0.10, shape: -0.10, asym: -0.02 };
    const pin = ballPAP(row);
    if (Number.isFinite(pin) && pin > 0) return Object.assign({ kind }, pinCurve(pin));
    if (kind === 'short') return { kind, hook: -0.05, length: -0.10, backend: -0.15, shape: -0.15, asym: -0.04 };
    return { kind, hook: 0, length: 0, backend: 0, shape: 0, asym: 0 };
  }

  // clamp is defined above (used by motion model)

  // Strength/Shape estimate (simple, explainable):
  // Strength: based on Diff + cover type + surface grit.
  // Shape: based on PSA (asymmetry proxy) + cover pearl/solid.
  function estimateStrengthShape(row) {
    const diff = ballDiff(row);
    const psa = ballPSA(row);
    const cover = ballCover(row).toLowerCase();
    const core = ballCore(row).toLowerCase();
    const surfRaw0 = ballSurface(row).toLowerCase();
    const surfRaw = POLISH_WORDS.test(surfRaw0) && !surfRaw0.includes('polish') ? surfRaw0 + ' polish' : surfRaw0; // Reacta Gloss / Power Edge = polished

    const grit = (function () {
      if (surfRaw.includes('polish')) return NaN; // polished: handled as polish below, whatever grit it was sanded to first
      const all = surfRaw.match(/\d{3,4}/g); // a sequence ends at its last (finest) step
      if (!all) return NaN;
      return Number(all[all.length - 1]);
    })();

    // cover weight
    let coverW = 0.5;
    if (cover.includes('solid')) coverW = 1.0;
    else if (cover.includes('hybrid')) coverW = 0.75;
    else if (cover.includes('pearl')) coverW = 0.45;

    // surface weight (lower grit = earlier/stronger)
    let surfW = 0.6;
    if (Number.isFinite(grit)) {
      if (grit <= 2000) surfW = 1.0;
      else if (grit <= 3000) surfW = 0.8;
      else surfW = 0.6;
    } else if (surfRaw.includes('polish')) {
      surfW = 0.45;
    } else if (surfRaw.includes('compound')) {
      surfW = 0.50;
    }

    // diff normalized rough range 0.02-0.06
    const diffN = Number.isFinite(diff) ? clamp((diff - 0.02) / 0.04, 0, 1) : 0.4;
    // Make polish/pearl a bit less likely to look like "heavy oil" even with high diff.
    const strength = clamp((diffN * 0.50) + (coverW * 0.25) + (surfW * 0.25), 0, 1);

    // shape: Cleaner covers/surfaces drive faster response; PSA helps but isn't everything.
    // If PSA is missing and the ball is symmetric, default much lower (prevents weak sym pearls
    // like Hustle / Level from being mislabeled as "sharp" just due to polish).
    const psaN = Number.isFinite(psa)
      ? clamp((psa - 0.008) / 0.02, 0, 1)
      : (core.includes('sym') ? 0.08 : 0.30);
    let pearlW = 0.55;
    if (cover.includes('pearl')) pearlW = 1.0;
    else if (cover.includes('hybrid')) pearlW = 0.7;
    else if (cover.includes('solid')) pearlW = 0.35;

    // cleanW: polish / high grit tends to look sharper downlane.
    let cleanW = 0.6;
    if (surfRaw.includes('polish')) cleanW = 1.0;
    else if (surfRaw.includes('compound')) cleanW = 0.85;
    else if (Number.isFinite(grit)) {
      if (grit >= 4500) cleanW = 0.95;
      else if (grit >= 4000) cleanW = 0.85;
      else if (grit >= 3000) cleanW = 0.65;
      else cleanW = 0.45;
    }

    // Low-diff balls tend to be smoother even when clean/polished.
    // Make diff a stronger governor so Hustle/Level stay weak-smooth, while
    // higher-diff clean pearls can still land medium-sharp.
    const diffShapeW = 0.60 + 0.40 * diffN; // 0.60–1.00

    // Retune weights: polish/clean + pearl bias matter more than PSA alone.
    const shapeBase = clamp((psaN * 0.35) + (cleanW * 0.40) + (pearlW * 0.25), 0, 1);
    let shape = clamp(shapeBase * diffShapeW, 0, 1);

    // Apply user perception tweaks (backend slider nudges shape).
    // Sliders are the bowler's own read: in the Barnes box they count double (3 clicks ≈ one box edge),
    // so an advanced player can move a ball to the box they see it in. Leave them at 0 to use the app's rating.
    const tw = ballTweaksFor(ballName(row));
    shape = clamp(shape + (tw.backend * MATRIX_TWEAK), 0, 1);

    // Layout from CSV should influence matrix placement too.
    const lm = layoutMotionMods(row);
    const strength2 = clamp(strength + (tw.hook * MATRIX_TWEAK) + (lm.hook * 0.60) - (lm.length * 0.25), 0, 1);
    shape = clamp(shape + (lm.shape * 0.70) + (lm.backend * 0.15), 0, 1);
    // Drill angle (pin-to-PAP angle): smaller = quicker, more angular turn; larger = earlier, smoother arc. Centered at 60°.
    const da = asNum(getField(row, ['Drill Angle', 'DrillAngle'], ''));
    const daAdj = Number.isFinite(da) && da > 0 ? clamp((60 - da) / 30, -1, 1) * 0.10 : 0;
    shape = clamp(shape + daAdj, 0, 1);

    return { strength: strength2, shape, layoutType: lm.kind, drillAdj: daAdj };
  }

  function strengthBucket(strength) {
    if (strength >= 0.72) return 'STRONG';
    // Weak line raised from 0.46 → 0.56 (v82): entry-level balls (diff ≈ 0.030, e.g. Hustle Camo, Level, Typhoon) were landing in Medium,
    // which left both Weak boxes of the Barnes chart permanently empty.
    if (strength >= 0.56) return 'MEDIUM';
    return 'WEAK';
  }

  function shapeBucket(shape) {
    return shape >= 0.55 ? 'SHARP' : 'SMOOTH';
  }

  // --- Test mode: a separate sandbox; real data is set aside untouched and restored on exit ---
  const MODE_KEY = 'btmeta_mode';           // not a bt_ key, so it's never swapped or backed up
  const REAL = 'btreal::', TEST = 'bttest::';
  const SETUP_ONLY_SKIP = ['bt_game_sessions_v1', 'bt_current_session_v1', 'bt_last_backup_v1'];
  function liveKeys() {
    const out = [];
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith('bt_')) out.push(k); }
    return out;
  }
  function prefixedKeys(p) {
    const out = [];
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith(p)) out.push(k); }
    return out;
  }
  function isTestMode() { return localStorage.getItem(MODE_KEY) === 'test'; }
  function hasTestData() { return prefixedKeys(TEST).length > 0; }

  // how: 'resume' (previous test data), 'copy' (copy of my setup, no history), 'empty'
  function enterTestMode(how) {
    if (isTestMode()) return true;
    const live = liveKeys();
    // 1) Set the real data aside FIRST (copy), verify, then change anything.
    live.forEach(k => localStorage.setItem(REAL + k, localStorage.getItem(k)));
    if (prefixedKeys(REAL).length !== live.length) { prefixedKeys(REAL).forEach(k => localStorage.removeItem(k)); throw new Error('Could not set your data aside safely, so nothing was changed.'); }
    // 2) Build the sandbox
    if (how === 'resume' && hasTestData()) {
      live.forEach(k => localStorage.removeItem(k));
      prefixedKeys(TEST).forEach(k => { localStorage.setItem(k.slice(TEST.length), localStorage.getItem(k)); localStorage.removeItem(k); });
    } else if (how === 'copy') {
      SETUP_ONLY_SKIP.forEach(k => localStorage.removeItem(k));
      prefixedKeys(TEST).forEach(k => localStorage.removeItem(k));
    } else {
      live.forEach(k => localStorage.removeItem(k));
      prefixedKeys(TEST).forEach(k => localStorage.removeItem(k));
    }
    localStorage.setItem(MODE_KEY, 'test');
    return true;
  }
  function exitTestMode() {
    if (!isTestMode()) return true;
    const real = prefixedKeys(REAL);
    // Keep the test sandbox for next time
    prefixedKeys(TEST).forEach(k => localStorage.removeItem(k));
    liveKeys().forEach(k => { localStorage.setItem(TEST + k, localStorage.getItem(k)); localStorage.removeItem(k); });
    // Bring the real data back
    real.forEach(k => { localStorage.setItem(k.slice(REAL.length), localStorage.getItem(k)); localStorage.removeItem(k); });
    localStorage.setItem(MODE_KEY, 'real');
    return true;
  }
  function resetTestData(how) {
    if (!isTestMode()) return false;
    liveKeys().forEach(k => localStorage.removeItem(k));
    if (how === 'copy') prefixedKeys(REAL).forEach(k => { const live = k.slice(REAL.length); if (!SETUP_ONLY_SKIP.includes(live)) localStorage.setItem(live, localStorage.getItem(k)); });
    return true;
  }

  // --- Check for update: drop cached files, ask the service worker for the newest version, reload ---
  async function checkForUpdate() {
    try { sessionStorage.setItem('bt_prev_version', APP_VERSION); } catch (_e) {}
    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg) { await reg.update().catch(() => {}); if (reg.waiting) reg.waiting.postMessage && reg.waiting.postMessage('skipWaiting'); }
      }
      if (window.caches) { const keys = await caches.keys(); await Promise.all(keys.map(k => caches.delete(k))); }
    } catch (_e) {}
    const u = new URL(location.href); u.searchParams.set('u', Date.now()); u.hash = '';
    location.replace(u.toString());
  }

  // --- Read aloud (iPhone / browser speech) ---
  // Speaks text sentence by sentence (iOS cuts off long utterances). Cleans symbols so it sounds natural.
  function speechText(t) {
    return String(t || '')
      .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{1F000}-\u{1F2FF}️‍]/gu, ' ')
      .replace(/(\d+)\s*&\s*(\d+)/g, '$1 and $2').replace(/&/g, ' and ')
      .replace(/→/g, ' to ').replace(/←/g, ' ').replace(/[·•|]/g, ', ').replace(/−/g, ' minus ')
      .replace(/(\d)\s*%/g, '$1 percent').replace(/(\d)\s*ft\b/g, '$1 feet').replace(/(\d)\s*[″"]/g, '$1 inches').replace(/(\d)°/g, '$1 degrees')
      .replace(/\bG(\d)\b/g, 'game $1').replace(/\bvs\b\.?/g, 'versus').replace(/\be\.g\./g, 'for example')
      .replace(/×/g, ' by ').replace(/\s*\n+\s*/g, '. ').replace(/\s{2,}/g, ' ').replace(/\s+,/g, ',').replace(/([.:;!?])\s*,\s*/g, '$1 ').replace(/^,\s*/, '').replace(/,\s*,/g, ',').replace(/\.\s*\./g, '.').trim();
  }
  let _speaking = false;
  function canSpeak() { return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined'; }
  function stopSpeaking() { try { window.speechSynthesis.cancel(); } catch (_e) {} _speaking = false; }
  function speak(text, onEnd) {
    if (!canSpeak()) { alert('Read aloud isn\'t available in this browser.'); return false; }
    stopSpeaking();
    const parts = speechText(text).split(/(?<=[.!?;])\s+/).map(s => s.trim()).filter(s => /[a-z0-9]/i.test(s));
    if (!parts.length) return false;
    _speaking = true;
    const voices = window.speechSynthesis.getVoices ? window.speechSynthesis.getVoices() : [];
    const voice = voices.find(v => /en[-_]US/i.test(v.lang) && /Samantha|Siri|Alex|Aaron|Nicky/i.test(v.name)) || voices.find(v => /^en/i.test(v.lang)) || null;
    parts.forEach((s, i) => {
      const u = new SpeechSynthesisUtterance(s);
      if (voice) u.voice = voice; u.lang = (voice && voice.lang) || 'en-US'; u.rate = 1.0;
      if (i === parts.length - 1) u.onend = () => { _speaking = false; if (onEnd) onEnd(); };
      window.speechSynthesis.speak(u);
    });
    return true;
  }
  function isSpeaking() { return _speaking; }
  // Wire a button that toggles reading the text getText() returns.
  function wireReadAloud(btn, getText) {
    if (!btn) return;
    if (!canSpeak()) { btn.style.display = 'none'; return; }
    const idle = btn.textContent;
    btn.addEventListener('click', () => {
      if (isSpeaking()) { stopSpeaking(); btn.textContent = idle; return; }
      const ok = speak(getText(), () => { btn.textContent = idle; });
      if (ok) btn.textContent = '⏹ Stop';
    });
    window.addEventListener('pagehide', stopSpeaking);
  }

  // --- 🔊 Read aloud on every text panel: any .panel with real reading in it gets a small speaker button ---
  // Skips forms (lots of inputs), short panels, and panels that already have their own read-aloud button.
  let _raBtn = null;
  function panelText(el) {
    const c = el.cloneNode(true);
    c.querySelectorAll('button, select, input, textarea, svg, canvas, script, style, .ra-btn, .no-read, [aria-hidden="true"], summary .small').forEach(n => n.remove());
    c.querySelectorAll('details').forEach(d => d.setAttribute('open', ''));
    c.style.cssText = 'position:absolute;left:-99999px;top:0;width:' + Math.max(320, el.clientWidth) + 'px;';
    document.body.appendChild(c); const t = c.innerText; c.remove(); return t;
  }
  function autoReadAloud() {
    if (!canSpeak() || typeof document === 'undefined') return;
    document.querySelectorAll('.panel').forEach(el => {
      if (el.dataset.raDone || el.closest('[data-no-read]')) return;
      if (el.querySelector('#coachSpeak, #pSpeak, #nrSpeak, .ra-btn')) { el.dataset.raDone = '1'; return; }
      if (el.parentElement && el.parentElement.closest('.panel[data-ra-done="2"]')) return; // a parent panel already reads this
      if (!el.offsetParent && !(el.closest('details') && !el.closest('details').open)) return; // hidden now; check again later
      const controls = el.querySelectorAll('input:not([type=checkbox]):not([type=radio]), select, textarea').length;
      const txt = (el.innerText || '').replace(/\s+/g, ' ').trim();
      const btns = [...el.querySelectorAll('button')].filter(x => !x.classList.contains('ra-btn') && !x.closest('.panel .panel')).length;
      if (controls > 3 || btns > 12 || (btns > 6 && !el.matches('details')) && txt.length < 900 || txt.length < 220 || (txt.match(/[a-z]{3,}/gi) || []).length < 30) return;
      el.dataset.raDone = '2';
      const b = document.createElement('button'); b.type = 'button'; b.className = 'ra-btn'; b.textContent = '🔊'; b.title = 'Read aloud'; b.setAttribute('aria-label', 'Read this aloud');
      b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation();
        if (_raBtn === b && isSpeaking()) { stopSpeaking(); b.textContent = '🔊'; _raBtn = null; return; }
        if (_raBtn) _raBtn.textContent = '🔊';
        const ok = speak(panelText(el), () => { b.textContent = '🔊'; if (_raBtn === b) _raBtn = null; });
        if (ok) { b.textContent = '⏹'; _raBtn = b; } });
      const sum = el.matches('details') ? el.querySelector(':scope > summary') : null;
      if (sum) { b.classList.add('ra-in-sum'); sum.appendChild(b); } else { el.classList.add('ra-host'); el.insertBefore(b, el.firstChild); }
    });
  }
  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function' && typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    let _raT = null; const kick = () => { clearTimeout(_raT); _raT = setTimeout(autoReadAloud, 500); };
    const start = () => { kick(); try { new MutationObserver(kick).observe(document.body, { childList: true, subtree: true }); } catch (_e) {} document.addEventListener('toggle', kick, true); window.addEventListener('hashchange', kick); window.addEventListener('pagehide', stopSpeaking); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  }

  // --- Arsenal section: its sub-pages (menu cards + the sticky bar on each page) ---
  const ARSENAL_PAGES = [
    { id: 'add', icon: '➕', t: 'Add a ball', d: 'Add one ball or upload your spreadsheet' },
    { id: 'barnes', icon: '🎳', t: 'Barnes chart', d: 'Your six boxes, early → late, with search' },
    { id: 'bag', icon: '🎒', s: 'Coach picks', t: 'Coach picks my bag', d: 'Same bag as your Game Plan and Game Day' },
    { id: 'build', icon: '🧺', s: 'Build my bag', t: 'Create your own bag', d: 'Tap the balls you\'re bringing and save the bag', href: 'analyze.html' },
    { id: 'check', icon: '🩺', t: 'Arsenal check', d: 'How your equipment fits your game' },
    { id: 'gaps', icon: '🧩', s: 'Gaps & ideas', t: 'Gaps, duplicates & ideas', d: 'Empty boxes, look-alikes, resurface ideas' },
    { id: 'lanes', icon: '🛣️', t: 'Lane conditions', d: 'Best balls per condition, resurface tips' },
    { id: 'list', icon: '📋', t: 'Ball list', d: 'Every ball, with search and Tune' },
  ];
  // onArsenal: true on arsenal.html (links are #id); false on another page (links go to arsenal.html#id).
  function arsenalPageHref(p, onArsenal) { return p.href ? p.href : (onArsenal ? '#' : 'arsenal.html#') + p.id; }
  function arsenalNavHTML(activeId, onArsenal) {
    return `<a class="ar-home" href="${onArsenal ? '#' : 'arsenal.html'}">☰ Arsenal</a><div class="ar-chips">${ARSENAL_PAGES.map(p => `<a class="ar-chip${p.id === activeId ? ' on' : ''}" data-p="${p.id}" href="${arsenalPageHref(p, onArsenal)}"><span class="i">${p.icon}</span>${p.s || p.t}</a>`).join('')}</div>`;
  }

  // Lanes as a pair with a dash: "78" → "7-8", "1314" → "13-14", "13 & 14" / "13/14" → "13-14", "23" → "23-24".
  function formatLanes(v) {
    const k = String(v || '').trim().replace(/\s*(?:[\/&,.]|and)\s*|\s+/gi, '-').replace(/[^0-9-]/g, '').replace(/-+/g, '-').replace(/^-|-$/g, '');
    if (!k) return '';
    if (!/^\d+$/.test(k)) return k;
    // A pair is odd-even (7-8, 13-14), so "23" is lane 23 (23-24), not 2-3.
    for (let i = 1; i < k.length; i++) { const a = Number(k.slice(0, i)), b = Number(k.slice(i)); if (k[i] !== '0' && b === a + 1 && a % 2 === 1) return `${a}-${b}`; }
    const n = Number(k); if (k.length <= 3 && n > 0) return n % 2 ? `${n}-${n + 1}` : `${n - 1}-${n}`;
    return k;
  }
  // Tidy a lanes box when you leave it (and right away for a saved value).
  function wireLanesInput(inp) {
    if (!inp || inp.__lanesWired) return; inp.__lanesWired = true;
    const fix = () => { const f = formatLanes(inp.value); if (f && f !== inp.value) { inp.value = f; inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true })); } };
    inp.addEventListener('blur', fix); inp.addEventListener('change', () => { const f = formatLanes(inp.value); if (f && f !== inp.value) inp.value = f; });
    if (inp.value) { const f = formatLanes(inp.value); if (f) inp.value = f; }
  }
  // Every house the app knows: the ones you saved (Oil → Houses) and every house in your PinPal history.
  function allHouses() {
    const saved = (lsGet(KEYS.HOUSES, []) || []).map(String);
    const key = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const by = {};
    try { const h = JSON.parse(localStorage.getItem('bt_history_v1') || 'null'); (h && h.games || []).forEach(g => { if (g.h) { const o = by[g.h] = by[g.h] || { n: 0, last: '' }; o.n++; if (g.d > o.last) o.last = g.d; } }); } catch (_e) {}
    const pin = Object.keys(by).filter(n => !saved.some(x => key(x) === key(n))).sort((a, b) => by[b].last.localeCompare(by[a].last));
    const games = (n) => { const k = Object.keys(by).find(x => key(x) === key(n)); return k ? by[k].n : 0; };
    return { saved: saved.map(n => ({ name: n, n: games(n) })), pinpal: pin.map(n => ({ name: n, n: by[n].n })) };
  }
  // A house drop-down (your houses, then PinPal houses, then "+ Add a house…"); keeps a value that isn't listed.
  function fillHouseSelect(sel, current, opts) {
    if (!sel) return; opts = opts || {};
    const esc = (t) => String(t ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const A = allHouses(), all = [...A.saved, ...A.pinpal].map(x => x.name);
    const o = (x) => `<option value="${esc(x.name)}">${esc(x.name)}${x.n ? ` (${x.n} games)` : ''}</option>`;
    const extra = current && !all.some(n => n.toLowerCase() === String(current).toLowerCase()) ? `<option value="${esc(current)}">${esc(current)}</option>` : '';
    sel.innerHTML = `<option value="">${esc(opts.placeholder || '— Pick a house —')}</option>${extra}`
      + (A.saved.length ? `<optgroup label="Your houses">${A.saved.map(o).join('')}</optgroup>` : '')
      + (A.pinpal.length ? `<optgroup label="From your PinPal history">${A.pinpal.map(o).join('')}</optgroup>` : '')
      + `<option value="__addhouse">+ Add a house…</option>`;
    const match = all.find(n => n.toLowerCase() === String(current || '').toLowerCase());
    sel.value = match || current || '';
    if (!sel.__houseWired) {
      sel.__houseWired = true; sel.__last = sel.value;
      sel.addEventListener('change', (e) => {
        if (sel.value !== '__addhouse') { sel.__last = sel.value; return; }
        e.stopImmediatePropagation();
        const nm = (prompt('New bowling center name:') || '').trim();
        if (!nm) { sel.value = sel.__last || ''; return; }
        const hs = lsGet(KEYS.HOUSES, []) || []; if (!hs.some(x => String(x).toLowerCase() === nm.toLowerCase())) { hs.push(nm); lsSet(KEYS.HOUSES, hs); }
        fillHouseSelect(sel, nm, opts); sel.__last = nm; sel.dispatchEvent(new Event('change'));
      }, true);
    }
  }

  // Generic section with sub-pages (used by Oil; Arsenal has its own copy above). pages: [{id, icon, t, s?, d}]
  function sectionPages(o) {
    const { pages, hub, nav, homeLabel, cols, onShow } = o;
    const tile = (p) => `<a class="ar-chip" data-p="${p.id}" href="#${p.id}"><span class="i">${p.icon}</span>${p.s || p.t}</a>`;
    hub.innerHTML = `<div class="small dim" style="margin:6px 0 8px" data-hubsub></div>` + pages.map(p => `<a class="ar-card" href="#${p.id}"><span class="ar-ic">${p.icon}</span><span><b>${p.t}</b><span class="small dim" data-hubd="${p.id}">${p.d}</span></span><span class="ar-go">›</span></a>`).join('');
    nav.innerHTML = `<a class="ar-home" href="#">☰ ${homeLabel}</a><div class="ar-chips" style="grid-template-columns:repeat(${cols || 4},1fr)">${pages.map(tile).join('')}</div>`;
    function show() {
      const id = (location.hash || '').slice(1), page = pages.find(p => p.id === id);
      document.querySelectorAll('[data-secpage]').forEach(el => { el.style.display = page && el.dataset.secpage === page.id ? '' : 'none'; });
      hub.style.display = page ? 'none' : ''; nav.style.display = page ? '' : 'none';
      nav.querySelectorAll('.ar-chip').forEach(c => c.classList.toggle('on', !!page && c.dataset.p === page.id));
      try { if (onShow) onShow(page ? page.id : '', hub); } catch (_e) {}
      window.scrollTo(0, 0);
    }
    window.addEventListener('hashchange', show); show();
    return { show, go: (id) => { if (location.hash === '#' + id) show(); else location.hash = id; } };
  }

  // --- Navbar injection ---
  function renderNav(active) {
    if (isTestMode() && !document.getElementById('btTestBanner')) {
      document.body.insertAdjacentHTML('afterbegin', `<div id="btTestBanner" style="position:relative;z-index:30;background:#7a4b00;color:#fff;font-weight:800;font-size:14px;padding:calc(6px + env(safe-area-inset-top)) 14px 6px;display:flex;justify-content:space-between;gap:10px;align-items:center">🧪 TEST MODE: not your real data <a href="index.html#testTools" style="color:#fff;text-decoration:underline">Exit</a></div>`);
    }
    const nav = $('.navlinks');
    if (!nav) return;
    const items = [
      { key: 'home', label: 'Home', href: 'index.html' },
      { key: 'bowler', label: 'Bowler', href: 'bowler.html' },
      { key: 'arsenal', label: 'Arsenal', href: 'arsenal.html' },
      { key: 'oil', label: 'Oil', href: 'oil.html' },
      { key: 'plan', label: 'Plan', href: 'plan.html' },
      { key: 'gameday', label: 'Game Day', href: 'gameday.html' },
      { key: 'scores', label: 'Scores', href: 'scores.html' },
      { key: 'angle', label: 'Angles', href: 'angle.html' },
      { key: 'guide', label: 'Guide', href: 'guide.html' },
    ];
    const act = active === 'analyze' ? 'arsenal' : active; // Create your own bag lives under Arsenal
    nav.innerHTML = items.map(i => {
      const cls = i.key === act ? 'navbtn active' : 'navbtn';
      return `<a class="${cls}" href="${i.href}">${i.label}</a>`;
    }).join('');
  }

  // --- Backup / restore (all app data lives in localStorage keys starting with "bt_") ---
  const LAST_BACKUP_KEY = 'bt_last_backup_v1';
  function appDataKeys() {
    const out = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith('bt_') && k !== LAST_BACKUP_KEY) out.push(k);
    }
    return out.sort();
  }

  // Local calendar date (YYYY-MM-DD). toISOString() is UTC, which is already
  // tomorrow after 8 PM in Detroit, right in the middle of league night.
  function localDate(d) {
    const x = d instanceof Date ? d : new Date(d == null ? Date.now() : d);
    const p = (n) => String(n).padStart(2, '0');
    return `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}`;
  }

  // 📦 Target box (the Baker Box): boards 5–8 at 42–46 ft, where the ball splits the 8-9 for the best carry.
  // Applies to almost all house shots and to sport shots 38–43 ft long (Mark Baker's poster). Elsewhere the rule of 31 leads.
  // Exception: playing Zone 1 (boards 1–10), the box can start as early as 38 ft for speed-dominant players and urethane.
  const BOX_KEY = 'bt_target_box_v2';
  function targetBox() {
    const b = lsGet(BOX_KEY, null) || {};
    const n = (v, d) => (Number.isFinite(Number(v)) ? Number(v) : d);
    return { on: b.on !== false, b1: n(b.b1, 5), b2: n(b.b2, 8), f1: n(b.f1, 42), f2: n(b.f2, 46) };
  }
  function setTargetBox(patch) { const b = Object.assign(targetBox(), patch || {}); if (b.b1 > b.b2) [b.b1, b.b2] = [b.b2, b.b1]; if (b.f1 > b.f2) [b.f1, b.f2] = [b.f2, b.f1]; lsSet(BOX_KEY, b); return b; }
  // Does the box apply to this pattern? ratio: number or null; length: ft. Returns the box (with early38 flag) or { off: reason }.
  function boxFor(length, ratio, opts) {
    const b = targetBox(); opts = opts || {};
    if (!b.on) return { off: 'off' };
    const house = ratio == null || ratio >= 7;
    if (!house && !(length >= 38 && length <= 43)) return { off: 'sport', ratio, length };
    const early = !!(opts.speedDominant || opts.urethane);
    return { b1: b.b1, b2: b.b2, f1: b.f1, f2: b.f2, early38: early ? Math.min(38, b.f1) : null, house };
  }

  // 📏 Rule of 31 (exit point = pattern length − 31): a checkbox shared by the angle page, Game Day and the Game Plan.
  // Your choice is remembered; a sport pattern (USBC: 3:1 or less) turns it on by itself (you can still uncheck it).
  const R31_KEY = 'bt_rule31_v1';
  function rule31Pref() { return !!(lsGet(R31_KEY, null) || {}).on; }
  function setRule31Pref(on) { lsSet(R31_KEY, { on: !!on }); }
  function ratioNum(r) { if (typeof r === 'number') return r; const m = String(r || '').match(/(\d+(?:\.\d+)?)\s*(?::|to|-|\/)\s*(\d+(?:\.\d+)?)/i); return m ? Number(m[1]) / (Number(m[2]) || 1) : null; }
  function isSportRatio(r) { const x = ratioNum(r); return x != null && x <= 3; }
  // chk: the checkbox; getRatio(): the picked pattern's ratio. Returns sync(), to call when the pattern changes.
  function wireRule31(chk, getRatio, onChange) {
    if (!chk) return () => {};
    let sport = null;
    const sync = () => { const sp = isSportRatio(getRatio ? getRatio() : null); if (sp !== sport) { sport = sp; chk.checked = sp ? true : rule31Pref(); } };
    chk.addEventListener('change', () => { if (!sport) setRule31Pref(chk.checked); if (onChange) onChange(); });
    sync();
    return sync;
  }

  // ---------- 🎳 Full scoring (Game Day) ----------
  // A shot is a frame's first ball (or a 10th-frame fill ball). shot.second = { left: [pins], spare } is the 2nd ball.
  const isStrikeShotX = (x) => { const L = (x && x.leaves) || []; return L.includes('Strike') || L.includes('Brooklyn') || x.leaveTag === 'Strike' || x.leaveTag === 'Brooklyn'; };
  // Typed or older values → the values Game Day saves ("Flush" → "Pocket flush", "Left" → "Exit left", "na" → "didntTrack").
  function normPocket(v) { const t = String(v || '').trim(), k = t.toLowerCase().replace(/^pocket\s*/, '');
    if (!t || /^(unknown|didn'?t see|n\/?a|none|-)$/.test(k)) return 'Unknown';
    const M = { flush: 'Pocket flush', light: 'Pocket light', high: 'Pocket high', brooklyn: 'Brooklyn', 'missed left': 'Missed left', 'miss left': 'Missed left', 'missed right': 'Missed right', 'miss right': 'Missed right' };
    return M[k] || t; }
  function normExit(v) { const t = String(v || '').trim(), k = t.toLowerCase().replace(/^exit\s*/, '');
    if (!t || /^(didn'?t notice|unknown|n\/?a|none|-)$/.test(k)) return "Didn't notice";
    return ({ left: 'Exit left', straight: 'Exit straight', right: 'Exit right' })[k] || t; }
  function normMiss(v) { const t = String(v || '').trim(), k = t.toLowerCase().replace(/[^a-z]/g, '');
    const M = { nomiss: 'noMiss', hit: 'noMiss', hitmymark: 'noMiss', hitmark: 'noMiss', rightrecovered: 'rightRecovered', leftheld: 'leftHeld', rightmiss: 'rightMiss', leftmiss: 'leftMiss', missedright: 'rightMiss', missedleft: 'leftMiss', didnttrack: 'didntTrack', didntsee: 'didntTrack', na: 'didntTrack', '': 'didntTrack' };
    return M[k] || t; }
  // Pocket hit: a pocket read, or a strike with no read (a strike comes from the pocket unless you logged Brooklyn).
  // Execution score: only shots you rated. Good 5 · OK 3 · Poor 1, +1 for hitting your mark (max 5); average ÷ 5.
  // Untapped shots are left out (older shots: only Good / Poor count as rated). Returns { score|null, rated, n }.
  function execRated(x) { const e = Number(x && x.executionQuality); return !!x && (x.execTapped === true || (x.execTapped !== false && (e === 1 || e === 5))); }
  function execScore(shots) { const R = (shots || []).filter(x => x && x.type !== 'gameStart' && !x.isFill), D = R.filter(execRated);
    const v = (x) => Math.max(1, Math.min(5, (Number(x.executionQuality) || 3) + (x.miss === 'noMiss' ? 1 : 0)));
    return { score: D.length ? Math.round(D.reduce((s, x) => s + v(x), 0) / (D.length * 5) * 100) : null, rated: D.length, n: R.length }; }
  function isPocketHit(x) { const pk = String((x && x.pocket) || ''); if (pk.startsWith('Pocket')) return true; const L = (x && x.leaves) || [];
    return isStrikeShotX(x) && !/^(Brooklyn|Missed)/.test(pk) && !L.includes('Brooklyn') && x.leaveTag !== 'Brooklyn'; }
  // Lanes for shots saved without one (a game added later, an old night): you alternate lanes every frame, and
  // each new game starts on the other lane (or the same lane, per your Game Day setting). Uses any shot with a lane.
  // "9-10", "9/10", "9 10" — or digits only from a phone number pad ("910", "2324", "1011"): split into two neighboring lanes.
  function splitPair(t) {
    const s = String(t || '').trim(); const m = s.match(/(\d{1,3})\D+(\d{1,3})/); if (m) return [m[1], m[2]];
    const d = s.replace(/\D/g, ''); for (let i = 1; i < d.length; i++) { const x = Number(d.slice(0, i)), y = Number(d.slice(i)); if (d[i] !== '0' && Math.abs(y - x) === 1) return [String(x), String(y)]; }
    return [];
  }
  function inferLanes(sess) {
    const pr = (String((sess && sess.lanes) || '').match(/\d+/g) || []).map(String); if (pr.length < 2) return 0;
    const [A, B] = pr, other = (l) => (String(l) === A ? B : A);
    let same = false; try { same = (localStorage.getItem('bt_gameday_game_lane_v1') || '').replace(/"/g, '') === 'same'; } catch (_e) {}
    const shots = (sess.shots || []).filter(x => x && x.type !== 'gameStart');
    const fr = (x) => x.isFill ? 10 : Number(x.frame) || 0;
    const start = {}; // game → lane of frame 1
    shots.forEach(x => { const l = String(x.lane || ''); if (!pr.includes(l) || x.laneInferred || !fr(x)) return; const g = Number(x.gameNo) || 1; if (start[g] == null) start[g] = (fr(x) - 1) % 2 ? other(l) : l; });
    const known = Object.keys(start).map(Number).sort((a, b) => a - b); if (!known.length) return 0;
    // The night itself says which it was: games 1 and 2 both started on 14 = same lane each game.
    let vs = 0, vo = 0; for (let q = 1; q < known.length; q++) { const d = known[q] - known[q - 1]; if (d % 2) { start[known[q]] === start[known[q - 1]] ? vs++ : vo++; } }
    if (vs !== vo) same = vs > vo;
    const startOf = (g) => { if (start[g] != null) return start[g]; const ref = known.slice().sort((a, b) => Math.abs(a - g) - Math.abs(b - g))[0]; return !same && Math.abs(g - ref) % 2 ? other(start[ref]) : start[ref]; };
    let n = 0;
    shots.forEach(x => { const l = String(x.lane || ''); if (pr.includes(l) && !x.laneInferred) return; if (!fr(x)) return; const g = Number(x.gameNo) || 1, st = startOf(g); const v = (fr(x) - 1) % 2 ? other(st) : st; if (x.lane !== v) { x.lane = v; x.laneInferred = true; n++; } });
    return n;
  }
  function normalizeShot(x) { if (!x || x.type === 'gameStart') return false; const a = [x.pocket, x.exit, x.miss].join('|');
    x.pocket = normPocket(x.pocket); x.exit = normExit(x.exit); x.miss = normMiss(x.miss); return a !== [x.pocket, x.exit, x.miss].join('|'); }
  // One strike-chance definition everywhere, the same as PinPal's: the first ball of frames 1–10. 10th-frame fill balls don't count.
  function isStrikeChance(x) { return !!x && x.type !== 'gameStart' && !x.isFill && !(Number(x.shotNo) >= 2); }
  function standingPins(x) { if (!x || isStrikeShotX(x)) return []; if (Array.isArray(x.leavePins) && x.leavePins.length) return x.leavePins.slice(); const t = String(x.leaveTag || ((x.leaves || [])[0]) || ''); const m = t.match(/\d+/g); return m ? [...new Set(m.map(Number).filter(n => n >= 1 && n <= 10))] : []; }
  // USBC: a split = headpin down and at least one pin down between (or ahead of and between) the pins left standing.
  // Same-row pins never touch, so standing pins must connect through the diagonal neighbors to not be a split.
  // Touching pins: diagonal neighbors, plus double wood (a pin directly behind another: 1-5, 2-8, 3-9), which isn't a split.
  // Side-by-side pins (2-3, 4-5, 8-9…) with the headpin down ARE splits (fit-in splits).
  const DIAG = [[1, 2], [1, 3], [2, 4], [2, 5], [3, 5], [3, 6], [4, 7], [4, 8], [5, 8], [5, 9], [6, 9], [6, 10], [1, 5], [2, 8], [3, 9]];
  // 🪓 Split chain: what led to each split (the shot), whether it was made, and about what it cost.
  // Cause: poor shot (rated poor or a fault) → missed inside and it didn't hold → missed outside, no recovery → good shot (high / light / flush).
  function isLefty() { try { return /^l/i.test(String((lsGet(KEYS.BOWLER, {}) || {}).handedness || '')); } catch (_e) { return false; } }
  function splitCause(z, lefty) {
    if (lefty == null) lefty = isLefty();
    const w = z && z.who; if (w === 'me') return 'exec'; if (w === 'lane') return 'lane'; if (w === 'ball') return 'ball'; if (w === 'match') return 'match';
    const f = String((z && z.fault) || '');
    if (Number(z && z.executionQuality) === 1 || (f && !/^(none|unsure)$/i.test(f))) return 'exec';
    const m = String((z && z.miss) || ''), inMiss = lefty ? 'rightMiss' : 'leftMiss', outMiss = lefty ? 'leftMiss' : 'rightMiss';
    if (m === inMiss) return 'nohold';
    if (m === outMiss) return 'outside';
    return 'good';
  }
  const SPLIT_CAUSE = { exec: 'poor shot', nohold: "missed inside, didn't hold", outside: 'missed outside, no recovery', good: 'on mark', lane: 'lane (your call)', ball: 'ball (your call)', match: 'matchup (your call)' };
  function splitRows(sess, lefty) {
    if (lefty == null) lefty = isLefty();
    const all = ((sess && sess.shots) || []).filter(z => z && z.type !== 'gameStart');
    const firsts = all.filter(z => !z.isFill && !(Number(z.shotNo) >= 2));
    return firsts.filter(z => isSplit(standingPins(z))).sort((a, b) => ((Number(a.gameNo) || 1) - (Number(b.gameNo) || 1)) || (Number(a.frame) - Number(b.frame))).map(z => {
      const pins = standingPins(z), sec = z.second || null, made = !!(sec && sec.spare);
      let cost = null;
      if (!made && sec && Array.isArray(sec.left)) { const g = Number(z.gameNo) || 1, fr = Number(z.frame) || 0;
        const nx = firsts.find(q => (Number(q.gameNo) || 1) === g && Number(q.frame) === fr + 1);
        cost = sec.left.length + (nx ? 10 - standingPins(nx).length : fr >= 10 ? 0 : 7); }
      const cause = splitCause(z, lefty), pk = String(z.pocket || '').replace(/^Pocket /, '').toLowerCase();
      return { z, pins, made, cost, cause, label: cause === 'good' ? `on mark, ${pk === 'unknown' || !pk ? 'hit not logged' : pk}` : cause === 'exec' && z.fault && !/^(none|unsure)$/i.test(z.fault) ? `poor shot (${String(z.fault).replace(/^my:/, '')})` : SPLIT_CAUSE[cause] };
    });
  }
  // Inside misses that held vs didn't (the lane's hold in the middle for you).
  function holdCount(sessList, lefty) {
    if (lefty == null) lefty = isLefty();
    const held = lefty ? 'rightRecovered' : 'leftHeld', not = lefty ? 'rightMiss' : 'leftMiss'; let h = 0, n = 0;
    (sessList || []).forEach(S => ((S && S.shots) || []).forEach(z => { if (!z || z.type === 'gameStart' || z.isFill || Number(z.shotNo) >= 2 || Number(z.executionQuality) === 1) return; if (z.miss === held) { h++; n++; } else if (z.miss === not) n++; }));
    return { held: h, n };
  }
  // 🔋 Ball stability at a house: across nights, the first half of each night's run with the ball vs the second half
  // (first-ball shots, poor shots left out; a run needs 6+ shots). Holds up, fades or comes in. Plus Witsee hook spread when there.
  function ballStability(sessList, ball) {
    const e = { n: 0, P: 0, X: 0 }, l = { n: 0, P: 0, X: 0 }, hk = []; let nights = 0;
    const sx = (z) => { const L = z.leaves || []; return L.includes('Strike') || L.includes('Brooklyn') || z.leaveTag === 'Strike'; };
    (sessList || []).forEach(S => { const A = ((S && S.shots) || []).filter(z => z && z.type !== 'gameStart' && !z.isFill && !(Number(z.shotNo) >= 2) && z.ball === ball && Number(z.executionQuality) !== 1).sort((a, z) => (a.at || 0) - (z.at || 0));
      A.forEach(z => { const h = z.sensor && Number(z.sensor.hook); if (isFinite(h) && h > 0) hk.push(h); });
      if (A.length < 6) return; nights++; const h = Math.floor(A.length / 2);
      A.forEach((z, i) => { const o = i < h ? e : i >= A.length - h ? l : null; if (!o) return; o.n++; if (isPocketHit(z)) o.P++; if (sx(z)) o.X++; }); });
    const pc = (o) => o.n ? Math.round(o.P / o.n * 100) : null, d = e.n >= 8 && l.n >= 8 ? pc(l) - pc(e) : null;
    const tag = d == null || nights < 2 ? '' : d <= -15 ? 'fades' : d >= 15 ? 'comes in' : Math.abs(d) < 10 ? 'holds up' : '';
    let hsd = null; if (hk.length >= 8) { const m = hk.reduce((a, b) => a + b, 0) / hk.length; hsd = Math.round(Math.sqrt(hk.reduce((a, b) => a + (b - m) ** 2, 0) / hk.length) * 10) / 10; }
    const text = tag ? `${tag === 'fades' ? '🪫 fades' : tag === 'holds up' ? '🔋 holds up' : '📈 comes in'}: pocket ${pc(e)}% → ${pc(l)}% early vs late in its run (${nights} night${nights === 1 ? '' : 's'})${tag === 'fades' ? ', have the next ball ready' : ''}${hsd != null ? ` · Witsee hook ±${hsd} ft` : ''}` : '';
    return { nights, e, l, d, tag, hookSd: hsd, text };
  }
  // 🛟 Forgiveness: does the ball make an imperfect shot look good? (Game Day first balls, poor releases left out)
  // Saved on a miss right = your outside misses that still got to the pocket ("rightRecovered"); light / high hits that still struck;
  // flush hits that struck (the perfect-shot number, for contrast); messengers (exit tap or note). This house when there's enough, else all houses.
  // 📐 Short layout + cover for a ball: "4.8 × 4.6 × 2.4 · solid 2000" (VLS pin-to-PAP × PSA-to-PAP × pin buffer; else pin + VAL angle).
  function layoutShort(ball) {
    try { const rows = withCustomBalls(((lsGet(KEYS.CSV_CACHE, null) || {}).rows) || []); const k = String(ball || '').toLowerCase().trim();
      const r = rows.find(x => ballName(x).toLowerCase().trim() === k); if (!r) return '';
      const n = (v) => { const x = parseFloat(String(v == null ? '' : v).replace(/[^0-9.]/g, '')); return Number.isFinite(x) && x > 0 ? x : null; }, f1 = (x) => String(+x.toFixed(1));
      const pin = n(r['PAP#1']) || n(r['PAP']), psa = n(r['PSA#1']), buf = n(r['Val#1']), val = n(r['Val']);
      const lay = pin && psa && buf && psa > 1 ? `${f1(pin)} × ${f1(psa)} × ${f1(buf)}` : pin ? `pin ${f1(pin)}"${val ? ` · VAL ${Math.round(val)}°` : ''}` : '';
      const cov = String(r.Cover || '').toLowerCase().trim(), sf = String(r.Surface || '').trim();
      return [lay, [cov, sf].filter(Boolean).join(' ')].filter(Boolean).join(' · ');
    } catch (_e) { return ''; }
  }
  function ballForgiveness(sessions, ball, house) {
    const k0 = (x) => String(x || '').toLowerCase().replace(/[^a-z0-9]/g, '').replace(/lanes?$/, ''), hk = k0(house);
    const sx = (z) => { const L = z.leaves || []; return L.includes('Strike') || L.includes('Brooklyn') || z.leaveTag === 'Strike'; };
    const tally = (onlyHere) => { const o = { outM: 0, outP: 0, imp: 0, impX: 0, fl: 0, flX: 0, msg: 0 };
      (sessions || []).forEach(S => { if (onlyHere) { const h = k0(S && S.house); if (!h || !hk || !(h === hk || h.startsWith(hk) || hk.startsWith(h))) return; }
        ((S && S.shots) || []).forEach(z => { if (!z || z.type === 'gameStart' || z.isFill || Number(z.shotNo) >= 2 || z.ball !== ball || Number(z.executionQuality) === 1) return;
          if (z.miss === 'rightRecovered' || z.miss === 'rightMiss') { o.outM++; if (z.miss === 'rightRecovered') o.outP++; }
          if (z.pocket === 'Pocket light' || z.pocket === 'Pocket high') { o.imp++; if (sx(z)) o.impX++; }
          if (z.pocket === 'Pocket flush') { o.fl++; if (sx(z)) o.flX++; }
          if (z.exit === 'Messenger' || /messenger/i.test(z.notes || '')) o.msg++; }); });
      return o; };
    let o = hk ? tally(true) : null, where = 'here'; if (!o || (o.outM < 5 && o.imp < 8)) { o = tally(false); where = 'all houses'; }
    const pc = (a, b) => b ? Math.round(a / b * 100) : null, sv = o.outM >= 5 ? pc(o.outP, o.outM) : null, im = o.imp >= 8 ? pc(o.impX, o.imp) : null, fl = o.fl >= 8 ? pc(o.flX, o.fl) : null;
    const tag = fl != null && fl >= 65 && ((im != null && im <= 25) || (sv != null && sv <= 30)) ? 'perfect-only' : (im != null && im >= 50) || (sv != null && sv >= 75 && (im == null || im >= 35)) ? 'forgiving' : '';
    const bits = [sv != null ? `saved ${sv}% of misses right (${o.outM})` : '', im != null ? `light/high hits struck ${im}% (${o.imp})` : '', o.msg ? `${o.msg} messenger${o.msg === 1 ? '' : 's'}` : ''].filter(Boolean);
    const lay = layoutShort(ball);
    const text = bits.length ? `🛟 ${lay ? `<span style="opacity:.85">📐 ${lay}</span> · ` : ''}${tag === 'perfect-only' ? '<b>great when perfect, weak when not</b>: ' : tag === 'forgiving' ? '<b>forgiving</b>: ' : ''}${bits.join(' · ')}${tag === 'perfect-only' && fl != null ? ` (flush hits ${fl}%)` : ''} <span class="dim">(${where})</span>` : '';
    return Object.assign(o, { saved: sv, impPct: im, flushPct: fl, tag, where, text, layout: lay });
  }
  function isSplit(pins) {
    const S = new Set((pins || []).map(Number)); if (S.has(1) || S.size < 2) return false;
    const start = [...S][0], seen = new Set([start]), q = [start];
    while (q.length) { const p = q.pop(); DIAG.forEach(([a, b]) => { const o = a === p ? b : b === p ? a : null; if (o && S.has(o) && !seen.has(o)) { seen.add(o); q.push(o); } }); }
    return seen.size < S.size;
  }
  // Pins knocked down by the 2nd ball (null = not recorded). Older nights: a 10th-frame "made the spare" counts.
  function secondPins(x) {
    const st = standingPins(x).length; if (!st) return null;
    if (x.second && Array.isArray(x.second.left)) return Math.max(0, st - x.second.left.length);
    if (x.tenthSpare === true) return st;
    return null;
  }
  // shots: one game's shots, oldest first (no gameStart markers). Returns frames with marks and running totals.
  function scoreGame(shots) {
    const all = (shots || []).filter(x => x && x.type !== 'gameStart');
    const nf = all.filter(x => !x.isFill), fills = all.filter(x => x.isFill);
    const frames = [], rolls = [];
    for (let i = 0; i < Math.min(10, nf.length); i++) {
      const x = nf[i], f = { no: i + 1, shot: x, balls: [], marks: [], leave: standingPins(x), split: false };
      const s1 = standingPins(x).length, r1 = 10 - s1; f.split = isSplit(f.leave);
      f.balls.push(r1); f.marks.push(r1 === 10 ? 'X' : r1 === 0 ? '-' : String(r1));
      if (r1 < 10) { const r2 = secondPins(x); f.balls.push(r2); f.marks.push(r2 == null ? '?' : r1 + r2 === 10 ? '/' : r2 === 0 ? '-' : String(r2)); f.spare = r2 != null && r1 + r2 === 10; f.open = r2 != null && r1 + r2 < 10; }
      if (i === 9) {
        // 10th: strike → two fill balls; spare → one.
        const need = r1 === 10 ? 2 : f.spare ? 1 : 0;
        if (need) {
          const f0 = fills[0], s0 = f0 ? standingPins(f0).length : null, b0 = f0 ? 10 - s0 : null;
          f.balls.push(b0); f.marks.push(b0 == null ? '?' : b0 === 10 ? 'X' : b0 === 0 ? '-' : String(b0));
          if (need === 2) {
            let b1 = null;
            if (f0 && b0 === 10) { const f1 = fills[1]; b1 = f1 ? 10 - standingPins(f1).length : null; f.marks.push(b1 == null ? '?' : b1 === 10 ? 'X' : b1 === 0 ? '-' : String(b1)); }
            else if (f0) { const sp = f0.second && Array.isArray(f0.second.left) ? s0 - f0.second.left.length : fills[1] ? s0 - standingPins(fills[1]).length : null; b1 = sp; f.marks.push(b1 == null ? '?' : b0 + b1 === 10 ? '/' : b1 === 0 ? '-' : String(b1)); }
            else f.marks.push('?');
            f.balls.push(b1);
          }
        }
      }
      frames.push(f); f.balls.forEach(b => rolls.push(b));
    }
    // Running totals; stop at the first frame that needs a ball we don't know yet.
    let total = 0, ri = 0, ok = true;
    frames.forEach((f, i) => {
      const nb = i === 9 ? f.balls.length : f.balls.length, b = rolls.slice(ri, ri + 3);
      if (ok) {
        let add = null;
        if (i === 9) add = f.balls.every(v => v != null) ? f.balls.reduce((a, v) => a + v, 0) : null;
        else if (f.balls[0] === 10) add = b[1] != null && b[2] != null ? 10 + b[1] + b[2] : null;
        else if (f.spare) add = b[2] != null ? 10 + b[2] : null;
        else add = f.balls[1] != null ? f.balls[0] + f.balls[1] : null;
        if (add == null) ok = false; else { total += add; f.cum = total; }
      }
      ri += nb;
    });
    const last = frames[frames.length - 1];
    const complete = frames.length === 10 && last && last.cum != null;
    const thru = [...frames].reverse().find(f => f.cum != null);
    return { frames, total: complete ? total : null, thru: thru ? { frame: thru.no, score: thru.cum } : null, complete };
  }

  function buildBackup() {
    const data = {};
    appDataKeys().forEach(k => { data[k] = localStorage.getItem(k); });
    return { app: 'bowling-tool', version: APP_VERSION, exportedAt: new Date().toISOString(), data };
  }

  async function exportBackup() {
    const backup = buildBackup();
    const stamp = localDate();
    const name = `bowling-${isTestMode() ? 'TEST-' : ''}backup-${stamp}.json`;
    const json = JSON.stringify(backup, null, 1);
    const blob = new Blob([json], { type: 'application/json' });
    let done = false;
    // iPhone: the share sheet lets you "Save to Files", AirDrop, or email it to yourself.
    try {
      const file = new File([blob], name, { type: 'application/json' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: 'Bowling Tool backup' });
        done = true;
      }
    } catch (e) {
      if (e && e.name === 'AbortError') return false; // user closed the share sheet
    }
    if (!done) {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    }
    localStorage.setItem(LAST_BACKUP_KEY, String(Date.now()));
    return true;
  }

  async function importBackupFile(file) {
    const text = await readFileAsText(file);
    let obj;
    try { obj = JSON.parse(text); } catch (_e) { throw new Error('That file is not a Bowling Tool backup.'); }
    if (!obj || obj.app !== 'bowling-tool' || !obj.data || typeof obj.data !== 'object') {
      throw new Error('That file is not a Bowling Tool backup.');
    }
    const keys = Object.keys(obj.data).filter(k => k.startsWith('bt_'));
    if (!keys.length) throw new Error('That backup is empty.');
    appDataKeys().forEach(k => localStorage.removeItem(k));
    keys.forEach(k => {
      const v = obj.data[k];
      localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
    });
    return { keys: keys.length, exportedAt: obj.exportedAt || '' };
  }

  function lastBackupAt() {
    const n = Number(localStorage.getItem(LAST_BACKUP_KEY));
    return Number.isFinite(n) && n > 0 ? n : 0;
  }

  // Setup progress used by the Home checklist and Game Day banner.
  function setupStatus() {
    const arr = (k) => { const v = lsGet(k, []); return Array.isArray(v) ? v : []; };
    const bowler = lsGet(KEYS.BOWLER, {});
    const sets = arr(KEYS.ARSENAL_SETS).filter(s => s && Array.isArray(s.balls) && s.balls.length);
    return {
      bowler: !!(bowler && (bowler.name || bowler.rpm || bowler.mphLine || bowler.mph || bowler.pap)),
      houses: arr(KEYS.HOUSES).length > 0,
      patterns: arr(KEYS.OIL_PATTERNS).length > 0,
      sets: sets.length > 0,
      customBalls: customBalls().length,
      ballList: ((lsGet(KEYS.CSV_CACHE, null) || {}).rows || []).length,
      sessions: arr(KEYS.GAME_SESSIONS).length,
      history: (() => { try { const h = JSON.parse(localStorage.getItem('bt_history_v1') || 'null'); return !!(h && (h.games || h.g || Object.keys(h).length)); } catch (_e) { return false; } })(),
    };
  }

  function isStandalone() {
    return !!(window.navigator.standalone || (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches));
  }

  // Ask the browser not to clear our data (honoured for home-screen apps).
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); } catch (_e) {}

  // --- Offline support / installable app ---
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    });
  }

  // --- Public API ---
  // One-time fix: Tune → Save used to write the surface slider's starting value as a surface override even when you didn't
  // touch it, and factory finishes like "500/1000/1500 … Compound", "Reacta Gloss" or "Power Edge" were misread as 500 / 4000.
  // Clear overrides that are just that misread (no resurface logged), so the ball goes back to its real finish.
  try {
    if (!localStorage.getItem('bt_mig_surface_v1')) {
      const tw = lsGet(KEYS.BALL_TWEAKS, {}) || {}; let changed = 0;
      const c = lsGet(KEYS.CSV_CACHE, null); const rows = withCustomBalls((c && c.rows) || []);
      const presets = [500, 1000, 1500, 2000, 3000, 4000];
      const oldGrit = (s) => { s = String(s || '').toLowerCase(); const m = s.match(/(\d{3,4})/); if (s.includes('polish')) return 5500; if (m) return Number(m[1]); if (s.includes('compound')) return 4500; return 4000; };
      const nearest = (g) => g >= 5000 ? 'Polish' : String(presets.reduce((b, p) => Math.abs(p - g) < Math.abs(b - g) ? p : b, presets[0]));
      rows.forEach(r => { const nm = ballName(r); const t = tw[nm]; if (!t || !t.surfaceOverride) return;
        const raw = String(getField(r, ['Surface', 'Finish'], '')).trim(); if (!raw) return;
        const misread = /gloss|shine|power ?edge|reacta|compound|\d{3,4}\s*\/\s*\d{3,4}/i.test(raw);
        const logged = (() => { try { const L = resurfaceLog(nm); const last = L[L.length - 1]; return !!(last && String(last.surface || '') === String(t.surfaceOverride) && !/^(500|1000|1500|4000)$/.test(String(t.surfaceOverride)) ); } catch (_e) { return false; } })();
        if (misread && !logged && String(t.surfaceOverride) === nearest(oldGrit(raw))) { t.surfaceOverride = ''; changed++; } });
      if (changed) lsSet(KEYS.BALL_TWEAKS, tw);
      localStorage.setItem('bt_mig_surface_v1', String(changed));
    }
  } catch (_e) {}

  window.BT = {
    APP_VERSION,
    KEYS,
    $, $all,
    lsGet, lsSet, localDate, isStrikeChance, targetBox, setTargetBox, boxFor, rule31Pref, setRule31Pref, isSportRatio, wireRule31,
    getLeagues, addLeague, getLeagueById, setLeague, leagueByName, houseReadOptions, houseRead, setHouseRead,
    parseCSV,
    ensureCSVLoaded, loadSampleArsenal, isRetired, activeOnly, arsenalTemplateCSV,
    customBalls,
    withCustomBalls,
    loadCSVFromUpload,
    estimateStrengthShape,
    strengthBucket,
    shapeBucket,
    ballName,
    ballBrand,
    ballCover,
    ballCore,
    ballSurface,
    calmBalls,
    ballRG,
    ballDiff,
    coreStrength,
    surfaceNote,
    ballPSA,
    ballPAP,
    ballPinLocation,
    layoutTypeFromRow,
    layoutMotionMods,
    ballVal,
    parsePAP,
    bowlerType,
    speedAtPinsFromFoulLine,
    ballTweaksAll,
    ballTweaksFor,
    setBallTweaks,
    clearBallTweaks,
    setBallSurfaceOverride,
    ballCareFor, isSpareBall, spareBallNames, dualSpareNames,
    ARSENAL_PAGES, arsenalPageHref, arsenalNavHTML, sectionPages, formatLanes, wireLanesInput, allHouses, fillHouseSelect,
    setBallCare, resurfaceLog, logResurface, fmtWhen, daysAgo,
    clearBallSurfaceOverride,
    surfaceToGrit,
    motionVector,
    ballCoverName,
    ballCoverStrength,
    bowwwlLink,
    getField,
    editBall,
    parseInches, goalsAll, goalFor, setGoal, gradeGoal, goalBanner, daToVls, vlsToDa, wireLayoutConvert, symPinPsa, setSymPinPsa,
    layoutColumns,
    deleteBall,
    motionDistance,
    computeIndices,
    classifySession,
    equipmentRoleDefs,
    scoreEquipmentRole,
    matrixCellForRow,
    roleAnchorForRole,
    roleAnchorPenalty,
    equipmentScoreFromRows,
    equipmentScoreFromSavedSet,
    renderNav,
    speak, stopSpeaking, isSpeaking, wireReadAloud, speechText,
    isTestMode, hasTestData, enterTestMode, exitTestMode, resetTestData, checkForUpdate,
    exportBackup, buildBackup, appDataKeys, scoreGame, standingPins, isSplit, splitRows, splitCause, holdCount, layoutShort, ballStability, ballForgiveness, SPLIT_CAUSE, isLefty, normPocket, normExit, normMiss, normalizeShot, isPocketHit, execScore, execRated, inferLanes, splitPair,
    importBackupFile,
    lastBackupAt,
    setupStatus,
    isStandalone,
  };
})();
