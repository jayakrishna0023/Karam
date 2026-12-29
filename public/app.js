const store = new Store();
history.scrollRestoration = "manual"; // like an app: always open at the top
let view = 0;      // whose day is on screen
let cheer = null;
const mate = () => 1 - S.me;
const dialog = $("dialog");

/* ---------- tabs ---------- */
const TABS = [["today", "Today", "sun"], ["todo", "To do", "list"], ["msgs", "Messages", "chat"], ["us", "Together", "heart"], ["more", "Settings", "gear"]];
// The Android app opens the site with its own name as the referrer, and passes its key after the #.
// Another app could fake that name, but not the full-screen window: the browser gives it only to the app this site vouches for.
const fromApp = /^android-app:\/\/app\.jaetha\/?$/.test(document.referrer);
function readHash() {
  const [t, extra] = location.hash.slice(1).split("&"), phone = /^phone=([a-f0-9]{64})$/.exec(extra)?.[1], to = TABS.some(([x]) => x === t) ? t : "today";
  if (extra !== undefined) history.replaceState(null, "", `#${to}`);
  if (phone && fromApp && matchMedia("(display-mode: standalone)").matches) localStorage.setItem("phone", phone);
  return to;
}
let tab = readHash();
function renderTabs() {
  const waiting = S.todos.filter((t) => t.who === 2 ? !t.done[S.me] : t.who === S.me && !t.done[S.me]).length, total = stepsIn(0) + stepsIn(1);
  const gift = SURPRISES.some((s) => s.at <= total && !S.opened.includes(s.at));
  $("app").dataset.tab = tab;
  $("tabs").innerHTML = TABS.map(([t, label, i]) => {
    const n = t === "todo" ? waiting : t === "msgs" ? unread().length : 0, dot = t === "us" && gift;
    return `<button data-key="tab-${t}" data-tab="${t}" ${t === tab ? 'aria-current="page"' : ""}>${icon(i)}<span>${label}</span>${n ? `<b class="badge">${n}<span class="sr"> ${t === "msgs" ? "unread" : "waiting"}</span></b>` : dot ? '<b class="badge gift"><span class="sr">An envelope is ready</span></b>' : ""}</button>`;
  }).join("");
}
function showTab(t, keep = false) {
  tab = t; if (!keep) history.pushState(null, "", `#${t}`);
  untuck(); hideToast(); shown = 0; render(); scrollTo(0, 0);
  if (!calm.matches) document.querySelector(`.tab[data-for="${t}"]`).animate([{ opacity: 0, transform: "translateY(12px)" }, { opacity: 1, transform: "none" }], { duration: 240, easing: "cubic-bezier(.2, .8, .3, 1)" });
}
addEventListener("popstate", () => { const t = readHash(); if (S) showTab(t, true); });

/* ---------- sections ---------- */
function renderPeople() {
  $("people").innerHTML = [0, 1].map((s) => {
    const p = Math.round(share(s, today) * 100), here = !!S.members[s];
    return `<button class="person slot-${s}" data-key="who${s}" ${here ? `data-who="${s}" aria-pressed="${view === s}"` : 'data-tab="more"'}>
      <span class="face"><svg class="ring" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46" pathLength="100"/><circle class="on" cx="50" cy="50" r="46" pathLength="100" stroke-dasharray="${p} 100" ${p ? "" : 'opacity="0"'}/></svg>${figure(s, mood(s, today), "head")}${s !== S.me && S.mateHere ? '<i class="live"></i>' : ""}</span>
      <span class="who"><b>${s === S.me ? "You" : esc(here ? nameOf(s) : "Partner")}</b><small>${here ? s !== S.me && S.mateHere ? `Here now, ${p}%` : `${p}% today` : "Tap to invite"}</small></span></button>`;
  }).join("");
}
/* ---------- buzz ---------- */
let buzzKind = 0, buzzing = false;
const clockOf = (iso) => new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
function renderBuzz() {
  const here = !!S.members[mate()], you = esc(nameOf(mate())), last = S.buzzes.find((b) => b.from === S.me), fresh = last && key(new Date(last.at)) === today;
  const state = !here ? "" : fresh ? `${esc(last.body)}, ${clockOf(last.at)}. ${last.seen ? `${you} saw it.` : last.got ? `It reached ${you}'s phone.` : S.mateReachable ? `Waiting for ${you}'s phone.` : `${you} will see it in the app.`}`
    : S.mateReachable ? `Makes ${you}'s phone ring and vibrate.` : `${you} needs to turn on notifications for this to ring when the app is closed.`;
  $("buzz").innerHTML = !here ? "" : `<div class="panel buzz slot-${mate()}"><button class="buzzer ${buzzing ? "going" : ""}" data-key="buzz" data-buzz="" ${buzzing ? 'aria-disabled="true"' : ""}>${icon("buzz")}<span><b>Buzz ${you}</b><small>${esc(S.buzzKinds[buzzKind] || "")}</small></span></button>
    <div class="quick" role="group" aria-label="What the buzz says">${S.buzzKinds.slice(0, -1).map((k, i) => `<button class="btn chip" data-key="bk${i}" data-kind="${i}" aria-pressed="${i === buzzKind}">${esc(k)}</button>`).join("")}</div><p class="muted" role="status">${state}</p></div>`;
}
async function buzz(kind) {
  if (buzzing) return;
  buzzing = true; renderBuzz(); navigator.vibrate?.([40, 40, 40]); live?.play("heart");
  setTimeout(() => { buzzing = false; if (S) renderBuzz(); }, 4200);
  await store.call("buzz", { kind }); showError(null); await refresh();
}
const ring = $("ring");
let ringId = 0, ringLoop = 0;
function hush() { clearInterval(ringLoop); ringLoop = 0; navigator.vibrate?.(0); quiet(); }
// A buzz that arrives while the app is open, or was missed while it was closed.
function checkBuzz() {
  const b = S.buzzes.find((x) => x.from !== S.me && !x.seen);
  if (!b || document.hidden || b.id <= ringId) return;
  const age = Date.now() - Date.parse(b.at); ringId = b.id;
  if (age > 12 * 3600000) return void store.call("buzz/seen", { id: b.id }).catch(() => {});
  const you = esc(nameOf(b.from));
  ring.className = `slot-${b.from}`;
  ring.innerHTML = `<div class="faces">${figure(b.from, 2, "full", "wave")}</div><h2 id="ringTitle">${you} ${age < 120000 ? "is buzzing you" : `buzzed you at ${clockOf(b.at)}`}</h2><p>${esc(b.body)}</p><div class="row"><button class="btn" data-ring="back" autofocus>Buzz back</button><button class="btn quiet" data-ring="ok">Got it</button></div>`;
  if (!ring.open) ring.showModal();
  hush(); if (age > 120000) return;
  if (rings()) return; // this phone's notification is already ringing
  let n = 0; const go = () => { if (n++ > 1) return hush(); play("buzz"); if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.([500, 250, 500, 250, 300, 200, 500, 250, 500, 250, 300, 200, 500, 250, 500, 250, 300, 200, 500, 250, 900]); }; ringLoop = setInterval(go, 8600); go();
}
ring.addEventListener("close", () => { hush(); store.call("buzz/seen", { id: ringId }).catch(() => {}); clearTray(`buzz${ringId}`); });

