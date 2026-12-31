// Shared code: color themes, tab cloak, about:blank, panic links, all-games menu, settings panel, game tiles.
(function () {
  const S = window.SITE;
  const KEY = "gtp-settings";
  const defaults = {
    cloak: 0, customTitle: "", customIcon: "",
    panicSel: "d0", panicOverrides: {}, customPanics: [],
    theme: "default", customTheme: { bg: "#4a86e8", band: "#1c4587", ink: "#1d1d1d", btn: "#ffffff" },
    wjCountry: "can",   // World Juniors theme: which team to cheer for (a key from COUNTRIES)
    themeAnim: true   // moving snow / fireworks / twinkles; off = still picture
  };

  function load() {
    let s;
    try { s = Object.assign({}, defaults, JSON.parse(localStorage.getItem(KEY) || "{}")); } catch (e) { s = Object.assign({}, defaults); }
    // migrate the older single-panic setting
    if (typeof s.panic === "number") { s.panicSel = "d" + s.panic; delete s.panic; }
    if (s.panic === "custom") { if (s.customPanic) { s.customPanics.push({ label: "Custom", url: s.customPanic }); s.panicSel = "c" + (s.customPanics.length - 1); } delete s.panic; delete s.customPanic; }
    return s;
  }
  function save(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} }
  let settings = load();

  // ---------- color themes ----------
  const THEMES = {
    default:  { name: "Default (Blue)", bg: "#4a86e8", band: "#1c4587", ink: "#1d1d1d", bandInk: "#ffffff", btn: "#ffffff", btnInk: "#1d1d1d", btnLine: "rgba(0,0,0,.35)", hover: "#eef3fd", panel: "#ffffff", panelInk: "#1d1d1d", muted: "#555555", line: "#bbbbbb", accent: "#1c4587" },
    light:    { name: "Light",          bg: "#f4f6fb", band: "#dde5f3", ink: "#1d2433", bandInk: "#1c2b4a", btn: "#ffffff", btnInk: "#1d2433", btnLine: "#c9d2e3", hover: "#e9eef8", panel: "#ffffff", panelInk: "#1d2433", muted: "#5b6475", line: "#c9d2e3", accent: "#2f5fb3" },
    dark:     { name: "Dark",           bg: "#16181d", band: "#252932", ink: "#e8e9ec", bandInk: "#ffffff", btn: "#2b2f38", btnInk: "#eeeeee", btnLine: "rgba(255,255,255,.18)", hover: "#373c47", panel: "#1e2128", panelInk: "#e8e9ec", muted: "#a0a5b0", line: "#444a55", accent: "#8fb2ff" },
    redblack: { name: "Red & Black",    bg: "#111111", band: "#b3121b", ink: "#f2f2f2", bandInk: "#ffffff", btn: "#1c1c1c", btnInk: "#ffffff", btnLine: "#b3121b", hover: "#2c1416", panel: "#161616", panelInk: "#eeeeee", muted: "#a8a8a8", line: "#3a3a3a", accent: "#ff3b45" },
    forest:   { name: "Forest",         bg: "#e6eddf", band: "#2f5d3a", ink: "#1f2a1f", bandInk: "#f3f7ee", btn: "#fbfdf8", btnInk: "#1f2a1f", btnLine: "rgba(31,42,31,.3)", hover: "#dbe7d1", panel: "#fbfdf8", panelInk: "#1f2a1f", muted: "#56654f", line: "#b9c8ae", accent: "#2f5d3a" },
    sunset:   { name: "Sunset",         bg: "#ffb26b", band: "#6a2c70", ink: "#2b1630", bandInk: "#ffffff", btn: "#fff8f0", btnInk: "#2b1630", btnLine: "rgba(43,22,48,.3)", hover: "#ffe3c7", panel: "#fff8f0", panelInk: "#2b1630", muted: "#6d5470", line: "#e6c9b0", accent: "#6a2c70" },
    // limited edition: only listed in Settings once claimed (see "limited-edition themes" below)
    christmas:{ name: "🎄 Christmas (Limited Edition)", limited: true, decor: "christmas",
                bg: "#14532d", band: "#b91c1c", ink: "#fff8ee", bandInk: "#ffffff", btn: "#fff8ee", btnInk: "#8b1a1a", btnLine: "rgba(0,0,0,.3)", hover: "#fde4e1", panel: "#fffaf3", panelInk: "#1f2a1f", muted: "#5b6b5b", line: "#dccfb8", accent: "#b91c1c" },
    // code reward (LEGACY27): the old Google Sites GTP colors + the old "Play in Fullscreen" button (css: html.theme-legacy)
    legacy:   { name: "🔑 Legacy (Code Reward)", limited: true, decor: "legacy",
                bg: "#3c78d8", band: "#1c4587", ink: "#1d1d1d", bandInk: "#ffffff", btn: "#6fa8dc", btnInk: "#1d1d1d", btnLine: "#6fa8dc", hover: "#8bbbe5", panel: "#ffffff", panelInk: "#1d1d1d", muted: "#555555", line: "#bbbbbb", accent: "#1c4587" },
    // code reward (NEWYEARS2027): midnight + gold, fireworks, skyline, party hat (css: html.theme-newyears)
    newyears: { name: "🎆 New Year's 2027 (Code Reward)", limited: true, decor: "newyears",
                bg: "#0b0d1e", band: "#1b1447", ink: "#f4ecd2", bandInk: "#ffd970", btn: "#181b38", btnInk: "#ffe08a", btnLine: "#b8912e", hover: "#272a52", panel: "#12142b", panelInk: "#ece6d4", muted: "#a09cbd", line: "#34365e", accent: "#ffc94a" },
    // code reward (WINTER27): snow, icy blues, mountains (css: html.theme-winter)
    winter:   { name: "❄️ Winter 2027 (Code Reward)", limited: true, decor: "winter",
                bg: "#2a6ca8", band: "#0f3358", ink: "#f3faff", bandInk: "#e3f4ff", btn: "#eaf6ff", btnInk: "#0f3358", btnLine: "#a9d3f0", hover: "#cfe8fa", panel: "#f5fbff", panelInk: "#12304d", muted: "#4d6b86", line: "#bcd8ec", accent: "#1f5f99" },
    // code reward (WORLDJUNIOR27): hockey rink; band + accent come from the chosen country in COUNTRIES (css: html.theme-worldjuniors)
    worldjuniors: { name: "🏒 World Juniors 2027 (Code Reward)", limited: true, decor: "worldjuniors",
                bg: "#e6f1f8", band: "#c8102e", ink: "#14202b", bandInk: "#ffffff", btn: "#ffffff", btnInk: "#14202b", btnLine: "rgba(20,32,43,.35)", hover: "#dcebf5", panel: "#ffffff", panelInk: "#14202b", muted: "#52616e", line: "#bccbd6", accent: "#c8102e" },
    // code reward (RETRO): the site as an old console game (css: html.theme-retro)
    retro:    { name: "🕹️ Retro (Code Reward)", limited: true, decor: "retro",
                bg: "#1f2440", band: "#29366f", ink: "#f4f4f4", bandInk: "#f4f4f4", btn: "#dfe6ee", btnInk: "#1a1c2c", btnLine: "#1a1c2c", hover: "#ffcd75", panel: "#1a1c2c", panelInk: "#f4f4f4", muted: "#a3bccd", line: "#566c86", accent: "#ffcd75" },
    // leaderboard themes: only while the player holds the place (see RANK_THEMES below)
    top5:     { name: "🏅 Top 5 (Leaderboard)", decor: "top5",
                bg: "#1d2736", band: "#33445e", ink: "#eef2f7", bandInk: "#ffffff", btn: "#28364b", btnInk: "#f1d3b3", btnLine: "#c98b54", hover: "#38496a", panel: "#222e40", panelInk: "#e8edf4", muted: "#a5b2c4", line: "#40506a", accent: "#eab07c" },
    champion: { name: "🏆 Champion (#1 on a board)", decor: "champion",
                bg: "#4a0d1a", band: "#7a1428", ink: "#fff3d6", bandInk: "#ffe39a", btn: "#5d1122", btnInk: "#ffe39a", btnLine: "#d9a93a", hover: "#7d1b32", panel: "#3a0a15", panelInk: "#fbeed3", muted: "#d0a9a0", line: "#74303f", accent: "#ffcf5c" },
    grand:    { name: "👑 Grand Champion (#1 on every board)", decor: "grand",
                bg: "#0a0a14", band: "#15132b", ink: "#f4f2ff", bandInk: "#ffffff", btn: "#17162c", btnInk: "#ffffff", btnLine: "#8f7bff", hover: "#2a2750", panel: "#100f20", panelInk: "#eceaff", muted: "#aaa6cc", line: "#37345e", accent: "#7fe9ff" }
  };

  // Teams at the 2027 World Juniors (Edmonton + Red Deer). c = the three team colors: section bands, stripe, trim.
  const COUNTRIES = {
    can: { name: "Canada",        cheer: "GO CANADA GO!",            c: ["#c8102e", "#ffffff", "#7d0a1d"] },
    cze: { name: "Czechia",       cheer: "ČESKO DO TOHO!",           c: ["#11457e", "#ffffff", "#d7141a"] },
    fin: { name: "Finland",       cheer: "HYVÄ SUOMI!",              c: ["#002f6c", "#ffffff", "#5b9bd5"] },
    ger: { name: "Germany",       cheer: "AUF GEHT'S DEUTSCHLAND!",  c: ["#1a1a1a", "#dd0000", "#ffce00"] },
    lat: { name: "Latvia",        cheer: "LATVIJA, UZ PRIEKŠU!",     c: ["#9d2235", "#ffffff", "#5e1420"] },
    nor: { name: "Norway",        cheer: "HEIA NORGE!",              c: ["#ba0c2f", "#ffffff", "#00205b"] },
    svk: { name: "Slovakia",      cheer: "SLOVENSKO DO TOHO!",       c: ["#0b4ea2", "#ffffff", "#ee1c25"] },
    swe: { name: "Sweden",        cheer: "HEJA SVERIGE!",            c: ["#00568c", "#fecc02", "#003c63"] },
    sui: { name: "Switzerland",   cheer: "HOPP SCHWIIZ!",            c: ["#d1261a", "#ffffff", "#8c150c"] },
    usa: { name: "United States", cheer: "LET'S GO USA!",            c: ["#0a3161", "#ffffff", "#b31942"] }
  };
  const country = () => (Object.prototype.hasOwnProperty.call(COUNTRIES, settings.wjCountry) ? settings.wjCountry : "can");
  const flagUrl = k => new URL("assets/flags/" + k + ".svg", document.baseURI).href;

  // ---------- leaderboard themes (borrowed, not kept) ----------
  // The server works out the player's places on every sync (worker/api.js placesOf) and js/account.js saves them with the login.
  // Best theme first: if someone loses their place, they drop to the next one they still have.
  const RANK_THEMES = {
    grand:    { need: "Be #1 on all five leaderboards at the same time", has: p => p.length === 5 && p.every(x => x === 1) },
    champion: { need: "Be #1 on any one leaderboard",                    has: p => p.includes(1) },
    top5:     { need: "Be in the top 5 on any leaderboard",              has: p => p.some(x => x <= 5) }
  };
  function places() {
    try { const a = JSON.parse(localStorage.getItem("gtp-account") || "null"); return a && a.id && a.places ? Object.values(a.places).filter(n => n >= 1) : []; }
    catch (e) { return []; }
  }
  function rankThemes() { const p = places(); return Object.keys(RANK_THEMES).filter(k => RANK_THEMES[k].has(p)); }

  // ---------- limited-edition themes (claimed once, kept forever) ----------
  const UNLOCK_KEY = "gtp-unlocks";
  function unlocks() { try { const o = JSON.parse(localStorage.getItem(UNLOCK_KEY) || "{}"); return o && typeof o === "object" && !Array.isArray(o) ? o : {}; } catch (e) { return {}; } }
  function hasUnlock(k) { return !!unlocks()[k]; }
  function addUnlock(k) { const o = unlocks(); if (!o[k]) { o[k] = Date.now(); try { localStorage.setItem(UNLOCK_KEY, JSON.stringify(o)); } catch (e) {} } }
  function parseDay(d) { return d ? new Date(/^\d{4}-\d{2}-\d{2}$/.test(d) ? d + "T00:00:00" : d) : null; }   // date-only = local midnight
  function xmasWindow() {
    const c = S.christmas || {}, from = parseDay(c.claimFrom), until = parseDay(c.claimUntil), now = new Date();
    return { from, until, open: (!from || now >= from) && (!until || now < until), over: !!until && now >= until };
  }
  function themeAllowed(k) { return !!THEMES[k] && (!THEMES[k].limited || hasUnlock(k)) && (!RANK_THEMES[k] || rankThemes().includes(k)); }
  function activeTheme() {   // what actually shows: the saved pick, unless it's locked right now (the pick is kept in case it unlocks again)
    const k = settings.theme;
    if (k === "custom" || themeAllowed(k)) return k;
    return (RANK_THEMES[k] && rankThemes()[0]) || "default";
  }
  function hexRgb(h) { h = h.replace("#", ""); if (h.length === 3) h = h.split("").map(c => c + c).join(""); const n = parseInt(h, 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
  function lum(h) { const [r, g, b] = hexRgb(h).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * r + .7152 * g + .0722 * b; }
  function onColor(h) { return lum(h) > .45 ? "#1d1d1d" : "#ffffff"; }
  function mix(a, b, t) { const A = hexRgb(a), B = hexRgb(b); return "#" + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, "0")).join(""); }
  function customTheme(c) {
    const darkBg = lum(c.bg) < .2;
    const panel = darkBg ? mix(c.bg, "#ffffff", .06) : "#ffffff";
    const panelInk = onColor(panel);
    const accent = Math.abs(lum(c.band) - lum(panel)) > .3 ? c.band : panelInk;
    return { bg: c.bg, band: c.band, ink: c.ink, bandInk: onColor(c.band), btn: c.btn, btnInk: onColor(c.btn),
      btnLine: lum(c.btn) > .45 ? "rgba(0,0,0,.35)" : "rgba(255,255,255,.25)", hover: mix(c.btn, c.band, .15),
      panel, panelInk, muted: mix(panelInk, panel, .4), line: mix(panelInk, panel, .7), accent };
  }
  function applyTheme() {
    const key = activeTheme(), ck = country(), c = COUNTRIES[ck], wj = key === "worldjuniors";
    const t = key === "custom" ? customTheme(settings.customTheme) : wj ? Object.assign({}, THEMES[key], { band: c.c[0], accent: c.c[0] }) : THEMES[key];
    const r = document.documentElement.style;
    const map = { light: t.bg, dark: t.band, ink: t.ink, "band-ink": t.bandInk, btn: t.btn, "btn-ink": t.btnInk, "btn-line": t.btnLine,
      hover: t.hover, panel: t.panel, "panel-ink": t.panelInk, muted: t.muted, line: t.line, accent: t.accent };
    for (const k in map) r.setProperty("--" + k, map[k]);
    if (wj) {   // the chosen team's flag, colors and cheer
      r.setProperty("--wj1", c.c[0]); r.setProperty("--wj2", c.c[1]); r.setProperty("--wj3", c.c[2]);
      r.setProperty("--wjflag", `url("${flagUrl(ck)}")`); r.setProperty("--wjcheer", JSON.stringify(c.cheer));
    }
    // each decorated theme has its own block in css/style.css: html.theme-<decor>
    for (const k in THEMES) if (THEMES[k].decor) document.documentElement.classList.toggle("theme-" + THEMES[k].decor, THEMES[k].decor === t.decor);
    // Uses our own setting, not prefers-reduced-motion: low-end PCs often have system animations turned off
    // just for speed, which used to freeze the snow and fireworks on their first frame.
    document.documentElement.classList.toggle("no-theme-anim", !settings.themeAnim);
    setSnow(({
      christmas: { id: "snow" }, winter: { id: "snow-pile", pile: true },
      champion: { id: "gold", colors: ["#ffd45e", "#fff0b8", "#d9a93a"], n: .3 },
      grand: { id: "prism", colors: ["#7fe9ff", "#ff8ae2", "#ffe27a", "#9dffb0", "#ffffff"], n: .45 },
      worldjuniors: { id: "wj-" + ck, colors: c.c, n: .25 }
    })[t.decor]);
    setFireworks(t.decor === "newyears");
  }

  // ---------- fireworks (New Year's theme) ----------
  let fw = null;
  function setFireworks(on) {
    if (!document.body) return;                 // still in <head>: DOMContentLoaded calls applyTheme() again
    if (!on) { if (fw) { fw.stop(); fw = null; } return; }
    if (fw) return;
    const cv = document.createElement("canvas"); cv.className = "snow fireworks"; cv.setAttribute("aria-hidden", "true");
    document.body.appendChild(cv);
    const ctx = cv.getContext("2d"), frozen = !settings.themeAnim;
    const COLORS = ["#ffd24a", "#ff4d8d", "#4de1ff", "#b388ff", "#7dff9b", "#ff8a3d", "#ffffff"];
    let W = 0, H = 0, rockets = [], sparks = [], raf = 0, lt = 0, next = 0;
    const rnd = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.floor(Math.random() * a.length)];
    function launch() {
      const x = rnd(W * .08, W * .92), ty = rnd(H * .12, H * .5);
      rockets.push({ x, y: H + 4, vx: rnd(-.6, .6), vy: -Math.sqrt(2 * .09 * (H - ty)), c: pick(COLORS) });
    }
    function burst(x, y, c) {
      const c2 = Math.random() < .35 ? pick(COLORS) : c, n = Math.round(rnd(46, 72)), sp = rnd(2.2, 3.6), ring = Math.random() < .25;
      for (let i = 0; i < n && sparks.length < 700; i++) {
        const a = (i / n) * 6.283 + rnd(-.08, .08), v = ring ? sp : sp * Math.sqrt(Math.random());
        sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rnd(55, 85), max: 85, c: i % 3 ? c : c2, r: rnd(1.1, 2.1) });
      }
    }
    function size() {
      const d = Math.min(window.devicePixelRatio || 1, 1.5); W = innerWidth; H = innerHeight;
      cv.width = W * d; cv.height = H * d; ctx.setTransform(d, 0, 0, d, 0, 0);
    }
    function step(t) {
      const k = lt ? Math.min((t - lt) / 16.7, 3) : 1; lt = t;   // same speed on 60Hz and 144Hz screens
      if (t > next) { launch(); if (Math.random() < .3) launch(); next = t + rnd(650, 1500); }
      ctx.globalCompositeOperation = "destination-out";            // fade the last frame: leaves glowing trails
      ctx.fillStyle = "rgba(0,0,0," + Math.min(.28 * k, .8) + ")"; ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = "lighter";
      for (let i = rockets.length - 1; i >= 0; i--) {
        const r = rockets[i];
        r.x += r.vx * k; r.y += r.vy * k; r.vy += .09 * k;
        ctx.globalAlpha = 1; ctx.fillStyle = "#fff3c4"; ctx.beginPath(); ctx.arc(r.x, r.y, 1.6, 0, 6.283); ctx.fill();
        if (r.vy >= -.4) { burst(r.x, r.y, r.c); rockets.splice(i, 1); }
      }
      for (let i = sparks.length - 1; i >= 0; i--) {
        const p = sparks[i];
        p.vx *= Math.pow(.975, k); p.vy = p.vy * Math.pow(.975, k) + .045 * k; p.x += p.vx * k; p.y += p.vy * k; p.life -= k;
        if (p.life <= 0) { sparks.splice(i, 1); continue; }
        const f = p.life / p.max;
        ctx.globalAlpha = f > .3 ? 1 : f / .3 * (Math.random() < .85 ? 1 : .2);   // twinkle as they die out
        ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283); ctx.fill();
      }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
      raf = requestAnimationFrame(step);
    }
    function still() {   // animations off: a few frozen bursts instead of an animation
      ctx.clearRect(0, 0, W, H); ctx.globalCompositeOperation = "lighter";
      for (let b = 0; b < 4; b++) {
        const x = W * (.15 + b * .23), y = H * rnd(.15, .35), c = COLORS[b], n = 40;
        for (let i = 0; i < n; i++) { const a = i / n * 6.283, d = 40 * Math.sqrt(Math.random()) + 20;
          ctx.globalAlpha = .55; ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, 1.6, 0, 6.283); ctx.fill(); }
      }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
    }
    const onResize = () => { size(); if (frozen) still(); };
    addEventListener("resize", onResize); size();
    if (frozen) still(); else raf = requestAnimationFrame(step);
    fw = { stop() { cancelAnimationFrame(raf); removeEventListener("resize", onResize); cv.remove(); } };
  }

  // ---------- falling snow (Christmas, Winter) and confetti (Champion, Grand Champion, World Juniors) ----------
  // Easter egg (Winter theme): the longer someone stays, the deeper the snow gets, on the ground and on top of things.
  // Time on the site adds up in sessionStorage, so it carries on from page to page and starts fresh in a new tab.
  const PILE_KEY = "gtp-snow-ms";
  let pileMs = 0, pileAt = Date.now(), pileT = 0;
  try { pileMs = Number(sessionStorage.getItem(PILE_KEY)) || 0; } catch (e) {}
  setInterval(() => {
    const now = Date.now(), d = Math.min(now - pileAt, 2000); pileAt = now;   // the cap skips time the computer was asleep
    if (document.hidden) return;
    pileMs += d; try { sessionStorage.setItem(PILE_KEY, String(Math.round(pileMs))); } catch (e) {}
  }, 1000);
  const pileUp = () => 1 - Math.exp(-pileMs / 15 / 60000);   // 0 to 1, quick at first: about 6% after 1 minute, 28% after 5, 63% after 15, 98% after an hour

  let snow = null;
  function setSnow(o) {   // { id, colors, n, pile }: colors makes it confetti instead of snow, n = how much compared to snow, pile = it builds up
    if (!document.body) return;                 // still in <head>: DOMContentLoaded calls applyTheme() again
    if (snow && (!o || snow.id !== o.id)) { snow.stop(); snow = null; }
    if (!o || snow) return;
    const cv = document.createElement("canvas"); cv.className = "snow"; cv.setAttribute("aria-hidden", "true");
    document.body.appendChild(cv);
    const ctx = cv.getContext("2d"), frozen = !settings.themeAnim;
    let W = 0, H = 0, flakes = [], raf = 0, lt = 0;
    const mk = anyY => ({ x: Math.random() * W, y: anyY ? Math.random() * H : -6, r: .8 + Math.random() * 2.6,
      vy: .35 + Math.random() * .9, ph: Math.random() * 6.28, sw: .3 + Math.random() * .8, o: .45 + Math.random() * .5,
      c: o.colors ? o.colors[Math.floor(Math.random() * o.colors.length)] : "#fff" });
    function draw() {
      ctx.clearRect(0, 0, W, H);
      for (const f of flakes) {
        ctx.globalAlpha = f.o; ctx.fillStyle = f.c;
        if (o.colors) {   // a little rectangle that tumbles as it falls
          ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.ph); ctx.scale(1, .25 + .75 * Math.abs(Math.cos(f.ph * 2.3))); ctx.fillRect(-f.r - 1, -f.r * .7, f.r * 2 + 2, f.r * 1.4); ctx.restore();
        } else { ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 6.283); ctx.fill(); }
      }
      if (o.pile) drawPile();
    }
    // the ground: drifts whose bumps grow with the depth. deep = how high the snow is on average, in pixels
    let deep = 0;
    const drift = x => deep * (1 + .2 * Math.sin(x / 190 + 1) + .13 * Math.sin(x / 83 + 4) + .05 * Math.sin(x / 31));
    function measure() {
      const p = pileUp(); deep = p * Math.min(120, H * .14);
      const r = document.documentElement.style; r.setProperty("--pile", p.toFixed(3)); r.setProperty("--pilepx", Math.round(deep * 1.3) + "px");
    }
    function drawPile() {
      if (deep < .5) return;
      const shape = (k, dx) => { ctx.beginPath(); ctx.moveTo(0, H); for (let x = 0; x <= W + 8; x += 8) ctx.lineTo(x, H - drift(x + dx) * k); ctx.lineTo(W + 8, H); ctx.closePath(); };
      ctx.globalAlpha = 1;
      ctx.fillStyle = "#c3def2"; shape(1.08, 260); ctx.fill();   // a bluer drift behind
      ctx.fillStyle = "#ffffff"; shape(1, 0); ctx.fill();
      ctx.fillStyle = "#e4f2fc"; shape(.45, 90); ctx.fill();
    }
    function size() {
      const d = Math.min(window.devicePixelRatio || 1, 2); W = innerWidth; H = innerHeight;
      cv.width = W * d; cv.height = H * d; ctx.setTransform(d, 0, 0, d, 0, 0);
      const n = Math.round(Math.min(150, W * H / 9000) * (o.n || 1));
      while (flakes.length < n) flakes.push(mk(true)); flakes.length = n;
      if (o.pile) measure();
      draw();
    }
    function step(t) {
      const k = lt ? Math.min((t - lt) / 16.7, 3) : 1; lt = t;   // same speed on 60Hz and 144Hz screens
      for (const f of flakes) {
        f.y += f.vy * (.6 + f.r / 3) * k; f.ph += (.01 + f.sw * .01) * k; f.x += Math.sin(f.ph) * f.sw * .6 * k;
        if (f.y > (o.pile ? H - drift(f.x) + 3 : H + 6)) Object.assign(f, mk(false));
        if (f.x > W + 6) f.x = -6; else if (f.x < -6) f.x = W + 6;
      }
      draw(); raf = requestAnimationFrame(step);
    }
    addEventListener("resize", size); size();
    if (!frozen) raf = requestAnimationFrame(step);   // animations off: snow stays still
    if (o.pile) pileT = setInterval(() => { measure(); if (frozen) draw(); }, 1000);
    snow = { id: o.id, stop() { clearInterval(pileT); ["--pile", "--pilepx"].forEach(k => document.documentElement.style.removeProperty(k)); cancelAnimationFrame(raf); removeEventListener("resize", size); cv.remove(); } };
  }
  applyTheme(); // runs in <head>, before the page paints, so there's no flash of the default colors

  // achievements/stats hook (js/stats.js); harmless if that file isn't loaded
  function track(type, data) { try { if (window.GTPStats) window.GTPStats.event(type, data); } catch (e) {} }

  // ---------- about:blank detection ----------
  function topDoc() { try { return window.top !== window.self && window.top.location.href === "about:blank" ? window.top.document : null; } catch (e) { return null; } }
  const inBlank = !!topDoc();

  // ---------- tab cloak + spinning chip favicon ----------
  let pageTitle = document.title;
  function currentCloak() {
    if (settings.cloak === "custom") return { title: settings.customTitle, icon: settings.customIcon };
    return S.cloaks[settings.cloak] || S.cloaks[0];
  }
  function setIcon(doc, href) {
    doc.querySelectorAll("link[rel~='icon']").forEach(l => l.remove());
    const l = doc.createElement("link"); l.rel = "icon"; l.href = href || "data:,"; doc.head.appendChild(l);
  }
  let spinTimer = null, spinFrame = 0;
  function spin(on) {   // Chrome won't animate a GIF favicon, so swap PNG frames instead
    if (!on) { clearInterval(spinTimer); spinTimer = null; return; }
    if (spinTimer) return;
    spinTimer = setInterval(() => {
      spinFrame = (spinFrame + 1) % 16;
      const l = document.querySelector("link[rel~='icon']");
      if (l) l.href = "assets/chip-frames/" + spinFrame + ".png";
    }, 90);
  }
  function applyCloak() {
    const c = currentCloak();
    const title = c.title || pageTitle;
    const icon = c.title ? (c.icon || "") : "assets/chip-frames/0.png";
    const docs = [document]; const td = topDoc(); if (td) docs.push(td);
    docs.forEach(d => { d.title = title; setIcon(d, icon ? new URL(icon, location.href).href : "data:,"); });
    spin(!c.title && !inBlank);
  }

  // ---------- panic links ----------
  function normUrl(u) { u = (u || "").trim(); if (u && !/^https?:\/\//i.test(u)) u = "https://" + u; return u; }
  function allPanics() {
    const d = S.panic.map((p, i) => ({ key: "d" + i, label: p.label, url: settings.panicOverrides[i] || p.url, def: p.url, i, builtIn: true }));
    const c = settings.customPanics.map((p, i) => ({ key: "c" + i, label: p.label || "Custom " + (i + 1), url: p.url, i, builtIn: false }));
    return d.concat(c);
  }
  function currentPanic() { const all = allPanics(); return all.find(p => p.key === settings.panicSel) || all[0]; }
  function panic() {
    track("panic");
    const url = currentPanic().url;
    try { window.top.location.replace(url); } catch (e) { location.replace(url); }
  }
  function refreshPanicLabels() {
    const p = currentPanic();
    document.querySelectorAll("[data-panic-name]").forEach(e => e.textContent = p.label.toUpperCase());
  }

  // ---------- about:blank ----------
  function openBlank(path) {
    const target = new URL(path || (location.pathname + location.search), location.href).href;
    const w = window.open("about:blank", "_blank");
    if (!w) { toast("Popup blocked — allow popups for this site, then click again."); return; }
    track("blank");
    const d = w.document;
    const c = currentCloak();
    d.title = c.title || "Google Classroom";
    setIcon(d, c.icon || "https://ssl.gstatic.com/classroom/favicon.png");
    d.documentElement.style.height = "100%";
    d.body.style.cssText = "margin:0;height:100%;overflow:hidden;";
    const f = d.createElement("iframe");
    f.src = target;
    f.setAttribute("allow", "fullscreen *; autoplay *; gamepad *; clipboard-write *; pointer-lock *");
    f.setAttribute("allowfullscreen", "");
    f.style.cssText = "border:0;width:100%;height:100%;display:block;";
    d.body.appendChild(f);
  }

  function toast(msg) {
    let t = document.querySelector(".toast");
    if (!t) { t = document.createElement("div"); t.className = "toast"; document.body.appendChild(t); }
    t.textContent = msg; t.style.display = "block";
    clearTimeout(t._h); t._h = setTimeout(() => (t.style.display = "none"), 3500);
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])); }

  // ---------- tiles ----------
  const palettes = [
    ["#ff7a59", "#d63c2f"], ["#ffc93c", "#f08a24"], ["#4cd964", "#1e9e4a"], ["#34c3ff", "#1773d6"],
    ["#a66cff", "#6a2fd6"], ["#ff5fa2", "#c2186b"], ["#2ee6c5", "#0f9c8a"], ["#ffd84a", "#c79a00"],
    ["#5f7cff", "#2c3fb8"], ["#ff8f3d", "#b84d0f"], ["#63e06b", "#2c8f3c"], ["#ff5a5a", "#a51c1c"]
  ];
  function hash(s) { let h = 0; for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h; }
  function grad(g) { const [a, b] = palettes[hash(g.id) % palettes.length]; return `linear-gradient(135deg,${a},${b})`; }
  function thumbHTML(g) {
    if (g.img) return `<img src="${g.img}" alt="" loading="lazy">`;
    const len = g.name.length;
    const size = len <= 6 ? 64 : len <= 10 ? 50 : len <= 16 ? 40 : 32;
    return `<div class="gen" style="background:${grad(g)};font-size:clamp(18px,${size / 18}vw,${size}px)">${g.name}</div>`;
  }
  function starHTML(g, cls) {
    const on = isFav(g.id);
    return `<i class="${cls}${on ? " on" : ""}" data-fav="${g.id}" role="button" aria-pressed="${on}" title="${on ? "Remove from favorites" : "Add to favorites"}">${on ? "★" : "☆"}</i>`;
  }
  function tileHTML(g) {
    return `<a class="tile" href="play.html?g=${encodeURIComponent(g.id)}">
      <div class="thumb">${thumbHTML(g)}${starHTML(g, "tfav")}</div><div class="name">${g.name}</div></a>`;
  }
  function rowHTML(g) {
    const pic = g.img ? `<img src="${g.img}" alt="">` : `<span style="background:${grad(g)}">${g.name.replace(/[^A-Za-z0-9]/g, "").slice(0, 2).toUpperCase()}</span>`;
    return `<a class="mrow" href="play.html?g=${encodeURIComponent(g.id)}" data-name="${g.name.toLowerCase()}">${pic}<b>${g.name}</b>${starHTML(g, "mfav")}</a>`;
  }

  // ---------- favorites + recently played (saved per browser, shared with about:blank tabs) ----------
  const FAV_KEY = "gtp-favs", REC_KEY = "gtp-recent", REC_MAX = 12;
  function readList(k) {   // drops ids of games that were removed from js/games.js
    try { const a = JSON.parse(localStorage.getItem(k) || "[]"); return Array.isArray(a) ? a.filter(id => window.GAMES.some(g => g.id === id)) : []; }
    catch (e) { return []; }
  }
  function writeList(k, a) { try { localStorage.setItem(k, JSON.stringify(a)); } catch (e) {} }
  function favs() { return readList(FAV_KEY); }
  function isFav(id) { return favs().includes(id); }
  function toggleFav(id) {
    const a = favs(), i = a.indexOf(id);
    if (i >= 0) a.splice(i, 1); else a.unshift(id);   // newest favorite first
    writeList(FAV_KEY, a); syncFavUI();
    track("fav");
    return i < 0;
  }
  function recent() { return readList(REC_KEY); }
  function addRecent(id) { writeList(REC_KEY, [id].concat(recent().filter(x => x !== id)).slice(0, REC_MAX)); }
  function clearRecent() { writeList(REC_KEY, []); document.dispatchEvent(new CustomEvent("gtp:recent")); }
  function byIds(ids) { return ids.map(id => window.GAMES.find(g => g.id === id)).filter(Boolean); }
  function syncFavUI() {
    const f = favs();
    document.querySelectorAll("[data-fav]").forEach(b => {
      const on = f.includes(b.dataset.fav);
      b.classList.toggle("on", on); b.setAttribute("aria-pressed", on);
      b.title = on ? "Remove from favorites" : "Add to favorites";
      b.textContent = b.hasAttribute("data-fav-label") ? (on ? "★ FAVORITED" : "☆ FAVORITE") : (on ? "★" : "☆");
    });
    renderFavCat();
    document.dispatchEvent(new CustomEvent("gtp:favs"));
  }
  function renderFavCat() {
    const box = document.getElementById("mfavcat"); if (!box) return;
    const list = byIds(favs());
    box.style.display = list.length ? "" : "none";
    box.innerHTML = list.length ? `<h4>★ FAVORITES</h4>${list.map(rowHTML).join("")}` : "";
  }
  // stars live inside links, so a star click must not open the game
  document.addEventListener("click", e => {
    const b = e.target.closest && e.target.closest("[data-fav]"); if (!b) return;
    e.preventDefault(); e.stopPropagation();
    const g = window.GAMES.find(x => x.id === b.dataset.fav);
    const added = toggleFav(b.dataset.fav);
    if (g) toast(added ? "★ Added " + g.name + " to favorites" : "Removed " + g.name + " from favorites");
  }, true);
  // keep other open tabs (and the about:blank copy) in step
  window.addEventListener("storage", e => {
    if (e.key === FAV_KEY) syncFavUI();
    if (e.key === REC_KEY) document.dispatchEvent(new CustomEvent("gtp:recent"));
    if (e.key === UNLOCK_KEY || e.key === "gtp-account") { applyTheme(); syncThemeUI(); syncPages(); }
  });
  // js/account.js calls this after logging in/out or syncing changes the saved favorites, unlocks and recents
  function refreshSaved() { applyTheme(); syncThemeUI(); syncPages(); syncFavUI(); document.dispatchEvent(new CustomEvent("gtp:recent")); }

  // ---------- panels ----------
  function buildPanels() {
    const cats = window.CATEGORIES.map(c => {
      const list = window.GAMES.filter(g => g.cat === c.key).slice().sort((a, b) => a.name.localeCompare(b.name));
      return list.length ? `<div class="mcat"><h4>${c.title.toUpperCase()}</h4>${list.map(rowHTML).join("")}</div>` : "";
    }).join("");
    const groups = [];   // cloak presets grouped by their "group" field, in first-seen order
    S.cloaks.forEach((c, i) => {
      const name = c.group || "";
      let grp = groups.find(x => x.name === name);
      if (!grp) { grp = { name, items: [] }; groups.push(grp); }
      grp.items.push(`<option value="${i}">${esc(c.name)}</option>`);
    });
    const cloakOpts = groups.map(g => g.name ? `<optgroup label="${esc(g.name)}">${g.items.join("")}</optgroup>` : g.items.join("")).join("")
      + `<option value="custom">Custom…</option>`;

    const wrap = document.createElement("div");
    wrap.innerHTML = `
    <aside class="drawer left" id="menu">
      <div class="dhead"><h3>ALL GAMES <small>(${window.GAMES.length})</small></h3><button class="x" data-close aria-label="Close">×</button></div>
      <input class="msearch" id="msearch" type="search" placeholder="Search games… (favorites show first)" autocomplete="off">
      <a class="mrow home" href="index.html"><span style="background:var(--dark);color:var(--band-ink)">⌂</span><b>Home</b></a>
      <a class="mrow home" href="leaderboard.html"><span style="background:var(--dark);color:var(--band-ink)">🥇</span><b>Leaderboard</b></a>
      <div id="mresults" style="display:none"></div>
      <div id="mlist"><div class="mcat" id="mfavcat" style="display:none"></div>${cats}</div>
      <p class="note" id="mnone" style="display:none">No games found.</p>
    </aside>

    <aside class="drawer right" id="settings">
      <div class="dhead"><h3>SETTINGS</h3><button class="x" data-close aria-label="Close">×</button></div>

      <h4>Account</h4>
      <div id="account-box"></div>

      <h4>Color scheme</h4>
      <select id="theme-sel" aria-label="Color scheme"></select>
      <div id="wj-box" style="display:none">
        <label id="wj-label">🏒 Which team are you cheering for?</label>
        <div class="wj-pick" role="group" aria-labelledby="wj-label">${Object.entries(COUNTRIES).map(([k, x]) =>
          `<button type="button" data-wj="${k}" aria-pressed="false"><img src="assets/flags/${k}.svg" alt="">${x.name}</button>`).join("")}</div>
      </div>
      <div class="note">Some themes are earned on the <a href="leaderboard.html#rewards">leaderboard</a>. They only work while you hold your place.</div>
      <div class="xmas-banner" id="xmas-banner" style="display:none">
        <b>🎄 LIMITED EDITION</b> The Christmas theme can only be claimed until <span data-xmas-last></span>. Claim it and it's yours forever.
        <button class="btn" id="xmas-claim-btn">🎁 CLAIM CHRISTMAS THEME</button>
      </div>
      <div class="redeem">
        <label for="code-in">Redeem a code</label>
        <div class="redeem-row">
          <input type="text" id="code-in" placeholder="Enter code" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="40">
          <button class="btn" id="code-btn">REDEEM</button>
        </div>
        <div class="redeem-msg" id="code-msg" role="status" aria-live="polite"></div>
      </div>
      <div id="theme-custom" class="colors" style="display:none">
        <label>Background <input type="color" data-c="bg"></label>
        <label>Header bands <input type="color" data-c="band"></label>
        <label>Text <input type="color" data-c="ink"></label>
        <label>Buttons <input type="color" data-c="btn"></label>
      </div>

      <label class="acc-check"><input type="checkbox" id="theme-anim"><span>Theme animations<small>Moving snow, confetti, fireworks and twinkling lights. Turn off if the site feels slow or you prefer less motion.</small></span></label>

      <h4>Achievements</h4>
      <div class="note">Earn achievements by playing games, spending time here, and trying things out.</div>
      <div class="row"><a class="btn" href="stats.html">🏆 STATS &amp; ACHIEVEMENTS</a></div>
      <div class="row"><a class="btn" href="leaderboard.html">🥇 LEADERBOARD</a></div>

      <h4>Tab cloak</h4>
      <label for="cloak-sel">Make this tab look like…</label>
      <select id="cloak-sel">${cloakOpts}</select>
      <div class="cloak-prev" id="cloak-prev"><img alt=""><span></span></div>
      <div class="row"><button class="btn" id="cloak-rand">🎲 RANDOM CLOAK</button></div>
      <div id="cloak-custom" style="display:none">
        <label for="cloak-title">Tab title</label><input type="text" id="cloak-title" placeholder="e.g. Assignments">
        <label for="cloak-icon">Icon URL</label><input type="text" id="cloak-icon" placeholder="https://…/favicon.ico">
      </div>
      <div class="note">Saved in this browser and applied on every page, including inside about:blank.</div>

      <h4>Panic button</h4>
      <label for="panic-sel">PANIC and the <b>${S.panicKey}</b> key go to…</label>
      <select id="panic-sel"></select>
      <div class="note">Change any class's link below, or add your own option with a name and link.</div>
      <div id="panic-list"></div>
      <div class="padd">
        <input type="text" id="pa-name" placeholder="Name (e.g. Biology)">
        <input type="text" id="pa-url" placeholder="Link (e.g. https://quizlet.com)">
        <button class="btn" id="pa-add">+ ADD PANIC OPTION</button>
      </div>
      <div class="note">The ${S.panicKey} key works anywhere on the site except while a game has focus (click outside the game first).</div>

      <h4>about:blank</h4>
      <div class="note">Click any ABOUT:BLANK button to open the site in an about:blank tab. Your saves carry over and this tab stays open.</div>
      <div class="row"><button class="btn" id="set-blank">OPEN IN ABOUT:BLANK</button></div>

      <div class="credit">Game files from the Ultimate Game Stash community. All games belong to their creators.</div>
    </aside>
    <div class="drawer-bg" id="drawer-bg"></div>`;
    document.body.appendChild(wrap);

    const $ = id => document.getElementById(id);
    const bg = $("drawer-bg");
    const open = id => { document.querySelectorAll(".drawer").forEach(d => d.classList.toggle("open", d.id === id)); bg.classList.add("open");
      if (id === "menu") setTimeout(() => $("msearch").focus(), 150); };
    const close = () => { document.querySelectorAll(".drawer").forEach(d => d.classList.remove("open")); bg.classList.remove("open"); };
    document.querySelectorAll(".burger").forEach(b => b.addEventListener("click", () => open("menu")));
    document.querySelectorAll(".gear").forEach(b => b.addEventListener("click", () => open("settings")));
    document.querySelectorAll("[data-close]").forEach(b => b.addEventListener("click", close));
    bg.addEventListener("click", close);
    document.addEventListener("keydown", e => { if (e.key === "Escape") close(); });

    // all-games search: one ranked list, favorites that match always come first
    const ms = $("msearch"), mres = $("mresults"), mlist = $("mlist");
    function matchRank(name, q) {
      const n = name.toLowerCase(), squash = s => s.replace(/[^a-z0-9]/g, "");
      if (n.startsWith(q)) return 0;
      if (n.split(/[^a-z0-9]+/).some(w => w.startsWith(q))) return 1;
      if (n.includes(q)) return 2;
      if (squash(n).includes(squash(q))) return 3;                                   // "motox" finds "Moto X3M"
      const words = q.split(/\s+/).filter(Boolean);
      if (words.length > 1 && words.every(w => n.includes(w))) return 4;              // "bowl retro"
      return -1;
    }
    function searchResults(q) {
      const f = favs();
      return window.GAMES.map(g => ({ g, r: matchRank(g.name, q), fav: f.includes(g.id) }))
        .filter(x => x.r >= 0)
        .sort((a, b) => (b.fav - a.fav) || (a.r - b.r) || a.g.name.localeCompare(b.g.name))
        .map(x => x.g);
    }
    function runSearch() {
      const q = ms.value.trim().toLowerCase();
      if (!q) { mres.style.display = "none"; mlist.style.display = ""; $("mnone").style.display = "none"; return; }
      const hits = searchResults(q);
      mlist.style.display = "none";
      mres.style.display = hits.length ? "" : "none";
      mres.innerHTML = hits.length ? `<div class="mcat"><h4>RESULTS (${hits.length})</h4>${hits.map(rowHTML).join("")}</div>` : "";
      $("mnone").style.display = hits.length ? "none" : "";
    }
    ms.addEventListener("input", runSearch);
    ms.addEventListener("keydown", e => {   // Enter opens the top result
      if (e.key !== "Enter") return;
      const first = mres.querySelector(".mrow"); if (first) location.href = first.getAttribute("href");
    });
    document.addEventListener("gtp:favs", () => { if (ms.value.trim()) runSearch(); });
    renderFavCat();

    // theme
    const ts = $("theme-sel"), tc = $("theme-custom");
    tc.querySelectorAll("input").forEach(inp => { inp.value = settings.customTheme[inp.dataset.c]; });
    const updTheme = () => {
      settings.theme = ts.value;
      tc.querySelectorAll("input").forEach(inp => { settings.customTheme[inp.dataset.c] = inp.value; });
      tc.style.display = settings.theme === "custom" ? "grid" : "none";
      save(settings); applyTheme(); track("theme", settings.theme);
    };
    ts.addEventListener("change", () => {
      // starting a custom theme from whatever's showing makes tweaking easier
      if (ts.value === "custom" && settings.theme !== "custom") {
        const t = THEMES[settings.theme] || THEMES.default;
        settings.customTheme = { bg: t.bg, band: t.band, ink: t.ink, btn: t.btn };
        tc.querySelectorAll("input").forEach(inp => { inp.value = settings.customTheme[inp.dataset.c]; });
      }
      updTheme(); syncThemeUI();
    });
    $("wj-box").addEventListener("click", e => {
      const b = e.target.closest("[data-wj]"); if (!b) return;
      settings.wjCountry = b.dataset.wj; save(settings); applyTheme(); syncThemeUI();
    });
    tc.querySelectorAll("input").forEach(inp => inp.addEventListener("input", updTheme));
    tc.style.display = settings.theme === "custom" ? "grid" : "none";
    const ta = $("theme-anim");
    ta.checked = settings.themeAnim;
    ta.addEventListener("change", () => {
      settings.themeAnim = ta.checked; save(settings);
      setSnow(null); setFireworks(false); applyTheme();   // rebuild the canvas in the new mode
    });
    syncThemeUI();
    $("xmas-claim-btn").addEventListener("click", claimXmas);

    // redeem codes
    const ci = $("code-in"), cm = $("code-msg");
    const doRedeem = () => {
      const r = redeemCode(ci.value);
      cm.textContent = r.msg + (r.url ? " " : ""); cm.className = "redeem-msg " + (r.ok ? "ok" : "bad");
      if (r.url) { const a = document.createElement("a"); a.href = r.url; a.textContent = r.link; cm.append(a); }
      if (r.ok) { ci.value = ""; tc.style.display = "none"; }
    };
    $("code-btn").addEventListener("click", doRedeem);
    ci.addEventListener("keydown", e => { if (e.key === "Enter") doRedeem(); });
    ci.addEventListener("input", () => { cm.textContent = ""; cm.className = "redeem-msg"; });

    // cloak
    const sel = $("cloak-sel"), cust = $("cloak-custom"), ti = $("cloak-title"), ic = $("cloak-icon");
    sel.value = String(settings.cloak); ti.value = settings.customTitle; ic.value = settings.customIcon;
    const prev = $("cloak-prev");
    const showPrev = () => {
      const c = currentCloak();
      prev.style.display = c.title ? "" : "none";
      prev.querySelector("span").textContent = c.title || "";
      const img = prev.querySelector("img");
      if (c.icon) { img.src = c.icon; img.style.visibility = ""; } else img.style.visibility = "hidden";
    };
    const updCloak = () => {
      settings.cloak = sel.value === "custom" ? "custom" : Number(sel.value);
      settings.customTitle = ti.value; settings.customIcon = ic.value;
      cust.style.display = settings.cloak === "custom" ? "block" : "none";
      save(settings); applyCloak(); showPrev(); track("cloak", settings.cloak);
    };
    sel.addEventListener("change", updCloak); ti.addEventListener("input", updCloak); ic.addEventListener("input", updCloak);
    $("cloak-rand").addEventListener("click", () => {
      let i; do { i = 1 + Math.floor(Math.random() * (S.cloaks.length - 1)); } while (S.cloaks.length > 2 && i === settings.cloak);
      sel.value = String(i); updCloak(); toast("Tab now looks like " + S.cloaks[i].name);
    });
    showPrev();
    cust.style.display = settings.cloak === "custom" ? "block" : "none";

    // panic links
    const ps = $("panic-sel"), pl = $("panic-list");
    function renderPanics() {
      const all = allPanics();
      if (!all.some(p => p.key === settings.panicSel)) settings.panicSel = "d0";
      ps.innerHTML = all.map(p => `<option value="${p.key}">${esc(p.label)}</option>`).join("");
      ps.value = settings.panicSel;
      pl.innerHTML = all.map(p => p.builtIn
        ? `<div class="prow"><span class="pname">${esc(p.label)}</span>
             <input type="text" data-d="${p.i}" value="${esc(settings.panicOverrides[p.i] || "")}" placeholder="${esc(p.def)}">
             <button class="pbtn" data-reset="${p.i}" title="Reset to default">↺</button></div>`
        : `<div class="prow custom"><input type="text" class="pname" data-cn="${p.i}" value="${esc(p.label)}" placeholder="Name">
             <input type="text" data-cu="${p.i}" value="${esc(p.url)}" placeholder="https://…">
             <button class="pbtn" data-del="${p.i}" title="Remove">×</button></div>`).join("");
      refreshPanicLabels();
    }
    ps.addEventListener("change", () => { settings.panicSel = ps.value; save(settings); refreshPanicLabels(); });
    pl.addEventListener("change", e => {   // save typed links when the box loses focus / Enter
      const t = e.target;
      if (t.dataset.d !== undefined) { const v = normUrl(t.value); if (v) settings.panicOverrides[t.dataset.d] = v; else delete settings.panicOverrides[t.dataset.d]; }
      if (t.dataset.cu !== undefined) { const v = normUrl(t.value); if (v) settings.customPanics[t.dataset.cu].url = v; }
      if (t.dataset.cn !== undefined) settings.customPanics[t.dataset.cn].label = t.value.trim() || "Custom";
      save(settings); renderPanics();
    });
    pl.addEventListener("click", e => {
      const t = e.target;
      if (t.dataset.reset !== undefined) { delete settings.panicOverrides[t.dataset.reset]; save(settings); renderPanics(); }
      if (t.dataset.del !== undefined) {
        const i = Number(t.dataset.del);
        const selIdx = settings.panicSel[0] === "c" ? Number(settings.panicSel.slice(1)) : -1;
        settings.customPanics.splice(i, 1);
        if (selIdx === i) settings.panicSel = "d0"; else if (selIdx > i) settings.panicSel = "c" + (selIdx - 1);
        save(settings); renderPanics();
      }
    });
    $("pa-add").addEventListener("click", () => {
      const name = $("pa-name").value.trim(), url = normUrl($("pa-url").value);
      if (!name || !url) { toast("Give the new panic option a name and a link."); return; }
      settings.customPanics.push({ label: name, url });
      settings.panicSel = "c" + (settings.customPanics.length - 1);   // new option becomes the active one
      $("pa-name").value = ""; $("pa-url").value = "";
      save(settings); renderPanics(); toast("Added “" + name + "” and set it as your panic button.");
    });
    renderPanics();

    $("set-blank").addEventListener("click", () => openBlank());
  }

  // ---------- limited-edition Christmas theme: claim popup + settings banner ----------
  const XMAS_LATER = "gtp-xmas-later";
  const lastDay = w => w.until ? new Date(w.until - 1).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : "";
  function timeLeft(w) {
    if (!w.until) return "";
    const ms = Math.max(0, w.until - Date.now()), d = Math.floor(ms / 864e5), h = Math.floor(ms % 864e5 / 36e5), m = Math.floor(ms % 36e5 / 6e4);
    return d ? `${d} day${d === 1 ? "" : "s"}, ${h} hour${h === 1 ? "" : "s"}` : h ? `${h} hour${h === 1 ? "" : "s"}, ${m} min` : `${m} min`;
  }
  function syncThemeUI() {
    const w = xmasWindow(), canClaim = w.open && !hasUnlock("christmas");
    const b = document.getElementById("xmas-banner"); if (b) b.style.display = canClaim ? "" : "none";
    document.querySelectorAll("[data-xmas-last]").forEach(e => e.textContent = lastDay(w) || "the holidays are over");
    const ts = document.getElementById("theme-sel");
    if (ts) {
      ts.innerHTML = Object.entries(THEMES).filter(([k]) => themeAllowed(k))
        .map(([k, t]) => `<option value="${k}">${t.name}</option>`).join("") + `<option value="custom">Custom…</option>`;
      ts.value = activeTheme();
      document.getElementById("wj-box").style.display = activeTheme() === "worldjuniors" ? "" : "none";
      document.querySelectorAll("[data-wj]").forEach(b => b.setAttribute("aria-pressed", b.dataset.wj === country()));
      document.getElementById("theme-custom").style.display = activeTheme() === "custom" ? "grid" : "none";
    }
  }
  const plainName = k => THEMES[k].name.replace(/^[^A-Za-z]+/, "").replace(/\s*\(.*\)$/, "");   // "🔑 Legacy (Code Reward)" → "Legacy"
  function useTheme(k) {   // leaderboard.html: switch to a leaderboard theme
    if (!themeAllowed(k)) return false;
    settings.theme = k; save(settings); applyTheme(); syncThemeUI(); track("theme", k);
    return true;
  }
  function rankNews(had) {   // js/account.js, after a sync: say so if the player gained or lost a leaderboard theme
    const now = rankThemes(), gained = now.find(k => !had.includes(k));   // best one first
    if (gained) toast(`${gained === "top5" ? "🏅 You're in the top 5!" : gained === "champion" ? "🏆 You're #1 on a leaderboard!" : "👑 You're #1 on every leaderboard!"} The ${plainName(gained)} theme is unlocked in ⚙ Settings while you hold your place.`);
    else if (had.includes(settings.theme) && !now.includes(settings.theme)) toast(`You lost your leaderboard place, so the ${plainName(settings.theme)} theme is locked until you win it back.`);
    else return false;
    return true;
  }
  function claimXmas() {
    if (!hasUnlock("christmas")) {
      if (!xmasWindow().open) { toast("Sorry — the Christmas theme can't be claimed anymore."); return; }
      addUnlock("christmas");
    }
    settings.theme = "christmas"; save(settings); applyTheme(); syncThemeUI();
    const m = document.querySelector(".xmas-modal"); if (m) m.remove();
    toast("🎄 Christmas theme claimed! It's yours forever — switch themes anytime in ⚙ Settings.");
    track("claim", "christmas"); track("theme", "christmas");
  }
  // ---------- redeem codes (codes live in js/config.js; rewards are kept forever in gtp-unlocks) ----------
  const PAGES = { weather: { name: "Weather Channel", url: "weather.html", icon: "📺", home: "wx-app" },
    news: { name: "Local News", url: "news.html", icon: "📰", home: "nw-app" },
    calculator: { name: "Calculator", url: "calculator.html", icon: "🧮", home: "ca-app" } };   // pages a code can unlock (saved as "page:<key>"); home = an id only that page has
  function syncPages() {   // top bar + All Games links, only for unlocked pages
    document.querySelectorAll("[data-page]").forEach(e => e.remove());
    for (const [k, p] of Object.entries(PAGES)) {
      if (!hasUnlock("page:" + k)) continue;
      const spacer = document.querySelector(".topbar .spacer"), lead = document.getElementById("mresults");
      if (spacer && !document.getElementById(p.home)) spacer.insertAdjacentHTML("afterend", `<a class="tbtn wx-link" data-page="${k}" href="${p.url}" aria-label="${p.name}">${p.icon}<span class="lbl"> ${p.name.toUpperCase()}</span></a>`);
      if (lead) lead.insertAdjacentHTML("beforebegin", `<a class="mrow home" data-page="${k}" href="${p.url}"><span style="background:var(--dark);color:var(--band-ink)">${p.icon}</span><b>${p.name}</b></a>`);
    }
    document.dispatchEvent(new CustomEvent("gtp:unlocks"));
  }
  function redeemCode(raw) {
    const code = String(raw || "").replace(/\s+/g, "").toUpperCase();
    if (!code) return { ok: false, msg: "Type a code first." };
    const codes = S.codes || {};
    const key = Object.keys(codes).find(k => k.replace(/\s+/g, "").toUpperCase() === code);
    const reward = key && codes[key];
    if (reward && PAGES[reward.page]) {
      const p = PAGES[reward.page], had = hasUnlock("page:" + reward.page);
      addUnlock("page:" + reward.page); addUnlock("code:" + code); syncPages();
      track("claim", "page:" + reward.page);
      return { ok: true, url: p.url, link: "Open " + p.name, msg: had ? `Already redeemed. ${p.name} is in the top bar.` : `Code redeemed! ${p.name} is now in the top bar.` };
    }
    if (!reward || !THEMES[reward.theme]) return { ok: false, msg: "That code isn't valid. Check the spelling and try again." };
    const k = reward.theme, name = plainName(k);
    const had = hasUnlock(k);
    addUnlock(k); addUnlock("code:" + code);
    settings.theme = k; save(settings); applyTheme(); syncThemeUI();
    track("claim", k); track("theme", k);
    return { ok: true, msg: had ? `Already redeemed — switched back to the ${name} theme.`
                                : `Code redeemed! The ${name} theme is now yours forever. ${k === "worldjuniors" ? "Pick your team above." : "Switch anytime in Color scheme."}` };
  }

  function xmasPopup() {
    const w = xmasWindow();
    if (!w.open || hasUnlock("christmas") || document.getElementById("game")) return;   // never interrupt a game
    let later = 0; try { later = Number(localStorage.getItem(XMAS_LATER)) || 0; } catch (e) {}
    if (Date.now() - later < 6 * 36e5) return;   // "Maybe later" hides it for 6 hours
    const m = document.createElement("div");
    m.className = "xmas-modal";
    m.innerHTML = `
      <div class="xmas-card" role="dialog" aria-modal="true" aria-labelledby="xm-title">
        <div class="xm-flakes" aria-hidden="true"></div>
        <button class="xm-x" aria-label="Close">×</button>
        <div class="xm-badge">★ LIMITED EDITION ★</div>
        <div class="xm-trees" aria-hidden="true"><i></i><i></i><i></i></div>
        <h2 id="xm-title">CHRISTMAS THEME</h2>
        <p>Red &amp; green colors, falling snow, and Christmas trees all over the site.</p>
        <p class="xm-time">Only claimable until <b>${esc(lastDay(w))}</b>${w.until ? ` — <span class="xm-left">${timeLeft(w)}</span> left` : ""}.<br>
          Claim it now and you keep it <b>forever</b>, even after the holidays.</p>
        <div class="xm-btns"><button class="btn xm-claim">🎁 CLAIM IT</button><button class="btn xm-later">MAYBE LATER</button></div>
      </div>`;
    document.body.appendChild(m);
    const later_ = () => { try { localStorage.setItem(XMAS_LATER, String(Date.now())); } catch (e) {} m.remove(); clearInterval(tick); };
    const tick = setInterval(() => { const s = m.querySelector(".xm-left"); if (!document.body.contains(m)) clearInterval(tick); else if (s) s.textContent = timeLeft(xmasWindow()); }, 30000);
    m.querySelector(".xm-claim").addEventListener("click", () => { clearInterval(tick); claimXmas(); });
    m.querySelector(".xm-later").addEventListener("click", later_);
    m.querySelector(".xm-x").addEventListener("click", later_);
    m.addEventListener("click", e => { if (e.target === m) later_(); });
    document.addEventListener("keydown", function k(e) { if (e.key === "Escape" && document.body.contains(m)) { later_(); document.removeEventListener("keydown", k); } });
    setTimeout(() => m.querySelector(".xm-claim").focus(), 50);
  }

  // ---------- wire up ----------
  document.addEventListener("keydown", e => {
    const tag = (e.target.tagName || "").toLowerCase();
    if (tag === "input" || tag === "textarea" || tag === "select") return;
    if (e.key === S.panicKey) panic();
  });

  document.addEventListener("DOMContentLoaded", () => {
    pageTitle = document.title;
    applyTheme();   // again now that <body> exists, for the snow
    buildPanels();
    syncPages();
    applyCloak();
    setTimeout(xmasPopup, 900);
    document.querySelectorAll("[data-blank]").forEach(b => {
      if (inBlank) { b.style.display = "none"; return; }   // already in about:blank
      b.addEventListener("click", e => { e.preventDefault(); openBlank(); });
    });
    document.querySelectorAll("[data-panic]").forEach(b => b.addEventListener("click", e => { e.preventDefault(); panic(); }));
    refreshPanicLabels();
    const tb = document.querySelector(".topbar");
    if (tb && tb.dataset.solid !== "always") {
      const f = () => tb.classList.toggle("solid", window.scrollY > 20);
      window.addEventListener("scroll", f); f();
    }
  });

  window.GTP = { openBlank, panic, toast, tileHTML, inBlank, applyCloak, esc, grad,
    favs, isFav, toggleFav, recent, addRecent, clearRecent, byIds, syncFavUI,
    THEMES, RANK_THEMES, rankThemes, rankNews, activeTheme, useTheme, unlocks, hasUnlock, refreshSaved, xmasWindow, claimXmas, redeemCode };
})();
