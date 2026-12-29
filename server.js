// Jaetha server: logins, SQLite database, live updates and phone notifications.
// Private by design: it holds exactly two people.
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const zlib = require("node:zlib");
const { DatabaseSync } = require("node:sqlite");
const webpush = require("web-push");

const PORT = Number(process.env.PORT || 5317);
const HOST = process.env.HOST || "127.0.0.1";
const DATA = process.env.DATA_DIR || path.join(__dirname, "data");
const SETUP_CODE = process.env.SETUP_CODE || "";       // needed by the first person to sign up
const BEHIND_PROXY = process.env.BEHIND_PROXY === "1"; // set when Caddy sits in front
const DOMAIN = process.env.DOMAIN || "";

if (BEHIND_PROXY && SETUP_CODE.length < 6) {
  console.error("Set SETUP_CODE (6+ characters) before putting this online, so a stranger can't sign up first.");
  process.exit(1);
}

/* ---------- database ---------- */
fs.mkdirSync(DATA, { recursive: true });
const db = new DatabaseSync(path.join(DATA, "side-by-side.db"));
db.exec(`
  pragma journal_mode = wal;
  pragma foreign_keys = on;
  create table if not exists meta (key text primary key, value text not null);
  create table if not exists users (
    slot integer primary key check (slot in (0, 1)),
    username text not null unique, pass text not null, name text not null,
    habits text not null, avatar text not null, settings text not null, tz text not null, timer text);
  create table if not exists sessions (hash text primary key, slot integer not null references users(slot), seen integer not null);
  create table if not exists logs (
    slot integer not null references users(slot), day text not null, progress text not null,
    done integer not null, total integer not null, primary key (slot, day));
  create table if not exists notes (id integer primary key, slot integer not null references users(slot), body text not null, at text not null);
  create table if not exists todos (
    id integer primary key, title text not null, who integer not null check (who in (0, 1, 2)), due text,
    done0 integer not null default 0, done1 integer not null default 0, reminded integer not null default 0,
    author integer not null references users(slot), at text not null);
  create table if not exists buzzes (
    id integer primary key, slot integer not null references users(slot), body text not null, at text not null,
    got integer not null default 0, seen integer not null default 0);
  create table if not exists moods (slot integer not null references users(slot), day text not null, mood integer not null, primary key (slot, day));
  create table if not exists dates (id integer primary key, title text not null, day text not null, yearly integer not null default 0, author integer not null references users(slot));
  create table if not exists opened (step integer primary key);
  create table if not exists pushes (endpoint text primary key, slot integer not null references users(slot), sub text not null);
  create table if not exists sent (slot integer, day text, kind text, primary key (slot, day, kind));
`);
if (!db.prepare("pragma table_info(notes)").all().some((c) => c.name === "seen")) db.exec("alter table notes add column seen integer not null default 0");
if (!db.prepare("pragma table_info(notes)").all().some((c) => c.name === "loved")) db.exec("alter table notes add column loved integer not null default 0");
if (!db.prepare("pragma table_info(pushes)").all().some((c) => c.name === "phone")) db.exec("alter table pushes add column phone text; alter table sessions add column phone text");
// A phone with the Android app keeps its own line open. "alerts" holds what it hasn't confirmed yet; ids are never used twice.
db.exec(`
  create table if not exists phones (key text primary key, slot integer not null references users(slot), bell integer not null default 1, battery integer not null default 0, seen integer not null default 0);
  create table if not exists alerts (id integer primary key autoincrement, phone text not null references phones(key) on delete cascade, data text not null, until integer not null);
`);
const get = (sql, ...a) => db.prepare(sql).get(...a);
const all = (sql, ...a) => db.prepare(sql).all(...a);
const run = (sql, ...a) => db.prepare(sql).run(...a);
const meta = (key, make) => {
  const row = get("select value from meta where key = ?", key);
  if (row) return row.value;
  const value = make();
  run("insert into meta values (?, ?)", key, value);
  return value;
};
const vapid = JSON.parse(meta("vapid", () => JSON.stringify(webpush.generateVAPIDKeys())));
webpush.setVapidDetails(DOMAIN ? `https://${DOMAIN}` : "https://example.com", vapid.publicKey, vapid.privateKey);
const inviteCode = meta("invite", () => crypto.randomBytes(5).toString("hex"));

