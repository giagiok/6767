/* =========================================================
   AUTO DEI RECLUTAMENTI: Koenigsegg Agera in 3D al posto della foto
   - models/agera.glb (da "Koenigsegg Agera.blend", blender/export_agera.py)
   - la camera e' quella della foto originale (ricavata dai punti corrispondenti): a riposo l'inquadratura coincide,
     con la mezzeria dell'auto sul bordo destro della pagina
   - segue appena il mouse, si puo' trascinare per girarla e poi torna in posa
   ========================================================= */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

const V = '20261226a';
// camera della foto, in frazioni della larghezza del riquadro .crew-car
const CAM = { y: 1.33695, z: 6.4085, pitch: .159451, f: 6.01256, px: 1.006, py: .67363 };
const FLOOR = .078;                                   // piano del riflesso, appena sotto allo splitter
const LENS = new THREE.Vector3(-.599, .488, 1.505);   // proiettore del faro visibile
const PAD = { l: .62, t: .24, b: .3 };                // la tela esce dal riquadro (auto girata, riflesso): frazioni della larghezza
const BLUE = { acc: new THREE.Color('#1f6bff'), seat: new THREE.Color('#0a86d6'), edge: new THREE.Color('#1c84ee'), led: new THREE.Color('#cfe2ff') };
const RED = { acc: new THREE.Color('#e00d08'), seat: new THREE.Color('#c01410'), edge: new THREE.Color('#e0201a'), led: new THREE.Color('#ffd8d2') };

/* trama del carbonio calcolata sulla posizione (il modello non ha coordinate di texture utili) */
const WEAVE = `
varying vec3 vOP; varying vec3 vON;
float weave(vec3 p, vec3 n) {
  vec3 a = abs(n);
  vec2 q = (a.y > a.x && a.y > a.z ? p.xz : a.x > a.z ? p.zy : p.xy) * 125.;
  float fade = 1. - smoothstep(.25, .8, max(fwidth(q.x), fwidth(q.y)));
  vec2 c = floor(q), f = fract(q);
  float over = step(2., mod(c.x + c.y, 4.));
  float t = over > .5 ? f.x : f.y;
  return mix(.5, (.25 + .75 * over) * (.55 + .45 * sin(t * 3.14159)), fade);
}`;
const withPos = (m, frag) => {
  m.onBeforeCompile = s => {
    s.vertexShader = 'varying vec3 vOP; varying vec3 vON;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvOP = position; vON = normal;');
    s.fragmentShader = WEAVE + '\n' + s.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + frag);
  };
  m.customProgramCacheKey = () => frag;
  return m;
};
const CARBON = 'float wv = weave(vOP, vON); diffuseColor.rgb = vec3(.007, .0075, .009) + wv * vec3(.017, .018, .021); roughnessFactor = mix(.5, .3, wv);';
// livrea: bianco con fascia centrale in carbonio che si stringe verso il muso (misure prese dalla foto)
const STRIPE = `
  float hw = vOP.z < 1. ? .313 : .313 - .225 * (min(vOP.z, 1.72) - 1.);
  hw -= .21 * clamp(.42 - vOP.y, 0., .3) * step(1.5, vOP.z);
  float e = abs(vOP.x) - hw, aa = fwidth(e) + 1e-5, inS = 1. - smoothstep(-aa, aa, e);
  float wv = weave(vOP, vON);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.005, .0055, .007) + wv * vec3(.012, .013, .015), inS);
  roughnessFactor = mix(roughnessFactor, .42, inS);`;

function studio(renderer) {
  const env = new THREE.Scene(), pm = new THREE.PMREMGenerator(renderer);
  env.add(new THREE.Mesh(new THREE.BoxGeometry(40, 40, 40), new THREE.MeshBasicMaterial({ color: 0x05070d, side: THREE.BackSide })));
  const panel = (w, h, col, k, pos) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(...pos); m.lookAt(0, 0, 0); env.add(m);
  };
  panel(16, 5, '#ffffff', 2.2, [0, 13, 5]);
  panel(3, 12, '#dfe9ff', 1.6, [-13, 5, 8]);
  panel(9, 3, '#ffffff', .9, [6, 7, 14]);
  panel(18, 6, '#8fa6d8', .35, [0, 5, -15]);
  const t = pm.fromScene(env, .03).texture;
  env.traverse(o => { if (o.geometry) { o.geometry.dispose(); o.material.dispose(); } }); pm.dispose();
  return t;
}
function glowTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.25, 'rgba(255,255,255,.4)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

