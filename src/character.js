// The living scene: two people acting on one hilltop, under one sky.
// Build with: npm run build  (writes public/character.js)
import * as THREE from "three";
import { sin, cos, abs, PI, exp, max, min, sqrt, atan2, V, smooth, mat, noise, mesh, ball, group, lock, paint, dispose, build, loadPeople, GEAR } from "./people.js";
import { Land, GROWS, viewPicture } from "./land.js";
export { GEAR, GROWS, loadPeople };

/* ---------- acting ---------- */
// Angles for every joint. R is the person's right side (left on screen). f forward, o outward, i inward, e elbow, c fingers.
// "Reach" poses instead name where the wrist goes (outward, up, forward, as a share of their height) and how the hand is held.
const REST = { y: 0, twist: 0, lean: 0, bow: 0, headX: 0, headY: 0, headZ: 0, Rf: .02, Ro: .085, Ri: .12, Re: .26, Lf: .02, Lo: .085, Li: .12, Le: .26, Rk: 0, Rx: .1, Ry: .6, Rz: .1, Lk: 0, Lx: .1, Ly: .6, Lz: .1, Rleg: 0, Lleg: 0, Rknee: 0, Lknee: 0, lid: 0, brow: 0, Rc: .3, Lc: .3, wink: 0, tilt: 0, sway: 0, talk: 0, book: 0, bottle: 0, hearts: 0, zs: 0, shrug: 0 };
const both = (f, o, i, e) => ({ Rf: f, Ro: o, Ri: i, Re: e, Lf: f, Lo: o, Li: i, Le: e }), grip = (c) => ({ Rc: c, Lc: c });
const R = (x, y, z, hold) => ({ Rk: 1, Rx: x, Ry: y, Rz: z, Rh: hold }), L = (x, y, z, hold) => ({ Lk: 1, Lx: x, Ly: y, Lz: z, Lh: hold }), pair = (x, y, z, hold) => ({ ...R(x, y, z, hold), ...L(x, y, z, hold) });
// How a hand is held: where the fingers point, then where the thumb points (outward, up, forward).
const HOLD = { pray: [[-.12, 1, .12], [0, .12, -1]], mouth: [[-.62, .78, .05], [.78, .62, 0]], sip: [[-.2, .9, -.3], [-.05, -.32, -1]], cup: [[-.3, .12, .95], [.9, .5, .15]], book: [[-.35, .25, .9], [.75, .65, .1]], clap: [[-.12, .62, .75], [0, .75, -.62]], hello: [[.12, 1, .05], [-1, .12, 0]], chin: [[-.35, .85, -.25], [.25, .3, -.9]], arm: [[-.95, .15, .25], [.1, 1, 0]], speak: [[.1, .45, .9], [.7, .6, -.3]], yawn: [[-.7, .7, .05], [.7, .7, 0]] };
const ACTS = {
  idle: (t, mood) => mood === 0
    ? { headX: .06 + .02 * sin(t * .9), headZ: .05 * sin(t * .5), bow: .02, sway: .008 * sin(t * .5), lid: .3 + .08 * sin(t * .7), tilt: .15, mouth: "calm" }
    : { headZ: .03 * sin(t * .8), twist: .04 * sin(t * .6), sway: .010 * sin(t * .55), Re: .24 + .03 * sin(t * 1.1), Le: .24 + .03 * sin(t * 1.1 + 1), mouth: mood === 2 ? "smile" : "soft" },
  look: (t) => ({ headY: .5 * sin(t * 1.9), headX: -.03, twist: .1 * sin(t * 1.9 - .4), brow: .3, mouth: "soft" }),
  love: (t) => ({ headY: "mate", headZ: .06 * sin(t * 1.5), mouth: "smile" }),
  think: (t) => ({ ...R(.02, .838, .1, "chin"), Rc: .85, ...L(-.055, .70, .125, "arm"), Lc: .35, headX: .02, headZ: .08, headY: -.14 + .05 * sin(t), brow: .35, mouth: "smirk" }),
  giggle: (t) => ({ ...R(.055, .835, .115, "mouth"), Rc: .28, bow: .05 + .015 * sin(t * 15), headX: .06 + .02 * sin(t * 15), headZ: .07 * sin(t * 3), shrug: .1 + .06 * sin(t * 15), lid: .3, brow: .3, mouth: "laugh" }),
  wink: (t) => ({ headZ: -.12, headY: .08, lean: .03, wink: smooth(.25, .45, t) * smooth(1.3, 1, t), mouth: "smirk" }),
  clap: (t) => { const c = abs(sin(t * 8.5)); return { ...pair(.012 + .055 * c, .735, .185, "clap"), ...grip(.04), headZ: .05 * sin(t * 4.2), y: .006 * c, brow: .3, mouth: "grin" }; },
  talk: (t) => ({ ...R(.1 + .02 * sin(t * 2.6), .70 + .02 * sin(t * 3.1), .17, "speak"), Rc: .15, headZ: .04 * sin(t * 2.2), headX: .03 * sin(t * 2.9), brow: .25 + .25 * sin(t * 3), talk: 1, mouth: "soft" }),
  yawn: (t) => ({ headX: -.12, ...R(.06, .835, .12, "yawn"), Rc: .2, lid: .7, brow: .5, mouth: "round" }),
  wave: (t) => ({ ...L(.17 + .035 * sin(t * 8), .90, .07, "hello"), Lc: .06, headZ: -.06, lean: .02, brow: .4, mouth: "grin" }),
  read: (t) => ({ ...pair(.062, .665, .155, "book"), ...grip(.42), book: 1, headX: .3, headY: .07 * sin(t * 1.7), lid: .22, mouth: "soft" }),
  drink: (t) => { const s = smooth(.5, 1.2, t) * smooth(3.4, 2.9, t); return { ...R(.085 - .005 * s, .66 + .235 * s, .16, s > .3 ? "sip" : "speak"), Rc: .8, bottle: 1, headX: -.16 * s, mouth: s > .6 ? "sip" : "soft" }; },
  walk: (t) => { const s = sin(t * 6.4); return { y: .012 * abs(cos(t * 6.4)), Rleg: .42 * s, Lleg: -.42 * s, Rknee: .15 + .75 * max(0, -cos(t * 6.4)), Lknee: .15 + .75 * max(0, cos(t * 6.4)), Rf: -.45 * s, Lf: .45 * s, Re: .55, Le: .55, twist: .06 * s, bow: .03, ...grip(.6), mouth: "soft" }; },
  calm: (t) => ({ ...pair(.016, .715, .115, "pray"), ...grip(.02), headX: .1 + .015 * sin(t * 1.2), lid: 1, mouth: "soft" }),
  heart: (t) => ({ ...pair(.045, .70, .165, "cup"), ...grip(.35), lean: .03 * sin(t * 3), headZ: .06 * sin(t * 3), hearts: 1, brow: .3, mouth: "grin" }),
  sleep: (t) => ({ ...R(.02, .80, .085, "chin"), Rc: .5, ...L(-.05, .69, .12, "arm"), lean: .03, headZ: .2 + .015 * sin(t * 1.4), headX: .1, lid: 1, zs: 1, mouth: "calm" }),
  stretch: (t) => ({ ...both(.12, 2.85, 0, .3), ...grip(.2), lean: .16 * sin(t * 1.8), headZ: .06 * sin(t * 1.8), headX: -.1, lid: .5, shrug: .15, mouth: "smile" }),
  cheer: (t) => { const j = abs(sin(t * 5)); return { ...both(.15, 2.72 + .1 * j, 0, .3), ...grip(1), y: .07 * j, Rknee: .3 * j, Lknee: .3 * j, Rleg: .15 * j, Lleg: .15 * j, headX: -.1, brow: .5, mouth: "laugh" }; },
  dance: (t) => { const s = sin(t * 4.6), c = sin(t * 9.2); return { twist: .2 * s, lean: .06 * s, sway: .025 * s, y: .012 * abs(c), Ro: .75 + .4 * s, Lo: .75 - .4 * s, Rf: .35, Lf: .35, Re: 1.35 - .35 * s, Le: 1.35 + .35 * s, Rleg: .13 * max(0, s), Lleg: .13 * max(0, -s), Rknee: .4 * max(0, s), Lknee: .4 * max(0, -s), headZ: -.1 * s, ...grip(.12), brow: .3, mouth: "grin" }; },
};
const LENGTH = { yawn: 2.6, wave: 2.8, read: 4, drink: 3.8, walk: 3.6, calm: 4.4, heart: 3.6, sleep: 4, look: 3.3, love: 3.2, think: 3.6, giggle: 2.1, wink: 1.7, clap: 2.8, talk: 3.2, stretch: 3.6, cheer: 2.8, dance: 7 };
const FIDGETS = [["yawn", "stretch", "look"], ["love", "look", "think", "wink", "talk", "stretch"], ["dance", "clap", "wave", "giggle", "love"]];
const EASED = new Set(["lid", "wink", "book", "bottle", "hearts", "zs", "talk", "Rk", "Lk", "brow", "tilt"]); // these glide; joints spring
// Every expression is a blend of a few muscles.
const MOUTHS = { calm: { smile: .3 }, soft: { smile: .5, squint: .08 }, smile: { smile: .68, squint: .22 }, smirk: { smile: .42, squint: .12 }, grin: { smile: .8, teeth: .5, open: .02, squint: .4 }, laugh: { smile: .85, teeth: .34, open: .2, squint: .55 }, round: { open: .55, round: .45 }, sip: { round: .55, open: .08 } };
const MUSCLES = ["smile", "open", "round", "teeth", "squint"];

