// Precipitation-type radar. NOAA MRMS supplies two co-registered mosaics: surface precipitation type
// and reflectivity. We combine them per pixel into retro colour ramps.
// Its hail class is drawn as rain (hail cores sit inside heavy rain). MRMS has no ice class, so rain falling where the 2 m temperature is at or below freezing is drawn as ICE.
const MW = 304, MH = 182;               // map size in fat pixels (drawn 2x); cropped to the middle rows when the alert bar is up
const RAMP = {                          // light -> heavy
  1: ['#58e048', '#28c020', '#109010', '#086008', '#f8f000', '#f8a800', '#f04800', '#b80000'],
  2: ['#3868c8', '#5890e8', '#80b8f8', '#a8d8f8', '#d0f0f8', '#f8f8f8', '#f8f8f8', '#f8f8f8'],
  3: ['#f8b8d8', '#f888c0', '#f058a8', '#d83090', '#b81078', '#900060', '#700048', '#700048']
};
const rampRGB = Object.fromEntries(Object.entries(RAMP).map(([k, v]) => [k, v.map(hex)]));
// reflectivity colour -> dBZ. The service's legend runs linearly, one sample every 1.6 dBZ from 5 dBZ up.
const DBZ = ('6e7eab6074a7566ca44b64a14563a24d7cb15695c15eaece5abbc056c8b152d5a33ed67828d64a12d61d0dc2130ca9110b90100b7f0e0a710c09640a35760884a005d3ca02' +
  'fcdc07f5cd15efbd24ecb32af3b21bfab20cfa0101dc0607be0b0ca21011a70b0bac0606b10000f7d5feeea9fde57cfcea74fdf375fefc75ff9a00f37f00e56500d8').match(/.{6}/g).map((h, i) => [...hex('#' + h), 3 + i * 1.6]);
const dbzCache = new Map();
function dbzOf(r, g, b) {
  const k = r << 16 | g << 8 | b;
  let l = dbzCache.get(k);
  if (l === undefined) {
    let best = 1e9;
    for (const d of DBZ) { const e = (d[0] - r) ** 2 + (d[1] - g) ** 2 + (d[2] - b) ** 2; if (e < best) { best = e; l = d[3]; } }
    dbzCache.set(k, l);
  }
  return l;
}
const STEPS = { 1: [18, 25, 31, 37, 42, 47, 52], 2: [10, 15, 20, 25, 30, 99, 99], 3: [14, 20, 26, 32, 38, 44, 99] };
const band = (ty, z) => { let i = 0; for (const s of STEPS[ty]) if (z >= s) i++; return i; };

const RE = 6378137, mx = lon => lon * Math.PI / 180 * RE, my = lat => Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)) * RE;
const invX = x => x / RE * 180 / Math.PI, invY = y => (2 * Math.atan(Math.exp(y / RE)) - Math.PI / 2) * 180 / Math.PI;
const radarRegion = l => l.lat > 50 && l.lon < -129 ? 'alaska' : l.lat < 24 && l.lon < -150 && l.lon > -165 ? 'hawaii' : l.lat < 21 && l.lon > -70 && l.lon < -60 ? 'carib' : l.lat < 20 && l.lon > 140 ? 'guam' : l.lat > 20 && l.lat < 55 && l.lon > -130 && l.lon < -60 ? 'conus' : null;
function viewBox(kind) {
  const w = kind === 'national' ? 6.75e6 : (kind === 'local' ? 3.2e5 : 1.15e6) / Math.cos(loc.lat * Math.PI / 180), h = w * MH / MW;
  const cx = kind === 'national' ? mx(-95.8) : mx(loc.lon), cy = kind === 'national' ? my(38.4) : my(loc.lat);
  return { x0: cx - w / 2, x1: cx + w / 2, y0: cy - h / 2, y1: cy + h / 2, w, h };
}
const toMap = (b, lat, lon) => [(mx(lon) - b.x0) / b.w * MW, (b.y1 - my(lat)) / b.h * MH];

