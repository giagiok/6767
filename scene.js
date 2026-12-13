/* =========================================================
   SCENA 3D (Three.js) — modelli realistici creati con Blender
   (cartella models/, rigenerabili con blender/build_models.py):
     nos.glb   bombola NOS 3.0
     turbo.glb turbocompressore (Antilag 2.0)
     chip.glb  chip a strati luminosi col logo (Launch Control 2.0)
     garage.glb officina in penombra che fa da sfondo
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
import { makeCar } from './car.js';

/* stato condiviso: app.js lo anima con GSAP */
export const S = {
  q: -1,          // posizione nella "storia" (scroll)
  explode: 0,     // vista esplosa del turbo nella hero (0..1)
  assemble: 0,    // 0 = turbo smontato, 1 = montato (intro)
  warp: 0,        // velocità dallo scroll (0..1)
  boost: 0,       // spinta "a comando"
  mode: 0,        // 0 = blu (rintracciabili), 1 = fuoco (non rintracciabili)
  page: 0,        // avanzamento della pagina (0..1): l'officina scorre
  mx: 0, my: 0,   // mouse normalizzato (-1..1)
};

const COL = {
  blue: new THREE.Color('#1f6bff'), cyan: new THREE.Color('#7fb2ff'),
  red: new THREE.Color('#ff4d1a'), amber: new THREE.Color('#ffb36b'),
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
  scene.background = new THREE.Color(0x000000);
  scene.fog = new THREE.Fog(0x04060b, 20, 100);

  const camera = new THREE.PerspectiveCamera(38, 1, .1, 200);
  camera.position.set(0, 0, 9);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envs = [studio(pmrem, '#1f6bff'), studio(pmrem, '#ff4d1a')];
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
  // la Skyline del configuratore parte subito in parallelo (non blocca l'intro)
  const car = makeCar({ scene, camera, renderer, loader, floorY: FLOOR, small: small() });
  const files = ['nos', 'turbo', 'chip', 'garage'], prog = files.map(() => 0);
  const load = (n, i) => loader.loadAsync(`models/${n}.glb`, e => { if (e.total) { prog[i] = e.loaded / e.total; onProgress(prog.reduce((a, b) => a + b) / files.length * .9); } });
  const [gN, gT, gC, gG] = await Promise.all(files.map(load));

  /* ---------- officina in penombra (1 m = 2 unità, pavimento a y = -6) ---------- */
  const garage = gG.scene;
  garage.scale.setScalar(2); garage.position.y = FLOOR;
  scene.add(garage);
  const logoTex = new THREE.TextureLoader().load('agenzia-nobg.png', t => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.needsUpdate = true; });
  logoTex.flipY = false;
  const gm = {};
  garage.traverse(o => {
    if (!o.isMesh) return;
    const m = o.material; gm[m.name] = m;
    o.matrixAutoUpdate = false; o.updateMatrix();
  });
  if (gm.G_Logo) Object.assign(gm.G_Logo, { map: logoTex, emissiveMap: logoTex, alphaTest: .35, transparent: true, emissiveIntensity: 1.6 }), gm.G_Logo.emissive.set(0xffffff), gm.G_Logo.needsUpdate = true;
  if (gm.G_LuceBianca) gm.G_LuceBianca.emissiveIntensity = .35;
  if (gm.G_LuceCalda) gm.G_LuceCalda.emissiveIntensity = .9;
  const neonM = gm.G_NeonBlu;
  if (neonM) neonM.emissiveIntensity = .55;
  const floorM = gm.G_Pavimento;
  if (floorM && floorM.map) { floorM.map.wrapS = floorM.map.wrapT = THREE.RepeatWrapping; floorM.map.anisotropy = 8; floorM.map.needsUpdate = true; }
  if (floorM && floorM.roughnessMap) { floorM.roughnessMap.wrapS = floorM.roughnessMap.wrapT = THREE.RepeatWrapping; floorM.roughnessMap.needsUpdate = true; }

  // luce "cotta" in Blender (lightmap): ombre morbide e rimbalzi reali a costo zero
  try {
    const [lmTex, lmInfo] = await Promise.all([
      new THREE.TextureLoader().loadAsync('models/garage_light.jpg'),
      fetch('models/garage_light.json').then(r => r.json()).catch(() => ({ scale: 6 })),
    ]);
    lmTex.flipY = false; lmTex.colorSpace = THREE.SRGBColorSpace; lmTex.channel = 1; lmTex.anisotropy = 4;
    for (const m of Object.values(gm)) {
      if (m === gm.G_Logo) continue;
      m.lightMap = lmTex; m.lightMapIntensity = Math.min(3, lmInfo.scale * .1); m.needsUpdate = true;
    }
  } catch (e) { console.warn('lightmap non disponibile', e); }

  // nebbia cinematografica lungo l'officina: 70 banchi di nebbia in UNA sola chiamata di disegno,
  // animati sulla GPU (nessun costo per il processore)
  const hazeTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const x = c.getContext('2d');
    for (let i = 0; i < 90; i++) {
      const a = Math.random() * 6.28, d = Math.random() * 80, px = 128 + Math.cos(a) * d, py = 128 + Math.sin(a) * d, r = 20 + Math.random() * 55;
      const g = x.createRadialGradient(px, py, 0, px, py, r);
      g.addColorStop(0, 'rgba(255,255,255,.14)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.fillRect(0, 0, 256, 256);
    }
    return new THREE.CanvasTexture(c);
  })();
  const fogU = { uTex: { value: hazeTex }, uTime: { value: 0 }, uCol: { value: new THREE.Color('#cfd8e8') }, uOp: { value: .028 }, uScale: { value: 2 } };
  const fogM = new THREE.ShaderMaterial({
    uniforms: fogU, transparent: true, depthWrite: false,
    vertexShader: `
      attribute float aBright; attribute float aSeed;
      uniform float uTime; uniform float uScale;
      varying vec2 vUv; varying float vB; varying float vFade; varying float vSeed;
      void main() {
        vUv = uv; vB = aBright; vSeed = aSeed;
        vec4 c = instanceMatrix * vec4(0., 0., 0., 1.);
        c.x += sin(uTime * .045 + aSeed * 6.) * .9;
        c.y += sin(uTime * .06 + aSeed * 3.) * .12;
        vec4 mv = modelViewMatrix * c;
        mv.xy += position.xy * length(instanceMatrix[0].xyz) * uScale;
        vFade = smoothstep(2.5, 14., -mv.z) * (1. - smoothstep(70., 120., -mv.z));
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform sampler2D uTex; uniform float uTime; uniform vec3 uCol; uniform float uOp;
      varying vec2 vUv; varying float vB; varying float vFade; varying float vSeed;
      void main() {
        vec2 p = vUv - .5;
        float a = smoothstep(.5, .08, length(p));
        vec2 q = .18 + vUv * .64 + vec2(sin(uTime * .03 + vSeed) , cos(uTime * .02 + vSeed * 2.)) * .08;
        float n = texture2D(uTex, q).a * 2.4;
        float d = a * n * vB * vFade * uOp;
        if (d < .002) discard;
        gl_FragColor = vec4(uCol * (.75 + vB * .5), d);
      }`,
  });
  const NF = small() ? 40 : 70;
  const fogMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), fogM, NF);
  const fB = new Float32Array(NF), fS = new Float32Array(NF), dm = new THREE.Object3D();
  for (let i = 0; i < NF; i++) {
    const ground = i < NF * .35;                      // una parte resta bassa, a filo pavimento
    const yb = rand(-6, 56);
    dm.position.set(rand(-9.5, 9.5), ground ? rand(.15, .6) : rand(.9, 4.2), -yb);
    dm.scale.setScalar(ground ? rand(7, 13) : rand(5, 10));
    dm.updateMatrix(); fogMesh.setMatrixAt(i, dm.matrix);
    const nearLamp = Math.abs(((yb - 4) % 8 + 8) % 8 - 0) < 2.2;
    fB[i] = (ground ? .8 : .55) * (nearLamp ? 1.45 : 1) * rand(.7, 1.15); fS[i] = rand(0, 10);
  }
  fogMesh.geometry.setAttribute('aBright', new THREE.InstancedBufferAttribute(fB, 1));
  fogMesh.geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(fS, 1));
  fogMesh.frustumCulled = false; fogMesh.renderOrder = 5;
  garage.add(fogMesh);
  const shaftTex = (() => {
    const c = document.createElement('canvas'); c.width = 4; c.height = 128;
    const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, 'rgba(255,240,220,.0)'); g.addColorStop(.12, 'rgba(255,240,220,.9)'); g.addColorStop(1, 'rgba(255,240,220,0)');
    x.fillStyle = g; x.fillRect(0, 0, 4, 128);
    return new THREE.CanvasTexture(c);
  })();
  const shaftM = new THREE.MeshBasicMaterial({ map: shaftTex, color: 0xffe2bf, transparent: true, opacity: .006, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.FrontSide, fog: true });
  const shaftG = new THREE.ConeGeometry(1.5, 4.6, 24, 1, true); shaftG.translate(0, -2.3, 0);
  for (let y = 4; y < 56; y += 8) for (const x of [-5.5, 0, 5.5]) {
    if (!(x === 0 || y % 16 === 4)) continue;
    const m = new THREE.Mesh(shaftG, shaftM);
    m.position.set(x, 4.8, -y); garage.add(m);       // coordinate locali glTF del garage (z = -y Blender)
  }

  // riflessi "cotti" una volta sola (niente specchio ricalcolato a ogni fotogramma)
  const cubeRT = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType });
  const cubeCam = new THREE.CubeCamera(.1, 200, cubeRT);
  cubeCam.position.set(0, FLOOR + 3, -14);
  scene.add(cubeCam);
  const bakeGarageEnv = () => {
    const prevEnv = scene.environment; scene.environment = null;
    cubeCam.update(renderer, scene);
    scene.environment = prevEnv;
    for (const m of Object.values(gm)) { m.envMap = cubeRT.texture; m.envMapIntensity = m === floorM ? 1.25 : .5; m.needsUpdate = true; }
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
    [[0, '#0f2cff'], [.3, '#1f5bff'], [.55, '#4aa6ff'], [.8, '#8fdcff'], [1, '#0f2cff']].forEach(([o, col]) => g.addColorStop(o, col));
    x.fillStyle = g; x.fillRect(0, 0, 256, 4);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.flipY = false;
    return t;
  })();
  if (chipGlow) {
    chipGlow.map = glowTex; chipGlow.emissiveMap = glowTex;
    chipGlow.emissive.set(0xffffff); chipGlow.emissiveIntensity = 2; chipGlow.toneMapped = false; chipGlow.needsUpdate = true;
  }

  // pezzi del turbo per montaggio e vista esplosa (offset in coordinate glTF: x, z_blender, -y_blender)
  const B = (x, y, z) => new THREE.Vector3(x, z, -y);
  const OFF = [
    ['CompNut', B(0, 0, 4.7), 0], ['CompWheel', B(0, 0, 3.8), .25], ['IntakeCover', B(0, .15, 2.85), -.12], ['CompBolts', B(0, 0, 2.15), 0],
    ['CompVolute', B(0, -.1, 1.45), .08], ['Backplate', B(0, 0, .75), 0], ['Seal', B(0, 0, .3), 0], ['CHRA', B(0, 0, 0), 0],
    ['OilLines', B(0, 1.4, .25), .2], ['HeatShield', B(0, 0, -.8), 0], ['TurbineHousing', B(0, -.15, -1.7), -.1], ['VBand', B(.2, .4, -2.5), .3],
    ['Downpipe', B(1.1, -.2, -3.3), .15], ['TurbineShaft', B(0, 0, -4.6), 0], ['Actuator', B(-1.8, 1.6, -.2), -.25],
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
  const DN = small() ? 120 : 260;
  const dPos = new Float32Array(DN * 3), dV = new Float32Array(DN);
  for (let i = 0; i < DN; i++) { dPos[i * 3] = rand(-16, 16); dPos[i * 3 + 1] = rand(-10, 10); dPos[i * 3 + 2] = rand(-16, 6); dV[i] = rand(.05, .22); }
  const dGeo = new THREE.BufferGeometry();
  dGeo.setAttribute('position', new THREE.BufferAttribute(dPos, 3).setUsage(THREE.DynamicDrawUsage));
  const dMat = new THREE.PointsMaterial({ size: .04, map: sprite, color: 0x9fbfff, transparent: true, opacity: .18, depthWrite: false, blending: THREE.AdditiveBlending });
  scene.add(new THREE.Points(dGeo, dMat));

  /* ---------- post-processing ---------- */
  // antialiasing reale anche con gli effetti (il canvas da solo lo perde dentro al compositore)
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(innerWidth, innerHeight, { samples: small() ? 0 : 4, type: THREE.HalfFloatType }));
  composer.addPass(new RenderPass(scene, camera));
  // soglia alta: brillano solo fiamme, LED e display, non i riflessi del metallo
  const bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), .3, .4, .97);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  // grading cinematografico finale: curva di contrasto, neri freddi, vignetta, grana e leggera aberrazione ai bordi
  const grade = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `
      uniform sampler2D tDiffuse; uniform float uTime; uniform vec2 uRes; varying vec2 vUv;
      float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main() {
        vec2 c = vUv - .5; float r2 = dot(c, c);
        vec2 off = c * r2 * .0065;
        vec3 col = vec3(texture2D(tDiffuse, vUv + off).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - off).b);
        col = mix(col, col * col * (3. - 2. * col), .32);
        col += vec3(0., .003, .01) * (1. - col);
        col *= 1. - smoothstep(.12, .75, r2) * .55;
        col += (h(vUv * uRes + fract(uTime) * 91.7) - .5) * .028;
        gl_FragColor = vec4(col, 1.);
      }`,
  });
  composer.addPass(grade);

  function resize() {
    const w = innerWidth, h = innerHeight;
    camera.aspect = w / h; camera.updateProjectionMatrix();
    renderer.setSize(w, h, false); composer.setSize(w, h);
    bloom.resolution.set(w / 2, h / 2);
    grade.uniforms.uRes.value.set(w, h);
  }
  addEventListener('resize', resize);
  resize();

  /* ---------- dove sta ogni oggetto in ogni tappa della storia ---------- */
  // fuori scena: si allontana nella penombra del garage rimpicciolendo
  const H = (side = 1) => ({ x: side * 3, y: -.5, z: -22, s: .03, ry: side * 3.6, rx: .5, hid: true });
  function anchors() {
    const vh = 2 * Math.tan(THREE.MathUtils.degToRad(19)) * 9, vw = vh * camera.aspect;
    const wide = camera.aspect > 1.05;
    const sx = wide ? vw * .23 : 0, sy = wide ? -.05 : vh * .19;
    const f = wide ? Math.min(1, vw / 12.5, vh / 6.6) : Math.min(.66, vw / 4.6, vh / 10);
    const A = (x, y, z, s, ry, rx) => ({ x, y, z, s, ry, rx });
    return {
      turbo: {
        '-1': wide ? A(vw * .27, -.3, -.5, .95 * f, -.55, -.18) : A(0, -vh * .2, -.6, f * 1.05, -.55, -.18),
        0: H(-1), 1: A(sx, sy, 0, .98 * f, -.6, -.14), 2: H(1),
        3: A(sx - (wide ? 1.0 : .55), sy + (wide ? .6 : .45), -.3, .64 * f, -.75, -.16), 4: H(-1),
      },
      bottle: { '-1': H(1), 0: A(sx, sy - .05, 0, .98 * f, 0, 0), 1: H(-1), 2: H(1), 3: H(-1), 4: H(1) },
      wheel: {
        '-1': H(1), 0: H(1), 1: H(1), 2: A(sx, sy, 0, f, -.45, .8),
        3: A(sx + (wide ? .8 : .6), sy - (wide ? .65 : .55), .3, .7 * f, -.5, .85), 4: H(1),
      },
      sx, sy,
    };
  }
  const objs = { turbo, bottle, wheel };
  const cur = {};
  for (const k in objs) cur[k] = { x: 0, y: 0, z: -30, s: .001, ry: 0, rx: 0 };
  const lerpA = (a, b, t) => {
    const r = {};
    for (const k of ['x', 'y', 'z', 's', 'ry', 'rx']) r[k] = a[k] + (b[k] - a[k]) * t;
    r.hid = a.hid && b.hid;
    return r;
  };

  /* ---------- loop ---------- */
  const timer = new THREE.Timer();
  let camLook = 0;
  let time = 0, wSm = 0, qs = S.q, popT = 1, hidden = false, pops = 0, purges = 0, scrT = 0, ledT = 0;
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
    rim.color.copy(accent); under.color.copy(accent);
    // con la Skyline in scena si spengono le luci dei prodotti (niente riflessi sui fanali)
    const off = 1 - clamp01(car.mix * 3);
    rim.intensity = 60 * off; under.intensity = 25 * off; spot.intensity = 160 * off;
    dMat.color.copy(glowC);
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
      o.visible = !(t.hid && c.s < .06) && hideK > .02;
    }
    // officina: la camera la percorre man mano che si scorre la pagina; la luce segue il prodotto
    garage.position.z += ((S.page || 0) * 78 - garage.position.z) * (1 - Math.exp(-dt * 4));
    fogU.uTime.value = time;
    grade.uniforms.uTime.value = time;
    const spx = qs < -.5 ? an.turbo['-1'].x : an.sx;
    spot.position.x += (spx - spot.position.x) * k; spot.target.position.x = spot.position.x;
    if (neonM) neonM.emissive.copy(accent);

    const mx = S.mx, my = S.my, idle = reduced ? 0 : Math.sin(time * .5) * .12;

    // turbo: montaggio (intro) + vista esplosa (hero)
    const ex = S.explode * (1 - clamp01(qs + 1)) * (reduced ? 0 : 1);
    const E = Math.max(1 - S.assemble, ex);
    const spread = ex >= 1 - S.assemble ? 1 : .45;      // il montaggio iniziale parte da pezzi meno sparpagliati
    const nP = tParts.length;
    for (const p of tParts) {
      const e = easeInOut(clamp01(E * 1.35 - (p.d / nP) * .35));
      p.o.position.copy(p.off).multiplyScalar(e * spread);
      p.o.rotation.x = p.rot * e * spread; p.o.rotation.z = p.rot * .5 * e * spread;
    }
    const spin = dt * (reduced ? .8 : 4 + wSm * 50);
    if (compWheel) compWheel.rotation.y += spin;
    if (compNut) compNut.rotation.y += spin;
    if (turbWheel) turbWheel.rotation.y -= spin;
    const ct = cur.turbo;
    if (ex > 0) { turbo.scale.multiplyScalar(1 - ex * .34); turbo.position.x += ex * .4; }
    turbo.rotation.y = ct.ry + mx * .35 - ex * .9 + idle;
    turbo.rotation.x = ct.rx - my * .2 + ex * .3;
    turbo.rotation.z = ex * .2;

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
      glowTex.offset.x = (glowTex.offset.x + dt * (reduced ? .02 : .12 + burst * .8)) % 1;
      chipGlow.emissiveIntensity = 1.6 + Math.sin(time * 2.2) * .25 + burst * 2.4;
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
    if (bottle.visible && !reduced && Math.abs(qs) < .35 && time % 3.4 < .6) emit(em.purge, em.purgeDir, bottle, 5, 4.5, .35, 1);
    if (purges > 0 && bottle.visible) { emit(em.purge, em.purgeDir, bottle, 14, 6, .5, 1); purges--; }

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
        if (dPos[i * 3 + 1] > 10) { dPos[i * 3 + 1] = -10; dPos[i * 3 + 2] = rand(-16, 4); dPos[i * 3] = rand(-16, 16); }
      }
      dGeo.attributes.position.needsUpdate = true;
    }

    // camera: si allarga appena con la velocità (niente tremolio)
    camera.fov = 38 + wSm * 5;
    camera.updateProjectionMatrix();
    camera.position.x += (mx * .3 - camera.position.x) * .08;
    camera.position.y += (-my * .18 - camera.position.y) * .08;
    camLook += ((carMix > 0 ? -1.4 * smooth(clamp01(carMix * 2)) : 0) - camLook) * k;
    camera.lookAt(0, camLook, -2);

    bloom.strength = .3 + wSm * .1;
    composer.render(dt);
    adapt(dt);
  }

  // risoluzione adattiva: se il computer fatica abbassa un po' i pixel, se e' veloce li rialza
  const maxPR = Math.min(devicePixelRatio || 1, 1.5);
  let pr = maxPR, slowT = 0, fastT = 0;
  function adapt(dt) {
    if (dt > 1 / 42) { slowT += dt; fastT = 0; } else if (dt < 1 / 57) { fastT += dt; slowT = 0; } else { slowT = fastT = 0; }
    let np = pr;
    if (slowT > 1.2) { np = Math.max(.7, pr - .15); slowT = 0; }
    else if (fastT > 4 && pr < maxPR) { np = Math.min(maxPR, pr + .1); fastT = 0; }
    if (np !== pr) { pr = np; renderer.setPixelRatio(pr); composer.setPixelRatio(pr); resize(); }
  }

  // riflessi dell'officina e shader pronti PRIMA di mostrare il sito: niente scatti dopo
  bakeGarageEnv();
  try { await Promise.race([renderer.compileAsync(scene, camera), new Promise(r => setTimeout(r, 5000))]); } catch (e) { renderer.compile(scene, camera); }
  onProgress(1);
  renderer.setAnimationLoop(frame);
  // la Skyline si carica a intro finita, quando il browser e' libero (l'intro non deve rallentare)
  setTimeout(() => (window.requestIdleCallback || (f => setTimeout(f, 1)))(() => car.load(), { timeout: 3000 }), 4200);

  return {
    S,
    pop() { pops = 4; },
    carShow(v) { car.show(v); },
    carCfg(o) { car.setCfg(o); },
    carBurst() { car.burst(); },
    purge() { purges = 10; },
  };
}