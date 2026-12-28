// The 3D character. Everything is modelled in code, so there are no model files to load.
// Build with: npm run build  (writes public/character.js)
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const SKIN = ["#f0c3a2", "#dda47c", "#bf8259", "#98603e", "#6b412a"];
const HAIR = ["#1c1418", "#3a221a", "#6a3d24", "#a8743c", "#8b8893"];
const MAIN = ["#d0325a", "#1769aa"], DARK = ["#9c1f41", "#0e4a7c"];
export const OUTFITS = ["T-shirt", "Hoodie", "Kurta", "Dress"];
export const GEAR = [{ at: 3, name: "a cosy scarf" }, { at: 10, name: "a gold medal" }, { at: 25, name: "an explorer's backpack" }, { at: 60, name: "a crown" }];

const { sin, cos, abs, PI, exp, max, min, sqrt, atan2, asin } = Math;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const smooth = (a, b, x) => { const t = max(0, min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mat = (color, rough = .7, more = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, ...more });
function mesh(geo, material, parent, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, material); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); return m;
}
const ball = (r, m, p, x, y, z, sx = 1, sy = 1, sz = 1) => { const o = mesh(new THREE.SphereGeometry(r, ...(r < .03 ? [10, 7] : r < .07 ? [14, 10] : [24, 16])), m, p, x, y, z); o.scale.set(sx, sy, sz); return o; };
const group = (p, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); p.add(g); return g; };
// Join parts that never move against each other, so phones have far less to draw.
function weld(root) {
  root.traverse((g) => {
    if (g.isMesh) return;
    const sets = new Map();
    for (const c of g.children) if (c.isMesh && !c.children.length && !c.geometry.attributes.color) { const k = `${c.material.uuid}${c.castShadow}`; sets.set(k, [...(sets.get(k) || []), c]); }
    for (const list of sets.values()) {
      if (list.length < 2) continue;
      const parts = list.map((c) => {
        c.updateMatrix(); const geo = c.geometry; geo.deleteAttribute("uv"); geo.applyMatrix4(c.matrix);
        if (!geo.index) geo.setIndex([...Array(geo.attributes.position.count).keys()]);
        return geo;
      });
      const one = mesh(mergeGeometries(parts), list[0].material, g); one.castShadow = list[0].castShadow;
      list.forEach((c) => { g.remove(c); c.geometry.dispose(); });
    }
  });
}
// A tube that changes thickness along its length: hair locks, brows, lips, straps.
function lock(points, radius, m, parent, flat = 1) {
  const curve = new THREE.CatmullRomCurve3(points), n = 14, k = 7;
  const geo = new THREE.TubeGeometry(curve, n, 1, k, false), p = geo.attributes.position, c = V(), v = V();
  for (let i = 0; i <= n; i++) {
    curve.getPointAt(i / n, c);
    for (let j = 0; j <= k; j++) { const q = i * (k + 1) + j; v.fromBufferAttribute(p, q).sub(c).multiplyScalar(radius(i / n)); v.z *= flat; v.add(c); p.setXYZ(q, v.x, v.y, v.z); }
  }
  geo.computeVertexNormals();
  return mesh(geo, m, parent);
}
const lathe = (pts, m, parent, depth = .74) => { const o = mesh(new THREE.LatheGeometry(new THREE.SplineCurve([...pts].reverse().map(([r, y]) => new THREE.Vector2(r, y))).getPoints(40), 44), m, parent); o.scale.z = depth; return o; };

