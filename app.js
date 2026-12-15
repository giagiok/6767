/* =========================================================
   L'AGENZIA — negozio + animazioni
   Librerie (tutte gratis): GSAP + ScrollTrigger + SplitText + MotionPath, Lenis, Three.js
   Tutto si muove con lo scroll (rotellina, trackpad o dito): nessun tasto da premere.
   ========================================================= */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const G = window.gsap;                     // se la CDN non risponde, il negozio funziona lo stesso
const ANIM = !!G && !RM;
if (!ANIM) document.documentElement.classList.remove('anim');

/* ---------- PRODOTTI (per cambiare prezzi o testi, modifica qui) ----------
   t = prezzo con soldi rintracciabili, n = prezzo con soldi non rintracciabili
   tele = righe della scheda "telemetria" [etichetta, valore, unità, riempimento barra 0..100] */
const P = [
  { id: 'nos', name: 'NOS 3.0', badge: 'Terza versione', desc: 'Iniezione di N₂O con fiamme e botto, spurgo e dashboard integrata.', f: ['Getto di fiamme in apertura e chiusura', 'Max 5 secondi continui', 'Nitrous Purge System', 'Dashboard livello N₂O'], t: 15000, n: 25000,
    tele: [['Pressione N₂O', '1050', 'psi', 82], ['Erogazione max', '5.0', 's', 100], ['Purge system', 'ON', '', 100]] },
  { id: 'al', name: 'Antilag 2.0', badge: 'Più risposta', desc: 'Il turbo torna a spingere senza lunghe attese.', f: ['Risposta del turbo più immediata', 'Meno attesa quando riaccelleri', 'Personalizzabile: suono, colore, fiammata', 'Durata dello scoppiettio e giri di attivazione'], t: 70000, n: 135000,
    tele: [['Pressione turbo', '1.8', 'bar', 90], ['Attivazione', '65', '% giri', 65], ['Scoppiettio', '1.2', 's', 60]] },
  { id: 'lc', name: 'Launch Control 2.0', badge: 'Più controllo', desc: 'Partenze da fermo più precise e costanti.', f: ['Partenze più precise e regolari', "Migliore gestione dell'accelerazione iniziale", 'Maggiore controllo allo scatto'], t: 30000, n: 50000,
    tele: [['Giri di lancio', '4500', 'rpm', 64], ['Trazione', '98', '%', 98], ['Stato', 'ARMED', '', 100]] },
  { id: 'bd', name: 'Bundle Performance', badge: 'Il massimo, insieme', desc: 'Antilag 2.0 e Launch Control 2.0 lavorano insieme e si potenziano a vicenda.', f: ['Antilag 2.0 incluso', 'Launch Control 2.0 incluso', 'Funzionamento simultaneo', 'Prestazioni amplificate'], t: 90000, n: 170000,
    tele: [['Antilag', '2.0', '', 100], ['Launch control', '2.0', '', 100], ['Sinergia', '100', '%', 100]] },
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
const pad2 = n => String(n).padStart(2, '0');

let scene = null;                           // API della scena 3D (se WebGL va)
// ogni visita riparte da zero: pagina in cima (home dopo l'avvio) e carrello vuoto
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
if (location.hash) history.replaceState(null, '', location.pathname + location.search);
scrollTo(0, 0);
addEventListener('pageshow', e => { if (e.persisted) location.reload(); });   // tornando indietro dalla cache del browser
let S = { q: -1, warp: 0, boost: 0, mode: 0, assemble: 0, explode: 0, mx: 0, my: 0, turboOpen: 0 };
let lenis = null;

/* ---------- testo che si "decodifica" (stile terminale) ---------- */
const GLYPHS = '▮▯/\\_-+<>=01#ABCDEFXZ$%';
function scramble(el, text, dur = .8) {
  if (!el) return;
  text = text ?? el.dataset.text ?? el.textContent;
  el.dataset.text = text;
  if (!ANIM) { el.textContent = text; return; }
  const t0 = performance.now(), n = text.length;
  cancelAnimationFrame(el._raf);
  const step = now => {
    const p = Math.min(1, (now - t0) / (dur * 1000));
    let out = '';
    for (let i = 0; i < n; i++) {
      const ch = text[i];
      if (ch === ' ' || p * n * 1.3 - i * .3 > i * .3 + 1) out += ch;
      else out += GLYPHS[(Math.random() * GLYPHS.length) | 0];
    }
    el.textContent = p >= 1 ? text : out;
    if (p < 1) el._raf = requestAnimationFrame(step);
  };
  el._raf = requestAnimationFrame(step);
}

/* =========================================================
   NEGOZIO
   ========================================================= */
let cart = [], mode = 't', cm = 't';

$('#stage').innerHTML = P.map((p, i) => `
<article class="panel" id="p-${p.id}" data-i="${i}" aria-labelledby="h-${p.id}"${i ? ' inert' : ''}>
  <div class="pp"><p class="p-idx mono"><b>${pad2(i + 1)}</b><i></i>${pad2(P.length)} &nbsp;// SEZ.B/${pad2(i + 1)}</p></div>
  <div class="pp"><p class="badge">${p.badge}</p></div>
  <h3 class="chrome" id="h-${p.id}">${p.name}</h3>
  <div class="pp"><p class="desc">${p.desc}</p><ul class="feats">${p.f.map(x => `<li>${x}</li>`).join('')}</ul></div>
  ${p.id === 'bd' ? '<div class="pp"><p class="save" id="save"></p></div>' : ''}
  <div class="pp"><div class="mode" role="group" aria-label="Come paghi"><button type="button" data-mode="t" aria-pressed="${mode === 't'}"><i></i>Rintracciabili</button><button type="button" data-mode="n" aria-pressed="${mode === 'n'}"><i></i>Non rintracciabili</button></div></div>
  <div class="pp"><div class="buy">
    <p class="price"><b class="pv" data-p="${p.id}">${fmt(p.t)}</b><small class="pm">Soldi rintracciabili</small></p>
    <button class="btn primary add mag" type="button" data-id="${p.id}">${CFG_IDS.includes(p.id) ? 'Configura e aggiungi' : 'Aggiungi al carrello'}</button>
  </div></div>
</article>`).join('');
$('#pnav').innerHTML = P.map((p, i) => `<button type="button" data-go="${i}"${i ? '' : ' aria-current="true"'}><b>${pad2(i + 1)}</b>${p.name}</button>`).join('');

/* una scheda telemetria per ogni prodotto: ferma in alto a destra del suo prodotto, scorre via insieme a lui */
const teles = P.map((p, i) => {
  const el = document.createElement('aside');
  el.className = 'tele mono'; el.setAttribute('aria-hidden', 'true');
  el.innerHTML = `<p class="tele-h"><span class="tele-t">TELEMETRIA // ${pad2(i + 1)}</span><i></i></p><div class="tele-rows">${p.tele.map(r => `<div class="tele-row"><span>${r[0]}</span><b><span class="tv">${r[1]}</span><small>${r[2]}</small></b><s style="--v:${r[3]}%"></s></div>`).join('')}</div>`;
  $('#turboTip').before(el);
  return el;
});
/* quando il prodotto diventa attivo i valori si "decodificano" e le barre si riempiono */
function renderTele(i) {
  const p = P[i], el = teles[i];
  scramble($('.tele-t', el), `TELEMETRIA // ${pad2(i + 1)}`, .6);
  $$('.tv', el).forEach((v, j) => scramble(v, p.tele[j][1], .9));
  $$('s', el).forEach(b => b.style.setProperty('--v', '0%'));
  requestAnimationFrame(() => requestAnimationFrame(() => $$('s', el).forEach((b, j) => b.style.setProperty('--v', p.tele[j][3] + '%'))));
}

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
  $$('.mode').forEach(g => {
    const b = $('[data-mode][aria-pressed="true"]', g); if (!b) return;
    g.style.setProperty('--x', b.offsetLeft + 'px');
    g.style.setProperty('--w', b.offsetWidth + 'px');
  });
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
    if (scene) { if (m === 'n') scene.pop(); scene.glitch && scene.glitch(); }
    // glitch anche sull'interfaccia (mezzo secondo)
    document.body.classList.remove('glitch'); void document.body.offsetWidth;
    document.body.classList.add('glitch');
    clearTimeout(setMode._t); setMode._t = setTimeout(() => document.body.classList.remove('glitch'), 560);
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
  // arco che resta sempre dentro lo schermo e atterra esattamente sull'icona del carrello
  const cx = x0 + (x1 - x0) * .35, cy = Math.max(y1 + 70, Math.min(y0, y1 + (y0 - y1) * .25));
  G.to(d, {
    duration: .85, ease: 'power2.inOut',
    motionPath: { path: [{ x: x0, y: y0 }, { x: cx, y: cy }, { x: x1, y: y1 }], curviness: 1.1 },
    scale: .6,
    onComplete: () => {
      bump();
      G.to(d, { scale: 2.6, opacity: 0, duration: .35, ease: 'power2.out', onComplete: () => d.remove() });
    },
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

/* apertura/chiusura animata dei dialog: si "accendono" da una linea di scansione,
   come il preloader, poi i contenuti entrano a cascata e i titoli si decodificano */
function showDlg(d) {
  if (!d.open) d.showModal();
  lenis && lenis.stop();
  if (!ANIM) return;
  const p = d.firstElementChild, scan = $('.dlg-scan', p), items = $$('[data-in]', p);
  G.killTweensOf([p, scan, ...items]);
  // configuratore: di traverso, da sinistra verso destra (l'auto 3D è a destra)
  if (d.id === 'cfg') G.set(p, innerWidth > 900 ? { transformPerspective: 1250, rotationY: 19, rotationX: 2.5, rotationZ: -.6, transformOrigin: '0% 50%' } : { rotationY: 0, rotationX: 0 });
  G.timeline()
    .fromTo(p, { clipPath: 'inset(50% 0% 50% 0%)', scaleX: .92, opacity: 1 }, { clipPath: 'inset(0% 0% 0% 0%)', scaleX: 1, duration: .75, ease: 'expo.inOut' }, 0)
    .fromTo(scan, { top: '50%', opacity: 1 }, { top: '100%', opacity: 0, duration: .75, ease: 'expo.inOut' }, 0)
    .fromTo(items, { y: 26, opacity: 0, filter: 'blur(6px)' }, { y: 0, opacity: 1, filter: 'blur(0px)', duration: .6, stagger: .05, ease: 'power3.out', clearProps: 'filter' }, .32);
  $$('[data-scramble]', p).forEach(el => scramble(el, el.dataset.text || el.textContent, .9));
}
function hideDlg(d, after) {
  if (!d.open) return;
  const done = () => { d.close(); lenis && !isOpen && lenis.start(); after && after(); };
  if (!ANIM) { done(); return; }
  const p = d.firstElementChild, scan = $('.dlg-scan', p);
  G.killTweensOf([p, scan]);
  G.timeline({ onComplete: done })
    .to($$('[data-in]', p), { opacity: 0, y: -10, duration: .18, stagger: .02, ease: 'power2.in' }, 0)
    .fromTo(scan, { top: '0%', opacity: 1 }, { top: '50%', duration: .4, ease: 'expo.in' }, .05)
    .to(p, { clipPath: 'inset(50% 0% 50% 0%)', scaleX: .92, duration: .4, ease: 'expo.in' }, .05);
}
thx.addEventListener('cancel', e => { e.preventDefault(); hideDlg(thx); });
thx.addEventListener('click', e => { if (e.target === thx) hideDlg(thx); });
$('#cfg').addEventListener('cancel', e => e.preventDefault());       // il configuratore si chiude solo con la X

/* ---------- configuratore Antilag (Antilag 2.0 e Bundle Performance) ---------- */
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
  $('#alsBar').style.setProperty('--v', it.als + '%');
  $('#intN').innerHTML = `<span>ALS ≥ <b>${it.als}%</b> giri</span><span>Durata <b>${String(it.dur).replace('.', ',')}s</b></span>`;
  $('#colN').textContent = COLS[st.c][0];
  $('#fV').textContent = st.f.toFixed(1) + '×'; $('#pV').textContent = st.p + '%';
  $('#rF').value = st.f; $('#rP').value = st.p;
  $('#rF').parentElement.style.setProperty('--v', ((st.f - .5) / 3 * 100) + '%');
  $('#rP').parentElement.style.setProperty('--v', st.p + '%');
  // la Skyline 3D usa le stesse impostazioni per le fiammate
  if (scene) scene.carCfg({ colHex: st.c ? COLS[st.c][1] : null, f: st.f, p: st.p, ints: st.i, als: it.als, dur: it.dur });
}
function openCfg(k, id) {
  editK = k; editId = id;
  const l = k && cart.find(x => x.k === k);
  st = l ? { ...l.cfg } : defCfg();
  dlg.classList.toggle('red', (l ? l.m : mode) === 'n');
  $('#cfgT').textContent = 'Configura il tuo Antilag 2.0' + (id === 'bd' ? ' · Bundle' : '');
  $('#cfgOk').textContent = k ? 'Salva modifiche' : 'Aggiungi al carrello';
  document.body.classList.add('cfg-on');
  sync(); showDlg(dlg); $('.cfg-b', dlg).scrollTop = 0;
  if (scene) scene.carShow(true);           // la Skyline appare (prima ologramma, poi reale)
}
function closeCfg() { stopSnd(); document.body.classList.remove('cfg-on'); if (scene) scene.carShow(false); hideDlg(dlg); }
dlg.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.s !== undefined) { st.s = +b.dataset.s; playSnd(st.s); if (scene) scene.carBurst(); }
  else if (b.dataset.i) st.i = b.dataset.i;
  else if (b.dataset.c !== undefined) st.c = +b.dataset.c;
  else return;
  sync();
});
$('#rF').addEventListener('input', e => { st.f = +e.target.value; sync(); });
$('#rP').addEventListener('input', e => { st.p = +e.target.value; sync(); });
$('#cfgX').onclick = $('#cfgNo').onclick = closeCfg;
dlg.addEventListener('close', () => { stopSnd(); document.body.classList.remove('cfg-on'); if (scene) scene.carShow(false); });
$('#cfgOk').onclick = () => {
  const adding = !editK;
  if (editK) { const l = cart.find(x => x.k === editK); if (l) l.cfg = { ...st }; }
  else cart.push({ k: editId + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), id: editId, m: mode, q: 1, cfg: { ...st } });
  renderCart();
  stopSnd();
  if (scene) scene.carShow(false);
  hideDlg(dlg, () => {
    if (!adding) return;
    flyToCart($(`.add[data-id="${editId}"]`));
    if (scene) scene.pop();
  });
};

