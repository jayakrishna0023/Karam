const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const pickOne = (list) => list[Math.floor(Math.random() * list.length)];
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const YEAR = 2027;

const ICONS = {
  book: '<path d="M12 6c-2-2-5-2-9-2v14c4 0 7 0 9 2 2-2 5-2 9-2V4c-4 0-7 0-9 2zm0 0v14"/>',
  drop: '<path d="M12 3s7 7 7 11.5a7 7 0 0 1-14 0C5 10 12 3 12 3z"/>',
  walk: '<circle cx="13" cy="4" r="1.8"/><path d="m9 21 2.5-6-2-3 1-5 4 2 2 3 3 1M7 12l3.5-5M12 14l3 3 1 4"/>',
  heart: '<path d="M12 20S4 15 4 9a4.3 4.3 0 0 1 8-2 4.3 4.3 0 0 1 8 2c0 6-8 11-8 11z"/>',
  moon: '<path d="M20 14A8.5 8.5 0 0 1 10 4a8.5 8.5 0 1 0 10 10z"/>',
  phone: '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18h2M3 3l18 18"/>',
  star: '<path d="m12 3 2.7 5.7 6.3.8-4.6 4.3 1.2 6.200L12 17l-5.6 3 1.2-6.200L3 9.500l6.3-.8z"/>',
  coin: '<circle cx="12" cy="12" r="9"/><path d="M9 8h6M9 11h6M14 8c0 4-3 4.5-5 4.500l5 4.5"/>',
  bulb: '<path d="M9 18h6M10 21h4M8 14a6 6 0 1 1 8 0c-1 1-1 2-1 4H9c0-2 0-3-1-4z"/>',
  calm: '<circle cx="12" cy="5" r="2"/><path d="M12 9v5M12 10l-5 5M12 10l5 5M4 19c3-3 5-4 8-4s5 1 8 4z"/>',
  pen: '<path d="M4 20l1-5L16 4l4 4L9 19z"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/>',
  apple: '<path d="M12 8c-2-2-7-1.5-7 4 0 5 3 9 5 9 1 0 1-.5 2-.5s1 .5 2 .5c2 0 5-4 5-9 0-5.5-5-6-7-4zm0 0c0-2 1-4 3-5"/>',
  leaf: '<path d="M5 19C3 9 9 4 20 4c0 11-5 17-15 15zm0 0 8-8"/>',
  home: '<path d="m3 11 9-8 9 8M5 10v10h14V10M10 20v-6h4v6"/>',
  chat: '<path d="M4 5h16v11H10l-5 4v-4H4z"/>',
  call: '<path d="M5 3h4l2 5-3 2c1 3 3 5 6 6l2-3 5 2v4c0 1-1 2-2 2C10 21 3 14 3 5c0-1 1-2 2-2z"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  sun: '<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.500M12 19v2.500M2.500 12H5M19 12h2.500M5.300 5.300 7 7M17 17l1.700 1.700M18.700 5.300 17 7M7 17l-1.700 1.700"/>',
  gear: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.200"/><circle cx="9" cy="17" r="2.200"/>',
  bell: '<path d="M6 17V11a6 6 0 0 1 12 0v6l2 1H4zM10 21h4"/>',
  buzz: '<rect x="8" y="3" width="8" height="18" rx="2.200"/><path d="M11 17.500h2M4.500 8v8M1.500 10v4M19.500 8v8M22.500 10v4"/>',
  tick: '<path d="m5 12.5 4.5 4.500L19 7"/>',
};
const icon = (n, cls = "") => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n] || ICONS.star}</svg>`;

/* ---------- dates ---------- */
const key = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const toDate = (k) => { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d); };
let today = key(new Date());
let day = today;               // the day being viewed
let month = today.slice(0, 7); // the month in the calendar

/* ---------- state helpers ---------- */
let S;
const nameOf = (slot) => S.members[slot]?.name || "Your partner";
const habitsOf = (slot) => (S.members[slot]?.habits || []).filter((h) => h.on);
const avatarOf = (slot) => S.members[slot]?.avatar || { skin: 2, hair: slot ? 0 : 3, color: 0, extra: 0, outfit: slot ? 0 : 3 };
// Set by app.js once the 3D character is ready.
let C3 = null;
const figure = (slot, m, shot = "full", act = null, look = avatarOf(slot)) => C3 ? `<img class="fig3d ${shot}" alt="" src="${C3.picture(look, slot, m, stepsIn(slot), shot, act)}">` : portrait(look, slot, m);
const logOf = (slot, d) => S.logs[slot][d];
const count = (slot, d, id) => logOf(slot, d)?.p[id] || 0;
const stepped = (slot, d) => Object.values(logOf(slot, d)?.p || {}).some((n) => n > 0);
const isFull = (slot, d) => { const l = logOf(slot, d); return !!l && l.total > 0 && l.done >= l.total; };
const stepsIn = (slot, prefix = "") => Object.keys(S.logs[slot]).filter((d) => d.startsWith(prefix) && stepped(slot, d)).length;
const share = (slot, d) => {
  const hs = habitsOf(slot);
  return hs.length ? hs.reduce((n, h) => n + Math.min(1, count(slot, d, h.id) / h.target), 0) / hs.length : 0;
};
const mood = (slot, d) => { const p = share(slot, d); return p >= 1 ? 2 : p > 0 ? 1 : 0; };
const fill = (text) => text.replaceAll("{me}", nameOf(S.me)).replaceAll("{you}", nameOf(1 - S.me));
const amount = (h, n) => h.unit ? `${n * (h.per || 1)} of ${h.target * (h.per || 1)} ${h.unit}` : h.target > 1 ? `${n} of ${h.target}` : n ? "Done" : "Not yet";

/* ---------- scene ---------- */
const HORIZON = 200;
let trail = null;
function buildScene() {
  const svg = $("scene");
  svg.innerHTML = `
    <defs>
      <linearGradient id="g0" x2="0" y2="1"><stop stop-color="#34316d"/><stop offset=".55" stop-color="#8a5f9c"/></linearGradient>
      <linearGradient id="g1" x2="0" y2="1"><stop stop-color="#5a4694"/><stop offset=".3" stop-color="#c4608a"/><stop offset=".52" stop-color="#ffb27a"/></linearGradient>
      <linearGradient id="g2" x2="0" y2="1"><stop stop-color="#1c62a3"/><stop offset=".3" stop-color="#3f8fce"/><stop offset=".52" stop-color="#cdeaf5"/></linearGradient>
    </defs>
    <rect class="sky" width="400" height="400" fill="url(#g0)"/>
    <rect class="sky" id="sky1" width="400" height="400" fill="url(#g1)"/>
    <rect class="sky" id="sky2" width="400" height="400" fill="url(#g2)"/>
    <g class="stars" id="stars" fill="#fff">${[[95,120],[140,150],[290,115],[255,140],[320,155],[180,128],[60,150],[350,125],[225,165]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${i % 2 ? 1 : 1.5}"/>`).join("")}</g>
    <g class="sun" id="sun"><circle cx="212" cy="0" r="42" fill="#ffc83d" opacity=".3"/><circle cx="212" cy="0" r="28" fill="#ffc83d"/></g>
    <path d="M0 196Q60 158 130 188T260 186T400 176V400H0z" fill="#4f8f94"/>
    <path d="M0 214Q90 186 200 200T400 204V400H0z" fill="#3a9474"/>
    <path d="M0 268Q80 240 170 262T400 252V400H0z" fill="#2f8364"/>
    <path id="trail" fill="#f7dfae" stroke="#f7dfae" stroke-width="3" stroke-linejoin="round"/>
    <g id="stones"></g><g id="flowers"></g><g id="walkers"></g>`;
  const line = document.createElementNS("http://www.w3.org/2000/svg", "path");
  line.setAttribute("d", "M196 384C200 336 322 354 300 324S112 292 146 254S268 224 212 201");
  const len = line.getTotalLength();
  trail = (f) => {
    const p = line.getPointAtLength(len * (1 - Math.pow(1 - f, 1.5)));
    const near = Math.max(0, (p.y - HORIZON) / (384 - HORIZON));
    return { x: p.x, y: p.y, near };
  };
  const left = [], right = [];
  for (let i = 0; i <= 160; i++) {
    const p = line.getPointAtLength((len * i) / 160), q = line.getPointAtLength(Math.min(len, (len * i) / 160 + 1)), o = line.getPointAtLength(Math.max(0, (len * i) / 160 - 1));
    const dx = q.x - o.x, dy = q.y - o.y, m = Math.hypot(dx, dy) || 1;
    const w = 2.5 + 24 * Math.max(0, (p.y - HORIZON) / 184);
    left.push(`${p.x - (dy / m) * w} ${p.y + (dx / m) * w * .7}`);
    right.unshift(`${p.x + (dy / m) * w} ${p.y - (dx / m) * w * .7}`);
  }
  $("trail").setAttribute("d", `M${left[0].split(" ")[0]} 402L${left.join("L")}L${right.join("L")}L${right.at(-1).split(" ")[0]} 402Z`);
  $("walkers").innerHTML = [0, 1].map((s) => `<g class="walker" id="walker${s}"><g class="fig" id="fig${s}"></g></g>`).join("");
}
function renderScene() {
  const [y, m] = today.split("-").map(Number);
  const days = new Date(y, m, 0).getDate();
  const prefix = today.slice(0, 7);
  const p = (share(0, today) + share(1, today)) / 2;
  $("sky1").style.opacity = Math.min(1, p * 2);
  $("sky2").style.opacity = Math.max(0, p * 2 - 1);
  $("stars").style.opacity = Math.max(0, 1 - p * 2);
  $("sun").style.transform = `translateY(${206 - p * 56}px)`;
  const steps = [stepsIn(0, prefix), stepsIn(1, prefix)];
  let together = 0;
  for (const d of Object.keys(S.logs[0])) if (d.startsWith(prefix) && stepped(0, d) && stepped(1, d)) together++;
  let stones = "", flowers = "";
  for (let i = 1; i <= days; i++) {
    const q = trail(i / days);
    stones += `<ellipse cx="${q.x}" cy="${q.y}" rx="${1.2 + 5 * q.near}" ry="${.7 + 2.6 * q.near}" fill="${i <= Math.max(...steps) ? "#ffc83d" : "#dcb877"}"/>`;
    if (i <= together) {
      const side = i % 2 ? 1 : -1, r = 1 + 3.5 * q.near, x = q.x + side * (8 + 34 * q.near);
      flowers += `<g transform="translate(${x} ${q.y})" fill="${i % 3 ? "#fff" : "#fbb6c8"}"><circle cx="${-r}" r="${r}"/><circle cx="${r}" r="${r}"/><circle cy="${-r}" r="${r}"/><circle cy="${r}" r="${r}"/><circle r="${r * .8}" fill="#ffc83d"/></g>`;
    }
  }
  $("stones").innerHTML = stones;
  $("flowers").innerHTML = flowers;
  const at = steps.map((n) => trail(n / days));
  const size = (q) => .36 + .92 * q.near;
  const x = at.map((q, s) => q.x + (s ? 15.5 : -15.5) * size(q));
  const gap = 16 * (size(at[0]) + size(at[1])), dist = x[1] - x[0];
  if (Math.abs(dist) < gap) { // a step or two apart: keep both faces visible
    const mid = (x[0] + x[1]) / 2, dir = dist < 0 ? -1 : 1;
    x[0] = mid - dir * gap / 2; x[1] = mid + dir * gap / 2;
  }
  at.forEach((q, s) => {
    const k = size(q);
    $(`walker${s}`).style.transform = `translate(${x[s]}px, ${q.y}px) scale(${k})`;
    $(`walker${s}`).style.opacity = S.members[s] ? 1 : .4;
    $(`fig${s}`).innerHTML = C3
      ? `<ellipse cy="1" rx="15" ry="3" fill="#143d30" opacity=".3"/><image href="${C3.picture(avatarOf(s), s, mood(s, today), stepsIn(s), "full", mood(s, today) === 2 ? "cheer" : null)}" x="-29" y="-89" width="58" height="95.3"/>`
      : walkerFigure(avatarOf(s), s, mood(s, today));
  });
  if (at[0].y > at[1].y) $("walkers").append($("walker0")); else $("walkers").append($("walker1"));
  const both = share(0, today) >= 1 && share(1, today) >= 1;
  $("scene").setAttribute("aria-label", `A path for this month. ${nameOf(0)} has taken ${steps[0]} steps and ${nameOf(1)} ${steps[1]}. Today is ${Math.round(p * 100)}% done between you.`);

  const start = new Date(YEAR, 0, 1), now = toDate(today);
  const n = Math.round((start - now) / 864e5);
  $("dayline").textContent = n > 0 ? `${n} ${n === 1 ? "day" : "days"} until ${YEAR}. Warm-up steps count.`
    : now.getFullYear() === YEAR ? `Day ${1 - n} of 365` : now.toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });
  $("headline").textContent = both ? "Good morning, you two" : p >= .5 ? "Your morning is breaking" : p > 0 ? "The sky is getting lighter" : "Bring up the sun together";
  $("steps").innerHTML = [0, 1].map((s) => { const t = stepsIn(s); return `<span class="slot-${s}">${esc(nameOf(s))}: ${t} ${t === 1 ? "step" : "steps"}</span>`; }).join("");
}