/* box = .crew-car, fx = { on, flash, turn } animati da app.js, getS = stato condiviso della pagina */
export async function makeCrewCar({ box, canvas, refl, lamp, fx, getS, reduced }) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene(); scene.environment = studio(renderer);
  const cam = new THREE.PerspectiveCamera(), mir = new THREE.PerspectiveCamera();
  cam.position.set(0, CAM.y, CAM.z); cam.rotation.x = -CAM.pitch;
  mir.position.set(0, 2 * FLOOR - CAM.y, CAM.z); mir.rotation.x = CAM.pitch;      // camera specchiata sotto al pavimento
  for (const c of [cam, mir]) { c.matrixAutoUpdate = false; c.updateMatrix(); c.updateMatrixWorld(true); }

  const key = new THREE.DirectionalLight(0xfff3e2, 0); key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -.0006; key.shadow.normalBias = .024; key.shadow.radius = 4;
  Object.assign(key.shadow.camera, { left: -1.9, right: 1.9, top: 2.2, bottom: -2.2, near: 1, far: 14 });
  const rim = new THREE.DirectionalLight(0xffffff, 0); rim.position.set(-6, 1.6, -.6);
  const low = new THREE.PointLight(0xffffff, 0, 6, 1.4); low.position.set(-.9, .02, 2.7);
  const inside = new THREE.PointLight(0xffffff, 0, 1.6, 1.2); inside.position.set(-.1, .98, .55);
  scene.add(key, key.target, rim, low, inside);

  const P = o => new THREE.MeshPhysicalMaterial(o), M = o => new THREE.MeshStandardMaterial(o);
  const ledMat = new THREE.MeshBasicMaterial({ toneMapped: false });
  const mats = {
    A_Paint: withPos(P({ color: '#d3d3d0', roughness: .5, clearcoat: 1, clearcoatRoughness: .04, envMapIntensity: .6 }), STRIPE),
    A_Roof: withPos(P({ roughness: .4, clearcoat: 1, clearcoatRoughness: .06 }), CARBON),
    A_Carbon: withPos(P({ roughness: .4, clearcoat: .8, clearcoatRoughness: .12, side: THREE.DoubleSide }), CARBON),
    A_Edge: P({ roughness: .35, clearcoat: 1 }),
    A_Seat: M({ roughness: .85, envMapIntensity: .35 }),
    A_Cabin: M({ roughness: .9, envMapIntensity: .25, side: THREE.DoubleSide }),
    A_Trim: M({ color: '#07080a', roughness: .5, envMapIntensity: .6 }),
    A_Wheel: M({ color: '#0b0c0f', roughness: .45, metalness: .5 }),
    A_Grille: M({ color: '#030304', roughness: .9, envMapIntensity: .2 }),
    A_Badge: M({ color: '#b9c0cc', roughness: .25, metalness: 1 }),
    A_Lamp: M({ color: '#0b0e14', roughness: .28, metalness: .4, side: THREE.DoubleSide }),
    A_LensRing: M({ color: '#7d8594', roughness: .22, metalness: 1 }),
    A_Lens: P({ color: '#26303f', roughness: .05, metalness: .6, clearcoat: 1, emissive: '#e9f1ff', emissiveIntensity: 0 }),
    A_Led: ledMat, A_LedB: ledMat, A_Drl: ledMat,
    A_Tail: M({ color: '#2a0305', roughness: .3 }), A_TailGlass: M({ color: '#1a0204', roughness: .15 }),
    A_Glass: P({ color: '#06141d', roughness: .03, transparent: true, opacity: .42, depthWrite: false, envMapIntensity: 1.3 }),
    A_LampGlass: P({ color: '#c9d6ea', roughness: .02, transparent: true, opacity: .07, depthWrite: false, envMapIntensity: 1.2 }),
  };

  // lente del proiettore: luce concentrata al centro, vetro scuro ai bordi
  mats.A_Lens.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>',
    '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= .06 + 1.5 * pow(max(dot(normal, normalize(vViewPosition)), 0.), 9.);'); };

  const loader = new GLTFLoader().setDRACOLoader(new DRACOLoader().setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.187.0/examples/jsm/libs/draco/gltf/'));
  const gltf = await loader.loadAsync(`models/agera.glb?v=${V}`);
  const car = new THREE.Group(); scene.add(car); car.add(gltf.scene);
  let leds = null;
  gltf.scene.traverse(o => {
    if (o.userData.leds) leds = o.userData.leds;
    if (!o.isMesh) return;
    const n = o.material.name; o.material = mats[n] || mats.A_Trim;
    const glass = n.endsWith('Glass'), light = o.material === ledMat;
    o.castShadow = !glass && !light; o.receiveShadow = !light; if (glass) o.renderOrder = 2;
  });
  const halo = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(leds || [], 3)),
    new THREE.PointsMaterial({ map: glowTex(), transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, toneMapped: false, sizeAttenuation: false }));
  halo.renderOrder = 3; car.add(halo);

  /* ---------- misure ---------- */
  const rx = refl.getContext('2d'), BAND = .7;                 // del riflesso si vede solo la fascia sotto l'auto: si disegna solo quella
  let W = 0, cw = 0, ch = 0, pr = 9, maxPR = 1, dirty = true, rw = 0, rh = 0, rb = 0;
  const frustum = (c, l, r, t, b) => { const k = .5 / (CAM.f * W); c.projectionMatrix.makePerspective(l * k, r * k, t * k, b * k, .5, 30); c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); };
  function resize() {
    W = box.clientWidth; if (!W) return;
    const H = box.clientHeight, L = Math.round(W * PAD.l), T = Math.round(W * PAD.t), B = Math.round(W * PAD.b);
    cw = W + L; ch = H + T + B;
    maxPR = Math.min(devicePixelRatio || 1, 2, Math.max(1, Math.sqrt(4.2e6 / (cw * ch)))); pr = Math.min(pr || maxPR, maxPR);
    renderer.setPixelRatio(pr); renderer.setSize(cw, ch, false);
    Object.assign(canvas.style, { left: -L + 'px', top: -T + 'px', width: cw + 'px', height: ch + 'px' });
    rw = Math.ceil(cw / 2); rh = Math.ceil(ch / 2); rb = Math.ceil(rh * (1 - BAND));
    refl.width = rw; refl.height = rb;
    Object.assign(refl.style, { left: -L + 'px', top: ch - T - rb * ch / rh + 'px', width: cw + 'px', height: rb * ch / rh + 'px' });
    const l = -L - CAM.px * W, r = l + cw, t = CAM.py * W + T, b = t - ch;
    frustum(cam, l, r, t, b); frustum(mir, l, r, -b, -t);
    dirty = true;
  }
  new ResizeObserver(resize).observe(box); resize();

  /* ---------- trascinamento ---------- */
  let drag = null, off = 0, vel = 0;
  box.addEventListener('pointerdown', e => { if (e.button) return; drag = { x: e.clientX, o: off, id: e.pointerId }; box.setPointerCapture(e.pointerId); box.classList.add('grab'); });
  box.addEventListener('pointermove', e => { if (drag && e.pointerId === drag.id) { const d = drag.o + (e.clientX - drag.x) * .0045; off = .5 * Math.tanh(d / .5); vel = 0; } });
  const up = e => { if (drag && e.pointerId === drag.id) { drag = null; box.classList.remove('grab'); } };
  box.addEventListener('pointerup', up); box.addEventListener('pointercancel', up);

  /* ---------- disegno: solo quando la sezione e' in vista e qualcosa e' cambiato ---------- */
  const clip = [new THREE.Plane(new THREE.Vector3(0, 1, 0), -FLOOR)], none = [], v = new THREE.Vector3();
  const mix = (t, a, b, k) => t.copy(a).lerp(b, k);
  let yaw = 0, mx = 0, my = 0, last = 0, sig = '', visible = false, slow = 0;
  function draw() {
    const S = getS(), k = S.mode || 0, on = fx.on, fl = fx.flash, face = Math.max(0, 1 - Math.abs(yaw) * 1.4);     // di lato i bagliori si spengono
    mix(mats.A_Seat.color, BLUE.seat, RED.seat, k); mats.A_Cabin.color.copy(mats.A_Seat.color).multiplyScalar(.035);
    mix(mats.A_Edge.color, BLUE.edge, RED.edge, k); mats.A_Edge.emissive.copy(mats.A_Edge.color); mats.A_Edge.emissiveIntensity = .12 + .2 * on;
    mix(rim.color, BLUE.acc, RED.acc, k); low.color.copy(rim.color); inside.color.copy(mats.A_Seat.color).lerp(v3w, .55);
    mix(ledMat.color, BLUE.led, RED.led, k).multiplyScalar(.12 + .95 * on);
    mix(halo.material.color, BLUE.acc, RED.acc, k).lerp(ledMat.color, .35).multiplyScalar(on * (.5 + .5 * fl) * face);
    halo.material.size = W * .05 * pr;
    mats.A_Lens.emissiveIntensity = on * (1.1 + 2.5 * fl);
    key.intensity = .08 + 1.55 * on; rim.intensity = 1 + .6 * on; low.intensity = .12 + .14 * on; inside.intensity = .08 + .5 * on;
    scene.environmentIntensity = .12 + .3 * on;
    key.position.set(-2.4 + mx * 3, 5.6 - my * 1.2, 3.4);
    car.rotation.y = yaw; car.updateMatrixWorld(true);
    // riflesso: stessa scena vista da sotto al pavimento, a meta' risoluzione e solo nella fascia visibile, copiata capovolta
    const u = 1 / renderer.getPixelRatio();
    halo.visible = false; renderer.clippingPlanes = clip;
    renderer.setViewport(0, 0, rw * u, rh * u); renderer.setScissor(0, (rh - rb) * u, rw * u, rb * u); renderer.setScissorTest(true);
    renderer.render(scene, mir);
    renderer.setScissorTest(false); renderer.setViewport(0, 0, cw, ch);
    rx.setTransform(1, 0, 0, -1, 0, rb); rx.clearRect(0, 0, rw, rb); rx.drawImage(canvas, 0, canvas.height - rh, rw, rb, 0, 0, rw, rb);
    halo.visible = true; renderer.clippingPlanes = none; renderer.shadowMap.autoUpdate = false; renderer.render(scene, cam); renderer.shadowMap.autoUpdate = true;
    v.copy(LENS).applyMatrix4(car.matrixWorld).project(cam);
    lamp.style.filter = `opacity(${face.toFixed(2)})`; lamp.style.left = (v.x * .5 + .5) * cw - W * PAD.l + 'px'; lamp.style.top = (.5 - v.y * .5) * ch - W * PAD.t + 'px';
  }
  const v3w = new THREE.Color(1, 1, 1);
  function frame(now) {
    if (!visible) return;
    requestAnimationFrame(frame);
    if (getS().step > 1 && getS().n % getS().step !== 1) return;       // oltre i 150 Hz: sfondo e auto si alternano, un frame ciascuno
    const dt = Math.min(.05, (now - last) / 1000 || .016), raw = now - last; last = now;
    const S = getS(), e = 1 - Math.exp(-dt * 6);
    if (!reduced) { mx += (S.mx - mx) * e; my += (S.my - my) * e; }
    if (!drag) { vel += (-off * 38 - vel * 9) * dt; off += vel * dt; }        // molla: torna in posa
    yaw = off + mx * .055 + fx.turn * .45;
    const s = [yaw.toFixed(4), mx.toFixed(3), my.toFixed(3), fx.on.toFixed(3), fx.flash.toFixed(3), (S.mode || 0).toFixed(3), pr].join();
    if (s === sig && !dirty) { slow = 0; return; }
    sig = s; dirty = false; draw();
    // computer in difficolta': meno pixel
    slow = raw > 24 && raw < 250 ? slow + 1 : Math.max(0, slow - 2);
    if (slow > 25 && pr > .8) { pr = Math.max(.8, pr - .25); slow = 0; resize(); }
  }
  try { await renderer.compileAsync(scene, cam); } catch (e) { /* si compila al primo disegno */ }
  draw();                                                    // pronta prima di arrivare alla sezione: nessuno scatto
  new IntersectionObserver(es => {
    const was = visible; visible = es[es.length - 1].isIntersecting;
    if (visible && !was) { last = performance.now(); dirty = true; requestAnimationFrame(frame); }
  }, { rootMargin: '10% 0px' }).observe(box);
  return { renderer, draw };
}
