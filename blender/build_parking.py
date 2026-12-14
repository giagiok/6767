"""L'AGENZIA - parcheggio americano dietro la Skyline (models/parking.glb)

Coordinate di Blender uguali a quelle dell'auto (Skyline.blend): muso verso -X, coda verso +X, suolo a Z = 0,
l'auto e' parcheggiata nello stallo centrato in Y = 0. Ogni materiale e' una sola mesh (pochi draw call);
il sito ricostruisce i materiali per nome.

Uso:
  blender -b --factory-startup -P blender/build_parking.py
"""
import bpy, bmesh, math, os
from mathutils import Vector, Matrix

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, '..', 'models', 'parking.glb'))

for o in list(bpy.data.objects):
    bpy.data.objects.remove(o, do_unlink=True)

BM = {}


def bm_for(mat):
    if mat not in BM: BM[mat] = bmesh.new()
    return BM[mat]


def box(mat, c, s, rz=0.):
    bm = bm_for(mat)
    m = Matrix.Translation(Vector(c)) @ Matrix.Rotation(rz, 4, 'Z') @ Matrix.Diagonal((s[0], s[1], s[2], 1))
    bmesh.ops.create_cube(bm, size=1., matrix=m)


def cyl(mat, c, r1, r2, h, seg=12):
    bm = bm_for(mat)
    m = Matrix.Translation(Vector(c) + Vector((0, 0, h / 2)))
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r1, radius2=r2, depth=h, matrix=m)


def flat(mat, pts, z=.004):
    """poligono piatto a terra (vernice)"""
    bm = bm_for(mat)
    vs = [bm.verts.new((x, y, z)) for x, y in pts]
    bm.faces.new(vs)


def stripe(mat, x0, y0, x1, y1, w=.12, z=.004):
    dx, dy = x1 - x0, y1 - y0
    L = math.hypot(dx, dy) or 1
    nx, ny = -dy / L * w / 2, dx / L * w / 2
    flat(mat, [(x0 + nx, y0 + ny), (x0 - nx, y0 - ny), (x1 - nx, y1 - ny), (x1 + nx, y1 + ny)], z)


# ---------------------------------------------------------------- misure
SW, SD = 2.7, 5.6                  # larghezza e profondita' dello stallo
AISLE = 7.2                        # corsia di manovra
NS = 8                             # stalli per lato rispetto all'auto
YMAX = SW / 2 + SW * NS            # fine delle file
HEADS = [-3.1, -3.1 + 2 * SD + AISLE + 0., ]  # linee centrali delle doppie file
# doppie file (linea centrale X): file a +X e a -X della linea
DOUBLE = [-3.1, -3.1 + SD + AISLE + SD, -3.1 - SD - AISLE - SD]

# ---------------------------------------------------------------- vernice: stalli, linee centrali, fermaruote
for hx in DOUBLE:
    stripe('Paint', hx, -YMAX, hx, YMAX, .14)                       # linea centrale della doppia fila
    for side in (1, -1):
        x_in, x_out = hx, hx + side * SD
        k = -NS
        while k <= NS + 1:
            y = -YMAX + (k + NS) * SW
            stripe('Paint', x_in, y, x_out, y, .12)                  # separatori degli stalli
            k += 1
        for k in range(-NS, NS + 1):
            yc = k * SW
            if hx == DOUBLE[0] and side == 1 and k == 0:
                xs = hx + .55                                         # fermaruote dello stallo dell'auto
            else:
                xs = hx + side * .55
            box('Concrete', (xs, yc, .06), (.2, 1.8, .12))
            # piccole righe di fine stallo (a "T") verso la corsia
            stripe('Paint', x_out - side * .02, yc - SW / 2 + .06, x_out - side * .02, yc - SW / 2 + .5, .1)

# corsie: frecce di senso di marcia e linee tratteggiate di mezzeria
lanes = [DOUBLE[0] + SD + AISLE / 2, DOUBLE[0] - SD - AISLE / 2, DOUBLE[1] + SD + AISLE / 2]
for lx in lanes:
    for i, yc in enumerate([-15, -5, 5, 15]):
        d = 1 if (i + int(lx)) % 2 else -1
        # freccia: asta + punta
        flat('Paint', [(lx - .14, yc - d * 1.6), (lx + .14, yc - d * 1.6), (lx + .14, yc + d * .4), (lx - .14, yc + d * .4)][::d], .005)
        flat('Paint', [(lx - .55, yc + d * .4), (lx + .55, yc + d * .4), (lx, yc + d * 1.5)][::d], .005)
    y = -YMAX
    while y < YMAX:
        stripe('PaintYellow', lx, y, lx, y + 1.2, .1, .005)
        y += 3.0