const BOTTLE = `<svg viewBox="0 0 40 72" aria-hidden="true"><defs><clipPath id="CLIP"><path d="M14 8h12v8c0 4 7 5 7 13v33a6 6 0 0 1-6 6H13a6 6 0 0 1-6-6V29c0-8 7-9 7-13z"/></clipPath></defs>
<path d="M14 8h12v8c0 4 7 5 7 13v33a6 6 0 0 1-6 6H13a6 6 0 0 1-6-6V29c0-8 7-9 7-13z" fill="#eaf1f9"/>
<g clip-path="url(#CLIP)"><path class="fill" d="M0 26q10-5 20 0t20 0v46H0z" fill="#2f8fd8"/></g>
<path class="glass" d="M14 8h12v8c0 4 7 5 7 13v33a6 6 0 0 1-6 6H13a6 6 0 0 1-6-6V29c0-8 7-9 7-13z" fill="none" stroke="#7d93b5" stroke-width="2.5"/><rect x="12" y="2" width="16" height="7" rx="2.5" fill="#3d3a78"/></svg>`;

const ENVELOPE = '<svg viewBox="0 0 84 60" aria-hidden="true"><rect x="2" y="2" width="80" height="56" rx="8" fill="#fff" stroke="#1d2747" stroke-width="3"/><path d="m4 7 38 28L80 7" fill="none" stroke="#1d2747" stroke-width="3" stroke-linejoin="round"/><path d="M42 44s-9-5-9-11a5 5 0 0 1 9-2.5 5 5 0 0 1 9 2.500c0 6-9 11-9 11z" fill="#d0325a"/></svg>';
function renderSurprise() {
  const total = stepsIn(0) + stepsIn(1);
  const ready = SURPRISES.find((s) => s.at <= total && !S.opened.includes(s.at));
  const next = SURPRISES.find((s) => s.at > total);
  const prev = SURPRISES.filter((s) => s.at <= total).at(-1)?.at || 0;
  const old = SURPRISES.filter((s) => S.opened.includes(s.at));
  let body;
  if (ready) body = `<div class="envelope ready">${ENVELOPE}<div><h2>You've got an envelope</h2><p>${ready.at} steps between you. Open it together.</p><button class="btn" data-key="open" data-open="${ready.at}">Open envelope</button></div></div>`;
  else if (next) { const left = next.at - total; body = `<div class="envelope">${ENVELOPE}<div><h2>A surprise is waiting</h2><p>${left} more ${left === 1 ? "step" : "steps"} between you to open it.</p><div class="bar"><i style="width:${((total - prev) / (next.at - prev)) * 100}%"></i></div></div></div>`; }
  else body = `<div class="envelope">${ENVELOPE}<div><h2>Every envelope opened</h2><p>${total} steps together. What a year.</p></div></div>`;
  const wasOpen = $("surprise").querySelector("details")?.open;
  $("surprise").innerHTML = body + (old.length ? `<details ${wasOpen ? "open" : ""}><summary data-key="old">Opened envelopes (${old.length})</summary><ul>${old.map((s) => `<li><b>${esc(s.title)}.</b> ${esc(s.text)}</li>`).join("")}</ul></details>` : "");
}
function renderMonth() {
  const [y, m] = month.split("-").map(Number);
  const first = new Date(y, m - 1, 1), n = new Date(y, m, 0).getDate(), pad = (first.getDay() + 6) % 7;
  const level = (s, d) => isFull(s, d) ? 2 : stepped(s, d) ? 1 : 0;
  const words = ["nothing yet", "took a step", "full day"];
  let cells = "";
  for (let i = 1; i <= n; i++) {
    const d = `${month}-${String(i).padStart(2, "0")}`, a = level(0, d), b = level(1, d);
    cells += `<button class="cell" data-key="${d}" data-day="${d}" ${i === 1 ? `style="grid-column-start:${pad + 1}"` : ""} ${d > today ? "disabled" : ""} ${d === day ? 'aria-current="date"' : ""} aria-label="${toDate(d).toLocaleDateString(undefined, { day: "numeric", month: "long" })}. ${esc(nameOf(0))}: ${words[a]}. ${esc(nameOf(1))}: ${words[b]}."><i class="a${a}"></i><i class="b${b}"></i><b>${i}</b></button>`;
  }
  $("month").innerHTML = `<div class="head"><h2>${first.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</h2><div class="row"><button class="btn quiet" data-key="prev" data-month="-1">Earlier</button><button class="btn quiet" data-key="next" data-month="1" ${month >= today.slice(0, 7) ? "disabled" : ""}>Later</button></div></div>
    <p class="muted">Forgot to tick something? Tap a day to fill it in.</p>
    <div class="grid">${["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((d) => `<span class="dow" aria-hidden="true">${d}</span>`).join("")}${cells}</div>
    <div class="legend"><span><i class="a1"></i><i class="a2"></i>${esc(nameOf(0))}: step, full day</span><span><i class="b1"></i><i class="b2"></i>${esc(nameOf(1))}: step, full day</span></div>`;
}
/* ---------- confetti ---------- */
let bits = [], raf = 0;
function confetti(n) {
  if (calm.matches) return;
  const c = $("confetti"), W = (c.width = innerWidth), H = (c.height = innerHeight), g = c.getContext("2d");
  if (c.showPopover) { if (c.matches(":popover-open")) c.hidePopover(); c.showPopover(); } // sit above an open dialog
  const colors = ["#ffc83d", "#d0325a", "#1769aa", "#2f8f6b", "#ffffff"];
  for (let i = 0; i < n; i++) bits.push({ x: W / 2 + (Math.random() - .5) * W * .5, y: H * .45, vx: (Math.random() - .5) * 13, vy: -6 - Math.random() * 11, s: 5 + Math.random() * 6, r: Math.random() * 6, c: pickOne(colors), life: 150 });
  cancelAnimationFrame(raf);
  (function frame() {
    g.clearRect(0, 0, W, H);
    bits = bits.filter((b) => --b.life > 0 && b.y < H + 20);
    for (const b of bits) {
      b.x += b.vx; b.y += b.vy; b.vy += .32; b.vx *= .985; b.r += .12;
      g.save(); g.translate(b.x, b.y); g.rotate(b.r); g.fillStyle = b.c; g.globalAlpha = Math.min(1, b.life / 30);
      g.fillRect(-b.s / 2, -b.s / 3, b.s, b.s * .66); g.restore();
    }
    if (bits.length) raf = requestAnimationFrame(frame); else { g.clearRect(0, 0, W, H); c.hidePopover?.(); }
  })();
}


