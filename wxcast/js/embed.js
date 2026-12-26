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
if (EMBED) window.WX = {
  onchange: null, onoutside: null,           // set by the page
  channels: () => SCREENS.map((s, i) => ({ label: s.label, on: i === cur })),
  show: i => show(i, true), step: d => step(d, true), pause: () => pause(), music: () => music(), nextTrack: () => nextTrack(),
  crt: () => $('crt').click(),
  get paused() { return paused; }, get musicOn() { return audio.on; }, get crtOn() { return crt; }, get track() { return audio.track.name; },
  get outside() { return EMBED.outside; },
  wake: () => { if (audio.on) audio.syn.ctx.resume(); }   // browsers hold sound back until the first click
};
const tellPage = () => { if (EMBED) window.WX.onchange?.(); };