/* ---------- head ---------- */
// One function describes the skull; features and hair are all laid onto it.
const dir = (yaw, pitch) => V(sin(yaw) * cos(pitch), sin(pitch), cos(yaw) * cos(pitch));
function skull(d) {
  const low = max(0, -d.y), front = max(0, d.z);
  let x = d.x * .262, y = d.y * .3, z = d.z * .262;
  x *= 1 - .2 * low ** 2.2; y *= 1 - .05 * low; z *= 1 - .08 * low; z += .035 * low * front;
  const near = (yaw, pitch, w) => exp(-d.distanceToSquared(dir(yaw, pitch)) * w);
  const bump = .014 * (near(.62, -.25, 9) + near(-.62, -.25, 9)) - .012 * (near(.36, .04, 16) + near(-.36, .04, 16)) + .012 * near(0, -.92, 14);
  return V(x, y, z).addScaledVector(d, bump);
}
const on = (yaw, pitch, lift = 0) => { const d = dir(yaw, pitch); return skull(d).addScaledVector(d, lift); };
function patch(fn, m, parent, nu = 24, nv = 10) { // a sticker that follows the face
  const pos = [], idx = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = fn(i / nu, j / nv); pos.push(p.x, p.y, p.z); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const o = mesh(g, m, parent); o.castShadow = false; return o;
}
function hairShell(m, parent, { front, temple = .02, nape = -.62, thick, ripple = .006, part = 0 }) {
  const g = new THREE.SphereGeometry(1, 84, 52), p = g.attributes.position, d = V();
  for (let i = 0; i < p.count; i++) {
    d.fromBufferAttribute(p, i).normalize();
    const yaw = atan2(d.x, d.z), pitch = asin(max(-1, min(1, d.y))), a = abs(yaw);
    let line = front + part * exp(-yaw * yaw * 9);
    line += (temple - line) * smooth(.62, 1.12, a);
    line += (nape - line) * smooth(1.45, 1.95, a);
    const k = smooth(line - .04, line + .13, pitch);
    const strands = ripple * k * (sin(yaw * 30 + pitch * 5) + .5 * sin(yaw * 53));
    const v = skull(d).multiplyScalar(.93 + (.07 + thick) * k).addScaledVector(d, strands);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return mesh(g, m, parent);
}
function hair(style, m, tie, head) {
  const curl = (yaw0, pitch0, yaw1, pitch1, r, lift = .02, up = .03) => lock([on(yaw0, pitch0, lift), on((yaw0 + yaw1) / 2, (pitch0 + pitch1) / 2, lift + up), on(yaw1, pitch1, lift)], (t) => r * sqrt(max(0, sin(PI * min(1, t * .86 + .14)))) + .001, m, head);
  if (style === 0) {
    hairShell(m, head, { front: .56, thick: .1, ripple: .004 });
    for (let i = 0; i < 9; i++) { const y = -.72 + i * .18; curl(y * .75 - .1, 1.12, y, .5 + .06 * sin(i * 2.1), .036, .018, .03); }
  } else if (style === 1) {
    hairShell(m, head, { front: .6, thick: .12, ripple: .005 });
    for (let i = 0; i < 9; i++) curl(-.62 + i * .07, .62 + i * .075, .5 + i * .06, .52 + i * .085, .05 - i * .001, .035, .07 - i * .003);
    curl(-.6, .72, -.95, .22, .034, .015, .02);
  } else if (style === 2) {
    hairShell(m, head, { front: .5, thick: .08, ripple: 0 });
    for (let i = 0; i < 190; i++) {
      const y = 1 - (i + .5) / 95, a = i * 2.39996, r = sqrt(max(0, 1 - y * y)), d = V(cos(a) * r, y, sin(a) * r), yaw = abs(atan2(d.x, d.z)), pitch = asin(y);
      const line = yaw < 1 ? .52 : yaw < 1.6 ? .12 : -.42;
      if (pitch < line) continue;
      const q = skull(d).addScaledVector(d, .035 + .014 * sin(i * 7.3));
      ball(.05 + .012 * sin(i * 3.7), m, head, q.x, q.y, q.z);
    }
  } else {
    hairShell(m, head, { front: .5, part: .26, temple: .02, thick: style === 3 ? .1 : .075, nape: -.5, ripple: .005 });
    for (const s of [-1, 1]) {
      lock([on(s * .03, .98, .02), on(s * .42, .72, .035), on(s * .82, .4, .035), on(s * 1.1, .02, .03), on(s * 1.22, -.3, .03)], (t) => .045 * sqrt(max(0, sin(PI * min(1, t * .8 + .15)))) + .002, m, head);
      lock([on(s * .08, 1.12, .02), on(s * .6, .92, .04), on(s * 1.05, .5, .035), on(s * 1.35, .05, .02)], (t) => .05 * sqrt(max(0, sin(PI * min(1, t * .85 + .12)))) + .002, m, head);
    }
    if (style === 3) {
      const fall = (off) => (u, v) => {
        const a = 1.12 + u * (2 * PI - 2.24), w = .84 + .16 * smooth(0, .16, v) - .1 * smooth(.55, 1, v) + .05 * sin(v * PI), strand = .007 * sin(a * 24) + .008 * sin(a * 9 + v * 6);
        return V(sin(a) * (.285 * w + strand + off), .17 - v * (.8 - .05 * abs(cos(a * 5))), cos(a) * (.262 * w + strand + off) - .02 * v);
      };
      patch(fall(0), m, head, 84, 16).castShadow = true;
      patch(fall(-.05), m, head, 40, 10);
      for (const s of [-1, 1]) lock([on(s * 1.15, .15, .03), V(s * .29, -.18, .07), V(s * .285, -.4, .1), V(s * .23, -.62, .12)], (t) => .058 * sqrt(max(0, sin(PI * min(1, t * .85 + .15)))) + .002, m, head);
    }
    if (style === 4) { ball(.125, m, head, 0, .36, -.12, 1.05, .9, 1); for (let i = 0; i < 7; i++) { const t = mesh(new THREE.TorusGeometry(.1, .032, 8, 26), m, head, 0, .36, -.12); t.rotation.set(PI / 2 + sin(i) * .35, i * .45, 0); } const b = mesh(new THREE.TorusGeometry(.08, .018, 8, 26), tie, head, 0, .275, -.1); b.rotation.x = PI / 2 - .25; }
    if (style === 5) {
      const c = new THREE.CatmullRomCurve3([V(.14, -.1, -.22), V(.27, -.24, -.08), V(.27, -.38, .11), V(.22, -.56, .19), V(.2, -.74, .19)]);
      for (let i = 0; i < 13; i++) { const q = c.getPointAt(i / 13), b = ball(.062 - i * .0018, m, head, q.x + (i % 2 ? .016 : -.016), q.y, q.z, 1, .8, .85); b.rotation.z = i % 2 ? .6 : -.6; }
      ball(.03, tie, head, .2, -.735, .19, 1.2, .7, 1.2); ball(.036, m, head, .2, -.785, .19, .8, 1.4, .8);
    }
  }
}
function buildHead(a, parent) {
  const head = group(parent, 0, .3, .012), base = new THREE.Color(SKIN[a.skin] || SKIN[2]);
  const skin = mat(base, .58), warm = mat(base.clone().lerp(new THREE.Color("#c2503c"), .16), .55), hairM = mat(HAIR[a.color] || HAIR[0], .5, { side: THREE.DoubleSide });
  const g = new THREE.SphereGeometry(1, 52, 40), p = g.attributes.position, d = V();
  for (let i = 0; i < p.count; i++) { d.fromBufferAttribute(p, i).normalize(); const v = skull(d); p.setXYZ(i, v.x, v.y, v.z); }
  g.computeVertexNormals(); mesh(g, skin, head);
  for (const s of [-1, 1]) { const e = ball(.062, skin, head, s * .262, -.015, -.012, .5, 1.1, .8); e.rotation.y = s * -.3; const i = ball(.036, warm, head, s * .283, -.015, .008, .4, 1, .7); i.rotation.y = s * -.3; }
  ball(.036, warm, head, 0, -.056, .268, 1.05, .82, .95); ball(.024, skin, head, 0, .0, .262, .85, 2.2, .7);
  for (const s of [-1, 1]) ball(.02, warm, head, s * .026, -.062, .258, 1, .8, 1);

  const eyes = [-1, 1].map((s) => {
    const at = on(s * .36, .03, -.02), eye = group(head, at.x, at.y, at.z); eye.rotation.y = s * .2; eye.scale.set(1, 1.14, .58);
    ball(.062, mat("#ffffff", .25), eye, 0, 0, 0);
    const look = group(eye, 0, 0, 0);
    ball(.039, mat("#5b3420", .3), look, 0, 0, .031, 1, 1, .9); ball(.0235, mat("#120a08", .15), look, 0, 0, .048, 1, 1, .95);
    const shine = new THREE.MeshBasicMaterial({ color: "#fff" }); const glints = [ball(.0095, shine, look, .013, .016, .071), ball(.005, shine, look, -.012, -.012, .069)];
    const lash = mat("#1a1012", .6), cap = (top) => { const l = group(eye); mesh(new THREE.SphereGeometry(top ? .0665 : .0645, 28, 14, 0, PI * 2, top ? 0 : PI / 2, PI / 2), skin, l); const rim = mesh(new THREE.TorusGeometry(.0665, top ? .0068 : .0025, 8, 36), top ? lash : warm, l); rim.rotation.x = PI / 2; return l; };
    const upper = cap(true), lower = cap(false);
    if (a.hair > 2) lock([V(s * .056, .004, .036), V(s * .078, .018, .03), V(s * .09, .032, .02)], (t) => .006 * (1 - t) + .001, lash, upper);
    return { look, upper, lower, glints };
  });
  const brows = [-1, 1].map((s) => { const b = group(head); lock([on(s * .16, .325, .008), on(s * .38, .375, .01), on(s * .6, .29, .006)], (t) => (a.hair > 2 ? .0115 : .0165) * sqrt(max(0, sin(PI * (t * .8 + .15)))) + .001, hairM, b); return b; });
  const lip = mat(base.clone().lerp(new THREE.Color("#a3283f"), .55), .45), inside = mat("#5e1220", .7), teeth = mat("#ffffff", .3), tongue = mat("#d9606f", .5);
  const mouths = { calm: group(head), smile: group(head), open: group(head), round: group(head) };
  lock([on(-.13, -.375, .002), on(0, -.395, .003), on(.13, -.375, .002)], (t) => .0085 * sqrt(max(0, sin(PI * t))) + .0015, lip, mouths.calm);
  lock([on(-.27, -.32, .002), on(-.15, -.395, .004), on(0, -.42, .005), on(.15, -.395, .004), on(.27, -.32, .002)], (t) => .009 * sqrt(max(0, sin(PI * t))) + .002, lip, mouths.smile);
  const grin = (lift, v0, v1, w = 1) => (u, v) => { const x = u * 2 - 1, top = -.33 - .035 * (1 - x * x), deep = .235 * sqrt(max(0, 1 - x * x)); return on(x * .27 * w, top - deep * (v0 + (v1 - v0) * v), lift); };
  patch(grin(.004, 0, 1), inside, mouths.open); patch(grin(.008, 0, .3, .95), teeth, mouths.open); patch(grin(.0075, .66, .98, .7), tongue, mouths.open);
  lock(Array.from({ length: 9 }, (_, i) => grin(.005, 0, 1)(i / 8, 1)), () => .006, lip, mouths.open);
  patch((u, v) => on(.085 * v * cos(u * 2 * PI), -.42 + .1 * v * sin(u * 2 * PI), .005), inside, mouths.round); lock(Array.from({ length: 13 }, (_, i) => on(.085 * cos(i * PI / 6), -.42 + .1 * sin(i * PI / 6), .004)), () => .0075, lip, mouths.round);
  const blush = [-1, 1].map((s) => { const m = new THREE.MeshBasicMaterial({ color: "#e2455f", transparent: true, opacity: .2, depthWrite: false, vertexColors: true }); const o = patch((u, v) => on(s * .66 + .17 * v * cos(u * 2 * PI), -.21 + .13 * v * sin(u * 2 * PI), .003), m, head, 28, 8); const col = []; for (let j = 0; j <= 8; j++) for (let i = 0; i <= 28; i++) col.push(1, 1, 1, 1 - smooth(0, 1, j / 8)); o.geometry.setAttribute("color", new THREE.Float32BufferAttribute(col, 4)); return m; });

  if (a.extra === 2 || a.extra === 3) {
    const bg = new THREE.SphereGeometry(1, 72, 52), bp = bg.attributes.position;
    for (let i = 0; i < bp.count; i++) {
      d.fromBufferAttribute(bp, i).normalize();
      const yaw = abs(atan2(d.x, d.z)), pitch = asin(max(-1, min(1, d.y)));
      const top = -.3 + .32 * smooth(.45, 1.15, yaw), k = (1 - smooth(top - .07, top + .02, pitch)) * (1 - smooth(1.3, 1.5, yaw)) * smooth(-1.4, -1.1, pitch);
      const gap = exp(-((yaw / .3) ** 4) - (((pitch + .42) / .125) ** 4)); // room for the mouth
      const v = skull(d).multiplyScalar(.93 + (.07 + .085) * k * (1 - gap)).addScaledVector(d, .003 * k * sin(yaw * 40 + pitch * 30)); bp.setXYZ(i, v.x, v.y, v.z);
    }
    bg.computeVertexNormals(); mesh(bg, hairM, head);
    for (const s of [-1, 1]) lock([on(0, -.225, .012), on(s * .16, -.25, .016), on(s * .33, -.35, .01)], (t) => .019 * (1 - t * .6), hairM, head);
  }
  if (a.extra === 1 || a.extra === 3) {
    const f = mat("#23263b", .35, { metalness: .3 }), glass = new THREE.MeshStandardMaterial({ color: "#dff1ff", transparent: true, opacity: .16, roughness: .1, depthWrite: false });
    for (const s of [-1, 1]) { const at = on(s * .37, .02, .038), r = group(head, at.x, at.y, at.z); r.rotation.y = s * .2; mesh(new THREE.TorusGeometry(.088, .0095, 10, 40), f, r); const l = mesh(new THREE.CircleGeometry(.086, 32), glass, r); l.castShadow = false; lock([V(s * .185, .02, .215), V(s * .25, .02, .13), V(s * .278, .0, -.02)], () => .0085, f, head); }
    lock([V(-.022, .02, .3), V(0, .03, .306), V(.022, .02, .3)], () => .008, f, head);
  }
  if (a.extra === 4) { const q = on(0, .3, .003); ball(.015, mat("#b3122e", .4), head, q.x, q.y, q.z, 1, 1, .4); }
  if (a.extra === 4 || a.extra === 5) for (const s of [-1, 1]) { const gold = mat("#f2b632", .25, { metalness: .6 }); ball(.016, gold, head, s * .29, -.085, .005); ball(.021, gold, head, s * .292, -.125, .005, 1, 1.3, 1); }
  hair(a.hair, hairM, mat("#ffc83d", .5), head);
  return { head, eyes, brows, mouths, blush, skin };
}

/* ---------- body ---------- */
const HIP = .82;
export function build(avatar, slot, steps = 0) {
  const a = { skin: 2, hair: 0, color: 0, extra: 0, outfit: 0, ...avatar }, root = new THREE.Group(), body = group(root), hips = group(body, 0, HIP, 0), spine = group(hips);
  const cloth = mat(MAIN[slot], .85), trim = mat(DARK[slot], .85), gold = mat("#f2b632", .35, { metalness: .5 });
  const neck = group(spine, 0, .535, 0), H = buildHead(a, neck), skin = H.skin;
  const o = a.outfit, denim = mat(o === 2 ? "#f1e6d2" : "#2d3a63", .9), sole = mat("#ffffff", .6), shoe = mat(o === 2 ? "#7a4a2a" : o === 3 ? "#f2b632" : "#f4f6fb", .6);
  lock([V(0, -.08, 0), V(0, .02, .004), V(0, .13, .01)], () => .073, skin, neck);

  if (o === 3) lathe([[.0, .5], [.11, .5], [.165, .44], [.17, .34], [.15, .2], [.165, .08], [.235, -.12], [.31, -.31], [.3, -.315], [.0, -.2]], cloth, spine, .8);
  else if (o === 2) lathe([[.0, .53], [.085, .525], [.165, .455], [.185, .34], [.175, .15], [.19, 0], [.215, -.2], [.23, -.33], [.22, -.335], [0, -.25]], cloth, spine);
  else lathe([[.0, .53], [.08, .53], [.165, .46], [.187, .35], [.18, .18], [.19, .02], o === 1 ? [.185, -.05] : [.192, -.07], [.17, -.075], [0, -.05]], cloth, spine);
  if (o !== 3) { const c = mesh(new THREE.TorusGeometry(.082, .015, 10, 32), trim, spine, 0, .522, .004); c.rotation.x = PI / 2 + .12; c.scale.y = .92; }
  if (o === 0) { const heart = badge(.05); const h = mesh(heart, mat("#ffc83d", .5), spine, 0, .29, .143); h.rotation.x = -.02; }
  if (o === 1) {
    const hood = mesh(new THREE.TorusGeometry(.125, .05, 12, 32, PI * 1.35), cloth, spine, 0, .5, -.025); hood.rotation.set(-PI / 2 - .2, 0, -PI * .175 + PI);
    hood.rotation.set(PI / 2 + .25, 0, PI + -.55); hood.scale.set(1, .95, 1);
    const w = mesh(new THREE.TorusGeometry(.18, .02, 10, 40), trim, spine, 0, -.05, 0); w.rotation.x = PI / 2; w.scale.y = .74;
    for (const s of [-1, 1]) { lock([V(s * .04, .5, .1), V(s * .045, .42, .142), V(s * .045, .34, .148)], () => .006, sole, spine); lock([V(s * .13, .02, .112), V(s * .09, .13, .13), V(s * .02, .14, .142)], () => .006, trim, spine); }
  }
  if (o === 2) { lock([V(0, .5, .083), V(0, .4, .133), V(0, .24, .137)], () => .017, gold, spine, .5); for (let i = 0; i < 3; i++) ball(.009, sole, spine, 0, .43 - i * .07, .148); const h = mesh(new THREE.TorusGeometry(.228, .008, 8, 48), gold, spine, 0, -.315, 0); h.rotation.x = PI / 2; h.scale.y = .74; }
  if (o === 3) { const b = mesh(new THREE.TorusGeometry(.153, .017, 10, 44), gold, spine, 0, .19, 0); b.rotation.x = PI / 2; b.scale.y = .82; const h = mesh(new THREE.TorusGeometry(.303, .009, 8, 48), sole, spine, 0, -.305, 0); h.rotation.x = PI / 2; h.scale.y = .8; }
  if (o !== 3) ball(.176, denim, hips, 0, -.05, 0, 1, .62, .74);

  const arms = [-1, 1].map((s) => {
    const shoulder = group(spine, s * .178, .425, 0), long = o === 1 || o === 2, r = .055;
    const cap = (rad, len, m, p, y) => mesh(new THREE.CapsuleGeometry(rad, len, 8, 20), m, p, 0, y, 0);
    cap(long ? .062 : .05, .22, long ? cloth : skin, shoulder, -.11);
    if (!long) { const sl = mesh(new THREE.CylinderGeometry(.062, .08, o === 3 ? .1 : .15, 24, 1, true), cloth, shoulder, 0, o === 3 ? -.05 : -.075, 0); sl.material = cloth.clone(); sl.material.side = THREE.DoubleSide; ball(.063, cloth, shoulder, 0, 0, 0); }
    const elbow = group(shoulder, 0, -.235, 0);
    cap(long ? .055 : .044, .18, long ? cloth : skin, elbow, -.095);
    if (long) { const c = mesh(new THREE.TorusGeometry(.048, .014, 8, 24), o === 2 ? gold : trim, elbow, 0, -.195, 0); c.rotation.x = PI / 2; }
    const hand = group(elbow, 0, -.245, 0);
    ball(.05, skin, hand, 0, -.012, 0, .72, 1.02, .95);
    for (let i = 0; i < 4; i++) lock([V(0, -.035, -.03 + i * .02), V(-s * .006, -.075, -.032 + i * .021), V(-s * .022, -.1 + abs(i - 1.4) * .006, -.03 + i * .02)], () => .0135, skin, hand);
    lock([V(-s * .012, .005, .035), V(-s * .024, -.028, .056), V(-s * .03, -.055, .056)], () => .0145, skin, hand);
    return { s, shoulder, elbow, hand, r };
  });
  const legs = [-1, 1].map((s) => {
    const hip = group(hips, s * .088, -.05, 0), bare = o === 3, m = bare ? skin : denim;
    mesh(new THREE.CapsuleGeometry(bare ? .06 : .08, .27, 8, 22), m, hip, 0, -.17, 0);
    const knee = group(hip, 0, -.345, 0);
    mesh(new THREE.CapsuleGeometry(bare ? .056 : .076, .24, 8, 22), m, knee, 0, -.145, 0);
    if (!bare) { const c = mesh(new THREE.TorusGeometry(.066, .013, 8, 26), o === 2 ? gold : mat("#46558a", .9), knee, 0, -.29, 0); c.rotation.x = PI / 2; }
    const foot = group(knee, 0, -.345, 0);
    ball(.078, shoe, foot, 0, -.018, .045, .95, .72, 1.6); ball(.08, sole, foot, 0, -.056, .045, .98, .28, 1.6);
    if (o < 2) for (let i = 0; i < 2; i++) lock([V(-.035, .026 - i * .012, .07 + i * .035), V(0, .042 - i * .014, .075 + i * .035), V(.035, .026 - i * .012, .07 + i * .035)], () => .006, trim, foot);
    return { s, hip, knee, foot };
  });

  /* things to hold */
  const props = { book: group(spine, 0, .36, .385), bottle: group(neck), love: group(spine, 0, .27, .36) };
  mesh(badge(.13), mat("#e0315f", .35), props.love);
  const cover = mat(DARK[1 - slot], .6), paper = mat("#fffaf0", .8);
  for (const s of [-1, 1]) { const page = group(props.book); page.rotation.y = s * .28; const c = mesh(new THREE.BoxGeometry(.165, .235, .014), cover, page, s * .083, 0, 0); c.castShadow = true; mesh(new THREE.BoxGeometry(.152, .216, .024), paper, page, s * .08, 0, -.014); }
  props.book.rotation.x = -.5;
  const glass = new THREE.MeshStandardMaterial({ color: "#8fd0f5", transparent: true, opacity: .55, roughness: .1 }), wet = mat("#2f8fd8", .2);
  const bt = props.bottle; mesh(new THREE.CapsuleGeometry(.043, .15, 8, 22), glass, bt); mesh(new THREE.CapsuleGeometry(.036, .09, 8, 20), wet, bt, 0, -.03, 0); mesh(new THREE.CylinderGeometry(.021, .026, .05, 18), glass, bt, 0, .13, 0); mesh(new THREE.TorusGeometry(.024, .007, 8, 20), mat("#3d3a78"), bt, 0, .115, 0).rotation.x = PI / 2;
  const hearts = Array.from({ length: 5 }, (_, i) => { const h = mesh(badge(.075), mat(i % 2 ? "#ff6f91" : "#e0315f", .4), root, 0, 0, 0); h.castShadow = false; return h; });
  const zs = Array.from({ length: 3 }, () => { const z = group(root), m = mat("#6e6ac4", .6); lock([V(-.04, .045, 0), V(.04, .045, 0)], () => .011, m, z); lock([V(.04, .045, 0), V(-.04, -.045, 0)], () => .011, m, z); lock([V(-.04, -.045, 0), V(.04, -.045, 0)], () => .011, m, z); return z; });
  for (const p of [...Object.values(props), ...hearts, ...zs]) p.scale.setScalar(.0001);

  /* earned by walking the path */
  if (steps >= 3) { const m = mat("#ffc83d", .95), t = mesh(new THREE.TorusGeometry(.108, .042, 12, 36), m, spine, 0, .54, .012); t.rotation.x = PI / 2 + .12; lock([V(.07, .52, .1), V(.095, .42, .155), V(.09, .27, .16)], (q) => .034 + .012 * q, m, spine, .45); }
  if (steps >= 10) { lock([V(-.08, .5, .075), V(-.05, .4, .14), V(-.012, .27, .158)], () => .008, trim, spine); lock([V(.08, .5, .075), V(.05, .4, .14), V(.012, .27, .158)], () => .008, trim, spine); const d = mesh(new THREE.CylinderGeometry(.045, .045, .014, 32), gold, spine, 0, .225, .165); d.rotation.x = PI / 2; mesh(badge(.022), trim, spine, 0, .225, .172); }
  if (steps >= 25) { const m = mat("#2f8364", .9), dk = mat("#1f5f48", .9); ball(.17, m, spine, 0, .27, -.21, 1, 1.25, .66); ball(.1, dk, spine, 0, .17, -.315, 1.1, .75, .5); for (const s of [-1, 1]) lock([V(s * .11, .46, -.1), V(s * .125, .5, .01), V(s * .13, .37, .118), V(s * .15, .16, .1), V(s * .13, .1, -.08)], () => .016, dk, spine); const r = mesh(new THREE.CapsuleGeometry(.05, .22, 8, 18), mat("#ffc83d", .9), spine, 0, .51, -.2); r.rotation.z = PI / 2; }
  if (steps >= 60) { const c = group(H.head, 0, .3, -.01); c.rotation.x = -.1; const g = new THREE.CylinderGeometry(.15, .135, .07, 40, 1, true); mesh(g, mat("#f2b632", .25, { metalness: .6, side: THREE.DoubleSide }), c); for (let i = 0; i < 7; i++) { const t = i / 7 * 2 * PI; const k = mesh(new THREE.ConeGeometry(.034, .085, 14), gold, c, sin(t) * .145, .065, cos(t) * .145); ball(.015, i % 2 ? cloth : sole, c, sin(t) * .147, .112, cos(t) * .147); k.rotation.y = t; } }
  weld(root);
  return { root, body, hips, spine, neck, arms, legs, props, hearts, zs, H };
}
function badge(r) { const s = new THREE.Shape(); s.moveTo(0, -r); s.bezierCurveTo(-r * 1.5, -r * .1, -r * .95, r * 1.05, 0, r * .4); s.bezierCurveTo(r * .95, r * 1.05, r * 1.5, -r * .1, 0, -r); const g = new THREE.ExtrudeGeometry(s, { depth: r * .25, bevelSize: r * .12, bevelThickness: r * .12, bevelSegments: 3 }); g.translate(0, 0, -r * .12); return g; }

/* ---------- acting ---------- */
// Angles for every joint. R is the character's right side (left on screen).
const REST = { y: 0, twist: 0, lean: 0, bow: 0, headX: 0, headY: 0, headZ: 0, Rf: .04, Ro: .16, Ri: .1, Re: .22, Rw: 0, Lf: .04, Lo: .16, Li: .1, Le: .22, Lw: 0, Rleg: 0, Lleg: 0, Rknee: 0, Lknee: 0, lid: -.72, low: .72, brow: 0, book: 0, bottle: 0, tip: 0, hearts: 0, zs: 0 };
const both = (f, o, i, e, w = 0) => ({ Rf: f, Ro: o, Ri: i, Re: e, Rw: w, Lf: f, Lo: o, Li: i, Le: e, Lw: w });
const HAPPY = { lid: -.5, low: .3, brow: .012 };
const ACTS = {
  idle: (t, mood) => mood === 0
    ? { headX: .13 + .03 * sin(t * .9), headZ: .07 * sin(t * .5), bow: .05, lid: -.12 + .12 * sin(t * .7), brow: -.008, mouth: "calm" }
    : { headZ: .045 * sin(t * .8), twist: .06 * sin(t * .6), Ro: .17 + .03 * sin(t * 1.6), Lo: .17 + .03 * sin(t * 1.6 + 1), ...(mood === 2 ? HAPPY : {}), mouth: mood === 2 ? "open" : "smile" },
  yawn: (t) => ({ headX: -.16, bow: -.05, Rf: 1.45, Ri: .8, Re: 1.7, lid: .7, brow: .02, mouth: "round" }),
  wave: (t) => ({ Lf: .1, Lo: 2.05, Le: .1, Lw: -.5 + .4 * sin(t * 9), headZ: -.1, lean: .04, ...HAPPY, mouth: "open" }),
  read: (t) => ({ ...both(.62, .06, .42, 1.42), book: 1, headX: .3, headY: .12 * sin(t * 1.7), bow: .03, lid: -.3, mouth: "smile" }),
  drink: (t) => { const sip = smooth(.5, 1.1, t); return { Rf: 1.05 + 1.0 * sip, Ro: -.2 - .1 * sip, Ri: 0, Re: .75 - .45 * sip, bottle: 1, tip: sip, headX: -.13 * sip, lid: sip > .5 ? .2 : -.6, mouth: sip > .5 ? "round" : "smile" }; },
  walk: (t) => { const s = sin(t * 7.5); return { y: .028 * abs(cos(t * 7.5)), Rleg: .55 * s, Lleg: -.55 * s, Rknee: .95 * max(0, -cos(t * 7.5)), Lknee: .95 * max(0, cos(t * 7.5)), Rf: -.6 * s, Lf: .6 * s, Re: 1.15, Le: 1.15, Ri: .15, Li: .15, twist: .09 * s, bow: .06, mouth: "smile" }; },
  calm: (t) => ({ ...both(.5, .1, .68, 1.88), headX: .06 + .02 * sin(t * 1.2), lid: .7, y: .012 * sin(t * 1.2), mouth: "smile" }),
  heart: (t) => ({ ...both(.66, .1, .42, 1.12), lean: .08 * sin(t * 4), headZ: .1 * sin(t * 4), hearts: 1, ...HAPPY, mouth: "open" }),
  sleep: (t) => ({ ...both(.8, .05, .64, 1.95), lean: .05, headZ: .3 + .02 * sin(t * 1.4), headX: .1, lid: .7, zs: 1, mouth: "calm" }),
  stretch: (t) => ({ ...both(.2, 2.5, 0, .05, -.35), lean: .28 * sin(t * 1.8), headZ: .1 * sin(t * 1.8), headX: -.08, lid: .2, mouth: "smile" }),
  cheer: (t) => { const j = abs(sin(t * 5.5)); return { ...both(.15, 2.35 + .2 * j, 0, .15, -.25), y: .17 * j, Rknee: .5 * j, Lknee: .5 * j, Rleg: .25 * j, Lleg: .25 * j, headX: -.1, ...HAPPY, mouth: "open" }; },
  dance: (t) => { const s = sin(t * 5), c = sin(t * 10); return { twist: .28 * s, lean: .1 * s, y: .03 * abs(c), Ro: 1.35 + .8 * s, Lo: 1.35 - .8 * s, Rw: -.9, Lw: -.9, Re: .3, Le: .3, Rleg: .16 * max(0, s), Lleg: .16 * max(0, -s), Rknee: .45 * max(0, s), Lknee: .45 * max(0, -s), headZ: -.14 * s, ...HAPPY, mouth: "open" }; },
};
const LENGTH = { yawn: 2.4, wave: 2.6, read: 4, drink: 3.4, walk: 3.6, calm: 4, heart: 3.6, sleep: 4, stretch: 3.6, cheer: 2.8, dance: 7 };

class Actor {
  constructor() { this.now = { ...REST }; this.look = { x: 0, y: 0 }; this.eye = { x: 0, y: 0 }; this.mood = 1; this.act = null; this.held = null; this.t0 = 0; this.blink = 2; this.idleNext = 7; }
  use(rig) { this.rig = rig; }
  play(name) { this.act = ACTS[name] ? name : "cheer"; this.t0 = null; }
  step(t, dt, snap = false) {
    if (this.act) { this.t0 ??= t; if (t - this.t0 > LENGTH[this.act]) { this.act = null; this.idleNext = t + 6; } }
    else if (!this.held && t > this.idleNext) { this.play(this.mood === 0 ? "yawn" : this.mood === 2 ? "dance" : "wave"); this.t0 = t; this.idleNext = t + 14; }
    const name = this.act || this.held || "idle", goal = { ...REST, ...ACTS[name](this.act ? t - this.t0 : t, this.mood) }, n = this.now, k = snap ? 1 : 1 - exp(-dt * 10);
    for (const key in REST) n[key] += (goal[key] - n[key]) * k;
    const { body, spine, neck, arms, legs, props, hearts, zs, H } = this.rig, breath = sin(t * 1.9);
    body.position.y = n.y; body.rotation.y = n.twist; spine.rotation.set(n.bow, 0, n.lean); spine.scale.set(1 + .006 * breath, 1 + .004 * breath, 1 + .012 * breath);
    const free = goal.lid < 0 && !this.held && !["read", "drink"].includes(name);
    this.eye.x += ((free ? this.look.x : 0) - this.eye.x) * k * .7; this.eye.y += ((free ? this.look.y : name === "read" ? -.7 : 0) - this.eye.y) * k * .7;
    neck.rotation.set(n.headX - this.eye.y * .12 * (free ? 1 : 0), n.headY + this.eye.x * .35, n.headZ);
    arms.forEach((a, i) => { const p = i ? "L" : "R"; a.shoulder.rotation.set(-n[p + "f"], -a.s * n[p + "i"], a.s * n[p + "o"]); a.elbow.rotation.set(-n[p + "e"], 0, -a.s * n[p + "w"]); });
    legs.forEach((l, i) => { const p = i ? "L" : "R"; l.hip.rotation.x = -n[p + "leg"]; l.knee.rotation.x = n[p + "knee"]; l.foot.rotation.x = -n[p + "knee"] * .2; });
    if (t > this.blink) this.blink = t + 2.2 + (sin(t * 91) + 1) * 1.6;
    const shut = !snap && this.blink - t < .13 ? .72 : n.lid;
    H.eyes.forEach((e) => { e.upper.rotation.x = shut; e.lower.rotation.x = n.low; e.look.visible = shut < .3; e.glints[0].visible = shut < -.42; e.glints[1].visible = shut < -.3; e.look.position.set(this.eye.x * .014, this.eye.y * .012, 0); });
    H.brows.forEach((b) => { b.position.y = n.brow; });
    H.blush.forEach((b) => { b.opacity = this.mood ? .34 : .16; });
    for (const m in H.mouths) H.mouths[m].visible = m === (goal.mouth || "smile");
    props.book.scale.setScalar(max(.0001, n.book)); props.bottle.scale.setScalar(max(.0001, n.bottle)); props.love.scale.setScalar(max(.0001, n.hearts * (1 + .09 * sin(t * 6))));
    props.bottle.position.set(-.07 * (1 - n.tip), -.13 + .27 * n.tip, .37 + .075 * n.tip); props.bottle.rotation.set(-1.8 * n.tip, 0, 0);
    hearts.forEach((h, i) => { const p = (t * .45 + i / 5) % 1; h.position.set(sin(i * 2.4 + p * 3) * .42, 1.75 + p * .75, .25 + .1 * cos(i * 3)); h.rotation.y = sin(t * 2 + i) * .6; h.scale.setScalar(max(.0001, n.hearts * sin(p * PI))); });
    zs.forEach((z, i) => { const p = (t * .3 + i / 3) % 1; z.position.set(-.32 - p * .22, 1.85 + p * .5, .12); z.rotation.z = .2 * sin(t + i); z.scale.setScalar(max(.0001, n.zs * sin(p * PI) * (.7 + p))); });
  }
}
function lights(scene, shadows) {
  scene.add(new THREE.HemisphereLight("#f3f7ff", "#c9a98f", 1.75));
  const key = new THREE.DirectionalLight("#fff3df", 2.5); key.position.set(1.8, 3.6, 3.4); scene.add(key);
  if (shadows) { key.castShadow = true; key.shadow.mapSize.set(1024, 1024); Object.assign(key.shadow.camera, { left: -1.4, right: 1.4, top: 2.4, bottom: -1, near: .5, far: 9 }); key.shadow.radius = 5; key.shadow.normalBias = .02; }
  const rim = new THREE.DirectionalLight("#b9c8ff", 1.7); rim.position.set(-2.6, 2.4, -2.4); scene.add(rim);
}
function dispose(o) { o.traverse((m) => { if (m.isMesh) { m.geometry.dispose(); m.material.dispose(); } }); }
function renderer(canvas, shadows) {
  const r = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true }); r.setClearColor(0, 0);
  r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = .95; r.shadowMap.enabled = shadows; return r;
}

