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

function puffSystem(N, tex, additive) {
  const geo = new THREE.BufferGeometry();
  const A = (n, k) => { const a = new THREE.BufferAttribute(new Float32Array(N * k), k); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(n, a); return a.array; };
  const pos = A('position', 3), col = A('aColor', 3), size = A('aSize', 1), alpha = A('aAlpha', 1), rot = A('aRot', 1), vr = A('aVar', 1);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTex: { value: tex }, uScale: { value: 1 }, uPx: { value: 800 } },
    vertexShader: PUFF_VS, fragmentShader: PUFF_FS, transparent: true, depthWrite: false, toneMapped: false,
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
  float w = .09 + .4 * pow(x, .5) * (1. - smoothstep(.5, 1., x));
  float d = abs(y + (n - .5) * .32 * x) / (w * (.65 + .7 * n2));
  float body = smoothstep(1., .15, d);
  float tip = 1. - smoothstep(uLen * .45, uLen, x + (n - .5) * .35);
  float a = body * tip * smoothstep(0., .04, x);
  if (a < .008) discard;
  float heat = clamp(a * (1.25 - x * 1.05) * (1.15 - d * .7) + n2 * .15, 0., 1.);
  vec3 col = mix(uEnd, uMid, smoothstep(.12, .5, heat));
  // nucleo vicino allo scarico (blu/viola per "Originale", colore pieno per gli altri)
  col = mix(col, uCore, smoothstep(.55, .9, heat) * (1. - smoothstep(.0, .32, x)));
  if (uOrig > .5) col = mix(col, vec3(1., .86, .55), smoothstep(.62, .95, heat) * smoothstep(.12, .35, x));
  // luminosita' contenuta: niente effetto flash, il bloom resta solo sul nucleo
  gl_FragColor = vec4(col * (.72 + heat * .8), a * .82);
}`;

/* parcheggio: ologramma che si espande a cerchio dall'auto, il fisico lo segue */
const PARK_VS = `
varying vec3 vWP; varying vec3 vN; varying vec3 vV;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWP = wp.xyz; vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
const PARK_FS = `
uniform float uRad; uniform float uHoloR; uniform float uTime; uniform vec3 uCol; uniform vec3 uCenter;
varying vec3 vWP; varying vec3 vN; varying vec3 vV;
void main() {
  float d = length(vWP.xz - uCenter.xz);
  if (d > uHoloR || d < uRad - 1.5) discard;
  float fr = pow(1. - abs(dot(normalize(vN), normalize(vV))), 2.);
  float scan = .55 + .45 * step(.5, fract(vWP.y * 3. - uTime * 1.6));
  float front = smoothstep(4., 0., uHoloR - d);
  vec3 col = uCol * ((.035 + fr * .7) * scan + front * 1.1);
  gl_FragColor = vec4(col, clamp(.05 + fr * .5 + front * .7, 0., 1.) * .8);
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
  if (!hex) return { orig: true, core: new THREE.Color('#6d5bff'), mid: new THREE.Color('#ff7a2a'), end: new THREE.Color('#ff2f6e') };
  // altri colori: tinte piene e marcate, senza velo bianco
  const m = new THREE.Color(hex);
  const hsl = {}; m.getHSL(hsl);
  const grey = hsl.s < .1;                                   // "Bianco"
  return {
    orig: false,
    core: new THREE.Color().setHSL(hsl.h, grey ? 0 : 1, grey ? .85 : Math.min(.62, hsl.l + .08)),
    mid: new THREE.Color().setHSL(hsl.h, grey ? 0 : 1, grey ? .7 : Math.max(.42, hsl.l * .95)),
    end: new THREE.Color().setHSL((hsl.h + .985) % 1, grey ? 0 : 1, grey ? .35 : Math.max(.2, hsl.l * .5)),
  };
}

/* ---------- texture dell'officina, generate al caricamento (colore + ruvidita' + rilievo, tutte ripetibili) ---------- */
/* solo calcolo, niente THREE ne' pagina: gira in un Worker (sul sito bloccava tutto per quasi mezzo secondo) */
function shopTextures() {
  const hash = (i, j, sd) => {
    let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(sd + 1, 1442695041);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  // rumore a valori, periodico (Px, Py) cosi' la texture si ripete senza giunture
  const vn = (x, y, Px, Py, sd) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const wx = a => ((a % Px) + Px) % Px, wy = a => ((a % Py) + Py) % Py;
    const a = hash(wx(xi), wy(yi), sd), b = hash(wx(xi + 1), wy(yi), sd), c = hash(wx(xi), wy(yi + 1), sd), d = hash(wx(xi + 1), wy(yi + 1), sd);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  const fbm = (x, y, P, oct, sd, Py = P) => {
    let t = 0, amp = .5, n = 0;
    for (let o = 0; o < oct; o++) { const k = 1 << o; t += amp * vn(x * P * k, y * Py * k, P * k, Py * k, sd + o * 7); n += amp; amp *= .5; }
    return t / n;
  };
  const build = (N, fn, nStr) => {
    const col = new Uint8ClampedArray(N * N * 4), rou = new Uint8ClampedArray(N * N * 4), H = new Float32Array(N * N);
    const o = { c: [1, 1, 1], r: .5, h: .5 };
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      fn(x / N, y / N, o);
      const i = y * N + x;
      col[i * 4] = o.c[0] * 255; col[i * 4 + 1] = o.c[1] * 255; col[i * 4 + 2] = o.c[2] * 255; col[i * 4 + 3] = 255;
      rou[i * 4] = rou[i * 4 + 1] = rou[i * 4 + 2] = o.r * 255; rou[i * 4 + 3] = 255;
      H[i] = o.h;
    }
    const nor = new Uint8ClampedArray(N * N * 4);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x;
      const dx = (H[y * N + (x + 1) % N] - H[y * N + (x - 1 + N) % N]) * nStr, dy = (H[((y + 1) % N) * N + x] - H[((y - 1 + N) % N) * N + x]) * nStr;
      const l = Math.hypot(dx, dy, 1);
      nor[i * 4] = (-dx / l * .5 + .5) * 255; nor[i * 4 + 1] = (dy / l * .5 + .5) * 255; nor[i * 4 + 2] = (1 / l * .5 + .5) * 255; nor[i * 4 + 3] = 255;
    }
    return { N, map: col, roughnessMap: rou, normalMap: nor };
  };
  const g = (o, v) => { o.c[0] = o.c[1] = o.c[2] = Math.min(1, Math.max(0, v)); };
  return {
    // cemento: grana, chiazze, piccoli pori
    concrete: build(512, (u, v, o) => {
      const n = fbm(u, v, 4, 6, 1), fine = vn(u * 256, v * 256, 256, 256, 2), pit = hash(Math.floor(u * 300), Math.floor(v * 300), 3) > .97 ? 1 : 0;
      const st = fbm(u, v, 2, 3, 9), crack = Math.max(0, .035 - Math.abs(fbm(u, v, 3, 4, 8) - .5)) * 18;
      g(o, .7 + n * .3 + fine * .06 - pit * .2 - st * .1 - crack * .25); o.r = .8 + n * .12 + fine * .06; o.h = n * .6 + fine * .15 - pit * .3 - crack * .4;
    }, 4),
    // blocchi di cemento verniciati (pareti): fughe in rilievo, vernice un po' irregolare
    blocks: build(512, (u, v, o) => {
      let bx = u * 5, by = v * 10;
      if (Math.floor(by) % 2) bx += .5;
      const fx = bx - Math.floor(bx), fy = by - Math.floor(by);
      const e = Math.min(Math.min(fx, 1 - fx) * 5 / 1, Math.min(fy, 1 - fy) * 10 / 2);   // distanza dalla fuga
      const groove = 1 - Math.min(1, e / .045);
      const n = fbm(u, v, 6, 5, 11), dirt = fbm(u, v, 2, 4, 13), fine = vn(u * 256, v * 256, 256, 256, 14);
      const bid = hash(Math.floor(bx), Math.floor(by), 15);                   // ogni blocco una tonalita' leggermente diversa
      g(o, .84 + n * .14 + (bid - .5) * .07 + fine * .05 - groove * .38 - dirt * .14);
      o.r = .68 + n * .14 + groove * .18 + fine * .05; o.h = .72 - groove * .62 + n * .14 + fine * .08;
    }, 6),
    // resina del pavimento: lucida, scaglie colorate, graffi e segni di gomme
    epoxy: build(512, (u, v, o) => {
      const n = fbm(u, v, 3, 4, 21), cell = hash(Math.floor(u * 260), Math.floor(v * 260), 22);
      const flake = cell > .955 ? (hash(Math.floor(u * 260), Math.floor(v * 260), 23) > .5 ? .22 : -.18) : 0;
      const scr = Math.max(0, vn(u * 5 + v * 2, v * 150, 5, 150, 24) - .94) * 6;          // pochi graffi leggeri
      const tyre = Math.max(0, fbm(u, v, 2, 3, 26) - .62) * 1.6;
      g(o, .9 + n * .12 + flake - scr * .05 - tyre * .25);
      o.r = .16 + n * .12 + scr * .2 + tyre * .3; o.h = .5 + flake * .3 - scr * .15;
    }, 1.5),
    // vernice su metallo: graffi, scheggiature, leggera buccia d'arancia
    paint: build(512, (u, v, o) => {
      const n = fbm(u, v, 8, 4, 31), chip = Math.max(0, fbm(u, v, 6, 4, 32) - .66) * 5;
      const scr = Math.max(0, vn(u * 4, v * 200, 4, 200, 33) - .9) * 8;
      g(o, .86 + n * .1 + Math.min(1, chip) * .5 + scr * .3);
      o.r = .32 + n * .14 - Math.min(1, chip) * .1 + scr * .2; o.h = .6 + n * .08 - Math.min(1, chip) * .4 - scr * .3;
    }, 2),
    // acciaio spazzolato
    steel: build(512, (u, v, o) => {
      const s = vn(u * 4, v * 256, 4, 256, 41) * .6 + vn(u * 8, v * 128, 8, 128, 42) * .4;
      g(o, .78 + s * .26); o.r = .16 + s * .16; o.h = .5 + s * .2;
    }, 1),
    // gomma: grana fine, opaca
    rubber: build(128, (u, v, o) => {
      const n = fbm(u, v, 16, 3, 51);
      g(o, .85 + n * .25); o.r = .78 + n * .18; o.h = n;
    }, 1.5),
    // cartone: fibre, ondulazione, nastro adesivo
    cardboard: build(512, (u, v, o) => {
      const fib = vn(u * 8, v * 96, 8, 96, 61), n = fbm(u, v, 4, 4, 62);
      const tape = v > .44 && v < .56 ? 1 : 0;
      o.c[0] = .9 + fib * .14 + n * .1 + tape * .12; o.c[1] = .86 + fib * .12 + n * .08 + tape * .14; o.c[2] = .8 + fib * .1 + n * .05 + tape * .16;
      o.r = tape ? .35 : .9 - fib * .1; o.h = .5 + Math.sin(u * Math.PI * 2 * 40) * .1 * (1 - tape) + fib * .1;
    }, 2),
    // metallo unto (motore): sporco, macchie d'olio
    grime: build(512, (u, v, o) => {
      const n = fbm(u, v, 4, 5, 71), oil = Math.max(0, fbm(u, v, 2, 3, 72) - .55) * 2.5;
      g(o, .55 + n * .55 - oil * .35); o.r = .55 + n * .3 - oil * .4; o.h = n;
    }, 3),
    // tessuto del telo: trama e pieghe
    cloth: build(256, (u, v, o) => {
      const w = (Math.sin(u * Math.PI * 2 * 96) * Math.sin(v * Math.PI * 2 * 96)) * .5 + .5, fold = fbm(u, v, 2, 4, 81);
      g(o, .7 + fold * .45 + w * .06); o.r = .92; o.h = fold * .8 + w * .1;
    }, 3),
  };
}

function shopTexturesAsync() {
  const wrap = raw => {
    const out = {};
    for (const [k, s] of Object.entries(raw)) {
      out[k] = {};
      for (const m of ['map', 'roughnessMap', 'normalMap']) {
        const t = new THREE.DataTexture(new Uint8Array(s[m].buffer), s.N, s.N);
        t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.flipY = true;
        t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
        t.colorSpace = m === 'map' ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.needsUpdate = true;
        out[k][m] = t;
      }
    }
    return out;
  };
  return new Promise((ok, no) => {
    const url = URL.createObjectURL(new Blob([shopTextures.toString() + ';const r=shopTextures();postMessage(r,Object.values(r).flatMap(s=>[s.map.buffer,s.roughnessMap.buffer,s.normalMap.buffer]))'], { type: 'text/javascript' }));
    const w = new Worker(url), end = () => { w.terminate(); URL.revokeObjectURL(url); };
    w.onmessage = e => { end(); ok(e.data); };
    w.onerror = e => { end(); no(e); };
  }).catch(() => shopTextures()).then(wrap);
}

// coordinate di texture "a scatola" (dalla posizione e dalla normale): servono ai pezzi costruiti in Blender senza UV
function boxUV(geo, tile) {
  const p = geo.attributes.position, n = geo.attributes.normal;
  if (!n) return;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    let a, b;
    if (ax >= ay && ax >= az) { a = p.getZ(i); b = p.getY(i); } else if (ay >= az) { a = p.getX(i); b = p.getZ(i); } else { a = p.getX(i); b = p.getY(i); }
    uv[i * 2] = a / tile; uv[i * 2 + 1] = b / tile;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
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

const HRED = new THREE.Color('#ff2a1c'), HRED2 = new THREE.Color('#ff5c50');
export function makeCar({ scene, camera, renderer, loader: sharedLoader, floorY, small, warm }) {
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
  const fire = puffSystem(small ? 160 : 320, tex, true);    // palle di fuoco luminose in coda al getto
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

  /* ---------- parcheggio americano (Blender: models/parking.glb) ---------- */
  const parkU = { uRad: { value: 0 }, uHoloR: { value: 0 }, uTime: holoU.uTime, uCol: { value: new THREE.Color('#3d86ff') },
    uCenter: { value: new THREE.Vector3() } };
  const parkHolo = new THREE.ShaderMaterial({ uniforms: parkU, vertexShader: PARK_VS, fragmentShader: PARK_FS, transparent: true,
    depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false });
  const parkLights = [];
  let park = null, parkMax = 1, garageAmb = null;
  // asfalto: grana, inerti e chiazze (texture generata, si ripete sul piazzale)
  const asphaltTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 512;
    const x = c.getContext('2d'), im = x.createImageData(512, 512);
    for (let i = 0; i < 512 * 512; i++) {
      const n = Math.random(), st = Math.random() < .004 ? 30 : 0;
      const v = 205 + n * 14 + st;
      im.data[i * 4] = v; im.data[i * 4 + 1] = v; im.data[i * 4 + 2] = v * 1.04; im.data[i * 4 + 3] = 255;
    }
    x.putImageData(im, 0, 0);
    // macchie d'olio e rattoppi piu' scuri
    for (let i = 0; i < 26; i++) {
      const g = x.createRadialGradient(0, 0, 0, 0, 0, 1);
      const px = Math.random() * 512, py = Math.random() * 512, r = 18 + Math.random() * 60;
      x.save(); x.translate(px, py); x.scale(r, r * (.5 + Math.random() * .6));
      g.addColorStop(0, 'rgba(0,0,0,.16)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g; x.beginPath(); x.arc(0, 0, 1, 0, 7); x.fill(); x.restore();
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 1); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    return t;
  })();
  const PLOOK = {
    Floor: { color: '#2b3245', metalness: .2, transparent: true, depthWrite: false },   // resina lucida
    Ceiling: { color: '#0b0e16', roughness: .95 },
    Wall: { color: '#1a2140', roughness: .85 },
    WallLow: { color: '#3a4462', roughness: .7 },
    Trim: { color: '#0d1018', roughness: .6 },
    Glass: { color: '#0d1630', emissive: '#2a4fb8', emissiveIntensity: .22, roughness: .08, metalness: .5 },
    Frame: { color: '#1a1d24', roughness: .5, metalness: .6 },
    Door: { color: '#262b36', roughness: .6, metalness: .4 },
    Neon: { color: '#ffffff', emissive: '#4a8cff', emissiveIntensity: 1.7, toneMapped: false },
    Fixture: { color: '#141822', roughness: .5, metalness: .6 },
    Beam: { color: '#10141c', roughness: .55, metalness: .6 },
    TubeBlue: { color: '#ffffff', emissive: '#7ab4ff', emissiveIntensity: 2.2, toneMapped: false },
    TubePurple: { color: '#ffffff', emissive: '#c46bff', emissiveIntensity: 2.2, toneMapped: false },
    LiftBlue: { color: '#1d4fc4', roughness: .38, metalness: .45 },
    DrawerBlue: { color: '#2a62e0', roughness: .32, metalness: .5 },
    Steel: { color: '#c9cdd6', roughness: .22, metalness: 1 },
    Rubber: { color: '#0c0c0e', roughness: .82 },
    Rim: { color: '#34373e', roughness: .3, metalness: .95 },
    Sticker: { color: '#f2c21a', roughness: .5, emissive: '#f2c21a', emissiveIntensity: .12 },
    Screen: { color: '#0a1a2a', emissive: '#38b6ff', emissiveIntensity: 1.4, toneMapped: false },
    Engine: { color: '#2a2d33', roughness: .45, metalness: .75 },
    Cardboard: { color: '#7d6140', roughness: .95 },
    Shelf: { color: '#1a1e27', roughness: .45, metalness: .7 },
    Trophy: { color: '#e0b04a', roughness: .16, metalness: 1, envMapIntensity: 1.4 },     // oro lucido
    Marble: { color: '#16171c', roughness: .18, metalness: .1 },                           // basamento nero lucido
    Yellow: { color: '#d9a514', roughness: .6 },                                           // vernice a terra
    Red: { color: '#b3141c', roughness: .32, metalness: .35 },
    Orange: { color: '#ff5a14', roughness: .5, emissive: '#ff5a14', emissiveIntensity: .05 },
    Peg: { color: '#2e333e', roughness: .7, metalness: .3 },
    ScreenBg: { color: '#04060b', roughness: .25, metalness: .2, emissive: '#0b1a3d', emissiveIntensity: .55 },   // pannello LED, appena acceso
    Tape: { color: '#b89a68', roughness: .35 },
    Label: { color: '#e6e2d8', roughness: .8 },
    Cloth: { color: '#3d4352', roughness: .95 },
  };


  // ogni materiale del parcheggio: dietro l'onda e' fisico (con un bordo luminoso), davanti non c'e';
  // l'asfalto davanti all'onda mostra una griglia olografica
  const parkify = (m, ground) => {
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, parkU);
      sh.vertexShader = 'varying vec3 vPW;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  vPW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = 'uniform float uRad; uniform float uHoloR; uniform float uTime; uniform vec3 uCol; uniform vec3 uCenter; varying vec3 vPW;\n' +
        sh.fragmentShader.replace('void main() {', `void main() {
  float pd = length(vPW.xz - uCenter.xz);
  ${ground ? `if (pd > uRad) {
    if (pd > uHoloR) discard;
    vec2 g = abs(fract(vPW.xz / 2.5) - .5);
    float line = smoothstep(.47, .5, max(g.x, g.y));
    float front = smoothstep(4., 0., uHoloR - pd);
    float a = (line * .35 + front * .5) * (1. - smoothstep(60., 110., pd));
    if (a < .01) discard;
    gl_FragColor = vec4(uCol * (line * .8 + front * 1.2), a);
    return;
  }` : 'if (pd > uRad) discard;'}`)
          .replace('#include <dithering_fragment>', `#include <dithering_fragment>
  gl_FragColor.rgb += uCol * smoothstep(1.8, 0., uRad - pd) * .9;
  ${ground ? 'gl_FragColor.a *= 1. - smoothstep(190., 300., pd);' : ''}`);
    };
    m.customProgramCacheKey = () => 'park' + (ground ? 'g' : 'o');
  };
  // quale texture e con che scala (metri per ripetizione) usa ogni materiale dell'officina
  const TEXOF = {
    Floor: ['epoxy', 3.2, .6], Wall: ['blocks', 2.2, 1.1], WallLow: ['concrete', 2.2, 1], Ceiling: ['concrete', 3, .8], Trim: ['paint', 1, .5],
    Frame: ['paint', 1.2, .5], Door: ['paint', 1.4, .6], Fixture: ['paint', 1, .4], Beam: ['paint', 1.4, .5], Shelf: ['paint', 1, .6],
    LiftBlue: ['paint', .9, .8], DrawerBlue: ['paint', .7, .7], Steel: ['steel', .5, .4], Rim: ['steel', .4, .5],
    Rubber: ['rubber', .35, .8], Engine: ['grime', .6, 1], Cardboard: ['cardboard', .5, .8], Cloth: ['cloth', 1.6, .9],
    Red: ['paint', .6, .5], Peg: ['paint', .5, .9], Yellow: ['grime', 1.2, .5],
  };
  let shopTex = null;
  const loadPark = () => loader.loadAsync('models/workshop.glb?v=20261226a').then(async g => {
    shopTex = shopTex || await shopTexturesAsync();
    park = g.scene;
    const made = {};
    const meshes = [];
    park.traverse(o => { if (o.isMesh) meshes.push(o); });
    for (const o of meshes) {
      const n = o.material.name, L = PLOOK[n], T = TEXOF[n];
      if (T) boxUV(o.geometry, T[1]);
      if (L) {
        if (!made[n]) {
          const mm = new THREE.MeshStandardMaterial({ name: n });
          for (const [k, v] of Object.entries(L)) { if (k === 'color' || k === 'emissive') mm[k].set(v); else mm[k] = v; }
          if (T) {
            const t = shopTex[T[0]];
            Object.assign(mm, { map: t.map, roughnessMap: t.roughnessMap, normalMap: t.normalMap });
            mm.normalScale.set(T[2], T[2]);
            mm.roughness = 1;                       // la ruvidita' la decide la texture
            if (mm.metalness > .5) mm.roughness = .9;
          }
          parkify(mm, n === 'Floor');
          made[n] = mm;
        }
        o.material = made[n];
      }
      o.frustumCulled = false;
      if (n === 'Floor') { o.renderOrder = -2; continue; }
      const h = new THREE.Mesh(o.geometry, parkHolo);       // copia olografica
      h.renderOrder = 9; h.frustumCulled = false; o.add(h);
    }
    // officina: sotto ogni plafoniera una luce vera del suo colore (blu o viola), piu' una luce ambiente fredda
    garageAmb = new THREE.HemisphereLight(0x8fa6ff, 0x1a1530, 0);
    park.add(garageAmb);
    park.traverse(o => {
      if (!o.name.startsWith('Lamp')) return;
      const purple = o.name.includes('Purple');
      const pl = new THREE.PointLight(purple ? 0xb15cff : 0x5c95ff, 0, 0, 1.25);
      pl.position.copy(o.position);
      pl.userData.k = purple ? 1.1 : 1;
      park.add(pl); parkLights.push(pl);
    });
    // logo dell'Agenzia sullo schermo della parete di fondo (Blender X0+0.09, Y -7.8, Z 3.15 -> glTF); il PNG e' quadrato, il logo ne occupa il 77% x 33%
    {
      const lt = new THREE.TextureLoader().load('agenzia-nobg.png');
      lt.colorSpace = THREE.SRGBColorSpace; lt.anisotropy = 8;
      const lm = new THREE.MeshBasicMaterial({ map: lt, transparent: true, depthWrite: false, toneMapped: false, color: new THREE.Color(.9, .93, 1.05) });
      parkify(lm, false);
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(5.45, 5.45), lm);
      sign.position.set(-14 + .14, 3.15, 9.0); sign.rotation.y = Math.PI / 2; sign.renderOrder = 3;
      park.add(sign);
    }
    const b = new THREE.Box3().setFromObject(park);
    parkMax = Math.max(b.max.x, -b.min.x, b.max.z, -b.min.z) * 1.15;
    holder.add(park);
  }).catch(e => console.warn('Parcheggio non disponibile', e));
  // luci dedicate all'auto: un occhio di bue dall'alto e un controluce blu
  const key = new THREE.SpotLight(0xe6eeff, 0, 60, .55, .8, 1.4);
  const back = new THREE.PointLight(0x2f6bff, 0, 40, 1.6);
  scene.add(key, key.target, back);

  // caricamento dell'auto: parte DOPO l'intro (load), cosi' l'intro resta fluida
  const loader = sharedLoader || new GLTFLoader().setDRACOLoader(new DRACOLoader().setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.187.0/examples/jsm/libs/draco/gltf/'));
  let loading = false, shadowM = null;
  let parkP = null;
  const startLoad = () => { if (loading) return; loading = true; parkP = loadPark(); loader.loadAsync('models/skyline.glb?v=20261226a').then(g => {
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
    parkP.finally(() => {
      placement();
      const done = () => { root.visible = false; holos.forEach(h => { h.visible = false; }); holoOn = false; parkU.uRad.value = parkU.uHoloR.value = 0; ready = true; };
      warm(root).then(done, done);       // un materiale per volta: nessun blocco mentre si naviga
    });
  }).catch(e => console.warn('Skyline non disponibile', e)); };

  /* stato */
  let on = false, a = 0, burstT = 1.2, burstLeft = 0, crackT = 0, smokeT = 0, act = 0;
  const C = { cols: flameColors(null), f: 2.4, p: 25, als: 65, dur: 1.2, ints: 'moderate' };
  const tmp = new THREE.Color(), white = new THREE.Color('#ffffff');

  function placement() {
    const wide = camera.aspect > 1.05;
    // auto intera, di traverso sulla destra (posteriore verso la camera)
    if (wide) { root.position.set(1.8, floorY, -16); root.rotation.set(0, -2.5, 0); root.scale.setScalar(2.5); }
    else { root.position.set(.8, floorY, -18); root.rotation.set(0, -2.55, 0); root.scale.setScalar(2.2); }
  }

  function emitFire(n, power) {
    // scala della fiammata (impostazione "Fiamma" 0,5..3,5): crescita non lineare, da piccola a molto grande
    const fs = Math.pow(C.f / 3.5, 1.35);              // 0,07 .. 1
    const len = .25 + fs * 2.4;
    for (let k = 0; k < n; k++) {
      const p = fire.spawn();
      p.life = p.max = rand(.35, .62) * (.8 + len * .25);
      p.x = tipL.x + rand(-.02, .02); p.y = tipL.y + rand(-.02, .02); p.z = tipL.z + rand(-.02, .02);
      const sp = rand(2.2, 4.2) * len * power;
      p.vx = dirL.x * sp + rand(-.35, .35); p.vy = dirL.y * sp + rand(-.15, .45); p.vz = dirL.z * sp + rand(-.35, .35);
      p.s0 = rand(.15, .27) * (.35 + fs * 1.55);
      p.rot = rand(0, 6.28); p.vrot = rand(-2.5, 2.5);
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
    if (park) {
      const sc = root.scale.x;
      park.updateMatrixWorld(true);
      parkU.uCenter.value.setFromMatrixPosition(park.matrixWorld);
      const R = parkMax * sc * 1.25;            // l'onda finisce oltre i muri: niente ologramma rimasto in fondo
      parkU.uHoloR.value = R * ease(clamp01((a - .08) / .6));
      parkU.uRad.value = R * ease(clamp01((a - .36) / .64));
      const lit = clamp01((a - .6) / .4);
      parkLights.forEach(l => { l.intensity = 25 * l.userData.k * lit * sc * sc / 6.25; });
      if (garageAmb) garageAmb.intensity = 1.35 * lit;
      // nel garage la nebbia si allontana: si vedono le file di pilastri e luci in profondita'
      if (scene.fog) { const g = clamp01((a - .3) / .7); scene.fog.near = 26 + 20 * g; scene.fog.far = 120 + 60 * g; }
    }

    // fiammate: solo quando l'auto è reale
    const real = cp > .85 && on;
    if (real) {
      const every = C.ints === 'aggressive' ? [.7, 1.4] : C.ints === 'soft' ? [2, 3.2] : [1.2, 2.2];
      burstT -= dt;
      if (burstT <= 0 && burstLeft <= 0) { burstLeft = C.dur * .6 + .15; burstT = rand(...every) + burstLeft; emitSmoke(2, true); }
      if (burstLeft > 0) {
        burstLeft -= dt;
        jetTarget = 1;
        const fsr = Math.pow(C.f / 3.5, 1.35);
        const rate = (25 + fsr * 90) * (C.ints === 'aggressive' ? 1.25 : C.ints === 'soft' ? .8 : 1);
        emitFire(Math.max(0, Math.round(rate * dt * rand(.5, 1.5))), 1);
        if (Math.random() < dt * 10) emitSparks(2);
      } else {
        jetTarget = 0;
        // scoppiettio tra una fiammata e l'altra: brevi lingue di fuoco
        crackT -= dt;
        if (crackT <= 0) {
          crackT = rand(.08, .35) / Math.max(.05, C.p / 100);
          if (C.p > 0 && Math.random() < .35 + C.p / 160) { jetAmt = Math.max(jetAmt, rand(.3, .55)); emitFire(Math.round(1 + C.p / 30), .5); emitSparks(Math.round(C.p / 25)); }
        }
      }
      smokeT -= dt;
      if (smokeT <= 0) { smokeT = rand(.9, 1.6); emitSmoke(1, false); }
    } else jetTarget = 0;
    // getto: sale di colpo, tremola, si spegne veloce
    jetAmt += (jetTarget - jetAmt) * Math.min(1, dt * (jetTarget > jetAmt ? 28 : 9));
    const flick = .78 + .22 * Math.sin(time * 37) * Math.sin(time * 23 + 1.3);
    jetU.uLen.value = jetAmt * flick;
    jetU.uTime.value = time;
    jet.visible = jetAmt > .01;
    if (jet.visible) {
      const fsj = Math.pow(C.f / 3.5, 1.35);
      const L = .22 + fsj * 2.45, W = .14 + fsj * .5;      // 0,5 = getto corto e sottile, 3,5 = getto lungo e largo
      jet.position.copy(tipL);
      jet.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), dirL);
      jet.scale.set(L, W, W);
      jetU.uCore.value.copy(C.cols.core); jetU.uMid.value.copy(C.cols.mid); jetU.uEnd.value.copy(C.cols.end);
      jetU.uOrig.value = C.cols.orig ? 1 : 0;
      if (Math.random() < dt * 3) jetU.uSeed.value = rand(0, 50);
    }

    // aggiornamento particelle (coordinate locali dell'auto, 1 = 1 metro)
    let lit = 0;
    const cols = C.cols;
    fire.flush((p, i, pos, col, size, alpha, rot) => {
      p.life -= dt;
      const t = 1 - Math.max(0, p.life) / p.max;
      const drag = Math.pow(.06, dt);
      p.vx *= drag; p.vy = p.vy * drag + dt * 1.1; p.vz *= drag;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.vrot * dt;
      if (t < .14) { tmp.copy(cols.core); if (cols.orig) tmp.lerp(white, .35 * (1 - t / .14)); }
      else if (t < .45) tmp.copy(cols.core).lerp(cols.mid, (t - .14) / .31);
      else tmp.copy(cols.mid).lerp(cols.end, (t - .45) / .55);
      const k = cols.orig ? .78 + (t < .14 ? .28 : 0) : .85 + (t < .14 ? .12 : 0);
      col[i * 3] = tmp.r * k; col[i * 3 + 1] = tmp.g * k; col[i * 3 + 2] = tmp.b * k;
      pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z;
      size[i] = p.s0 * (.4 + 2.2 * (1 - Math.pow(1 - t, 2.2)));
      alpha[i] = Math.min(1, t * 14) * Math.pow(1 - t, 1.8) * .3;
      rot[i] = p.rot;
      lit += alpha[i];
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
      col[i * 3] = tmp.r * 1.5; col[i * 3 + 1] = tmp.g * 1.5; col[i * 3 + 2] = tmp.b * 1.5;
      pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z;
      size[i] = p.s0; alpha[i] = 1 - t; rot[i] = 0;
    });
    // pixel per metro, per dare alle particelle una misura reale
    const px = renderer.getDrawingBufferSize(new THREE.Vector2()).y / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
    for (const s of [fire, smoke, sparks]) { s.mat.uniforms.uPx.value = px; s.mat.uniforms.uScale.value = root.scale.x; }
    // la fiammata illumina paraurti e pavimento
    act += (Math.min(1, lit / 10 + jetAmt * .8) - act) * Math.min(1, dt * 14);
    glow.color.copy(cols.mid);
    glow.intensity = act * 15;
    return a;
  }

  return {
    root, update,
    load: startLoad,
    show(v) { on = v; if (v) { burstT = 2.6; startLoad(); } },
    // colore degli ologrammi (auto, officina, bordo di taglio): blu -> rosso con i soldi non rintracciabili
    tint(m) {
      holoU.uCol.value.set('#3d86ff').lerp(HRED, m);
      parkU.uCol.value.set('#3d86ff').lerp(HRED, m);
      U.uEdge.value.set('#5fa0ff').lerp(HRED2, m);
    },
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
