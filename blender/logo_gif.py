"""GIF animata del logo: la A compone la parola AGENZIA e torna alla A, in loop infinito.

Stile: lettere disegnate come la A del logo (pieni inclinati, copia del contorno grigia sfalsata, lame blu),
con cromo dei titoli del sito, spessore 3D, lame blu luminose, palco olografico con riflesso sul pavimento,
ingresso olografico a fette con scintille, lampo anamorfico e glitch come nel sito.

Uso (Blender serve solo per leggere il PNG del logo):
  blender -b --factory-startup -P blender/logo_gif.py -- OUT.gif [SHEET.png]
"""
import sys, os, zlib, struct
import numpy as np
import bpy

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OUT = argv[0] if argv else os.path.join(ROOT, 'agenzia-logo.gif')
SHEET = argv[1] if len(argv) > 1 else None

W, H = 1080, 400
N = 120                    # fotogrammi
DELAY = 3                  # centesimi di secondo (circa 33 fps, loop di 3,6 s)
SS = 3                     # sovracampionamento dei poligoni


def sst(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * t * (t * (t * 6 - 15) + 10)


def bump(f, c, w): return float(np.exp(-((f - c) / w) ** 2))


# ---------------------------------------------------------------- logo A (raster)
img = bpy.data.images.load(os.path.join(ROOT, 'agenzia-nobg.png'))
iw, ih = img.size
px = np.empty(iw * ih * 4, np.float32); img.pixels.foreach_get(px)
LOGO = px.reshape(ih, iw, 4)[::-1].copy()
LOGO[..., :3] *= LOGO[..., 3:4]                      # premoltiplicato


def mip(a, f):
    h, w = a.shape[0] // f * f, a.shape[1] // f * f
    return a[:h, :w].reshape(h // f, f, w // f, f, 4).mean((1, 3))


MIPS = {f: mip(LOGO, f) for f in (4, 8, 16)}

# coordinate "mondo" = pixel del PNG originale
A_X0, A_X1, A_Y0, A_Y1 = 370, 2840, 1050, 2140
YT, YB = 1060, 1962
HL = YB - YT
K = .3
OFF = (-.13 * HL, .13 * HL)
FLOOR = YB + .2 * HL                                 # pavimento: appena sotto la punta grigia della A

# ---------------------------------------------------------------- lettere (unita': altezza = 1, y verso il basso)
G = dict(w=1.05,
         white=[[(.22, 0), (1.05, 0), (1, .2), (.3, .2), (.2, .3), (.2, .72), (.3, .8), (.82, .8), (.86, .6),
                 (1.06, .6), (1, 1), (.18, 1), (0, .82), (0, .2)]],
         blue=[[(.5, .42), (1.12, .42), (1.07, .56), (.45, .56)]])
E = dict(w=.95,
         white=[[(.18, 0), (.98, 0), (.95, .2), (.2, .2), (.2, .8), (.95, .8), (.92, 1), (0, 1), (0, .18)]],
         blue=[[(.28, .4), (.9, .4), (.84, .58), (.28, .58)]])
NN = dict(w=1.0,
          white=[[(0, 1), (0, .12), (.12, 0), (.3, 0), (.78, .62), (.78, 0), (1, 0), (1, .88), (.88, 1), (.7, 1),
                  (.22, .38), (.22, 1)]],
          blue=[])
Z = dict(w=1.0,
         white=[[(.08, 0), (1, 0), (.97, .2), (0, .2)], [(.03, .8), (1, .8), (1, 1), (0, 1)]],
         blue=[[(.72, .2), (.98, .2), (.3, .8), (.04, .8)]])
I = dict(w=.24, white=[[(0, 0), (.24, 0), (.24, 1), (.1, 1), (0, .86)]], blue=[])
A2 = dict(w=1.15,
          white=[[(.4, 0), (.76, 0), (1.15, 1), (.9, 1), (.8, .72), (.36, .72), (.25, 1), (0, 1)],
                 [(.52, .22), (.62, .22), (.72, .52), (.44, .52)]],
          blue=[[(.1, .7), (1.5, .36), (1.02, .58), (.32, .7)]])
LETTERS = [G, E, NN, Z, I, A2]

GAP = .2 * HL
x0 = 2650.0
for L in LETTERS:
    L['x0'] = x0
    tw = lambda rings: [[(x0 + (u + (1 - v) * K) * HL, YT + v * HL) for u, v in r] for r in rings]
    L['W'], L['B'] = tw(L['white']), tw(L['blue'])
    x0 += L['w'] * HL + GAP
WORD_X1 = LETTERS[-1]['x0'] + (1.5 + K) * HL

# ---------------------------------------------------------------- camera
MARGIN = 54
S_WORD = (W - 2 * MARGIN) / (WORD_X1 - (A_X0 + OFF[0]))
C_WORD = ((A_X0 + OFF[0] + WORD_X1) / 2, (A_Y0 + A_Y1) / 2)
S_A = 230 / (A_Y1 - A_Y0)
C_A = ((A_X0 + A_X1) / 2, (A_Y0 + A_Y1) / 2)
YC = H * .43                                         # il logo sta un po' in alto: sotto c'e' il riflesso


def camera(f):
    k = sst(20, 44, f) * (1 - sst(100, 114, f))
    s = float(np.exp(np.log(S_A) + (np.log(S_WORD) - np.log(S_A)) * k))
    cx = C_A[0] + (C_WORD[0] - C_A[0]) * k
    cy = C_A[1] + (C_WORD[1] - C_A[1]) * k
    return s, W / 2 - cx * s, YC - cy * s


# ---------------------------------------------------------------- raster
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)


def poly_mask(rings, s, tx, ty, dx=0., dy=0.):
    m = np.zeros((H, W), np.float32)
    if not rings: return m
    pts = [[((x + dx) * s + tx, (y + dy) * s + ty) for x, y in r] for r in rings]
    allp = np.array([p for r in pts for p in r])
    bx0, by0 = max(0, int(allp[:, 0].min()) - 1), max(0, int(allp[:, 1].min()) - 1)
    bx1, by1 = min(W, int(allp[:, 0].max()) + 2), min(H, int(allp[:, 1].max()) + 2)
    if bx1 <= bx0 or by1 <= by0: return m
    X = (np.arange(bx0 * SS, bx1 * SS) + .5) / SS
    Y = ((np.arange(by0 * SS, by1 * SS) + .5) / SS)[:, None]
    ins = np.zeros((Y.shape[0], X.shape[0]), bool)
    for r in pts:
        for (x1, y1), (x2, y2) in zip(r, r[1:] + r[:1]):
            if y1 == y2: continue
            ins ^= ((y1 > Y) != (y2 > Y)) & (X < (x2 - x1) * (Y - y1) / (y2 - y1) + x1)
    m[by0:by1, bx0:bx1] = ins.reshape(by1 - by0, SS, bx1 - bx0, SS).mean((1, 3))
    return m


def erode(m, r):
    for _ in range(r):
        p = np.pad(m, 1, mode='edge')
        m = np.minimum.reduce([p[1:-1, 1:-1], p[:-2, 1:-1], p[2:, 1:-1], p[1:-1, :-2], p[1:-1, 2:]])
    return m


def ring(m, r): return np.clip(m - erode(m, r), 0, 1)


def shift(m, dx, dy):
    out = np.zeros_like(m); dx, dy = int(round(dx)), int(round(dy))
    ys, yd = (slice(0, H - dy), slice(dy, H)) if dy >= 0 else (slice(-dy, H), slice(0, H + dy))
    xs, xd = (slice(0, W - dx), slice(dx, W)) if dx >= 0 else (slice(-dx, W), slice(0, W + dx))
    out[yd, xd] = m[ys, xs]
    return out


def box(a, r, axis):
    if r < 1: return a
    c = np.cumsum(np.pad(a, [(r + 1, r) if i == axis else (0, 0) for i in range(a.ndim)], mode='edge'), axis=axis)
    n = a.shape[axis]
    hi = np.take(c, np.arange(2 * r + 1, 2 * r + 1 + n), axis=axis)
    lo = np.take(c, np.arange(0, n), axis=axis)
    return (hi - lo) / (2 * r + 1)


def blur(a, r, passes=3):
    for _ in range(passes):
        a = box(box(a, r, 0), r, 1)
    return a


def logo_rgba(s, tx, ty):
    f = 16 if s < .09 else 8 if s < .18 else 4
    src = MIPS[f]
    out = np.zeros((H, W, 4), np.float32)
    bx0, bx1 = max(0, int(A_X0 * s + tx) - 2), min(W, int(A_X1 * s + tx) + 3)
    by0, by1 = max(0, int(A_Y0 * s + ty) - 2), min(H, int(A_Y1 * s + ty) + 3)
    if bx1 <= bx0 or by1 <= by0: return out
    X = np.arange(bx0, bx1) + .5; Y = (np.arange(by0, by1) + .5)[:, None]
    u = np.clip(((X - tx) / s) / f - .5, 0, src.shape[1] - 1.001)
    v = np.clip(((Y - ty) / s) / f - .5, 0, src.shape[0] - 1.001)
    u = np.broadcast_to(u, (Y.shape[0], X.shape[0])); v = np.broadcast_to(v, (Y.shape[0], X.shape[0]))
    i0, j0 = v.astype(int), u.astype(int); fy, fx = (v - i0)[..., None], (u - j0)[..., None]
    a = src[i0, j0] * (1 - fx) + src[i0, j0 + 1] * fx
    b = src[i0 + 1, j0] * (1 - fx) + src[i0 + 1, j0 + 1] * fx
    out[by0:by1, bx0:bx1] = a * (1 - fy) + b * fy
    return out


# ---------------------------------------------------------------- maschere degli elementi (bianco, blu, grigio, contorno blu)
def masks_A(s, tx, ty):
    la = logo_rgba(s, tx, ty)
    a = la[..., 3]; col = la[..., :3] / np.maximum(a, 1e-4)[..., None]
    wh = sst(.72, .9, col.min(2)); bl = sst(.2, .45, col[..., 2] - col[..., 0]) * (1 - wh)
    return dict(w=a * wh, b=a * bl, g=a * np.clip(1 - wh - bl, 0, 1), br=np.zeros_like(a))


def masks_L(L, s, tx, ty):
    r = max(1, int(round(.022 * HL * s)))
    return dict(w=poly_mask(L['W'], s, tx, ty), b=poly_mask(L['B'], s, tx, ty),
                g=ring(poly_mask(L['W'], s, tx, ty, *OFF), r), br=ring(poly_mask(L['B'], s, tx, ty, *OFF), r))


# ---------------------------------------------------------------- materiali
CH_T = [0, .12, .3, .44, .5, .56, .7, .86, 1]
CH_C = np.array([[.97, .98, 1], [.86, .89, .94], [.56, .6, .68], [.27, .3, .37], [.44, .49, .6],
                 [.88, .91, .96], [.67, .72, .81], [.43, .52, .74], [.88, .92, .99]], np.float32)
GREY = np.array([.5, .53, .59], np.float32)
BLUE_T, BLUE_B = np.array([.32, .46, 1.0], np.float32), np.array([.11, .22, .92], np.float32)
EXT_T, EXT_B = np.array([.09, .13, .27], np.float32), np.array([.03, .05, .11], np.float32)
HOLO = np.array([.24, .53, 1.0], np.float32)


def grad(stops_t, stops_c, t):
    return np.stack([np.interp(t, stops_t, stops_c[:, c]) for c in range(3)], -1).astype(np.float32)


def solid(m, s, ty, spec_x=None):
    """elemento solido: cromo + lame blu + spessore 3D; ritorna (rgb premolt., alfa, sorgente di bagliore)"""
    t = np.clip(((yy - ty) / s - YT) / HL, 0, 1)
    face = np.maximum(m['w'], m['b'])
    D = max(2, int(round(.055 * HL * s)))
    ext = np.zeros_like(face)
    for k in range(1, D + 1):
        ext = np.maximum(ext, shift(face, k * .45, k * .9))
    rgb = np.zeros((H, W, 3), np.float32); al = np.zeros((H, W), np.float32)

    def over(col, mm):
        nonlocal rgb, al
        rgb[:] = rgb * (1 - mm[..., None]) + col * mm[..., None]; al[:] = al * (1 - mm) + mm
    over(GREY, m['g']); over(BLUE_B, m['br'])
    over(EXT_T + (EXT_B - EXT_T) * t[..., None], ext * (1 - face))
    over(grad(CH_T, CH_C, t), m['w'])
    over(BLUE_T + (BLUE_B - BLUE_T) * t[..., None], m['b'])
    rim = np.clip(face - shift(face, 0, max(1, D // 3)), 0, 1) * face          # luce radente sui bordi alti
    rgb += rim[..., None] * .35
    glow = m['b'][..., None] * BLUE_T * .55 + m['br'][..., None] * BLUE_B * .3
    if spec_x is not None:                                                     # riflesso che scorre
        band = np.exp(-(((xx - spec_x) + (yy - YC) * .55) / (14 + 40 * s)) ** 2)
        sp = band * (m['w'] * .95 + m['b'] * .6)
        rgb += sp[..., None]; glow += sp[..., None] * .7
    return rgb, al, glow


def holo(m, f, seed, reveal=1., slide=0., y0=0, y1=H, alpha=1.):
    """ologramma: pieno e contorni blu, linee di scansione, sfarfallio; ingresso a fette e scansione dal basso"""
    u = np.maximum.reduce([m['w'], m['b'], m['g'] * .6, m['br'] * .6])
    e = ring(u, 1)
    rng = np.random.default_rng(f * 131 + seed)
    scan = .5 + .5 * ((np.arange(H) // 2) % 2)[:, None]
    inten = (u * .26 + e * 1.3) * scan * (.78 + .22 * rng.random()) * alpha
    extra = np.zeros((H, W), np.float32)
    if reveal < 1:
        ys = y1 - (y1 - y0) * reveal
        inten = inten * (yy > ys)
        line = np.exp(-((yy - ys) / 1.4) ** 2) * (blur(u, 2, 1) > .02)
        extra += line * 2.4
        # scintille sulla linea di scansione
        xs = np.where(u[int(np.clip(ys, 0, H - 1))] > .1)[0]
        if len(xs):
            for x in rng.choice(xs, min(len(xs), 7)):
                yv = int(ys + rng.normal(0, 3))
                if 1 <= yv < H - 2: extra[yv - 1:yv + 2, max(0, x - 1):x + 2] += 1.6
    col = HOLO * inten[..., None] + (HOLO * .6 + .4) * extra[..., None]
    if slide > 0:                                                              # fette che scorrono in posizione
        bh = 4
        for y in range(int(y0), int(y1), bh):
            d = int(slide * (60 + 120 * rng.random()) * (1 if (y // bh) % 2 else -.6))
            if d: col[y:y + bh] = np.roll(col[y:y + bh], d, axis=1)
    return col


# ---------------------------------------------------------------- palco: sfondo, griglia prospettica, riflesso
d = np.sqrt(((xx - W / 2) / (W * .6)) ** 2 + ((yy - H * .45) / (H * .75)) ** 2)
BG = np.array([.018, .02, .028], np.float32) + np.array([.02, .04, .1], np.float32) * np.clip(1 - d, 0, 1)[..., None] ** 2


def stage(fy):
    img = BG.copy()
    dy = yy - fy
    below = dy > 0
    # linee radiali verso il punto di fuga + linee orizzontali in prospettiva
    depth = np.maximum(dy, .5)
    sp = 46.0
    u = (xx - W / 2) / depth * (H - fy) / sp
    lr = np.clip(1 - np.abs(u - np.round(u)) * sp * depth / (H - fy) / .9, 0, 1)
    v = np.log(np.maximum(dy, 1) / 3) / np.log(1.42)
    lh = np.clip(1 - np.abs(v - np.round(v)) * (dy * np.log(1.42)) / .9, 0, 1) * (dy > 3)
    fade = sst(0, 30, dy) * np.exp(-np.abs(xx - W / 2) / (W * .38)) * np.exp(-dy / (H * .55))
    grid = np.maximum(lr, lh) * fade * below * .16
    img += grid[..., None] * np.array([.25, .45, 1.0], np.float32)
    # linea dell'orizzonte luminosa
    img += (np.exp(-(dy / 1.2) ** 2) * np.exp(-((xx - W / 2) / (W * .33)) ** 2) * .22)[..., None] * np.array([.35, .55, 1], np.float32)
    return img


def reflect(rgb, al, fy, s):
    out_rgb = np.zeros_like(rgb); out_a = np.zeros_like(al)
    f0 = int(fy)
    n = H - f0 - 1
    if n <= 0: return out_rgb, out_a
    src = np.clip(2 * f0 - np.arange(f0 + 1, H), 0, H - 1)
    fade = (.26 * np.exp(-(np.arange(1, n + 1)) / (.3 * HL * s)))[:, None]
    out_rgb[f0 + 1:] = rgb[src] * fade[..., None]
    out_a[f0 + 1:] = al[src] * fade
    return blur(out_rgb, 1, 1), blur(out_a, 1, 1)


# ---------------------------------------------------------------- glitch
def glitch_amount(f): return max(bump(f, 19, 2.4), bump(f, 101, 2.8), .3 * bump(f, 76, 1.3))


def glitch(img, f, g):
    if g < .04: return img
    rng = np.random.default_rng(1000 + f)
    out = img.copy()
    for _ in range(int(3 + g * 10)):
        y = rng.integers(0, H - 4); h = rng.integers(2, int(4 + g * 30))
        out[y:y + h] = np.roll(out[y:y + h], int(rng.integers(-1, 2) * g * rng.integers(8, 40)), axis=1)
    dsp = int(round(2 + g * 8))
    out[..., 0] = np.roll(out[..., 0], dsp, axis=1); out[..., 2] = np.roll(out[..., 2], -dsp, axis=1)
    for _ in range(int(g * 7)):
        y = rng.integers(0, H - 8); x = rng.integers(0, W - 80)
        out[y:y + rng.integers(2, 7), x:x + rng.integers(20, 110)] += HOLO * .35 * g
    return np.clip(out, 0, 1)


# ---------------------------------------------------------------- tempi
def letter_state(i, f):
    """('in', t) ingresso 0..1, ('out', t) uscita 0..1, ('solid', flash) o None"""
    tout = (f - (96 + (5 - i) * 1.2)) / 6
    if tout >= 1: return None
    if tout > 0: return ('out', tout)
    tin = (f - (30 + i * 6)) / 16
    if tin <= 0: return None
    if tin < .6: return ('in', tin)
    return ('solid', max(0., 1 - (tin - .6) / .22))


# ---------------------------------------------------------------- fotogrammi
frames = []
for f in range(N):
    s, tx, ty = camera(f)
    fy = FLOOR * s + ty
    Lrgb = np.zeros((H, W, 3), np.float32); La = np.zeros((H, W), np.float32)
    add = np.zeros((H, W, 3), np.float32)      # luce additiva (ologrammi)
    glow = np.zeros((H, W, 3), np.float32)

    def over(rgb, al):
        Lrgb[:] = Lrgb * (1 - al[..., None]) + rgb; La[:] = La * (1 - al) + al

    # riflesso che scorre: sulla A all'inizio, su tutta la parola quando e' composta
    spec = None
    if 3 <= f <= 17: spec = (A_X0 + (A_X1 - A_X0) * (f - 3) / 14 * 1.3 - 200) * s + tx
    if 80 <= f <= 96: spec = (A_X0 - 600 + (WORD_X1 - A_X0 + 1200) * (f - 80) / 16) * s + tx

    # la A del logo
    mA = masks_A(s, tx, ty)
    a_holo = max(bump(f, 20, 3.2), bump(f, 104, 3.2))
    rgb, al, gl = solid(mA, s, ty, spec)
    over(rgb * (1 - a_holo), al * (1 - a_holo)); glow += gl * (1 - a_holo)
    if a_holo > .02: add += holo(mA, f, 7) * a_holo

    # lettere
    for i, L in enumerate(LETTERS):
        st = letter_state(i, f)
        if st is None: continue
        if st[0] == 'out':                                # risucchiate verso la A
            pull = -(L['x0'] - (A_X1 - 300)) * sst(0, 1, st[1]) * s * .85
            m = masks_L(L, s, tx + pull, ty)
        else:
            m = masks_L(L, s, tx, ty)
        u = np.maximum(m['w'], m['b'])
        ys = np.where(u.any(1))[0]
        if not len(ys): continue
        y0, y1 = ys.min(), ys.max() + 1
        if st[0] == 'in':
            t = st[1]
            add += holo(m, f, i, reveal=min(1, t / .45), slide=max(0, 1 - t / .4) ** 2, y0=y0, y1=y1)
        elif st[0] == 'out':
            add += holo(m, f, i + 20, slide=st[1] ** 1.5 * .8, y0=y0, y1=y1, alpha=1 - st[1])
        else:
            rgb, al, gl = solid(m, s, ty, spec)
            over(rgb, al); glow += gl
            if st[1] > 0:
                fl = (HOLO * .7 + .3) * (al * st[1] * .8)[..., None]
                Lrgb += fl; glow += fl * .8

    # composizione: palco, riflesso, logo, ologrammi, bagliore
    out = stage(fy)
    rr, ra = reflect(Lrgb + add * .6, La, fy, s)
    out = out * (1 - ra[..., None]) + rr
    out = out * (1 - La[..., None]) + Lrgb + add
    gsrc = glow + add * .35
    out += blur(gsrc, max(2, int(6 * s / .1 + 2)), 2) * .9 + blur(gsrc, max(4, int(18 * s / .1 + 4)), 2) * .55
    # lampo anamorfico quando la parola e' completa
    fl = bump(f, 78, 4.5)
    if fl > .02:
        cy = (YT + HL * .45) * s + ty
        cx = (LETTERS[-1]['x0'] + HL * .9) * s + tx
        streak = np.exp(-((yy - cy) / 1.6) ** 2) * np.exp(-((xx - cx) / (W * .42)) ** 2)
        core = np.exp(-(((xx - cx) / 26) ** 2 + ((yy - cy) / 10) ** 2))
        out += ((streak * 1.1 + core * 1.4) * fl)[..., None] * np.array([.5, .7, 1], np.float32)
    out = glitch(np.clip(out, 0, 1), f, glitch_amount(f))
    frames.append(out)
    print('fotogramma', f, flush=True)

# ---------------------------------------------------------------- tavolozza (k-means) e GIF
B4 = (np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]], np.float32) / 16 - .47) * (3.2 / 255)
DITH = np.tile(B4, (H // 4 + 1, W // 4 + 1))[:H, :W, None]
frames8 = [(np.clip(fr + DITH, 0, 1) * 255 + .5).astype(np.uint8) for fr in frames]
sample = np.concatenate([fr.reshape(-1, 3)[::41] for fr in frames8]).astype(np.float32)
rng = np.random.default_rng(3)
pal = sample[rng.choice(len(sample), 256, replace=False)]
for it in range(16):
    idx = np.empty(len(sample), np.int32)
    for c in range(0, len(sample), 20000):
        idx[c:c + 20000] = ((sample[c:c + 20000, None, :] - pal[None]) ** 2).sum(2).argmin(1)
    for k in range(256):
        sel = sample[idx == k]
        if len(sel): pal[k] = sel.mean(0)
pal[0] = [4, 5, 7]
pal = np.clip(pal, 0, 255)
g5 = (np.arange(32) * 8 + 4).astype(np.float32)
cube = np.stack(np.meshgrid(g5, g5, g5, indexing='ij'), -1).reshape(-1, 3)
lut = np.empty(len(cube), np.uint8)
for c in range(0, len(cube), 4096):
    lut[c:c + 4096] = ((cube[c:c + 4096, None, :] - pal[None]) ** 2).sum(2).argmin(1)
idx_frames = [lut[((fr[..., 0] >> 3).astype(np.int32) << 10) | ((fr[..., 1] >> 3).astype(np.int32) << 5) | (fr[..., 2] >> 3)] for fr in frames8]


def lzw(data, min_size=8):
    clear, eoi = 1 << min_size, (1 << min_size) + 1
    out, bitbuf, nbits = bytearray(), 0, 0
    size = min_size + 1

    def emit(code):
        nonlocal bitbuf, nbits
        bitbuf |= code << nbits; nbits += size
        while nbits >= 8:
            out.append(bitbuf & 255); bitbuf >>= 8; nbits -= 8
    table = {}; nxt = eoi + 1
    emit(clear)
    prefix = data[0]
    for k in data[1:]:
        key = (prefix << 8) | k
        c = table.get(key)
        if c is not None:
            prefix = c; continue
        emit(prefix)
        if nxt < 4096:
            table[key] = nxt; nxt += 1
            if nxt > (1 << size) and size < 12: size += 1
        else:
            emit(clear); table = {}; nxt = eoi + 1; size = min_size + 1
        prefix = k
    emit(prefix); emit(eoi)
    if nbits: out.append(bitbuf & 255)
    blocks = bytearray([min_size])
    for i in range(0, len(out), 255):
        ch = out[i:i + 255]; blocks.append(len(ch)); blocks += ch
    blocks.append(0)
    return bytes(blocks)


gif = bytearray(b'GIF89a') + struct.pack('<HHBBB', W, H, 0xF7, 0, 0)
gif += pal.astype(np.uint8).tobytes()
gif += b'\x21\xFF\x0BNETSCAPE2.0\x03\x01\x00\x00\x00'          # loop infinito
prev = None
for f, ix in enumerate(idx_frames):
    if prev is None:
        bx0, by0, bx1, by1 = 0, 0, W, H
    else:
        diff = ix != prev
        if not diff.any(): diff[0, 0] = True
        ys_, xs_ = np.where(diff.any(1))[0], np.where(diff.any(0))[0]
        bx0, bx1, by0, by1 = xs_.min(), xs_.max() + 1, ys_.min(), ys_.max() + 1
    gif += b'\x21\xF9\x04' + struct.pack('<BHBB', 0x04, DELAY, 0, 0)
    gif += b'\x2C' + struct.pack('<HHHHB', bx0, by0, bx1 - bx0, by1 - by0, 0)
    gif += lzw(ix[by0:by1, bx0:bx1].ravel().tolist())
    prev = ix
gif += b'\x3B'
open(OUT, 'wb').write(gif)
print('GIF scritta:', OUT, len(gif) // 1024, 'KB')

if SHEET:
    picks = [0, 10, 20, 38, 50, 78, 88, 100, 119]
    tiles = [frames8[p][::2, ::2] for p in picks]
    th, tw_ = tiles[0].shape[:2]
    sheet = np.zeros((th * 3, tw_ * 3, 3), np.uint8)
    for n, t in enumerate(tiles): sheet[(n // 3) * th:(n // 3 + 1) * th, (n % 3) * tw_:(n % 3 + 1) * tw_] = t
    raw = b''.join(b'\x00' + sheet[y].tobytes() for y in range(sheet.shape[0]))
    def chunk(t, d): return struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    png = b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', sheet.shape[1], sheet.shape[0], 8, 2, 0, 0, 0)) \
        + chunk(b'IDAT', zlib.compress(raw, 6)) + chunk(b'IEND', b'')
    open(SHEET, 'wb').write(png)
    print('anteprima:', SHEET)
