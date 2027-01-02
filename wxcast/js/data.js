// Live data, United States only: National Weather Service API, with other NWS systems (backup.js) when it is down, and Open-Meteo filling gaps and as the last resort.
const NWS = 'https://api.weather.gov', OM = 'https://api.open-meteo.com/v1/forecast';
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('gtpwxcast.' + k) ?? localStorage.getItem('retrocast.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('gtpwxcast.' + k, JSON.stringify(v)); } catch { } } };
let units = store.get('units', 'F');
let loc = store.get('loc', { name: 'Chicago', region: 'IL', lat: 41.85, lon: -87.65 });
let wx = null;                       // the weather model used by every screen
let alerts = { state: 'loading', list: [] };   // loading | ok | error

async function getJSON(url, tries = 2, as = 'json') {
  for (let i = 0; ; i++) {
    let status = 0;
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(20000) });
      status = r.status;
      if (r.ok) return await r[as]();
      throw Object.assign(new Error('HTTP ' + status), { status });
    } catch (e) {
      if (i + 1 >= tries || (status >= 400 && status < 500 && status !== 429)) throw e;
      await new Promise(r => setTimeout(r, 1200 * (i + 1)));
    }
  }
}

/* ---------- units & formatting (model is always F / mph / inHg / miles / feet) ---------- */
const ok = v => v !== null && v !== undefined && !Number.isNaN(v);
const cToF = v => ok(v) ? v * 9 / 5 + 32 : null;
const conv = f => units === 'F' ? f : (f - 32) * 5 / 9;
const deg = f => ok(f) ? String(Math.round(conv(f)) || 0) : '--';
const spd = m => ok(m) ? Math.round(units === 'F' ? m : m * 1.60934) : null;
const spdU = () => units === 'F' ? 'MPH' : 'KM/H';
const fPress = p => !ok(p) ? '--' : units === 'F' ? p.toFixed(2) + ' IN' : Math.round(p * 33.8639) + ' HPA';
const fDist = m => !ok(m) ? '--' : units === 'F' ? (m < 3 ? +m.toFixed(1) : Math.round(m)) + ' MI' : (m * 1.60934 < 5 ? +(m * 1.60934).toFixed(1) : Math.round(m * 1.60934)) + ' KM';
const fCeil = ft => ft === Infinity ? 'UNLIMITED' : !ok(ft) ? '--' : units === 'F' ? Math.round(ft / 100) * 100 + ' FT' : Math.round(ft * .3048 / 10) * 10 + ' M';
const compass = d => ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'][Math.round(d / 22.5) % 16];
const fWind = (dir, m) => !ok(m) ? '--' : m < .5 ? 'CALM' : (ok(dir) ? compass(dir) + ' ' : '') + spd(m);
const tz = () => wx?.tz;
const fmt = (ms, o) => { try { return new Intl.DateTimeFormat('en-US', { timeZone: tz(), ...o }).format(ms).replace(/\u202f/g, ' '); } catch { return ''; } };
const fTime = ms => fmt(ms, { hour: 'numeric', minute: '2-digit' });
const fHour = ms => fmt(ms, { hour: 'numeric' });
const dayKey = ms => fmt(ms, { year: 'numeric', month: '2-digit', day: '2-digit' });
const localHour = ms => +fmt(ms, { hour: 'numeric', hourCycle: 'h23' });

function feelsLike(t, rh, w) {
  if (!ok(t)) return null;
  if (t <= 50 && ok(w) && w >= 3) return { label: 'WIND CHILL', v: 35.74 + .6215 * t - 35.75 * w ** .16 + .4275 * t * w ** .16 };
  if (t >= 80 && ok(rh) && rh >= 40) return { label: 'HEAT INDEX', v: -42.379 + 2.04901523 * t + 10.14333127 * rh - .22475541 * t * rh - .00683783 * t * t - .05481717 * rh * rh + .00122874 * t * t * rh + .00085282 * t * rh * rh - .00000199 * t * t * rh * rh };
  return null;
}

