/* =========================================================
   SCENA 3D (Three.js) — turbo, bombola NOS, semaforo di partenza,
   scie di velocità, fiammate e neve. Tutto generato in codice:
   nessun modello 3D da scaricare.
   app.js la pilota cambiando i valori dentro S.
   ========================================================= */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

/* stato condiviso: app.js lo anima con GSAP */
export const S = {
  state: 'intro', // intro | hero | launch | p0 | p1 | p2 | p3 | crew
  warp: 0,        // velocità dallo scroll (0..1)
  boost: 0,       // spinta "a comando" (partenza, cambio modalità)
  mode: 0,        // 0 = blu (rintracciabili), 1 = fuoco (non rintracciabili)
  lights: 0,      // semaforo: quante colonne rosse accese (0..5)
  go: 0,          // semaforo verde (0..1)
  assemble: 0,    // 0 = turbo smontato, 1 = montato (intro)
  explode: 0,     // vista esplosa del turbo comandata dallo scroll (0..1)
  mx: 0, my: 0,   // mouse normalizzato (-1..1)
};

const COL = {
  blue: new THREE.Color('#1f6bff'), cyan: new THREE.Color('#8fe9ff'),
  red: new THREE.Color('#ff4d1a'), amber: new THREE.Color('#ffb36b'),
  paintB: new THREE.Color('#0a2c9c'), paintR: new THREE.Color('#8a0f08'),
  lampRed: new THREE.Color('#ff1500'), lampGreen: new THREE.Color('#12ff4a'),
  white: new THREE.Color('#ffffff'), bg: new THREE.Color('#030a1c'),
};

const rand = (a, b) => a + Math.random() * (b - a);
const clamp01 = v => Math.min(1, Math.max(0, v));
const easeInOut = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

function spriteTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(.3, 'rgba(255,255,255,.6)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

/* ---------- TURBO: girante del compressore + chiocciola ----------
   ogni pezzo ricorda dove va montato e dove sta nella "vista esplosa" */
function makeTurbo(M) {
  const turbo = new THREE.Group();
  const inner = new THREE.Group();          // asse della girante = Y locale
  inner.rotation.x = Math.PI / 2;           // ...che punta verso la camera
  turbo.add(inner);
  const parts = [];
  const part = (obj, off, spin = 0) => { parts.push({ obj, base: obj.position.clone(), off, spin, d: parts.length }); return obj; };

  const wheel = new THREE.Group();
  inner.add(wheel);
  const hubPts = [[0, .8], [.07, .79], [.12, .7], [.19, .48], [.29, .18], [.45, -.1], [.75, -.26], [1.08, -.31], [1.1, -.4], [0, -.4]]
    .map(([r, y]) => new THREE.Vector2(r, y));
  const hub = new THREE.Mesh(new THREE.LatheGeometry(hubPts, 72), M.chrome);
  wheel.add(hub);
  const nut = new THREE.Mesh(new THREE.CylinderGeometry(.09, .09, .16, 6), M.chrome);
  nut.position.y = .86; wheel.add(nut);
  part(nut, new THREE.Vector3(0, 2.4, 0));

  const bladeGeo = (pts) => {
    const sh = new THREE.Shape();
    sh.moveTo(...pts[0]); sh.lineTo(...pts[1]);
    sh.quadraticCurveTo(...pts[2], ...pts[3]); sh.lineTo(...pts[4]);
    sh.quadraticCurveTo(...pts[5], ...pts[0]);
    const g = new THREE.ExtrudeGeometry(sh, { depth: .034, bevelEnabled: false, curveSegments: 14 });
    g.translate(0, 0, -.017);
    return g;
  };
  const main = bladeGeo([[.12, .72], [.62, .72], [.66, 0], [1.07, -.3], [.75, -.27], [.32, -.02]]);
  const split = bladeGeo([[.31, .16], [.5, .18], [.7, -.1], [1.07, -.3], [.75, -.27], [.45, -.14]]);
  const NB = 11;
  for (let i = 0; i < NB * 2; i++) {
    const piv = new THREE.Object3D();
    piv.rotation.y = i / (NB * 2) * Math.PI * 2;
    const b = new THREE.Mesh(i % 2 ? split : main, M.chrome);
    b.rotation.x = .42;
    piv.add(b); wheel.add(piv);
    // le palette si aprono a raggiera
    part(b, new THREE.Vector3(i % 2 ? 1.5 : 1, .5 + (i % 3) * .35, 0));
  }
  part(wheel, new THREE.Vector3(0, 1.3, 0), 1);

  const glow = new THREE.Mesh(new THREE.TorusGeometry(1.16, .018, 8, 120), M.glow);
  glow.rotation.x = Math.PI / 2; glow.position.y = -.3; inner.add(glow);
  part(glow, new THREE.Vector3(0, .5, 0));
  const lip = new THREE.Mesh(new THREE.TorusGeometry(.74, .06, 16, 80), M.chrome);
  lip.rotation.x = Math.PI / 2; lip.position.y = .78; inner.add(lip);
  part(lip, new THREE.Vector3(0, 3.1, 0));

  const ARC = Math.PI * 1.8, R = 1.48, TUBE = .36;
  const vol = new THREE.Mesh(new THREE.TorusGeometry(R, TUBE, 28, 110, ARC), M.dark);
  vol.rotation.x = Math.PI / 2; vol.position.y = -.32; inner.add(vol);
  part(vol, new THREE.Vector3(0, -.2, 0));
  const end = new THREE.Vector3(R * Math.cos(ARC), -.32, R * Math.sin(ARC));
  const dir = new THREE.Vector3(-Math.sin(ARC), 0, Math.cos(ARC)).normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(TUBE, TUBE * .92, 1.3, 32, 1, true), M.dark);
  pipe.quaternion.copy(q); pipe.position.copy(end).addScaledVector(dir, .65); inner.add(pipe);
  part(pipe, dir.clone().multiplyScalar(1.1));
  const flange = new THREE.Mesh(new THREE.TorusGeometry(TUBE * .95, .06, 12, 40), M.chrome);
  flange.quaternion.copy(q).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2));
  flange.position.copy(end).addScaledVector(dir, 1.3); inner.add(flange);
  part(flange, dir.clone().multiplyScalar(1.8));
  const exhaust = new THREE.Object3D();      // punto da cui escono le fiammate
  exhaust.quaternion.copy(q); exhaust.position.copy(end).addScaledVector(dir, 1.35); inner.add(exhaust);
  part(exhaust, dir.clone().multiplyScalar(1.8));
  const body = new THREE.Mesh(new THREE.CylinderGeometry(.62, .75, .9, 40), M.dark);
  body.position.y = -.95; inner.add(body);
  part(body, new THREE.Vector3(0, -1.9, 0));

  turbo.userData = { wheel, exhaust, parts };
  return turbo;
}

/* ---------- BOMBOLA NOS ---------- */
function makeBottle(M) {
  const g = new THREE.Group();
  const pts = [[0, -1.55], [.48, -1.55], [.56, -1.48], [.6, -1.32], [.6, .8], [.55, 1.02], [.38, 1.24], [.2, 1.36], [.18, 1.56], [0, 1.56]]
    .map(([r, y]) => new THREE.Vector2(r, y));
  g.add(new THREE.Mesh(new THREE.LatheGeometry(pts, 72), M.paint));
  const lab = new THREE.Mesh(new THREE.CylinderGeometry(.606, .606, 1.05, 72, 1, true), M.label);
  lab.position.y = -.25; g.add(lab);
  const valve = new THREE.Mesh(new THREE.CylinderGeometry(.13, .15, .32, 24), M.chrome);
  valve.position.y = 1.7; g.add(valve);
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(.2, .035, 10, 40), M.chrome);
  wheel.rotation.x = Math.PI / 2; wheel.position.y = 1.92; g.add(wheel);
  for (let i = 0; i < 3; i++) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(.4, .03, .03), M.chrome);
    s.position.y = 1.92; s.rotation.y = i / 3 * Math.PI; g.add(s);
  }
  const noz = new THREE.Mesh(new THREE.CylinderGeometry(.05, .06, .34, 16), M.chrome);
  noz.rotation.z = -Math.PI / 2.6; noz.position.set(.2, 1.76, 0); g.add(noz);
  const purge = new THREE.Object3D();
  purge.position.set(.36, 1.84, 0);
  purge.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(.75, .66, 0).normalize());
  g.add(purge);
  g.userData = { purge };
  return g;
}