# passaggi pedonali a fine fila (zebre)
for xc in (DOUBLE[0] + SD + AISLE / 2, DOUBLE[0] - SD - AISLE / 2):
    for side in (1, -1):
        y0 = side * (YMAX + .9)
        for i in range(-6, 7):
            stripe('Paint', xc + i * .55 - .12, y0 - .9, xc + i * .55 - .12, y0 + .9, .32, .005)

# ---------------------------------------------------------------- aiuole a fine fila, cordoli e paletti
for hx in DOUBLE:
    for side in (1, -1):
        y0 = side * (YMAX + 2.6)
        x0, x1 = hx - SD + .4, hx + SD - .4
        ly = 3.2
        box('Planter', ((x0 + x1) / 2, y0, .08), (x1 - x0, ly, .16))
        box('Concrete', ((x0 + x1) / 2, y0 - ly / 2, .1), (x1 - x0 + .2, .22, .2))
        box('Concrete', ((x0 + x1) / 2, y0 + ly / 2, .1), (x1 - x0 + .2, .22, .2))
        box('Concrete', (x0, y0, .1), (.22, ly, .2))
        box('Concrete', (x1, y0, .1), (.22, ly, .2))
        for bx in (x0 - .5, x1 + .5):
            cyl('Bollard', (bx, y0 - side * (ly / 2 + .3), 0), .11, .11, .95, 10)
            cyl('BollardCap', (bx, y0 - side * (ly / 2 + .3), .95), .115, .07, .08, 10)
        # cespugli bassi stilizzati
        for i in range(5):
            cx = x0 + (i + .5) * (x1 - x0) / 5
            bm = bm_for('Shrub')
            bmesh.ops.create_icosphere(bm, subdivisions=1, radius=.55,
                                       matrix=Matrix.Translation((cx, y0 + ((i % 2) - .5) * .7, .45)) @ Matrix.Diagonal((1.1, 1, .7, 1)))

# ---------------------------------------------------------------- lampioni a doppio braccio (LED)
POLE_H = 9.0
LAMPS = []
for hx in DOUBLE:
    for yc in (-16.2, -5.4, 5.4, 16.2):
        cyl('Concrete', (hx, yc, 0), .38, .32, .75, 16)              # plinto
        cyl('Metal', (hx, yc, .75), .11, .075, POLE_H - .75, 12)     # palo rastremato
        for side in (1, -1):
            ax = hx + side * .75
            box('Metal', (ax, yc, POLE_H - .05), (1.5, .09, .09))   # braccio
            hx2 = hx + side * 1.55
            box('Metal', (hx2, yc, POLE_H - .1), (.78, .4, .14))    # corpo lampada
            box('LampGlow', (hx2, yc, POLE_H - .18), (.66, .3, .02))  # diffusore LED
            LAMPS.append((hx2, yc, POLE_H - .2))

# ---------------------------------------------------------------- asfalto
bm = bm_for('Asphalt')
R = 46.0
bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=R, matrix=Matrix.Translation((3.0, 0, 0)))
uv = bm.loops.layers.uv.new('UVMap')
for f in bm.faces:
    for l in f.loops:
        l[uv].uv = ((l.vert.co.x + R) / (2 * R), (l.vert.co.y + R) / (2 * R))

# ---------------------------------------------------------------- oggetti per materiale + punti luce
COLORS = {'Paint': (.9, .9, .92), 'PaintYellow': (.85, .7, .15), 'Concrete': (.45, .45, .47), 'Planter': (.05, .07, .05),
          'Bollard': (.85, .65, .1), 'BollardCap': (.1, .1, .1), 'Shrub': (.05, .1, .06), 'Metal': (.3, .32, .35),
          'LampGlow': (1, 1, 1), 'Asphalt': (.08, .08, .085)}
for name, bm in BM.items():
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me); bm.free()
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*COLORS.get(name, (.5, .5, .5)), 1)
    me.materials.append(mat)
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    for p in me.polygons: p.use_smooth = name in ('Shrub',)
for i, (x, y, z) in enumerate(LAMPS):
    e = bpy.data.objects.new('Lamp_%02d' % i, None)
    e.location = (x, y, z)
    bpy.context.scene.collection.objects.link(e)

bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_draco_mesh_compression_enable=True,
                          export_draco_mesh_compression_level=6, export_apply=True, export_yup=True)
print('ESPORTATO', OUT, os.path.getsize(OUT) // 1024, 'KB')
