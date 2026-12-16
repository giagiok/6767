"""L'AGENZIA - officina attorno alla Skyline (models/workshop.glb)

Ispirata a un'officina tuning di notte: pareti blu scure con fascia chiara, finestre e porte, insegna al neon,
soffitto scuro con travi e tubazioni, plafoniere a tubo appese (blu e viola), pavimento in resina lucida,
ponte sollevatore a due colonne, carrello attrezzi a cassetti, gru con motore, cerchi e gomme, scatoloni,
scaffalature con ricambi, banco con trofei, un'auto sotto telo.

Coordinate di Blender uguali a quelle dell'auto (Skyline.blend): muso verso -X, coda verso +X, suolo a Z = 0.
La camera del sito guarda da circa (9.5, 7.6, 2.4) verso l'auto: gli oggetti sono disposti per quella vista.
Ogni materiale e' una sola mesh (pochi draw call); il sito ricostruisce i materiali per nome.

Uso:
  blender -b --factory-startup -P blender/build_workshop.py [-- --preview=FILE.png]
"""
import bpy, bmesh, math, os, sys
from mathutils import Vector, Matrix

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
PREV = next((a.split('=', 1)[1] for a in ARGS if a.startswith('--preview=')), None)
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, '..', 'models', 'workshop.glb'))

for o in list(bpy.data.objects):
    bpy.data.objects.remove(o, do_unlink=True)

BM = {}


def bm_for(mat):
    if mat not in BM: BM[mat] = bmesh.new()
    return BM[mat]


def M(c=(0, 0, 0), rz=0., rx=0., ry=0., s=(1, 1, 1)):
    return (Matrix.Translation(Vector(c)) @ Matrix.Rotation(rz, 4, 'Z') @ Matrix.Rotation(ry, 4, 'Y') @
            Matrix.Rotation(rx, 4, 'X') @ Matrix.Diagonal((s[0], s[1], s[2], 1)))


def box(mat, c, s, rz=0., rx=0., ry=0.):
    bmesh.ops.create_cube(bm_for(mat), size=1., matrix=M(c, rz, rx, ry, s))


def cyl(mat, c, r, h, seg=16, rz=0., rx=0., ry=0., r2=None, caps=True):
    """cilindro con asse Z centrato in c"""
    bmesh.ops.create_cone(bm_for(mat), cap_ends=caps, segments=seg, radius1=r, radius2=r if r2 is None else r2, depth=h,
                          matrix=M(c, rz, rx, ry))


def torus(mat, c, R, r, seg=28, ring=10, rz=0., rx=0., ry=0.):
    bm = bm_for(mat)
    m = M(c, rz, rx, ry)
    vs = []
    for i in range(seg):
        a = 2 * math.pi * i / seg
        row = []
        for j in range(ring):
            b = 2 * math.pi * j / ring
            p = Vector(((R + r * math.cos(b)) * math.cos(a), (R + r * math.cos(b)) * math.sin(a), r * math.sin(b)))
            row.append(bm.verts.new(m @ p))
        vs.append(row)
    for i in range(seg):
        for j in range(ring):
            bm.faces.new([vs[i][j], vs[(i + 1) % seg][j], vs[(i + 1) % seg][(j + 1) % ring], vs[i][(j + 1) % ring]])


def quad(mat, pts, uvs=None):
    bm = bm_for(mat)
    f = bm.faces.new([bm.verts.new(p) for p in pts])
    if uvs:
        uv = bm.loops.layers.uv.get('UVMap') or bm.loops.layers.uv.new('UVMap')
        for l, t in zip(f.loops, uvs): l[uv].uv = t


def text(mat, s, c, size, rz=0., rx=math.pi / 2, extrude=.02):
    cu = bpy.data.curves.new('t', 'FONT'); cu.body = s; cu.size = size; cu.extrude = extrude
    cu.align_x = 'CENTER'; cu.align_y = 'CENTER'
    ob = bpy.data.objects.new('t', cu); bpy.context.scene.collection.objects.link(ob)
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(ob, do_unlink=True)
    me.transform(M(c, rz, rx))
    bm_for(mat).from_mesh(me); bpy.data.meshes.remove(me)


