// Stats + achievements. Everything is saved in this browser (localStorage "gtp-stats"); js/account.js syncs it for logged-in players.
// Load after common.js. Time only counts while the tab is visible, and only once if the site is open in two tabs.
(function () {
  const KEY = "gtp-stats", TICK = 5000, MIN = 60000, HOUR = 60 * MIN;
  const me = Math.random().toString(36).slice(2);
  const G = window.GAMES || [], CATS = window.CATEGORIES || [];

  function fresh() {
    return { v: 1, first: Date.now(), siteMs: 0, playMs: 0, launches: 0, plays: {}, gameMs: {}, lastPlayed: {}, days: [],
      longestSession: 0, randoms: 0, blanks: 0, panics: 0, fullscreens: 0, cloaks: [], themes: [], statsViews: 0,
      night: 0, early: 0, xmasDay: 0, nyDay: 0, unlocked: {} };
  }
  function load() {
    try { const s = JSON.parse(localStorage.getItem(KEY) || "null"); if (s && typeof s === "object") return Object.assign(fresh(), s); } catch (e) {}
    return fresh();
  }
  function save(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} }

  // ---------- helpers ----------
  const pad = n => String(n).padStart(2, "0");
  const dayKey = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  function fmtDur(ms) {   // "45 sec", "27 min", "1 hr 20 min" (reads right in the all-caps heading font too)
    ms = Math.max(0, ms || 0);
    const h = Math.floor(ms / HOUR), m = Math.floor(ms % HOUR / MIN), sec = Math.floor(ms % MIN / 1000);
    if (h) return m ? `${h} hr ${m} min` : `${h} hr`;
    if (m) return `${m} min`;
    return `${sec} sec`;
  }
  function streaks(days) {   // [current, best] runs of consecutive days
    const set = new Set(days), sorted = days.slice().sort();
    let best = 0, run = 0, prev = null;
    for (const d of sorted) {
      const t = new Date(d + "T12:00:00").getTime();
      run = prev !== null && Math.round((t - prev) / 864e5) === 1 ? run + 1 : 1;
      best = Math.max(best, run); prev = t;
    }
    let cur = 0; const c = new Date();
    if (!set.has(dayKey(c))) c.setDate(c.getDate() - 1);   // a streak isn't broken until today ends
    while (set.has(dayKey(c))) { cur++; c.setDate(c.getDate() - 1); }
    return [cur, best];
  }
  const maxOf = o => Object.values(o || {}).reduce((a, b) => Math.max(a, b), 0);
  const uniqueGames = s => Object.keys(s.plays).filter(id => G.some(g => g.id === id)).length;
  const catsPlayed = s => new Set(Object.keys(s.plays).map(id => (G.find(g => g.id === id) || {}).cat).filter(Boolean)).size;
  const favCount = () => (window.GTP && GTP.favs ? GTP.favs().length : 0);
  const hasXmas = () => (window.GTP && GTP.hasUnlock && GTP.hasUnlock("christmas") ? 1 : 0);
  const hasNY = () => (window.GTP && GTP.hasUnlock && GTP.hasUnlock("newyears") ? 1 : 0);

  // ---------- achievements ----------
  // goal + value(s): unlocked once value >= goal. time:true formats both as durations.
  const A = [];
  const add = (group, icon, list) => list.forEach(a => A.push(Object.assign({ group, icon }, a)));

  // time ladders: 10 min, then doubling every tier
  const playNames = ["Warming Up", "Getting Into It", "Hooked", "Gamer", "Dedicated", "Marathoner", "Can't Stop", "Legend", "Mythic", "Unstoppable", "Time Lord", "Beyond Time"];
  const siteNames = ["Just Browsing", "Regular", "Hanging Out", "Frequent Flyer", "Resident", "Landlord", "Part of the Furniture", "Fixture", "Lives Here", "Ancient", "Eternal", "One With GTP"];
  add("Play time", "⏱️", playNames.map((name, i) => ({ id: "play" + i, name, time: true, goal: 10 * MIN * 2 ** i,
    desc: `Play games for ${fmtDur(10 * MIN * 2 ** i)} in total`, value: s => s.playMs })));
  add("Time on site", "🌐", siteNames.map((name, i) => ({ id: "site" + i, name, time: true, goal: 10 * MIN * 2 ** i,
    desc: `Spend ${fmtDur(10 * MIN * 2 ** i)} on GTP in total`, value: s => s.siteMs })));

  add("Games", "🎮", [[1, "First Game"], [10, "Getting Started"], [25, "Game Night"], [50, "Half a Hundred"], [100, "Century"],
    [250, "Arcade Regular"], [500, "Arcade Royalty"], [1000, "Thousand Club"]]
    .map(([n, name]) => ({ id: "launch" + n, name, goal: n, desc: n === 1 ? "Play your first game" : `Play ${n} games`, value: s => s.launches })));
  add("Games", "🧭", [[5, "Sampler"], [10, "Explorer"], [25, "Adventurer"], [50, "Globetrotter"], [100, "Collector of Worlds"]]
    .filter(([n]) => n < G.length)
    .map(([n, name]) => ({ id: "unique" + n, name, goal: n, desc: `Try ${n} different games`, value: uniqueGames }))
    .concat([{ id: "uniqueall", name: "Played Them All", goal: G.length, desc: `Try every game on the site (${G.length})`, value: uniqueGames }]));
  add("Games", "🔁", [
    { id: "same10", name: "Favorite Child", goal: 10, desc: "Play the same game 10 times", value: s => maxOf(s.plays) },
    { id: "same50", name: "Obsessed", goal: 50, desc: "Play the same game 50 times", value: s => maxOf(s.plays) }]);
  add("Games", "🎯", [
    { id: "deep1", name: "Deep Dive", time: true, goal: HOUR, desc: "Spend 1 hour in a single game", value: s => maxOf(s.gameMs) },
    { id: "deep5", name: "Specialist", time: true, goal: 5 * HOUR, desc: "Spend 5 hours in a single game", value: s => maxOf(s.gameMs) }]);
  add("Games", "🌈", [{ id: "allcats", name: "Well Rounded", goal: CATS.length, desc: "Play a game from every category", value: catsPlayed }]);

  add("Dedication", "📅", [[2, "Coming Back"], [7, "Regular Visitor"], [30, "Loyal"], [100, "Devoted"]]
    .map(([n, name]) => ({ id: "days" + n, name, goal: n, desc: `Visit on ${n} different days`, value: s => s.days.length })));
  add("Dedication", "🔥", [[3, "On a Roll"], [7, "Week Streak"], [30, "Unbreakable"]]
    .map(([n, name]) => ({ id: "streak" + n, name, goal: n, desc: `Visit ${n} days in a row`, value: s => streaks(s.days)[1] })));
  add("Dedication", "🛋️", [{ id: "sitting1", name: "Long Haul", time: true, goal: HOUR, desc: "Stay for 1 hour in one sitting", value: s => s.longestSession }]);

  add("Trying things", "⭐", [
    { id: "fav1", name: "First Favorite", goal: 1, desc: "Star a game to add it to your favorites", value: favCount },
    { id: "fav10", name: "Curator", goal: 10, desc: "Have 10 favorite games", value: favCount }]);
  add("Trying things", "🎲", [
    { id: "rand1", name: "Feeling Lucky", goal: 1, desc: "Use the Random Game button", value: s => s.randoms },
    { id: "rand25", name: "Dice Roller", goal: 25, desc: "Use the Random Game button 25 times", value: s => s.randoms }]);
  add("Trying things", "🕶️", [
    { id: "cloak1", name: "Undercover", goal: 1, desc: "Turn on a tab cloak in Settings", value: s => s.cloaks.length },
    { id: "cloak10", name: "Master of Disguise", goal: 10, desc: "Try 10 different tab cloaks", value: s => s.cloaks.length }]);
  add("Trying things", "🎨", [
    { id: "theme1", name: "Fresh Coat", goal: 1, desc: "Switch to a different color scheme", value: s => s.themes.filter(t => t !== "default").length },
    { id: "theme5", name: "Interior Designer", goal: 5, desc: "Try 5 different color schemes", value: s => s.themes.length },
    { id: "themecustom", name: "Artist", goal: 1, desc: "Make your own custom color scheme", value: s => (s.themes.includes("custom") ? 1 : 0) }]);
  add("Trying things", "👻", [{ id: "blank", name: "Ghost Mode", goal: 1, desc: "Open the site in about:blank", value: s => s.blanks }]);
  add("Trying things", "🚨", [{ id: "panic", name: "Close Call", goal: 1, desc: "Hit the panic button", value: s => s.panics }]);
  add("Trying things", "📺", [{ id: "fullscreen", name: "Big Screen", goal: 1, desc: "Play a game in fullscreen", value: s => s.fullscreens }]);
  add("Trying things", "📊", [{ id: "stats", name: "Stat Nerd", goal: 1, desc: "Check out this stats page", value: s => s.statsViews }]);
  add("Trying things", "🦉", [{ id: "night", name: "Night Owl", goal: 1, desc: "Play a game between 10 PM and 4 AM", value: s => s.night }]);
  add("Trying things", "🐦", [{ id: "early", name: "Early Bird", goal: 1, desc: "Play a game between 4 AM and 7 AM", value: s => s.early }]);

  add("Holiday", "🎄", [{ id: "xmastheme", name: "Holiday Spirit", goal: 1, limited: true, desc: "Claim the limited-edition Christmas theme", value: hasXmas }]);
  add("Holiday", "🎅", [{ id: "xmasday", name: "Christmas Miracle", goal: 1, desc: "Visit GTP on Christmas Day", value: s => s.xmasDay }]);
  add("Holiday", "🎆", [{ id: "nytheme", name: "Happy New Year!", goal: 1, desc: "Redeem code NEWYEARS2027 for the New Year's theme", value: hasNY }]);
  add("Holiday", "🥂", [{ id: "nyday", name: "Fresh Start", goal: 1, desc: "Visit GTP on New Year's Day", value: s => s.nyDay }]);

  const META = [[10, "Achiever"], [25, "Overachiever"], [50, "Trophy Case"]];
  add("Achievements", "🏆", META.map(([n, name]) => ({ id: "meta" + n, name, goal: n, meta: true, desc: `Unlock ${n} achievements`,
    value: s => Object.keys(s.unlocked).filter(k => A.some(a => a.id === k && !a.meta)).length })));

  function progress(a, s) { const v = Number(a.value(s)) || 0; return { v, pct: Math.min(1, v / a.goal) }; }

  // ---------- unlocking ----------
  let queue = [];
  function check(s) {
    for (let pass = 0; pass < 2; pass++)   // second pass so "unlock N achievements" sees this round's unlocks
      for (const a of A) if (!s.unlocked[a.id] && (pass === 1 || !a.meta) && progress(a, s).v >= a.goal) { s.unlocked[a.id] = Date.now(); queue.push(a); }
    if (queue.length && document.body) showQueue();
  }
  function showQueue() {
    let box = document.querySelector(".ach-stack");
    if (!box) { box = document.createElement("div"); box.className = "ach-stack"; document.body.appendChild(box); }
    queue.splice(0).slice(0, 4).forEach((a, i) => setTimeout(() => {
      const el = document.createElement("a");
      el.className = "ach-pop"; el.href = "stats.html";
      el.innerHTML = `<span class="ai">${a.icon}</span><span><small>ACHIEVEMENT UNLOCKED</small><b></b></span>`;
      el.querySelector("b").textContent = a.name;
      box.appendChild(el);
      setTimeout(() => el.classList.add("out"), 5200);
      setTimeout(() => el.remove(), 5700);
    }, i * 700));
  }
  function update(fn) {
    const s = load(); fn(s); check(s); save(s);
    document.dispatchEvent(new CustomEvent("gtp:stats"));
    return s;
  }

  // ---------- time tracking ----------
  function claim(name, now) {   // only one tab counts time at once
    const k = "gtp-lock-" + name; let v = null;
    try { v = JSON.parse(localStorage.getItem(k) || "null"); } catch (e) {}
    if (!v || v.id === me || now - v.t > TICK * 2.5) { try { localStorage.setItem(k, JSON.stringify({ id: me, t: now })); } catch (e) {} return true; }
    return false;
  }
  function release(name) {
    const k = "gtp-lock-" + name;
    try { const v = JSON.parse(localStorage.getItem(k) || "null"); if (v && v.id === me) localStorage.removeItem(k); } catch (e) {}
  }
  let game = null, last = Date.now();
  let session = Number(sessionStorage.getItem("gtp-session-ms")) || 0;   // this tab's sitting, across page changes
  function tick(force) {
    const now = Date.now(), dt = Math.min(now - last, TICK * 3); last = now;
    if (!force && document.visibilityState !== "visible") return;
    const site = claim("site", now), play = !!game && claim("play", now);
    if (!site && !play) return;
    update(s => {
      if (site) {
        s.siteMs += dt; session += dt; s.longestSession = Math.max(s.longestSession, session);
        try { sessionStorage.setItem("gtp-session-ms", String(session)); } catch (e) {}
      }
      if (play) {
        s.playMs += dt; s.gameMs[game] = (s.gameMs[game] || 0) + dt;
        const h = new Date().getHours();
        if (h >= 22 || h < 4) s.night = 1;
        if (h >= 4 && h < 7) s.early = 1;
      }
    });
  }
  setInterval(tick, TICK);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") last = Date.now(); else tick(true);
  });
  window.addEventListener("pagehide", () => { tick(true); release("site"); release("play"); });
  window.addEventListener("pageshow", e => { if (e.persisted) last = Date.now(); });

  // ---------- public ----------
  function startGame(id) {
    game = id;
    update(s => { s.launches++; s.plays[id] = (s.plays[id] || 0) + 1; s.lastPlayed[id] = Date.now(); });
  }
  function event(type, data) {
    update(s => {
      const addSet = (arr, v) => { v = String(v); if (!arr.includes(v)) arr.push(v); };
      if (type === "random") s.randoms++;
      else if (type === "blank") s.blanks++;
      else if (type === "panic") s.panics++;
      else if (type === "fullscreen") s.fullscreens++;
      else if (type === "statsView") s.statsViews++;
      else if (type === "cloak" && data !== 0 && data !== "0") addSet(s.cloaks, data);
      else if (type === "theme") addSet(s.themes, data);
      // "fav" / "claim": nothing to store, the check below reads favorites and unlocks directly
    });
  }
  function reset() {
    try { localStorage.removeItem(KEY); sessionStorage.removeItem("gtp-session-ms"); } catch (e) {}
    session = 0; update(s => { s.days = [dayKey(new Date())]; });
  }

  function replace(s, newPlayer) {   // js/account.js: swap in synced stats (newPlayer: someone logged in/out, so the sitting restarts)
    if (newPlayer) { session = 0; try { sessionStorage.removeItem("gtp-session-ms"); } catch (e) {} }
    const v = Object.assign(fresh(), s), k = dayKey(new Date());
    if (!v.days.includes(k)) v.days.push(k);
    check(v); save(v);
    document.dispatchEvent(new CustomEvent("gtp:stats"));
  }

  document.addEventListener("DOMContentLoaded", () => {
    update(s => {
      const now = new Date(), k = dayKey(now);
      if (!s.days.includes(k)) s.days.push(k);
      if (now.getMonth() === 11 && now.getDate() === 25) s.xmasDay = 1;
      if (now.getMonth() === 0 && now.getDate() === 1) s.nyDay = 1;
      try {   // count a theme / cloak that was already picked before stats existed
        const set = JSON.parse(localStorage.getItem("gtp-settings") || "{}");
        if (set.theme && !s.themes.includes(String(set.theme))) s.themes.push(String(set.theme));
        if (set.cloak && set.cloak !== 0 && !s.cloaks.includes(String(set.cloak))) s.cloaks.push(String(set.cloak));
      } catch (e) {}
    });
  });
  window.addEventListener("storage", e => { if (e.key === KEY) document.dispatchEvent(new CustomEvent("gtp:stats")); });

  window.GTPStats = { load, event, startGame, reset, replace, achievements: A, progress, fmtDur, streaks, uniqueGames, MIN, HOUR };
})();