/* ---------- turbo dell'Antilag: clic = smonta / rimonta ---------- */
document.addEventListener('click', e => {
  if (!scene || !scene.pickTurbo || e.target.closest('a, button, input, label, select, textarea, dialog, .cart')) return;
  if (scene.pickTurbo(e.clientX, e.clientY)) S.turboOpen = S.turboOpen ? 0 : 1;
});
let hoverT = 0;
document.addEventListener('pointermove', e => {
  const now = performance.now(); if (now - hoverT < 90 || !scene || !scene.pickTurbo) return; hoverT = now;
  document.documentElement.classList.toggle('turbo-hover', !!scene.pickTurbo(e.clientX, e.clientY));
}, { passive: true });

/* ---------- termini di servizio / privacy ---------- */
const legal = $('#legal');
document.addEventListener('click', e => {
  const b = e.target.closest('[data-legal]'); if (!b) return;
  const tos = b.dataset.legal === 'tos';
  $('#legalT').textContent = tos ? 'Termini di servizio' : 'Privacy';
  $('#legalBody').replaceChildren($(tos ? '#tpl-tos' : '#tpl-privacy').content.cloneNode(true));
  showDlg(legal); $('.legal-b').scrollTop = 0;
});
$('#legalX').onclick = () => hideDlg(legal);
legal.addEventListener('cancel', e => { e.preventDefault(); hideDlg(legal); });
legal.addEventListener('click', e => { if (e.target === legal) hideDlg(legal); });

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
   HUD: orologio, ticker, sezione corrente
   ========================================================= */
