// Accounts: sign up / log in, and keeping stats, achievements, favorites and unlocked themes in step across devices.
// Load after common.js and stats.js. The server side is worker/api.js. Without an account nothing changes.
//
// "gtp-account" holds the login's public info plus `others` = everything on the account that this login did NOT add.
// "gtp-stats" is always the full total, so what this login added = gtp-stats minus others. Only that part is uploaded.
(function () {
  const ACC = "gtp-account", GUEST = "gtp-guest", STATS = "gtp-stats", FAVS = "gtp-favs", UNL = "gtp-unlocks", REC = "gtp-recent";
  const SYNC_MS = 180000, LOAD_GAP = 60000, HIDE_GAP = 30000;
  const get = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k) || "null"); return v === null ? d : v; } catch (e) { return d; } };
  const put = (k, v) => { try { if (v === null || v === undefined) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const account = () => { const a = get(ACC, null); return a && a.id && a.name ? a : null; };

  // ---------- stats math (field lists match worker/api.js) ----------
  const SUM = ["siteMs", "playMs", "launches", "randoms", "blanks", "panics", "fullscreens", "statsViews"], SUM_MAPS = ["plays", "gameMs"];
  const MAX = ["longestSession", "night", "early", "xmasDay", "nyDay"], SETS = ["days", "cloaks", "themes"];
  function subtract(total, others) {   // counters only; everything else can safely be sent twice
    const o = others || {}, out = Object.assign({}, total);
    for (const k of SUM) out[k] = Math.max(0, (total[k] || 0) - (o[k] || 0));
    for (const k of SUM_MAPS) {
      out[k] = {};
      for (const id in total[k]) { const v = total[k][id] - ((o[k] || {})[id] || 0); if (v > 0) out[k][id] = v; }
    }
    return out;
  }
  function mapWith(a, b, fn) { const out = Object.assign({}, a); for (const id in b || {}) out[id] = id in out ? fn(out[id], b[id]) : b[id]; return out; }
  function combine(a, b) {
    const out = Object.assign({}, a);
    for (const k of SUM) out[k] = (a[k] || 0) + (b[k] || 0);
    for (const k of SUM_MAPS) out[k] = mapWith(a[k], b[k], (x, y) => x + y);
    for (const k of MAX) out[k] = Math.max(a[k] || 0, b[k] || 0);
    for (const k of SETS) out[k] = [...new Set((a[k] || []).concat(b[k] || []))];
    out.lastPlayed = mapWith(a.lastPlayed, b.lastPlayed, Math.max);
    out.unlocked = mapWith(a.unlocked, b.unlocked, Math.min);
    out.first = Math.min(a.first || Infinity, b.first || Infinity);
    if (!isFinite(out.first)) delete out.first;
    delete out.unlocks;   // kept in its own localStorage key
    return out;
  }

  // ---------- server ----------
  async function api(action, body, leaving) {
    let r, d;
    try {
      r = await fetch("/api/" + action, { method: "POST", credentials: "same-origin", keepalive: !!leaving,
        headers: { "Content-Type": "application/json" }, body: JSON.stringify(body || {}) });
    } catch (e) { throw Object.assign(new Error("Couldn't reach the account server. Check your connection and try again."), { status: 0 }); }
    try { d = await r.json(); } catch (e) { throw Object.assign(new Error("Accounts aren't set up on this site yet."), { status: 0 }); }
    if (!r.ok) throw Object.assign(new Error(d.error || "Something went wrong. Try again."), { status: r.status });
    return d;
  }
  // The password is stretched here, so the real one never leaves the browser. NEVER change this text or number:
  // every existing password would stop working. (They're the same on every GTP site so accounts can move to a clone.)
  async function deriveKey(username, password) {
    if (!window.crypto || !crypto.subtle) throw new Error("Accounts need a secure (https) page.");
    const enc = new TextEncoder();
    const base = await crypto.subtle.importKey("raw", enc.encode(password.normalize("NFKC")), "PBKDF2", false, ["deriveBits"]);
    const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", iterations: 600000,
      salt: enc.encode("gtp-accounts-v1:" + username.trim().toLowerCase()) }, base, 256);
    return [...new Uint8Array(bits)].map(b => b.toString(16).padStart(2, "0")).join("");
  }

  // ---------- syncing ----------
  function request(a) {   // what to upload right now
    const favs = get(FAVS, []), base = a.favBase || [];
    const data = subtract(GTPStats.load(), a.others); data.unlocks = GTP.unlocks();
    return { favs, body: { id: a.id, epoch: a.epoch, data, favAdd: favs.filter(x => !base.includes(x)), favDel: base.filter(x => !favs.includes(x)) } };
  }
  function apply(res, sentFavs) {
    const a = account();
    if (!a || a.id !== res.id || res.epoch < a.epoch) return;   // logged out, switched account, or an outdated answer
    const had = GTP.rankThemes(), wiped = res.epoch !== a.epoch;                        // stats were reset: drop what we had
    const now = get(FAVS, []), added = now.filter(x => !sentFavs.includes(x)), gone = sentFavs.filter(x => !now.includes(x));
    put(FAVS, added.concat(res.favs.filter(x => !added.includes(x) && !gone.includes(x))));
    put(UNL, mapWith(GTP.unlocks(), res.others.unlocks, Math.min));
    const stats = combine(wiped ? {} : subtract(GTPStats.load(), a.others), res.others);
    put(ACC, Object.assign(a, { epoch: res.epoch, others: res.others, favBase: res.favs, alias: res.alias || a.alias, places: res.places || (wiped ? {} : a.places), last: Date.now() }));
    GTPStats.replace(stats, wiped);
    GTP.refreshSaved();
    render();
    document.dispatchEvent(new CustomEvent("gtp:places"));
    return GTP.rankNews(had);   // true if it told the player about a leaderboard theme
  }
  function locked(fn) { return navigator.locks ? navigator.locks.request("gtp-sync", fn) : fn(); }   // one tab at a time
  async function syncNow(leaving) {
    const a = account(); if (!a) return;
    put(ACC, Object.assign(a, { last: Date.now() }));
    const { favs, body } = request(a);
    try { return apply(await api("sync", body, leaving), favs); }
    catch (e) {
      const cur = account();
      if ((e.status === 401 || e.status === 409) && cur && cur.id === a.id) { leaveLocal(); GTP.toast("You were logged out. Log in again in ⚙ Settings."); }
      throw e;
    }
  }
  const quiet = p => Promise.resolve(p).catch(() => {});   // background syncs just try again later
  const due = gap => { const a = account(); return !!a && Date.now() - (a.last || 0) > gap; };

  // ---------- switching between guest and account ----------
  const guestHasStats = () => { const s = GTPStats.load(); return s.launches > 0 || s.playMs > 0 || GTP.favs().length > 0 || Object.keys(s.unlocked).length > 3; };
  function enter(res, keepGuest) {
    const guest = { stats: get(STATS, null), favs: get(FAVS, []), unlocks: GTP.unlocks(), recent: get(REC, []) };
    if (account()) leaveLocal();   // shouldn't happen, but never mix two accounts
    if (!keepGuest) put(GUEST, guest);   // set aside, comes back on log out
    const mine = keepGuest ? guest : { stats: null, favs: [], recent: [] };
    put(FAVS, [...new Set(mine.favs.concat(res.favs))]);
    put(UNL, mapWith(guest.unlocks, res.others.unlocks, Math.min));   // claimed themes and redeemed codes always join the account
    put(REC, mine.recent);
    put(ACC, { name: res.name, id: res.id, epoch: res.epoch, others: res.others, favBase: res.favs, last: 0 });
    GTPStats.replace(combine(mine.stats || {}, res.others), !keepGuest);
    GTP.refreshSaved();
    quiet(locked(() => syncNow())).then(changed);
  }
  const changed = () => document.dispatchEvent(new CustomEvent("gtp:account"));
  function leaveLocal() {   // so the next person on this computer doesn't see or inherit anything
    const g = get(GUEST, null) || {};
    put(ACC, null); put(GUEST, null);
    put(FAVS, g.favs || []); put(UNL, g.unlocks || {}); put(REC, g.recent || []);
    GTPStats.replace(g.stats || {}, true);
    GTP.refreshSaved();
    render();
    changed();
  }

  // ---------- settings panel ----------
  let mode = "login", busy = false, code = "", msg = "", drawn = "";
  const field = (id, label, type, auto, extra) => `<label for="${id}">${label}</label>
    <input id="${id}" name="${id}" type="${type}" autocomplete="${auto}" autocapitalize="none" spellcheck="false" required ${extra || ""}>`;
  const nameField = field("acc-name", "Username", "text", "username", `maxlength="20"`);
  const keepBox = on => guestHasStats() ? `<label class="acc-check"><input type="checkbox" id="acc-keep"${on ? " checked" : ""}>
    <span>Add the stats already in this browser to my account <small>Leave this off if someone else used this computer. Those stats come back when you log out.</small></span></label>` : "";
  function html() {
    const a = account(), esc = GTP.esc, err = `<div class="redeem-msg bad" id="acc-msg" role="alert">${esc(msg)}</div>`;
    if (a && code) return `<div class="acc-code"><b>Save your recovery code</b>
        <p>It's the only way back in if you forget your password. Write it down or take a screenshot. It won't be shown again.</p>
        <code>${esc(code)}</code><button class="btn" type="button" data-acc="copy">COPY CODE</button>
        <button class="btn" type="button" data-acc="saved">I SAVED IT</button></div>`;
    if (a) return `<div class="note">Logged in as <b>${esc(a.name)}</b>. Stats, achievements, favorites and unlocked themes are saved to your account. Saves inside games stay in this browser.</div>
      ${a.alias ? `<div class="note">Your random <a href="leaderboard.html">leaderboard</a> name is <b>${esc(a.alias)}</b>. Your username is never shown there.</div>` : ""}
      <div class="acc-two"><button class="btn" type="button" data-acc="sync">SYNC NOW</button><button class="btn" type="button" data-acc="logout">LOG OUT</button></div>${mode === "manage" ? "" : err}
      <details${mode === "manage" ? " open" : ""}><summary>Manage account</summary><form data-form="manage">
        <input type="text" autocomplete="username" value="${esc(a.name)}" hidden readonly>
        ${field("acc-pass", "Your password", "password", "current-password")}
        <div class="acc-two"><button class="btn" name="do" value="newcode">NEW RECOVERY CODE</button><button class="btn" name="do" value="delete">DELETE ACCOUNT</button></div>
        ${mode === "manage" ? err : ""}</form></details>`;
    const tabs = `<div class="acc-two acc-tabs"><button class="btn${mode === "login" ? " on" : ""}" type="button" data-acc="login">LOG IN</button>
      <button class="btn${mode === "signup" ? " on" : ""}" type="button" data-acc="signup">SIGN UP</button></div>`;
    if (mode === "signup") return `<div class="note">Keep your stats and achievements on every device. No email needed.</div>${tabs}<form data-form="signup">
      ${nameField}<div class="note">Don't use your real name.</div>
      ${field("acc-pass", "Password (8 or more characters)", "password", "new-password", `minlength="8"`)}
      ${field("acc-pass2", "Password again", "password", "new-password")}${keepBox(true)}
      <button class="btn">CREATE ACCOUNT</button>${err}</form>`;
    if (mode === "recover") return `${tabs}<div class="note">Enter your recovery code and pick a new password. This logs out your other devices.</div><form data-form="recover">
      ${nameField}${field("acc-code", "Recovery code", "text", "off")}
      ${field("acc-pass", "New password (8 or more characters)", "password", "new-password", `minlength="8"`)}
      ${field("acc-pass2", "New password again", "password", "new-password")}${keepBox(false)}
      <button class="btn">RESET PASSWORD</button>${err}</form>`;
    return `<div class="note">Keep your stats and achievements on every device.</div>${tabs}<form data-form="login">
      ${nameField}${field("acc-pass", "Password", "password", "current-password")}${keepBox(false)}
      <button class="btn">LOG IN</button>${err}<button class="acc-link" type="button" data-acc="recover">Forgot your password?</button></form>`;
  }
  function render(force) {
    const a = account();
    document.querySelectorAll("[data-account-status]").forEach(e => {
      e.innerHTML = a ? `Saved to your account, <b>${GTP.esc(a.name)}</b>.` : `Saved in this browser only. <a href="#" data-acc="open">Log in or sign up</a> to keep them on every device.`;
    });
    const box = document.getElementById("account-box"); if (!box) return;
    const state = [a ? a.name : "", a && a.alias || "", mode, code].join("|");
    if (!force && state === drawn) return;   // a background sync must not wipe what someone is typing
    drawn = state; box.innerHTML = html();
  }
  function show(m) { mode = m; msg = ""; render(true); }
  function say(text) { msg = text; const e = document.getElementById("acc-msg"); if (e) e.textContent = text; }
  function setBusy(on) { busy = on; const box = document.getElementById("account-box"); if (box) { box.classList.toggle("busy", on); box.querySelectorAll("button").forEach(b => { b.disabled = on; }); } }
  async function during(fn) {
    if (busy) return;
    setBusy(true); say("");
    try { await fn(); } catch (e) { say(e.message); } finally { setBusy(false); }
  }

  async function submit(form, act) {
    const v = id => { const e = form.querySelector("#" + id); return e ? e.value : ""; };
    const kind = form.dataset.form, pass = v("acc-pass");
    if (kind === "manage") {
      mode = "manage";
      const a = account(); if (!a) return;
      if (act === "delete" && !confirm("Delete your account and everything saved to it? This can't be undone.")) return;
      const key = await deriveKey(a.name, pass);
      if (act === "delete") { await locked(async () => { await api("delete", { key }); leaveLocal(); }); show("login"); GTP.toast("Your account was deleted."); return; }
      code = (await api("newcode", { key })).recoveryCode; show("login"); return;
    }
    const username = v("acc-name").trim(), keep = form.querySelector("#acc-keep");
    if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) throw new Error("Usernames are 3 to 20 letters, numbers or underscores.");
    if (kind !== "login") {
      if (pass.length < 8) throw new Error("Use at least 8 characters for your password.");
      if (pass.toLowerCase() === username.toLowerCase()) throw new Error("Your password can't be your username.");
      if (pass !== v("acc-pass2")) throw new Error("Those passwords don't match.");
    }
    const key = await deriveKey(username, pass);
    const res = await api(kind, { username, key, code: v("acc-code") });
    code = res.recoveryCode || "";
    enter(res, !!keep && keep.checked);
    show("login");
    GTP.toast(kind === "signup" ? "Account created. Welcome, " + res.name + "!" : "Welcome back, " + res.name + "!");
  }

  document.addEventListener("submit", e => {
    if (!e.target.dataset || !e.target.dataset.form) return;
    e.preventDefault();
    const act = e.submitter && e.submitter.value;
    during(() => submit(e.target, act));
  });
  document.addEventListener("click", e => {
    const b = e.target.closest && e.target.closest("[data-acc]"); if (!b) return;
    e.preventDefault();
    const act = b.dataset.acc;
    if (act === "open") { const g = document.querySelector(".gear"); if (g) g.click(); const box = document.getElementById("account-box"); if (box) box.scrollIntoView({ block: "center" }); }
    else if (act === "login" || act === "signup" || act === "recover") show(act);
    else if (act === "copy") navigator.clipboard.writeText(code).then(() => GTP.toast("Recovery code copied."), () => GTP.toast("Couldn't copy. Write the code down instead."));
    else if (act === "saved") { code = ""; show("login"); }
    else if (act === "sync") during(async () => { if (!await locked(() => syncNow())) GTP.toast("Synced."); });
    else if (act === "logout") during(() => locked(async () => { await syncNow(); await api("logout"); leaveLocal(); show("login"); GTP.toast("Logged out."); }));
  });

  // ---------- background syncing ----------
  function rescueUnlocks() {   // logins from before unlocks always carried over left them in the set-aside guest data
    const old = (get(GUEST, null) || {}).unlocks || {}, now = GTP.unlocks();
    if (account() && Object.keys(old).some(k => !now[k])) { put(UNL, mapWith(now, old, Math.min)); GTP.refreshSaved(); }
  }
  document.addEventListener("DOMContentLoaded", () => { rescueUnlocks(); render(true); if (due(LOAD_GAP)) quiet(locked(() => syncNow())); });
  setInterval(() => { if (document.visibilityState === "visible" && due(SYNC_MS)) quiet(locked(() => syncNow())); }, 30000);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden" && due(HIDE_GAP)) quiet(syncNow(true)); });   // no lock: the page may be closing
  window.addEventListener("storage", e => { if (e.key === ACC) render(); });

  window.GTPAccount = { current: () => { const a = account(); return a ? a.name : null; },
    leaderboard: async board => { if (due(HIDE_GAP)) await quiet(locked(() => syncNow())); return api("leaderboard", { board }); },   // sync first so your own row is fresh
    // used by "Reset my stats": wipes them on the account too. Throws if the server can't be reached.
    reset: () => locked(async () => { const favs = get(FAVS, []); apply(await api("reset"), favs); }) };
})();
