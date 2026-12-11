/* Baba Chat · Baba 3D secara langsung (three.js)
   Model: assets/baba/baba.glb (10 animasi). Pakaian, cermin mata, topi dan jubah dibina di sini
   di atas badan Baba sebenar, jadi semuanya bergerak bersama animasi. Jubah menggunakan fizik kain. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export const STYLE = { edge: 0.66, soft: 0.03, shade: [0.76, 0.52, 0.44], cool: [0.72, 0.62, 0.86], rim: 0.9, ol: 0.008, lit: 1.16, L: [-0.8, 0.5, 0.35], sat: 1.18, tex: 0.35 };
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const deg = (d) => d * Math.PI / 180;

/* ---------------- bahan kartun ---------------- */
function toon(o = {}) {
  // o: { color, vertexColors, map, mapMode: 'detail'|'color', gloss, rim, glitter }
  const m = new THREE.MeshLambertMaterial({ vertexColors: !!o.vertexColors, map: o.map || null, side: o.side || THREE.FrontSide, transparent: !!o.transparent, opacity: o.opacity == null ? 1 : o.opacity });
  const P = STYLE;
  m.userData.uColor = { value: new THREE.Color(o.color == null ? 0xffffff : o.color) };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, {
      uColor: m.userData.uColor, uLit: { value: o.lit || P.lit }, uShade: { value: V3(...(o.shade || P.shade)) }, uCool: { value: V3(...P.cool) },
      uEdge: { value: o.edge || P.edge }, uSoft: { value: o.soft || P.soft }, uRim: { value: o.rim == null ? P.rim : o.rim }, uSat: { value: P.sat },
      uTex: { value: o.mapMode === 'detail' ? P.tex : 0 }, uMapCol: { value: o.mapMode === 'color' ? 1 : 0 }, uGloss: { value: o.gloss || 0 },
      uL: { value: V3(...P.L).normalize() }, uAlpha: { value: o.opacity == null ? 1 : o.opacity }
    });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vNw; varying vec3 vVw; varying vec3 vPw;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvNw = normalize(mat3(modelMatrix) * objectNormal); vec4 wp4 = modelMatrix * vec4(transformed,1.0); vPw = wp4.xyz; vVw = normalize(cameraPosition - wp4.xyz);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      uniform vec3 uColor; uniform float uLit; uniform vec3 uShade; uniform vec3 uCool; uniform float uEdge; uniform float uSoft; uniform float uRim; uniform float uSat;
      uniform float uTex; uniform float uMapCol; uniform float uGloss; uniform vec3 uL; uniform float uAlpha; varying vec3 vNw; varying vec3 vVw; varying vec3 vPw;`)
      .replace('#include <opaque_fragment>', `
        vec3 n = normalize(vNw); if (!gl_FrontFacing) n = -n; vec3 v = normalize(vVw);
        vec3 base = uColor;
        #ifdef USE_COLOR
          base *= vColor.rgb;
        #endif
        float a = uAlpha;
        #ifdef USE_MAP
          vec4 tx = texture2D(map, vMapUv);
          base = mix(base, base * tx.rgb / max(0.001, dot(tx.rgb, vec3(0.333))), uTex);
          base = mix(base, base * tx.rgb, uMapCol);
        #endif
        float d = dot(n, uL);
        float lit = smoothstep(uEdge - uSoft, uEdge + uSoft, d * 0.5 + 0.5);
        vec3 sh = base * uShade * mix(vec3(1.0), uCool, smoothstep(0.2, -0.6, n.y) * 0.6);
        vec3 col = mix(sh, base * uLit, lit);
        float fr = pow(1.0 - max(dot(n, v), 0.0), 3.0);
        col += vec3(1.0, 0.95, 0.82) * uRim * fr * smoothstep(-0.2, 0.6, dot(n, normalize(vec3(-0.7, 0.6, 0.2))));
        if (uGloss > 0.0) { vec3 h = normalize(uL + v); col += vec3(1.0) * pow(max(dot(n, h), 0.0), 40.0 + 80.0 * uGloss) * (0.5 + 0.6 * uGloss); }
        col = mix(vec3(dot(col, vec3(0.299, 0.587, 0.114))), col, uSat);
        gl_FragColor = vec4(col, a);
        #include <colorspace_fragment>
        return;`);
  };
  m.customProgramCacheKey = () => 'toon' + (o.mapMode || '') + (o.gloss ? 'g' : '');
  return m;
}
const OL = new THREE.MeshBasicMaterial({ color: 0x120c08, side: THREE.BackSide });
OL.onBeforeCompile = (sh) => { sh.uniforms.uW = { value: STYLE.ol }; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uW;').replace('#include <begin_vertex>', 'vec3 transformed = position + normal * uW;'); };
const OLthin = OL.clone(); OLthin.onBeforeCompile = (sh) => { sh.uniforms.uW = { value: 0.0045 }; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uW;').replace('#include <begin_vertex>', 'vec3 transformed = position + normal * uW;'); };
function outline(mesh, thin) { const h = new THREE.Mesh(mesh.geometry, thin ? OLthin : OL); h.userData.ol = true; h.raycast = () => {}; mesh.add(h); return mesh; }
function M(geo, mat, ol = true, thin = false) { const m = new THREE.Mesh(geo, mat); if (ol) outline(m, thin); return m; }

/* ---------------- tekstur kain (kanvas) ---------------- */
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}
// UV silinder: u=0.5 di hadapan, v ikut ketinggian [y0,y1]
function cylUV(geo, y0, y1, cx = 0, cz = 0) {
  const p = geo.attributes.position, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { uv[i * 2] = Math.atan2(p.getX(i) - cx, p.getZ(i) - cz) / (Math.PI * 2) + 0.5; uv[i * 2 + 1] = (p.getY(i) - y0) / (y1 - y0); }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

/* ---------------- kulit kain daripada mesh badan ---------------- */
// Ambil segitiga mesh yang lulus keep(), tolak keluar mengikut normal sejauh off(), dan tambah lipatan tepi (hem) bertebal.
function shell(src, keep, off, o = {}) {
  const g = src.geometry, P = g.attributes.position, N = g.attributes.normal, I = g.index.array;
  const ok = new Uint8Array(P.count); const v = new THREE.Vector3(), n = new THREE.Vector3();
  const canon = new Int32Array(P.count), seenK = new Map();
  for (let i = 0; i < P.count; i++) { const k = Math.round(P.getX(i) * 2e4) + ',' + Math.round(P.getY(i) * 2e4) + ',' + Math.round(P.getZ(i) * 2e4); if (!seenK.has(k)) seenK.set(k, i); canon[i] = seenK.get(k); }
  for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); n.fromBufferAttribute(N, i); ok[i] = keep(v, n) ? 1 : 0; }
  // hanya permukaan utama (buang lapisan nipis seperti tompok perut / garis jari)
  if (!g.userData.mainComp) {
    const par = new Int32Array(P.count).map((_, i) => i); const f = (x) => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
    for (let t = 0; t < I.length; t += 3) { const a = f(canon[I[t]]), b = f(canon[I[t + 1]]), c = f(canon[I[t + 2]]); par[a] = b; par[f(c)] = f(b); }
    const cnt = new Map(); for (let i = 0; i < P.count; i++) { const r = f(canon[i]); cnt.set(r, (cnt.get(r) || 0) + 1); }
    let best = -1, bn = 0; for (const [r, c] of cnt) if (c > bn) { bn = c; best = r; }
    g.userData.mainComp = new Uint8Array(P.count).map((_, i) => (f(canon[i]) === best ? 1 : 0));
  }
  for (let i = 0; i < P.count; i++) ok[i] &= g.userData.mainComp[i];
  const map = new Int32Array(P.count).fill(-1), pos = [], nor = [], idx = [];
  const add = (i) => { if (map[i] >= 0) return map[i]; v.fromBufferAttribute(P, i); n.fromBufferAttribute(N, i); const d = typeof off === 'function' ? off(v, n) : off;
    map[i] = pos.length / 3; pos.push(v.x + n.x * d, v.y + n.y * d, v.z + n.z * d); nor.push(n.x, n.y, n.z); return map[i]; };
  const tri = [];
  for (let t = 0; t < I.length; t += 3) { const a = I[t], b = I[t + 1], c = I[t + 2]; if (ok[a] && ok[b] && ok[c]) { idx.push(add(a), add(b), add(c)); tri.push([canon[a], canon[b], canon[c]]); add(canon[a]); add(canon[b]); add(canon[c]); } }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setIndex(idx);
  // tepi: sisi yang digunakan oleh satu segitiga sahaja
  const E = new Map(); const ek = (a, b) => (a < b ? a + '_' + b : b + '_' + a);
  for (const [a, b, c] of tri) for (const [x, y] of [[a, b], [b, c], [c, a]]) { const k = ek(x, y); E.set(k, (E.get(k) || 0) + 1); }
  const nbr = new Map(); for (const [k, c] of E) { if (c !== 1) continue; const [x, y] = k.split('_').map(Number); (nbr.get(x) || nbr.set(x, []).get(x)).push(y); (nbr.get(y) || nbr.set(y, []).get(y)).push(x); }
  const loops = [], seen = new Set();
  for (const s of nbr.keys()) {
    if (seen.has(s)) continue; const L = [s]; seen.add(s); let prev = -1, cur = s;
    for (;;) { const nx = (nbr.get(cur) || []).find((q) => q !== prev && !seen.has(q)); if (nx == null) break; L.push(nx); seen.add(nx); prev = cur; cur = nx; }
    const P3 = L.map((i) => new THREE.Vector3(pos[map[i] * 3], pos[map[i] * 3 + 1], pos[map[i] * 3 + 2]));
    let seg = [P3[0]];
    for (let k = 1; k < P3.length; k++) { if (P3[k].distanceTo(P3[k - 1]) > 0.03) { if (seg.length > 8) loops.push(seg); seg = []; } seg.push(P3[k]); }
    if (seg.length > 8) loops.push(seg);
  }
  geo.userData.loops = loops; return geo;
}
function hems(loops, r, mat, closed = true) {
  const grp = new THREE.Group();
  for (const L of loops) {
    // licinkan sedikit
    let S = L.map((p, i) => (i === 0 || i === L.length - 1) ? p.clone() : p.clone().add(L[i + 1]).add(L[i - 1]).multiplyScalar(1 / 3));
    for (let pass = 0; pass < 3; pass++) S = S.map((p, i) => (i === 0 || i === S.length - 1) ? p : p.clone().add(S[i + 1]).add(S[i - 1]).multiplyScalar(1 / 3));
    const my = S.reduce((a, p) => a + p.y, 0) / S.length, sd = Math.sqrt(S.reduce((a, p) => a + (p.y - my) ** 2, 0) / S.length);
    if (sd < 0.02) S.forEach((p) => { p.y = my; });
    const step = Math.max(1, Math.floor(S.length / 90)); const pts = S.filter((_, i) => i % step === 0);
    if (pts.length < 4) continue;
    const cl = pts[0].distanceTo(pts[pts.length - 1]) < 0.035;
    grp.add(M(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, cl), Math.min(240, pts.length * 3), r, 8, cl), mat, true, true));
  }
  return grp;
}
// Tembak sinar ke permukaan sesuatu mesh (dalam ruang setempat induk)
function surf(meshes, from, dir) {
  // from/dir dalam ruang setempat mesh pertama; hasil juga dalam ruang itu
  const sp = meshes[0]; sp.updateWorldMatrix(true, false);
  const o = sp.localToWorld(from.clone()), d = dir.clone().transformDirection(sp.matrixWorld);
  const rc = new THREE.Raycaster(o, d, 0, 3); const h = rc.intersectObjects(meshes, false);
  if (!h.length) return null; const r = h[0]; r.point = sp.worldToLocal(r.point.clone()); return r;
}

/* ---------------- Baba ---------------- */
const CLIPS = { idle: 'Idle', lambai: 'lambai', bercakap: 'Talk', lompat: 'Jump', waspada: 'Alert', menangis: 'Sad', terkejut: 'Shocked', angguk: 'Nod', geleng: 'ShakeHead', berfikir: 'Thinking' };
function q(x, y, z) { return new THREE.Quaternion().setFromEuler(new THREE.Euler(deg(x), deg(y), deg(z))); }
function qtrack(node, times, eulers) { return new THREE.QuaternionKeyframeTrack(node + '.quaternion', times, eulers.flatMap((e) => q(...e).toArray())); }
function vtrack(node, prop, times, vals) { return new THREE.VectorKeyframeTrack(node + '.' + prop, times, vals.flat()); }
function extraClips(nodes) {
  const T = (n, k) => Array.from({ length: k + 1 }, (_, i) => +(n * i / k).toFixed(3));
  const eyeS = (on) => on.map((c) => [1, c ? 0.25 : 1, 1]);
  const t20 = T(2, 20), t16 = T(1.6, 16), t12 = T(1.2, 12), t22 = T(2.2, 22);
  const ear = nodes.EarL ? nodes.EarL.position : V3(-0.26, 0.235, -0.055);
  const t24 = T(1.6, 24), w = (t, k = 1, ph = 0) => Math.sin(t / 1.6 * Math.PI * 2 * k + ph);
  return [
    // lambai: tangan diangkat di sisi kepala, siku bengkok, tapak tangan melambai kiri-kanan
    new THREE.AnimationClip('lambai', 1.6, [
      qtrack('ArmL', t24, t24.map((t) => [-105, -25 + 3 * w(t, 2, 0.5), -75])),
      qtrack('ForearmL', t24, t24.map((t) => [-30, 0, 27 + 18 * w(t, 2)])),
      qtrack('PawL', t24, t24.map((t) => [-15, 0, 9 * w(t, 2, 0.7)])),
      qtrack('ArmR', t24, t24.map(() => [0, 0, 4])),
      qtrack('Head', t24, t24.map((t) => [-3, 7, -8 + 2.5 * w(t, 1)])),
      qtrack('Body', t24, t24.map((t) => [0, 4, 3 * w(t, 1)])),
      qtrack('Tail', t24, t24.map((t) => [0, 18 * w(t, 2), 0])),
      qtrack('EarL', t24, t24.map((t) => [0, 0, 6 * Math.max(0, w(t, 2))])), qtrack('EarR', t24, t24.map((t) => [0, 0, -6 * Math.max(0, w(t, 2, 1))])),
      vtrack('Body', 'scale', t24, t24.map((t) => [1, 1 + 0.012 * w(t, 2), 1]))]),
    new THREE.AnimationClip('usap', 2, [
      qtrack('Head', t20, t20.map((t) => [-6 + 3 * Math.sin(t * 6), 0, 8 * Math.sin(t * Math.PI * 1.5)])),
      vtrack('EyeL', 'scale', t20, eyeS(t20.map(() => 1))), vtrack('EyeR', 'scale', t20, eyeS(t20.map(() => 1))),
      vtrack('Body', 'scale', t20, t20.map((t) => [1 + 0.01 * Math.sin(t * 6), 1 - 0.015 * Math.sin(t * 6), 1])),
      qtrack('ArmL', t20, t20.map(() => [0, 0, -6])), qtrack('ArmR', t20, t20.map(() => [0, 0, 6]))]),
    new THREE.AnimationClip('geletek', 1.6, [
      qtrack('Body', t16, t16.map((t) => [0, 0, 6 * Math.sin(t * 22)])),
      qtrack('Head', t16, t16.map((t) => [8, 0, -5 * Math.sin(t * 22)])),
      vtrack('Baba', 'position', t16, t16.map((t) => [0, Math.abs(Math.sin(t * Math.PI * 2.5)) * 0.05, 0])),
      qtrack('ArmL', t16, t16.map((t) => [-40, 0, -25 - 15 * Math.sin(t * 22)])), qtrack('ArmR', t16, t16.map((t) => [-40, 0, 25 + 15 * Math.sin(t * 22)])),
      vtrack('MouthO', 'scale', t16, t16.map(() => [1, 1, 1])), vtrack('Mouth', 'scale', t16, t16.map(() => [0.001, 0.001, 0.001])),
      vtrack('EyeL', 'scale', t16, eyeS(t16.map(() => 1))), vtrack('EyeR', 'scale', t16, eyeS(t16.map(() => 1)))]),
    new THREE.AnimationClip('telinga', 1.2, [
      qtrack('EarL', t12, t12.map((t) => [0, 0, 22 * Math.sin(t * 16)])), qtrack('EarR', t12, t12.map((t) => [0, 0, -22 * Math.sin(t * 16 + 1)])),
      qtrack('Head', t12, t12.map((t) => [0, 0, 10 * Math.sin(t * Math.PI / 1.2)]))]),
    new THREE.AnimationClip('ekor', 2.2, [
      qtrack('Baba', t22, t22.map((t) => [0, 180 * Math.sin(Math.min(1, t / 2.2) * Math.PI), 0])),
      qtrack('Tail', t22, t22.map((t) => [0, 30 * Math.sin(t * 14), 0])),
      qtrack('Head', t22, t22.map((t) => [0, -40 * Math.sin(Math.min(1, t / 2.2) * Math.PI), 0]))])
  ];
}

/* ---------------- warna ---------------- */
export const JUBAH_DEF = '#D92A35';
// baju yang tidak dipakai bersama reben
export const NOBOW = ['sekolah', 'hoodie'];

/* ---------------- pembina pakaian ---------------- */
function build(nodes, meshOf) {
  const B = meshOf('Body'), HD = meshOf('Head');
  const arm = (s) => meshOf(s > 0 ? 'ArmR' : 'ArmL'), fore = (s) => meshOf(s > 0 ? 'ForearmR' : 'ForearmL');
  const torso = (y0, y1, offs = 0.016) => shell(B, (p) => p.y > y0 && p.y < y1, (p) => offs + Math.max(0, (y0 + 0.04 - p.y)) * 0.05);
  const sleeve = (s, mode, offs = 0.015) => { // mode: 'pendek' | 'panjang'
    const out = [];
    out.push(['Arm' + (s > 0 ? 'R' : 'L'), shell(arm(s), (p) => mode === 'pendek' ? p.y > -0.11 : true, offs)]);
    if (mode === 'panjang') out.push(['Forearm' + (s > 0 ? 'R' : 'L'), shell(fore(s), (p) => p.y > -0.085, (p) => offs + Math.max(0, -0.03 - p.y) * 0.18)]);
    return out;
  };
  const front = (mesh, x, y, from = 0.6) => surf([mesh], V3(x, y, from), V3(0, 0, -1));
  // pasang ke nod, berserta hem
  const G = () => ({ Body: new THREE.Group(), ArmL: new THREE.Group(), ArmR: new THREE.Group(), ForearmL: new THREE.Group(), ForearmR: new THREE.Group(), Head: new THREE.Group() });
  const put = (g, node, geo, mat, hemMat, hemR = 0.0065) => { const m = M(geo, mat); g[node].add(m); if (hemMat) g[node].add(hems(geo.userData.loops, hemR, hemMat)); return m; };
  const button = (g, mesh, x, y, mat, r = 0.012) => { const h = front(mesh, x, y); if (!h) return; const b = M(new THREE.SphereGeometry(r, 16, 12), mat, true, true); b.scale.z = 0.55; b.position.copy(h.point).add(h.face.normal.clone().multiplyScalar(r * 0.45)); b.lookAt(b.position.clone().add(h.face.normal)); g.Body.add(b); };

  const OUT = {};
  /* 1. Jersi bola */
  OUT.jersi = (o = {}) => {
    const g = G(), y0 = 0.245;
    const c = document.createElement('canvas'); c.width = 1024; c.height = 512;
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = THREE.RepeatWrapping; tex.anisotropy = 4;
    const sleeveMat = toon({ color: 0xD8232F }), trim = toon({ color: 0xFFFFFF });
    const draw = (warna, corak) => {
      const x = c.getContext('2d'), w = c.width, h = c.height, base = new THREE.Color(warna), dark = base.clone().multiplyScalar(0.74), lite = base.clone().lerp(new THREE.Color(0xffffff), 0.35);
      const B0 = '#' + base.getHexString(), D0 = '#' + dark.getHexString(), L0 = '#' + lite.getHexString();
      x.fillStyle = B0; x.fillRect(0, 0, w, h);
      if (corak === 'menegak') { x.fillStyle = D0; for (let i = 0; i < w; i += 64) x.fillRect(i, 0, 22, h); }
      else if (corak === 'melintang') { x.fillStyle = '#FFFFFF'; for (const yy of [0.12, 0.52]) x.fillRect(0, h * (1 - yy) - 34, w, 68); x.fillStyle = D0; for (const yy of [0.12, 0.52]) { x.fillRect(0, h * (1 - yy) - 34, w, 8); x.fillRect(0, h * (1 - yy) + 26, w, 8); } }
      else if (corak === 'petak') { for (let i = 0; i < w; i += 64) for (let j = 0; j < h; j += 64) if (((i + j) / 64) % 2) { x.fillStyle = L0; x.fillRect(i, j, 64, 64); } }
      else if (corak === 'separuh') { x.fillStyle = '#FFFFFF'; x.fillRect(w * 0.5, 0, w * 0.5, h); x.fillStyle = D0; x.fillRect(w * 0.5 - 6, 0, 12, h); }
      x.fillStyle = '#FFFFFF'; x.font = '900 150px Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = 12; x.strokeStyle = '#' + dark.clone().multiplyScalar(0.6).getHexString();
      const num = (cx, cy) => { x.strokeText('10', cx, cy); x.fillText('10', cx, cy); };
      num(w * 0.5, h * 0.42); num(0, h * 0.45); num(w, h * 0.45);
      x.font = '800 46px Arial'; x.lineWidth = 8; x.strokeText('BABA', 0, h * 0.78); x.fillText('BABA', 0, h * 0.78); x.strokeText('BABA', w, h * 0.78); x.fillText('BABA', w, h * 0.78);
      tex.needsUpdate = true; sleeveMat.userData.uColor.value.set(corak === 'separuh' ? 0xFFFFFF : warna);
    };
    const geo = torso(y0, 0.585); cylUV(geo, y0, 0.585);
    put(g, 'Body', geo, toon({ map: tex, mapMode: 'color' }), trim, 0.0075);
    for (const s of [-1, 1]) for (const [nd, sg] of sleeve(s, 'pendek')) put(g, nd, sg, sleeveMat, trim, 0.007);
    g.style = (p = {}) => draw(p.warna || '#D8232F', p.corak || 'menegak'); g.style(o);
    return g;
  };
  /* 2. Baju sekolah (putih) + seluar pendek biru */
  OUT.sekolah = () => {
    const g = G(), y0 = 0.23;
    const shirt = toon({ color: 0xF6F7FB, rim: 0.5 }), trim = toon({ color: 0xDCE0EA });
    const T = put(g, 'Body', torso(y0, 0.585), shirt, trim, 0.006);
    const sh = shell(B, (p) => p.y > 0.06 && p.y < 0.215, (p) => 0.012 + Math.max(0, 0.2 - p.y) * 0.05); put(g, 'Body', sh, toon({ color: 0x23397A }), toon({ color: 0x1A2C61 }), 0.006);
    for (const s of [-1, 1]) for (const [nd, sg] of sleeve(s, 'pendek')) put(g, nd, sg, shirt, trim, 0.006);
    // kolar: dua kepingan segi tiga di dada
    for (const s of [-1, 1]) {
      const sp = new THREE.Shape(); sp.moveTo(0, 0); sp.lineTo(s * 0.075, -0.012); sp.lineTo(s * 0.03, -0.07); sp.lineTo(0, 0);
      const c = M(new THREE.ExtrudeGeometry(sp, { depth: 0.006, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 2 }), shirt, true, true);
      const h = front(T, s * 0.03, 0.55); if (h) { c.position.copy(h.point).add(V3(0, 0.025, 0.012)); c.rotation.x = -0.35; g.Body.add(c); }
    }
    // poket di dada kiri + lencana
    const pk = new THREE.Shape(); pk.moveTo(-0.032, 0); pk.lineTo(0.032, 0); pk.lineTo(0.032, -0.05); pk.quadraticCurveTo(0, -0.064, -0.032, -0.05); pk.lineTo(-0.032, 0);
    const ph = front(T, 0.095, 0.44); if (ph) { const p = M(new THREE.ExtrudeGeometry(pk, { depth: 0.004, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.002 }), trim, true, true); p.position.copy(ph.point).add(V3(0, 0, 0.012)); p.lookAt(p.position.clone().add(ph.face.normal)); g.Body.add(p);
      const bd = M(new THREE.CylinderGeometry(0.013, 0.013, 0.004, 20), toon({ color: 0x2F6FD8, gloss: 0.5 }), true, true); bd.rotation.x = Math.PI / 2; bd.position.copy(ph.point).add(V3(0, 0.022, 0.02)); g.Body.add(bd); }
    for (const y of [0.47, 0.39, 0.31, 0.24]) button(g, T, 0, y, toon({ color: 0xFFFFFF, gloss: 0.6 }), 0.009);
    return g;
  };
  /* 3. Baju Melayu + samping */
  OUT.melayu = () => {
    const g = G(), y0 = 0.17;
    const ungu = toon({ color: 0x7B48C6, gloss: 0.15 }), emas = toon({ color: 0xF2C040, gloss: 0.8 });
    const T = put(g, 'Body', torso(y0, 0.585), ungu, ungu, 0.006);
    for (const s of [-1, 1]) for (const [nd, sg] of sleeve(s, 'panjang')) put(g, nd, sg, ungu, emas, 0.0045);
    const songket = canvasTex(1024, 256, (c, w, h) => {
      c.fillStyle = '#16245C'; c.fillRect(0, 0, w, h); c.strokeStyle = '#F2C040'; c.lineWidth = 6;
      for (let x = 0; x < w; x += 64) { c.beginPath(); c.moveTo(x + 32, 30); c.lineTo(x + 58, h / 2); c.lineTo(x + 32, h - 30); c.lineTo(x + 6, h / 2); c.closePath(); c.stroke(); c.fillStyle = '#F2C040'; c.beginPath(); c.arc(x + 32, h / 2, 7, 0, 7); c.fill(); }
      c.fillStyle = '#F2C040'; c.fillRect(0, 6, w, 10); c.fillRect(0, h - 16, w, 10);
    });
    const smp = shell(B, (p) => p.y > 0.07 && p.y < 0.26, (p) => 0.022 + Math.max(0, 0.2 - p.y) * 0.03); cylUV(smp, 0.07, 0.26);
    put(g, 'Body', smp, toon({ map: songket, mapMode: 'color' }), emas, 0.0065);
    // kolar cekak musang
    const col = M(new THREE.TorusGeometry(0.152, 0.012, 10, 48), ungu); col.rotation.x = Math.PI / 2 + 0.12; col.scale.set(1, 0.98, 1); col.position.set(0, 0.592, -0.012); g.Body.add(col);
    for (const y of [0.49, 0.43, 0.37]) button(g, T, 0, y, emas, 0.011);
    return g;
  };
  /* 4. Uniform bomba */
  OUT.bomba = () => {
    const g = G(), y0 = 0.17;
    const tape = (y0b, y1b) => canvasTex(512, 512, (c, w, h) => {
      c.fillStyle = '#25356E'; c.fillRect(0, 0, w, h);
      for (const yy of [0.18, 0.58]) { c.fillStyle = '#FFD21F'; c.fillRect(0, h * (1 - yy) - 26, w, 52); c.fillStyle = '#E6E9F0'; c.fillRect(0, h * (1 - yy) - 9, w, 18); }
      c.fillStyle = '#E23B2E'; c.beginPath(); c.arc(w * 0.62, h * 0.28, 22, 0, 7); c.fill();
    });
    const geo = torso(y0, 0.585); cylUV(geo, y0, 0.585); const T = put(g, 'Body', geo, toon({ map: tape(), mapMode: 'color' }), toon({ color: 0xFFD21F }), 0.007);
    for (const s of [-1, 1]) for (const [nd, sg] of sleeve(s, 'panjang')) { cylUV(sg, -0.2, 0.06); put(g, nd, sg, toon({ map: tape(), mapMode: 'color' }), toon({ color: 0xFFD21F }), 0.007); }
    // lencana bomba
    const h = front(T, -0.085, 0.47); if (h) { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.012 : 0.026, a = i / 10 * Math.PI * 2 - Math.PI / 2; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
      const b = M(new THREE.ExtrudeGeometry(s, { depth: 0.004, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.002 }), toon({ color: 0xF2C040, gloss: 0.9 }), true, true); b.position.copy(h.point).add(V3(0, 0, 0.015)); b.lookAt(b.position.clone().add(h.face.normal)); g.Body.add(b); }
    const zip = front(T, 0, 0.36); if (zip) { const z = M(new THREE.BoxGeometry(0.008, 0.3, 0.006), toon({ color: 0xB8BCC8, gloss: 0.7 }), false); z.position.set(0, 0.37, zip.point.z + 0.016); g.Body.add(z); }
    return g;
  };
  /* 5. Uniform polis */
  OUT.polis = () => {
    const g = G(), y0 = 0.235;
    const biru = toon({ color: 0x1F3C88 }), gelap = toon({ color: 0x132759 }), emas = toon({ color: 0xF2C040, gloss: 0.9 });
    const T = put(g, 'Body', torso(y0, 0.585), biru, gelap, 0.006);
    for (const s of [-1, 1]) for (const [nd, sg] of sleeve(s, 'pendek')) put(g, nd, sg, biru, gelap, 0.006);
    // tali pinggang + kepala tali pinggang
    const bk = toon({ color: 0x1A1A1E, gloss: 0.4 }); const belt = M(new THREE.TorusGeometry(1, 0.05, 10, 64), bk); belt.rotation.x = Math.PI / 2; belt.scale.set(0.305, 0.258, 0.3); belt.position.set(0, 0.238, 0.0); g.Body.add(belt);
    { const b = M(new THREE.BoxGeometry(0.05, 0.036, 0.012), emas, true, true); b.position.set(0, 0.238, 0.268); g.Body.add(b); }
    // lencana bintang
    const h = front(T, -0.085, 0.47); if (h) { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.013 : 0.03, a = i / 10 * Math.PI * 2 - Math.PI / 2; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
      const b = M(new THREE.ExtrudeGeometry(s, { depth: 0.005, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.002 }), emas, true, true); b.position.copy(h.point).add(V3(0, 0, 0.016)); b.lookAt(b.position.clone().add(h.face.normal)); g.Body.add(b); }
    // epaulet
    for (const s of [-1, 1]) { const e = M(new THREE.BoxGeometry(0.07, 0.012, 0.05), gelap, true, true); e.position.set(s * 0.14, 0.585, 0.0); e.rotation.z = -s * 0.35; g.Body.add(e); const k = M(new THREE.SphereGeometry(0.008, 10, 8), emas, false); k.position.set(s * 0.12, 0.597, 0.02); g.Body.add(k); }
    for (const y of [0.47, 0.39, 0.31]) button(g, T, 0, y, emas, 0.009);
    return g;
  };
  /* 6. Kot doktor + stetoskop */
  OUT.doktor = () => {
    const g = G();
    const putih = toon({ color: 0xFAFBFF, rim: 0.4 }), dalam = toon({ color: 0x3BB6A6 });
    const T = put(g, 'Body', shell(B, (p) => p.y > 0.1 && p.y < 0.585, (p) => 0.014 + Math.max(0, 0.22 - p.y) * 0.16), putih, toon({ color: 0xE3E7F0 }), 0.006);
    // baju dalam hijau di bahagian depan (bukaan kot)
    put(g, 'Body', shell(B, (p, n) => p.y > 0.4 && p.y < 0.585 && Math.abs(p.x) < 0.025 + (0.585 - p.y) * 0.32 && p.z > 0, 0.02), dalam, null);
    for (const s of [-1, 1]) for (const [nd, sg] of sleeve(s, 'panjang')) put(g, nd, sg, putih, toon({ color: 0xE3E7F0 }), 0.0045);
    // stetoskop
    const pts = []; for (let i = 0; i <= 24; i++) { const a = deg(-110 + i * 220 / 24); pts.push(V3(Math.sin(a) * 0.165, 0.585 - (1 - Math.cos(a)) * 0.01, Math.cos(a) * 0.15 - 0.01)); }
    const tube = toon({ color: 0x2E3446, gloss: 0.5 });
    g.Body.add(M(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.006, 8), tube, true, true));
    const end = pts[pts.length - 1]; const hang = new THREE.CatmullRomCurve3([end, V3(0.1, 0.48, 0.2), V3(0.07, 0.38, 0.215)]);
    g.Body.add(M(new THREE.TubeGeometry(hang, 30, 0.006, 8), tube, true, true));
    const disc = M(new THREE.CylinderGeometry(0.02, 0.02, 0.01, 24), toon({ color: 0xC9CED8, gloss: 1 }), true, true); disc.rotation.x = Math.PI / 2; disc.position.set(0.07, 0.37, 0.22); g.Body.add(disc);
    for (const y of [0.36, 0.28, 0.2]) button(g, T, -0.065, y, toon({ color: 0xDADDE6, gloss: 0.6 }), 0.008);
    return g;
  };
  /* 7. Sut angkasawan */
  OUT.angkasawan = () => {
    const g = G();
    const sut = toon({ color: 0xEEF0F5 }), kelabu = toon({ color: 0xA7AFBF }), oren = toon({ color: 0xF28A1E });
    const T = put(g, 'Body', shell(B, (p) => p.y > 0.035 && p.y < 0.585, 0.018), sut, kelabu, 0.008);
    for (const s of [-1, 1]) for (const [nd, sg] of sleeve(s, 'panjang', 0.018)) put(g, nd, sg, sut, oren, 0.009);
    const col = M(new THREE.TorusGeometry(0.155, 0.02, 12, 48), kelabu); col.rotation.x = Math.PI / 2 + 0.12; col.position.set(0, 0.59, -0.012); g.Body.add(col);
    const h = front(T, 0, 0.4); if (h) { // kotak kawalan di dada
      const bx = M(new THREE.BoxGeometry(0.11, 0.07, 0.03), kelabu, true, true); bx.position.copy(h.point).add(V3(0, 0, 0.03)); g.Body.add(bx);
      [[-0.03, 0xE23B2E], [0, 0xFFD21F], [0.03, 0x2FBF71]].forEach(([dx, c]) => { const b = M(new THREE.CylinderGeometry(0.009, 0.009, 0.01, 14), toon({ color: c, gloss: 0.8 }), false); b.rotation.x = Math.PI / 2; b.position.copy(bx.position).add(V3(dx, 0.008, 0.017)); g.Body.add(b); });
    }
    const p2 = front(T, -0.1, 0.5); if (p2) { const t = canvasTex(128, 128, (c) => { c.fillStyle = '#1F3C88'; c.beginPath(); c.arc(64, 64, 60, 0, 7); c.fill(); c.fillStyle = '#FFD21F'; c.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 14 : 34, a = i / 10 * Math.PI * 2 - Math.PI / 2; c[i ? 'lineTo' : 'moveTo'](64 + Math.cos(a) * r, 64 + Math.sin(a) * r); } c.fill(); });
      const d = M(new THREE.CircleGeometry(0.03, 24), toon({ map: t, mapMode: 'color' }), false); d.position.copy(p2.point).add(p2.face.normal.clone().multiplyScalar(0.021)); d.lookAt(d.position.clone().add(p2.face.normal)); g.Body.add(d); }
    return g;
  };
  /* 8. Hoodie */
  OUT.hoodie = (o = {}) => {
    const g = G();
    const ungu = toon({ color: 0xB89BF0 }), gelap = toon({ color: 0x9479D6 });
    g.style = (p = {}) => { const c = new THREE.Color(p.warna || '#B89BF0'); ungu.userData.uColor.value.copy(c); gelap.userData.uColor.value.copy(c.clone().multiplyScalar(0.82)); };
    const T = put(g, 'Body', shell(B, (p) => p.y > 0.16 && p.y < 0.585, (p) => 0.02 + Math.max(0, 0.22 - p.y) * 0.1), ungu, gelap, 0.009);
    for (const s of [-1, 1]) for (const [nd, sg] of sleeve(s, 'panjang', 0.019)) put(g, nd, sg, ungu, gelap, 0.009);
    // poket kangaroo
    const pk = new THREE.Shape(); pk.moveTo(-0.11, 0.0); pk.lineTo(0.11, 0.0); pk.lineTo(0.14, -0.09); pk.lineTo(-0.14, -0.09); pk.lineTo(-0.11, 0.0);
    const h = front(T, 0, 0.29); if (h) { const p = M(new THREE.ExtrudeGeometry(pk, { depth: 0.006, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004 }), gelap, true, true); p.position.copy(h.point).add(V3(0, 0.045, 0.02)); p.rotation.x = -0.25; g.Body.add(p); }
    // hud di belakang leher
    const hood = M(new THREE.TorusGeometry(0.14, 0.05, 14, 32, Math.PI * 1.25), ungu); hood.rotation.set(Math.PI / 2 + 0.3, 0, Math.PI * 0.125 + Math.PI / 2); hood.position.set(0, 0.6, -0.06); hood.rotation.z = -Math.PI * 0.125 - Math.PI / 2 + Math.PI; g.Body.add(hood);
    // tali
    for (const s of [-1, 1]) { const c = new THREE.CatmullRomCurve3([V3(s * 0.05, 0.585, 0.15), V3(s * 0.055, 0.52, 0.2), V3(s * 0.05, 0.46, 0.205)]); g.Body.add(M(new THREE.TubeGeometry(c, 16, 0.006, 8), toon({ color: 0xFFFFFF }), true, true));
      const t = M(new THREE.CylinderGeometry(0.008, 0.008, 0.022, 10), toon({ color: 0xFFFFFF }), true, true); t.position.set(s * 0.05, 0.445, 0.205); g.Body.add(t); }
    g.style(o);
    return g;
  };

  /* ---------- sayap ---------- */
  OUT.sayap = () => {
    const g = G();
    const feather = (len, wid) => { const s = new THREE.Shape(); s.moveTo(-wid * 0.5, 0); s.bezierCurveTo(-wid * 0.7, -len * 0.45, -wid * 0.45, -len * 0.9, 0, -len); s.bezierCurveTo(wid * 0.55, -len * 0.9, wid * 0.7, -len * 0.45, wid * 0.5, 0); s.lineTo(-wid * 0.5, 0); return s; };
    const rows = [[8, 0.27, 0.06, 0xE4DEFA, [0.35, 1]], [9, 0.19, 0.055, 0xF1EDFF, [0.12, 0.95]], [10, 0.11, 0.05, 0xFFFFFF, [0.02, 0.9]]];
    const pad = M(new THREE.SphereGeometry(0.06, 20, 14), toon({ color: 0xF1EDFF })); pad.scale.set(1.7, 0.75, 0.55); pad.position.set(0, 0.5, -0.215); g.Body.add(pad);
    for (const side of [-1, 1]) {
      const w = new THREE.Group(); const Bz = (t) => V3(side * (0.02 + 0.29 * t), 0.04 + 0.2 * Math.sin(t * Math.PI * 0.62) - 0.04 * t * t, 0);
      rows.forEach(([n, len, wid, col, [t0, t1]], ri) => { for (let k = 0; k < n; k++) { const t = t0 + (t1 - t0) * k / (n - 1), p = Bz(t);
        const f = M(new THREE.ExtrudeGeometry(feather(len * (0.55 + 0.65 * t), wid), { depth: 0.004, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 2, curveSegments: 12 }), toon({ color: col }), true, true);
        f.rotation.set(0, side * (0.25 + 0.15 * (k % 2)), side * (0.05 + 0.75 * t)); f.position.set(p.x, p.y - ri * 0.027, -ri * 0.018 - k * 0.0005); w.add(f); } });
      const pts = []; for (let i = 0; i <= 20; i++) pts.push(Bz(i / 20).add(V3(0, 0.006, 0.01)));
      w.add(M(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.022, 12), toon({ color: 0xFFFFFF })));
      w.position.set(side * 0.07, 0.48, -0.2); w.rotation.y = side * -0.25; w.userData.wing = side; g.Body.add(w);
    }
    return g;
  };

  /* ---------- cermin mata (pada kepala) ---------- */
  const L = V3(-0.112, 0.205, 0), R = V3(0.112, 0.205, 0);
  const faceZ = (x, y) => { const h = surf([HD], V3(x, y, 1), V3(0, 0, -1)); return h ? h.point.z : 0.2; };
  const lensGroup = (makeShape, frameMat, lensMat, o = {}) => {
    const g = G(); const z0 = Math.max(faceZ(L.x, L.y), faceZ(0, 0.2)) + (o.gap || 0.045);
    for (const c of [L, R]) {
      const s = c.x > 0 ? 1 : -1; const holder = new THREE.Group(); holder.position.set(c.x, c.y + (o.dy || 0), z0 - Math.abs(c.x) * 0.25); holder.rotation.y = s * deg(14);
      const outer = makeShape(1), inner = makeShape(0);
      const ring = outer.clone ? outer : outer; const rs = new THREE.Shape(outer.getPoints(64)); rs.holes.push(new THREE.Path(inner.getPoints(64)));
      holder.add(M(new THREE.ExtrudeGeometry(rs, { depth: 0.008, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.003, bevelSegments: 3, curveSegments: 40 }), frameMat, true, true));
      if (lensMat) { const lg = new THREE.ShapeGeometry(new THREE.Shape(inner.getPoints(64)), 40); const lm = new THREE.Mesh(lg, lensMat); lm.position.z = 0.005; holder.add(lm); }
      g.Head.add(holder);
      // kaki cermin mata ke telinga
      const ox = c.x + s * (o.hw || 0.075), t = new THREE.CatmullRomCurve3([V3(ox, c.y + 0.012, z0 - 0.03), V3(ox + s * 0.05, c.y + 0.02, z0 - 0.12), V3(s * 0.262, 0.235, -0.02)]);
      g.Head.add(M(new THREE.TubeGeometry(t, 24, 0.0065, 8), frameMat, true, true));
    }
    const br = new THREE.CatmullRomCurve3([V3(L.x + 0.06, L.y + 0.015, z0 - 0.004), V3(0, L.y + 0.035, z0 + 0.012), V3(R.x - 0.06, R.y + 0.015, z0 - 0.004)]);
    g.Head.add(M(new THREE.TubeGeometry(br, 24, o.bridge || 0.007, 8), frameMat, true, true));
    return g;
  };
  const lensMat = (top, bot, alpha) => {
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { top: { value: new THREE.Color(top) }, bot: { value: new THREE.Color(bot) }, al: { value: alpha } },
      vertexShader: 'varying vec3 vp; varying vec3 vn; void main(){ vp=position; vn=normalize(normalMatrix*normal); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `uniform vec3 top; uniform vec3 bot; uniform float al; varying vec3 vp; varying vec3 vn;
        void main(){ vec3 c = mix(bot, top, smoothstep(-0.07, 0.07, vp.y)); float d = vp.x * 0.6 + vp.y;
          float s = smoothstep(0.0, 1.0, 1.0 - abs(d - 0.02) / 0.009) * 0.9 + smoothstep(0.0, 1.0, 1.0 - abs(d - 0.045) / 0.004) * 0.6;
          gl_FragColor = vec4(c + vec3(s), clamp(al + s * 0.7, 0.0, 1.0)); }` });
    m.toneMapped = false; return m;
  };
  const avi = (hw, hh) => (k) => { const w = hw + k * 0.009, h = hh + k * 0.009, s = new THREE.Shape(); s.moveTo(-w, h * 0.75); s.bezierCurveTo(-w, h * 1.05, w, h * 1.05, w, h * 0.75); s.bezierCurveTo(w, -h * 0.6, w * 0.4, -h * 1.05, 0, -h); s.bezierCurveTo(-w * 0.4, -h * 1.05, -w, -h * 0.6, -w, h * 0.75); return s; };
  const heartS = (sz) => (k) => { const s0 = sz + k * 0.009, h = new THREE.Shape(); h.moveTo(0, -s0 * 0.95); h.bezierCurveTo(-s0 * 1.5, -s0 * 0.05, -s0 * 1.05, s0 * 1.15, 0, s0 * 0.45); h.bezierCurveTo(s0 * 1.05, s0 * 1.15, s0 * 1.5, -s0 * 0.05, 0, -s0 * 0.95); return h; };
  const circ = (r) => (k) => { const s = new THREE.Shape(); s.absarc(0, 0, r + k * 0.008, 0, Math.PI * 2, false); return s; };
  const star = (r) => (k) => { const s = new THREE.Shape(), R = r + k * 0.012, ri = R * 0.55; for (let i = 0; i < 10; i++) { const rr = i % 2 ? ri : R, a = i / 10 * Math.PI * 2 + Math.PI / 2; const x = Math.cos(a) * rr, y = Math.sin(a) * rr; i ? s.lineTo(x, y) : s.moveTo(x, y); } s.closePath(); return s; };
  const glossy = (c, g = 0.9) => toon({ color: c, gloss: g, rim: 0.3 });
  OUT.hitam = () => lensGroup(avi(0.068, 0.054), glossy(0x1A1A22), lensMat(0x4A5068, 0x07070C, 0.95), { hw: 0.078 });
  OUT.jantung = () => lensGroup(heartS(0.05), glossy(0xF0408A), lensMat(0xFF9AD0, 0xE0206A, 0.88), { hw: 0.075 });
  OUT.bulat = () => lensGroup(circ(0.058), glossy(0xD9A43A, 1), lensMat(0xDDF2FF, 0x9CC8E8, 0.12), { hw: 0.066, bridge: 0.005 });
  const party = (c1, c2) => () => { const g = lensGroup(star(0.07), glossy(c1, 1), lensMat(c2, c1, 0.55), { hw: 0.09, gap: 0.05 });
    // kilauan
    for (let i = 0; i < 14; i++) { const sp = M(new THREE.OctahedronGeometry(0.006 + Math.random() * 0.004), toon({ color: 0xFFFFFF, gloss: 1, rim: 0 }), false); const c = i % 2 ? L : R; const a = Math.random() * Math.PI * 2, r = 0.06 + Math.random() * 0.04;
      sp.position.set(c.x + Math.cos(a) * r, c.y + Math.sin(a) * r, faceZ(0, 0.2) + 0.07); g.Head.add(sp); }
    return g; };
  OUT.parti_merah = party(0xFF3D8B, 0xFFB3D1);
  OUT.parti_biru = party(0x2F8BFF, 0xB8DCFF);
  OUT.parti_emas = party(0xF5B400, 0xFFF0A8);
  OUT.monokel = () => {
    const g = G(), z0 = faceZ(R.x, R.y) + 0.035, emas = glossy(0xE0AE3E, 1);
    const h = new THREE.Group(); h.position.set(R.x, R.y, z0); h.rotation.y = deg(16);
    h.add(M(new THREE.TorusGeometry(0.062, 0.008, 12, 48), emas, true, true));
    const lm = new THREE.Mesh(new THREE.CircleGeometry(0.062, 40), lensMat(0xE8F6FF, 0xB5D8F0, 0.12)); h.add(lm); g.Head.add(h);
    // rantai
    const pts = []; for (let i = 0; i <= 16; i++) { const t = i / 16; pts.push(V3(R.x + 0.05 + t * 0.03, R.y - 0.05 - t * 0.2, z0 - t * 0.05 + Math.sin(t * Math.PI) * 0.03)); }
    const curve = new THREE.CatmullRomCurve3(pts);
    for (let i = 0; i < 26; i++) { const l = M(new THREE.TorusGeometry(0.006, 0.0022, 6, 10), emas, false); l.position.copy(curve.getPoint(i / 25)); l.rotation.set(i % 2 ? Math.PI / 2 : 0, 0.3 * i, 0); g.Head.add(l); }
    return g;
  };
  OUT.tampal = () => {
    const g = G(), hitam = toon({ color: 0x15151A, rim: 0.25 });
    // tampalan melengkung mengikut muka
    const es = new THREE.Shape(); es.absellipse(0, 0, 0.068, 0.058, 0, Math.PI * 2);
    const geo = new THREE.ExtrudeGeometry(es, { depth: 0.006, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 3, curveSegments: 40 });
    const gp = geo.attributes.position; for (let i = 0; i < gp.count; i++) { const x = gp.getX(i), y = gp.getY(i); gp.setZ(i, gp.getZ(i) - (x * x + y * y) * 2.2); } geo.computeVertexNormals();
    const patch = M(geo, hitam, true, true); patch.position.set(L.x, L.y, faceZ(L.x, L.y) + 0.012); patch.rotation.y = deg(-16); g.Head.add(patch);
    // tali mengelilingi kepala pada paras mata/telinga (di bawah sebarang topi)
    const pts = [], a0 = Math.atan2(L.x, 0.2);
    // dari tampalan -> atas telinga kiri -> belakang -> atas telinga kanan -> menyerong di dahi -> tampalan
    const K = [[0, 0.205], [0.1, 0.262], [0.25, 0.305], [0.5, 0.305], [0.75, 0.305], [0.85, 0.318], [0.93, 0.29], [1, 0.205]];
    const yAt = (t) => { for (let k = 1; k < K.length; k++) if (t <= K[k][0]) { const u = (t - K[k - 1][0]) / (K[k][0] - K[k - 1][0]); return K[k - 1][1] + (K[k][1] - K[k - 1][1]) * (0.5 - 0.5 * Math.cos(u * Math.PI)); } return K[0][1]; };
    for (let i = 0; i < 72; i++) { const tt = i / 72, a = a0 - tt * Math.PI * 2; const y = yAt(tt);
      const dir = V3(Math.sin(a), 0, Math.cos(a)); const from = V3(0, y, 0).add(dir.clone().multiplyScalar(0.8));
      const hh = surf([HD], from, dir.clone().negate()); pts.push(hh ? hh.point.add(dir.multiplyScalar(0.007)) : V3(0, y, 0).add(dir.multiplyScalar(0.27))); }
    let sm = pts; for (let it = 0; it < 4; it++) sm = sm.map((p, i) => p.clone().add(sm[(i + 1) % sm.length]).add(sm[(i - 1 + sm.length) % sm.length]).multiplyScalar(1 / 3).multiplyScalar(1.004));
    g.Head.add(M(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(sm, true), 180, 0.0065, 8, true), hitam, true, true));
    return g;
  };

  /* ---------- topi ---------- */
  const topY = 0.39;
  OUT.topi_beanie = () => { const g = G(), pink = toon({ color: 0xF08BAE }), rib = canvasTex(256, 64, (c, w, h) => { c.fillStyle = '#F08BAE'; c.fillRect(0, 0, w, h); c.fillStyle = '#D9658C'; for (let x = 0; x < w; x += 16) c.fillRect(x, 0, 6, h); });
    const d = M(new THREE.SphereGeometry(0.29, 40, 24, 0, Math.PI * 2, 0, Math.PI * 0.55), toon({ map: rib, mapMode: 'color', color: 0xFFFFFF })); d.scale.set(0.96, 0.62, 0.86); d.position.set(0, 0.3, -0.025); g.Head.add(d);
    const b = M(new THREE.TorusGeometry(0.262, 0.035, 14, 48), pink); b.rotation.x = Math.PI / 2 + 0.12; b.scale.set(0.9, 0.8, 1); b.position.set(0, 0.345, -0.03); g.Head.add(b);
    const p = M(new THREE.IcosahedronGeometry(0.06, 2), toon({ color: 0xFFFFFF })); p.position.set(0, 0.5, -0.035); g.Head.add(p); return g; };
  OUT.topi_besbol = () => { const g = G(), biru = toon({ color: 0x2F6FD8 });
    const d = M(new THREE.SphereGeometry(0.275, 40, 24, 0, Math.PI * 2, 0, Math.PI * 0.5), biru); d.scale.set(1, 0.6, 0.85); d.position.set(0, 0.265, -0.02); g.Head.add(d);
    const vis = M(new THREE.CylinderGeometry(0.2, 0.2, 0.012, 40, 1, false, -Math.PI * 0.45, Math.PI * 0.9), toon({ color: 0x1E4FA8 })); vis.scale.set(1.1, 1, 0.75); vis.position.set(0, 0.27, 0.12); vis.rotation.x = 0.12; g.Head.add(vis);
    const bt = M(new THREE.SphereGeometry(0.022, 14, 10), toon({ color: 0xFFFFFF })); bt.position.set(0, 0.43, -0.02); g.Head.add(bt); return g; };
  OUT.topi_songkok = () => { const g = G(), k = toon({ color: 0x1B1B22, rim: 0.35 });
    const s = M(new THREE.CylinderGeometry(0.2, 0.215, 0.12, 48), k); s.scale.set(1, 1, 0.72); s.position.set(0, 0.36, -0.02); s.rotation.x = -0.08; g.Head.add(s); return g; };
  OUT.topi_parti = () => { const g = G();
    // jalur lingkaran yang bersambung tanpa jahitan: tempoh 64px dalam lebar 512px
    const t = canvasTex(512, 256, (c, w, h) => { c.fillStyle = '#7B48C6'; c.fillRect(0, 0, w, h); c.fillStyle = '#FFD21F';
      for (let x = -w; x < w * 2; x += 64) { c.beginPath(); c.moveTo(x, h); c.lineTo(x + 26, h); c.lineTo(x + 26 + 128, 0); c.lineTo(x + 128, 0); c.closePath(); c.fill(); }
      c.fillStyle = '#FFFFFF'; for (let i = 0; i < 14; i++) { c.beginPath(); c.arc((i * 37) % w, 40 + (i * 53) % (h - 60), 5, 0, 7); c.fill(); } });
    const hat = new THREE.Group(); hat.position.set(0.02, 0.37, -0.02); hat.rotation.z = -0.12; g.Head.add(hat);
    const cn = M(new THREE.ConeGeometry(0.115, 0.3, 48, 6, true), toon({ map: t, mapMode: 'color', side: THREE.DoubleSide })); cn.position.y = 0.15; hat.add(cn);
    const rim = M(new THREE.TorusGeometry(0.115, 0.012, 8, 48), toon({ color: 0xFF4D6D })); rim.rotation.x = Math.PI / 2; rim.position.y = 0.002; hat.add(rim);
    const p = M(new THREE.IcosahedronGeometry(0.035, 2), toon({ color: 0xFF4D6D })); p.position.y = 0.31; hat.add(p); return g; };
  OUT.topi_mahkota = () => { const g = G(), emas = glossy(0xF2C040, 1);
    const band = M(new THREE.CylinderGeometry(0.17, 0.175, 0.07, 48, 1, true), emas); band.material.side = THREE.DoubleSide; band.position.set(0, 0.37, -0.02); g.Head.add(band);
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; const sp = M(new THREE.ConeGeometry(0.03, 0.08, 4), emas, true, true); sp.position.set(Math.sin(a) * 0.17, 0.44, Math.cos(a) * 0.17 - 0.02); g.Head.add(sp);
      const gem = M(new THREE.OctahedronGeometry(0.016), toon({ color: [0xE23B2E, 0x2F8BFF, 0x2FBF71][i % 3], gloss: 1 }), false); gem.position.set(Math.sin(a) * 0.178, 0.37, Math.cos(a) * 0.178 - 0.02); g.Head.add(gem); }
    return g; };
  return OUT;
}

/* ---------------- jubah (fizik kain) ---------------- */
class Cape {
  constructor(body, color) {
    this.body = body; this.nx = 15; this.ny = 15; this.len = 0.53;
    this.anchor = []; for (let i = 0; i < this.nx; i++) { const a = deg(-125 + 250 * i / (this.nx - 1)); this.anchor.push(V3(Math.sin(a) * 0.175, 0.585, -Math.cos(a) * 0.165 - 0.02)); }
    this.p = []; this.o = [];
    this.geo = new THREE.BufferGeometry(); const n = this.nx * this.ny; this.pos = new Float32Array(n * 3);
    const idx = []; for (let j = 0; j < this.ny - 1; j++) for (let i = 0; i < this.nx - 1; i++) { const a = j * this.nx + i, b = a + 1, c = a + this.nx, d = c + 1; idx.push(a, c, b, b, c, d); }
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); this.geo.setIndex(idx);
    const uv = new Float32Array(n * 2); for (let j = 0; j < this.ny; j++) for (let i = 0; i < this.nx; i++) { uv[(j * this.nx + i) * 2] = i / (this.nx - 1); uv[(j * this.nx + i) * 2 + 1] = j / (this.ny - 1); }
    this.geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    this.outer = toon({ color, edge: 0.6, soft: 0.06 }); this.inner = toon({ color, shade: [0.5, 0.3, 0.32], lit: 0.7, rim: 0.2, side: THREE.BackSide });
    this.mesh = new THREE.Group(); const a = new THREE.Mesh(this.geo, this.outer), b = new THREE.Mesh(this.geo, this.inner); a.frustumCulled = b.frustumCulled = false;
    this.mesh.add(a, b);
    this.hemGeo = new THREE.BufferGeometry(); this.hem = new THREE.Mesh(this.hemGeo, toon({ color: 0xF2C040, gloss: 0.6 })); this.hem.frustumCulled = false; this.mesh.add(this.hem);
    this.init = false;
    // kolar tegak di belakang leher
    const cg = new THREE.BufferGeometry(), cp = [], ci = [], cu = 30, cv = 6;
    for (let j = 0; j <= cv; j++) { const v = j / cv; for (let i = 0; i <= cu; i++) { const a = deg(-120 + 240 * i / cu); const r = 0.185 + v * 0.06;
      cp.push(Math.sin(a) * r, 0.585 + v * 0.13 + Math.abs(Math.sin(a)) * 0.02 * v, -Math.cos(a) * r * 0.95 - 0.03); } }
    for (let j = 0; j < cv; j++) for (let i = 0; i < cu; i++) { const a = j * (cu + 1) + i, b = a + 1, c = a + cu + 1, d = c + 1; ci.push(a, c, b, b, c, d); }
    cg.setAttribute('position', new THREE.Float32BufferAttribute(cp, 3)); cg.setIndex(ci); cg.computeVertexNormals();
    this.collar = new THREE.Group(); this.collar.add(M(cg, this.inner, false), M(cg, this.outer, true, true));
    const top = []; for (let i = 0; i <= cu; i++) { const k = (cv * (cu + 1) + i) * 3; top.push(V3(cp[k], cp[k + 1], cp[k + 2])); }
    this.collar.add(M(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(top), 60, 0.008, 6), this.hem.material, false));
    body.add(this.collar);
  }
  remove() { this.mesh.removeFromParent(); this.collar.removeFromParent(); }
  setColor(c) { this.outer.userData.uColor.value.set(c); this.inner.userData.uColor.value.set(c); }
  rest(j, i, M) { const a = this.anchor[i]; const v = j / (this.ny - 1); const spread = 1 + v * 1.25; return V3(a.x * spread, a.y - v * this.len, (a.z - 0.02) * (1 + v * 0.35) - v * 0.05).applyMatrix4(M); }
  step(dt) {
    const M = this.body.matrixWorld, inv = new THREE.Matrix4().copy(M).invert();
    if (!this.init) { for (let j = 0; j < this.ny; j++) for (let i = 0; i < this.nx; i++) { const r = this.rest(j, i, M); this.p.push(r.clone()); this.o.push(r.clone()); } this.init = true; }
    dt = Math.min(dt, 1 / 30); const g = V3(0, -2.6, 0).multiplyScalar(dt * dt), damp = 0.965;
    const restDy = this.len / (this.ny - 1);
    for (let k = 0; k < this.p.length; k++) {
      const j = Math.floor(k / this.nx); if (j === 0) continue;
      const p = this.p[k], o = this.o[k]; const v = p.clone().sub(o).multiplyScalar(damp); o.copy(p); p.add(v).add(g);
      // tarikan lembut ke bentuk rehat (kain sedikit kaku)
      const r = this.rest(j, k % this.nx, M); p.lerp(r, 0.018 + 0.03 * (1 - j / this.ny));
    }
    for (let it = 0; it < 4; it++) {
      for (let i = 0; i < this.nx; i++) this.p[i].copy(this.rest(0, i, M));
      for (let j = 0; j < this.ny; j++) for (let i = 0; i < this.nx; i++) {
        const k = j * this.nx + i;
        if (i < this.nx - 1) this.solve(k, k + 1, this.restW(j));
        if (j < this.ny - 1) this.solve(k, k + this.nx, restDy * 1.02);
      }
      // tolak keluar daripada badan (elipsoid)
      for (let k = this.nx; k < this.p.length; k++) {
        const l = this.p[k].clone().applyMatrix4(inv);
        for (const [c, r] of [[V3(0, 0.42, -0.015), V3(0.215, 0.22, 0.2)], [V3(0, 0.2, -0.01), V3(0.31, 0.21, 0.26)], [V3(0, 0.04, 0.02), V3(0.3, 0.06, 0.24)]]) {
          const d = l.clone().sub(c).divide(r); const len = d.length(); if (len < 1.04) { d.multiplyScalar(1.04 / Math.max(len, 1e-4)); l.copy(d.multiply(r).add(c)); }
        }
        this.p[k].copy(l.applyMatrix4(M));
      }
    }
    // kemas kini mesh (ruang setempat kumpulan = dunia; kumpulan diletak di akar adegan)
    for (let k = 0; k < this.p.length; k++) { this.pos[k * 3] = this.p[k].x; this.pos[k * 3 + 1] = this.p[k].y; this.pos[k * 3 + 2] = this.p[k].z; }
    this.geo.attributes.position.needsUpdate = true; this.geo.computeVertexNormals(); this.geo.computeBoundingSphere();
    const last = []; for (let i = 0; i < this.nx; i++) last.push(this.p[(this.ny - 1) * this.nx + i].clone());
    const top = []; for (let i = 0; i < this.nx; i++) top.push(this.p[i].clone());
    const hg1 = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(last), 48, 0.009, 6), hg2 = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(top), 40, 0.011, 6);
    const merged = mergeTwo(hg1, hg2); this.hem.geometry.dispose(); this.hem.geometry = merged; hg1.dispose(); hg2.dispose();
  }
  restW(j) { const v = j / (this.ny - 1); const a0 = this.anchor[0], a1 = this.anchor[1]; return a0.distanceTo(a1) * (1 + v * 1.25) * 1.0; }
  solve(a, b, rest) { const pa = this.p[a], pb = this.p[b]; const d = pb.clone().sub(pa); const l = d.length() || 1e-6; const k = (l - rest) / l * 0.5; const ja = a >= this.nx, jb = b >= this.nx;
    if (ja && jb) { pa.add(d.clone().multiplyScalar(k)); pb.sub(d.multiplyScalar(k)); } else if (ja) pa.add(d.multiplyScalar(k * 2)); else if (jb) pb.sub(d.multiplyScalar(k * 2)); }
}
function mergeTwo(a, b) {
  const g = new THREE.BufferGeometry(); const pa = a.attributes.position.array, pb = b.attributes.position.array, na = a.attributes.normal.array, nb = b.attributes.normal.array;
  const pos = new Float32Array(pa.length + pb.length); pos.set(pa); pos.set(pb, pa.length); const nor = new Float32Array(na.length + nb.length); nor.set(na); nor.set(nb, na.length);
  const ia = a.index.array, ib = b.index.array, off = pa.length / 3; const idx = new Uint32Array(ia.length + ib.length); idx.set(ia); for (let i = 0; i < ib.length; i++) idx[ia.length + i] = ib[i] + off;
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1)); return g;
}

/* ---------------- pemapar ---------------- */
let GLTF = null;
export async function loadModel(url) {
  if (!GLTF) GLTF = new Promise((res, rej) => new GLTFLoader().load(url, res, undefined, rej));
  return GLTF;
}
// view: kamera sama seperti fail animasi (bingkai 399×426, ruang atas untuk topi)
export const VIEW = { W: 399, H: 426, fov: 36, pitch: 4, d: 2.2 / 1.035, ty: 0.45 + 0.152, cx: 0.018 };

export class Baba3D {
  constructor(canvas, gltf, opts = {}) {
    this.canvas = canvas; this.opts = opts;
    this.r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: !!opts.preserve });
    this.r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); this.r.outputColorSpace = THREE.SRGBColorSpace; this.r.setClearColor(0, 0);
    this.scene = new THREE.Scene();
    // salin model (setiap kanvas ada salinan sendiri)
    this.root = gltf.scene.clone(true); this.scene.add(this.root);
    this.nodes = {}; this.root.traverse((o) => { if (o.name) this.nodes[o.name] = this.nodes[o.name] || o; });
    this.styleBody();
    this.mixer = new THREE.AnimationMixer(this.root);
    this.clips = gltf.animations.concat(extraClips(this.nodes)); this.act = null;
    this.cam = new THREE.PerspectiveCamera(VIEW.fov, VIEW.W / VIEW.H, 0.05, 30);
    this.yaw = 0; this.yawV = 0; this.state = null; this.items = {}; this.cape = null; this.clock = new THREE.Clock();
    this.root.updateMatrixWorld(true); this.lib = build(this.nodes, (n) => this.meshOf(n));
    this.resize(); this.loop = this.loop.bind(this); this.raf = requestAnimationFrame(this.loop);
  }
  meshOf(name) { const n = this.nodes[name]; let m = null; n.traverse((o) => { if (!m && o.isMesh && o.parent === n || (!m && o.isMesh && o === n)) m = o; }); if (!m) n.children.forEach((c) => { if (!m && c.isMesh) m = c; }); return m || n; }
  styleBody() {
    const furMats = new Map();
    const meshes = []; this.root.traverse((o) => { if (o.isMesh) meshes.push(o); });
    for (const o of meshes) {
      const n = o.material.name;
      if (n === 'Outline') { o.visible = false; continue; }
      if (n === 'Cloth') this.bow = o; // reben hijau (dan kolar reben)
      if (!furMats.has(o.material)) furMats.set(o.material, toon({ vertexColors: true, map: n === 'Fur' ? o.material.map : null, mapMode: n === 'Fur' ? 'detail' : null, gloss: n === 'Gloss' ? 1 : 0, rim: n === 'Gloss' ? 0 : undefined }));
      o.material = furMats.get(o.material);
      const nm = (o.name || '') + (o.parent ? o.parent.name : '');
      if (!/Tear|Mouth|Tongue|Eye|Brow/.test(nm)) outline(o);
    }
  }
  // saiz lukisan sentiasa ikut nisbah bingkai (Baba tidak terherot walau kotak CSS berlainan)
  bufSize() { const v = this.view || { w: VIEW.W, h: VIEW.H }; const pr = this.r.getPixelRatio(); const ch = this.canvas.clientHeight || v.h, cw = this.canvas.clientWidth || Math.round(ch * v.w / v.h);
    return [Math.max(1, Math.floor(cw * pr)), Math.max(1, Math.floor(ch * pr)), cw, ch]; }
  resize() { const [bw, bh] = this.bufSize(); const pr = this.r.getPixelRatio(); this.r.setSize(bw / pr, bh / pr, false); this.frame(); }
  setView(v) { this.view = v; this.resize(); }
  frame() { // bingkai sama seperti fail animasi webp; v = keratan bingkai (untuk set bertopi)
    const v0 = this.view || { w: VIEW.W, h: VIEW.H, ox: 0, oy: 0 }, e = deg;
    // jika kotak paparan lebih lebar/tinggi daripada bingkai, besarkan keratan (bukan regangkan Baba)
    const [bw, bh] = this.bufSize(), ca = bw / bh, va = v0.w / v0.h; const v = Object.assign({}, v0);
    if (ca > va * 1.002) { v.w = v0.h * ca; v.ox = v0.ox - (v.w - v0.w) / 2; } else if (ca < va / 1.002) { v.h = v0.w / ca; v.oy = v0.oy - (v.h - v0.h); }
    this.cam.fov = VIEW.fov; this.cam.aspect = VIEW.W / VIEW.H;
    this.cam.position.set(VIEW.cx, VIEW.ty + VIEW.d * Math.sin(e(VIEW.pitch)), VIEW.d * Math.cos(e(VIEW.pitch))); this.cam.lookAt(VIEW.cx, VIEW.ty, 0);
    this.cam.setViewOffset(VIEW.W, VIEW.H, v.ox, v.oy, v.w, v.h); this.cam.updateProjectionMatrix();
  }
  play(state, opts = {}) {
    const name = CLIPS[state] || state; const clip = THREE.AnimationClip.findByName(this.clips, name) || THREE.AnimationClip.findByName(this.clips, 'Idle');
    if (this.state === state && !opts.restart) return; this.state = state;
    const a = this.mixer.clipAction(clip); a.reset(); a.setLoop(THREE.LoopRepeat, Infinity); a.enabled = true;
    if (this.act && this.act !== a) { a.crossFadeFrom(this.act, 0.18, false); }
    a.play(); this.act = a;
  }
  wear(kind, id, color) {
    const opts = typeof color === 'object' && color ? color : {};
    if (kind === 'baju') this.bajuId = id && id !== 'tiada' ? id : null;
    if (this.items[kind]) { for (const [node, grp] of Object.entries(this.items[kind])) grp.removeFromParent(); delete this.items[kind]; if (this.styles) delete this.styles[kind]; }
    if (kind === 'jubah') { if (this.cape) { this.cape.remove(); this.cape = null; } if (id && id !== 'tiada') { this.cape = new Cape(this.nodes.Body, color || JUBAH_DEF); this.scene.add(this.cape.mesh); } return; }
    if (kind === 'baju' && this.bow) this.bow.visible = !NOBOW.includes(id);
    if (!id || id === 'tiada' || !this.lib[id]) { this.fitWings(); return; }
    const g = this.lib[id](opts); const style = g.style; delete g.style;
    for (const [node, grp] of Object.entries(g)) { if (grp.children.length) this.nodes[node].add(grp); }
    this.items[kind] = g; this.styles = this.styles || {}; this.styles[kind] = style;
    this.fitWings();
  }
  // sayap duduk di luar baju (tidak menembusi baju / hud)
  fitWings() {
    const s = this.items.sayap; if (!s) return;
    const b = this.items.baju ? this.bajuId : null;
    const z = !b ? -0.2 : b === 'hoodie' ? -0.262 : b === 'doktor' || b === 'angkasawan' ? -0.236 : -0.232, y = b === 'hoodie' ? 0.445 : 0.48;
    s.Body.children.forEach((w) => { if (w.userData.wing) w.position.set(w.userData.wing * (b ? 0.075 : 0.07), y, z); });
  }
  capeColor(c) { if (this.cape) this.cape.setColor(c); }
  // tukar warna/corak baju tanpa membina semula (jersi, hoodie)
  restyle(kind, opts) { const f = this.styles && this.styles[kind]; if (f && this.items[kind]) f(opts); }
  spin(dyaw) { this.yaw += dyaw; this.yawV = dyaw; }
  loop() {
    if (!this.canvas.isConnected && this.started) { this.dispose(); return; }
    this.started = true;
    const dt = Math.min(0.05, this.clock.getDelta());
    this.mixer.update(dt);
    if (!this.dragging) { this.yaw = Math.atan2(Math.sin(this.yaw), Math.cos(this.yaw)); this.yaw *= Math.pow(0.04, dt); }
    this.root.rotation.y = this.yaw;
    this.root.updateMatrixWorld(true);
    if (this.cape) this.cape.step(dt);
    if (this.canvas.clientWidth) { const [bw, bh] = this.bufSize(); if (this.canvas.width !== bw || this.canvas.height !== bh) this.resize(); }
    if (this.canvas.clientWidth) this.r.render(this.scene, this.cam);
    this.raf = requestAnimationFrame(this.loop);
  }
  dispose() { cancelAnimationFrame(this.raf); this.r.dispose(); }
}
