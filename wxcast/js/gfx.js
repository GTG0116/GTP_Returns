// Low-res drawing engine: everything is painted on a 640x480 canvas, mostly in 2x2 "fat" pixels.
const W = 640, H = 480;
const mk = (w, h) => { const k = document.createElement('canvas'); k.width = w; k.height = h; return k; };
const scr = mk(W, H);
let c = scr.getContext('2d');
c.imageSmoothingEnabled = false;

const COL = { white: '#f8f8f8', yellow: '#f8f800', cyan: '#80d8f8', green: '#48e048', orange: '#f8a020',
  pink: '#f888c0', red: '#f84030', dim: '#c0c0c0', black: '#000' };

/* ---------- 5x7 bitmap font: five column bytes per glyph, bit 0 = top row, bit 7 = descender ---------- */
const FONT = ('0000000000 00005F0000 0007000700 147F147F14 242A7F2A12 2313086462 3649552250 0005030000 001C224100 0041221C00 ' +
  '14083E0814 08083E0808 0050300000 0808080808 0060600000 2010080402 3E5149453E 00427F4000 4261514946 2141454B31 ' +
  '1814127F10 2745454539 3C4A494930 0171090503 3649494936 064949291E 0036360000 0056360000 0814224100 1414141414 ' +
  '0041221408 0201510906 324979413E 7E1111117E 7F49494936 3E41414122 7F4141221C 7F49494941 7F09090901 3E4149497A ' +
  '7F0808087F 00417F4100 2040413F01 7F08142241 7F40404040 7F020C027F 7F0408107F 3E4141413E 7F09090906 3E4151215E ' +
  '7F09192946 4649494931 01017F0101 3F4040403F 1F2040201F 3F4038403F 6314081463 0708700807 6151494543 007F414100 ' +
  '0204081020 0041417F00 0402010204 4040404040 0001020400 2054545478 7F48444438 3844444420 384444487F 3854545418 ' +
  '087E090102 18A4A4A47C 7F08040478 00447D4000 4080847D00 7F10284400 00417F4000 7C04180478 7C08040478 3844444438 ' +
  'FC24242418 18242428FC 7C08040408 4854545420 043F444020 3C4040207C 1C2040201C 3C4030403C 4428102844 1CA0A0A07C ' +
  '4464544C44 0008364100 00007F0000 0041360800 0006090906 081C3E7F00 007F3E1C08 1018141810 1C3E3E3E1C').split(' ');
// chars after '}' : degree, left arrow, right arrow, (unused), bullet
const EXTRA = { '°': 94, '◀': 95, '▶': 96, '•': 98 };
const glyphIndex = ch => { const n = ch.charCodeAt(0); return n >= 32 && n < 126 ? n - 32 : (EXTRA[ch] ?? 31); };
const clean = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/…/g, '...').replace(/\u00a0/g, ' ');