# ---------------------------------------------------------------- stanza
X0, X1, Y0, Y1, CH = -14.0, 13.0, -12.0, 12.5, 5.0
quad('Floor', [(X0, Y0, 0), (X1, Y0, 0), (X1, Y1, 0), (X0, Y1, 0)], [(0, 0), (1, 0), (1, 1), (0, 1)])
quad('Ceiling', [(X0, Y1, CH), (X1, Y1, CH), (X1, Y0, CH), (X0, Y0, CH)])


def wall(axis, pos, a0, a1, inward):
    """parete: fascia bassa chiara (0-1.3 m), riga scura, parte alta scura"""
    def P(u, z): return (pos, u, z) if axis == 'x' else (u, pos, z)
    for (z0, z1, mat) in ((0, 1.3, 'WallLow'), (1.3, 1.42, 'Trim'), (1.42, CH, 'Wall')):
        pts = [P(a0, z0), P(a1, z0), P(a1, z1), P(a0, z1)]
        if inward < 0: pts = pts[::-1]
        quad(mat, pts)


wall('x', X0, Y0, Y1, 1); wall('x', X1, Y1, Y0, 1); wall('y', Y0, X1, X0, 1); wall('y', Y1, X0, X1, 1)
# pilastri a muro
for y in (-6.0, 0.0, 6.0):
    box('Wall', (X0 + .25, y, CH / 2), (.5, .6, CH))
for x in (-8.0, -2.0, 4.0):
    box('Wall', (x, Y0 + .25, CH / 2), (.6, .5, CH))

# finestre (vetro che fa entrare la luce blu della notte) e porte
for (x0, x1) in ((-12.0, -8.6), ):
    pass
def window(axis, pos, a, w, z0=1.9, h=1.7, inward=1):
    off = .06 * inward
    if axis == 'y':
        quad('Glass', [(a - w / 2, pos + off, z0), (a + w / 2, pos + off, z0), (a + w / 2, pos + off, z0 + h), (a - w / 2, pos + off, z0 + h)])
        for (cx, cz, sx, sz) in ((a, z0, w + .12, .1), (a, z0 + h, w + .12, .1), (a - w / 2, z0 + h / 2, .1, h), (a + w / 2, z0 + h / 2, .1, h), (a, z0 + h / 2, .06, h)):
            box('Frame', (cx, pos + off * 1.5, cz), (sx, .1, sz))
        box('Frame', (a, pos + .16 * inward, z0 - .06), (w + .2, .3, .06))
    else:
        quad('Glass', [(pos + off, a + w / 2, z0), (pos + off, a - w / 2, z0), (pos + off, a - w / 2, z0 + h), (pos + off, a + w / 2, z0 + h)])
        for (cy, cz, sy, sz) in ((a, z0, w + .12, .1), (a, z0 + h, w + .12, .1), (a - w / 2, z0 + h / 2, .1, h), (a + w / 2, z0 + h / 2, .1, h), (a, z0 + h / 2, .06, h)):
            box('Frame', (pos + off * 1.5, cy, cz), (.1, sy, sz))


window('y', Y0, -5.0, 3.6, inward=1)
window('x', X0, -3.0, 3.2, inward=1)
for (cx, cy, sx, sy) in ((1.0, Y0 + .04, 1.1, .06), (X0 + .04, 8.5, .06, 1.1)):
    box('Door', (cx, cy, 1.1), (sx, sy, 2.2))
    box('Frame', (cx, cy, 2.26), (sx + .16 if sx > .5 else .08, sy + .16 if sy > .5 else .08, .1))
# insegna al neon dell'Agenzia sulla parete di fondo
# targa per il logo dell'Agenzia (il logo luminoso lo applica il sito, dal PNG ufficiale)
# schermo LED col logo: fra l'angolo (Y0) e il pilastro a Y -6, sopra il banco dei trofei e sotto la trave (z 4.5)
SY, SW, SH, SZ = -9.0, 4.8, 2.3, 3.15
box('Frame', (X0 + .06, SY, SZ), (.12, SW + .24, SH + .24))          # cornice spessa
box('ScreenBg', (X0 + .125, SY, SZ), (.01, SW, SH))                  # pannello LED (il logo lo applica il sito)
for k in (-1.6, 0, 1.6):                                             # staffe a muro
    box('Fixture', (X0 + .02, SY + k, SZ + SH / 2 + .2), (.04, .08, .3))
