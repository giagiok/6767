/* =========================================================
   L'AGENZIA — negozio + animazioni
   Librerie (tutte gratis): GSAP + ScrollTrigger + SplitText + MotionPath, Lenis, Three.js
   ========================================================= */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const G = window.gsap;                     // se la CDN non risponde, il negozio funziona lo stesso
const ANIM = !!G && !RM;
if (!ANIM) document.documentElement.classList.remove('anim');

/* ---------- PRODOTTI (per cambiare prezzi o testi, modifica qui) ----------
   t = prezzo con soldi rintracciabili, n = prezzo con soldi non rintracciabili */
const P = [
  { id: 'nos', name: 'NOS 3.0', badge: 'Terza versione', desc: 'Iniezione di N₂O con fiamme e botto, spurgo e dashboard integrata.', f: ['Getto di fiamme in apertura e chiusura', 'Max 5 secondi continui', 'Nitrous Purge System', 'Dashboard livello N₂O'], t: 15000, n: 25000 },
  { id: 'al', name: 'Antilag 2.0', badge: 'Più risposta', desc: 'Il turbo torna a spingere senza lunghe attese.', f: ['Risposta del turbo più immediata', 'Meno attesa quando riaccelleri', 'Personalizzabile: suono, colore, fiammata', 'Durata dello scoppiettio e giri di attivazione'], t: 70000, n: 135000 },
  { id: 'lc', name: 'Launch Control 2.0', badge: 'Più controllo', desc: 'Partenze da fermo più precise e costanti.', f: ['Partenze più precise e regolari', "Migliore gestione dell'accelerazione iniziale", 'Maggiore controllo allo scatto'], t: 30000, n: 50000 },
  { id: 'bd', name: 'Bundle Performance', badge: 'Il massimo, insieme', desc: 'Antilag 2.0 e Launch Control 2.0 lavorano insieme e si potenziano a vicenda.', f: ['Antilag 2.0 incluso', 'Launch Control 2.0 incluso', 'Funzionamento simultaneo', 'Prestazioni amplificate'], t: 90000, n: 170000 },
];
const CFG_IDS = ['al', 'bd'];               // prodotti con configuratore Antilag
const SOUNDS = ['Elegy RH8', 'Italia EffX', 'Deluxo CTX', 'Truffade Cronos'];
const SOUND_SRC = ['ElegyRh8.mp3', 'ItaliaEffx.mp3', 'DeluxoCTX.mp3', 'TruffadeCronos.mp3'];
/* i file audio stanno nel sito attuale: se questo sito va nello stesso repo li trova da solo */
const SND_BASE = location.hostname === 'agenzia-lc.github.io' ? '' : 'https://agenzia-lc.github.io/shop/';
const INTS = { soft: { n: 'Soft', als: 80, dur: .6 }, moderate: { n: 'Moderate', als: 65, dur: 1.2 }, aggressive: { n: 'Aggressive', als: 50, dur: 2 } };
const COLS = [['Originale', 'linear-gradient(135deg,#ffb020,#ff5a00)', '#ff8a10'], ['Rosso', '#ff3b1f'], ['Verde', '#22d35a'], ['Blu', '#2f6bff'], ['Ciano', '#12d6ff'], ['Viola', '#b04bff'], ['Rosa', '#ff4fc8'], ['Giallo', '#ffd400'], ['Bianco', '#ffffff']];
const defCfg = () => ({ s: 0, i: 'moderate', c: 0, f: 2.4, p: 25 });
const cfgText = c => `Suono ${SOUNDS[c.s]}, ${INTS[c.i].n} (ALS da ${INTS[c.i].als}% giri, ${String(INTS[c.i].dur).replace('.', ',')}s), fiamma ${COLS[c.c][0].toLowerCase()} ${c.f.toFixed(1)}×, scoppiettio ${c.p}%`;
const fmt = n => '$' + Math.round(n).toLocaleString('it-IT');

let scene = null;                           // API della scena 3D (se WebGL va)
let S = { warp: 0, boost: 0, mode: 0, lights: 0, go: 0, assemble: 0, explode: 0, mx: 0, my: 0, state: 'intro' };
let lenis = null;

/* =========================================================
   NEGOZIO
   ========================================================= */
let cart = [], mode = 't', cm = 't';