const S = { sx: 2, sy: 2 }, M = { sx: 2, sy: 3 }, L = { sx: 3, sy: 3 }, LT = { sx: 3, sy: 4 }, XL = { sx: 9, sy: 9 };
const atlases = {};
function atlas(sz, col) {
  const key = sz.sx + 'x' + sz.sy + col;
  if (atlases[key]) return atlases[key];
  const { sx, sy } = sz, a = mk(FONT.length * 5 * sx, 8 * sy), g = a.getContext('2d');
  g.fillStyle = col;
  FONT.forEach((hex, i) => {
    const cols = [0, 1, 2, 3, 4].map(k => parseInt(hex.substr(k * 2, 2), 16));
    const on = (x, y) => x >= 0 && x < 5 && y >= 0 && y < 8 && (cols[x] >> y) & 1;
    for (let x = 0; x < 5; x++) for (let y = 0; y < 8; y++) {
      const ox = (i * 5 + x) * sx, oy = y * sy;
      if (on(x, y)) { g.fillRect(ox, oy, sx, sy); continue; }
      // teletext-style character rounding: fill the inside corner of diagonals
      for (const dx of [-1, 1]) for (const dy of [-1, 1])
        if (on(x + dx, y) && on(x, y + dy) && !on(x + dx, y + dy))
          for (let u = 0; u < sx; u++) for (let v = 0; v < sy; v++)
            if ((u + .5) / sx + (v + .5) / sy < .8)
              g.fillRect(dx < 0 ? ox + u : ox + sx - 1 - u, dy < 0 ? oy + v : oy + sy - 1 - v, 1, 1);
    }
  });
  return atlases[key] = a;
}
const textW = (s, sz) => s.length * 6 * sz.sx - sz.sx;
// second atlas with the black outline and drop shadow baked in, the way character generators drew captions
const PAD = 1, outlined = {};
function captionAtlas(sz, col) {
  const key = sz.sx + 'x' + sz.sy + col;
  if (outlined[key]) return outlined[key];
  const gw = 5 * sz.sx, gh = 8 * sz.sy, d = sz.sx > 4 ? 5 : 2, cw = gw + PAD + d, chh = gh + PAD + d;
  const k = mk(FONT.length * cw, chh), g = k.getContext('2d'), ink = atlas(sz, '#000'), top = atlas(sz, col);
  for (let i = 0; i < FONT.length; i++) {
    const put = (a, dx, dy) => g.drawImage(a, i * gw, 0, gw, gh, i * cw + PAD + dx, PAD + dy, gw, gh);
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1]]) put(ink, dx, dy);
    for (let e = 1; e <= d; e++) put(ink, e, e);
    put(top, 0, 0);
  }
  return outlined[key] = { k, cw, chh };
}
function rawText(g, s, x, y, sz, col) {
  const a = atlas(sz, col), gw = 5 * sz.sx, gh = 8 * sz.sy;
  for (let i = 0; i < s.length; i++) if (s[i] !== ' ') g.drawImage(a, glyphIndex(s[i]) * gw, 0, gw, gh, x + i * 6 * sz.sx, y, gw, gh);
}
// align: 0 left, 1 right, .5 centre. The box only ever spoke in capitals.
function T(s, x, y, sz = S, col = COL.white, align = 0) {
  s = clean(s).toUpperCase();
  x = Math.round(x - textW(s, sz) * align); y = Math.round(y);
  const { k, cw, chh } = captionAtlas(sz, col), adv = 6 * sz.sx;
  for (let i = Math.max(0, Math.floor(-x / adv) - 1); i < s.length; i++) {
    const px = x + i * adv;
    if (px > W) break;
    if (s[i] !== ' ') c.drawImage(k, glyphIndex(s[i]) * cw, 0, cw, chh, px - PAD, y - PAD, cw, chh);
  }
}
function wrap(s, n) {
  const out = [];
  for (const para of clean(s).split('\n')) {
    let line = '';
    for (let w of para.split(/\s+/).filter(Boolean)) {
      while (w.length > n) { if (line) out.push(line); line = ''; out.push(w.slice(0, n)); w = w.slice(n); }
      if (line && line.length + 1 + w.length > n) { out.push(line); line = w; } else line = line ? line + ' ' + w : w;
    }
    out.push(line);
  }
  return out;
}
const fit = (s, n) => { s = clean(s); return s.length > n ? s.slice(0, n - 1).trimEnd() + '.' : s; };