box('Neon', (X0 + .135, SY, SZ - SH / 2 - .16), (.012, SW + .2, .025))
box('Neon', (X0 + .135, SY, SZ + SH / 2 + .16), (.012, SW + .2, .025))

# ---------------------------------------------------------------- soffitto: travi, condotte, plafoniere a tubo
for y in (-8.0, -2.0, 4.0, 10.0):
    box('Beam', ((X0 + X1) / 2, y, CH - .25), (X1 - X0, .3, .5))
cyl('Beam', (-4.0, 0, CH - .7), .22, Y1 - Y0 - .4, 14, rx=math.pi / 2, caps=False)
cyl('Beam', (2.5, 0, CH - .55), .08, Y1 - Y0 - .4, 8, rx=math.pi / 2, caps=False)
cyl('Beam', (2.8, 0, CH - .5), .06, Y1 - Y0 - .4, 8, rx=math.pi / 2, caps=False)
LAMPS = []


def tube(x, y, length, col):
    """plafoniera LED montata a filo del soffitto, parallela alle travi (lungo X)"""
    z = CH - .02
    box('Fixture', (x, y, z - .05), (length, .24, .1))                 # corpo in alluminio
    box('Tube' + col, (x, y, z - .105), (length - .1, .14, .012))      # diffusore acceso
    for s_ in (1, -1):                                                 # staffe di fissaggio
        box('Beam', (x + s_ * (length / 2 - .2), y, z - .01), (.08, .3, .02))
    LAMPS.append((col, (x, y, z - .35)))


# due file ordinate fra le travi: blu a sinistra della camera (Y < 0), viola a destra (Y > 0)
for x in (-7.5, -2.5, 2.5):
    tube(x, -5.0, 3.2, 'Blue')
    tube(x, 1.0, 3.2, 'Purple')
tube(-7.5, 7.0, 3.2, 'Blue')

# ---------------------------------------------------------------- ponte sollevatore a due colonne (a portale)
LX = -1.1
for s_ in (1, -1):
    y = s_ * 2.95
    box('Steel', (LX, y, .015), (1.0, .9, .03))                                  # piastra a terra
    for bx_ in (-.36, .36):
        for by_ in (-.32, .32):
            cyl('Steel', (LX + bx_, y + by_, .04), .03, .03, 6)                  # tasselli
    box('LiftBlue', (LX - .21, y, 2.0), (.06, .52, 3.96))                         # colonna a C: fianchi e schiena
    box('LiftBlue', (LX + .21, y, 2.0), (.06, .52, 3.96))
    box('LiftBlue', (LX, y + s_ * .23, 2.0), (.48, .06, 3.96))
    box('Steel', (LX, y + s_ * .17, 2.0), (.1, .02, 3.8))                        # cremagliera di sicurezza
    box('LiftBlue', (LX, y, 4.02), (.6, .62, .08))                               # cappello
    for k in range(6):                                                           # fascia giallo/nera alla base
        box('Yellow' if k % 2 == 0 else 'Rubber', (LX, y, .1 + k * .12), (.5, .55, .12))
    box('LiftBlue', (LX, y - s_ * .32, .62), (.38, .22, .95))                    # carrello
    for a_ in (1, -1):                                                           # bracci telescopici ripiegati
        box('LiftBlue', (LX + a_ * .55, y - s_ * .5, .2), (1.0, .15, .11))
        box('Steel', (LX + a_ * 1.18, y - s_ * .5, .2), (.5, .1, .07))
        cyl('Rubber', (LX + a_ * 1.42, y - s_ * .5, .28), .095, .08, 16)
        cyl('Steel', (LX + a_ * 1.42, y - s_ * .5, .235), .05, .04, 10)
    box('Sticker', (LX + .245, y, 2.6), (.01, .3, .22))
    box('Sticker', (LX + .245, y, 2.25), (.01, .16, .16))
