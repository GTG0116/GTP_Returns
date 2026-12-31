// The calculator's math (calculator.html): reading what people type, exact algebra, solving, calculus. No page code in here.
// math.js does the parsing, numbers, units and matrices. Polynomials are worked out here with exact fractions, so answers come out like a textbook's.
window.GTPMath = (function () {
  const M = window.math;
  const bad = m => { const e = new Error(m); e.friendly = true; return e; };

  // US kitchen measures. math.js uses rounded metric spoons, which makes a cup 15.8 tablespoons instead of 16
  for (const [u, ml] of [["teaspoon", 3785.411784 / 768], ["tablespoon", 3785.411784 / 256], ["fluidounce", 3785.411784 / 128], ["cup", 3785.411784 / 16], ["pint", 3785.411784 / 8], ["quart", 3785.411784 / 4], ["gallon", 3785.411784]])
    M.createUnit(u, { definition: M.unit(ml, "ml"), aliases: [u + "s"].concat({ teaspoon: "tsp", tablespoon: "tbsp", gallon: "gal" }[u] || []) }, { override: true });

  // ---------- reading what people type ----------
  const ALIAS = { arcsin: "asin", arccos: "acos", arctan: "atan", ln: "ln", nCr: "combinations", nPr: "permutations", ncr: "combinations", npr: "permutations", root: "root" };
  const WORDS = new Set(["pi", "tau", "to", "in", "mod", "true", "false", "Infinity"]);
  const TRIG = ["sin", "cos", "tan", "sec", "csc", "cot"], ATRIG = ["asin", "acos", "atan"];
  const SUP = { "⁰": 0, "¹": 1, "²": 2, "³": 3, "⁴": 4, "⁵": 5, "⁶": 6, "⁷": 7, "⁸": 8, "⁹": 9 };
  const isFn = (w, o) => w.length > 1 && !WORDS.has(w) && (w in ALIAS || typeof M[w] === "function") || !!(o.fns && o.fns.has(w));

  function clean(s) {
    return s.replace(/[×·∙]/g, "*").replace(/÷/g, "/").replace(/[−–—]/g, "-").replace(/π/g, " pi ").replace(/√/g, " sqrt ").replace(/∞/g, " Infinity ").replace(/°/g, " deg ")
      .replace(/≤/g, "<=").replace(/≥/g, ">=").replace(/\*\*/g, "^").replace(/[⁰¹²³⁴-⁹]+/g, m => "^" + [...m].map(c => SUP[c]).join("")).replace(/%\s*of\b/gi, "/100*").replace(/(\d),(?=\d{3}(\D|$))(?![^(\[]*[)\]])/g, "$1");
  }
  // "2xy sin^2 x" → "2 x y (sin(x))^2": splits letters into separate variables, adds the brackets people leave out
  function prep(src, o = {}) {
    const s = clean(src), T = s.match(/\d+\.?\d*(?:[eE][+-]?\d+)?|\.\d+(?:[eE][+-]?\d+)?|log10|log2|atan2|[A-Za-z]+|<=|>=|[^\s]/g) || [];
    let i = 0, bars = 0;
    const out = [], num = t => /^[\d.]/.test(t || ""), word = t => /^[A-Za-z]/.test(t || "");
    function group() {   // the "( ... )" starting at T[i], prepared
      let d = 0, j = i; do { if (T[j] === "(") d++; if (T[j] === ")") d--; j++; } while (j < T.length && d > 0);
      if (d) throw bad("A bracket is missing somewhere.");
      const r = prep(T.slice(i + 1, j - 1).join(" "), o); i = j; return "(" + r + ")";
    }
    function arg() {   // after a function name: brackets, or a short piece like 2x or x^2
      if (T[i] === "(") return group();
      let a = ""; if (T[i] === "-") { a = "-"; i++; }
      if (word(T[i]) && isFn(T[i], o)) { const f = T[i++]; return "(" + a + call(f) + ")"; }
      let got = false;
      if (num(T[i])) { a += T[i++]; got = true; }
      if (word(T[i]) && !isFn(T[i], o) && T[i] !== "to" && T[i] !== "in" && T[i] !== "mod") { a += " " + letters(T[i++]); got = true; }
      else if (!got && T[i] === "|") { throw bad("Put brackets around what the function applies to."); }
      if (!got) throw bad("A function needs something after it, like sin(30).");
      if (T[i] === "^" && num(T[i + 1])) { a += "^" + T[i + 1]; i += 2; }
      return "(" + a + ")";
    }
    function call(w) {
      const f = ALIAS[w] || w;
      if (T[i] === "^") {
        if (T[i + 1] === "-" && T[i + 2] === "1" && TRIG.includes(f)) { i += 3; return "a" + f + arg(); }
        if (num(T[i + 1])) { const p = T[i + 1]; i += 2; return "(" + f + arg() + ")^" + p; }
      }
      return f + arg();
    }
    function letters(w) {
      if (w.length === 1 || WORDS.has(w) || (o.names && o.names.has(w))) return w;
      if (o.units && M.Unit.isValuelessUnit(w)) return w;
      return [...w].join(" ");
    }
    while (i < T.length) {
      const t = T[i++];
      if (t === "|") { const p = out[out.length - 1]; if (!bars || p === undefined || /[-+*/^(,=<>]$/.test(p)) { bars++; out.push("abs("); } else { bars--; out.push(")"); } continue; }
      if (!word(t)) { out.push(t); continue; }
      if (isFn(t, o)) { out.push(call(t)); continue; }
      let cut = 0;   // "xsin(x)": letters stuck to the front of a function
      for (let k = 1; k < t.length - 1 && !cut; k++) if (T[i] === "(" && !WORDS.has(t) && isFn(t.slice(k), o)) cut = k;
      if (cut) { out.push(letters(t.slice(0, cut)), call(t.slice(cut))); continue; }
      const l = letters(t);
      if (T[i] === "(" && t !== "to" && t !== "in" && t !== "mod") { const p = l.split(" "); p.push("(" + p.pop() + ")"); out.push(p.join(" ")); }   // x(x+1) multiplies
      else out.push(l);
    }
    if (bars) throw bad("An absolute value bar | is missing.");
    return out.join(" ").replace(/([<>]) =/g, "$1=");
  }

  const fn = (n, ...a) => new M.FunctionNode(new M.SymbolNode(n), a);
  const con = v => new M.ConstantNode(v), sym = n => new M.SymbolNode(n);
  const op = (c, f, ...a) => new M.OperatorNode(c, f, a);
  function parse(src, o = {}) {   // o: { deg, units, names, fns, graph }
    if (!String(src).trim()) throw bad("Type something first.");
    src = String(src); const open = src.split("(").length - src.split(")").length; if (open > 0) src += ")".repeat(open);   // "sin(30" is fine: close it for them
    let node; const text = prep(src, o);
    try { node = M.parse(text); } catch (e) {
      throw bad(/parenthes/i.test(e.message) ? "A bracket is missing somewhere." : /left hand side/i.test(e.message) ? "That equals sign isn't in the right place." : "I couldn't read that. Check for a missing number, sign or bracket.");
    }
    return node.transform(n => {
      if (n.isFunctionNode && n.fn && n.fn.isSymbolNode) {
        const f = n.fn.name, a = n.args;
        if (f === "ln") return fn("log", ...a);
        if (f === "log") return a.length === 1 ? fn("log10", a[0]) : n;
        if (f === "root") return fn("nthRoot", ...a);
        if (o.deg && TRIG.includes(f)) return fn(f, op("/", "divide", op("*", "multiply", new M.ParenthesisNode(a[0]), sym("pi")), con(180)));
        if (o.deg && ATRIG.includes(f)) return new M.ParenthesisNode(op("/", "divide", op("*", "multiply", n, con(180)), sym("pi")));
      }
      if (o.graph && n.isOperatorNode && n.fn === "pow") {   // x^(1/3) is a real curve on the left side too
        let e = n.args[1]; while (e.isParenthesisNode) e = e.content;
        if (e.isOperatorNode && e.fn === "divide" && e.args.every(c => c.isConstantNode) && e.args[1].value % 2 === 1 && e.args[1].value > 1) return op("^", "pow", fn("nthRoot", n.args[0], e.args[1]), e.args[0]);
      }
      return n;
    });
  }
  const CONST = new Set(["pi", "e", "i", "tau", "phi", "Infinity", "true", "false"]);
  function varsOf(node) {
    const s = new Set();
    node.traverse((n, path, parent) => { if (n.isSymbolNode && !CONST.has(n.name) && !(parent && parent.isFunctionNode && path === "fn")) s.add(n.name); });
    return [...s].sort();
  }
  const real = v => typeof v === "number" ? v : v && v.isComplex && Math.abs(v.im) < 1e-12 * (1 + Math.abs(v.re)) ? v.re : typeof v === "boolean" ? NaN : v && typeof v.valueOf() === "number" ? v.valueOf() : NaN;
  const tan = u => typeof u === "number" && Math.abs(Math.cos(u)) < 1e-15 ? NaN : M.tan(u);
  function compile(node, ...names) {
    const c = node.compile(), sc = new Map([["tan", tan]]);
    return (...v) => { names.forEach((n, k) => sc.set(n, v[k])); try { return real(c.evaluate(sc)); } catch (e) { return NaN; } };
  }

  // ---------- numbers as text ----------
  function num(v, digits = 12) {
    if (!Number.isFinite(v)) return v === Infinity ? "∞" : v === -Infinity ? "-∞" : "undefined";
    if (Number.isSafeInteger(v) && Math.abs(v) < 1e15) return String(v);
    const a = Math.abs(v);
    if (a >= 1e15 || a < 1e-6 && a > 0) { const [m, e] = v.toExponential(digits - 2).split("e"); return Number(m) + " × 10^" + Number(e); }
    return String(Number(v.toPrecision(digits)));
  }
  function frac(v, max = 9999, tol = 1e-13) {   // [n, d] or null
    let x = Math.abs(v), h0 = 0, h1 = 1, k0 = 1, k1 = 0;
    for (let i = 0; i < 24; i++) {
      const a = Math.floor(x), h = a * h1 + h0, k = a * k1 + k0;
      if (k > max) return null;
      if (Math.abs(h / k - Math.abs(v)) <= tol * Math.max(1, Math.abs(v))) return [v < 0 ? -h : h, k];
      h0 = h1; h1 = h; k0 = k1; k1 = k; x = 1 / (x - a);
      if (!Number.isFinite(x)) return null;
    }
    return null;
  }
  function exact(v) {   // a nicer way to write a decimal: 5/6, 5√2, 3π/4. "" if there isn't one
    if (!Number.isFinite(v) || Number.isInteger(v) || Math.abs(v) > 1e9 || Math.abs(v) < 1e-6) return "";
    const f = frac(v); if (f) return f[1] === 1 ? "" : f[0] + "/" + f[1];
    const top = (n, s) => (n === 1 ? s : n === -1 ? "-" + s : n + s), over = d => (d === 1 ? "" : "/" + d);
    const p = frac(v / Math.PI, 360); if (p && Math.abs(p[0]) < 1e5) return top(p[0], "π") + over(p[1]);
    const q = frac(v * v, 400);
    if (q && q[0] < 1e6) { const [s, r] = surd(BigInt(q[0]) * BigInt(q[1])), g = gcd(s, BigInt(q[1])); return (v < 0 ? "-" : "") + top(Number(s / g), "√" + r) + over(Number(BigInt(q[1]) / g)); }
    return "";
  }

  // ---------- exact fractions (BigInt) ----------
  const abs = a => (a < 0n ? -a : a);
  const gcd = (a, b) => { a = abs(a); b = abs(b); while (b) [a, b] = [b, a % b]; return a; };
  const Q = (n, d = 1n) => { if (d === 0n) throw bad("That divides by 0."); const g = gcd(n, d) || 1n; if (d < 0n) { n = -n; d = -d; } return { n: n / g, d: d / g }; };
  const ZERO = Q(0n), ONE = Q(1n);
  const qa = (a, b) => Q(a.n * b.d + b.n * a.d, a.d * b.d), qm = (a, b) => Q(a.n * b.n, a.d * b.d), qd = (a, b) => Q(a.n * b.d, a.d * b.n), qn = a => ({ n: -a.n, d: a.d });
  const qv = a => Number(a.n) / Number(a.d), qs = a => (a.d === 1n ? "" + a.n : a.n + "/" + a.d);
  function toQ(v) {
    const m = /^(-?)(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/i.exec(String(v)); if (!m) throw bad("not a number");
    const f = m[3] || "", e = Number(m[4] || 0) - f.length; if (Math.abs(e) > 400) throw bad("That number is too big.");
    const n = BigInt(m[1] + m[2] + f);
    return e >= 0 ? Q(n * 10n ** BigInt(e)) : Q(n, 10n ** BigInt(-e));
  }
  function surd(n) {   // √n = s√r with r as small as possible
    let s = 1n, r = n; for (let k = 2n; k * k <= r && k < 100000n; k++) while (r % (k * k) === 0n) { r /= k * k; s *= k; }
    return [s, r];
  }

  // ---------- polynomials: Map of "x:2,y:1" → fraction ----------
  const NP = new Error("not a polynomial");
  const mono = k => (k ? k.split(",").map(p => { const [v, e] = p.split(":"); return [v, Number(e)]; }) : []);
  const key = m => m.filter(p => p[1]).sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(p => p.join(":")).join(",");
  const kmul = (a, b, s = 1) => { const m = new Map(mono(a)); for (const [v, e] of mono(b)) m.set(v, (m.get(v) || 0) + s * e); return key([...m]); };
  // Numbers with no exact decimal (π, √2, ln(10)) are carried along like letters. NUMS: how they look → how math.js writes them
  const NUMS = new Map([["π", "pi"], ["e", "e"]]);
  const isNum = v => NUMS.has(v);
  function squares(k) {   // √2·√2 = 2
    if (!k.includes("√")) return [k, ONE]; let c = ONE;
    const m = mono(k).map(([v, e]) => { if (!/^√\d+$/.test(v) || e < 2) return [v, e]; c = Q(c.n * BigInt(v.slice(1)) ** BigInt(e >> 1)); return [v, e % 2]; });
    return [key(m), c];
  }
  const kneg = k => mono(k).some(p => p[1] < 0);
  const P = (k, c) => (c.n ? new Map([[k, c]]) : new Map()), pc = c => P("", c), pv = v => P(v + ":1", ONE);
  const add = (a, b, f = ONE) => { const r = new Map(a); for (const [k, c] of b) { const s = qa(r.get(k) || ZERO, qm(c, f)); if (s.n) r.set(k, s); else r.delete(k); } return r; };
  const mul = (a, b) => { if (a.size * b.size > 20000) throw bad("That's too big to expand."); const r = new Map(); for (const [k, c] of a) for (const [l, d] of b) { const [m, sq] = squares(kmul(k, l)), s = qa(r.get(m) || ZERO, qm(qm(c, d), sq)); if (s.n) r.set(m, s); else r.delete(m); } return r; };
  const pow = (a, n) => { if (n > 100) throw NP; let r = pc(ONE); for (let i = 0; i < n; i++) r = mul(r, a); return r; };
  const scale = (a, c) => mul(a, pc(c));
  const isC = p => p.size === 0 || (p.size === 1 && p.has("")), cOf = p => p.get("") || ZERO;
  const pvars = p => [...new Set([...p.keys()].flatMap(k => mono(k).map(x => x[0])))].sort();
  const tdeg = k => mono(k).reduce((s, p) => s + p[1], 0);
  function order(a, b) {   // biggest power first, then alphabetical
    const d = tdeg(b) - tdeg(a); if (d) return d;
    const A = new Map(mono(a)), B = new Map(mono(b));
    for (const v of [...new Set([...A.keys(), ...B.keys()])].sort()) { const e = (B.get(v) || 0) - (A.get(v) || 0); if (e) return e; }
    return 0;
  }
  const ktext = k => mono(k).sort((a, b) => isNum(b[0]) - isNum(a[0])).map(([v, e]) => v + (e === 1 ? "" : "^" + e)).join("");
  const code = p => [...p].map(([k, c]) => `(${qs(c)})` + mono(k).map(([v, e]) => `*(${NUMS.get(v) || v})^${e}`).join("")).join(" + ") || "0";   // for math.js to read
  function ptext(p) {
    if (!p.size) return "0";
    const ks = [...p.keys()].sort(order);
    if (p.get(ks[0]).n < 0n && (pvars(p).length > 1 || tdeg(ks[0]) === 1)) { const i = ks.findIndex(k => p.get(k).n > 0n); if (i > 0) ks.unshift(...ks.splice(i, 1)); }   // "y - b" rather than "-b + y"
    return ks.map((k, i) => {
      const c = p.get(k), n = abs(c.n), body = k ? (n === 1n ? "" : n) + ktext(k) : "" + n;
      return (c.n < 0n ? (i ? " - " : "-") : i ? " + " : "") + body + (c.d === 1n ? "" : "/" + c.d);
    }).join("");
  }
  // a fraction of two polynomials
  function rat(n) {
    if (n.isParenthesisNode) return rat(n.content);
    if (n.isConstantNode && typeof n.value === "number") return { n: pc(toQ(n.value)), d: pc(ONE) };
    if (n.isSymbolNode && (!CONST.has(n.name) || n.name === "e")) return { n: pv(n.name), d: pc(ONE) };
    if (n.isSymbolNode && n.name === "pi") return { n: pv("π"), d: pc(ONE) };
    if (n.isFunctionNode && !varsOf(n).length) return fixed(n);
    if (!n.isOperatorNode) throw NP;
    const a = rat(n.args[0]), b = n.args[1] && rat(n.args[1]);
    const same = b && ptext(a.d) === ptext(b.d);
    switch (n.fn) {
      case "unaryMinus": return { n: scale(a.n, Q(-1n)), d: a.d };
      case "unaryPlus": return a;
      case "add": case "subtract": { const s = n.fn === "add" ? ONE : Q(-1n); return same ? { n: add(a.n, b.n, s), d: a.d } : { n: add(mul(a.n, b.d), mul(b.n, a.d), s), d: mul(a.d, b.d) }; }
      case "multiply": return { n: mul(a.n, b.n), d: mul(a.d, b.d) };
      case "divide": if (!b.n.size) throw bad("That divides by 0."); return { n: mul(a.n, b.d), d: mul(a.d, b.n) };
      case "pow": {
        if (!isC(b.n) || !isC(b.d)) throw NP; const e = qd(cOf(b.n), cOf(b.d)); if (e.d !== 1n || abs(e.n) > 100n) throw NP;
        const k = Number(abs(e.n)); if (e.n < 0n && !a.n.size) throw bad("That divides by 0.");
        return e.n < 0n ? { n: pow(a.d, k), d: pow(a.n, k) } : { n: pow(a.n, k), d: pow(a.d, k) };
      }
    }
    throw NP;
  }
  function fixed(n) {   // a function of plain numbers, like sqrt(12) or ln(10)
    const v = compile(n)(); if (!Number.isFinite(v)) throw NP;
    const f = frac(v, 1000); if (f) return { n: pc(Q(BigInt(f[0]), BigInt(f[1]))), d: pc(ONE) };
    if (n.fn.name === "sqrt") { const q = frac(v * v, 1000); if (q && q[0] > 0 && q[0] < 1e9) { const [a, r] = surd(BigInt(q[0]) * BigInt(q[1])), t = "√" + r; NUMS.set(t, `sqrt(${r})`); return { n: P(t + ":1", Q(a, BigInt(q[1]))), d: pc(ONE) }; } }
    const t = say(n); if (/[,:]/.test(t)) throw NP; NUMS.set(t, n.toString()); return { n: pv(t), d: pc(ONE) };
  }
  const tryRat = node => { try { return rat(node); } catch (e) { if (e === NP) return null; throw e; } };

  const coefs = (p, v) => {   // [c0, c1, ...] where each is a polynomial in the other letters
    const r = []; for (const [k, c] of p) { const m = new Map(mono(k)), e = m.get(v) || 0; m.delete(v); (r[e] = r[e] || new Map()).set(key([...m]), c); }
    return Array.from(r, x => x || new Map());
  };
  const uni = (p, v) => { const c = coefs(p, v); return c.every(isC) ? c.map(cOf) : null; };
  const fromUni = (c, v) => { const p = new Map(); c.forEach((x, i) => { if (x.n) p.set(i ? v + ":" + i : "", x); }); return p; };
  function ints(p) {   // p = content * q, where q has whole-number terms with nothing in common and a positive first term
    let l = 1n; for (const c of p.values()) { l = l / gcd(l, c.d) * c.d; }
    let h = 0n; for (const c of p.values()) h = gcd(h, c.n * (l / c.d));
    const lead = p.get([...p.keys()].sort(order)[0]); let k = Q(h, l); if (lead.n < 0n) k = qn(k);
    return [k, scale(p, qd(ONE, k))];
  }
  function divide(a, b) {   // exact division, or null
    const lex = p => [...p.keys()].sort((x, y) => { const X = new Map(mono(x)), Y = new Map(mono(y)); for (const v of [...new Set([...X.keys(), ...Y.keys()])].sort()) { const e = (Y.get(v) || 0) - (X.get(v) || 0); if (e) return e; } return 0; })[0];
    const lb = lex(b); let q = new Map(), r = a, n = 0;
    while (r.size) { if (++n > 400) return null; const la = lex(r), k = kmul(la, lb, -1); if (kneg(k)) return null; const t = P(k, qd(r.get(la), b.get(lb))); q = add(q, t); r = add(r, mul(t, b), Q(-1n)); }
    return q;
  }
  function ugcd(a, b, v) {
    let x = uni(a, v), y = uni(b, v); const trim = c => { while (c.length && !c[c.length - 1].n) c.pop(); return c; };
    trim(x); trim(y);
    while (y.length) {
      let r = x.slice();
      while (r.length >= y.length) { const f = qd(r[r.length - 1], y[y.length - 1]), s = r.length - y.length; y.forEach((c, i) => { r[i + s] = qa(r[i + s], qn(qm(c, f))); }); r.pop(); trim(r); }
      x = y; y = r;
    }
    return fromUni(x, v);
  }
  function reduce(r) {   // cancel what the top and bottom share
    let { n, d } = r; if (!n.size) return { n, d: pc(ONE) };
    if (d.size === 1) for (const [v] of mono([...d.keys()][0])) if (/^√\d+$/.test(v)) { n = mul(n, pv(v)); d = mul(d, pv(v)); }   // 4/√2 → 2√2
    const low = new Map(); [...n.keys(), ...d.keys()].forEach((k, i) => { const m = new Map(mono(k)); if (!i) m.forEach((e, v) => low.set(v, e)); else for (const v of [...low.keys()]) low.set(v, Math.min(low.get(v), m.get(v) || 0)); });
    const cut = key([...low]); if (cut) { const f = p => new Map([...p].map(([k, c]) => [kmul(k, cut, -1), c])); n = f(n); d = f(d); }
    if (!isC(d)) {
      const vs = [...new Set([...pvars(n), ...pvars(d)])];
      if (vs.length === 1) { const g = ugcd(n, d, vs[0]); if (!isC(g)) { n = divide(n, g); d = divide(d, g); } }
      else { const q = divide(n, d); if (q) { n = q; d = pc(ONE); } else { const w = divide(d, n); if (w) { d = w; n = pc(ONE); } } }
    }
    const [a, N] = ints(n), [b, D] = ints(d), c = qd(a, b);
    return { n: scale(N, Q(c.n)), d: scale(D, Q(c.d)) };
  }
  const wrapP = (p, always) => (p.size > 1 || always ? "(" + ptext(p) + ")" : ptext(p));
  function rtext(r) {
    r = reduce(r); if (isC(r.d)) return ptext(scale(r.n, qd(ONE, cOf(r.d))));
    const one = r.d.size === 1 && (cOf(r.d).n || (mono([...r.d.keys()][0]).length === 1 && [...r.d.values()][0].n === 1n));
    if (one) return wrapP(r.n) + "/" + ptext(r.d);
    const f = r.d.size > 1 && pvars(r.d).length === 1 ? factorPoly(r.d) : null, piece = f && f.list.length === 1 && (f.list[0][1] === 1 || abs(f.c.n) === 1n);
    return wrapP(r.n) + "/" + (f && piece && f.list[0][1] > 1 ? ftext(f) : "(" + (f ? ftext(f) : ptext(r.d)) + ")");
  }

  // ---------- factoring ----------
  function divisors(n) { n = abs(n); if (n > 10n ** 12n) return null; const N = Number(n), a = [], b = []; for (let k = 1; k * k <= N; k++) if (N % k === 0) { a.push(BigInt(k)); if (k * k !== N) b.unshift(BigInt(N / k)); } return a.concat(b); }
  const at = (c, x) => c.reduceRight((s, a) => s * x + a, 0n);
  function idiv(a, b) {   // whole-number polynomial division, or null
    const r = a.slice(), q = []; const lb = b[b.length - 1];
    for (let i = a.length - b.length; i >= 0; i--) { const t = r[i + b.length - 1]; if (t % lb) return null; q[i] = t / lb; b.forEach((c, j) => { r[i + j] -= c * q[i]; }); }
    return r.every(x => !x) ? q : null;
  }
  function factorInts(c) {   // whole-number coefficients, lowest power first → [[coefs, times], ...]
    const out = [], put = f => { const o = out.find(x => x[0].join() === f.join()); if (o) o[1]++; else out.push([f, 1]); };
    while (c.length > 1 && !c[0]) { put([0n, 1n]); c = c.slice(1); }
    let again = true;
    while (again && c.length > 2) {
      again = false; const ps = divisors(c[0]), qs_ = divisors(c[c.length - 1]); if (!ps || !qs_) break;
      search: for (const q of qs_) for (const p0 of ps) for (const p of [p0, -p0]) {
        if (gcd(p, q) !== 1n) continue;
        const r = idiv(c, [-p, q]); if (r) { put([-p, q]); c = r; again = true; break search; }
      }
    }
    again = true;
    while (again && c.length > 4) {   // two quadratics, like x^4 + 4
      again = false; const a = divisors(c[0]), b = divisors(at(c, 1n)), d = divisors(at(c, -1n)); if (!a || !b || !d || a.length * b.length * d.length > 50000) break;
      search2: for (const x of a) for (const y0 of b) for (const z0 of d) for (const y of [y0, -y0]) for (const z of [z0, -z0]) {
        if ((y + z) % 2n) continue; let f = [x, (y - z) / 2n, (y + z) / 2n - x]; if (!f[2]) continue; if (f[2] < 0n) f = f.map(k => -k);
        if (gcd(gcd(f[0], f[1]), f[2]) !== 1n) continue;
        const r = idiv(c, f); if (r) { if (r[r.length - 1] < 0n) break; put(f); c = r; again = true; break search2; }
      }
    }
    if (c.length > 1) put(c);
    return out;
  }
  function factorPoly(p) {   // { c, list: [[poly, times]] }
    if (!p.size) return { c: ZERO, list: [] };
    const [c, q0] = ints(p); let q = q0; const list = [], low = new Map(mono([...q.keys()][0]));
    for (const k of q.keys()) { const m = new Map(mono(k)); for (const v of [...low.keys()]) low.set(v, Math.min(low.get(v), m.get(v) || 0)); }
    const cut = key([...low]); if (cut) { mono(cut).forEach(([v, e]) => list.push([pv(v), e])); q = new Map([...q].map(([k, x]) => [kmul(k, cut, -1), x])); }
    if (isC(q)) return { c, list };
    const vs = pvars(q), d = tdeg([...q.keys()].sort(order)[0]);
    const run = (p1, v, back) => factorInts(uni(p1, v).map(x => x.n)).forEach(([f, m]) => list.push([back(fromUni(f.map(x => Q(x)), v)), m]));
    if (vs.length === 1) run(q, vs[0], x => x);
    else if (vs.length === 2 && [...q.keys()].every(k => tdeg(k) === d)) {   // like x^2 - y^2: factor with y = 1, then put the y's back
      const [v, w] = vs, one = new Map(); for (const [k, x] of q) { const e = new Map(mono(k)).get(v) || 0; one.set(e ? v + ":" + e : "", x); }
      run(one, v, f => { const n = Math.max(...[...f.keys()].map(tdeg)); return new Map([...f].map(([k, x]) => [kmul(k, key([[w, n - tdeg(k)]])), x])); });
    } else list.push([q, 1]);
    return { c, list };
  }
  function ftext({ c, list }) {
    if (!list.length) return qs(c);
    const many = list.length > 1 || abs(c.n) !== 1n || c.n < 0n || list[0][1] > 1;
    const body = list.map(([p, m]) => wrapP(p) + (m > 1 ? "^" + m : "")).join("");
    const only = !many ? ptext(list[0][0]) : body;
    return (c.n < 0n ? "-" : "") + (abs(c.n) === 1n ? "" : abs(c.n)) + only + (c.d === 1n ? "" : "/" + c.d);
  }

  // ---------- roots ----------
  const root = (text, re, im = 0, approx = false, q = null) => ({ text, re, im, approx, q });
  function rootsOfInts(c) {
    const n = c.length - 1;
    if (n === 1) { const q = Q(-c[0], c[1]); return [root(qs(q), qv(q), 0, false, q)]; }
    if (n === 2) {
      const [C, B, A] = c, D = B * B - 4n * A * C, [s0, r] = surd(abs(D)), a2 = 2n * A, g = gcd(gcd(B, s0), a2) || 1n, b = -B / g, s = s0 / g, d = a2 / g;
      const rad = (s === 1n ? "" : s) + (D < 0n ? (r === 1n ? (s === 1n ? "i" : "i") : "i√" + r) : "√" + r), sq = Math.sqrt(Math.abs(Number(D)));
      return [1, -1].map(k => {
        const t = b ? b + (k > 0 ? " + " : " - ") + rad : (k > 0 ? "" : "-") + rad;
        return root(d === 1n ? t : (b ? "(" + t + ")" : t) + "/" + d, -Number(B) / Number(a2) + (D < 0n ? 0 : k * sq / Number(a2)), D < 0n ? k * sq / Number(a2) : 0);
      });
    }
    // no exact form worth reading: Durand–Kerner, all roots at once
    const C = c.map(x => Number(x) / Number(c[n])), R = 1 + Math.max(...C.slice(0, n).map(Math.abs)), mulc = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
    let z = Array.from({ length: n }, (_, i) => { const t = 2 * Math.PI * i / n + .4, r = Math.min(R, 3); return [r * Math.cos(t), r * Math.sin(t)]; });
    for (let it = 0; it < 800; it++) {
      let move = 0;
      z = z.map((x, i) => {
        let f = [1, 0]; for (let k = n - 1; k >= 0; k--) { f = mulc(f, x); f[0] += C[k]; }
        let g = [1, 0]; z.forEach((y, j) => { if (j !== i) g = mulc(g, [x[0] - y[0], x[1] - y[1]]); });
        const m = g[0] ** 2 + g[1] ** 2 || 1e-300, d = [(f[0] * g[0] + f[1] * g[1]) / m, (f[1] * g[0] - f[0] * g[1]) / m]; move = Math.max(move, Math.hypot(...d)); return [x[0] - d[0], x[1] - d[1]];
      });
      if (move < 1e-15) break;
    }
    return z.map(([re, im]) => { if (Math.abs(im) < 1e-9 * (1 + Math.abs(re))) im = 0; if (Math.abs(re) < 1e-13) re = 0;
      return root(im ? (re ? num(re, 8) + (im > 0 ? " + " : " - ") : im < 0 ? "-" : "") + num(Math.abs(im), 8) + "i" : num(re, 10), re, im, true); }).sort((a, b) => a.re - b.re || a.im - b.im);
  }
  function rootsOf(p, v) {   // distinct roots of a polynomial in one letter
    const { list } = factorPoly(p); return list.filter(([f]) => pvars(f).includes(v)).flatMap(([f]) => rootsOfInts(uni(f, v).map(x => x.n)));
  }
  const peval = (p, v, x) => uni(p, v).reduceRight((s, c) => s * x + qv(c), 0);

  // where f crosses or touches 0 between a and b
  function scan(f, a, b, steps, max = 40) {
    const out = [], h = (b - a) / steps, put = x => { if (Math.abs(x) < 1e-11 * (b - a)) x = 0; const r = Number(x.toPrecision(11)), y = Math.abs(f(r)) <= Math.abs(f(x)) + 1e-12 ? r : x; if (!out.some(o => Math.abs(o - y) < 1e-7 * (1 + Math.abs(y)))) out.push(y); };
    let x0 = a, y0 = f(a), xp = 0, yp = NaN;
    for (let i = 1; i <= steps && out.length < max; i++) {
      const x1 = a + h * i, y1 = f(x1);
      if (y0 === 0) put(x0);
      else if (y0 * y1 < 0) {
        let l = x0, r = x1, yl = y0; for (let k = 0; k < 80; k++) { const m = (l + r) / 2, ym = f(m); if (ym === 0) { l = r = m; break; } if (ym * yl < 0) r = m; else { l = m; yl = ym; } }
        const m = (l + r) / 2; if (Math.abs(f(m)) <= Math.min(Math.abs(y0), Math.abs(y1)) + 1e-9) put(m);   // a jump through infinity isn't a zero
      } else if (yp * y0 > 0 && y0 * y1 > 0 && Math.abs(y0) <= Math.abs(yp) && Math.abs(y0) <= Math.abs(y1)) {   // touches without crossing
        const m = low(x => Math.abs(f(x)), xp, x1); if (Math.abs(f(m)) < 1e-10 * (1 + Math.abs(yp) + Math.abs(y1)) ) put(m);
      }
      xp = x0; yp = y0; x0 = x1; y0 = y1;
    }
    if (y0 === 0) put(b);
    return out.sort((x, y) => x - y);
  }
  function low(f, a, b) { const g = (Math.sqrt(5) - 1) / 2; let c = b - g * (b - a), d = a + g * (b - a); for (let i = 0; i < 90; i++) { if (f(c) < f(d)) b = d; else a = c; c = b - g * (b - a); d = a + g * (b - a); } return (a + b) / 2; }

  // ---------- solving ----------
  const also = v => { const t = num(v, 8); return (Number(t) === v ? " = " : " ≈ ") + t; };
  const pickVar = (vs, want) => want || (vs.includes("x") ? "x" : vs[0]);
  const diff = (a, b) => op("-", "subtract", new M.ParenthesisNode(a), new M.ParenthesisNode(b));
  function solve(text, want, deg) {   // → { lines: [answers], steps: [], note }
    const src = clean(text).replace(/==/g, "=");
    let parts = src.split(/[\n;]+/).map(s => s.trim()).filter(Boolean);
    if (parts.length === 1 && (src.match(/=/g) || []).length > 1) parts = src.split(",").map(s => s.trim()).filter(Boolean);
    if (!parts.length) throw bad("Type an equation first, like 2x + 3 = 11.");
    if (parts.length > 1) return system(parts, deg);
    if (/[<>]/.test(parts[0])) return inequality(parts[0], want, deg);
    const s = parts[0].split("="); if (s.length > 2) throw bad("Use one equals sign per equation. Put each equation on its own line.");
    const L = parse(s[0], { deg }), Rn = s.length > 1 ? parse(s[1], { deg }) : con(0), E = diff(L, Rn), vs = varsOf(E), steps = [];
    if (!vs.length) return { lines: [Math.abs(compile(E)()) < 1e-10 ? "True" : "False"], note: "There's no letter to solve for." };
    const v = pickVar(vs, want); if (!vs.includes(v)) throw bad(`There's no ${v} in that equation.`);
    const r = tryRat(E);
    if (r) {
      const p = r.n, c = coefs(p, v), n = c.length - 1, set = l => l.map(x => `${v} ${x.approx ? "≈" : "="} ${x.text}`);
      if (!p.size) return { lines: ["Every number works"], steps, note: "Both sides are always equal." };
      if (n < 1) return { lines: ["No solution"], steps: [ptext(p) + " = 0"], note: "The " + v + "'s cancel out and what's left is never equal." };
      steps.push(`Move everything to one side: ${ptext(ints(p)[1])} = 0`);
      const u = uni(p, v);
      if (u && vs.length === 1) {
        const q = ints(p)[1], f = factorPoly(q), k = uni(q, v);
        if (n === 1) { if (k[0].n) steps.push(`Move the number over: ${ptext(fromUni([ZERO, k[1]], v))} = ${qs(qn(k[0]))}`); if (k[1].n !== 1n) steps.push(`Divide both sides by ${qs(k[1])}`); }
        else {
          if (f.list.length > 1 || f.list[0][1] > 1) steps.push(`Factor: ${ftext({ c: ONE, list: f.list })} = 0`, "Each piece can be 0, so solve each one");
          if (n === 2 && f.list.length === 1 && f.list[0][1] === 1) { const D = Q(k[1].n * k[1].n - 4n * k[2].n * k[0].n); steps.push(`Quadratic formula: ${v} = (-b ± √(b^2 - 4ac)) / (2a), with a = ${qs(k[2])}, b = ${qs(k[1])}, c = ${qs(k[0])}`, `b^2 - 4ac = ${qs(D)}` + (D.n < 0n ? ", which is negative, so the answers are complex" : "")); }
        }
        const all = rootsOf(p, v), out = all.filter(x => { if (isC(r.d) || x.im) return false; const d = uni(r.d, v), size = d.reduce((s, c, i) => s + Math.abs(qv(c)) * Math.abs(x.re) ** i, 0); return Math.abs(peval(r.d, v, x.re)) < 1e-9 * size || size === 0; });
        out.forEach(x => steps.push(`${v} = ${x.text} would divide by 0 in the original, so leave it out`));
        const ok = all.filter(x => !out.includes(x)), re = ok.filter(x => !x.im).sort((a, b) => a.re - b.re), im = ok.filter(x => x.im);
        const dec = x => (!x.approx && !x.im && /[/√]/.test(x.text) ? also(x.re) : "");
        return { lines: ok.length ? re.map(x => set([x])[0] + dec(x)).concat(set(im)) : ["No solution"], steps, note: im.length && !re.length ? "No real solutions. These are the complex ones." : im.length ? "The answers with i are complex, not real." : "" };
      }
      if (n === 1) { const [a, b] = c; steps.push(`Get ${v} by itself: divide by ${ptext(b)}`); const z = { n: scale(a, Q(-1n)), d: b }, t = rtext(z), y = vs.length === 1 ? compile(M.parse(`(${code(z.n)})/(${code(z.d)})`))() : NaN; return { lines: [`${v} = ${t}` + (Number.isFinite(y) ? also(y) : "")], steps }; }
      if (n === 2) {
        const [C, B, A] = c, D = add(mul(B, B), mul(A, C), Q(-4n)), b = scale(B, Q(-1n)), a = scale(A, Q(2n));
        if (!B.size) { const t = rtext({ n: scale(C, Q(-1n)), d: A }), y = vs.length === 1 ? Math.sqrt(-compile(M.parse(`(${code(C)})/(${code(A)})`))()) : NaN, w = k => (Number.isFinite(y) ? also(k * y) : ""); return { lines: [`${v} = √(${t})${w(1)}`, `${v} = -√(${t})${w(-1)}`], steps }; }
        return { lines: ["+", "-"].map(s => `${v} = (${ptext(b)} ${s} √(${ptext(D)}))/(${ptext(a)})`), steps: steps.concat("Use the quadratic formula") };
      }
    }
    if (vs.length > 1) throw bad(`I can't get ${v} by itself in that one. Try it with numbers in place of the other letters.`);
    const f = compile(E, v), span = deg && /sin|cos|tan|sec|csc|cot/.test(text) ? [0, 360] : [-10, 10];
    let xs = scan(f, span[0], span[1], 4000), wide = false; if (!xs.length) { xs = scan(f, -1000, 1000, 40000); wide = true; }
    if (!xs.length) return { lines: ["No solution found"], note: `I searched ${v} from -1000 to 1000. Try graphing it.` };
    return { lines: xs.slice(0, 16).map(x => { const e = exact(x); return Number.isInteger(x) ? `${v} = ${x}` : e ? `${v} = ${e}${also(x)}` : `${v} ≈ ${num(x, 10)}`; }), steps, note: wide ? `Found by searching ${v} from -1000 to 1000.` : `Found by searching ${v} from ${span[0]} to ${span[1]}. There may be more outside that.` };
  }
  function inequality(text, want, deg) {
    const m = /^([^<>=]+)(<=|>=|<|>)([^<>=]+)$/.exec(text); if (!m) throw bad("Use one inequality sign, like 2x + 3 < 11.");
    const E = diff(parse(m[1], { deg }), parse(m[3], { deg })), vs = varsOf(E), up = m[2][0] === ">", eq = m[2].length > 1;
    const f0 = y => (up ? y > 0 : y < 0);
    if (!vs.length) { const y = compile(E)(); return { lines: [f0(y) || (eq && y === 0) ? "True" : "False"] }; }
    if (vs.length > 1) throw bad("Inequalities work with one letter here. To see one with x and y, use the Graph tab.");
    const v = pickVar(vs, want), r = tryRat(E); if (!r) throw bad("I can only solve inequalities made of powers and fractions. Try the Graph tab.");
    if ([r.n, r.d].some(p => pvars(p).some(x => x !== v))) throw bad("Use plain numbers in inequalities, without π or square roots.");
    const f = compile(E, v), pts = [], put = (l, hole) => l.filter(x => !x.im).forEach(x => { const o = pts.find(p => Math.abs(p.re - x.re) < 1e-9 * (1 + Math.abs(x.re))); if (o) o.hole = o.hole || hole; else pts.push({ ...x, hole }); });
    if (r.n.size) put(rootsOf(r.n, v), false); if (!isC(r.d)) put(rootsOf(r.d, v), true);
    pts.sort((a, b) => a.re - b.re);
    const mid = i => (!pts.length ? 0.1234 : i === 0 ? pts[0].re - 1.37 : i === pts.length ? pts[i - 1].re + 1.37 : (pts[i - 1].re + pts[i].re) / 2);
    const cell = []; for (let i = 0; i <= pts.length; i++) { const y = f(mid(i)); cell.push(f0(y) || (eq && y === 0)); if (i < pts.length) cell.push(!pts[i].hole && eq); }
    const lines = []; let i = 0;
    while (i < cell.length) {
      if (!cell[i]) { i++; continue; } let j = i; while (cell[j + 1]) j++;
      const lo = i % 2 ? [pts[(i - 1) / 2].text, "≤"] : i ? [pts[i / 2 - 1].text, "<"] : null, hi = j % 2 ? [pts[(j - 1) / 2].text, "≤"] : j < cell.length - 1 ? [pts[j / 2].text, "<"] : null;
      lines.push(i === j && i % 2 ? `${v} = ${lo[0]}` : lo && hi ? `${lo[0]} ${lo[1]} ${v} ${hi[1]} ${hi[0]}` : lo ? `${v} ${lo[1] === "≤" ? "≥" : ">"} ${lo[0]}` : hi ? `${v} ${hi[1]} ${hi[0]}` : "Every number works");
      i = j + 1;
    }
    return { lines: lines.length ? [lines.join("  or  ")] : ["No solution"], steps: pts.length ? [`Find where the two sides are equal${pts.some(p => p.hole) ? " or undefined" : ""}: ${v} = ${pts.map(p => p.text).join(", ")}`, "Test a number in each gap between those points"] : [] };
  }
  function system(parts, deg) {
    const E = parts.map(t => { const s = t.split("="); if (s.length !== 2 || /[<>]/.test(t)) throw bad("Each line of a system needs one equals sign."); return diff(parse(s[0], { deg }), parse(s[1], { deg })); });
    const vs = [...new Set(E.flatMap(varsOf))].sort(), R = E.map(tryRat);
    if (R.every(r => r && isC(r.d) && [...r.n.keys()].every(k => tdeg(k) <= 1))) {
      const A = R.map(r => vs.map(v => r.n.get(v + ":1") || ZERO).concat(qn(cOf(r.n)))), piv = []; let row = 0;
      for (let c = 0; c < vs.length && row < A.length; c++) {
        const p = A.findIndex((a, i) => i >= row && a[c].n); if (p < 0) continue; [A[row], A[p]] = [A[p], A[row]];
        const k = A[row][c]; A[row] = A[row].map(x => qd(x, k)); A.forEach((a, i) => { if (i !== row && a[c].n) { const f = a[c]; A[i] = a.map((x, j) => qa(x, qn(qm(f, A[row][j])))); } }); piv.push(c); row++;
      }
      if (A.slice(row).some(a => a[vs.length].n)) return { lines: ["No solution"], note: "These equations contradict each other (parallel lines never meet)." };
      const lines = piv.map((c, i) => { let p = pc(A[i][vs.length]); vs.forEach((v, j) => { if (j !== c && A[i][j].n) p = add(p, P(v + ":1", qn(A[i][j]))); }); return `${vs[c]} = ${ptext(p)}`; });
      return { lines, note: piv.length < vs.length ? `Infinitely many solutions: pick any number for ${vs.filter((v, i) => !piv.includes(i)).join(", ")}.` : "" };
    }
    if (vs.length !== 2 || E.length !== 2) throw bad("For equations with powers in them, I can solve 2 equations with 2 letters.");
    const [f, g] = E.map(e => compile(e, ...vs)), got = [];
    for (let a = -10; a <= 10; a += 1.25) for (let b = -10; b <= 10; b += 1.25) {
      let x = a + .01, y = b + .017, ok = false;
      for (let k = 0; k < 60; k++) {
        const F = f(x, y), G = g(x, y), h = 1e-6 * (1 + Math.abs(x)), l = 1e-6 * (1 + Math.abs(y)); if (!Number.isFinite(F + G)) break;
        const fx = (f(x + h, y) - f(x - h, y)) / 2 / h, fy = (f(x, y + l) - f(x, y - l)) / 2 / l, gx = (g(x + h, y) - g(x - h, y)) / 2 / h, gy = (g(x, y + l) - g(x, y - l)) / 2 / l, d = fx * gy - fy * gx; if (!d || !Number.isFinite(d)) break;
        const dx = (F * gy - G * fy) / d, dy = (G * fx - F * gx) / d; x -= dx; y -= dy; if (Math.abs(dx) + Math.abs(dy) < 1e-12 * (1 + Math.abs(x) + Math.abs(y))) { ok = true; break; }
      }
      const near = z => (Math.abs(z - Math.round(z)) < 1e-6 ? Math.round(z) : z);   // touching curves only settle to about 7 digits
      if (Math.abs(f(near(x), near(y))) + Math.abs(g(near(x), near(y))) < 1e-12) { x = near(x); y = near(y); ok = true; }
      if (ok && Math.abs(f(x, y)) + Math.abs(g(x, y)) < 1e-8 && !got.some(p => Math.hypot(p[0] - x, p[1] - y) < 1e-5 * (1 + Math.abs(x) + Math.abs(y)))) got.push([x, y]);
    }
    got.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
    if (!got.length) return { lines: ["No real solution found"], note: "Graph both equations to see whether they cross." };
    const t = (v, z) => { const e = exact(z); return Number.isInteger(z) ? `${v} = ${z}` : e ? `${v} = ${e}` : `${v} ≈ ${num(z, 9)}`; };
    return { lines: got.slice(0, 12).map(p => `${t(vs[0], p[0])}, ${t(vs[1], p[1])}`), note: "Found by searching. Answers far from 0 can be missed." };
  }

  // ---------- simplify, expand, factor ----------
  const NAMES = { log: "ln", log10: "log", asin: "arcsin", acos: "arccos", atan: "arctan" };
  function say(node) {   // math.js expression → the way people write it
    const bare = n => { while (n.isParenthesisNode) n = n.content; return n; };
    const sums = (n, sign, out) => { n = bare(n); if (n.isOperatorNode && (n.fn === "add" || n.fn === "subtract")) { sums(n.args[0], sign, out); sums(n.args[1], n.fn === "add" ? sign : -sign, out); } else if (n.isOperatorNode && n.fn === "unaryMinus" && bare(n.args[0]).isOperatorNode && /add|subtract/.test(bare(n.args[0]).fn)) sums(n.args[0], -sign, out); else out.push([n, sign]); return out; };
    const isSum = n => { n = bare(n); return n.isOperatorNode && /^(add|subtract)$/.test(n.fn); };
    function power(b, e) {
      b = bare(b); e = bare(e); const t = term(e);
      if (t === "1/2") return "√" + (b.isSymbolNode ? term(b) : "(" + sum(b) + ")");
      const base = (b.isSymbolNode || (b.isConstantNode && b.value >= 0) || (b.isFunctionNode && b.fn.name !== "sqrt")) ? term(b) : "(" + sum(b) + ")";
      return base + "^" + (/^(\d+|[a-zA-Zπ])$/.test(t) ? t : "(" + sum(e) + ")");
    }
    function atom(n) {
      if (n.isSymbolNode) return n.name === "pi" ? "π" : n.name;
      if (n.isConstantNode) return typeof n.value === "number" ? num(n.value) : String(n.value);
      if (n.isOperatorNode && n.fn === "pow") return power(n.args[0], n.args[1]);
      if (n.isFunctionNode) { const f = n.fn.name, a = n.args.map(sum); return f === "sqrt" ? "√" + (/^(\d+|[a-zπ])$/.test(a[0]) ? a[0] : "(" + a[0] + ")") : f === "abs" ? "|" + a[0] + "|" : (NAMES[f] || f) + "(" + a.join(", ") + ")"; }
      return isSum(n) ? "(" + sum(n) + ")" : n.toString();
    }
    function term(n) {   // a product: number first, then letters, brackets, functions
      let c = ONE; const up = [], down = [];
      (function walk(x, top) {
        x = bare(x);
        if (x.isOperatorNode && x.fn === "unaryMinus") { c = qn(c); return walk(x.args[0], top); }
        if (x.isOperatorNode && x.fn === "multiply") return x.args.forEach(a => walk(a, top));
        if (x.isOperatorNode && x.fn === "divide") { walk(x.args[0], top); return walk(x.args[1], !top); }
        if (x.isConstantNode && typeof x.value === "number" && Number.isFinite(x.value) && x.value) { const q = toQ(x.value); if (q.d < 1000n) { c = top ? qm(c, q) : qd(c, q); return; } }
        if (x.isOperatorNode && x.fn === "pow") { let e = bare(x.args[1]); if (e.isOperatorNode && e.fn === "unaryMinus" && !varsOf(e).length) { e = bare(e.args[0]); return (top ? down : up).push(e.isConstantNode && e.value === 1 ? bare(x.args[0]) : op("^", "pow", x.args[0], e)); } }
        (top ? up : down).push(x);
      })(n, true);
      const rank = x => (x.isSymbolNode || (x.isOperatorNode && x.fn === "pow" && bare(x.args[0]).isSymbolNode && bare(x.args[0]).name !== "e") ? 0 : isSum(x) ? 1 : x.isFunctionNode ? 3 : 2);
      const list = (k, l) => { const a = l.slice().sort((x, y) => rank(x) - rank(y)).map(atom), lead = k === 1n && a.length ? "" : "" + k; let t = lead; for (const x of a) t += (/^\d/.test(x) && t ? " × " : /[)|\w]$/.test(t) && /^[a-z|]{2,}|^\|/i.test(x) && !/^\d+$/.test(t) ? " " : "") + x; return t; };
      const lone = up.length === 1 && isSum(up[0]) && abs(c.n) === 1n && c.d === 1n && !down.length;
      const T = lone ? atom(up[0]) : list(abs(c.n), up), B = c.d === 1n && !down.length ? "" : list(c.d, down);
      return (c.n < 0n ? "-" : "") + T + (B ? "/" + (down.length + (c.d === 1n ? 0 : 1) > 1 ? "(" + B + ")" : B) : "");
    }
    function sum(n) { return sums(n, 1, []).map(([x, s], i) => { let t = term(x); const neg = t[0] === "-"; if (neg) t = t.slice(1); return ((s < 0) !== neg ? (i ? " - " : "-") : i ? " + " : "") + t; }).join(""); }
    return sum(node);
  }
  const RULES = ["sin(n)^2 + cos(n)^2 -> 1", "1 - sin(n)^2 -> cos(n)^2", "1 - cos(n)^2 -> sin(n)^2", "sin(n)/cos(n) -> tan(n)", "sqrt(n^2) -> abs(n)", "log(e^n) -> n", "e^log(n) -> n"];
  function tidy(node) {
    const r = tryRat(node); if (r) return rtext(r);
    const kept = [];   // math.js would turn ln(10) or √3 into a long decimal, so hide those from it
    let s = node.transform(n => { if (n.isFunctionNode && !varsOf(n).length) { const q = tryRat(n); if (q && isC(q.n)) { const c = cOf(q.n); return op("/", "divide", con(Number(c.n)), con(Number(c.d))); } kept.push(n); return sym("K_" + (kept.length - 1)); } return n; });
    try { s = M.simplify(s, M.simplify.rules.concat(RULES)); } catch (e) {}
    s = s.transform(n => (n.isSymbolNode && /^K_\d+$/.test(n.name) ? kept[n.name.slice(2)] : n));
    const q = tryRat(s); return q ? rtext(q) : say(s);
  }
  const noEq = (t, what) => { if (/[=<>]/.test(clean(t))) throw bad(`${what} works on an expression, not an equation. Take out the equals sign, or use Solve.`); };
  function simplify(t) { noEq(t, "Simplify"); return { lines: [tidy(parse(t))] }; }
  function expand(t) {
    noEq(t, "Expand"); const r = tryRat(parse(t)); if (!r) throw bad("Expand works on powers and fractions, like (x + 2)(x - 5).");
    return { lines: [rtext(r)] };
  }
  function factor(t) {
    noEq(t, "Factor"); let r = tryRat(parse(t)); if (!r) throw bad("Factor works on polynomials, like x^2 + 5x + 6.");
    r = reduce(r);
    if (isC(r.n) && isC(r.d)) { const q = qd(cOf(r.n), cOf(r.d)); return q.d === 1n && abs(q.n) > 1n && abs(q.n) < 10n ** 12n ? { lines: [(q.n < 0n ? "-1 × " : "") + primes(abs(q.n))] } : { lines: [qs(q)] }; }
    const n = factorPoly(r.n), d = factorPoly(r.d), top = isC(r.d) ? { c: qd(n.c, d.c), list: n.list } : n, s = ftext(top) + (isC(r.d) ? "" : "/(" + ftext(d) + ")");
    const left = n.list.concat(d.list).filter(([p]) => pvars(p).length === 1 && p.size && tdeg([...p.keys()].sort(order)[0]) > 5).length, plain = n.list.length === 1 && n.list[0][1] === 1 && abs(top.c.n) === 1n && top.c.d === 1n && isC(r.d);
    return { lines: [s], note: plain && n.list[0][0].size > 1 ? "It can't be factored any further with whole numbers." + (pvars(n.list[0][0]).length > 1 ? " (With several letters, I only check common patterns.)" : "") : left ? "The longest piece might still factor further." : "" };
  }
  function primeList(n) { const out = []; for (let k = 2n; k * k <= n; k += k === 2n ? 1n : 2n) { let e = 0; while (n % k === 0n) { n /= k; e++; } if (e) out.push([k, e]); } if (n > 1n) out.push([n, 1]); return out; }
  const primes = n => primeList(n).map(([p, e]) => p + (e > 1 ? "^" + e : "")).join(" × ") || "1";

  // ---------- calculus (always in radians) ----------
  const oneVar = (node, want) => { const vs = varsOf(node); return want || pickVar(vs) || "x"; };
  function derivative(t, want, times = 1) {
    noEq(t.replace(/^\s*(y|[a-z]\(\s*[a-z]\s*\))\s*=/i, ""), "Derivative");
    const node = parse(t.replace(/^\s*(y|[a-z]\(\s*[a-z]\s*\))\s*=/i, "")), v = oneVar(node, want); let d = node;
    try { for (let i = 0; i < times; i++) d = M.derivative(d, v, { simplify: false }); } catch (e) { throw bad("I don't know the derivative of something in there."); }
    return { lines: [tidy(d)], node: d, v };
  }
  function linear(node, v) {   // u = kv + c → k as text, else null
    const r = tryRat(node); if (!r || !isC(r.d)) return null; const c = coefs(r.n, v); if (c.length !== 2 || !c[1].size) return null;
    return `((${code(c[1])})/(${code(r.d)}))`;
  }
  function anti(n, v) {   // text of an antiderivative (math.js style: log = ln), or null
    if (n.isParenthesisNode) return anti(n.content, v);
    const has = x => varsOf(x).includes(v), S = x => "(" + x.toString() + ")";
    if (!has(n)) return `${S(n)}*${v}`;
    if (n.isOperatorNode && (n.fn === "add" || n.fn === "subtract")) { const a = anti(n.args[0], v), b = anti(n.args[1], v); return a && b ? `${a} ${n.op} (${b})` : null; }
    if (n.isOperatorNode && n.fn === "unaryMinus") { const a = anti(n.args[0], v); return a ? `-(${a})` : null; }
    const r = tryRat(n);
    if (r) {
      const q = reduce(r), dk = [...q.d.keys()];
      if (dk.length === 1) {   // powers of v, including 1/v
        const m = new Map(mono(dk[0])).get(v) || 0, rest = kmul(dk[0], key([[v, m]]), -1), dt = "(" + code(P(rest, q.d.get(dk[0]))) + ")";
        return coefs(q.n, v).map((c, i) => { if (!c.size) return ""; const e = i - m + 1, k = `(${code(c)})/${dt}`; return e ? `${k}*${v}^(${e})/(${e})` : `${k}*log(abs(${v}))`; }).filter(Boolean).join(" + ");
      }
      const u = uni(q.d, v), w = uni(q.n, v);
      if (u && w && w.length === 1 && u.length === 3 && !u[1].n && u[0].n * u[2].n > 0n) { const a = u[2], c = u[0], ac = qm(a, c); return `(${qs(w[0])})/${a.n < 0n ? "(-1)*" : ""}sqrt(${qs(ac)})*atan(${v}*sqrt(${qs(ac)})/(${qs(c.n < 0n ? qn(c) : c)}))`.replace("/(-1)*", "/(-1)/"); }
    }
    // split off factors without v, and polynomial factors
    const top = [], bot = [];
    (function walk(x, up) { if (x.isParenthesisNode) return walk(x.content, up); if (x.isOperatorNode && x.fn === "multiply") { walk(x.args[0], up); walk(x.args[1], up); } else if (x.isOperatorNode && x.fn === "divide") { walk(x.args[0], up); walk(x.args[1], !up); } else if (x.isOperatorNode && x.fn === "unaryMinus") { top.push(con(-1)); walk(x.args[0], up); } else (up ? top : bot).push(x); })(n, true);
    const cT = top.filter(x => !has(x)), cB = bot.filter(x => !has(x)), gT = top.filter(has), gB = bot.filter(has);
    const c = cT.length || cB.length ? `(${cT.map(S).join("*") || 1})/(${cB.map(S).join("*") || 1})*` : "";
    const poly = gT.filter(x => { const q = tryRat(x); return q && isC(q.d); }), other = gT.filter(x => !poly.includes(x));
    const wave = x => {   // [function that gives the j-th repeated integral] for sin, cos, e^u
      if (x.isFunctionNode && x.args.length === 1) { const f = x.fn.name, k = linear(x.args[0], v), u = x.args[0].toString(); if (!k) return null;
        if (f === "exp") return j => `e^(${u})/${k}^${j}`;
        const cyc = { sin: ["sin", "-cos", "-sin", "cos"], cos: ["cos", "sin", "-cos", "-sin"] }[f]; if (cyc) return j => `(${cyc[j % 4]}(${u}))/${k}^${j}`; }
      if (x.isOperatorNode && x.fn === "pow" && !has(x.args[0])) { const k = linear(x.args[1], v), b = x.args[0], u = x.args[1].toString(); if (!k) return null; return b.isSymbolNode && b.name === "e" ? j => `e^(${u})/${k}^${j}` : j => `(${b.toString()})^(${u})/(${k}*log(${b.toString()}))^${j}`; }
      return null;
    };
    if (other.length === 1 && poly.length && !gB.length) {
      const F = wave(other[0]); if (!F) return null;
      let p = poly.map(x => rat(x)).reduce((a, b) => ({ n: mul(a.n, b.n), d: mul(a.d, b.d) })), out = []; p = scale(p.n, qd(ONE, cOf(p.d)));
      for (let j = 1; p.size; j++) { out.push(`${j % 2 ? "" : "-"}(${code(p)})*${F(j)}`); const q = coefs(p, v); p = new Map(); q.forEach((x, i) => { if (i) p = add(p, mul(x, P(i > 1 ? v + ":" + (i - 1) : "", Q(BigInt(i))))); }); }
      return `${c}(${out.join(" + ")})`;
    }
    if (gT.length + gB.length !== 1) return null;
    let g = gT[0] || gB[0], e = gT.length ? 1 : -1; while (g.isParenthesisNode) g = g.content;
    if (g.isOperatorNode && g.fn === "pow" && !has(g.args[1])) { let x; try { x = g.args[1].compile().evaluate(); } catch (_) { return null; } if (typeof x !== "number") return null; e *= x; g = g.args[0]; while (g.isParenthesisNode) g = g.content; }
    else if (e === 1) { const F = wave(g); if (F) return c + F(1); }
    if (g.isFunctionNode && g.fn.name === "sqrt") { e /= 2; g = g.args[0]; }
    const E = x => { const f = frac(x); return f ? `(${f[0]}/${f[1]})` : `(${x})`; };
    let k = linear(g, v), u = g.toString();
    if (k) return e === -1 ? `${c}log(abs(${u}))/${k}` : `${c}(${u})^${E(e + 1)}/(${E(e + 1)}*${k})`;
    if (!g.isFunctionNode || g.args.length !== 1) { if (e === -1) { const F = wave(g); if (F && g.fn === "pow") return anti(M.parse(`${c}(${g.args[0]})^(-(${g.args[1]}))`), v); } return null; }
    const f = g.fn.name; k = linear(g.args[0], v); u = g.args[0].toString(); if (!k) return null;
    const T = { "tan1": `-log(abs(cos(${u})))`, "cot1": `log(abs(sin(${u})))`, "sec1": `log(abs(sec(${u}) + tan(${u})))`, "csc1": `-log(abs(csc(${u}) + cot(${u})))`, "sec2": `tan(${u})`, "cos-2": `tan(${u})`, "csc2": `-cot(${u})`, "sin-2": `-cot(${u})`,
      "log1": `((${u})*log(${u}) - (${u}))`, "log101": `((${u})*log(${u}) - (${u}))/log(10)`, "sinh1": `cosh(${u})`, "cosh1": `sinh(${u})`, "sin2": `((${u})/2 - sin(2*(${u}))/4)`, "cos2": `((${u})/2 + sin(2*(${u}))/4)`, "tan2": `(tan(${u}) - (${u}))` }[f + e];
    return T ? `${c}(${T})/${k}` : null;
  }
  function integral(t, want, from, to) {
    noEq(t, "Integral");
    const node = parse(t), v = oneVar(node, want), f = compile(node, v), lone = varsOf(node).every(x => x === v); let text = "", F = null;
    try { const a = anti(node, v); if (a) F = M.parse(a); } catch (e) { if (e.friendly) throw e; }
    if (F && lone) {   // check it: its slope has to match the original
      const G = compile(F, v); let seen = 0, wrong = 0;
      for (const x of [.37, 1.21, 2.6, -.83, -1.9, 4.4]) { const y = f(x), s = (G(x + 1e-4) - G(x - 1e-4)) / 2e-4; if (!Number.isFinite(y + s)) continue; seen++; if (Math.abs(y - s) > 1e-4 * (1 + Math.abs(y))) wrong++; }
      if (wrong || !seen) F = null;
    }
    if (F) text = tidy(F);
    const lines = [], some = String(from || "").trim() || String(to || "").trim();
    if (some) {
      if (!lone) throw bad("For a number answer, use only one letter.");
      const lim = s => { const x = compile(parse(s))(); if (!Number.isFinite(x)) throw bad("Type a number in both From and To (or leave both empty)."); return x; };
      if (!String(from || "").trim() || !String(to || "").trim()) throw bad("Type a number in both From and To (or leave both empty).");
      const a = lim(from), b = lim(to), [y, digits] = area(f, a, b), e = exact(y);
      lines.push(digits < 12 ? `≈ ${num(y, digits)}` : e ? e + also(y) : num(y, 11));
    }
    if (text) lines.push(some ? `Antiderivative: ${text} + C` : `${text} + C`);
    if (!lines.length) throw bad("I couldn't find a formula for that one. Fill in From and To to get a number.");
    return { lines };
  }
  function area(f, a, b) {   // tanh-sinh on 8 pieces → [value, digits you can trust]
    if (a === b) return [0, 12];
    const sum = h => { let S = 0, A = 0; for (let p = 0; p < 8; p++) { const l = a + (b - a) * p / 8, w = (b - a) / 8; let edge = 0;
      for (let t = -3.4; t <= 3.4 + 1e-9; t += h) { const s = Math.PI / 2 * Math.sinh(t), q = 1 / (1 + Math.exp(-2 * s)), W = Math.PI / 2 * Math.cosh(t) / Math.cosh(s) ** 2 / 2 * w * h, x = s < 0 ? l + w * q : l + w - w / (1 + Math.exp(2 * s)); const y = f(x);
        if (!Number.isFinite(y)) { if (Math.abs(t) > 2.8) continue; throw bad("The function isn't defined everywhere between those limits."); }
        S += y * W; A += Math.abs(y * W); if (Math.abs(t) > 3.3) edge = Math.max(edge, Math.abs(y * W) / h); }
      if (edge > 1e-4 * (A + 1e-9)) throw bad("The area is infinite between those limits."); } return [S, A]; };
    const [x] = sum(.1), [y, A] = sum(.05), err = Math.abs(x - y) / (A || 1);
    if (err > 1e-3) throw bad("I couldn't get a reliable answer. The function may shoot up to infinity between those limits.");
    return [Math.abs(y) < 1e-13 * A ? 0 : Number(y.toPrecision(14)), err < 1e-11 ? 12 : err < 1e-7 ? 6 : 4];
  }

  // text → HTML with raised powers. Everything is escaped first
  function html(s) {
    s = String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/ \* /g, "·").replace(/-/g, "−");
    let out = ""; for (let i = 0; i < s.length; i++) {
      if (s[i] !== "^") { out += s[i]; continue; }
      let j = i + 1; if (s[j] === "(") { let d = 0; do { if (s[j] === "(") d++; if (s[j] === ")") d--; j++; } while (j < s.length && d); out += "<sup>" + html_(s.slice(i + 2, j - 1)) + "</sup>"; }
      else { const m = /^−?(\d+(\.\d+)?|[A-Za-zπ])/.exec(s.slice(j)); if (!m) { out += "^"; continue; } j += m[0].length; out += "<sup>" + m[0] + "</sup>"; }
      i = j - 1;
    }
    return out;
  }
  const html_ = s => s.replace(/\^/g, "^");
  return { bad, clean, prep, parse, varsOf, compile, num, exact, solve, simplify, expand, factor, derivative, integral, primes, primeList, scan, low, html, say, gcd };
})();