/* ---------- Open-Meteo ---------- */
const WMO = { 0: 'Clear', 1: 'Mostly Clear', 2: 'Partly Cloudy', 3: 'Cloudy', 45: 'Fog', 48: 'Freezing Fog', 51: 'Light Drizzle', 53: 'Drizzle', 55: 'Heavy Drizzle', 56: 'Freezing Drizzle', 57: 'Freezing Drizzle', 61: 'Light Rain', 63: 'Rain', 65: 'Heavy Rain', 66: 'Freezing Rain', 67: 'Freezing Rain', 71: 'Light Snow', 73: 'Snow', 75: 'Heavy Snow', 77: 'Flurries', 80: 'Rain Showers', 81: 'Rain Showers', 82: 'Heavy Showers', 85: 'Snow Showers', 86: 'Snow Showers', 95: 'Thunderstorm', 96: 'Thunderstorm Hail', 99: 'Thunderstorm Hail' };
const wmo = (code, day = 1) => { const s = WMO[code] || ''; return day ? s.replace('Mostly Clear', 'Mostly Sunny').replace(/^Clear$/, 'Sunny') : s; };
async function openMeteo(l) {
  const d = await getJSON(`${OM}?latitude=${l.lat}&longitude=${l.lon}&timezone=auto&timeformat=unixtime&forecast_days=8` +
    '&temperature_unit=fahrenheit&wind_speed_unit=mph' +
    '&current=temperature_2m,relative_humidity_2m,dew_point_2m,weather_code,wind_speed_10m,wind_direction_10m,wind_gusts_10m,pressure_msl,is_day,visibility' +
    '&hourly=temperature_2m,dew_point_2m,precipitation_probability,weather_code,wind_speed_10m,is_day' +
    '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset');
  const q = d.current, h = d.hourly, y = d.daily;
  const cond = wmo(q.weather_code, q.is_day);
  return {
    tz: d.timezone,
    cur: { temp: q.temperature_2m, rh: q.relative_humidity_2m, dew: q.dew_point_2m, windDir: q.wind_direction_10m, wind: q.wind_speed_10m, gust: q.wind_gusts_10m > q.wind_speed_10m + 8 ? q.wind_gusts_10m : null, press: q.pressure_msl / 33.8639, vis: ok(q.visibility) ? Math.min(q.visibility / 1609.34, 10) : null, ceil: null, cond, night: !q.is_day, station: 'MODEL ANALYSIS', time: q.time * 1000 },
    hourly: h.time.map((t, i) => ({ t: t * 1000, temp: h.temperature_2m[i], dew: h.dew_point_2m[i], pop: h.precipitation_probability[i], wind: h.wind_speed_10m[i], cond: wmo(h.weather_code[i], h.is_day[i]), night: !h.is_day[i] })),
    days: y.time.map((t, i) => ({ t: t * 1000 + 432e5, hi: y.temperature_2m_max[i], lo: y.temperature_2m_min[i], pop: y.precipitation_probability_max[i], cond: wmo(y.weather_code[i]) })),
    sun: y.time.map((t, i) => ({ t: t * 1000 + 432e5, rise: y.sunrise[i] * 1000, set: y.sunset[i] * 1000 }))
  };
}