box('LiftBlue', (LX, 0, 4.12), (.32, 6.5, .24))                                  # trave superiore
box('Steel', (LX + .17, 0, 4.12), (.02, 6.2, .06))
box('Fixture', (LX, 0, 3.98), (.12, 5.6, .04))                                   # passacavi
# centralina idraulica sul fianco della colonna (motore + serbatoio) e tubo che sale alla trave
box('Engine', (LX - .42, 3.05, 1.45), (.3, .34, .55))
cyl('Steel', (LX - .42, 3.05, 1.88), .11, .32, 14)
box('Red', (LX - .42, 3.25, 1.2), (.02, .1, .1))                                 # pulsante
cyl('Rubber', (LX - .3, 3.2, 2.85), .022, 2.3, 6)

# ---------------------------------------------------------------- carrello attrezzi a cassetti
def cart(c, rz):
    x, y = c
    def P(dx, dy, z): return (x + dx * math.cos(rz) - dy * math.sin(rz), y + dx * math.sin(rz) + dy * math.cos(rz), z)
    box('LiftBlue', P(0, 0, .62), (1.05, .62, 1.0), rz=rz)
    box('Steel', P(0, 0, 1.15), (1.1, .66, .05), rz=rz)
    for i in range(5):
        z = .3 + i * .18
        box('DrawerBlue', P(0, .315, z), (.96, .02, .15), rz=rz)
        box('Steel', P(0, .33, z + .03), (.6, .02, .02), rz=rz)
    for dx in (-.45, .45):
        for dy in (-.25, .25):
            cyl('Rubber', P(dx, dy, .06), .06, .08, 10, ry=math.pi / 2, rz=rz)
    for i in range(6):                                                # chiavi sul ripiano
        box('Steel', P(-.4 + i * .15, 0, 1.19), (.03, .4, .015), rz=rz + .1)


cart((2.6, -3.9), .35)
# cassetta attrezzi aperta a terra con utensili
box('LiftBlue', (4.3, -1.9, .12), (.9, .45, .24), rz=.2)
for i in range(5):
    box('Steel', (4.0 + i * .14, -1.9, .26), (.04, .38, .03), rz=.2 + i * .05)
cyl('Rubber', (4.35, -1.55, .27), .05, .28, 8, ry=math.pi / 2)
# diagnosi: tablet rugged a terra con schermo acceso
box('Rubber', (3.4, -1.0, .03), (.36, .26, .05), rz=-.3)
box('Screen', (3.4, -1.0, .06), (.28, .18, .01), rz=-.3)

# ---------------------------------------------------------------- cerchio con gomma a terra + pila di gomme
def wheel(c, lying=True, rz=0.):
    x, y, z = c
    if lying:
        torus('Rubber', (x, y, z), .46, .16, 30, 10)
        cyl('Rim', (x, y, z), .43, .2, 24)
        for i in range(7):
            a = 2 * math.pi * i / 7
            box('Rim', (x + math.cos(a) * .22, y + math.sin(a) * .22, z + .09), (.4, .07, .04), rz=a)
        cyl('Steel', (x, y, z + .1), .09, .05, 12)
    else:
        torus('Rubber', (x, y, z), .46, .16, 30, 10, rx=math.pi / 2, rz=rz)


wheel((5.6, -3.2, .16))
for i in range(3):
    wheel((-9.5, -9.6, .16 + i * .33))
for i in range(2):
    wheel((-8.4, -9.8, .16 + i * .33))

# ---------------------------------------------------------------- gru officina con motore appeso
gx, gy = -4.8, 6.2
box('LiftBlue', (gx, gy, .08), (2.0, .12, .12), rz=.4)
box('LiftBlue', (gx + .2, gy - .7, .08), (2.0, .12, .12), rz=.4 - .7)
box('LiftBlue', (gx - .5, gy - .2, 1.0), (.14, .14, 2.0))
box('LiftBlue', (gx + .25, gy - .2, 1.95), (1.8, .12, .14), rz=.4, ry=-.3)
for i in range(6):
    cyl('Steel', (gx + .85, gy + .1, 1.6 - i * .1), .03, .06, 6)
