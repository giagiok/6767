/* =========================================================
   VETRINA DEI RECLUTAMENTI: Koenigsegg Agera su piattaforma girevole con LED blu
   - models/agera.glb    (da "Koenigsegg Agera.blend", blender/export_agera.py)
   - models/platform.glb (blender/build_platform.py)
   Compare come ologramma che sale dal basso (prima la piattaforma, poi l'auto) e il fisico lo segue.
   Gira lentamente da sola; tenendo premuto il tasto sinistro la si fa girare a piacere (con inerzia).
   ========================================================= */
import * as THREE from 'three';

const V = '20261220b';
const HOLO_COL = new THREE.Color('#3d86ff');

const HOLO_VS = `
uniform mat4 uRootInv;
varying vec3 vN; varying vec3 vV; varying float vLY;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vLY = (uRootInv * wp).y;
  vN = normalize(mat3(modelMatrix) * normal);
  vV = normalize(cameraPosition - wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
const HOLO_FS = `
uniform float uCut; uniform float uHolo; uniform float uTime; uniform vec3 uCol;
varying vec3 vN; varying vec3 vV; varying float vLY;
void main() {
  if (vLY < uCut || vLY > uHolo) discard;
  float fr = pow(1. - abs(dot(normalize(vN), normalize(vV))), 2.2);
  float scan = .6 + .4 * step(.5, fract(vLY * 18. - uTime * 1.3));
  float fine = .85 + .15 * sin(vLY * 300. + uTime * 4.);
  float flick = .9 + .1 * sin(uTime * 53. + vLY * 7.) * sin(uTime * 17.);
  float edge = smoothstep(.06, 0., uHolo - vLY) * 1.8;
  vec3 col = uCol * ((.1 + fr * 1.6) * scan * fine * flick + edge);
  gl_FragColor = vec4(col, clamp(.06 + fr * .7 + edge, 0., 1.));
}`;

// aspetto fisico per nome di materiale (dai file Blender)
const LOOK = {
  'Car Texture': () => new THREE.MeshPhysicalMaterial({ color: '#0c0d10', metalness: .55, roughness: .22, clearcoat: 1, clearcoatRoughness: .04, envMapIntensity: 1.3 }),
  Carbon1: () => new THREE.MeshStandardMaterial({ color: '#0e0f12', metalness: .35, roughness: .42 }),
  Carbon2: () => new THREE.MeshStandardMaterial({ color: '#1b1c21', metalness: .5, roughness: .35 }),
  Carbon3: () => new THREE.MeshStandardMaterial({ color: '#0e0f12', metalness: .3, roughness: .5 }),
  Carbon4: () => new THREE.MeshStandardMaterial({ color: '#050506', metalness: .2, roughness: .6 }),
  'Window Glass': () => new THREE.MeshStandardMaterial({ color: '#05070b', metalness: .9, roughness: .04, envMapIntensity: 1.4 }),
  'Rear Lights': () => new THREE.MeshStandardMaterial({ color: '#3a0306', emissive: '#ff1f1f', emissiveIntensity: .9, roughness: .2 }),
  PlatTop: () => new THREE.MeshStandardMaterial({ color: '#0e1117', metalness: .75, roughness: .36 }),
  PlatTrim: () => new THREE.MeshStandardMaterial({ color: '#c9cdd6', metalness: 1, roughness: .18 }),
  PlatBody: () => new THREE.MeshStandardMaterial({ color: '#07080b', metalness: .65, roughness: .28 }),
  PlatLed: () => new THREE.MeshBasicMaterial({ color: new THREE.Color(.35, .65, 2.4), toneMapped: false }),
};

export function makeShowcase({ scene, camera, loader, S }) {
  const root = new THREE.Group(); root.visible = false; scene.add(root);
  const spin = new THREE.Group(); root.add(spin);
  const U = { uCut: { value: -9 }, uHolo: { value: -9 }, uTime: { value: 0 }, uCol: { value: HOLO_COL.clone() }, uRootInv: { value: new THREE.Matrix4() } };
  const holoMat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: HOLO_VS, fragmentShader: HOLO_FS, transparent: true, depthWrite: false,
    side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false });
  // il fisico esiste solo sotto la linea di taglio
  const cutify = m => {
    m.onBeforeCompile = sh => {
      sh.uniforms.uCut = U.uCut; sh.uniforms.uRootInv = U.uRootInv;
      sh.vertexShader = 'uniform mat4 uRootInv; varying float vLY;\n' + sh.vertexShader.replace('#include <project_vertex>',
        '#include <project_vertex>\n  vLY = (uRootInv * modelMatrix * vec4(transformed, 1.0)).y;');
      sh.fragmentShader = 'uniform float uCut; varying float vLY;\n' + sh.fragmentShader.replace('void main() {', 'void main() {\n  if (vLY > uCut) discard;');
    };
    return m;
  };
  const prep = g => {
    const made = {}, list = [];
    g.scene.traverse(o => { if (o.isMesh) list.push(o); });
    for (const o of list) {
      const n = o.material.name, mk = LOOK[n];
      if (!made[n]) made[n] = cutify(mk ? mk() : o.material);
      o.material = made[n];
      o.frustumCulled = false;
      const h = new THREE.Mesh(o.geometry, holoMat); h.renderOrder = 9; h.frustumCulled = false; o.add(h);
    }
    return g.scene;
  };

  // bagliore blu dei LED sul pavimento sotto la piattaforma
  const glowTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const x = c.getContext('2d'), gr = x.createRadialGradient(128, 128, 60, 128, 128, 128);
    gr.addColorStop(0, 'rgba(60,130,255,0)'); gr.addColorStop(.62, 'rgba(60,130,255,.55)'); gr.addColorStop(.78, 'rgba(40,100,255,.22)'); gr.addColorStop(1, 'rgba(30,80,255,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 256, 256);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 8.4), new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, opacity: 0 }));
  glow.rotation.x = -Math.PI / 2; glow.position.y = .002; glow.renderOrder = 2;
  root.add(glow);
  // luci dedicate: occhio di bue dall'alto e luce blu dei LED dal basso
  const spot = new THREE.SpotLight(0xe8eeff, 0, 40, .5, .7, 1.6);
  const ledL = new THREE.PointLight(0x3d7bff, 0, 14, 1.6);
  scene.add(spot, spot.target, ledL);

  let loaded = false, loading = false, rev = 0, auto = .22, vel = .22, drag = null, hover = false;
  const load = () => {
    if (loading) return; loading = true;
    Promise.all([loader.loadAsync(`models/platform.glb?v=${V}`), loader.loadAsync(`models/agera.glb?v=${V}`)]).then(([gp, ga]) => {
      const plat = prep(gp), car = prep(ga);
      car.position.y = .24;                                    // sul piano della piattaforma
      car.rotation.y = Math.PI * .5;
      spin.add(plat, car);
      loaded = true;
    }).catch(e => console.warn('Vetrina non disponibile', e));
  };
  setTimeout(load, 6000);

  /* posizione: nello spazio libero a destra del modulo dei reclutamenti, segue lo scroll della sezione */
  const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 1), v2 = new THREE.Vector2(), hit = new THREE.Vector3();
  const toWorld = (px, py, out) => { v2.set(px / innerWidth * 2 - 1, -(py / innerHeight) * 2 + 1); ray.setFromCamera(v2, camera); return ray.ray.intersectPlane(plane, out); };
  const crew = document.getElementById('crew'), form = document.querySelector('.crew');
  let scr = { x: 0, y: 0, r: 0, ok: false };
  const place = () => {
    if (!crew) return false;
    const cr = crew.getBoundingClientRect(), fr = form.getBoundingClientRect();
    const free = innerWidth - fr.right;
    if (free < 340 || innerWidth < 900) return false;
    const px = fr.right + free * .5, py = cr.top + Math.min(cr.height, innerHeight) * .5;
    if (!toWorld(px, py, hit)) return false;
    root.position.copy(hit);
    toWorld(px + free * .47, py, v1); const radW = v1.distanceTo(hit);
    const s = Math.min(radW / 2.9, (camera.position.z - hit.z) * .055);
    root.scale.setScalar(s);
    root.position.y -= .55 * s;
    root.rotation.set(.42, 0, 0);
    scr = { x: px, y: py, r: free * .47, ok: true };
    return true;
  };
  const v1 = new THREE.Vector3();

  /* trascinamento col tasto sinistro (anche dito su touch, solo movimenti orizzontali) */
  const inside = e => scr.ok && rev > .6 && Math.hypot(e.clientX - scr.x, (e.clientY - scr.y) * 1.25) < scr.r &&
    !e.target.closest('input, textarea, button, a, select, label, dialog');
  addEventListener('pointerdown', e => {
    if (e.button !== 0 || !inside(e)) return;
    drag = { x: e.clientX, t: performance.now(), id: e.pointerId };
    document.documentElement.classList.add('show-grabbing');
    e.preventDefault();
  });
  addEventListener('pointermove', e => {
    if (drag && e.pointerId === drag.id) {
      const now = performance.now(), dx = e.clientX - drag.x, dt = Math.max(1, now - drag.t) / 1000;
      spin.rotation.y += dx * .009;
      vel = THREE.MathUtils.clamp(dx * .009 / dt, -8, 8);
      drag.x = e.clientX; drag.t = now;
    } else if (e.pointerType === 'mouse') {
      const h = inside(e);
      if (h !== hover) { hover = h; document.documentElement.classList.toggle('show-grab', h); }
    }
  });
  const up = e => { if (drag && e.pointerId === drag.id) { drag = null; document.documentElement.classList.remove('show-grabbing'); } };
  addEventListener('pointerup', up); addEventListener('pointercancel', up);

  const inv = new THREE.Matrix4();
  return {
    update(dt, time) {
      if (!loaded && S.q > 2.3) load();
      const want = loaded && S.q > 3.55 && !document.body.classList.contains('cfg-on') ? 1 : 0;
      const now = performance.now(), rdt = Math.min(.25, (now - (this._t || now)) / 1000); this._t = now;   // tempo reale: la comparsa dura uguale anche a pochi fps
      rev += (want ? rdt / 3.2 : -rdt / .9);
      rev = THREE.MathUtils.clamp(rev, 0, 1);
      const okPos = place();
      root.visible = loaded && rev > .001 && okPos;
      spot.intensity = 0; ledL.intensity = 0; glow.material.opacity = 0;
      if (!root.visible) { if (hover) { hover = false; document.documentElement.classList.remove('show-grab'); } return; }
      // rotazione: da sola piano, col trascinamento a piacere, poi torna dolcemente alla velocita' automatica
      if (!drag) { vel += (auto - vel) * (1 - Math.exp(-dt * 1.4)); spin.rotation.y += vel * dt; }
      // ologramma che sale (0 -> 1.5 m), il fisico lo segue con un po' di ritardo
      const top = 1.5, e = rev * rev * (3 - 2 * rev);
      U.uHolo.value = -.05 + (top + .2) * Math.min(1, e * 1.6);
      U.uCut.value = -.05 + (top + .2) * Math.max(0, e * 1.6 - .6);
      U.uTime.value = time;
      U.uCol.value.copy(HOLO_COL).lerp(new THREE.Color('#ff2a1c'), S.mode || 0);
      root.updateMatrixWorld(true);
      U.uRootInv.value.copy(inv.copy(root.matrixWorld).invert());
      const phys = THREE.MathUtils.clamp(e * 1.6 - .6, 0, 1);
      glow.material.opacity = (.55 + .12 * Math.sin(time * 1.6)) * phys;
      const s = root.scale.x;
      spot.position.set(root.position.x - 1.5 * s, root.position.y + 7 * s, root.position.z + 3 * s);
      spot.target.position.copy(root.position);
      spot.intensity = 90 * phys * s * s;
      ledL.position.set(root.position.x, root.position.y - .05 * s, root.position.z + 1.2 * s);
      ledL.intensity = 5 * phys * s;
    },
  };
}