/* ---------- moods ---------- */
function renderMood() {
  const mine = view === S.me, m = S.moods[view]?.[today], you = esc(nameOf(mate()));
  $("mood").innerHTML = day !== today || !S.members[view] ? "" : mine
    ? `<h2>How do you feel today?</h2><div class="moods slot-${S.me}" role="group" aria-label="Your mood">${MOODS.map((t, i) => `<button data-key="mood${i}" data-mood="${i}" aria-pressed="${m === i}">${moodFace(i)}<span>${t}</span></button>`).join("")}</div>${S.members[mate()] ? `<p class="muted">${you} can see this.${S.moods[mate()]?.[today] === undefined ? "" : ` ${you} feels ${MOODS[S.moods[mate()][today]].toLowerCase()} today.`}</p>` : ""}`
    : m === undefined ? "" : `<div class="panel feels slot-${view}">${moodFace(m)}<p><b>${you} feels ${MOODS[m].toLowerCase()} today</b></p></div>`;
}

/* ---------- the 3D character ---------- */
let live = null, tucked = 0, stageSeen = true;
const MOVES = { book: "read", bulb: "read", pen: "read", list: "read", drop: "drink", walk: "walk", home: "walk", moon: "sleep", phone: "sleep", calm: "calm", star: "stretch", heart: "heart", chat: "talk", call: "talk", apple: "clap", leaf: "stretch", coin: "think" };
const moveFor = (h) => MOVES[h?.icon] || "cheer";
async function loadCharacter() {
  try {
    const mod = await import("/character.js");
    live = new mod.Stage($("body3d")); C3 = mod;
    new IntersectionObserver(([e]) => { stageSeen = e.isIntersecting; if (stageSeen) untuck(); }, { threshold: .35 }).observe($("stage"));
    if (S) { render(); if (ring.open) ring.querySelector(".faces").innerHTML = figure(mate(), 2, "full", "wave"); }
  } catch (e) { console.warn("3D character unavailable, using drawings:", e.message); C3 = live = null; $("app").classList.add("no3d"); }
}
function untuck() { clearTimeout(tucked); $("stageBox").classList.remove("tucked"); }
// Act out a habit. If the stage has scrolled away, the character pops up in the corner to do it.
function perform(move) {
  if (!live) return;
  live.play(move);
  if (stageSeen || dialog.open || tab !== "today") return;
  $("stageBox").classList.add("tucked");
  clearTimeout(tucked); tucked = setTimeout(untuck, 3800);
}
function renderStage() {
  if (!live) return;
  const m = mood(view, today), n = stepsIn(view), next = [...C3.GEAR, ...C3.GROWS].sort((x, y) => x.at - y.at).find((g) => n < g.at), mine = view === S.me;
  const busy = mine && S.timer ? habitsOf(S.me).find((h) => h.id === S.timer.habit) : null;
  $("stage").className = `stage mood-${m}`;
  live.off = tab !== "today"; // rest while another section is open
  live.set(avatarOf(view), view, m, n); live.hold(busy ? moveFor(busy) : null);
  $("body3d").setAttribute("aria-label", `${nameOf(view)}'s character looks ${["sleepy", "happy", "overjoyed"][m]}`);
  $("gear").textContent = next ? `${next.at - n} more ${next.at - n === 1 ? "step" : "steps"} and ${C3.GROWS.includes(next) ? `${next.name} appears here` : `${mine ? "you earn" : `${nameOf(view)} earns`} ${next.name}`}.` : `${mine ? "You've" : `${nameOf(view)} has`} earned every gift on the island.`;
}
function habitRow(h) {
  const mine = view === S.me, n = count(view, day, h.id), full = n >= h.target;
  const timer = mine && day === today && S.timer?.habit === h.id ? S.timer : null;
  const taps = Array.from({ length: h.target }, (_, i) => {
    const on = i < n, bottle = h.icon === "drop";
    const step = h.unit ? `${(i + 1) * (h.per || 1)} ${h.unit}` : i + 1;
    const face = bottle ? BOTTLE.replaceAll("CLIP", `clip-${h.id}-${i}`) : h.per > 1 ? esc(step) : icon("tick", "tick");
    const cls = `tap ${bottle ? "bottle" : ""} ${on ? "on" : ""}`;
    return mine ? `<button class="${cls}" data-key="${esc(h.id)}-${i}" data-habit="${esc(h.id)}" data-i="${i}" aria-pressed="${on}" aria-label="${esc(h.target === 1 ? h.name : `${h.name}: ${step}`)}">${face}</button>` : `<span class="${cls}" aria-hidden="true">${face}</span>`;
  }).join("");
  const clock = !mine || h.unit !== "min" || day !== today || full ? "" : timer
    ? `<div class="timer"><span>Timer: <b data-ends="${timer.ends}">${left(timer.ends)}</b></span><button class="btn quiet" data-key="stop" data-act="stop">Stop</button></div>`
    : `<div class="timer"><button class="btn quiet" data-key="t-${esc(h.id)}" data-timer="${esc(h.id)}">Start ${h.per} min timer</button></div>`;
  return `<li class="habit ${full ? "done" : ""} ${h.target > 1 || h.per > 1 ? "" : "single"}"><span class="ico">${icon(h.icon)}</span>
    <div><h3>${esc(h.name)}</h3><p>${n || !mine ? amount(h, n) : esc(h.low || "Any progress counts.")}</p></div>
    <div class="taps ${h.target > 1 ? "wide" : ""}">${taps}</div>${clock}</li>`;
}
// One segment per habit, filling as that habit does.
function dayBar() {
  const hs = habitsOf(view), done = hs.filter((h) => count(view, day, h.id) >= h.target).length;
  return `<div class="daybar" role="img" aria-label="${done} of ${hs.length} habits finished">${hs.map((h) => `<i><b style="transform:scaleX(${Math.min(1, count(view, day, h.id) / h.target)})"></b></i>`).join("")}<span>${done} of ${hs.length}</span></div>`;
}
function renderToday() {
  const mine = view === S.me, who = nameOf(view);
  const date = day === today ? "today" : toDate(day).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
  const title = mine ? (day === today ? "Your day" : date) : day === today ? `${who}'s day` : `${who}, ${date}`;
  const text = !mine ? (isFull(view, day) ? `${who} finished everything. Tell them how good that is.` : stepped(view, day) ? `${who} has taken a step. A little cheer goes a long way.` : `${who} hasn't started yet. A kind nudge might help.`)
    : cheer?.text || (isFull(S.me, day) ? "All done for this day. Rest well." : stepped(S.me, day) ? "This day already counts. More if you feel like it." : "Do any one thing and the day counts. Start with the easiest.");
  $("today").className = `slot-${view}`;
  $("today").innerHTML = `
    <div class="head"><h2>${esc(title)}</h2><div class="row">${day === today ? "" : '<button class="btn quiet" data-key="back" data-act="today">Back to today</button>'}${mine ? '<button class="btn quiet" data-key="edit" data-act="habits">Edit my habits</button>' : ""}</div></div>
    <p class="cheer ${mine && cheer?.fresh ? "new" : ""}">${esc(text)}</p>
    ${mine ? "" : `<div class="row quick">${QUICK.map((q, i) => `<button class="btn chip" data-key="q${i}" data-quick="${i}">${esc(q)}</button>`).join("")}</div><p class="lock">${icon("lock")} Only ${esc(who)} can tick these.</p>`}
    ${dayBar()}<ul class="habits ${mine ? "" : "locked"}">${habitsOf(view).map(habitRow).join("")}</ul>`;
  if (cheer) cheer.fresh = false;
}
function whenText(iso) {
  const d = new Date(iso), k = key(d), t = d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  return `${k === today ? "Today" : d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })}, ${t}`;
}
function renderTodos() {
  const finished = (t) => t.who === 2 ? t.done.every(Boolean) : t.done[t.who];
  const row = (t) => {
    const mine = t.who === 2 || t.who === S.me, on = t.done[mine ? S.me : t.who];
    const who = t.who === 2 ? `Both of you${t.done[mate()] ? `, ${nameOf(mate())} is done` : ""}` : t.who === S.me ? "You" : nameOf(t.who);
    const late = t.due && !finished(t) && new Date(t.due) < new Date();
    return `<li class="todo ${finished(t) ? "over" : ""}">${mine
      ? `<button class="tap box ${on ? "on" : ""} slot-${S.me}" data-key="td${t.id}" data-todo="${t.id}" aria-pressed="${on}" aria-label="${esc(t.title)}">${icon("tick", "tick")}</button>`
      : `<span class="tap box ${on ? "on" : ""} slot-${t.who}" title="Only ${esc(nameOf(t.who))} can tick this">${icon(on ? "tick" : "lock")}</span>`}
      <div><h3>${esc(t.title)}</h3><p>${esc(who)}${t.due ? `. ${late ? "Was due" : "Reminder"} ${esc(whenText(t.due).replace("Today", "today"))}` : ""}</p></div>
      ${t.author === S.me || t.who === S.me ? `<button class="btn quiet" data-key="rm${t.id}" data-remove="${t.id}" aria-label="Remove ${esc(t.title)}">Remove</button>` : ""}</li>`;
  };
  const openOnes = S.todos.filter((t) => !finished(t)), old = S.todos.filter(finished), wasOpen = $("todos").querySelector("details")?.open;
  $("todos").innerHTML = `<div class="head"><h2>To do</h2><button class="btn" data-key="addtodo" data-act="todo">Add to-do</button></div>
    ${openOnes.length ? `<ul class="habits">${openOnes.map(row).join("")}</ul>` : '<p class="muted">Nothing waiting. Add a one-off thing here and pick a time to be reminded.</p>'}
    ${old.length ? `<details ${wasOpen ? "open" : ""}><summary data-key="oldtodo">Finished (${old.length})</summary><ul class="habits">${old.map(row).join("")}</ul></details>` : ""}`;
}
/* ---------- messages ---------- */
const unread = () => S.notes.filter((n) => n.from !== S.me && !n.seen);
const reading = () => tab === "msgs" && !document.hidden;
let newest = null, shown = 0; // newest message this page knows about, and the newest drawn
function renderNotes() {
  const draft = $("noteText")?.value || "", here = !!S.members[mate()], you = here ? nameOf(mate()) : "your partner", list = [...S.notes].reverse();
  const lastMine = S.notes.find((n) => n.from === S.me);
  let was = "";
  const rows = list.map((n) => {
    const d = new Date(n.at), k = key(d), split = k === was ? "" : `<li class="when">${k === today ? "Today" : d.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}</li>`; was = k;
    return `${split}<li class="msg ${n.from === S.me ? "own" : ""} slot-${n.from}"><p>${esc(n.body)}</p>${n.from === S.me ? n.loved ? `<span class="love on">${icon("heart")}<span class="sr">${esc(you)} loved this</span></span>` : "" : `<button class="love ${n.loved ? "on" : ""}" data-key="lv${n.id}" data-love="${n.id}" aria-pressed="${n.loved}" aria-label="Love this message">${icon("heart")}</button>`}<small><span class="sr">${n.from === S.me ? "You" : esc(you)}, </span>${d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}${n === lastMine ? `, ${n.seen ? "seen" : "sent"}` : ""}</small></li>`;
  }).join("");
  $("notes").innerHTML = `<div class="head"><div><h2>${here ? esc(you) : "Messages"}</h2>${here ? `<p class="muted presence ${S.mateHere ? "on" : ""}">${S.mateHere ? "Here now" : "Not in the app"}</p>` : ""}</div></div>${rings() ? "" : askPush(`Get ${esc(you)}'s messages when the app is closed.`)}
    ${rows ? `<ul class="chat">${rows}</ul>` : `<p class="muted">No messages yet. Say something nice to ${esc(you)}.</p>`}
    <p id="typing" class="typing slot-${mate()}" ${Date.now() < typingUntil ? "" : "hidden"}><span class="sr">${esc(you)} is typing</span><i></i><i></i><i></i></p>
    <div class="compose">${here && !S.mateReachable ? `<p class="muted">${esc(you)} hasn't turned on notifications yet, so they'll see this when they open the app.</p>` : ""}
    <div class="row quick">${QUICK.map((q, i) => `<button class="btn chip" data-key="mq${i}" data-quick="${i}">${esc(q)}</button>`).join("")}</div>
    <form class="line" id="noteForm"><label class="sr" for="noteText">Message to ${esc(you)}</label><input type="text" id="noteText" data-key="noteText" maxlength="500" autocomplete="off" enterkeyhint="send" placeholder="Message ${esc(you)}"><button class="btn" data-key="send">Send</button></form></div>`;
  $("noteText").value = draft;
  const top = S.notes[0]?.id || 0;
  if (tab === "msgs" && top !== shown) { shown = top; requestAnimationFrame(() => scrollTo(0, document.body.scrollHeight)); }
}
// After each update: mark what's on screen as read, or announce what isn't.
function checkMessages() {
  const mine = unread(), top = S.notes[0]?.id || 0, fresh = newest === null ? [] : mine.filter((n) => n.id > newest);
  newest = Math.max(newest || 0, top); if (fresh.length) { typingUntil = 0; $("typing").hidden = true; }
  if (mine.length && reading()) { const id = mine[0].id; mine.forEach((n) => { n.seen = true; }); renderTabs(); store.call("note/seen", { id }).catch(() => {}); clearTray(); }
  navigator.setAppBadge?.(unread().length).catch?.(() => {});
  if (!fresh.length || document.hidden) return;
  if (rings() && !reading()) return toast(fresh); // this phone's notification rings
  play("message"); navigator.userActivation?.hasBeenActive && navigator.vibrate?.([60, 60, 60]);
  if (tab === "msgs") { $("live").textContent = `${nameOf(mate())}: ${fresh[0].body}`; return; }
  toast(fresh);
}
// "Typing" goes out at most every 2 seconds and fades 4 seconds after the last one.
let typingUntil = 0, typingSent = 0;
function mateTyping() {
  typingUntil = Date.now() + 4000; const el = $("typing"); if (!el) return;
  const atEnd = innerHeight + scrollY > document.body.scrollHeight - 80; el.hidden = false; if (atEnd && tab === "msgs") scrollTo(0, document.body.scrollHeight);
  setTimeout(() => { if (Date.now() >= typingUntil && $("typing")) $("typing").hidden = true; }, 4100);
}
document.addEventListener("input", (e) => { if (e.target.id === "noteText" && e.target.value && S.mateHere && Date.now() - typingSent > 2000) { typingSent = Date.now(); store.call("typing", {}).catch(() => {}); } });
let toastTimer = 0;
function toast(list) {
  const t = $("toast"), who = nameOf(mate());
  t.className = `slot-${mate()}`; t.dataset.tab = "msgs";
  t.innerHTML = `<span class="mini">${figure(mate(), 1, "head")}</span><span><b>${esc(who)}${list.length > 1 ? `, ${list.length} new messages` : ""}</b>${esc(list[0].body)}</span>`;
  if (t.showPopover) { if (t.matches(":popover-open")) t.hidePopover(); t.showPopover(); }
  $("live").textContent = `Message from ${who}: ${list[0].body}`;
  clearTimeout(toastTimer); toastTimer = setTimeout(hideToast, 7000);
}
function hideToast() { const t = $("toast"); if (t.showPopover && t.matches(":popover-open")) t.hidePopover(); }
// The same sounds the Android app uses for its notifications.
const sounds = {};
let audio = null, playing = null, wanted = "";
function quiet() { wanted = ""; try { playing?.stop(); } catch { /* already over */ } playing = null; }
async function play(name) { // browsers stay silent until the page has been touched
  if (!navigator.userActivation?.hasBeenActive) return;
  quiet(); wanted = name;
  try {
    audio ||= new AudioContext(); audio.resume();
    sounds[name] ||= await audio.decodeAudioData(await (await fetch(`/sound-${name}.mp3`)).arrayBuffer());
    if (wanted !== name) return;
    playing = audio.createBufferSource(); playing.buffer = sounds[name]; playing.connect(audio.destination); playing.start();
  } catch { /* silent is fine */ }
}
async function clearTray(tag = "note") { try { const r = await navigator.serviceWorker?.getRegistration(); for (const n of await r?.getNotifications({ tag }) || []) n.close(); } catch { /* nothing to clear */ } }
const askPush = (why) => !window.isSecureContext ? "" : isIOS && !installed ? `<div class="ask"><p>${why} On iPhone, tap Share, then Add to Home Screen, and open the app from there.</p></div>`
  : !canPush ? "" : Notification.permission === "denied" ? `<div class="ask"><p>${BLOCKED}</p>${inApp ? PHONE_SETTINGS : ""}</div>`
  : `<div class="ask"><p>${why}</p><button class="btn" data-key="ask-${tab}" data-act="pushon">Turn on notifications</button></div>`;
function renderNudge() { $("nudge").innerHTML = !pushChecked ? "" : rings() ? (S.phone && !S.phone.battery ? `<div class="ask"><p>Your phone may stop Jaetha after you leave the app. Let it keep running, so buzzes always ring.</p>${toPhone("battery", "Keep Jaetha running")}</div>` : "") : askPush(`Hear from ${S.members[mate()] ? esc(nameOf(mate())) : "your partner"} and get your reminders.`); }

/* ---------- notifications and install ---------- */
const inApp = fromApp || sessionStorage.getItem("inApp") === "1";
if (inApp) sessionStorage.setItem("inApp", "1");
const BLOCKED = inApp ? "Notifications are blocked. Open phone settings, allow them for Jaetha, then restart your phone." : "Notifications are blocked for this app. Allow them in your phone or browser settings, then try again.";
const toPhone = (page, label, cls = "") => `<a class="btn ${cls}" href="intent://${page}#Intent;scheme=jaetha;package=app.jaetha;end">${label}</a>`; // see Settings.java
const PHONE_SETTINGS = toPhone("notifications", "Open phone settings");
const rings = () => pushOn || !!(S.phone?.live && S.phone.bell); // this device rings by itself
const canPush = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
const isIOS = /iphone|ipad/i.test(navigator.userAgent);
const installed = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
let installEvent = null, pushOn = false, pushChecked = false;
addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); installEvent = e; if (S) renderReminders(); });
addEventListener("appinstalled", () => { installEvent = null; if (S) renderReminders(); });
async function checkPush() {
  const phone = localStorage.getItem("phone");
  if (phone && !localStorage.getItem("pushOff")) await store.call("phone", { key: phone }).catch(() => {});
  if (!canPush || !window.isSecureContext) return;
  try {
    const reg = await navigator.serviceWorker.getRegistration(),
      off = localStorage.getItem("pushOff"); // turned off on this device on purpose
    let sub = await reg?.pushManager.getSubscription();
    // Allowed but not connected: a browser drops the connection when permission is ever interrupted, so make it again.
    if (!sub && !off && reg && Notification.permission === "granted") sub = await subscribe();
    const on = !!sub && Notification.permission === "granted";
    if (on) await store.call("push", { sub }); // make sure this device belongs to whoever is signed in
    pushOn = on; // only once the server knows, or this device would stay silent
  } catch { /* try again next time */ }
  pushChecked = true;
  if (S) render();
  if (!$("loader")) askAllow();
}
document.addEventListener("visibilitychange", () => { if (!document.hidden && S && pushChecked && !pushOn) checkPush(); }); // back from the phone's settings
// On opening the app: ask once, in the middle of the screen. The browser only shows its own Allow box after a tap.
let asked = false;
function askAllow() {
  if (asked || !S || dialog.open || ring.open || localStorage.getItem("pushOff")) return;
  const old = inApp && S.apk && !localStorage.getItem("phone");
  if (!old && (rings() || !canPush || !window.isSecureContext)) return;
  const you = S.members[mate()] ? esc(nameOf(mate())) : "your partner", blocked = !old && Notification.permission === "denied";
  openDialog(`<div class="allow">${icon("bell")}<h2>${old ? "Update Jaetha" : blocked ? "Notifications are blocked" : "Turn on notifications"}</h2>
    <p>${old ? "The new version rings even when the app is closed. Open the file after it downloads, and install it over this one." : blocked ? BLOCKED : `Your phone rings when ${you} buzzes or messages you, even when Jaetha is closed.`}</p><p class="error" role="alert"></p>
    <div class="row">${old ? '<a class="btn" href="/jaetha.apk" download="Jaetha.apk">Get the update</a>' : blocked ? (inApp ? PHONE_SETTINGS : "") : '<button class="btn" data-act="pushon" autofocus>Allow notifications</button>'}<button class="btn quiet" data-close>Not now</button></div></div>`);
}
dialog.addEventListener("close", () => { if (dialog.querySelector(".allow")) asked = true; else if (pushChecked) setTimeout(askAllow, 400); });
async function subscribe() {
  const reg = await navigator.serviceWorker.ready, raw = atob(S.pushKey.replace(/-/g, "+").replace(/_/g, "/"));
  return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: Uint8Array.from(raw, (c) => c.charCodeAt(0)) });
}
async function turnOnPush() {
  if (await Notification.requestPermission() !== "granted") throw new Error(BLOCKED);
  localStorage.removeItem("pushOff");
  const phone = localStorage.getItem("phone"); if (phone) await store.call("phone", { key: phone });
  await store.call("push", { sub: await subscribe() });
  pushOn = true; render(); if (dialog.querySelector(".allow")) dialog.close();
}
async function turnOffPush() {
  const reg = await navigator.serviceWorker.getRegistration(), sub = await reg?.pushManager.getSubscription();
  if (sub) { await store.call("push/off", { endpoint: sub.endpoint }).catch(() => {}); await sub.unsubscribe(); }
  await store.call("phone/off", {}); S.phone = null;
  pushOn = false;
}
function renderReminders() {
  if ($("reminders").contains(document.activeElement) && document.activeElement.type === "time") return; // don't disturb typing
  const s = S.settings;
  const row = (good, yes, no) => `<li class="${good ? "good" : ""}">${icon(good ? "tick" : "bell")}${good ? yes : no}</li>`;
  const health = s && S.phone ? `<ul class="health">${row(S.phone.live, "Connected, even when the app is closed", "Not connected yet. Close Jaetha and open it again.")}${row(S.phone.bell, "Allowed to ring", "Blocked in your phone's settings")}${row(S.phone.battery, "Allowed to keep running", "Your phone may stop it after a while")}</ul>` : "";
  const help = inApp ? `<div class="help"><p class="muted">Still silent when the app is closed? Turn up the ringer. Then open app settings and allow autostart or background activity, if your phone lists it.</p><div class="row">${S.phone && !S.phone.battery ? toPhone("battery", "Keep Jaetha running") : ""}${toPhone("notifications", "Notification settings", "quiet")}${toPhone("app", "App settings", "quiet")}</div></div>` : "";
  const state = rings() ? `<p>Notifications are on for this device.</p>${health}<div class="row"><button class="btn" data-key="ptest" data-act="pushtest">Ring now</button><button class="btn" data-key="plater" data-act="pushlater">Ring in 10 seconds</button><button class="btn quiet" data-key="poff" data-act="pushoff">Turn off here</button></div><p class="muted" id="testNote" role="status"></p>${help}`
    : !window.isSecureContext ? '<p>Notifications need the secure (https) address. They will work once the app is on your server.</p>'
    : isIOS && !installed ? '<p>On iPhone, tap Share, then Add to Home Screen. Open the app from there to turn on notifications.</p>'
    : !canPush ? "<p>This browser can't show notifications. Try Chrome.</p>"
    : Notification.permission === "denied" ? `<p>${BLOCKED}</p>${inApp ? PHONE_SETTINGS : ""}`
    : '<p>Turn these on so reminders and cheers reach you when the app is closed.</p><button class="btn" data-key="pon" data-act="pushon">Turn on notifications</button>';
  $("reminders").innerHTML = `<h2>Reminders</h2><div class="panel">${state}
    ${installEvent ? '<div class="install"><p>Put Jaetha on your home screen like any other app.</p><button class="btn" data-key="inst" data-act="install">Install app</button></div>' : ""}
    ${S.apk && !installed && !isIOS ? '<div class="install"><p>The Android app buzzes harder and rings with its own sound. Open the file after it downloads, and allow your browser to install it if Android asks.</p><a class="btn" data-key="apk" href="/jaetha.apk" download="Jaetha.apk">Get the Android app</a></div>' : ""}
    <form id="settingsForm"><div class="two"><label>Morning <input type="time" name="morning" data-key="sm" value="${s.morning}"></label><label>Evening <input type="time" name="evening" data-key="se" value="${s.evening}"></label></div>
    <label class="pick"><input type="checkbox" name="water" data-key="sw" ${s.water ? "checked" : ""}><span>Nudge me when I'm behind on water</span></label>
    <label class="pick"><input type="checkbox" name="buzz" data-key="sb" ${s.buzz !== false ? "checked" : ""}><span>Let ${esc(S.members[mate()] ? nameOf(mate()) : "my partner")} buzz me</span></label>
    <label class="pick"><input type="checkbox" name="partner" data-key="sp" ${s.partner ? "checked" : ""}><span>Tell me when ${esc(S.members[mate()] ? nameOf(mate()) : "my partner")} makes progress</span></label></form>
    <div class="sounds"><h3>Sounds</h3><div class="row">${[["buzz", "Buzz"], ["message", "Message"], ["reminder", "Reminder"], ["cheer", "Progress"]].map(([k, t]) => `<button class="btn chip" data-key="snd-${k}" data-sound="${k}">${icon("bell")}${t}</button>`).join("")}</div><p class="muted">${isIOS ? "iPhone uses its own sound for notifications. You hear these while the app is open." : "In the Android app each kind of notification has its own sound."}</p></div></div>`;
}
function renderFooter() {
  $("invite").innerHTML = S.members[mate()] ? "" : `<div class="panel"><h2>Bring your partner</h2><p>They open this same address, choose Create account and enter this code:</p><p class="code">${esc(S.code)}</p><button class="btn" data-key="copy" data-act="copy">Copy code</button></div>`;
  $("footer").innerHTML = `<h2>You</h2><div class="me"><span class="mini big">${figure(S.me, 1, "head")}</span><div><h3>${esc(nameOf(S.me))}</h3><p class="muted">${stepsIn(S.me)} ${stepsIn(S.me) === 1 ? "day" : "days"} on the path</p></div><button class="btn" data-key="look" data-act="look">Change my character</button></div><div class="row"><button class="btn quiet" data-key="csv" data-act="csv">Export for Excel</button><button class="btn quiet" data-key="pass" data-act="password">Change password</button><button class="btn quiet" data-key="out" data-act="signout">Sign out</button></div>`;
}
function render() {
  if (!S.members[view]) view = S.me;
  const el = document.activeElement, focus = el?.dataset?.key, caret = el?.type === "text" ? el.selectionStart : null;
  renderTabs(); renderScene(); renderPeople(); renderBuzz(); renderMood(); renderStage(); renderToday(); renderTodos(); renderSurprise(); renderMonth(); renderWeek(); renderDates(); renderNotes(); renderNudge(); renderReminders(); renderFooter(); checkMessages(); checkBuzz();
  if (focus && document.activeElement !== el) {
    const again = document.querySelector(`#app [data-key="${CSS.escape(focus)}"]`);
    again?.focus({ preventScroll: true });
    if (caret != null) again?.setSelectionRange(caret, caret);
  }
}