box('Engine', (gx + .9, gy + .15, .75), (.8, .6, .55), rz=.4)
box('Engine', (gx + .9, gy + .15, 1.1), (.7, .5, .18), rz=.4)
for i in range(4):
    cyl('Steel', (gx + .62 + i * .19, gy + .03 + i * .08, 1.22), .05, .08, 8)
cyl('Engine', (gx + .45, gy - .05, .7), .2, .1, 14, ry=math.pi / 2, rz=.4)

# ---------------------------------------------------------------- scatoloni, secchio, banco con trofei, scaffali
def carton(c, sz, rz=0.):
    x, y, z = c; sx, sy, sh = sz
    def P(dx, dy, zz): return (x + dx * math.cos(rz) - dy * math.sin(rz), y + dx * math.sin(rz) + dy * math.cos(rz), zz)
    box('Cardboard', (x, y, z), (sx, sy, sh), rz=rz)
    box('Tape', P(0, 0, z + sh / 2 + .002), (sx + .004, .07, .004), rz=rz)               # nastro sul coperchio
    for sd in (1, -1):
        box('Tape', P(sd * (sx / 2 + .002), 0, z + sh / 2 - .08), (.004, .07, .16), rz=rz)
    box('Label', P(0, -(sy / 2 + .003), z + sh * .1), (sx * .4, .004, sh * .28), rz=rz)  # etichetta di spedizione
    box('Cardboard', P(0, 0, z + sh / 2 - .012), (sx * .98, sy * .98, .02), rz=rz)      # bordo del coperchio


for (cx, cy, cz, s) in ((-6.8, 8.6, .27, .6), (-6.15, 8.95, .27, .6), (-6.5, 8.75, .76, .5), (-7.45, 7.9, .22, .5), (-5.9, 7.9, .2, .45)):
    carton((cx, cy, cz), (s, s * .8, s * .9), rz=cx * .3)
cyl('Steel', (-5.6, 9.4, .22), .2, .44, 14, r2=.24)
# banco da lavoro con cassettiera e trofei sulla mensola
box('Shelf', (X0 + .55, -7.6, .95), (1.0, 3.2, .08))
box('LiftBlue', (X0 + .55, -8.5, .45), (.9, 1.2, .9))
for i in range(3): box('DrawerBlue', (X0 + 1.06, -8.5, .2 + i * .28), (.02, 1.1, .22))
# trofei sul piano del banco: coppe tornite (profilo di rivoluzione) con manici, su basamento a due gradini
def lathe(mat, c, prof, seg=22, s=1.):
    bm = bm_for(mat); x, y, z = c; rings = []
    for (r, h) in prof:
        rings.append([bm.verts.new((x + r * s * math.cos(2 * math.pi * i / seg), y + r * s * math.sin(2 * math.pi * i / seg), z + h * s)) for i in range(seg)])
    for a, b in zip(rings, rings[1:]):
        for i in range(seg):
            j = (i + 1) % seg
            try: bm.faces.new([a[i], a[j], b[j], b[i]])
            except ValueError: pass


CUP = [(0, 0), (.075, 0), (.075, .02), (.035, .045), (.022, .11), (.04, .14), (.04, .155), (.022, .18), (.02, .235),
       (.05, .265), (.09, .315), (.11, .39), (.118, .47), (.108, .47), (.1, .4), (.08, .335), (.035, .29), (0, .285)]


def trophy(x, y, z, s):
    box('Marble', (x, y, z + .045 * s), (.26 * s, .26 * s, .09 * s))
    box('Marble', (x, y, z + .12 * s), (.19 * s, .19 * s, .06 * s))
    box('Trophy', (x + .096 * s, y, z + .06 * s), (.004, .12 * s, .04 * s))        # targhetta
    lathe('Trophy', (x, y, z + .15 * s), CUP, s=s)
    for sd in (1, -1):                                                           # manici
        torus('Trophy', (x, y + sd * .12 * s, z + .15 * s + .4 * s), .05 * s, .011 * s, 14, 6, rx=math.pi / 2)


for i, sc_ in enumerate((1.05, 1.25, 1.65, 1.2, 1.0)):
    trophy(X0 + .72, -9.0 + i * .5, .99, sc_)