/* ---------- helpers ---------- */
class Oops extends Error { constructor(status, message) { super(message); this.status = status; } }
const text = (v, max, what) => {
  const s = typeof v === "string" ? v.trim() : "";
  if (!s) throw new Oops(400, `Please fill in ${what}.`);
  if (s.length > max) throw new Oops(400, `Please keep ${what} under ${max} characters.`);
  return s;
};
const int = (v, min, max) => {
  if (!Number.isInteger(v) || v < min || v > max) throw new Oops(400, "That value isn't valid.");
  return v;
};
const zone = (v) => { try { new Intl.DateTimeFormat("en", { timeZone: v }); return String(v || "UTC"); } catch { return "UTC"; } };
const local = (tz, at = new Date()) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
    timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(at).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, mins: Number(p.hour) * 60 + Number(p.minute) };
};
const hashPass = (pw, salt = crypto.randomBytes(16)) => `${salt.toString("hex")}:${crypto.scryptSync(pw, salt, 64).toString("hex")}`;
const checkPass = (pw, stored) => {
  const [salt, hash] = stored.split(":");
  return crypto.timingSafeEqual(Buffer.from(hash, "hex"), crypto.scryptSync(pw, Buffer.from(salt, "hex"), 64));
};
const same = (a, b) => crypto.timingSafeEqual(crypto.createHash("sha256").update(a).digest(), crypto.createHash("sha256").update(b).digest());
const sha = (s) => crypto.createHash("sha256").update(s).digest("hex");

const cleanHabits = (list) => {
  if (!Array.isArray(list) || !list.length || list.length > 60) throw new Oops(400, "That habit list isn't valid.");
  const ids = new Set();
  return list.map((h) => {
    const id = text(h?.id, 40, "the habit id");
    if (!/^[\w-]+$/.test(id) || ids.has(id)) throw new Oops(400, "That habit list isn't valid.");
    ids.add(id);
    const out = { id, name: text(h.name, 60, "the habit name"), icon: String(h.icon || "star").slice(0, 20), target: int(h.target, 1, 12), on: !!h.on, group: String(h.group || "Your own").slice(0, 20), low: String(h.low || "").slice(0, 80) };
    if (h.unit) { out.unit = String(h.unit).slice(0, 12); out.per = int(h.per ?? 1, 1, 500); }
    return out;
  });
};
const cleanAvatar = (a) => Object.fromEntries(["skin", "hair", "color", "extra", "outfit"].map((k) => [k, int(a?.[k] ?? 0, 0, 9)]));
const clock = (v) => { if (v !== "" && !/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) throw new Oops(400, "Please choose a valid time."); return v; };
const cleanSettings = (s) => ({ morning: clock(s?.morning ?? ""), evening: clock(s?.evening ?? ""), water: !!s?.water, partner: !!s?.partner, buzz: s?.buzz !== false });
const DEFAULT_SETTINGS = { morning: "08:00", evening: "20:30", water: true, partner: true };

const user = (slot) => {
  const u = get("select * from users where slot = ?", slot);
  return u && { ...u, habits: JSON.parse(u.habits), avatar: JSON.parse(u.avatar), settings: JSON.parse(u.settings), timer: u.timer && JSON.parse(u.timer) };
};
const tally = (habits, p) => {
  const on = habits.filter((h) => h.on);
  return { total: on.length, done: on.filter((h) => (p[h.id] || 0) >= h.target).length };
};
const progressOf = (slot, day) => JSON.parse(get("select progress from logs where slot = ? and day = ?", slot, day)?.progress || "{}");

/* ---------- live updates and notifications ---------- */
const streams = new Set();
const changed = () => { for (const s of streams) s.res.write("data: changed\n\n"); };
const here = (slot) => [...streams].some((s) => s.slot === slot); // has the app open right now
const PUSH_HOSTS = /(^|\.)(fcm\.googleapis\.com|push\.apple\.com|notify\.windows\.com|push\.services\.mozilla\.com)$/;

// Each kind looks and buzzes differently on the phone (see sw.js) and opens its own section.
const KINDS = { note: ["message", "/#msgs"], partner: ["cheer", "/#today"], todo: ["todo", "/#todo"], buzz: ["buzz", "/#today"], date: ["todo", "/#us"] };
const BUZZ = ["Thinking of you", "Call me", "Come online", "Drink water", "I'm home", "Good night", "Right back at you"]; // the last one is the reply
const lines = new Map(); // phone key -> its open line
const waiting = new Map(); // alert id -> called when the phone confirms it
const taken = (n) => new Promise((done) => { waiting.set(n, done); setTimeout(done, 5000, false); }).finally(() => waiting.delete(n));
// Always urgent: a sleeping phone holds anything less until it is next picked up. A reminder is worth nothing hours later.
const LIFE = { message: 3 * 86400, buzz: 3600, reminder: 3600 };
async function push(slot, title, body, tag, id) {
  const [kind, url] = KINDS[tag.replace(/\d+$/, "")] || ["reminder", "/#today"], life = LIFE[kind] || 6 * 3600;
  const web = async (rows, tag) => (await Promise.all(rows.map(async (r) => {
    try { await webpush.sendNotification(JSON.parse(r.sub), JSON.stringify({ title, body, tag, kind, url, id }), { TTL: life, urgency: "high", timeout: 10000 }); return 1; }
    catch (e) {
      if (e.statusCode === 404 || e.statusCode === 410) run("delete from pushes where endpoint = ?", r.endpoint);
      else console.error("push failed:", e.statusCode || e.message);
      return 0;
    }
  }))).reduce((a, b) => a + b, 0);
  const sent = await Promise.all([
    web(all("select endpoint, sub from pushes where slot = ? and (phone is null or phone not in (select key from phones))", slot), tag),
    // The app's own line first. If the phone doesn't confirm, the browser's push service tries too; the number after ~ stops a second ring.
    ...all("select key from phones where slot = ?", slot).map(async ({ key }) => {
      const data = { kind, tag, title, body, url, id, at: Date.now() };
      const n = Number(run("insert into alerts (phone, data, until) values (?, ?, ?)", key, JSON.stringify(data), Date.now() + life * 1000).lastInsertRowid);
      const line = lines.get(key);
      if (line) { line.write(`data: ${JSON.stringify({ n, ...data })}\n\n`); if (await taken(n)) return 1; }
      return web(all("select endpoint, sub from pushes where slot = ? and phone = ?", slot, key), `${tag}~${n}`);
    }),
  ]);
  return sent.reduce((a, b) => a + b, 0);
}
// Seen on one screen: take it off the phones as well.
function clear(slot, kind) {
  for (const { key } of all("select key from phones where slot = ?", slot)) {
    run("delete from alerts where phone = ? and json_extract(data, '$.kind') = ?", key, kind);
    lines.get(key)?.write(`data: ${JSON.stringify({ clear: kind })}\n\n`);
  }
}
const hangUp = () => { for (const [key, line] of lines) if (!get("select 1 from phones where key = ?", key)) line.end(); }; // phones that were signed out
const once = (slot, day, kind) => run("insert or ignore into sent values (?, ?, ?)", slot, day, kind).changes > 0;

