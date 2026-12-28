// The 3D character. Everything is modelled in code, so there are no model files to load.
// Build with: npm run build  (writes public/character.js)
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const SKIN = ["#f0c3a2", "#dda47c", "#bf8259", "#98603e", "#6b412a"];
const HAIR = ["#1c1418", "#3a221a", "#6a3d24", "#a8743c", "#8b8893"];
const MAIN = ["#d0325a", "#1769aa"], DARK = ["#9c1f41", "#0e4a7c"];
export const OUTFITS = ["T-shirt", "Hoodie", "Kurta", "Dress", "Jacket", "Saree"];
export const GEAR = [{ at: 3, name: "a cosy scarf" }, { at: 10, name: "a gold medal" }, { at: 25, name: "an explorer's backpack" }, { at: 60, name: "a crown" }];
// Things that appear on the island as the days add up. Flowers arrive one a day.
export const GROWS = [{ at: 5, name: "a lantern" }, { at: 15, name: "a blossom tree" }, { at: 40, name: "a bench for two" }];

const { sin, cos, abs, PI, exp, max, min, sqrt, atan2, asin } = Math;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const smooth = (a, b, x) => { const t = max(0, min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mat = (color, rough = .7, more = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, ...more });
const soft = (color, rough, sheen, more = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: rough, sheen: 1, sheenRoughness: .5, sheenColor: new THREE.Color(sheen), ...more });
// Small painted textures: hair strands, woven cloth, irises.
const paints = {};
function paint(name, w, h, draw) {
  if (paints[name]) return paints[name];
  const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return (paints[name] = t);
}
const noise = (i) => { const x = sin(i * 127.1) * 43758.5453; return x - Math.floor(x); };
const strands = () => paint("strands", 64, 256, (g, w, h) => { for (let y = 0; y < h; y++) { const v = 120 + 135 * (.55 * noise(y) + .45 * noise((y >> 2) + 900)); g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(0, y, w, 1); } });
const weave = () => paint("weave", 64, 64, (g, w, h) => { for (let y = 0; y < h; y += 4) for (let x = 0; x < w; x += 4) { const v = ((x + y) / 4) % 2 ? 210 : 120; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x, y, 4, 4); g.fillStyle = "rgba(255,255,255,.35)"; g.fillRect(x + 1, y + 1, 2, 2); } });
const iris = () => { const t = paint("iris", 256, 256, (g) => {
  g.fillStyle = "#1d0f0a"; g.fillRect(0, 0, 256, 256); g.translate(128, 128);
  const r = g.createRadialGradient(0, 0, 30, 0, 0, 124); r.addColorStop(0, "#c98343"); r.addColorStop(.45, "#8a4f2a"); r.addColorStop(.82, "#4d2816"); r.addColorStop(1, "#1d0f0a"); g.fillStyle = r; g.beginPath(); g.arc(0, 0, 122, 0, 7); g.fill();
  for (let i = 0; i < 150; i++) { g.save(); g.rotate(i * .0419 + noise(i) * .04); g.strokeStyle = i % 3 ? "rgba(255,190,110,.2)" : "rgba(30,12,6,.4)"; g.lineWidth = 1 + 2 * noise(i + 50); g.beginPath(); g.moveTo(0, 48); g.lineTo(0, 78 + 34 * noise(i + 9)); g.stroke(); g.restore(); }
  g.fillStyle = "#0c0605"; g.beginPath(); g.arc(0, 0, 56, 0, 7); g.fill();
}); t.colorSpace = THREE.SRGBColorSpace; return t; };
const clothOf = (color, more = {}) => { const m = soft(color, .82, new THREE.Color(color).lerp(new THREE.Color("#fff"), .35).multiplyScalar(.5), { bumpMap: weave(), bumpScale: .6, side: THREE.DoubleSide, ...more }); m.userData.uv = true; return m; };
function mesh(geo, material, parent, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, material); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); return m;
}
const ball = (r, m, p, x, y, z, sx = 1, sy = 1, sz = 1) => { const o = mesh(new THREE.SphereGeometry(r, ...(r < .02 ? [8, 5] : r < .03 ? [10, 7] : r < .07 ? [14, 10] : [20, 14])), m, p, x, y, z); o.scale.set(sx, sy, sz); return o; };
const group = (p, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); p.add(g); return g; };
// Join parts that never move against each other, so phones have far less to draw.
function weld(root) {
  root.traverse((g) => {
    if (g.isMesh || g.isPoints) return;
    const sets = new Map();
    for (const c of g.children) if (c.isMesh && !c.isSkinnedMesh && c.name !== "live" && !c.children.length && !c.geometry.attributes.color) { const k = `${c.material.uuid}${c.castShadow}`; sets.set(k, [...(sets.get(k) || []), c]); }
    for (const list of sets.values()) {
      if (list.length < 2) continue;
      const parts = list.map((c) => {
        c.updateMatrix(); const geo = c.geometry; if (!c.material.userData.uv) geo.deleteAttribute("uv"); geo.applyMatrix4(c.matrix);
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
  const curve = new THREE.CatmullRomCurve3(points), n = points.length > 6 ? 16 : 11, k = 6;
  const geo = new THREE.TubeGeometry(curve, n, 1, k, false), p = geo.attributes.position, c = V(), v = V();
  for (let i = 0; i <= n; i++) {
    curve.getPointAt(i / n, c);
    for (let j = 0; j <= k; j++) { const q = i * (k + 1) + j; v.fromBufferAttribute(p, q).sub(c).multiplyScalar(radius(i / n)); v.z *= flat; v.add(c); p.setXYZ(q, v.x, v.y, v.z); }
  }
  geo.computeVertexNormals();
  return mesh(geo, m, parent);
}

/* ---------- one continuous skin over the skeleton ---------- */
// Each piece is modelled in the resting pose and every point is tied to nearby bones, so limbs bend without seams.
class Suit {
  constructor(bones) { this.names = Object.keys(bones); this.bones = Object.values(bones); this.parts = new Map(); }
  add(geo, material, weigh) {
    const p = geo.attributes.position, idx = [], wts = [];
    for (let i = 0; i < p.count; i++) {
      const w = Object.entries(weigh(p.getX(i), p.getY(i), p.getZ(i))).filter((e) => e[1] > .001).sort((a, b) => b[1] - a[1]).slice(0, 4), sum = w.reduce((n, e) => n + e[1], 0);
      for (let k = 0; k < 4; k++) { idx.push(w[k] ? this.names.indexOf(w[k][0]) : 0); wts.push(w[k] ? w[k][1] / sum : 0); }
    }
    geo.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(idx, 4)); geo.setAttribute("skinWeight", new THREE.Float32BufferAttribute(wts, 4));
    this.parts.set(material, [...(this.parts.get(material) || []), geo]);
  }
  sew(root) {
    root.updateMatrixWorld(true); const skeleton = new THREE.Skeleton(this.bones);
    for (const [material, geos] of this.parts) { const m = new THREE.SkinnedMesh(mergeGeometries(geos), material); geos.forEach((g) => g.dispose()); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; root.add(m); m.bind(skeleton, root.matrixWorld); }
    return skeleton;
  }
}
// radius(t, angle) shapes each ring; squash flattens it.
function tube(points, radius, { n = 26, k = 16, squash = [1, 1, 1], uv = [6, 3] } = {}) {
  const curve = new THREE.CatmullRomCurve3(points), geo = new THREE.TubeGeometry(curve, n, 1, k, false), p = geo.attributes.position, t = geo.attributes.uv, c = V(), v = V();
  for (let i = 0; i <= n; i++) { curve.getPointAt(i / n, c); for (let j = 0; j <= k; j++) { const q = i * (k + 1) + j; v.fromBufferAttribute(p, q).sub(c).multiplyScalar(radius(i / n, j / k * 2 * PI)); v.set(v.x * squash[0], v.y * squash[1], v.z * squash[2]).add(c); p.setXYZ(q, v.x, v.y, v.z); t.setXY(q, i / n * uv[0], j / k * uv[1]); } }
  geo.computeVertexNormals(); return geo;
}
const tip = (r, end = .8) => (t) => r * sqrt(max(.0004, 1 - max(0, (t - end) / (1 - end)) ** 2)) * (t < .08 ? .6 + t * 5 : 1);
function gown(pts, { depth = .74, fold = () => 0, gap = 0, seg = 56 } = {}) {
  const line = new THREE.SplineCurve([...pts].reverse().map(([r, y]) => new THREE.Vector2(r, y))).getPoints(44), geo = new THREE.LatheGeometry(line, seg, gap, 2 * PI - 2 * gap), p = geo.attributes.position, t = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = Math.hypot(x, z) || 1, k = 1 + fold(atan2(x, z), y) / r; p.setXYZ(i, x * k, y, z * k * depth); t.setXY(i, t.getX(i) * 14, t.getY(i) * 9); }
  geo.computeVertexNormals(); return geo;
}

/* ---------- head ---------- */
// One function describes the skull; features and hair are all laid onto it.
const dir = (yaw, pitch) => V(sin(yaw) * cos(pitch), sin(pitch), cos(yaw) * cos(pitch));
function skull(d) {
  const low = max(0, -d.y), front = max(0, d.z);
  let x = d.x * .262, y = d.y * .3, z = d.z * .262;
  x *= 1 - .2 * low ** 2.2; y *= 1 - .05 * low; z *= 1 - .08 * low; z += .035 * low * front;
  const near = (yaw, pitch, w) => exp(-d.distanceToSquared(dir(yaw, pitch)) * w);
  const bump = .014 * (near(.62, -.25, 9) + near(-.62, -.25, 9)) - .012 * (near(.36, .04, 16) + near(-.36, .04, 16)) + .012 * near(0, -.92, 14)
    + (d.z > .7 ? .012 * near(0, .06, 70) + .02 * near(0, -.07, 60) + .036 * near(0, -.185, 95) + .013 * (near(.105, -.215, 190) + near(-.105, -.215, 190)) - .006 * near(0, -.3, 90) : 0);
  return V(x, y, z).addScaledVector(d, bump);
}
const on = (yaw, pitch, lift = 0) => { const d = dir(yaw, pitch); return skull(d).addScaledVector(d, lift); };
function patch(fn, m, parent, nu = 24, nv = 10) { // a sticker that follows the face
  const pos = [], idx = [], uv = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = fn(i / nu, j / nv); pos.push(p.x, p.y, p.z); uv.push(j / nv, i / nu * 2); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const o = mesh(g, m, parent); o.castShadow = false; return o;
}
function hairShell(m, parent, { front, temple = .02, nape = -.62, thick, ripple = .006, part = 0 }) {
  const g = new THREE.SphereGeometry(1, 96, 46), p = g.attributes.position, d = V();
  for (let i = 0; i < p.count; i++) {
    d.fromBufferAttribute(p, i).normalize();
    const yaw = atan2(d.x, d.z), pitch = asin(max(-1, min(1, d.y))), a = abs(yaw);
    let line = front + part * exp(-yaw * yaw * 9);
    line += (temple - line) * smooth(.62, 1.12, a);
    line += (nape - line) * smooth(1.45, 1.95, a);
    const k = smooth(line - .04, line + .13, pitch);
    const strands = ripple * k * (sin(yaw * 30 + pitch * 5) + .5 * sin(yaw * 53));
    const v = skull(d).multiplyScalar(.93 + (.07 + thick) * k).addScaledVector(d, strands);
    p.setXYZ(i, v.x, v.y, v.z); g.attributes.uv.setXY(i, pitch * .3, yaw * 1.3);
  }
  g.computeVertexNormals();
  return mesh(g, m, parent);
}
function hair(style, m, tie, head, sways) {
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
    for (let i = 0; i < 230; i++) { // real ringlets instead of beads
      const y = 1 - (i + .5) / 115, a = i * 2.39996, r = sqrt(max(0, 1 - y * y)), d = V(cos(a) * r, y, sin(a) * r), yaw = abs(atan2(d.x, d.z)), pitch = asin(y);
      if (pitch < (yaw < 1 ? .52 : yaw < 1.6 ? .12 : -.42)) continue;
      const side = V(0, 1, 0).cross(d).normalize(), up = d.clone().cross(side), at = skull(d), turn = noise(i) * 6, big = .026 + .012 * noise(i + 40);
      lock(Array.from({ length: 9 }, (_, j) => { const w = turn + j * 1.25, o = big * (1 - j * .045); return at.clone().addScaledVector(d, .012 + j * .0085).addScaledVector(side, cos(w) * o).addScaledVector(up, sin(w) * o - j * .002); }), (t) => .0155 * sqrt(max(.02, sin(PI * min(1, t * .9 + .1)))), m, head);
    }
  } else {
    hairShell(m, head, { front: .5, part: .26, temple: .02, thick: style === 3 || style === 6 ? .1 : .075, nape: -.5, ripple: .005 });
    for (const s of [-1, 1]) {
      lock([on(s * .03, .98, .02), on(s * .42, .72, .035), on(s * .82, .4, .035), on(s * 1.1, .02, .03), on(s * 1.22, -.3, .03)], (t) => .045 * sqrt(max(0, sin(PI * min(1, t * .8 + .15)))) + .002, m, head);
      lock([on(s * .08, 1.12, .02), on(s * .6, .92, .04), on(s * 1.05, .5, .035), on(s * 1.35, .05, .02)], (t) => .05 * sqrt(max(0, sin(PI * min(1, t * .85 + .12)))) + .002, m, head);
    }
    if (style === 3 || style === 6) {
      const wavy = style === 6, drape = group(head, 0, .17, 0); sways.push({ node: drape, hang: .55, give: .5 });
      const fall = (off) => (u, v) => {
        const a = 1.12 + u * (2 * PI - 2.24), wave = wavy ? .024 * sin(v * 17 + sin(a * 3) * 1.4) * smooth(.1, .4, v) : 0;
        const w = .84 + .16 * smooth(0, .16, v) - (wavy ? -.1 : .1) * smooth(.5, 1, v) + .05 * sin(v * PI), strand = .007 * sin(a * 24) + .008 * sin(a * 9 + v * 6) + wave;
        return V(sin(a) * (.285 * w + strand + off), -v * ((wavy ? .72 : .8) - .05 * abs(cos(a * 5))), cos(a) * (.262 * w + strand + off) - .02 * v);
      };
      patch(fall(0), m, drape, 96, 28).castShadow = true;
      patch(fall(-.05), m, drape, 40, 12);
      const bend = (y) => (wavy ? .02 * sin(y * 22) : 0);
      for (const s of [-1, 1]) for (const [k, r] of [[0, .052], [1, .036]]) lock([on(s * (1.15 + k * .1), .15, .03), V(s * .29, -.18, .07 - k * .04), V(s * (.285 + bend(.4)), -.4, .1 - k * .05), V(s * (.235 + bend(.6)), -.62 + k * .05, .12 - k * .05)].map((p) => p.sub(V(0, .17, 0))), (t) => r * sqrt(max(0, sin(PI * min(1, t * .85 + .15)))) + .002, m, drape);
    }
    if (style === 7) {
      const tail = group(head, 0, .17, -.27); sways.push({ node: tail, hang: .8, give: 1.3 });
      ball(.045, tie, tail, 0, 0, 0, 1, 1, .8);
      for (let i = 0; i < 11; i++) { const a = i * 2.4, q = .02 + .03 * noise(i), x = cos(a) * q, z = sin(a) * q * .8; lock([V(x * .4, 0, -.01), V(x, .035 + z, -.09), V(x * 1.6, -.12, -.15 + z), V(x * 1.9, -.34, -.12 + z), V(x * .9, -.5 - .05 * noise(i + 7), -.07 + z)], (t) => .034 * sqrt(max(0, sin(PI * min(1, t * .82 + .16)))) + .001, m, tail); }
    }
    if (style === 4) { ball(.125, m, head, 0, .36, -.12, 1.05, .9, 1); for (let i = 0; i < 7; i++) { const t = mesh(new THREE.TorusGeometry(.1, .032, 8, 26), m, head, 0, .36, -.12); t.rotation.set(PI / 2 + sin(i) * .35, i * .45, 0); } const b = mesh(new THREE.TorusGeometry(.08, .018, 8, 26), tie, head, 0, .275, -.1); b.rotation.x = PI / 2 - .25; }
    if (style === 5) {
      const c = new THREE.CatmullRomCurve3([V(.14, -.1, -.22), V(.27, -.24, -.08), V(.27, -.38, .11), V(.22, -.56, .19), V(.2, -.74, .19)]);
      let link = head, from = V(0, 0, 0);
      for (let i = 0; i < 15; i++) {
        const q = c.getPointAt(i / 14.5), side = i % 2 ? 1 : -1, r = .058 - i * .0018;
        if (i % 5 === 0) { link = group(link, q.x - from.x, q.y - from.y, q.z - from.z); from = q.clone(); sways.push({ node: link, hang: i ? 0 : .6, give: .6 + i * .05 }); }
        const o = q.clone().sub(from); // each plait crosses over the last
        lock([V(o.x - side * r * .75, o.y + r * .85, o.z - r * .2), V(o.x - side * r * .1, o.y + r * .45, o.z + r * .45), V(o.x + side * r * .6, o.y - r * .1, o.z + r * .25), V(o.x + side * r * .25, o.y - r * .95, o.z)], (t) => r * .74 * sqrt(max(0, sin(PI * min(1, t * .86 + .1)))) + .002, m, link);
      }
      const e = V(.2, -.75, .19).sub(from); ball(.03, tie, link, e.x, e.y, e.z, 1.2, .7, 1.2); ball(.034, m, link, e.x, e.y - .055, e.z, .8, 1.5, .8);
    }
  }
}
// A soft mouth: width, opening, smile and roundness all blend, so expressions flow into each other.
const MOUTHS = { calm: [.15, 0, .1, 0], smile: [.235, .07, 1.5, 0], open: [.27, 1, 1.1, 0], round: [.095, .62, 0, 1], smirk: [.19, .03, 1.2, 0], laugh: [.27, 1.25, 1.05, 0] };
function buildMouth(head, m) {
  const zero = () => V(0, 0, 0), parts = { inside: patch(zero, m.inside, head, 26, 8), teeth: patch(zero, m.teeth, head, 26, 5), tongue: patch(zero, m.tongue, head, 20, 5), top: patch(zero, m.lip, head, 30, 7), low: patch(zero, m.lip, head, 30, 7) };
  for (const k in parts) { parts[k].frustumCulled = false; parts[k].name = "live"; }
  let last = "";
  const lay = (o, nu, nv, fn) => { const p = o.geometry.attributes.position; for (let j = 0, q = 0; j <= nv; j++) for (let i = 0; i <= nu; i++, q++) { const v = fn(i / nu * 2 - 1, j / nv); p.setXYZ(q, v.x, v.y, v.z); } p.needsUpdate = true; o.geometry.computeVertexNormals(); };
  return (w, open, smile, round) => {
    const key = [w, open, smile, round].map((x) => x.toFixed(2)).join(); if (key === last) return; last = key;
    const o = max(.045, open), arc = (x) => sqrt(max(0, 1 - x * x)), mid = (x) => -.41 + smile * .075 * (x * x - .15), up = (x) => mid(x) + o * (.03 * (1 - round) + .12 * round) * arc(x), down = (x) => mid(x) - o * (.2 - .06 * round) * arc(x), big = open > .12;
    lay(parts.inside, 26, 8, (x, v) => on(x * w, up(x) + (down(x) - up(x)) * v, .003));
    parts.teeth.visible = big && round < .5; parts.tongue.visible = big;
    if (parts.teeth.visible) lay(parts.teeth, 26, 5, (x, v) => { x *= .93; return on(x * w, up(x) - (up(x) - down(x)) * .33 * v, .0045 + .003 * sin(PI * v)); });
    if (big) lay(parts.tongue, 20, 5, (x, v) => { x *= .66; const t = down(x), h = (up(x) - t) * .36 * arc(x); return on(x * w, t + h * v, .0045 + .004 * sin(PI * v)); });
    const full = 1 - .3 * min(1, open);
    lay(parts.top, 30, 7, (x, v) => on(x * w * 1.04, up(x) + full * .036 * arc(x) ** .8 * (1 - .28 * exp(-((x / .15) ** 2))) * v, .001 + .012 * arc(x) * sin(PI * (v * .85 + .15))));
    lay(parts.low, 30, 7, (x, v) => on(x * w * 1.04, down(x) - full * .05 * arc(x) * v, .001 + .015 * arc(x) * sin(PI * (v * .85 + .15))));
  };
}
function buildHead(a, parent) {
  const head = group(parent, 0, .3, .012), base = new THREE.Color(SKIN[a.skin] || SKIN[2]);
  const sways = [], glow = base.clone().lerp(new THREE.Color("#ff7a50"), .5).multiplyScalar(.42), skin = soft(base, .52, glow), face = soft(base, .5, glow, { vertexColors: true }), warm = mat(base.clone().lerp(new THREE.Color("#c2503c"), .16), .55), hairM = new THREE.MeshPhysicalMaterial({ color: HAIR[a.color] || HAIR[0], roughness: .42, side: THREE.DoubleSide, map: strands(), bumpMap: strands(), bumpScale: 1.2, sheen: .6, sheenRoughness: .35, sheenColor: new THREE.Color(HAIR[a.color] || HAIR[0]).lerp(new THREE.Color("#ffd9b0"), .35) }); hairM.userData.uv = true;
  // More points towards the front, where the detail is. Colour varies like real skin.
  const g = new THREE.SphereGeometry(1, 88, 72), p = g.attributes.position, d = V(), tint = [];
  for (let i = 0; i < p.count; i++) {
    d.fromBufferAttribute(p, i).normalize(); const flat = Math.hypot(d.x, d.z); let yaw = atan2(d.x, d.z); yaw -= .5 * sin(yaw); d.set(sin(yaw) * flat, d.y, cos(yaw) * flat);
    const v = skull(d); p.setXYZ(i, v.x, v.y, v.z);
    const at = (y, q, w) => exp(-d.distanceToSquared(dir(y, q)) * w), red = min(1, .75 * at(0, -.19, 45) + .5 * (at(.62, -.2, 10) + at(-.62, -.2, 10)) + .3 * at(0, -.8, 20)), dim = min(1, .8 * (at(.36, .06, 22) + at(-.36, .06, 22)) + .5 * at(0, -.29, 150) + .7 * smooth(-.75, -1, d.y));
    tint.push((1 + .05 * red) * (1 - .16 * dim), (1 - .13 * red) * (1 - .22 * dim), (1 - .13 * red) * (1 - .22 * dim));
  }
  g.setAttribute("color", new THREE.Float32BufferAttribute(tint, 3)); g.deleteAttribute("uv"); g.computeVertexNormals(); mesh(g, face, head);
  for (const s of [-1, 1]) {
    const e = group(head, s * .262, -.012, -.012); e.rotation.y = s * -.42; e.rotation.z = s * -.08;
    ball(.06, skin, e, 0, 0, 0, .42, 1.12, .8); ball(.034, warm, e, s * .014, -.006, .006, .45, 1.1, .75);
    lock([V(s * .012, -.03, .036), V(s * .018, .02, .046), V(s * .014, .06, .018), V(s * .01, .05, -.03), V(s * .006, -.01, -.042), V(s * .008, -.052, -.012)], (t) => .0115 - .003 * t, skin, e); ball(.018, skin, e, s * .008, -.056, .006, .7, 1, 1);
  }
  for (const s of [-1, 1]) { const q = on(s * .062, -.262, -.004); ball(.0095, mat(base.clone().multiplyScalar(.32), .8), head, q.x, q.y, q.z, 1.25, .6, .8); }

  const eyes = [-1, 1].map((s) => {
    const at = on(s * .36, .03, -.02), eye = group(head, at.x, at.y, at.z); eye.rotation.y = s * .2; eye.scale.set(1, 1.14, .58);
    ball(.062, new THREE.MeshPhysicalMaterial({ color: "#fbf7f4", roughness: .3, clearcoat: .8, clearcoatRoughness: .1 }), eye, 0, 0, 0);
    const look = group(eye, 0, 0, 0);
    const cap3 = new THREE.SphereGeometry(.0632, 36, 14, 0, PI * 2, 0, .72); cap3.rotateX(PI / 2); { const q = cap3.attributes.position, R = .0632 * sin(.72); for (let i = 0; i < q.count; i++) cap3.attributes.uv.setXY(i, .5 + q.getX(i) / R / 2, .5 + q.getY(i) / R / 2); }
    mesh(cap3, new THREE.MeshPhysicalMaterial({ map: iris(), roughness: .25, clearcoat: 1, clearcoatRoughness: .04 }), look).castShadow = false;
    const shine = new THREE.MeshBasicMaterial({ color: "#fff" }); const glints = [ball(.0098, shine, eye, .016, .02, .062), ball(.0045, shine, eye, -.017, -.016, .062)];
    const lidM = mat(base.clone().multiplyScalar(.93), .85), lash = mat("#1a1012", .6), cap = (top) => { const l = group(eye); mesh(new THREE.SphereGeometry(top ? .0665 : .0645, 28, 14, 0, PI * 2, top ? 0 : PI / 2, PI / 2), lidM, l); const rim = mesh(new THREE.TorusGeometry(.0665, top ? .0068 : .0025, 8, 36), top ? lash : warm, l); rim.rotation.x = PI / 2; return l; };
    const upper = cap(true), lower = cap(false);
    if (a.hair > 2) for (let i = 0; i < 6; i++) { const w = s * (-.55 + i * .33), l = 1.16 + i * .035; lock([V(sin(w) * .066, .002, cos(w) * .066), V(sin(w) * .066 * (l - .05), .006, cos(w) * .066 * (l - .02)), V(sin(w + s * .05) * .066 * l, .016 + i * .001, cos(w) * .066 * l)], (t) => .0042 * (1 - t) + .0006, lash, upper); }
    if (a.hair > 2) lock([V(s * .056, .004, .036), V(s * .078, .018, .03), V(s * .09, .032, .02)], (t) => .006 * (1 - t) + .001, lash, upper);
    return { look, upper, lower, glints };
  });
  const brows = [-1, 1].map((s) => { const b = group(head); lock([on(s * .16, .325, .008), on(s * .38, .375, .01), on(s * .6, .29, .006)], (t) => (a.hair > 2 ? .0115 : .0165) * sqrt(max(0, sin(PI * (t * .8 + .15)))) + .001, hairM, b); return b; });
  const lip = mat(base.clone().lerp(new THREE.Color("#a01f3b"), .62), .36), inside = mat("#4a0d1a", .8), teeth = mat("#fffdf8", .25), tongue = mat("#d9606f", .45);
  const mouth = buildMouth(head, { lip, inside, teeth, tongue });
  const blush = [-1, 1].map((s) => { const m = new THREE.MeshBasicMaterial({ color: "#e2455f", transparent: true, opacity: .2, depthWrite: false, vertexColors: true }); const o = patch((u, v) => on(s * .66 + .17 * v * cos(u * 2 * PI), -.21 + .13 * v * sin(u * 2 * PI), .003), m, head, 28, 8); const col = []; for (let j = 0; j <= 8; j++) for (let i = 0; i <= 28; i++) col.push(1, 1, 1, 1 - smooth(0, 1, j / 8)); o.geometry.setAttribute("color", new THREE.Float32BufferAttribute(col, 4)); return m; });

  if (a.extra === 2 || a.extra === 3) {
    const bg = new THREE.SphereGeometry(1, 64, 44), bp = bg.attributes.position;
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
  if (a.extra === 4 || a.extra === 5) for (const s of [-1, 1]) { const gold = mat("#f2b632", .25, { metalness: .6 }); ball(.013, gold, head, s * .283, -.078, .006); const drop = group(head, s * .287, -.085, .006); sways.push({ node: drop, hang: .9, give: 1.6 }); mesh(new THREE.TorusGeometry(.017, .0045, 8, 24), gold, drop, 0, -.02, 0); ball(.016, gold, drop, 0, -.052, 0, .9, 1.3, .9); }
  hair(a.hair, hairM, mat("#ffc83d", .5), head, sways);
  return { head, eyes, brows, mouth, blush, skin, sways, hairM };
}

/* ---------- body ---------- */
const HIP = .82;
export function build(avatar, slot, steps = 0) {
  const a = { skin: 2, hair: 0, color: 0, extra: 0, outfit: 0, ...avatar }, root = new THREE.Group(), body = group(root), hips = group(body, 0, HIP, 0), spine = group(hips);
  const cloth = clothOf(MAIN[slot]), trim = mat(DARK[slot], .85), gold = mat("#f2b632", .3, { metalness: .65 }), cream = mat("#fff6e6", .8);
  const neck = group(spine, 0, .535, 0), H = buildHead(a, neck), skin = H.skin, sways = H.sways, o = a.outfit;
  const denim = clothOf(["#2d3a63", "#2d3a63", "#f1e6d2", "#2d3a63", "#2b2f3d", "#2d3a63"][o] || "#2d3a63", { bumpScale: .9 }), sole = mat("#ffffff", .6), shoe = mat(o === 2 ? "#7a4a2a" : o === 3 || o === 5 ? "#f2b632" : "#f4f6fb", .5);

  /* skeleton */
  const arms = [-1, 1].map((s) => { const shoulder = group(spine, s * .178, .425, 0), elbow = group(shoulder, 0, -.235, 0), hand = group(elbow, 0, -.245, 0), curl = group(hand, 0, -.044, 0), curl2 = group(curl, 0, -.03, 0); return { s, shoulder, elbow, hand, curl, curl2 }; });
  const legs = [-1, 1].map((s) => { const hip = group(hips, s * .088, -.05, 0), knee = group(hip, 0, -.345, 0), foot = group(knee, 0, -.345, 0); return { s, hip, knee, foot }; });
  const bones = { hips, spine }; arms.forEach((x, i) => { for (const k of ["shoulder", "elbow", "hand", "curl", "curl2"]) bones[k + i] = x[k]; }); legs.forEach((x, i) => { for (const k of ["hip", "knee", "foot"]) bones[k + i] = x[k]; });
  const suit = new Suit(bones), CHEST = HIP + .425, ELBOW = CHEST - .235, WRIST = ELBOW - .245, KNEE = HIP - .395, ANKLE = KNEE - .345;
  const bodyW = (x, y) => { const h = smooth(HIP + .1, HIP - .06, y); return { spine: 1 - h, hips: h }; };
  const armW = (i) => (x, y) => { const sh = smooth(.075, .165, abs(x)), e = smooth(ELBOW + .055, ELBOW - .055, y), h = smooth(WRIST + .03, WRIST - .012, y); return { spine: 1 - sh, ["shoulder" + i]: sh * (1 - e), ["elbow" + i]: sh * e * (1 - h), ["hand" + i]: sh * e * h }; };
  const legW = (i) => (x, y) => { const h = smooth(HIP + .02, HIP - .11, y), k = smooth(KNEE + .06, KNEE - .06, y), f = smooth(ANKLE + .06, ANKLE + .01, y) * .7; return { hips: 1 - h, ["hip" + i]: h * (1 - k), ["knee" + i]: h * k * (1 - f), ["foot" + i]: h * k * f }; };
  const skirtW = (long) => (x, y) => { const l = smooth(HIP + .02, HIP - .3, y) * .62, r = smooth(-.11, .11, x), k = long ? smooth(KNEE + .1, KNEE - .2, y) * .75 : 0, b = bodyW(x, y); return { spine: b.spine * (1 - l), hips: b.hips * (1 - l), hip0: l * (1 - r) * (1 - k), hip1: l * r * (1 - k), knee0: l * (1 - r) * k, knee1: l * r * k }; };
  const wear = (pts, m, weigh, opt) => { const g = gown(pts, opt); g.translate(0, HIP, 0); suit.add(g, m, weigh); };
  suit.add(tube([V(0, HIP + .44, 0), V(0, HIP + .54, .002), V(0, HIP + .6, .006), V(0, HIP + .68, .01)], (t) => .078 - .012 * sin(PI * t), { n: 10 }), skin, () => ({ spine: 1 }));

  /* torso */
  const pleat = (n, deep, top, foot) => (ang, y) => deep * smooth(top, foot, y) * sin(ang * n), crease = (ang, y) => .0035 * sin(ang * 5 + y * 34) * smooth(.22, .02, y);
  const TEE = [[.0, .53], [.08, .527], [.128, .492], [.163, .44], [.18, .35], [.174, .2], [.18, .04], [.186, -.07], [.178, -.078], [0, -.05]];
  if (o === 3) wear([[.0, .5], [.1, .5], [.15, .455], [.168, .36], [.15, .2], [.158, .1], [.235, -.12], [.315, -.33], [.305, -.336], [.0, -.2]], cloth, skirtW(false), { depth: .8, fold: pleat(13, .013, .06, -.33), seg: 104 });
  else if (o === 2) wear([[.0, .53], [.085, .525], [.13, .492], [.166, .44], [.184, .34], [.174, .16], [.188, 0], [.215, -.2], [.232, -.35], [.222, -.356], [0, -.25]], cloth, skirtW(false), { fold: (ang, y) => crease(ang, y) + pleat(6, .006, .05, -.35)(ang, y) });
  else if (o === 4) {
    wear(TEE.map(([r, y]) => [r * .95, y]), clothOf("#fbf6ec"), bodyW, { fold: crease });
    wear([[.092, .535], [.14, .5], [.176, .44], [.196, .35], [.194, .2], [.2, .04], [.202, -.06], [.19, -.07]], cloth, bodyW, { gap: .36, fold: crease });
    for (const s of [-1, 1]) { lock([V(s * .07, .545, -.03), V(s * .088, .525, .055), V(s * .06, .44, .137), V(s * .068, .36, .146)], (t) => .024 * sin(PI * (.12 + t * .84)), trim, spine, .5); for (let i = 0; i < 4; i++) ball(.008, gold, spine, s * .085, .3 - i * .085, .14); const w = mesh(new THREE.BoxGeometry(.07, .008, .006), trim, spine, s * .125, .1, .125); w.rotation.y = s * .6; }
  } else if (o === 5) {
    wear([[.0, .49], [.11, .49], [.152, .45], [.168, .37], [.152, .22], [.146, .19], [0, .2]], clothOf(DARK[slot]), bodyW, { depth: .78 });
    wear([[0, .25], [.143, .25], [.143, .18], [.15, .09], [0, .09]], skin, bodyW, { depth: .78 });
    wear([[.0, .13], [.152, .12], [.168, .02], [.192, -.1], [.2, -.35], [.222, -.6], [.25, -.735], [.24, -.742], [0, -.6]], cloth, skirtW(true), { depth: .82, fold: (ang, y) => .012 * exp(-(((ang - .1) / .5) ** 2)) * sin(ang * 34) * smooth(.14, -.1, y) + pleat(9, .008, 0, -.7)(ang, y), seg: 128 });
    const hem = new THREE.TorusGeometry(.25, .011, 8, 64); hem.scale(1, .82, 1); hem.rotateX(PI / 2); hem.translate(0, HIP - .728, 0); suit.add(hem, gold, skirtW(true));
    const path = new THREE.CatmullRomCurve3([V(-.17, -.02, .05), V(-.12, .1, .125), V(-.03, .23, .15), V(.06, .37, .15), V(.108, .475, .07), V(.115, .5, -.03), V(.112, .4, -.135), V(.115, .14, -.165), V(.125, -.2, -.215)]);
    const pallu = (from, to, lift) => (u, v) => { const c = path.getPointAt(u), t = path.getTangentAt(u), n = V(c.x, 0, c.z * 1.8).normalize().lerp(V(.2, 1, 0), smooth(.36, .5, c.y) * .8).normalize(), w = t.clone().cross(n).normalize(), at = from + (to - from) * v; return c.addScaledVector(w, at * (.05 + .035 * abs(u - .5) * 2)).addScaledVector(n, .012 + lift + .005 * sin(at * 11) - .02 * at * at); };
    patch(pallu(-1.35, 1.35, 0), cloth, spine, 60, 26).castShadow = true;
    patch(pallu(1.1, 1.38, .003), gold, spine, 60, 3); patch(pallu(-1.38, -1.1, .003), gold, spine, 60, 3);
  } else wear(o === 1 ? TEE.map(([r, y]) => [r * 1.05, y]) : TEE, cloth, bodyW, { fold: crease });
  if (o < 3) { const c = mesh(new THREE.TorusGeometry(.079, .013, 10, 36), trim, spine, 0, .524, .004); c.rotation.x = PI / 2 + .12; c.scale.y = .92; }
  if (o === 0) mesh(badge(.05), mat("#ffc83d", .5), spine, 0, .29, .131);
  if (o === 1) {
    const hood = mesh(new THREE.TorusGeometry(.12, .046, 14, 36, PI * 1.35), cloth, spine, 0, .5, -.025); hood.rotation.set(PI / 2 + .25, 0, PI - .55); hood.scale.set(1, .95, 1);
    const w = mesh(new THREE.TorusGeometry(.182, .018, 10, 44), trim, spine, 0, -.055, 0); w.rotation.x = PI / 2; w.scale.y = .74;
    for (const s of [-1, 1]) { lock([V(s * .04, .5, .1), V(s * .045, .42, .14), V(s * .045, .34, .145)], () => .006, sole, spine); lock([V(s * .13, .02, .112), V(s * .09, .13, .131), V(s * .02, .14, .14)], () => .006, trim, spine); }
  }
  if (o === 2) { lock([V(0, .5, .083), V(0, .4, .13), V(0, .24, .134)], () => .017, gold, spine, .5); for (let i = 0; i < 3; i++) ball(.009, sole, spine, 0, .43 - i * .07, .144); }
  if (o === 3) { const b = mesh(new THREE.TorusGeometry(.152, .016, 10, 44), gold, spine, 0, .19, 0); b.rotation.x = PI / 2; b.scale.y = .82; }

  /* arms and hands */
  const longSleeve = o === 1 || o === 2 || o === 4;
  arms.forEach(({ s }, i) => {
    const x = s * .178, inner = [V(s * .055, CHEST + .012, 0), V(s * .125, CHEST + .018, 0), V(s * .166, CHEST - .025, 0), V(x, CHEST - .1, 0)], girth = (y) => .05 - .008 * smooth(CHEST - .05, ELBOW, y) + .004 * exp(-(((y - (ELBOW - .06)) / .05) ** 2)) - .012 * smooth(ELBOW - .06, WRIST, y);
    if (!longSleeve) suit.add(tube([...inner, V(x, ELBOW, .003), V(x, WRIST + .06, .002), V(x, WRIST - .012, 0)], (t) => girth(CHEST - (t - .24) * .645) * (t > .95 ? 1 - (t - .95) * 3 : 1), { n: 36 }), skin, armW(i));
    const cut = longSleeve ? [V(x, ELBOW, .003), V(x, WRIST + .06, .002), V(x, WRIST + .018, 0)] : [V(x, CHEST - (o === 0 ? .15 : .1), 0)], wide = o === 0 ? .024 : o === 3 ? .02 : o === 5 ? .008 : o === 4 ? .02 : .014;
    const n = longSleeve ? 44 : 22;
    suit.add(tube([...inner.map((p, k) => (k ? p.clone().add(V(s * .003, .004, 0)) : p)), ...cut], (t, ang) => longSleeve ? girth(CHEST - (t - .25) * .62) + wide + .0035 * sin(t * 85 + ang) * (exp(-(((t - .6) / .09) ** 2)) + .8 * smooth(.85, .97, t)) : (.056 + wide * (.35 + .65 * t)) + .002 * sin(ang * 5) * t, { n, k: 20 }), o === 5 ? clothOf(DARK[slot]) : cloth, armW(i));
    if (longSleeve) suit.add(tube([V(x, WRIST + .034, 0), V(x, WRIST + .008, 0)], () => (o === 4 ? .056 : .049), { n: 3 }), o === 2 ? gold : trim, armW(i));
    // palm, then fingers that bend at two joints
    const hw = { ["hand" + i]: 1 }, k1 = WRIST - .044, k2 = k1 - .03, flat = { squash: [.62, 1, 1] };
    suit.add(tube([V(x, WRIST + .03, 0), V(x, WRIST - .008, 0), V(x - s * .002, WRIST - .035, .001), V(x - s * .003, WRIST - .06, 0)], (t) => .03 + .012 * smooth(.1, .75, t) - .03 * smooth(.86, 1, t), { ...flat, n: 14 }), skin, armW(i));
    for (let f = 0; f < 4; f++) { const z = .027 - f * .0178, len = [.056, .063, .058, .045][f]; suit.add(tube([V(x, k1 + .012, z * .9), V(x - s * .002, k1 - len * .45, z * 1.06), V(x - s * .005, k1 - len, z * 1.08)], tip(.0108 - (f === 3 ? .0015 : 0)), { n: 12, k: 9 }), skin, (_, y) => { const c = smooth(k1 + .008, k1 - .008, y), c2 = smooth(k2 + .008, k2 - .008, y); return { ["hand" + i]: 1 - c, ["curl" + i]: c * (1 - c2), ["curl2" + i]: c * c2 }; }); }
    suit.add(tube([V(x, WRIST - .008, .02), V(x - s * .008, WRIST - .028, .044), V(x - s * .014, WRIST - .056, .053)], tip(.0125), { n: 12, k: 9 }), skin, () => hw);
  });
  if (o === 5) for (const s of [0, 1]) for (let i = 0; i < 3; i++) { const b = mesh(new THREE.TorusGeometry(.038, .0045, 8, 26), i % 2 ? trim : gold, arms[s].elbow, 0, -.2 + i * .013, 0); b.rotation.x = PI / 2; }
  if (o === 0 || o === 4) { const w = mesh(new THREE.TorusGeometry(o === 4 ? .058 : .035, .007, 8, 28), mat("#23263b", .4), arms[1].elbow, 0, o === 4 ? -.24 : -.205, 0); w.rotation.x = PI / 2; if (o === 0) { const f = mesh(new THREE.CylinderGeometry(.018, .018, .008, 20), mat("#dff1ff", .1), arms[1].elbow, .038, -.205, 0); f.rotation.z = PI / 2; } }

  /* legs and shoes */
  legs.forEach(({ s, foot }, i) => {
    const bare = o === 3 || o === 5, x = s * .088, line = [V(s * .07, HIP + .03, 0), V(s * .086, HIP - .09, 0), V(x, KNEE + .1, .004), V(x, KNEE, .006), V(x, KNEE - .15, -.004), V(x, ANKLE + .055, 0)];
    const shape = (t) => (bare ? .068 - .02 * smooth(.1, .5, t) + .007 * exp(-(((t - .68) / .12) ** 2)) - .012 * smooth(.7, .98, t) : .09 - .018 * smooth(.1, .52, t) - .006 * smooth(.55, .85, t));
    suit.add(tube(line, (t, ang) => shape(t) + (bare ? 0 : .0035 * sin(t * 90 + ang * 1.5) * (exp(-(((t - .53) / .06) ** 2)) + 1.3 * smooth(.86, .97, t))), { n: 48, k: 20, uv: [12, 5] }), bare ? skin : denim, legW(i));
    if (bare) suit.add(tube([V(x, ANKLE + .07, 0), V(x, ANKLE, .004), V(x, ANKLE - .03, .02)], () => .037, { n: 8 }), skin, legW(i));
    else if (o !== 2) suit.add(tube([V(x, ANKLE + .072, 0), V(x, ANKLE + .046, 0)], () => .072, { n: 3 }), o === 4 ? denim : mat("#46558a", .9), legW(i));
    ball(.074, shoe, foot, 0, -.02, .012, .92, .84, 1.12); ball(.07, shoe, foot, 0, -.032, .088, 1, .62, 1.06);
    ball(.08, bare || o === 2 ? shoe : sole, foot, 0, -.058, .042, .98, .26, 1.62);
    if (o < 2 || o === 4) { ball(.055, sole, foot, 0, -.036, .122, 1.05, .52, .72); for (let k = 0; k < 3; k++) lock([V(-.034, .022 - k * .013, .055 + k * .022), V(0, .036 - k * .014, .06 + k * .022), V(.034, .022 - k * .013, .055 + k * .022)], () => .005, trim, foot); const t = mesh(new THREE.TorusGeometry(.05, .013, 8, 24), trim, foot, 0, .032, -.004); t.rotation.x = PI / 2 - .15; }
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
  if (steps >= 3) { const m = mat("#ffc83d", .95), t = mesh(new THREE.TorusGeometry(.108, .042, 12, 36), m, spine, 0, .54, .012); t.rotation.x = PI / 2 + .12; m.bumpMap = weave(); m.bumpScale = 2; m.userData.uv = true; const tail = group(spine, .07, .52, .1); sways.push({ node: tail, hang: .35, give: .35, out: true }); lock([V(0, 0, 0), V(.025, -.1, .058), V(.02, -.25, .063)], (q) => .034 + .012 * q, m, tail, .45); for (let i = 0; i < 5; i++) lock([V(-.012 + i * .016, -.24, .064), V(-.014 + i * .017, -.29, .066)], () => .005, m, tail); }
  if (steps >= 10) { lock([V(-.08, .5, .075), V(-.05, .4, .14), V(-.012, .27, .158)], () => .008, trim, spine); lock([V(.08, .5, .075), V(.05, .4, .14), V(.012, .27, .158)], () => .008, trim, spine); const d = mesh(new THREE.CylinderGeometry(.045, .045, .014, 32), gold, spine, 0, .225, .165); d.rotation.x = PI / 2; mesh(badge(.022), trim, spine, 0, .225, .172); }
  if (steps >= 25) { const m = mat("#2f8364", .9), dk = mat("#1f5f48", .9); ball(.17, m, spine, 0, .27, -.21, 1, 1.25, .66); ball(.1, dk, spine, 0, .17, -.315, 1.1, .75, .5); for (const s of [-1, 1]) lock([V(s * .11, .46, -.1), V(s * .125, .5, .01), V(s * .13, .37, .118), V(s * .15, .16, .1), V(s * .13, .1, -.08)], () => .016, dk, spine); const r = mesh(new THREE.CapsuleGeometry(.05, .22, 8, 18), mat("#ffc83d", .9), spine, 0, .51, -.2); r.rotation.z = PI / 2; }
  if (steps >= 60) { const c = group(H.head, 0, .3, -.01); c.rotation.x = -.1; const g = new THREE.CylinderGeometry(.15, .135, .07, 40, 1, true); mesh(g, mat("#f2b632", .25, { metalness: .6, side: THREE.DoubleSide }), c); for (let i = 0; i < 7; i++) { const t = i / 7 * 2 * PI; const k = mesh(new THREE.ConeGeometry(.034, .085, 14), gold, c, sin(t) * .145, .065, cos(t) * .145); ball(.015, i % 2 ? cloth : sole, c, sin(t) * .147, .112, cos(t) * .147); k.rotation.y = t; } }
  weld(root); const skeleton = suit.sew(root);
  return { root, body, hips, spine, neck, arms, legs, props, hearts, zs, H, skeleton, sways: sways.map((s) => ({ ...s, x: 0, z: 0, vx: 0, vz: 0 })) };
}
function badge(r) { const s = new THREE.Shape(); s.moveTo(0, -r); s.bezierCurveTo(-r * 1.5, -r * .1, -r * .95, r * 1.05, 0, r * .4); s.bezierCurveTo(r * .95, r * 1.05, r * 1.5, -r * .1, 0, -r); const g = new THREE.ExtrudeGeometry(s, { depth: r * .25, bevelSize: r * .12, bevelThickness: r * .12, bevelSegments: 3 }); g.translate(0, 0, -r * .12); return g; }

/* ---------- acting ---------- */
// Angles for every joint. R is the character's right side (left on screen).
const REST = { y: 0, twist: 0, lean: 0, bow: 0, headX: 0, headY: 0, headZ: 0, Rf: .04, Ro: .16, Ri: .1, Re: .22, Rw: 0, Lf: .04, Lo: .16, Li: .1, Le: .22, Lw: 0, Rleg: 0, Lleg: 0, Rknee: 0, Lknee: 0, lid: -.72, low: .72, brow: 0, Rc: .32, Lc: .32, wink: 0, tilt: 0, sway: 0, talk: 0, book: 0, bottle: 0, tip: 0, hearts: 0, zs: 0 };
const both = (f, o, i, e, w = 0) => ({ Rf: f, Ro: o, Ri: i, Re: e, Rw: w, Lf: f, Lo: o, Li: i, Le: e, Lw: w });
const grip = (c) => ({ Rc: c, Lc: c });
const HAPPY = { lid: -.5, low: .3, brow: .012 };
const ACTS = {
  idle: (t, mood) => mood === 0
    ? { headX: .13 + .03 * sin(t * .9), headZ: .07 * sin(t * .5), bow: .05, sway: .012 * sin(t * .5), lid: -.12 + .12 * sin(t * .7), brow: -.004, tilt: .16, ...grip(.45), mouth: "calm" }
    : { headZ: .045 * sin(t * .8), twist: .06 * sin(t * .6), sway: .016 * sin(t * .55), Ro: .17 + .03 * sin(t * 1.6), Lo: .17 + .03 * sin(t * 1.6 + 1), ...(mood === 2 ? HAPPY : {}), mouth: mood === 2 ? "open" : "smile" },
  look: (t) => ({ headY: .55 * sin(t * 1.9), headX: -.05, twist: .12 * sin(t * 1.9 - .4), brow: .012, tilt: .06, mouth: "smirk" }),
  think: (t) => ({ Rf: 1.0, Ri: .55, Ro: .05, Re: 2.05, Rc: .9, Lf: .55, Li: .75, Le: 1.45, headX: -.08, headZ: .14, headY: -.18 + .05 * sin(t), brow: .012, tilt: .14, lid: -.5, mouth: "smirk" }),
  giggle: (t) => ({ ...both(.95, .12, .62, 1.95), ...grip(.35), bow: .1 + .03 * sin(t * 17), headX: .08 + .03 * sin(t * 17), headZ: .12 * sin(t * 3), y: .008 * abs(sin(t * 17)), lid: .62, low: .2, brow: .014, mouth: "laugh" }),
  wink: (t) => ({ Lf: 1.0, Lo: .35, Le: 1.55, Lc: .9, headZ: -.16, lean: .05, wink: 1, brow: .008, mouth: "smirk" }),
  clap: (t) => { const c = abs(sin(t * 9)); return { ...both(.85, .02 + .16 * c, .52 - .22 * c, 1.15), ...grip(.05), y: .03 * abs(sin(t * 4.5)), headZ: .08 * sin(t * 4.5), ...HAPPY, mouth: "open" }; },
  talk: (t) => ({ Rf: .5 + .15 * sin(t * 2.6), Ro: .3, Re: 1.2 + .2 * sin(t * 3.1), Rw: -.3, Rc: .1, headZ: .06 * sin(t * 2.2), brow: .008 + .006 * sin(t * 3), talk: 1, mouth: "smile" }),
  yawn: (t) => ({ headX: -.16, bow: -.05, Rf: 1.5, Ri: .8, Re: 1.75, Rc: .1, lid: .7, brow: .02, mouth: "round" }),
  wave: (t) => ({ Lf: .1, Lo: 2.05, Le: .1, Lw: -.5 + .4 * sin(t * 9), Lc: .04, headZ: -.1, lean: .04, ...HAPPY, mouth: "open" }),
  read: (t) => ({ ...both(.62, .06, .42, 1.42), ...grip(.7), book: 1, headX: .3, headY: .12 * sin(t * 1.7), bow: .03, lid: -.3, mouth: "smile" }),
  drink: (t) => { const sip = smooth(.5, 1.1, t); return { Rf: 1.05 + 1.0 * sip, Ro: -.2 - .1 * sip, Ri: 0, Re: .75 - .45 * sip, Rc: .95, bottle: 1, tip: sip, headX: -.13 * sip, twist: -.75 * sip, lid: sip > .5 ? .2 : -.6, mouth: sip > .5 ? "round" : "smile" }; },
  walk: (t) => { const s = sin(t * 7.5); return { y: .028 * abs(cos(t * 7.5)), Rleg: .55 * s, Lleg: -.55 * s, Rknee: .95 * max(0, -cos(t * 7.5)), Lknee: .95 * max(0, cos(t * 7.5)), Rf: -.6 * s, Lf: .6 * s, Re: 1.15, Le: 1.15, Ri: .15, Li: .15, twist: .09 * s, bow: .06, ...grip(1), mouth: "smile" }; },
  calm: (t) => ({ ...both(.5, .1, .68, 1.88), headX: .06 + .02 * sin(t * 1.2), lid: .7, y: .012 * sin(t * 1.2), mouth: "smile" }),
  heart: (t) => ({ ...both(.66, .1, .42, 1.12), lean: .08 * sin(t * 4), headZ: .1 * sin(t * 4), hearts: 1, ...HAPPY, mouth: "open" }),
  sleep: (t) => ({ ...both(.8, .05, .64, 1.95), lean: .05, headZ: .3 + .02 * sin(t * 1.4), headX: .1, lid: .7, zs: 1, mouth: "calm" }),
  stretch: (t) => ({ ...both(.2, 2.5, 0, .05, -.35), lean: .28 * sin(t * 1.8), headZ: .1 * sin(t * 1.8), headX: -.08, lid: .2, mouth: "smile" }),
  cheer: (t) => { const j = abs(sin(t * 5.5)); return { ...both(.15, 2.35 + .2 * j, 0, .15, -.25), ...grip(.06), y: .17 * j, Rknee: .5 * j, Lknee: .5 * j, Rleg: .25 * j, Lleg: .25 * j, headX: -.1, ...HAPPY, mouth: "open" }; },
  dance: (t) => { const s = sin(t * 5), c = sin(t * 10); return { twist: .28 * s, lean: .1 * s, y: .03 * abs(c), Ro: 1.35 + .8 * s, Lo: 1.35 - .8 * s, Rw: -.9, Lw: -.9, Re: .3, Le: .3, Rleg: .16 * max(0, s), Lleg: .16 * max(0, -s), Rknee: .45 * max(0, s), Lknee: .45 * max(0, -s), headZ: -.14 * s, ...HAPPY, mouth: "open" }; },
};
const LENGTH = { yawn: 2.4, wave: 2.6, read: 4, drink: 3.4, walk: 3.6, calm: 4, heart: 3.6, sleep: 4, look: 3.3, think: 3.4, giggle: 1.9, wink: 1.7, clap: 2.8, talk: 3.2, stretch: 3.6, cheer: 2.8, dance: 7 };

const FIDGETS = [["yawn", "stretch", "look"], ["wave", "look", "think", "wink", "stretch"], ["dance", "clap", "wave", "giggle"]];
const EASED = new Set(["lid", "low", "wink", "book", "bottle", "tip", "hearts", "zs", "talk"]); // these glide; joints spring

class Actor {
  constructor() { this.now = { ...REST }; this.vel = {}; this.lips = [.25, 0, 1, 0]; this.look = { x: 0, y: 0 }; this.eye = { x: 0, y: 0 }; this.dart = { x: 0, y: 0, next: 3 }; this.mood = 1; this.act = null; this.held = null; this.t0 = 0; this.blink = 2; this.idleNext = 7; this.turn = this.turned = 0; }
  use(rig) { this.rig = rig; }
  play(name) { this.act = ACTS[name] ? name : "cheer"; this.t0 = null; }
  step(t, dt, snap = false) {
    if (this.act) { this.t0 ??= t; if (t - this.t0 > LENGTH[this.act]) { this.act = null; this.idleNext = t + 5; } }
    else if (!this.held && t > this.idleNext) { const list = FIDGETS[this.mood].filter((n) => n !== this.lastFidget); this.lastFidget = list[Math.floor(Math.random() * list.length)]; this.play(this.lastFidget); this.t0 = t; this.idleNext = t + 12; }
    const name = this.act || this.held || "idle", goal = { ...REST, ...ACTS[name](this.act ? t - this.t0 : t, this.mood) }, n = this.now, k = snap ? 1 : 1 - exp(-dt * 10);
    // Joints are light springs: they overshoot a touch and settle, the way people move.
    for (const key in REST) {
      if (snap || EASED.has(key)) { n[key] += (goal[key] - n[key]) * k; this.vel[key] = 0; continue; }
      const v = this.vel[key] = (this.vel[key] || 0) + ((goal[key] - n[key]) * 130 - (this.vel[key] || 0) * 17) * dt; n[key] += v * dt;
    }
    const { body, spine, neck, arms, legs, props, hearts, zs, H } = this.rig, breath = sin(t * 1.9);
    body.position.set(n.sway, n.y, 0); body.rotation.set(0, n.twist, 0); spine.rotation.set(n.bow, 0, n.lean - n.sway * 1.6); spine.scale.set(1 + .006 * breath, 1 + .004 * breath, 1 + .014 * breath);
    if (t > this.dart.next) this.dart = { x: (Math.random() - .5) * .5, y: (Math.random() - .5) * .3, next: t + .7 + Math.random() * 2.6 }; // eyes never sit perfectly still
    const free = goal.lid < 0 && !this.held && !["read", "drink", "think"].includes(name), watching = this.look.x || this.look.y;
    const ex = free ? (watching ? this.look.x : snap ? 0 : this.dart.x) : name === "think" ? -.7 : 0, ey = free ? (watching ? this.look.y : snap ? 0 : this.dart.y) : name === "read" ? -.8 : name === "think" ? .7 : 0, quick = snap ? 1 : 1 - exp(-dt * 16);
    this.eye.x += (ex - this.eye.x) * quick; this.eye.y += (ey - this.eye.y) * quick;
    const follow = free ? 1 : 0; this.nod = snap ? { x: 0, y: 0 } : this.nod || { x: 0, y: 0 }; this.nod.x += (this.eye.x * follow - this.nod.x) * k * .4; this.nod.y += (this.eye.y * follow - this.nod.y) * k * .4;
    neck.rotation.set(n.headX - this.nod.y * .14, n.headY + this.nod.x * .38, n.headZ + n.sway);
    arms.forEach((a, i) => { const p = i ? "L" : "R"; a.shoulder.rotation.set(-n[p + "f"], -a.s * n[p + "i"], a.s * n[p + "o"]); a.elbow.rotation.set(-n[p + "e"], 0, -a.s * n[p + "w"]); a.hand.rotation.set(-n[p + "e"] * .06, 0, -a.s * .06); a.curl.rotation.z = -a.s * n[p + "c"] * 1.1; a.curl2.rotation.z = -a.s * n[p + "c"] * 1.35; });
    legs.forEach((l, i) => { const p = i ? "L" : "R"; l.hip.rotation.set(-n[p + "leg"], 0, -n.sway * 1.1); l.knee.rotation.x = n[p + "knee"]; l.foot.rotation.set(n[p + "leg"] - n[p + "knee"] * .8, 0, 0); });
    if (t > this.blink) this.blink = t + (Math.random() < .18 ? .28 : 2.1 + Math.random() * 3);
    const gap = this.blink - t, blinking = !snap && gap < .15 ? 1 - abs(gap - .075) / .075 : 0;
    H.eyes.forEach((e, i) => {
      const lid = max(n.lid, n.lid + (.74 - n.lid) * max(blinking, i ? n.wink : 0)) - (n.lid < 0 ? this.eye.y * .16 : 0);
      e.upper.rotation.x = lid; e.lower.rotation.x = n.low; e.look.visible = lid < .45; e.glints[0].visible = lid < -.34; e.glints[1].visible = lid < -.2; e.look.rotation.set(-this.eye.y * .2, this.eye.x * .3, 0);
    });
    H.brows.forEach((b, i) => { b.position.y = n.brow - (i ? n.wink * .012 : 0); b.rotation.z = (i ? 1 : -1) * -n.tilt * .25; });
    H.blush.forEach((b) => { b.opacity = this.mood ? .3 : .14; });
    const say = n.talk * (.32 + .32 * sin(t * 13) * sin(t * 7.3 + 1)), m = MOUTHS[goal.mouth || "smile"]; this.lips = this.lips.map((x, i) => x + (m[i] - x) * (snap ? 1 : 1 - exp(-dt * 13)));
    H.mouth(this.lips[0] - say * .05, max(0, this.lips[1] + say), this.lips[2], this.lips[3]);
    // Hair, earrings and the scarf hang from gravity and lag behind every move.
    const spun = snap ? 0 : (this.turn - this.turned) / max(dt, .001); this.turned = this.turn;
    const pushZ = -(this.vel.headZ || 0) - (this.vel.lean || 0) - (this.vel.sway || 0) * 4 + ((this.vel.headY || 0) + (this.vel.twist || 0) + spun) * .35, pushX = -(this.vel.headX || 0) - (this.vel.bow || 0) + (this.vel.y || 0) * .7;
    for (const s of this.rig.sways) {
      const gz = -(n.headZ + n.lean) * s.hang, gx = s.out ? 0 : -max(0, n.headX + n.bow) * s.hang * .5;
      if (snap) { s.x = gx; s.z = gz; s.vx = s.vz = 0; } else { s.vz += ((gz - s.z) * 60 - s.vz * 6 + max(-9, min(9, pushZ)) * 5 * s.give) * dt; s.vx += ((gx - s.x) * 60 - s.vx * 6 + max(-6, min(6, pushX)) * 5 * s.give) * dt; s.z += s.vz * dt; s.x += s.vx * dt; }
      const lim = .22 + s.give * .25; s.z = max(-lim, min(lim, s.z)); s.x = max(s.out ? -lim : -.1, min(s.out ? .02 : lim, s.x)); s.node.rotation.set(s.x, 0, s.z);
    }
    props.book.scale.setScalar(max(.0001, n.book)); props.bottle.scale.setScalar(max(.0001, n.bottle)); props.love.scale.setScalar(max(.0001, n.hearts * (1 + .09 * sin(t * 6))));
    props.bottle.position.set(-.07 * (1 - n.tip), -.13 + .27 * n.tip, .37 + .075 * n.tip); props.bottle.rotation.set(-1.8 * n.tip, 0, 0);
    hearts.forEach((h, i) => { const p = (t * .45 + i / 5) % 1; h.position.set(sin(i * 2.4 + p * 3) * .42, 1.75 + p * .75, .25 + .1 * cos(i * 3)); h.rotation.y = sin(t * 2 + i) * .6; h.scale.setScalar(max(.0001, n.hearts * sin(p * PI))); });
    zs.forEach((z, i) => { const p = (t * .3 + i / 3) % 1; z.position.set(-.32 - p * .22, 1.85 + p * .5, .12); z.rotation.z = .2 * sin(t + i); z.scale.setScalar(max(.0001, n.zs * sin(p * PI) * (.7 + p))); });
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
  if (shadows) { key.castShadow = true; key.shadow.mapSize.set(1024, 1024); Object.assign(key.shadow.camera, { left: -1.4, right: 1.4, top: 2.4, bottom: -1, near: .5, far: 9 }); key.shadow.radius = 5; key.shadow.normalBias = .02; }
  const rim = new THREE.DirectionalLight("#c4d2ff", 2.3); rim.position.set(-2.6, 2.4, -2.4); scene.add(rim);
  return { fill, key, rim };
}
function dispose(o) { o.traverse((m) => { if (m.isMesh || m.isPoints) { m.geometry.dispose(); m.material.dispose(); } }); }
function renderer(canvas, shadows) {
  const r = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true }); r.setClearColor(0, 0);
  r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = .95; r.shadowMap.enabled = shadows; return r;
}

/* ---------- live stage ---------- */
const LIGHT = [{ key: "#ffb79a", k: 1.5, fill: "#b9b4ff", f: .8, rim: 3 }, { key: "#ffe6c8", k: 2.3, fill: "#f3f1ff", f: .95, rim: 2.4 }, { key: "#fff3df", k: 2.7, fill: "#f3f7ff", f: 1.05, rim: 2 }];
export class Stage {
  constructor(canvas) {
    this.canvas = canvas; this.r = renderer(canvas, true); this.scene = new THREE.Scene(); this.lamps = lights(this.scene, true, this.r);
    this.cam = new THREE.PerspectiveCamera(25, 1, .1, 30); this.actor = new Actor(); this.turn = 0; this.spin = 0; this.key = ""; this.seen = true; this.mood = 1;
    this.calm = matchMedia("(prefers-reduced-motion: reduce)"); this.pivot = group(this.scene); this.air();
    new ResizeObserver(() => this.resize()).observe(canvas);
    new IntersectionObserver(([e]) => { this.seen = e.isIntersecting; this.wake(); }).observe(canvas);
    document.addEventListener("visibilitychange", () => this.wake());
    let grab = null, moved = 0;
    canvas.addEventListener("pointerdown", (e) => { grab = e.clientX; moved = 0; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener("pointermove", (e) => {
      const b = canvas.getBoundingClientRect(); this.actor.look = { x: ((e.clientX - b.left) / b.width) * 2 - 1, y: 1 - ((e.clientY - b.top) / b.height) * 2 };
      if (grab !== null) { this.spin = (e.clientX - grab) * .012; this.turn += this.spin; moved += abs(e.clientX - grab); grab = e.clientX; this.wake(); }
    });
    const drop = (e) => { if (grab !== null && moved < 6) this.play(this.touched(e)); grab = null; if (e.pointerType !== "mouse") this.actor.look = { x: 0, y: 0 }; };
    canvas.addEventListener("pointerup", drop); canvas.addEventListener("pointercancel", () => { grab = null; });
    canvas.addEventListener("pointerleave", () => { this.actor.look = { x: 0, y: 0 }; });
    this.grabbed = () => grab !== null; this.resize();
  }
  // Tickle the head, or tap anywhere else for a hello.
  touched(e) {
    if (!this.rig) return "wave";
    const b = this.canvas.getBoundingClientRect(), p = this.rig.H.head.getWorldPosition(V()).project(this.cam), size = b.height * .3 / (this.far * .443);
    const near = Math.hypot((p.x + 1) / 2 * b.width - (e.clientX - b.left), (1 - p.y) / 2 * b.height - (e.clientY - b.top)) < size;
    this.taps = (this.taps || 0) + 1; return near ? (this.taps % 3 ? "giggle" : "wink") : ["wave", "talk", "heart"][this.taps % 3];
  }
  island(steps) {
    if (this.land) { this.scene.remove(this.land); dispose(this.land); }
    const g = this.land = group(this.scene), grass = mat("#ffffff", .95, { vertexColors: true }), soil = mat("#8a6246", 1, { flatShading: true }), stone = mat("#f7dfae", .95), stem = mat("#2f8364"), heart = mat("#f2b632"), petals = ["#ffffff", "#fbb6c8", "#ffc83d"].map((c) => mat(c)), wood = mat("#7a4f33", .9), rock = mat("#9aa3b5", .95, { flatShading: true });
    const top = new THREE.CircleGeometry(.88, 72, 0), rings = 22, pos = [], col = [], idx = [], a1 = new THREE.Color("#2f8a63"), a2 = new THREE.Color("#7cc56a"), c = new THREE.Color(); top.dispose();
    for (let i = 0; i <= rings; i++) for (let j = 0; j <= 72; j++) { const r = .9 * i / rings, t = j / 72 * 2 * PI, edge = i === rings ? .05 : 0, x = sin(t) * r * (1 + .03 * sin(t * 5)), z = cos(t) * r * (1 + .03 * sin(t * 5)), bump = r > .32 ? .012 * sin(x * 13) * cos(z * 11) : 0; pos.push(x, bump - edge - .06 * (r / .9) ** 6, z); c.copy(a1).lerp(a2, .5 + .5 * sin(x * 7 + z * 4) * cos(z * 6)); col.push(c.r, c.g, c.b); }
    for (let i = 0; i < rings; i++) for (let j = 0; j < 72; j++) { const a = i * 73 + j, b = a + 73; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    const turf = new THREE.BufferGeometry(); turf.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); turf.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); turf.setIndex(idx); turf.computeVertexNormals(); mesh(turf, grass, g);
    const under = new THREE.CylinderGeometry(.9, .16, .62, 30, 7), up = under.attributes.position; for (let i = 0; i < up.count; i++) { const y = up.getY(i), t = atan2(up.getX(i), up.getZ(i)), k = 1 + .03 * sin(t * 5) - .16 * noise(Math.round(t * 4.77) * 3.1 + Math.round(y * 11) * 7.7) * smooth(.3, .1, y); up.setXYZ(i, up.getX(i) * k, y, up.getZ(i) * k); }
    mesh(under, soil, g, 0, -.4, 0);
    const lip = mesh(new THREE.TorusGeometry(.885, .05, 10, 72), mat("#3f9a63", .95), g, 0, -.095, 0); lip.rotation.x = PI / 2; lip.scale.z = 1.3;
    for (let i = 0; i < 5; i++) { const s = ball(.12, stone, g, -.1 + .12 * sin(i * 1.7), .004, .72 - i * .33, 1.2, .1, .75); s.castShadow = false; }
    for (const [x, z, r] of [[-.72, .2, .07], [-.64, .29, .045], [.62, -.42, .08], [.3, .74, .04]]) { const s = mesh(new THREE.DodecahedronGeometry(r, 0), rock, g, x, r * .35, z); s.scale.y = .7; s.rotation.y = x * 9; }
    // one draw call for all the grass
    const blade = new THREE.ConeGeometry(.007, .075, 4), tufts = new THREE.InstancedMesh(blade, mat("#ffffff", .9), 330), m4 = new THREE.Matrix4(), e = new THREE.Euler(), qn = new THREE.Quaternion();
    for (let i = 0; i < 330; i++) { const t = noise(i) * 2 * PI, r = .3 + .55 * sqrt(noise(i + 400)), x = sin(t) * r, z = cos(t) * r, h = abs(x) < .24 && z > 0 ? .01 : .6 + .8 * noise(i + 800); e.set((noise(i + 9) - .5) * .6, t, (noise(i + 19) - .5) * .6); m4.compose(V(x, .025 * h, z), qn.setFromEuler(e), V(1, h, 1)); tufts.setMatrixAt(i, m4); tufts.setColorAt(i, c.set(i % 3 ? "#4fae6b" : "#93d076")); }
    tufts.receiveShadow = true; g.add(tufts);
    const blooms = min(26, 4 + steps);
    for (let i = 0; i < blooms; i++) {
      const a = i * 2.4 + .4, r = .5 + .28 * noise(i * 3 + 1), x = sin(a) * r, z = cos(a) * r; if (abs(x) < .24 && z > 0) continue;
      const f = group(g, x, 0, z), tall = .08 + .05 * noise(i + 60); f.rotation.set((noise(i) - .5) * .3, i, (noise(i + 5) - .5) * .3);
      mesh(new THREE.CylinderGeometry(.004, .006, tall, 6), stem, f, 0, tall / 2, 0); for (let k = 0; k < 6; k++) { const p = ball(.017, petals[i % 3], f, sin(k * 1.047) * .02, tall, cos(k * 1.047) * .02, 1, .45, 1); p.rotation.z = -sin(k * 1.047) * .4; } ball(.012, heart, f, 0, tall + .005, 0, 1, .7, 1);
    }
    this.glow = null;
    if (steps >= 5) { const l = group(g, -.62, 0, -.2); mesh(new THREE.CylinderGeometry(.016, .024, .62, 10), wood, l, 0, .31, 0); lock([V(0, .6, 0), V(.05, .67, 0), V(.12, .65, 0)], () => .012, wood, l); const iron = mat("#2b2f45", .5, { metalness: .5 }); mesh(new THREE.ConeGeometry(.06, .05, 6), iron, l, .12, .625, 0); mesh(new THREE.CylinderGeometry(.045, .04, .014, 6), iron, l, .12, .505, 0); this.glow = mat("#ffd98a", .4, { emissive: "#ffb03a", emissiveIntensity: .3 }); mesh(new THREE.CylinderGeometry(.04, .034, .09, 6), this.glow, l, .12, .555, 0).castShadow = false; }
    if (steps >= 15) {
      const t = group(g, .56, 0, -.42), pinks = ["#f79ab4", "#fbb9cb", "#ee7f9f"].map((c) => mat(c, .85));
      lock([V(0, -.02, 0), V(.03, .25, .01), V(-.03, .5, 0), V(.03, .82, -.02)], (q) => .058 - .034 * q, wood, t); lock([V(-.02, .46, 0), V(-.14, .62, .04), V(-.22, .78, .06)], (q) => .026 - .014 * q, wood, t); lock([V(0, .56, 0), V(.12, .7, -.04), V(.2, .84, -.06)], (q) => .024 - .012 * q, wood, t);
      for (let i = 0; i < 46; i++) { const y = noise(i + 3), a = i * 2.4, r = .27 * sqrt(1 - (y * 2 - 1) ** 2 * .8), h = mesh(new THREE.IcosahedronGeometry(.075 + .05 * noise(i + 70), 1), pinks[i % 3], t, sin(a) * r, .78 + y * .32, cos(a) * r * .9); h.rotation.set(i, i * 2, 0); }
    }
    if (steps >= 40) { const b = group(g, -.3, 0, -.6); b.rotation.y = .3; for (let i = 0; i < 3; i++) { mesh(new THREE.BoxGeometry(.42, .018, .045), wood, b, 0, .15, -.05 + i * .052); if (i < 2) mesh(new THREE.BoxGeometry(.42, .045, .016), wood, b, 0, .22 + i * .065, -.085); } for (const s of [-1, 1]) { mesh(new THREE.BoxGeometry(.026, .15, .15), wood, b, s * .17, .075, 0); mesh(new THREE.BoxGeometry(.026, .18, .02), wood, b, s * .17, .23, -.08); } }
    weld(g); g.traverse((o) => { if (o.isMesh && [stem, heart, ...petals].includes(o.material)) o.castShadow = false; });
  }
  // Clouds, butterflies by day, fireflies while the day is still asleep.
  air() {
    this.clouds = [[-1.15, 1.9, -1.9, .8], [1.25, 1.45, -2.2, 1], [.5, 2.35, -2.8, .65], [-1.35, .55, -2.4, .7]].map(([x, y, z, k], i) => { const c = group(this.scene, x, y, z), m = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 1, transparent: true, opacity: .92 }); [[0, 0, .2], [.2, -.03, .15], [-.21, -.04, .14], [.09, .1, .14], [-.1, .07, .13], [.35, -.07, .09], [-.35, -.08, .08]].forEach(([a, b, r]) => ball(r, m, c, a, b, 0, 1.1, .8, .7).castShadow = false); c.scale.setScalar(k); c.userData = { x, i }; return c; });
    this.flies = [0, 1, 2].map((i) => { const f = group(this.scene), m = new THREE.MeshStandardMaterial({ color: ["#ffc83d", "#ff8fab", "#8fd0ff"][i], side: THREE.DoubleSide, roughness: .7 }); const s = new THREE.Shape(); s.moveTo(0, 0); s.bezierCurveTo(.02, .05, .075, .06, .07, .018); s.bezierCurveTo(.066, .002, .03, .0, 0, 0); s.bezierCurveTo(.04, -.004, .055, -.03, .035, -.042); s.bezierCurveTo(.015, -.045, .004, -.02, 0, 0); const wings = [-1, 1].map((d) => { const w = group(f), k = mesh(new THREE.ShapeGeometry(s, 8), m, w); k.rotation.x = -PI / 2; w.scale.x = d; return w; }); const b = mesh(new THREE.CapsuleGeometry(.005, .05, 4, 8), mat("#2a2233"), f); b.rotation.x = PI / 2; return { f, wings, i }; });
    const n = 26, p = new Float32Array(n * 3); this.sparks = new THREE.Points(new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(p, 3)), new THREE.PointsMaterial({ color: "#ffe27a", size: .045, map: paint("spark", 32, 32, (g) => { const r = g.createRadialGradient(16, 16, 0, 16, 16, 16); r.addColorStop(0, "#fff"); r.addColorStop(.3, "rgba(255,255,255,.8)"); r.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = r; g.fillRect(0, 0, 32, 32); }), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); this.sparks.frustumCulled = false; this.scene.add(this.sparks); weld(this.scene);
  }
  ambient(t, dt) {
    const L = LIGHT[this.mood], k = dt ? 1 - exp(-dt * 1.8) : 1, { key, fill, rim } = this.lamps; this.tint ||= new THREE.Color();
    key.color.lerp(this.tint.set(L.key), k); key.intensity += (L.k - key.intensity) * k; fill.color.lerp(this.tint.set(L.fill), k); fill.intensity += (L.f - fill.intensity) * k; rim.intensity += (L.rim - rim.intensity) * k;
    if (this.glow) this.glow.emissiveIntensity += ((this.mood ? .35 : 3.2 + .3 * sin(t * 5)) - this.glow.emissiveIntensity) * k;
    if (this.land) this.land.position.y = this.pivot.position.y = .018 * sin(t * .8);
    for (const c of this.clouds) { c.position.x = c.userData.x + .16 * sin(t * .11 + c.userData.i * 2); c.children.forEach((m) => { m.material.color.lerp(this.tint.set(["#a98cc4", "#ffd9cf", "#ffffff"][this.mood]), k); }); }
    const day = this.day = (this.day ?? 0) + ((this.mood ? 1 : 0) - (this.day ?? 0)) * k;
    for (const { f, wings, i } of this.flies) { const q = t * (.42 + i * .07) + i * 2.1; f.position.set(sin(q) * (.62 + .1 * i), .55 + .3 * i + .16 * sin(q * 2.3), .25 + cos(q) * .6); f.rotation.set(.25, atan2(cos(q), -sin(q)) + PI, 0); f.scale.setScalar(max(.0001, day * (i < 1 + this.mood ? 1 : 0))); wings.forEach((w, j) => { w.rotation.z = (j ? 1 : -1) * (.25 + .85 * abs(sin(t * 11 + i))); }); }
    const p = this.sparks.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const a = i * 2.4 + t * .12 * (i % 2 ? 1 : -1), r = .55 + .55 * noise(i); p.setXYZ(i, sin(a) * r, .15 + 1.7 * noise(i + 30) + .08 * sin(t * .9 + i), cos(a) * r * .8); } p.needsUpdate = true; this.sparks.material.opacity = (1 - day) * (.65 + .3 * sin(t * 2.2));
  }
  // --pad and --foot on the canvas say how much of it is covered by text, so the character always stands in the clear part.
  resize() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight; if (!w || !h) return;
    const css = getComputedStyle(this.canvas), pad = parseFloat(css.getPropertyValue("--pad")) || 0, foot = parseFloat(css.getPropertyValue("--foot")) || 0, clear = max(120, h - pad - foot), tall = .443;
    this.r.setPixelRatio(min(1.75, devicePixelRatio)); this.r.setSize(w, h, false); this.cam.aspect = w / h;
    const far = this.far = max(2.5 * h / (clear * tall), 1.72 / (tall * this.cam.aspect)), lift = (pad - foot) / 2 * (tall * far) / h;
    this.cam.position.set(0, 1.3 + lift, far); this.cam.lookAt(0, .92 + lift, 0); this.cam.updateProjectionMatrix(); this.draw(); this.wake();
  }
  set(avatar, slot, mood, steps) {
    const gear = GEAR.filter((g) => steps >= g.at).length, key = JSON.stringify([avatar, slot, gear]), grown = `${min(26, steps)}/${GROWS.filter((g) => steps >= g.at).length}`;
    if (key !== this.key) { if (this.rig) { this.pivot.remove(this.rig.root); dispose(this.rig.root); this.rig.skeleton.dispose(); } this.key = key; this.rig = build(avatar, slot, steps); this.pivot.add(this.rig.root); this.actor.use(this.rig); this.turn = 0; }
    if (grown !== this.grown) { this.grown = grown; this.island(steps); }
    this.actor.mood = this.mood = mood; if (this.calm.matches) this.still(); this.wake();
  }
  play(name) { this.actor.play(name); if (this.calm.matches) this.still(name); this.wake(); }
  hold(name) { if (this.actor.held !== (name || null)) { this.actor.held = name || null; if (this.calm.matches) this.still(); } }
  still() { if (!this.rig) return; const a = this.actor; a.act = null; a.idleNext = Infinity; a.step(1.3, 0, true); this.ambient(1.3, 0); this.draw(); }
  draw() { if (this.rig) { this.pivot.rotation.y = this.turn; this.r.render(this.scene, this.cam); } }
  wake() {
    if (this.raf || !this.rig || this.off) return;
    if (this.calm.matches) { this.draw(); return; }
    let last = performance.now();
    const loop = (ms) => {
      this.raf = 0; if (!this.seen || this.off || document.hidden || this.calm.matches) return;
      const dt = max(0, min(.05, (ms - last) / 1000)); last = ms; this.time = (this.time || 0) + dt;
      if (!this.grabbed()) { this.spin *= .92; this.turn += this.spin; const home = Math.round(this.turn / (2 * PI)) * 2 * PI; if (abs(this.spin) < .002) this.turn += (home - this.turn) * min(1, dt * 1.6); }
      this.actor.turn = this.turn; this.actor.step(this.time, dt); this.ambient(this.time, dt); this.draw(); this.raf = requestAnimationFrame(loop);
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
  if (!photo) { photo = { r: renderer(document.createElement("canvas"), false), scene: new THREE.Scene(), actor: new Actor() }; lights(photo.scene, false, photo.r); }
  const { r, scene, actor } = photo, rig = build(avatar, slot, steps), head = shot === "head";
  const cam = head ? new THREE.PerspectiveCamera(17, 1, .1, 20) : new THREE.PerspectiveCamera(15, 1.4 / 2.3, .1, 20);
  if (head) { cam.position.set(0, 1.72, 3.5); cam.lookAt(0, 1.61, 0); r.setSize(256, 256, false); } else { cam.position.set(0, 1.3, 8.8); cam.lookAt(0, 1.06, 0); r.setSize(280, 460, false); }
  scene.add(rig.root); rig.root.rotation.y = head ? 0 : slot ? -.22 : .22;
  Object.assign(actor, { mood, act: null, held: act, idleNext: Infinity, eye: { x: 0, y: 0 } }); actor.use(rig); actor.step(1.3, 0, true);
  r.render(scene, cam); const url = r.domElement.toDataURL("image/png");
  scene.remove(rig.root); dispose(rig.root); rig.skeleton.dispose();
  if (album.size > 60) album.delete(album.keys().next().value);
  album.set(key, url); return url;
}
