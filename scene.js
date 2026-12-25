/* =========================================================
   SCENA 3D (Three.js) — modelli realistici creati con Blender
   (cartella models/, rigenerabili con blender/build_models.py):
     nos.glb   bombola NOS 3.0
     turbo.glb turbocompressore (Antilag 2.0)
     chip.glb  chip a strati luminosi col logo (Launch Control 2.0)
     logo.glb  logo dell'Agenzia in 3D (mostrato come ologramma)
   Tutto è comandato dallo scroll tramite S.q:
     -1 = hero, 0..3 = i quattro prodotti, 4 = fine pagina
   ========================================================= */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { makeCar } from './car.js?v=20261226a';

/* stato condiviso: app.js lo anima con GSAP */
export const S = {
  q: -1,          // posizione nella "storia" (scroll)
  turboOpen: 0,   // turbo dell'Antilag smontato (clic)
  explode: 0,     // vista esplosa del turbo nella hero (0..1)
  assemble: 0,    // 0 = turbo smontato, 1 = montato (intro)
  warp: 0,        // velocità dallo scroll (0..1)
  boost: 0,       // spinta "a comando"
  mode: 0,        // 0 = blu (rintracciabili), 1 = fuoco (non rintracciabili)
  page: 0,        // avanzamento della pagina (0..1): l'officina scorre
  mx: 0, my: 0,   // mouse normalizzato (-1..1)
  n: 0, step: 1,  // contatore dei frame e cadenza (2 = un frame si' e uno no, sugli schermi oltre 150 Hz)
};

const COL = {
  blue: new THREE.Color('#1f6bff'), cyan: new THREE.Color('#7fb2ff'),
  red: new THREE.Color('#d40000'), amber: new THREE.Color('#ff5c50'),
  paintB: new THREE.Color('#1c4fd0'), paintR: new THREE.Color('#8a0f08'),
  white: new THREE.Color('#ffffff'),
};
const rand = (a, b) => a + Math.random() * (b - a);
const clamp01 = v => Math.min(1, Math.max(0, v));
const smooth = t => t * t * (3 - 2 * t);
const easeInOut = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const DISPLAY = '"Bruno Ace SC", "Arial Black", sans-serif';
const MONO = '"JetBrains Mono", Consolas, monospace';

function canvasTex(w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 8;
  return { c, x: c.getContext('2d'), t };
}
function spriteTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.3, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
function chromeFill(x, y0, y1) {
  const g = x.createLinearGradient(0, y0, 0, y1);
  [[0, '#ffffff'], [.25, '#dfe5ee'], [.45, '#8c96a8'], [.5, '#20242e'], [.54, '#0a0c12'], [.62, '#34456a'], [.78, '#86a6e6'], [1, '#eef3ff']]
    .forEach(([o, c]) => g.addColorStop(o, c));
  return g;
}

function rrect(x, X, Y, W, H, r) {
  x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + W, Y, X + W, Y + H, r); x.arcTo(X + W, Y + H, X, Y + H, r);
  x.arcTo(X, Y + H, X, Y, r); x.arcTo(X, Y, X + W, Y, r); x.closePath();
}
/* scritta "NOS" in stile logo: blocchi bianchi con contorno scuro e freccia */
function nosLogo(x, cx, cy, size, arrow = true) {
  x.save();
  x.font = `900 italic ${size}px "Arial Black", Impact, sans-serif`;
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.lineJoin = 'round';
  x.lineWidth = size * .09; x.strokeStyle = '#141414';
  x.shadowColor = 'rgba(0,0,0,.45)'; x.shadowOffsetX = size * .025; x.shadowOffsetY = size * .03; x.shadowBlur = size * .02;
  x.strokeText('NOS', cx, cy);
  x.shadowColor = 'transparent';
  const g = x.createLinearGradient(0, cy - size * .4, 0, cy + size * .4);
  g.addColorStop(0, '#ffffff'); g.addColorStop(.55, '#f1f1f1'); g.addColorStop(1, '#c9c9c9');
  x.fillStyle = g; x.fillText('NOS', cx, cy);
  if (arrow) {           // freccia che parte dalla S e punta a destra
    const w = x.measureText('NOS').width, ax = cx + w * .18, ay = cy - size * .42, L = w * .55, t = size * .075;
    x.beginPath();
    x.moveTo(ax, ay + t); x.lineTo(ax + L, ay - t * .6); x.lineTo(ax + L - t * .2, ay - t * 2.2);
    x.lineTo(ax + L + t * 2.6, ay - t * .2); x.lineTo(ax + L + t * .3, ay + t * 2.4); x.lineTo(ax + L + t * .1, ay + t * .9);
    x.lineTo(ax, ay + t * 2.2); x.closePath();
    x.lineWidth = size * .045; x.stroke(); x.fillStyle = '#ffffff'; x.fill();
  }
  x.restore();
}

/* ---------- etichetta arancione sul fronte della bombola ---------- */
function labelTexture() {
  const T = canvasTex(1024, 1024), x = T.x;
  const draw = () => {
    x.clearRect(0, 0, 1024, 1024);
    x.fillStyle = '#f4f4f2'; rrect(x, 6, 6, 1012, 1012, 46); x.fill();             // bordo bianco
    const og = x.createLinearGradient(0, 0, 0, 1024);
    og.addColorStop(0, '#ff7a22'); og.addColorStop(1, '#ec5a12');
    x.fillStyle = og; rrect(x, 26, 26, 972, 972, 34); x.fill();                    // fondo arancione
    nosLogo(x, 470, 205, 255);
    x.fillStyle = '#ffffff'; x.fillRect(70, 345, 884, 6);
    x.font = '700 44px "Arial Black", Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.lineWidth = 6; x.strokeStyle = '#3a1a08'; x.strokeText('NITROUS OXIDE SYSTEMS', 512, 392); x.fillStyle = '#ffffff'; x.fillText('NITROUS OXIDE SYSTEMS', 512, 392);
    // riquadro bianco con avvertenze (righe di testo stilizzate) e simboli di pericolo
    x.fillStyle = '#f7f6f2'; rrect(x, 66, 440, 892, 510, 14); x.fill();
    let seed = 7; const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
    const lines = (y0, y1, x0, x1, col, h, gap) => {
      x.fillStyle = col;
      for (let y = y0; y < y1; y += gap) {
        let xx = x0;
        while (xx < x1 - 20) { const w = 18 + rnd() * 70; x.fillRect(xx, y, Math.min(w, x1 - xx), h); xx += w + 8 + rnd() * 6; }
      }
    };
    lines(462, 500, 96, 928, '#d23a1c', 7, 14);
    lines(510, 548, 96, 928, '#55534f', 5, 11);
    const diamond = (cx, cy, s, col) => {
      x.save(); x.translate(cx, cy); x.rotate(Math.PI / 4);
      x.fillStyle = '#ffffff'; x.fillRect(-s / 2 - 6, -s / 2 - 6, s + 12, s + 12);
      x.fillStyle = col; x.fillRect(-s / 2, -s / 2, s, s);
      x.restore();
      x.fillStyle = '#1b1b1b'; x.beginPath(); x.arc(cx, cy - 8, 14, 0, Math.PI * 2); x.fill();
      x.fillRect(cx - 22, cy + 8, 44, 8);
    };
    diamond(178, 652, 100, '#2fb64a');
    diamond(846, 652, 100, '#f2c21b');
    x.fillStyle = '#1b1b1b'; x.font = '700 30px Arial, sans-serif'; x.fillText('N₂O · UN1070', 512, 610);
    lines(640, 700, 280, 744, '#55534f', 5, 12);
    x.fillStyle = '#c9c6bf'; x.fillRect(96, 742, 832, 3);
    lines(760, 930, 96, 928, '#62605b', 5, 11);
    T.t.needsUpdate = true;
  };
  draw();
  return T.t;
}
/* ---------- logo sulla manopola ---------- */
function knobTexture() {
  const T = canvasTex(256, 256), x = T.x;
  x.fillStyle = '#1d4ad1'; x.fillRect(0, 0, 256, 256);
  nosLogo(x, 124, 136, 86, false);
  T.t.needsUpdate = true;
  return T.t;
}