$('#tick').textContent = ('LOG 0451 // N2O 1050PSI <<<< ALS ARMED // BOOST 1.8BAR // LC 4500RPM // SYNC OK // L\'AGENZIA PERFORMANCE DIVISION // ').repeat(4);
const clock = () => { const d = new Date(); $('#hClock').textContent = `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`; };
clock(); setInterval(clock, 1000);
let secNow = '';
function setSection(code, tag) {
  if (code === secNow) return; secNow = code;
  scramble($('#hSec'), code, .6); scramble($('#hTag'), tag, .8);
}

/* =========================================================
   SCENA 3D + ANIMAZIONI
   ========================================================= */
const pre = { p: 0, target: 0 };
async function loadScene() {
  try {
    const mod = await import('./scene.js?v=20261215c');
    Object.assign(mod.S, { mode: S.mode, assemble: ANIM ? 0 : 1, q: S.q });
    S = mod.S;
    scene = await mod.initScene($('#gl'), { reduced: RM, onProgress: f => { pre.target = f; } });
  } catch (e) {
    console.warn('Scena 3D non disponibile, il sito funziona lo stesso.', e);
    document.body.classList.add('no-gl');
  }
  pre.target = 1;
}
const timeout = ms => new Promise(r => setTimeout(r, ms));

