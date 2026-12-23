// GTP accounts API (Cloudflare Worker + D1). Handles POST /api/<action>; the rest of the site is plain files.
// The database is connected by wrangler.jsonc as "DB". Tables are created on first use.
//
// How stats merge: every login gets its own "bucket" holding only what THAT login added. A player's totals are
// users.base + all their buckets, so two devices never overwrite each other and re-sending a sync is harmless.
// When a login ends, its bucket is folded into users.base.
//
// Nothing here is tied to one site (no secret key, no domain name), so the database can be shared with or copied to a clone.

const COOKIE = "gtp_session";
const DAY = 864e5, SESSION_MS = 180 * DAY, MAX_DEVICES = 20, MAX_BODY = 200000;

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS users (
     id TEXT PRIMARY KEY, name TEXT NOT NULL, name_key TEXT NOT NULL UNIQUE,
     salt TEXT NOT NULL, pass_hash TEXT NOT NULL, recovery_hash TEXT NOT NULL,
     base TEXT, epoch INTEGER NOT NULL DEFAULT 1, ver INTEGER NOT NULL DEFAULT 1, fold TEXT, created INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS sessions (
     token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, bucket_id TEXT NOT NULL, created INTEGER NOT NULL, expires INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS sessions_user ON sessions (user_id)`,
  `CREATE TABLE IF NOT EXISTS buckets (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, data TEXT)`,
  `CREATE INDEX IF NOT EXISTS buckets_user ON buckets (user_id)`,
  `CREATE TABLE IF NOT EXISTS favs (user_id TEXT NOT NULL, game_id TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (user_id, game_id))`,
  `CREATE TABLE IF NOT EXISTS attempts (k TEXT PRIMARY KEY, n INTEGER NOT NULL, until INTEGER NOT NULL)`
];

// ---------- small helpers ----------
class Fail extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
const sha = async s => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
const rand = n => hex(crypto.getRandomValues(new Uint8Array(n)));
function same(a, b) { let d = a.length ^ b.length; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i % (b.length || 1)); return d === 0; }

function newRecoveryCode() {   // 20 characters, 100 bits, no look-alikes (0/O, 1/I)
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return [...crypto.getRandomValues(new Uint8Array(20))].map(b => abc[b % 32]).join("").replace(/(.{5})(?=.)/g, "$1-");
}
const cleanCode = c => String(c || "").toUpperCase().replace(/[^A-Z0-9]/g, "");

function cookieFor(request, token, ms) {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `${COOKIE}=${token}; Path=/api; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(ms / 1000)}${secure}`;
}
function reply(data, status = 200, cookie) {
  const headers = { "Content-Type": "application/json", "Cache-Control": "no-store" };
  if (cookie) headers["Set-Cookie"] = cookie;
  return new Response(JSON.stringify(data), { status, headers });
}
function readName(v) {
  const name = String(v || "").trim();
  if (!/^[A-Za-z0-9_]{3,20}$/.test(name)) throw new Fail(400, "Usernames are 3 to 20 letters, numbers or underscores.");
  return name;
}
// The browser already ran the password through 600,000 rounds of PBKDF2 (js/account.js), so the raw password never gets here.
function readKey(v) { if (!/^[0-9a-f]{64}$/.test(String(v || ""))) throw new Fail(400, "Something was wrong with that password. Try again."); return v; }
const passHash = (salt, key) => sha(salt + ":" + key);

// ---------- rate limits ----------
async function limit(db, k, max, ms) {
  const now = Date.now();
  const row = await db.prepare(
    `INSERT INTO attempts (k, n, until) VALUES (?1, 1, ?2)
     ON CONFLICT (k) DO UPDATE SET n = CASE WHEN until < ?3 THEN 1 ELSE n + 1 END, until = CASE WHEN until < ?3 THEN ?2 ELSE until END
     RETURNING n`).bind(k, now + ms, now).first();
  if (row.n > max) throw new Fail(429, "Too many tries. Wait a few minutes and try again.");
}
async function ipOf(request) { return (await sha("ip:" + (request.headers.get("CF-Connecting-IP") || "local"))).slice(0, 24); }
// Whole schools can share one address, so the per-address limits are roomy and the per-account ones do the real work.
async function guardLogin(db, request, nameKey) {
  const ip = await ipOf(request), pair = "p:" + nameKey + ":" + ip;
  await limit(db, "i:" + ip, 300, 15 * 6e4);
  await limit(db, pair, 10, 15 * 6e4);
  await limit(db, "u:" + nameKey, 100, 15 * 6e4);
  return pair;
}

// ---------- stats: cleaning + merging (field lists match js/account.js) ----------
const SUM = ["siteMs", "playMs", "launches", "randoms", "blanks", "panics", "fullscreens", "statsViews"];
const MAX = ["longestSession", "night", "early", "xmasDay", "nyDay"];
const SUM_MAPS = ["plays", "gameMs"], MAX_MAPS = ["lastPlayed"], MIN_MAPS = ["unlocked", "unlocks"], SETS = ["days", "cloaks", "themes"];
const num = v => (typeof v === "number" && isFinite(v) && v > 0 ? Math.min(v, 9e15) : 0);

function clean(d) {
  const out = {};
  if (!d || typeof d !== "object") return out;
  for (const k of SUM.concat(MAX)) out[k] = num(d[k]);
  if (num(d.first)) out.first = num(d.first);
  for (const k of SUM_MAPS.concat(MAX_MAPS, MIN_MAPS)) {
    const m = Object.create(null), src = d[k] && typeof d[k] === "object" ? d[k] : {};
    for (const id of Object.keys(src).slice(0, 1000)) if (/^[\w:.\-]{1,60}$/.test(id) && num(src[id])) m[id] = num(src[id]);
    out[k] = m;
  }
  for (const k of SETS) out[k] = [...new Set((Array.isArray(d[k]) ? d[k] : []).filter(v => typeof v === "string" && /^[\w\-]{1,40}$/.test(v)))].slice(0, 5000);
  return out;
}
function merge(list) {
  const out = clean({});
  for (const d of list.map(clean)) {
    for (const k of SUM) out[k] = (out[k] || 0) + (d[k] || 0);
    for (const k of MAX) out[k] = Math.max(out[k] || 0, d[k] || 0);
    if (d.first) out.first = Math.min(out.first || Infinity, d.first);
    for (const k of SUM_MAPS) for (const id in d[k]) out[k][id] = (out[k][id] || 0) + d[k][id];
    for (const k of MAX_MAPS) for (const id in d[k]) out[k][id] = Math.max(out[k][id] || 0, d[k][id]);
    for (const k of MIN_MAPS) for (const id in d[k]) out[k][id] = Math.min(out[k][id] || Infinity, d[k][id]);
    for (const k of SETS) out[k] = [...new Set(out[k].concat(d[k] || []))];
  }
  return out;
}
const parse = s => { try { return JSON.parse(s || "null"); } catch (e) { return null; } };

// ---------- sessions ----------
async function currentSession(db, request) {
  const m = (request.headers.get("Cookie") || "").match(new RegExp("(?:^|;\\s*)" + COOKIE + "=([0-9a-f]{64})"));
  if (!m) throw new Fail(401, "You're logged out. Log in again.");
  const s = await db.prepare(
    `SELECT s.token_hash, s.user_id, s.bucket_id, s.expires, u.name, u.name_key, u.salt, u.pass_hash, u.epoch, u.base
     FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires > ?`).bind(await sha(m[1]), Date.now()).first();
  if (!s) throw new Fail(401, "You're logged out. Log in again.");
  s.token = m[1];
  return s;
}
async function snapshot(db, userId, bucketId) {   // everything on the account except what this login added
  const [u, b, f] = await db.batch([
    db.prepare("SELECT name, epoch, base FROM users WHERE id = ?").bind(userId),
    db.prepare("SELECT data FROM buckets WHERE user_id = ? AND id <> ?").bind(userId, bucketId),
    db.prepare("SELECT game_id FROM favs WHERE user_id = ? ORDER BY at DESC").bind(userId)
  ]);
  const user = u.results[0];
  if (!user) throw new Fail(401, "That account no longer exists.");
  return { name: user.name, id: bucketId, epoch: user.epoch,
    others: merge([parse(user.base)].concat(b.results.map(r => parse(r.data)))), favs: f.results.map(r => r.game_id) };
}
async function fold(db, userId) {   // move buckets of ended logins into users.base; if two run at once, only one takes effect
  const [u, b] = await db.batch([
    db.prepare("SELECT base, ver FROM users WHERE id = ?").bind(userId),
    db.prepare("SELECT id, data FROM buckets WHERE user_id = ? AND id NOT IN (SELECT bucket_id FROM sessions WHERE user_id = ?)").bind(userId, userId)
  ]);
  const user = u.results[0], dead = b.results;
  if (!user || !dead.length) return;
  const mark = rand(8), base = JSON.stringify(merge([parse(user.base)].concat(dead.map(r => parse(r.data)))));
  await db.batch([db.prepare("UPDATE users SET base = ?, ver = ver + 1, fold = ? WHERE id = ? AND ver = ?").bind(base, mark, userId, user.ver)]
    .concat(dead.map(r => db.prepare("DELETE FROM buckets WHERE id = ? AND EXISTS (SELECT 1 FROM users WHERE id = ? AND fold = ?)").bind(r.id, userId, mark))));
}
async function startSession(db, request, userId, extra) {
  const token = rand(32), bucket = rand(12), now = Date.now();
  await db.batch([
    db.prepare("DELETE FROM sessions WHERE user_id = ? AND expires <= ?").bind(userId, now),
    db.prepare(`DELETE FROM sessions WHERE user_id = ?1 AND token_hash NOT IN
      (SELECT token_hash FROM sessions WHERE user_id = ?1 ORDER BY created DESC LIMIT ${MAX_DEVICES - 1})`).bind(userId),
    db.prepare("INSERT INTO buckets (id, user_id, data) VALUES (?, ?, NULL)").bind(bucket, userId),
    db.prepare("INSERT INTO sessions (token_hash, user_id, bucket_id, created, expires) VALUES (?, ?, ?, ?, ?)").bind(await sha(token), userId, bucket, now, now + SESSION_MS),
    db.prepare("DELETE FROM attempts WHERE until < ?").bind(now)
  ]);
  await fold(db, userId);
  return reply(Object.assign(await snapshot(db, userId, bucket), extra), 200, cookieFor(request, token, SESSION_MS));
}

// ---------- actions ----------
const actions = {
  async signup(db, request, body) {
    const name = readName(body.username), key = readKey(body.key), nameKey = name.toLowerCase();
    await limit(db, "s:" + await ipOf(request), 60, 60 * 6e4);
    const id = rand(12), salt = rand(16), code = newRecoveryCode();
    const made = await db.prepare(
      `INSERT INTO users (id, name, name_key, salt, pass_hash, recovery_hash, created) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT (name_key) DO NOTHING RETURNING id`)
      .bind(id, name, nameKey, salt, await passHash(salt, key), await sha(cleanCode(code)), Date.now()).first();
    if (!made) throw new Fail(409, "That username is taken. Try another one.");
    return startSession(db, request, id, { recoveryCode: code });
  },

  async login(db, request, body) {
    const nameKey = readName(body.username).toLowerCase(), key = readKey(body.key);
    const pair = await guardLogin(db, request, nameKey);
    const u = await db.prepare("SELECT id, salt, pass_hash FROM users WHERE name_key = ?").bind(nameKey).first();
    if (!u || !same(await passHash(u.salt, key), u.pass_hash)) throw new Fail(403, "Wrong username or password.");
    await db.prepare("DELETE FROM attempts WHERE k = ?").bind(pair).run();
    return startSession(db, request, u.id);
  },

  async recover(db, request, body) {   // forgot password: recovery code + new password; logs every device out
    const nameKey = readName(body.username).toLowerCase(), key = readKey(body.key);
    await guardLogin(db, request, nameKey);
    const u = await db.prepare("SELECT id, recovery_hash FROM users WHERE name_key = ?").bind(nameKey).first();
    if (!u || !same(await sha(cleanCode(body.code)), u.recovery_hash)) throw new Fail(403, "Wrong username or recovery code.");
    const salt = rand(16), code = newRecoveryCode();
    const done = await db.prepare("UPDATE users SET salt = ?, pass_hash = ?, recovery_hash = ? WHERE id = ? AND recovery_hash = ? RETURNING id")
      .bind(salt, await passHash(salt, key), await sha(cleanCode(code)), u.id, u.recovery_hash).first();
    if (!done) throw new Fail(403, "That recovery code was already used.");
    await db.prepare("DELETE FROM sessions WHERE user_id = ?").bind(u.id).run();
    return startSession(db, request, u.id, { recoveryCode: code });
  },

  async sync(db, request, body) {
    const s = await currentSession(db, request);
    if (body.id !== s.bucket_id) throw new Fail(409, "Logged in as someone else in another tab.");
    const now = Date.now(), ids = a => (Array.isArray(a) ? a : []).filter(v => typeof v === "string" && /^[\w.\-]{1,60}$/.test(v)).slice(0, 500);
    const work = [];
    if (body.epoch === s.epoch) {   // a mismatch means the stats were reset on another device, so this data is out of date
      work.push(db.prepare(
        `UPDATE buckets SET data = ?1 WHERE id = ?2 AND data IS NOT ?1 AND EXISTS (SELECT 1 FROM users WHERE id = ?3 AND epoch = ?4)
         AND EXISTS (SELECT 1 FROM sessions WHERE token_hash = ?5)`).bind(JSON.stringify(clean(body.data)), s.bucket_id, s.user_id, s.epoch, s.token_hash));
    }
    const add = ids(body.favAdd), del = ids(body.favDel);
    if (add.length) work.push(db.prepare(
      `INSERT INTO favs (user_id, game_id, at) SELECT ?1, value, ?2 - key FROM json_each(?3) WHERE true ON CONFLICT (user_id, game_id) DO NOTHING`)
      .bind(s.user_id, now, JSON.stringify(add)));
    if (del.length) work.push(db.prepare("DELETE FROM favs WHERE user_id = ? AND game_id IN (SELECT value FROM json_each(?))").bind(s.user_id, JSON.stringify(del)));
    let cookie;
    if (s.expires - now < SESSION_MS - 30 * DAY) {   // keep active players logged in
      work.push(db.prepare("UPDATE sessions SET expires = ? WHERE token_hash = ?").bind(now + SESSION_MS, s.token_hash));
      cookie = cookieFor(request, s.token, SESSION_MS);
    }
    if (work.length) await db.batch(work);
    return reply(await snapshot(db, s.user_id, s.bucket_id), 200, cookie);
  },

  async logout(db, request) {
    const gone = cookieFor(request, "", 0);
    let s; try { s = await currentSession(db, request); } catch (e) { if (e instanceof Fail) return reply({ ok: true }, 200, gone); throw e; }
    await db.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(s.token_hash).run();
    await fold(db, s.user_id);
    return reply({ ok: true }, 200, gone);
  },

  async reset(db, request) {   // wipe stats + achievements on every device; favorites and unlocked themes stay
    const s = await currentSession(db, request);
    const b = await db.prepare("SELECT data FROM buckets WHERE user_id = ?").bind(s.user_id).all();
    const keep = merge([parse(s.base)].concat(b.results.map(r => parse(r.data)))).unlocks;
    await db.batch([
      db.prepare("UPDATE users SET base = ?, epoch = epoch + 1, ver = ver + 1 WHERE id = ?").bind(JSON.stringify({ unlocks: keep }), s.user_id),
      db.prepare("UPDATE buckets SET data = NULL WHERE user_id = ?").bind(s.user_id)
    ]);
    return reply(await snapshot(db, s.user_id, s.bucket_id));
  },

  async newcode(db, request, body) {   // replace a lost recovery code
    const s = await currentSession(db, request), pair = await guardLogin(db, request, s.name_key);
    if (!same(await passHash(s.salt, readKey(body.key)), s.pass_hash)) throw new Fail(403, "Wrong password.");
    const code = newRecoveryCode();
    await db.batch([db.prepare("UPDATE users SET recovery_hash = ? WHERE id = ?").bind(await sha(cleanCode(code)), s.user_id),
      db.prepare("DELETE FROM attempts WHERE k = ?").bind(pair)]);
    return reply({ recoveryCode: code });
  },

  async delete(db, request, body) {
    const s = await currentSession(db, request), pair = await guardLogin(db, request, s.name_key);
    if (!same(await passHash(s.salt, readKey(body.key)), s.pass_hash)) throw new Fail(403, "Wrong password.");
    await db.batch(["favs", "buckets", "sessions"].map(t => db.prepare(`DELETE FROM ${t} WHERE user_id = ?`).bind(s.user_id))
      .concat([db.prepare("DELETE FROM users WHERE id = ?").bind(s.user_id), db.prepare("DELETE FROM attempts WHERE k = ?").bind(pair)]));
    return reply({ ok: true }, 200, cookieFor(request, "", 0));
  }
};

async function handle(request, env) {
  const path = new URL(request.url).pathname;
  if (!path.startsWith("/api/")) return new Response("Not found", { status: 404 });   // no file matched this address
  try {
    const action = path.slice(5), run = Object.prototype.hasOwnProperty.call(actions, action) ? actions[action] : null;
    if (!run) throw new Fail(404, "Not found.");
    if (request.method !== "POST") throw new Fail(405, "Use POST.");
    // other websites can't act as a logged-in player
    if (request.headers.get("Origin") !== new URL(request.url).origin) throw new Fail(403, "Wrong site.");
    if (!env.DB) throw new Fail(503, "Accounts aren't set up on this site yet.");
    const text = await request.text();
    if (text.length > MAX_BODY) throw new Fail(413, "Too much data.");
    const body = parse(text) || {};
    try { return await run(env.DB, request, body); }
    catch (e) {
      if (!/no such table/i.test(String(e && e.message))) throw e;
      await env.DB.batch(SCHEMA.map(q => env.DB.prepare(q)));   // brand-new database: create the tables, then try again
      return await run(env.DB, request, body);
    }
  } catch (e) {
    if (e instanceof Fail) return reply({ error: e.message }, e.status);
    console.error(e);
    return reply({ error: "The account server had a problem. Try again in a minute." }, 500);
  }
}

export default { fetch: handle };
