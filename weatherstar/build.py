#!/usr/bin/env python3
"""Rebuilds this folder from the WeatherStar 4000+ source (needs macOS, no Node):

    git clone --depth 1 https://github.com/netbymatt/ws4kp /tmp/ws4kp
    python3 weatherstar/build.py /tmp/ws4kp

It copies the project's files, joins its scripts into one, and renders its page. Nothing in its code is changed.
"""
import json, os, re, shutil, subprocess, sys, tempfile

SRC, OUT = os.path.abspath(sys.argv[1]), os.path.dirname(os.path.abspath(__file__))
JSC = "/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc"
read = lambda p: open(p, encoding="utf8").read()
VERSION = json.loads(read(SRC + "/package.json"))["version"]


def write(path, text):
    os.makedirs(os.path.dirname(os.path.join(OUT, path)), exist_ok=True)
    with open(os.path.join(OUT, path), "w", encoding="utf8") as f:
        f.write(text)


# ---------- files ----------
for d in ("fonts", "images", "music", "data", "styles", "scripts"):
    shutil.rmtree(os.path.join(OUT, d), ignore_errors=True)
shutil.copytree(SRC + "/server/fonts", OUT + "/fonts")
shutil.copytree(SRC + "/server/images", OUT + "/images", ignore=shutil.ignore_patterns("social"))
shutil.copytree(SRC + "/server/music/default", OUT + "/music")
os.makedirs(OUT + "/data")   # the zone outlines (42 MB) are left out: it asks the National Weather Service for those instead
for f in ("travelcities", "regionalcities", "stations"):
    shutil.copy(f"{SRC}/datagenerators/output/{f}.json", OUT + "/data/")
shutil.copy(SRC + "/LICENSE", OUT + "/LICENSE")
write("styles/ws.min.css", re.sub(r"/\*# sourceMappingURL=.*?\*/", "", read(SRC + "/server/styles/ws.min.css")))
write("playlist.json", json.dumps({"availableFiles": sorted(f for f in os.listdir(OUT + "/music") if f.endswith(".mp3"))}))

# ---------- scripts: one function per module, run in the order the browser would ----------
ROOT = SRC + "/server/scripts/"
IMPORT = re.compile(r"""^import\s+(?:([^;'"]*?)\s+from\s+)?['"]([^'"]+)['"];?[ \t]*""", re.M)
FROM = re.compile(r"^export\s+(\*|\{[^}]*\})\s+from\b", re.M)
order, code = [], {}


def pairs(text):   # "a, b as c" -> [(a, a), (b, c)]
    out = []
    for item in re.sub(r"//.*|/\*.*?\*/", "", text).split(","):
        w = item.split()
        if w:
            out.append((w[0], w[-1]))
    return out


def load(path):
    if path in code:
        return
    code[path] = ""   # marks it as started, for modules that import each other
    s, names, binds = read(ROOT + path), [], []
    if FROM.search(s):
        sys.exit(f"{path}: 'export … from' isn't handled")
    deps = []

    def imp(m):
        dep = os.path.normpath(os.path.join(os.path.dirname(path), m[2]))
        deps.append(dep)
        what = m[1] or ""
        named = re.search(r"\{(.*)\}", what, re.S)
        for a, b in pairs(named[1]) if named else []:
            names.append(b); binds.append((dep, f"{b} = m.{a}"))
        rest = re.sub(r",?\s*\{.*\}\s*,?", "", what, flags=re.S).strip()
        if rest.startswith("*"):
            names.append(rest.split()[-1]); binds.append((dep, f"{names[-1]} = m"))
        elif rest:
            names.append(rest); binds.append((dep, f"{rest} = m.default"))
        return "\n" * m[0].count("\n")

    s = IMPORT.sub(imp, s)
    outs = []
    s = re.sub(r"^export\s*\{(.*?)\};?", lambda m: outs.extend(pairs(m[1])) or "", s, flags=re.M | re.S)

    def decl(m):
        outs.append((m[2], m[2])); return m[1] + m[2]
    s = re.sub(r"^export\s+((?:async\s+)?(?:function\*?|class|const)\s+)(\w+)", decl, s, flags=re.M)
    s = re.sub(r"^export\s+default\s+", "__exp.default = ", s, flags=re.M)
    if re.search(r"^(export|import)\b", s, re.M):
        sys.exit(f"{path}: an import or export wasn't understood")
    for d in deps:
        load(d)
    by = {}
    for d, b in binds:
        by.setdefault(d, []).append(b)
    head = (f"let {', '.join(names)};\n" if names else "") + "".join(
        f"__use({json.dumps(d)}, (m) => {{ {'; '.join(b)}; }});\n" for d, b in by.items())
    tail = "".join(f"\n__exp.{b} = {a};" for a, b in outs)
    code[path] = f"// ---------- {path}\n__def({json.dumps(path)}, function (__exp) {{\n{head}{s}{tail}\n}});\n"
    order.append(path)