/* ---------- intro: l'interfaccia si avvia e fa apparire il logo ----------
   l'anello segue il vero caricamento dei modelli 3D; le animazioni sono in CSS
   (girano sulla scheda video: restano fluide anche mentre il computer carica) */
const preEl = $('#pre'), ringFg = $('#ringFg'), RING = 2 * Math.PI * 104;
let preMsg = '';
function drawPre() {
  $('#preRpm').textContent = Math.round(pre.p * 100);
  ringFg.style.strokeDashoffset = (RING * (1 - pre.p)).toFixed(1);
  const msg = pre.p < .3 ? 'Avvio sistema' : pre.p < .85 ? 'Caricamento modelli 3D' : 'Sincronizzazione';
  if (msg !== preMsg) { preMsg = msg; scramble($('#preT'), msg, .5); }
}
/* riga del log di avvio, in basso a sinistra */
function bootLog(txt, st = '', cls = '') {
  const p = document.createElement('p');
  p.innerHTML = `<span></span>${st ? ` <b class="${cls || 'ok'}">${st}</b>` : ''}`;
  $('#bootLog').appendChild(p);
  scramble(p.firstChild, txt, .45);
  p.animate && p.animate([{ opacity: 0, transform: 'translateX(-10px)' }, { opacity: 1, transform: 'none' }], { duration: 300, easing: 'ease-out' });
  return p;
}

async function boot() {
  const ready = Promise.race([loadScene(), timeout(12000)]);
  if (!ANIM) {
    await ready;
    preEl.remove(); document.body.classList.remove('loading');
    placePill(); placeRole(false);
    setupStatic();
    return;
  }
  G.registerPlugin(ScrollTrigger, SplitText, MotionPathPlugin);
  ScrollTrigger.config({ ignoreMobileResize: true });
  G.ticker.lagSmoothing(0);
  requestAnimationFrame(() => requestAnimationFrame(() => preEl.classList.add('on')));
  bootLog("> AGENZIA OS // V2.0", 'BOOT', 'hi');
  setTimeout(() => bootLog('> avvio interfaccia ..........', 'OK'), 420);
  let modelLine = null;
  setTimeout(() => { modelLine = bootLog('> caricamento modelli 3D .....', '0%', 'hi'); }, 850);
  const tick = () => {
    pre.p += (Math.max(pre.target * .97, Math.min(pre.p + .004, .3)) - pre.p) * .12; drawPre();
    if (modelLine) modelLine.lastChild.textContent = Math.round(pre.p * 100) + '%';
  };
  const iv = setInterval(tick, 50);
  await Promise.all([ready, document.fonts ? document.fonts.ready : null, timeout(2600)]);
  clearInterval(iv);
  pre.p = 1; drawPre();
  if (modelLine) { modelLine.lastChild.textContent = 'OK'; modelLine.lastChild.className = 'ok'; }
  bootLog('> sincronizzazione telemetria .', 'OK');
  preEl.classList.add('ready');
  // il sito si prepara dietro all'intro (lavoro pesante fatto adesso, non durante lo scroll)
  placePill(); placeRole(false);
  setupLenis();
  setupMotion();
  await timeout(500);
  bootLog('> benvenuto ne L\'Agenzia', '', '');
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  // uscita: l'anello si allarga oltre lo schermo e il nero si dissolve;
  // il logo dell'intro vola dove sta il logo 3D della pagina e li' diventa ologramma
  const img = $('.pre-logo'), tgt = scene && scene.logoRect ? scene.logoRect() : null;
  preEl.classList.remove('ready');
  preEl.classList.add('out');
  setTimeout(() => { document.body.classList.remove('loading'); intro(); }, 380);
  if (tgt && img.animate) {
    const r0 = img.getBoundingClientRect();
    const s = (tgt.w / .766) / r0.width;                       // il disegno occupa il 76,6% del PNG
    const dx = tgt.x - (r0.left + r0.width / 2), dy = tgt.y - (r0.top + r0.height / 2);
    img.animate([{ transform: 'translate(0, 0) scale(1)' }, { transform: `translate(${dx}px, ${dy}px) scale(${s})` }],
      { duration: 1050, easing: 'cubic-bezier(.65, 0, .25, 1)', fill: 'forwards' });
    setTimeout(() => G.to(S, { assemble: 1, duration: 1.35, ease: 'power2.inOut' }), 780);
    img.animate([{ opacity: 1, filter: 'blur(0px) drop-shadow(0 0 24px rgba(31,107,255,.55))' },
                 { opacity: 0, filter: 'blur(6px) drop-shadow(0 0 40px rgba(61,134,255,.9)) brightness(1.6)' }],
      { duration: 650, delay: 950, easing: 'ease-in', fill: 'forwards' });
    setTimeout(() => preEl.classList.add('gone'), 1650);
    setTimeout(() => preEl.remove(), 2300);
  } else {
    G.to(S, { assemble: 1, duration: 1.6, ease: 'power2.inOut', delay: .3 });
    preEl.classList.add('gone');
    setTimeout(() => preEl.remove(), 1700);
  }
}

