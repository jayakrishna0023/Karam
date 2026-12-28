// The two people. Bodies, faces, hair and clothes come from him.bin / her.bin (built by tools/bake.py
// from MakeHuman's public-domain assets); jewellery, patterns and props are made here.
import * as THREE from "three";

export const { sin, cos, abs, PI, exp, max, min, sqrt, atan2, asin } = Math;
export const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const smooth = (a, b, x) => { const t = max(0, min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const mat = (color, rough = .7, more = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, ...more });
export const noise = (i) => { const x = sin(i * 127.1) * 43758.5453; return x - Math.floor(x); };
export function mesh(geo, material, parent, x = 0, y = 0, z = 0) { const m = new THREE.Mesh(geo, material); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); return m; }
export const ball = (r, m, p, x, y, z, sx = 1, sy = 1, sz = 1) => { const o = mesh(new THREE.SphereGeometry(r, r < .02 ? 10 : 22, r < .02 ? 8 : 16), m, p, x, y, z); o.scale.set(sx, sy, sz); return o; };
export const group = (p, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); p.add(g); return g; };
export function lock(points, radius, m, parent, flat = 1, closed = false, k = 8) {
  const curve = new THREE.CatmullRomCurve3(points, closed), n = points.length > 20 ? 80 : points.length > 6 ? 24 : 14, geo = new THREE.TubeGeometry(curve, n, 1, k, closed), p = geo.attributes.position, c = V(), v = V();
  for (let i = 0; i <= n; i++) { curve.getPointAt(i / n % (closed ? 1 : 1.01), c); for (let j = 0; j <= k; j++) { const q = i * (k + 1) + j; v.fromBufferAttribute(p, q).sub(c).multiplyScalar(radius(i / n)); v.z *= flat; v.add(c); p.setXYZ(q, v.x, v.y, v.z); } }
  geo.computeVertexNormals(); return mesh(geo, m, parent);
}
export function dispose(o) { o.traverse((m) => { if (m.isMesh || m.isPoints) { if (!m.geometry.userData.keep) m.geometry.dispose(); m.material.dispose(); } }); }

export const SKIN = ["#e3b595", "#cf9a76", "#a97655", "#93664c", "#5f3f2e"];
export const HAIR = ["#17100f", "#2f1b14", "#5a3520", "#a06a38", "#8f8c94"];
export const MAIN = ["#b8294c", "#1a62a0"], DARK = ["#7d1a33", "#0f4371"];
export const GEAR = [{ at: 3, name: "a cosy scarf" }, { at: 10, name: "a gold medal" }, { at: 25, name: "an explorer's backpack" }, { at: 60, name: "a crown" }];
const STYLES = [["short"], ["quiff"], ["curly"], ["long"], ["tied", "bun"], ["braid"], ["tied", "waves"], ["tied", "tail"]];
const HAIRTEX = { tied: "tail", back: "long", bun: "long" };

/* ---------- loading ---------- */
const files = {}, tex = {}, real = {}; // real: whose own fitted face was loaded
const TEX = ["skin-him", "skin-her", "body-him", "body-her", "beard", "eye", "teeth", "brows-him", "brows-her", "lash-him", "lash-her", "shirt", "shirt-n", "jacket", "jacket-n", "jeans-him", "jeans-her", "cloth-him-n", "cloth-her-n", "shoes", "boots", "hair-short", "hair-quiff", "hair-curly", "hair-long", "hair-tail", "hair-braid"];
// "mine" is a private folder with faces fitted to the two people; without it the public ones are used.
export async function loadPeople(base = "/", mine = null) {
  const one = async (who) => {
    let r = mine && await fetch(`${mine}${who}.bin`).catch(() => null); real[who] = !!r?.ok; if (!real[who]) r = await fetch(`${base}${who}.bin`); if (!r.ok) throw new Error(`${who} didn't load`);
    const b = await r.arrayBuffer(), n = new Uint32Array(b, 0, 1)[0], head = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n)));
    files[who] = { ...head, b, o: 4 + n, geo: {} };
  };
  const loader = new THREE.TextureLoader();
  await Promise.all([one("him"), one("her")]);
  await Promise.all([...TEX.map(async (n) => { const own = /^(skin|body)-/.test(n) && real[n.slice(5)], t = tex[n] = await loader.loadAsync(`${own ? mine : base}${n}.webp`); if (!n.endsWith("-n")) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.userData.keep = true; })]);
}
function geometry(F, name) {
  if (F.geo[name]) return F.geo[name];
  const m = F.mesh[name], at = (C, [o, n]) => new C(F.b.slice(F.o + o, F.o + o + n * C.BYTES_PER_ELEMENT)), g = new THREE.BufferGeometry();
  const q = at(Uint16Array, m.p), p = new Float32Array(q.length); for (let i = 0; i < q.length; i++) p[i] = q[i] / 65535 * m.sz + m.lo[i % 3];
  const t = at(Uint16Array, m.t), u = new Float32Array(t.length); for (let i = 0; i < t.length; i++) u[i] = t[i] / 65535 * m.us + m.u0[i % 2];
  if (name === "head") for (let i = 0; i < u.length; i += 2) { u[i] = (u[i] - .59) / .405; u[i + 1] = (u[i + 1] - .185) / .704; } // the face has a texture of its own
  g.setAttribute("position", new THREE.BufferAttribute(p, 3)); g.setAttribute("normal", new THREE.BufferAttribute(at(Int8Array, m.n), 3, true)); g.setAttribute("uv", new THREE.BufferAttribute(u, 2));
  g.setAttribute("skinIndex", new THREE.BufferAttribute(at(Uint8Array, m.bi), 4)); g.setAttribute("skinWeight", new THREE.BufferAttribute(at(Uint8Array, m.bw), 4, true)); g.setIndex(new THREE.BufferAttribute(at(Uint16Array, m.ix), 1));
  if (m.mo && Object.keys(m.mo).length) {
    g.morphTargetsRelative = true; g.morphAttributes.position = Object.entries(m.mo).map(([k, [i, d, z]]) => { const ids = at(Uint16Array, i), v = at(Int16Array, d), a = new Float32Array(p.length); ids.forEach((id, j) => { for (let c = 0; c < 3; c++) a[id * 3 + c] = v[j * 3 + c] / 32767 * z; }); const b = new THREE.BufferAttribute(a, 3); b.name = k; return b; });
  }
  g.userData.keep = true; return (F.geo[name] = g);
}

