/* HealthView 3D avatar (three.js r170, local copy in vendor/). Holographic body sized from height / weight / sex,
   glass shell with rim light, skeleton, organs coloured by status, beating heart, blood flowing through arteries (red)
   and veins (blue), glowing nodes where the call-outs attach. window.HVAvatar is used by hv.js. */
import * as THREE from './vendor/three/three.module.min.js';
import { EffectComposer } from './vendor/three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from './vendor/three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from './vendor/three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from './vendor/three/addons/postprocessing/OutputPass.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z || 0);
/* anchor points of the call-outs (height-normalised body units, y up, feet at 0) */
const ANCH = {
  head: V(0, .955, .02), thyroid: V(0, .868, .03), lungs: V(-.055, .745, .02), shoulder: V(.15, .815, 0), heart: V(.022, .73, .045),
  liver: V(-.045, .655, .045), stomach: V(.045, .65, .045), metab: V(0, .62, .06), kidney: V(.05, .615, -.02), spine: V(0, .58, -.05),
  uro: V(0, .505, .04), blood: V(-.185, .56, .02), immune: V(.19, .56, .02), legs: V(.06, .2, .02)
};

let R = null;

function shellMaterial(col) {
  return new THREE.ShaderMaterial({
    uniforms: { uCol: { value: new THREE.Color(col) }, uT: { value: 0 }, uH: { value: 1 } },
    vertexShader: `varying vec3 vN; varying vec3 vV; varying float vY;
      void main(){ vec4 wp = modelMatrix * vec4(position,1.0); vY = wp.y; vN = normalize(normalMatrix * normal);
        vec4 mv = viewMatrix * wp; vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 uCol; uniform float uT; uniform float uH; varying vec3 vN; varying vec3 vV; varying float vY;
      void main(){ float f = 1.0 - abs(dot(normalize(vN), normalize(vV))); float rim = pow(f, 2.2);
        float lines = smoothstep(.92, 1.0, fract(vY / uH * 140.0)) * .18;
        float scan = smoothstep(.035, 0.0, abs(fract(uT * .12) - (1.0 - vY / uH))) * .9;
        float a = .02 + rim * rim * .85 + lines * .35 + scan * .35;
        gl_FragColor = vec4(uCol * (0.6 + rim * 1.3 + scan * .8), clamp(a, 0.0, 1.0)); }`,
    transparent: false, depthWrite: true, blending: THREE.AdditiveBlending, side: THREE.FrontSide
  });
}
function glow(col, op) { return new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op == null ? .55 : op, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false }); }
function ellipsoid(r, c, mat) { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), mat); m.scale.set(r[0], r[1], r[2]); m.position.copy(c); return m; }
function limb(a, b, ra, rb, mat, seg) {
  const len = a.distanceTo(b), g = new THREE.CylinderGeometry(rb, ra, len, seg || 28, 6, true), m = new THREE.Mesh(g, mat);
  m.position.copy(a).add(b).multiplyScalar(.5); m.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize()); return m;
}
function tube(pts, r, mat, closed) { return new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, !!closed), Math.max(16, pts.length * 12), r, 6, !!closed), mat); }