/* ---------- basemap from US Census boundaries (us-atlas topojson) ---------- */
let atlasP;
const loadAtlas = () => atlasP ??= getJSON('https://cdn.jsdelivr.net/npm/us-atlas@3/counties-10m.json').then(t => {
  const { scale: [sx, sy], translate: [tx, ty] } = t.transform;
  const arcs = t.arcs.map(a => { let x = 0, y = 0; return a.map(([dx, dy]) => [mx((x += dx) * sx + tx), my((y += dy) * sy + ty)]); });
  const used = o => { const s = new Set(); (function walk(a) { Array.isArray(a) ? a.forEach(walk) : s.add(a < 0 ? ~a : a); })(o.geometries.map(g => g.arcs)); return [...s]; };
  const county = new Map();              // FIPS code -> [x0, y0, x1, y1], to tell which warnings are near the map
  for (const g of t.objects.counties.geometries) { const b = [1e9, 1e9, -1e9, -1e9]; for (const i of (g.arcs || []).flat(9)) for (const [x, y] of arcs[i < 0 ? ~i : i]) { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); } county.set(String(g.id).padStart(5, '0'), b); }
  const rings = [];
  for (const g of t.objects.nation.geometries) for (const p of g.type === 'Polygon' ? [g.arcs] : g.arcs) for (const r of p)
    rings.push(r.flatMap(i => i < 0 ? [...arcs[~i]].reverse() : arcs[i]));
  return { arcs, county, counties: used(t.objects.counties), states: used(t.objects.states), rings };
}).catch(e => { atlasP = null; throw e; });
function layer(b, col, draw) {         // draw with canvas paths, then threshold to hard pixels
  const k = mk(MW, MH), g = k.getContext('2d', { willReadFrequently: true });
  g.fillStyle = g.strokeStyle = '#fff'; g.beginPath(); draw(g);
  const im = g.getImageData(0, 0, MW, MH), p = hex(col);
  for (let i = 0; i < im.data.length; i += 4) { const on = im.data[i + 3] > 95; im.data[i] = p[0]; im.data[i + 1] = p[1]; im.data[i + 2] = p[2]; im.data[i + 3] = on ? 255 : 0; }
  g.putImageData(im, 0, 0);
  return k;
}
function pathOf(g, b, pts) { let vis = false; const q = pts.map(([x, y]) => { const u = (x - b.x0) / b.w * MW, v = (b.y1 - y) / b.h * MH; if (u > -40 && u < MW + 40 && v > -40 && v < MH + 40) vis = true; return [u, v]; }); if (vis || pts.length > 200) q.forEach(([u, v], i) => i ? g.lineTo(u, v) : g.moveTo(u, v)); }
// Terrain: NASA Blue Marble colour + USGS hill shading + NASA/OSM water mask, crushed to a 12-colour dithered palette
const LAND = [['#182810', '#243818', '#345020', '#486030', '#606c40'], ['#302818', '#4c3c20', '#6c5430', '#8c7040', '#a88c58']].map(r => r.map(hex));
const SEA = ['#081848', '#102860', '#183878', '#204890'].map(hex);
const GIBS = 'https://gibs.earthdata.nasa.gov/wms/epsg3857/best/wms.cgi?service=WMS&version=1.1.1&request=GetMap&styles=&srs=EPSG:3857&format=image/png';
async function imagePixels(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error('image ' + r.status);
  const bmp = await createImageBitmap(await r.blob()), g = mk(MW, MH).getContext('2d', { willReadFrequently: true });
  g.drawImage(bmp, 0, 0, MW, MH);
  return g.getImageData(0, 0, MW, MH).data;
}
async function terrain(b) {
  const bb = [b.x0, b.y0, b.x1, b.y1].map(Math.round), size = `&width=${MW}&height=${MH}&bbox=${bb}`;
  const [col, mask, hill] = await Promise.all([
    imagePixels(`${GIBS}${size}&layers=BlueMarble_ShadedRelief_Bathymetry`), imagePixels(`${GIBS}${size}&layers=OSM_Land_Water_Map`),
    imagePixels(`https://basemap.nationalmap.gov/arcgis/rest/services/USGSShadedReliefOnly/MapServer/export?bbox=${bb}&bboxSR=3857&imageSR=3857&size=${MW},${MH}&format=png&f=image`).catch(() => null)]);
  const k = mk(MW, MH), g = k.getContext('2d'), im = g.createImageData(MW, MH), water = p => mask[p * 4] > 100;
  for (let p = 0; p < MW * MH; p++) {
    const i = p * 4, x = p % MW, y = p / MW | 0, th = (BAYER[(y % 4) * 4 + x % 4] + .5) / 16;
    let c3;
    if (water(p)) {
      const coast = [1, 2].some(d => (x >= d && !water(p - d)) || (x < MW - d && !water(p + d)) || (y >= d && !water(p - d * MW)) || (y < MH - d && !water(p + d * MW)));
      const v = coast ? 3 : Math.min(2.6, .4 + col[i + 2] / 55);
      c3 = SEA[Math.min(3, Math.floor(v + th * .999))];
    } else {
      const r = col[i], gg = col[i + 1], bl = col[i + 2], lum = (r * 3 + gg * 4 + bl) / 8;
      const dry = Math.max(0, Math.min(1, (r - gg + 14) / 30)), shade = hill ? (hill[i] - 243) / 22 : 0;
      const v = Math.max(0, Math.min(3.99, (dry > .5 ? lum / 52 : lum / 34) + shade));
      c3 = LAND[dry > th ? 1 : 0][Math.floor(v + th * .999)];
    }
    im.data.set([...c3, 255], i);
  }
  g.putImageData(im, 0, 0);
  return k;
}
function borders(b, a, ids, col) {      // crisp one-pixel lines, no antialiasing
  const k = mk(MW, MH), g = k.getContext('2d'); g.fillStyle = col;
  for (const i of ids) {
    let pu, pv;
    for (const [x, y] of a.arcs[i]) {
      const u = (x - b.x0) / b.w * MW, v = (b.y1 - y) / b.h * MH;
      if (pu !== undefined && Math.max(u, pu) >= 0 && Math.min(u, pu) < MW && Math.max(v, pv) >= 0 && Math.min(v, pv) < MH) {
        const n = Math.max(1, Math.ceil(Math.max(Math.abs(u - pu), Math.abs(v - pv))));
        for (let q = 0; q <= n; q++) g.fillRect(Math.floor(pu + (u - pu) * q / n), Math.floor(pv + (v - pv) * q / n), 1, 1);
      }
      pu = u; pv = v;
    }
  }
  return k;
}
async function baseMap(b, kind) {
  const land = mk(MW, MH), g = land.getContext('2d'), lines = mk(MW, MH), h = lines.getContext('2d');
  const [ter, a] = await Promise.all([terrain(b).catch(e => { console.warn('terrain', e); return null; }), loadAtlas().catch(() => null)]);
  if (!ter && !a) throw new Error('no map');
  if (ter) g.drawImage(ter, 0, 0);
  else { g.fillStyle = '#102860'; g.fillRect(0, 0, MW, MH); g.drawImage(layer(b, '#486030', k => { a.rings.forEach(r => pathOf(k, b, r)); k.fill('evenodd'); }), 0, 0); }
  if (!a) return { land, lines };
  if (kind !== 'national') { g.globalAlpha = kind === 'local' ? .5 : .3; g.drawImage(borders(b, a, a.counties, '#000000'), 0, 0); g.globalAlpha = 1; }
  h.drawImage(borders(b, a, a.states, '#000000'), 1, 1);
  h.drawImage(borders(b, a, a.states, '#d8d8c8'), 0, 0);
  return { land, lines };
}