/* ---------- patterns painted once ---------- */
const paints = {};
export function paint(name, w, h, draw, repeat = null) {
  if (paints[name]) return paints[name];
  const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace; if (repeat) t.repeat.set(...repeat); return (paints[name] = t);
}
const TEAL = "#0d6a57", COPPER = "#b8714a";
function leaf(g, x, y, r, turn, sq = 1) { // the pink woven leaves
  g.save(); g.translate(x, y); g.scale(1, sq); g.rotate(turn); g.fillStyle = "#c76a8c"; g.beginPath();
  for (let i = 0; i <= 90; i++) { const a = i / 90 * 2 * PI, k = r * (.62 + .3 * abs(cos(a * 2.5)) + .05 * cos(a * 26)); g.lineTo(sin(a) * k, -cos(a) * k); } g.fill();
  g.strokeStyle = "#e7a2ba"; g.lineWidth = r * .05; for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(0, r * .75); g.quadraticCurveTo(i * r * .18, 0, sin(i * .62) * r * .75, -cos(i * .62) * r * .75); g.stroke(); }
  g.beginPath(); g.moveTo(0, r * .6); g.lineTo(0, r * 1.25); g.lineWidth = r * .07; g.strokeStyle = "#c76a8c"; g.stroke(); g.restore();
}
function brocade(g, x, y, w, h) { // copper zari border of little diamonds
  g.fillStyle = COPPER; g.fillRect(x, y, w, h); const s = 16; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  for (let j = 0; j * s < h + s; j++) for (let i = 0; i * s < w + s; i++) { const cx = x + i * s + (j % 2) * s / 2, cy = y + j * s; g.strokeStyle = "#7c4a33"; g.lineWidth = 1.6; g.beginPath(); g.moveTo(cx, cy - 7); g.lineTo(cx + 7, cy); g.lineTo(cx, cy + 7); g.lineTo(cx - 7, cy); g.closePath(); g.stroke(); g.fillStyle = "#e6ab7e"; g.fillRect(cx - 1.5, cy - 1.5, 3, 3); }
  g.restore();
}
const silk = (g, w, h) => { g.fillStyle = TEAL; g.fillRect(0, 0, w, h); for (let i = 0; i < h; i += 2) { g.fillStyle = `rgba(${noise(i) > .5 ? "255,255,255" : "0,20,16"},${.02 + .03 * noise(i + 5)})`; g.fillRect(0, i, w, 1); } };
const pallu = () => paint("pallu", 512, 2048, (g, w, h) => { silk(g, w, h); brocade(g, 22, 0, 92, h); brocade(g, w - 114, 0, 92, h); brocade(g, 0, 0, w, 210); g.fillStyle = TEAL; g.fillRect(0, 214, w, 12); [[256, 420], [200, 760], [315, 1080], [205, 1400], [300, 1720]].forEach(([x, y], i) => leaf(g, x, y, 58, i * 1.3, .5)); });
const wrap = () => paint("wrap", 2048, 1024, (g, w, h) => { silk(g, w, h); brocade(g, 0, h - 118, w, 96); for (let i = 0; i < 15; i++) leaf(g, 70 + i * 137, 330 + 330 * noise(i + 3), 40, i * 1.7); });
const dye = () => paint("dye", 1024, 1024, (g, w, h) => {
  g.fillStyle = "#1f49c4"; g.fillRect(0, 0, w, h);
  const cloud = (n, c, r0, r1) => { for (let i = 0; i < n; i++) { const x = noise(i + n) * w, y = noise(i * 1.7 + n * 3) * h, r = r0 + r1 * noise(i + 77), q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, c); q.addColorStop(1, "rgba(30,70,190,0)"); g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r); } };
  cloud(120, "rgba(18,34,140,.6)", 30, 70); cloud(110, "rgba(70,130,235,.55)", 20, 50); for (let i = 0; i < 210; i++) { const x = noise(i + 11) * w, y = noise(i * 2.3 + 5) * h; for (let k = 0; k < 9; k++) { g.fillStyle = `rgba(236,244,255,${.25 + .5 * noise(i + k)})`; g.beginPath(); g.ellipse(x + (noise(i * 9 + k) - .5) * 34, y + (noise(i * 7 + k + 3) - .5) * 26, 2 + 7 * noise(i + k * 3), 1.5 + 4 * noise(i + k * 5), k, 0, 7); g.fill(); } }
});
const weave = () => paint("weave", 64, 64, (g) => { for (let y = 0; y < 64; y += 4) for (let x = 0; x < 64; x += 4) { const v = ((x + y) / 4) % 2 ? 205 : 130; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x, y, 4, 4); } }, [30, 30]);

