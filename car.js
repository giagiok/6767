/* =========================================================
   SKYLINE DEL CONFIGURATORE ANTILAG
   - posteriore dell'auto (models/skyline.glb, da Skyline.blend con blender/export_skyline.py)
   - appare come ologramma, poi si "materializza" dal basso verso l'alto
   - fiammate antilag volumetriche dallo scarico: nucleo blu/viola, palla di fuoco
     soffice, fumo e scintille; colore, lunghezza, frequenza e scoppiettio seguono il menu
   ========================================================= */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

const clamp01 = v => Math.min(1, Math.max(0, v));
const rand = (a, b) => a + Math.random() * (b - a);
const smoothstep01 = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

/* atlante 2x2 di "sbuffi" morbidi e irregolari, per fuoco e fumo */
function puffAtlas() {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const x = c.getContext('2d');
  for (let k = 0; k < 4; k++) {
    const ox = (k % 2) * 256, oy = Math.floor(k / 2) * 256;
    x.save(); x.beginPath(); x.rect(ox, oy, 256, 256); x.clip();
    // tante piccole "bolle" sovrapposte = aspetto a cavolfiore delle palle di fuoco
    for (let i = 0; i < 150; i++) {
      const a = Math.random() * Math.PI * 2, d = Math.pow(Math.random(), .8) * 78;
      const px = ox + 128 + Math.cos(a) * d, py = oy + 128 + Math.sin(a) * d, r = rand(7, 30) * (1.2 - d / 140);
      const g = rand(.45, 1), al = rand(.22, .5);
      const gr = x.createRadialGradient(px - r * .3, py - r * .3, 0, px, py, r);
      gr.addColorStop(0, `rgba(${255 * g | 0},${255 * g | 0},${255 * g | 0},${al})`);
      gr.addColorStop(.62, `rgba(${170 * g | 0},${170 * g | 0},${170 * g | 0},${al * .8})`);
      gr.addColorStop(.9, `rgba(${110 * g | 0},${110 * g | 0},${110 * g | 0},${al * .25})`);
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = gr; x.beginPath(); x.arc(px, py, r, 0, Math.PI * 2); x.fill();
    }
    // piccoli vuoti per la struttura interna
    x.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 40; i++) {
      const a = Math.random() * Math.PI * 2, d = rand(20, 90), r = rand(4, 14);
      const px = ox + 128 + Math.cos(a) * d, py = oy + 128 + Math.sin(a) * d;
      const gr = x.createRadialGradient(px, py, 0, px, py, r);
      gr.addColorStop(0, 'rgba(0,0,0,.45)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = gr; x.beginPath(); x.arc(px, py, r, 0, Math.PI * 2); x.fill();
    }
    // bordo morbido complessivo
    x.globalCompositeOperation = 'destination-in';
    const m = x.createRadialGradient(ox + 128, oy + 128, 30, ox + 128, oy + 128, 126);
    m.addColorStop(0, 'rgba(0,0,0,1)'); m.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = m; x.fillRect(ox, oy, 256, 256);
    x.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

const PUFF_VS = `
attribute float aSize; attribute float aAlpha; attribute float aRot; attribute float aVar; attribute vec3 aColor;
uniform float uScale; uniform float uPx;
varying float vAlpha; varying float vRot; varying float vVar; varying vec3 vColor;
void main() {
  vAlpha = aAlpha; vRot = aRot; vVar = aVar; vColor = aColor;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aSize * uScale * uPx / max(.1, -mv.z);
  gl_Position = projectionMatrix * mv;
}`;
const PUFF_FS = `
uniform sampler2D uTex;
varying float vAlpha; varying float vRot; varying float vVar; varying vec3 vColor;
void main() {
  vec2 p = gl_PointCoord - .5;
  float c = cos(vRot), s = sin(vRot);
  p = mat2(c, -s, s, c) * p + .5;
  if (p.x < 0. || p.x > 1. || p.y < 0. || p.y > 1.) discard;
  vec2 off = vec2(mod(vVar, 2.), floor(vVar / 2.)) * .5;
  vec4 t = texture2D(uTex, p * .5 + off);
  float a = t.a * vAlpha;
  if (a < .004) discard;
  gl_FragColor = vec4(vColor * (.55 + t.r * .9), a);
}`;

// sbuffi di fuoco: pieni e contrastati (struttura a cavolfiore), bordi piu' scuri come nel video
const FIRE_FS = `
uniform sampler2D uTex;
varying float vAlpha; varying float vRot; varying float vVar; varying vec3 vColor;
void main() {
  vec2 p = gl_PointCoord - .5;
  float c = cos(vRot), s = sin(vRot);
  p = mat2(c, -s, s, c) * p + .5;
  if (p.x < 0. || p.x > 1. || p.y < 0. || p.y > 1.) discard;
  vec2 off = vec2(mod(vVar, 2.), floor(vVar / 2.)) * .5;
  vec4 t = texture2D(uTex, p * .5 + off);
  float a = clamp(t.a * 1.6, 0., 1.) * vAlpha;
  if (a < .01) discard;
  float rim = smoothstep(.04, .5, t.a);
  vec3 col = vColor * (.32 + t.r * 1.05) * mix(.42, 1., rim);
  gl_FragColor = vec4(col, a);
}`;

function puffSystem(N, tex, additive, fireLook) {
  const geo = new THREE.BufferGeometry();
  const A = (n, k) => { const a = new THREE.BufferAttribute(new Float32Array(N * k), k); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(n, a); return a.array; };
  const pos = A('position', 3), col = A('aColor', 3), size = A('aSize', 1), alpha = A('aAlpha', 1), rot = A('aRot', 1), vr = A('aVar', 1);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTex: { value: tex }, uScale: { value: 1 }, uPx: { value: 800 } },
    vertexShader: PUFF_VS, fragmentShader: fireLook ? FIRE_FS : PUFF_FS, transparent: true, depthWrite: false, toneMapped: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  pts.renderOrder = additive ? 12 : 11;
  const P = Array.from({ length: N }, () => ({ life: 0, max: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s0: 1, rot: 0, vrot: 0, kind: 0 }));
  for (let i = 0; i < N; i++) { vr[i] = i % 4; size[i] = 0; alpha[i] = 0; }
  let head = 0;
  return {
    pts, mat, P,
    spawn() { const i = head; head = (head + 1) % N; return P[i]; },
    flush(fn) {
      for (let i = 0; i < N; i++) {
        const p = P[i];
        if (p.life <= 0) { alpha[i] = 0; size[i] = 0; continue; }
        fn(p, i, pos, col, size, alpha, rot);
      }
      for (const k of ['position', 'aColor', 'aSize', 'aAlpha', 'aRot']) geo.attributes[k].needsUpdate = true;
    },
  };
}

/* ---------- getto di fiamma: shader con rumore animato (lingue di fuoco, gradiente di temperatura) ---------- */
const JET_VS = `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const JET_FS = `
uniform float uTime; uniform float uLen; uniform float uSeed; uniform float uOrig;
uniform vec3 uCore; uniform vec3 uMid; uniform vec3 uEnd;
varying vec2 vUv;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) { float v = 0., a = .5; for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.03 + 7.1; a *= .5; } return v; }
void main() {
  float x = vUv.x, y = vUv.y - .5;
  if (uLen < .01) discard;
  float n = fbm(vec2(x * 3.2 - uTime * 7.5, y * 3.5 + uSeed));
  float n2 = fbm(vec2(x * 7. - uTime * 13., y * 9. - uSeed * 1.7));
  // profilo: stretto all'uscita, si gonfia, poi si sfrangia in lingue
  float w = .16 + .34 * pow(x, .45) * (1. - smoothstep(.62, 1., x));
  float d = abs(y + (n - .5) * .32 * x) / (w * (.65 + .7 * n2));
  float body = smoothstep(1., .15, d);
  float tip = 1. - smoothstep(uLen * .45, uLen, x + (n - .5) * .35);
  float a = body * tip * smoothstep(0., .04, x);
  if (a < .008) discard;
  float heat = clamp(a * (1.25 - x * 1.05) * (1.15 - d * .7) + n2 * .15, 0., 1.);
  vec3 col = mix(uEnd, uMid, smoothstep(.12, .5, heat));
  // nucleo vicino allo scarico (blu/viola per "Originale", colore pieno per gli altri)
  col = mix(col, uCore, smoothstep(.55, .9, heat) * (1. - smoothstep(.0, .32, x)));
  if (uOrig > .5) col = mix(col, vec3(1., .78, .76), smoothstep(.7, .98, heat) * smoothstep(.25, .5, x));
  gl_FragColor = vec4(col * (.75 + heat * 1.05), a * .7);
}`;

const HOLO_VS = `
varying vec3 vN; varying vec3 vV; varying float vWY;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWY = wp.y;
  vN = normalize(mat3(modelMatrix) * normal);
  vV = normalize(cameraPosition - wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
const HOLO_FS = `
uniform float uCut; uniform float uHolo; uniform float uTime; uniform float uOp; uniform vec3 uCol;
varying vec3 vN; varying vec3 vV; varying float vWY;
void main() {
  if (vWY < uCut || vWY > uHolo) discard;
  float fr = pow(1. - abs(dot(normalize(vN), normalize(vV))), 2.2);
  float scan = .6 + .4 * step(.5, fract(vWY * 14. - uTime * 1.2));
  float fine = .85 + .15 * sin(vWY * 260. + uTime * 4.);
  float flick = .88 + .12 * sin(uTime * 53. + vWY * 7.) * sin(uTime * 17.);
  float edge = smoothstep(.35, 0., uHolo - vWY) * 1.6;
  vec3 col = uCol * ((.12 + fr * 1.8) * scan * fine * flick + edge);
  gl_FragColor = vec4(col, clamp((.08 + fr * .75 + edge) * uOp, 0., 1.));
}`;

/* colori fiamma: nucleo, corpo, coda (Originale = come nel video: nucleo blu/viola, corpo arancio/rosa) */
function flameColors(hex) {
  // "Originale": invariato (nucleo blu/viola, corpo arancio, coda rosa)
  // come nel video: viola all'ugello, centro rosa caldo quasi bianco, corpo salmone/corallo, bordi rosso scuro
  if (!hex) return { orig: true, core: new THREE.Color('#7f5cff'), hot: new THREE.Color('#ffc0bc'), mid: new THREE.Color('#ff7068'), end: new THREE.Color('#c42c48') };
  // altri colori: tinte piene e marcate, senza velo bianco
  const m = new THREE.Color(hex);
  const hsl = {}; m.getHSL(hsl);
  const grey = hsl.s < .1;                                   // "Bianco"
  const out = {
    orig: false,
    core: new THREE.Color().setHSL(hsl.h, grey ? 0 : 1, grey ? .85 : Math.min(.62, hsl.l + .08)),
    mid: new THREE.Color().setHSL(hsl.h, grey ? 0 : 1, grey ? .7 : Math.max(.42, hsl.l * .95)),
    end: new THREE.Color().setHSL((hsl.h + .985) % 1, grey ? 0 : 1, grey ? .35 : Math.max(.2, hsl.l * .5)),
  };
  out.hot = out.core.clone();
  return out;
}

/* targa posteriore: sfondo nero, cornice cromata sottile e logo dell'Agenzia */
function makePlate() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512;
  const x = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const draw = img => {
    x.fillStyle = '#050608'; x.fillRect(0, 0, 1024, 512);
    const g = x.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, '#f2f5fa'); g.addColorStop(.5, '#7d8796'); g.addColorStop(1, '#dfe6f2');
    x.lineWidth = 14; x.strokeStyle = g; x.beginPath(); x.roundRect(14, 14, 996, 484, 34); x.stroke();
    x.fillStyle = '#9aa3b2';
    for (const [bx, by] of [[110, 70], [914, 70]]) { x.beginPath(); x.arc(bx, by, 16, 0, 6.29); x.fill(); }
    if (img) {
      const s = Math.min(760 / img.width, 400 / img.height) * 1.25;
      x.drawImage(img, 512 - img.width * s / 2, 266 - img.height * s / 2, img.width * s, img.height * s);
    }
    tex.needsUpdate = true;
  };
  draw(null);
  const im = new Image(); im.onload = () => draw(im); im.src = 'agenzia-nobg.png';
  const m = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: .18, roughness: .32, metalness: .25, name: 'Targa' });
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(.4, .2), m);
  plate.name = 'Targa';
  // coordinate glTF dell'auto: x = lunghezza (posteriore a +3.26 m), y = altezza, z = lato
  plate.position.set(3.25, .74, 0);
  plate.rotation.y = Math.PI / 2;
  return plate;
}

