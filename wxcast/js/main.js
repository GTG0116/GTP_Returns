const $ = id => document.getElementById(id), view = $('screen'), vc = view.getContext('2d');
let cur = 0, on = performance.now(), paused = false, crt = store.get('crt', true), failed = false, loading = true, fade = 1, last = performance.now(), overlay = null;
let elapsed = 0;
const prev = mk(W, H), order = Array.from({ length: 40 * 30 }, Math.random);
const calm = matchMedia('(prefers-reduced-motion: reduce)');

function show(i, user) {
  prev.getContext('2d').drawImage(scr, 0, 0); fade = calm.matches ? 1 : 0;
  cur = (i + SCREENS.length) % SCREENS.length; elapsed = 0; voice.visit++;
  if (wx) SCREENS[cur].enter?.();
  if (user) audio.blip();
  document.querySelectorAll('[data-ch]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.ch === cur));
  tellPage();
}
const allowed = i => { const s = SCREENS[(i + SCREENS.length) % SCREENS.length]; return !s.auto || s.auto(); };
function step(d, user) { let i = cur + d; for (let n = 0; n < SCREENS.length && !allowed(i); n++) i += d; show(i, user); }

function frame(now) {
  requestAnimationFrame(frame);
  if (now - last < 30) return;
  const dt = Math.min(.1, (now - last) / 1000), t = now / 1000; last = now;
  if (!wx) { standby(t, failed); BOT = 480; }
  else {
    layoutBar(dt);
    const s = SCREENS[cur];
    try { s.draw(elapsed, dt); } catch (e) { if (!s.broken) console.error(s.id, e); s.broken = true; chrome(s.label); noData(); }
    // warm up the radar one screen ahead so the loop is ready when it airs
    const up = SCREENS[(cur + 1) % SCREENS.length].id;
    if (['regional', 'local', 'national'].includes(up) && allowed(cur + 1)) radarView(up);
    if (fade < 1) {
      fade += dt / .45; const p = prev;
      order.forEach((o, i) => { if (o > fade) { const x = i % 40 * 16, y = (i / 40 | 0) * 16; if (y < BOT) c.drawImage(p, x, y, 16, 16, x, y, 16, 16); } });
    }
    bottomBar(dt, t); nowPlaying(); voice.watch();
    if (paused && t % 1.2 < .8) { R(528, 80, 96, 22, '#000'); T('PAUSED', 576, 84, S, COL.yellow, .5); }
    if (!paused) {
      elapsed += dt;
      if (elapsed > s.dur() && (!(s.done && liveAlerts().length) || s.done()) && !voice.busy && $('tuner').hidden) step(1);   // let the voice finish first
    } else if (/regional|local$|national/.test(s.id)) elapsed += dt;   // keep the radar loop moving while paused
  }
  present();
}
function present() {
  const k = view.width / W;
  vc.imageSmoothingEnabled = false; vc.drawImage(scr, 0, 0, view.width, view.height);
  if (crt && overlay) vc.drawImage(overlay, 0, 0);
}
function resize() {
  const k = Math.max(2, Math.min(5, Math.ceil(view.clientWidth * devicePixelRatio / W)));
  if (overlay && view.width === W * k) return;
  view.width = W * k; view.height = H * k;
  overlay = mk(view.width, view.height); const g = overlay.getContext('2d');
  for (let y = 0; y < H; y += 2) { g.fillStyle = 'rgba(0,0,0,.24)'; g.fillRect(0, (y + 1) * k, W * k, k); g.fillStyle = 'rgba(255,255,255,.035)'; g.fillRect(0, y * k, W * k, k); }
  const v = g.createRadialGradient(W * k / 2, H * k / 2, H * k * .45, W * k / 2, H * k / 2, W * k * .66); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,8,.42)');
  g.fillStyle = v; g.fillRect(0, 0, W * k, H * k);
}
new ResizeObserver(resize).observe(view); resize();