/* ---------- boxes and banded backgrounds ---------- */
const R = (x, y, w, h, col) => { c.fillStyle = col; c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const hex = h => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16));
// hard colour bands (no smooth blends): a handful of flat steps, like a 4-bit gradient table
const mix = (a, b, f) => '#' + hex(a).map((v, i) => (Math.round((v + (hex(b)[i] - v) * f) / 8) * 8).toString(16).padStart(2, '0').slice(-2)).join('');
function bands(x, y, w, h, a, b, n) { for (let i = 0; i < n; i++) { const y0 = Math.round(h * i / n / 2) * 2, y1 = Math.round(h * (i + 1) / n / 2) * 2; R(x, y + y0, w, y1 - y0, mix(a, b, i / (n - 1))); } }
const BLUE = ['#283890', '#101848', 10], NIGHT = ['#101840', '#080c28', 4], RULE = '#4858a0';
function panel(x, y, w, h, [a, b, n] = BLUE) {
  R(x + 6, y + 6, w, h, '#000');
  bands(x, y, w, h, a, b, n);
  R(x, y, w, 4, '#a8a8b8'); R(x, y, 4, h, '#a8a8b8');
  R(x, y + h - 4, w, 4, '#404050'); R(x + w - 4, y, 4, h, '#404050');
  R(x + w - 4, y, 4, 2, '#a8a8b8'); R(x, y + h - 4, 2, 4, '#a8a8b8');
}

