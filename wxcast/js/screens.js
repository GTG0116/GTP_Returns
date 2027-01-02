// Every "channel" the box can show. draw(t) receives seconds since the screen came on.
let BOT = 480;                                     // top of the alert bar; slides to 418 only while alerts are in effect
let E = 62;                                        // extra height the screens get when the bar is away
function layoutBar(dt) {
  const to = liveAlerts().length ? 418 : 480;
  BOT = to > BOT ? Math.min(to, BOT + dt * 160) : Math.max(to, BOT - dt * 160);
  E = Math.floor((BOT - 418) / 2) * 2;
}
const BG = ['#c06818', '#401408', 14], BGALERT = ['#881010', '#280000', 14];
const alertState = () => alerts.state;

function chrome(l1, l2, bg = BG) {
  bands(0, 66, W, H - 66, ...bg);
  bands(0, 0, W, 66, '#201850', '#383078', 6);
  // stepped orange wedge behind the title
  for (let i = 0; i < 33; i++) R(146 + i * 2, i * 2, 14, 2, '#d87818'), R(160 + i * 2, i * 2, 4, 2, '#000');
  R(0, 64, W, 4, '#d87818'); R(0, 68, W, 2, '#000');
  c.drawImage(iconFrame('few', false, 0), 14, 2, 64, 56);
  T('GTP', 78, 14, M, COL.white); T('WXCAST', 78, 38, M, COL.yellow);
  if (l2) { T(l1, 232, 10, M, COL.yellow); T(l2, 232, 36, M, COL.yellow); } else T(l1, 232, 23, LT, COL.yellow);
  const n = Date.now();
  T(fmt(n, { hour: 'numeric', minute: '2-digit', second: '2-digit' }), W - 18, 12, M, COL.white, 1);
  if (alertState() === 'error' && n % 4000 < 2000) T('ALERTS OFFLINE', W - 18, 42, S, COL.red, 1);   // never let a dead feed look like calm weather
  else T(fmt(n, { weekday: 'short', month: 'short', day: 'numeric' }).replace(/,/g, ''), W - 18, 42, S, COL.white, 1);
}
const noData = (msg = 'DATA TEMPORARILY UNAVAILABLE') => { panel(60, 200, 520, 80); T(msg, 320, 232, M, COL.yellow, .5); };
const stn = s => (s || '--').split(/,|\//)[0].trim();
const place = () => (loc.name + (loc.region ? ', ' + loc.region : '')).toUpperCase();

function hours(n) { const now = Date.now() - 36e5; return (wx.hourly || []).filter(h => h.t > now).slice(0, n); }
const CH = { x0: 66, x1: 612 };                    // chart plot area
function hourAxis(hs, y) {
  const dx = (CH.x1 - CH.x0) / hs.length;
  hs.forEach((h, i) => { if (i % 3 === 0) { const x = CH.x0 + (i + .5) * dx; R(x - 1, y, 2, 6, COL.dim); T(fHour(h.t).replace(' ', '').replace('M', ''), x, y + 10, S, COL.white, .5); } });
}
function plotLine(vals, y, col) {
  const n = vals.length, dx = (CH.x1 - CH.x0) / n, X = i => CH.x0 + (i + .5) * dx;
  for (const [off, k] of [[4, '#000'], [0, col]])
    for (let x = X(0); x <= X(n - 1); x += 2) {
      const f = (x - X(0)) / dx, i = Math.min(n - 2, f | 0);
      if (!ok(vals[i]) || !ok(vals[i + 1])) continue;
      const slope = Math.abs(y(vals[i]) - y(vals[i + 1])) / dx * 2;
      R(x & ~1, (y(vals[i] + (vals[i + 1] - vals[i]) * (f - i)) - 2 + off) & ~1, 4, 4 + (slope & ~1), k);
    }
}
function legend(items, x, y) { for (const [name, col] of items) { R(x, y + 4, 14, 6, '#000'); R(x, y + 2, 14, 6, col); T(name, x + 22, y - 2, S, COL.white); x += 22 + textW(name, S) + 24; } }

function nowPlaying() {                              // little caption when a tune starts
  const age = (performance.now() - audio.since) / 1000;
  if (!audio.on || age < 0 || age > 6) return;
  const s = audio.track.name, w = Math.max(textW(s, M), textW('NOW PLAYING', S)) + 28, x = 16 - Math.round(Math.max(0, 1 - age * 4, (age - 5.75) * 4) * (w + 20) / 2) * 2, y = BOT - 66;
  R(x, y, w, 54, '#a8a8b8'); R(x + 2, y + 2, w - 2, 52, '#000'); R(x + 2, y + 2, 6, 52, '#d87818');
  T('NOW PLAYING', x + 16, y + 8, S, COL.orange); T(s, x + 16, y + 27, M, COL.white);
}

let fcKey, fcPages = [];
function forecastPages() {
  const room = liveAlerts().length ? 306 : 368, key = wx.at + place() + room;
  if (key !== fcKey) {
    fcKey = key; fcPages = [];
    let pg = null, y = 1e9;               // pack periods together, as many as fit on a page
    for (const p of (wx.text || []).slice(0, 6)) {
      const ls = wrap(p.text, 31), need = 38 + ls.length * 32;
      if (y + need > room) { fcPages.push(pg = []); y = 0; }
      const head = s => { pg.push({ txt: s, y, head: true }); y += 38; };
      head(p.name.toUpperCase());
      for (const l of ls) {
        if (y + 32 > room) { fcPages.push(pg = []); y = 0; head(p.name.toUpperCase() + ' (CONT)'); }
        pg.push({ txt: l, y }); y += 32;
      }
      y += 14;
    }
  }
  return fcPages;
}

/* ---------- alert bulletin (scrolls through the full text of every alert) ---------- */
const AL = { y0: 100, y1: 408, scroll: 0, hold: 0, last: 0, key: '', lines: [], h: 0 };
function alertLines() {
  const list = liveAlerts(), key = list.map(a => a.id + (a.special || '')).join() + units + place();
  if (key === AL.key) return list;
  AL.key = key; AL.scroll = 0; AL.lines = [];
  let y = 0;
  const add = (txt, col, sz, h, a, extra) => { AL.lines.push({ txt, col, sz, y, h, a, ...extra }); y += h; };
  list.forEach((a, i) => {
    const hi = colorOf(a).hi;
    add('', '', M, 40, i, { bar: true });
    const when = ms => fmt(ms, { weekday: 'short', hour: 'numeric', minute: '2-digit' }).toUpperCase();
    add(`IN EFFECT ${a.start > Date.now() ? when(a.start) + ' - ' : 'UNTIL '}${when(a.end)}`, COL.white, S, 22, i);
    wrap('ISSUED BY ' + a.sender.toUpperCase(), 46).forEach(l => add(l, COL.dim, S, 22, i));
    y += 8;
    if (a.head) { wrap(a.head.toUpperCase(), 46).forEach(l => add(l, hi, M, 28, i)); y += 8; }
    wrap('AREAS: ' + a.area, 46).forEach(l => add(l, COL.cyan, M, 26, i)); y += 10;
    a.paras.forEach(p => { p.split('\n').forEach(q => wrap(q, 46).forEach(l => add(l, COL.white, M, 26, i))); y += 10; });
    if (a.instr.length) {
      add('PRECAUTIONARY ACTIONS', COL.yellow, M, 28, i);
      a.instr.forEach(p => { p.split('\n').forEach(q => wrap(q, 46).forEach(l => add(l, COL.yellow, M, 26, i))); y += 10; });
    }
    y += 24;
  });
  AL.h = y;
  return list;
}
const alMax = () => Math.max(0, AL.h - (AL.y1 - AL.y0));
function alScroll(d, hold = 12) { AL.scroll = Math.max(0, Math.min(alMax(), AL.scroll + d)); AL.hold = performance.now() + hold * 1000; }
function alJump(d) {                                // move to previous / next alert
  const bars = AL.lines.filter(l => l.bar).map(l => l.y), i = bars.filter(y => y <= AL.scroll + 2).length - 1;
  AL.scroll = Math.min(alMax(), bars[Math.max(0, Math.min(bars.length - 1, i + d))] || 0); AL.hold = performance.now() + 4000;
}

/* ---------- radar ---------- */
function drawRadar(kind, t) {
  const v = radarView(kind), x0 = 16, y0 = 78, vis = 150 + E / 2 | 0, off = (MH - vis) >> 1, VH = vis * 2;   // vis = map rows on show
  R(x0 - 4, y0 - 4, MW * 2 + 8, VH + 8, '#a8a8b8'); R(x0 - 2, y0 - 2, MW * 2 + 6, VH + 6, '#404050');
  R(x0, y0, MW * 2, VH, '#102860');
  if (v.state === 'none') return T('NO RADAR COVERAGE FOR THIS AREA', 320, 216, M, COL.yellow, .5);
  const big = k => c.drawImage(k, 0, off, MW, vis, x0, y0, MW * 2, VH);
  if (v.base) big(v.base.land);
  const n = v.frames.length, i = n ? Math.min(n - 1, Math.floor(t * 2.5) % (n + 4)) : 0, fr = v.frames[i];
  if (fr) big(fr.img);
  if (v.base) big(v.base.lines);
  const wide = kind === 'national', warn = wide ? null : warningLayer(v);   // no warnings on the national map: too many to read
  if (warn) big(warn.img);
  const key = wide ? [] : WARN.state === 'error' ? [{ name: 'WARNINGS OFFLINE', col: COL.red }] : warn.kinds;
  c.save(); c.beginPath(); c.rect(x0, y0, MW * 2, VH); c.clip();
  if (!wide) for (const a of liveAlerts()) if (a.tier && a.geom?.type === 'Polygon') {   // this place's advisories and such; warnings are drawn above
    const p = a.geom.coordinates[0].map(([lo, la]) => { const [u, w] = toMap(v.box, la, lo); return [u, w - off]; });
    for (let j = 1; j < p.length; j++) { const [ax, ay] = p[j - 1], [bx, by] = p[j], s = Math.min(600, Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay)))); for (let q = 0; q <= s; q++) R(x0 + 2 * Math.round(ax + (bx - ax) * q / s), y0 + 2 * Math.round(ay + (by - ay) * q / s), 2, 2, TIERCOL[a.tier].hi); }
  }
  if (v.lvis !== vis + ':' + key.length) {
    v.lvis = vis + ':' + key.length;
    const boxes = [[0, 0, 204, 26], ...(key.length ? [[0, VH - key.length * 18 - 8, 262, VH]] : [])], at = (la, lo) => { const [u, w] = toMap(v.box, la, lo); return [u, w - off]; }, [hx, hy] = at(loc.lat, loc.lon);
    v.labels = [];
    for (const q of [{ name: loc.name, lat: loc.lat, lon: loc.lon, home: 1 }, ...CITIES]) {
      const [u, w] = at(q.lat, q.lon), nm = clean(q.name), tw = textW(nm, S), x = u * 2, y = w * 2;
      if (x < 8 || y < 10 || x > MW * 2 - 8 || y > VH - 10 || (!q.home && Math.hypot(u - hx, w - hy) < 7)) continue;
      const lx = x + 8 + tw > MW * 2 - 4 ? x - 10 - tw : x + 8, bx = [Math.min(x - 4, lx) - 6, y - 10, Math.max(x + 4, lx + tw) + 6, y + 10];
      if (!q.home && (lx < 2 || boxes.some(o => bx[0] < o[2] && bx[2] > o[0] && bx[1] < o[3] && bx[3] > o[1]))) continue;
      boxes.push(bx); v.labels.push({ nm, x, y, lx, home: q.home });
      if (v.labels.length > (kind === 'national' ? 22 : 18)) break;
    }
  }
  for (const l of v.labels) {
    const x = x0 + Math.round(l.x / 2) * 2, y = y0 + Math.round(l.y / 2) * 2;
    if (l.home) { const on = t % 1 < .6; R(x - 6, y - 2, 14, 6, '#000'); R(x - 2, y - 6, 6, 14, '#000'); R(x - 4, y, 10, 2, on ? '#ff3030' : '#fff'); R(x, y - 4, 2, 10, on ? '#ff3030' : '#fff'); }
    else { R(x - 2, y - 2, 6, 6, '#000'); R(x - 2, y - 2, 4, 4, '#fff'); }
    T(l.nm, x0 + l.lx, y - 7, S, l.home ? COL.yellow : COL.white);
  }
  c.restore();
  if (key.length) {                                  // what the outlines mean
    const h = key.length * 18 + 6, w = Math.max(...key.map(k => textW(k.name, S))) + 32, y = y0 + VH - h; R(x0, y, w, h, '#000');
    key.forEach((k, i) => { R(x0 + 6, y + 6 + i * 18, 12, 10, k.col); R(x0 + 8, y + 8 + i * 18, 8, 6, '#000'); T(k.name, x0 + 24, y + 4 + i * 18, S, COL.white); });
  }
  if (fr) { const tw = textW(fTime(fr.t), S); R(x0, y0, tw + (i === n - 1 ? 16 + 16 + textW('LATEST', S) : 16), 24, '#000'); R(x0, y0 + 24, n * 8 + 6, 8, '#000'); T(fTime(fr.t), x0 + 8, y0 + 5, S, COL.yellow); if (i === n - 1) T('LATEST', x0 + 8 + tw + 16, y0 + 5, S, COL.green); for (let j = 0; j < n; j++) R(x0 + 4 + j * 8, y0 + 26, 6, 4, j <= i ? COL.yellow : '#404050'); }
  if (v.state === 'loading') { R(x0 + 164, y0 + 130, 280, 40, '#000'); T('ACQUIRING RADAR' + '.'.repeat(t * 3 % 4 | 0), x0 + 184, y0 + 140, M, COL.yellow); }
  if (v.state === 'error') { R(x0 + 134, y0 + 130, 340, 40, '#000'); T('RADAR FEED UNAVAILABLE', x0 + 304, y0 + 140, M, COL.yellow, .5); }
  if (fr && !fr.n.some(q => q)) { const nx = key.length ? MW * 2 - 284 : 164; R(x0 + nx, y0 + VH - 30, 280, 24, '#000'); T('NO PRECIPITATION FOUND', x0 + nx + 140, y0 + VH - 25, S, COL.white, .5); }
  const ly = y0 + VH + 6;
  R(12, ly, 616, 28, '#a8a8b8'); R(14, ly + 2, 614, 26, '#000');
  let x = 24;
  for (const [nm, k, idx] of [['RAIN', 1, [0, 1, 2, 3, 4, 5, 6, 7]], ['SNOW', 2, [0, 1, 2, 3, 4, 5]], ['ICE', 3, [0, 1, 2, 3, 4, 5]]]) {
    T(nm, x, ly + 8, S, k === 3 && v.state === 'ok' && !v.ice ? '#808080' : COL.white); x += textW(nm, S) + 8;
    if (k === 3 && v.state === 'ok' && !v.ice) { T('N/A', x, ly + 8, S, '#808080'); x += 108 + 24; continue; }
    for (const j of idx) { R(x, ly + 7, 18, 14, RAMP[k][j]); x += 18; }
    x += 24;
  }
}