function labelTexture() {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 512;
  const x = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const draw = () => {
    x.clearRect(0, 0, 2048, 512);
    for (let k = 0; k < 2; k++) {               // due ripetizioni attorno alla bombola
      const o = k * 1024;
      x.fillStyle = '#e9edf5'; x.fillRect(o, 40, 1024, 432);
      x.fillStyle = '#0a1638'; x.fillRect(o, 40, 1024, 26); x.fillRect(o, 446, 1024, 26);
      x.font = '900 190px Unbounded, Arial Black, sans-serif';
      x.textBaseline = 'middle';
      x.fillText('NOS', o + 90, 230);
      x.font = '700 84px Unbounded, Arial Black, sans-serif';
      x.fillText('3.0', o + 600, 196);
      x.font = '600 52px "Chakra Petch", Arial, sans-serif';
      x.fillStyle = '#3557c9';
      x.fillText("N₂O  ·  L'AGENZIA", o + 96, 372);
      x.fillStyle = '#1f6bff';
      x.beginPath(); x.moveTo(o + 780, 300); x.lineTo(o + 1010, 260); x.lineTo(o + 1010, 300); x.lineTo(o + 760, 330); x.fill();
    }
    tex.needsUpdate = true;
  };
  draw();
  if (document.fonts) document.fonts.ready.then(draw);
  return tex;
}

/* ---------- SEMAFORO DI PARTENZA ---------- */
function makeGantry(M) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.3, .42), M.dark));
  const lampGeo = new THREE.CylinderGeometry(.2, .2, .08, 40);
  const bezelGeo = new THREE.TorusGeometry(.215, .035, 10, 40);
  const lamps = [];
  for (let col = 0; col < 5; col++) {
    const mat = new THREE.MeshBasicMaterial({ color: 0x1a0406 });
    for (let row = 0; row < 2; row++) {
      const x = -1.28 + col * .64, y = row ? -.29 : .29;
      const l = new THREE.Mesh(lampGeo, mat);
      l.rotation.x = Math.PI / 2; l.position.set(x, y, .22); g.add(l);
      const b = new THREE.Mesh(bezelGeo, M.dark);
      b.position.set(x, y, .24); g.add(b);
    }
    lamps.push(mat);
  }
  g.userData = { lamps };
  return g;
}