const _q = new THREE.Quaternion(), _a = V(), _b = V(), _c = V(), _m = new THREE.Matrix4(), _e = new THREE.Euler(), UP = V(0, 1, 0), DOWN = V(0, -1, 0);
class Actor {
  constructor() { this.now = { ...REST }; this.vel = {}; this.lips = Object.fromEntries(MUSCLES.map((k) => [k, 0])); this.look = { x: 0, y: 0 }; this.eye = { x: 0, y: 0 }; this.nod = { x: 0, y: 0 }; this.dart = { x: 0, y: 0, next: 3 }; this.mood = 1; this.act = null; this.held = null; this.t0 = 0; this.blink = 1.5 + Math.random() * 2; this.idleNext = 5 + Math.random() * 5; this.turn = this.turned = 0; this.side = 0; this.hold = { R: "speak", L: "speak" }; }
  use(rig) { this.rig = rig; }
  play(name) { this.act = ACTS[name] ? name : "cheer"; this.t0 = null; }
  // Two-bone reach: puts the wrist on a point, elbow hanging down and out, then turns the hand to match.
  reach(arm, k, x, y, z, hold) {
    const { inner, tall } = this.rig, s = arm.s, l1 = -arm.elbow.position.y, l2 = -arm.hand.position.y, T = _a.set(s * x * tall, y * tall, z * tall);
    arm.shoulder.parent.updateWorldMatrix(true, false); inner.localToWorld(T); arm.shoulder.parent.worldToLocal(T).sub(arm.shoulder.position);
    const d = max(abs(l1 - l2) + .01, min(l1 + l2 - .004, T.length())), e = PI - Math.acos(max(-1, min(1, (l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2)))), to = T.normalize();
    const from = _b.set(0, -l1 - l2 * cos(e), l2 * sin(e)).normalize(), q1 = new THREE.Quaternion().setFromUnitVectors(from, to), el = _c.copy(DOWN).applyQuaternion(q1).projectOnPlane(to), hint = V(s * .55, -1, -.25).projectOnPlane(to), ang = Math.atan2(_b.crossVectors(el, hint).dot(to), el.dot(hint));
    q1.premultiply(_q.setFromAxisAngle(to, ang)); arm.shoulder.quaternion.slerp(q1, k); arm.elbow.rotation.x += (-e - arm.elbow.rotation.x) * k;
    const [f, th] = HOLD[hold] || HOLD.speak, Y = V(-f[0] * s, -f[1], -f[2]).normalize(), Z = V(th[0] * s, th[1], th[2]).projectOnPlane(Y).normalize(), X = V().crossVectors(Y, Z);
    arm.elbow.updateWorldMatrix(true, false); const want = new THREE.Quaternion().setFromRotationMatrix(_m.makeBasis(X, Y, Z)), up = arm.elbow.getWorldQuaternion(new THREE.Quaternion()), base = inner.getWorldQuaternion(new THREE.Quaternion());
    arm.hand.quaternion.slerp(up.invert().multiply(base).multiply(want), k);
  }
  step(t, dt, snap = false) {
    if (this.act) { this.t0 ??= t; if (t - this.t0 > LENGTH[this.act]) { this.act = null; this.idleNext = t + 5 + Math.random() * 4; } }
    else if (!this.held && t > this.idleNext) { const list = FIDGETS[this.mood].filter((n) => n !== this.lastFidget); this.lastFidget = list[Math.floor(Math.random() * list.length)]; this.play(this.lastFidget); this.t0 = t; }
    const name = this.act || this.held || "idle", goal = { ...REST, ...ACTS[name](this.act ? t - this.t0 : t, this.mood) }, n = this.now, k = snap ? 1 : 1 - exp(-dt * 9); if (goal.headY === "mate") goal.headY = this.side * .62;
    if (name === "wave" && this.side > 0) for (const x of ["k", "x", "y", "z", "h", "c", "f", "o", "i", "e"]) [goal["R" + x], goal["L" + x]] = [goal["L" + x], goal["R" + x]]; // wave with the outside arm
    for (const p of ["R", "L"]) { if (goal[p + "k"]) { this.hold[p] = goal[p + "h"]; if (n[p + "k"] < .03) for (const c of "xyz") { n[p + c] = goal[p + c]; this.vel[p + c] = 0; } } else for (const c of "xyz") goal[p + c] = n[p + c]; }
    // Joints are light springs: they overshoot a touch and settle, the way people move.
    for (const key in REST) {
      if (snap || EASED.has(key)) { n[key] += (goal[key] - n[key]) * k; this.vel[key] = 0; continue; }
      const v = this.vel[key] = (this.vel[key] || 0) + ((goal[key] - n[key]) * 95 - (this.vel[key] || 0) * 17) * dt; n[key] += v * dt;
    }
    const { inner, spine, neck, head, arms, legs, props, hearts, zs, eyes, faces, tall, skirted } = this.rig, breath = sin(t * 1.7), g = skirted ? .4 : 1;
    inner.position.set(n.sway, n.y, 0); inner.rotation.set(0, n.twist, 0); spine.rotation.set(n.bow + .006 * breath, 0, n.lean - n.sway * 1.5); spine.scale.set(1 + .003 * breath, 1, 1 + .008 * breath);
    if (t > this.dart.next) this.dart = { x: (Math.random() - .5) * .35, y: (Math.random() - .5) * .2, next: t + .8 + Math.random() * 2.8 }; // eyes never sit perfectly still
    const free = goal.lid < .5 && !this.held && !["read", "drink", "think", "love"].includes(name), watching = this.look.x || this.look.y;
    const ex = free ? (watching ? this.look.x : snap ? 0 : this.dart.x) : name === "think" ? -.6 : name === "love" ? this.side * .55 : 0, ey = free ? (watching ? this.look.y : snap ? 0 : this.dart.y) : name === "read" ? -.75 : name === "think" ? .55 : 0, quick = snap ? 1 : 1 - exp(-dt * 16);
    this.eye.x += (ex - this.eye.x) * quick; this.eye.y += (ey - this.eye.y) * quick;
    const follow = free ? 1 : 0; if (snap) this.nod = { x: 0, y: 0 }; this.nod.x += (this.eye.x * follow - this.nod.x) * k * .4; this.nod.y += (this.eye.y * follow - this.nod.y) * k * .4;
    const hx = n.headX - this.nod.y * .12, hy = n.headY + this.nod.x * .32, hz = n.headZ + n.sway; neck.rotation.set(hx * .4, hy * .4, hz * .4); head.rotation.set(hx * .6, hy * .6, hz * .6);
    arms.forEach((a, i) => {
      const p = i ? "L" : "R", out = n[p + "o"], lift = .34 * smooth(.9, 2.5, out) + n.shrug * .8 + .008 * breath; a.clav.rotation.z = a.s * lift;
      a.shoulder.quaternion.setFromEuler(_e.set(-n[p + "f"], -a.s * n[p + "i"], a.s * (out - lift * .9))); a.elbow.rotation.set(-n[p + "e"], 0, 0); a.hand.rotation.set(-.05, 0, -a.s * .05);
      if (n[p + "k"] > .004) this.reach(a, n[p + "k"], n[p + "x"], n[p + "y"], n[p + "z"], this.hold[p]);
      const c = n[p + "c"]; a.fingers.forEach((f, j) => { const b = c * (.86 + .1 * j) + .02 * j; f[0].rotation.z = -a.s * b * 1.05; f[1].rotation.z = -a.s * b * 1.35; f[2].rotation.z = -a.s * b * .8; });
      a.thumb.forEach((b, j) => b.quaternion.copy(b.userData.rest).multiply(_q.setFromEuler(_e.set(0, 0, -a.s * (j ? c * .55 : c * .3 - .22)))));
    });
    legs.forEach((l, i) => { const p = i ? "L" : "R"; l.hip.rotation.set(-n[p + "leg"] * g, 0, -l.s * .062 - n.sway * 1.05); l.knee.rotation.x = n[p + "knee"] * g; l.foot.rotation.set((n[p + "leg"] - n[p + "knee"] * .8) * g, 0, l.s * .062); });
    if (t > this.blink) this.blink = t + (Math.random() < .18 ? .3 : 2.1 + Math.random() * 3.2);
    const gap = this.blink - t, blinking = !snap && gap < .16 ? 1 - abs(gap - .08) / .08 : 0, m = MOUTHS[goal.mouth || "soft"], fast = snap ? 1 : 1 - exp(-dt * 11);
    for (const x of MUSCLES) this.lips[x] += ((m[x] || 0) - this.lips[x]) * fast;
    const say = n.talk * (.13 + .13 * sin(t * 13) * sin(t * 7.3 + 1)), drop = max(0, -this.eye.y) * .3, F = { ...this.lips, open: this.lips.open + say, blinkR: min(1, max(n.lid + drop, blinking)), blinkL: min(1, max(n.lid + drop, blinking, n.wink)), browUp: max(0, n.brow), browSad: n.tilt, wide: max(0, this.eye.y) * .3 }; F.squint *= .35 * (1 - max(F.blinkL, F.blinkR));
    for (const f of faces) for (const x in f.dict) f.morphTargetInfluences[f.dict[x]] = F[x] || 0;
    eyes.forEach((e) => e.rotation.set(-this.eye.y * .24, this.eye.x * .36, 0));
    // Hair, earrings and the scarf hang from gravity and lag behind every move.
    const spun = snap ? 0 : (this.turn - this.turned) / max(dt, .001); this.turned = this.turn;
    const pushZ = -(this.vel.headZ || 0) - (this.vel.lean || 0) - (this.vel.sway || 0) * 4 + ((this.vel.headY || 0) + (this.vel.twist || 0) + spun) * .35, pushX = -(this.vel.headX || 0) - (this.vel.bow || 0) + (this.vel.y || 0) * .7;
    for (const s of this.rig.sways) {
      const gz = -(n.headZ + n.lean) * s.hang, gx = s.out ? 0 : -(n.headX + n.bow) * s.hang * .8;
      if (snap) { s.x = gx; s.z = gz; s.vx = s.vz = 0; } else { s.vz += ((gz - s.z) * 60 - s.vz * 6 + max(-9, min(9, pushZ)) * 4 * s.give) * dt; s.vx += ((gx - s.x) * 60 - s.vx * 6 + max(-6, min(6, pushX)) * 4 * s.give) * dt; s.z += s.vz * dt; s.x += s.vx * dt; }
      const lim = .16 + s.give * .22; s.z = max(-lim, min(lim, s.z)); s.x = max(-lim, min(s.out ? .02 : lim, s.x)); s.node.rotation.set(s.x, 0, s.z);
    }
    // Things in the hands go where the hands are.
    const mid = (o, up, fwd) => { inner.updateWorldMatrix(true, true); arms[0].hand.getWorldPosition(_a); arms[1].hand.getWorldPosition(_b); o.position.copy(inner.worldToLocal(_a.add(_b).multiplyScalar(.5))); o.position.y += up; o.position.z += fwd; };
    if (n.bottle > .01) { inner.updateWorldMatrix(true, true); const palm = inner.worldToLocal(arms[0].hand.localToWorld(_a.set(.02, -.075, .035))), lips = inner.worldToLocal(head.localToWorld(_b.set(0, this.rig.mouth[0], this.rig.mouth[1]))), aim = lips.sub(palm), far = aim.length(), s = smooth(.3, .17, far); _c.copy(UP).lerp(aim.normalize(), s).normalize(); props.bottle.position.copy(palm).addScaledVector(_c, s * (far - .118)); props.bottle.quaternion.setFromUnitVectors(UP, _c); }
    if (n.book > .01) { mid(props.book, .1, .13); props.book.rotation.x = -.62; } if (n.hearts > .01) mid(props.love, .1, .085);
    props.book.scale.setScalar(max(.0001, n.book)); props.bottle.scale.setScalar(max(.0001, n.bottle)); props.love.scale.setScalar(max(.0001, n.hearts * (1 + .08 * sin(t * 6))));
    hearts.forEach((h, i) => { const p = (t * .45 + i / 5) % 1; h.position.set(sin(i * 2.4 + p * 3) * .26, tall * .92 + p * .45, .15 + .08 * cos(i * 3)); h.rotation.y = sin(t * 2 + i) * .6; h.scale.setScalar(max(.0001, n.hearts * sin(p * PI))); });
    zs.forEach((z, i) => { const p = (t * .3 + i / 3) % 1; z.position.set(-.16 - p * .12, tall * .97 + p * .3, .1); z.rotation.z = .2 * sin(t + i); z.scale.setScalar(max(.0001, n.zs * sin(p * PI) * (.7 + p))); });
  }
}
function lights(scene, shadows, r) {
  const room = new THREE.Scene(), dome = new THREE.SphereGeometry(5, 24, 16), col = [], q = dome.attributes.position, c = new THREE.Color();
  for (let i = 0; i < q.count; i++) { const h = q.getY(i) / 5; c.set("#b98f78").lerp(new THREE.Color("#dfe9ff"), smooth(-.35, .5, h)); col.push(c.r, c.g, c.b); }
  dome.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); room.add(new THREE.Mesh(dome, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  for (const [x, y, z, w, h, p] of [[3, 3, 3, 2.4, 2.4, 7], [-3.4, 2, 1.5, 1.4, 3, 3.5], [0, 3, -4, 4, 1.2, 5]]) { const b = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(p, p * .96, p * .9), side: THREE.DoubleSide })); b.position.set(x, y, z); b.lookAt(0, 0, 0); room.add(b); }
  const maker = new THREE.PMREMGenerator(r); scene.environment = maker.fromScene(room, .05).texture; scene.environmentIntensity = .5; maker.dispose(); dispose(room);
  const fill = new THREE.HemisphereLight("#f3f7ff", "#c9a98f", .95); scene.add(fill);
  const key = new THREE.DirectionalLight("#fff0da", 2.5); key.position.set(1.8, 3.6, 3.4); scene.add(key);
  if (shadows) { key.castShadow = true; key.shadow.mapSize.setScalar(innerWidth < 800 ? 1024 : 2048); Object.assign(key.shadow.camera, { left: -1.5, right: 1.5, top: 2.2, bottom: -1.3, near: .5, far: 9 }); key.shadow.radius = 5; key.shadow.normalBias = .03; }
  const rim = new THREE.DirectionalLight("#c4d2ff", 2.3); rim.position.set(-2.6, 2.4, -2.4); scene.add(rim);
  return { fill, key, rim };
}
function renderer(canvas, shadows) {
  const r = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true }); r.setClearColor(0, 0);
  r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = .95; r.shadowMap.enabled = shadows; return r;
}