/* ---------- animated 32x28 pixel weather icons ---------- */
const IW = 32, IH = 28, iconCache = {};
function iconFrame(kind, night, f) {
  const key = kind + night + f;
  if (iconCache[key]) return iconCache[key];
  const k = mk(IW, IH), g = k.getContext('2d');
  const px = (x, y, col, w = 1, h = 1) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
  const disc = (cx, cy, r, col) => { for (let y = 0; y < IH; y++) for (let x = 0; x < IW; x++) if ((x + .5 - cx) ** 2 + (y + .5 - cy) ** 2 < r * r) px(x, y, col); };
  const sun = (cx, cy, r) => {
    for (let a = 0; a < 8; a++) {
      const th = (a + (f % 4) / 4) * Math.PI / 4;
      for (let d = r + 2; d < r + 5; d++) px(Math.floor(cx + Math.cos(th) * d), Math.floor(cy + Math.sin(th) * d), a % 2 ? '#ff9820' : '#ffd020');
    }
    disc(cx, cy, r + 1, '#e07010'); disc(cx, cy, r, '#ffc818'); disc(cx - 1, cy - 1, r * .6, '#fff080');
  };
  const moon = (cx, cy, r) => {
    for (let y = 0; y < IH; y++) for (let x = 0; x < IW; x++) {
      const a = (x + .5 - cx) ** 2 + (y + .5 - cy) ** 2 < r * r, b = (x + .5 - cx - r * .55) ** 2 + (y + .5 - cy + r * .3) ** 2 < r * r * .8;
      if (a && !b) px(x, y, x < cx - r * .45 ? '#fffbd0' : '#e8d880');
    }
    [[cx + 7, cy - 6], [cx + 9, cy + 4], [cx + 3, cy - 1]].forEach(([x, y], i) => px(x | 0, y | 0, (f >> 1) % 3 === i ? '#667' : '#fff'));
  };
  const cloud = (cx, cy, dark) => {
    const [o, lo, mid, hi] = dark ? ['#20243c', '#4c5470', '#6c7694', '#98a4c0'] : ['#3c4470', '#98a4cc', '#ccd4ec', '#ffffff'];
    const blobs = [[-7, 2, 4.6], [-2, -2, 6], [5, 0, 5.2], [9, 3, 3.6]];
    const inside = (x, y, s) => (y + .5 < cy + 6 + s) && (blobs.some(([bx, by, r]) => (x + .5 - cx - bx) ** 2 + (y + .5 - cy - by) ** 2 < (r + s) ** 2) || (Math.abs(x + .5 - cx - 1) < 9 + s && y + .5 > cy + 2 - s));
    for (let y = 0; y < IH; y++) for (let x = 0; x < IW; x++) {
      if (inside(x, y, 0)) px(x, y, inside(x - 2, y - 2, -1) || y > cy + 3 ? (y > cy + 3 ? lo : mid) : hi);
      else if (inside(x, y, 1)) px(x, y, o);
    }
  };
  const fall = (draw, n = 5, speed = 1) => { for (let i = 0; i < n; i++) { const y = (i * 5 + f * speed) % 8; draw(7 + i * 4 - (y >> 2), 18 + y, i); } };
  const drop = (x, y) => { px(x, y, '#60c8ff', 1, 2); px(x - 1, y + 2, '#2080f0'); };
  const flake = (x, y) => { px(x - 1, y + 1, '#fff', 3, 1); px(x, y, '#fff', 1, 3); };
  const orb = (x, y, r) => night ? moon(x, y, r) : sun(x, y, r);
  switch (kind) {
    case 'clear': orb(16, 14, night ? 10 : 8); break;
    case 'few': orb(21, 9, night ? 7 : 5); cloud(12, 17); break;
    case 'cloudy': cloud(19, 8, true); cloud(13, 15); break;
    case 'showers': orb(22, 8, night ? 6 : 4); cloud(13, 11); fall(drop); break;
    case 'rain': cloud(15, 10, true); fall(drop); break;
    case 'snow': cloud(15, 10); fall(flake, 5, 1); break;
    case 'mix': cloud(15, 10, true); fall((x, y, i) => i % 2 ? flake(x, y) : drop(x, y)); break;
    case 'ice': cloud(15, 10, true); fall((x, y, i) => i % 2 ? (px(x, y, '#ff9ce0', 2, 2), px(x, y, '#fff')) : drop(x, y)); break;
    case 'storm': cloud(15, 10, true); fall(drop, 5);
      if (f % 8 < 5) [[17, 16, 3], [16, 17, 3], [15, 18, 3], [14, 19, 6], [17, 20, 2], [16, 21, 2], [15, 22, 2], [14, 23, 2], [13, 24, 1]].forEach(([x, y, w]) => px(x, y, f % 8 === 1 ? '#fff' : '#ffe020', w, 1)); break;
    case 'fog': cloud(15, 9); for (let i = 0; i < 4; i++) px(4 + ((f >> 1) + i * 3) % 5, 17 + i * 3, i % 2 ? '#98a4cc' : '#dfe4f6', 20, 2); break;
    case 'wind': [[6, 19, 1], [12, 24, 1], [18, 16, -1]].forEach(([y, len, up], i) => {   // three gusts with curled ends
        const o = [0, 1, 2, 1][(f + i * 2 >> 1) % 4], e = 3 + o + len, v = d => y - d * up;
        const run = (dy, col) => { px(3 + o, y + dy, col, len, 1); px(e, v(1) + dy, col, 2, 1); px(e + 2, Math.min(v(2), v(4)) + dy, col, 1, 3); px(e, v(5) + dy, col, 2, 1); px(e - 1, v(4) + dy, col); };
        run(1, '#6878a8'); run(0, '#f8f8f8');
      }); break;
  }
  return iconCache[key] = k;
}
const icon = (kind, night, x, y, k, t) => c.drawImage(iconFrame(kind, !!night, Math.floor(t * 7) % 8), Math.round(x), Math.round(y), IW * k, IH * k);

// Pick an icon from condition wording (NWS text or our own WMO descriptions)
function kindOf(s) {
  s = (s || '').toLowerCase();
  if (/thunder|t-?storm|tornado/.test(s)) return 'storm';
  const ice = /freezing (rain|drizzle)|sleet|\bice\b|wintry/.test(s), snow = /snow|flurr|blizzard/.test(s), rain = /rain|drizzle|shower/.test(s.replace(/snow showers?/g, ''));
  if (ice) return 'ice';
  if (snow) return rain ? 'mix' : 'snow';
  if (rain) return /shower|chance/.test(s) ? 'showers' : 'rain';
  if (/fog|haze|mist|smoke|dust/.test(s)) return 'fog';
  if (/mostly cloudy|overcast|^cloudy|considerable/.test(s)) return 'cloudy';
  if (/partly|mostly (sunny|clear)|few|scattered|partial/.test(s)) return 'few';
  if (/broken|cloud/.test(s)) return 'cloudy';
  if (/wind|breez|blustery/.test(s) && !/sunny|clear|fair/.test(s)) return 'wind';
  return 'clear';
}