// A yearly date falls on the same day each year (29 February moves to 1 March when there isn't one).
const fallsOn = (d, day) => d.yearly ? day >= d.day && new Date(Date.UTC(+day.slice(0, 4), d.day.slice(5, 7) - 1, +d.day.slice(8))).toISOString().slice(0, 10) === day : d.day === day;

const WATER_TIMES = [[660, 1], [840, 2], [1020, 3]]; // 11:00, 14:00, 17:00 and bottles expected by then
function tick(now = new Date()) {
  run("delete from alerts where until < ?", now.getTime());
  for (const slot of [0, 1]) {
    const u = user(slot);
    if (!u) continue;
    const { day, mins } = local(u.tz, now);
    const due = (t) => { if (!t) return false; const [h, m] = t.split(":").map(Number), d = mins - (h * 60 + m); return d >= 0 && d < 30; };
    const p = progressOf(slot, day), t = tally(u.habits, p), mate = user(1 - slot)?.name;
    if (due(u.settings.morning) && once(slot, day, "morning")) {
      push(slot, `Good morning, ${u.name}`, mate ? `One small thing puts you and ${mate} a step further today.` : "One small thing is enough to make today count.", "daily");
    }
    if (due(u.settings.evening) && t.done < t.total && once(slot, day, "evening")) {
      const started = Object.values(p).some((n) => n > 0);
      push(slot, started ? "Today already counts" : "There's still time for one small thing", started ? `${t.done} of ${t.total} done. Finish another, or just rest.` : "One bottle of water is enough to take your step.", "daily");
    }
    const water = u.habits.find((h) => h.id === "water" && h.on);
    if (u.settings.water && water) for (const [at, want] of WATER_TIMES) {
      if (mins >= at && mins < at + 30 && (p.water || 0) < Math.min(want, water.target) && once(slot, day, `water${at}`)) {
        push(slot, "Water break", `You're on ${p.water || 0} of ${water.target}. Time for a refill?`, "water");
      }
    }
    if (mins >= 540 && mins < 570) {
      const next = new Date(Date.parse(day) + 86400000).toISOString().slice(0, 10);
      for (const d of all("select * from dates")) for (const [on, when] of [[day, "today"], [next, "tomorrow"]]) if (fallsOn(d, on) && once(slot, day, `date${d.id}`)) push(slot, `${d.title} is ${when}`, when === "today" ? "Make it a good one." : "One day to go.", `date${d.id}`);
    }
    if (u.timer && !u.timer.told && u.timer.ends <= now.getTime()) {
      run("update users set timer = ? where slot = ?", JSON.stringify({ ...u.timer, told: true }), slot);
      if (now.getTime() - u.timer.ends < 30 * 60000) push(slot, "Time's up, well done", `${u.timer.name}: open the app and it's ticked for you.`, "timer");
    }
  }
  for (const t of all("select * from todos where reminded = 0 and due is not null and due <= ?", now.toISOString())) {
    run("update todos set reminded = 1 where id = ?", t.id);
    if (now - new Date(t.due) > 12 * 3600000) continue;
    for (const slot of [0, 1]) if ((t.who === 2 || t.who === slot) && !t[`done${slot}`]) push(slot, "To do now", t.title, `todo${t.id}`);
  }
}