$('#stage').innerHTML = P.map((p, i) => `
<article class="panel" id="p-${p.id}" data-i="${i}" aria-labelledby="h-${p.id}"${i ? ' inert' : ''}>
  <p class="badge pp">${p.badge}</p>
  <h3 class="pp" id="h-${p.id}">${p.name}</h3>
  <p class="desc pp">${p.desc}</p>
  <ul class="feats pp">${p.f.map(x => `<li>${x}</li>`).join('')}</ul>
  ${p.id === 'bd' ? '<p class="save pp" id="save"></p>' : ''}
  <div class="buy pp">
    <p class="price"><b class="pv" data-p="${p.id}">${fmt(p.t)}</b><small class="pm">Soldi rintracciabili</small></p>
    <button class="btn primary add mag" type="button" data-id="${p.id}">${CFG_IDS.includes(p.id) ? 'Configura e aggiungi' : 'Aggiungi al carrello'}</button>
  </div>
</article>`).join('');
$('#pnav').innerHTML = P.map((p, i) => `<button type="button" data-go="${i}"${i ? '' : ' aria-current="true"'}>${p.name}</button>`).join('');

function countTo(el, to) {
  const from = el.dataset.v ? +el.dataset.v : to;
  el.dataset.v = to;
  if (!ANIM || from === to) { el.textContent = fmt(to); return; }
  const o = { v: from };
  G.to(o, { v: to, duration: .9, ease: 'power3.out', onUpdate: () => { el.textContent = fmt(o.v); } });
}
function renderPrices() {
  $$('.pv').forEach(el => {
    const p = P.find(x => x.id === el.dataset.p);
    el.parentElement.querySelector('.pm').textContent = mode === 't' ? 'Soldi rintracciabili' : 'Soldi non rintracciabili';
    countTo(el, p[mode]);
  });
  $('#save').textContent = `Risparmi ${fmt(P[1][mode] + P[2][mode] - P[3][mode])} rispetto a prenderli separati.`;
}
/* pillola che scorre sotto il bottone attivo */
function placePill() {
  const g = $('.mode'), b = $('[data-mode][aria-pressed="true"]', g);
  g.style.setProperty('--x', (b.offsetLeft - 3) + 'px');
  g.style.setProperty('--w', b.offsetWidth + 'px');
}
function setMode(m, x, y) {
  if (m === mode && document.body.dataset.ready) return;
  mode = m;
  document.body.classList.toggle('red', m === 'n');
  $$('[data-mode]').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === m));
  placePill();
  renderPrices();
  if (!document.body.dataset.ready) { S.mode = m === 'n' ? 1 : 0; return; }
  if (ANIM) {
    G.to(S, { mode: m === 'n' ? 1 : 0, duration: 1, ease: 'power2.inOut' });
    G.fromTo(S, { boost: .6 }, { boost: 0, duration: 1.6, ease: 'power3.out' });
    const fl = $('#flash');
    if (x != null) { fl.style.setProperty('--x', x + 'px'); fl.style.setProperty('--y', y + 'px'); }
    G.fromTo(fl, { opacity: .5 }, { opacity: 0, duration: 1.2, ease: 'power2.out' });
    if (scene) m === 'n' ? scene.pop() : scene.purge();
  } else S.mode = m === 'n' ? 1 : 0;
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-mode]'); if (b) { setMode(b.dataset.mode, e.clientX, e.clientY); return; }
  const c = e.target.closest('[data-cm]'); if (c) setCm(c.dataset.cm);
});
addEventListener('resize', () => { placePill(); placeRole(false); });

function renderCart() {
  const mine = cart.filter(l => l.m === cm);
  const cnt = m => cart.filter(l => l.m === m).reduce((s, l) => s + l.q, 0);
  let tot = 0;
  $('#items').innerHTML = mine.length ? mine.map(l => {
    const p = P.find(x => x.id === l.id); tot += p[l.m] * l.q;
    const ctrl = l.cfg
      ? `<button type="button" data-d="mod" data-k="${l.k}">Modifica configurazione</button><button type="button" class="rm" data-d="rm" data-k="${l.k}">Rimuovi</button>`
      : `<button type="button" class="q" data-d="-1" data-k="${l.k}" aria-label="Togli uno">−</button><span>${l.q}</span><button type="button" class="q" data-d="1" data-k="${l.k}" aria-label="Aggiungi uno">+</button><button type="button" class="rm" data-d="rm" data-k="${l.k}">Rimuovi</button>`;
    return `<div class="cline"><div><b>${p.name}</b>${l.id === 'bd' ? '<small>Include Antilag 2.0 e Launch Control 2.0</small>' : ''}${l.cfg ? `<small>${cfgText(l.cfg)}</small>` : ''}<div class="qty">${ctrl}</div></div><b class="lp">${fmt(p[l.m] * l.q)}</b></div>`;
  }).join('')
    : `<p class="empty">${cart.length ? 'In questa sezione non c\'è niente: guarda l\'altra.' : 'Il carrello è vuoto. Scegli un pezzo dagli Acquisti.'}</p>`;
  $('#total').textContent = fmt(tot);
  const n = cnt('t') + cnt('n'), c = $('#count');
  c.textContent = n; c.dataset.n = n;
  $$('[data-cm]').forEach(b => {
    const k = cnt(b.dataset.cm), lab = b.dataset.cm === 't' ? 'Rintracciabili' : 'Non rintracciabili';
    b.textContent = k ? `${lab} (${k})` : lab;
  });
}
function setCm(m) { cm = m; $$('[data-cm]').forEach(b => b.setAttribute('aria-pressed', b.dataset.cm === m)); $('#drawer').classList.toggle('red', m === 'n'); renderCart(); }

