"""L'AGENZIA - grande garage sotterraneo attorno alla Skyline (models/parking.glb)

Ispirato a un parcheggio interrato: tante doppie file di stalli, pilastri bianchi a griglia con zoccolo scuro e
lettera blu, soffitto basso con travi, condotte e tubi, file di plafoniere fluorescenti che si perdono in
profondita', percorsi pedonali blu, pareti chiare. La R34 e' parcheggiata nello stallo centrato in Y = 0.

Ottimizzazione: ogni materiale e' una sola mesh (14 draw call in tutto), geometria semplice, nessuna texture
nel file; la lettera sui pilastri e' una sola mesh copiata (non ricostruita ogni volta).

Coordinate di Blender uguali a quelle dell'auto (Skyline.blend): muso verso -X, coda verso +X, suolo a Z = 0.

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


def box(mat, c, s):
    m = Matrix.Translation(Vector(c)) @ Matrix.Diagonal((s[0], s[1], s[2], 1))
    bmesh.ops.create_cube(bm_for(mat), size=1., matrix=m)


def cyl_y(mat, x, z, y0, y1, r, seg=10):
    m = Matrix.Translation((x, (y0 + y1) / 2, z)) @ Matrix.Rotation(math.pi / 2, 4, 'X')
    bmesh.ops.create_cone(bm_for(mat), cap_ends=False, segments=seg, radius1=r, radius2=r, depth=abs(y1 - y0), matrix=m)


def cyl_x(mat, y, z, x0, x1, r, seg=10):
    m = Matrix.Translation(((x0 + x1) / 2, y, z)) @ Matrix.Rotation(math.pi / 2, 4, 'Y')
    bmesh.ops.create_cone(bm_for(mat), cap_ends=False, segments=seg, radius1=r, radius2=r, depth=abs(x1 - x0), matrix=m)


def quad(mat, pts, z):
    bm = bm_for(mat)
    bm.faces.new([bm.verts.new((x, y, z)) for x, y in pts])


def stripe(mat, x0, y0, x1, y1, w=.13, z=.004):
    dx, dy = x1 - x0, y1 - y0
    L = math.hypot(dx, dy) or 1
    nx, ny = -dy / L * w / 2, dx / L * w / 2
    quad(mat, [(x0 + nx, y0 + ny), (x0 - nx, y0 - ny), (x1 - nx, y1 - ny), (x1 + nx, y1 + ny)], z)


# lettera "A" (font di Blender) costruita una volta sola, poi copiata sui pilastri
cu = bpy.data.curves.new('t', 'FONT'); cu.body = 'A'; cu.size = .42; cu.extrude = .006
cu.align_x = 'CENTER'; cu.align_y = 'CENTER'
_ob = bpy.data.objects.new('t', cu); bpy.context.scene.collection.objects.link(_ob)
LETTER = bpy.data.meshes.new_from_object(_ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
bpy.data.objects.remove(_ob, do_unlink=True)


def letter(c, face):
    me = LETTER.copy()
    me.transform(Matrix.Translation(Vector(c)) @ Matrix.Rotation(face * math.pi / 2, 4, 'Z') @ Matrix.Rotation(math.pi / 2, 4, 'X'))
    bm_for('Sign').from_mesh(me)
    bpy.data.meshes.remove(me)


# ---------------------------------------------------------------- misure (metri)
CH = 3.8                                      # l'auto del sito e' ~1,4 volte una R34 reale: garage in proporzione
SW, SD = 3.0, 6.6
HEAD = -3.3                                   # linea di testata della doppia fila dell'auto
AISLE = 7.2
MOD = 2 * SD + AISLE                          # una doppia fila + una corsia
HEADS = [HEAD + k * MOD for k in range(-2, 4)]
X0, X1 = HEADS[0] - SD - .3, HEADS[-1] + SD + .3
Y0, Y1 = -54.0, 54.0
COLY = [y for y in [4.5 + 9 * k for k in range(-7, 7)] if Y0 + 1 < y < Y1 - 1]

# ---------------------------------------------------------------- pavimento e soffitto (un quad ciascuno), travi
bm = bm_for('Floor')
f = bm.faces.new([bm.verts.new((x, y, 0)) for x, y in [(X0, Y0), (X1, Y0), (X1, Y1), (X0, Y1)]])
uv = bm.loops.layers.uv.new('UVMap')
for l in f.loops: l[uv].uv = ((l.vert.co.x - X0) / 4.0, (l.vert.co.y - Y0) / 4.0)
quad('Ceiling', [(X0, Y1), (X1, Y1), (X1, Y0), (X0, Y0)], CH)
for y in COLY:
    box('Ceiling', ((X0 + X1) / 2, y, CH - .22), (X1 - X0, .45, .44))          # travi sopra le file di pilastri

# ---------------------------------------------------------------- pareti con zoccolo scuro
for (cx, cy, sx, sy) in [(X0 - .15, 0, .3, Y1 - Y0), (X1 + .15, 0, .3, Y1 - Y0), ((X0 + X1) / 2, Y0 - .15, X1 - X0, .3), ((X0 + X1) / 2, Y1 + .15, X1 - X0, .3)]:
    box('Wall', (cx, cy, CH / 2 + .2), (sx, sy, CH - .4))
    box('WallBase', (cx, cy, .2), (sx + .02, sy + .02, .4))

# ---------------------------------------------------------------- stalli, pilastri, percorsi blu
for hx in HEADS:
    stripe('Paint', hx, Y0 + 1.5, hx, Y1 - 1.5)
    for side in (1, -1):
        yl = Y0 + 1.5
        while yl <= Y1 - 1.5 + 1e-6:
            stripe('Paint', hx, yl, hx + side * (SD - .3), yl)
            yl += SW
        # percorso pedonale blu lungo il fronte degli stalli
        bx = hx + side * (SD + .7)
        if X0 + 1 < bx < X1 - 1:
            quad('PaintBlue', [(bx - .45, Y0 + 1), (bx + .45, Y0 + 1), (bx + .45, Y1 - 1), (bx - .45, Y1 - 1)], .003)
    for yc in COLY:
        box('Column', (hx, yc, CH / 2), (.6, .6, CH))
        box('ColumnBase', (hx, yc, .25), (.62, .62, .5))
    # pilastri sul bordo della corsia, accanto al percorso blu (come in foto), con la lettera blu
    for side in (1, -1):
        cx = hx + side * (SD + .2)
        if not (X0 + 1 < cx < X1 - 1): continue
        for yc in COLY:
            box('Column', (cx, yc, CH / 2), (.7, .7, CH))
            box('ColumnBase', (cx, yc, .25), (.72, .72, .5))
            for face in (1, -1):
                letter((cx + face * .355, yc, 2.1), face)
# attraversamenti pedonali blu (zebre) nelle corsie
for hx in HEADS[:-1]:
    ax = hx + SD
    for yc in (-27.0, -9.0, 9.0, 27.0):
        for i in range(7):
            quad('PaintBlue', [(ax + 1.2 + i * .85, yc - 1.3), (ax + 1.65 + i * .85, yc - 1.3), (ax + 1.65 + i * .85, yc + 1.3), (ax + 1.2 + i * .85, yc + 1.3)], .004)
    lx = ax + AISLE / 2 + .6                     # frecce di senso di marcia
    for i, yc in enumerate((-40, -20, -2, 16, 34)):
        d = 1 if i % 2 else -1
        quad('Paint', [(lx - .14, yc - d * 1.4), (lx + .14, yc - d * 1.4), (lx + .14, yc + d * .3), (lx - .14, yc + d * .3)][::d], .005)
        quad('Paint', [(lx - .5, yc + d * .3), (lx + .5, yc + d * .3), (lx, yc + d * 1.25)][::d], .005)

# ---------------------------------------------------------------- condotte e tubi (tubi aperti: niente tappi invisibili)
for hx in HEADS:
    cyl_y('Duct', hx + 2.2, CH - .42, Y0 + .2, Y1 - .2, .24, 14)
    cyl_y('Pipe', hx + 3.0, CH - .28, Y0 + .2, Y1 - .2, .07, 8)
    cyl_y('Pipe', hx - 2.6, CH - .3, Y0 + .2, Y1 - .2, .05, 8)
    for k in range(int((Y1 - Y0) / 3.6)):                       # fascette e pendini
        yy = Y0 + 1.8 + k * 3.6
        box('Pipe', (hx + 2.2, yy, CH - .1), (.04, .04, .2))
for yc in (-27.0, 0.0, 27.0):
    cyl_x('Duct', yc + 1.5, CH - .58, X0 + .2, X1 - .2, .17, 12)

# ---------------------------------------------------------------- plafoniere fluorescenti (file che si perdono in profondita')
LAMPS = []
for hx in HEADS:
    for fx in (hx - SD / 2, hx + SD / 2, hx + SD + AISLE / 2):
        if not (X0 + 1 < fx < X1 - 1): continue
        yy = Y0 + 2.25
        while yy < Y1 - 1.5:
            box('Fixture', (fx, yy, CH - .18), (.16, 1.5, .08))
            box('Tube', (fx, yy, CH - .225), (.1, 1.4, .012))
            LAMPS.append((fx, yy, CH - .25))
            yy += 4.5

# insegne d'uscita verdi
for yy in (-30.0, 12.0, 40.0):
    box('Fixture', (X0 + .02, yy, CH - .45), (.06, 1.1, .32))
    box('Exit', (X0 + .06, yy, CH - .45), (.02, 1.0, .24))

# ---------------------------------------------------------------- oggetti per materiale + punti luce (solo i piu' vicini all'auto)
COLORS = {'Floor': (.25, .26, .28), 'Ceiling': (.4, .41, .43), 'Wall': (.8, .8, .86), 'WallBase': (.15, .15, .17),
          'Paint': (.9, .9, .92), 'PaintBlue': (.12, .3, .8), 'Column': (.88, .88, .9), 'ColumnBase': (.2, .21, .23),
          'Sign': (.1, .3, .85), 'Duct': (.55, .56, .58), 'Pipe': (.35, .36, .38), 'Fixture': (.75, .76, .78),
          'Tube': (1, 1, 1), 'Exit': (.1, .9, .3)}
tris = 0
for name, b in BM.items():
    bmesh.ops.remove_doubles(b, verts=b.verts, dist=1e-5)
    me = bpy.data.meshes.new(name)
    b.to_mesh(me); b.free()
    tris += sum(len(p.vertices) - 2 for p in me.polygons)
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*COLORS.get(name, (.5, .5, .5)), 1)
    me.materials.append(mat)
    for p in me.polygons: p.use_smooth = name in ('Duct', 'Pipe')
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
LAMPS.sort(key=lambda p: p[0] ** 2 + p[1] ** 2)
for i, (x, y, z) in enumerate(LAMPS[:8]):
    e = bpy.data.objects.new('Lamp_%02d' % i, None)
    e.location = (x, y, z)
    bpy.context.scene.collection.objects.link(e)

bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_draco_mesh_compression_enable=True,
                          export_draco_mesh_compression_level=7, export_apply=True, export_yup=True)
print('ESPORTATO', OUT, os.path.getsize(OUT) // 1024, 'KB', 'triangoli', tris, 'plafoniere', len(LAMPS))
