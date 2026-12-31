// Calculator page (calculator.html), unlocked with a code that has `page: "calculator"` in js/config.js.
// The math itself is in js/calc-core.js, which needs math.js. Both are only downloaded once the page is unlocked.
(function () {
  const $ = id => document.getElementById(id), esc = GTP.esc, $$ = q => [...document.querySelectorAll(q)];
  const KEY = "gtp-calculator";
  const MATHJS = "https://cdn.jsdelivr.net/npm/mathjs@15.3.0/lib/browser/math.js", MATHJS_HASH = "sha384-qtAdBaDwtTIu+MqA2/KmdKO8QZsTcH/aH3PMA6yXY+87YNAFQ6OlnRj7VgrvS+QN";

  $$(".short-name").forEach(e => e.textContent = SITE.shortName);
  document.title = "Calculator - " + SITE.shortName;

  let st = { tab: "calc", deg: true, gdeg: false, hist: [], rows: ["x^2 - 4"], op: "solve" };   // saved in this browser
  try { const s = JSON.parse(localStorage.getItem(KEY) || "null"); if (s && Array.isArray(s.hist) && Array.isArray(s.rows)) st = Object.assign(st, s); } catch (e) {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) {} };

  // ---------- unlocking and loading ----------
  let C = null, starting = false;
  const script = (src, hash) => new Promise((ok, no) => { const s = document.createElement("script"); s.src = src; if (hash) { s.integrity = hash; s.crossOrigin = "anonymous"; } s.onload = ok; s.onerror = no; document.head.appendChild(s); });
  function show() {
    const on = GTP.hasUnlock("page:calculator");
    $("ca-locked").style.display = on ? "none" : ""; $("ca-app").style.display = on ? "" : "none";
    if (!on || starting) return;
    starting = true;
    script(MATHJS, MATHJS_HASH).then(() => script("js/calc-core.js")).then(() => { C = window.GTPMath; start(); }, () => { $("ca-fail").style.display = ""; });
  }
  $("ca-open-settings").addEventListener("click", () => document.querySelector(".gear").click());

  const why = e => (e && e.friendly ? e.message : "I couldn't work that out. Check how it's typed.");
  const nice = s => C.html(s);

  function start() {
    $$("[data-tab]").forEach(b => b.addEventListener("click", () => { st.tab = b.dataset.tab; save(); tabs(); }));
    $("ca-deg").addEventListener("click", () => { const k = st.tab === "graph" ? "gdeg" : "deg"; st[k] = !st[k]; save(); tabs(); live(); readRows(); });
    calcTab(); graphTab(); algebraTab(); toolsTab(); tabs();
  }
  function tabs() {
    $$("[data-tab]").forEach(b => { const on = b.dataset.tab === st.tab; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); });
    $$("[data-pane]").forEach(p => (p.style.display = p.dataset.pane === st.tab ? "" : "none"));
    $("ca-deg").textContent = (st.tab === "graph" ? st.gdeg : st.deg) ?   /* graphs have their own setting: sin(x) in degrees looks flat */ "DEGREES" : "RADIANS"; $("ca-deg").style.display = st.tab === "tools" ? "none" : "";
    if (st.tab === "graph") size();
    if (st.tab === "calc" && matchMedia("(hover: hover)").matches) $("ca-in").focus();
  }

  // ---------- calculate ----------
  let scope = {}, names, fns, live = () => {};
  function calcTab() {
    const M = window.math, inp = $("ca-in");
    names = new Set(["ans"]); fns = new Set();
    const opts = () => ({ deg: st.deg, units: true, names, fns, graph: true });   // graph: so (-8)^(1/3) is -2

    function show1(v, src) {   // → [main text, other ways to write it]
      if (typeof v === "function") return ["Saved", ""];
      if (typeof v === "boolean") return [v ? "True" : "False", ""];
      if (typeof v === "number") {
        if (/sin|cos|tan|sec|csc|cot|π|pi/i.test(src) && Math.abs(v) < 1e-14) v = 0;
        if (Number.isNaN(v)) return ["Undefined", ""];
        if (!Number.isFinite(v)) return [/\/|÷|tan|sec|csc|cot|log|ln/.test(src) ? "Undefined" : "Too big to show", ""];
        const e = C.exact(v); return [C.num(v), e && e !== src.replace(/\s/g, "") ? e : ""];
      }
      if (v && v.isComplex) {
        const r = Math.abs(v.re) < 1e-14 ? 0 : v.re, i = Math.abs(v.im) < 1e-14 ? 0 : v.im; if (!i) return show1(r, src);
        const t = Math.abs(i) === 1 ? "i" : C.num(Math.abs(i)) + "i", x = !r && C.exact(Math.abs(i)); return [(r ? C.num(r) + (i < 0 ? " - " : " + ") : i < 0 ? "-" : "") + t, x && x.includes("√") ? (i < 0 ? "-" : "") + x.replace("√", "i√") : ""];
      }
      if (v && v.isResultSet) return show1(v.entries[v.entries.length - 1], src);
      return [M.format(v, { precision: 12 }), ""];
    }
    function work(src, keep) {   // keep: false for the preview while typing, so nothing gets saved
      const text = src.trim(), fd = /^([A-Za-z])\s*\(\s*([a-z](?:\s*,\s*[a-z])*)\s*\)\s*=(?!=)(.+)$/.exec(text), as = /^([A-Za-z]\w*)\s*=(?!=)\s*(.+)$/.exec(text);
      const tan = u => (typeof u === "number" && Math.abs(Math.cos(u)) < 1e-15 ? NaN : M.tan(u)), sc = new Map([...Object.entries(scope), ["tan", tan]]);
      if (fd) {
        if (/^[eEi]$/.test(fd[1])) throw C.bad(`${fd[1]} already means something. Pick another letter.`);
        const args = fd[2].split(/\s*,\s*/), body = C.parse(fd[3], { deg: st.deg, names, fns }), code = body.compile(), held = { ...scope };
        const f = (...a) => { const m = new Map([...Object.entries(held), ["tan", tan]]); args.forEach((n, k) => m.set(n, a[k])); return code.evaluate(m); };
        if (keep) { scope[fd[1]] = f; fns.add(fd[1]); names.delete(fd[1]); }
        return { a: `${fd[1]}(${args.join(", ")}) saved`, b: "", v: null };
      }
      if (as && !/[=<>]/.test(as[2])) {
        const n = as[1]; if (/^(e|i|pi|ans|to|in|mod)$/.test(n) || typeof M[n] === "function") throw C.bad(`${n} already means something. Pick another name.`);
        let node = null; try { node = C.parse(as[2], opts()); } catch (e) { if (!e.friendly) throw e; throw e; }
        const free = C.varsOf(node).filter(x => !(x in scope) && !M.Unit.isValuelessUnit(x));
        if (!free.length && !(n.length === 1 && C.varsOf(node).includes(n) && !(n in scope))) {
          const v = node.compile().evaluate(sc), [a, b] = show1(v, as[2]);
          if (keep) { scope[n] = v; fns.delete(n); if (n.length > 1) names.add(n); }
          return { a: `${n} = ${a}`, b, v };
        }
      }
      if (/[=<>]/.test(C.clean(text).replace(/==/g, ""))) { const r = C.solve(text, "", st.deg); return { a: r.lines.join("   "), b: "", v: null }; }
      const node = C.parse(text, opts());
      if (C.varsOf(node).some(x => !(x in scope) && !M.Unit.isValuelessUnit(x))) return { a: C.simplify(text).lines[0], b: "", v: null };
      let v; try { v = node.compile().evaluate(sc); } catch (e) { throw C.bad(/units|dimension/i.test(e.message) ? "Those don't go together. Check the units or sizes." : why(e)); }
      const [a, b] = show1(v, text); return { a, b, v };
    }
    live = () => {
      const s = inp.value; $("ca-live").textContent = ""; if (!s.trim() || /^-?[\d.]+$/.test(s.trim())) return;
      try { const r = work(s, false); $("ca-live").innerHTML = "= " + nice(r.a); } catch (e) {}   // half-typed: say nothing until they press =
    };
    const draw = () => {
      $("ca-hist").innerHTML = st.hist.length ? st.hist.map(h => `<div class="ca-item"><button type="button" class="ca-exp" data-put="${esc(h.q)}" title="Use this again">${nice(h.q)}</button>
        <button type="button" class="ca-ans${h.bad ? " bad" : ""}" data-put="${h.bad ? esc(h.q) : esc(h.put || h.a)}" title="Use this answer">${h.bad ? esc(h.a) : nice(h.a)}${h.b ? `<small>${nice(h.b)}</small>` : ""}</button></div>`).join("") : `<p class="sp-note">Your answers show up here.</p>`;
      $("ca-hist").scrollTop = 1e6;
    };
    const insert = t => { const a = inp.selectionStart ?? inp.value.length, b = inp.selectionEnd ?? a; inp.setRangeText(t, a, b, "end"); if (matchMedia("(hover: hover)").matches) inp.focus(); live(); };
    const run = () => {
      const q = inp.value.trim(); if (!q) return; let h;
      try { const r = work(q, true); if (r.v !== null && typeof r.v !== "function") scope.ans = r.v; h = { q, a: r.a, b: r.b, put: r.v !== null ? r.a.replace(/^\w+ = /, "").replace(" × 10^", "*10^") : r.a }; inp.value = ""; } catch (e) { h = { q, a: why(e), bad: 1 }; }
      if (h.bad && st.hist.length && st.hist[st.hist.length - 1].bad) st.hist.pop();
      st.hist = st.hist.concat(h).slice(-40); save(); draw(); live();
    };
    const last = [...st.hist].reverse().find(h => !h.bad && h.put && Number.isFinite(Number(h.put))); if (last) scope.ans = Number(last.put);

    // each key: what it shows, then what it types (if different)
    const KEYS = [["sin", "sin("], ["cos", "cos("], ["tan", "tan("], ["(", "("], [")", ")"], ["⌫", "DEL"], ["AC", "AC"],
      ["sin⁻¹", "asin("], ["cos⁻¹", "acos("], ["tan⁻¹", "atan("], ["7", "7"], ["8", "8"], ["9", "9"], ["÷", "÷"],
      ["√", "√("], ["x²", "^2"], ["xʸ", "^"], ["4", "4"], ["5", "5"], ["6", "6"], ["×", "×"],
      ["log", "log("], ["ln", "ln("], ["n!", "!"], ["1", "1"], ["2", "2"], ["3", "3"], ["−", "-"],
      ["π", "π"], ["e", "e"], ["%", "%"], ["0", "0"], [".", "."], ["=", "="], ["+", "+"],
      ["x", "x"], ["y", "y"], ["|x|", "abs("], ["a/b", "/"], [",", ","], ["ANS", "ans"], ["CLEAR ALL", "ALL"]];
    const NAME = { DEL: "Delete", AC: "Clear the line", ALL: "Clear all answers and saved letters", "^2": "Squared", "^": "To the power of", "!": "Factorial", "√(": "Square root", "=": "Equals" };
    $("ca-keys").innerHTML = KEYS.map(([l, t]) => `<button type="button" class="btn${/^[\d.]$/.test(l) ? " num" : t === "=" ? " eq" : ""}${l.length > 5 ? " tiny" : ""}" data-k="${esc(t)}"${NAME[t] ? ` aria-label="${NAME[t]}"` : ""}>${l}</button>`).join("");
    $("ca-keys").addEventListener("click", e => {
      const b = e.target.closest("[data-k]"); if (!b) return; const k = b.dataset.k;
      if (k === "=") run(); else if (k === "AC") { inp.value = ""; live(); }
      else if (k === "ALL") { st.hist = []; scope = {}; names = new Set(["ans"]); fns = new Set(); save(); inp.value = ""; draw(); live(); }
      else if (k === "DEL") { const a = inp.selectionStart, z = inp.selectionEnd; if (a === z && a) { const m = /(?:[a-z]+\(|ans)$/.exec(inp.value.slice(0, a)); inp.setRangeText("", a - (m ? m[0].length : 1), a, "end"); } else inp.setRangeText("", a, z, "end"); live(); }
      else insert(!inp.value && /^(\^|\^2|!|%|[÷×+/])$/.test(k) && scope.ans !== undefined ? "ans" + k : k);   // "+ 5" right after an answer carries on from it
    });
    $("ca-hist").addEventListener("click", e => { const b = e.target.closest("[data-put]"); if (b) insert(b.dataset.put); });
    $("ca-form").addEventListener("submit", e => { e.preventDefault(); run(); });
    inp.addEventListener("input", live);
    inp.addEventListener("keydown", e => { if (e.key === "ArrowUp" && !inp.value && st.hist.length) { e.preventDefault(); inp.value = st.hist[st.hist.length - 1].q; live(); } });
    draw();
  }

  // ---------- graph ----------
  const COLORS = ["#d6336c", "#1c7ed6", "#2b8a3e", "#e8590c", "#7048e8", "#0c8599", "#a07000", "#868e96"], MAXROWS = 8;
  const HOME = { x: 0, y: 0, w: 20 };   // center, and how many units across
  let view = { ...HOME }, items = [], W = 0, H = 0, marks = [], hover = null, later = 0, readRows = () => {}, size = () => {}, addRow = () => {};
  function readRow(text) {   // → { kind: "fn", f } or { kind: "area", f, sign, strict }
    const o = { deg: st.gdeg, graph: true }, s = C.clean(text).replace(/==/g, "="), m = s.match(/<=|>=|[<>=]/g) || [];
    if (m.length > 1) throw C.bad("Use one = or inequality sign.");
    const check = (n, ok) => { const x = C.varsOf(n).filter(v => !ok.includes(v)); if (x.length) throw C.bad(`Only x and y can be graphed, so swap ${x.join(", ")} for a number.`); };
    if (!m.length) { const n = C.parse(s, o); if (C.varsOf(n).includes("y")) throw C.bad("Add an equals sign, like x + y = 4."); check(n, ["x"]); return { kind: "fn", f: C.compile(n, "x") }; }
    const [l, r] = s.split(m[0]);
    if (m[0] === "=" && /^\s*(y|[a-z]\s*\(\s*x\s*\))\s*$/.test(l)) { const n = C.parse(r, o); if (!C.varsOf(n).includes("y")) { check(n, ["x"]); return { kind: "fn", f: C.compile(n, "x") }; } }
    const a = C.parse(l, o), b = C.parse(r, o); check(a, ["x", "y"]); check(b, ["x", "y"]);
    const fa = C.compile(a, "x", "y"), fb = C.compile(b, "x", "y");
    if (!C.varsOf(a).length && !C.varsOf(b).length) throw C.bad("Use x or y in there somewhere.");
    return { kind: "area", f: (x, y) => fa(x, y) - fb(x, y), sign: m[0] === "=" ? 0 : m[0][0] === ">" ? 1 : -1, strict: m[0].length === 1 && m[0] !== "=" };
  }
  function graphTab() {
    const cv = $("ca-cv"), ctx = cv.getContext("2d"), box = $("ca-rows");
    const scale = () => W / view.w, X = x => W / 2 + (x - view.x) * scale(), Y = y => H / 2 - (y - view.y) * scale(), ux = p => view.x + (p - W / 2) / scale(), uy = p => view.y - (p - H / 2) / scale();
    const drawRows = () => {
      box.innerHTML = st.rows.map((r, i) => `<div class="ca-row"><i style="background:${COLORS[i]}"></i><input type="text" data-row="${i}" value="${esc(r)}" aria-label="Equation ${i + 1}" maxlength="200" spellcheck="false" autocapitalize="off"><button type="button" class="pbtn" data-del="${i}" aria-label="Remove equation ${i + 1}">×</button><small></small></div>`).join("");
      $("ca-add").style.display = st.rows.length >= MAXROWS ? "none" : "";
    };
    readRows = () => {
      items = st.rows.map((t, i) => { const em = box.children[i] && box.children[i].querySelector("small"); if (em) em.textContent = ""; if (!t.trim()) return null; try { return { ...readRow(t), color: COLORS[i], text: t }; } catch (e) { if (em) em.textContent = why(e); return null; } });
      hover = null; paint(); table();
    };
    addRow = t => { const e = st.rows.findIndex(r => !r.trim()); if (e >= 0) st.rows[e] = t; else if (st.rows.length < MAXROWS) st.rows.push(t); else st.rows[MAXROWS - 1] = t; save(); drawRows(); readRows(); };
    box.addEventListener("input", e => { if (e.target.dataset.row) { st.rows[e.target.dataset.row] = e.target.value; save(); readRows(); } });
    box.addEventListener("click", e => { const b = e.target.closest("[data-del]"); if (!b) return; st.rows.splice(Number(b.dataset.del), 1); if (!st.rows.length) st.rows = [""]; save(); drawRows(); readRows(); });
    box.addEventListener("keydown", e => { if (e.key === "Enter") $("ca-add").click(); });
    $("ca-add").addEventListener("click", () => { if (st.rows.length >= MAXROWS) return; st.rows.push(""); save(); drawRows(); readRows(); box.lastElementChild.querySelector("input").focus(); });

    size = () => {
      const r = cv.parentElement.getBoundingClientRect(); if (!r.width) return; const d = Math.min(devicePixelRatio || 1, 2);
      W = r.width; H = r.height; cv.width = W * d; cv.height = H * d; ctx.setTransform(d, 0, 0, d, 0, 0); paint();
    };
    addEventListener("resize", () => { if (st.tab === "graph") size(); });

    function step(px) { const u = px / scale(), p = 10 ** Math.floor(Math.log10(u)), m = u / p; return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p; }
    const lab = v => (Math.abs(v) >= 1e6 || (v && Math.abs(v) < 1e-4) ? Number(v.toPrecision(6)).toExponential() : String(Number(v.toPrecision(8)))).replace("-", "−");
    let raf = 0;
    function paint() { cancelAnimationFrame(raf); raf = requestAnimationFrame(render); clearTimeout(later); marks = []; later = setTimeout(points, 180); }
    function render() {
      if (!W) return; const css = getComputedStyle($("ca-cv").closest(".spanel")), bg = css.getPropertyValue("--panel"), ink = css.getPropertyValue("--panel-ink"), line = css.getPropertyValue("--line");
      ctx.globalAlpha = 1; ctx.setLineDash([]); ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
      const s = step(70), x0 = ux(0), x1 = ux(W), y0 = uy(H), y1 = uy(0);
      ctx.lineWidth = 1; ctx.strokeStyle = line; ctx.globalAlpha = .55; ctx.beginPath();
      for (let k = Math.ceil(x0 / s); k * s <= x1; k++) { const p = Math.round(X(k * s)) + .5; ctx.moveTo(p, 0); ctx.lineTo(p, H); }
      for (let k = Math.ceil(y0 / s); k * s <= y1; k++) { const p = Math.round(Y(k * s)) + .5; ctx.moveTo(0, p); ctx.lineTo(W, p); }
      ctx.stroke(); ctx.globalAlpha = 1; ctx.strokeStyle = ink; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(X(0), 0); ctx.lineTo(X(0), H); ctx.moveTo(0, Y(0)); ctx.lineTo(W, Y(0)); ctx.stroke();
      for (const it of items) if (it) (it.kind === "fn" ? curve : region)(it);
      ctx.setLineDash([]); ctx.font = "12px Roboto, Arial, sans-serif"; ctx.lineWidth = 3; ctx.strokeStyle = bg; ctx.fillStyle = ink;
      const put = (t, x, y) => { ctx.strokeText(t, x, y); ctx.fillText(t, x, y); }, ax = Math.min(Math.max(X(0), 34), W - 4), ay = Math.min(Math.max(Y(0), 0), H - 18);
      ctx.textAlign = "center"; ctx.textBaseline = "top"; for (let k = Math.ceil(x0 / s); k * s <= x1; k++) if (k) put(lab(k * s), X(k * s), ay + 4);
      ctx.textAlign = "right"; ctx.textBaseline = "middle"; for (let k = Math.ceil(y0 / s); k * s <= y1; k++) if (k) put(lab(k * s), ax - 5, Y(k * s));
      ctx.lineWidth = 2; for (const m of marks) dot(m.x, m.y, m.color, 4, bg);
      if (hover) dot(hover.x, hover.y, hover.color, 6, bg);
    }
    function dot(x, y, c, r, bg) { ctx.beginPath(); ctx.arc(X(x), Y(y), r, 0, 6.283); ctx.fillStyle = c; ctx.fill(); ctx.strokeStyle = bg; ctx.stroke(); }
    function curve(it) {
      ctx.strokeStyle = it.color; ctx.lineWidth = 2.5; ctx.lineJoin = "round"; ctx.beginPath(); let pen = false, px = 0, py = 0;
      const cl = v => Math.max(-1e5, Math.min(1e5, v));
      for (let p = -1; p <= W + 1; p += .5) {
        const x = ux(p), y = it.f(x); if (!Number.isFinite(y)) { pen = false; continue; }
        const q = cl(Y(y));
        if (pen && Math.abs(q - py) > H) { const m = Y(it.f((px + x) / 2)); if (!(m >= Math.min(q, py) && m <= Math.max(q, py))) pen = false; }   // jumps through infinity, like tan
        if (pen) ctx.lineTo(p, q); else ctx.moveTo(p, q); pen = true; px = x; py = q;
      }
      ctx.stroke();
    }
    function region(it) {   // equations with x and y: look for where the two sides swap which is bigger, square by square
      const g = 5, nx = Math.ceil(W / g) + 1, ny = Math.ceil(H / g) + 1, v = new Float64Array(nx * ny);
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) v[j * nx + i] = it.f(ux(i * g), uy(j * g)) || 0;
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (v[j * nx + i] === 0 && !Number.isFinite(it.f(ux(i * g), uy(j * g)))) v[j * nx + i] = NaN;
      if (it.sign) { ctx.fillStyle = it.color; ctx.globalAlpha = .2; for (let j = 0; j < ny; j++) { let from = -1; for (let i = 0; i <= nx; i++) { const on = i < nx && v[j * nx + i] * it.sign > 0; if (on && from < 0) from = i; if (!on && from >= 0) { ctx.fillRect((from - .5) * g, (j - .5) * g, (i - from) * g, g); from = -1; } } } ctx.globalAlpha = 1; }
      ctx.strokeStyle = it.color; ctx.lineWidth = 2.5; ctx.lineCap = "round"; ctx.beginPath();
      for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
        const a = v[j * nx + i], b = v[j * nx + i + 1], c = v[(j + 1) * nx + i + 1], d = v[(j + 1) * nx + i], big = Math.max(Math.abs(a), Math.abs(b), Math.abs(c), Math.abs(d)); if (!(big < Infinity)) continue;
        if (it.strict && (i + j) % 4 > 1) continue;   // dashed edge: the line itself isn't included
        const cut = [], z = (p, q, x0, y0, x1, y1) => { if ((p >= 0) !== (q >= 0)) { const t = p / (p - q); cut.push([(x0 + (x1 - x0) * t) * g, (y0 + (y1 - y0) * t) * g]); } };
        z(a, b, i, j, i + 1, j); z(b, c, i + 1, j, i + 1, j + 1); z(c, d, i + 1, j + 1, i, j + 1); z(d, a, i, j + 1, i, j);
        if (cut.length) { const m = Math.abs(it.f(ux((cut[0][0] + cut[1][0]) / 2), uy((cut[0][1] + cut[1][1]) / 2))); if (!(m <= big)) continue; }   // a jump through infinity isn't part of the curve
        for (let k = 0; k + 1 < cut.length; k += 2) { ctx.moveTo(...cut[k]); ctx.lineTo(...cut[k + 1]); }
      }
      ctx.stroke(); ctx.lineCap = "butt";
    }
    const xy = (x, y) => { const f = v => { const e = C.exact(v); return Number(v.toPrecision(5)) === v || !e ? C.num(v, 5) : e; }; return `(${f(x)}, ${f(y)})`; };
    function points() {   // zeros, turning points and crossings that are in view
      const a = ux(0), b = ux(W), fn = items.filter(i => i && i.kind === "fn"), out = [], tidy = v => (Math.abs(v) < 1e-9 * view.w ? 0 : v); marks = [];
      const seen = y => y >= uy(H) && y <= uy(0);
      const near = (f, x) => { const g = 10 ** (6 - Math.floor(Math.log10(view.w))), r = Math.round(x * g) / g; return Math.abs(f(r) - f(x)) < 1e-9 * (1 + Math.abs(f(x))) ? r : x; };   // turning points only settle to about 8 digits
      for (const it of fn) {
        const f = it.f, zero = f(a + (b - a) * .317) === 0 && f(a + (b - a) * .631) === 0 ? [] : C.scan(f, a, b, 900, 12), turn = [];
        const n = 500, h = (b - a) / n; let p = f(a), q = f(a + h);
        for (let i = 2; i <= n && turn.length < 10; i++) { const r = f(a + h * i), l = a + h * (i - 2); const hi = q > p && q >= r, lo = q < p && q <= r;
          if ((hi || lo) && r !== q) { const x = tidy(near(f, C.low(hi ? t => -f(t) : f, l, l + 2 * h))), y = tidy(f(x)); if (Number.isFinite(y) && Math.abs(y - q) < Math.abs(uy(0) - uy(H))) turn.push([hi ? "Peak" : "Lowest point", x, Number(y.toPrecision(12))]); } p = q; q = r; }
        const y0 = f(0), li = [];
        if (zero.length) li.push(["Crosses the x-axis", zero.map(x => xy(x, 0))]);
        if (Number.isFinite(y0)) li.push(["Crosses the y-axis", [xy(0, tidy(y0))]]);
        for (const k of ["Peak", "Lowest point"]) { const t = turn.filter(t => t[0] === k); if (t.length) li.push([k + (t.length > 1 ? "s" : ""), t.map(t => xy(t[1], t[2]))]); }
        zero.forEach(x => marks.push({ x, y: 0, color: it.color })); turn.forEach(t => seen(t[2]) && marks.push({ x: t[1], y: t[2], color: it.color }));
        if (li.length) out.push(`<h4><i style="background:${it.color}"></i>${nice(it.text)}</h4>` + li.map(([k, v]) => `<p>${k}: <b>${v.map(nice).join(", ")}</b></p>`).join(""));
      }
      for (let i = 0; i < fn.length; i++) for (let j = i + 1; j < fn.length; j++) {
        const d = x => fn[i].f(x) - fn[j].f(x); if (d(a + (b - a) * .317) === 0 && d(a + (b - a) * .631) === 0) continue;
        const xs = C.scan(d, a, b, 900, 10); if (!xs.length) continue; xs.forEach(x => marks.push({ x, y: fn[i].f(x), color: fn[i].color }));
        out.push(`<h4><i style="background:${fn[i].color}"></i><i style="background:${fn[j].color}"></i>These meet at</h4><p><b>${xs.map(x => nice(xy(x, tidy(fn[i].f(x))))).join(", ")}</b></p>`);
      }
      $("ca-points").innerHTML = out.length ? out.join("") + `<p class="sp-note">Only what's in view is listed.</p>` : ""; render();
    }
    function table() {
      let a = NaN, d = NaN; try { a = C.compile(C.parse($("ca-t0").value))(); d = C.compile(C.parse($("ca-t1").value))(); } catch (e) {}
      const fn = items.filter(i => i && i.kind === "fn");
      if (!fn.length) { $("ca-tbl").innerHTML = `<p class="sp-note">Add an equation like y = 2x + 1 first.</p>`; return; }
      if (!Number.isFinite(a + d) || !d) { $("ca-tbl").innerHTML = `<p class="sp-note">Type a number in both boxes.</p>`; return; }
      $("ca-tbl").innerHTML = `<table><tr><th>x</th>${fn.map(f => `<th><i style="background:${f.color}"></i>${nice(f.text)}</th>`).join("")}</tr>${Array.from({ length: 11 }, (_, k) => { const x = Number((a + d * k).toPrecision(12)); return `<tr><td>${nice(C.num(x, 8))}</td>${fn.map(f => { const y = f.f(x); return `<td>${Number.isFinite(y) ? nice(C.num(Math.abs(y) < 1e-14 ? 0 : y, 8)) : "undefined"}</td>`; }).join("")}</tr>`; }).join("")}</table>`;
    }
    $("ca-t0").addEventListener("input", table); $("ca-t1").addEventListener("input", table);

    // moving around
    const zoom = (k, px, py) => { const w = Math.min(1e7, Math.max(1e-5, view.w * k)), x = ux(px), y = uy(py); view.w = w; view.x = x - (px - W / 2) / scale(); view.y = y + (py - H / 2) / scale(); hover = null; $("ca-trace").textContent = ""; paint(); };
    $$("[data-zoom]").forEach(b => b.addEventListener("click", () => { const k = Number(b.dataset.zoom); if (k) zoom(k, W / 2, H / 2); else { view = { ...HOME }; paint(); } }));
    const spot = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    cv.addEventListener("wheel", e => { e.preventDefault(); zoom(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * .004), ...spot(e)); }, { passive: false });
    const touch = new Map();
    cv.addEventListener("pointerdown", e => { cv.setPointerCapture(e.pointerId); touch.set(e.pointerId, spot(e)); });
    ["pointerup", "pointercancel"].forEach(t => cv.addEventListener(t, e => { touch.delete(e.pointerId); if (e.pointerType === "touch") trace(...spot(e)); }));
    cv.addEventListener("pointermove", e => {
      const old = touch.get(e.pointerId), now = spot(e); if (!old) { trace(...now); return; }
      if (touch.size === 1) { view.x -= (now[0] - old[0]) / scale(); view.y += (now[1] - old[1]) / scale(); hover = null; $("ca-trace").textContent = ""; paint(); }
      else { const o = [...touch.entries()].find(([k]) => k !== e.pointerId)[1], d = p => Math.hypot(p[0] - o[0], p[1] - o[1]) || 1; zoom(d(old) / d(now), (now[0] + o[0]) / 2, (now[1] + o[1]) / 2); }
      touch.set(e.pointerId, now);
    });
    cv.addEventListener("pointerleave", () => { hover = null; $("ca-trace").textContent = ""; render(); });
    function trace(px, py) {
      const snap = marks.find(m => Math.hypot(X(m.x) - px, Y(m.y) - py) < 10); let best = snap || null, bd = 40;
      if (!best) for (const it of items) if (it && it.kind === "fn") { const x = ux(px), y = it.f(x), d = Math.abs(Y(y) - py); if (d < bd) { bd = d; best = { x, y, color: it.color }; } }
      hover = best; $("ca-trace").innerHTML = best ? (snap ? nice(xy(best.x, best.y)) : nice(`x = ${C.num(best.x, 4)}, y = ${C.num(best.y, 5)}`)) : ""; render();
    }
    drawRows(); readRows();
  }

  // ---------- algebra ----------
  const OPS = {
    solve: ["Solve an equation or inequality. For a system, put each equation on its own line.", "x^2 - 5x + 6 = 0", "Solve for"],
    simplify: ["Combine like terms and cancel fractions.", "3x + 2(x - 4) - x"], expand: ["Multiply out the brackets.", "(x + 3)(x - 5)"], factor: ["Break it into pieces that multiply together. A plain number gives its prime factors.", "x^2 + 5x + 6"],
    derivative: ["Find the slope formula. Always in radians.", "x^3 + 2x", "Letter"], integral: ["Find the antiderivative. Fill in From and To for the area between them. Always in radians.", "x^2 + 1", "Letter"]
  };
  function algebraTab() {
    const q = $("ca-q"), out = $("ca-out");
    const pick = () => {
      const o = OPS[st.op] || OPS[st.op = "solve"]; $$("[data-op]").forEach(b => { const on = b.dataset.op === st.op; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); });
      $("ca-ophelp").textContent = o[0]; q.placeholder = o[1]; $("ca-go").textContent = st.op === "integral" ? "FIND INTEGRAL" : st.op === "derivative" ? "FIND DERIVATIVE" : st.op.toUpperCase();
      $("ca-vbox").style.display = o[2] ? "" : "none"; $("ca-vname").textContent = o[2] || ""; $$("[data-int]").forEach(e => (e.style.display = st.op === "integral" ? "" : "none")); out.innerHTML = "";
    };
    $("ca-ops").addEventListener("click", e => { const b = e.target.closest("[data-op]"); if (b) { st.op = b.dataset.op; save(); pick(); if (q.value.trim()) go(); } });
    function go() {
      if (!q.value.trim()) q.value = q.placeholder;   // empty: show how it works with the example
      const t = q.value, v = $("ca-v").value.trim();
      try {
        const r = st.op === "solve" ? C.solve(t, v, st.deg) : st.op === "derivative" ? C.derivative(t, v) : st.op === "integral" ? C.integral(t, v, $("ca-from").value, $("ca-to").value) : C[st.op](t);
        out.innerHTML = r.lines.map(l => `<div class="ca-big">${nice(l)}</div>`).join("") + (r.note ? `<p class="sp-note">${nice(r.note)}</p>` : "") + (r.steps && r.steps.length ? `<h4>Steps</h4><ol class="ca-steps">${r.steps.map(s => `<li>${nice(s)}</li>`).join("")}</ol>` : "");
      } catch (e) { out.innerHTML = `<p class="ca-err">${esc(why(e))}</p>`; }
    }
    $("ca-alg").addEventListener("submit", e => { e.preventDefault(); go(); });
    q.addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey && st.op !== "solve" || e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); go(); } });
    $("ca-graphit").addEventListener("click", () => {
      const L = q.value.split(/\n|;/).map(s => s.trim()).filter(Boolean); if (!L.length) return;
      for (const l of L) { const m = /^([^=<>]+)=([^=<>]+)$/.exec(l); if (st.op === "solve" && m && !/y/.test(l) && /x/.test(l) && L.length === 1) { addRow(m[1].trim()); addRow(m[2].trim()); } else addRow(l); }   // one-letter equation: graph both sides, they meet at the answer
      st.tab = "graph"; save(); tabs();
    });
    pick();
  }

  // ---------- more tools ----------
  const UNITS = {
    Length: { inches: "inch", feet: "foot", yards: "yard", miles: "mile", millimeters: "mm", centimeters: "cm", meters: "m", kilometers: "km" },
    Weight: { ounces: "ounce", pounds: "poundmass", "tons (US)": "ton", grams: "g", kilograms: "kg", milligrams: "mg", "metric tons": "tonne" },
    Volume: { teaspoons: "teaspoon", tablespoons: "tablespoon", "fluid ounces": "fluidounce", cups: "cup", pints: "pint", quarts: "quart", gallons: "gallon", milliliters: "ml", liters: "l" },
    Temperature: { Fahrenheit: "degF", Celsius: "degC", Kelvin: "K" },
    Speed: { "miles per hour": "mile/hour", "kilometers per hour": "km/hour", "feet per second": "foot/s", "meters per second": "m/s" },
    Area: { "square inches": "inch^2", "square feet": "foot^2", acres: "acre", "square miles": "mile^2", "square meters": "m^2", hectares: "hectare", "square kilometers": "km^2" },
    Time: { seconds: "s", minutes: "minute", hours: "hour", days: "day", weeks: "week" },
    Angle: { degrees: "deg", radians: "rad" },
    Data: { bytes: "B", kilobytes: "kB", megabytes: "MB", gigabytes: "GB", terabytes: "TB" }
  };
  function toolsTab() {
    const list = rows => `<dl class="ca-dl">${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${nice(v)}</dd></div>`).join("")}</dl>`, words = s => s.split(/[\s,;]+/).filter(Boolean), err = m => `<p class="ca-err">${esc(m)}</p>`;
    const stats = () => {
      const w = words($("ca-st").value), a = w.map(Number); if (!w.length) { $("ca-stout").innerHTML = ""; return; }
      const no = w[a.findIndex(x => !Number.isFinite(x))]; if (no) { $("ca-stout").innerHTML = err(`"${no}" isn't a number.`); return; }
      a.sort((x, y) => x - y); const n = a.length, sum = a.reduce((s, x) => s + x, 0), mean = sum / n, med = l => (l.length ? (l[(l.length - 1) >> 1] + l[l.length >> 1]) / 2 : NaN), sq = a.reduce((s, x) => s + (x - mean) ** 2, 0);
      const c = new Map(); a.forEach(x => c.set(x, (c.get(x) || 0) + 1)); const top = Math.max(...c.values()), half = n >> 1, f = v => C.num(v, 10);
      const q1 = n > 1 ? med(a.slice(0, half)) : a[0], q3 = n > 1 ? med(a.slice(n - half)) : a[0];
      $("ca-stout").innerHTML = list([["Count", f(n)], ["Sum", f(sum)], ["Mean (average)", f(mean)], ["Median", f(med(a))], ["Mode", top === 1 ? "none" : [...c].filter(x => x[1] === top).map(x => f(x[0])).join(", ")], ["Range", f(a[n - 1] - a[0])],
        ["Minimum", f(a[0])], ["Q1", f(q1)], ["Q3", f(q3)], ["Maximum", f(a[n - 1])], ["IQR", f(q3 - q1)], ["Std. deviation (sample)", n > 1 ? f(Math.sqrt(sq / (n - 1))) : "needs 2 numbers"], ["Std. deviation (population)", f(Math.sqrt(sq / n))]]);
    };
    $("ca-st").addEventListener("input", stats);
    $("ca-nt").addEventListener("input", () => {
      const w = words($("ca-nt").value), o = $("ca-ntout"); if (!w.length) { o.innerHTML = ""; return; }
      if (w.some(x => !/^\d{1,12}$/.test(x) || !Number(x))) { o.innerHTML = err("Use whole numbers from 1 up to 12 digits."); return; }
      const a = w.map(BigInt);
      if (a.length === 1) {
        const n = Number(a[0]), lo = [], hi = []; for (let k = 1; k * k <= n; k++) if (n % k === 0) { lo.push(k); if (k * k !== n) hi.unshift(n / k); } const all = lo.concat(hi);
        o.innerHTML = list([["Prime factors", C.primes(a[0])], ["Prime number?", all.length === 2 ? "Yes" : "No"], [`Factors (${all.length})`, all.join(", ")]]);
      } else { const g = a.reduce((x, y) => C.gcd(x, y)), l = a.reduce((x, y) => x / C.gcd(x, y) * y); o.innerHTML = list([["Greatest common factor", "" + g], ["Least common multiple", "" + l]].concat(a.slice(0, 8).map(x => ["" + x, C.primes(x)]))); }
    });
    const cat = $("ca-ucat"), from = $("ca-ufrom"), to = $("ca-uto"), conv = () => {
      const o = $("ca-uout"); let x = NaN; try { x = C.compile(C.parse($("ca-uval").value))(); } catch (e) {}
      if (!Number.isFinite(x)) { o.textContent = "Type a number to convert."; return; }
      o.innerHTML = nice(`= ${C.num(window.math.unit(x, from.value).toNumber(to.value), 8)} ${to.options[to.selectedIndex].textContent}`);
    };
    const fill = () => { const h = Object.entries(UNITS[cat.value]).map(([n, u]) => `<option value="${u}">${n}</option>`).join(""); from.innerHTML = to.innerHTML = h; to.selectedIndex = 1; conv(); };
    cat.innerHTML = Object.keys(UNITS).map(k => `<option>${k}</option>`).join(""); cat.addEventListener("change", fill); [from, to].forEach(s => s.addEventListener("change", conv)); $("ca-uval").addEventListener("input", conv);
    $("ca-uswap").addEventListener("click", () => { [from.value, to.value] = [to.value, from.value]; conv(); }); fill();
  }

  document.addEventListener("gtp:unlocks", show);   // code redeemed, or an account synced
  if (document.readyState !== "loading" && GTP.hasUnlock("page:calculator")) show();
})();