function bump() {
  if (!ANIM) return;
  G.fromTo('#openCart', { scale: 1.4 }, { scale: 1, duration: .9, ease: 'elastic.out(1,.35)' });
}
/* pallina luminosa che vola dal bottone al carrello */
function flyToCart(from) {
  if (!ANIM || !window.MotionPathPlugin || !from) { bump(); return; }
  const a = from.getBoundingClientRect(), b = $('#openCart').getBoundingClientRect();
  const x0 = a.left + a.width / 2, y0 = a.top + a.height / 2, x1 = b.left + b.width / 2, y1 = b.top + b.height / 2;
  const d = document.createElement('i'); d.className = 'fly'; document.body.appendChild(d);
  G.set(d, { x: x0, y: y0 });
  G.to(d, {
    duration: .8, ease: 'power2.in',
    motionPath: { path: [{ x: x0, y: y0 }, { x: (x0 + x1) / 2 - 80, y: Math.min(y0, y1) - 180 }, { x: x1, y: y1 }], curviness: 1.3 },
    scale: .5, onComplete: () => { d.remove(); bump(); },
  });
}

$('#stage').addEventListener('click', e => {
  const b = e.target.closest('.add'); if (!b) return;
  const id = b.dataset.id;
  if (CFG_IDS.includes(id)) { openCfg(null, id); return; }
  const l = cart.find(x => x.id === id && x.m === mode && !x.cfg);
  if (l) l.q++; else cart.push({ k: id + '-' + mode, id, m: mode, q: 1 });
  renderCart();
  b.classList.add('done'); b.textContent = 'Aggiunto';
  setTimeout(() => { b.classList.remove('done'); b.textContent = 'Aggiungi al carrello'; }, 1000);
  flyToCart(b);
  if (scene) id === 'nos' ? scene.purge() : scene.pop();
});
$('#items').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const k = b.dataset.k, d = b.dataset.d, i = cart.findIndex(x => x.k === k); if (i < 0) return;
  if (d === 'rm') cart.splice(i, 1);
  else if (d === 'mod') { openCfg(k, cart[i].id); return; }
  else { cart[i].q += +d; if (cart[i].q < 1) cart.splice(i, 1); }
  renderCart();
});

/* ---------- cassetto del carrello ---------- */
const drawer = $('#drawer'), veil = $('#veil');
let isOpen = false;
function setOpen(o) {
  if (o === isOpen) return; isOpen = o;
  document.body.classList.toggle('open', o);
  drawer.inert = !o;
  if (o) {
    const other = mode === 't' ? 'n' : 't';
    setCm(!cart.some(l => l.m === mode) && cart.some(l => l.m === other) ? other : mode);
    lenis && lenis.stop();
    if (ANIM) {
      G.fromTo(drawer, { x: 0, xPercent: 100 }, { x: 0, xPercent: 0, duration: .75, ease: 'expo.out' });
      G.fromTo('#items > *, .d-foot > *', { x: 50, opacity: 0 }, { x: 0, opacity: 1, duration: .6, stagger: .04, ease: 'power3.out', delay: .12 });
    }
    setTimeout(() => $('#closeCart').focus(), 60);
  } else {
    lenis && lenis.start();
    if (ANIM) G.to(drawer, { x: 0, xPercent: 100, duration: .45, ease: 'power3.in' });
    $('#openCart').focus({ preventScroll: true });
  }
}
$('#openCart').onclick = () => setOpen(true);
$('#closeCart').onclick = veil.onclick = () => setOpen(false);
addEventListener('keydown', e => { if (e.key === 'Escape' && isOpen) setOpen(false); });

