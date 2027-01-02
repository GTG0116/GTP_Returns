// Stand-ins for api.weather.gov when it is down. All official National Weather Service data, from systems that run apart from the API:
//   forecast.weather.gov        the forecast, hourly numbers, latest observation and full alert bulletins behind the public website
//   mapservices.weather.noaa.gov the national watch/warning map: every alert's area and times, but no text
// Both allow requests from any web page and need no key. Nothing here is called while the API is answering normally.
const FWG = 'https://forecast.weather.gov', HAZ = 'https://mapservices.weather.noaa.gov/eventdriven/rest/services/WWA/watch_warn_adv/MapServer/1/query';
const HAZSTALE = 45 * 6e4;               // the map says when it was last updated. Older than this = treat it as down

// Try main(); if it fails, or hasn't answered after `wait` ms, start spare() too. First good answer wins; if both fail, main's error is passed on.
const withBackup = (main, spare, wait = 4000) => new Promise((res, rej) => {
  let left = 2, err, begun = false;
  const lost = () => { if (!--left) rej(err); };
  const go = () => { if (begun) return; begun = true; clearTimeout(timer); spare().then(res, e => { console.warn('backup source', e); lost(); }); };
  const timer = setTimeout(go, wait);
  main().then(v => { clearTimeout(timer); res(v); }, e => {
    if (e.outside) { clearTimeout(timer); return rej(e); }    // not an outage: the place isn't in the US
    err = e; go(); lost();
  });
});