export function makeCar({ scene, camera, renderer, loader: sharedLoader, floorY, small }) {
  const root = new THREE.Group();
  root.visible = false;
  scene.add(root);
  const holder = new THREE.Group(); root.add(holder);
  holder.position.x = -2.9;          // il posteriore (x ≈ 3.2 m nel modello) diventa il punto di riferimento
  const U = { uCut: { value: -99 }, uEdge: { value: new THREE.Color('#5fa0ff') } };
  const holoU = { uCut: U.uCut, uHolo: { value: -99 }, uTime: { value: 0 }, uOp: { value: 0 }, uCol: { value: new THREE.Color('#3d86ff') } };
  const holoMat = new THREE.ShaderMaterial({ uniforms: holoU, vertexShader: HOLO_VS, fragmentShader: HOLO_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false });
  let ready = false, minY = 0, maxY = 1, ex = null, exDir = null;
  const holos = [];
  let holoOn = true;
  const tipL = new THREE.Vector3(3.2, .5, .57), dirL = new THREE.Vector3(1, -.04, 0);

  // fiamme, fumo, luce
  const tex = puffAtlas();
  const fire = puffSystem(small ? 220 : 420, tex, false, true);    // la fiammata: nuvola di sbuffi di fuoco pieni
  fire.pts.renderOrder = 13;
  // getto di fiamma: 3 piani incrociati lungo l'asse dello scarico
  const jetU = { uTime: { value: 0 }, uLen: { value: 0 }, uSeed: { value: 0 }, uOrig: { value: 1 },
    uCore: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uEnd: { value: new THREE.Color() } };
  const jetM = new THREE.ShaderMaterial({ uniforms: jetU, vertexShader: JET_VS, fragmentShader: JET_FS, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false });
  const jetG = new THREE.PlaneGeometry(1, 1, 1, 1); jetG.translate(.5, 0, 0);
  const jet = new THREE.Group();
  for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(jetG, jetM); m.rotation.x = i * Math.PI / 3; m.renderOrder = 14; m.frustumCulled = false; jet.add(m); }
  holder.add(jet);
  let jetAmt = 0, jetTarget = 0;
  const smoke = puffSystem(small ? 120 : 220, tex, false);
  const sparks = puffSystem(80, tex, true);
  holder.add(smoke.pts, fire.pts, sparks.pts);
  const glow = new THREE.PointLight(0xff7a2a, 0, 7, 1.6);
  holder.add(glow);
  // luci dedicate all'auto: un occhio di bue dall'alto e un controluce blu
  const key = new THREE.SpotLight(0xe6eeff, 0, 60, .55, .8, 1.4);
  const back = new THREE.PointLight(0x2f6bff, 0, 40, 1.6);
  scene.add(key, key.target, back);

  // caricamento dell'auto: parte DOPO l'intro (load), cosi' l'intro resta fluida
  const loader = sharedLoader || new GLTFLoader().setDRACOLoader(new DRACOLoader().setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.187.0/examples/jsm/libs/draco/gltf/'));
  let loading = false, shadowM = null;
  const startLoad = () => { if (loading) return; loading = true; loader.loadAsync('models/skyline.glb').then(g => {
    const car = g.scene;
    holder.add(car);
    car.add(makePlate());
    const mats = new Set(), meshes = [];
    car.traverse(o => { if (o.isMesh) meshes.push(o); });
    for (const o of meshes) {          // prima raccolgo, poi aggiungo le copie-ologramma
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      ms.forEach(m => mats.add(m));
      const h = new THREE.Mesh(o.geometry, holoMat);
      h.renderOrder = 10; h.frustumCulled = false;
      o.add(h); holos.push(h);
    }
    // i materiali procedurali di Blender non passano nel GLB: li ricostruisco per nome
    const paint = { color: '#1b3a9c', metalness: .55, roughness: .32, clearcoat: 1, clearcoatRoughness: .06 };
    const LOOK = {
      'sv': paint, 'body.001': paint,
      '1 gloss black': { color: '#050506', metalness: .3, roughness: .15, clearcoat: 1 },
      '1 matte': { color: '#101012', metalness: .2, roughness: .7 },
      '1 mirror': { color: '#d9dde4', metalness: 1, roughness: .05 },
      'black1.001': { color: '#1c1d20', metalness: .4, roughness: .4 }, 'Color_C03.001': { color: '#1c1d20', metalness: .4, roughness: .4 },
      'Crabon Fiber': { color: '#0d0e11', metalness: .45, roughness: .32, clearcoat: 1, clearcoatRoughness: .1 },
      'Disc Spiral': { color: '#8a8d94', metalness: 1, roughness: .35 }, 'Disc normal': { color: '#9a9da4', metalness: 1, roughness: .25 },
      'Material.010': { color: '#c9ced8', metalness: 1, roughness: .15 },
      'Material.001': { color: '#b30805', metalness: .1, roughness: .08, emissive: '#ff1a0a', emissiveIntensity: .7 },
      'Material.002': { color: '#c40b06', metalness: .1, roughness: .08, emissive: '#ff200c', emissiveIntensity: .9 },
      'Tranparent.004': { color: '#4a0503', metalness: .2, roughness: .1, emissive: '#ff1a0a', emissiveIntensity: .35 },
      'Tranparent.005': { color: '#7a1010', metalness: .1, roughness: .3, emissive: '#ff2a14', emissiveIntensity: .2 },
      'Tranparent': { color: '#b00805', metalness: .1, roughness: .1, emissive: '#ff1a0a', emissiveIntensity: .5 },
      'Windshield': { color: '#07090d', metalness: .3, roughness: .04, transparent: true, opacity: .62 },
      'Fabric': { color: '#1d1d20', metalness: 0, roughness: .9 }, 'Leather': { color: '#2b241b', metalness: 0, roughness: .7 },
      'Undersides': { color: '#121214', metalness: 0, roughness: .9 }, 'Plastic': { color: '#0b0b0c', metalness: 0, roughness: .6 },
      'material': { color: '#151516', metalness: .6, roughness: .5 },
      'SIDE INDICATORS': { color: '#d06a10', metalness: .2, roughness: .15, emissive: '#ff7a10', emissiveIntensity: .25 },
      'Material.027': { color: '#08080a', metalness: .2, roughness: .4 },
    };
    const made = {};
    const look = m => {
      const L = LOOK[m.name];
      if (!L) return m;
      if (!made[m.name]) {
        const p = new THREE.MeshPhysicalMaterial({ name: m.name, normalMap: m.normalMap || null, side: m.side });
        for (const [k, v] of Object.entries(L)) {
          if (k === 'color' || k === 'emissive') p[k].set(v); else p[k] = v;
        }
        made[m.name] = p;
      }
      return made[m.name];
    };
    mats.clear();
    for (const o of meshes) {
      o.material = Array.isArray(o.material) ? o.material.map(look) : look(o.material);
      (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => mats.add(m));
    }
    // dissolvenza: sotto la linea di taglio l'auto e' reale, sopra e' ancora ologramma
    mats.forEach(m => {
      m.envMapIntensity = Math.max(m.envMapIntensity || 1, 1);
      m.onBeforeCompile = sh => {
        sh.uniforms.uCut = U.uCut; sh.uniforms.uEdge = U.uEdge;
        sh.vertexShader = 'varying float vWY;\n' + sh.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n  vWY = (modelMatrix * vec4(transformed, 1.0)).y;');
        sh.fragmentShader = 'uniform float uCut; uniform vec3 uEdge; varying float vWY;\n' + sh.fragmentShader
          .replace('void main() {', 'void main() {\n  if (vWY > uCut) discard;')
          .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n  gl_FragColor.rgb += uEdge * smoothstep(.22, 0., uCut - vWY) * 2.5;');
      };
      m.needsUpdate = true;
    });
    ex = car.getObjectByName('Exhaust'); exDir = car.getObjectByName('ExhaustDir');
    if (ex) tipL.copy(ex.position);
    if (ex && exDir) dirL.copy(exDir.position).sub(ex.position).normalize();
    glow.position.copy(tipL).addScaledVector(dirL, .5);
    // ombra di contatto morbida sotto l'auto
    const sc = document.createElement('canvas'); sc.width = 256; sc.height = 128;
    const sx = sc.getContext('2d'), sg = sx.createRadialGradient(128, 64, 6, 128, 64, 126);
    sg.addColorStop(0, 'rgba(0,0,0,.95)'); sg.addColorStop(.55, 'rgba(0,0,0,.6)'); sg.addColorStop(1, 'rgba(0,0,0,0)');
    sx.setTransform(1, 0, 0, .5, 0, 32); sx.fillStyle = sg; sx.fillRect(0, -64, 256, 256);
    shadowM = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false, opacity: 0, color: 0x000000 });
    shadowM.map.colorSpace = THREE.SRGBColorSpace;
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 2.7), shadowM);
    sh.rotation.x = -Math.PI / 2; sh.position.y = .012; sh.renderOrder = 2; car.add(sh);
    // shader compilati subito (auto reale + ologramma + fiamme): al clic non c'e' nessuno scatto
    placement(); root.visible = true; holos.forEach(h => { h.visible = true; });
    const done = () => { root.visible = false; holos.forEach(h => { h.visible = false; }); holoOn = false; ready = true; };
    const comp = renderer.compileAsync ? renderer.compileAsync(root, camera, scene) : Promise.resolve(renderer.compile(root, camera, scene));
    Promise.race([comp, new Promise(r => setTimeout(r, 4000))]).then(done, done);
  }).catch(e => console.warn('Skyline non disponibile', e)); };

  /* stato */
  let on = false, a = 0, burstT = 1.2, burstLeft = 0, crackT = 0, smokeT = 0, act = 0, pulseT = 0;
  const C = { cols: flameColors(null), f: 2.4, p: 25, als: 65, dur: 1.2, ints: 'moderate' };
  const tmp = new THREE.Color(), white = new THREE.Color('#ffffff');

  function placement() {
    const wide = camera.aspect > 1.05;
    // auto intera, di traverso sulla destra (posteriore verso la camera)
    if (wide) { root.position.set(1.8, floorY, -16); root.rotation.set(0, -2.5, 0); root.scale.setScalar(2.5); }
    else { root.position.set(.8, floorY, -18); root.rotation.set(0, -2.55, 0); root.scale.setScalar(2.2); }
  }

  // misure della fiammata (in metri) dall'impostazione "Fiamma" 0,5..3,5: da sbuffo corto a nuvola enorme
  const flameSize = () => { const fs = Math.pow(C.f / 3.5, 1.3); return { fs, reach: .3 + fs * 1.5 }; };
  const DRAG = 3.2;                                     // rallentamento: gli sbuffi si fermano e si ammassano
  function emitFire(n, power) {
    const { fs, reach } = flameSize();
    for (let k = 0; k < n; k++) {
      const p = fire.spawn();
      p.life = p.max = rand(.42, .8) * (.85 + fs * .35);
      p.x = tipL.x + rand(-.03, .03); p.y = tipL.y + rand(-.03, .03); p.z = tipL.z + rand(-.03, .03);
      // distanza finale = v0 / DRAG: la nuvola arriva a circa "reach", larga meta' della lunghezza
      const d = reach * power * Math.pow(rand(.18, 1), .7);
      const v0 = d * DRAG, spread = rand(.22, .42);
      const ang = rand(0, 6.28);
      p.vx = dirL.x * v0; p.vy = dirL.y * v0 + Math.sin(ang) * v0 * spread * .75; p.vz = dirL.z * v0 + Math.cos(ang) * v0 * spread;
      p.s0 = (.1 + reach * .36) * rand(.65, 1.25);      // diametro finale dello sbuffo
      p.hot = Math.random() < .25 ? 1 : 0;                // alcuni sbuffi restano piu' caldi (centro chiaro)
      p.rot = rand(0, 6.28); p.vrot = rand(-1.6, 1.6);
    }
  }
  function emitSmoke(n, big) {
    for (let k = 0; k < n; k++) {
      const p = smoke.spawn();
      p.life = p.max = rand(2.2, 3.8);
      p.x = tipL.x + dirL.x * rand(.1, .6); p.y = tipL.y + rand(-.05, .05); p.z = tipL.z + dirL.z * rand(.1, .6) + rand(-.1, .1);
      p.vx = dirL.x * rand(.3, .9) * (big ? 1.6 : 1) + rand(-.15, .15); p.vy = rand(.05, .3); p.vz = dirL.z * rand(.3, .9) + rand(-.2, .2);
      p.s0 = rand(.5, .9) * (big ? 1.4 : 1);
      p.rot = rand(0, 6.28); p.vrot = rand(-.5, .5);
    }
  }
  function emitSparks(n) {
    for (let k = 0; k < n; k++) {
      const p = sparks.spawn();
      p.life = p.max = rand(.18, .42);
      p.x = tipL.x; p.y = tipL.y; p.z = tipL.z;
      const sp = rand(3, 6);
      p.vx = dirL.x * sp + rand(-1.2, 1.2); p.vy = rand(-.3, 1.6); p.vz = dirL.z * sp + rand(-1.2, 1.2);
      p.s0 = rand(.04, .08); p.rot = 0; p.vrot = 0;
    }
  }

  function update(dt, time) {
    const target = on ? 1 : 0;
    a += (target - a) > 0 ? dt / 2.4 : -dt / .9;
    a = clamp01(a);
    root.visible = a > 0 && ready;
    holoU.uTime.value = time;
    if (!root.visible) { act = 0; key.intensity = back.intensity = 0; return 0; }
    placement();
    root.updateMatrixWorld(true);
    const lk = clamp01((a - .4) / .5);
    key.position.set(root.position.x - 3, root.position.y + 14, root.position.z + 9);
    key.target.position.set(root.position.x + 1, root.position.y + 2, root.position.z);
    key.intensity = 85 * lk;
    back.position.set(root.position.x - 10, root.position.y + 3, root.position.z - 14);
    back.intensity = 30 * lk;
    // altezze reali dell'auto (mondo) per le linee di scansione
    minY = floorY - .1; maxY = floorY + 1.95 * root.scale.y;
    const hp = clamp01(a / .32), cp = clamp01((a - .38) / .62);
    const span = maxY - minY + .4;
    holoU.uHolo.value = minY + span * ease(hp);
    U.uCut.value = minY - .3 + (span + .3) * ease(cp);
    holoU.uOp.value = clamp01(a * 3) * (on ? 1 : clamp01(a * 2));
    // a trasformazione finita l'ologramma non serve: niente doppio disegno
    const needHolo = U.uCut.value < maxY + .3 && holoU.uHolo.value > minY;
    if (needHolo !== holoOn) { holoOn = needHolo; holos.forEach(h => { h.visible = needHolo; }); }
    if (shadowM) shadowM.opacity = .8 * cp;

    // fiammate: solo quando l'auto è reale
    const real = cp > .85 && on;
    if (real) {
      const every = C.ints === 'aggressive' ? [.7, 1.4] : C.ints === 'soft' ? [2, 3.2] : [1.2, 2.2];
      burstT -= dt;
      if (burstT <= 0 && burstLeft <= 0) { burstLeft = C.dur * .5 + .15; burstT = rand(...every) + burstLeft; pulseT = 0; emitSmoke(2, true); }
      if (burstLeft > 0) {
        burstLeft -= dt;
        jetTarget = 1;
        // a impulsi: ogni 60-140 ms parte un grappolo di sbuffi = le palle di fuoco staccate del video
        pulseT -= dt;
        if (pulseT <= 0) {
          pulseT = rand(.06, .14);
          const { fs } = flameSize();
          const k = C.ints === 'aggressive' ? 1.25 : C.ints === 'soft' ? .8 : 1;
          emitFire(Math.round((5 + fs * 11) * k * rand(.7, 1.3)), rand(.8, 1.05));
          jetAmt = Math.max(jetAmt, rand(.75, 1));
        }
        if (Math.random() < dt * 6) emitSparks(1);
      } else {
        jetTarget = 0;
        // scoppiettio tra una fiammata e l'altra: brevi lingue di fuoco
        crackT -= dt;
        if (crackT <= 0) {
          crackT = rand(.08, .35) / Math.max(.05, C.p / 100);
          if (C.p > 0 && Math.random() < .35 + C.p / 160) { jetAmt = Math.max(jetAmt, rand(.35, .6)); emitFire(Math.round(3 + C.p / 14), rand(.3, .5)); emitSparks(Math.round(C.p / 30)); }
        }
      }
      smokeT -= dt;
      if (smokeT <= 0) { smokeT = rand(.9, 1.6); emitSmoke(1, false); }
    } else jetTarget = 0;
    // getto: sale di colpo, tremola, si spegne veloce
    jetAmt += (jetTarget * .8 - jetAmt) * Math.min(1, dt * (jetTarget > jetAmt ? 20 : 11));
    const flick = .85 + .15 * Math.sin(time * 37) * Math.sin(time * 23 + 1.3);
    jetU.uLen.value = jetAmt * flick;
    jetU.uTime.value = time;
    jet.visible = jetAmt > .01;
    if (jet.visible) {
      const { reach } = flameSize();
      const L = .16 + reach * .3, W = .2 + reach * .26;    // bulbo all'ugello: corto e largo, il resto lo fa la nuvola
      jet.position.copy(tipL);
      jet.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), dirL);
      jet.scale.set(L, W, W);
      jetU.uCore.value.copy(C.cols.core); jetU.uMid.value.copy(C.cols.core).lerp(C.cols.hot, .35); jetU.uEnd.value.copy(C.cols.mid);
      jetU.uOrig.value = C.cols.orig ? 1 : 0;
      if (Math.random() < dt * 3) jetU.uSeed.value = rand(0, 50);
    }

    // aggiornamento particelle (coordinate locali dell'auto, 1 = 1 metro)
    let lit = 0;
    const cols = C.cols;
    fire.flush((p, i, pos, col, size, alpha, rot) => {
      p.life -= dt;
      const t = 1 - Math.max(0, p.life) / p.max;
      const drag = Math.exp(-DRAG * dt);
      p.vx *= drag; p.vz *= drag; p.vy = p.vy * drag + dt * .55;          // il fuoco sale appena mentre si spegne
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.vrot * dt;
      // temperatura: viola all'uscita -> rosa caldo -> salmone -> rosso scuro
      const tc = p.hot ? t * .7 : t;
      if (tc < .08) tmp.copy(cols.core);
      else if (tc < .24) tmp.copy(cols.core).lerp(cols.hot, (tc - .08) / .16);
      else if (tc < .46) tmp.copy(cols.hot).lerp(cols.mid, (tc - .24) / .22);
      else tmp.copy(cols.mid).lerp(cols.end, Math.min(1, (tc - .46) / .54));
      const k = 1.05 + (p.hot ? .3 : 0) + (tc < .2 ? .25 : 0);
      col[i * 3] = tmp.r * k; col[i * 3 + 1] = tmp.g * k; col[i * 3 + 2] = tmp.b * k;
      pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z;
      // si gonfia in fretta (aspetto a cavolfiore) e continua ad allargarsi lentamente
      size[i] = p.s0 * (.22 + .78 * (1 - Math.pow(1 - t, 3)) + t * .15);
      alpha[i] = Math.min(1, t * 9) * (1 - smoothstep01(.5, 1, t)) * .78;
      rot[i] = p.rot;
      lit += alpha[i] * .4;
    });
    smoke.flush((p, i, pos, col, size, alpha, rot) => {
      p.life -= dt;
      const t = 1 - Math.max(0, p.life) / p.max;
      p.vx *= Math.pow(.4, dt); p.vz *= Math.pow(.4, dt); p.vy += dt * .12;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.vrot * dt;
      const g = .32 - t * .1;
      col[i * 3] = g; col[i * 3 + 1] = g * 1.02; col[i * 3 + 2] = g * 1.08;
      pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z;
      size[i] = p.s0 * (1 + t * 2.6);
      alpha[i] = Math.min(1, t * 6) * Math.pow(1 - t, 1.6) * .08;
      rot[i] = p.rot;
    });
    sparks.flush((p, i, pos, col, size, alpha, rot) => {
      p.life -= dt;
      const t = 1 - Math.max(0, p.life) / p.max;
      p.vy -= dt * 6;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      tmp.copy(cols.orig ? white : cols.core).lerp(cols.mid, t);
      col[i * 3] = tmp.r * 3; col[i * 3 + 1] = tmp.g * 3; col[i * 3 + 2] = tmp.b * 3;
      pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z;
      size[i] = p.s0; alpha[i] = 1 - t; rot[i] = 0;
    });
    // pixel per metro, per dare alle particelle una misura reale
    const px = renderer.getDrawingBufferSize(new THREE.Vector2()).y / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
    for (const s of [fire, smoke, sparks]) { s.mat.uniforms.uPx.value = px; s.mat.uniforms.uScale.value = root.scale.x; }
    // la fiammata illumina paraurti e pavimento
    act += (Math.min(1, lit / 14 + jetAmt * .5) - act) * Math.min(1, dt * 14);
    { const { reach } = flameSize(); glow.position.set(tipL.x + reach * .45, tipL.y - .1, tipL.z); glow.distance = 4 + reach * 3; }
    glow.color.copy(cols.mid).lerp(cols.hot, .25);
    glow.intensity = act * 45;
    return a;
  }

  return {
    root, update,
    load: startLoad,
    show(v) { on = v; if (v) { burstT = 2.6; startLoad(); } },
    get mix() { return a; },
    setCfg(o) {
      const prevF = C.f, prevC = C.colHex;
      Object.assign(C, o);
      C.cols = flameColors(o.colHex);
      if (on && a > .9 && (prevF !== C.f || prevC !== o.colHex)) { burstT = 0; burstLeft = 0; }
    },
    burst() { burstT = 0; burstLeft = 0; },
  };
}