/* ---------- copia ordine ---------- */
async function copyTxt(t) {
  try { await navigator.clipboard.writeText(t); return true; } catch (e) { /* fallback sotto */ }
  try {
    const a = document.createElement('textarea'); a.value = t; a.setAttribute('readonly', '');
    a.style.cssText = 'position:fixed;opacity:0;top:0;left:0'; document.body.appendChild(a); a.select();
    const ok = document.execCommand('copy'); a.remove(); return ok;
  } catch (e) { return false; }
}
$('#checkout').onclick = async () => {
  const m = $('#msg'), dc = $('#disc').value.trim(); m.className = 'msg';
  const mine = cart.filter(l => l.m === cm);
  if (!mine.length) { m.className = 'msg err'; m.textContent = 'Aggiungi almeno un prodotto in questa sezione.'; return; }
  if (!dc) { m.className = 'msg err'; m.textContent = 'Scrivi il tuo nome Discord o il tuo ID Discord.'; $('#disc').focus(); return; }
  let tot = 0;
  const L = mine.map(l => {
    const p = P.find(x => x.id === l.id); tot += p[cm] * l.q;
    return `- ${l.q}x ${p.name} (${fmt(p[cm] * l.q)})`
      + (l.id === 'bd' ? '\n   - Include: Antilag 2.0 + Launch Control 2.0' : '')
      + (l.cfg ? `\n   - Suono: ${SOUNDS[l.cfg.s]}\n   - Intensità: ${INTS[l.cfg.i].n}\n   - Colore: ${COLS[l.cfg.c][0]}\n   - Fiamma: ${l.cfg.f.toFixed(1)}×\n   - Scoppiettio: ${l.cfg.p}%` : '');
  });
  const txt = `Ordine L'Agenzia\nDiscord: ${dc}\nPagamento: ${cm === 't' ? 'soldi rintracciabili' : 'soldi non rintracciabili'}\n${L.join('\n')}\nTotale: ${fmt(tot)}`;
  const other = cm === 't' ? 'n' : 't';
  const extra = cart.some(l => l.m === other) ? "Nell'altra sezione del carrello hai altri prodotti: copia anche quell'ordine." : '';
  m.textContent = '';
  thanks(txt, extra);
};

const thx = $('#thx'); let thxTxt = '';
async function thanks(txt, extra) {
  thxTxt = txt;
  const ok = await copyTxt(txt);
  setOpen(false);
  thx.classList.toggle('red', cm === 'n');
  $('#thxMsg').textContent = ok ? 'Ordine copiato. Apri un ticket sul Discord e incollalo.' : "Copia l'ordine qui sotto e incollalo in un ticket sul Discord.";
  $('#thxRecap').textContent = txt;
  $('#thxExtra').textContent = extra;
  showDlg(thx);
  if (ANIM) G.fromTo(S, { boost: 1 }, { boost: 0, duration: 2.2, ease: 'power3.out' });
  $('#thxOk').focus();
}
$('#thxOk').onclick = () => hideDlg(thx);
$('#thxAgain').onclick = async () => {
  const b = $('#thxAgain'), ok = await copyTxt(thxTxt);
  b.textContent = ok ? 'Copiato' : 'Copia non riuscita';
  setTimeout(() => { b.textContent = 'Copia di nuovo'; }, 1400);
};

/* apertura/chiusura animata dei dialog */
function showDlg(d) {
  if (!d.open) d.showModal();
  lenis && lenis.stop();
  if (ANIM) G.fromTo(d.firstElementChild, { y: 40, rotateX: -16, scale: .94, opacity: 0, transformPerspective: 900 }, { transformPerspective: 900, y: 0, rotateX: 0, scale: 1, opacity: 1, duration: .65, ease: 'expo.out' });
}
function hideDlg(d, after) {
  if (!d.open) return;
  const done = () => { d.close(); lenis && !isOpen && lenis.start(); after && after(); };
  if (!ANIM) { done(); return; }
  G.to(d.firstElementChild, { y: 24, scale: .96, opacity: 0, duration: .25, ease: 'power2.in', onComplete: done });
}
[thx, $('#cfg')].forEach(d => {
  d.addEventListener('cancel', e => { e.preventDefault(); d === thx ? hideDlg(thx) : closeCfg(); });
  d.addEventListener('click', e => { if (e.target === d) d === thx ? hideDlg(thx) : closeCfg(); });
});