/* ---------- frames ---------- */
const wmsRoot = (reg, l) => `https://opengeo.ncep.noaa.gov/geoserver/${reg}/${reg}_${l}/ows?service=WMS`;
async function wmsTimes(reg, l) {
  const r = await fetch(wmsRoot(reg, l) + '&version=1.3.0&request=GetCapabilities', { signal: AbortSignal.timeout(25000) });
  if (!r.ok) throw new Error('capabilities');
  const m = (await r.text()).match(/<Dimension name="time"[^>]*>([^<]+)</);
  return m[1].trim().split(',').map(s => ({ s, t: Date.parse(s) })).filter(x => x.t);
}
const nearest = (list, t) => list.reduce((a, b) => Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a);
const wmsPixels = (reg, l, b, time) => imagePixels(`${wmsRoot(reg, l)}&version=1.1.1&request=GetMap&layers=${reg}_${l}&styles=&srs=EPSG:3857&bbox=${[b.x0, b.y0, b.x1, b.y1].map(Math.round)}&width=${MW}&height=${MH}&format=image/png&transparent=true&time=${time}`);
const GX = 10, GY = 6;
async function tempGrid(b) {            // coarse 2 m temperature grid (F), used only to separate ice from rain
  const la = [], lo = [];
  for (let j = 0; j < GY; j++) for (let i = 0; i < GX; i++) { la.push(invY(b.y1 - b.h * j / (GY - 1)).toFixed(2)); lo.push(invX(b.x0 + b.w * i / (GX - 1)).toFixed(2)); }
  const d = await getJSON(`${OM}?latitude=${la}&longitude=${lo}&current=temperature_2m&temperature_unit=fahrenheit`, 1);
  const v = d.map(x => x.current.temperature_2m);
  if (v.length !== GX * GY || !v.every(ok)) throw new Error('grid');
  return (x, y) => {
    const u = x / (MW - 1) * (GX - 1), w = y / (MH - 1) * (GY - 1), i = Math.min(GX - 2, u | 0), j = Math.min(GY - 2, w | 0), a = u - i, e = w - j, k = j * GX + i;
    return (v[k] * (1 - a) + v[k + 1] * a) * (1 - e) + (v[k + GX] * (1 - a) + v[k + GX + 1] * a) * e;
  };
}
function compose(type, ref, temp) {
  const N = MW * MH, ty = new Uint8Array(N), z = new Float32Array(N), out = new Uint8Array(N), n = [0, 0, 0, 0];
  for (let p = 0, i = 0; p < N; p++, i += 4) {
    if (type[i + 3] < 128) continue;
    const r = type[i], g = type[i + 1], b = type[i + 2];
    ty[p] = Math.abs(r - 200) < 14 && Math.abs(g - 200) < 14 && Math.abs(b - 200) < 14 ? 2 : 1;
    if (ty[p] === 1 && temp && temp(p % MW, p / MW | 0) <= 32) ty[p] = 3;
    z[p] = ref[i + 3] < 128 ? 6 : dbzOf(ref[i], ref[i + 1], ref[i + 2]);
  }
  // 3x3 pass: drop lone specks, close pinholes, settle ragged type edges, and ease intensity into clean contour bands
  const k = mk(MW, MH), ctx = k.getContext('2d'), im = ctx.createImageData(MW, MH);
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
    const p = y * MW + x, votes = [0, 0, 0, 0]; let cells = 0, sum = 0, wt = 0;
    for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) {
      const q = p + v * MW + u;
      if (x + u < 0 || x + u >= MW || y + v < 0 || y + v >= MH || !ty[q]) continue;
      const w = u || v ? 1 : 3; votes[ty[q]] += w; sum += z[q] * w; wt += w; if (u || v) cells++;
    }
    if (ty[p] ? cells < 2 : cells < 5) continue;
    const t = votes.indexOf(Math.max(...votes));
    out[p] = t; n[t]++;
    im.data.set(rampRGB[t][band(t, Math.max(sum / wt, z[p] - 5))], p * 4); im.data[p * 4 + 3] = 255;
  }
  // soft dark rim on the lower right lifts echoes off the terrain
  for (let p = MW + 1; p < N; p++) if (!out[p] && p % MW && (out[p - 1] || out[p - MW] || out[p - MW - 1])) im.data[p * 4 + 3] = 150;
  ctx.putImageData(im, 0, 0);
  return { img: k, n };
}

