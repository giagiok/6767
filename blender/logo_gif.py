"""GIF quadrata del logo (avatar Discord), stile contagiri al neon.

Il quadrante ha come tacche le lettere A G E N Z I A: la lancetta parte dalla A, sale di giri e a ogni lettera
la aggiunge alla scritta sotto il perno, componendo AGENZIA; al limitatore (zona blu) vibra con ologramma e
glitch, poi ricade sulla A cancellando la scritta. Loop infinito: A -> AGENZIA -> A.

Uso (Blender serve solo per leggere il PNG del logo):
  blender -b --factory-startup -P blender/logo_gif.py -- OUT.gif [SHEET.png]
"""
import sys, os, zlib, struct, math
import numpy as np
import bpy

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OUT = argv[0] if argv else os.path.join(ROOT, 'agenzia-logo.gif')
SHEET = argv[1] if len(argv) > 1 else None

W = H = 512
N = 120
DELAY = 3
SS = 3


def sst(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * t * (t * (t * 6 - 15) + 10)


def bump(f, c, w): return float(np.exp(-((f - c) / w) ** 2))


# ---------------------------------------------------------------- contorni vettoriali della A del logo
img = bpy.data.images.load(os.path.join(ROOT, 'agenzia-nobg.png'))
iw, ih = img.size
px = np.empty(iw * ih * 4, np.float32); img.pixels.foreach_get(px)
px = px.reshape(ih, iw, 4)[::-1]
STEP = 4
p4 = px[::STEP, ::STEP]
r_, g_, b_, a_ = p4[..., 0], p4[..., 1], p4[..., 2], p4[..., 3]
on = a_ > .5
M_BLUE = on & (b_ > .55) & (r_ < .45)
M_WHITE = on & (r_ > .8) & (g_ > .8) & (b_ > .8)
M_GREY = on & ~M_BLUE & ~M_WHITE


def contours(mask):
    m = np.pad(mask.astype(np.uint8), 1)
    c = m[:-1, :-1] * 1 + m[:-1, 1:] * 2 + m[1:, 1:] * 4 + m[1:, :-1] * 8
    ys, xs = np.nonzero((c > 0) & (c < 15))
    E = {1: [('L', 'T')], 2: [('T', 'R')], 3: [('L', 'R')], 4: [('R', 'B')], 5: [('L', 'T'), ('R', 'B')], 6: [('T', 'B')], 7: [('L', 'B')],
         8: [('B', 'L')], 9: [('B', 'T')], 10: [('T', 'R'), ('B', 'L')], 11: [('B', 'R')], 12: [('R', 'L')], 13: [('R', 'T')], 14: [('T', 'L')]}
    nxt = {}
    for y, x in zip(ys.tolist(), xs.tolist()):
        mid = {'T': (x + .5, y), 'R': (x + 1, y + .5), 'B': (x + .5, y + 1), 'L': (x, y + .5)}
        for e0, e1 in E[int(c[y, x])]:
            nxt[mid[e0]] = mid[e1]
    loops, seen = [], set()
    for s in list(nxt.keys()):
        if s in seen: continue
        loop, p = [], s
        while p not in seen and p in nxt:
            seen.add(p); loop.append(p); p = nxt[p]
        if len(loop) > 12: loops.append(loop)
    return loops


def rdp(pts, eps):
    if len(pts) < 3: return pts
    a, b = np.array(pts[0]), np.array(pts[-1])
    ab = b - a; n = np.linalg.norm(ab) or 1e-9
    q = np.array(pts) - a
    d = np.abs(ab[0] * q[:, 1] - ab[1] * q[:, 0]) / n
    i = int(np.argmax(d))
    if d[i] > eps: return rdp(pts[:i + 1], eps)[:-1] + rdp(pts[i:], eps)
    return [pts[0], pts[-1]]


def vector_loops(mask, eps=.7):
    out = []
    for lp in contours(mask):
        arr = np.array(lp); k = int(np.argmax(((arr - arr[0]) ** 2).sum(1)))
        s = rdp(lp[:k + 1], eps)[:-1] + rdp(lp[k:] + [lp[0]], eps)[:-1]
        if len(s) >= 3: out.append([(x * STEP, y * STEP) for x, y in s])
    return out


A_WHITE, A_GREY, A_BLUE = vector_loops(M_WHITE), vector_loops(M_GREY, .9), vector_loops(M_BLUE, .8)
A_X0 = 370
YT, YB = 1060, 1962
HL = YB - YT
K = .3

# ---------------------------------------------------------------- lettere (unita': altezza = 1, y verso il basso)
G = dict(w=1.05, white=[[(.22, 0), (1.05, 0), (1, .2), (.3, .2), (.2, .3), (.2, .72), (.3, .8), (.82, .8), (.86, .6),
                         (1.06, .6), (1, 1), (.18, 1), (0, .82), (0, .2)]],
         blue=[[(.5, .42), (1.12, .42), (1.07, .56), (.45, .56)]])
E = dict(w=.95, white=[[(.18, 0), (.98, 0), (.95, .2), (.2, .2), (.2, .8), (.95, .8), (.92, 1), (0, 1), (0, .18)]],
         blue=[[(.28, .4), (.9, .4), (.84, .58), (.28, .58)]])
NN = dict(w=1.0, white=[[(0, 1), (0, .12), (.12, 0), (.3, 0), (.78, .62), (.78, 0), (1, 0), (1, .88), (.88, 1), (.7, 1),
                         (.22, .38), (.22, 1)]], blue=[])
Z = dict(w=1.0, white=[[(.08, 0), (1, 0), (.97, .2), (0, .2)], [(.03, .8), (1, .8), (1, 1), (0, 1)]],
         blue=[[(.72, .2), (.98, .2), (.3, .8), (.04, .8)]])
I = dict(w=.24, white=[[(0, 0), (.24, 0), (.24, 1), (.1, 1), (0, .86)]], blue=[])
A2 = dict(w=1.15, white=[[(.4, 0), (.76, 0), (1.15, 1), (.9, 1), (.8, .72), (.36, .72), (.25, 1), (0, 1)],
                         [(.52, .22), (.62, .22), (.72, .52), (.44, .52)]],
          blue=[[(.1, .7), (1.5, .36), (1.02, .58), (.32, .7)]])
LETTERS = [G, E, NN, Z, I, A2]
LABELS = [A2, G, E, NN, Z, I, A2]                      # tacche principali del quadrante

GAP = .2 * HL
x0 = 2650.0
for L in LETTERS:
    L['x0'] = x0
    L['W'] = [[(x0 + (u + (1 - v) * K) * HL, YT + v * HL) for u, v in r] for r in L['white']]
    L['B'] = [[(x0 + (u + (1 - v) * K) * HL, YT + v * HL) for u, v in r] for r in L['blue']]
    L['x1'] = x0 + (L['w'] + K) * HL
    x0 += L['w'] * HL + GAP
A_RIGHT = 2840.
RIGHTS = [A_RIGHT] + [max(L['x1'], A_RIGHT) for L in LETTERS]
RIGHTS[-1] = LETTERS[-1]['x0'] + (1.5 + K) * HL

# ---------------------------------------------------------------- quadrante
CX, CY = 256., 236.
R = 192.
A0, SWEEP = math.radians(222), math.radians(264)
RED = 5 / 6                                           # zona "rossa" (qui blu) dall'ultima I alla A


def ang(t): return A0 - SWEEP * t


def pol(r, t): a = ang(t); return CX + r * math.cos(a), CY - r * math.sin(a)


def needle(f):
    """posizione della lancetta 0..1: minimo, sale di giri, limitatore, ricade"""
    idle = .006 * math.sin(f * 2 * math.pi / 12)
    up = float(sst(12, 66, f)) ** 1.15
    down = float(sst(88, 110, f))
    t = up * (1 - down)
    lim = float(sst(64, 68, f) * (1 - sst(84, 88, f)))
    t = t - lim * (.02 + .025 * abs(math.sin(f * 1.9)))
    return float(np.clip(t + idle * (1 - up) * (1 - lim), 0, 1))


# ---------------------------------------------------------------- raster
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)