/* ---------- quadrante del manometro ---------- */
function gaugeTexture() {
  const T = canvasTex(256, 256), x = T.x;
  let last = -1;
  const draw = p => {
    p = Math.round(p);
    if (p === last) return; last = p;
    x.fillStyle = '#f2f2ee'; x.fillRect(0, 0, 256, 256);
    x.save(); x.translate(128, 128);
    const a0 = Math.PI * .75, a1 = Math.PI * 2.25, ang = v => a0 + (a1 - a0) * v / 1600;
    // arco colorato: verde -> giallo -> arancio -> rosso
    [[0, 500, '#2fb64a'], [500, 900, '#9bd23a'], [900, 1150, '#f2c21b'], [1150, 1350, '#f2781b'], [1350, 1600, '#d8261c']].forEach(([a, b, c]) => {
      x.lineWidth = 16; x.strokeStyle = c; x.beginPath(); x.arc(0, 0, 98, ang(a), ang(b)); x.stroke();
    });
    x.strokeStyle = '#0a0c12'; x.fillStyle = '#0a0c12';
    x.font = `700 20px ${MONO}`; x.textAlign = 'center'; x.textBaseline = 'middle';
    for (let v = 0; v <= 1600; v += 100) {
      const a = ang(v), big = v % 400 === 0;
      x.lineWidth = big ? 4 : 2;
      x.beginPath(); x.moveTo(Math.cos(a) * (big ? 84 : 90), Math.sin(a) * (big ? 84 : 90)); x.lineTo(Math.cos(a) * 104, Math.sin(a) * 104); x.stroke();
      if (big) x.fillText(String(v / 100), Math.cos(a) * 64, Math.sin(a) * 64);
    }
    x.font = `700 16px ${MONO}`; x.fillText('PSI ×100', 0, 44);
    x.fillStyle = '#1d4ad1'; x.fillText('N₂O', 0, -40);
    const a = ang(p);
    x.strokeStyle = '#d1281d'; x.lineWidth = 5; x.lineCap = 'round';
    x.beginPath(); x.moveTo(-Math.cos(a) * 16, -Math.sin(a) * 16); x.lineTo(Math.cos(a) * 92, Math.sin(a) * 92); x.stroke();
    x.fillStyle = '#0a0c12'; x.beginPath(); x.arc(0, 0, 11, 0, Math.PI * 2); x.fill();
    x.restore();
    T.t.needsUpdate = true;
  };
  draw(1000);
  return { tex: T.t, draw };
}

/* ---------- ambiente da studio: buio, con softbox bianchi e strisce blu (riflessi del cromo) ---------- */
function studio(pmrem, accent) {
  const env = new THREE.Scene();
  env.add(new THREE.Mesh(new THREE.BoxGeometry(30, 30, 30), new THREE.MeshBasicMaterial({ color: 0x010103, side: THREE.BackSide })));
  const panel = (w, h, col, k, pos) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(...pos); m.lookAt(0, 0, 0); env.add(m);
  };
  // luci morbide e poco intense: niente riflessi bianchi "accecanti" quando il modello gira
  panel(12, 5, '#ffffff', 1.1, [0, 9, 2]);        // softbox in alto
  panel(4, 10, '#ffffff', .7, [-9, 1, 3]);        // striscia a sinistra
  panel(7, 7, '#ffffff', .25, [4, 2, 10]);        // luce frontale
  panel(2, 12, accent, 1.8, [9, 0, -1]);          // striscia colorata a destra
  panel(14, 2, accent, 1.3, [0, -8, -5]);         // riflesso colorato dal basso
  panel(1.5, 8, accent, 1.0, [-6, 0, -9]);        // controluce
  const tex = pmrem.fromScene(env, .02).texture;
  env.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
  return tex;
}