# lampada da banco
cyl('Fixture', (X0 + .5, -6.5, 1.0), .09, .03, 12)
box('Fixture', (X0 + .5, -6.5, 1.25), (.03, .03, .5), ry=.3)
cyl('Fixture', (X0 + .62, -6.5, 1.48), .07, .1, 12, r2=.11, ry=1.2)
# scaffalature metalliche con ricambi
def rack(x, y, rz, length=3.0, h=3.2):
    for s in (-1, 1):
        for t in (-1, 1):
            dx, dy = s * length / 2, t * .3
            box('Shelf', (x + dx * math.cos(rz) - dy * math.sin(rz), y + dx * math.sin(rz) + dy * math.cos(rz), h / 2), (.06, .06, h), rz=rz)
    for z in (.3, 1.1, 1.9, 2.7):
        box('Shelf', (x, y, z), (length, .65, .04), rz=rz)
        for i in range(4):
            u = -length / 2 + .45 + i * .72
            if (i + int(z)) % 2: carton((x + u * math.cos(rz), y + u * math.sin(rz), z + .2), (.5, .45, .36), rz=rz)
            else: box('Engine', (x + u * math.cos(rz), y + u * math.sin(rz), z + .2), (.46, .42, .34), rz=rz)


rack(X0 + .5, 3.5, math.pi / 2)
rack(9.0, Y0 + .5, 0., 4.0)
rack(-11.0, Y0 + .5, 0., 3.0)

# ---------------------------------------------------------------- auto sotto il telo (sullo sfondo)
bm = bm_for('Cloth')
m = M((-9.2, -6.6, .72), rz=.12, s=(4.6, 2.0, 1.3))
geom = bmesh.ops.create_cube(bm, size=1., matrix=m)
vs = geom['verts']
bmesh.ops.subdivide_edges(bm, edges=list({e for v in vs for e in v.link_edges}), cuts=3, use_grid_fill=True)
c0 = m @ Vector((0, 0, 0))
for v in bm.verts:
    d = v.co - c0
    lx = d.x * math.cos(-.12) - d.y * math.sin(-.12)
    if d.z > 0:                                             # tetto piu' stretto e arrotondato, cofano e baule bassi
        v.co.z = c0.z + d.z * (1 - .55 * min(1, abs(lx) / 2.3) ** 2)
    v.co.z = max(.02, v.co.z)

# ---------------------------------------------------------------- dettagli: pavimento, parete sinistra, fusti, coni, estintore
# linee gialle della baia del ponte e strisce di sicurezza giallo/nere davanti alle colonne
for yy in (-3.75, 3.75):
    box('Yellow', (0.2, yy, .003), (9.4, .09, .004))
for xx in (-4.5, 4.9):
    box('Yellow', (xx, 0, .003), (.09, 7.5, .004))
for s in (1, -1):
    for k in range(7):
        box('Yellow' if k % 2 == 0 else 'Rubber', (-1.1 - .45 + k * .15, s * 3.55, .004), (.15, .45, .004), rz=0)
# griglia di scolo
box('Steel', (2.4, 0, .004), (1.6, .3, .006))
for k in range(12):
    box('Rubber', (1.7 + k * .128, 0, .008), (.04, .26, .004))
# banco a parete con pannello forato e attrezzi appesi (fra il pilastro e la porta)
bx = -.65
box('Shelf', (bx, Y0 + .4, .95), (1.9, .7, .06))
for dx in (-.88, .88):
    box('Shelf', (bx + dx, Y0 + .4, .46), (.06, .62, .92))
box('DrawerBlue', (bx + .45, Y0 + .4, .65), (.8, .6, .5))
box('Peg', (bx, Y0 + .04, 1.95), (1.9, .03, 1.3))
for k in range(5):                                       # chiavi appese
    box('Steel', (bx - .75 + k * .12, Y0 + .07, 1.85 + k * .03), (.03, .015, .32 + k * .05))
for k in range(4):                                       # cacciaviti col manico rosso
    box('Steel', (bx - .05 + k * .1, Y0 + .07, 1.95), (.012, .012, .2))
    box('Red', (bx - .05 + k * .1, Y0 + .075, 2.1), (.03, .03, .1))