/* ---------- data refresh ---------- */
let announced = '', known = null;          // known = alerts already seen for this place; null until the first good answer, which counts as "already there"
function spotNew() {
  if (alerts.state !== 'ok') return;
  const upgrade = a => alertKey(a) + (a.special || '');      // a warning raised to an emergency counts as new, a lowered one doesn't
  const list = liveAlerts(), fresh = known ? list.filter(a => !known.has(upgrade(a))) : [];
  known ??= new Set(); list.forEach(a => known.add(alertKey(a)).add(upgrade(a)));
  if (fresh.length && fresh[0] === list[0]) { crawl.id = list[0].id; crawl.x = W; }     // new and the most important: on the bar right away
  if (fresh.length) voice.newAlerts(fresh);
}
function announce() {                    // after every check: sound for new alerts, and a screen-reader mirror of the list
  spotNew();
  const s = liveAlerts().map(a => `${titleOf(a)} until ${fTime(a.end)}`).join('. ');
  if (s !== announced) $('live').textContent = announced = s;
}
async function refresh() {
  const l = loc;
  const al = loadAlerts();
  try { await loadWeather(); failed = false; } catch (e) {
    if (e.outside && EMBED) { failed = EMBED.outside = true; window.WX.onoutside?.(); return; }
    if (e.outside && l === loc) {         // e.g. a foreign city saved by an earlier version
      tune({ name: 'Chicago', region: 'IL', lat: 41.85, lon: -87.65 }); openTuner(); return say(USONLY, COL.orange);
    }
    console.warn(e); failed = true;
  }
  await al; if (l === loc) announce();
}
async function tune(place) {
  loc = place; store.set('loc', loc); wx = null; failed = false; alerts = { state: 'loading', list: [] }; crawl.i = 0; crawl.id = '';
  known = null; voice.hush(); WARN.at = 0;
  AL.key = ''; crawl.id = ''; crawl.i = 0; closeTuner(); show(0);
  await refresh();
}
setInterval(() => loadAlerts().then(announce), 60e3);
let tick = 0;
setInterval(() => { tick++; if (!wx ? true : tick % 20 === 0) refresh(); }, 30e3);
document.addEventListener('visibilitychange', () => { if (!document.hidden && wx && Date.now() - wx.at > 6e5) refresh(); });

/* ---------- controls (labels are drawn with the same bitmap font) ---------- */
const INK = '#201810';
function paint(el, text, sz = S, col = INK) {
  text = clean(text).toUpperCase(); const k = mk(textW(text, sz) + 2, 8 * sz.sy + 2), g = k.getContext('2d');
  if (col !== INK) rawText(g, text, 2, 2, sz, '#000'); rawText(g, text, 0, 0, sz, col);
  k.setAttribute('aria-hidden', 'true'); el.setAttribute('aria-label', text.toLowerCase()); el.replaceChildren(k);
}
SCREENS.forEach((s, i) => { const b = document.createElement('button'); b.dataset.ch = i; paint(b, s.label); b.onclick = () => show(i, true); $('channels').append(b); });
const btn = (id, label, fn) => { paint($(id), label); $(id).onclick = fn; };
const pause = hush => { paused = !paused; paint($('pause'), paused ? 'PLAY' : 'PAUSE'); if (hush !== true) audio.blip(660); tellPage(); };
const onTrack = () => { paint($('music'), audio.on ? 'MUSIC ON' : 'MUSIC OFF'); paint($('voice'), voice.on ? 'VOICE ON' : 'VOICE OFF'); paint($('track'), `TRACK ${audio.idx + 1}/${TRACKS.length}`); $('track').title = 'Next track. Now: ' + audio.track.name.toLowerCase(); tellPage(); };
const music = () => { audio.toggle(); onTrack(); };
const talk = () => { voice.toggle(); onTrack(); };
const nextTrack = () => { audio.skip(); onTrack(); };
const full = () => document.fullscreenElement ? document.exitFullscreen() : $('tv').requestFullscreen?.();
btn('prev', '◀ PREV', () => step(-1, true)); btn('next', 'NEXT ▶', () => step(1, true)); btn('pause', 'PAUSE', pause);
btn('music', 'MUSIC OFF', music); btn('voice', 'VOICE', talk); btn('track', 'TRACK', nextTrack); onTrack(); btn('full', 'FULLSCREEN', full);
btn('loc', 'LOCATION', () => $('tuner').hidden ? openTuner() : closeTuner());
btn('units', '°' + units, () => { units = units === 'F' ? 'C' : 'F'; store.set('units', units); paint($('units'), '°' + units); fcKey = AL.key = ''; if (wx) refresh(); });
btn('crt', crt ? 'CRT ON' : 'CRT OFF', () => { crt = !crt; store.set('crt', crt); paint($('crt'), crt ? 'CRT ON' : 'CRT OFF'); tellPage(); });

