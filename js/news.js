// Local News page (news.html), unlocked with a code that has `page: "news"` in js/config.js.
// Stories come from this site's own server (`news` in worker/api.js), which asks Currents and shares the results between players.
(function () {
  const $ = id => document.getElementById(id), esc = GTP.esc;
  const KEY = "gtp-news", REFRESH_MS = 30 * 60000;

  document.querySelectorAll(".short-name").forEach(e => e.textContent = SITE.shortName);
  document.title = "Local News - " + SITE.shortName;

  // saved in this browser: the chosen place { name, lat, lon, cc }. Starts with the Weather Channel's place if there is one.
  const read = k => { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch (e) { return null; } };
  const good = l => (l && typeof l.name === "string" && l.name && l.name !== "My location" ? l : null);
  let loc = good(read(KEY)) || good((read("gtp-weather") || {}).loc), shown = "", loading = "", at = 0, ask = 0;

  const { say } = GTPPlace(l => {
    if (!good(l)) { say("Couldn't tell which city you're in. Type it above instead.", true); return; }
    loc = l; try { localStorage.setItem(KEY, JSON.stringify(l)); } catch (e) {}
    show();
  });

  function ago(t) {
    const m = Math.max(0, Math.round((Date.now() - t) / 60000)), h = Math.round(m / 60), d = Math.round(h / 24);
    return m < 60 ? Math.max(1, m) + " min ago" : h < 24 ? h + (h === 1 ? " hour ago" : " hours ago") : d + (d === 1 ? " day ago" : " days ago");
  }
  const outlet = u => { try { return new URL(u).hostname.replace(/^(www|m|amp)\./, ""); } catch (e) { return ""; } };
  const card = n => `<a class="nw-card" href="${esc(n.url)}" target="_blank" rel="noopener noreferrer">
      ${n.image ? `<img src="${esc(n.image)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ""}
      <span><b>${esc(n.title)}</b><small>${esc(outlet(n.url))}${n.t ? " · " + ago(n.t) : ""}</small>${n.text ? `<em>${esc(n.text)}</em>` : ""}</span></a>`;
  document.addEventListener("error", e => { if (e.target.matches && e.target.matches(".nw-card img")) e.target.remove(); }, true);   // a picture that won't load

  async function load() {
    const mine = ++ask, name = loc.name, [city, region] = name.split(", ");
    if (shown !== name) { $("nw-list").innerHTML = `<p class="empty">Finding stories…</p>`; $("nw-more-box").style.display = "none"; $("nw-at").textContent = ""; }
    at = Date.now(); loading = name;
    let d, problem = "Couldn't load the news. Check your connection and try again.";
    try {
      const r = await fetch("/api/news", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ city, region: region || "" }), signal: AbortSignal.timeout(40000) });
      const j = await r.json();
      if (r.ok) d = j; else problem = j.error || problem;
    } catch (e) {}
    if (mine !== ask) return;   // another place was picked
    loading = "";
    if (!d) { if (shown !== name) $("nw-list").innerHTML = `<p class="empty">${esc(problem)} <a href="#" id="nw-retry">Try again</a></p>`; return; }
    shown = name;
    $("nw-at").textContent = "Updated " + ago(d.at);
    $("nw-list").innerHTML = d.local.map(card).join("") || `<p class="empty">No stories about ${esc(city)} in the past week. Try a bigger city nearby.</p>`;
    $("nw-more-box").style.display = d.more.length ? "" : "none";
    $("nw-more-h").textContent = "MORE FROM " + (region || "").toUpperCase();
    $("nw-more").innerHTML = d.more.map(card).join("");
  }
  $("nw-list").addEventListener("click", e => { if (e.target.id === "nw-retry") { e.preventDefault(); load(); } });

  function show() {
    const open = GTP.hasUnlock("page:news");
    $("wx-locked").style.display = open ? "none" : "";
    $("nw-app").style.display = open ? "" : "none";
    $("nw-main").style.display = loc ? "" : "none";
    $("wx-place").textContent = open && loc ? "📍 " + loc.name : "";
    if (open && !loc) say("Enter your area to get started. It will be remembered next time.");
    if (open && loc && shown !== loc.name && loading !== loc.name) load();
  }
  $("wx-open-settings").addEventListener("click", () => document.querySelector(".gear").click());

  document.addEventListener("gtp:unlocks", show);   // code redeemed, or an account synced
  const fresh = () => { if (!document.hidden && loc && shown && Date.now() - at > REFRESH_MS && GTP.hasUnlock("page:news")) load(); };
  setInterval(fresh, 60000);
  document.addEventListener("visibilitychange", fresh);
})();