box('Steel', (bx + .55, Y0 + .08, 2.25), (.16, .05, .06))            # martello
box('Rubber', (bx + .55, Y0 + .08, 2.07), (.03, .03, .3))
cyl('Red', (bx + .6, Y0 + .1, 1.55), .12, .05, 16, rx=math.pi / 2)    # avvolgitubo
box('Steel', (bx - .6, Y0 + .45, 1.06), (.18, .12, .14))             # morsa
box('Steel', (bx - .6, Y0 + .58, 1.06), (.04, .14, .03))
# fusti d'olio
for (dx, dy, mat) in ((3.0, Y0 + .55, 'DrawerBlue'), (3.65, Y0 + .6, 'Red'), (3.3, Y0 + 1.15, 'DrawerBlue')):
    cyl(mat, (dx, dy, .44), .29, .88, 20)
    for zz in (.25, .62):
        torus('Steel', (dx, dy, zz), .29, .012, 20, 4)
    cyl('Steel', (dx + .1, dy, .885), .04, .02, 8)
# coni
for (cx, cy) in ((6.4, -2.6), (6.9, -3.4), (6.1, -4.1)):
    cyl('Orange', (cx, cy, .3), .14, .55, 14, r2=.02)
    box('Orange', (cx, cy, .015), (.36, .36, .03))
    cyl('Steel', (cx, cy, .32), .1, .06, 14, r2=.085, caps=False)
# estintore a parete
cyl('Red', (2.15, Y0 + .14, .95), .08, .5, 14)
cyl('Rubber', (2.15, Y0 + .14, 1.25), .03, .12, 8)
box('Fixture', (2.15, Y0 + .04, .95), (.22, .02, .3))
# bandiera a scacchi sopra la porta
for i in range(8):
    for j in range(3):
        box('Steel' if (i + j) % 2 else 'Rubber', (.3 + i * .2, Y0 + .03, 3.1 + j * .2), (.2, .01, .2))

# ---------------------------------------------------------------- struttura
for y in (-6.0, 0.0, 6.0):                                   # pilastri sul muro di fondo: base in acciaio e fascia di sicurezza
    box('Steel', (X0 + .27, y, .06), (.56, .66, .12))
    for k in range(5): box('Yellow' if k % 2 == 0 else 'Rubber', (X0 + .26, y, .2 + k * .12), (.53, .63, .12))
for x in (-8.0, -2.0, 4.0):
    box('Steel', (x, Y0 + .27, .06), (.66, .56, .12))
    for k in range(5): box('Yellow' if k % 2 == 0 else 'Rubber', (x, Y0 + .26, .2 + k * .12), (.63, .53, .12))
# nervature verticali sulla parte alta delle pareti (lamiera grecata), saltando finestre e schermo
def ribs(axis, pos, a0, a1, skip):
    u = a0 + .3
    while u < a1:
        if not any(s0 <= u <= s1 for (s0, s1) in skip):
            if axis == 'x': box('Wall', (pos + .02, u, (1.42 + CH) / 2), (.04, .08, CH - 1.42))
            else: box('Wall', (u, pos + .02, (1.42 + CH) / 2), (.08, .04, CH - 1.42))
        u += .6
ribs('x', X0, Y0, Y1, [(-11.8, -6.2), (-4.8, -1.2), (7.7, 9.3)])
ribs('y', Y0, X0, X1, [(-7.0, -3.0), (.3, 1.7)])
# zoccolo in acciaio alla base delle pareti
box('Steel', (X0 + .01, (Y0 + Y1) / 2, .06), (.02, Y1 - Y0, .12))
box('Steel', ((X0 + X1) / 2, Y0 + .01, .06), (X1 - X0, .02, .12))
# giunti di dilatazione nel pavimento
for gx_ in range(-12, 13, 4): box('Trim', (gx_, (Y0 + Y1) / 2, .002), (.03, Y1 - Y0, .003))
for gy_ in range(-10, 13, 4): box('Trim', ((X0 + X1) / 2, gy_, .002), (X1 - X0, .03, .003))
# canalina portacavi sotto il soffitto e tubi corrugati lungo le pareti
box('Steel', (1.2, 0, CH - .65), (.32, Y1 - Y0 - .6, .05))
for sd in (-.15, .15): box('Steel', (1.2 + sd, 0, CH - .6), (.02, Y1 - Y0 - .6, .1))
for (px, py) in ((X0 + .08, -2.6), (X0 + .08, 4.2), (-6.0, Y0 + .08), (2.8, Y0 + .08)):
    cyl('Steel', (px, py, (1.3 + CH) / 2), .03, CH - 1.3, 8)
    box('Fixture', (px, py, 1.3), (.14, .14, .14))

