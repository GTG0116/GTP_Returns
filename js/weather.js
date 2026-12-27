// Weather Channel page (weather.html), unlocked with a code that has `page: "weather"` in js/config.js.
// Free services, no keys: National Weather Service (US conditions + forecast), Open-Meteo (place search, forecast elsewhere), BigDataCloud (place name for a GPS position),
// NOAA MRMS (US radar, js/radar.js), RainViewer (radar elsewhere), NASA + USGS (map, js/radar-map.js).
// The weather view is styled like the retro channel and borrows its pixel icons and city list (wxcast/js/gfx.js and cities.js).
// The retro channel is our own GTP WXCAST in wxcast/ (US); other countries embed ws4kp-international.
(function () {
  const $ = id => document.getElementById(id), esc = GTP.esc;
  const KEY = "gtp-weather", REFRESH_MS = 10 * 60000;
  const US = ["US", "PR", "VI", "GU", "AS", "MP"];   // places the National Weather Service covers

  document.querySelectorAll(".short-name").forEach(e => e.textContent = SITE.shortName);
  document.title = "Weather Channel - " + SITE.shortName;

  // ---------- saved in this browser: { loc: { name, lat, lon, cc }, view, metric, music } ----------
  let st = {};
  try { const o = JSON.parse(localStorage.getItem(KEY) || "{}"); if (o && typeof o === "object") st = o; } catch (e) {}
  if (!st.loc || !isFinite(st.loc.lat) || !isFinite(st.loc.lon)) st.loc = null;
  if (st.view !== "weather") st.view = "star";
  const store = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) {} };
  const isUS = () => US.includes(st.loc.cc);
  const metric = () => (typeof st.metric === "boolean" ? st.metric : !isUS());

  async function getJSON(url) {
    const c = new AbortController(), t = setTimeout(() => c.abort(), 15000);
    try { const r = await fetch(url, { signal: c.signal }); if (!r.ok) throw new Error("HTTP " + r.status); return await r.json(); }
    finally { clearTimeout(t); }
  }
  const say = (m, bad) => { $("wx-msg").textContent = m; $("wx-msg").classList.toggle("wx-bad", !!bad); };

  // ---------- picking a location ----------
  const STATES = { AL: "Alabama", AK: "Alaska", AZ: "Arizona", AR: "Arkansas", CA: "California", CO: "Colorado", CT: "Connecticut", DE: "Delaware", DC: "District of Columbia", FL: "Florida", GA: "Georgia", HI: "Hawaii", ID: "Idaho", IL: "Illinois", IN: "Indiana", IA: "Iowa", KS: "Kansas", KY: "Kentucky", LA: "Louisiana", ME: "Maine", MD: "Maryland", MA: "Massachusetts", MI: "Michigan", MN: "Minnesota", MS: "Mississippi", MO: "Missouri", MT: "Montana", NE: "Nebraska", NV: "Nevada", NH: "New Hampshire", NJ: "New Jersey", NM: "New Mexico", NY: "New York", NC: "North Carolina", ND: "North Dakota", OH: "Ohio", OK: "Oklahoma", OR: "Oregon", PA: "Pennsylvania", RI: "Rhode Island", SC: "South Carolina", SD: "South Dakota", TN: "Tennessee", TX: "Texas", UT: "Utah", VT: "Vermont", VA: "Virginia", WA: "Washington", WV: "West Virginia", WI: "Wisconsin", WY: "Wyoming" };
  const placeName = (...parts) => parts.filter((p, i) => p && parts.indexOf(p) === i).join(", ");

  async function search(text) {
    let q = text.trim(), hint = "";
    const m = q.match(/^(.+?),\s*(.+)$/) || q.match(/^(.+\D)\s+([A-Za-z]{2})$/);   // "Buffalo, NY", "Buffalo NY", "Paris, France"
    if (m && (q.includes(",") || STATES[m[2].toUpperCase()])) { q = m[1].trim(); hint = m[2].trim(); }
    const d = await getJSON("https://geocoding-api.open-meteo.com/v1/search?language=en&count=" + (hint ? 50 : 8) + "&name=" + encodeURIComponent(q));
    let list = (d.results || []).map(r => ({ name: placeName(r.name, r.admin1, r.country_code === "US" ? "" : r.country),
      lat: r.latitude, lon: r.longitude, cc: r.country_code || "", where: [r.admin1, r.country, r.country_code].map(x => (x || "").toLowerCase()) }));
    if (hint) {
      const state = STATES[hint.toUpperCase()], h = hint.split(",")[0].trim().toLowerCase();
      const fit = list.filter(r => (state && r.cc === "US" && r.where[0] === state.toLowerCase()) || r.where.some(w => w && (w === h || (h.length > 2 && w.startsWith(h)))));
      if (fit.length) list = fit;
    }
    return list.slice(0, 6);
  }

  let found = [], ask = 0, typing;
  const hideSug = () => { $("wx-sug").style.display = "none"; };
  async function suggest() {
    const q = $("wx-q").value, mine = ++ask;
    if (q.trim().length < 2) { found = []; hideSug(); return []; }
    const list = await search(q);
    if (mine !== ask) return null;   // something newer was typed
    found = list;
    $("wx-sug").innerHTML = list.map((r, i) => `<button type="button" data-i="${i}">${esc(r.name)}</button>`).join("");
    $("wx-sug").style.display = list.length ? "" : "none";
    return list;
  }
  $("wx-q").addEventListener("input", () => { clearTimeout(typing); ask++; say(""); typing = setTimeout(() => suggest().catch(() => {}), 300); });
  $("wx-sug").addEventListener("click", e => { const b = e.target.closest("[data-i]"); if (b) setLoc(found[b.dataset.i]); });
  document.addEventListener("click", e => { if (!e.target.closest(".wx-in")) hideSug(); });
  $("wx-q").addEventListener("keydown", e => { if (e.key === "Escape") hideSug(); });
  $("wx-form").addEventListener("submit", async e => {
    e.preventDefault(); clearTimeout(typing);
    if ($("wx-q").value.trim().length < 2) { say("Type a city or ZIP code first.", true); return; }
    say("Searching…");
    try {
      const list = await suggest();
      if (!list) return;
      if (list.length) setLoc(list[0]); else say("Couldn't find that place. Try a city name or ZIP code.", true);
    } catch (err) { say("The place search isn't responding. Try again in a moment.", true); }
  });

  async function nameOf(lat, lon) {   // no lat/lon = rough guess from the internet connection
    const d = await getJSON("https://api.bigdatacloud.net/data/reverse-geocode-client?localityLanguage=en" + (lat === undefined ? "" : `&latitude=${lat}&longitude=${lon}`));
    return { name: placeName(d.city || d.locality, d.principalSubdivision, d.countryCode === "US" ? "" : d.countryName) || "My location", lat: d.latitude, lon: d.longitude, cc: d.countryCode || "" };
  }
  const inUS = (lat, lon) => [[24, 49.5, -125, -66], [51, 72, -180, -129], [18, 23, -161, -154], [17, 19, -68, -64], [13, 21, 144, 146]].some(b => lat >= b[0] && lat <= b[1] && lon >= b[2] && lon <= b[3]);   // roughly
  const round = v => Math.round(v * 1000) / 1000;
  function locate() {
    const btn = $("wx-gps"), mine = ++ask;   // choosing a place while this runs wins
    const done = (loc, msg) => { btn.disabled = false; if (mine !== ask) return; if (loc) setLoc(loc); say(msg || "", !loc); };
    btn.disabled = true; say("Finding your location…");
    const rough = async () => {
      try { const l = await nameOf(); if (!isFinite(l.lat) || !isFinite(l.lon)) throw 0; done(l, "This is a rough guess from your internet connection. If it's wrong, type your city above."); }
      catch (e) { done(null, "Couldn't find your location. Type your city or ZIP code instead."); }
    };
    if (!navigator.geolocation) { rough(); return; }
    navigator.geolocation.getCurrentPosition(async p => {
      const lat = round(p.coords.latitude), lon = round(p.coords.longitude);
      let l = null; try { l = await nameOf(lat, lon); } catch (e) {}
      // without a country, guess from the position so the right WeatherStar loads
      done({ name: l ? l.name : "My location", lat, lon, cc: l ? l.cc : inUS(lat, lon) ? "US" : "" });
    }, err => {
      if (err.code === 1) done(null, "Location access is blocked for this site. Allow it in your browser, or type your city or ZIP code.");
      else rough();
    }, { timeout: 10000, maximumAge: 600000 });
  }
  $("wx-gps").addEventListener("click", locate);

  function setLoc(l) {
    ask++; clearTimeout(typing);
    st.loc = { name: l.name, lat: round(l.lat), lon: round(l.lon), cc: l.cc }; store();
    $("wx-q").value = ""; found = []; hideSug(); say("");
    data = null; alerts = null; radarFor = ""; stopStar();
    show();
  }

  // ---------- views ----------
  function show() {
    const open = GTP.hasUnlock("page:weather");
    $("wx-locked").style.display = open ? "none" : "";
    $("wx-app").style.display = open ? "" : "none";
    $("wx-main").style.display = st.loc ? "" : "none";
    $("wx-place").textContent = open && st.loc ? "📍 " + st.loc.name : "";
    if (!open || !st.loc) {
      stopStar(); stopAnim();
      if (open && !$("wx-msg").textContent) say("Enter a location to get started. It will be remembered next time.");
      return;
    }
    const star = st.view === "star";
    $("wx-tabs").querySelectorAll("button").forEach(b => { const on = b.dataset.v === st.view; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); });
    $("wx-star").style.display = star ? "" : "none";
    $("wx-weather").style.display = star ? "none" : "";
    if (star) { stopAnim(); startStar(); } else { restStar(); tick(); loadAlerts(); loadWeather(); startRadar(); }
  }
  $("wx-tabs").addEventListener("click", e => { const b = e.target.closest("[data-v]"); if (b && b.dataset.v !== st.view) { st.view = b.dataset.v; store(); show(); } });
  $("wx-open-settings").addEventListener("click", () => document.querySelector(".gear").click());

  // ---------- retro channel (GTP WXCAST) ----------
  // Ours runs in a frame on this same site and is driven through its window.WX (wxcast/js/embed.js).
  let starUrl = "", resting = false, uncovered = "";   // uncovered = a place the National Weather Service turned out not to cover
  const here = () => st.loc.lat + "," + st.loc.lon;
  const starUS = () => isUS() && uncovered !== here();
  const wxc = () => { try { const w = $("wx-frame").firstChild.contentWindow.WX; return w.onchange ? w : null; } catch (e) { return null; } };   // null while loading and for the international one
  function stopStar() { clearTimeout(hintT); $("wx-frame").classList.remove("wx-silent"); $("wx-frame").replaceChildren(); starUrl = ""; resting = false; }
  function restStar() {   // off screen: silent and paused, but still loaded so coming back is instant
    const w = wxc(); if (!w) { stopStar(); return; }
    w.quiet();
    if (!w.paused) { resting = true; w.pause(); }
  }
  let hintT;
  function starButtons() {
    const w = wxc(); if (!w) return;
    $("wx-play").textContent = w.paused ? "▶" : "⏸"; $("wx-play").setAttribute("aria-label", w.paused ? "Play" : "Pause");
    const silent = w.silent;   // it's on, but the browser holds sound back until the first click or key press
    $("wx-music").textContent = silent && w.musicOn ? "▶ START MUSIC" : w.musicOn ? "🔇 MUSIC OFF" : "🎵 MUSIC ON";
    clearTimeout(hintT); $("wx-frame").classList.remove("wx-silent");
    if (silent) hintT = setTimeout(() => { const n = wxc(); if (n) $("wx-frame").classList.toggle("wx-silent", n.silent); }, 600);   // wait a moment: where sound is allowed it starts by itself
    $("wx-voice").textContent = w.voiceOn ? "🔇 VOICE OFF" : "🗣 VOICE ON";
    $("wx-track").title = "Now: " + w.track; $("wx-track").style.display = w.musicOn ? "" : "none";
    $("wx-crt").textContent = w.crtOn ? "📺 CRT LINES OFF" : "📺 CRT LINES ON";
    const list = w.channels(), box = $("wx-channels");
    if (box.children.length !== list.length) box.innerHTML = list.map((c, i) => `<button data-c="${i}">${esc(c.label)}</button>`).join("");
    list.forEach((c, i) => { box.children[i].classList.toggle("on", c.on); box.children[i].setAttribute("aria-pressed", c.on); });
  }
  function startStar() {
    const us = starUS(), l = st.loc, parts = l.name.split(", ");
    const url = us ? "wxcast/index.html?" + new URLSearchParams({ embed: 1, name: parts[0], region: l.cc !== "US" ? l.cc : parts.length > 1 ? parts[parts.length - 1] : "", lat: l.lat, lon: l.lon, units: metric() ? "C" : "F" })
      : "https://mwood77.github.io/ws4kp-international/?" + new URLSearchParams({ latLonQuery: l.name, latLon: JSON.stringify({ lat: l.lat, lon: l.lon }) });   // its kiosk mode is cut off, so it keeps its own controls
    $("wx-star-btns").style.display = $("wx-channels").style.display = us ? "" : "none";
    $("wx-star-note").textContent = us ? "After you click the picture: ← → change channel, Space pauses, M is music, V is the voice, N is the next track, F is fullscreen. On Alerts, scroll or drag to read."
      : "The GTP channel only covers the US, so this is the international WeatherStar from another site.";
    if (url === starUrl) { const w = wxc(); if (w) w.back(); if (w && resting) w.pause(); resting = false; if (w && st.music && !w.musicOn) w.music(); return; }
    stopStar(); starUrl = url;
    $("wx-frame").classList.toggle("wx-tall", !us);
    const f = document.createElement("iframe");
    f.title = us ? "GTP WXCAST" : "WeatherStar"; f.allow = "autoplay *; fullscreen *; screen-wake-lock *"; f.src = url;
    if (us) f.addEventListener("load", () => {
      const w = f.contentWindow && f.contentWindow.WX; if (!w || starUrl !== url) return;
      const abroad = () => { if (starUrl === url) { uncovered = here(); show(); } };
      if (w.outside) { abroad(); return; }
      w.onoutside = abroad; w.onchange = starButtons;
      f.contentWindow.addEventListener("keydown", e => { if (e.key === SITE.panicKey) GTP.panic(); });   // keep the panic key working in there
      if (st.music) w.music();   // it was on last time
      starButtons();
    });
    $("wx-frame").replaceChildren(f);
  }
  // clicks inside the frame are handled there; these are for the rest of the page. Fingers only count once they lift, so both ends are needed.
  [["keydown", true], ["pointerdown", true], ["pointerup", false], ["click", false]].forEach(([k, first]) => document.addEventListener(k, () => { const w = wxc(); if (w) w.wake(first); }, true));
  const press = (id, fn) => $(id).addEventListener("click", () => { const w = wxc(); if (w) fn(w); });
  press("wx-prev", w => w.step(-1)); press("wx-play", w => w.pause()); press("wx-next", w => w.step(1));
  press("wx-music", w => { w.music(); st.music = w.musicOn; store(); }); press("wx-voice", w => w.voice()); press("wx-track", w => w.nextTrack()); press("wx-crt", w => w.crt());
  $("wx-channels").addEventListener("click", e => { const b = e.target.closest("[data-c]"), w = wxc(); if (b && w) w.show(Number(b.dataset.c)); });
  $("wx-fs").addEventListener("click", () => {
    const w = $("wx-frame"), go = w.requestFullscreen || w.webkitRequestFullscreen;
    const no = () => GTP.toast("Fullscreen isn't available in this browser.");
    if (!go) { no(); return; }
    const p = go.call(w); if (p && p.catch) p.catch(no);
  });

  // ---------- current conditions + forecast ----------
  const CODES = { 0: "Clear", 1: "Mostly clear", 2: "Partly cloudy", 3: "Cloudy", 45: "Fog", 48: "Freezing fog", 51: "Light drizzle", 53: "Drizzle", 55: "Heavy drizzle", 56: "Light freezing drizzle", 57: "Freezing drizzle",
    61: "Light rain", 63: "Rain", 65: "Heavy rain", 66: "Light freezing rain", 67: "Freezing rain", 71: "Light snow", 73: "Snow", 75: "Heavy snow", 77: "Snow grains", 80: "Light showers", 81: "Showers", 82: "Heavy showers",
    85: "Snow showers", 86: "Heavy snow showers", 95: "Thunderstorms", 96: "Thunderstorms with hail", 99: "Thunderstorms with heavy hail" };
  const sky = c => CODES[c] || "Unknown";
  // the channel's animated pixel icons, picked from the wording of the conditions
  const pic = (text, night) => `<canvas class="wx-ic" width="${IW}" height="${IH}" data-k="${kindOf(text)}" data-n="${night ? 1 : ""}" aria-hidden="true"></canvas>`;
  let beat = 0;
  function drawIcons() {
    const f = document.documentElement.classList.contains("no-theme-anim") ? 0 : beat % 8;
    document.querySelectorAll(".wx-ic").forEach(k => { if (k._f === f) return; k._f = f; const g = k.getContext("2d"); g.clearRect(0, 0, IW, IH); g.drawImage(iconFrame(k.dataset.k, !!k.dataset.n, f), 0, 0); });
  }
  setInterval(() => { if (!document.hidden && st.view === "weather") { beat++; drawIcons(); } }, 150);
  const has = v => v !== null && v !== undefined;
  const deg = v => (has(v) ? Math.round(v) + "°" : "–");
  const pct = v => (has(v) ? Math.round(v) + "%" : "–");
  const DIRS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
  // times arrive as the place's own local time ("2026-12-26T15:00"), so read them without converting time zones
  const clock = (s, mins) => { const h = Number(s.slice(11, 13)); return (h % 12 || 12) + (mins ? s.slice(13, 16) : "") + (h < 12 ? " AM" : " PM"); };
  const dayName = s => new Date(s + "T12:00:00Z").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });

  // Both sources are turned into the same shape: { now, hours: [], days: [], from, note }
  const nwsGet = async url => { try { return (await getJSON(url)).properties; } catch (e) { await new Promise(ok => setTimeout(ok, 800)); return (await getJSON(url)).properties; } };   // it fails now and then; a second try usually works
  let spot = null;   // the forecast office, grid square and stations for a location never change while the page is open
  async function nwsSpot(l) {
    const key = l.lat + "," + l.lon;
    if (!spot || spot.key !== key) spot = { key, p: (async () => {
      const p = await nwsGet("https://api.weather.gov/points/" + key);
      const st = await getJSON(p.observationStations + "?limit=10").catch(() => ({ features: [] }));
      return { p, stations: st.features.map(f => f.properties).filter(s => !s.distance || s.distance.value < 65000) }   /* within 40 miles */;
    })() };
    const mine = spot;
    try { return await mine.p; } catch (e) { if (spot === mine) spot = null; throw e; }
  }
  async function observed(stations) {   // latest report from the closest station that has a recent one
    for (const some of [stations.slice(0, 3), stations.slice(3, 10)]) {   // most places are settled by the first three
      const got = await Promise.all(some.map(async s => {
        try {
          const o = (await getJSON(`https://api.weather.gov/stations/${s.stationIdentifier}/observations/latest`)).properties;
          return has(o.temperature.value) && Date.now() - Date.parse(o.timestamp) < 2.5 * 36e5 ? { o, name: s.name } : null;
        } catch (e) { return null; }
      }));
      const hit = got.find(Boolean); if (hit) return hit;
    }
    return null;
  }
  async function fromNWS(l, m) {
    const { p, stations } = await nwsSpot(l), u = m ? "?units=si" : "?units=us";
    const [day, hour, obs] = await Promise.all([nwsGet(p.forecast + u), nwsGet(p.forecastHourly + u), observed(stations)]);
    const hours = hour.periods.filter(x => Date.parse(x.endTime) > Date.now()).slice(0, 24), h = hours[0];
    if (!h) throw new Error("no forecast");
    const T = c => (has(c) ? (m ? c : c * 1.8 + 32) : null), W = k => (has(k) ? (m ? k : k / 1.609344) : null), unit = m ? "km/h" : "mph";
    const v = k => (obs && obs.o[k] ? obs.o[k].value : null), or = (a, b) => (has(a) ? a : b);
    const hw = Math.max(...(h.windSpeed.match(/\d+/g) || [0]).map(Number));   // "5 to 10 mph"
    const temp = or(T(v("temperature")), h.temperature), rh = or(v("relativeHumidity"), h.relativeHumidity.value), dew = or(T(v("dewpoint")), T(h.dewpoint.value));
    const wind = or(W(v("windSpeed")), hw), filled = obs && !has(v("windSpeed"));
    const dir = filled || !obs ? h.windDirection : has(v("windDirection")) ? DIRS[Math.round(v("windDirection") / 22.5) % 16] : "";
    let feels = or(T(v("windChill")), T(v("heatIndex")));
    if (!has(feels)) {   // the NWS wind chill formula, for when the station doesn't send one
      const f = m ? temp * 1.8 + 32 : temp, mph = m ? wind / 1.609344 : wind;
      const c = f <= 50 && mph > 3 ? 35.74 + .6215 * f - 35.75 * mph ** .16 + .4275 * f * mph ** .16 : f; feels = m ? (c - 32) / 1.8 : c;
    }
    const gust = W(v("windGust")), hpa = or(v("seaLevelPressure"), v("barometricPressure")), vis = v("visibility"), sun = p.astronomicalData || {};
    const days = [];
    for (const x of day.periods) {   // day + night halves → one row per day
      let d = days[days.length - 1];
      if (x.isDaytime || !d) days.push(d = { name: x.isDaytime && x.number > 1 ? dayName(x.startTime.slice(0, 10)) : x.name, icon: pic(x.shortForecast, !x.isDaytime), text: x.shortForecast, pop: null, hi: null, lo: null, more: [] });
      if (x.isDaytime) d.hi = x.temperature; else d.lo = x.temperature;
      const pop = x.probabilityOfPrecipitation.value || 0;
      if (!x.isDaytime && has(d.hi) && pop >= 30 && pop >= d.pop + 20) d.text += `. Night: ${x.shortForecast}`;   // the row shows the day, so mention a wet night
      d.pop = Math.max(d.pop || 0, pop);
      d.more.push([x.name, x.detailedForecast]);
    }
    return { from: "National Weather Service", tz: p.timeZone,
      now: { icon: pic((obs && obs.o.textDescription) || h.shortForecast, !h.isDaytime), text: (obs && obs.o.textDescription) || h.shortForecast, temp, feels, stats: [
        ["Wind", wind >= 1 ? `${dir} ${Math.round(wind)} ${unit}` : "Calm"], ["Gusts", has(gust) ? `${Math.round(gust)} ${unit}` : "–"], ["Humidity", pct(rh)], ["Dew point", deg(dew)],
        ["Pressure", has(hpa) ? (m ? Math.round(hpa / 100) + " hPa" : (hpa * .0002953).toFixed(2) + " in") : "–"], ["Visibility", has(vis) ? (m ? Math.round(vis / 1000) + " km" : Math.round(vis / 1609.34) + " mi") : "–"],
        ["Sunrise", sun.sunrise ? clock(sun.sunrise, true) : "–"], ["Sunset", sun.sunset ? clock(sun.sunset, true) : "–"]] },
      note: obs ? `Reported at ${new Date(obs.o.timestamp).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: p.timeZone })} local time by ${obs.name}.${filled ? " The station didn't report wind, so that is from the forecast." : ""}`
        : "No nearby station has a recent temperature, so this is the forecast for the current hour.",
      hours: hours.map(x => ({ t: x.startTime, icon: pic(x.shortForecast, !x.isDaytime), text: x.shortForecast, temp: x.temperature, pop: x.probabilityOfPrecipitation.value })),
      days: days.slice(0, 7) };
  }
  async function fromOpenMeteo(l, m) {
    const d = await getJSON("https://api.open-meteo.com/v1/forecast?" + new URLSearchParams({ latitude: l.lat, longitude: l.lon, timezone: "auto", forecast_days: 7, forecast_hours: 24,
      current: "temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m,dew_point_2m,visibility",
      hourly: "temperature_2m,weather_code,precipitation_probability,is_day",
      daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,snowfall_sum,sunrise,sunset",
      temperature_unit: m ? "celsius" : "fahrenheit", wind_speed_unit: m ? "kmh" : "mph", precipitation_unit: m ? "mm" : "inch" }));
    const c = d.current, h = d.hourly, y = d.daily, wind = m ? "km/h" : "mph", text = sky(c.weather_code);
    return { from: "Open-Meteo", tz: d.timezone,
      now: { icon: pic(text, !c.is_day), text, temp: c.temperature_2m, feels: c.apparent_temperature, stats: [
        ["Wind", `${DIRS[Math.round(c.wind_direction_10m / 22.5) % 16]} ${Math.round(c.wind_speed_10m)} ${wind}`], ["Gusts", `${Math.round(c.wind_gusts_10m)} ${wind}`],
        ["Humidity", pct(c.relative_humidity_2m)], ["Dew point", deg(c.dew_point_2m)], ["Pressure", m ? Math.round(c.pressure_msl) + " hPa" : (c.pressure_msl * .02953).toFixed(2) + " in"],
        ["Visibility", !has(c.visibility) ? "–" : m ? Math.min(16, Math.round(c.visibility / 1000)) + " km" : Math.min(10, Math.round(c.visibility / 5280)) + " mi"],
        ["Sunrise", clock(y.sunrise[0], true)], ["Sunset", clock(y.sunset[0], true)]] },
      note: `Estimated for ${clock(c.time, true)} local time.`,
      hours: h.time.map((t, i) => { const x = sky(h.weather_code[i]); return { t, icon: pic(x, !h.is_day[i]), text: x, temp: h.temperature_2m[i], pop: h.precipitation_probability[i] }; }),
      days: y.time.map((t, i) => { const x = sky(y.weather_code[i]), snow = y.snowfall_sum[i], wet = y.precipitation_sum[i];
        const amt = snow >= .1 ? `, ${snow.toFixed(1)} ${m ? "cm" : "in"} snow` : wet >= (m ? .3 : .01) ? `, ${wet.toFixed(m ? 1 : 2)} ${m ? "mm" : "in"}` : "";
        return { name: i ? dayName(t) : "Today", icon: pic(x), text: x + amt, pop: y.precipitation_probability_max[i], hi: y.temperature_2m_max[i], lo: y.temperature_2m_min[i], more: [] }; }) };
  }

  let data = null, dataKey = "", dataAt = 0, wxAsk = 0;
  async function loadWeather() {
    const m = metric(), l = st.loc, key = [l.lat, l.lon, m].join();
    $("wx-units").textContent = m ? "SWITCH TO °F" : "SWITCH TO °C";
    if (data && dataKey === key && Date.now() - dataAt < REFRESH_MS) return;
    const mine = ++wxAsk;
    if (!data || dataKey !== key) { $("wx-now").innerHTML = `<p class="empty">Loading…</p>`; $("wx-hours").innerHTML = $("wx-days").innerHTML = ""; }
    try {
      let d;
      if (isUS()) { try { d = await fromNWS(l, m); } catch (e) { d = await fromOpenMeteo(l, m); d.note += " The National Weather Service isn't responding, so this is from Open-Meteo."; } }
      else d = await fromOpenMeteo(l, m);
      if (mine !== wxAsk) return;
      data = d; dataKey = key; dataAt = Date.now(); drawWeather(d);
    } catch (e) {
      if (mine === wxAsk && !(data && dataKey === key)) $("wx-now").innerHTML = `<p class="empty">Couldn't load the weather. <a href="#" id="wx-retry">Try again</a></p>`;
    }
  }
  function drawWeather(d) {
    const n = d.now;
    $("wx-now").innerHTML = `<div class="wx-now"><div class="wx-big">${n.icon}<b>${deg(n.temp)}</b><div>${esc(n.text)}<small>Feels like ${deg(n.feels)}</small></div></div>
      <div class="wx-stats">${n.stats.map(([k, v]) => `<div><span>${k}</span><b>${esc(v)}</b></div>`).join("")}</div></div><p class="sp-note">${esc(d.note)}</p>`;
    $("wx-hours").innerHTML = d.hours.map((h, i) => `<div title="${esc(h.text)}"><span>${i ? clock(h.t) : "Now"}</span>${h.icon}<b>${deg(h.temp)}</b><small class="wx-pop" title="Chance of precipitation">${pct(h.pop)}</small></div>`).join("");
    $("wx-days").innerHTML = d.days.map(y => {
      const row = `<b>${esc(y.name)}</b>${y.icon}<span>${esc(y.text)}</span><em class="wx-pop" title="Chance of precipitation">${pct(y.pop)}</em><strong>${has(y.hi) ? deg(y.hi) : ""} <small>${has(y.lo) ? deg(y.lo) : ""}</small></strong>`;
      return y.more.length ? `<details><summary class="wx-day">${row}</summary>${y.more.map(([k, t]) => `<p><b>${esc(k)}:</b> ${esc(t)}</p>`).join("")}</details>` : `<div class="wx-day">${row}</div>`; }).join("");
    $("wx-from").textContent = `Forecast from ${d.from}.${d.days[0].more.length ? " Click a day for the full forecast." : ""}`;
    tick(); beat = 0; drawIcons();
  }
  $("wx-now").addEventListener("click", e => { if (e.target.id === "wx-retry") { e.preventDefault(); loadWeather(); } });
  $("wx-units").addEventListener("click", () => { st.metric = !metric(); store(); loadWeather(); });

  // ---------- title bar: place and its local time ----------
  function tick() {
    if (!st.loc || st.view !== "weather") return;
    const now = Date.now(), f = o => new Date(now).toLocaleString("en-US", Object.assign({ timeZone: data && data.tz || undefined }, o));
    $("wx-bar-place").textContent = st.loc.name;
    $("wx-clock").innerHTML = `<b>${esc(f({ hour: "numeric", minute: "2-digit", second: "2-digit" }))}</b>${esc(f({ weekday: "short", month: "short", day: "numeric" }).replace(/,/g, ""))}`;
  }
  setInterval(() => { if (!document.hidden) tick(); }, 1000);

  // ---------- alerts (National Weather Service, US only) ----------
  const TIERS = ["#ff5040", "#ffa040", "#ffd840", "#50d8e0"];   // warning, watch, advisory, anything else: the channel's colors
  const tierOf = e => (/warning|emergency/i.test(e) ? 0 : /watch/i.test(e) ? 1 : /advisory/i.test(e) ? 2 : 3);
  const SEVERITY = { Extreme: 0, Severe: 1, Moderate: 2, Minor: 3 };
  // the text comes with hard line breaks: join them, but keep bullets and blank lines
  const paras = t => String(t || "").replace(/\r/g, "").split(/\n\s*\n/).map(p => p.replace(/\n(?!\s*[-*•])\s*/g, " ").trim()).filter(Boolean).map(p => `<p>${esc(p).replace(/\n/g, "<br>")}</p>`).join("");
  let alerts = null, alertAsk = 0, alertHTML = "", shapes = null;   // alerts: { key, list, failed }
  const live = () => (alerts ? alerts.list.filter(a => a.end > Date.now()) : []);
  async function loadAlerts() {
    const key = st.loc.lat + "," + st.loc.lon, mine = ++alertAsk;
    if (!alerts || alerts.key !== key) alerts = { key, list: [], state: isUS() ? "loading" : "none" };
    drawAlerts();
    if (!isUS()) return;
    try {
      const d = await getJSON("https://api.weather.gov/alerts/active?status=actual&point=" + key);
      if (mine !== alertAsk) return;
      alerts = { key, state: "ok", at: Date.now(), list: d.features.filter(f => f.properties.messageType !== "Cancel").map(f => {
        const p = f.properties;
        return { id: p.id, event: p.event, tier: tierOf(p.event), sev: has(SEVERITY[p.severity]) ? SEVERITY[p.severity] : 4, area: p.areaDesc || "", by: p.senderName || "", head: (p.parameters && p.parameters.NWSheadline || [])[0] || p.headline || "",
          start: Date.parse(p.onset || p.effective), end: Math.max(Date.parse(p.ends || p.expires), Date.parse(p.expires)), until: Date.parse(p.ends || p.expires), text: p.description, todo: p.instruction, shape: f.geometry };
      }).sort((a, b) => a.tier - b.tier || a.sev - b.sev || a.start - b.start) };
    } catch (e) { if (mine !== alertAsk) return; alerts.state = "failed"; }   // keep showing the last known ones, but say so: a dead feed must not look like calm weather
    drawAlerts();
  }
  function drawAlerts() {
    const list = live(), when = t => new Date(t).toLocaleString("en-US", { weekday: "short", hour: "numeric", minute: "2-digit", timeZone: data && data.tz || undefined });
    const say = { loading: "Checking for alerts…", none: "Weather alerts are only available for places in the US.", failed: "Can't check for alerts right now" + (list.length ? ", so these may be out of date." : ". Still trying.") + " See weather.gov for the latest.", ok: list.length ? "" : "No active alerts." }[alerts.state];
    const html = (say ? `<p class="wxr-none wxr-${alerts.state}">${say}</p>` : "") + list.map(a => `<details class="wxr-alert" data-id="${esc(a.id)}" style="--tier:${TIERS[a.tier]}" data-tier="${a.tier}">
      <summary><b>${esc(a.event)}</b><span>${a.start > Date.now() ? esc(when(a.start)) + " - " : "Until "}${esc(when(a.until))}</span></summary>
      <div>${a.head ? `<p class="wxr-head">${esc(a.head)}</p>` : ""}<p class="wxr-area">Areas: ${esc(a.area)}</p>${paras(a.text)}${a.todo ? `<p class="wxr-todo">What to do</p>${paras(a.todo)}` : ""}<p class="sp-note">Issued by ${esc(a.by)}</p></div></details>`).join("");
    if (html !== alertHTML) {
      const box = $("wx-alerts"), open = [...box.querySelectorAll("details[open]")].map(e => e.dataset.id);
      box.innerHTML = alertHTML = html;
      box.querySelectorAll("details").forEach(e => { e.open = open.includes(e.dataset.id); });
      $("wx-alert-n").textContent = list.length ? `(${list.length})` : "";
      $("wx-alert-box").classList.toggle("has", !!list.length);
    }
    drawShapes();
  }
  function drawShapes() {   // outlines on the radar, for the alerts that come with one
    if (!shapes) return;
    shapes.clearLayers();
    live().slice().reverse().forEach(a => { if (a.shape) L.geoJSON(a.shape, { pane: "wxshapes", interactive: false, style: { color: TIERS[a.tier], weight: 3, fill: false, className: "wx-shape" } }).addTo(shapes); });
  }

  // ---------- radar ----------
  // In the US: NOAA MRMS with precipitation type (js/radar.js), one picture of the visible map per moment. Elsewhere, or if NOAA is down: RainViewer tiles.
  const FRAMES = 7;   // 10 minutes apart
  const bandsOf = c => c.map((x, i) => `${x} ${i / c.length * 100}% ${(i + 1) / c.length * 100}%`).join();
  const MRMS = Object.fromEntries(Object.entries(GTPRadar.legend).map(([k, c]) => [k, bandsOf(c)]));
  const RAINVIEWER = { Rain: MRMS.Rain, Snow: MRMS.Snow };   // recolored to match in js/radar-map.js; it has no ice
  function legend(keys, noIce) {
    $("wx-legend").innerHTML = Object.entries(keys).map(([k, c]) => (k === "Ice" && noIce ? "<span>Ice: unavailable right now</span>" : `<span><i style="background:linear-gradient(90deg,${c})"></i>${k}</span>`)).join("") + "<small>Light → heavy</small>";
  }

  let L = null, retro = null, map = null, base = null, names = null, radarFor = "", frames = [], times = [], cur = 0, playing = null, gen = 0, listAt = 0, leafletP = null;
  function leaflet() {
    return leafletP = leafletP || new Promise((ok, no) => {
      const css = document.createElement("link"), js = document.createElement("script"), at = "https://unpkg.com/leaflet@1.9.4/dist/leaflet";
      css.rel = "stylesheet"; css.href = at + ".css"; css.integrity = "sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY="; css.crossOrigin = "";
      js.src = at + ".js"; js.integrity = "sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo="; js.crossOrigin = "";
      let left = 2; css.onload = js.onload = () => { if (!--left) ok(window.L); };
      css.onerror = js.onerror = () => { leafletP = null; css.remove(); js.remove(); no(new Error("map")); };
      document.head.append(css, js);
    });
  }
  const note = t => { $("wx-radar-note").textContent = t; };
  async function startRadar() {
    try { L = await leaflet(); } catch (e) { note("The radar map couldn't load. It may be blocked on this network."); return; }
    if (st.view !== "weather" || !st.loc) return;
    const at = [st.loc.lat, st.loc.lon];
    if (!map) {
      map = L.map("wx-map", { center: at, zoom: 7, minZoom: 3, maxZoom: 10, scrollWheelZoom: false });
      retro = GTPRetroMap(L);
      // bottom to top: land, radar, borders, alert outlines, names
      [["wxlines", 420], ["wxshapes", 430], ["wxnames", 440]].forEach(([n, z]) => { const p = map.createPane(n); p.style.zIndex = z; p.style.pointerEvents = "none"; });
      shapes = L.layerGroup().addTo(map); names = L.layerGroup().addTo(map);
      map.on("moveend", () => { clearTimeout(moved); moved = setTimeout(mapMoved, 350); drawNames(); });
      drawShapes();
    }
    map.invalidateSize();
    if (!base || base.us !== isUS()) {
      if (base) base.layers.forEach(l => l.remove());
      base = { us: isUS(), layers: [retro.land(isUS()), retro.lines(isUS())].map(l => l.addTo(map)) };
    }
    if (radarFor !== at.join()) { radarFor = at.join(); map.setView(at, 7, { animate: false }); drawNames(); newList(); }
    else if (Date.now() - listAt > REFRESH_MS / 2) newList();
  }
  function drawNames() {   // the chosen place, then as many cities as fit without touching
    if (!retro) return;
    names.clearLayers();
    const size = map.getSize(), taken = []; let n = 0;
    const home = { name: st.loc.name.split(", ")[0], lat: st.loc.lat, lon: st.loc.lon, home: true };
    for (const c of [home, ...retro.cities(isUS())]) {
      const p = map.latLngToContainerPoint([c.lat, c.lon]), w = c.name.length * 12 + 16;
      if (p.x < 6 || p.y < 12 || p.x > size.x - 6 || p.y > size.y - 26) continue;
      const left = p.x + w > size.x - 4, x = left ? p.x - w : p.x - 8, b = [x - 4, p.y - 14, x + w + 12, p.y + 14];
      if (!c.home && taken.some(o => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1])) continue;
      taken.push(b);
      L.marker([c.lat, c.lon], { pane: "wxnames", interactive: false, keyboard: false, icon: L.divIcon({ className: `wx-city${c.home ? " home" : ""}${left ? " left" : ""}`, iconSize: [0, 0], html: `<i></i><span>${esc(c.name)}</span>` }) }).addTo(names);
      if (++n > 22) break;
    }
  }
  let region = null, box = null, old = null, moved;   // region = NOAA mosaic in use, null for RainViewer; old = picture kept up while its replacement loads
  const drop = f => { if (f && f.layer) { f.layer.remove(); if (f.url) URL.revokeObjectURL(f.url); } };
  const dropOld = () => { drop(old); old = null; };
  function clearFrames(keep) {
    gen++;
    const shown = keep && frames[cur] && frames[cur].layer ? frames[cur] : null;
    if (shown || !keep) { dropOld(); old = shown; }
    frames.forEach(f => { if (f !== old) drop(f); }); frames = times.map(() => ({}));
  }
  const usRegion = () => { const c = map.getCenter(); return isUS() ? GTPRadar.regionOf(c.lat, c.lng) || GTPRadar.regionOf(st.loc.lat, st.loc.lon) : null; };
  function viewBox() {   // the visible map plus a margin for dragging. The radar's own detail is about 1 km, so no more pixels than zoom 7 has, and never finer than the map's own fat pixels.
    const s = map.getSize(), pad = s.multiplyBy(.15), k = Math.max(2, 2 ** (map.getZoom() - 7)), crs = L.CRS.EPSG3857;
    const nw = crs.project(map.containerPointToLatLng(pad.multiplyBy(-1))), se = crs.project(map.containerPointToLatLng(s.add(pad)));
    return { x0: nw.x, x1: se.x, y0: se.y, y1: nw.y, w: Math.max(2, Math.round(s.x * 1.3 / k)), h: Math.max(2, Math.round(s.y * 1.3 / k)), bounds: L.latLngBounds(crs.unproject(nw), crs.unproject(se)) };
  }
  const boxKey = b => [b.x0, b.y0, b.x1, b.y1, b.w].map(Math.round).join();
  function mapMoved() {
    if (!region || !times.length || !box || st.view !== "weather" || !map.getSize().x) return;
    if (usRegion() !== region) { newList(); return; }
    const b = viewBox(); if (boxKey(b) === boxKey(box)) return;
    const was = playing; stopAnim(); box = b; clearFrames(true);
    showFrame(cur); if (was) play();
  }
  async function newList(noNOAA) {   // which moments the radar has
    stopAnim(); clearTimeout(moved); times = []; clearFrames(); const mine = gen; listAt = Date.now();
    region = noNOAA ? null : usRegion(); const reg = region;
    $("wx-stamp").textContent = "Loading…"; note(""); legend(reg ? MRMS : RAINVIEWER);
    try {
      let list;
      if (reg) list = await GTPRadar.times(reg, FRAMES);
      else { const d = await getJSON("https://api.rainviewer.com/public/weather-maps.json"); list = d.radar.past.slice(-FRAMES).map(f => ({ t: f.time * 1000, url: d.host + f.path })); }
      if (mine !== gen) return;
      if (!list.length) throw new Error("no times");
      times = list; box = reg ? viewBox() : null; cur = times.length - 1;
      clearFrames(); $("wx-time").max = cur;
      showFrame(cur);
      note(reg ? "Drag to move the map. NOAA doesn't report ice, so rain falling where it's 32°F or colder is shown as ice."
        : noNOAA ? "Drag to move the map. NOAA's radar isn't responding, so this is RainViewer, which doesn't show ice." : "Drag to move the map.");
    } catch (e) {
      if (mine !== gen) return;
      if (reg) { newList(true); return; }
      $("wx-stamp").textContent = ""; note("The radar isn't responding right now. Try again in a few minutes.");
    }
  }
  function loadFrame(i) {   // a moment's picture is only fetched the first time it's needed
    const fr = frames[i], mine = gen, reg = region;
    if (!fr.ready) fr.ready = reg ? GTPRadar.frame(reg, times[i], box).then(r => {
      if (mine !== gen) { URL.revokeObjectURL(r.url); return; }
      fr.url = r.url; legend(MRMS, !r.ice);
      fr.layer = L.imageOverlay(r.url, box.bounds, { className: "wx-px", opacity: i === cur ? 1 : 0, attribution: 'Radar by <a href="https://www.nssl.noaa.gov/projects/mrms/">NOAA MRMS</a>' }).addTo(map);
      if (i === cur) dropOld();
    }).catch(() => {
      if (mine !== gen) return;
      if (frames.some(f => f.layer)) { fr.ready = null; if (i === cur) dropOld(); }   // one bad moment: try it again next time it's shown
      else if (i === cur) newList(true);
    }) : new Promise(ok => {
      fr.layer = retro.rain(times[i].url);
      fr.layer.once("load", ok); setTimeout(ok, 6000); fr.layer.addTo(map);
    });
    return fr.ready;
  }
  function showFrame(i) {
    cur = i; $("wx-time").value = i; loadFrame(i);
    frames.forEach((f, n) => { if (f.layer) f.layer.setOpacity(n === i ? 1 : 0); });
    $("wx-stamp").textContent = new Date(times[i].t).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  }
  function stopAnim() { clearTimeout(playing); playing = null; $("wx-anim").textContent = "▶ PLAY"; }
  async function play() {
    const mine = gen; if (!times.length) return;
    $("wx-anim").textContent = "PAUSE"; const me = playing = setTimeout(() => {}, 0);
    await Promise.all(times.map((_, i) => loadFrame(i)));
    if (mine !== gen || playing !== me) return;
    const step = () => { showFrame((cur + 1) % times.length); playing = setTimeout(step, cur === times.length - 1 ? 1500 : 500); };
    step();
  }
  $("wx-anim").addEventListener("click", () => (playing ? stopAnim() : play()));
  $("wx-time").addEventListener("input", e => { stopAnim(); if (times.length) showFrame(Number(e.target.value)); });

  // ---------- start ----------
  document.addEventListener("gtp:unlocks", show);   // code redeemed, or an account synced
  const fresh = () => { if (!document.hidden && st.loc && st.view === "weather" && GTP.hasUnlock("page:weather")) { loadAlerts(); loadWeather(); if (map && !playing) startRadar(); } };
  setInterval(fresh, 60000);   // each part only reloads once it's old enough
  document.addEventListener("visibilitychange", fresh);
  document.addEventListener("DOMContentLoaded", show);
})();