/* ---------- weather warnings on the regional and local maps ---------- */
// Every National Weather Service warning in view, not just the ones for the chosen place. Checked once a minute while a radar screen is on or up next.
const WARNKINDS = [                      // drawn in this order, so the most urgent ends up on top
  { name: 'OTHER WARNING', col: '#d8a070', re: /./ }, { name: 'WINTER WARNING', col: '#c880ff', re: /snow|winter|blizzard|ice storm|freez|cold/i }, { name: 'WIND WARNING', col: '#ff9020', re: /wind|dust|hurricane|typhoon|tropical|marine/i },
  { name: 'FLOOD WARNING', col: '#20b890', re: /flood|surge/i }, { name: 'FLASH FLOOD WARNING', col: '#40ffe0', re: /flash flood/i }, { name: 'T-STORM WARNING', col: '#ffe000', re: /thunderstorm/i }, { name: 'TORNADO WARNING', col: '#ff3030', re: /tornado/i }];
const WARNEVENTS = 'Tornado,Severe Thunderstorm,Flash Flood,Flood,Snow Squall,Special Marine,Extreme Wind,Dust Storm,Blowing Dust,Blizzard,Ice Storm,Winter Storm,Lake Effect Snow,High Wind,Hurricane,Typhoon,Tropical Storm,Storm Surge,Coastal Flood,Lakeshore Flood,Extreme Heat,Extreme Cold,Freeze,Red Flag,High Surf,Avalanche,Tsunami,Ashfall'
  .split(',').map(e => e + ' Warning').join();