load("ws.mjs")
write("scripts/ws.js", f"""// WeatherStar 4000+ {VERSION} by Matt Walsh, MIT licensed (../LICENSE). https://github.com/netbymatt/ws4kp
// Its {len(order)} script files joined by ../build.py. Don't edit this file.
'use strict';
const __mods = {{}}, __wait = {{}};
const __def = (id, run) => {{ const m = __mods[id] = {{}}; run.call(undefined, m); (__wait[id] || []).forEach((f) => f(m)); delete __wait[id]; m.__done = true; }};
// hands over what a module exports, now if it has run, or as soon as it has (modules that import each other)
const __use = (id, f) => {{ if (__mods[id]?.__done) f(__mods[id]); else (__wait[id] ??= []).push(f); }};
""" + "".join(code[p] for p in order))

# ---------- page: a tiny EJS renderer, just enough for the project's templates ----------
RENDER = r"""
const V = arguments[0], version = arguments[1];
function render(file, locals) {
  const src = readFile(V + "/" + file), dir = file.includes("/") ? file.slice(0, file.lastIndexOf("/") + 1) : "";
  let js = "let __o='';with(locals){", i = 0, m; const re = /<%([-=#]?)([\s\S]*?)%>/g;
  while ((m = re.exec(src))) {
    js += "__o+=" + JSON.stringify(src.slice(i, m.index)) + ";"; i = re.lastIndex;
    js += m[1] === "#" ? "" : m[1] ? "__o+=(" + m[2].trim() + ");" : m[2] + "\n";
  }
  js += "__o+=" + JSON.stringify(src.slice(i)) + ";}return __o;";
  return new Function("locals", "include", js)(locals, (f, l) => render(dir + f, Object.assign({}, locals, l)));
}
print(render("index.ejs", { production: false, serverAvailable: false, version, OVERRIDES: {}, query: {} }));
"""
with tempfile.NamedTemporaryFile("w", suffix=".js") as t:
    t.write(RENDER); t.flush()
    html = subprocess.run([JSC, t.name, "--", SRC + "/views", VERSION], check=True, capture_output=True, text=True).stdout


def swap(old, new):
    global html
    if html.count(old) != 1:
        sys.exit("index.ejs changed, look for: " + old)
    html = html.replace(old, new)


html = re.sub(r'\s*<link rel="(?:manifest|apple-touch-icon|prefetch)"[^>]*>|\s*<meta property="og:[^>]*>|\s*<!--<script.*?-->', "", html)
swap('<meta charset="utf-8" />', f"""<meta charset="utf-8" />
	<!-- WeatherStar 4000+ {VERSION} by Matt Walsh, MIT licensed (see LICENSE). https://github.com/netbymatt/ws4kp
	     Made by build.py, don't edit. Shown inside ../weather.html by ../js/weather.js. -->
	<script>
		// keep its saved settings apart from GTP's and the games' (it uses common names like "Settings" and "play")
		(() => {{
			const real = window.localStorage, p = 'gtp-ws:';
			Object.defineProperty(window, 'localStorage', {{ value: {{
				getItem: (k) => real.getItem(p + k), setItem: (k, v) => real.setItem(p + k, v), removeItem: (k) => real.removeItem(p + k),
			}} }});
		}})();
	</script>""")
swap('<script type="module" src="scripts/ws.mjs"></script>', f'<script src="scripts/ws.js?v={VERSION}" defer></script>')
write("index.html", re.sub(r"\n(?:[ \t]*\n)+", "\n\n", html).replace("<body >", "<body>"))
print(f"WeatherStar 4000+ {VERSION}: {len(order)} scripts joined")