/* ---------- live stage ---------- */
// First light, sunrise, full morning.
const LIGHT = [{ key: "#ffc9ab", k: 2.7, fill: "#cfc4ee", f: 1.15, rim: 3.2, back: "#ff9d7a" }, { key: "#ffe0ba", k: 2.5, fill: "#f3e6ea", f: .7, rim: 3, back: "#ffc58a" }, { key: "#fff3e0", k: 2.9, fill: "#eaf3ff", f: .75, rim: 2.2, back: "#fff0cf" }];
export class Stage {
  constructor(canvas) {
    this.canvas = canvas; this.r = renderer(canvas, true); this.r.setClearColor("#5b4a86", 1); this.scene = new THREE.Scene(); this.lamps = lights(this.scene, true, this.r);
    this.cam = new THREE.PerspectiveCamera(24, 1, .1, 60); this.people = [0, 1].map((slot) => ({ slot, actor: new Actor(), spot: group(this.scene), turn: 0, spin: 0, key: "" })); this.seen = true; this.light = 0; this.taps = 0;
    this.calm = matchMedia("(prefers-reduced-motion: reduce)"); this.land = new Land(this.scene, this.r);
    new ResizeObserver(() => this.resize()).observe(canvas);
    new IntersectionObserver(([e]) => { this.seen = e.isIntersecting; this.wake(); }).observe(canvas);
    document.addEventListener("visibilitychange", () => this.wake());
    let grab = null, moved = 0, who = null; const here = () => this.people.filter((p) => p.rig);
    canvas.addEventListener("pointerdown", (e) => { grab = e.clientX; moved = 0; who = this.near(e).p; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener("pointermove", (e) => {
      const b = canvas.getBoundingClientRect(), x = ((e.clientX - b.left) / b.width) * 2 - 1, y = 1 - ((e.clientY - b.top) / b.height) * 2;
      for (const p of here()) { const h = p.rig.head.getWorldPosition(V()).project(this.cam); p.actor.look = { x: max(-1, min(1, (x - h.x) * 1.1)), y: max(-1, min(1, (y - h.y) * 1.1)) }; }
      if (grab !== null && who) { who.spin = (e.clientX - grab) * .012; who.turn += who.spin; moved += abs(e.clientX - grab); grab = e.clientX; this.wake(); }
    });
    const rest = () => { for (const p of here()) p.actor.look = { x: 0, y: 0 }; };
    canvas.addEventListener("pointerup", (e) => { if (grab !== null && moved < 6 && who) { const { head } = this.near(e); this.taps++; this.play(head ? (this.taps % 3 ? "giggle" : "wink") : ["wave", "love", "heart", "talk"][this.taps % 4], who.slot); this.onpick?.(who.slot); } grab = who = null; if (e.pointerType !== "mouse") rest(); });
    canvas.addEventListener("pointercancel", () => { grab = who = null; }); canvas.addEventListener("pointerleave", rest);
    this.grabbed = (p) => grab !== null && who === p; this.resize();
  }
  near(e) { // who was touched, and was it on the head?
    const b = this.canvas.getBoundingClientRect(); let best = { p: null, d: 1e9 };
    for (const p of this.people) { if (!p.rig) continue; const h = p.rig.head.getWorldPosition(V()); h.y += .1; h.project(this.cam); const dx = (h.x + 1) / 2 * b.width - (e.clientX - b.left), dy = (1 - h.y) / 2 * b.height - (e.clientY - b.top); if (abs(dx) < best.d) best = { p, d: abs(dx), head: Math.hypot(dx, dy) < .16 / this.unit }; }
    return best;
  }
  // --pad and --foot on the canvas say how much of it is covered by text, so faces always sit in the clear part.
  resize() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight; if (!w || !h) return;
    const css = getComputedStyle(this.canvas), get = (k) => parseFloat(css.getPropertyValue(k)) || 0, pad = get("--pad"), foot = get("--foot"), tall = get("--show") || 1.95, wide = get("--wide") || 1.5, clear = max(100, h - pad - foot);
    this.r.setPixelRatio(min(this.sharp ?? 2, devicePixelRatio)); this.r.setSize(w, h, false); this.cam.aspect = w / h;
    const unit = this.unit = max(tall / clear, wide / w), far = unit * h / 2 / Math.tan(this.cam.fov * PI / 360), y = (this.crown || 1.8) + .05 + pad * unit - unit * h / 2;
    this.cam.position.set(0, y + .06 * far * .5, far); this.cam.lookAt(0, y, 0); this.cam.updateProjectionMatrix(); this.cam.updateMatrixWorld(); this.land.view(this.cam, w, h); this.draw(); this.wake();
  }
  // people: [{ avatar, mood, steps } or null, ...]. light: how much of today is done between them, 0 to 1. Both share it.
  set(people, light, total) {
    let fresh = false;
    people.forEach((x, slot) => {
      const p = this.people[slot], gear = x && GEAR.filter((g) => x.steps >= g.at).length, key = x ? JSON.stringify([x.avatar, gear]) : "";
      if (key !== p.key) { if (p.rig) { p.spot.remove(p.rig.root); dispose(p.rig.root); p.rig.skeleton.dispose(); p.rig = null; } p.key = key; fresh = true; if (x) { p.rig = build(x.avatar, slot, x.steps); p.spot.add(p.rig.root); p.actor.use(p.rig); p.turn = 0; } }
      if (x) p.actor.mood = x.mood;
    });
    const here = this.people.filter((p) => p.rig), pair = here.length > 1; here.forEach((p, i) => { const s = pair ? (i ? 1 : -1) : 0; p.home = -s * .13; p.actor.side = -s; p.spot.position.set(s * .31, 0, 0); });
    this.crown = max(1.5, ...here.map((p) => p.rig.tall)); this.light = light; this.land.grow(total);
    if (fresh) this.resize(); if (this.calm.matches) this.still(); this.wake();
  }
  play(name, slot = null) { for (const p of this.people) if (p.rig && (slot === null || p.slot === slot)) p.actor.play(name); if (this.calm.matches) this.still(name, slot); this.wake(); }
  hold(name, slot) { const a = this.people[slot].actor; if (a.held !== (name || null)) { a.held = name || null; if (this.calm.matches) this.still(); } }
  still() { for (const p of this.people) if (p.rig) { const a = p.actor; a.act = null; a.idleNext = Infinity; a.step(1.3, 0, true); } this.ambient(1.3, 0); this.draw(); }
  ambient(t, dt) {
    const k = dt ? 1 - exp(-dt * 1.8) : 1; this.now = (this.now ?? this.light) + (this.light - (this.now ?? this.light)) * k; const x = this.now * 2, i = min(1, Math.floor(x)), f = min(1, x - i), A = LIGHT[i], C = LIGHT[i + 1], { key, fill, rim } = this.lamps, c = (this.tint ||= new THREE.Color()), mix = (a, b) => a + (b - a) * f;
    key.color.set(A.key).lerp(c.set(C.key), f); key.intensity = mix(A.k, C.k); fill.color.set(A.fill).lerp(c.set(C.fill), f); fill.intensity = mix(A.f, C.f); rim.color.set(A.back).lerp(c.set(C.back), f); rim.intensity = mix(A.rim, C.rim); this.land.step(t, dt, this.now);
  }
  draw() { for (const p of this.people) p.spot.rotation.y = p.turn + (p.home || 0); this.r.render(this.scene, this.cam); }
  wake() {
    if (this.raf || !this.people.some((p) => p.rig) || this.off) return;
    if (this.calm.matches) { this.draw(); return; }
    let last = performance.now();
    const loop = (ms) => {
      this.raf = 0; if (!this.seen || this.off || document.hidden || this.calm.matches) return;
      const gap = ms - last, dt = max(0, min(.05, gap / 1000)); last = ms;
      // Slower phones get a slightly softer picture instead of a jerky one.
      if (gap < 200) { this.pace = (this.pace ?? 16) * .97 + gap * .03; this.frames = (this.frames || 0) + 1; if (this.frames > 150 && this.pace > 27 && (this.sharp ?? 2) > 1) { this.sharp = max(1, (this.sharp ?? min(2, devicePixelRatio)) - .4); this.frames = 0; this.pace = 16; this.resize(); } }
      const t = this.time = (this.time || 0) + dt;
      for (const p of this.people) { if (!p.rig) continue; if (!this.grabbed(p)) { p.spin *= .92; p.turn += p.spin; const home = Math.round(p.turn / (2 * PI)) * 2 * PI; if (abs(p.spin) < .002) p.turn += (home - p.turn) * min(1, dt * 1.6); } p.actor.turn = p.turn; p.actor.step(t + p.slot * 1.7, dt); }
      this.ambient(t, dt); this.draw(); this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }
}

/* ---------- still pictures, for the path, tabs and pop-ups ---------- */
let photo;
const views = new Map();
export function backdrop(p) { const k = Math.round(p * 20) / 20; if (!views.has(k)) { ready(); views.set(k, viewPicture(photo.r, k)); } return views.get(k); }
function ready() { if (!photo) { photo = { r: renderer(document.createElement("canvas"), false), scene: new THREE.Scene() }; lights(photo.scene, false, photo.r); } }
const album = new Map(), sitters = new Map(); // finished pictures, and the last few people who sat for one
export function picture(avatar, slot, mood, steps, shot = "full", act = null) {
  const gear = GEAR.filter((g) => steps >= g.at).length, key = JSON.stringify([avatar, slot, mood, gear, shot, act]);
  if (album.has(key)) return album.get(key);
  ready();
  const { r, scene } = photo, actor = new Actor(), id = JSON.stringify([avatar, slot, gear]), rig = sitters.get(id) || build(avatar, slot, steps), head = shot === "head", big = shot === "big";
  const y = rig.tall, cam = new THREE.PerspectiveCamera(head ? 14 : 15, head || big ? 1 : 1.4 / 2.3, .1, 20);
  if (head) { cam.position.set(0, y - .11, 1.36); cam.lookAt(0, y - .125, 0); r.setSize(256, 256, false); } else if (big) { cam.position.set(0, y - .2, 2.7); cam.lookAt(0, y - .28, 0); r.setSize(560, 560, false); } else { cam.position.set(0, 1.05, 8.1); cam.lookAt(0, .93, 0); r.setSize(280, 460, false); }
  scene.add(rig.root); rig.root.rotation.y = slot ? -.2 : .2;
  Object.assign(actor, { mood, held: act, idleNext: Infinity }); actor.use(rig); actor.step(1.3, 0, true);
  r.render(scene, cam); const url = r.domElement.toDataURL("image/png");
  scene.remove(rig.root); sitters.delete(id); sitters.set(id, rig); if (sitters.size > 4) { const [k, old] = sitters.entries().next().value; sitters.delete(k); dispose(old.root); old.skeleton.dispose(); }
  if (album.size > 60) album.delete(album.keys().next().value);
  album.set(key, url); return url;
}