const WARN = { list: [], at: 0, rev: 0, state: 'loading' }, zones = new Map();   // rev goes up whenever the picture needs redrawing
const kindOfWarning = ev => WARNKINDS.reduce((k, w, i) => w.re.test(ev) ? i : k, 0);
// GeoJSON -> list of rings in map metres
const ringsOf = g => !g ? [] : g.type === 'GeometryCollection' ? g.geometries.flatMap(ringsOf) : (g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []).flatMap(p => p.map(r => r.map(([lo, la]) => [mx(lo), my(la)])));
function boundsOf(rings) { const b = [1e9, 1e9, -1e9, -1e9]; for (const r of rings) for (const [x, y] of r) { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); } return b; }
const touches = (b, v) => b[0] < v.x1 && b[2] > v.x0 && b[1] < v.y1 && b[3] > v.y0;
async function loadWarnings() {
  if (WARN.busy || Date.now() - WARN.at < 6e4) return;
  WARN.busy = true;
  try {
    const j = await getJSON(`${NWS}/alerts/active?status=actual&event=${encodeURIComponent(WARNEVENTS)}`);
    WARN.list = j.features.filter(f => f.properties.messageType !== 'Cancel').map(f => {
      const p = f.properties, rings = ringsOf(f.geometry);
      return { kind: kindOfWarning(p.event), end: Date.parse(p.ends || p.expires), rings, b: boundsOf(rings), same: (p.geocode?.SAME || []).map(s => s.slice(1)), zones: p.affectedZones || [] };
    });
    WARN.state = 'ok'; WARN.rev++;
  } catch (e) { console.warn('warnings', e); WARN.state = 'error'; WARN.rev++; }
  WARN.at = Date.now(); WARN.busy = false;
  fetchZones();
}
// Wide warnings (winter storm, high wind...) only name their forecast zones. Get the outlines of the ones near the map; they never change, so once is enough.
async function fetchZones() {
  const a = await loadAtlas().catch(() => null), v = viewBox('regional'); if (!a) return;
  const want = WARN.list.filter(w => !w.rings.length && w.same.some(s => a.county.has(s) && touches(a.county.get(s), v))).flatMap(w => w.zones).filter((z, i, l) => !zones.has(z) && l.indexOf(z) === i).slice(0, 120);
  want.forEach(z => zones.set(z, []));
  const next = async () => { for (let z; z = want.shift();) try { zones.set(z, ringsOf((await getJSON(z)).geometry)); WARN.rev++; } catch { zones.delete(z); } };
  await Promise.all(Array.from({ length: 6 }, next));
}
// one picture per map: each kind's areas are merged and only the outer edge is drawn, with a black rim to stand out on the rain colours
function warningLayer(v) {
  const minute = Math.floor(Date.now() / 6e4), key = WARN.rev + ':' + minute;
  if (v.warn?.key === key) return v.warn;
  const img = mk(MW, MH), g = img.getContext('2d'), kinds = [], now = Date.now();
  WARNKINDS.forEach((kind, n) => {
    const rings = WARN.list.filter(w => w.kind === n && w.end > now).flatMap(w => w.rings.length ? touches(w.b, v.box) ? w.rings : [] : w.zones.flatMap(z => zones.get(z) || []));
    if (!rings.length) return;
    const k = mk(MW, MH), q = k.getContext('2d', { willReadFrequently: true });
    q.beginPath(); for (const r of rings) { r.forEach(([x, y], i) => { const u = (x - v.box.x0) / v.box.w * MW, w = (v.box.y1 - y) / v.box.h * MH; i ? q.lineTo(u, w) : q.moveTo(u, w); }); q.closePath(); }
    q.fill(); q.lineWidth = 1.5; q.stroke();
    const px = q.getImageData(0, 0, MW, MH), d = px.data, on = new Uint8Array(MW * MH), col = hex(kind.col); let any = false;
    for (let p = 0; p < on.length; p++) on[p] = d[p * 4 + 3] > 110;
    const at = (x, y) => x < 0 || y < 0 || x >= MW || y >= MH ? 2 : on[y * MW + x];   // 2 = off the map: no edge there
    d.fill(0);
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
      const p = y * MW + x, near = [at(x - 1, y), at(x + 1, y), at(x, y - 1), at(x, y + 1)];
      if (on[p] ? near.includes(0) : near.includes(1)) { const i = p * 4; if (on[p]) { d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; any = true; } d[i + 3] = 255; }
    }
    if (!any) return;
    q.putImageData(px, 0, 0); g.drawImage(k, 0, 0); kinds.unshift(kind);
  });
  return v.warn = { key, img, kinds };
}