function build(p) {
  const h = p.h || 1.8, bmi = p.bmi || 22, male = p.sex !== 'female';
  const wf = Math.max(.88, Math.min(1.45, Math.sqrt(bmi / 22))), belly = Math.max(0, bmi - 24) / 10 * .03, sh = male ? 1.08 : .94, hip = male ? .95 : 1.1;
  const body = new THREE.Group(), shell = shellMaterial('#3cbeeb'), S = (x) => x * wf;
  /* head + neck */
  body.add(ellipsoid([.052, .066, .06], V(0, .935, 0), shell));
  body.add(ellipsoid([.02, .03, .015], V(-.052, .935, 0), shell)); body.add(ellipsoid([.02, .03, .015], V(.052, .935, 0), shell));
  body.add(limb(V(0, .855), V(0, .9), .034 * wf, .03 * wf, shell));
  /* torso: lathe profile, flattened front-to-back */
  const prof = [[.0, .47], [.088 * hip, .475], [.1 * hip, .5], [.104 * hip, .54], [.098 + belly, .585], [.098 + belly * 1.2, .62], [.1 + belly, .655], [.106, .69], [.112, .725],
    [.12 * sh, .765], [.126 * sh, .8], [.118 * sh, .83], [.08, .85], [.036, .862], [0, .866]].map(q => new THREE.Vector2(q[0], q[1]));
  const tor = new THREE.Mesh(new THREE.LatheGeometry(prof, 48), shell); tor.scale.set(wf, 1, .62 * wf); body.add(tor);
  [-1, 1].forEach(sd => {
    const x = (v) => v * sd;
    body.add(ellipsoid([.048 * wf, .042, .045 * wf], V(x(.128 * sh * wf), .812), shell));                       // shoulder
    body.add(limb(V(x(.15 * sh * wf), .81), V(x(.175 * wf), .64), .043 * wf, .034 * wf, shell));               // upper arm
    body.add(ellipsoid([.032 * wf, .03, .032 * wf], V(x(.175 * wf), .64), shell));                             // elbow
    body.add(limb(V(x(.175 * wf), .64), V(x(.19 * wf), .485), .033 * wf, .025 * wf, shell));                   // forearm
    body.add(ellipsoid([.022, .048, .013], V(x(.195 * wf), .435), shell));                                    // hand
    body.add(limb(V(x(.06 * wf), .5), V(x(.064 * wf), .275), .068 * wf, .046 * wf, shell));                     // thigh
    body.add(ellipsoid([.045 * wf, .035, .045 * wf], V(x(.064 * wf), .275), shell));                           // knee
    body.add(limb(V(x(.064 * wf), .275), V(x(.06 * wf), .05), .045 * wf, .03 * wf, shell));                    // shin
    body.add(ellipsoid([.03, .022, .07], V(x(.062 * wf), .022, .035), shell));                                // foot
  });
  /* skeleton (bright thin tubes, bloom makes them glow) */
  const bone = glow('#cfefff', .16), sk = new THREE.Group();
  sk.add(tube([V(0, .86, -.03), V(0, .78, -.045), V(0, .68, -.035), V(0, .58, -.045), V(0, .5, -.03)], .0045, bone));
  for (let i = 0; i < 18; i++) sk.add(ellipsoid([.009, .004, .008], V(0, .845 - i * .019, -.04), bone));
  for (let i = 0; i < 8; i++) { const y = .79 - i * .02, rx = S(.085 - Math.abs(i - 3) * .004), rz = S(.055);
    const pts = []; for (let a = -2.6; a <= 2.6; a += .25) pts.push(V(Math.sin(a) * rx, y - Math.abs(a) * .006, -Math.cos(a) * rz * .9 + .005)); sk.add(tube(pts, .0018, bone)); }
  sk.add(tube([V(-S(.12), .83), V(-S(.04), .845, .03), V(S(.04), .845, .03), V(S(.12), .83)], .0025, bone));
  { const pts = []; for (let a = 0; a <= Math.PI * 2; a += .3) pts.push(V(Math.cos(a) * S(.075) * hip, .51 + Math.sin(a * 2) * .01, Math.sin(a) * S(.04))); sk.add(tube(pts, .003, bone, true)); }
  sk.add(new THREE.Mesh(new THREE.SphereGeometry(.045, 12, 10), new THREE.MeshBasicMaterial({ color: '#bfefff', wireframe: true, transparent: true, opacity: .25, blending: THREE.AdditiveBlending, depthWrite: false })).translateY(.94));
  [-1, 1].forEach(sd => { const x = (v) => v * sd;
    sk.add(tube([V(x(.13 * wf), .81), V(x(.175 * wf), .645)], .0035, bone)); sk.add(tube([V(x(.175 * wf), .635), V(x(.19 * wf), .49)], .003, bone));
    sk.add(tube([V(x(.055 * wf), .5), V(x(.062 * wf), .28)], .005, bone)); sk.add(tube([V(x(.062 * wf), .27), V(x(.058 * wf), .05)], .004, bone)); });
  body.add(sk);
  /* organs */
  const org = {};
  org.brain = ellipsoid([.04, .032, .044], V(0, .952, 0), glow('#ff9a3d', .16));
  org.lungL = ellipsoid([.045 * wf, .075, .042 * wf], V(-.052 * wf, .745, .005), glow('#ff9a3d', .1));
  org.lungR = ellipsoid([.045 * wf, .075, .042 * wf], V(.052 * wf, .745, .005), glow('#ff9a3d', .1));
  org.liver = ellipsoid([.062 * wf, .03, .04 * wf], V(-.035 * wf, .655, .02), glow('#ff9a3d', .16));
  org.stomach = ellipsoid([.035 * wf, .028, .026 * wf], V(.04 * wf, .652, .03), glow('#ffd166', .14));
  org.kidL = ellipsoid([.018, .03, .016], V(-.045 * wf, .615, -.025), glow('#ff9a3d', .2));
  org.kidR = ellipsoid([.018, .03, .016], V(.045 * wf, .615, -.025), glow('#ff9a3d', .2));
  org.thyroid = ellipsoid([.016, .009, .01], V(0, .868, .025), glow('#8fe6b8', .5));
  org.uro = ellipsoid([.02, .016, .016], V(0, .505, .025), glow('#8fe6b8', .22));
  /* heart: two lobes + tip */
  const heart = new THREE.Group(), hm = glow('#ff3b3b', .85);
  heart.add(ellipsoid([.017, .019, .017], V(-.011, .006, 0), hm)); heart.add(ellipsoid([.017, .019, .017], V(.011, .006, 0), hm));
  const tip = new THREE.Mesh(new THREE.ConeGeometry(.024, .04, 24), hm); tip.rotation.z = Math.PI; tip.position.y = -.016; heart.add(tip);
  heart.add(ellipsoid([.04, .04, .04], V(0, 0, 0), glow('#ff3b3b', .07)));
  heart.position.set(.018, .73, .035); heart.rotation.z = -.35; org.heart = heart;
  Object.values(org).forEach(o => body.add(o));
  /* vessels: arteries from the heart, veins back */
  const H0 = V(.018, .73, .035), art = [], ven = [];
  const legA = (sd) => [H0, V(0, .66, .0), V(0, .52, .0), V(sd * .04 * wf, .48, .01), V(sd * .062 * wf, .3, .02), V(sd * .06 * wf, .12, .015), V(sd * .062 * wf, .03, .06)];
  const armA = (sd) => [H0, V(sd * .05, .79, .01), V(sd * .13 * wf, .805, .01), V(sd * .17 * wf, .66, .01), V(sd * .185 * wf, .52, .015), V(sd * .195 * wf, .42, .005)];
  const headA = (sd) => [H0, V(sd * .015, .8, .02), V(sd * .022, .875, .02), V(sd * .03, .93, .01), V(0, .99, 0)];
  [-1, 1].forEach(sd => { art.push(legA(sd), armA(sd), headA(sd)); });
  const off = (pts, d) => pts.map(v => v.clone().add(V(0, 0, -d))).reverse();
  art.forEach(a => ven.push(off(a, .02)));
  const vesselA = glow('#ff4d4d', .14), vesselV = glow('#4f8cff', .12);
  const curves = [];
  art.forEach(a => { const c = new THREE.CatmullRomCurve3(a); curves.push({ c, art: true }); body.add(new THREE.Mesh(new THREE.TubeGeometry(c, 80, .0045, 6), vesselA)); });
  ven.forEach(a => { const c = new THREE.CatmullRomCurve3(a); curves.push({ c, art: false }); body.add(new THREE.Mesh(new THREE.TubeGeometry(c, 80, .004, 6), vesselV)); });
  /* fine vessel network (blue) + glowing joint nodes (orange) */
  const net = glow('#3f9dff', .1), rnd = (a, b) => a + Math.random() * (b - a);
  const branch = (from, to, n) => { for (let i = 0; i < n; i++) { const t0 = Math.random(), p0 = from.clone().lerp(to, t0), side = Math.random() < .5 ? -1 : 1;
      const p1 = p0.clone().add(V(side * rnd(.008, .025) * wf, rnd(-.04, .04), rnd(-.015, .03))), p2 = p1.clone().add(V(side * rnd(.004, .015) * wf, rnd(-.03, .03), rnd(-.01, .02)));
      body.add(tube([p0, p1, p2], .0012, net)); } };
  [-1, 1].forEach(sd => { branch(V(sd * .06 * wf, .48), V(sd * .06 * wf, .06), 22); branch(V(sd * .15 * wf, .8), V(sd * .19 * wf, .45), 16); branch(V(sd * .05 * wf, .82), V(sd * .07 * wf, .52, .04), 18); });
  branch(V(0, .99), V(0, .88), 8);
  const jointM = glow('#ffb366', .85);
  [[.13, .812], [.175, .64], [.19, .485], [.06, .5], [.064, .275], [.06, .05]].forEach(j => [-1, 1].forEach(sd => { const n = new THREE.Mesh(new THREE.SphereGeometry(.0055, 10, 8), jointM); n.position.set(sd * j[0] * wf, j[1], .01); body.add(n);
    const h2 = new THREE.Mesh(new THREE.SphereGeometry(.014, 10, 8), glow('#ff9a3d', .12)); h2.position.copy(n.position); body.add(h2); }));
  /* blood particles */
  const PER = 60, N = curves.length * PER, pos = new Float32Array(N * 3), colA = new Float32Array(N * 3), u = new Float32Array(N), cid = new Uint16Array(N), lut = curves.map(o => o.c.getSpacedPoints(240));
  for (let i = 0; i < N; i++) { cid[i] = Math.floor(i / PER); u[i] = Math.random(); const col = curves[cid[i]].art ? new THREE.Color('#ff3b3b') : new THREE.Color('#5aa0ff'); colA.set([col.r, col.g, col.b], i * 3); }
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); pg.setAttribute('color', new THREE.BufferAttribute(colA, 3));
  const blood = new THREE.Points(pg, new THREE.PointsMaterial({ size: .009, vertexColors: true, transparent: true, opacity: .95, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, sizeAttenuation: true }));
  body.add(blood);
  /* nodes where call-outs attach */
  const nodes = {}, nodeG = new THREE.SphereGeometry(.006, 12, 10);
  Object.keys(ANCH).forEach(k => { const a = ANCH[k].clone(); a.x *= (a.y > .1 ? wf : 1); if (k === 'kidney' || k === 'spine') a.z *= wf;
    const n = new THREE.Mesh(nodeG, glow('#ff9a3d', .95)); n.position.copy(a); const halo = new THREE.Mesh(new THREE.SphereGeometry(.016, 12, 10), glow('#ff9a3d', .14)); n.add(halo); nodes[k] = n; body.add(n); });
  /* platform + light column */
  const plat = new THREE.Group();
  for (let i = 1; i <= 4; i++) { const r = new THREE.Mesh(new THREE.RingGeometry(.1 * i, .1 * i + .004, 96), glow(i % 2 ? '#3cbeeb' : '#ff9a3d', .35 - i * .06)); r.rotation.x = -Math.PI / 2; plat.add(r); }
  const dash = new THREE.Mesh(new THREE.RingGeometry(.47, .49, 64, 1, 0, Math.PI * 1.6), glow('#3cbeeb', .5)); dash.rotation.x = -Math.PI / 2; plat.add(dash);
  const col = new THREE.Mesh(new THREE.CylinderGeometry(.3, .42, 1.15, 48, 1, true), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: 'varying float vY; void main(){ vY = position.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'varying float vY; void main(){ float a = (0.5 - vY / 1.15) * .022; gl_FragColor = vec4(.24,.75,.92, a); }' }));
  col.position.y = .575; plat.add(col);
  /* floating dust */
  const DN = 260, dp = new Float32Array(DN * 3); for (let i = 0; i < DN; i++) dp.set([(Math.random() - .5) * .9, Math.random() * 1.1, (Math.random() - .5) * .9], i * 3);
  const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dp, 3));
  const dust = new THREE.Points(dg, new THREE.PointsMaterial({ size: .006, color: '#7fdcff', transparent: true, opacity: .5, blending: THREE.AdditiveBlending, depthWrite: false }));
  const root = new THREE.Group(); root.add(body); root.add(plat); root.add(dust); root.scale.setScalar(h);
  shell.uniforms.uH.value = h;
  return { root, body, shell, org, heart, nodes, blood, lut, u, cid, PER, plat, dust, dash, h };
}