/* =========================================================
   RACERS: fumo e abbaglianti della R34 dietro ogni pilota (WebGL), passando sopra si accendono
   ========================================================= */
(function racers() {
  const sec = $('#racers'), cv = $('.rc-gl'), rcs = $$('.rc'), caps = $$('.rc-cap');
  if (!sec || !cv) return;
  const lamp = rcs.map(() => ({ v: .24, on: false, t0: 0 }));
  const setOn = (i, v) => {
    rcs.forEach((el, j) => { const o = j === i && v; el.classList.toggle('on', o); caps[j] && caps[j].classList.toggle('on', o); if (o !== lamp[j].on) { lamp[j].on = o; lamp[j].t0 = performance.now(); } });
  };
  rcs.forEach((el, i) => {
    el.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') setOn(i, true); });
    el.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') setOn(i, false); });
    el.addEventListener('click', () => setOn(i, !lamp[i].on));
    el.addEventListener('focus', () => setOn(i, true));
    el.addEventListener('blur', () => setOn(i, false));
  });
  const gl = cv.getContext('webgl', { antialias: false, alpha: false, premultipliedAlpha: false });
  if (!gl) { sec.style.background = '#07080b'; return; }
  const VS = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }';
  const FS = `precision highp float;
  uniform vec2 uRes; uniform float uTime; uniform float uFade; uniform vec3 uL[8]; uniform vec3 uBg;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), f.x), f.y); }
  float fbm(vec2 p) { float v = 0., a = .5; for (int i = 0; i < 6; i++) { v += a * noise(p); p = p * 2.03 + vec2(1.7, 9.2); a *= .5; } return v; }
  void main() {
    vec2 fc = gl_FragCoord.xy, uv = fc / uRes;
    vec2 p = vec2(uv.x * uRes.x / uRes.y, uv.y);
    float t = uTime * .035;
    // fumo: nuvole lente con deformazione (domain warping), piu' dense in alto e a mezz'altezza
    vec2 q = vec2(fbm(p * 1.5 + vec2(t, 0.)), fbm(p * 1.5 + vec2(-t * .8, 4.3)));
    float den = fbm(p * 2.1 + q * 1.6 + vec2(t * 1.4, t * .25));
    den = smoothstep(.28, .95, den);
    den *= .45 + .85 * smoothstep(.15, .55, uv.y);
    den *= .55 + .45 * uFade;
    vec3 col = vec3(.014, .016, .021) + vec3(.2, .21, .24) * den * .5;
    for (int k = 0; k < 8; k++) {
      vec2 d = (fc - uL[k].xy) / uRes.y; float r = length(d), I = uL[k].z * uFade;
      // luce che si diffonde nel fumo (volumetrica) + disco del faro con alone e una lieve striscia orizzontale
      float glow = I * (.75 * exp(-r * 9.) + .34 * exp(-r * 3.) + .08 * exp(-r * 1.1));
      float scat = glow * (.32 + den * 1.7);
      float rad = .016;
      float core = smoothstep(rad, rad * .7, r);
      float halo = exp(-r * r * 6000.) * .8 + exp(-r * 32.) * .3 + smoothstep(rad * 1.5, rad * 1.15, r) * smoothstep(rad * .95, rad * 1.15, r) * .5;
      float streak = exp(-abs(d.y) * 300.) * exp(-abs(d.x) * 6.5) * .22;
      col += vec3(.84, .9, 1.) * (scat + core * (.9 + I * 1.2) * uFade + (halo + streak) * I);
    }
    col = 1. - exp(-col * 1.3);
    col *= mix(.35, 1., smoothstep(0., .45, uv.y));              // buio verso terra
    col = mix(uBg, col, smoothstep(1., .78, uv.y));               // in alto sfuma nel colore del sito
    col += (hash(fc + fract(uTime) * 61.) - .5) * .012;           // grana
    gl_FragColor = vec4(col, 1.);
  }`;
  const sh = (type, src) => { const o = gl.createShader(type); gl.shaderSource(o, src); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) console.warn(gl.getShaderInfoLog(o)); return o; };
  const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr); gl.useProgram(pr);
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const ap = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(ap); gl.vertexAttribPointer(ap, 2, gl.FLOAT, false, 0, 0);
  const U = n => gl.getUniformLocation(pr, n);
  const uRes = U('uRes'), uTime = U('uTime'), uFade = U('uFade'), uL = U('uL'), uBg = U('uBg');
  gl.uniform3f(uBg, 34 / 255, 37 / 255, 49 / 255);
  let k = 1, W = 1, H = 1, pos = [];
  const resize = () => {
    k = Math.min(devicePixelRatio || 1, 1.5) * .8;
    W = Math.max(1, Math.round(sec.clientWidth * k)); H = Math.max(1, Math.round(sec.clientHeight * k));
    cv.width = W; cv.height = H; gl.viewport(0, 0, W, H); gl.uniform2f(uRes, W, H);
    // fari: due per pilota (destro e sinistro della R34), all'altezza dei fianchi, in parte dietro la sagoma
    const sr = sec.getBoundingClientRect();
    pos = rcs.map(el => { const r = el.getBoundingClientRect(); const cx = r.left - sr.left + r.width / 2, sp = r.width * .36;
      return [cx - sp, cx + sp].map(x => [x * k, (sr.height * (1 - .625)) * k]); });
  };
  addEventListener('resize', resize); resize();
  const arr = new Float32Array(24), row = $('.rc-row'), capRow = $('.rc-caps');
  let vis = false, raf = 0, fadeS = 0;
  const flash = dt => (dt < .07 || (dt > .16 && dt < .23)) ? 2.8 : dt < .3 ? .5 : 2.2;    // doppio lampeggio, poi abbaglianti fissi
  const frame = now => {
    raf = vis ? requestAnimationFrame(frame) : 0;
    const r = sec.getBoundingClientRect(), vh = innerHeight;
    // continuita' con le sezioni vicine: entrando fumo e luci crescono e le sagome salgono, uscendo si spengono
    const enter = Math.min(1, Math.max(0, (vh - r.top) / vh)), exit = Math.min(1, Math.max(0, r.bottom / vh));
    const fade = Math.pow(Math.min(enter, exit * 1.15), 1.4);
    fadeS += (fade - fadeS) * .18;
    if (ANIM) { const tf = `translate3d(0,${((1 - enter) * 14 - (1 - Math.min(1, exit)) * 6).toFixed(2)}vh,0)`, op = Math.min(1, enter * 1.6).toFixed(3); row.style.transform = capRow.style.transform = tf; row.style.opacity = capRow.style.opacity = op; }
    lamp.forEach((l, i) => {
      const dt = (now - l.t0) / 1000, want = l.on ? flash(dt) : .24;
      l.v += (want - l.v) * (l.on && dt < .3 ? .6 : .09);
      pos[i].forEach((pp, j) => { arr.set([pp[0], pp[1], l.v], (i * 2 + j) * 3); });
    });
    gl.uniform3fv(uL, arr); gl.uniform1f(uTime, now / 1000); gl.uniform1f(uFade, ANIM ? fadeS : 1);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  new IntersectionObserver(es => { vis = es[0].isIntersecting; if (vis && !raf) { resize(); raf = requestAnimationFrame(frame); } }, { rootMargin: '10% 0px' }).observe(sec);
})();

