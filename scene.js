/* =========================================================
   SCENA 3D (Three.js) — modelli realistici creati con Blender
   (cartella models/, rigenerabili con blender/build_models.py):
     nos.glb   bombola NOS 3.0
     turbo.glb turbocompressore (Antilag 2.0)
     wheel.glb volante con tasto Launch (Launch Control 2.0)
   Tutto è comandato dallo scroll tramite S.q:
     -1 = hero, 0..3 = i quattro prodotti, 4 = fine pagina
   ========================================================= */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

/* stato condiviso: app.js lo anima con GSAP */
export const S = {
  q: -1,          // posizione nella "storia" (scroll)
  explode: 0,     // vista esplosa del turbo nella hero (0..1)
  assemble: 0,    // 0 = turbo smontato, 1 = montato (intro)
  warp: 0,        // velocità dallo scroll (0..1)
  boost: 0,       // spinta "a comando"
  mode: 0,        // 0 = blu (rintracciabili), 1 = fuoco (non rintracciabili)
  mx: 0, my: 0,   // mouse normalizzato (-1..1)
};

const COL = {
  blue: new THREE.Color('#1f6bff'), cyan: new THREE.Color('#7fb2ff'),
  red: new THREE.Color('#ff4d1a'), amber: new THREE.Color('#ffb36b'),
  paintB: new THREE.Color('#0b2fa8'), paintR: new THREE.Color('#8a0f08'),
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

/* ---------- etichetta della bombola (due ripetizioni attorno) ---------- */
function labelTexture() {
  const T = canvasTex(2048, 1024), x = T.x;
  const draw = () => {
    x.clearRect(0, 0, 2048, 1024);
    for (let k = 0; k < 2; k++) {
      const o = k * 1024, cx = o + 512;
      x.fillStyle = '#06070b'; x.fillRect(o, 0, 1024, 1024);
      // trama sottile
      x.globalAlpha = .06; x.fillStyle = '#7fb2ff';
      for (let i = 0; i < 1024; i += 6) x.fillRect(o + i, 0, 1, 1024);
      x.globalAlpha = 1;
      x.fillStyle = '#1f6bff'; x.fillRect(o, 40, 1024, 14); x.fillRect(o, 970, 1024, 14);
      x.fillStyle = '#c9ced9'; x.fillRect(o, 64, 1024, 3); x.fillRect(o, 957, 1024, 3);
      x.textAlign = 'center'; x.textBaseline = 'middle';
      x.font = `400 300px ${DISPLAY}`;
      x.fillStyle = chromeFill(x, 300, 560); x.fillText('NOS', cx, 430);
      x.font = `400 120px ${DISPLAY}`;
      x.fillStyle = '#2f6bff'; x.fillText('3.0', cx, 650);
      x.font = `500 44px ${MONO}`;
      x.fillStyle = '#8b98bf'; x.fillText("N₂O · NITROUS OXIDE · L'AGENZIA", cx, 790);
      x.fillStyle = '#c9ced9'; x.font = `500 30px ${MONO}`;
      x.fillText('MAX 1100 PSI  //  SEZ.B/01  //  PURGE SYSTEM', cx, 860);
      x.fillStyle = '#1f6bff';
      x.beginPath(); x.moveTo(o + 120, 190); x.lineTo(o + 904, 170); x.lineTo(o + 904, 182); x.lineTo(o + 120, 196); x.fill();
    }
    T.t.needsUpdate = true;
  };
  draw();
  if (document.fonts) document.fonts.ready.then(draw);
  return T.t;
}

/* ---------- quadrante del manometro ---------- */
function gaugeTexture() {
  const T = canvasTex(256, 256), x = T.x;
  let last = -1;
  const draw = p => {
    p = Math.round(p);
    if (p === last) return; last = p;
    x.fillStyle = '#e9edf5'; x.fillRect(0, 0, 256, 256);
    x.save(); x.translate(128, 128);
    const a0 = Math.PI * .75, a1 = Math.PI * 2.25, ang = v => a0 + (a1 - a0) * v / 1600;
    x.lineWidth = 10; x.strokeStyle = '#1f6bff';
    x.beginPath(); x.arc(0, 0, 100, ang(900), ang(1100)); x.stroke();
    x.lineWidth = 8; x.strokeStyle = '#d1281d';
    x.beginPath(); x.arc(0, 0, 100, ang(1300), ang(1600)); x.stroke();
    x.strokeStyle = '#0a0c12'; x.fillStyle = '#0a0c12';
    x.font = `700 20px ${MONO}`; x.textAlign = 'center'; x.textBaseline = 'middle';
    for (let v = 0; v <= 1600; v += 100) {
      const a = ang(v), big = v % 400 === 0;
      x.lineWidth = big ? 4 : 2;
      x.beginPath(); x.moveTo(Math.cos(a) * (big ? 84 : 90), Math.sin(a) * (big ? 84 : 90)); x.lineTo(Math.cos(a) * 104, Math.sin(a) * 104); x.stroke();
      if (big) x.fillText(String(v / 100), Math.cos(a) * 64, Math.sin(a) * 64);
    }
    x.font = `700 16px ${MONO}`; x.fillText('PSI ×100', 0, 44);
    x.fillStyle = '#1f6bff'; x.fillText('N₂O', 0, -40);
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

/* ---------- display del volante ---------- */
function screenTexture() {
  const T = canvasTex(512, 200), x = T.x;
  const draw = (rpm, armed, acc) => {
    x.fillStyle = '#020306'; x.fillRect(0, 0, 512, 200);
    x.fillStyle = acc; x.fillRect(0, 0, 512, 6);
    x.font = `500 22px ${MONO}`; x.fillStyle = '#7f8aa8'; x.textBaseline = 'top';
    x.textAlign = 'left'; x.fillText('LAUNCH CTRL 2.0', 18, 20);
    x.textAlign = 'right'; x.fillText(armed ? 'ARMED' : 'READY', 494, 20);
    x.textAlign = 'center'; x.font = `400 92px ${DISPLAY}`;
    x.fillStyle = armed ? acc : '#eef2ff'; x.fillText(String(rpm), 256, 58);
    x.font = `500 20px ${MONO}`; x.fillStyle = '#7f8aa8'; x.fillText('RPM', 256, 160);
    x.fillStyle = '#1a2030'; x.fillRect(18, 182, 476, 8);
    x.fillStyle = acc; x.fillRect(18, 182, 476 * Math.min(1, rpm / 7000), 8);
    T.t.needsUpdate = true;
  };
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
  panel(10, 3, '#ffffff', 4, [0, 9, 2]);         // softbox in alto
  panel(2.2, 10, '#ffffff', 2.2, [-9, 1, 3]);     // striscia a sinistra
  panel(5, 5, '#ffffff', .9, [4, 2, 10]);        // luce frontale
  panel(1.2, 12, accent, 5, [9, 0, -1]);          // striscia colorata a destra
  panel(14, 1.2, accent, 3.5, [0, -8, -5]);       // riflesso colorato dal basso
  panel(1, 8, accent, 2.5, [-6, 0, -9]);          // controluce
  const tex = pmrem.fromScene(env, .02).texture;
  env.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
  return tex;
}

/* =========================================================== */
export async function initScene(canvas, { reduced = false, onProgress = () => {} } = {}) {
  const small = () => innerWidth < 760;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !small(), powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, small() ? 1.5 : 1.75));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = .92;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);
  scene.fog = new THREE.Fog(0x000000, 13, 34);

  const camera = new THREE.PerspectiveCamera(38, 1, .1, 200);
  camera.position.set(0, 0, 9);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envs = [studio(pmrem, '#1f6bff'), studio(pmrem, '#ff4d1a')];
  scene.environment = envs[0];
  let envI = 0;

  scene.add(new THREE.AmbientLight(0x0a1430, .6));
  const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(4, 6, 7); scene.add(key);
  const rim = new THREE.PointLight(COL.blue.clone(), 60, 30, 2); rim.position.set(-5, 2.5, -3); scene.add(rim);
  const under = new THREE.PointLight(COL.blue.clone(), 25, 20, 2); under.position.set(2, -4, 3); scene.add(under);

  /* ---------- alone luminoso dietro al prodotto ---------- */
  const haloC = document.createElement('canvas'); haloC.width = haloC.height = 256;
  { const g = haloC.getContext('2d'), gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(.35, 'rgba(255,255,255,.25)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 256, 256); }
  const haloM = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(haloC), color: COL.blue.clone(), transparent: true, opacity: .32, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), haloM);
  halo.position.set(0, 0, -9); scene.add(halo);

  /* ---------- caricamento modelli ---------- */
  const loader = new GLTFLoader();
  const prog = [0, 0, 0];
  const load = (url, i) => loader.loadAsync(url, e => { if (e.total) { prog[i] = e.loaded / e.total; onProgress((prog[0] + prog[1] + prog[2]) / 3); } });
  const [gN, gT, gW] = await Promise.all([load('models/nos.glb', 0), load('models/turbo.glb', 1), load('models/wheel.glb', 2)]);
  onProgress(1);

  const mats = {};
  const prep = (root) => root.traverse(o => {
    if (!o.isMesh) return;
    const m = o.material;
    mats[m.name] = m;
    m.envMapIntensity = 1.15;
    if (m.name === 'Cromo') { m.roughness = .05; m.envMapIntensity = 1.3; }
    if (m.name === 'AlluminioLucido') m.envMapIntensity = 1.25;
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
  const bottle = holder(gN, 3.4);
  const turbo = holder(gT, 4.3, Math.PI / 2);
  const wheel = holder(gW, 3.1);
  const byName = (g, n) => g.scene.getObjectByName(n);

  // etichetta, manometro, display e LED
  const labelTex = labelTexture();
  const lab = mats.Label; if (lab) { lab.map = labelTex; lab.color.set(0xffffff); lab.roughness = .38; lab.needsUpdate = true; }
  const gauge = gaugeTexture();
  const gf = mats.GaugeFace; if (gf) { gf.map = gauge.tex; gf.color.set(0xffffff); gf.needsUpdate = true; }
  const scr = screenTexture();
  const sm = mats.Screen; if (sm) { sm.map = scr.tex; sm.emissiveMap = scr.tex; sm.emissive.set(0xffffff); sm.emissiveIntensity = 1.1; sm.color.set(0xffffff); sm.needsUpdate = true; }
  const leds = Array.from({ length: 9 }, (_, i) => mats['LED' + i]).filter(Boolean);
  const launchM = mats.LaunchGlow;
  const paint = mats.VernicePerlata;

  // pezzi del turbo per montaggio e vista esplosa (offset in coordinate glTF: x, z_blender, -y_blender)
  const B = (x, y, z) => new THREE.Vector3(x, z, -y);
  const OFF = { CompWheel: B(0, 0, 2.7), CompHousing: B(0, 0, 1.65), Backplate: B(0, 0, .8), CHRA: B(0, 0, 0), TurbineHousing: B(0, 0, -1.2), TurbineWheel: B(0, 0, -2.4), Downpipe: B(.9, 0, -2.7), Actuator: B(-1.5, 1.2, -.2) };
  const tParts = Object.entries(OFF).map(([n, off], d) => ({ o: byName(gT, n), off, d })).filter(p => p.o);
  const compWheel = byName(gT, 'CompWheel'), turbWheel = byName(gT, 'TurbineWheel');
  const em = { exhaust: byName(gT, 'Exhaust'), exhaustDir: byName(gT, 'ExhaustDir'), purge: byName(gN, 'Purge'), purgeDir: byName(gN, 'PurgeDir') };

  /* ---------- scie di velocità ---------- */
  const NS = small() ? 160 : 300;
  const sMat = new THREE.MeshBasicMaterial({ color: COL.blue.clone(), transparent: true, opacity: .3, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const streaks = new THREE.InstancedMesh(new THREE.BoxGeometry(.015, .015, 1), sMat, NS);
  streaks.frustumCulled = false;
  const sd = [], tint = new THREE.Color();
  for (let i = 0; i < NS; i++) {
    sd.push({ a: rand(0, Math.PI * 2), r: rand(3.5, 15), z: rand(-90, 10), sp: rand(.6, 1.4) });
    tint.setScalar(rand(.2, 1)); streaks.setColorAt(i, tint);
  }
  scene.add(streaks);
  const dummy = new THREE.Object3D();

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
  const dMat = new THREE.PointsMaterial({ size: .05, map: sprite, color: 0x9fbfff, transparent: true, opacity: .45, depthWrite: false, blending: THREE.AdditiveBlending });
  scene.add(new THREE.Points(dGeo, dMat));

  /* ---------- post-processing ---------- */
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), .4, .5, .88);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  function resize() {
    const w = innerWidth, h = innerHeight;
    camera.aspect = w / h; camera.updateProjectionMatrix();
    renderer.setSize(w, h, false); composer.setSize(w, h);
    bloom.resolution.set(w / 2, h / 2);
  }
  addEventListener('resize', resize);
  resize();

  /* ---------- dove sta ogni oggetto in ogni tappa della storia ---------- */
  const H = (side = 1) => ({ x: side * 2.5, y: -1.5, z: -28, s: .5, ry: side * 3.6, rx: .5, hid: true });
  function anchors() {
    const vh = 2 * Math.tan(THREE.MathUtils.degToRad(19)) * 9, vw = vh * camera.aspect;
    const wide = camera.aspect > 1.05;
    const sx = wide ? vw * .23 : 0, sy = wide ? -.05 : vh * .19;
    const f = wide ? Math.min(1, vw / 12.5, vh / 6.6) : Math.min(.66, vw / 4.6, vh / 10);
    const A = (x, y, z, s, ry, rx) => ({ x, y, z, s, ry, rx });
    return {
      turbo: {
        '-1': wide ? A(vw * .2, -.2, 0, 1.08 * f, -.55, -.18) : A(0, -vh * .2, -.6, f * 1.05, -.55, -.18),
        0: H(-1), 1: A(sx, sy, 0, .98 * f, -.6, -.14), 2: H(1),
        3: A(sx - (wide ? 1.0 : .55), sy + (wide ? .6 : .45), -.3, .64 * f, -.75, -.16), 4: H(-1),
      },
      bottle: { '-1': H(1), 0: A(sx, sy - .05, 0, .98 * f, 0, 0), 1: H(-1), 2: H(1), 3: H(-1), 4: H(1) },
      wheel: {
        '-1': H(1), 0: H(1), 1: H(1), 2: A(sx, sy, 0, f, -.35, .04),
        3: A(sx + (wide ? .75 : .6), sy - (wide ? .62 : .55), .3, .66 * f, -.42, .06), 4: H(1),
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
    sMat.color.copy(accent).lerp(glowC, .3);
    sMat.opacity = .14 + wSm * .7;
    rim.color.copy(accent); under.color.copy(accent); haloM.color.copy(accent);
    dMat.color.copy(glowC);
    if (paint) paint.color.copy(COL.paintB).lerp(COL.paintR, S.mode);
    const wantEnv = S.mode > .5 ? 1 : 0;
    if (wantEnv !== envI) { envI = wantEnv; scene.environment = envs[envI]; }

    // scie
    const speed = (reduced ? 2 : 4) + wSm * 130, len = .3 + wSm * 10;
    for (let i = 0; i < NS; i++) {
      const d = sd[i];
      d.z += speed * d.sp * dt;
      if (d.z > 12) { d.z -= 100; d.a = rand(0, Math.PI * 2); }
      dummy.position.set(Math.cos(d.a) * d.r, Math.sin(d.a) * d.r, d.z);
      dummy.scale.set(1, 1, len * d.sp);
      dummy.updateMatrix();
      streaks.setMatrixAt(i, dummy.matrix);
    }
    streaks.instanceMatrix.needsUpdate = true;

    // posizione di ogni oggetto lungo la storia (con "pausa" attorno a ogni prodotto)
    const an = anchors();
    const k0 = Math.min(3, Math.floor(qs)), fr = clamp01(qs - k0), g = smooth(clamp01((fr - .18) / .64));
    for (const [name, o] of Object.entries(objs)) {
      const t = lerpA(an[name][k0], an[name][k0 + 1], g);
      const c = cur[name];
      for (const p of ['x', 'y', 'z', 's', 'ry', 'rx']) c[p] += (t[p] - c[p]) * k;
      o.position.set(c.x, c.y, c.z);
      o.scale.setScalar(Math.max(.001, c.s * o.userData.unit));
      o.visible = !(t.hid && c.z < -24);
    }
    // alone dietro al prodotto attivo
    halo.position.x += ((qs < -.5 ? an.turbo['-1'].x : an.sx) - halo.position.x) * k;
    halo.position.y += ((qs < -.5 ? an.turbo['-1'].y : an.sy) - halo.position.y) * k;
    haloM.opacity = (.11 + Math.sin(time * 1.3) * .02 + wSm * .12) * (1 - clamp01((qs - 3.3) * 2));

    const mx = S.mx, my = S.my, idle = reduced ? 0 : Math.sin(time * .5) * .12;

    // turbo: montaggio (intro) + vista esplosa (hero)
    const ex = S.explode * (1 - clamp01(qs + 1)) * (reduced ? 0 : 1);
    const E = Math.max(1 - S.assemble, ex);
    const nP = tParts.length;
    for (const p of tParts) {
      const e = easeInOut(clamp01(E * 1.35 - (p.d / nP) * .35));
      p.o.position.copy(p.off).multiplyScalar(e);
    }
    const spin = dt * (reduced ? .8 : 4 + wSm * 50);
    if (compWheel) compWheel.rotation.y += spin;
    if (turbWheel) turbWheel.rotation.y -= spin;
    const ct = cur.turbo;
    if (ex > 0) { turbo.scale.multiplyScalar(1 - ex * .22); turbo.position.x += ex * .6; }
    turbo.rotation.y = ct.ry + mx * .35 - ex * .9 + idle;
    turbo.rotation.x = ct.rx - my * .2 + ex * .3;
    turbo.rotation.z = ex * .2;

    const cb = cur.bottle;
    bottle.rotation.y = cb.ry + time * (reduced ? .12 : .35) + mx * .3;
    bottle.rotation.z = -.1 + mx * .08;
    bottle.rotation.x = cb.rx + my * .12;

    const cw = cur.wheel;
    wheel.rotation.y = cw.ry + mx * .35 + idle * .6;
    wheel.rotation.x = cw.rx + my * .18;
    wheel.rotation.z = Math.sin(time * .7) * .04;

    // volante: shift light e display che salgono fino al "LAUNCH"
    if (wheel.visible && leds.length) {
      ledT += dt;
      const cyc = (ledT % 3.6) / 3.6, armed = cyc > .72;
      const rpm = armed ? 4500 : Math.round(900 + smooth(clamp01(cyc / .72)) * 3600);
      const lit = Math.min(9, Math.floor(clamp01((rpm - 900) / 3600) * 9.99));
      leds.forEach((m, i) => {
        if (armed) m.emissive.copy(accent).multiplyScalar(Math.sin(time * 28) > 0 ? 4 : .4);
        else if (i < lit) m.emissive.set(i < 3 ? 0x19ff5a : i < 6 ? 0xffc21a : 0xff2a1a).multiplyScalar(3);
        else m.emissive.setRGB(.02, .02, .03);
      });
      if (launchM) { launchM.emissive.copy(accent); launchM.emissiveIntensity = armed ? 6 : 1.5 + Math.sin(time * 4) * .8; }
      scrT -= dt;
      if (scrT < 0) { scrT = .08; scr.draw(rpm, armed, '#' + accent.getHexString()); }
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
        dPos[i * 3 + 2] += wSm * dt * 30;
        if (dPos[i * 3 + 1] > 10 || dPos[i * 3 + 2] > 8) { dPos[i * 3 + 1] = -10; dPos[i * 3 + 2] = rand(-16, 4); dPos[i * 3] = rand(-16, 16); }
      }
      dGeo.attributes.position.needsUpdate = true;
    }

    // camera: si allarga e trema con la velocità
    camera.fov = 38 + wSm * 22;
    camera.updateProjectionMatrix();
    const shake = reduced ? 0 : wSm * wSm * .05;
    camera.position.x += ((mx * .3 + rand(-shake, shake)) - camera.position.x) * .15;
    camera.position.y += ((-my * .18 + rand(-shake, shake)) - camera.position.y) * .15;
    camera.lookAt(0, 0, -2);

    bloom.strength = .38 + wSm * .45;
    composer.render(dt);
  }
  renderer.setAnimationLoop(frame);

  return {
    S,
    pop() { pops = 4; },
    purge() { purges = 10; },
  };
}