/* ---------- configuratore Antilag ---------- */
const dlg = $('#cfg');
let st = defCfg(), editK = null, editId = null, preview = null;
function stopSnd() {
  if (preview) { preview.pause(); preview.currentTime = 0; preview = null; }
  $$('#snd button').forEach(b => b.classList.remove('playing'));
}
function playSnd(i) {
  stopSnd();
  const a = new Audio(SND_BASE + SOUND_SRC[i]); a.loop = true; a.volume = .9; preview = a;
  const btn = $(`#snd button[data-s="${i}"]`); btn && btn.classList.add('playing');
  a.play().catch(() => btn && btn.classList.remove('playing'));
}
const wave = i => Array.from({ length: 18 }, (_, j) => `<i style="height:${25 + Math.abs(Math.sin((j + 1) * (i + 2.3) * 1.7) * 75)}%"></i>`).join('');
$('#snd').innerHTML = SOUNDS.map((n, i) => `<button type="button" role="radio" data-s="${i}"><span>${n}</span><span class="wave" aria-hidden="true">${wave(i)}</span></button>`).join('');
$('#ints').innerHTML = Object.keys(INTS).map(k => `<button type="button" role="radio" data-i="${k}">${INTS[k].n}</button>`).join('');
$('#cols').innerHTML = COLS.map((c, i) => `<button type="button" role="radio" data-c="${i}" aria-label="${c[0]}" title="${c[0]}" style="background:${c[1]}"></button>`).join('');
function sync() {
  $$('#snd button').forEach(b => b.setAttribute('aria-checked', +b.dataset.s === st.s));
  $$('#ints button').forEach(b => b.setAttribute('aria-checked', b.dataset.i === st.i));
  $$('#cols button').forEach(b => b.setAttribute('aria-checked', +b.dataset.c === st.c));
  const it = INTS[st.i];
  $('#intN').textContent = `Si attiva sopra il ${it.als}% dei giri, scoppiettio di ${String(it.dur).replace('.', ',')} secondi.`;
  $('#colN').textContent = COLS[st.c][0];
  $('#fV').textContent = st.f.toFixed(1) + '×'; $('#pV').textContent = st.p + '%';
  $('#rF').value = st.f; $('#rP').value = st.p;
  const fl = $('#flame');
  fl.style.setProperty('--fc', COLS[st.c][2] || COLS[st.c][1]);
  fl.style.setProperty('--fs', (.35 + st.f / 3.5 * .65).toFixed(2));
  fl.style.setProperty('--fp', (.4 + st.p / 100 * 1.6).toFixed(2));
}
function openCfg(k, id) {
  editK = k; editId = id;
  const l = k && cart.find(x => x.k === k);
  st = l ? { ...l.cfg } : defCfg();
  dlg.classList.toggle('red', (l ? l.m : mode) === 'n');
  $('#cfgT').textContent = 'Configura il tuo ' + (id === 'bd' ? 'Antilag 2.0 (Bundle)' : 'Antilag 2.0');
  $('#cfgOk').textContent = k ? 'Salva modifiche' : 'Aggiungi al carrello';
  sync(); showDlg(dlg); $('.cfg-b', dlg).scrollTop = 0;
  if (ANIM) G.from('#cfg fieldset, #cfg .rng, #cfg .flame-prev', { y: 24, opacity: 0, duration: .5, stagger: .05, ease: 'power3.out', delay: .1 });
}
function closeCfg() { stopSnd(); hideDlg(dlg); }
dlg.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.s !== undefined) { st.s = +b.dataset.s; playSnd(st.s); }
  else if (b.dataset.i) st.i = b.dataset.i;
  else if (b.dataset.c !== undefined) st.c = +b.dataset.c;
  else return;
  sync();
});
$('#rF').addEventListener('input', e => { st.f = +e.target.value; sync(); });
$('#rP').addEventListener('input', e => { st.p = +e.target.value; sync(); });
$('#cfgX').onclick = $('#cfgNo').onclick = closeCfg;
dlg.addEventListener('close', stopSnd);
$('#cfgOk').onclick = () => {
  const adding = !editK;
  if (editK) { const l = cart.find(x => x.k === editK); if (l) l.cfg = { ...st }; }
  else cart.push({ k: editId + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), id: editId, m: mode, q: 1, cfg: { ...st } });
  renderCart();
  stopSnd();
  hideDlg(dlg, () => {
    if (!adding) return;
    flyToCart($(`.add[data-id="${editId}"]`));
    if (scene) scene.pop();
  });
};

/* ---------- candidatura crew ---------- */
let role = 'Pilota';
function placeRole(animate) {
  const b = $(`.roles [data-role="${role}"]`), ind = $('.role-ind');
  if (ANIM && animate) G.to(ind, { x: b.offsetLeft, width: b.offsetWidth, duration: .6, ease: 'expo.out' });
  else { ind.style.transform = `translateX(${b.offsetLeft}px)`; ind.style.width = b.offsetWidth + 'px'; }
}
function setRole(r) {
  if (r === role) return;
  role = r;
  const b = $(`.roles [data-role="${r}"]`), d = $('#roleD');
  $$('.roles button').forEach(x => x.setAttribute('aria-checked', x === b));
  placeRole(true);
  if (ANIM) G.timeline().to(d, { opacity: 0, y: -10, duration: .18, ease: 'power2.in' }).add(() => { d.textContent = b.dataset.d; }).fromTo(d, { y: 10 }, { opacity: 1, y: 0, duration: .45, ease: 'power3.out' });
  else d.textContent = b.dataset.d;
}
$$('.roles button').forEach(b => b.addEventListener('click', () => setRole(b.dataset.role)));
$('.roles').addEventListener('keydown', e => {
  if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
  const bs = $$('.roles button'), i = bs.findIndex(b => b.dataset.role === role);
  const n = bs[(i + (e.key === 'ArrowRight' ? 1 : bs.length - 1)) % bs.length];
  setRole(n.dataset.role); n.focus();
});
$('#crewCopy').addEventListener('click', async () => {
  const g = id => $('#' + id).value.trim(), m = $('#crewMsg');
  const n = g('crN'), d = g('crD'), a = g('crA'), w = g('crW');
  m.className = 'msg full';
  if (!n || !d || !a || !w) { m.className = 'msg full err'; m.textContent = 'Compila tutti i campi: nome in game, Discord, disponibilità e motivo.'; return; }
  const t = "Candidatura - L'Agenzia\n- Ruolo: " + role + '\n- Nome in game: ' + n + '\n- Discord: ' + d + '\n- Disponibilità oraria: ' + a + '\n- Perché vuole entrare: ' + w;
  const ok = await copyTxt(t);
  m.className = ok ? 'msg full ok' : 'msg full err';
  m.textContent = ok ? 'Candidatura copiata. Apri un ticket sul Discord e incollala.' : 'Copia non riuscita: riprova.';
});