function badge(r) { const s = new THREE.Shape(); s.moveTo(0, -r); s.bezierCurveTo(-r * 1.5, -r * .1, -r * .95, r * 1.05, 0, r * .4); s.bezierCurveTo(r * .95, r * 1.05, r * 1.5, -r * .1, 0, -r); const g = new THREE.ExtrudeGeometry(s, { depth: r * .25, bevelSize: r * .12, bevelThickness: r * .12, bevelSegments: 3 }); g.translate(0, 0, -r * .12); return g; }
const skins = {};
function skinMap(who, beard) { // the beard is laid over the skin once and kept
  const k = who + beard; if (skins[k]) return skins[k]; if (!beard) return (skins[k] = tex["skin-" + who]);
  const a = tex["skin-" + who].image, c = document.createElement("canvas"); c.width = a.width; c.height = a.height; const g = c.getContext("2d"); g.drawImage(a, 0, 0); if (who === "him" && !real.him) g.drawImage(tex.beard.image, 0, 0, c.width, c.height);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return (skins[k] = t);
}
// Skin lets a little red light through where it turns away from the lamp.
function skinMat(map, tint) {
  return new THREE.MeshPhysicalMaterial({ map, color: tint, roughness: .56, sheen: .35, sheenRoughness: .45, sheenColor: new THREE.Color("#7a2f1c"), specularIntensity: .55, bumpMap: map, bumpScale: .55 });
}

