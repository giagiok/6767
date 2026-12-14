"""GIF animata del logo, stile "strumento al neon": linee sottili bianche luminose su nero granuloso.

Una testina luminosa riposa sulla punta della lama della A, poi scrive a mano libera G-E-N-Z-I-A mentre una
scala a tacche si accende come un regime che sale; a parola completa: lampo, scansione olografica e glitch;
poi la testina cancella tutto tornando indietro fino alla A. Loop infinito, A -> AGENZIA -> A.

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
N = 120
DELAY = 3


def sst(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * t * (t * (t * 6 - 15) + 10)


def bump(f, c, w): return float(np.exp(-((f - c) / w) ** 2))


# ---------------------------------------------------------------- contorni vettoriali della A (dal PNG del logo)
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
        arr = np.array(lp); k = int(np.argmax(((arr - arr[0]) ** 2).sum(1)))  # noqa
        s = rdp(lp[:k + 1], eps)[:-1] + rdp(lp[k:] + [lp[0]], eps)[:-1]
        if len(s) >= 3: out.append([(x * STEP, y * STEP) for x, y in s])   # coordinate del PNG originale
    return out


A_WHITE, A_GREY, A_BLUE = vector_loops(M_WHITE), vector_loops(M_GREY, .9), vector_loops(M_BLUE, .8)
print('A: anelli bianchi', len(A_WHITE), 'grigi', len(A_GREY), 'blu', len(A_BLUE))

# coordinate "mondo" = pixel del PNG originale
A_X0, A_X1, A_Y0, A_Y1 = 370, 2840, 1050, 2140
TIP = (2829., 1222.)                                  # punta della lama blu: qui riposa la testina
YT, YB = 1060, 1962
HL = YB - YT
K = .3
FLOOR = YB + .26 * HL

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

GAP = .2 * HL
x0 = 2650.0
for L in LETTERS:
    tw = lambda rings: [[(x0 + (u + (1 - v) * K) * HL, YT + v * HL) for u, v in r] for r in rings]
    L['W'], L['B'] = tw(L['white']), tw(L['blue'])
    x0 += L['w'] * HL + GAP
WORD_X1 = LETTERS[-1]['W'][0][2][0] + .5 * HL

# ---------------------------------------------------------------- percorso della testina: una sola linea continua
# segmenti (x1, y1, x2, y2, colore 0 bianco / 1 blu / -1 salto invisibile)
SEG = []
cur = TIP
for L in LETTERS:
    for col, rings in ((0, L['W']), (1, L['B'])):
        for r in rings:
            # parto dal vertice piu' vicino alla testina: tratto naturale
            k = int(np.argmin([(x - cur[0]) ** 2 + (y - cur[1]) ** 2 for x, y in r]))
            r = r[k:] + r[:k]
            SEG.append((*cur, *r[0], -1))
            for p, q in zip(r, r[1:] + r[:1]):
                SEG.append((*p, *q, col))
            cur = r[0]
SEG = np.array(SEG, np.float64)
SEG_LEN = np.hypot(SEG[:, 2] - SEG[:, 0], SEG[:, 3] - SEG[:, 1])
SEG_LEN[SEG[:, 4] < 0] *= .35                          # i salti sono veloci
CUM = np.concatenate([[0], np.cumsum(SEG_LEN)])
TOTAL = CUM[-1]

# ---------------------------------------------------------------- camera
MARGIN = 60
S_WORD = (W - 2 * MARGIN) / (WORD_X1 - A_X0)
C_WORD = ((A_X0 + WORD_X1) / 2, (A_Y0 + FLOOR) / 2)
S_A = 235 / (A_Y1 - A_Y0)
C_A = ((A_X0 + A_X1) / 2, (A_Y0 + A_Y1) / 2)


def cam_k(f): return float(sst(16, 38, f) * (1 - sst(98, 114, f)))


def camera(f):
    k = cam_k(f)
    s = float(np.exp(np.log(S_A) + (np.log(S_WORD) - np.log(S_A)) * k))
    cx = C_A[0] + (C_WORD[0] - C_A[0]) * k; cy = C_A[1] + (C_WORD[1] - C_A[1]) * k
    return s, W / 2 - cx * s, H / 2 - cy * s


def progress(f):
    """lunghezza di percorso scritta: sale mentre scrive, resta piena, torna a zero cancellando"""
    if f < 28: return 0.
    if f < 82: return TOTAL * float(sst(28, 82, f) * .15 + np.clip((f - 28) / 54, 0, 1) * .85)
    if f < 94: return TOTAL
    return TOTAL * float(1 - sst(94, 110, f))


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


def box(a, r, axis):
    if r < 1: return a
    c = np.cumsum(np.pad(a, [(r + 1, r) if i == axis else (0, 0) for i in range(a.ndim)], mode='edge'), axis=axis)
    n = a.shape[axis]
    return (np.take(c, np.arange(2 * r + 1, 2 * r + 1 + n), axis=axis) - np.take(c, np.arange(n), axis=axis)) / (2 * r + 1)


def blur(a, r, passes=3):
    for _ in range(passes): a = box(box(a, r, 0), r, 1)
    return a


# ---------------------------------------------------------------- sfondo: nero granuloso (statico)
rng0 = np.random.default_rng(11)
grain = blur(rng0.normal(0, 1, (H, W)).astype(np.float32), 0, 1)
d = np.sqrt(((xx - W / 2) / (W * .62)) ** 2 + ((yy - H / 2) / (H * .8)) ** 2)
BG = (.028 + .018 * np.clip(1 - d, 0, 1) ** 1.5 + grain * .011)[..., None] * np.array([1, 1, 1.08], np.float32)

WHITE = np.array([.95, .96, 1.0], np.float32)
BLUE = np.array([.26, .48, 1.0], np.float32)
HOLO = np.array([.24, .53, 1.0], np.float32)


def glitch(img, f, g):
    if g < .04: return img
    rng = np.random.default_rng(1000 + f)
    out = img.copy()
    for _ in range(int(3 + g * 9)):
        y = rng.integers(0, H - 4); h = rng.integers(2, int(4 + g * 24))
        out[y:y + h] = np.roll(out[y:y + h], int(rng.integers(-1, 2) * g * rng.integers(8, 36)), axis=1)
    dsp = int(round(2 + g * 7))
    out[..., 0] = np.roll(out[..., 0], dsp, axis=1); out[..., 2] = np.roll(out[..., 2], -dsp, axis=1)
    return np.clip(out, 0, 1)


# ---------------------------------------------------------------- fotogrammi
frames = []
SCAN = (.55 + .45 * ((np.arange(H) // 2) % 2))[:, None, None].astype(np.float32)
for f in range(N):
    s, tx, ty = camera(f)
    k = cam_k(f)
    lw = float(np.clip(1.5 + 10 * s, 1.6, 3.6))           # spessore della linea in pixel
    S = lambda x, y: (x * s + tx, y * s + ty)
    wacc = np.zeros((H, W), np.float32); bacc = np.zeros((H, W), np.float32)
    # la A: sempre presente, in linee (il grigio come linea secondaria piu' tenue)
    for lp in A_WHITE:
        for p, q in zip(lp, lp[1:] + lp[:1]): seg_draw(wacc, *S(*p), *S(*q), lw, 1.)
    for lp in A_GREY:
        for p, q in zip(lp, lp[1:] + lp[:1]): seg_draw(wacc, *S(*p), *S(*q), lw * .8, .45)
    for lp in A_BLUE:
        for p, q in zip(lp, lp[1:] + lp[:1]): seg_draw(bacc, *S(*p), *S(*q), lw, 1.)
    # le lettere scritte dalla testina fin dove e' arrivata
    P = progress(f)
    head = TIP
    for j in range(len(SEG)):
        if CUM[j] >= P: break
        x1, y1, x2, y2, col = SEG[j]
        t = min(1., (P - CUM[j]) / max(SEG_LEN[j], 1e-9))
        xe, ye = x1 + (x2 - x1) * t, y1 + (y2 - y1) * t
        head = (xe, ye)
        if col >= 0: seg_draw(bacc if col else wacc, *S(x1, y1), *S(xe, ye), lw, 1.)
    # lampo a parola completa
    flash = bump(f, 85, 3.5)
    inten = 1 + flash * .9
    col = (wacc[..., None] * WHITE + bacc[..., None] * BLUE) * inten
    # scala a tacche sul pavimento: si accende come un regime che sale
    tk = np.zeros((H, W), np.float32); tkb = np.zeros((H, W), np.float32)
    if k > .02:
        NT = 56
        hx = head[0] if P > 0 else A_X0
        for n in range(NT + 1):
            xw = A_X0 + (WORD_X1 - A_X0) * n / NT
            major = n % 8 == 0
            h_ = (.09 if major else .045) * HL
            lit = (xw <= hx + 1) and P > 0
            v = (1.35 if lit else .2) * k
            target = tkb if (lit and n > NT * .86) else tk
            seg_draw(target, *S(xw, FLOOR), *S(xw, FLOOR - h_), max(1.2, lw * .7), v)
        seg_draw(tk, *S(A_X0, FLOOR + .03 * HL), *S(WORD_X1, FLOOR + .03 * HL), 1.2, .22 * k)
    col += tk[..., None] * WHITE * .8 + tkb[..., None] * BLUE * 1.1
    # testina luminosa
    hx_, hy_ = S(*head)
    dot = np.exp(-(((xx - hx_) ** 2 + (yy - hy_) ** 2) / (2 * (1.6 + lw * .5) ** 2)))
    pulse = .85 + .15 * np.sin(f * .7)
    col += dot[..., None] * WHITE * 2.2 * pulse
    # bagliore morbido delle linee (come il neon del riferimento)
    gsrc = col + dot[..., None] * 3
    glow = blur(gsrc, max(2, int(lw * 1.6)), 2) * .9 + blur(gsrc, max(5, int(lw * 6)), 2) * .55
    out = BG + col + glow
    # ologramma: linee di scansione blu e tinta durante i passaggi
    hol = max(bump(f, 19, 3), bump(f, 88, 3.2), bump(f, 104, 2.5))
    if hol > .02:
        lum = (col + glow).mean(2, keepdims=True)
        out = out * (1 - hol) + (BG + HOLO * lum * 1.7 * SCAN) * hol
        # scansione verticale che attraversa la parola
        if 80 <= f <= 96:
            sx = (A_X0 + (WORD_X1 - A_X0) * (f - 80) / 16) * s + tx
            out += (np.exp(-((xx - sx) / 2.2) ** 2) * (yy > (YT * s + ty - 20)) * (yy < (FLOOR * s + ty + 10)) * .5)[..., None] * HOLO
    g = max(bump(f, 19, 2.2), bump(f, 88, 2.4), .8 * bump(f, 104, 2))
    out = glitch(np.clip(out, 0, 1), f, g)
    frames.append(out)
    print('fotogramma', f, flush=True)

# ---------------------------------------------------------------- tavolozza e GIF
frames8 = [(np.clip(fr, 0, 1) * 255 + .5).astype(np.uint8) for fr in frames]
sample = np.concatenate([fr.reshape(-1, 3)[::41] for fr in frames8]).astype(np.float32)
rng = np.random.default_rng(3)
pal = sample[rng.choice(len(sample), 255, replace=False)]   # l'indice 255 e' riservato al trasparente
for it in range(16):
    idx = np.empty(len(sample), np.int32)
    for c in range(0, len(sample), 20000):
        idx[c:c + 20000] = ((sample[c:c + 20000, None, :] - pal[None]) ** 2).sum(2).argmin(1)
    for kk in range(255):
        sel = sample[idx == kk]
        if len(sel): pal[kk] = sel.mean(0)
pal = np.clip(pal, 0, 255)
pal = np.vstack([pal, [[0, 0, 0]]])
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
disp = None                                            # quello che il visualizzatore sta mostrando
for f, ix in enumerate(idx_frames):
    if disp is None:
        bx0, by0, bx1, by1 = 0, 0, W, H
        diff = np.ones((H, W), bool)
    else:
        # cambia solo cio' che si vede davvero (tolleranza): il bagliore e la grana non si ripetono a ogni fotogramma
        diff = np.abs(PALI[ix] - PALI[disp]).max(2) > 9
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
    picks = [0, 19, 34, 48, 62, 76, 88, 102, 119]
    tiles = [frames8[p][::2, ::2] for p in picks]
    th, tw_ = tiles[0].shape[:2]
    sheet = np.zeros((th * 3, tw_ * 3, 3), np.uint8)
    for n, t in enumerate(tiles): sheet[(n // 3) * th:(n // 3 + 1) * th, (n % 3) * tw_:(n % 3 + 1) * tw_] = t
    raw = b''.join(b'\x00' + sheet[y].tobytes() for y in range(sheet.shape[0]))
    def chunk(t, d_): return struct.pack('>I', len(d_)) + t + d_ + struct.pack('>I', zlib.crc32(t + d_) & 0xffffffff)
    png = b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', sheet.shape[1], sheet.shape[0], 8, 2, 0, 0, 0)) \
        + chunk(b'IDAT', zlib.compress(raw, 6)) + chunk(b'IEND', b'')
    open(SHEET, 'wb').write(png)
    print('anteprima:', SHEET)