def seg_draw(acc, x1, y1, x2, y2, w, val):
    bx0, bx1 = max(0, int(min(x1, x2) - w - 2)), min(W, int(max(x1, x2) + w + 3))
    by0, by1 = max(0, int(min(y1, y2) - w - 2)), min(H, int(max(y1, y2) + w + 3))
    if bx1 <= bx0 or by1 <= by0: return
    X = np.arange(bx0, bx1, dtype=np.float32) + .5; Y = (np.arange(by0, by1, dtype=np.float32) + .5)[:, None]
    dx, dy = x2 - x1, y2 - y1; l2 = dx * dx + dy * dy or 1e-9
    t = np.clip(((X - x1) * dx + (Y - y1) * dy) / l2, 0, 1)
    dd = np.hypot(X - x1 - t * dx, Y - y1 - t * dy)
    cov = np.clip(w / 2 + .5 - dd, 0, 1) * val
    np.maximum(acc[by0:by1, bx0:bx1], cov, out=acc[by0:by1, bx0:bx1])


def poly_fill(acc, rings, val):
    allp = np.array([p for r in rings for p in r])
    bx0, by0 = max(0, int(allp[:, 0].min()) - 1), max(0, int(allp[:, 1].min()) - 1)
    bx1, by1 = min(W, int(allp[:, 0].max()) + 2), min(H, int(allp[:, 1].max()) + 2)
    if bx1 <= bx0 or by1 <= by0: return
    X = (np.arange(bx0 * SS, bx1 * SS) + .5) / SS
    Y = ((np.arange(by0 * SS, by1 * SS) + .5) / SS)[:, None]
    ins = np.zeros((Y.shape[0], X.shape[0]), bool)
    for r in rings:
        for (x1, y1), (x2, y2) in zip(r, r[1:] + r[:1]):
            if y1 == y2: continue
            ins ^= ((y1 > Y) != (y2 > Y)) & (X < (x2 - x1) * (Y - y1) / (y2 - y1) + x1)
    cov = ins.reshape(by1 - by0, SS, bx1 - bx0, SS).mean((1, 3)) * val
    np.maximum(acc[by0:by1, bx0:bx1], cov, out=acc[by0:by1, bx0:bx1])