function mount(canvas, person, evEl) {
  if (R) { R.dispose(); R = null; }
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' }); } catch (e) { return false; }
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); renderer.setClearColor('#020a11', 1);
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(28, 1, .05, 50), m = build(person);
  scene.add(m.root);
  const comp = new EffectComposer(renderer); comp.addPass(new RenderPass(scene, cam));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .55, .35, .12); comp.addPass(bloom); comp.addPass(new OutputPass());
  const st = { renderer, scene, cam, comp, bloom, m, canvas, rotUser: 0, drag: null, bpm: person.bpm || 70, run: true, w: 0, h: 0, t0: performance.now() };
  const onDown = e => { st.drag = { x: e.clientX, r: st.rotUser }; }, onMove = e => { if (st.drag) st.rotUser = st.drag.r + (e.clientX - st.drag.x) / 160; }, onUp = () => { st.drag = null; };
  (evEl || canvas).addEventListener('pointerdown', onDown); window.addEventListener('pointermove', onMove); window.addEventListener('pointerup', onUp);
  st.dispose = () => { st.run = false; (evEl || canvas).removeEventListener('pointerdown', onDown); window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp); renderer.dispose(); };
  R = st; requestAnimationFrame(loop); return true;
}
function size() {
  const c = R.canvas, w = Math.max(10, c.clientWidth), h = Math.max(10, c.clientHeight);
  if (w !== R.w || h !== R.h) { R.w = w; R.h = h; R.renderer.setSize(w, h, false); R.comp.setSize(w, h); R.bloom.resolution.set(w, h); R.cam.aspect = w / h;
    const H = R.m.h * 1.12, d = H / 2 / Math.tan(THREE.MathUtils.degToRad(R.cam.fov / 2)); R.cam.position.set(0, R.m.h * .5, d); R.cam.lookAt(0, R.m.h * .5, 0); R.cam.updateProjectionMatrix(); }
}
let last = 0;
function loop(now) {
  if (!R || !R.run) return;
  requestAnimationFrame(loop);
  if (now - last < 30) return; const dt = Math.min(.1, (now - (last || now)) / 1000); last = now;
  if (!R.canvas.isConnected || R.canvas.offsetParent === null) return;
  size();
  const t = (now - R.t0) / 1000, m = R.m, beatT = (t * R.bpm / 60) % 1, beat = Math.exp(-Math.pow((beatT - .05) / .05, 2)) + .55 * Math.exp(-Math.pow((beatT - .22) / .06, 2));
  m.root.rotation.y = Math.sin(t * .22) * .55 + R.rotUser;
  m.heart.scale.setScalar(1 + beat * .22);
  m.shell.uniforms.uT.value = t;
  /* blood: faster right after each beat */
  const pos = m.blood.geometry.attributes.position.array, sp = .1 + beat * .35;
  for (let i = 0; i < m.u.length; i++) { m.u[i] = (m.u[i] + dt * sp * (1 + (i % 7) * .04)) % 1; const L = m.lut[m.cid[i]], p = L[Math.floor(m.u[i] * (L.length - 1))]; pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z; }
  m.blood.geometry.attributes.position.needsUpdate = true;
  Object.values(m.nodes).forEach((n, i) => { const s = 1 + .35 * Math.sin(t * 3 + i); n.children[0].scale.setScalar(s); });
  m.dash.rotation.z = t * .5; m.dust.rotation.y = t * .03;
  const dp = m.dust.geometry.attributes.position.array; for (let i = 1; i < dp.length; i += 3) { dp[i] += dt * .02; if (dp[i] > 1.1) dp[i] = 0; } m.dust.geometry.attributes.position.needsUpdate = true;
  R.comp.render();
  R.beat = beat; R.t = t;
}
/* screen positions (CSS px inside the canvas) of the call-out anchors */
function anchors() {
  if (!R || !R.w) return null;
  const out = {}; R.m.root.updateMatrixWorld();
  Object.keys(R.m.nodes).forEach(k => { const v = new THREE.Vector3(); R.m.nodes[k].getWorldPosition(v); const z = v.clone().applyMatrix4(R.cam.matrixWorldInverse).z; v.project(R.cam);
    out[k] = [(v.x + 1) / 2 * R.w, (1 - v.y) / 2 * R.h, z]; });
  return out;
}
function setColors(map) {
  if (!R) return; const o = R.m.org, nd = R.m.nodes;
  const tint = (mesh, col) => { if (!mesh || !col) return; (mesh.isGroup ? mesh.children : [mesh]).forEach(c => c.material && c.material.color && c.material.color.set(col)); };
  if (map.head) tint(o.brain, map.head); if (map.lungs) { tint(o.lungL, map.lungs); tint(o.lungR, map.lungs); } if (map.liver) tint(o.liver, map.liver);
  if (map.stomach) tint(o.stomach, map.stomach); if (map.kidney) { tint(o.kidL, map.kidney); tint(o.kidR, map.kidney); } if (map.thyroid) tint(o.thyroid, map.thyroid); if (map.uro) tint(o.uro, map.uro);
  Object.keys(nd).forEach(k => { const c = map[k]; nd[k].visible = !!c; if (c) { nd[k].material.color.set(c); nd[k].children[0].material.color.set(c); } });
}
window.HVAvatar = { mount, anchors, setColors, beat: () => (R ? R.beat || 0 : 0), bpm: () => (R ? R.bpm : 0), active: () => !!(R && R.run) };
window.dispatchEvent(new Event('hvavatar'));