function setupStatic() {
  S.q = -1;
  const io = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    if (e.target.id === 'heroZone') S.q = -1;
    else if (e.target.id === 'crewZone' || e.target.id === 'racersZone') S.q = 4;
    else if (e.target.classList.contains('panel')) S.q = +e.target.dataset.i;
  }), { rootMargin: '-45% 0px -45% 0px' });
  ['#heroZone', '#racersZone', '#crewZone'].forEach(s => io.observe($(s)));
  $$('.panel').forEach(p => { p.inert = false; io.observe(p); });
}

function setupLenis() {
  if (!window.Lenis) return;
  lenis = new Lenis({ lerp: .075, wheelMultiplier: .9, touchMultiplier: 1.4 });
  // si riparte sempre dalla home (niente posizione ricordata da browser o ScrollTrigger)
  if (ScrollTrigger.clearScrollMemory) ScrollTrigger.clearScrollMemory('manual');
  scrollTo(0, 0); lenis.scrollTo(0, { immediate: true, force: true });
  lenis.on('scroll', ScrollTrigger.update);
  G.ticker.add(t => lenis.raf(t * 1000));
  G.ticker.lagSmoothing(0);
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href^="#"]'); if (!a) return;
    const id = a.getAttribute('href');
    let el = id === '#top' ? 0 : $(id); if (el === null) return;
    e.preventDefault();
    if (id === '#acquisti' && shopST) el = shopST.start + 2;
    lenis.scrollTo(el, { duration: 2.2, easing: t => 1 - Math.pow(1 - t, 4) });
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

/* divide un titolo cromato in lettere animabili */
function splitChrome(el) {
  const sp = SplitText.create(el, { type: 'words,chars', wordsClass: 'word', charsClass: 'char' });
  el.classList.add('split');
  G.set(sp.chars, { transformPerspective: 600, transformOrigin: '50% 100%' });
  return sp.chars;
}