def box(a, r, axis):
    if r < 1: return a
    c = np.cumsum(np.pad(a, [(r + 1, r) if i == axis else (0, 0) for i in range(a.ndim)], mode='edge'), axis=axis)
    n = a.shape[axis]
    return (np.take(c, np.arange(2 * r + 1, 2 * r + 1 + n), axis=axis) - np.take(c, np.arange(n), axis=axis)) / (2 * r + 1)


def blur(a, r, passes=3):
    for _ in range(passes): a = box(box(a, r, 0), r, 1)
    return a


# ---------------------------------------------------------------- sfondo: nero granuloso, vignettatura tonda (avatar)
rng0 = np.random.default_rng(11)
grain = rng0.normal(0, 1, (H, W)).astype(np.float32)
d = np.hypot(xx - W / 2, yy - H / 2) / (W * .5)
BG = (.03 + .02 * np.clip(1 - d, 0, 1) ** 1.4 + grain * .012)[..., None] * np.array([1, 1, 1.07], np.float32)

WHITE = np.array([.95, .96, 1.0], np.float32)
BLUE = np.array([.26, .5, 1.0], np.float32)
HOLO = np.array([.24, .53, 1.0], np.float32)
SCAN = (.55 + .45 * ((np.arange(H) // 2) % 2))[:, None, None].astype(np.float32)


def glitch(img, f, g):
    if g < .04: return img
    rng = np.random.default_rng(1000 + f)
    out = img.copy()
    for _ in range(int(2 + g * 7)):
        y = rng.integers(0, H - 4); h = rng.integers(2, int(3 + g * 18))
        out[y:y + h] = np.roll(out[y:y + h], int(rng.integers(-1, 2) * g * rng.integers(5, 22)), axis=1)
    dsp = int(round(1 + g * 4))
    out[..., 0] = np.roll(out[..., 0], dsp, axis=1); out[..., 2] = np.roll(out[..., 2], -dsp, axis=1)
    return np.clip(out, 0, 1)


# ---------------------------------------------------------------- scritta sotto il perno
WH = 30.
WS = WH / HL
WY = 392.
LEFT = A_X0 - .13 * HL


def word_scale(count): return WS * (1.85 - .85 * float(sst(0, 2.2, count)))


def word_tx(count, ws):
    """la scritta resta centrata mentre cresce (count = lettere visibili, anche frazionario)"""
    if count >= 6: right = RIGHTS[6]
    else:
        n = int(math.floor(count)); fr = count - n
        right = RIGHTS[n] + (RIGHTS[n + 1] - RIGHTS[n]) * fr
    width = (right - LEFT) * ws
    return W / 2 - width / 2 - LEFT * ws


# ---------------------------------------------------------------- fotogrammi
frames = []
hist = []
for f in range(N):
    t = needle(f)
    hist.append(t)
    wacc = np.zeros((H, W), np.float32); bacc = np.zeros((H, W), np.float32)
    trail = np.zeros((H, W), np.float32)
    holo_acc = np.zeros((H, W), np.float32)

    # arco: acceso fino alla lancetta, spento oltre; tratto finale nel blu del brand
    NA = 220
    for k in range(NA):
        t0, t1 = k / NA, (k + 1) / NA
        lit = t1 <= t + 1e-6
        acc = bacc if t0 >= RED else wacc
        seg_draw(acc, *pol(R, t0), *pol(R, t1), 2.4 if lit else 1.6, 1. if lit else .16)
    # tacche: minori e principali (le principali sono le lettere)
    for k in range(43):
        tk = k / 42
        major = k % 7 == 0
        lit = tk <= t + 1e-6
        acc = bacc if tk >= RED - 1e-6 else wacc
        seg_draw(acc, *pol(R - 5, tk), *pol(R - (20 if major else 11), tk), 2.2 if major else 1.3,
                 (1. if lit else .3) * (1 if major else .8))
    # lettere del quadrante, piene e piccole; si accendono al passaggio della lancetta
    for i, L in enumerate(LABELS):
        tl = i / 6
        lx, ly = pol(R - 44, tl)
        sc = 15.
        tr = lambda rr: [[(lx + ((u + (1 - v) * K) - (L['w'] + K) / 2) * sc, ly + (v - .5) * sc) for u, v in r] for r in rr]
        on_ = float(sst(tl - .012, tl + .02, t))
        fl = bump((t - tl) * 60, 1.2, 1.2) if t >= tl else 0
        val = .28 + .72 * on_ + .5 * fl
        poly_fill(bacc if i == 6 else wacc, tr(L['white']), val)
        if L['blue'] and L is not A2: poly_fill(bacc, tr(L['blue']), val)   # barra della E, diagonale della Z...
    # lancetta con scia (afterglow) e perno ad anello
    for k in range(1, min(7, len(hist))):
        tt = hist[-k - 1]
        seg_draw(trail, *pol(16, tt), *pol(R - 26, tt), 2.2, .55 * .8 ** k)
    seg_draw(wacc, *pol(16, t), *pol(R - 24, t), 2.0, 1.)
    seg_draw(bacc, *pol(R - 58, t), *pol(R - 24, t), 2.4, 1.)
    for k in range(48):
        a0, a1 = 2 * math.pi * k / 48, 2 * math.pi * (k + 1) / 48
        seg_draw(wacc, CX + 12 * math.cos(a0), CY + 12 * math.sin(a0), CX + 12 * math.cos(a1), CY + 12 * math.sin(a1), 1.8, 1.)
    hub = np.exp(-(((xx - CX) ** 2 + (yy - CY) ** 2) / (2 * 2.6 ** 2)))
    ex, ey = pol(R, t)
    dot = np.exp(-(((xx - ex) ** 2 + (yy - ey) ** 2) / (2 * 3.0 ** 2)))

    # scritta: la A c'e' sempre, le altre lettere arrivano con la lancetta
    appear = [float(sst(i / 6 - .01, i / 6 + .045, t)) for i in range(1, 7)]
    cnt = sum(appear)
    ws = word_scale(cnt)
    tx = word_tx(cnt, ws); ty = WY - YT * ws
    Sx = lambda x, y: (x * ws + tx, y * ws + ty)
    lw = 1.7 * (ws / WS) ** .5
    for lp in A_WHITE:
        for p, q in zip(lp, lp[1:] + lp[:1]): seg_draw(wacc, *Sx(*p), *Sx(*q), lw, 1.)
    for lp in A_GREY:
        for p, q in zip(lp, lp[1:] + lp[:1]): seg_draw(wacc, *Sx(*p), *Sx(*q), lw * .8, .45)
    for lp in A_BLUE:
        for p, q in zip(lp, lp[1:] + lp[:1]): seg_draw(bacc, *Sx(*p), *Sx(*q), lw, 1.)
    for j, L in enumerate(LETTERS):
        a_ = appear[j]
        if a_ <= .01: continue
        solid = a_ >= .99
        tgtw, tgtb = (wacc, bacc) if solid else (holo_acc, holo_acc)
        v = 1. if solid else (.4 + .6 * a_) * (.7 + .3 * math.sin(f * 3.1 + j))
        for r in L['W']:
            for p, q in zip(r, r[1:] + r[:1]): seg_draw(tgtw, *Sx(*p), *Sx(*q), lw, v)
        for r in L['B']:
            for p, q in zip(r, r[1:] + r[:1]): seg_draw(tgtb, *Sx(*p), *Sx(*q), lw, v)

    flash = bump(f, 67, 3)
    col = (wacc[..., None] * WHITE + bacc[..., None] * BLUE) * (1 + flash * .6)
    col += trail[..., None] * BLUE * .9
    col += holo_acc[..., None] * HOLO * 1.4 * SCAN
    col += (hub * 2.)[..., None] * BLUE + (dot * 2.4)[..., None] * (WHITE if t < RED else (WHITE * .5 + BLUE * .8))
    gsrc = col + (dot * 2)[..., None] * WHITE
    glow = blur(gsrc, 3, 2) * .85 + blur(gsrc, 10, 2) * .5
    out = BG + col + glow
    # ologramma al limitatore: tinta blu a scansione su tutto
    hol = float(sst(64, 68, f) * (1 - sst(84, 89, f))) * (.55 + .45 * abs(math.sin(f * 1.3)))
    if hol > .02:
        lum = (col + glow).mean(2, keepdims=True)
        out = out * (1 - hol * .7) + (BG + HOLO * lum * 1.6 * SCAN) * hol * .7
    g = max(float(sst(64, 67, f) * (1 - sst(84, 88, f))) * (.25 + .75 * (math.sin(f * 2.3) > .4)), bump(f, 89, 1.6) * .8)
    out = glitch(np.clip(out, 0, 1), f, g)
    frames.append(out)
    print('fotogramma', f, flush=True)

# ---------------------------------------------------------------- tavolozza e GIF (pixel invariati trasparenti)
frames8 = [(np.clip(fr, 0, 1) * 255 + .5).astype(np.uint8) for fr in frames]
sample = np.concatenate([fr.reshape(-1, 3)[::17] for fr in frames8]).astype(np.float32)
rng = np.random.default_rng(3)
pal = sample[rng.choice(len(sample), 255, replace=False)]
for it in range(16):
    idx = np.empty(len(sample), np.int32)
    for c in range(0, len(sample), 20000):
        idx[c:c + 20000] = ((sample[c:c + 20000, None, :] - pal[None]) ** 2).sum(2).argmin(1)
    for kk in range(255):
        sel = sample[idx == kk]
        if len(sel): pal[kk] = sel.mean(0)
pal = np.vstack([np.clip(pal, 0, 255), [[0, 0, 0]]])
g5 = (np.arange(32) * 8 + 4).astype(np.float32)
cube = np.stack(np.meshgrid(g5, g5, g5, indexing='ij'), -1).reshape(-1, 3)
lut = np.empty(len(cube), np.uint8)
for c in range(0, len(cube), 4096):
    lut[c:c + 4096] = ((cube[c:c + 4096, None, :] - pal[None, :255]) ** 2).sum(2).argmin(1)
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
    for k_ in data[1:]:
        key = (prefix << 8) | k_
        c = table.get(key)
        if c is not None:
            prefix = c; continue
        emit(prefix)
        if nxt < 4096:
            table[key] = nxt; nxt += 1
            if nxt > (1 << size) and size < 12: size += 1
        else:
            emit(clear); table = {}; nxt = eoi + 1; size = min_size + 1
        prefix = k_
    emit(prefix); emit(eoi)
    if nbits: out.append(bitbuf & 255)
    blocks = bytearray([min_size])
    for i in range(0, len(out), 255):
        ch = out[i:i + 255]; blocks.append(len(ch)); blocks += ch
    blocks.append(0)
    return bytes(blocks)


gif = bytearray(b'GIF89a') + struct.pack('<HHBBB', W, H, 0xF7, 0, 0)
gif += pal.astype(np.uint8).tobytes()
gif += b'\x21\xFF\x0BNETSCAPE2.0\x03\x01\x00\x00\x00'
PALI = pal.astype(np.int16)
disp = None
for f, ix in enumerate(idx_frames):
    if disp is None:
        bx0, by0, bx1, by1 = 0, 0, W, H
        diff = np.ones((H, W), bool)
    else:
        diff = np.abs(PALI[ix] - PALI[disp]).max(2) > 8
        if not diff.any(): diff[0, 0] = True
        ys_, xs_ = np.where(diff.any(1))[0], np.where(diff.any(0))[0]
        bx0, bx1, by0, by1 = xs_.min(), xs_.max() + 1, ys_.min(), ys_.max() + 1
    sub = ix[by0:by1, bx0:bx1].copy()
    sub[~diff[by0:by1, bx0:bx1]] = 255
    gif += b'\x21\xF9\x04' + struct.pack('<BHBB', 0x05, DELAY, 255, 0)
    gif += b'\x2C' + struct.pack('<HHHHB', bx0, by0, bx1 - bx0, by1 - by0, 0)
    gif += lzw(sub.ravel().tolist())
    disp = ix.copy() if disp is None else np.where(diff, ix, disp)
gif += b'\x3B'
open(OUT, 'wb').write(gif)
print('GIF scritta:', OUT, len(gif) // 1024, 'KB')

if SHEET:
    picks = [0, 24, 36, 46, 56, 64, 74, 96, 119]
    tiles = [frames8[p][::2, ::2] for p in picks]
    th, tw_ = tiles[0].shape[:2]
    sheet = np.zeros((th * 3, tw_ * 3, 3), np.uint8)
    for n, t_ in enumerate(tiles): sheet[(n // 3) * th:(n // 3 + 1) * th, (n % 3) * tw_:(n % 3 + 1) * tw_] = t_
    raw = b''.join(b'\x00' + sheet[y].tobytes() for y in range(sheet.shape[0]))
    def chunk(t_, d_): return struct.pack('>I', len(d_)) + t_ + d_ + struct.pack('>I', zlib.crc32(t_ + d_) & 0xffffffff)
    png = b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', sheet.shape[1], sheet.shape[0], 8, 2, 0, 0, 0)) \
        + chunk(b'IDAT', zlib.compress(raw, 6)) + chunk(b'IEND', b'')
    open(SHEET, 'wb').write(png)
    print('anteprima:', SHEET)