/* ---------- moods, streaks and special days ---------- */
const MOODS = ["Rough", "Low", "Okay", "Good", "Great"];
const FACE = ["M8 17c1.200-2 6.800-2 8 0", "M8.500 16.200c1-1 6-1 7 0", "M8.500 15.500h7", "M8 14.500c1.500 2 6.500 2 8 0", "M7.500 13.500h9c-.5 5-8.500 5-9 0z"];
const moodFace = (m) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9.500"/><path d="M9 9v1M15 9v1"/><path d="${FACE[m]}"/></svg>`;
const plus = (d, n) => { const x = toDate(d); x.setDate(x.getDate() + n); return key(x); };
// Days in a row on which both took a step. Today only counts once it has happened.
function streaks() {
  const both = (d) => stepped(0, d) && stepped(1, d);
  let now = 0, best = 0;
  for (let d = both(today) ? today : plus(today, -1); both(d); d = plus(d, -1)) now++;
  for (const first of Object.keys(S.logs[0])) if (both(first) && !both(plus(first, -1))) { let n = 0; for (let d = first; both(d); d = plus(d, 1)) n++; best = Math.max(best, n); }
  return { now, best };
}
function renderWeek() {
  const days = Array.from({ length: 7 }, (_, i) => plus(today, i - 6)), { now, best } = streaks(), part = (s, d) => { const l = logOf(s, d); return l?.total ? Math.max(l.done / l.total, stepped(s, d) ? .08 : 0) : 0; };
  const say = (n) => `${n} ${n === 1 ? "day" : "days"}`;
  $("week").innerHTML = `<h2>Last 7 days</h2><div class="panel"><dl class="stats"><div><dt>In a row together</dt><dd>${say(now)}</dd></div><div><dt>Your best run</dt><dd>${say(best)}</dd></div></dl>
    <div class="week">${days.map((d) => `<div role="img" aria-label="${toDate(d).toLocaleDateString(undefined, { weekday: "long" })}: ${[0, 1].map((s) => `${esc(nameOf(s))} ${logOf(s, d)?.done || 0} of ${logOf(s, d)?.total || habitsOf(s).length}`).join(", ")}"><span class="bars">${[0, 1].map((s) => `<i class="slot-${s}"><b style="transform:scaleY(${part(s, d)})"></b></i>`).join("")}</span><small ${d === today ? 'class="now"' : ""}>${toDate(d).toLocaleDateString(undefined, { weekday: "short" })}</small></div>`).join("")}</div></div>`;
}
const nextOf = (d) => { if (!d.yearly || d.day >= today) return d.day; const [, m, n] = d.day.split("-").map(Number), y = toDate(today).getFullYear(), on = key(new Date(y, m - 1, n)); return on >= today ? on : key(new Date(y + 1, m - 1, n)); };
function renderDates() {
  const list = S.dates.map((d) => { const next = nextOf(d); return { ...d, next, left: Math.round((toDate(next) - toDate(today)) / 864e5) }; }).sort((a, b) => (a.left < 0) - (b.left < 0) || Math.abs(a.left) - Math.abs(b.left));
  $("dates").innerHTML = `<div class="head"><h2>Special days</h2><button class="btn" data-key="adddate" data-act="date">Add a day</button></div>
    ${list.length ? `<ul class="habits">${list.map((d) => `<li class="date ${d.left ? "" : "now"}"><span class="count"><b>${d.left > 0 ? d.left : d.left ? icon("tick") : icon("heart")}</b>${d.left > 0 ? `<small>${d.left === 1 ? "day" : "days"}</small>` : ""}</span><div><h3>${esc(d.title)}</h3><p>${d.left ? "" : "Today, "}${toDate(d.next).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" })}${d.yearly ? ", every year" : ""}</p></div><button class="btn quiet" data-key="rd${d.id}" data-undate="${d.id}" aria-label="Remove ${esc(d.title)}">Remove</button></li>`).join("")}</ul>` : '<p class="muted">Add a birthday, an anniversary or a trip. You both get a reminder the day before and on the day.</p>'}`;
}
