// The "type a city or ZIP, or use my location" box, shared by the Weather Channel (weather.html) and Local News (news.html).
// Needs the wx-form, wx-q, wx-sug, wx-gps and wx-msg elements. Calls onPick({ name, lat, lon, cc }) when a place is chosen.
// Place search is Open-Meteo, and BigDataCloud names a GPS position. Both are free and need no key.
window.GTPPlace = function (onPick) {
  const $ = id => document.getElementById(id), esc = GTP.esc;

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
  $("wx-sug").addEventListener("click", e => { const b = e.target.closest("[data-i]"); if (b) pick(found[b.dataset.i]); });
  document.addEventListener("click", e => { if (!e.target.closest(".wx-in")) hideSug(); });
  $("wx-q").addEventListener("keydown", e => { if (e.key === "Escape") hideSug(); });
  $("wx-form").addEventListener("submit", async e => {
    e.preventDefault(); clearTimeout(typing);
    if ($("wx-q").value.trim().length < 2) { say("Type a city or ZIP code first.", true); return; }
    say("Searching…");
    try {
      const list = await suggest();
      if (!list) return;
      if (list.length) pick(list[0]); else say("Couldn't find that place. Try a city name or ZIP code.", true);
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
    const done = (loc, msg) => { btn.disabled = false; if (mine !== ask) return; if (loc) pick(loc); if (msg) say(msg, !loc); };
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

  function reset() { ask++; clearTimeout(typing); $("wx-q").value = ""; found = []; hideSug(); say(""); }
  function pick(l) { reset(); onPick({ name: l.name, lat: round(l.lat), lon: round(l.lon), cc: l.cc }); }

  return { say, getJSON };
};