/* ---------- logins ---------- */
const tries = new Map();
function limit(key) {
  const now = Date.now(), t = tries.get(key);
  if (!t || now > t.until) { tries.set(key, { n: 1, until: now + 15 * 60000 }); return; }
  if (++t.n > 10) throw new Oops(429, "Too many tries. Please wait 15 minutes.");
}
setInterval(() => { const now = Date.now(); for (const [k, t] of tries) if (now > t.until) tries.delete(k); }, 60000).unref();
const ipOf = (req) => (BEHIND_PROXY && req.headers["x-forwarded-for"]?.split(",").at(-1).trim()) || req.socket.remoteAddress;
const cookie = (token, age) => `sbs=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${BEHIND_PROXY ? "; Secure" : ""}`;
const tokenOf = (req) => /(?:^|;\s*)sbs=([a-f0-9]{64})/.exec(req.headers.cookie || "")?.[1];
const YEAR = 365 * 86400;
function signIn(res, slot) {
  const token = crypto.randomBytes(32).toString("hex");
  run("delete from sessions where seen < ?", Date.now() - YEAR * 1000);
  run("insert into sessions (hash, slot, seen) values (?, ?, ?)", sha(token), slot, Date.now());
  res.setHeader("Set-Cookie", cookie(token, YEAR));
}

/* ---------- API ---------- */
const open = {
  "GET /api/hello": () => ({ people: get("select count(*) n from users").n, needsSetup: !!SETUP_CODE }),
  "POST /api/register": (b, req, res) => {
    limit(`reg ${ipOf(req)}`);
    const people = get("select count(*) n from users").n;
    if (people >= 2) throw new Oops(403, "This app already has its two people. Sign in instead.");
    if (people === 1 && !same(String(b.code || "").trim().toLowerCase(), inviteCode)) throw new Oops(403, "That invite code doesn't match. Check it with your partner.");
    if (people === 0 && SETUP_CODE && !same(String(b.code || "").trim(), SETUP_CODE)) throw new Oops(403, "That setup code doesn't match the one on your server.");
    const name = text(b.name, 30, "your name"), username = text(b.username, 40, "a username").toLowerCase();
    if (typeof b.password !== "string" || b.password.length < 8 || b.password.length > 200) throw new Oops(400, "Please choose a password with at least 8 characters.");
    if (get("select 1 from users where username = ?", username)) throw new Oops(409, "That username is taken. Pick another.");
    run("insert into users (slot, username, pass, name, habits, avatar, settings, tz) values (?, ?, ?, ?, ?, ?, ?, ?)",
      people, username, hashPass(b.password), name, JSON.stringify(cleanHabits(b.habits)), JSON.stringify(cleanAvatar(b.avatar)), JSON.stringify(DEFAULT_SETTINGS), zone(b.tz));
    signIn(res, people);
    if (people === 1) push(0, `${name} just joined you`, "You're on the path together now.", "partner");
    changed();
  },
  "POST /api/login": (b, req, res) => {
    const username = String(b.username || "").trim().toLowerCase().slice(0, 40);
    limit(`ip ${ipOf(req)}`); limit(`user ${username}`);
    const u = get("select slot, pass from users where username = ?", username);
    const ok = checkPass(String(b.password || "").slice(0, 200), u?.pass || `${"0".repeat(32)}:${"0".repeat(128)}`);
    if (!u || !ok) throw new Oops(401, "That username and password don't match.");
    tries.delete(`ip ${ipOf(req)}`); tries.delete(`user ${username}`);
    signIn(res, u.slot);
  },
};

// The Android app behind this sign-in, if there is one.
const phoneOf = (token) => { const p = get("select key, bell, battery from phones where key = (select phone from sessions where hash = ?)", sha(token)); return p ? { live: lines.has(p.key), bell: !!p.bell, battery: !!p.battery } : null; };

