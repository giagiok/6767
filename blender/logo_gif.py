"""GIF animata del logo: la A compone la parola AGENZIA e torna alla A, in loop infinito.

Stile: lettere disegnate come la A del logo (pieni bianchi inclinati, copia del contorno grigia sfalsata,
lama blu con contorno sfalsato), transizioni olografiche e glitch come nel sito.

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

W, H = 960, 320
N = 100                    # fotogrammi
DELAY = 4                  # centesimi di secondo per fotogramma (25 fps, loop di 4 s)
SS = 3                     # sovracampionamento dei poligoni

# ---------------------------------------------------------------- logo A (raster)
img = bpy.data.images.load(os.path.join(ROOT, 'agenzia-nobg.png'))
iw, ih = img.size
px = np.empty(iw * ih * 4, np.float32); img.pixels.foreach_get(px)
LOGO = px.reshape(ih, iw, 4)[::-1].copy()            # riga 0 = in alto
LOGO[..., :3] *= LOGO[..., 3:4]                      # premoltiplicato


def mip(a, f):
    h, w = a.shape[0] // f * f, a.shape[1] // f * f
    return a[:h, :w].reshape(h // f, f, w // f, f, 4).mean((1, 3))


MIPS = {f: mip(LOGO, f) for f in (4, 8, 16)}

# coordinate "mondo" = pixel del PNG originale (3200 x 3200)
A_X0, A_X1, A_Y0, A_Y1 = 370, 2840, 1050, 2140       # ingombro della A (grigio e lama compresi)
YT, YB = 1060, 1962                                  # altezza del pieno bianco = altezza delle lettere
HL = YB - YT
K = .3                                               # inclinazione delle lettere
OFF = (-.13 * HL, .13 * HL)                          # sfalsamento della copia grigia / blu (come nel logo)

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
                 [(.52, .22), (.62, .22), (.72, .52), (.44, .52)]],          # foro interno (pari/dispari)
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
MARGIN = 46
S_WORD = (W - 2 * MARGIN) / (WORD_X1 - (A_X0 + OFF[0]))
C_WORD = ((A_X0 + OFF[0] + WORD_X1) / 2, (A_Y0 + A_Y1) / 2)
S_A = 210 / (A_Y1 - A_Y0)
C_A = ((A_X0 + A_X1) / 2, (A_Y0 + A_Y1) / 2)


def sst(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * t * (t * (t * 6 - 15) + 10)


def camera(f):
    k = sst(18, 40, f) * (1 - sst(82, 96, f))
    s = np.exp(np.log(S_A) + (np.log(S_WORD) - np.log(S_A)) * k)
    cx = C_A[0] + (C_WORD[0] - C_A[0]) * k
    cy = C_A[1] + (C_WORD[1] - C_A[1]) * k
    return s, W / 2 - cx * s, H / 2 - cy * s


# ---------------------------------------------------------------- raster
def poly_mask(rings, s, tx, ty, dx=0., dy=0.):
    """copertura (H, W) di poligoni pari/dispari, in coordinate mondo"""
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
            c = (y1 > Y) != (y2 > Y)
            xi = (x2 - x1) * (Y - y1) / (y2 - y1) + x1
            ins ^= c & (X < xi)
    m[by0:by1, bx0:bx1] = ins.reshape(by1 - by0, SS, bx1 - bx0, SS).mean((1, 3))
    return m


def erode(m, r):
    for _ in range(r):
        p = np.pad(m, 1, mode='edge')
        m = np.minimum.reduce([p[1:-1, 1:-1], p[:-2, 1:-1], p[2:, 1:-1], p[1:-1, :-2], p[1:-1, 2:]])
    return m


def ring(m, r):
    return np.clip(m - erode(m, r), 0, 1)


def logo_layer(s, tx, ty):
    """la A del logo campionata (bilineare) alla scala della camera: rgb premoltiplicato + alfa"""
    f = 16 if s < .09 else 8 if s < .18 else 4
    src = MIPS[f]
    out = np.zeros((H, W, 4), np.float32)
    bx0, bx1 = max(0, int(A_X0 * s + tx) - 2), min(W, int(A_X1 * s + tx) + 3)
    by0, by1 = max(0, int(A_Y0 * s + ty) - 2), min(H, int(A_Y1 * s + ty) + 3)
    if bx1 <= bx0 or by1 <= by0: return out
    X = np.arange(bx0, bx1) + .5; Y = (np.arange(by0, by1) + .5)[:, None]
    u = ((X - tx) / s) / f - .5; v = ((Y - ty) / s) / f - .5
    u = np.clip(u, 0, src.shape[1] - 1.001); v = np.clip(v, 0, src.shape[0] - 1.001)
    u = np.broadcast_to(u, (Y.shape[0], X.shape[0])); v = np.broadcast_to(v, (Y.shape[0], X.shape[0]))
    i0, j0 = v.astype(int), u.astype(int); fy, fx = (v - i0)[..., None], (u - j0)[..., None]
    a = src[i0, j0] * (1 - fx) + src[i0, j0 + 1] * fx
    b = src[i0 + 1, j0] * (1 - fx) + src[i0 + 1, j0 + 1] * fx
    out[by0:by1, bx0:bx1] = a * (1 - fy) + b * fy
    return out


WHITE = np.array([.97, .98, 1.0], np.float32)
GREY = np.array([.55, .58, .63], np.float32)
BLUE = np.array([.17, .29, 1.0], np.float32)
HOLO = np.array([.24, .53, 1.0], np.float32)


def letter_layer(L, s, tx, ty):
    """lettera solida nello stile del logo: rgb premoltiplicato + alfa, e maschera della sagoma"""
    r = max(1, int(round(.022 * HL * s)))
    mw = poly_mask(L['W'], s, tx, ty); mb = poly_mask(L['B'], s, tx, ty)
    gw = ring(poly_mask(L['W'], s, tx, ty, *OFF), r); gb = ring(poly_mask(L['B'], s, tx, ty, *OFF), r)
    rgb = np.zeros((H, W, 3), np.float32); al = np.zeros((H, W), np.float32)

    def over(col, m):
        nonlocal rgb, al
        rgb = rgb * (1 - m[..., None]) + col * m[..., None]
        al = al * (1 - m) + m
    # pieno bianco con leggera sfumatura verticale (come il cromo dei titoli)
    shade = np.linspace(1.0, .86, H, dtype=np.float32)[:, None, None]
    over(GREY, gw); over(BLUE, gb)
    rgb = rgb * (1 - mw[..., None]) + (WHITE * shade) * mw[..., None]; al = al * (1 - mw) + mw
    over(BLUE, mb)
    return np.dstack([rgb, al]), np.maximum(mw, mb)


def holo(layer, f, reveal=1., y0=0, y1=H, seed=0):
    """versione olografica di un livello: contorni e pieno blu, linee di scansione, sfarfallio, scansione dal basso"""
    a = layer[..., 3]
    e = ring(a, 1)
    rng = np.random.default_rng(f * 131 + seed)
    yy = np.arange(H, dtype=np.float32)[:, None]
    scan = .55 + .45 * ((np.arange(H) // 2) % 2)[:, None]
    flick = .8 + .2 * rng.random()
    inten = (a * .3 + e * 1.25) * scan * flick
    if reveal < 1:
        ys = y1 - (y1 - y0) * reveal                      # la linea sale dal basso
        vis = (yy > ys).astype(np.float32)
        line = np.exp(-((yy - ys) / 1.6) ** 2) * (a > .05) * 2.2
        inten = inten * vis + line
    return HOLO * inten[..., None]                         # da sommare (additivo)


# ---------------------------------------------------------------- sfondo (statico: comprime bene)
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
d = np.sqrt(((xx - W / 2) / (W * .55)) ** 2 + ((yy - H / 2) / (H * .7)) ** 2)
BG = np.array([.024, .027, .036], np.float32) + np.array([.02, .04, .1], np.float32) * np.clip(1 - d, 0, 1)[..., None] ** 2
BG = BG * (.93 + .07 * ((np.arange(H) // 2) % 2))[:, None, None]


def glitch_amount(f):
    def bump(c, w): return np.exp(-((f - c) / w) ** 2)
    return max(bump(17, 2.2), bump(81, 2.6), .35 * bump(52, 1.2))


def glitch(img, f, g):
    if g < .04: return img
    rng = np.random.default_rng(1000 + f)
    out = img.copy()
    # bande orizzontali spostate
    for _ in range(int(3 + g * 9)):
        y = rng.integers(0, H - 4); h = rng.integers(2, int(4 + g * 26))
        out[y:y + h] = np.roll(out[y:y + h], int(rng.integers(-1, 2) * g * rng.integers(6, 34)), axis=1)
    # separazione RGB
    dsp = int(round(2 + g * 7))
    out[..., 0] = np.roll(out[..., 0], dsp, axis=1); out[..., 2] = np.roll(out[..., 2], -dsp, axis=1)
    # blocchi di disturbo blu
    for _ in range(int(g * 6)):
        y = rng.integers(0, H - 8); x = rng.integers(0, W - 60)
        out[y:y + rng.integers(2, 7), x:x + rng.integers(20, 90)] += HOLO * .35 * g
    return np.clip(out, 0, 1)


# ---------------------------------------------------------------- fotogrammi
def letter_time(i, f):
    """0 = assente, (0..1) = entrata olografica, 1 = solida; uscita a ritroso, da destra verso sinistra"""
    tin = (f - (26 + i * 5)) / 14
    tout = (f - (76 + (5 - i) * 1.1)) / 5
    if tout > 0: return max(0., 1 - tout) * .6 if tout < 1 else 0.   # torna ologramma e sparisce
    return float(np.clip(tin, 0, 1))


frames = []
for f in range(N):
    s, tx, ty = camera(f)
    img = BG.copy()
    # A del logo: solida, ologramma durante i glitch di passaggio
    la = logo_layer(s, tx, ty)
    a_holo = max(np.exp(-((f - 19) / 3.2) ** 2), np.exp(-((f - 84) / 3.2) ** 2))
    img = img * (1 - la[..., 3:4] * (1 - a_holo)) + la[..., :3] * (1 - a_holo)
    if a_holo > .02: img += holo(la, f, seed=7) * a_holo
    # lettere
    for i, L in enumerate(LETTERS):
        t = letter_time(i, f)
        if t <= 0: continue
        lay, m = letter_layer(L, s, tx, ty)
        ys = np.where(m.any(1))[0]
        if not len(ys): continue
        y0, y1 = ys.min(), ys.max() + 1
        if t < .6:                                        # ologramma che si compone dal basso
            img += holo(lay, f, reveal=min(1, t / .5), y0=y0, y1=y1, seed=i)
        else:                                             # si materializza con un lampo
            flash = max(0, 1 - (t - .6) / .25)
            img = img * (1 - lay[..., 3:4]) + lay[..., :3]
            if flash > 0: img += (HOLO * .6 + .25) * (lay[..., 3:4] * flash * .7)
    # riflesso che attraversa la parola mentre e' composta
    if 58 <= f <= 74:
        p = (f - 58) / 16
        cx = (C_WORD[0] - (WORD_X1 - A_X0) * .6 + (WORD_X1 - A_X0) * 1.2 * p) * s + tx
        band = np.exp(-(((xx - cx) + (yy - H / 2) * .5) / 26) ** 2)
        lum = img.mean(2, keepdims=True)
        img += (band[..., None] * np.clip(lum - .5, 0, 1) * .9)
    img = glitch(np.clip(img, 0, 1), f, glitch_amount(f))
    frames.append((np.clip(img, 0, 1) * 255 + .5).astype(np.uint8))
    print('fotogramma', f, flush=True)

# ---------------------------------------------------------------- tavolozza (k-means) e GIF
sample = np.concatenate([fr.reshape(-1, 3)[::37] for fr in frames]).astype(np.float32)
rng = np.random.default_rng(3)
pal = sample[rng.choice(len(sample), 256, replace=False)]
pal[:8] = [[6, 7, 9], [10, 11, 15], [248, 250, 255], [140, 148, 160], [43, 74, 255], [61, 135, 255], [0, 0, 0], [255, 255, 255]]
for it in range(14):
    idx = np.empty(len(sample), np.int32)
    for c in range(0, len(sample), 20000):
        dd = ((sample[c:c + 20000, None, :] - pal[None]) ** 2).sum(2); idx[c:c + 20000] = dd.argmin(1)
    for k in range(256):
        sel = sample[idx == k]
        if len(sel): pal[k] = sel.mean(0)
pal = np.clip(pal, 0, 255)
# tabella colore (5 bit per canale) -> indice
g5 = (np.arange(32) * 8 + 4).astype(np.float32)
cube = np.stack(np.meshgrid(g5, g5, g5, indexing='ij'), -1).reshape(-1, 3)
lut = np.empty(len(cube), np.uint8)
for c in range(0, len(cube), 4096):
    lut[c:c + 4096] = ((cube[c:c + 4096, None, :] - pal[None]) ** 2).sum(2).argmin(1)
idx_frames = [lut[((fr[..., 0] >> 3).astype(np.int32) << 10) | ((fr[..., 1] >> 3).astype(np.int32) << 5) | (fr[..., 2] >> 3)] for fr in frames]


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
        x0_, y0_, x1_, y1_ = 0, 0, W, H
    else:
        diff = ix != prev
        if not diff.any(): diff[0, 0] = True
        ys_, xs_ = np.where(diff.any(1))[0], np.where(diff.any(0))[0]
        x0_, x1_, y0_, y1_ = xs_.min(), xs_.max() + 1, ys_.min(), ys_.max() + 1
    gif += b'\x21\xF9\x04' + struct.pack('<BHBB', 0x04, DELAY, 0, 0)  # disposal: lascia com'e'
    gif += b'\x2C' + struct.pack('<HHHHB', x0_, y0_, x1_ - x0_, y1_ - y0_, 0)
    gif += lzw(ix[y0_:y1_, x0_:x1_].ravel().tolist())
    prev = ix
gif += b'\x3B'
open(OUT, 'wb').write(gif)
print('GIF scritta:', OUT, len(gif) // 1024, 'KB')

# ---------------------------------------------------------------- foglio di anteprima (PNG)
if SHEET:
    picks = [0, 19, 40, 64, 79, 82, 86, 90, 99]
    tiles = [frames[p][::2, ::2] for p in picks]
    th, tw_ = tiles[0].shape[:2]
    sheet = np.zeros((th * 3, tw_ * 3, 3), np.uint8)
    for n, t in enumerate(tiles): sheet[(n // 3) * th:(n // 3 + 1) * th, (n % 3) * tw_:(n % 3 + 1) * tw_] = t
    raw = b''.join(b'\x00' + sheet[y].tobytes() for y in range(sheet.shape[0]))
    def chunk(t, d): return struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    png = b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', sheet.shape[1], sheet.shape[0], 8, 2, 0, 0, 0)) \
        + chunk(b'IDAT', zlib.compress(raw, 6)) + chunk(b'IEND', b'')
    open(SHEET, 'wb').write(png)
    print('anteprima:', SHEET)
