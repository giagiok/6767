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
# schermo largo 6.2 x 2.5 m fra il banco (sotto) e la trave (sopra, z 4.5): centro Y -7.8, Z 3.15
box('Frame', (X0 + .03, -7.8, 3.15), (.06, 6.36, 2.66))             # cornice
box('Fixture', (X0 + .065, -7.8, 3.15), (.02, 6.2, 2.5))             # fondo scuro dello schermo
box('Neon', (X0 + .08, -7.8, 1.86), (.012, 6.2, .025))              # filo luminoso sotto
box('Neon', (X0 + .08, -7.8, 4.44), (.012, 6.2, .025))              # e sopra lo schermo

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

# ---------------------------------------------------------------- ponte sollevatore a due colonne
for s in (1, -1):
    y = s * 2.95
    box('LiftBlue', (-1.1, y, 1.95), (.42, .5, 3.9))                 # colonna
    box('LiftBlue', (-1.1, y, .03), (.9, .9, .06))                    # piastra a terra
    box('Steel', (-1.1, y - s * .27, 1.95), (.12, .04, 3.7))          # guida
    box('LiftBlue', (-1.1, y - s * .4, .35), (.3, .3, .5))            # carrello
    for a in (1, -1):                                                 # bracci ripiegati lungo la colonna, fuori dall'ingombro dell'auto (|y| < 1.4)
        box('LiftBlue', (-1.1 + a * .85, y - s * .5, .14), (1.6, .12, .1), rz=-a * s * .1)
        cyl('Rubber', (-1.1 + a * 1.6, y - s * .58, .22), .1, .1, 12)
    box('Sticker', (-1.1 + .215, y, 2.6), (.01, .22, .22))
    box('Sticker', (-1.1 + .215, y, 2.3), (.01, .16, .16))
cyl('Rubber', (-1.1, 0, .03), .04, 4.4, 8, rx=math.pi / 2)            # tubo idraulico a terra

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
for (cx, cy, cz, s) in ((-6.8, 8.6, .3, .6), (-6.2, 8.9, .3, .6), (-6.5, 8.7, .85, .5), (-7.4, 7.9, .25, .5)):
    box('Cardboard', (cx, cy, cz), (s, s * .8, s * .9), rz=cx * .3)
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
            box('Cardboard' if (i + int(z)) % 2 else 'Engine', (x + u * math.cos(rz), y + u * math.sin(rz), z + .2), (.5, .45, .36), rz=rz)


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

# ---------------------------------------------------------------- oggetti per materiale + luci
COLORS = {'Floor': (.12, .14, .2), 'Ceiling': (.03, .04, .06), 'Wall': (.08, .1, .2), 'WallLow': (.2, .24, .33), 'Trim': (.04, .05, .07),
          'Glass': (.2, .4, 1), 'Frame': (.1, .11, .13), 'Door': (.15, .16, .2), 'Neon': (.2, .45, 1), 'Fixture': (.08, .09, .12),
          'Beam': (.06, .07, .09), 'TubeBlue': (.4, .7, 1), 'TubePurple': (.8, .4, 1), 'LiftBlue': (.1, .3, .75), 'Steel': (.8, .8, .82),
          'Rubber': (.03, .03, .03), 'Sticker': (.95, .75, .1), 'DrawerBlue': (.15, .38, .85), 'Screen': (.2, .8, 1), 'Rim': (.25, .26, .3),
          'Engine': (.15, .16, .18), 'Cardboard': (.5, .38, .25), 'Shelf': (.1, .11, .14), 'Trophy': (.85, .65, .2), 'Cloth': (.3, .32, .38),
          'Marble': (.06, .06, .07), 'Yellow': (.9, .7, .1), 'Red': (.7, .05, .05), 'Orange': (1, .35, .05), 'Peg': (.22, .24, .28)}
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