// Everything here acts on `me`, the signed-in person. There is no way to name the other one.
const mine = {
  "GET /api/state": (_, me, token) => ({
    me, username: get("select username from users where slot = ?", me).username, code: inviteCode, pushKey: vapid.publicKey,
    members: [0, 1].map((s) => { const u = user(s); return u ? { name: u.name, habits: u.habits, avatar: u.avatar } : null; }),
    settings: user(me).settings, timer: user(me).timer || null, devices: get("select count(*) n from pushes where slot = ?", me).n, mateReachable: !!get("select 1 from pushes where slot = ? union select 1 from phones where slot = ?", 1 - me, 1 - me), phone: phoneOf(token),
    logs: [0, 1].map((s) => Object.fromEntries(all("select * from logs where slot = ?", s).map((r) => [r.day, { p: JSON.parse(r.progress), done: r.done, total: r.total }]))),
    notes: all("select * from notes order by id desc limit 100").map((n) => ({ id: n.id, from: n.slot, body: n.body, at: n.at, seen: !!n.seen, loved: !!n.loved })),
    todos: all("select * from todos order by due is null, due, id").map((t) => ({ id: t.id, title: t.title, who: t.who, due: t.due, done: [!!t.done0, !!t.done1], author: t.author })),
    opened: all("select step from opened").map((o) => o.step),
    mateHere: here(1 - me), buzzKinds: BUZZ, buzzes: all("select * from buzzes order by id desc limit 20").map((b) => ({ id: b.id, from: b.slot, body: b.body, at: b.at, got: !!b.got, seen: !!b.seen })),
    moods: [0, 1].map((s) => Object.fromEntries(all("select day, mood from moods where slot = ? order by day desc limit 60", s).map((r) => [r.day, r.mood]))),
    dates: all("select * from dates order by day").map((d) => ({ id: d.id, title: d.title, day: d.day, yearly: !!d.yearly })),
    apk: fs.existsSync(path.join(DATA, "android", "jaetha.apk")),
  }),
  "POST /api/log": (b, me) => {
    const u = user(me), today = local(u.tz).day;
    if (!/^\d{4}-\d\d-\d\d$/.test(b.day) || Number.isNaN(Date.parse(b.day)) || b.day > today) throw new Oops(400, "You can only fill in today or a past day.");
    const p = {};
    for (const h of u.habits) if (b.p?.[h.id]) p[h.id] = int(b.p[h.id], 0, 12);
    const t = tally(u.habits, p), old = get("select done, total from logs where slot = ? and day = ?", me, b.day);
    run("insert into logs values (?, ?, ?, ?, ?) on conflict (slot, day) do update set progress = excluded.progress, done = excluded.done, total = excluded.total",
      me, b.day, JSON.stringify(p), t.done, t.total);
    const mate = user(1 - me);
    if (b.day === today && mate?.settings.partner) {
      if (t.total && t.done >= t.total && !(old && old.done >= old.total)) {
        if (once(1 - me, today, "mate-full")) push(1 - me, `${u.name} finished a full day`, "Send some love, or catch up with one small thing.", "partner");
      } else if (Object.keys(p).length && once(1 - me, today, "mate-first")) push(1 - me, `${u.name} took a step today`, "The sky is getting lighter. Join in?", "partner");
    }
  },
  "POST /api/password": (b, me, token) => {
    limit(`password ${me}`);
    if (!checkPass(String(b.old || "").slice(0, 200), get("select pass from users where slot = ?", me).pass)) throw new Oops(403, "That isn't your current password.");
    if (typeof b.next !== "string" || b.next.length < 8 || b.next.length > 200) throw new Oops(400, "Please choose a password with at least 8 characters.");
    run("update users set pass = ? where slot = ?", hashPass(b.next), me);
    run("delete from sessions where slot = ? and hash != ?", me, sha(token)); // other devices have to sign in again
    run("delete from pushes where slot = ?", me); // and get no more alerts; this one reconnects by itself
    run("delete from phones where slot = ? and key is not (select phone from sessions where hash = ?)", me, sha(token)); hangUp();
    tries.delete(`password ${me}`);
  },
  "POST /api/me": (b, me) => {
    const u = user(me);
    const next = {
      name: b.name === undefined ? u.name : text(b.name, 30, "your name"),
      habits: b.habits === undefined ? u.habits : cleanHabits(b.habits),
      avatar: b.avatar === undefined ? u.avatar : cleanAvatar(b.avatar),
      settings: b.settings === undefined ? u.settings : cleanSettings(b.settings),
      tz: b.tz === undefined ? u.tz : zone(b.tz),
    };
    run("update users set name = ?, habits = ?, avatar = ?, settings = ?, tz = ? where slot = ?", next.name, JSON.stringify(next.habits), JSON.stringify(next.avatar), JSON.stringify(next.settings), next.tz, me);
    if (b.habits !== undefined) {
      const day = local(next.tz).day, t = tally(next.habits, progressOf(me, day));
      run("update logs set done = ?, total = ? where slot = ? and day = ?", t.done, t.total, me, day);
    }
  },
  "POST /api/open": (b) => { run("insert or ignore into opened values (?)", int(b.step, 1, 5000)); },
  "POST /api/note": (b, me) => {
    const body = text(b.body, 500, "your message");
    const id = run("insert into notes (slot, body, at) values (?, ?, ?)", me, body, new Date().toISOString()).lastInsertRowid;
    const tell = () => { if (!get("select seen from notes where id = ?", id).seen) push(1 - me, user(me).name, body, "note"); };
    if (here(1 - me)) setTimeout(tell, 1500).unref(); else tell(); // an open chat marks it as read first, so nothing rings
  },
  // Marks messages sent to me as read, up to the newest one on my screen.
  // A heart on a message the partner wrote. Tapping again takes it back.
  "POST /api/note/love": (b, me) => {
    const n = get("select body, loved from notes where id = ? and slot = ?", int(b.id, 1, 1e9), 1 - me);
    if (!n) throw new Oops(404, "That message isn't there any more.");
    run("update notes set loved = ? where id = ?", n.loved ? 0 : 1, b.id);
    if (!n.loved && !here(1 - me) && once(1 - me, local(user(1 - me).tz).day, `love${b.id}`)) push(1 - me, `${user(me).name} loved your message`, n.body, "partner");
  },
  "POST /api/note/seen": (b, me) => { run("update notes set seen = 1 where slot = ? and id <= ? and seen = 0", 1 - me, int(b.id, 1, 1e9)); clear(me, "message"); },
  // Makes the partner's phone ring. "got" is set by their phone, "seen" by them.
  "POST /api/buzz": async (b, me) => {
    const body = BUZZ[int(b.kind, 0, BUZZ.length - 1)], mate = user(1 - me), now = Date.now();
    if (!mate) throw new Oops(400, "Your partner hasn't joined yet.");
    if (mate.settings.buzz === false) throw new Oops(403, `${mate.name} has switched buzzes off for now.`);
    const recent = all("select at from buzzes where slot = ? and at > ? order by id desc", me, new Date(now - 600000).toISOString());
    if (recent[0] && now - Date.parse(recent[0].at) < 4000) throw new Oops(429, "Give it a few seconds before the next buzz.");
    if (recent.length >= 15) throw new Oops(429, `That's a lot of buzzing. Give ${mate.name} ten minutes.`);
    const id = Number(run("insert into buzzes (slot, body, at) values (?, ?, ?)", me, body, new Date(now).toISOString()).lastInsertRowid);
    changed(); // an open app rings at once, without waiting for the push service
    return { id, sent: await push(1 - me, `${user(me).name} is buzzing you`, body, `buzz${id}`, id) };
  },
  "POST /api/buzz/got": (b, me) => { run("update buzzes set got = 1 where id = ? and slot = ?", int(b.id, 1, 1e9), 1 - me); },
  "POST /api/buzz/seen": (b, me) => { run("update buzzes set got = 1, seen = 1 where id <= ? and slot = ? and seen = 0", int(b.id, 1, 1e9), 1 - me); clear(me, "buzz"); },
  "POST /api/mood": (b, me) => {
    const u = user(me), day = local(u.tz).day, mood = int(b.mood, 0, 4);
    run("insert into moods values (?, ?, ?) on conflict (slot, day) do update set mood = excluded.mood", me, day, mood);
    if (mood < 2 && once(1 - me, day, "mate-low")) push(1 - me, `${u.name} is having a hard day`, "A buzz or a kind word would help.", "partner");
  },
  "POST /api/date": (b, me) => {
    const title = text(b.title, 60, "what the day is");
    if (!/^\d{4}-\d\d-\d\d$/.test(b.day) || Number.isNaN(Date.parse(b.day)) || new Date(b.day).toISOString().slice(0, 10) !== b.day) throw new Oops(400, "Please choose a valid date.");
    if (get("select count(*) n from dates").n >= 100) throw new Oops(400, "That's plenty of dates. Remove one first.");
    run("insert into dates (title, day, yearly, author) values (?, ?, ?, ?)", title, b.day, b.yearly ? 1 : 0, me);
  },
  "POST /api/date/remove": (b) => { run("delete from dates where id = ?", int(b.id, 1, 1e9)); },
  "POST /api/todo": (b, me) => {
    const title = text(b.title, 120, "what needs doing"), who = int(b.who, 0, 2);
    if (get("select count(*) n from todos").n >= 300) throw new Oops(400, "The list is full. Remove some finished ones first.");
    let due = null;
    if (b.due) { const d = new Date(b.due); if (Number.isNaN(+d)) throw new Oops(400, "Please choose a valid time."); due = d.toISOString(); }
    run("insert into todos (title, who, due, author, at) values (?, ?, ?, ?, ?)", title, who, due, me, new Date().toISOString());
    if (who !== me) push(1 - me, `${user(me).name} added a to-do`, title, "todo");
  },
  "POST /api/todo/tick": (b, me) => {
    const t = get("select * from todos where id = ?", int(b.id, 1, 1e9));
    if (!t) throw new Oops(404, "That to-do is gone.");
    if (t.who !== 2 && t.who !== me) throw new Oops(403, "Only the person it's for can tick this.");
    run(`update todos set done${me} = ? where id = ?`, b.done ? 1 : 0, t.id);
  },
  "POST /api/todo/remove": (b, me) => {
    const t = get("select * from todos where id = ?", int(b.id, 1, 1e9));
    if (!t) return;
    if (t.author !== me && t.who !== me) throw new Oops(403, "Only the person who added this, or the person it's for, can remove it.");
    run("delete from todos where id = ?", t.id);
  },
  "POST /api/timer": (b, me) => {
    if (b.clear) { run("update users set timer = null where slot = ?", me); return; }
    const u = user(me), h = u.habits.find((x) => x.id === b.habit && x.on);
    if (!h || h.unit !== "min") throw new Oops(400, "That habit doesn't use a timer.");
    run("update users set timer = ? where slot = ?", JSON.stringify({ habit: h.id, name: h.name, day: local(u.tz).day, count: int(b.count, 1, h.target), ends: Date.now() + h.per * 60000 }), me);
  },
  "POST /api/push": (b, me, token) => {
    let host = "";
    try { const u = new URL(b.sub.endpoint); if (u.protocol === "https:") host = u.hostname; } catch { /* refused below */ }
    if (!PUSH_HOSTS.test(host) || !b.sub.keys?.p256dh || !b.sub.keys?.auth) throw new Oops(400, "This browser's notification service isn't supported.");
    run("insert into pushes (endpoint, slot, sub, phone) values (?, ?, ?, (select phone from sessions where hash = ?)) on conflict (endpoint) do update set slot = excluded.slot, sub = excluded.sub, phone = excluded.phone", b.sub.endpoint, me, JSON.stringify(b.sub), sha(token));
  },
  "POST /api/push/off": (b, me) => { run("delete from pushes where endpoint = ? and slot = ?", String(b.endpoint), me); },
  // Later, so there's time to leave the app and lock the phone.
  "POST /api/push/test": async (b, me) => {
    const go = () => push(me, "It works", "Jaetha can reach you when the app is closed.", "test");
    if (b.after) { setTimeout(go, int(b.after, 1, 60) * 1000).unref(); return { sent: 1 }; }
    return { sent: await go() };
  },
  // The Android app hands its page a secret key; from then on that phone is this person's.
  "POST /api/phone": (b, me, token) => {
    if (!/^[a-f0-9]{64}$/.test(b.key)) throw new Oops(400, "That phone isn't valid.");
    const key = sha(b.key), old = get("select phone from sessions where hash = ?", sha(token)).phone;
    run("delete from phones where (key = ? and key != ?) or (key = ? and slot != ?)", old, key, key, me);
    run("insert or ignore into phones (key, slot, seen) values (?, ?, ?)", key, me, Date.now());
    run("update sessions set phone = ? where hash = ?", key, sha(token));
    run("delete from phones where slot = ? and key not in (select key from phones where slot = ? order by seen desc limit 5)", me, me); hangUp();
  },
  "POST /api/phone/off": (_, me, token) => { run("delete from phones where key = (select phone from sessions where hash = ?)", sha(token)); hangUp(); },
};