/* ---------- one person ---------- */
export const bodyOf = (a) => a.body ?? (a.hair > 2 ? 0 : 1); // 0 her, 1 him
export function build(avatar, slot, steps = 0) {
  const a = { skin: 2, hair: 0, color: 0, extra: 0, outfit: 0, ...avatar }, body = bodyOf(a), who = body ? "him" : "her", F = files[who], root = new THREE.Group(), inner = group(root), o = a.outfit;
  /* skeleton: resting rotation is "standing with arms down" */
  const bones = [], B = {}, inv = [], q3 = (r) => new THREE.Matrix4().set(r[0], r[3], r[6], 0, r[1], r[4], r[7], 0, r[2], r[5], r[8], 0, 0, 0, 0, 1);
  F.bones.forEach(([name, up, p, r], i) => {
    const b = new THREE.Bone(), M = q3(r); b.name = name; bones.push(b); B[name] = b; const P = V(...p);
    if (up < 0) { inner.add(b); b.position.copy(P); } else { const [, , pp, pr] = F.bones[up], R = q3(pr).transpose(); b.position.copy(P.clone().sub(V(...pp)).applyMatrix4(R)); if (/^f1/.test(name)) b.quaternion.setFromRotationMatrix(R.multiply(M)); bones[up].add(b); }
    b.userData.rest = b.quaternion.clone(); inv.push(q3(r).setPosition(P).invert());
  });
  const at = (n) => F.bones.find((b) => b[0] === n)[2], skeleton = new THREE.Skeleton(bones, inv), faces = [];
  const wear = (name, material) => { const m = new THREE.SkinnedMesh(geometry(F, name), material); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; inner.add(m); m.bind(skeleton, new THREE.Matrix4()); if (m.geometry.morphAttributes.position) { m.dict = {}; m.geometry.morphAttributes.position.forEach((x, i) => { m.dict[x.name] = i; }); m.morphTargetInfluences = m.geometry.morphAttributes.position.map(() => 0); faces.push(m); } return m; };
  /* skin and face */
  const own = new THREE.Color(SKIN[body ? 3 : 1]), want = new THREE.Color(SKIN[a.skin] || SKIN[2]), tint = new THREE.Color(want.r / own.r, want.g / own.g, want.b / own.b), beard = body && (a.extra === 2 || a.extra === 3);
  const hairC = new THREE.Color(HAIR[a.color] || HAIR[0]);
  wear("head", skinMat(skinMap(who, beard), tint));
  const bodyM = skinMat(tex["body-" + who], tint); wear("arms", bodyM); wear("collar", bodyM); if (o === 3 || o === 5) wear("legs", bodyM);
  const laid = a.hair === 1 || a.hair === 6, strand = (n) => new THREE.MeshPhysicalMaterial({ map: tex[n], color: hairC.clone().multiplyScalar(laid ? .8 : 1.5), roughness: .48, side: THREE.DoubleSide, alphaTest: .4, envMapIntensity: laid ? .4 : 1, sheen: laid ? .1 : .5, sheenRoughness: .4, sheenColor: hairC.clone().lerp(new THREE.Color("#caa58a"), .3) });
  const browM = new THREE.MeshStandardMaterial({ map: tex["brows-" + who], color: hairC.clone().lerp(new THREE.Color("#fff"), .25), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, roughness: .8 }); if (!real[who]) wear("brows", browM).castShadow = false;
  wear("lash", new THREE.MeshBasicMaterial({ map: tex["lash-" + who], color: "#0b0706", transparent: true, depthWrite: false, side: THREE.DoubleSide })).castShadow = false; wear("teeth", mat("#ffffff", .35, { map: tex.teeth }));
  const H = B.head, hp = at("head"), eg = geometry(F, "eyes"), eyes = ["eye0", "eye1"].map((k, i) => {
    const c = F[k], e = group(H, c[0] - hp[0], c[1] - hp[1], c[2] - hp[2]); let g = F.geo["ball" + i];
    if (!g) { const p = eg.attributes.position, ix = eg.index.array, pick = []; for (let t = 0; t < ix.length; t += 3) if ((p.getX(ix[t]) > 0) === !!i) pick.push(ix[t], ix[t + 1], ix[t + 2]); g = new THREE.BufferGeometry(); g.setAttribute("position", p.clone()); g.setAttribute("normal", eg.attributes.normal); g.setAttribute("uv", eg.attributes.uv); g.setIndex(pick); g.translate(-c[0], -c[1], -c[2]); g.userData.keep = true; F.geo["ball" + i] = g; }
    mesh(g, new THREE.MeshPhysicalMaterial({ map: tex.eye, color: "#ded6d0", roughness: .5, clearcoat: .55, clearcoatRoughness: .04, envMapIntensity: .45 }), e).castShadow = false; return e;
  });
  /* hair */
  for (const s of STYLES[a.hair] || STYLES[0]) if (s !== "bun" && s !== "waves") wear(s, strand("hair-" + (HAIRTEX[s] || s)));
  const sways = [{ node: B.sway, hang: .8, give: a.hair === 7 ? 1 : .55 }];
  if (a.hair === 4) { const c = [0, F.top - hp[1] - .035, F.lobe[2] - hp[2] - .075]; const bm = mat(hairC.clone().multiplyScalar(1.1), .5); ball(.04, bm, H, ...c); for (let i = 0; i < 9; i++) { const t = mesh(new THREE.TorusGeometry(.031, .0125, 8, 26), bm, H, ...c); t.rotation.set(i * .7, i * 1.1, i); } }
  // Hand-laid locks: each one runs over the skull from a root to a tip, lifting off it on the way.
  const cy = F.eye1[1] + .032, cz = F.lobe[2] + .022, rx = F.headX * .93, ry = F.top - cy, rz = F.brow[2] - cz, skull = (side, up, k) => { const n = V(sin(side) * cos(up), sin(up), cos(side) * cos(up)); return V(n.x * rx * k - hp[0], cy + n.y * (n.y > 0 ? ry : ry * 1.2) * k - hp[1], cz + n.z * (n.z > 0 ? rz : rz * 1.18) * k - hp[2]); };
  // Rows of fine hair rooted on the real hairline, following the head's own surface.
  const rooted = () => { const p = geometry(F, "head").attributes.position, dirs = []; for (let i = 0; i < p.count; i++) { const d = V(p.getX(i), p.getY(i) - cy, p.getZ(i) - cz), r = d.length(); if (d.y > -.05 && abs(p.getX(i)) < F.headX * .97) dirs.push([d.divideScalar(r), r]); }
    return (side, up, lift) => { const n = V(sin(side) * cos(up), sin(up), cos(side) * cos(up)); let w = 0, s = 0; for (const [d, r] of dirs) { const k = exp((d.dot(n) - 1) * 900); w += k; s += k * r; } return n.multiplyScalar(s / w + lift).add(V(-hp[0], cy - hp[1], cz - hp[2])); }; };
  const paths = [], lay = (pts, r, flat = .55) => paths.push([pts, r, flat]);
  const over = (a0, u0, a1, u1, lift, r, seed, curl = .004) => { const pts = []; for (let i = 0; i <= 7; i++) { const t = i / 7, p = skull(a0 + (a1 - a0) * t, u0 + (u1 - u0) * t, (a.hair === 1 ? 1.05 : 1.03) + lift * sin(PI * min(1, .12 + t * .86)) * (1 - .25 * t)); p.x += curl * sin(t * 6 + seed) * t; p.y += curl * cos(t * 5 + seed * 1.7) * t; pts.push(p); } lay(pts, r); };
  const root0 = (a0, u0, a1, u1, l0, l1, r, seed, on) => { const pts = []; for (let i = 0; i <= 6; i++) { const t = i / 6, p = on(a0 + (a1 - a0) * t, u0 + (u1 - u0) * t, l0 + (l1 - l0) * smooth(0, .7, t)); p.x += .002 * sin(t * 5 + seed) * t; pts.push(p); } lay(pts, r, .5); };
  const made = (n) => F.geo[`locks${a.hair}${n}`];
  if (a.hair === 1 && !made("head")) for (let i = 0; i < 420; i++) { // thick on top, swept forward and across, falling over the hairline
    const k = noise(i), q = noise(i + 500), z = noise(i + 900), x0 = (k - .5) * 2.1, front = q < .5; // front row makes the fringe
    const u0 = front ? 1.25 - .25 * z : 1.45 - .15 * z, a0 = front ? x0 + .2 : x0 * 1.7 + (z > .5 ? PI : 0) * (abs(x0) > .5 ? .6 : .9) * Math.sign(x0 || 1), a1 = x0 * 1.02 - .2, u1 = front ? .10 + .13 * sin(x0 * 1.6 + .7) + .30 * z : .92 + .2 * z;
    over(a0, u0, a1, u1, (front ? .13 : .09) + .13 * noise(i + 40), .0040 + .0032 * noise(i + 70), x0 * 5 + z, .009); }
  if (a.hair === 6 && !made("head")) {
    const on = rooted(); for (let i = 0; i < 420; i++) { const s = i % 2 ? 1 : -1, k = noise(i + 60), z = noise(i + 360), x = 1.12 * k; root0(s * (x - .07), .34 - .46 * x * x + .08 * z, s * (x + .8 + .3 * k), .92 - .85 * k + .15 * z, -.0005, .008 + .009 * k + .004 * z, .0020 + .0016 * noise(i + 17), i, on); }
    for (let i = 0; i < 320; i++) { const s = i % 2 ? 1 : -1, k = noise(i), z = noise(i + 300); over(s * (.03 + .30 * k * k), 1.32 - .86 * k + .08 * z, s * (1.75 + .5 * z), .62 - .75 * k + .25 * z, .022 + .026 * z, .0026 + .0018 * noise(i + 9), i * 1.3, .0015); } // drawn back from a soft middle parting
    const [lx, , lz] = F.lobe, ey = F.eye1[1]; for (const s of [-1, 1]) for (let i = 0; i < 7; i++) lay([[s * (.046 + i * .003), ey + .066, lz + .072 - i * .006], [s * (lx * .90 + .002 * i), ey + .03, lz + .046 - i * .005], [s * (lx * .95 + .004 * sin(i)), ey - .02 - .006 * i, lz + .030 - i * .003], [s * (lx * .93 + .005 * sin(i * 2)), ey - .055 - .012 * i, lz + .026 - i * .003], [s * (lx * .86 + .006 * cos(i)), ey - .085 - .016 * i, lz + .020 - i * .002]].map(([x, y, z]) => V(x - hp[0], y - hp[1], z - hp[2])), .0011, .7);
  }
  const bundle = (list, parent) => { // all locks as one mesh, each a slightly different shade
    const lockMat = new THREE.MeshPhysicalMaterial({ color: hairC, vertexColors: true, roughness: .42, specularIntensity: .7, envMapIntensity: .6, side: THREE.DoubleSide }), kept = `locks${a.hair}${parent.name}`; if (F.geo[kept]) return mesh(F.geo[kept], lockMat, parent);
    const P = [], NN = [], C = [], I = [], seg = 9, K = 5, c = V(), t = V(), o1 = V(), o2 = V(), n = V(); list.forEach(([pts, r, flat], id) => { const cv = new THREE.CatmullRomCurve3(pts), base = P.length / 3, sh = .55 + .6 * noise(id + 5); for (let i = 0; i <= seg; i++) { const q = i / seg; cv.getPoint(q, c); cv.getTangent(q, t); o1.copy(c); o1.y -= parent === H ? .04 : 1; if (parent !== H) o1.set(c.x, 0, c.z); o1.addScaledVector(t, -o1.dot(t)).normalize(); o2.crossVectors(t, o1); const w = r * sqrt(max(.0, 1 - (q * 1.02) ** 3)) * (.45 + .55 * min(1, q * 4)) + .0001; for (let j = 0; j < K; j++) { const g = j / K * 2 * PI; n.copy(o1).multiplyScalar(sin(g)).addScaledVector(o2, cos(g)); P.push(c.x + (o1.x * sin(g) * flat + o2.x * cos(g)) * w, c.y + (o1.y * sin(g) * flat + o2.y * cos(g)) * w, c.z + (o1.z * sin(g) * flat + o2.z * cos(g)) * w); NN.push(n.x, n.y, n.z); C.push(sh, sh, sh); if (i < seg) { const A = base + i * K + j, B1 = base + i * K + (j + 1) % K; I.push(A, B1, A + K, B1, B1 + K, A + K); } } } });
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(NN, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.userData.keep = true; F.geo[kept] = g; return mesh(g, lockMat, parent);
  };
  if (paths.length || made("head")) bundle(paths, H);
  if (a.hair === 6) { // long waves, loose behind the shoulders
    const w0 = at("sway"), nk = at("neck")[1], long = []; for (let i = 0; i < 170 && !made("sway"); i++) { const s = noise(i + 21) * 2 - 1, ang = s * 1.62, dep = noise(i + 4), k = .86 + .12 * dep, len = .30 + .12 * noise(i + 8), pts = []; for (let j = 0; j <= 9; j++) { const t = j / 9, y = F.lobe[1] + .055 - t * (len + .055), low = smooth(nk + .05, nk - .05, y), wv = .009 * smooth(.1, .5, t); pts.push(V(sin(ang) * F.headX * k * (1 + .22 * low) + wv * sin(t * 13 + i % 7 + dep) - w0[0], y - w0[1], min(F.lobe[2] - .018, F.lobe[2] - .018 - cos(ang) * .085 * k) * (1 - low) + low * (at("neck")[2] - .088 - .03 * cos(ang) - .02 * dep) + wv * cos(t * 11 + i % 5) - w0[2])); } long.push([pts, .0058 + .004 * noise(i + 2), .6]); }
    bundle(long, B.sway);
  }
  /* where things hang */
  const S = B.spine, sp = at("spine"), ringAt = (i, out = 0, dy = 0) => { const n = F.ring.length / 3, i0 = Math.floor(i), fr = i - i0; if (fr > .001) return ringAt(i0, out, dy).lerp(ringAt(i0 + 1, out, dy), fr); const k = ((i0 % n) + n) % n * 3, x = F.ring[k], z = F.ring[k + 2], c = at("neck")[2], r = Math.hypot(x, z - c) || 1; return V(x * (1 + out / r) - sp[0], F.ring[k + 1] + dy - sp[1], c + (z - c) * (1 + out / r) - sp[2]); };
  const C = F.chest, chestAt = (x, y, out = .004) => { const u = max(0, min(C.nx - 1.001, (x - C.x0) / C.dx)), v = max(0, min(C.z.length / C.nx - 1.001, (y - C.y0) / C.dy)), i = Math.floor(u), j = Math.floor(v), g = (a_, b_) => C.z[b_ * C.nx + a_]; return V(x - sp[0], y - sp[1], (g(i, j) * (1 - u + i) + g(i + 1, j) * (u - i)) * (1 - v + j) + (g(i, j + 1) * (1 - u + i) + g(i + 1, j + 1) * (u - i)) * (v - j) + out + (o === 5 ? .022 : 0) - sp[2]); };
  const neckY = at("neck")[1];
  /* clothes */
  const fine = (color, n, more = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: .84, sheen: .5, sheenRoughness: .6, sheenColor: new THREE.Color(color).lerp(new THREE.Color("#fff"), .4).multiplyScalar(.4), side: THREE.DoubleSide, normalMap: n && tex[n], normalScale: new THREE.Vector2(.9, .9), ...more });
  const clothN = `cloth-${who}-n`, legsM = (c) => fine(c, clothN, { map: tex["jeans-" + who] }), plain = (c) => fine(c, clothN, {}), silkM = (map) => new THREE.MeshPhysicalMaterial({ map, color: "#ffffff", roughness: .42, sheen: 1, sheenRoughness: .35, sheenColor: new THREE.Color("#2f9a80").multiplyScalar(.5), side: THREE.DoubleSide, metalness: .06 });
  const gold = mat("#d9a23a", .28, { metalness: .85 }), trim = mat(DARK[slot], .8);
  if (o === 4) { wear("shirt", fine("#ffffff", "shirt-n", { map: tex.shirt })); wear("jeans", fine("#0d0d10", null, { sheen: .15 })); // an open collar, folded over
    const cols = 34, g = new THREE.PlaneGeometry(1, 1, cols, 3), p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i <= cols; i++) { const q = i / cols * 2 - 1, e = smooth(.72, 1, abs(q)), rows = [ringAt(q * 16.2, .012, -.012), ringAt(q * 16.2, .014, .016 - .010 * e), ringAt(q * 16.4, .026 + .004 * e, .013 - .016 * e), ringAt(q * (16.4 + e * .6), .044 + .012 * e, -.018 - .026 * e)]; rows.forEach((v, j) => { p.setXYZ(j * (cols + 1) + i, v.x, v.y, v.z); uv.setXY(j * (cols + 1) + i, i / cols * 9, j / 3); }); } g.computeVertexNormals();
    mesh(g, fine("#ffffff", null, { map: paint("stripe", 128, 16, (c, w, h) => { c.fillStyle = "#efe8da"; c.fillRect(0, 0, w, h); c.fillStyle = "#6c6a70"; c.fillRect(30, 0, 9, h); c.fillRect(94, 0, 9, h); }) }), S); }
  else if (o === 1) { wear("jacket", fine("#c9cbb8", "jacket-n", { map: tex.jacket })); wear("jeans", legsM("#ffffff")); }
  else if (o === 5) { wear("tee", fine("#ffffff", clothN, { map: dye() })); wear("skirt", silkM(wrap())); wear("pallu", silkM(pallu())); }
  else { const c = MAIN[slot]; wear("tee", plain(c)); if (o === 2) wear("kurta", plain(c)); if (o === 3) wear("dress", plain(c)); if (o !== 3) wear("jeans", o === 2 ? fine("#efe6d3", clothN) : legsM("#ffffff")); }
  if (o !== 5) wear(o === 2 || o === 4 ? "boots" : "shoes", mat(o === 4 ? "#4a3a34" : "#ffffff", .6, { map: tex[o === 2 || o === 4 ? "boots" : "shoes"], side: THREE.DoubleSide }));

  const strip = (pts, w, m) => { // a flat strap lying on the body along these points
    const curve = new THREE.CatmullRomCurve3(pts), n = 44, g = new THREE.PlaneGeometry(1, 1, 1, n), p = g.attributes.position, axis = V(0, 0, at("neck")[2] - sp[2]);
    for (let k = 0; k <= n; k++) { const c = curve.getPointAt(k / n), t = curve.getTangentAt(k / n), out = V(c.x * .6, .06, c.z - axis.z).normalize(), side = V().crossVectors(t, out).normalize().multiplyScalar(w / 2); p.setXYZ(k * 2, c.x - side.x, c.y - side.y, c.z - side.z); p.setXYZ(k * 2 + 1, c.x + side.x, c.y + side.y, c.z + side.z); }
    g.computeVertexNormals(); m.side = THREE.DoubleSide; return mesh(g, m, S);
  };
  // Round the back of the neck and down the front to one point.
  const loop = (y1, w, m, out = .01) => { const n = 40, pts = []; for (const k of [30, 33, 37, 40, 43, 47, 50]) pts.push(ringAt(k, .016, .012)); const y0 = at("shoulder1")[1] - .01, side = (s) => [.0, .3, .62, 1].map((t) => chestAt(s * (.07 * (1 - t) + .002), y0 + (y1 - y0) * t, out)); return strip([...side(1).reverse(), ...pts, ...side(-1)], w, m); };
  if (a.extra === 1 || a.extra === 3) {
    const f = mat("#20222e", .3, { metalness: .4 }), glass = new THREE.MeshPhysicalMaterial({ color: "#ffffff", transparent: true, opacity: .12, roughness: .05, depthWrite: false }), y = F.eye1[1] - hp[1] - .002, z = F.brow[2] - hp[2] + .006, ex = F.eye1[0];
    for (const s of [-1, 1]) { const r = group(H, s * (ex + .003), y, z); r.rotation.y = s * .12; const ring = mesh(new THREE.TorusGeometry(.0235, .0014, 8, 40), f, r); ring.scale.y = .86; mesh(new THREE.CircleGeometry(.023, 32), glass, r).castShadow = false; lock([V(s * (ex + .025), y + .004, z - .004), V(s * (F.headX * .95), y + .004, z - .05), V(s * F.headX * .97, y - .002, F.lobe[2] - hp[2] - .005)], () => .0014, f, H); }
    lock([V(-ex + .021, y + .003, z + .002), V(0, y + .007, z + .005), V(ex - .021, y + .003, z + .002)], () => .0013, f, H);
  }
  if (a.extra === 4) ball(.0026, mat(body ? "#d9822b" : "#e0bd78", .35), H, 0, F.brow[1] - .009 - hp[1], F.brow[2] - hp[2] + .0002, 1, 1, .45);
  if (a.extra === 4 || a.extra === 5) for (const s of [-1, 1]) { // jhumkas
    const drop = group(H, s * (F.lobe[0] + .001) - hp[0], F.lobe[1] + .004 - hp[1], F.lobe[2] + .003 - hp[2]); sways.push({ node: drop, hang: .9, give: 1.4 }); ball(.0042, gold, drop, 0, 0, 0); mesh(new THREE.TorusGeometry(.005, .0009, 8, 22), gold, drop, 0, -.007, 0);
    const bell = mesh(new THREE.LatheGeometry([[.0005, .012], [.004, .0105], [.0075, .006], [.0095, 0], [.0088, -.0008]].map(([x, y]) => new THREE.Vector2(x, y)), 22), gold, drop, 0, -.025, 0); gold.side = THREE.DoubleSide; bell.castShadow = false; for (let i = 0; i < 9; i++) ball(.0014, gold, drop, sin(i * .698) * .0085, -.0275, cos(i * .698) * .0085);
  }
  if (o === 5) { // antique gold choker
    const lace = paint("lace", 2048, 256, (g, w, h) => { // pierced gold: scrolls, flowers and a scalloped edge
      const N = 24, s = w / N, gold2 = (v) => `rgb(${v},${v * .74 | 0},${v * .34 | 0})`, ring = (x, y, r, lw, v) => { g.lineWidth = lw; g.strokeStyle = gold2(v); g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke(); }, dot = (x, y, r, v) => { g.fillStyle = gold2(v); g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
      g.clearRect(0, 0, w, h); for (let i = -1; i <= N; i++) { const x = (i + .5) * s; for (const [y, r] of [[52, 27], [112, 32], [176, 34]]) { ring(x, y, r, 11, 150); ring(x, y, r, 5, 250); for (let k = 0; k < 6; k++) dot(x + cos(k * 1.047) * r * .52, y + sin(k * 1.047) * r * .52, 8, 215); dot(x, y, 7, 255); ring(x + s / 2, y + 28, 15, 9, 170); ring(x + s / 2, y + 28, 15, 4, 245); dot(x + s / 2, y + 28, 6, 235); } for (const y of [10, 22]) for (let k = 0; k < 5; k++) dot(x + (k - 2) * s / 5, y, 8, 200 + 50 * (k % 2)); dot(x, 222, 14, 215); dot(x, 244, 9, 250); dot(x + s / 2, 226, 9, 235); }
    }), lm = new THREE.MeshStandardMaterial({ map: lace, bumpMap: lace, bumpScale: 3, metalness: .85, roughness: .34, alphaTest: .45, side: THREE.DoubleSide }), lp = [], lu = [], li = []; for (let i = 0; i <= 80; i++) for (let j = 0; j <= 4; j++) { const p = ringAt(i / 2, .005 + j * .0032, .026 - j * .0125); lp.push(p.x, p.y, p.z); lu.push(i / 80, 1 - j / 4); if (i < 80 && j < 4) { const q = i * 5 + j; li.push(q, q + 1, q + 5, q + 1, q + 6, q + 5); } }
    const lg = new THREE.BufferGeometry(); lg.setAttribute("position", new THREE.Float32BufferAttribute(lp, 3)); lg.setAttribute("uv", new THREE.Float32BufferAttribute(lu, 2)); lg.setIndex(li); lg.computeVertexNormals(); mesh(lg, lm, S);
    const old = mat("#b98a35", .36, { metalness: .9 }); lock(Array.from({ length: 40 }, (_, i) => ringAt(i, .004, .027)), () => .0016, old, S, 1, true, 6);
  }
  if (o === 4) { // lanyard, watch and bracelet
    const red = mat("#c8202c", .7), low = C.y0 + .155; loop(low, .013, red, .015);
    const card = group(S); card.position.copy(chestAt(0, low - .055, .014)); sways.push({ node: card, hang: .1, give: .35, out: true }); mesh(new THREE.BoxGeometry(.054, .082, .002), mat("#f4f4f8", .35), card, 0, -.012, 0); mesh(new THREE.BoxGeometry(.054, .042, .0024), mat("#7c6fb0", .4), card, 0, .008, 0); ball(.009, mat("#8d6249", .7), card, 0, .012, .0012, 1, 1.15, .2); ball(.013, mat("#23262f", .7), card, 0, -.006, .0012, 1, .6, .15); mesh(new THREE.CylinderGeometry(.003, .003, .022, 8), gold, card, 0, .04, 0);
  }
  if (o === 4 || o === 0) { const steel = mat("#b9b4a4", .28, { metalness: .9 }), wr = B.hand1.position.y, r = body ? .031 : .026; const w = mesh(new THREE.TorusGeometry(r, .0055, 8, 32), steel, B.elbow1, 0, wr + .018, 0); w.rotation.x = PI / 2; w.scale.set(1, 1.12, 1.6); const f = mesh(new THREE.BoxGeometry(.007, .027, .026), mat("#1b2320", .15), B.elbow1, r + .004, wr + .018, 0); f.castShadow = false; const b = mesh(new THREE.TorusGeometry(r + .001, .0022, 8, 32), gold, B.elbow0, 0, wr + .022, 0); b.rotation.x = PI / 2 + .1; b.scale.y = 1.12; }
  if (o === 5 || o === 2 && !body) for (const s of [0, 1]) for (let i = 0; i < 4; i++) { const b = mesh(new THREE.TorusGeometry(body ? .034 : .0285, .0018, 8, 34), i % 2 ? mat("#0d6a57", .3) : gold, B["elbow" + s], 0, B.hand1.position.y + .02 + i * .0052, 0); b.rotation.x = PI / 2; b.scale.y = 1.12; }

  /* things to hold */
  const props = { book: group(inner), bottle: group(inner), love: group(inner) };
  mesh(badge(.1), mat("#e0315f", .35), props.love); const cover = mat(DARK[1 - slot], .6), paper = mat("#fffaf0", .8);
  for (const s of [-1, 1]) { const page = group(props.book); page.rotation.y = s * .28; mesh(new THREE.BoxGeometry(.13, .19, .008), cover, page, s * .065, 0, 0); mesh(new THREE.BoxGeometry(.12, .176, .016), paper, page, s * .063, 0, .011); }
  const glass = new THREE.MeshPhysicalMaterial({ color: "#a9dcf7", transparent: true, opacity: .45, roughness: .08 }), wet = mat("#3f9fe0", .15), bt = group(props.bottle); mesh(new THREE.CapsuleGeometry(.031, .125, 8, 24), glass, bt); mesh(new THREE.CapsuleGeometry(.027, .075, 8, 20), wet, bt, 0, -.024, 0); mesh(new THREE.CylinderGeometry(.013, .017, .03, 18), glass, bt, 0, .1, 0); mesh(new THREE.CylinderGeometry(.0155, .0155, .012, 18), mat("#3d3a78"), bt, 0, .092, 0);
  const hearts = Array.from({ length: 5 }, (_, i) => { const h = mesh(badge(.05), mat(i % 2 ? "#ff6f91" : "#e0315f", .4), root); h.castShadow = false; return h; });
  const zs = Array.from({ length: 3 }, () => { const z = group(root), m = mat("#ffffff", .6, { emissive: "#8f8be0", emissiveIntensity: .5 }); lock([V(-.026, .03, 0), V(.026, .03, 0)], () => .006, m, z); lock([V(.026, .03, 0), V(-.026, -.03, 0)], () => .006, m, z); lock([V(-.026, -.03, 0), V(.026, -.03, 0)], () => .006, m, z); return z; });
  for (const p of [props.book, props.bottle, props.love, ...hearts, ...zs]) p.scale.setScalar(.0001);

  /* earned by walking the path */
  if (steps >= 3) { const m = mat(slot ? "#d8a537" : "#e8d9bd", .95, { bumpMap: weave(), bumpScale: 1.5 }); lock(Array.from({ length: 40 }, (_, i) => ringAt(i, .022 + .006 * sin(i * .9), .012 + .006 * sin(i * .6))), (t) => .025 + .003 * sin(t * 40), m, S, 1, true, 12); const y = neckY + .0, e = [chestAt(.045, y - .05, .035), chestAt(.055, y - .15, .024), chestAt(.05, y - .27, .02)]; const tail = group(S); tail.position.copy(e[0]); sways.push({ node: tail, hang: .3, give: .3, out: true }); lock(e.map((p) => p.clone().sub(e[0])), (q) => .024 + .008 * q, m, tail, .4, false, 12); }
  if (steps >= 10) { const y = C.y0 + .2, r = mat(DARK[slot], .7); loop(y, .012, r, .013); const d = mesh(new THREE.CylinderGeometry(.03, .03, .006, 36), gold, S); d.position.copy(chestAt(0, y - .025, .016)); d.rotation.x = PI / 2; const h = mesh(badge(.013), trim, S); h.position.copy(d.position); h.position.z += .005; }
  if (steps >= 25) { const m = mat("#2f6b57", .85, { bumpMap: weave(), bumpScale: 1.2 }), dk = mat("#1d473a", .9), y = at("shoulder1")[1] - sp[1], z = -.17; ball(.15, m, S, 0, y - .14, z - .03, .95, 1.25, .58); ball(.09, dk, S, 0, y - .22, z - .115, 1.1, .75, .4); for (const s of [-1, 1]) lock([V(s * .09, y + .02, -.1), V(s * .1, y + .058, -.01), chestAt(s * .105, at("shoulder1")[1] - .05, .02), chestAt(s * .125, at("shoulder1")[1] - .2, .012), V(s * .15, y - .27, -.02), V(s * .1, y - .28, -.12)], () => .011, dk, S); const r = mesh(new THREE.CapsuleGeometry(.04, .2, 8, 18), mat("#d8a537", .9), S, 0, y + .06, z); r.rotation.z = PI / 2; }
  if (steps >= 60) { const c = group(H, 0, F.top - hp[1] - .012, -.0 + F.lobe[2] - hp[2] + .01); c.rotation.x = -.08; mesh(new THREE.CylinderGeometry(.088, .08, .03, 48, 1, true), mat("#d9a23a", .25, { metalness: .9, side: THREE.DoubleSide }), c); for (let i = 0; i < 9; i++) { const t = i / 9 * 2 * PI; mesh(new THREE.ConeGeometry(.017, .042, 14), gold, c, sin(t) * .086, .032, cos(t) * .086); ball(.006, mat(i % 2 ? MAIN[slot] : "#f7f3ea", .2), c, sin(t) * .086, .055, cos(t) * .086); } }

  H.scale.setScalar(1.06); // a touch larger, so faces read on a phone
  const arms = [0, 1].map((i) => ({ s: i ? 1 : -1, clav: B["clav" + i], shoulder: B["shoulder" + i], elbow: B["elbow" + i], hand: B["hand" + i], fingers: [2, 3, 4, 5].map((f) => [1, 2, 3].map((j) => B[`f${f}${j}${i}`])), thumb: [1, 2, 3].map((j) => B[`f1${j}${i}`]) }));
  const legs = [0, 1].map((i) => ({ s: i ? 1 : -1, hip: B["hip" + i], knee: B["knee" + i], foot: B["foot" + i] }));
  return { root, inner, body, mouth: [F.eye1[1] - .064 - hp[1], F.nose - hp[2] - .008], hips: B.hips, hipY: at("hips")[1], spine: S, neck: B.neck, head: H, arms, legs, eyes, faces, props, hearts, zs, skeleton, tall: F.top, headAt: hp, skirted: o === 5 || o === 3, sways: sways.map((s) => ({ ...s, x: 0, z: 0, vx: 0, vz: 0 })) };
}
