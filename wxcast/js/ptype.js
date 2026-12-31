// Precipitation-type radar engine, shared by the retro channel (js/radar.js) and the GTP Weather Channel page (../js/radar.js).
// It reads NOAA's raw files instead of ready-made pictures, all from NOAA's public buckets (no key):
//   MRMS PrecipFlag + PrecipRate  what the radar sees every 2 minutes on a 1 km grid (about 0.7 MB for the whole country)
//   HRRR CSNOW, CICEP, CFRZR, CRAIN  the weather model's snow / sleet / freezing rain / rain map for that hour, 3 km grid (about 75 KB)
// The radar decides where it's falling and how hard, and the model decides what it is. MRMS's own type only looks at the air near the ground, so it calls
// freezing rain and sleet "snow"; it's used where the model has nothing within 24 km.
// Every cell gets its type once, on the full grid, before anything is drawn. So a place looks the same at every zoom, and moving the map needs no downloads.
// This file is both the page's side (PTYPE.times, PTYPE.frame) and the background worker that does the decoding.
(function () {
  const RAIN = 1, SNOW = 2, ICE = 3;

  // ==================== the page's side ====================
  if (typeof document !== 'undefined') {
    const src = document.currentScript.src, waiting = new Map(); let worker = null, n = 0, nap = 0;
    // Decoding leaves a lot of scratch memory behind that the browser only gives back when the worker is closed. With PTYPE.rest set (ms), it's closed
    // after that long without work and starts again when needed. Off by default: a page that lets people move the map wants the decoded files kept.
    const settle = () => { clearTimeout(nap); if (window.PTYPE.rest && worker && !waiting.size) nap = setTimeout(() => { if (waiting.size) return; worker.terminate(); worker = null; }, window.PTYPE.rest); };
    const ask = msg => new Promise((ok, no) => {
      clearTimeout(nap);
      if (!worker) {
        worker = new Worker(src);
        worker.onmessage = e => { const w = waiting.get(e.data.id); waiting.delete(e.data.id); if (w) e.data.error ? w.no(new Error(e.data.error)) : w.ok(e.data.out); settle(); };
        worker.onerror = () => { waiting.forEach(w => w.no(new Error('radar worker'))); waiting.clear(); worker.terminate(); worker = null; };
      }
      waiting.set(++n, { ok, no }); worker.postMessage({ id: n, ...msg });
    });
    window.PTYPE = {
      rest: 0,
      // the last `count` moments, about 10 minutes apart, oldest first: [{ t, flag, rate }]
      times: (reg, count) => ask({ job: 'times', reg, count }),
      // box: { x0, y0, x1, y1 } in web map metres (EPSG:3857), drawn w by h pixels. ramp: { 1, 2, 3 } = lists of [r, g, b], light -> heavy, for rain, snow, ice.
      // -> { img: canvas, n: pixels drawn per type, ice: false when the model couldn't be loaded }
      async frame(reg, time, box, ramp) {
        const r = await ask({ job: 'frame', reg, time, box: { x0: box.x0, y0: box.y0, x1: box.x1, y1: box.y1, w: box.w, h: box.h }, ramp });
        const img = document.createElement('canvas'); img.width = box.w; img.height = box.h;
        img.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(r.px), box.w, box.h), 0, 0);
        return { img, n: r.n, ice: r.ice };
      }
    };
    return;
  }

  // ==================== the worker ====================
  const MRMS = 'https://noaa-mrms-pds.s3.amazonaws.com/', HRRR = 'https://noaa-hrrr-bdp-pds.s3.amazonaws.com/';
  const STEPS = { [RAIN]: [18, 25, 31, 37, 42, 47, 52], [SNOW]: [10, 15, 20, 25, 30], [ICE]: [14, 20, 26, 32, 38, 44] };   // dBZ where each next colour starts
  async function get(url, ms, range) {
    const r = await fetch(url, { signal: AbortSignal.timeout(ms), headers: range ? { Range: 'bytes=' + range } : {} });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r;
  }
  const bytes = async (url, ms, range) => new Uint8Array(await (await get(url, ms, range)).arrayBuffer());
  const unzip = (data, how) => new Blob([data]).stream().pipeThrough(new DecompressionStream(how));
  const pad = n => String(n).padStart(2, '0'), ymd = d => d.getUTCFullYear() + pad(d.getUTCMonth() + 1) + pad(d.getUTCDate());

  // ---------- GRIB2: NOAA's file format. Only the parts these files use. ----------
  const signed = (v, at, len) => { let x = v.getUint8(at) & 127; for (let i = 1; i < len; i++) x = x * 256 + v.getUint8(at + i); return v.getUint8(at) & 128 ? -x : x; };
  function* messages(buf) {   // -> one { 3: section, 5: section, 7: section } per message
    const v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    for (let p = 0; p + 16 < buf.length;) {
      if (v.getUint32(p) !== 0x47524942) throw new Error('not GRIB');
      const end = p + Number(v.getBigUint64(p + 8)), s = {};
      for (let q = p + 16; q < end - 4;) { const len = v.getUint32(q); s[v.getUint8(q + 4)] = new DataView(buf.buffer, buf.byteOffset + q, len); q += len; }
      yield s; p = end;
    }
  }
  const scale = s5 => ({ ref: s5.getFloat32(11), mul: 2 ** signed(s5, 15, 2) / 10 ** signed(s5, 17, 2), div: 10 ** signed(s5, 17, 2), bits: s5.getUint8(19) });

  // MRMS packs its grid as a grayscale PNG. A browser canvas would cut 16-bit values to 8, so the PNG is unpacked here, a row at a time to keep memory small.
  async function pngRows(sec7, onRow) {   // onRow(y, row, bytes per value)
    const b = new Uint8Array(sec7.buffer, sec7.byteOffset + 5, sec7.byteLength - 5), v = new DataView(b.buffer, b.byteOffset, b.byteLength), idat = [];
    const w = v.getUint32(16), bpp = b[24] / 8;
    if (v.getUint32(0) !== 0x89504e47 || b[25] !== 0 || b[28] !== 0 || (bpp !== 1 && bpp !== 2)) throw new Error('PNG kind');
    for (let p = 8; p < b.length;) { const len = v.getUint32(p), type = v.getUint32(p + 4); if (type === 0x49444154) idat.push(b.subarray(p + 8, p + 8 + len)); p += len + 12; }
    const size = w * bpp, reader = unzip(new Blob(idat), 'deflate').getReader();
    let row = new Uint8Array(size), prev = new Uint8Array(size), filter = -1, at = 0, y = 0;
    for (let c; !(c = await reader.read()).done;) for (let p = 0, d = c.value; p < d.length;) {
      if (filter < 0) { filter = d[p++]; at = 0; continue; }
      const take = Math.min(size - at, d.length - p); row.set(d.subarray(p, p + take), at); at += take; p += take;
      if (at < size) break;
      if (filter === 1) for (let i = bpp; i < size; i++) row[i] += row[i - bpp];
      else if (filter === 2) for (let i = 0; i < size; i++) row[i] += prev[i];
      else if (filter === 3) for (let i = 0; i < size; i++) row[i] += (i < bpp ? prev[i] : row[i - bpp] + prev[i]) >> 1;
      else if (filter === 4) for (let i = 0; i < size; i++) {
        const l = i < bpp ? 0 : row[i - bpp], u = prev[i], k = i < bpp ? 0 : prev[i - bpp], dl = Math.abs(u - k), du = Math.abs(l - k), dk = Math.abs(l + u - 2 * k);
        row[i] += dl <= du && dl <= dk ? l : du <= dk ? u : k;
      }
      onRow(y++, row, bpp); [row, prev] = [prev, row]; filter = -1;
    }
  }

  // HRRR fields: "complex packing" (groups of values with their own bit widths), usually storing differences between neighbours
  // These four are yes/no maps, so each cell is kept as one byte: 0 = no, 1 = yes
  function unpack(s5, s7, count) {
    const { ref, mul, div, bits } = scale(s5), kind = s5.getUint16(9), out = new Uint8Array(count);
    if (kind === 0 && !bits) return out.fill(ref / div ? 1 : 0);   // the same value everywhere
    const d = new Uint8Array(s7.buffer, s7.byteOffset, s7.byteLength); let bit = 40;
    const read = n => { let x = 0; while (n) { const o = bit & 7, k = Math.min(n, 8 - o); x = x * 2 ** k + ((d[bit >> 3] >> (8 - o - k)) & ((1 << k) - 1)); bit += k; n -= k; } return x; }, align = () => { bit = (bit + 7) & ~7; };
    if (kind === 0) { for (let i = 0; i < count; i++) out[i] = ref / div + read(bits) * mul ? 1 : 0; return out; }
    if ((kind !== 2 && kind !== 3) || s5.getUint8(22)) throw new Error('packing ' + kind);
    const groups = s5.getUint32(31), order = kind === 3 ? s5.getUint8(47) : 0, extra = order ? s5.getUint8(48) : 0, first = []; let least = 0;
    if (extra) { const v = new DataView(d.buffer, d.byteOffset); for (let i = 0; i < order; i++) first.push(signed(v, 5 + i * extra, extra)); least = signed(v, 5 + order * extra, extra); bit += (order + 1) * extra * 8; }
    const list = n => { const a = new Float64Array(groups); for (let i = 0; i < groups; i++) a[i] = read(n); align(); return a; };
    const refs = list(bits), widths = list(s5.getUint8(36)), lengths = list(s5.getUint8(46)), wide = s5.getUint8(35), len0 = s5.getUint32(37), inc = s5.getUint8(41);
    let i = 0, a = 0, b = 0;   // a, b = the last two whole numbers
    for (let g = 0; g < groups; g++) {
      const w = wide + widths[g], n = g === groups - 1 ? s5.getUint32(42) : len0 + inc * lengths[g];
      for (let k = 0; k < n && i < count; k++, i++) {
        let x = refs[g] + (w ? read(w) : 0);
        if (i < order) x = first[i]; else if (order === 1) x += least + a; else if (order === 2) x += least + 2 * a - b;
        b = a; a = x; out[i] = ref / div + x * mul ? 1 : 0;
      }
    }
    return out;
  }

  // ---------- the model's type map ----------
  const RAD = Math.PI / 180, EARTH = 6371229;
  function projection(s3) {   // -> { nx, ny, r(lat), a(lon), cell sizes }: grid x = r * sin(a), grid y = -r * cos(a), so rows and columns can be worked out separately
    const kind = s3.getUint16(12), deg = at => signed(s3, at, 4) / 1e6, nx = s3.getUint32(30), ny = s3.getUint32(34), la1 = deg(38), lo1 = deg(42), lad = deg(47), lov = deg(51), dx = s3.getUint32(55) / 1000, dy = s3.getUint32(59) / 1000;
    if ((kind !== 30 && kind !== 20) || s3.getUint8(64) !== 64) throw new Error('grid ' + kind);
    const p1 = kind === 30 ? deg(65) : 0, p2 = kind === 30 ? deg(69) : 0, half = lat => Math.tan(Math.PI / 4 + lat * RAD / 2);
    const n = kind === 20 ? 1 : p1 === p2 ? Math.sin(p1 * RAD) : Math.log(Math.cos(p1 * RAD) / Math.cos(p2 * RAD)) / Math.log(half(p2) / half(p1));
    const k = kind === 20 ? EARTH * (1 + Math.sin(lad * RAD)) : EARTH * Math.cos(p1 * RAD) * half(p1) ** n / n;
    const r = lat => k / half(lat) ** n, a = lon => n * (((lon - lov + 540) % 360 + 360) % 360 - 180) * RAD;
    return { nx, ny, r, a, x0: r(la1) * Math.sin(a(lo1)), y0: -r(la1) * Math.cos(a(lo1)), dx, dy };
  }
  let turn = Promise.resolve();   // files download side by side, but only one is unpacked at a time
  const inTurn = work => { const job = turn.then(work); turn = job.catch(() => {}); return job; };
  const FILL = 8;   // the model rarely puts rain in exactly the right place, so its types reach this many cells (24 km) past its own edge
  async function loadModel(reg, hour) {   // hour = the time the map is for, in ms
    const every = reg === 'alaska' ? 3 : 1, ready = reg === 'alaska' ? 110 : 53;   // how often it runs, and minutes until a run is published
    let run = hour - 36e5; run -= run % (every * 36e5);
    for (let tries = 0; tries < 4; run -= every * 36e5) {
      if (Date.now() < run + ready * 6e4) continue;
      tries++;
      const d = new Date(run), url = `${HRRR}hrrr.${ymd(d)}/${reg}/hrrr.t${pad(d.getUTCHours())}z.wrfsfcf${pad((hour - run) / 36e5)}${reg === 'alaska' ? '.ak' : ''}.grib2`;
      try {
        const lines = (await (await get(url + '.idx', 12000)).text()).trim().split('\n').map(l => l.split(':')), at = n => lines.findIndex(l => l[3] === n && l[4] === 'surface' && /^\d+ hour fcst/.test(l[5]));
        const want = ['CSNOW', 'CICEP', 'CFRZR', 'CRAIN'], i0 = at(want[0]);
        if (i0 < 0 || !want.every((n, i) => at(n) === i0 + i)) throw new Error('model index');
        const raw = await bytes(url, 20000, lines[i0][1] + '-' + (lines[i0 + 4] ? lines[i0 + 4][1] - 1 : ''));
        return await inTurn(() => {
        const all = [...messages(raw)].slice(0, 4), g = projection(all[0][3]), N = g.nx * g.ny;
        const [snow, sleet, freezing, rain] = all.map(m => unpack(m[5], m[7], N)), kind = new Uint8Array(N); let edge = [];
        // Where the model gives several types at once, these picks agreed best with airport reports: freezing rain counts whatever it's mixed with, sleet only on its own.
        for (let i = 0; i < N; i++) { kind[i] = freezing[i] ? ICE : rain[i] && (sleet[i] || !snow[i]) ? RAIN : snow[i] ? SNOW : sleet[i] ? ICE : 0; if (kind[i]) edge.push(i); }
        for (let step = 0; step < FILL; step++) {
          const next = [];
          for (const i of edge) { const x = i % g.nx; for (const j of [x ? i - 1 : -1, x < g.nx - 1 ? i + 1 : -1, i - g.nx, i + g.nx]) if (j >= 0 && j < N && !kind[j]) { kind[j] = kind[i]; next.push(j); } }
          edge = next;
        }
        return { ...g, kind };
        });
      } catch (e) { if (tries === 4) throw e; }
    }
    throw new Error('no model run');
  }

  // ---------- one moment of radar for a whole region ----------
  // Cells are one byte each: type * 64 + dBZ (0 = dry), in 64 x 64 blocks. Dry blocks aren't stored, so a moment takes a few MB instead of 25.
  const dBZ = (flag, mm) => mm <= 0 ? 7 : 10 * Math.log10(flag === 3 ? 75 * mm ** 2 : flag === 6 || flag === 7 ? 300 * mm ** 1.4 : flag > 90 ? 250 * mm ** 1.2 : 200 * mm ** 1.6);   // MRMS's own rain formulas, backwards. Under 0.1 mm/h it says 0; those echoes are about 7 dBZ.
  async function grid(key) {
    const zipped = await bytes(MRMS + key, 40000), [m] = messages(new Uint8Array(await new Response(unzip(zipped, 'gzip')).arrayBuffer()));
    if (m[3].getUint16(12) !== 0 || m[5].getUint16(9) !== 41 || m[3].getUint8(71) !== 0) throw new Error('MRMS format');
    return m;
  }
  async function loadRadar(reg, time) {
    const model = reg === 'conus' || reg === 'alaska' ? modelAt(reg, Math.round(time.t / 36e5) * 36e5).catch(() => null) : null;
    const [f, r, g] = await Promise.all([grid(time.flag), grid(time.rate), model]);
    return { ...await inTurn(() => build(f, r, g)), ice: !model || !!g };   // the tropical regions have no model map and need none
  }
  async function build(f, r, g) {
    const s = f[3], nx = s.getUint32(30), ny = s.getUint32(34), lat0 = signed(s, 46, 4) / 1e6, lon0 = signed(s, 50, 4) / 1e6, dx = s.getUint32(63) / 1e6, dy = s.getUint32(67) / 1e6;
    if (r[3].getUint32(30) !== nx || r[3].getUint32(34) !== ny) throw new Error('grids differ');
    const across = Math.ceil(nx / 64), blocks = new Array(across * Math.ceil(ny / 64)), sin = new Float64Array(nx), cos = new Float64Array(nx);
    if (g) for (let x = 0; x < nx; x++) { const a = g.a(lon0 + x * dx); sin[x] = Math.sin(a); cos[x] = Math.cos(a); }
    const F = scale(f[5]), R = scale(r[5]), low = Math.round(F.ref / F.div);
    await pngRows(f[7], (y, row, bpp) => {   // first pass: the MRMS flag of every wet cell
      for (let x = 0; x < nx; x++) {
        const flag = low + (bpp === 1 ? row[x] : row[2 * x] << 8 | row[2 * x + 1]); if (flag <= 0) continue;
        const b = (y >> 6) * across + (x >> 6); (blocks[b] || (blocks[b] = new Uint8Array(4096)))[(y & 63) << 6 | x & 63] = flag;
      }
    });
    await pngRows(r[7], (y, row, bpp) => {   // second pass: how hard, and the final type
      const rho = g ? g.r(lat0 - y * dy) : 0, base = (y >> 6) * across, sub = (y & 63) << 6;
      for (let c = 0; c < across; c++) {
        const block = blocks[base + c]; if (!block) continue;
        for (let k = 0, x = c << 6; k < 64 && x < nx; k++, x++) {
          const flag = block[sub | k]; if (!flag) continue;
          let type = 0;
          if (g) { const u = Math.round((rho * sin[x] - g.x0) / g.dx), v = Math.round((-rho * cos[x] - g.y0) / g.dy); if (u >= 0 && v >= 0 && u < g.nx && v < g.ny) type = g.kind[v * g.nx + u]; }
          const mm = R.ref / R.div + (bpp === 1 ? row[x] : row[2 * x] << 8 | row[2 * x + 1]) * R.mul;
          block[sub | k] = (type || (flag === 3 ? SNOW : RAIN)) << 6 | Math.max(0, Math.min(63, Math.round(dBZ(flag, mm))));
        }
      }
    });
    return { nx, ny, lat0, lon0, dx, dy, across, blocks };
  }

  // finished work is kept, newest last. Anything that fails is forgotten, so it's tried again next time.
  const cache = (max, load) => { const m = new Map(); return (reg, arg) => {
    const k = reg + ':' + (arg.flag || arg); let p = m.get(k);
    if (p) m.delete(k); else { p = load(reg, arg); p.then(x => { if (x.ice === false && m.get(k) === p) m.delete(k); }, () => { if (m.get(k) === p) m.delete(k); }); }
    m.set(k, p); if (m.size > max) m.delete(m.keys().next().value);
    return p;
  }; };
  const modelAt = cache(4, loadModel), radarAt = cache(12, loadRadar);

  // ---------- drawing ----------
  const lonOf = x => x / 6378137 / RAD, latOf = y => (2 * Math.atan(Math.exp(y / 6378137)) - Math.PI / 2) / RAD;
  function draw(m, box, ramp) {
    const { w, h } = box, N = w * h, ty = new Uint8Array(N), z = new Float32Array(N), px = new Uint8ClampedArray(N * 4), count = [0, 0, 0, 0];
    // which cells each column and row of pixels covers: at least one, and at most 8 spread evenly
    const cells = (n, edge, max) => Array.from({ length: n }, (_, i) => { let a = edge(i), b = edge(i + 1); if (b - a < 1.5) a = b = Math.floor((a + b) / 2); else { a = Math.round(a); b = Math.round(b) - 1; } const out = [], s = Math.max(1, (b - a + 1) / 8); for (let q = a; q <= b; q += s) { const c = Math.floor(q); if (c >= 0 && c < max) out.push(c); } return out; });
    const west = m.lon0 - m.dx / 2, cols = cells(w, i => (((lonOf(box.x0 + (box.x1 - box.x0) * i / w) - west) % 360 + 360) % 360) / m.dx, m.nx), rows = cells(h, i => (m.lat0 + m.dy / 2 - latOf(box.y1 - (box.y1 - box.y0) * i / h)) / m.dy, m.ny);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const kinds = [0, 0, 0, 0]; let sum = 0, top = 0, wet = 0;
      for (const v of rows[y]) for (const u of cols[x]) {
        const b = m.blocks[(v >> 6) * m.across + (u >> 6)], c = b ? b[(v & 63) << 6 | u & 63] : 0; if (!c) continue;
        const d = c & 63; kinds[c >> 6]++; wet++; sum += d; if (d > top) top = d;
      }
      if (!wet || wet * 3 < rows[y].length * cols[x].length) continue;   // drawn when at least a third of it is wet
      const p = y * w + x; ty[p] = kinds[ICE] > kinds[RAIN] && kinds[ICE] >= kinds[SNOW] ? ICE : kinds[SNOW] > kinds[RAIN] ? SNOW : RAIN; z[p] = (sum / wet + top) / 2;
    }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {   // colours, with the strength (never the type) eased into its neighbours
      const p = y * w + x, t = ty[p]; if (!t) continue;
      let sum = 0, wt = 0;
      for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) { const q = p + v * w + u; if (x + u < 0 || x + u >= w || y + v < 0 || y + v >= h || !ty[q]) continue; const n = u || v ? 1 : 3; sum += z[q] * n; wt += n; }
      const d = Math.max(sum / wt, z[p] - 5); let b = 0; for (const s of STEPS[t]) if (d >= s) b++;
      const c = ramp[t][Math.min(b, ramp[t].length - 1)], i = p * 4; count[t]++; px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2]; px[i + 3] = 255;
    }
    // a soft dark rim on the lower right lifts echoes off the map
    for (let p = w + 1; p < N; p++) if (!ty[p] && p % w && (ty[p - 1] || ty[p - w] || ty[p - w - 1])) px[p * 4 + 3] = 150;
    return { px: px.buffer, n: count };
  }

  // ---------- which moments there are ----------
  async function times(reg, count) {
    const from = new Date(Date.now() - (count * 10 + 15) * 6e4), after = ymd(from) + '-' + pad(from.getUTCHours()) + pad(from.getUTCMinutes()) + '00';
    const list = async what => { const dir = `${reg.toUpperCase()}/${what}_00.00/`; return new Map([...(await (await get(`${MRMS}?list-type=2&prefix=${dir}&start-after=${dir}${after.slice(0, 8)}/MRMS_${what}_00.00_${after}`, 15000)).text())
      .matchAll(/<Key>([^<]*_(\d{4})(\d\d)(\d\d)-(\d\d)(\d\d)(\d\d)\.grib2\.gz)<\/Key>/g)].map(m => [Date.UTC(m[2], m[3] - 1, m[4], m[5], m[6], m[7]), m[1]])); };
    const [flags, rates] = await Promise.all([list('PrecipFlag'), list('PrecipRate')]), both = [...flags.keys()].filter(t => rates.has(t)).sort((a, b) => a - b), last = both[both.length - 1], out = [];
    // the newest, then the ones nearest to :00, :10, :20... so that after a refresh the older moments are the same files and aren't downloaded again
    const mark = Math.floor((last - 3e5) / 6e5) * 6e5, goals = Array.from({ length: count }, (_, i) => i < count - 1 ? mark - (count - 2 - i) * 6e5 : last);
    if (both.length) for (const g of goals) { const t = both.reduce((a, b) => Math.abs(b - g) < Math.abs(a - g) ? b : a); if (!out.some(o => o.t === t)) out.push({ t, flag: flags.get(t), rate: rates.get(t) }); }
    if (!out.length) throw new Error('no radar files');
    return out;
  }

  self.onmessage = async ({ data: q }) => {
    try {
      if (q.job === 'times') { self.postMessage({ id: q.id, out: await times(q.reg, q.count) }); return; }
      const m = await radarAt(q.reg, q.time), out = { ...draw(m, q.box, q.ramp), ice: m.ice };
      self.postMessage({ id: q.id, out }, [out.px]);
    } catch (e) { self.postMessage({ id: q.id, error: String(e && e.message || e) }); }
  };
})();
