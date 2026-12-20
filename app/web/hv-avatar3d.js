/* HealthView 3D avatar: real anatomy (Z-Anatomy, CC BY-SA 4.0) as glass body + organs.
   Spin + mouse turn, wheel zoom, natural two-stage heartbeat, pulse wave + steady venous flow, friendly eyes that follow you.
   API: window.HV3D = {ready, fps, ms, anchors(W,H), setColors(map)}; fires window event 'hv3d' when ready. */
import * as THREE from './vendor/three/three.module.min.js';
import {GLTFLoader} from './vendor/three/addons/loaders/GLTFLoader.js';

const HV3D = window.HV3D = {ready: false, fps: 0, ms: 0, failed: false, anchors: () => ({}), setColors: () => {}};
const cv = document.getElementById('cBody3d');
let R;
try { R = new THREE.WebGLRenderer({canvas: cv, antialias: true, alpha: true, powerPreference: 'high-performance'}); }
catch (e) { HV3D.failed = true; }

if (R) {
  R.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  R.outputColorSpace = THREE.SRGBColorSpace;
  R.toneMapping = THREE.NeutralToneMapping; R.toneMappingExposure = 1.0;
  R.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(22, 1, .02, 30);
  const body = new THREE.Group(); scene.add(body);
  scene.add(new THREE.HemisphereLight(0xa8d8ff, 0x0a1420, .75));
  const key = new THREE.DirectionalLight(0xffffff, 1.7); key.position.set(-1.6, 2.6, 3.2); scene.add(key);
  const rim = new THREE.DirectionalLight(0x4aa8ff, 3.2); rim.position.set(1.8, 1.4, -3); scene.add(rim);
  const fill = new THREE.DirectionalLight(0x8fb4ff, .7); fill.position.set(2.5, .5, 2); scene.add(fill);

  const U = {uTime: {value: 0}, uSince: {value: 9}, uPer: {value: .8}, uHeart: {value: new THREE.Vector3(.023, 1.29, .025)}, uA: {value: 0}, uV: {value: 0}, uFlow: {value: 0}};

  /* glass skin: fresnel rim + soft diffuse (real muscle + face shape) + slow scan band */
  const skinMat = new THREE.ShaderMaterial({
    uniforms: {uCol: {value: new THREE.Color(0x3f86d8)}, uRim: {value: new THREE.Color(0x9fd8ff)}, uTime: U.uTime},
    vertexShader: `varying vec3 vN; varying vec3 vV; varying float vY; varying vec3 vP;
      void main(){ vec4 mv = modelViewMatrix*vec4(position,1.); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); vY = position.y; vP = position; gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `uniform vec3 uCol; uniform vec3 uRim; uniform float uTime; varying vec3 vN; varying vec3 vV; varying float vY; varying vec3 vP;
      void main(){ vec3 n = normalize(vN); float fr = pow(1.-abs(dot(n, normalize(vV))), 2.1);
        vec3 L = normalize(vec3(-.45,.6,.65)); float lam = clamp(dot(n, L), 0., 1.);
        float sp = pow(clamp(dot(n, normalize(L+vec3(0,0,1))),0.,1.), 36.);
        float band = smoothstep(.035,.0,abs(vY - mod(uTime*.18, 1.9)+.1));
        float head = smoothstep(1.46, 1.5, vY);
        vec3 c = uCol*(.26+.66*lam + head*.18*lam) + uRim*fr*1.3 + vec3(.65,.88,1.)*sp*(.45+head*.2) + uRim*band*.3;
        float a = clamp(.15 + head*.38 + .75*fr + band*.1 + sp*.25, 0., 1.);
        vec2 ep = vec2(abs(vP.x) - .0305, (vP.y - 1.5906) * 1.7);   // almond-shaped clear eye openings
        float eye = 0.;
        gl_FragColor = vec4(c + uRim*eye*.15, a * (1. - eye*.85)); }`,
    transparent: true, depthWrite: false, side: THREE.FrontSide
  });
  const std = (col, o = {}) => new THREE.MeshStandardMaterial(Object.assign({color: col, roughness: .5, metalness: 0}, o));
  const inject = (mat, uniformsTxt, vtx, frag) => { mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = 'varying vec3 vOP;\n' + uniformsTxt + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (vtx || '') + '\n vOP = position;');
    sh.fragmentShader = 'varying vec3 vOP;\n' + uniformsTxt + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + (frag || ''));
  }; return mat; };
  const UNI = 'uniform float uTime; uniform float uSince; uniform float uPer; uniform vec3 uHeart; uniform float uA; uniform float uV; uniform float uFlow;\n';
  /* arteries: a sharp pressure wave leaves the heart on every beat (steep front, long tail, small echo = dicrotic notch),
     the vessel wall swells while the wave passes, and the blood dashes surge forward in the squeeze and slow down between beats */
  const artWave = `float ph = mod(uSince - dd/3.2, uPer);
     float w1 = smoothstep(0.,.02,ph)*exp(-ph/.10)*exp(-dd*.25);
     float ph2 = mod(uSince - uPer*.3 - dd/2.6, uPer);
     float w2 = smoothstep(0.,.02,ph2)*exp(-ph2/.08)*exp(-dd*.3)*.3;
     float bol = 0.;
     for (int k = 0; k < 3; k++) { float ts = uSince + float(k)*uPer; float df = 1.6*(1. - exp(-ts/1.0)); float wd = .06 + .09*df;
       bol += exp(-pow((dd - df)/wd, 2.)) * exp(-ts*.4); }`;
  const artVtx = `float dd = distance(position, uHeart);\n` + artWave + `\n transformed += normal*(w1 + w2)*.0022;`;
  /* arteries: each heartbeat ejects a bolus of red blood from the heart (aorta) that moves outward, slows down, and fades into the capillaries of head, hands and feet; the thin fast pressure pulse rides ahead of it */
  const artFrag = `float dd = distance(vOP, uHeart);\n` + artWave + `
     float cap = smoothstep(1.0, 1.6, dd)*(.10 + .08*sin(uTime*1.7));
     totalEmissiveRadiance += vec3(1.,.14,.09)*(bol*1.5 + (w1 + w2)*.45 + .05 + cap) + vec3(.35,.02,.03)*uV*exp(-dd*1.6)*.5;`;
  /* veins: the blood delivered by the arteries returns, delayed, as slow blue packets that flow toward the heart, faster and brighter near the heart (vessels merge into the vena cava); right atrium squeeze gives a small surge */
  const venFrag = `float dd = distance(vOP, uHeart);
     float vb = 0.;
     for (int k = 0; k < 4; k++) { float tv = uSince + float(k)*uPer - 1.7; float on = step(0., tv); float dv = 1.6*exp(-max(tv,0.)/1.35); vb += on*exp(-pow((dd - dv)/(.10 + .05*dv), 2.))*exp(-max(tv,0.)*.25); }
     float base = smoothstep(.72,1.,fract(dd*7. + uTime*.3))*(.05 + .22*exp(-dd*1.6));
     totalEmissiveRadiance += vec3(.22,.45,1.)*(vb*.85 + base) + vec3(.22,.45,1.)*uA*exp(-dd*5.)*.5;`;
  /* heart: atria squeeze first, then ventricles squeeze + twist (geometry is centred on the heart) */
  const heartVtx = `float up = smoothstep(-.005,.035,transformed.y);
     float k = uA*up*.07 + uV*(1.-up)*.11;
     float ang = uV*(1.-up)*.14; float cs = cos(ang), sn = sin(ang);
     transformed.xz = mat2(cs,-sn,sn,cs)*transformed.xz*(1.-k);
     transformed.y = transformed.y*(1.-k*.45) + (1.-up)*uV*.005;`;
  const heartFrag = `totalEmissiveRadiance += vec3(.55,.03,.05)*(.25 + uV*.35);`;
  const MAT = {
    skin: skinMat,
    bones: std(0x9dbde3, {roughness: .55, transparent: true, opacity: .3, depthWrite: false}),
    lungs: std(0xc4485a, {roughness: .6}), bronchi: std(0xd99a9a, {roughness: .5}),
    heart: inject(std(0xb81c28, {roughness: .32}), UNI, heartVtx, heartFrag),
    liver: std(0x7a1e18, {roughness: .4}), stomach: std(0xcf6250, {roughness: .45}),
    kidney: std(0x8a2228, {roughness: .45}), colon: std(0xc0584a, {roughness: .5}), smallint: std(0xd8696a, {roughness: .5}),
    mucosa: std(0xc8706a, {roughness: .5}), brain: std(0xd8a0ac, {roughness: .6, transparent: true, opacity: .8}),
    arteries: inject(std(0xb3202b, {roughness: .4}), UNI, artVtx, artFrag),
    veins: inject(std(0x3a58c4, {roughness: .45}), UNI, '', venFrag)
  };
  const ORDER = {bones: 1, lungs: 2, bronchi: 2, heart: 3, liver: 2, stomach: 2, kidney: 2, colon: 2, smallint: 2, mucosa: 2, brain: 2, arteries: 4, veins: 4, skin: 10};

  /* friendly eyes: sclera + iris + pupil + catch-light; they follow the viewer and blink */
  const eyes = [];
  const sclera = std(0xd3e2f2, {roughness: .3, emissive: 0x1c2a3a, emissiveIntensity: .3, side: THREE.DoubleSide});
  const irisM = new THREE.MeshStandardMaterial({color: 0x2c86e0, roughness: .3, emissive: 0x2a7ee0, emissiveIntensity: 1.1});
  const pupM = new THREE.MeshBasicMaterial({color: 0x05080c});
  const hiM = new THREE.MeshBasicMaterial({color: 0xffffff});
  [-1, 1].forEach(sg => {
    const eg = new THREE.Group(); eg.position.set(sg * .0305, 1.5906, .0632);   /* eyes removed: group is not added to the body */
    const ball = new THREE.Mesh(new THREE.SphereGeometry(.0122, 40, 20, Math.PI / 2 - 1.0, 2.0, Math.PI / 2 - .48, .96), sclera); eg.add(ball);  // only the visible almond-shaped front
    const piv = new THREE.Group(); eg.add(piv);
    const lid = new THREE.Group(); piv.add(lid);
    const iris = new THREE.Mesh(new THREE.CircleGeometry(.0057, 40), irisM); iris.position.z = .0121; lid.add(iris);
    const pup = new THREE.Mesh(new THREE.CircleGeometry(.0026, 32), pupM); pup.position.z = .01225; lid.add(pup);
    const hi = new THREE.Mesh(new THREE.CircleGeometry(.0011, 16), hiM); hi.position.set(-.0017, .0019, .0123); lid.add(hi);
    [ball, iris, pup, hi].forEach(m => { m.renderOrder = 3; });
    eyes.push({piv, lid, pos: eg.position});
  });

  /* platform rings */
  const ringM = new THREE.MeshBasicMaterial({color: 0x3cbeeb, transparent: true, opacity: .55, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false});
  const ringO = new THREE.MeshBasicMaterial({color: 0xff9a3d, transparent: true, opacity: .7, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false});
  const plat = new THREE.Group(); scene.add(plat);
  [[.2, .205, ringM], [.27, .274, ringM], [.34, .343, ringM]].forEach(([a, b, m]) => { const r = new THREE.Mesh(new THREE.RingGeometry(a, b, 96), m); r.rotation.x = -Math.PI / 2; plat.add(r); });
  for (let i = 0; i < 3; i++) { const r = new THREE.Mesh(new THREE.RingGeometry(.235, .245, 48, 1, i * 2.09, .9), ringO); r.rotation.x = -Math.PI / 2; plat.add(r); }
  plat.position.y = .002;

  /* anchors (model space, metres) for the call-outs */
  const ANCH = {head: [0, 1.65, .02], thyroid: [0, 1.455, .035], lungs: [-.075, 1.29, .03], shoulder: [.175, 1.4, -.02], heart: [.023, 1.29, .03],
    liver: [-.06, 1.17, .04], stomach: [.04, 1.17, .05], metab: [0, 1.0, .06], kidney: [.06, 1.06, -.03], spine: [0, .98, -.07], uro: [0, .86, .03],
    blood: [-.235, 1.08, -.02], immune: [.27, .87, .02], legs: [.085, .5, .03]};
  const ORG = {lungs: 'lungs', liver: 'liver', stomach: 'stomach', kidney: 'kidney', metab: 'smallint', head: 'brain', uro: 'kidney'};
  let meshes = {}, heart = null, tint = {};
  /* display quality: refresh-rate cap + model complexity (set in Settings > DISPLAY, stored in localStorage 'hvDisp') */
  let capMs = 0, lastGate = 0, dirty = 3, Q0 = {fps: 0, level: 3, anim: 'on'};
  try { Object.assign(Q0, JSON.parse(localStorage.getItem('hvDisp') || '{}')); } catch (e) {}
  const QL = {1: {r: .6, hide: ['mucosa', 'smallint', 'colon', 'bronchi', 'kidney']}, 2: {r: 1, hide: ['mucosa', 'bronchi']}, 3: {r: 1.5, hide: []}, 4: {r: 2, hide: []}};
  HV3D.setQuality = q => { Q0 = Object.assign(Q0, q || {}); capMs = Q0.fps > 0 && Q0.fps < 60 ? 1000 / Q0.fps : 0; if (Q0.anim === 'low') capMs = Math.max(capMs, 100); dirty = 3; const L = QL[Q0.level] || QL[3];
    R.setPixelRatio(Math.min(window.devicePixelRatio || 1, L.r)); Object.keys(meshes).forEach(k => { meshes[k].visible = L.hide.indexOf(k) < 0; }); };
  HV3D.setQuality({});

  new GLTFLoader().load('hv-body.glb', g => {
    g.scene.traverse(o => {
      if (!o.isMesh) return;
      const k = Object.keys(MAT).find(n => o.name === n || o.name.startsWith(n));
      if (!k) { o.visible = false; return; }
      if (!o.geometry.attributes.normal) o.geometry.computeVertexNormals();
      o.material = MAT[k]; o.renderOrder = ORDER[k] || 2; meshes[k] = o;
    });
    HV3D.meshes = meshes;
    body.add(g.scene);
    if (meshes.heart) {  // centre the heart geometry so it squeezes around its own middle
      heart = meshes.heart; const hc = new THREE.Vector3(); heart.geometry.computeBoundingBox(); heart.geometry.boundingBox.getCenter(hc);
      heart.geometry.translate(-hc.x, -hc.y, -hc.z); heart.position.add(hc); U.uHeart.value.copy(hc);
    }
    HV3D.setQuality({});
    HV3D.ready = true; window.dispatchEvent(new Event('hv3d'));
  }, undefined, e => { HV3D.failed = true; console.warn('3D model failed', e); });

  /* motion state */
  let yaw = 0, tilt = 0, base = 0, wasHov = false, last = performance.now(), fN = 0, fT = 0, zoom = 1, d0 = 4, blinkAt = 3, blinkT = -1;
  const par = () => (window.HVAV && window.HVAV.par) || {hov: false, mx: .5, my: .5, zoom: 1, zf: .5};
  const bpmF = () => (window.HVAV && window.HVAV.bpm()) || 72;
  const v3 = new THREE.Vector3(), camL = new THREE.Vector3(), inv = new THREE.Matrix4();
  const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  function fit() {
    const w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return false;
    if (cv.width !== Math.round(w * R.getPixelRatio()) || cv.height !== Math.round(h * R.getPixelRatio())) {
      R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); dirty = 3;
      d0 = (1.9 / 2) / Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
    }
    return true;
  }
  R.setAnimationLoop(() => {
    if (document.hidden || !HV3D.ready || !fit()) return;
    if (Q0.anim === 'off' && !par().hov && dirty <= 0) return;   // animations off: draw a few frames, then only while the mouse is on the body
    if (dirty > 0) dirty--;
    if (capMs) { const n0 = performance.now(); if (n0 - lastGate < capMs - 2) return; lastGate = n0; }
    const now = performance.now(), dt = Math.min(.1, (now - last) / 1000), t = now / 1000; last = now;
    fN++; if (!fT) fT = now; if (now - fT >= 500) { HV3D.fps = Math.round(fN * 1000 / (now - fT)); fN = 0; fT = now; }
    const p = par();
    /* turn */
    if (p.hov && !wasHov) base = yaw - (p.mx - .5) * Math.PI * 1.3;
    wasHov = p.hov;
    if (p.hov) { yaw += ((base + (p.mx - .5) * Math.PI * 1.3) - yaw) * Math.min(1, dt * 6); tilt += ((p.my - .5) * .3 / Math.max(1, zoom * .7) - tilt) * Math.min(1, dt * 6); }
    else { yaw += dt * (2 * Math.PI / 40); tilt += (0 - tilt) * Math.min(1, dt * 3); }
    body.rotation.set(tilt, yaw, 0); plat.rotation.y = t * .25;
    /* zoom toward the height the wheel was used at */
    zoom += ((p.zoom || 1) - zoom) * Math.min(1, dt * 7);
    const fy = .86 + (.5 - (p.zf == null ? .5 : p.zf)) * 1.9, ly = .86 + (fy - .86) * (1 - 1 / zoom);
    cam.position.set(0, ly + .04 / zoom, d0 / zoom); cam.lookAt(0, ly, 0);
    /* heartbeat: atria (phase .00-.12) then ventricles (.13-.50) */
    const per = 60 / bpmF(), b = (t / per) % 1;
    U.uA.value = Math.exp(-Math.pow((b - .06) / .035, 2));
    U.uV.value = sm(.13, .23, b) * (1 - sm(.27, .52, b));
    U.uSince.value = (((b - .15) % 1 + 1) % 1) * per; U.uPer.value = per; U.uTime.value = t;
    U.uFlow.value += dt * (.3 + 2.2 * U.uV.value);   // blood surges with every squeeze
    /* status glow on organs (soft) */
    for (const k in tint) { const m = meshes[k]; if (m) m.material.emissiveIntensity = .03 + .13 * Math.pow(.5 + .5 * Math.sin(t * 2.4), 2); }
    /* eyes look at the viewer (within limits) and blink now and then */
    body.updateMatrixWorld(); inv.copy(body.matrixWorld).invert(); camL.copy(cam.position).applyMatrix4(inv);
    if (t > blinkAt) { blinkT = t; blinkAt = t + 2.5 + Math.random() * 4; }
    const bl = blinkT > 0 && t - blinkT < .16 ? 1 - Math.sin((t - blinkT) / .16 * Math.PI) * .92 : 1;
    eyes.forEach(e => {
      const dx = camL.x - e.pos.x, dy = camL.y - e.pos.y, dz = camL.z - e.pos.z;
      const ty = Math.max(-.38, Math.min(.38, Math.atan2(dx, dz))), tp = Math.max(-.2, Math.min(.2, -Math.atan2(dy, Math.hypot(dx, dz))));
      const ok = dz > 0 ? 1 : 0;   // only track when the viewer is in front
      e.piv.rotation.y += (ty * ok - e.piv.rotation.y) * Math.min(1, dt * 8); e.piv.rotation.x += (tp * ok - e.piv.rotation.x) * Math.min(1, dt * 8);
      e.lid.scale.y = bl;
    });
    const r0 = performance.now(); R.render(scene, cam); HV3D.ms = +(performance.now() - r0).toFixed(2);
  });

  HV3D.front = () => { yaw = Math.round(yaw / (2 * Math.PI)) * 2 * Math.PI; base = yaw - (par().mx - .5) * Math.PI * 1.3; };
  HV3D.anchors = (W, H) => {
    const o = {}; body.updateMatrixWorld();
    for (const k in ANCH) { v3.set(...ANCH[k]).applyMatrix4(body.matrixWorld).project(cam);
      o[k] = [Math.max(4, Math.min(W - 4, (v3.x + 1) / 2 * W)), Math.max(4, Math.min(H - 4, (1 - v3.y) / 2 * H))]; }
    return o;
  };
  HV3D.stop = () => {  // body model switched away from 3D: stop drawing and give the memory back
    HV3D.ready = false; HV3D.dead = true; R.setAnimationLoop(null);
    scene.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) [].concat(o.material).forEach(m => m.dispose()); });
    R.dispose(); R.forceContextLoss(); const n = cv.cloneNode(false); cv.replaceWith(n);   // a lost WebGL canvas cannot be reused
  };
  HV3D.setColors = map => {  // glow organs that have out-of-range values
    tint = {}; dirty = 3;
    for (const id in map) { const k = ORG[id]; if (!k || !meshes[k]) continue; tint[k] = 1; meshes[k].material.emissive = new THREE.Color(map[id]); }
    ['lungs', 'liver', 'stomach', 'kidney', 'smallint', 'brain'].forEach(k => { if (!tint[k] && meshes[k]) { meshes[k].material.emissive = new THREE.Color(0); meshes[k].material.emissiveIntensity = 0; } });
  };
}