// What the Android app itself may do with its key: listen, confirm, and answer from a notification.
const phone = {
  "POST /api/phone/got": (b, me, key) => {
    const a = get("select data from alerts where id = ? and phone = ?", int(b.n, 1, 1e12), key);
    waiting.get(b.n)?.(true);
    if (!a) return;
    run("delete from alerts where id = ?", b.n);
    const d = JSON.parse(a.data); if (d.kind === "buzz") mine["POST /api/buzz/got"]({ id: d.id }, me);
  },
  "POST /api/phone/state": (b, _, key) => { run("update phones set bell = ?, battery = ? where key = ?", b.bell ? 1 : 0, b.battery ? 1 : 0, key); },
  "POST /api/note": mine["POST /api/note"], "POST /api/buzz": mine["POST /api/buzz"], "POST /api/buzz/seen": mine["POST /api/buzz/seen"],
};

/* ---------- web server ---------- */
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".webmanifest": "application/manifest+json", ".json": "application/json", ".mp3": "audio/mpeg", ".webp": "image/webp", ".apk": "application/vnd.android.package-archive" };
const PUBLIC = path.join(__dirname, "public");
const files = new Map(fs.readdirSync(PUBLIC).filter((f) => TYPES[path.extname(f)]).map((f) => [`/${f}`, path.join(PUBLIC, f)]));
files.set("/", path.join(PUBLIC, "index.html"));
// The Android app lives in the data folder, because it is built for one address.
files.set("/jaetha.apk", path.join(DATA, "android", "jaetha.apk"));
files.set("/.well-known/assetlinks.json", path.join(DATA, "android", "assetlinks.json"));

