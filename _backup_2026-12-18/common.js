// Shared code: color themes, tab cloak, about:blank, panic links, all-games menu, settings panel, game tiles.
(function () {
  const S = window.SITE;
  const KEY = "gtp-settings";
  const defaults = {
    cloak: 0, customTitle: "", customIcon: "",
    panicSel: "d0", panicOverrides: {}, customPanics: [],
    theme: "default", customTheme: { bg: "#4a86e8", band: "#1c4587", ink: "#1d1d1d", btn: "#ffffff" }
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
    sunset:   { name: "Sunset",         bg: "#ffb26b", band: "#6a2c70", ink: "#2b1630", bandInk: "#ffffff", btn: "#fff8f0", btnInk: "#2b1630", btnLine: "rgba(43,22,48,.3)", hover: "#ffe3c7", panel: "#fff8f0", panelInk: "#2b1630", muted: "#6d5470", line: "#e6c9b0", accent: "#6a2c70" }
  };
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
    const t = settings.theme === "custom" ? customTheme(settings.customTheme) : (THEMES[settings.theme] || THEMES.default);
    const r = document.documentElement.style;
    const map = { light: t.bg, dark: t.band, ink: t.ink, "band-ink": t.bandInk, btn: t.btn, "btn-ink": t.btnInk, "btn-line": t.btnLine,
      hover: t.hover, panel: t.panel, "panel-ink": t.panelInk, muted: t.muted, line: t.line, accent: t.accent };
    for (const k in map) r.setProperty("--" + k, map[k]);
  }
  applyTheme(); // runs in <head>, before the page paints, so there's no flash of the default colors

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
  function tileHTML(g) {
    return `<a class="tile" href="play.html?g=${encodeURIComponent(g.id)}">
      <div class="thumb">${thumbHTML(g)}</div><div class="name">${g.name}</div></a>`;
  }
  function rowHTML(g) {
    const pic = g.img ? `<img src="${g.img}" alt="">` : `<span style="background:${grad(g)}">${g.name.replace(/[^A-Za-z0-9]/g, "").slice(0, 2).toUpperCase()}</span>`;
    return `<a class="mrow" href="play.html?g=${encodeURIComponent(g.id)}" data-name="${g.name.toLowerCase()}">${pic}<b>${g.name}</b></a>`;
  }

  // ---------- panels ----------
  function buildPanels() {
    const cats = window.CATEGORIES.map(c => {
      const list = window.GAMES.filter(g => g.cat === c.key).slice().sort((a, b) => a.name.localeCompare(b.name));
      return list.length ? `<div class="mcat"><h4>${c.title.toUpperCase()}</h4>${list.map(rowHTML).join("")}</div>` : "";
    }).join("");
    const cloakOpts = S.cloaks.map((c, i) => `<option value="${i}">${c.name}</option>`).join("") + `<option value="custom">Custom…</option>`;
    const themeOpts = Object.entries(THEMES).map(([k, t]) => `<option value="${k}">${t.name}</option>`).join("") + `<option value="custom">Custom…</option>`;

    const wrap = document.createElement("div");
    wrap.innerHTML = `
    <aside class="drawer left" id="menu">
      <div class="dhead"><h3>ALL GAMES <small>(${window.GAMES.length})</small></h3><button class="x" data-close aria-label="Close">×</button></div>
      <input class="msearch" id="msearch" type="search" placeholder="Search games…" autocomplete="off">
      <a class="mrow home" href="index.html"><span style="background:var(--dark);color:var(--band-ink)">⌂</span><b>Home</b></a>
      <div id="mlist">${cats}</div>
      <p class="note" id="mnone" style="display:none">No games found.</p>
    </aside>

    <aside class="drawer right" id="settings">
      <div class="dhead"><h3>SETTINGS</h3><button class="x" data-close aria-label="Close">×</button></div>

      <h4>Color scheme</h4>
      <select id="theme-sel" aria-label="Color scheme">${themeOpts}</select>
      <div id="theme-custom" class="colors" style="display:none">
        <label>Background <input type="color" data-c="bg"></label>
        <label>Header bands <input type="color" data-c="band"></label>
        <label>Text <input type="color" data-c="ink"></label>
        <label>Buttons <input type="color" data-c="btn"></label>
      </div>

      <h4>Tab cloak</h4>
      <label for="cloak-sel">Make this tab look like…</label>
      <select id="cloak-sel">${cloakOpts}</select>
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

    // all-games search
    const ms = $("msearch");
    ms.addEventListener("input", () => {
      const q = ms.value.trim().toLowerCase(); let any = false;
      document.querySelectorAll("#mlist .mcat").forEach(c => {
        let n = 0;
        c.querySelectorAll(".mrow").forEach(r => { const hit = !q || r.dataset.name.includes(q); r.style.display = hit ? "" : "none"; if (hit) n++; });
        c.style.display = n ? "" : "none"; if (n) any = true;
      });
      $("mnone").style.display = any ? "none" : "";
    });

    // theme
    const ts = $("theme-sel"), tc = $("theme-custom");
    ts.value = settings.theme;
    tc.querySelectorAll("input").forEach(inp => { inp.value = settings.customTheme[inp.dataset.c]; });
    const updTheme = () => {
      settings.theme = ts.value;
      tc.querySelectorAll("input").forEach(inp => { settings.customTheme[inp.dataset.c] = inp.value; });
      tc.style.display = settings.theme === "custom" ? "grid" : "none";
      save(settings); applyTheme();
    };
    ts.addEventListener("change", () => {
      // starting a custom theme from whatever's showing makes tweaking easier
      if (ts.value === "custom" && settings.theme !== "custom") {
        const t = THEMES[settings.theme] || THEMES.default;
        settings.customTheme = { bg: t.bg, band: t.band, ink: t.ink, btn: t.btn };
        tc.querySelectorAll("input").forEach(inp => { inp.value = settings.customTheme[inp.dataset.c]; });
      }
      updTheme();
    });
    tc.querySelectorAll("input").forEach(inp => inp.addEventListener("input", updTheme));
    tc.style.display = settings.theme === "custom" ? "grid" : "none";

    // cloak
    const sel = $("cloak-sel"), cust = $("cloak-custom"), ti = $("cloak-title"), ic = $("cloak-icon");
    sel.value = String(settings.cloak); ti.value = settings.customTitle; ic.value = settings.customIcon;
    const updCloak = () => {
      settings.cloak = sel.value === "custom" ? "custom" : Number(sel.value);
      settings.customTitle = ti.value; settings.customIcon = ic.value;
      cust.style.display = settings.cloak === "custom" ? "block" : "none";
      save(settings); applyCloak();
    };
    sel.addEventListener("change", updCloak); ti.addEventListener("input", updCloak); ic.addEventListener("input", updCloak);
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

  // ---------- wire up ----------
  document.addEventListener("keydown", e => {
    const tag = (e.target.tagName || "").toLowerCase();
    if (tag === "input" || tag === "textarea" || tag === "select") return;
    if (e.key === S.panicKey) panic();
  });

  document.addEventListener("DOMContentLoaded", () => {
    pageTitle = document.title;
    buildPanels();
    applyCloak();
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

  window.GTP = { openBlank, panic, toast, tileHTML, inBlank, applyCloak };
})();