/* ---------- the channels ---------- */
const SCREENS = [
  { id: 'now', label: 'NOW', dur: () => 12, draw(t) {
    chrome('CURRENT', 'CONDITIONS');
    const q = wx.cur; if (!q) return noData();
    panel(20, 84, 270, 322 + E); panel(306, 84, 314, 322 + E);
    T(fit(place(), 21), 155, 96, S, COL.yellow, .5);
    const s = deg(q.temp); T(s, 145, 124, XL, COL.white, .5); T('°', 145 + textW(s, XL) / 2 + 8, 122, { sx: 4, sy: 4 }, COL.white);
    wrap(q.cond || '', 14).slice(0, 2).forEach((l, i) => T(l, 155, 204 + E / 6 + i * 26, L, COL.white, .5));
    icon(kindOf(q.cond), q.night, E > 40 ? 75 : 91, 262 + E / 6, E > 40 ? 5 : 4, t);
    T(fit(stn(q.station), 21), 155, 378 + E, S, COL.dim, .5);
    const f = feelsLike(q.temp, q.rh, q.wind), rows = [[f ? f.label : 'FEELS LIKE', deg(f ? f.v : q.temp) + '°'], ['HUMIDITY', ok(q.rh) ? Math.round(q.rh) + '%' : '--'], ['DEWPOINT', deg(q.dew) + '°'], ['WIND', fWind(q.windDir, q.wind) + (q.wind >= .5 ? ' ' + spdU() : '')], ['GUSTS', ok(q.gust) ? spd(q.gust) + ' ' + spdU() : 'NONE'], ['PRESSURE', fPress(q.press)], ['VISIBILITY', fDist(q.vis)], ['CEILING', fCeil(q.ceil)]];
    rows.forEach(([a, b], i) => { const g = 36 + E / 8, y = Math.round(98 + E / 16 + i * g); T(a, 320, y, M, COL.yellow); T(b, 608, y, M, COL.white, 1); if (i) R(318, y - 8 - E / 16, 290, 2, RULE); });
    T(`OBSERVED AT ${fTime(q.time)}`, 463, 384 + E, S, COL.dim, .5);
  } },
  { id: 'alerts', label: 'ALERTS', auto: () => liveAlerts().length, done: () => AL.scroll >= alMax() && performance.now() - AL.last > 6000, dur: () => 10,
    enter() { alertLines(); AL.scroll = 0; AL.hold = performance.now() + 5000; AL.last = performance.now(); },
    draw(t, dt) {
      const list = alertLines(); chrome('WEATHER', 'ALERTS', list.length ? BGALERT : BG);
      if (!list.length) {
        panel(60, 130 + E / 2, 520, 220);
        const st = alertState();
        const m = st === 'ok' ? ['NO ACTIVE ALERTS', `NOTHING IN EFFECT FOR ${place()}. ${alerts.backup ? 'BACKUP FEED AS OF' : 'CHECKED AT'} ${fTime(alerts.at)}`] : st === 'error' ? ['ALERT FEED IS DOWN', 'UNABLE TO CHECK FOR ALERTS. STILL TRYING. SEE WEATHER.GOV'] : ['CHECKING...', ''];
        T(m[0], 320, 160 + E / 2, LT, st === 'ok' ? COL.green : COL.yellow, .5);
        wrap(m[1], 36).forEach((l, i) => T(l, 320, 230 + E / 2 + i * 30, M, COL.white, .5));
        return;
      }
      const max = alMax(), vh = AL.y1 - AL.y0, now = performance.now();
      if (!paused && now > AL.hold && AL.scroll < max) { AL.scroll = Math.min(max, AL.scroll + dt * 20); AL.last = now; }
      if (now < AL.hold) AL.last = now;
      panel(16, 76, 584, 334, NIGHT);
      c.save(); c.beginPath(); c.rect(18, 78, 580, 330); c.clip();
      const top = 78 - Math.round(AL.scroll / 2) * 2; let cur = 0;
      const bar = (n, y) => { const a = list[n], k = colorOf(a); R(18, y, 580, 32, k.bg); R(18, y, 580, 2, k.hi); R(18, y + 30, 580, 2, k.dk); T(fit(titleOf(a).toUpperCase(), 40), 28, y + 6, M, COL.white); T(`${n + 1}/${list.length}`, 590, y + 6, M, COL.white, 1); };
      let push = 78;                       // the current alert's title sticks to the top until the next one arrives
      for (const l of AL.lines) {
        const y = top + l.y;
        if (l.bar && y <= 78) cur = l.a; else if (l.bar && y < 110) push = y - 32;
        if (y < 50 || y > 410) continue;
        if (l.bar) bar(l.a, y); else T(l.txt, 28, y, l.sz, l.col);
      }
      bar(cur, push);
      c.restore();
      // scrollbar
      R(606, 76, 18, 334, '#000'); R(608, 78, 14, 330, '#686870');
      const th = Math.max(24, 330 * Math.min(1, vh / AL.h)), ty = 78 + (330 - th) * (max ? AL.scroll / max : 0);
      R(608, ty, 14, th, colorOf(list[cur]).hi); R(608, ty, 14, 2, '#fff'); R(608, ty + th - 2, 14, 2, '#000');
    } },
  { id: 'nearby', label: 'NEARBY', auto: () => wx.nearby.length > 1, dur: () => 12, draw(t) {
    chrome('LATEST', 'OBSERVATIONS');
    if (wx.nearby.length < 2) return noData('NO NEARBY STATIONS REPORTING');
    panel(16, 80, 608, 328 + E);
    T('STATION', 30, 88, S, COL.yellow); T(`TEMP`, 324, 88, S, COL.yellow, .5); T('WEATHER', 372, 88, S, COL.yellow); T('WIND ' + spdU(), 612, 88, S, COL.yellow, 1);
    wx.nearby.forEach((o, i) => {
      const g = 37 + E / 8, y = Math.round(108 + i * g) + E / 16; R(20, y - 2, 600, 2, RULE);
      T(fit(stn(o.station), 21), 30, y + 7, M); T(deg(o.temp) + '°', 324, y + 7, M, COL.yellow, .5);
      T(fit(o.cond || '--', 13), 372, y + 7, M, COL.cyan); T(fWind(o.windDir, o.wind), 612, y + 7, M, COL.white, 1);
    });
  } },
  { id: 'temps', label: 'TEMPS', dur: () => 12, draw(t) {
    chrome('24-HOUR', 'TEMPERATURE');
    const hs = hours(24); if (hs.length < 4) return noData();
    panel(12, 80, 616, 328 + E, NIGHT);
    legend([[`TEMPERATURE °${units}`, COL.yellow], ['DEW POINT', COL.green]], 66, 92);
    const all = hs.flatMap(h => [h.temp, h.dew]).filter(ok).map(conv), step = Math.max(...all) - Math.min(...all) > 40 ? 20 : 10;
    const lo = Math.floor((Math.min(...all) - 1) / step) * step, hi = Math.ceil((Math.max(...all) + 1) / step) * step, y0 = 184, y1 = 372 + E, yy = v => y1 - (v - lo) / (hi - lo) * (y1 - y0);
    for (let g = lo; g <= hi; g += step) { for (let x = CH.x0; x < CH.x1; x += 8) R(x, yy(g), 4, 2, '#505878'); T(String(g), 56, yy(g) - 7, S, COL.white, 1); }
    const dx = (CH.x1 - CH.x0) / hs.length;
    for (let i = 2; i < hs.length; i += 4) icon(kindOf(hs[i].cond), hs[i].night, CH.x0 + (i + .5) * dx - 32, 112, 2, t);
    plotLine(hs.map(h => ok(h.dew) ? conv(h.dew) : null), yy, COL.green);
    const tv = hs.map(h => conv(h.temp)); plotLine(tv, yy, COL.yellow);
    const im = tv.indexOf(Math.max(...tv)), il = tv.indexOf(Math.min(...tv)), X = i => Math.max(CH.x0 + 14, Math.min(CH.x1 - 14, CH.x0 + (i + .5) * dx));
    T(Math.round(tv[im]) + '°', X(im), yy(tv[im]) - 22, S, COL.orange, .5); if (tv[im] - tv[il] > 2) T(Math.round(tv[il]) + '°', X(il), yy(tv[il]) - 22, S, COL.cyan, .5);
    hourAxis(hs, y1 + 2);
  } },
  { id: 'precip', label: 'PRECIP', dur: () => 12, draw(t) {
    chrome('PRECIPITATION', '& WIND');
    const hs = hours(24); if (hs.length < 4) return noData();
    panel(12, 80, 616, 328 + E, NIGHT);
    const dx = (CH.x1 - CH.x0) / hs.length, grow = Math.min(1, t / .8);
    const kc = { snow: '#90d8ff', mix: '#ff80d0', ice: '#ff80d0' };
    T('CHANCE OF PRECIP %', 66, 90, S, COL.yellow); legend([['RAIN', '#38d838'], ['SNOW', '#90d8ff'], ['ICE/MIX', '#ff80d0']], 324, 91);
    const p0 = 114, p1 = 226 + E / 2;
    for (const g of [0, 50, 100]) { const y = p1 - g / 100 * (p1 - p0); for (let x = CH.x0; x < CH.x1; x += 8) R(x, y, 4, 2, '#505878'); T(String(g), 56, y - 7, S, COL.white, 1); }
    hs.forEach((h, i) => { const v = Math.round((h.pop || 0) / 100 * (p1 - p0) * grow / 2) * 2, x = Math.round((CH.x0 + i * dx) / 2) * 2 + 2, k = kc[kindOf(h.cond)] || '#38d838'; if (v) { R(x + 2, p1 - v + 2, 18, v - 2, '#000'); R(x, p1 - v, 18, v, k); R(x, p1 - v, 18, 2, '#fff'); } });
    const pk = hs.reduce((a, b) => (b.pop || 0) > (a.pop || 0) ? b : a); if (pk.pop > 0 && pk.pop < 92) T(pk.pop + '%', CH.x0 + (hs.indexOf(pk) + .5) * dx, p1 - pk.pop / 100 * (p1 - p0) - 17, S, COL.white, .5);
    const ws = hs.map(h => spd(h.wind) || 0), mw = Math.max(20, Math.ceil(Math.max(...ws) / 10) * 10), w0 = 266 + E / 2, w1 = 372 + E, wy = v => w1 - v / mw * (w1 - w0);
    T('WIND SPEED ' + spdU(), 66, 242 + E / 2, S, COL.yellow);
    for (const g of [0, mw / 2, mw]) { for (let x = CH.x0; x < CH.x1; x += 8) R(x, wy(g), 4, 2, '#505878'); T(String(g), 56, wy(g) - 7, S, COL.white, 1); }
    plotLine(ws, wy, COL.cyan); hourAxis(hs, w1 + 2);
  } },
  { id: 'forecast', label: 'FORECAST', dur: () => Math.max(1, forecastPages().length) * 10, draw(t) {
    chrome('LOCAL', 'FORECAST');
    const ps = forecastPages(); if (!ps.length) return noData();
    const i = Math.floor(t / 10) % ps.length, p = ps[i];
    panel(20, 84, 600, 322 + E);
    if (ps.length > 1) T(`${i + 1}/${ps.length}`, 604, 104, S, COL.dim, 1);
    const shown = Math.floor((t % 10) * 90); let n = 0;
    for (const l of p) { const k = Math.max(0, shown - n); n += l.txt.length; T(l.txt.slice(0, k), 40, 96 + l.y, LT, l.head ? COL.yellow : COL.white); }
  } },
  { id: 'extended', label: 'EXTENDED', dur: () => wx.days.length > 4 ? 18 : 10, draw(t) {
    chrome('EXTENDED', 'FORECAST');
    if (!wx.days.length) return noData();
    const pg = Math.floor(t / 9) % Math.ceil(wx.days.length / 4), ds = wx.days.slice(pg * 4, pg * 4 + 4), w = 145;
    ds.forEach((d, i) => {
      const x = 16 + i * 154, m = x + w / 2; panel(x, 84, w, 322 + E);
      T(fmt(d.t, { weekday: 'short' }).toUpperCase(), m, 94, LT, COL.yellow, .5); T(fmt(d.t, { month: 'short', day: 'numeric' }).toUpperCase(), m, 128, S, COL.dim, .5);
      icon(kindOf(d.cond), false, m - 48, 148 + E / 6, 3, t);
      const ls = wrap(d.cond || '', 11); ls.slice(0, 3).forEach((l, j) => T(j === 2 && ls.length > 3 ? fit(l + '....', 11) : l, m, 242 + E / 3 + j * 20, S, COL.white, .5));
      T(d.pop ? d.pop + '%' : ' ', m, 306 + E / 2, S, COL.cyan, .5);
      R(x + 10, 326 + E * .7, w - 20, 2, RULE);
      T('LO', x + 36, 334 + E * .8, S, COL.cyan, .5); T('HI', x + w - 36, 334 + E * .8, S, COL.orange, .5);
      T(deg(d.lo), x + 36, 354 + E, LT, COL.white, .5); T(deg(d.hi), x + w - 36, 354 + E, LT, COL.yellow, .5);
    });
  } },
  { id: 'regional', label: 'RADAR', auto: () => radarRegion(loc), dur: () => 16, draw(t) { chrome('REGIONAL', 'PRECIP RADAR'); drawRadar('regional', t); } },
  { id: 'local', label: 'LOCAL', auto: () => radarRegion(loc), dur: () => 14, draw(t) { chrome('LOCAL', 'PRECIP RADAR'); drawRadar('local', t); } },
  { id: 'national', label: 'NATION', auto: () => radarRegion(loc) === 'conus', dur: () => 14, draw(t) { chrome('NATIONAL', 'PRECIP RADAR'); drawRadar('national', t); } },
  { id: 'almanac', label: 'ALMANAC', dur: () => 10, draw(t) {
    chrome('ALMANAC');
    const e = E / 2; panel(20, 84, 600, 148 + e); panel(20, 246 + e, 600, 160 + e);
    const k = dayKey(Date.now()), i = Math.max(0, wx.sun.findIndex(d => dayKey(d.t) === k)), ds = wx.sun.slice(i, i + 2);
    T('SUNRISE', 40, 142 + e / 2, M, COL.yellow); T('SUNSET', 40, 182 + e, M, COL.yellow);
    if (!ds.length) T('UNAVAILABLE', 300, 142, M);
    ds.forEach((d, j) => { const x = 290 + j * 200; T(fmt(d.t, { weekday: 'long' }).toUpperCase(), x, 100, M, COL.yellow, .5); T(fTime(d.rise), x, 142 + e / 2, M, COL.white, .5); T(fTime(d.set), x, 182 + e, M, COL.white, .5); });
    T('MOON PHASES', 320, 256 + e, M, COL.yellow, .5);
    this.moons ??= moonPhases(Date.now());
    if (this.moons[0].t < Date.now()) this.moons = moonPhases(Date.now());
    const south = loc.lat < 0;
    this.moons.forEach((m, j) => {
      const x = 95 + j * 150, y = Math.round((320 + e * 1.4) / 2) * 2, r = 13;
      for (let a = -r; a < r; a++) for (let b = -r; b < r; b++) if ((a + .5) ** 2 + (b + .5) ** 2 < r * r) {
        const lit = m.q === 2 || (m.q === 1 && (a >= 0) !== south) || (m.q === 3 && (a < 0) !== south), crater = (a * 7 + b * 13 & 15) < 3 || (a + 4) ** 2 + (b + 3) ** 2 < 12;
        R(x + a * 2, y + b * 2, 2, 2, lit ? crater ? '#b8b48c' : '#f4f0c8' : '#10143c');
      }
      T(['NEW', 'FIRST', 'FULL', 'LAST'][m.q], x, 354 + e * 1.8, S, COL.white, .5); T(fmt(m.t, { month: 'short', day: 'numeric' }).toUpperCase(), x, 378 + e * 1.8, S, COL.cyan, .5);
    });
  } }
];