/* ---------- forecast ---------- */
const mcCache = new Map();
function mapClick(l) {                   // shared by the forecast, the observation and the alerts, so keep each answer a few minutes
  const url = `${FWG}/MapClick.php?lat=${l.lat.toFixed(4)}&lon=${l.lon.toFixed(4)}&unit=${units === 'C' ? 1 : 0}&lg=english&FcstType=json`, hit = mcCache.get(url);
  if (hit && Date.now() - hit.at < 3e5) return hit.p;
  const p = getJSON(url).then(d => { if (!d.location?.zone || !d.data?.text) throw new Error('no forecast for this point'); return { ...d, si: url.includes('unit=1') }; });
  mcCache.clear(); mcCache.set(url, { at: Date.now(), p });
  p.catch(() => mcCache.delete(url));
  return p;
}
const ZONETZ = { E: 'America/New_York', C: 'America/Chicago', M: 'America/Denver', P: 'America/Los_Angeles', A: 'America/Anchorage', H: 'Pacific/Honolulu', V: 'America/Puerto_Rico', G: 'Pacific/Guam' };
const mcPlace = d => {                   // "2 Miles ENE Chicago IL" -> Chicago, IL
  const m = /^(?:\d+ Miles? [NSEW]+ )?(.+) ([A-Z]{2})$/.exec(d.location.areaDescription || ''), [z, dst] = (d.location.timezone || '').split('|');
  return { name: m?.[1], region: m?.[2], tz: z === 'M' && dst === 'N' ? 'America/Phoenix' : ZONETZ[z] };
};
async function backupForecast(l) {       // same shape as the API's forecast periods
  const d = await mapClick(l), t = d.time.startValidTime;
  return d.data.text.map((text, i) => ({
    name: d.time.startPeriodName[i], startTime: t[i], isDaytime: d.time.tempLabel[i] === 'High', temperature: parseFloat(d.data.temperature[i]), temperatureUnit: d.si ? 'C' : 'F',
    probabilityOfPrecipitation: { value: +d.data.pop[i] || 0 }, shortForecast: d.data.weather[i], detailedForecast: text.trim()
  })).filter((p, i) => !(Date.parse(t[i + 1]) <= Date.now()));
}
async function backupHourly(l) {
  const x = new DOMParser().parseFromString(await getJSON(`${FWG}/MapClick.php?lat=${l.lat.toFixed(4)}&lon=${l.lon.toFixed(4)}&FcstType=digitalDWML`, 2, 'text'), 'text/xml');
  const col = sel => [...(x.querySelector(sel)?.children || [])].filter(e => e.tagName === 'value').map(e => e.textContent.trim() === '' ? null : +e.textContent);
  const times = [...x.querySelectorAll('start-valid-time')].map(e => e.textContent), temp = col('temperature[type="hourly"]'), dew = col('temperature[type="dew point"]'), pop = col('probability-of-precipitation'), wind = col('wind-speed[type="sustained"]'), sky = col('cloud-amount');
  const wxs = [...x.querySelectorAll('weather > weather-conditions')];
  if (!times.length || temp.length !== times.length) throw new Error('no hourly forecast');
  return times.map((s, i) => {
    const h = +s.slice(11, 13), night = h < 6 || h >= 18, v = wxs[i]?.querySelector('value[weather-type]'), k = sky[i] ?? 50, get = a => (v.getAttribute(a) || '').replace(/^(none|definitely)$/, '');
    const cov = v && get('coverage'), cond = v ? [/chance|isolated|scattered/.test(cov) ? cov : '', get('intensity'), get('weather-type'), cov === 'likely' ? cov : ''].filter(Boolean).join(' ').replace(/\b[a-z]/g, c => c.toUpperCase())
      : k > 87 ? 'Cloudy' : k > 69 ? 'Mostly Cloudy' : k > 50 ? 'Partly Cloudy' : k > 25 ? night ? 'Partly Cloudy' : 'Mostly Sunny' : k > 5 ? night ? 'Mostly Clear' : 'Sunny' : night ? 'Clear' : 'Sunny';
    return { t: Date.parse(s), temp: temp[i], dew: dew[i] ?? null, pop: Math.round(pop[i] || 0), wind: wind[i] || 0, cond, night };
  }).filter(h => ok(h.temp));
}
async function backupObs(l) {
  const d = await mapClick(l), o = d.currentobservation || {}, num = v => { const n = parseFloat(v); return Number.isFinite(n) ? n : null; };
  // "28 Dec 10:54 am EST": no year, and browsers don't know every zone name, so use the offset from the forecast times
  const m = /^(\d+) (\w{3}) (\d+):(\d+) ([ap])m/i.exec(o.Date || ''), off = /([+-])(\d\d):(\d\d)$/.exec(d.time.startValidTime[0]);
  if (!m || !off || num(o.Temp) === null) throw new Error('no observation');
  const mon = 'JanFebMarAprMayJunJulAugSepOctNovDec'.indexOf(m[2]) / 3, at = y => Date.UTC(y, mon, +m[1], +m[3] % 12 + (/p/i.test(m[5]) ? 12 : 0), +m[4]) - (off[1] + 1) * (off[2] * 60 + +off[3]) * 6e4;
  const y = new Date().getUTCFullYear(), time = [at(y + 1), at(y), at(y - 1)].find(t => t < Date.now() + 36e5);
  if (Date.now() - time > 3 * 36e5) throw new Error('old observation');
  return { cur: { temp: num(o.Temp), rh: num(o.Relh), dew: num(o.Dewp), windDir: num(o.Windd), wind: num(o.Winds), gust: num(o.Gust), press: num(o.SLP), vis: num(o.Visibility), ceil: null, cond: /^\s*NA\s*$/.test(o.Weather || 'NA') ? '' : o.Weather.trim().replace(/ and (Windy|Breezy)$/i, '').replace('Fog/Mist', 'Fog'), night: /^n(?!a)/.test(o.Weatherimage || ''), station: clean(o.name), id: o.id, time }, nearby: [] };
}

/* ---------- alerts ---------- */
async function hazardMap(params) {       // -> { list: [GeoJSON features], at: when the map was last updated }
  const ask = async q => { const j = await getJSON(`${HAZ}?${new URLSearchParams({ outFields: '*', returnGeometry: false, f: 'geojson', ...q })}`); if (!Array.isArray(j.features)) throw new Error('hazard map: ' + (j.error?.message || 'bad answer')); return j.features; };   // its errors come with status 200
  const [list, any] = await Promise.all([ask(params), ask({ where: '1=1', outFields: 'idp_filedate', orderByFields: 'idp_filedate DESC', resultRecordCount: 1 })]);
  const at = +any[0]?.properties.idp_filedate;
  if (!(Date.now() - at < HAZSTALE)) throw new Error('hazard map is out of date');   // an old map must never pass for calm weather
  return { list, at };
}
const hazEnd = p => Date.parse(p.ends) || Date.parse(p.expiration);
const hazVtec = p => p.event?.trim() ? `/O.NEW.${p.wfo}.${p.phenom}.${p.sig}.${p.event}.` : '';      // enough for alertKey, so switching sources doesn't make old alerts look new
const vtecTime = s => { const m = /^(\d\d)(\d\d)(\d\d)T(\d\d)(\d\d)Z$/.exec(s); return m && +m[2] ? Date.UTC(2000 + +m[1], m[2] - 1, m[3], m[4], m[5]) : null; };   // all zeros = open-ended