const radars = {};                     // key -> { state, box, base, frames, ice, at }
function radarView(kind) {
  const reg = kind === 'national' ? 'conus' : radarRegion(loc);
  if (!reg) return { state: 'none' };
  if (kind !== 'national') loadWarnings();
  const key = kind === 'national' ? kind : `${kind}:${loc.lat},${loc.lon}`;
  let v = radars[key];
  if (!v) {
    for (const k in radars) if (k !== 'national' && !k.endsWith(`:${loc.lat},${loc.lon}`)) delete radars[k];
    v = radars[key] = { state: 'loading', kind, box: viewBox(kind), frames: [], at: 0 };
  }
  if (!v.busy && Date.now() - v.at > (v.state === 'error' ? 3e4 : 3e5)) refreshRadar(v, reg);
  return v;
}
async function refreshRadar(v, reg) {
  v.busy = true;
  try {
    const [tt, rt, , temp] = await Promise.all([wmsTimes(reg, 'pcpn_typ'), wmsTimes(reg, 'bref_qcd'),
      v.base || baseMap(v.box, v.kind).then(b => v.base = b).catch(() => { }), tempGrid(v.box).catch(() => null)]);
    const last = tt[tt.length - 1].t, old = new Map(v.frames.map(f => [f.t, f])), want = [];
    for (let i = 8; i >= 0; i--) { const x = nearest(tt, last - i * 10 * 6e4); if (!want.includes(x)) want.push(x); }
    const frames = (await Promise.all(want.map(async x => {
      if (old.has(x.t)) return old.get(x.t);
      try {
        const [a, b] = await Promise.all([wmsPixels(reg, 'pcpn_typ', v.box, x.s), wmsPixels(reg, 'bref_qcd', v.box, nearest(rt, x.t).s)]);
        return { t: x.t, ...compose(a, b, temp) };
      } catch { return null; }
    }))).filter(Boolean);
    if (!frames.length) throw new Error('no frames');
    v.frames = frames; v.ice = !!temp; v.state = 'ok';
  } catch (e) { if (!v.frames.length) v.state = 'error'; console.warn('radar', e); }
  v.at = Date.now(); v.busy = false;
}