/* ---------- National Weather Service ---------- */
const val = o => o?.value ?? null;
function parseObs(j, st) {
  const p = j.properties;
  if (val(p.temperature) === null || Date.now() - Date.parse(p.timestamp) > 3 * 36e5) return null;
  const kmh = v => ok(v) ? v / 1.60934 : null, layers = p.cloudLayers || [];
  const ceil = layers.find(x => /BKN|OVC|VV/.test(x.amount));
  return { temp: cToF(val(p.temperature)), rh: val(p.relativeHumidity), dew: cToF(val(p.dewpoint)), windDir: val(p.windDirection), wind: kmh(val(p.windSpeed)), gust: kmh(val(p.windGust)), press: ok(val(p.barometricPressure)) ? val(p.barometricPressure) / 3386.39 : null, vis: ok(val(p.visibility)) ? val(p.visibility) / 1609.34 : null, ceil: ceil ? (ok(val(ceil.base)) ? val(ceil.base) * 3.28084 : null) : layers.length ? Infinity : null, cond: p.textDescription || '', night: /\/night\//.test(p.icon || ''), station: st.name, id: st.id, time: Date.parse(p.timestamp) };
}
// NWS answers 404 for points outside its area
const point = async l => { try { return (await getJSON(`${NWS}/points/${l.lat.toFixed(4)},${l.lon.toFixed(4)}`)).properties; } catch (e) { if (e.status === 404) e.outside = true; throw e; } };
async function stationObs(pt) {
  const list = (await getJSON(pt.observationStations)).features.slice(0, 12).map(s => ({ id: s.properties.stationIdentifier, name: clean(s.properties.name) }));
  const obs = (await Promise.all(list.map(s => getJSON(`${NWS}/stations/${s.id}/observations/latest`, 1).then(j => parseObs(j, s)).catch(() => null)))).filter(Boolean);
  if (!obs.length) throw new Error('no stations reporting');
  return { cur: obs[0], nearby: obs.slice(0, 8) };
}
async function nws(l) {
  let pt = null, why = null;
  const P = point(l); P.then(p => pt = p, e => why = e);
  const f = p => p.temperatureUnit === 'C' ? cToF(p.temperature) : p.temperature;
  // each part switches to its backup on its own, because the API often fails for some requests and not others
  const [fc, hr, ob] = await Promise.allSettled([
    withBackup(async () => (await getJSON((await P).forecast + (units === 'C' ? '?units=si' : ''), 3)).properties.periods, () => backupForecast(l)),
    withBackup(async () => (await getJSON((await P).forecastHourly, 3)).properties.periods.map(p => ({ t: Date.parse(p.startTime), temp: f(p), dew: cToF(val(p.dewpoint)), pop: val(p.probabilityOfPrecipitation) || 0, wind: Math.max(...(p.windSpeed.match(/\d+/g) || [0]).map(Number)), cond: p.shortForecast, night: !p.isDaytime })), () => backupHourly(l)),
    withBackup(async () => stationObs(await P), () => backupObs(l), 12000)]);
  if (why?.outside) throw why;
  if ([fc, hr, ob].every(x => x.status === 'rejected') && !pt) throw why || fc.reason;
  const spot = pt ? null : await mapClick(l).then(mcPlace, () => null);
  const out = { tz: pt?.timeZone, tzGuess: spot?.tz, region: pt?.relativeLocation?.properties?.state || spot?.region, hourly: hr.value, ...ob.value };
  if (fc.status === 'fulfilled') {
    const ps = fc.value;
    out.text = ps.map(p => ({ name: p.name, text: p.detailedForecast }));
    const by = new Map();
    for (const p of ps) {
      const k = p.startTime.slice(0, 10), d = by.get(k) || { t: Date.parse(k + 'T18:00:00Z'), pop: 0 };
      if (p.isDaytime) { d.pop = val(p.probabilityOfPrecipitation) || 0; d.hi = f(p); d.cond = p.shortForecast; } else d.lo = f(p);
      by.set(k, d);
    }
    out.days = [...by.values()].filter(d => ok(d.hi));
  }
  return out;
}

async function loadWeather() {
  const l = loc;
  const [a, b] = await Promise.allSettled([nws(l), openMeteo(l)]);
  if (l !== loc) return;                               // location changed while loading
  // Only trust "outside the US" on first tune-in, not on a later hiccup.
  if (!wx && a.reason?.outside) throw Object.assign(new Error('outside US'), { outside: true });
  if (a.status === 'rejected' && b.status === 'rejected') throw new Error('no data');
  const N = a.value || {}, O = b.value || {};
  const cur = N.cur ? { ...N.cur } : O.cur || null;
  if (N.cur && O.cur) for (const k of ['rh', 'dew', 'wind', 'windDir', 'press', 'vis']) if (!ok(cur[k])) cur[k] = O.cur[k];
  if (cur && !cur.cond) cur.cond = O.cur?.cond || '';
  const days = N.days?.length ? N.days : O.days || [];
  const model = { tz: N.tz || O.tz || N.tzGuess, cur, days, hourly: N.hourly || O.hourly || [], nearby: N.nearby || [], sun: O.sun || [], text: N.text, source: N.hourly ? 'NWS' : 'OPEN-METEO', at: Date.now() };
  wx = model;
  if (!model.text) model.text = days.map((d, i) => ({ name: i ? fmt(d.t, { weekday: 'long' }) : 'Today', text: `${d.cond}. High ${deg(d.hi)}, low ${deg(d.lo)}.${d.pop ? ` Chance of precipitation ${d.pop} percent.` : ''}` }));
  if (N.region && !loc.region) loc.region = N.region;
}

/* ---------- alerts ---------- */
const tier = ev => /warning|emergency|evacuation/i.test(ev) ? 0 : /watch/i.test(ev) ? 1 : /advisory/i.test(ev) ? 2 : 3;
const SEV = { Extreme: 0, Severe: 1, Moderate: 2, Minor: 3 };
const TIERCOL = [{ bg: '#b00c0c', hi: '#ff5040', dk: '#600404' }, { bg: '#b84800', hi: '#ffa040', dk: '#682400' }, { bg: '#806400', hi: '#ffd840', dk: '#483800' }, { bg: '#006870', hi: '#50d8e0', dk: '#00383c' }];
// The rare top-level warnings get their own name and color. threat = the warning's damage threat tag. null = an ordinary alert, "considerable" flash flood and thunderstorm warnings included.
const SPECIALCOL = { bg: '#90107c', hi: '#ff80f0', dk: '#4c0440' };
function specialName(event, threat, text) {
  const kind = /^(Tornado|Flash Flood|Severe Thunderstorm) Warning$/i.exec(event)?.[1].toLowerCase(); if (!kind) return null;
  // updates can mention an emergency that is over: drop those mentions first
  const s = clean(text).replace(/\s+/g, ' ').replace(/emergency(?:\bst\.|[^.!]){0,100}?\b(?:no longer|cancel|expired|downgraded|not in effect)/gi, ''), is = /catastrophic/i.test(threat);
  if (kind === 'tornado') return is || /tornado emergency/i.test(s) ? 'Tornado Emergency' : /considerable/i.test(threat) || /particularly dangerous situation/i.test(s) ? 'PDS Tornado Warning' : null;
  if (kind === 'flash flood') return is || /flash flood emergency/i.test(s) ? 'Flash Flood Emergency' : null;
  return /extremely dangerous situation/i.test(s) ? 'EDS Severe Thunderstorm Warning' : null;
}
const specialOf = p => specialName(p.event, [p.parameters?.tornadoDamageThreat, p.parameters?.flashFloodDamageThreat].flat().join(' '), [p.parameters?.NWSheadline, p.description, p.instruction].flat().join('\n'));   // from an API alert
const titleOf = a => a.special || a.event, colorOf = a => a.special ? SPECIALCOL : TIERCOL[a.tier];
// Most impactful first: the special warnings, then warnings, watches, advisories and the rest, each in this order of hazards (anything not listed goes last)
const SPECIALS = ['Tornado Emergency', 'Flash Flood Emergency', 'PDS Tornado Warning', 'EDS Severe Thunderstorm Warning'];
const IMPACT = [/tsunami/i, /evacuation/i, /tornado/i, /extreme wind/i, /hurricane (?!force)|typhoon/i, /storm surge/i, /flash flood/i, /severe thunderstorm/i, /shelter in place|civil|nuclear|radiological|hazardous materials/i, /fire warning|extreme fire/i, /earthquake|volcano/i, /snow squall/i, /dust storm/i,
  /blizzard/i, /ice storm/i, /tropical storm/i, /winter storm/i, /lake effect/i, /high wind/i, /extreme heat/i, /extreme cold/i, /avalanche/i, /coastal flood|lakeshore flood/i, /flood/i, /red flag|fire weather/i, /special marine/i, /winter weather|freezing rain/i, /heat/i, /cold|wind chill/i, /^wind/i, /dust|ashfall/i, /fog|smoke/i, /freeze|frost/i, /surf|rip current|beach/i, /air quality|stagnation/i, /hurricane force|storm warning|storm watch/i, /gale/i, /freezing spray/i, /small craft|brisk wind|marine/i];
const orLast = i => i < 0 ? 99 : i;
const byImpact = (a, b) => orLast(SPECIALS.indexOf(a.special)) - orLast(SPECIALS.indexOf(b.special)) || a.tier - b.tier || orLast(IMPACT.findIndex(r => r.test(a.event))) - orLast(IMPACT.findIndex(r => r.test(b.event))) || a.sev - b.sev || a.start - b.start;
// NWS text is hard-wrapped; join lines inside a paragraph but keep bullets and blank lines
const reflow = s => clean(s).replace(/\r/g, '').split(/\n\s*\n/).map(p => p.replace(/\n(?!\s*[-*•])\s*/g, ' ').trim()).filter(Boolean);
function parseAlert(f) {
  const p = f.properties;
  return { id: p.id, vtec: p.parameters?.VTEC?.[0] || '', event: p.event, special: specialOf(p), tier: tier(p.event), sev: SEV[p.severity] ?? 4, area: p.areaDesc, sender: p.senderName, head: p.parameters?.NWSheadline?.[0] || p.headline || '', start: Date.parse(p.onset || p.effective), end: Date.parse(p.ends || p.expires), exp: Date.parse(p.expires), paras: reflow(p.description || ''), instr: reflow(p.instruction || ''), geom: f.geometry };
}
// Updates to an alert come with a new id, but keep the same office, type and number, so this tells a truly new alert from an update
const alertKey = a => a.vtec ? a.vtec.split('.').slice(2, 6).join('.') : a.event + '|' + a.sender;
async function fetchAlerts(l) {         // -> { list, at, backup }
  const got = await withBackup(async () => {
    const j = await getJSON(`${NWS}/alerts/active?status=actual&point=${l.lat.toFixed(4)},${l.lon.toFixed(4)}`, 3);
    return { list: j.features.filter(f => f.properties.messageType !== 'Cancel').map(parseAlert), at: Date.now() };
  }, () => backupAlerts(l));
  got.list.sort(byImpact);
  return got;
}
async function loadAlerts() {
  const l = loc;
  try {
    const got = await fetchAlerts(l);
    if (l === loc) alerts = { state: 'ok', ...got };
  } catch (e) {
    if (l !== loc) return;
    // keep showing the last known alerts, but say that updates are failing
    alerts = { state: 'error', list: alerts.list, at: alerts.at };
  }
}
const liveAlerts = () => { const n = Date.now(); return alerts.list.filter(a => !(a.end < n && a.exp < n)); };

/* ---------- places ---------- */
const TERRITORY = { PR: 1, GU: 1, VI: 1, AS: 1, MP: 1 };
async function searchPlaces(q) {        // United States and its territories only
  const [name, reg] = q.split(',').map(s => s.trim()), url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&language=en&count=`;
  const [us, all] = await Promise.all([getJSON(url + '50&countryCode=US'), getJSON(url + '50').catch(() => ({}))]);
  const hits = [...(us.results || []).filter(x => x.country_code === 'US'), ...(all.results || []).filter(x => TERRITORY[x.country_code])].sort((a, b) => (b.population || 0) - (a.population || 0));
  let r = hits.map(x => ({ name: x.name, region: x.country_code === 'US' ? stateAbbr(x.admin1) : x.country_code, full: x.admin1 || '', lat: x.latitude, lon: x.longitude }));
  if (reg) { const m = r.filter(x => (x.region + '|' + x.full).toLowerCase().split('|').some(s => s.startsWith(reg.toLowerCase()))); if (m.length) r = m; }
  return r.slice(0, 6);
}
const STATES = 'Alabama AL,Alaska AK,Arizona AZ,Arkansas AR,California CA,Colorado CO,Connecticut CT,Delaware DE,District of Columbia DC,Florida FL,Georgia GA,Hawaii HI,Idaho ID,Illinois IL,Indiana IN,Iowa IA,Kansas KS,Kentucky KY,Louisiana LA,Maine ME,Maryland MD,Massachusetts MA,Michigan MI,Minnesota MN,Mississippi MS,Missouri MO,Montana MT,Nebraska NE,Nevada NV,New Hampshire NH,New Jersey NJ,New Mexico NM,New York NY,North Carolina NC,North Dakota ND,Ohio OH,Oklahoma OK,Oregon OR,Pennsylvania PA,Rhode Island RI,South Carolina SC,South Dakota SD,Tennessee TN,Texas TX,Utah UT,Vermont VT,Virginia VA,Washington WA,West Virginia WV,Wisconsin WI,Wyoming WY'.split(',');
const stateAbbr = n => STATES.find(s => s.slice(0, -3) === n)?.slice(-2) || n || '';
async function nameFor(lat, lon) {      // null = outside the US
  try {
    return await withBackup(async () => { const p = (await point({ lat, lon })).relativeLocation.properties; return { name: p.city, region: p.state }; },
      async () => { const p = mcPlace(await mapClick({ lat, lon })); if (!p.name) throw new Error('no name'); return { name: p.name, region: p.region }; });
  } catch (e) { return e.outside ? null : { name: `${lat.toFixed(2)}, ${lon.toFixed(2)}`, region: '' }; }
}
// Tune to a random place that has a real land-based alert in effect right now
async function findAlertPlace() {
  const all = await withBackup(async () => (await getJSON(`${NWS}/alerts/active?status=actual&message_type=alert,update&region_type=land`)).features, backupAlertPool);
  const pool = all.filter(f => tier(f.properties.event) < 3 && !/test|marine|small craft/i.test(f.properties.event));
  pool.forEach(f => f.k = tier(f.properties.event) * .5 + Math.random());
  pool.sort((a, b) => a.k - b.k);
  for (const f of pool.slice(0, 8)) {
    try {
      const g = f.outline ? await f.outline() : f.geometry || (await getJSON(f.properties.affectedZones[0])).geometry;
      const rings = g.type === 'Polygon' ? [g.coordinates[0]] : (g.coordinates || g.geometries[0].coordinates).map(p => p[0]);
      const ring = rings.sort((a, b) => b.length - a.length)[0];
      const lon = ring.reduce((s, p) => s + p[0], 0) / ring.length, lat = ring.reduce((s, p) => s + p[1], 0) / ring.length;
      if ((await fetchAlerts({ lat, lon })).list.length) return { ...(await nameFor(lat, lon)), lat, lon };
    } catch { }
  }
  return null;
}

/* ---------- moon phases (Meeus, main terms) ---------- */
function moonPhases(from, n = 4) {
  const out = [], rad = Math.PI / 180, sin = d => Math.sin(d * rad);
  let k = Math.floor((from / 864e5 + 2440587.5 - 2451550.09766) / 29.530588861 * 4) / 4 - .5;
  for (; out.length < n; k += .25) {
    const q = Math.round((k - Math.floor(k)) * 4) % 4, m = 2.5534 + 29.1053567 * k, mp = 201.5643 + 385.81693528 * k, F = 160.7108 + 390.67050284 * k;
    let jd = 2451550.09766 + 29.530588861 * k;
    if (q % 2 === 0) jd += (q ? -.40614 : -.4072) * sin(mp) + (q ? .17302 : .17241) * sin(m) + .0161 * sin(2 * mp) + .0104 * sin(2 * F);
    else jd += -.62801 * sin(mp) + .17172 * sin(m) - .01183 * sin(m + mp) + .00862 * sin(2 * mp) + .00804 * sin(2 * F) + (q === 1 ? .00306 : -.00306);
    const t = (jd - 2440587.5) * 864e5;
    if (t > from) out.push({ q, t });
  }
  return out;
}