/* =========================================================== */
export async function initScene(canvas, { reduced = false, onProgress = () => {} } = {}) {
  const small = () => innerWidth < 760;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !small(), powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = .92;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x222531);      // asfalto liscio, grigio-blu scuro
  scene.fog = new THREE.Fog(0x222531, 26, 120);

  const camera = new THREE.PerspectiveCamera(38, 1, .1, 200);
  camera.position.set(0, 0, 9);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envs = [studio(pmrem, '#1f6bff'), studio(pmrem, '#d40000')];
  scene.environment = envs[0];
  let envI = 0;

  scene.add(new THREE.AmbientLight(0x0a1430, .5));
  const key = new THREE.DirectionalLight(0xffffff, .9); key.position.set(4, 6, 7); scene.add(key);
  const rim = new THREE.PointLight(COL.blue.clone(), 60, 30, 2); rim.position.set(-5, 2.5, -3); scene.add(rim);
  const under = new THREE.PointLight(COL.blue.clone(), 25, 20, 2); under.position.set(2, -4, 3); scene.add(under);
  // occhio di bue dall'alto: crea la pozza di luce sul pavimento sotto al prodotto
  const spot = new THREE.SpotLight(0xdfe8ff, 160, 40, .4, .9, 2);
  spot.position.set(3, 9, -4); spot.target.position.set(3, -6, -2); scene.add(spot, spot.target);

  /* ---------- caricamento modelli (compressi Draco) ---------- */
  const draco = new DRACOLoader().setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.187.0/examples/jsm/libs/draco/gltf/');
  const loader = new GLTFLoader().setDRACOLoader(draco);
  const FLOOR = -6;
  // la Skyline del configuratore si carica dopo l'intro
  /* Riscaldamento: ogni materiale viene compilato e disegnato una volta, uno per volta, in un'immagine minuscola nascosta.
     Il bersaglio deve essere dello stesso tipo di quello vero: gli shader per lo schermo sono una variante diversa, e
     alla prima comparsa di un prodotto il sito si bloccava per ricompilarli. shown = gruppi da tenere accesi (contano le loro luci) */
  // formato compatto per il bersaglio con antialias: meta' memoria da muovere, stessa resa (la trasparenza finale non serve)
  const msOpt = { samples: 4, format: THREE.RGBFormat, type: THREE.UnsignedInt101111Type };
  const warmRT = new THREE.WebGLRenderTarget(64, 64, small() ? { type: THREE.HalfFloatType } : msOpt);
  // ogni pezzo aspetta un momento in cui non si scorre e non si muove il mouse (non piu' di 2 secondi; subito se si apre il configuratore)
  let live = false, lastMove = 0;
  for (const ev of ['pointermove', 'wheel', 'touchmove', 'keydown']) addEventListener(ev, () => { lastMove = performance.now(); }, { passive: true });
  const pause = async () => {
    const t0 = performance.now();
    do await new Promise(r => setTimeout(r, 12));
    while (live && !document.body.classList.contains('cfg-on') && performance.now() - t0 < 2000 && (S.warp > .01 || performance.now() - lastMove < 350));
  };
  async function warm(root, shown = [root]) {
    const seen = new Set(), list = [];
    root.traverse(o => {
      if (!o.material) return;
      const k = [].concat(o.material).map(m => m.uuid).join() + Object.keys(o.geometry.attributes).join();
      if (!seen.has(k)) { seen.add(k); list.push(o); }
    });
    const cam = camera.clone(); cam.layers.set(5);
    const run = (o, fn) => {
      const back = [];
      for (const s of [o, ...shown]) for (let p = s; p; p = p.parent) { back.push([p, p.visible]); p.visible = true; }
      const lights = []; scene.traverse(l => { if (l.isLight) { lights.push(l); l.layers.enable(5); } });
      const fc = o.frustumCulled; o.frustumCulled = false; o.layers.enable(5);
      const rt = renderer.getRenderTarget(); renderer.setRenderTarget(warmRT);
      try { return fn(); } finally {
        renderer.setRenderTarget(rt); o.frustumCulled = fc; o.layers.disable(5); lights.forEach(l => l.layers.disable(5));
        while (back.length) { const [p, v] = back.pop(); p.visible = v; }
      }
    };
    const jobs = [];
    for (const o of list) { jobs.push(run(o, () => renderer.compileAsync(o, camera, scene))); await pause(); }
    await Promise.race([Promise.allSettled(jobs), new Promise(r => setTimeout(r, 5000))]);
    await pause();
    for (const o of list) { run(o, () => renderer.render(scene, cam)); await pause(); }
  }
  const car = makeCar({ scene, camera, renderer, loader, floorY: FLOOR, small: small(), warm });
  const files = ['nos', 'turbo', 'chip', 'logo'], prog = files.map(() => 0);
  const load = (n, i) => loader.loadAsync(`models/${n}.glb?v=20261226a`, e => { if (e.total) { prog[i] = e.loaded / e.total; onProgress(prog.reduce((a, b) => a + b) / files.length * .9); } });
  const [gN, gT, gC, gL] = await Promise.all(files.map(load));

  /* ---------- sfondo: nero morbido con fumo stratificato in profondita' ----------
     4 strati di fumo a distanze diverse (parallasse con mouse e scroll); il rumore e' generato
     una sola volta in una texture e la GPU la deforma: leggero anche sui computer meno potenti */
  const noiseTex = (() => {
    const N = 256, data = new Uint8Array(N * N * 4);
    const octs = [[4, .5], [8, .25], [16, .15], [32, .1]].map(([g, a]) => {
      const grid = new Float32Array(g * g).map(() => Math.random());
      return { g, a, grid };
    });
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      let v = 0;
      for (const { g, a, grid } of octs) {
        const fx = x / N * g, fy = y / N * g, ix = Math.floor(fx), iy = Math.floor(fy);
        let tx = fx - ix, ty = fy - iy; tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
        const i0 = ix % g, i1 = (ix + 1) % g, j0 = iy % g, j1 = (iy + 1) % g;
        const top = grid[j0 * g + i0] * (1 - tx) + grid[j0 * g + i1] * tx, bot = grid[j1 * g + i0] * (1 - tx) + grid[j1 * g + i1] * tx;
        v += (top * (1 - ty) + bot * ty) * a;
      }
      const i = (y * N + x) * 4; data[i] = data[i + 1] = data[i + 2] = Math.round(v * 255); data[i + 3] = 255;
    }
    const t = new THREE.DataTexture(data, N, N);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
    return t;
  })();
  const bgU = { uTime: { value: 0 }, uAcc: { value: new THREE.Color('#1f6bff') }, uScroll: { value: 0 }, uMouse: { value: new THREE.Vector2() }, uN: { value: noiseTex } };
  const SMOKE_FS = `
    uniform float uTime; uniform float uScroll; uniform vec3 uAcc; uniform sampler2D uN;
    uniform float uSeed; uniform float uSpeed; uniform float uScale; uniform float uOp; uniform float uLow; uniform float uLum;
    varying vec2 vUv;
    float n(vec2 p) { return texture2D(uN, p).r; }
    float fbm(vec2 p) { return n(p) * .55 + n(p * 2.07 + .31) * .3 + n(p * 4.13 + .71) * .15; }
    void main() {
      vec2 p = vUv * vec2(uScale * 1.7, uScale) + uSeed;
      float t = uTime * .006 * uSpeed;
      vec2 q = vec2(fbm(p * .55 + vec2(t, 0.)), fbm(p * .55 + vec2(.37, .11) - vec2(0., t * .8)));
      float d = fbm(p * .65 + (q - .5) * .55 + vec2(t * .4, -uScroll * .25 * uSpeed));
      d = smoothstep(.45, .88, d);            // soglia piu' alta = fumo piu' rado
      float edge = smoothstep(0., .2, vUv.x) * smoothstep(1., .8, vUv.x) * smoothstep(0., .22, vUv.y) * smoothstep(1., .72, vUv.y);
      float vert = mix(1., smoothstep(.95, .1, vUv.y), uLow);
      float a = d * edge * vert * uOp;
      vec3 col = mix(vec3(.12, .13, .15), vec3(.26, .28, .31), d) * uLum + uAcc * .035 * d;
      gl_FragColor = vec4(col, a);
    }`;
  // luce lontana dietro al fumo: una sorgente fredda e tenue appena sotto il centro, da' profondita' alla scena
  const back = new THREE.Mesh(new THREE.PlaneGeometry(520, 300), new THREE.ShaderMaterial({
    uniforms: bgU, depthWrite: false, fog: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform vec3 uAcc; uniform vec2 uMouse; varying vec2 vUv;
      float h2(vec2 q) { return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5453); }
      float vn(vec2 q) { vec2 i = floor(q), f = fract(q); f = f * f * (3. - 2. * f);
        return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
      void main() {
        vec2 p = (vUv - vec2(.55, .44)) * vec2(1.9, 1.) + uMouse * .01;
        // asfalto liscio, quasi satinato: grana finissima appena percettibile, chiazze morbide e un riflesso largo
        vec2 w = vUv * vec2(520., 300.);
        float fine = h2(floor(w / .3));
        float blot = vn(w / 26.) * .6 + vn(w / 9.) * .4;
        float tex = (fine - .5) * .05 + (blot - .5) * .16;
        // riflesso satinato: una luce larga e morbida in diagonale
        float sheen = exp(-pow((vUv.x - .62) * 1.6 + (vUv.y - .58) * 1.1, 2.) * 6.) * .22;
        // sfumatura: piu' scuro verso i bordi e in basso
        float fade = 1. - smoothstep(.15, .85, length((vUv - vec2(.55, .55)) * vec2(1.3, 1.6))) * .45;
        // valori lineari (lo shader non converte da sRGB): base = #222531
        vec3 base = vec3(.0159, .0185, .0307) * (1. + tex + sheen) * fade;
        float l = exp(-dot(p, p) * 9.) * .006 + exp(-dot(p, p) * 2.2) * .003;
        vec3 col = base + vec3(.62, .68, .8) * l + uAcc * l * .12;
        gl_FragColor = vec4(col, 1.);
      }`,
  }));
  back.position.set(0, 2, -150); back.renderOrder = -11; scene.add(back);
  const smoke = [];
  for (const [z, y, w, h, scale, speed, op, low, lum, seed] of [
    [-110, 6, 380, 210, 1.1, .5, .06, .2, 1.35, .1],    // fondale lontano (piu' chiaro: prospettiva aerea)
    [-70, 2, 260, 150, 1.4, .8, .04, .45, 1.05, .43],    // strato medio
    [-40, -3, 170, 90, 1.8, 1.1, .028, .8, .8, .77],      // fumo basso, verso il suolo
    [-20, -5, 110, 50, 2.3, 1.5, .01, .9, .62, .19],    // veli in primo piano (piu' scuri)
  ]) {
    const m = new THREE.ShaderMaterial({
      uniforms: { ...bgU, uSeed: { value: seed }, uSpeed: { value: speed }, uScale: { value: scale }, uOp: { value: op }, uLow: { value: low }, uLum: { value: lum } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: SMOKE_FS, transparent: true, depthWrite: false, fog: false,
    });
    const s = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
    s.position.set(0, y, z); s.renderOrder = -10 + smoke.length; smoke.push(s);
  }
  // il fumo e' sfocato per natura: si disegna a meta' risoluzione in un'immagine a parte e si appoggia dietro ai prodotti.
  // Con l'officina aperta torna nella scena, perche' li' si intreccia con pilastri e pareti
  const smokeScene = new THREE.Scene(); smokeScene.add(...smoke);
  const smokeRT = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
  const veil = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { t: { value: smokeRT.texture } }, transparent: true, depthWrite: false, depthTest: true, fog: false, toneMapped: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, .9999, 1.); }',
    fragmentShader: 'uniform sampler2D t; varying vec2 vUv; void main(){ gl_FragColor = texture2D(t, vUv); }',
  }));
  veil.frustumCulled = false; veil.renderOrder = -10; scene.add(veil);
  const drawSmoke = inScene => {
    if (inScene === veil.visible) { veil.visible = !inScene; (inScene ? scene : smokeScene).add(...smoke); }
    if (inScene) return;
    const a = renderer.getClearAlpha(); renderer.setClearAlpha(0);
    renderer.setRenderTarget(smokeRT); renderer.clear(); renderer.render(smokeScene, camera); renderer.setRenderTarget(null);
    renderer.setClearAlpha(a);
  };
  const mats = {};
  const prep = (root) => root.traverse(o => {
    if (!o.isMesh) return;
    const m = o.material;
    mats[m.name] = m;
    m.envMapIntensity = 1.0;
    if (m.name === 'Cromo') { m.roughness = .12; m.envMapIntensity = 1.05; }
    if (m.name === 'AlluminioLucido') { m.roughness = .18; m.envMapIntensity = 1.0; }
    if (m.name === 'VernicePerlata') { m.metalness = .6; m.roughness = .24; m.clearcoatRoughness = .12; }
  });
  // prodotti: lontano dal centro dello schermo diventano ologramma (dissolvenza a grana + copia olografica blu)
  const prodU = { uMid: { value: 0 }, uBand: { value: 2 }, uSoft: { value: 2 }, uTime: { value: 0 }, uCol: { value: new THREE.Color('#3d86ff') } };
  const DZ_FN = 'float dzH(vec3 p) { return fract(sin(dot(floor(p * 14.), vec3(12.9898, 78.233, 37.719))) * 43758.5453); }\n';
  const prodHoloMat = new THREE.ShaderMaterial({
    uniforms: prodU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
    vertexShader: `varying vec3 vPW; varying vec3 vN; varying vec3 vV;
      void main() { vec4 wp = modelMatrix * vec4(position, 1.); vPW = wp.xyz; vN = normalize(mat3(modelMatrix) * normal);
        vV = normalize(cameraPosition - wp.xyz); gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: `uniform float uMid; uniform float uBand; uniform float uSoft; uniform float uTime; uniform vec3 uCol;
      varying vec3 vPW; varying vec3 vN; varying vec3 vV;
      ${DZ_FN}
      void main() {
        float hd = smoothstep(uBand, uBand + uSoft, abs(vPW.y - uMid));
        if (hd < .01) discard;
        float nz = dzH(vPW), edge = smoothstep(.1, 0., abs(nz - hd));
        float fr = pow(1. - abs(dot(normalize(vN), normalize(vV))), 2.);
        float scan = .55 + .45 * step(.5, fract(vPW.y * 5. - uTime * 1.5));
        float fade = 1. - smoothstep(.8, 1., hd);
        gl_FragColor = vec4(uCol * ((.1 + fr * 1.4) * scan * hd + edge * 1.8) * fade, 1.);
      }`,
  });
  const dissolve = m => {
    if (!m || m.userData.dz) return;
    m.userData.dz = 1;
    m.onBeforeCompile = sh => {
      sh.uniforms.uMid = prodU.uMid; sh.uniforms.uBand = prodU.uBand; sh.uniforms.uSoft = prodU.uSoft;
      sh.vertexShader = 'varying vec3 vPW;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  vPW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = 'uniform float uMid; uniform float uBand; uniform float uSoft; varying vec3 vPW;\n' + DZ_FN +
        sh.fragmentShader.replace('void main() {', 'void main() {\n  if (dzH(vPW) < smoothstep(uBand, uBand + uSoft, abs(vPW.y - uMid))) discard;');
    };
    m.customProgramCacheKey = () => 'dz';
  };
  const prodHolo = root => {
    const ms = [];
    root.traverse(o => { if (o.isMesh) ms.push(o); });
    for (const o of ms) {
      (Array.isArray(o.material) ? o.material : [o.material]).forEach(dissolve);
      const h = new THREE.Mesh(o.geometry, prodHoloMat);
      h.renderOrder = 8; h.frustumCulled = false; h.raycast = () => {}; o.add(h);
    }
  };
  // contenitore: centra il modello e lo porta a una misura comune
  function holder(g, size, rotX = 0) {
    const h = new THREE.Group(), inner = new THREE.Group();
    inner.rotation.x = rotX;
    h.add(inner); inner.add(g.scene);
    g.scene.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(g.scene), c = b.getCenter(new THREE.Vector3()), sz = b.getSize(new THREE.Vector3());
    g.scene.position.sub(c);
    h.userData.unit = size / Math.max(sz.x, sz.y, sz.z);
    h.position.set(0, 0, -30); h.scale.setScalar(.001);
    prep(g.scene); scene.add(h);
    return h;
  }
  const bottle = holder(gN, 3.75);
  const turbo = holder(gT, 4.3, Math.PI / 2);
  const wheel = holder(gC, 3.2);           // chip del Launch Control (nome "wheel" mantenuto per le posizioni)
  // scheda Bundle: copie leggere (stesse geometrie e materiali) di turbo e chip, cosi' gli originali restano nelle loro schede
  const bundleT = turbo.clone(true), bundleC = wheel.clone(true);
  scene.add(bundleT, bundleC);
  // logo dell'Agenzia in 3D, solo olografico (come l'ologramma della Skyline)
  const logoU = { uTime: { value: 0 }, uTop: { value: -99 }, uCol: { value: new THREE.Color('#3d86ff') } };
  const holoMat = k => new THREE.ShaderMaterial({
    uniforms: { ...logoU, uK: { value: k } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending, toneMapped: false,
    vertexShader: `varying vec3 vN; varying vec3 vV; varying float vWY;
      void main() { vec4 wp = modelMatrix * vec4(position, 1.); vWY = wp.y; vN = normalize(mat3(modelMatrix) * normal);
        vV = normalize(cameraPosition - wp.xyz); gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: `uniform float uTime; uniform float uTop; uniform vec3 uCol; uniform float uK;
      varying vec3 vN; varying vec3 vV; varying float vWY;
      void main() {
        if (vWY > uTop) discard;
        float fr = pow(1. - abs(dot(normalize(vN), normalize(vV))), 2.);
        float scan = .62 + .38 * step(.5, fract(vWY * 16. - uTime * 1.1));
        float fine = .86 + .14 * sin(vWY * 300. + uTime * 5.);
        float flick = .9 + .1 * sin(uTime * 47. + vWY * 9.) * sin(uTime * 13.);
        float edge = smoothstep(.3, 0., uTop - vWY) * 1.8;
        vec3 col = uCol * uK * ((.5 + fr * 1.7) * scan * fine * flick + edge);
        gl_FragColor = vec4(col, clamp((.3 + fr * .75 + edge) * uK, 0., 1.));
      }`,
  });
  // prima solo la profondita' (stesso vertex shader, spinta appena indietro): poi l'ologramma disegna solo la superficie davanti,
  // senza le facce interne e posteriori che si sommavano (punti che sembravano compenetrarsi)
  const logoDepth = new THREE.ShaderMaterial({
    uniforms: logoU, colorWrite: false, depthWrite: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2,
    vertexShader: `varying vec3 vN; varying vec3 vV; varying float vWY;
      void main() { vec4 wp = modelMatrix * vec4(position, 1.); vWY = wp.y; vN = normalize(mat3(modelMatrix) * normal);
        vV = normalize(cameraPosition - wp.xyz); gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: 'uniform float uTop; varying float vWY; void main() { if (vWY > uTop) discard; gl_FragColor = vec4(0.); }',
  });
  const logoMeshes = [];
  gL.scene.traverse(o => { if (o.isMesh) logoMeshes.push(o); });
  for (const o of logoMeshes) {
    o.material = holoMat(o.name.includes('Blu') ? 1.35 : o.name.includes('Grigio') ? 1.1 : .8); o.renderOrder = 8;
    const d = new THREE.Mesh(o.geometry, logoDepth); d.renderOrder = 7; o.add(d);
  }
  const logo = holder(gL, 3.7);
  { const b = new THREE.Box3().setFromObject(gL.scene), sz = b.getSize(new THREE.Vector3()); logo.userData.sz = sz; }
  const byName = (g, n) => g.scene.getObjectByName(n);

  // etichetta, manometro
  const labelTex = labelTexture();
  const lab = mats.Label; if (lab) { lab.map = labelTex; lab.color.set(0xffffff); lab.roughness = .45; lab.alphaTest = .5; lab.envMapIntensity = .5; lab.needsUpdate = true; }
  const kl = mats.KnobLogo; if (kl) { kl.map = knobTexture(); kl.color.set(0xffffff); kl.roughness = .3; kl.needsUpdate = true; }
  const gauge = gaugeTexture();
  const gf = mats.GaugeFace; if (gf) { gf.map = gauge.tex; gf.color.set(0xffffff); gf.needsUpdate = true; }
  // chip: logo dell'Agenzia sul coperchio e profili luminosi che scorrono
  const cl = mats.ChipLogo;
  // logo ingrandito: il PNG ha margini trasparenti
  const chipLogoTex = new THREE.TextureLoader().load('agenzia-nobg.png', t => { t.needsUpdate = true; });
  Object.assign(chipLogoTex, { flipY: false, colorSpace: THREE.SRGBColorSpace, anisotropy: 8 });
  chipLogoTex.repeat.set(.72, .72); chipLogoTex.offset.set(.14, .14);
  if (cl) { Object.assign(cl, { map: chipLogoTex, emissiveMap: chipLogoTex, alphaTest: .35, transparent: true, emissiveIntensity: .45, roughness: .3 }); cl.color.set(0xffffff); cl.emissive.set(0xffffff); cl.needsUpdate = true; }
  const chipGlow = mats.ChipGlow;
  // LED del chip: blu intenso -> blu chiaro (al posto del rosa/viola)
  const glowTex = (() => {
    const c = document.createElement('canvas'); c.width = 256; c.height = 4;
    const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 256, 0);
    // LED del chip: blu elettrico
    [[0, '#0a3cff'], [.5, '#1450ff'], [1, '#0a3cff']].forEach(([o, col]) => g.addColorStop(o, col));   // blu elettrico uniforme
    x.fillStyle = g; x.fillRect(0, 0, 256, 4);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.flipY = false;
    return t;
  })();
  if (chipGlow) {
    chipGlow.map = glowTex; chipGlow.emissiveMap = glowTex;
    chipGlow.emissive.set(0xffffff); chipGlow.emissiveIntensity = 1; chipGlow.toneMapped = false; chipGlow.needsUpdate = true;
  }
  // piedini: cromo meno specchiante, niente lampi bianchi sulle punte
  if (mats.ChipPin) { mats.ChipPin.envMapIntensity = .45; mats.ChipPin.roughness = .38; }

  // pezzi del turbo per montaggio e vista esplosa (offset in coordinate glTF: x, z_blender, -y_blender)
  const B = (x, y, z) => new THREE.Vector3(x, z, -y);
  const OFF = [
    // ordine di smontaggio reale: ogni pezzo parte solo quando la sua strada e' libera;
    // i pezzi attorno all'albero restano coassiali (niente compenetrazioni)
    // solo in orizzontale: lungo l'asse o di lato, niente spostamenti verso l'alto e niente inclinazioni.
    // il coperchio parte prima della girante e va piu' lontano: le resta sempre davanti
    ['CompNut', B(0, 0, 5.6), 0], ['IntakeCover', B(0, 0, 4.5), 0], ['CompWheel', B(0, 0, 3.3), 0],
    ['CompVolute', B(0, 0, 2.0), 0], ['CompBolts', B(0, 0, 2.06), 0], ['OilLines', B(1.9, 0, 0), 0], ['Actuator', B(-2.1, 0, 0), 0],
    ['Backplate', B(0, 0, 1.0), 0], ['Seal', B(0, 0, .42), 0],
    ['Downpipe', B(1.2, 0, -3.5), 0], ['VBand', B(0, 0, -2.7), 0], ['TurbineHousing', B(0, 0, -1.85), 0], ['HeatShield', B(0, 0, -.8), 0],
    ['TurbineShaft', B(0, 0, -4.8), 0], ['CHRA', B(0, 0, 0), 0],
  ];
  const tParts = OFF.map(([n, off, rot], d) => ({ o: byName(gT, n), off, rot, d })).filter(p => p.o);
  const compWheel = byName(gT, 'CompWheel'), compNut = byName(gT, 'CompNut'), turbWheel = byName(gT, 'TurbineShaft');
  const em = { exhaust: byName(gT, 'Exhaust'), exhaustDir: byName(gT, 'ExhaustDir'), purge: byName(gN, 'Purge'), purgeDir: byName(gN, 'PurgeDir') };

  /* ---------- particelle: fiammate antilag + spurgo NOS ---------- */
  const sprite = spriteTexture();
  const PN = small() ? 300 : 700;
  const pPos = new Float32Array(PN * 3), pCol = new Float32Array(PN * 3), pVel = new Float32Array(PN * 3);
  const pLife = new Float32Array(PN), pMax = new Float32Array(PN), pKind = new Uint8Array(PN);
  pPos.fill(999);
  let pHead = 0;
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3).setUsage(THREE.DynamicDrawUsage));
  pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3).setUsage(THREE.DynamicDrawUsage));
  const pts = new THREE.Points(pGeo, new THREE.PointsMaterial({ size: .4, map: sprite, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  pts.frustumCulled = false; scene.add(pts);
  const tmpV = new THREE.Vector3(), tmpD = new THREE.Vector3();
  function emit(from, to, holderObj, n, speed, spread, kind) {
    if (!from || !to) return;
    from.getWorldPosition(tmpV); to.getWorldPosition(tmpD);
    tmpD.sub(tmpV).normalize();
    const s0 = holderObj.scale.x / holderObj.userData.unit;
    for (let k = 0; k < n; k++) {
      const i = pHead; pHead = (pHead + 1) % PN;
      pPos[i * 3] = tmpV.x; pPos[i * 3 + 1] = tmpV.y; pPos[i * 3 + 2] = tmpV.z;
      const s = speed * rand(.5, 1.15) * s0;
      pVel[i * 3] = tmpD.x * s + rand(-spread, spread);
      pVel[i * 3 + 1] = tmpD.y * s + rand(-spread, spread);
      pVel[i * 3 + 2] = tmpD.z * s + rand(-spread, spread);
      pMax[i] = pLife[i] = rand(.25, kind ? .9 : .55);
      pKind[i] = kind;
    }
  }

  /* ---------- polvere sospesa ---------- */
  // pulviscolo distribuito in profondita' (dal primo piano fino a 80 unita'): da' profondita' allo sfondo
  const DN = small() ? 200 : 420;
  const dPos = new Float32Array(DN * 3), dV = new Float32Array(DN);
  for (let i = 0; i < DN; i++) { dPos[i * 3] = rand(-40, 40); dPos[i * 3 + 1] = rand(-16, 16); dPos[i * 3 + 2] = rand(-80, 6); dV[i] = rand(.04, .16); }
  const dGeo = new THREE.BufferGeometry();
  dGeo.setAttribute('position', new THREE.BufferAttribute(dPos, 3).setUsage(THREE.DynamicDrawUsage));
  const dMat = new THREE.PointsMaterial({ size: .07, map: sprite, color: 0xaab4c8, transparent: true, opacity: .3, depthWrite: false, blending: THREE.AdditiveBlending, fog: true });
  scene.add(new THREE.Points(dGeo, dMat));

  /* ---------- post-processing ---------- */
  // antialiasing reale anche con gli effetti (il canvas da solo lo perde dentro al compositore)
  // l'antialiasing serve solo alla scena: si disegna su un bersaglio a parte e gli effetti lavorano su immagini normali
  // (prima ogni effetto pagava 4 campioni per pixel, a parita' di immagine)
  const makeComposer = () => {
    const c = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }));
    if (small()) { c.addPass(new RenderPass(scene, camera)); return c; }
    const ms = new THREE.WebGLRenderTarget(4, 4, msOpt);
    const copy = new ShaderPass({
      uniforms: { tDiffuse: { value: null } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'uniform sampler2D tDiffuse; varying vec2 vUv; void main(){ gl_FragColor = vec4(texture2D(tDiffuse, vUv).rgb, 1.); }',
    });
    const inner = new RenderPass(scene, camera);
    copy.render = (function (base) { return function (r, write, read, dt, mask) { inner.render(r, null, ms, dt, mask); base.call(this, r, read, ms, dt, mask); }; })(copy.render);
    copy.setSize = (w, h) => ms.setSize(w, h);
    copy.needsSwap = false;
    c.addPass(copy);
    return c;
  };
  const composer = makeComposer();
  // soglia alta: brillano solo fiamme, LED e display, non i riflessi del metallo
  const bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), .3, .4, .97);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  // grading cinematografico finale: curva di contrasto, neri freddi, vignetta, grana e leggera aberrazione ai bordi
  const grade = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) }, uGlitch: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `
      uniform sampler2D tDiffuse; uniform float uTime; uniform vec2 uRes; uniform float uGlitch; varying vec2 vUv;
      float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main() {
        vec2 uv = vUv;
        vec2 c = uv - .5; float r2 = dot(c, c);
        vec2 off = c * r2 * .0065;
        // glitch (cambio di modalita'): fasce che slittano a scatti, canali separati, righe di scansione
        if (uGlitch > .001) {
          float t = floor(uTime * 24.);
          float band = floor(uv.y * (8. + 30. * h(vec2(t, 3.))));
          float r = h(vec2(band, t));
          if (r < uGlitch * .7) uv.x += (h(vec2(band * 1.7, t + 1.)) - .5) * .16 * uGlitch;
          off += vec2(.018 * uGlitch * (h(vec2(t, 9.)) - .3), 0.);
        }
        vec3 col = vec3(texture2D(tDiffuse, uv + off).r, texture2D(tDiffuse, uv).g, texture2D(tDiffuse, uv - off).b);
        if (uGlitch > .001) {
          col *= 1. - uGlitch * .35 * step(.5, fract(vUv.y * uRes.y * .25));
          float blk = step(1. - uGlitch * .08, h(floor(vUv * vec2(24., 14.)) + floor(uTime * 20.)));
          col = mix(col, col.bgr * 1.4, blk);
        }
        col = mix(col, col * col * (3. - 2. * col), .32);
        col += vec3(.001, .0015, .003) * (1. - col);   // neri appena freddi: lo sfondo resta grigio asfalto
        col *= 1. - smoothstep(.12, .75, r2) * .55;
        col += (h(vUv * uRes + fract(uTime) * 91.7) - .5) * .028;
        gl_FragColor = vec4(col, 1.);
      }`,
  });
  // liquid glass delle schede prodotto: dentro il rettangolo arrotondato della scheda lo sfondo 3D viene rifratto
  // come da una lastra spessa (bordo convesso che piega la luce verso l'interno), con aberrazione cromatica e
  // una leggerissima smerigliatura. Fino a due schede insieme (durante il passaggio fra un prodotto e l'altro).
  const glass = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uRes: { value: new THREE.Vector2(1, 1) },
      uRect: { value: [new THREE.Vector4(), new THREE.Vector4()] }, uRad: { value: [30, 30] }, uOp: { value: [0, 0] } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `
      uniform sampler2D tDiffuse; uniform vec2 uRes; uniform vec4 uRect[2]; uniform float uRad[2]; uniform float uOp[2]; varying vec2 vUv;
      float sdr(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
      void main() {
        vec3 base = texture2D(tDiffuse, vUv).rgb, col = base;
        vec2 px = vUv * uRes;
        for (int i = 0; i < 2; i++) {
          float op = uOp[i];
          if (op < .01) continue;
          vec2 hb = uRect[i].zw * .5, c = uRect[i].xy + hb, p = px - c;
          float r = uRad[i], d = sdr(p, hb, r);
          if (d > 0.) continue;
          vec2 n = normalize(vec2(sdr(p + vec2(1., 0.), hb, r) - sdr(p - vec2(1., 0.), hb, r), sdr(p + vec2(0., 1.), hb, r) - sdr(p - vec2(0., 1.), hb, r)) + 1e-6);
          float B = min(64., min(hb.x, hb.y) * .3);
          float t = clamp(1. + d / B, 0., 1.), m = t * t * (1.6 - .6 * t);
          // spostamento verso l'interno sul bordo + lieve effetto lente su tutta la lastra
          vec2 off = -n * m * 52. - p * .035;
          vec3 acc = vec3(0.);
          for (int k = 0; k < 6; k++) {
            float a = float(k) * 1.0472 + .4;
            vec2 j = vec2(cos(a), sin(a)) * 2.2;
            acc.r += texture2D(tDiffuse, (px + off * 1.12 + j) / uRes).r;
            acc.g += texture2D(tDiffuse, (px + off + j) / uRes).g;
            acc.b += texture2D(tDiffuse, (px + off * .88 + j) / uRes).b;
          }
          vec3 g = acc / 6.;
          float l = dot(g, vec3(.299, .587, .114));
          g = mix(vec3(l), g, 1.35) * 1.06 + .012;                       // vetro: un po' piu' saturo e luminoso
          g += vec3(.9, .95, 1.) * pow(t, 6.) * .10;                     // luce raccolta dal filo del bordo
          // spessore del vetro: riflesso speculare sul bordo in alto a sinistra, piu' debole in basso a destra, ombra interna leggera
          vec2 L = normalize(vec2(-.55, .83));
          g += vec3(.85, .92, 1.) * (pow(max(dot(n, L), 0.), 2.) * .42 + pow(max(dot(n, -L), 0.), 2.) * .16) * pow(t, 2.5);
          g *= 1. - t * t * .1;
          float aa = clamp(-d, 0., 1.);
          col = mix(col, g, op * aa);
        }
        gl_FragColor = vec4(col, 1.);
      }`,
  });
  composer.addPass(glass);
  composer.addPass(grade);
  // versione leggera degli stessi effetti, usata solo mentre la pagina corre veloce (l'occhio non distingue i dettagli in movimento):
  // cosi' il 3D resta in sincrono con le schede; appena si rallenta torna la piena nitidezza. Grana e bordi finali restano a piena risoluzione
  const LO = .68, composerLo = makeComposer();
  const bloomLo = new UnrealBloomPass(new THREE.Vector2(512, 512), .3, .4, .97), glassLo = new ShaderPass(glass.material);
  composerLo.addPass(bloomLo); composerLo.addPass(new OutputPass()); composerLo.addPass(glassLo); composerLo.addPass(new ShaderPass(grade.material));
  let fast = false, fastAt = -1e9, lastPage = 0, lastPT = 0;
  let glassEls = null;
  const glassRects = () => {
    if (!glassEls) { glassEls = [...document.querySelectorAll('.panel')]; if (!glassEls.length) { glassEls = null; return; } }
    const U = glass.uniforms, list = [];
    const hid = document.body.classList.contains('cfg-on');
    for (const el of glassEls) {
      const o = hid ? 0 : parseFloat(el.style.opacity || '1');
      if (o > .01) list.push([o, el]);
    }
    list.sort((a, b) => b[0] - a[0]);
    glass.enabled = list.length > 0;           // nessuna scheda in vista: il passaggio si salta
    for (let i = 0; i < 2; i++) {
      const it = list[i];
      if (!it) { U.uOp.value[i] = 0; continue; }
      const r = it[1].getBoundingClientRect();
      U.uRect.value[i].set(r.left, innerHeight - r.bottom, r.width, r.height);
      U.uRad.value[i] = it[1]._rad ||= parseFloat(getComputedStyle(it[1]).borderTopLeftRadius) || 30;
      U.uOp.value[i] = it[0];
    }
  };

  function resize() {
    if (glassEls) for (const el of glassEls) el._rad = 0;
    const w = innerWidth, h = innerHeight;
    camera.aspect = w / h; camera.updateProjectionMatrix();
    renderer.setSize(w, h, false); composer.setSize(w, h); composerLo.setPixelRatio(renderer.getPixelRatio() * LO); composerLo.setSize(w, h);
    { const q = renderer.getPixelRatio() / 2; smokeRT.setSize(Math.ceil(w * q), Math.ceil(h * q)); }
    bloom.resolution.set(w / 2, h / 2);
    grade.uniforms.uRes.value.set(w, h);
    glass.uniforms.uRes.value.set(w, h);
  }
  addEventListener('resize', resize);
  resize();

  /* ---------- dove sta ogni oggetto in ogni tappa della storia ---------- */
  // fuori scena: si allontana nel buio rimpicciolendo
  const H = (side = 1) => ({ x: side * 3, y: -.5, z: -22, s: 0, ry: side * 3.6, rx: .5, hid: true });
  function anchors() {
    const vh = 2 * Math.tan(THREE.MathUtils.degToRad(19)) * 9, vw = vh * camera.aspect;
    const wide = camera.aspect > 1.05;
    const sx = wide ? vw * .2 : 0, sy = wide ? -.05 : vh * .19;
    const f = wide ? Math.min(1, vw / 12.5, vh / 6.6) : Math.min(.66, vw / 4.6, vh / 10);
    const A = (x, y, z, s, ry, rx) => ({ x, y, z, s, ry, rx });
    return {
      logo: {
        '-1': wide ? A(vw * .25, .15, -.4, f, -.16, .04) : A(0, -vh * .17, -.6, f * 1.1, -.12, .04),
        0: H(-1), 1: H(-1), 2: H(-1), 3: H(-1), 4: H(-1),
      },
      turbo: {
        '-1': H(1), 0: H(-1), 1: A(sx, sy, 0, .98 * f, -.6, -.14), 2: H(1),
        3: A(sx - (wide ? 1.0 : .55), sy + (wide ? .6 : .45), -.3, .64 * f, -.75, -.16), 4: H(-1),
      },
      bottle: { '-1': H(1), 0: A(sx, sy - .05, 0, .98 * f, 0, 0), 1: H(-1), 2: H(1), 3: H(-1), 4: H(1) },
      wheel: {
        '-1': H(1), 0: H(1), 1: H(1), 2: A(sx, sy, 0, f, -.45, .8),
        3: A(sx + (wide ? .8 : .6), sy - (wide ? .65 : .55), .3, .7 * f, -.5, .85), 4: H(1),
      },
      sx, sy, vw, f, wide,
    };
  }
  const objs = { logo };
  const prods = { bottle, turbo, wheel, bundleT, bundleC };
  const cur = {};
  for (const k of ['logo', 'bottle', 'turbo', 'wheel', 'bundleT', 'bundleC']) cur[k] = { x: 0, y: 0, z: -30, s: .001, ry: 0, rx: 0 };
  const lerpA = (a, b, t) => {
    const r = {};
    for (const k of ['x', 'y', 'z', 's', 'ry', 'rx']) r[k] = a[k] + (b[k] - a[k]) * t;
    r.hid = a.hid && b.hid;
    return r;
  };

  /* ---------- loop ---------- */
  const timer = new THREE.Timer();
  let camLook = 0, glitch = 0, exS = 0;
  let time = 0, wSm = 0, qs = S.q, popT = 1, hidden = false, pops = 0, purges = 0, scrT = 0, ledT = 0;
  let lastMode = -1; const HB = new THREE.Color(), HR = new THREE.Color('#ff2a1c');
  const accent = new THREE.Color(), glowC = new THREE.Color(), flameHot = new THREE.Color(), tmpC = new THREE.Color();
  document.addEventListener('visibilitychange', () => { hidden = document.hidden; if (!hidden) timer.update(); });

  function frame() {
    if (hidden) return;
    timer.update();
    const dt = Math.min(timer.getDelta(), .05); time += dt;
    const k = 1 - Math.exp(-dt * 7);
    const w = Math.max(S.warp, S.boost);
    wSm += (w - wSm) * (1 - Math.exp(-dt * 6));
    qs += (Math.min(4, Math.max(-1, S.q)) - qs) * (1 - Math.exp(-dt * 9));

    // colori: blu <-> fuoco
    accent.copy(COL.blue).lerp(COL.red, S.mode);
    glowC.copy(COL.cyan).lerp(COL.amber, S.mode);
    // ologrammi dello stesso colore dell'interfaccia (blu / rosso)
    if (S.mode !== lastMode) { lastMode = S.mode; HB.set('#3d86ff'); logoU.uCol.value.copy(HB).lerp(HR, S.mode); prodU.uCol.value.copy(HB).lerp(HR, S.mode); car.tint && car.tint(S.mode); }
    rim.color.copy(accent); under.color.copy(accent);
    // con la Skyline in scena si spengono le luci dei prodotti (niente riflessi sui fanali)
    const off = 1 - clamp01(car.mix * 3);
    rim.intensity = 60 * off; under.intensity = 25 * off; spot.intensity = 160 * off;
    dMat.color.set(0xaab4c8).lerp(glowC, .2);
    const wantEnv = S.mode > .5 ? 1 : 0;
    if (wantEnv !== envI) { envI = wantEnv; scene.environment = envs[envI]; }


    // posizione di ogni oggetto lungo la storia (con "pausa" attorno a ogni prodotto)
    const an = anchors();
    // configuratore Antilag aperto: i prodotti si ritirano e compare la Skyline
    const carMix = car.update(dt, time);
    const hideK = 1 - smooth(clamp01(carMix * 2.5));
    const k0 = Math.min(3, Math.floor(qs)), fr = clamp01(qs - k0), g = smooth(clamp01((fr - .18) / .64));
    for (const [name, o] of Object.entries(objs)) {
      const t = lerpA(an[name][k0], an[name][k0 + 1], g);
      const c = cur[name];
      for (const p of ['x', 'y', 'z', 's', 'ry', 'rx']) c[p] += (t[p] - c[p]) * k;
      o.position.set(c.x, c.y, c.z);
      o.scale.setScalar(Math.max(.001, c.s * o.userData.unit * hideK));
      o.visible = !(t.hid && c.s < .14) && hideK > .02;     // fuori scena sparisce prima di diventare una miniatura
    }
    // prodotti: ognuno sta nella sua scheda e scorre con lei (posizione = S.q, gia' fluida grazie a Lenis)
    {
      const qp = Math.min(4, Math.max(-1.2, S.q)), f = an.f, wd = an.wide;
      const vhW = an.vw / camera.aspect;
      // dentro il negozio i prodotti scorrono fra loro; prima e dopo seguono la pagina (che scorre di 1 e 0,75 schermi)
      const qc = Math.min(3, Math.max(0, qp)), pageOff = qp < 0 ? qp : qp > 3 ? (qp - 3) * .75 + (qp - 3) ** 2 * .4 : 0;
      const slot = (i, dx, dy, dz, s, ry, rx) => ({ x: an.sx + dx, y: an.sy + dy - (i - qc) * vhW * 1.35 + pageOff * vhW, z: dz, s, ry, rx });
      prodU.uMid.value = an.sy; prodU.uBand.value = 2.3 * f; prodU.uSoft.value = 2.4 * f; prodU.uTime.value = time;
      const T = {
        bottle: slot(0, 0, -.05, 0, .98 * f, 0, 0),
        turbo: slot(1, 0, 0, 0, .98 * f, -.6, -.14),
        wheel: slot(2, 0, 0, 0, f, -.45, .8),
        bundleT: slot(3, -(wd ? .55 : .55), wd ? .6 : .45, -.3, .64 * f, -.75, -.16),
        bundleC: slot(3, wd ? 1.15 : .6, -(wd ? .65 : .55), .3, .7 * f, -.5, .85),
      };
      for (const [name, o] of Object.entries(prods)) {
        const t = T[name], c = cur[name];
        Object.assign(c, t);
        o.position.set(t.x, t.y, t.z);
        o.scale.setScalar(Math.max(.001, t.s * o.userData.unit * hideK));
        o.visible = Math.abs(t.y - an.sy) < vhW * 1.2 && hideK > .02;
      }
      const bi = (reduced ? 0 : Math.sin(time * .5) * .12) * .8;
      bundleT.rotation.set(T.bundleT.rx - S.my * .2, T.bundleT.ry + S.mx * .35 + bi, 0);
      bundleC.rotation.set(T.bundleC.rx + S.my * .18, T.bundleC.ry + S.mx * .35 + bi * .6, Math.sin(time * .7) * .04);
    }
    // officina: la camera la percorre man mano che si scorre la pagina; la luce segue il prodotto
    bgU.uTime.value = time; bgU.uScroll.value += ((S.page || 0) - bgU.uScroll.value) * (1 - Math.exp(-dt * 4));
    bgU.uMouse.value.set(S.mx, S.my);
    grade.uniforms.uTime.value = time;
    glitch *= Math.exp(-dt * 3.2);
    grade.uniforms.uGlitch.value = glitch > .02 ? glitch * (.55 + .45 * Math.random()) : 0;
    const spx = qs < -.5 ? an.logo['-1'].x : an.sx;
    spot.position.x += (spx - spot.position.x) * k; spot.target.position.x = spot.position.x;
    bgU.uAcc.value.copy(accent);

    const mx = S.mx, my = S.my, idle = reduced ? 0 : Math.sin(time * .5) * .12;

    // logo olografico: compare dal basso (S.assemble, legato all'intro), scorrendo si dissolve dall'alto
    const cl0 = cur.logo, hh = logo.userData.sz.y * logo.scale.y * .5;
    const heroOut = clamp01(S.explode * 1.15);
    const rev = clamp01(S.assemble) * (1 - heroOut);
    logoU.uTop.value = logo.position.y - hh - .3 + (hh * 2 + .6) * rev;
    logoU.uTime.value = time;
    logo.rotation.y = cl0.ry + (reduced ? 0 : Math.sin(time * .4) * .16) + mx * .3 + heroOut * 1.2;
    logo.rotation.x = cl0.rx - my * .15;
    logo.position.y += Math.sin(time * .8) * .06;

    // turbo dell'Antilag: si smonta scorrendo dentro la sezione Antilag e si rimonta uscendo
    // arriva montato (q = 1), si scompone continuando a scorrere, si rimonta uscendo dalla sezione
    const exT = S.turboOpen ? 1 : 0;      // clic sul turbo: si smonta; secondo clic: si rimonta
    exS += (exT - exS) * (1 - Math.exp(-dt * 3.2));
    const ex = exS, E = ex;
    const nP = tParts.length;
    for (const p of tParts) {
      const e = easeInOut(clamp01(E * 1.35 - (p.d / nP) * .35));
      p.o.position.copy(p.off).multiplyScalar(e);
      p.o.rotation.x = p.rot * e; p.o.rotation.z = p.rot * .5 * e;
    }
    const spin = dt * (reduced ? .8 : 4 + wSm * 50);
    if (compWheel) compWheel.rotation.y += spin;
    if (compNut) compNut.rotation.y += spin;
    if (turbWheel) turbWheel.rotation.y -= spin;
    const ct = cur.turbo;
    if (ex > 0) { turbo.scale.multiplyScalar(1 - ex * .36); turbo.position.x += ex * 1.0; }
    turbo.rotation.y = ct.ry + mx * .35 - ex * .65 + idle * (1 - ex);     // smontato: asse di traverso, pezzi in fila orizzontale
    turbo.rotation.x = (ct.rx - my * .2) * (1 - ex);
    turbo.rotation.z = 0;

    const cb = cur.bottle;
    // oscilla mostrando sempre l'etichetta sul fronte
    bottle.rotation.y = cb.ry + (reduced ? 0 : Math.sin(time * .45) * .55) + mx * .35;
    bottle.rotation.z = -.06 + mx * .05;
    bottle.rotation.x = cb.rx + my * .12;

    const cw = cur.wheel;
    wheel.rotation.y = cw.ry + mx * .35 + idle * .6;
    wheel.rotation.x = cw.rx + my * .18;
    wheel.rotation.z = Math.sin(time * .7) * .04;

    // chip: i colori scorrono lungo i profili, ogni 3,6 s un impulso "launch"
    if (wheel.visible && chipGlow) {
      ledT += dt;
      const cyc = (ledT % 3.6) / 3.6, burst = cyc > .82 ? Math.sin((cyc - .82) / .18 * Math.PI) : 0;
      // lampeggio lento (circa 2,6 s): da quasi spento a acceso, senza effetto flash
      const blink = Math.pow(.5 + .5 * Math.sin(time * 2 * Math.PI / 2.6), 2);
      chipGlow.emissiveIntensity = .12 + 1.05 * blink + burst * .5;
    }
    // manometro NOS
    if (bottle.visible) gauge.draw(1000 + Math.sin(time * 1.7) * 40 + (purges ? -120 : 0));

    // fiammate antilag dallo scarico (turbo da solo o nel bundle)
    const near = Math.min(Math.abs(qs - 1), Math.abs(qs - 3));
    if (turbo.visible && !reduced && E < .15 && near < .35) {
      popT -= dt;
      if (popT < 0) { popT = rand(.35, 1.3); emit(em.exhaust, em.exhaustDir, turbo, 22, 6, .6, 0); }
    }
    if (pops > 0 && turbo.visible) { emit(em.exhaust, em.exhaustDir, turbo, 28, 7.5, .9, 0); pops--; }
    // spurgo NOS
    if (purges > 0) purges--;

    flameHot.copy(COL.white).lerp(glowC, .35);
    for (let i = 0; i < PN; i++) {
      const j = i * 3;
      if (pLife[i] <= 0) { pCol[j] = pCol[j + 1] = pCol[j + 2] = 0; continue; }
      pLife[i] -= dt;
      pVel[j] *= .965; pVel[j + 1] = pVel[j + 1] * .965 + dt * (pKind[i] ? .6 : 2); pVel[j + 2] *= .965;
      pPos[j] += pVel[j] * dt; pPos[j + 1] += pVel[j + 1] * dt; pPos[j + 2] += pVel[j + 2] * dt;
      const t = Math.max(0, pLife[i] / pMax[i]);
      if (pKind[i]) tmpC.setRGB(.75, .88, 1).multiplyScalar(t * .5);
      else if (t > .6) tmpC.copy(flameHot).lerp(accent, (1 - t) / .4).multiplyScalar(1.7);
      else tmpC.copy(accent).multiplyScalar(1.7 * t / .6);
      pCol[j] = tmpC.r; pCol[j + 1] = tmpC.g; pCol[j + 2] = tmpC.b;
    }
    pGeo.attributes.position.needsUpdate = true;
    pGeo.attributes.color.needsUpdate = true;

    // polvere
    if (!reduced) {
      for (let i = 0; i < DN; i++) {
        dPos[i * 3 + 1] += dV[i] * dt;
        dPos[i * 3] += Math.sin(time * .4 + i) * dt * .08;
        if (dPos[i * 3 + 1] > 16) { dPos[i * 3 + 1] = -16; dPos[i * 3 + 2] = rand(-80, 4); dPos[i * 3] = rand(-40, 40); }
      }
      dGeo.attributes.position.needsUpdate = true;
    }

    // camera: si allarga appena con la velocità (niente tremolio)
    camera.fov = 38 + wSm * 5;
    camera.updateProjectionMatrix();
    const ck = 1 - Math.exp(-dt * 5);          // stessa morbidezza a qualsiasi frequenza dello schermo
    camera.position.x += (mx * .3 - camera.position.x) * ck;
    camera.position.y += (-my * .18 - camera.position.y) * ck;
    camLook += ((carMix > 0 ? -1.4 * smooth(clamp01(carMix * 2)) : 0) - camLook) * k;
    camera.lookAt(0, camLook, -2);

    bloom.strength = bloomLo.strength = .3 + wSm * .1;
    glassRects();
    camera.updateMatrixWorld(); drawSmoke(carMix > 0);
    glassLo.enabled = glass.enabled;
    (fast ? composerLo : composer).render(dt);
    adapt();
  }

  // risoluzione adattiva: se il computer fatica abbassa un po' i pixel, se e' veloce li rialza
  const maxPR = Math.min(devicePixelRatio || 1, 1.5);
  let pr = maxPR, top = maxPR, slowT = 0, fastT = 0, lastA = 0, upAt = 0;
  function adapt() {
    const now = performance.now(), dt = (now - lastA) / 1000; lastA = now;
    if (dt > .25) return;                      // scheda in secondo piano o caricamento: non e' lentezza
    if (dt > 1 / 45) { slowT += dt; fastT = 0; } else if (dt < 1 / 57) { fastT += dt; slowT = Math.max(0, slowT - dt); }
    let np = pr;
    if (slowT > 1.2) { if (now - upAt < 12000) top = Math.max(.7, pr - .15); np = Math.max(.7, pr - .15); slowT = 0; }   // se rialzare non ha retto, non ci si riprova
    else if (fastT > 4 && pr < top) { np = Math.min(top, pr + .15); fastT = 0; upAt = now; }
    if (np !== pr) { pr = np; renderer.setPixelRatio(pr); composer.setPixelRatio(pr); resize(); }
  }

  // cadenza regolare: oltre i 150 Hz (es. 240) la scena si disegna un frame si' e uno no, sempre con lo stesso passo;
  // nei reclutamenti, dove dietro c'e' solo fumo lento, bastano circa 60 immagini al secondo
  const gaps = []; let tPrev = 0, hz = 60, extra = 0, calmW = 0, eased = -1e9, hold = 0;
  function tick(now) {
    S.n++;
    const gap = now - tPrev; tPrev = now;
    if (gap > 1 && gap < 100) {
      gaps.push(gap);
      if (gaps.length === 90) { gaps.sort((a, b) => a - b); 
        hz = Math.max(hz * .5, 1000 / gaps[22]);
        // scheda video occupata (es. un gioco aperto): se troppi frame saltano, la scena 3D passa a un ritmo piu' basso ma costante
        const late = gaps.filter(g => g > 1600 / hz).length / 90, base = hz > 150 ? 2 : 1, most = Math.max(base, Math.floor(hz / 58));
        if (late > .15) { calmW = 0; if (extra < most - base) { extra++; if (now - eased < 15000) hold = now + 60000; } }
        else if (late < .04 && extra && ++calmW > 8 && now > hold) { extra--; calmW = 0; eased = now; }
        S.step = Math.min(most, base + extra); gaps.length = 0;
      }
    }
    // scorrimento veloce (oltre circa mezzo schermo al secondo)
    const pg = S.page * (S.maxY || 1), v = Math.abs(pg - lastPage) / Math.max(1, now - lastPT) * 1000; lastPage = pg; lastPT = now;
    if (v > innerHeight * .5) fastAt = now;
    fast = now - fastAt < 140;
    const calm = S.q > 3.98 && qs > 3.95 && car.mix === 0 && glitch < .02 && (S.mode === 0 || S.mode === 1);
    const every = fast ? (hz > 150 && extra ? 2 : 1) : calm ? Math.max(S.step, S.step * Math.floor(hz / 58 / S.step)) : S.step;
    if (S.n % every === 0) frame();
  }

  // riflessi dell'officina e shader pronti PRIMA di mostrare il sito: niente scatti dopo

  const prodRoots = [bottle, turbo, wheel, logo];
  try { for (const o of prodRoots) await warm(o, []); } catch (e) { console.warn('Preparazione shader', e); }
  onProgress(1);
  for (const f of [true, false]) { fast = f; frame(); }        // tutti i passaggi provati una volta dietro al preloader
  live = true;
  renderer.setAnimationLoop(tick);
  // la Skyline si carica a intro finita, quando il browser e' libero (l'intro non deve rallentare)
  setTimeout(() => (window.requestIdleCallback || (f => setTimeout(f, 1)))(() => car.load(), { timeout: 3000 }), 9000);

  const pickRay = new THREE.Raycaster(), pickV = new THREE.Vector2(), tipV = new THREE.Vector3(), pickR = new THREE.Ray(), pickM = new THREE.Matrix4();
  let pickBoxes = null;
  return {
    S,
    pop() { pops = 4; },
    carShow(v) { car.show(v); },
    carCfg(o) { car.setCfg(o); },
    carBurst() { car.burst(); },
    purge() { purges = 10; },
    glitch() { glitch = 1; },
    // punto sullo schermo in alto a destra del prodotto a riposo (per la telemetria, ferma)
    productAnchor() {
      const an = anchors();
      tipV.set(an.sx + 2.0 * an.f, an.sy + 1.75 * an.f, 0).project(camera);
      return { x: (tipV.x * .5 + .5) * innerWidth, y: (-tipV.y * .5 + .5) * innerHeight };
    },
    // punto sullo schermo appena sotto al turbo, per la scritta "Clicca per smontare"
    turboTip() {
      const c = cur.turbo;
      if (!turbo.visible) return null;
      tipV.set(turbo.position.x, turbo.position.y - 1.8 * c.s, turbo.position.z).project(camera);
      return { x: (tipV.x * .5 + .5) * innerWidth, y: (-tipV.y * .5 + .5) * innerHeight };
    },
    // il puntatore e' sopra il turbo dell'Antilag? (per smontarlo/rimontarlo con un clic)
    // quick = solo per il cursore: prova gli ingombri dei pezzi invece di tutti i triangoli (costava un frame a ogni movimento)
    pickTurbo(x, y, quick) {
      if (!turbo.visible || car.mix > .05 || Math.abs(S.q - 1) > .45) return false;
      pickRay.setFromCamera(pickV.set(x / innerWidth * 2 - 1, -(y / innerHeight) * 2 + 1), camera);
      if (!quick) return pickRay.intersectObject(turbo, true).length > 0;
      if (!pickBoxes) {
        pickBoxes = [];
        turbo.traverse(o => { if (o.isMesh && o.material !== prodHoloMat) { o.geometry.computeBoundingBox(); pickBoxes.push(o); } });
      }
      return pickBoxes.some(o => pickR.copy(pickRay.ray).applyMatrix4(pickM.copy(o.matrixWorld).invert()).intersectsBox(o.geometry.boundingBox));
    },
    // posizione e misura del logo 3D sullo schermo (per il passaggio dall'intro alla pagina)
    logoRect() {
      const a = anchors().logo['-1'], c = cur.logo;
      Object.assign(c, { x: a.x, y: a.y, z: a.z, s: a.s, ry: a.ry, rx: a.rx });
      logo.position.set(a.x, a.y, a.z); logo.scale.setScalar(a.s * logo.userData.unit); logo.rotation.set(a.rx, a.ry, 0);
      camera.updateMatrixWorld(); logo.updateMatrixWorld();
      const p = logo.position.clone().project(camera);
      const p2 = logo.position.clone().add(new THREE.Vector3(logo.userData.sz.x * logo.scale.x * Math.cos(a.ry) / 2, 0, 0)).project(camera);
      return { x: (p.x * .5 + .5) * innerWidth, y: (-p.y * .5 + .5) * innerHeight, w: Math.abs(p2.x - p.x) * innerWidth };
    },
  };
}