const cache = new Map(); // compressed copies, refreshed when a file changes
function page(file) {
  const stamp = fs.statSync(file).mtimeMs, hit = cache.get(file);
  if (hit?.stamp === stamp) return hit;
  const raw = fs.readFileSync(file), made = { stamp, raw, tag: `"${sha(raw).slice(0, 20)}"`, gz: /\.(png|apk|mp3|webp)$/.test(file) ? null : zlib.gzipSync(raw) };
  cache.set(file, made);
  return made;
}

const readBody = (req) => new Promise((ok, no) => {
  const parts = []; let size = 0;
  req.on("data", (c) => { size += c.length; if (size > 100000) { no(new Oops(413, "That's too much data.")); req.destroy(); } else parts.push(c); });
  req.on("end", () => { try { const b = JSON.parse(Buffer.concat(parts).toString() || "{}"); ok(b && typeof b === "object" ? b : {}); } catch { no(new Oops(400, "That request wasn't valid.")); } });
  req.on("error", no);
});

const server = http.createServer(async (req, res) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("Content-Security-Policy", "default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
  const json = (status, body) => { res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" }); res.end(JSON.stringify(body ?? { ok: true })); };
  try {
    const url = req.url.split("?")[0], route = `${req.method} ${url}`;
    if (!url.startsWith("/api/")) {
      const file = files.get(url);
      if (!file || req.method !== "GET" || !fs.existsSync(file)) { res.writeHead(404); return res.end("Not found"); }
      const data = page(file), zip = data.gz && /\bgzip\b/.test(req.headers["accept-encoding"] || "");
      const head = { "Content-Type": TYPES[path.extname(file)], "Cache-Control": "no-cache", ETag: data.tag, Vary: "Accept-Encoding" };
      if (req.headers["if-none-match"] === data.tag) { res.writeHead(304, head); return res.end(); }
      if (zip) head["Content-Encoding"] = "gzip";
      res.writeHead(200, head);
      return res.end(zip ? data.gz : data.raw);
    }
    if (req.method === "POST") {
      const origin = req.headers.origin;
      // Some proxies replace Host with an internal one, so the public DOMAIN counts too.
      if (origin && ![req.headers.host, DOMAIN].includes(URL.canParse(origin) ? new URL(origin).host : "")) throw new Oops(403, "That request came from another site.");
      if (!/^application\/json/.test(req.headers["content-type"] || "")) throw new Oops(415, "That request wasn't valid.");
    }
    if (Object.hasOwn(open, route)) return json(200, open[route](req.method === "POST" ? await readBody(req) : {}, req, res));

    if (req.headers["x-phone"]) {
      const key = sha(String(req.headers["x-phone"])), p = get("select slot from phones where key = ?", key);
      if (!p) throw new Oops(401, "This phone isn't signed in.");
      if (route === "GET /api/phone/listen") {
        res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-store", "X-Accel-Buffering": "no" });
        res.write(": hello\n\n");
        lines.get(key)?.end(); lines.set(key, res); run("update phones set seen = ? where key = ?", Date.now(), key); changed();
        for (const a of all("select id, data from alerts where phone = ? and until > ? order by id", key, Date.now())) res.write(`data: ${JSON.stringify({ n: a.id, ...JSON.parse(a.data) })}\n\n`);
        req.on("close", () => { if (lines.get(key) === res) { lines.delete(key); changed(); } });
        return;
      }
      if (!Object.hasOwn(phone, route)) throw new Oops(404, "Not found.");
      json(200, await phone[route](await readBody(req), p.slot, key));
      return changed();
    }
    const token = tokenOf(req), session = token && get("select slot, seen from sessions where hash = ?", sha(token));
    if (!session) throw new Oops(401, "Please sign in.");
    if (Date.now() - session.seen > 86400000) { run("update sessions set seen = ? where hash = ?", Date.now(), sha(token)); res.setHeader("Set-Cookie", cookie(token, YEAR)); }
    const me = session.slot;
    if (route === "POST /api/logout") {
      mine["POST /api/phone/off"]({}, me, token);
      run("delete from sessions where hash = ?", sha(token));
      res.setHeader("Set-Cookie", cookie("", 0));
      return json(200);
    }
    if (route === "GET /api/events") {
      res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-store", "X-Accel-Buffering": "no" });
      res.write(": hello\n\n");
      const s = { res, slot: me }, fresh = !here(me); streams.add(s);
      if (fresh) changed();
      req.on("close", () => { streams.delete(s); setTimeout(() => { if (!here(me)) changed(); }, 3000).unref(); }); // a short drop isn't leaving
      return;
    }
    if (route === "POST /api/typing") { // passed straight on, never stored
      for (const s of streams) if (s.slot !== me) s.res.write("data: typing\n\n");
      return json(200);
    }
    if (!Object.hasOwn(mine, route)) throw new Oops(404, "Not found.");
    const out = await mine[route](req.method === "POST" ? await readBody(req) : {}, me, token);
    json(200, out);
    if (req.method === "POST") changed();
  } catch (e) {
    if (!(e instanceof Oops)) console.error(e);
    if (!res.headersSent) json(e.status || 500, { error: e instanceof Oops ? e.message : "Something went wrong on the server. Please try again." });
  }
});

if (process.argv[2] === "reset-password") {
  const pw = crypto.randomBytes(6).toString("hex");
  const n = run("update users set pass = ? where username = ?", hashPass(pw), String(process.argv[3] || "").toLowerCase()).changes;
  if (n) for (const t of ["sessions", "pushes", "phones"]) run(`delete from ${t} where slot = (select slot from users where username = ?)`, process.argv[3].toLowerCase());
  console.log(n ? `New password for ${process.argv[3]}: ${pw}` : "No one has that username.");
} else if (require.main === module) {
  server.listen(PORT, HOST, () => console.log(`Jaetha is running at http://${HOST}:${PORT}`));
  setInterval(() => { try { tick(); } catch (e) { console.error(e); } }, 15000);
  setInterval(() => { for (const s of streams) s.res.write(": still here\n\n"); }, 25000);
  setInterval(() => { for (const line of lines.values()) line.write(": still here\n\n"); }, 50000); // less often, to spare the battery
}
module.exports = { server, tick, db, webpush };