/* ---------- alert bar: only on air while something is in effect ---------- */
const crawl = { i: 0, x: W, id: '' };
const crawlText = a => clean([titleOf(a), a.head, a.paras.join(' '), a.instr.join(' ')].filter(Boolean).join(' ... ')).replace(/\s+/g, ' ').toUpperCase();
function bottomBar(dt, t) {
  const list = liveAlerts();
  if (BOT < H && !list.length) return R(0, BOT, W, H - BOT, '#000');     // sliding away after the last alert ends
  if (list.length) {
    let k = list.findIndex(a => a.id === crawl.id);
    if (k < 0) { k = Math.min(crawl.i, list.length - 1); crawl.id = list[k].id; crawl.x = W; }
    crawl.i = k;
    const a = list[k], q = colorOf(a), s = crawlText(a), w = textW(s, LT);
    R(0, BOT, W, H - BOT, q.bg); R(0, BOT, W, 2, q.hi);
    R(0, BOT + 2, W, 18, '#000');
    const flash = a.tier === 0 && t % 1 < .5;
    T(fit(titleOf(a).toUpperCase().replace('EDS SEVERE THUNDERSTORM', 'EDS T-STORM'), 28), 12, BOT + 4, S, flash ? '#fff' : q.hi);
    T(`UNTIL ${fmt(a.end, { weekday: 'short', hour: 'numeric', minute: '2-digit' }).toUpperCase()}`, 430, BOT + 4, S, COL.white, .5);
    T(`${k + 1} OF ${list.length}`, W - 12, BOT + 4, S, COL.white, 1);
    T(s, Math.round(crawl.x), BOT + 27, LT, COL.white);
    R(0, H - 4, W, 4, '#000'); R(0, H - 4, W * Math.max(0, Math.min(1, (W - crawl.x) / (w + W))), 4, q.hi);   // how far through this alert
    crawl.x -= dt * 170;
    if (crawl.x < -w) { crawl.x = W; crawl.id = list[(k + 1) % list.length].id; }
  }
}

function standby(t, err) {
  const bars = ['#c0c0c0', '#c0c000', '#00c0c0', '#00c000', '#c000c0', '#c00000', '#0000c0'];
  bars.forEach((b, i) => { R(i * W / 7, 0, W / 7 + 1, 330, b); R(i * W / 7, 330, W / 7 + 1, 34, i % 2 ? '#101010' : bars[6 - i]); });
  R(0, 364, W, 116, '#101010');
  R(90, 130, 460, 120, '#000'); R(94, 134, 452, 112, '#201850');
  T(err ? 'WE HAVE LOST THE SIGNAL' : 'PLEASE STAND BY', 320, 152, err ? L : LT, COL.yellow, .5);
  T(err ? 'WEATHER SERVICES UNREACHABLE. RETRYING...' : 'TUNING IN ' + fit(place(), 24) + '.'.repeat(t * 3 % 4 | 0), 320, 208, S, COL.white, .5);
  T('GTP WXCAST', 320, 402, { sx: 4, sy: 4 }, '#f4f4f4', .5);
}