let shopST = null, titleChars = [];
function setupMotion() {
  $$('.mag').forEach(magnetic);
  addEventListener('pointermove', e => {
    if (e.pointerType === 'touch') return;
    const mx = e.clientX / innerWidth * 2 - 1, my = e.clientY / innerHeight * 2 - 1;
    G.to(S, { mx, my, duration: 1.2, ease: 'power2.out', overwrite: 'auto' });
  });

  /* velocità dello scroll -> scie, contagiri */
  let vT = 0;
  if (lenis) lenis.on('scroll', e => { vT = Math.min(1, Math.abs(e.velocity) / 55); });
  else ScrollTrigger.create({ onUpdate: s => { vT = Math.min(1, Math.abs(s.getVelocity()) / 3500); } });
  const rpm = $('#rpm');     // (contagiri in basso a destra rimosso: resta solo la velocita' per gli effetti)
  let lastR = -1;
  G.ticker.add(() => {
    vT *= .93;
    S.warp += (vT - S.warp) * .12;
    const r = Math.round((850 + Math.max(S.warp, S.boost) * 7650) / 10) * 10;
    if (rpm && r !== lastR) { lastR = r; rpm.textContent = r.toLocaleString('it-IT'); }
  });
  /* barra di avanzamento della pagina */
  if ($('#hProg')) G.to('#hProg', { scaleX: 1, ease: 'none', scrollTrigger: { trigger: document.body, start: 'top top', end: 'bottom bottom', scrub: .4 } });

  /* ---------- HERO: il turbo si smonta in vista esplosa mentre scorri ---------- */
  G.to(S, { explode: 1, ease: 'power1.inOut', scrollTrigger: { trigger: '#heroZone', start: 'top top', end: 'bottom bottom', scrub: 1 } });
  titleChars = splitChrome($('#title'));
  const hs = { trigger: '#hero', start: 'top top', end: 'bottom top', scrub: .6 };
  G.fromTo(titleChars, { yPercent: 0, rotateX: 0, opacity: 1, filter: 'blur(0px)' }, { yPercent: -60, rotateX: 70, opacity: 0, filter: 'blur(6px)', stagger: .02, ease: 'power1.in', immediateRender: false, scrollTrigger: { ...hs, end: 'bottom 25%' } });
  G.fromTo('#hero .kicker, #heroCta, #heroContact, .scroll-cue', { y: 0, opacity: 1 }, { y: -60, opacity: 0, stagger: .04, ease: 'none', immediateRender: false, scrollTrigger: { ...hs, start: '5% top', end: '55% top' } });
  $$('#heroCta, #heroContact').forEach(cta => {
    cta.addEventListener('pointerenter', () => G.to(S, { boost: .45, duration: .5, ease: 'power2.out' }));
    cta.addEventListener('pointerleave', () => G.to(S, { boost: 0, duration: 1.2, ease: 'power2.out' }));
  });

  /* ---------- NEGOZIO: palco fisso, i 4 prodotti scorrono col dito/rotellina ---------- */
  const panels = $$('.panel'), n = panels.length;
  panels.forEach(p => { p._chars = splitChrome(p.querySelector('h3')); p._items = p.querySelectorAll('.pp'); p._words = p.querySelectorAll('h3 .word'); p._out = p.querySelectorAll('.pp > *'); });
  /* liquid glass: la rifrazione la fa la scena 3D (scene.js, passo "glass") sotto ogni scheda; qui solo il riflesso che scorre */
  if (document.documentElement.classList.contains('anim')) {
    document.documentElement.classList.add('lg');
    panels.forEach(p => { const g = document.createElement('i'); g.className = 'glint'; g.setAttribute('aria-hidden', 'true'); p.prepend(g); });
  }
  // quattro schede affiancate: scorrono in orizzontale insieme ai modelli 3D (la posizione e' S.q, niente scambi a scatto)
  G.timeline({ scrollTrigger: { trigger: '#shopZone', start: 'top 85%', end: 'top 30%', scrub: .5 } })
    .from('.shop-head > *', { y: 30, opacity: 0, stagger: .1, duration: .4 }, 0)
    .from('#pnav', { opacity: 0, y: 30, duration: .4 }, .45);
  // i prodotti scorrono in verticale insieme ai loro modelli 3D: il successivo sale dal basso
  const turboTip = $('#turboTip');
  let teleX = -1, teleY = -1;
  // fra un prodotto e l'altro: separatore con il numero del prodotto in arrivo, linea a tacche e scansione
  const seps = P.slice(1).map((p, k) => {
    const el = document.createElement('div');
    el.className = 'sep'; el.setAttribute('aria-hidden', 'true');
    el.innerHTML = `<span class="sep-n">${pad2(k + 2)}</span><span class="sep-l mono">// SEZ.B/${pad2(k + 2)} — ${p.name}</span><i class="sep-line"><b></b></i>`;
    $('#stage').appendChild(el);
    return el;
  });
  const sep0 = document.createElement('div');
  sep0.className = 'sep sep0'; sep0.setAttribute('aria-hidden', 'true');
  sep0.innerHTML = `<span class="sep-n">01</span><span class="sep-l mono">// SEZ.B/01 — ${P[0].name}</span><i class="sep-line"><b></b></i>`;
  $('#turboTip').before(sep0);
  const placeCards = q => {
    seps.forEach((el, k) => {
      const dd = k + .5 - q;
      el.style.transform = `translate3d(0,${(dd * 135).toFixed(3)}vh,0)`;
      el.style.opacity = Math.max(0, 1 - Math.abs(dd) * 1.9).toFixed(3);
    });
    panels.forEach((p, i) => {
      const dd = i - q;
      p.style.transform = `translate3d(0,${(dd * 135).toFixed(3)}vh,0)`;
      const op = 1 - Math.min(1, Math.abs(dd) * 1.7);
      p.style.opacity = op.toFixed(3);
      p.style.visibility = op > .005 ? 'visible' : 'hidden';
    });
  };
  let prod = 0;
  const showProduct = i => {
    if (i === prod) return;
    prod = i;
    panels.forEach((p, j) => { p.inert = j !== i; });
    $$('#pnav button').forEach((b, j) => b.toggleAttribute('aria-current', j === i));
    renderTele(i);
    if (scene) i === 0 ? scene.purge() : i !== 2 && scene.pop();
  };
  shopST = ScrollTrigger.create({
    trigger: '#acquisti', start: 'top top', end: () => '+=' + innerHeight * (n - 1) * 1.4, pin: true,
    onUpdate: self => showProduct(Math.min(n - 1, Math.round(self.progress * (n - 1)))),
  });
  const prodY = i => shopST.start + (shopST.end - shopST.start) * i / (n - 1) + (i ? 0 : 1);
  const goProduct = (i, dur = 1.7) => lenis
    ? lenis.scrollTo(prodY(i), { duration: dur, easing: t => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2), lock: true })
    : scrollTo({ top: prodY(i), behavior: 'smooth' });
  $$('#pnav button').forEach(b => b.onclick = () => goProduct(+b.dataset.go, 1.8));

  /* posizione nella storia per la scena 3D: -1 hero, 0..3 prodotti, 4 crew */
  const qIn = ScrollTrigger.create({ trigger: '#shopZone', start: 'top bottom', end: 'top top' });
  const qOut = ScrollTrigger.create({ trigger: '#racersZone', start: 'top bottom', end: 'top 25%' });
  const inRacers = ScrollTrigger.create({ trigger: '#racersZone', start: 'top 50%', end: 'bottom 50%' });
  G.ticker.add(() => {
    S.q = -1 + qIn.progress + (n - 1) * shopST.progress + qOut.progress;
    placeCards(Math.max(0, Math.min(n - 1, S.q)));
    {   // "01" a meta' strada fra la home e il NOS, scorre con la pagina
      const dd = -.5 - S.q, op = document.body.classList.contains('cfg-on') || S.q < -.92 ? 0 : Math.max(0, 1 - Math.abs(dd) * 2.4);   // nella home non si vede: compare solo scorrendo
      sep0.style.opacity = op.toFixed(3);
      sep0.style.visibility = op > .005 ? 'visible' : 'hidden';
      if (op > .005) sep0.style.transform = `translate3d(0,${(dd * 100 - 24).toFixed(3)}vh,0)`;   // un po' sopra: non tocca il titolo "Acquisti"
    }
    // telemetrie olografiche: una per prodotto, ferme in alto a destra del loro prodotto e trascinate via con lui
    {
      const qc = Math.max(0, Math.min(n - 1, S.q)), off = S.q < 0 ? -S.q * 100 : S.q > n - 1 ? -(S.q - n + 1) * 75 : 0;
      const hide = document.body.classList.contains('cfg-on');
      const a = scene && scene.productAnchor ? scene.productAnchor() : null;
      teles.forEach((el, i) => {
        const dd = i - qc, vis = hide ? 0 : Math.max(0, 1 - Math.abs(dd) * 1.7);
        el.style.opacity = vis.toFixed(3);
        el.style.visibility = vis > .01 ? 'visible' : 'hidden';
        if (vis > .01) el.style.translate = `0 ${(dd * 135 + off).toFixed(3)}vh`;
        if (a && i === 0) {
          const w = el.offsetWidth, h = el.offsetHeight;
          const x = Math.min(innerWidth - w - 18, Math.max(18, a.x)), y = Math.min(innerHeight - h - 18, Math.max(76, a.y - h));
          if (Math.abs(x - teleX) > .5 || Math.abs(y - teleY) > .5) { teleX = x; teleY = y; teles.forEach(t => { t.style.left = x + 'px'; t.style.top = y + 'px'; }); }
        }
      });
    }
    // scritta sotto al turbo dell'Antilag
    const tip = scene && scene.turboTip && Math.abs(S.q - 1) < .4 && !document.body.classList.contains('cfg-on') ? scene.turboTip() : null;
    if (tip) {
      turboTip.style.transform = `translate3d(${tip.x.toFixed(1)}px,${tip.y.toFixed(1)}px,0) translateX(-50%)`;
      turboTip.style.opacity = Math.max(0, 1 - Math.abs(S.q - 1) * 3).toFixed(3);
      const t = S.turboOpen ? 'Clicca per rimontare' : 'Clicca per smontare';
      if (turboTip.dataset.t !== t) { turboTip.dataset.t = t; turboTip.lastElementChild.textContent = t; }
    } else turboTip.style.opacity = 0;
    if (Math.abs(S.q - 1) > .55 && S.turboOpen) S.turboOpen = 0;     // lasciando l'Antilag il turbo si rimonta
    S.page = Math.min(1, Math.max(0, scrollY / Math.max(1, ScrollTrigger.maxScroll(window))));   // l'officina scorre con la pagina
    if (S.q < -.5) setSection('SEZ.A/00', 'Performance division');
    else if (S.q < 3.5) { const i = Math.max(0, Math.min(3, Math.round(S.q))); setSection(`SEZ.B/${pad2(i + 1)}`, P[i].name); }
    else if (inRacers.isActive) setSection('SEZ.C/05', 'Racers');
    else setSection('SEZ.D/06', 'Reclutamento');
  });

  /* ---------- testi "kicker" che si decodificano quando entrano ---------- */
  $$('[data-scramble]').forEach(el => {
    el.dataset.text = el.textContent;
    ScrollTrigger.create({ trigger: el, start: 'top 90%', onEnter: () => scramble(el, null, 1.1), onEnterBack: () => scramble(el, null, .8) });
  });

  /* ---------- RACERS ---------- */
  const rt = splitChrome($('.rc-t'));
  G.from(rt, { yPercent: 120, rotateX: -100, opacity: 0, filter: 'blur(8px)', stagger: .04, ease: 'power3.out', scrollTrigger: { trigger: '#racers', start: 'top 85%', end: 'top 15%', scrub: 1 } });

  /* ---------- CREW ---------- */
  const ct = splitChrome($('.crew-t'));
  G.from(ct, { yPercent: 120, rotateX: -100, opacity: 0, filter: 'blur(8px)', stagger: .025, ease: 'power3.out', scrollTrigger: { trigger: '#crew', start: 'top 85%', end: 'top 35%', scrub: 1 } });
  G.from('.crew-p, .roles, .role-d, .apply > *', { y: 40, opacity: 0, stagger: .06, duration: 1, ease: 'expo.out', scrollTrigger: { trigger: '.crew-p', start: 'top 85%' } });

  ScrollTrigger.refresh();
}

/* ---------- intro dopo il preloader: il turbo si monta pezzo per pezzo ---------- */
function intro() {
  G.fromTo(S, { boost: 1 }, { boost: 0, duration: 2.6, ease: 'power3.out' });
  G.set('#title', { autoAlpha: 1 });
  G.from(titleChars, { yPercent: 130, rotateX: -95, rotateY: 25, z: -200, opacity: 0, filter: 'blur(10px)', stagger: .035, duration: 1.3, ease: 'expo.out', delay: .25 });
  G.from('#heroCta, #heroContact, .scroll-cue, .top > *', { y: 24, opacity: 0, stagger: .07, duration: 1, ease: 'power3.out', delay: .8 });
  scramble($('#hero .kicker'), null, 1.2);
  setSection('SEZ.A/00', 'Performance division');
}

boot();