// One bulletin as sent out on the wire -> an alert like parseAlert makes. null = cancelled, over, or its polygon misses this place.
function parseBulletin(event, raw, l) {
  const txt = raw.replace(/\r/g, ''), paras = txt.split(/\n\s*\n/).map(p => p.trim()).filter(Boolean), z = paras.findIndex(p => /^[A-Z]{2}[CZ]\d{3}[\d>\-\s]/.test(p));
  const v = [...txt.matchAll(/\/O\.([A-Z]{3})\.([A-Z]{4})\.([A-Z]{2})\.([A-Z])\.(\d{4})\.(\w+)-(\w+)\//g)].filter(m => !/CAN|EXP|UPG/.test(m[1]));
  if (/\/O\.[A-Z]{3}\./.test(txt) && !v.length) return null;
  const sig = /warning/i.test(event) ? 'W' : /watch/i.test(event) ? 'A' : /advisory/i.test(event) ? 'Y' : 'S', k = v.find(m => m[4] === sig) || v[0];
  const ring = /LAT\.\.\.LON((?:\s+\d{4,5})+)/.exec(txt)?.[1].trim().split(/\s+/).map(Number), poly = [];
  if (ring) for (let i = 0; i + 1 < ring.length; i += 2) poly.push([(l.lon > 0 ? 1 : -1) * ring[i + 1] / 100, ring[i] / 100]);
  if (poly.length > 2) {
    let hit = false;
    poly.forEach(([x, y], i) => { const [u, w] = poly[(i || poly.length) - 1]; if (y > l.lat !== w > l.lat && l.lon < (u - x) * (l.lat - y) / (w - y) + x) hit = !hit; });
    if (!hit) return null;
    poly.push(poly[0]);
  }
  const now = Date.now(), u = /-(\d\d)(\d\d)(\d\d)-\s*$/m.exec(paras[z] || '');       // zone line ends in day, hour and minute (UTC) when this text runs out
  let exp = null;
  if (u) { const d = new Date(now), t = n => Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, u[1], u[2], u[3]); exp = [t(-1), t(0), t(1)].sort((a, b) => Math.abs(a - now) - Math.abs(b - now))[0]; }
  const end = k && vtecTime(k[7]) || exp;
  if (!end || end < now && !(exp > now)) return null;
  let body = paras.slice(z + 1).join('\n\n').split(/\n\s*(?:&&|\$\$)/)[0], head = '';
  body = body.replace(/^\s*(?:(?!\n\n)[\s\S])*?\d{3,4} [AP]M [^\n]*20\d\d\s*\n/, '');  // second title block on storm warnings
  body = body.replace(/^\s*\.\.\.([\s\S]+?)\.\.\.\s*(?:\n\s*\n|$)/, (_, s) => { head = clean(s).replace(/\s+/g, ' ').trim(); return ''; });
  const [desc, act = ''] = body.split(/PRECAUTIONARY\/PREPAREDNESS ACTIONS\.\.\./);
  // place names sit between the zone and event codes and the "Including the cities of" part
  const names = (paras[z] || '').replace(/^[\s\S]*-\d{6}-\s*\n/, '').split('\n').filter(s => !/^\//.test(s.trim())).join(' ').split(/Including the/)[0].replace(/\d{3,4} [AP]M .*$/, '').split(/-\s*/).map(s => s.trim()).filter(Boolean).join('; ');
  const office = /National Weather Service ([^\n]+)/.exec(txt)?.[1].trim();
  return { id: k ? 'bulletin.' + k.slice(2, 6).join('.') : 'bulletin.' + event + (paras[z] || ''), vtec: k?.[0] || '', event, special: specialName(event, /(?:TORNADO|FLASH FLOOD) DAMAGE THREAT\.\.\.\s*(\w+)/i.exec(txt)?.[1] || '', body + '\n' + head), tier: tier(event), sev: 4, area: names || l.name || 'this area', sender: 'NWS ' + (office || ''), head, start: k && vtecTime(k[6]) || now, end, exp: exp || end, paras: reflow(desc), instr: reflow(act), geom: poly.length > 3 ? { type: 'Polygon', coordinates: [poly] } : null };
}
async function bulletins(l) {            // the website's page of every bulletin in effect for the place's zone and county
  const { zone, county, firezone } = (await mapClick(l)).location;
  const x = new DOMParser().parseFromString(await getJSON(`${FWG}/showsigwx.php?${new URLSearchParams({ warnzone: zone, warncounty: county, firewxzone: firezone, local_place1: '', product1: '' })}`, 2, 'text'), 'text/html');
  const found = [...x.querySelectorAll('#content h3')].map(h => ({ h: h.textContent.trim(), pre: h.nextElementSibling?.tagName === 'PRE' ? h.nextElementSibling.textContent : '' })), real = found.filter(b => b.pre);
  if (!real.length && !/no active hazardous weather/i.test(found.map(b => b.h).join())) throw new Error('unexpected bulletin page');   // only believe "nothing" when the page says so
  return real.map(b => parseBulletin(b.h, b.pre, l)).filter(Boolean);
}
// The two sources check each other: the map has exact areas and times, the page has the words and is often quicker. An alert in either one is shown.
async function backupAlerts(l) {
  const [m, b] = await Promise.allSettled([hazardMap({ geometry: `${l.lon.toFixed(4)},${l.lat.toFixed(4)}`, geometryType: 'esriGeometryPoint', inSR: 4326, outSR: 4326, spatialRel: 'esriSpatialRelIntersects', returnGeometry: true, geometryPrecision: 3 }), bulletins(l)]);
  if (m.status === 'rejected' && b.status === 'rejected') throw m.reason;
  if (m.status === 'rejected') console.warn('hazard map', m.reason);
  if (b.status === 'rejected') console.warn('bulletins', b.reason);
  const words = b.value || [], used = new Set(), out = new Map();
  for (const { properties: p, geometry } of m.value?.list || []) {
    if (out.has(p.cap_id)) continue;
    const vtec = hazVtec(p), key = vtec && alertKey({ vtec }), t = words.find(w => key ? w.vtec && alertKey(w) === key : !w.vtec && w.event === p.prod_type && !used.has(w));
    if (t) used.add(t);
    const end = hazEnd(p), exp = Date.parse(p.expiration);
    out.set(p.cap_id, { ...(t || { area: l.name || 'this area', sender: 'NWS ' + p.wfo.slice(1), head: '', paras: ['Full text is not available right now. See weather.gov for details.'], instr: [] }), id: p.cap_id, vtec, event: p.prod_type, tier: tier(p.prod_type), sev: 4, start: Date.parse(p.onset) || Date.parse(p.issuance), end, exp, geom: geometry });
  }
  const list = [...out.values(), ...words.filter(w => !used.has(w))];
  return { list, at: b.value ? Date.now() : m.value.at, backup: true };
}

/* ---------- radar warnings, place names, alert finder ---------- */
async function backupWarnings() {        // every warning touching the regional map, outlines included
  const v = viewBox('regional'), names = new Set(WARNEVENTS.split(','));
  const { list } = await hazardMap({ where: "sig='W'", geometry: [v.x0, v.y0, v.x1, v.y1].map(Math.round).join(), geometryType: 'esriGeometryEnvelope', inSR: 3857, outSR: 4326, spatialRel: 'esriSpatialRelIntersects', returnGeometry: true, maxAllowableOffset: .01, geometryPrecision: 3 });
  return list.filter(f => names.has(f.properties.prod_type)).map(f => { const rings = ringsOf(f.geometry); return { kind: kindOfWarning(f.properties.prod_type), end: hazEnd(f.properties), rings, b: boundsOf(rings), same: [], zones: [] }; });
}
async function backupAlertPool() {       // the API's alert features, as far as findAlertPlace needs them
  const { list } = await hazardMap({ where: "sig IN ('W','A','Y')" });
  return list.filter(f => !/^(MWW|MWS|CWF|OFF|GLF|NSH|SMW)$/.test(f.properties.msg_type)).map(f => ({ properties: { event: f.properties.prod_type }, outline: async () => (await hazardMap({ objectIds: f.properties.objectid, outSR: 4326, returnGeometry: true, geometryPrecision: 3 })).list[0].geometry }));
}