renderCart();
setMode('t');
document.body.dataset.ready = '1';

/* =========================================================
   SCENA 3D + ANIMAZIONI
   ========================================================= */
async function loadScene() {
  try {
    const mod = await import('./scene.js');
    scene = mod.initScene($('#gl'), { reduced: RM });
    Object.assign(mod.S, { mode: S.mode, assemble: ANIM ? 0 : 1 });
    S = mod.S;
  } catch (e) {
    console.warn('Scena 3D non disponibile, il sito funziona lo stesso.', e);
    document.body.classList.add('no-gl');
  }
}
const timeout = ms => new Promise(r => setTimeout(r, ms));

/* ---------- preloader ---------- */
const leds = $('#preLeds');
leds.innerHTML = Array.from({ length: 12 }, (_, i) => `<b class="${i < 5 ? 'g' : i < 9 ? 'y' : 'r'}"></b>`).join('');
const ledEls = [...leds.children];
const pre = { p: 0 };
function drawPre() {
  $('#preRpm').textContent = Math.round(pre.p * 8000).toLocaleString('it-IT');
  const n = Math.round(pre.p * 12);
  ledEls.forEach((b, i) => b.classList.toggle('on', i < n));
}

async function boot() {
  const ready = Promise.race([loadScene(), timeout(7000)]);
  if (!ANIM) {
    await ready;
    $('#pre').remove(); document.body.classList.remove('loading');
    placePill(); placeRole(false);
    setupStatic();
    return;
  }
  G.registerPlugin(ScrollTrigger, SplitText, MotionPathPlugin);
  ScrollTrigger.config({ ignoreMobileResize: true });
  G.to(pre, { p: .82, duration: 1.3, ease: 'power2.out', onUpdate: drawPre });
  await Promise.all([ready, document.fonts ? document.fonts.ready : null, timeout(1100)]);
  await G.to(pre, { p: 1, duration: .35, ease: 'power1.in', onUpdate: drawPre });
  leds.classList.add('flash');
  await timeout(260);

  placePill(); placeRole(false);
  setupLenis();
  setupMotion();
  G.to('#pre', { clipPath: 'inset(0 0 100% 0)', duration: .9, ease: 'expo.inOut', onComplete: () => $('#pre').remove() });
  document.body.classList.remove('loading');
  intro();
}

function setupStatic() {
  S.state = 'hero';
  const io = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    const id = e.target.id;
    if (id === 'heroZone') S.state = 'hero';
    else if (id === 'launchZone') S.state = 'launch';
    else if (id === 'crewZone') S.state = 'crew';
    else if (e.target.classList.contains('panel')) S.state = 'p' + e.target.dataset.i;
  }), { rootMargin: '-45% 0px -45% 0px' });
  ['#heroZone', '#launchZone', '#crewZone'].forEach(s => io.observe($(s)));
  $$('.panel').forEach(p => { p.inert = false; io.observe(p); });
  S.lights = 5;
}

function setupLenis() {
  if (!window.Lenis) return;
  lenis = new Lenis({ lerp: .085, touchMultiplier: 1.4 });
  lenis.on('scroll', ScrollTrigger.update);
  G.ticker.add(t => lenis.raf(t * 1000));
  G.ticker.lagSmoothing(0);
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href^="#"]'); if (!a) return;
    const id = a.getAttribute('href');
    const el = id === '#top' ? 0 : $(id); if (el === null) return;
    e.preventDefault();
    lenis.scrollTo(el, { duration: 2, easing: t => 1 - Math.pow(1 - t, 4) });
  });
}

/* bottoni "magnetici": seguono un po' il mouse */
function magnetic(b) {
  const qx = G.quickTo(b, 'x', { duration: .6, ease: 'power3' }), qy = G.quickTo(b, 'y', { duration: .6, ease: 'power3' });
  b.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    const r = b.getBoundingClientRect();
    qx((e.clientX - r.left - r.width / 2) * .3); qy((e.clientY - r.top - r.height / 2) * .45);
  });
  b.addEventListener('pointerleave', () => { qx(0); qy(0); });
}