/* ---------- ticking ---------- */
function say(kind) { cheer = { text: fill(pickOne(CHEERS[kind])), fresh: true }; $("live").textContent = cheer.text; }
function setCount(id, next, d = day) {
  const before = count(S.me, d, id), hadStep = stepped(S.me, d), wasFull = isFull(S.me, d);
  const h = habitsOf(S.me).find((x) => x.id === id);
  if (!h) return;
  store.saveLog(d, { ...(logOf(S.me, d)?.p || {}), [id]: next });
  cheer = null;
  const nowFull = isFull(S.me, d) && !wasFull;
  if (next > before) {
    if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(12);
    if (nowFull) say(isFull(mate(), d) ? "both" : "full"); else if (!hadStep) say("first"); else if (next >= h.target) say("more");
  }
  render();
  if (next <= before) return;
  if (nowFull) { party(d); hop(); live?.play("dance"); } else if (view === S.me) perform(moveFor(h));
  if (!nowFull && !hadStep) { confetti(45); hop(); }
}
function hop() { const w = $(`walker${S.me}`); w.classList.remove("hop"); void w.getBoundingClientRect(); w.classList.add("hop"); }
const left = (ends) => { const s = Math.max(0, Math.ceil((ends - Date.now()) / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
function checkTimer() {
  if (!S?.timer) return;
  if (S.timer.ends > Date.now()) { const el = document.querySelector("[data-ends]"); if (el) el.textContent = left(S.timer.ends); return; }
  const t = S.timer; S.timer = null;
  store.call("timer", { clear: true }).catch(() => {});
  if (count(S.me, t.day, t.habit) < t.count) setCount(t.habit, t.count, t.day); else render();
}

/* ---------- dialogs ---------- */
function openDialog(html, cls = "") { dialog.className = cls; dialog.innerHTML = html; if (!dialog.open) dialog.showModal(); dialog.scrollTop = 0; }
function party(d) {
  const [words, by] = pickOne(QUOTES), both = isFull(mate(), d);
  openDialog(`<div class="faces">${both ? figure(0, 2, "full", "cheer") + figure(1, 2, "full", "cheer") : figure(S.me, 2, "full", "cheer")}</div><h2>${both ? "You both did it!" : "Full day, done!"}</h2><p>${esc(cheer.text)}</p><blockquote>${esc(words)}${by ? `<cite>${esc(by)}</cite>` : ""}</blockquote><button class="btn" data-close autofocus>${both ? "Onwards, together" : "Lovely"}</button>`, "party");
  confetti(both ? 200 : 120);
}
async function openSurprise(step) {
  const s = SURPRISES.find((x) => x.at === step);
  await store.call("open", { step });
  if (!S.opened.includes(step)) S.opened.push(step);
  render();
  openDialog(`<h2>${esc(s.title)}</h2><p>${esc(s.text)}</p><br><button class="btn" data-close autofocus>We're in</button>`, "party");
  confetti(120);
}
function editHabits() {
  const all = [...S.members[S.me].habits, ...HABITS.filter((h) => !S.members[S.me].habits.some((x) => x.id === h.id)).map((h) => ({ ...h, on: false }))];
  const groups = [...new Set(all.map((h) => h.group))];
  openDialog(`<form id="habitForm"><h2>Your habits</h2><p class="muted">This is your own list. Start with a few and add more once they feel easy.</p>
    ${groups.map((g) => `<fieldset><legend>${esc(g)}</legend>${all.filter((h) => h.group === g).map((h) => `<label class="pick"><input type="checkbox" name="on" value="${esc(h.id)}" ${h.on ? "checked" : ""}><span>${esc(h.name)}</span></label>`).join("")}</fieldset>`).join("")}
    <div class="fields"><label>Add your own <input type="text" name="name" maxlength="60" autocomplete="off"></label>
    <label>Times a day <select name="target">${[1, 2, 3, 4, 5, 6].map((n) => `<option>${n}</option>`).join("")}</select></label></div>
    <p class="error" role="alert"></p><div class="row"><button class="btn">Save habits</button><button type="button" class="btn quiet" data-close>Cancel</button></div></form>`);
  dialog.querySelector("form").all = all;
}
function addTodo() {
  const names = [S.me, ...(S.members[mate()] ? [mate(), 2] : [])];
  openDialog(`<form id="todoForm"><h2>Add a to-do</h2><div class="fields"><label>What needs doing? <input type="text" name="title" maxlength="120" required autocomplete="off"></label>
    <label>Who is it for? <select name="who">${names.map((s) => `<option value="${s}">${esc(s === 2 ? "Both of us" : s === S.me ? "Me" : nameOf(s))}</option>`).join("")}</select></label>
    <label>Remind at (optional) <input type="datetime-local" name="due"></label></div>
    <p class="error" role="alert"></p><div class="row"><button class="btn">Add to-do</button><button type="button" class="btn quiet" data-close>Cancel</button></div></form>`);
}
function changePassword() {
  openDialog(`<form id="passForm"><h2>Change password</h2><div class="fields"><input type="text" name="username" autocomplete="username" value="${esc(S.username)}" hidden><label>Current password <input type="password" name="old" required autocomplete="current-password"></label>
    <label>New password (8 characters or more) <input type="password" name="next" required minlength="8" maxlength="200" autocomplete="new-password"></label></div>
    <p class="error" role="alert"></p><div class="row"><button class="btn">Save password</button><button type="button" class="btn quiet" data-close>Cancel</button></div></form>`);
}
function addDate() {
  openDialog(`<form id="dateForm"><h2>Add a special day</h2><div class="fields"><label>What is it? <input type="text" name="title" maxlength="60" required autocomplete="off"></label>
    <label>When? <input type="date" name="day" required></label></div><label class="pick"><input type="checkbox" name="yearly"><span>Repeat every year</span></label>
    <p class="error" role="alert"></p><div class="row"><button class="btn">Add day</button><button type="button" class="btn quiet" data-close>Cancel</button></div></form>`);
}
function editLook() {
  const a = { outfit: 0, ...avatarOf(S.me) };
  const group = (title, k, items) => `<fieldset><legend>${title}</legend><div class="opts">${items.map((label, i) => `<label class="opt"><input type="radio" name="${k}" value="${i}" ${a[k] === i ? "checked" : ""}>${label}</label>`).join("")}</div></fieldset>`;
  const swatch = (c, n) => `<span class="sw" style="background:${c}"></span><span class="sr">${n}</span>`;
  openDialog(`<form id="lookForm"><h2>Make it look like you</h2><div class="faces one" id="lookNow">${figure(S.me, 1, "full", null, a)}</div>
    ${group("Skin", "skin", SKINS.map((c, i) => swatch(c[0], `Skin tone ${i + 1}`)))}${group("Hair", "hair", HAIR_NAMES)}${group("Hair colour", "color", HAIR_COLORS.map((c, i) => swatch(c, `Hair colour ${i + 1}`)))}${group("Extra", "extra", EXTRA_NAMES)}${C3 ? group("Clothes", "outfit", OUTFIT_NAMES) : `<input type="hidden" name="outfit" value="${a.outfit || 0}">`}
    <p class="error" role="alert"></p><div class="row"><button class="btn">Save my character</button><button type="button" class="btn quiet" data-close>Not now</button></div></form>`);
}
const lookOf = (form) => Object.fromEntries(["skin", "hair", "color", "extra", "outfit"].map((k) => [k, Number(new FormData(form).get(k))]));
function exportCsv() {
  const cell = (v) => { let s = String(v); if (/^[=+\-@]/.test(s)) s = `'${s}`; return `"${s.replaceAll('"', '""')}"`; };
  const cols = new Map();
  for (const m of S.members) for (const h of m?.habits || []) if (!cols.has(h.id)) cols.set(h.id, h);
  const rows = [["Date", "Name", ...[...cols.values()].map((h) => h.unit ? `${h.name} (${h.unit})` : h.name), "Full day"]];
  for (const d of [...new Set(S.logs.flatMap((l) => Object.keys(l)))].sort()) for (const s of [0, 1]) if (stepped(s, d)) rows.push([d, nameOf(s), ...[...cols.values()].map((h) => count(s, d, h.id) * (h.per || 1)), isFull(s, d) ? "Yes" : "No"]);
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["\ufeff" + rows.map((r) => r.map(cell).join(",")).join("\r\n")], { type: "text/csv" }));
  a.download = `jaetha-${today}.csv`; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/* ---------- events ---------- */
const ACTS = {
  today() { day = today; month = today.slice(0, 7); cheer = null; render(); },
  habits: editHabits, todo: addTodo, date: addDate, password: changePassword, look: editLook, csv: exportCsv,
  async stop() { await store.call("timer", { clear: true }); S.timer = null; render(); },
  pushon: turnOnPush,
  async pushoff() { await turnOffPush(); localStorage.setItem("pushOff", "1"); render(); },
  async pushtest() { const r = await store.call("push/test", {}); if (!r.sent) throw new Error("The test didn't go through. Turn notifications off and on again."); },
  async pushlater() { await store.call("push/test", { after: 10 }); $("testNote").textContent = "Now leave the app and lock your phone. It rings in 10 seconds."; },
  async install() { const e = installEvent; installEvent = null; await e?.prompt(); renderReminders(); },
  async copy() { await navigator.clipboard.writeText(S.code); $("live").textContent = "Code copied."; document.querySelector('[data-act="copy"]').textContent = "Copied"; },
  async signout() {
    if (Object.keys(store.pending).length) { await store.flush(); if (Object.keys(store.pending).length) throw new Error("Some ticks haven't synced yet. Connect to the internet before signing out."); }
    await turnOffPush().catch(() => {});
    await store.call("logout", {}); store.forget(); location.reload();
  },
};
async function act(d) {
  if (d.habit) return setCount(d.habit, Number(d.i) + 1 === count(S.me, day, d.habit) ? Number(d.i) : Number(d.i) + 1); // tapping the last filled one undoes it
  if (d.tab) return showTab(d.tab);
  if (d.kind) { buzzKind = Number(d.kind); render(); return; }
  if (d.buzz !== undefined) return buzz(buzzKind);
  if (d.ring) { ring.close(); return d.ring === "back" ? buzz(6) : undefined; }
  if (d.mood) { const m = Number(d.mood); S.moods[S.me][today] = m; render(); return store.call("mood", { mood: m }); }
  if (d.sound) return play(d.sound);
  if (d.love) { const n = S.notes.find((x) => x.id === Number(d.love)); n.loved = !n.loved; render(); if (n.loved) navigator.vibrate?.(20); return store.call("note/love", { id: n.id }); }
  if (d.undate) { await store.call("date/remove", { id: Number(d.undate) }); return refresh(); }
  if (d.who) { view = Number(d.who); cheer = null; return render(); }
  if (d.day) { day = d.day; view = S.me; cheer = null; showTab("today"); return $("today").scrollIntoView({ block: "start" }); }
  if (d.month) { const [y, m] = month.split("-").map(Number); month = key(new Date(y, m - 1 + Number(d.month), 1)).slice(0, 7); return render(); }
  if (d.open) return openSurprise(Number(d.open));
  if (d.close !== undefined) return dialog.close();
  if (d.timer) { await store.call("timer", { habit: d.timer, count: count(S.me, today, d.timer) + 1 }); return refresh(); }
  if (d.todo) { const t = S.todos.find((x) => x.id === Number(d.todo)); await store.call("todo/tick", { id: t.id, done: !t.done[S.me] }); if (!t.done[S.me]) confetti(30); return refresh(); }
  if (d.remove) { await store.call("todo/remove", { id: Number(d.remove) }); return refresh(); }
  if (d.quick) { await store.call("note", { body: QUICK[Number(d.quick)] }); $("live").textContent = "Sent."; if (tab !== "msgs") confetti(25); live?.play("heart"); return refresh(); }
  if (d.act) return ACTS[d.act]();
}
document.addEventListener("click", async (e) => {
  const b = e.target.closest("button");
  if (!b || !S) return;
  try { await act(b.dataset); } catch (x) { const box = dialog.open && dialog.querySelector(".allow .error"); if (box) box.textContent = x.message; else showError(x.message); }
});
const FORMS = {
  async habitForm(form) {
    const data = new FormData(form), on = data.getAll("on"), name = data.get("name").trim();
    const habits = form.all.map((h) => ({ ...h, on: on.includes(h.id) }));
    if (name) habits.push({ id: `own-${Date.now().toString(36)}`, group: "Your own", name, icon: "star", target: Number(data.get("target")), on: true, low: "Any progress counts." });
    if (!habits.some((h) => h.on)) throw new Error("Keep at least one habit.");
    await store.call("me", { habits });
  },
  async todoForm(form) {
    const data = new FormData(form), due = data.get("due");
    await store.call("todo", { title: data.get("title"), who: Number(data.get("who")), due: due ? new Date(due).toISOString() : null });
  },
  async passForm(form) { const d = new FormData(form); await store.call("password", { old: d.get("old"), next: d.get("next") }); $("live").textContent = "Password changed."; await checkPush(); },
  async dateForm(form) { const d = new FormData(form); await store.call("date", { title: d.get("title"), day: d.get("day"), yearly: d.has("yearly") }); },
  async lookForm(form) { await store.call("me", { avatar: lookOf(form) }); },
};
document.addEventListener("submit", async (e) => {
  const form = e.target;
  if (form.id === "settingsForm") return e.preventDefault();
  if (form.id === "noteForm") {
    e.preventDefault();
    const body = $("noteText").value.trim();
    if (!body) return $("noteText").focus();
    form.querySelector("button").disabled = true;
    try { await store.call("note", { body }); $("noteText").value = ""; showError(null); $("live").textContent = "Message sent."; await refresh(); }
    catch { showError("Your message wasn't sent. It's still in the box, so try again in a moment."); }
    finally { $("noteForm").querySelector("button").disabled = false; }
  }
  if (!FORMS[form.id]) return;
  e.preventDefault();
  const btn = form.querySelector(".btn"); btn.disabled = true;
  try { await FORMS[form.id](form); dialog.close(); cheer = null; await refresh(); }
  catch (x) { form.querySelector(".error").textContent = x.message; btn.disabled = false; }
});
document.addEventListener("change", async (e) => {
  if (e.target.form?.id === "lookForm") $("lookNow").innerHTML = figure(S.me, 1, "full", null, lookOf(e.target.form));
  if (e.target.form?.id === "settingsForm") {
    const d = new FormData(e.target.form), settings = { morning: d.get("morning"), evening: d.get("evening"), water: d.has("water"), partner: d.has("partner"), buzz: d.has("buzz") };
    try { await store.call("me", { settings }); S.settings = settings; showError(null); } catch (x) { showError(x.message); }
  }
});
function showError(message, retry) {
  const box = $("alert");
  box.textContent = message || "";
  if (message && retry) { const b = document.createElement("button"); b.className = "btn"; b.textContent = "Try again"; b.onclick = retry; box.append(b); }
}

/* ---------- sign in ---------- */
// Fade the opening screen away once there is something finished to see.
if (!calm.matches) { const walk = new Image(); walk.onload = () => { const el = document.querySelector("#loader img"); if (el) el.src = walk.src; }; walk.src = "/walk.webp"; }
function progress(part) { $("loadbar")?.style.setProperty("--done", part); }
function opened() { const l = $("loader"); if (!l || l.className) return; progress(1); l.className = "gone"; setTimeout(() => { l.remove(); if (pushChecked) askAllow(); }, 600); }
function gate(html, onSubmit) {
  opened();
  $("app").hidden = true; $("gate").hidden = false;
  $("gate").innerHTML = `<div class="gate-card"><div class="pair"><i class="dawn"></i><i class="ground"></i><img src="/hello-jai.png" alt=""><img src="/hello-swee.png" alt=""></div>${html}</div>`;
  const form = $("gate").querySelector("form"), err = form.querySelector(".error");
  form.onsubmit = async (e) => {
    e.preventDefault();
    const btn = form.querySelector(".btn"); err.textContent = ""; btn.disabled = true;
    try { await onSubmit(new FormData(form)); } catch (x) { err.textContent = x.message; } finally { btn.disabled = false; }
  };
}
const USER = '<label>Username <input type="text" name="username" required maxlength="40" autocomplete="username" autocapitalize="none" spellcheck="false"></label>';
function askSignIn(people) {
  gate(`<h1>Welcome back</h1><p>Sign in to pick up where you left off.</p><form><div class="fields">${USER}<label>Password <input type="password" name="password" required autocomplete="current-password"></label></div>
    <p class="error" role="alert"></p><div class="row"><button class="btn">Sign in</button>${people < 2 ? '<button type="button" class="btn quiet" id="swap">Create account</button>' : ""}</div></form>`, async (f) => {
    await store.call("login", Object.fromEntries(f)); await boot();
  });
  const swap = $("swap"); if (swap) swap.onclick = askRegister;
}
async function askRegister() {
  const { people, needsSetup } = await store.call("hello");
  if (people >= 2) return askSignIn(2);
  const code = people === 1 ? '<label>Invite code from your partner <input type="text" name="code" required autocomplete="off" autocapitalize="none"></label>'
    : needsSetup ? '<label>Setup code from your server <input type="text" name="code" required autocomplete="off" autocapitalize="none"></label>' : "";
  gate(`<h1>Jaetha</h1><p>One path for two people. Each of you gets your own account, and only you can tick your own things.</p>
    <form><div class="fields"><label>Your name <input type="text" name="name" required maxlength="30" autocomplete="given-name"></label>${USER}
    <label>Password (8 characters or more) <input type="password" name="password" required minlength="8" autocomplete="new-password"></label>${code}</div>
    <p class="error" role="alert"></p><div class="row"><button class="btn">Create account</button>${people ? '<button type="button" class="btn quiet" id="swap">I have an account</button>' : ""}</div></form>`, async (f) => {
    await store.call("register", { ...Object.fromEntries(f), habits: HABITS, avatar: { skin: 2, hair: people ? 0 : 1, color: 0, extra: 0, outfit: 0 }, tz: Intl.DateTimeFormat().resolvedOptions().timeZone });
    await boot();
    if (S) { await importOld(); editLook(); }
  });
  const swap = $("swap"); if (swap) swap.onclick = () => askSignIn(people);
}
// Bring over days logged in the first version, but only the ones under this person's own name.
async function importOld() {
  const old = store.read("side-by-side-v1");
  const slot = old?.members?.findIndex((m) => m.name.trim().toLowerCase() === nameOf(S.me).trim().toLowerCase());
  if (!(slot >= 0)) return;
  for (const [d, log] of Object.entries(old.logs[slot])) {
    const p = Object.fromEntries(habitsOf(S.me).map((h) => [h.id, Math.min(h.target, log.p[h.id] || 0)]).filter(([, n]) => n > 0));
    if (Object.keys(p).length) await store.saveLog(d, p);
  }
  render();
}

async function refresh() {
  const now = key(new Date());
  if (now !== today) { if (day === today) day = now; if (month === today.slice(0, 7)) month = now.slice(0, 7); today = now; cheer = null; }
  if (!S) return;
  try { S = await store.load(); } catch { return; }
  if (S) render(); else location.reload();
}
let watching = false;
async function boot() {
  progress(.35);
  S = await store.load();
  progress(.7);
  if (!S) { const { people } = await store.call("hello"); return people ? askSignIn(people) : askRegister(); }
  view = S.me;
  $("gate").hidden = true; $("gate").innerHTML = ""; $("app").hidden = false;
  if (!trail) { buildScene(); requestAnimationFrame(() => tab === "msgs" || scrollTo(0, 0)); }
  render(); checkTimer(); store.flush(); checkPush();
  store.call("me", { tz: Intl.DateTimeFormat().resolvedOptions().timeZone }).catch(() => {});
  if (!watching) { watching = true; store.watch(refresh, mateTyping); setInterval(checkTimer, 1000); }
  setTimeout(opened, 4000); // slow phone: don't hold the day back for the character
  if (!C3) await loadCharacter();
  requestAnimationFrame(() => requestAnimationFrame(opened));
}
store.onError = showError;
store.onSignedOut = () => location.reload();
document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
setInterval(() => { if (key(new Date()) !== today) refresh(); }, 30000);
addEventListener("online", () => { if (S) { store.flush(); refresh(); } });
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("/sw.js").catch(() => {});
  navigator.serviceWorker.addEventListener("message", (e) => { if (e.data?.reading) return e.ports[0].postMessage(!!S && !document.hidden && reading()); const t = e.data?.open; if (S && TABS.some(([x]) => x === t)) { showTab(t); refresh(); } }); // a notification was tapped
}
boot().catch((e) => gate(`<h1>Can't connect</h1><p>${esc(e.message)}</p><form><p class="error" role="alert"></p><button class="btn">Try again</button></form>`, boot));