# ---------------------------------------------------------------- oggetti per materiale + luci
COLORS = {'Floor': (.12, .14, .2), 'Ceiling': (.03, .04, .06), 'Wall': (.08, .1, .2), 'WallLow': (.2, .24, .33), 'Trim': (.04, .05, .07),
          'Glass': (.2, .4, 1), 'Frame': (.1, .11, .13), 'Door': (.15, .16, .2), 'Neon': (.2, .45, 1), 'Fixture': (.08, .09, .12),
          'Beam': (.06, .07, .09), 'TubeBlue': (.4, .7, 1), 'TubePurple': (.8, .4, 1), 'LiftBlue': (.1, .3, .75), 'Steel': (.8, .8, .82),
          'Rubber': (.03, .03, .03), 'Sticker': (.95, .75, .1), 'DrawerBlue': (.15, .38, .85), 'Screen': (.2, .8, 1), 'Rim': (.25, .26, .3),
          'Engine': (.15, .16, .18), 'Cardboard': (.5, .38, .25), 'Shelf': (.1, .11, .14), 'Trophy': (.85, .65, .2), 'Cloth': (.3, .32, .38),
          'Marble': (.06, .06, .07), 'Yellow': (.9, .7, .1), 'Red': (.7, .05, .05), 'Orange': (1, .35, .05), 'Peg': (.22, .24, .28),
          'ScreenBg': (.02, .03, .06), 'Tape': (.7, .58, .4), 'Label': (.9, .9, .86)}
tris = 0
for name, b in BM.items():
    me = bpy.data.meshes.new(name)
    b.to_mesh(me); b.free()
    tris += sum(len(p.vertices) - 2 for p in me.polygons)
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*COLORS.get(name, (.5, .5, .5)), 1)
    me.materials.append(mat)
    for p in me.polygons: p.use_smooth = name in ('Rubber', 'Rim', 'Cloth', 'Trophy', 'Red', 'Orange')
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
for i, (col, (x, y, z)) in enumerate(LAMPS):
    e = bpy.data.objects.new('Lamp%s_%02d' % (col, i), None)
    e.location = (x, y, z)
    bpy.context.scene.collection.objects.link(e)

bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_draco_mesh_compression_enable=True,
                          export_draco_mesh_compression_level=7, export_apply=True, export_yup=True)
print('ESPORTATO', OUT, os.path.getsize(OUT) // 1024, 'KB', 'triangoli', tris, 'materiali', len(BM) if False else '')

# ---------------------------------------------------------------- anteprima dal punto di vista del sito (con l'auto)
if PREV:
    bpy.ops.import_scene.gltf(filepath=os.path.normpath(os.path.join(HERE, '..', 'models', 'skyline.glb')))
    sc = bpy.context.scene
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    sc.collection.objects.link(cam); sc.camera = cam
    cam.data.sensor_fit = 'VERTICAL'; cam.data.angle = math.radians(38)
    cam.location = (9.5, 7.6, 2.4)
    d = Vector((6.8, 4.05, 2.4)) - cam.location          # stesso punto di mira della camera del sito
    cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    sc.render.engine = 'BLENDER_WORKBENCH'
    sc.display.shading.light = 'STUDIO'; sc.display.shading.color_type = 'MATERIAL'
    sc.render.resolution_x, sc.render.resolution_y = 1280, 720
    sc.render.filepath = PREV
    bpy.ops.render.render(write_still=True)
    print('ANTEPRIMA', PREV)
