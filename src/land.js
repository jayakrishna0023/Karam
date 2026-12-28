// One hilltop and one sunrise, shared by both people. The sky brightens with everything they get done today,
// and the hilltop fills up as their steps add up.
import * as THREE from "three";
import { sin, cos, abs, PI, exp, max, min, sqrt, atan2, V, smooth, mat, noise, mesh, ball, group, lock, paint, dispose } from "./people.js";

export const GROWS = [{ at: 5, name: "a lantern" }, { at: 15, name: "a blossom tree" }, { at: 40, name: "a bench for two" }];
const SKY = `
uniform float p, hz, asp, near; varying vec2 q;
float h1(float n){return fract(sin(n*127.1)*43758.5453);} float h2(vec2 v){return fract(sin(dot(v,vec2(127.1,311.7)))*43758.5453);}
float n1(float x){float i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(h1(i),h1(i+1.),f);}
float n2(vec2 v){vec2 i=floor(v),f=fract(v);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float ridge(float x){float s=0.,a=.5;for(int i=0;i<6;i++){s+=a*n1(x);x=x*2.03+7.1;a*=.5;}return s;}
float fbm(vec2 v){float s=0.,a=.5;for(int i=0;i<6;i++){s+=a*n2(v);v=v*2.07+vec2(3.1,1.7);a*=.52;}return s;}
vec3 three(vec3 a,vec3 b,vec3 c){return p<.5?mix(a,b,p*2.):mix(b,c,p*2.-1.);}
vec2 sunAt(){return vec2(.5*asp,hz+mix(.03,clamp(.69-hz,.06,.22),p));}
vec3 sky(vec2 v){
  float y=max(0.,(v.y-hz)/(1.-hz));
  vec3 top=three(vec3(.035,.045,.17),vec3(.09,.17,.42),vec3(.06,.24,.58)), mid=three(vec3(.23,.12,.32),vec3(.62,.33,.36),vec3(.27,.55,.84)), low=three(vec3(.86,.31,.19),vec3(1.,.62,.31),vec3(.95,.83,.66));
  vec3 c=mix(low,mid,smoothstep(0.,.36,y)); c=mix(c,top,smoothstep(.22,.95,y));
  float d=distance(v,sunAt()); vec3 glow=three(vec3(1.,.42,.2),vec3(1.,.72,.36),vec3(1.,.93,.76)); c+=glow*(.55*exp(-d*5.)+.35*exp(-d*13.)); c=mix(c,three(vec3(1.5,.86,.5),vec3(1.8,1.4,.85),vec3(2.,1.9,1.6)),smoothstep(.046,.042,d));
  float st=step(.9975,h2(floor(v*vec2(190.))))*smoothstep(.35,.8,y)*smoothstep(.4,0.,p); c+=st*.8*h2(floor(v*190.)+3.);
  float w=fbm(vec2(v.x*1.7+3.,(v.y-hz)*6.2+1.)), k=smoothstep(.50,.80,w)*smoothstep(.02,.22,y); float lit=fbm(vec2(v.x*1.7+3.,(v.y-hz)*6.2+1.22)); vec3 cl=mix(three(vec3(.95,.45,.35),vec3(1.,.72,.52),vec3(1.,.98,.95)),three(vec3(.22,.14,.33),vec3(.60,.42,.52),vec3(.70,.78,.90)),smoothstep(.38,.72,lit)); return mix(c,cl,k*.85);
}
void main(){
  vec2 v=vec2(q.x*asp,q.y); vec3 c=sky(v), haze=three(vec3(.62,.27,.30),vec3(.98,.66,.47),vec3(.78,.87,.93)), deep=three(vec3(.07,.06,.17),vec3(.17,.20,.24),vec3(.13,.29,.30)); float sx=v.x-sunAt().x;
  for(int i=0;i<4;i++){ float f=float(i), r=ridge(v.x*(1.5+f*.75)+f*13.7+4.), dip=.05*exp(-sx*sx*9.)*(1.+f*.5), h=hz+(.215-f*.047)*r*1.25-.012*f-dip; float e=smoothstep(.0018,-.0018,v.y-h); float tex=fbm(v*vec2(16.+f*10.,30.+f*14.)); vec3 m=mix(haze,deep,.20+f*.21)*(.86+.28*tex); m+=haze*.35*exp(-(h-v.y)*42.)*exp(-abs(sx)*1.6); float fog=smoothstep(hz+.07,hz-.03,v.y)*(.62-f*.10); c=mix(c,mix(m,haze,fog),e); }
  float shore=hz-.030-.010*ridge(v.x*3.+40.);
  if(v.y<shore){ float dy=shore-v.y, rip=(n2(vec2(v.x*9./(.05+dy),v.y*420.))-.5)*.028*(.2+dy*7.); vec3 w=sky(vec2(v.x+rip,shore+dy*1.55+.01)); w=mix(w*three(vec3(.62,.60,.80),vec3(.80,.76,.78),vec3(.55,.74,.85)),deep*1.7,.16+dy*.7); float gl=exp(-pow(sx/(.020+dy*.30),2.))*step(.52,n2(vec2(v.x*42./(.12+dy*2.),v.y*330.))); w+=gl*three(vec3(1.,.42,.2),vec3(1.,.76,.42),vec3(1.,.96,.84))*.75; c=w; }
  for(int i=0;i<2;i++){ float f=float(i), side=abs(sx)/asp; float h=hz-.135-f*.075+near*(.085-f*.02)+.30*pow(max(0.,side-.02),1.35)+.055*ridge(v.x*(3.2+f*2.)+60.+f*9.); float bump=.011*ridge(v.x*70.+f*31.); float e=smoothstep(.0015,-.0015,v.y-h-bump); vec2 tv=v*vec2(150.-f*45.,175.-f*52.); float t0=n2(tv)*.6+n2(tv*2.3)*.4, t1=n2(tv+vec2(-.25*clamp(sx*5.,-1.,1.),.45))*.6+n2(tv*2.3+vec2(0.,.6))*.4; float tr=clamp(.42+(t0-t1)*.55+.35*(fbm(v*vec2(9.,14.))-.5),0.,1.); vec3 g=three(vec3(.045,.06,.10),vec3(.13,.17,.09),vec3(.10,.22,.08))*(1.+f*.25)*(.45+1.15*tr); g+=haze*.30*exp(-(h+bump-v.y)*60.)*exp(-abs(sx)*1.3); c=mix(c,mix(g,haze,.24-f*.13),e); }
  c*=1.-.32*smoothstep(.72,1.,q.y)*smoothstep(.2,.7,p); c+=(h2(v*911.)-.5)*.012; gl_FragColor=vec4(c,1.);
}`;
const skyScene = () => { const u = { p: { value: 0 }, hz: { value: .5 }, asp: { value: 1 }, near: { value: 0 } }, s = new THREE.Scene(); s.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: u, vertexShader: "varying vec2 q;void main(){q=uv;gl_Position=vec4(position.xy,0.,1.);}", fragmentShader: SKY, depthTest: false }))); return { s, u }; }, FLAT = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
let still;
// The same view as a square picture, with its horizon half way up, for the path.
export function viewPicture(r, p) { still ??= skyScene(); still.u.p.value = p; still.u.near.value = 1; r.setSize(900, 900, false); const was = r.toneMapping; r.toneMapping = THREE.NoToneMapping; r.render(still.s, FLAT); r.toneMapping = was; return r.domElement.toDataURL("image/jpeg", .88); }
export class Land {
  constructor(scene, r) {
    this.scene = scene; this.r = r; this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }); const { s, u } = skyScene(); this.sky = s; this.u = u; this.flat = FLAT; scene.background = this.rt.texture; this.air();
  }
  view(cam, w, h) { const k = min(1.5, devicePixelRatio) * min(1, 1100 / max(w, h)); this.rt.setSize(max(4, Math.round(w * k)), max(4, Math.round(h * k))); const e = cam.position.clone().add(V(0, 0, -1000)); this.u.hz.value = max(.3, min(.8, e.project(cam).y / 2 + .5 + .03)); this.u.asp.value = w / h; this.painted = null; }
  paintSky(p) { const key = p.toFixed(3); if (key === this.painted) return; this.painted = key; this.u.p.value = p; const was = this.r.getRenderTarget(); this.r.setRenderTarget(this.rt); this.r.render(this.sky, this.flat); this.r.setRenderTarget(was); }
  grow(steps) {
    const key = `${min(60, steps)}/${GROWS.filter((g) => steps >= g.at).length}`; if (key === this.grown) return; this.grown = key;
    if (this.hill) { this.scene.remove(this.hill); dispose(this.hill); }
    const g = this.hill = group(this.scene), RAD = 1.9, c = new THREE.Color(), a1 = new THREE.Color("#2f5f33"), a2 = new THREE.Color("#6f9a46"), pos = [], col = [], idx = [], rings = 34, seg = 96, high = (x, z) => { const r = Math.hypot(x, z); return .02 * sin(x * 3.1 + 1) * cos(z * 2.7) * smooth(.45, 1, r) - .55 * smooth(.9, 2.3, r); };
    for (let i = 0; i <= rings; i++) for (let j = 0; j <= seg; j++) { const r = RAD * i / rings, t = j / seg * 2 * PI, x = sin(t) * r * 1.35, z = cos(t) * r * .95; pos.push(x, high(x, z) - .004, z); const path = exp(-(((x - .1 * sin(z * 3)) / .5) ** 4)) * smooth(-.4, .1, z); c.copy(a1).lerp(a2, .5 + .3 * sin(x * 7 + z * 4) * cos(z * 6) + .3 * (noise(i * 97 + j) - .5)); c.lerp(this.tan ||= new THREE.Color("#a98a5c"), path * .5); col.push(c.r, c.g, c.b); }
    for (let i = 0; i < rings; i++) for (let j = 0; j < seg; j++) { const a = i * (seg + 1) + j, b = a + seg + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    const turf = new THREE.BufferGeometry(); turf.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); turf.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); turf.setIndex(idx); turf.computeVertexNormals(); mesh(turf, mat("#ffffff", 1, { vertexColors: true }), g).castShadow = false;
    // Bent blades of grass, all in one draw call.
    const bg = new THREE.PlaneGeometry(.011, .1, 1, 3), bp = bg.attributes.position; for (let i = 0; i < bp.count; i++) { const y = bp.getY(i) + .05, k = y / .1; bp.setXYZ(i, bp.getX(i) * (1 - k * .85), y, .028 * k * k); } bg.computeVertexNormals();
    const N = 5200, m4 = new THREE.Matrix4(), e = new THREE.Euler(), q = new THREE.Quaternion(), grass = new THREE.InstancedMesh(bg, mat("#ffffff", .85, { side: THREE.DoubleSide }), N);
    for (let i = 0; i < N; i++) { const t = noise(i) * 2 * PI, r = RAD * sqrt(noise(i + 4000)), x = sin(t) * r * 1.35, z = cos(t) * r * .95, open = min(1, max(abs(x) / .62, z < 0 ? -z / .22 : 0)), s = (.25 + .75 * open * open) * (.6 + .85 * noise(i + 800)); e.set((noise(i + 9) - .5) * .5, noise(i + 31) * 6.3, (noise(i + 19) - .5) * .5); m4.compose(V(x, high(x, z) - .004, z), q.setFromEuler(e), V(1 + noise(i + 3) * .6, s, 1)); grass.setMatrixAt(i, m4); grass.setColorAt(i, c.set(["#4a7f3a", "#6d9f48", "#8fb65a", "#3c6d35", "#a8b862"][i % 5])); }
    grass.receiveShadow = true; g.add(grass);
    const rock = mat("#8b8a86", .95, { flatShading: true }); for (const [x, z, r] of [[-1.15, .2, .1], [-1.02, .34, .06], [1.2, -.3, .13], [1.02, .42, .05]]) { const s = mesh(new THREE.DodecahedronGeometry(r, 1), rock, g, x, high(x, z) + r * .2, z), sp = s.geometry.attributes.position; for (let i = 0; i < sp.count; i++) { const k = .86 + .28 * noise(Math.round(sp.getX(i) * 400) + Math.round(sp.getY(i) * 700) * 3.1 + Math.round(sp.getZ(i) * 500) * 7.7); sp.setXYZ(i, sp.getX(i) * k, sp.getY(i) * k * .75, sp.getZ(i) * k); } s.geometry.computeVertexNormals(); }
    // Flowers: every step the two of you take adds one.
    const stem = mat("#4c7a3b"), eye = mat("#e0a72e"), petals = ["#fbf7ef", "#f3a9bd", "#f1c453", "#c9a4e0"].map((x) => mat(x, .7, { side: THREE.DoubleSide })), petal = new THREE.CircleGeometry(.0125, 10); petal.scale(.62, 1, 1); petal.translate(0, .012, 0); petal.rotateX(-PI / 2 + .45);
    const count = min(64, 10 + steps * 2), P = petals.map((m) => new THREE.InstancedMesh(petal, m, 7 * 17)), used = [0, 0, 0, 0], stems = new THREE.InstancedMesh(new THREE.CylinderGeometry(.0018, .0026, 1, 5), stem, count), eyes = new THREE.InstancedMesh(new THREE.SphereGeometry(.0062, 8, 6), eye, count);
    for (let i = 0; i < count; i++) { const s = i % 2 ? 1 : -1, x = s * (.62 + .85 * noise(i * 3 + 1)), z = -.55 + 1.35 * noise(i * 5 + 2), tall = .09 + .07 * noise(i + 60), y = high(x, z), lean = (noise(i) - .5) * .3; m4.compose(V(x, y + tall / 2, z), q.setFromEuler(e.set(0, 0, lean)), V(1, tall, 1)); stems.setMatrixAt(i, m4); const X = x - sin(lean) * tall / 2, Y = y + tall; m4.compose(V(X, Y, z), q, V(1.2, 1.2, 1.2)); eyes.setMatrixAt(i, m4); const k = i % 4; for (let j = 0; j < 7; j++) { m4.compose(V(X, Y, z), q.setFromEuler(e.set(.35, j * .8976 + i, 0, "XYZ")), V(1.35, 1.35, 1.35)); if (used[k] < 119) P[k].setMatrixAt(used[k]++, m4); } }
    P.forEach((x, k) => { x.count = used[k]; g.add(x); }); g.add(stems, eyes);
    this.glow = null; const wood = mat("#6b4630", .9);
    if (steps >= 5) { const l = group(g, -.8, high(-.8, -.45), -.45); l.scale.setScalar(1.75); mesh(new THREE.CylinderGeometry(.012, .017, .62, 12), wood, l, 0, .31, 0); lock([V(0, .6, 0), V(.04, .66, 0), V(.11, .645, 0)], () => .008, wood, l); const iron = mat("#23262f", .45, { metalness: .7 }); mesh(new THREE.ConeGeometry(.05, .04, 6), iron, l, .11, .625, 0); mesh(new THREE.CylinderGeometry(.038, .034, .01, 6), iron, l, .11, .525, 0); this.glow = mat("#ffe2a6", .4, { emissive: "#ffb03a", emissiveIntensity: .3 }); mesh(new THREE.CylinderGeometry(.031, .027, .078, 6), this.glow, l, .11, .568, 0).castShadow = false; }
    if (steps >= 15) {
      const t = group(g, 1.0, high(1, -.75), -.75), bark = mat("#4e3428", .95), puff = new THREE.CircleGeometry(.0125, 7), M = 4600, bl = new THREE.InstancedMesh(puff, mat("#ffffff", .8, { side: THREE.DoubleSide }), M); t.scale.setScalar(1.6);
      lock([V(0, -.05, 0), V(.03, .25, .01), V(-.03, .55, 0), V(.02, .95, -.02)], (k) => .05 - .034 * k, bark, t); const ends = []; for (let i = 0; i < 9; i++) { const a = i * 2.4, y0 = .45 + i * .045, x1 = sin(a) * (.24 + .1 * noise(i)), z1 = cos(a) * .24, y1 = y0 + .26 + .1 * noise(i + 4); lock([V(0, y0, 0), V(x1 * .5, y0 + .1, z1 * .5), V(x1, y1, z1)], (k) => .017 - .012 * k, bark, t); ends.push([x1, y1, z1], [x1 * .6, y1 - .05, z1 * .6]); } ends.push([0, 1.02, 0]);
      for (let i = 0; i < M; i++) { const [x, y, z] = ends[i % ends.length], u = noise(i) * 2 * PI, w = noise(i + 7) * 2 - 1, r = .17 * Math.cbrt(noise(i + 13)); m4.compose(V(x + r * sqrt(1 - w * w) * cos(u), y + r * w * .75, z + r * sqrt(1 - w * w) * sin(u)), q.setFromEuler(e.set(noise(i + 1) * 6, noise(i + 2) * 6, 0)), V(1, 1, 1).multiplyScalar(.7 + .7 * noise(i + 3))); bl.setMatrixAt(i, m4); bl.setColorAt(i, c.set(["#f7c3d1", "#f2a3b9", "#fbdfe6", "#e98aa6"][i % 4])); } bl.castShadow = bl.receiveShadow = true; t.add(bl);
    }
    if (steps >= 40) { const b = group(g, -.45, high(-.45, -1), -1); b.scale.setScalar(2.2); b.rotation.y = .16; for (let i = 0; i < 3; i++) { mesh(new THREE.BoxGeometry(.42, .012, .042), wood, b, 0, .19, -.05 + i * .048); if (i < 2) mesh(new THREE.BoxGeometry(.42, .04, .012), wood, b, 0, .27 + i * .055, -.085); } for (const s of [-1, 1]) { mesh(new THREE.BoxGeometry(.02, .19, .14), wood, b, s * .17, .095, 0); mesh(new THREE.BoxGeometry(.02, .19, .016), wood, b, s * .17, .28, -.08); } }
  }
  air() {
    this.flies = [0, 1].map((i) => { const f = group(this.scene), m = new THREE.MeshStandardMaterial({ color: ["#f0a63a", "#e8edf5"][i], side: THREE.DoubleSide, roughness: .7 }), s = new THREE.Shape(); s.moveTo(0, 0); s.bezierCurveTo(.01, .025, .037, .03, .035, .009); s.bezierCurveTo(.033, .001, .015, 0, 0, 0); s.bezierCurveTo(.02, -.002, .027, -.015, .017, -.021); s.bezierCurveTo(.007, -.022, .002, -.01, 0, 0); const wings = [-1, 1].map((d) => { const w = group(f), k = mesh(new THREE.ShapeGeometry(s, 8), m, w); k.rotation.x = -PI / 2; w.scale.x = d; return w; }), b = mesh(new THREE.CapsuleGeometry(.0022, .024, 4, 8), mat("#2a2233"), f); b.rotation.x = PI / 2; return { f, wings, i }; });
    const n = 46, p = new Float32Array(n * 3); this.sparks = new THREE.Points(new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(p, 3)), new THREE.PointsMaterial({ color: "#ffdf8a", size: .03, map: paint("spark", 32, 32, (g) => { const r = g.createRadialGradient(16, 16, 0, 16, 16, 16); r.addColorStop(0, "#fff"); r.addColorStop(.3, "rgba(255,255,255,.7)"); r.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = r; g.fillRect(0, 0, 32, 32); }), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); this.sparks.frustumCulled = false; this.scene.add(this.sparks);
  }
  step(t, dt, p) {
    this.paintSky(Math.round(p * 200) / 200); if (this.glow) this.glow.emissiveIntensity = .5 + 3.2 * smooth(.5, 0, p) + .2 * sin(t * 5);
    const day = smooth(.1, .4, p); for (const { f, wings, i } of this.flies) { const q = t * (.42 + i * .07) + i * 2.1; f.position.set(sin(q) * (.75 + .1 * i), .85 + .35 * i + .16 * sin(q * 2.3), .3 + cos(q) * .55); f.rotation.set(.25, atan2(cos(q), -sin(q)) + PI, 0); f.scale.setScalar(max(.0001, day)); wings.forEach((w, j) => { w.rotation.z = (j ? 1 : -1) * (.25 + .85 * abs(sin(t * 11 + i))); }); }
    const a = this.sparks.geometry.attributes.position; for (let i = 0; i < a.count; i++) { const u = i * 2.4 + t * .1 * (i % 2 ? 1 : -1), r = .7 + .9 * noise(i); a.setXYZ(i, sin(u) * r, .2 + 1.7 * noise(i + 30) + .08 * sin(t * .9 + i), cos(u) * r * .6); } a.needsUpdate = true; this.sparks.material.opacity = (1 - day * .75) * (.55 + .25 * sin(t * 2.2));
  }
}