addEventListener('keydown', e => {
  if (e.key === 'Escape') return closeTuner();
  if (e.target.tagName === 'INPUT' || e.metaKey || e.ctrlKey || e.altKey) return;
  const al = SCREENS[cur].id === 'alerts', k = e.key.toLowerCase();
  if (k === 'arrowleft') step(-1, true); else if (k === 'arrowright') step(1, true);
  else if (al && k === 'arrowdown') alScroll(52); else if (al && k === 'arrowup') alScroll(-52);
  else if (al && k === 'pagedown') alJump(1); else if (al && k === 'pageup') alJump(-1);
  else if (k === ' ' && e.target.tagName !== 'BUTTON') pause();
  else if (k === 'l') openTuner(); else if (k === 'm') music(); else if (k === 'n') nextTrack(); else if (k === 'v') talk(); else if (k === 'f') full(); else return;
  e.preventDefault();
});
const onAlerts = () => wx && SCREENS[cur].id === 'alerts' && AL.h;
view.addEventListener('wheel', e => { if (onAlerts()) { alScroll(e.deltaY * .6); e.preventDefault(); } }, { passive: false });
let drag = null;
view.addEventListener('pointerdown', e => {
  if (!onAlerts()) return;
  const r = view.getBoundingClientRect(), k = W / r.width; drag = { y: e.clientY, k, bar: (e.clientX - r.left) * k > 600 }; view.setPointerCapture(e.pointerId);
});
view.addEventListener('pointermove', e => { if (!drag) return; const d = (e.clientY - drag.y) * drag.k; drag.y = e.clientY; alScroll(drag.bar ? d * AL.h / 330 : -d); });
view.addEventListener('pointerup', () => drag = null); view.addEventListener('pointercancel', () => drag = null);

/* ---------- location tuner ---------- */
const USONLY = 'UNITED STATES LOCATIONS ONLY';
const say = (s, col = COL.cyan) => paint($('msg'), s || ' ', S, col);
function openTuner() { $('tuner').hidden = false; $('results').replaceChildren(); say('US CITY OR ZIP CODE'); $('q').value = ''; $('q').focus(); }
function closeTuner() { $('tuner').hidden = true; store.set('loc', loc); }
paint($('ttl'), 'SELECT LOCATION', L, COL.yellow); paint($('go'), 'SEARCH'); paint($('geo'), 'USE MY LOCATION'); paint($('chase'), 'FIND ACTIVE ALERTS'); paint($('close'), 'CLOSE');
$('close').onclick = closeTuner;
$('search').onsubmit = async e => {
  e.preventDefault(); const q = $('q').value.trim(); if (!q) return;
  say('SEARCHING...'); $('results').replaceChildren();
  try {
    const r = await searchPlaces(q);
    if (!r.length) return say('NO US MATCH. CHECK SPELLING OR TRY A ZIP', COL.orange);
    say('PICK ONE');
    r.forEach(p => { const b = document.createElement('button'); b.type = 'button'; paint(b, fit(`${p.name}, ${p.region}`, 34)); b.onclick = () => tune({ name: p.name, region: p.region, lat: p.lat, lon: p.lon }); $('results').append(b); });
  } catch { say('SEARCH UNAVAILABLE. TRY AGAIN', COL.orange); }
};
$('geo').onclick = () => {
  if (!navigator.geolocation) return say('LOCATION NOT SUPPORTED HERE', COL.orange);
  say('LOCATING...');
  navigator.geolocation.getCurrentPosition(async p => { const lat = +p.coords.latitude.toFixed(3), lon = +p.coords.longitude.toFixed(3); const p2 = await nameFor(lat, lon); p2 ? tune({ ...p2, lat, lon }) : say(USONLY, COL.orange); },
    () => say('LOCATION BLOCKED. TYPE A CITY INSTEAD', COL.orange), { timeout: 15000 });
};
$('chase').onclick = async () => {
  say('SCANNING THE COUNTRY...');
  try { const p = await findAlertPlace(); p ? tune(p) : say('NO LAND ALERTS FOUND', COL.orange); } catch { say('ALERT FEED UNAVAILABLE', COL.orange); }
};

if (voice.on) audio.ready();
show(0); refresh(); requestAnimationFrame(frame);
if (!EMBED && !store.get('loc')) openTuner();