/* =========================================================== */
export function initScene(canvas, { reduced = false } = {}) {
  const small = () => innerWidth < 760;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !small(), powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, small() ? 1.25 : 1.75));
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = .95;

  const scene = new THREE.Scene();
  scene.background = COL.bg.clone();
  scene.fog = new THREE.Fog(COL.bg.clone(), 14, 75);

  const camera = new THREE.PerspectiveCamera(42, 1, .1, 200);
  camera.position.set(0, 0, 9);

  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), .04).texture;
  scene.environmentIntensity = .5;

  scene.add(new THREE.AmbientLight(0x2a3d6b, .5));
  const key = new THREE.DirectionalLight(0xffffff, 1.0); key.position.set(4, 6, 7); scene.add(key);
  const rim = new THREE.PointLight(COL.blue.clone(), 90, 40, 2); rim.position.set(-5, 3, -2); scene.add(rim);
  const fill = new THREE.PointLight(COL.cyan.clone(), 40, 25, 2); fill.position.set(4, -4, 4); scene.add(fill);

  const M = {
    chrome: new THREE.MeshStandardMaterial({ color: 0x9ea6b5, metalness: 1, roughness: .34, envMapIntensity: .75 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x1b2233, metalness: .8, roughness: .42 }),
    paint: new THREE.MeshPhysicalMaterial({ color: COL.paintB.clone(), metalness: .35, roughness: .32, clearcoat: 1, clearcoatRoughness: .08, envMapIntensity: .6 }),
    label: new THREE.MeshStandardMaterial({ map: labelTexture(), color: 0x9aa3b5, transparent: true, roughness: .6, metalness: 0, envMapIntensity: .4 }),
    glow: new THREE.MeshBasicMaterial({ color: COL.blue.clone(), toneMapped: false }),
  };

  const turbo = makeTurbo(M), bottle = makeBottle(M), gantry = makeGantry(M);
  const objs = { turbo, bottle, gantry };
  for (const o of Object.values(objs)) { o.position.set(0, 0, -70); o.scale.setScalar(.001); o.userData.yaw = 0; o.userData.on = false; scene.add(o); }

  /* ---------- scie di velocità: rade e calme da ferme, folli quando acceleri ---------- */
  const NS = small() ? 180 : 340;
  const sMat = new THREE.MeshBasicMaterial({ color: COL.blue.clone(), transparent: true, opacity: .5, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const streaks = new THREE.InstancedMesh(new THREE.BoxGeometry(.02, .02, 1), sMat, NS);
  streaks.frustumCulled = false;
  const sd = [];
  const tint = new THREE.Color();
  for (let i = 0; i < NS; i++) {
    sd.push({ a: rand(0, Math.PI * 2), r: rand(3, 15), z: rand(-90, 10), sp: rand(.6, 1.4) });
    tint.setScalar(rand(.25, 1)); streaks.setColorAt(i, tint);
  }
  scene.add(streaks);
  const dummy = new THREE.Object3D();

  /* ---------- particelle: fiammate antilag + spurgo NOS ---------- */
  const sprite = spriteTexture();
  const PN = small() ? 300 : 600;
  const pPos = new Float32Array(PN * 3), pCol = new Float32Array(PN * 3), pVel = new Float32Array(PN * 3);
  const pLife = new Float32Array(PN), pMax = new Float32Array(PN), pKind = new Uint8Array(PN);
  pPos.fill(999);
  let pHead = 0;
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3).setUsage(THREE.DynamicDrawUsage));
  pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3).setUsage(THREE.DynamicDrawUsage));
  const parts = new THREE.Points(pGeo, new THREE.PointsMaterial({ size: .42, map: sprite, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  parts.frustumCulled = false;
  scene.add(parts);
  const tmpV = new THREE.Vector3(), tmpD = new THREE.Vector3(), tmpQ = new THREE.Quaternion(), tmpS = new THREE.Vector3();
  function emitFrom(obj, n, speed, spread, kind) {
    obj.getWorldPosition(tmpV);
    obj.getWorldQuaternion(tmpQ);
    obj.getWorldScale(tmpS);
    tmpD.set(0, 1, 0).applyQuaternion(tmpQ);
    for (let k = 0; k < n; k++) {
      const i = pHead; pHead = (pHead + 1) % PN;
      pPos[i * 3] = tmpV.x; pPos[i * 3 + 1] = tmpV.y; pPos[i * 3 + 2] = tmpV.z;
      const s = speed * rand(.5, 1.15) * tmpS.x;
      pVel[i * 3] = tmpD.x * s + rand(-spread, spread);
      pVel[i * 3 + 1] = tmpD.y * s + rand(-spread, spread);
      pVel[i * 3 + 2] = tmpD.z * s + rand(-spread, spread);
      pMax[i] = pLife[i] = rand(.25, kind ? .9 : .6);
      pKind[i] = kind;
    }
  }

  /* ---------- neve leggera (Buone Feste) ---------- */
  const SN = small() ? 90 : 180;
  const snPos = new Float32Array(SN * 3), snV = new Float32Array(SN);
  for (let i = 0; i < SN; i++) { snPos[i * 3] = rand(-16, 16); snPos[i * 3 + 1] = rand(-10, 10); snPos[i * 3 + 2] = rand(-14, 6); snV[i] = rand(.25, .7); }
  const snGeo = new THREE.BufferGeometry();
  snGeo.setAttribute('position', new THREE.BufferAttribute(snPos, 3).setUsage(THREE.DynamicDrawUsage));
  const snow = new THREE.Points(snGeo, new THREE.PointsMaterial({ size: .06, map: sprite, color: 0xdfe8ff, transparent: true, opacity: .35, depthWrite: false }));
  scene.add(snow);

  /* ---------- post-processing: bagliore (bloom) ---------- */
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), .5, .45, .9);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  function resize() {
    const w = innerWidth, h = innerHeight;
    camera.aspect = w / h; camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
    composer.setSize(w, h);
    bloom.resolution.set(w / 2, h / 2);
  }
  addEventListener('resize', resize);
  resize();

  /* ---------- dove stanno gli oggetti in ogni "scena" ---------- */
  const HIDE = { p: new THREE.Vector3(0, 0, -70), s: .001 };
  const T = (x, y, z, s) => ({ p: new THREE.Vector3(x, y, z), s });
  function targets(state) {
    const vh = 2 * Math.tan(THREE.MathUtils.degToRad(42) / 2) * 9, vw = vh * camera.aspect;
    const wide = camera.aspect > 1.05;
    // desktop: a destra del testo. telefono: nella metà alta, sopra al testo
    const sx = wide ? vw * .26 : 0, sy = wide ? 0 : vh * .2;
    const fit = wide ? Math.min(1, vw / 13) : Math.min(.8, vw / 6.4, vh / 16);
    const t = { turbo: HIDE, bottle: HIDE, gantry: HIDE };
    switch (state) {
      case 'hero': t.turbo = wide ? T(vw * (.24 - exSm * .13), -.2, -.5 - exSm, 1.05 * fit) : T(0, -vh * .26, -1, fit * 1.1); break;
      case 'launch': {
        // il semaforo si avvicina mentre si accendono le luci, al verde ti passa sopra
        const L = S.lights / 6, gz = S.go * 14;
        t.gantry = T(0, (wide ? vh * .1 : vh * .14) + S.go * 2.5, L * 1.6 + gz, (wide ? 1.25 : fit * 1.4) * (1 + L * .15));
        break;
      }
      case 'p0': t.bottle = T(sx, sy - .15, 0, (wide ? 1.1 : 1) * fit); break;
      case 'p1': t.turbo = T(sx, sy, 0, (wide ? .95 : .85) * fit); break;
      case 'p2': t.gantry = T(sx, sy - (wide ? .2 : 0), 0, (wide ? 1 : .95) * fit); break;
      case 'p3':
        t.turbo = T(sx + (wide ? -.5 : -.9 * fit), sy + (wide ? .9 : .35), 0, (wide ? .75 : .55) * fit);
        t.gantry = T(sx + (wide ? .7 : 1.1 * fit), sy - (wide ? 1.25 : .65), .4, (wide ? .55 : .45) * fit);
        break;
    }
    return t;
  }

  /* ---------- loop ---------- */
  const clock = new THREE.Timer();
  let time = 0, wSm = 0, exSm = 0, popT = 1, hidden = false, pops = 0, purges = 0;
  const accent = new THREE.Color(), glowC = new THREE.Color(), flameHot = new THREE.Color(), tmpC = new THREE.Color();
  const tp = new THREE.Vector3();
  document.addEventListener('visibilitychange', () => { hidden = document.hidden; if (!hidden) clock.update(); });

  function frame() {
    if (hidden) return;
    clock.update();
    const dt = Math.min(clock.getDelta(), .05); time += dt;
    const k = 1 - Math.exp(-dt * 3.4);
    const w = Math.max(S.warp, S.boost);
    wSm += (w - wSm) * (1 - Math.exp(-dt * 6));

    // colori: blu <-> fuoco
    accent.copy(COL.blue).lerp(COL.red, S.mode);
    glowC.copy(COL.cyan).lerp(COL.amber, S.mode);
    sMat.color.copy(accent).lerp(glowC, .35);
    sMat.opacity = .35 + wSm * .65;
    M.glow.color.copy(glowC).multiplyScalar(1.4);
    rim.color.copy(accent); fill.color.copy(glowC);
    M.paint.color.copy(COL.paintB).lerp(COL.paintR, S.mode);

    // scie
    const speed = (reduced ? 2 : 5) + wSm * 130;
    const len = .35 + wSm * 10;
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

    // oggetti verso la loro posizione; chi entra in scena arriva girando
    const tg = targets(S.state);
    for (const [name, o] of Object.entries(objs)) {
      const t = tg[name];
      const on = t !== HIDE;
      if (on && !o.userData.on && !reduced) o.userData.yaw = (Math.random() < .5 ? -1 : 1) * Math.PI * 2;
      if (!on && o.userData.on && o.position.z > 6) o.position.z = -70;   // uscito dietro la camera: sparisce
      o.userData.on = on;
      o.userData.yaw *= Math.exp(-dt * 2.2);
      tp.copy(t.p);
      o.position.lerp(tp, name === 'gantry' && S.state === 'launch' ? 1 - Math.exp(-dt * 7) : k);
      const s = o.scale.x + (t.s - o.scale.x) * k;
      o.scale.setScalar(s);
      o.visible = s > .01;
    }
    const mx = S.mx, my = S.my;

    // turbo: montaggio (intro) e vista esplosa (scroll)
    exSm += ((S.state === 'hero' ? S.explode : 0) - exSm) * (1 - Math.exp(-dt * 5));
    const E = Math.max(1 - S.assemble, exSm);
    const tParts = turbo.userData.parts, nP = tParts.length;
    for (const p of tParts) {
      const e = easeInOut(clamp01(E * 1.35 - (p.d / nP) * .35));
      p.obj.position.copy(p.base).addScaledVector(p.off, e);
    }
    turbo.userData.wheel.rotation.y += dt * (reduced ? .8 : 3.5 + wSm * 45);
    turbo.rotation.y += ((-.5 + mx * .35 - exSm * 1.1 + turbo.userData.yaw) - turbo.rotation.y) * k;
    turbo.rotation.x += ((-.12 - my * .25 + exSm * .35) - turbo.rotation.x) * k;
    turbo.rotation.z += ((exSm * .25) - turbo.rotation.z) * k;

    const bPrev = bottle.userData.yawPrev || 0;
    bottle.rotation.y += dt * (reduced ? .15 : .45) + (bottle.userData.yaw - bPrev);
    bottle.userData.yawPrev = bottle.userData.yaw;
    bottle.rotation.z += ((-.14 + mx * .12) - bottle.rotation.z) * k;
    bottle.rotation.x += ((my * .15) - bottle.rotation.x) * k;
    gantry.rotation.y += ((-.22 + mx * .3 + gantry.userData.yaw) - gantry.rotation.y) * k;
    gantry.rotation.x += ((.05 - my * .15) - gantry.rotation.x) * k;

    // semaforo: in "launch" lo comanda lo scroll, nei prodotti va in loop da solo
    let L = S.lights, G = S.go;
    if (S.state === 'p2' || S.state === 'p3') {
      const c = time % 4.4;
      L = c < 2.5 ? Math.floor(c / .5) + 1 : 0;
      G = c >= 2.5 && c < 3.6 ? 1 : 0;
    }
    const lamps = gantry.userData.lamps;
    for (let j = 0; j < 5; j++) {
      const m = lamps[j];
      if (G > .02) m.color.copy(COL.lampGreen).multiplyScalar(1.6 * G);
      else if (j < Math.floor(L)) m.color.copy(COL.lampRed).multiplyScalar(4.5);
      else m.color.setRGB(.06, .012, .015);
    }

    // fiammate antilag dal tubo del turbo
    if (turbo.visible && !reduced && E < .2) {
      popT -= dt;
      const busy = S.state === 'p1' || S.state === 'p3';
      if (popT < 0) {
        popT = busy ? rand(.25, 1.1) : rand(1.6, 3.4);
        if (turbo.scale.x > .4) emitFrom(turbo.userData.exhaust, busy ? 24 : 14, 5.5, .7, 0);
      }
    }
    if (pops > 0 && turbo.visible) { emitFrom(turbo.userData.exhaust, 30, 7, 1, 0); pops--; }
    // spurgo NOS dalla valvola
    if (bottle.visible && !reduced && bottle.scale.x > .4 && time % 3.4 < .6) emitFrom(bottle.userData.purge, 5, 4.5, .35, 1);
    if (purges > 0 && bottle.visible) { emitFrom(bottle.userData.purge, 14, 6, .5, 1); purges--; }

    // aggiorna particelle
    flameHot.copy(COL.white).lerp(glowC, .35);
    for (let i = 0; i < PN; i++) {
      if (pLife[i] <= 0) { pCol[i * 3] = pCol[i * 3 + 1] = pCol[i * 3 + 2] = 0; continue; }
      pLife[i] -= dt;
      const j = i * 3;
      pVel[j] *= .965; pVel[j + 1] = pVel[j + 1] * .965 + dt * (pKind[i] ? .6 : 2.2); pVel[j + 2] *= .965;
      pPos[j] += pVel[j] * dt; pPos[j + 1] += pVel[j + 1] * dt; pPos[j + 2] += pVel[j + 2] * dt;
      const t = Math.max(0, pLife[i] / pMax[i]);
      if (pKind[i]) tmpC.setRGB(.75, .9, 1).multiplyScalar(t * .55);          // nebbia bianca di N₂O
      else if (t > .6) tmpC.copy(flameHot).lerp(accent, (1 - t) / .4).multiplyScalar(1.6);
      else tmpC.copy(accent).multiplyScalar(1.6 * t / .6);
      pCol[j] = tmpC.r; pCol[j + 1] = tmpC.g; pCol[j + 2] = tmpC.b;
    }
    pGeo.attributes.position.needsUpdate = true;
    pGeo.attributes.color.needsUpdate = true;

    // neve
    if (!reduced) {
      for (let i = 0; i < SN; i++) {
        snPos[i * 3 + 1] -= snV[i] * dt;
        snPos[i * 3] += Math.sin(time * .6 + i) * dt * .15;
        snPos[i * 3 + 2] += wSm * dt * 30;
        if (snPos[i * 3 + 1] < -10 || snPos[i * 3 + 2] > 8) { snPos[i * 3 + 1] = 10; snPos[i * 3 + 2] = rand(-14, 4); snPos[i * 3] = rand(-16, 16); }
      }
      snGeo.attributes.position.needsUpdate = true;
    }

    // camera: si allarga e trema con la velocità
    camera.fov = 42 + wSm * 26;
    camera.updateProjectionMatrix();
    const shake = reduced ? 0 : wSm * wSm * .06;
    camera.position.x += ((mx * .35 + rand(-shake, shake)) - camera.position.x) * .2;
    camera.position.y += ((-my * .2 + rand(-shake, shake)) - camera.position.y) * .2;
    camera.lookAt(0, 0, -2);

    bloom.strength = .45 + wSm * .5;
    composer.render(dt);
  }
  renderer.setAnimationLoop(frame);

  return {
    S,
    pop() { pops = 4; },
    purge() { purges = 10; },
  };
}
