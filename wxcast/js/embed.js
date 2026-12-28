// Only used by GTP. weather.html shows this channel in a frame (index.html?embed=1&lat=..&lon=..) with its own location search and buttons,
// so the set, wood panelling and tuner are hidden here and the page drives the channel through window.WX. Opened on its own, nothing changes.
// Loads after data.js (it sets the place and units) and before main.js.
const EMBED = (() => {
  const q = new URLSearchParams(location.search), lat = parseFloat(q.get('lat')), lon = parseFloat(q.get('lon'));
  if (!q.has('embed') || !isFinite(lat) || !isFinite(lon)) return null;
  document.documentElement.classList.add('embed');
  units = q.get('units') === 'C' ? 'C' : 'F';
  loc = { name: q.get('name') || 'My location', region: q.get('region') || '', lat, lon };
  if (loc.region) loc.region = stateAbbr(loc.region);
  else if (STATES.some(s => s.slice(0, -3) === loc.name)) loc.region = stateAbbr(loc.name);   // "New York, New York" arrives as just "New York"
  addEventListener('keydown', e => { if (e.key.toLowerCase() === 'l') e.stopImmediatePropagation(); }, true);   // the page picks the place
  return { outside: false };
})();
// Browsers keep sound off until the first click or key press, so music that was left on last time starts out silent. Every click and key tries to start it.
// If the very click that got the sound going was on the music button (or was the M key), the music must stay on instead of being switched off.
let woke = false;
const silent = () => document.readyState === 'complete' && (audio.on || voice.on) && !!audio.syn && audio.syn.ctx.state !== 'running';
const wake = first => {                      // first = the start of a click, tap or key press. Taps only count as one when the finger lifts, so the page calls this for both ends.
  if (first) woke = silent();
  if (silent()) audio.syn.ctx.resume().then(tellPage, () => {});
};
if (EMBED) {
  for (const k of ['pointerdown', 'keydown']) addEventListener(k, () => wake(true), true);
  for (const k of ['pointerup', 'click']) addEventListener(k, () => wake(false), true);
  addEventListener('keydown', e => { if (woke && (audio.on && e.key.toLowerCase() === 'm' || voice.on && e.key.toLowerCase() === 'v')) { woke = false; e.stopImmediatePropagation(); } }, true);
}
if (EMBED) window.WX = {
  onchange: null, onoutside: null,           // set by the page
  channels: () => SCREENS.map((s, i) => ({ label: s.label, on: i === cur })),
  show: i => show(i, true), step: d => step(d, true), pause: hush => pause(hush), music: () => {
    if (woke && audio.on) { woke = false; return tellPage(); }
    music();
  },
  voice: () => { if (woke && voice.on) { woke = false; return tellPage(); } talk(); },
  quiet: () => { woke = false; voice.resting = true; voice.hush(); tellPage(); },    // the page is showing something else: no announcer, but music that's on plays along
  back: () => { voice.resting = false; tellPage(); }, nextTrack: () => nextTrack(),
  crt: () => $('crt').click(),
  get paused() { return paused; }, get musicOn() { return audio.on; }, get voiceOn() { return voice.on; }, get crtOn() { return crt; }, get track() { return audio.track.name; },
  get outside() { return EMBED.outside; },
  wake, get silent() { return silent(); }     // silent = on, but the browser hasn't allowed sound yet
};
const tellPage = () => { if (EMBED) window.WX.onchange?.(); };
