// Precipitation-type radar for the Weather Channel page (US and territories), worked out the same way as the retro channel (wxcast/js/radar.js):
// NOAA MRMS publishes two matching pictures, precipitation type and reflectivity (strength). They are read pixel by pixel and redrawn as rain, snow or ice.
// MRMS has no ice category, so rain falling where the air is at or below freezing (Open-Meteo) is drawn as ice. Its hail category is drawn as rain.
window.GTPRadar = (function () {
  const hex = h => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16));
  const RAIN = 1, SNOW = 2, ICE = 3;
  const RAMP = {   // light → heavy
    [RAIN]: ["#58e048", "#28c020", "#109010", "#086008", "#f8f000", "#f8a800", "#f04800", "#b80000"],
    [SNOW]: ["#3868c8", "#5890e8", "#80b8f8", "#a8d8f8", "#d0f0f8", "#f8f8f8"],
    [ICE]: ["#f8b8d8", "#f888c0", "#f058a8", "#d83090", "#b81078", "#900060", "#700048"] };
  const STEPS = { [RAIN]: [18, 25, 31, 37, 42, 47, 52], [SNOW]: [10, 15, 20, 25, 30], [ICE]: [14, 20, 26, 32, 38, 44] };   // dBZ where each next color starts
  const RGB = Object.fromEntries(Object.entries(RAMP).map(([k, v]) => [k, v.map(hex)]));
  // reflectivity color → dBZ: the service's legend, one color every 1.6 dBZ
  const DBZ = ("6e7eab6074a7566ca44b64a14563a24d7cb15695c15eaece5abbc056c8b152d5a33ed67828d64a12d61d0dc2130ca9110b90100b7f0e0a710c09640a35760884a005d3ca02" +
    "fcdc07f5cd15efbd24ecb32af3b21bfab20cfa0101dc0607be0b0ca21011a70b0bac0606b10000f7d5feeea9fde57cfcea74fdf375fefc75ff9a00f37f00e56500d8").match(/.{6}/g).map((h, i) => [...hex("#" + h), 3 + i * 1.6]);
  const seen = new Map();
  function dbzOf(r, g, b) {
    const k = r << 16 | g << 8 | b;
    if (!seen.has(k)) seen.set(k, DBZ.reduce((best, d) => { const e = (d[0] - r) ** 2 + (d[1] - g) ** 2 + (d[2] - b) ** 2; return e < best[0] ? [e, d[3]] : best; }, [1e9, 0])[1]);
    return seen.get(k);
  }

  async function get(url, ms) { const r = await fetch(url, { signal: AbortSignal.timeout(ms) }); if (!r.ok) throw new Error("HTTP " + r.status); return r; }
  const root = (reg, what) => `https://opengeo.ncep.noaa.gov/geoserver/${reg}/${reg}_${what}/ows?service=WMS`;
  // which of NOAA's regional mosaics covers a point (null = none)
  const regionOf = (lat, lon) => lat > 50 && lon < -129 ? "alaska" : lat < 24 && lon < -150 && lon > -165 ? "hawaii" : lat < 21 && lat > 10 && lon > -70 && lon < -60 ? "carib"
    : lat < 20 && lat > 8 && lon > 140 && lon < 150 ? "guam" : lat > 20 && lat < 55 && lon > -130 && lon < -60 ? "conus" : null;

  async function stamps(reg, what) {
    const m = (await (await get(root(reg, what) + "&version=1.3.0&request=GetCapabilities", 25000)).text()).match(/<Dimension name="time"[^>]*>([^<]+)</);
    return m[1].trim().split(",").map(s => ({ s, t: Date.parse(s) })).filter(x => x.t);
  }
  const nearest = (list, t) => list.reduce((a, b) => (Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a));
  // → the last `count` moments, 10 minutes apart: [{ t, type, ref }] (type and ref are what frame() asks NOAA for)
  async function times(reg, count) {
    const [types, refs] = await Promise.all([stamps(reg, "pcpn_typ"), stamps(reg, "bref_qcd")]), last = types[types.length - 1].t, out = [];
    for (let i = count - 1; i >= 0; i--) { const x = nearest(types, last - i * 6e5); if (!out.some(o => o.t === x.t)) out.push({ t: x.t, type: x.s, ref: nearest(refs, x.t).s }); }
    return out;
  }

  async function pixels(reg, what, box, time) {
    const { x0, y0, x1, y1, w, h } = box;
    const r = await get(`${root(reg, what)}&version=1.1.1&request=GetMap&layers=${reg}_${what}&styles=&srs=EPSG:3857&bbox=${[x0, y0, x1, y1].map(Math.round)}&width=${w}&height=${h}&format=image/png&transparent=true&time=${time}`, 30000);
    const k = document.createElement("canvas"), g = k.getContext("2d", { willReadFrequently: true }); k.width = w; k.height = h;
    g.drawImage(await createImageBitmap(await r.blob()), 0, 0, w, h);
    return g.getImageData(0, 0, w, h).data;
  }

  // ---------- temperature: a grid of points, only used to tell ice from rain ----------
  const RE = 6378137, lonOf = x => x / RE * 180 / Math.PI, latOf = y => (2 * Math.atan(Math.exp(y / RE)) - Math.PI / 2) * 180 / Math.PI;
  const KEEP = 15 * 6e4, points = new Map();   // "lat,lon" → { at, f }. Points sit at fixed places and are remembered, so moving the map only asks the free service for new ones.
  let grid = null;
  function temperature(box) {   // → function (lat, lon) → °F
    const x0 = lonOf(box.x0), x1 = lonOf(box.x1), y0 = latOf(box.y0), y1 = latOf(box.y1);
    let i0, i1, j0, j1, step;
    for (step of [.25, .5, 1, 1.5, 2, 3, 4, 6, 10, 20]) {   // the finest spacing that takes at most 90 points
      i0 = Math.floor(x0 / step); i1 = Math.floor(x1 / step) + 1; j0 = Math.floor(y0 / step); j1 = Math.floor(y1 / step) + 1;
      if ((i1 - i0 + 1) * (j1 - j0 + 1) <= 90) break;
    }
    const key = [step, i0, i1, j0, j1].join();
    if (grid && grid.key === key && Date.now() - grid.at < KEEP) return grid.p;   // every moment on the slider shares one grid
    const n = grid = { key, at: Date.now() }, id = (i, j) => j * step + "," + ((i * step + 540) % 360 - 180);
    n.p = (async () => {
      const need = [];
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = id(i, j), old = points.get(k); if (!old || Date.now() - old.at > KEEP) need.push(k); }
      if (need.length) {
        const at = need.map(k => k.split(",")), d = [].concat(await (await get(`https://api.open-meteo.com/v1/forecast?latitude=${at.map(a => a[0])}&longitude=${at.map(a => a[1])}&current=temperature_2m&temperature_unit=fahrenheit`, 15000)).json());
        if (d.length !== need.length || !d.every(x => Number.isFinite(x.current.temperature_2m))) throw new Error("temperatures");
        d.forEach((x, k) => points.set(need[k], { at: Date.now(), f: x.current.temperature_2m }));
      }
      const cols = i1 - i0 + 1, v = []; for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) v.push(points.get(id(i, j)).f);
      return (lat, lon) => {
        const u = lon / step - i0, s = lat / step - j0, i = Math.max(0, Math.min(cols - 2, Math.floor(u))), j = Math.max(0, Math.min(j1 - j0 - 1, Math.floor(s))), a = u - i, e = s - j, k = j * cols + i;
        return (v[k] * (1 - a) + v[k + 1] * a) * (1 - e) + (v[k + cols] * (1 - a) + v[k + cols + 1] * a) * e;
      };
    })();
    n.p.catch(() => { if (grid === n) grid = null; });
    return n.p;
  }

  function compose(type, ref, w, h, temp) {
    const N = w * h, ty = new Uint8Array(N), z = new Float32Array(N);
    for (let p = 0, i = 0; p < N; p++, i += 4) {
      if (type[i + 3] < 128) continue;
      const gray = Math.abs(type[i] - 200) < 14 && Math.abs(type[i + 1] - 200) < 14 && Math.abs(type[i + 2] - 200) < 14;   // MRMS draws snow in gray
      ty[p] = gray ? SNOW : temp && temp(p % w, p / w | 0) <= 32 ? ICE : RAIN;
      z[p] = ref[i + 3] < 128 ? 6 : dbzOf(ref[i], ref[i + 1], ref[i + 2]);
    }
    // look at each pixel's neighbors: drop lone specks, close pinholes, settle ragged edges between types, and smooth the strength
    const k = document.createElement("canvas"), ctx = k.getContext("2d"); k.width = w; k.height = h;
    const im = ctx.createImageData(w, h), out = im.data, votes = [0, 0, 0, 0], drawn = new Uint8Array(N);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const p = y * w + x; let cells = 0, sum = 0, wt = 0; votes.fill(0);
      for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) {
        const q = p + v * w + u;
        if (x + u < 0 || x + u >= w || y + v < 0 || y + v >= h || !ty[q]) continue;
        const n = u || v ? 1 : 3; votes[ty[q]] += n; sum += z[q] * n; wt += n; if (u || v) cells++;
      }
      if (ty[p] ? cells < 2 : cells < 5) continue;
      const t = votes[RAIN] >= votes[SNOW] && votes[RAIN] >= votes[ICE] ? RAIN : votes[SNOW] >= votes[ICE] ? SNOW : ICE, dbz = Math.max(sum / wt, z[p] - 5);
      let b = 0; for (const s of STEPS[t]) if (dbz >= s) b++;
      const c = RGB[t][b], o = p * 4; drawn[p] = 1; out[o] = c[0]; out[o + 1] = c[1]; out[o + 2] = c[2]; out[o + 3] = 255;
    }
    // a dark rim on the lower right lifts it off the map, like on the retro channel
    for (let p = w + 1; p < N; p++) if (!drawn[p] && p % w && (drawn[p - 1] || drawn[p - w] || drawn[p - w - 1])) out[p * 4 + 3] = 150;
    ctx.putImageData(im, 0, 0);
    return k;
  }

  // box: { x0, y0, x1, y1 } in web map meters (EPSG:3857) and the picture size { w, h }. → { url, ice }; ice = false when temperatures couldn't be loaded
  async function frame(reg, time, box) {
    const [a, b, temp] = await Promise.all([pixels(reg, "pcpn_typ", box, time.type), pixels(reg, "bref_qcd", box, time.ref), temperature(box).catch(() => null)]);
    const mx = (box.x1 - box.x0) / box.w, my = (box.y1 - box.y0) / box.h, lats = Array.from({ length: box.h }, (_, y) => latOf(box.y1 - (y + .5) * my));
    const k = compose(a, b, box.w, box.h, temp && ((x, y) => temp(lats[y], lonOf(box.x0 + (x + .5) * mx))));
    const blob = await new Promise(ok => k.toBlob(ok));
    if (!blob) throw new Error("picture");
    return { url: URL.createObjectURL(blob), ice: !!temp };
  }
  return { regionOf, times, frame, legend: { Rain: RAMP[RAIN], Snow: RAMP[SNOW], Ice: RAMP[ICE] } };
})();