/* ---------- live stage ---------- */
export class Stage {
  constructor(canvas) {
    this.canvas = canvas; this.r = renderer(canvas, true); this.scene = new THREE.Scene(); lights(this.scene, true);
    this.cam = new THREE.PerspectiveCamera(25, 1, .1, 20); this.actor = new Actor(); this.turn = 0; this.spin = 0; this.key = ""; this.seen = true;
    this.calm = matchMedia("(prefers-reduced-motion: reduce)");
    this.island(); this.pivot = group(this.scene);
    new ResizeObserver(() => this.resize()).observe(canvas);
    new IntersectionObserver(([e]) => { this.seen = e.isIntersecting; this.wake(); }).observe(canvas);
    document.addEventListener("visibilitychange", () => this.wake());
    let grab = null, moved = 0;
    canvas.addEventListener("pointerdown", (e) => { grab = e.clientX; moved = 0; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener("pointermove", (e) => {
      const b = canvas.getBoundingClientRect(); this.actor.look = { x: ((e.clientX - b.left) / b.width) * 2 - 1, y: 1 - ((e.clientY - b.top) / b.height) * 2 };
      if (grab !== null) { this.spin = (e.clientX - grab) * .012; this.turn += this.spin; moved += abs(e.clientX - grab); grab = e.clientX; this.wake(); }
    });
    const drop = () => { if (grab !== null && moved < 6) this.play("wave"); grab = null; };
    canvas.addEventListener("pointerup", drop); canvas.addEventListener("pointercancel", () => { grab = null; });
    canvas.addEventListener("pointerleave", () => { this.actor.look = { x: 0, y: 0 }; });
    this.grabbed = () => grab !== null; this.resize();
  }
  island() {
    const g = group(this.scene), grass = mat("#3a9474", .95), soil = mat("#8a6246", 1), stone = mat("#f7dfae", .95), stem = mat("#2f8364"), heart = mat("#f2b632"), petals = ["#ffffff", "#fbb6c8", "#ffc83d"].map((c) => mat(c));
    mesh(new THREE.CylinderGeometry(.86, .8, .1, 64), grass, g, 0, -.05, 0); mesh(new THREE.CylinderGeometry(.8, .5, .26, 48), soil, g, 0, -.23, 0);
    for (let i = 0; i < 5; i++) { const s = ball(.12, stone, g, -.1 + .12 * sin(i * 1.7), .0, .72 - i * .33, 1.2, .1, .75); s.castShadow = false; }
    for (let i = 0; i < 13; i++) { const a = i * 2.4 + .4, r = .52 + .25 * abs(sin(i * 5.1)), x = sin(a) * r, z = cos(a) * r; if (abs(x) < .26 && z > 0) continue; const f = { add: (o) => { o.position.x += x; o.position.z += z; g.add(o); } }; mesh(new THREE.CylinderGeometry(.005, .006, .09, 6), stem, f, 0, .045, 0); const m = petals[i % 3]; for (let k = 0; k < 5; k++) ball(.016, m, f, sin(k * 1.257) * .02, .095, cos(k * 1.257) * .02, 1, .6, 1); ball(.012, heart, f, 0, .102, 0); }
    weld(this.scene);
  }
  resize() { const w = this.canvas.clientWidth, h = this.canvas.clientHeight; if (!w || !h) return; this.r.setPixelRatio(min(1.75, devicePixelRatio)); this.r.setSize(w, h, false); this.cam.aspect = w / h; const far = max(6.1, 4.1 / (w / h)); this.cam.position.set(0, 1.35, far); this.cam.lookAt(0, .97, 0); this.cam.updateProjectionMatrix(); this.draw(); this.wake(); }
  set(avatar, slot, mood, steps) {
    const gear = GEAR.filter((g) => steps >= g.at).length, key = JSON.stringify([avatar, slot, gear]);
    if (key !== this.key) { if (this.rig) { this.pivot.remove(this.rig.root); dispose(this.rig.root); } this.key = key; this.rig = build(avatar, slot, steps); this.pivot.add(this.rig.root); this.actor.use(this.rig); this.turn = 0; }
    this.actor.mood = mood; if (this.calm.matches) this.still(); this.wake();
  }
  play(name) { this.actor.play(name); if (this.calm.matches) this.still(name); this.wake(); }
  hold(name) { if (this.actor.held !== (name || null)) { this.actor.held = name || null; if (this.calm.matches) this.still(); } }
  still() { if (!this.rig) return; const a = this.actor; a.act = null; a.idleNext = Infinity; a.step(1.3, 0, true); this.draw(); }
  draw() { if (this.rig) { this.pivot.rotation.y = this.turn; this.r.render(this.scene, this.cam); } }
  wake() {
    if (this.raf || !this.rig) return;
    if (this.calm.matches) { this.draw(); return; }
    let last = performance.now();
    const loop = (ms) => {
      this.raf = 0; if (!this.seen || document.hidden || this.calm.matches) return;
      const dt = min(.05, (ms - last) / 1000); last = ms; this.time = (this.time || 0) + dt;
      if (!this.grabbed()) { this.spin *= .92; this.turn += this.spin; const home = Math.round(this.turn / (2 * PI)) * 2 * PI; if (abs(this.spin) < .002) this.turn += (home - this.turn) * min(1, dt * 1.6); }
      this.actor.step(this.time, dt); this.draw(); this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }
}

/* ---------- still pictures, for the path, tabs and pop-ups ---------- */
let photo;
const album = new Map();
export function picture(avatar, slot, mood, steps, shot = "full", act = null) {
  const gear = GEAR.filter((g) => steps >= g.at).length, key = JSON.stringify([avatar, slot, mood, gear, shot, act]);
  if (album.has(key)) return album.get(key);
  if (!photo) { photo = { r: renderer(document.createElement("canvas"), false), scene: new THREE.Scene(), actor: new Actor() }; lights(photo.scene, false); }
  const { r, scene, actor } = photo, rig = build(avatar, slot, steps), head = shot === "head";
  const cam = head ? new THREE.PerspectiveCamera(17, 1, .1, 20) : new THREE.PerspectiveCamera(15, 1.4 / 2.3, .1, 20);
  if (head) { cam.position.set(0, 1.72, 3.35); cam.lookAt(0, 1.6, 0); r.setSize(256, 256, false); } else { cam.position.set(0, 1.3, 8.8); cam.lookAt(0, 1.06, 0); r.setSize(280, 460, false); }
  scene.add(rig.root); rig.root.rotation.y = head ? 0 : slot ? -.22 : .22;
  Object.assign(actor, { mood, act: null, held: act, idleNext: Infinity, eye: { x: 0, y: 0 } }); actor.use(rig); actor.step(1.3, 0, true);
  r.render(scene, cam); const url = r.domElement.toDataURL("image/png");
  scene.remove(rig.root); dispose(rig.root);
  if (album.size > 60) album.delete(album.keys().next().value);
  album.set(key, url); return url;
}