function setupMotion() {
  $$('.mag').forEach(magnetic);
  addEventListener('pointermove', e => {
    if (e.pointerType === 'touch') return;
    G.to(S, { mx: e.clientX / innerWidth * 2 - 1, my: e.clientY / innerHeight * 2 - 1, duration: 1.2, ease: 'power2.out', overwrite: 'auto' });
  });

  /* velocità dello scroll -> scie, contagiri */
  let vT = 0;
  if (lenis) lenis.on('scroll', e => { vT = Math.min(1, Math.abs(e.velocity) / 55); });
  else ScrollTrigger.create({ onUpdate: s => { vT = Math.min(1, Math.abs(s.getVelocity()) / 3500); } });
  const rpm = $('#rpm');
  let lastR = -1;
  G.ticker.add(() => {
    vT *= .93;
    S.warp += (vT - S.warp) * .12;
    const r = Math.round((850 + Math.max(S.warp, S.boost) * 7650) / 10) * 10;
    if (r !== lastR) { lastR = r; rpm.textContent = r.toLocaleString('it-IT'); }
  });

  /* stato della scena 3D per ogni zona */
  let prod = 0, inShop = false;
  const setState = s => { S.state = s; };
  const zone = (sel, s) => ScrollTrigger.create({
    trigger: sel, start: 'top 50%', end: 'bottom 50%',
    onToggle: self => { if (self.isActive) { inShop = sel === '#shopZone'; setState(inShop ? 'p' + prod : s); } },
  });

  /* ---------- HERO: il turbo si smonta in vista esplosa mentre scorri ---------- */
  const hs = { trigger: '#hero', start: 'top top', end: 'bottom top', scrub: true };
  G.to(S, { explode: 1, ease: 'power1.inOut', scrollTrigger: { trigger: '#heroZone', start: 'top top', end: 'bottom 55%', scrub: 1 } });
  G.to('#title', { yPercent: -40, rotateX: 40, opacity: 0, ease: 'none', transformPerspective: 900, transformOrigin: '50% 100%', scrollTrigger: { ...hs, end: 'bottom 30%' } });
  G.to('#hero .lede, .hud', { y: -60, opacity: 0, stagger: .04, ease: 'none', scrollTrigger: { ...hs, start: '5% top', end: '55% top' } });
  G.to('#heroCta', { autoAlpha: 0, ease: 'none', scrollTrigger: { ...hs, start: '10% top', end: '45% top' } });
  const cta = $('#heroCta');
  cta.addEventListener('pointerenter', () => G.to(S, { boost: .45, duration: .5, ease: 'power2.out' }));
  cta.addEventListener('pointerleave', () => G.to(S, { boost: 0, duration: 1.2, ease: 'power2.out' }));

  /* ---------- PARTENZA: semaforo comandato dallo scroll ---------- */
  const lns = $$('.launch .ln'), go = $('.launch .go');
  G.set(lns, { opacity: 0, yPercent: 60, rotateX: -70, transformPerspective: 800 });
  G.set(go, { opacity: 0, scale: .4 });
  G.timeline({
    defaults: { ease: 'power3.out' },
    scrollTrigger: { trigger: '#launch', start: 'top top', end: '+=260%', pin: true, scrub: .8 },
  })
    .to(S, { lights: 5.99, duration: 6, ease: 'none' }, 0)
    .to(lns[0], { opacity: 1, yPercent: 0, rotateX: 0, duration: 1 }, .6)
    .to(lns[0], { opacity: .22, duration: .8 }, 2.4)
    .to(lns[1], { opacity: 1, yPercent: 0, rotateX: 0, duration: 1 }, 2.4)
    .to(lns[1], { opacity: .22, duration: .8 }, 4.2)
    .to(lns[2], { opacity: 1, yPercent: 0, rotateX: 0, duration: 1 }, 4.2)
    .addLabel('via', 6.6)
    .to(S, { lights: 0, duration: .01 }, 'via')
    .to(S, { go: 1, duration: 1.4, ease: 'power2.in' }, 'via')
    .to(S, { boost: 1, duration: .5, ease: 'power2.in' }, 'via')
    .to(lns, { opacity: 0, scale: 1.8, yPercent: -30, duration: .8, stagger: .05, ease: 'power2.in' }, 'via')
    .to(go, { opacity: 1, scale: 1, duration: .6, ease: 'back.out(2)' }, 'via+=.2')
    .to(go, { scale: 4, opacity: 0, duration: 1.2, ease: 'power2.in' }, 'via+=1.4')
    .to(S, { boost: 0, duration: 1.4, ease: 'power2.out' }, 'via+=1.4');

  /* ---------- NEGOZIO: palco fisso, un prodotto alla volta ---------- */
  const panels = $$('.panel'), n = panels.length;
  panels.forEach(p => {
    const sp = SplitText.create(p.querySelector('h3'), { type: 'words,chars' });
    G.set(sp.chars, { transformPerspective: 600, transformOrigin: '50% 100%' });
    p._chars = sp.chars;
  });
  const enter = (p, dir) => {
    G.set(p, { autoAlpha: 1 });
    G.set(p.querySelectorAll('.pp'), { opacity: 1, y: 0 });
    return G.timeline()
      .fromTo(p._chars, { yPercent: 110 * dir, rotateX: -90 * dir, opacity: 0 }, { yPercent: 0, rotateX: 0, opacity: 1, duration: 1, stagger: .022, ease: 'expo.out' })
      .fromTo(p.querySelectorAll('.pp:not(h3)'), { y: 26 * dir, opacity: 0 }, { y: 0, opacity: 1, duration: .8, stagger: .06, ease: 'power3.out' }, .1);
  };
  const leave = (p, dir) => G.timeline()
    .to(p.querySelectorAll('.pp'), { y: -26 * dir, opacity: 0, duration: .26, stagger: .02, ease: 'power2.in' })
    .set(p, { autoAlpha: 0 });
  let cur = 0, ptl = null;
  const showProduct = i => {
    if (i === cur) return;
    const dir = i > cur ? 1 : -1, from = panels[cur], to = panels[i];
    if (ptl) ptl.progress(1).kill();
    panels.forEach((p, j) => { p.inert = j !== i; if (j !== i && j !== cur) G.set(p, { autoAlpha: 0 }); });
    cur = i;
    ptl = G.timeline().add(leave(from, dir)).add(enter(to, dir), '-=.04');
    $$('#pnav button').forEach((b, j) => b.toggleAttribute('aria-current', j === i));
    prod = i;
    if (inShop) setState('p' + i);
  };
  G.set(panels[0].querySelectorAll('.pp'), { opacity: 0 });
  ScrollTrigger.create({ trigger: '#acquisti', start: 'top 55%', once: true, onEnter: () => enter(panels[0], 1) });
  G.from('.shop-head > *', { y: 30, opacity: 0, stagger: .08, duration: .9, ease: 'power3.out', scrollTrigger: { trigger: '#acquisti', start: 'top 60%' } });
  const shopST = ScrollTrigger.create({
    trigger: '#acquisti', start: 'top top', end: () => '+=' + innerHeight * (n - 1) * .9, pin: true,
    snap: { snapTo: 1 / (n - 1), duration: { min: .2, max: .55 }, delay: .1, ease: 'power2.inOut' },
    onUpdate: self => showProduct(Math.round(self.progress * (n - 1))),
  });
  $$('#pnav button').forEach(b => b.onclick = () => {
    const y = shopST.start + (shopST.end - shopST.start) * (+b.dataset.go) / (n - 1) + 1;
    lenis ? lenis.scrollTo(y, { duration: 1.2 }) : scrollTo({ top: y });
  });

  // le zone vanno create dopo i pin, così ScrollTrigger calcola bene le altezze
  zone('#heroZone', 'hero'); zone('#launchZone', 'launch'); zone('#shopZone', 'p0'); zone('#crewZone', 'crew');

  /* ---------- CREW ---------- */
  const ct = SplitText.create('.crew-t', { type: 'words,chars' });
  G.set(ct.chars, { transformPerspective: 600, transformOrigin: '50% 100%' });
  G.from(ct.chars, { yPercent: 120, rotateX: -100, opacity: 0, stagger: .025, ease: 'power3.out', scrollTrigger: { trigger: '#crew', start: 'top 85%', end: 'top 35%', scrub: 1 } });
  G.from('.crew-p, .roles, .role-d, .apply > *', { y: 40, opacity: 0, stagger: .06, duration: 1, ease: 'expo.out', scrollTrigger: { trigger: '.crew-p', start: 'top 85%' } });

  ScrollTrigger.refresh();
}

/* ---------- intro dopo il preloader: il turbo si monta pezzo per pezzo ---------- */
function intro() {
  S.state = 'hero';
  G.fromTo(S, { boost: 1 }, { boost: 0, duration: 2.6, ease: 'power3.out' });
  G.to(S, { assemble: 1, duration: 2.6, ease: 'power3.inOut', delay: .15 });
  const sp = SplitText.create('#title .line', { type: 'chars' });
  G.set('#title', { autoAlpha: 1 });
  G.set(sp.chars, { transformPerspective: 700, transformOrigin: '50% 100%' });
  G.from(sp.chars, { yPercent: 130, rotateX: -95, rotateY: 25, z: -200, stagger: .035, duration: 1.3, ease: 'expo.out', delay: .25 });
  G.from('#hero .lede, #heroCta, .hud, .top > *', { y: 24, opacity: 0, stagger: .07, duration: 1, ease: 'power3.out', delay: .8 });
}

boot();
