"""L'AGENZIA - garage sotterraneo attorno alla Skyline (models/parking.glb)

Ispirato a un parcheggio multipiano interrato: soffitto basso con travi, condotte e tubi, plafoniere
fluorescenti, pilastri bianchi con zoccolo scuro e lettera blu, pareti chiare, pavimento di cemento
satinato, strisce bianche e percorso pedonale blu. La R34 e' parcheggiata nello stallo centrato in Y = 0.

Coordinate di Blender uguali a quelle dell'auto (Skyline.blend): muso verso -X, coda verso +X, suolo a Z = 0.
Ogni materiale e' una sola mesh; il sito ricostruisce i materiali per nome.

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
    m = Matrix.Translation(Vector(c)) @ Matrix.Rotation(rz, 4, 'Z') @ Matrix.Diagonal((s[0], s[1], s[2], 1))
    bmesh.ops.create_cube(bm_for(mat), size=1., matrix=m)


def cyl_y(mat, x, z, y0, y1, r, seg=14):
    """tubo orizzontale lungo Y"""
    m = Matrix.Translation(((x, (y0 + y1) / 2, z))) @ Matrix.Rotation(math.pi / 2, 4, 'X')
    bmesh.ops.create_cone(bm_for(mat), cap_ends=True, segments=seg, radius1=r, radius2=r, depth=abs(y1 - y0), matrix=m)


def cyl_x(mat, y, z, x0, x1, r, seg=14):
    m = Matrix.Translation((((x0 + x1) / 2), y, z)) @ Matrix.Rotation(math.pi / 2, 4, 'Y')
    bmesh.ops.create_cone(bm_for(mat), cap_ends=True, segments=seg, radius1=r, radius2=r, depth=abs(x1 - x0), matrix=m)


def plane(mat, x0, x1, y0, y1, z, down=False, uvs=False):
    bm = bm_for(mat)
    pts = [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
    if down: pts = pts[::-1]
    f = bm.faces.new([bm.verts.new((x, y, z)) for x, y in pts])
    if uvs:
        uv = bm.loops.layers.uv.get('UVMap') or bm.loops.layers.uv.new('UVMap')
        for l in f.loops:
            l[uv].uv = ((l.vert.co.x - x0) / 4.0, (l.vert.co.y - y0) / 4.0)


def stripe(mat, x0, y0, x1, y1, w=.12, z=.004):
    dx, dy = x1 - x0, y1 - y0
    L = math.hypot(dx, dy) or 1
    nx, ny = -dy / L * w / 2, dx / L * w / 2
    bm = bm_for(mat)
    bm.faces.new([bm.verts.new((x, y, z)) for x, y in [(x0 + nx, y0 + ny), (x0 - nx, y0 - ny), (x1 - nx, y1 - ny), (x1 + nx, y1 + ny)]])


def letter(mat, ch, c, size, face):
    """lettera in rilievo (font di Blender) applicata a una faccia del pilastro; face = direzione X (+1/-1)"""
    cu = bpy.data.curves.new('t', 'FONT'); cu.body = ch; cu.size = size; cu.extrude = .006
    cu.align_x = 'CENTER'; cu.align_y = 'CENTER'
    ob = bpy.data.objects.new('t', cu); bpy.context.scene.collection.objects.link(ob)
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    bpy.data.objects.remove(ob, do_unlink=True)
    # il testo nasce nel piano XY: lo giro sulla faccia del pilastro (normale +-X)
    rot = Matrix.Rotation(math.pi / 2, 4, 'X') @ Matrix.Identity(4)
    rot = Matrix.Rotation(face * math.pi / 2, 4, 'Z') @ rot
    me.transform(Matrix.Translation(Vector(c)) @ rot)
    bm = bm_for(mat); bm.from_mesh(me)
    bpy.data.meshes.remove(me)


# ---------------------------------------------------------------- misure (metri)
CH = 2.75                      # altezza del soffitto
SW, SD = 3.0, 6.6              # stallo largo e profondo (la Skyline del sito e' lunga 6,5 m)
HEAD = -3.3                    # linea centrale fra le due file (muso dell'auto)
AISLE = 7.2
X0, X1 = HEAD - SD - .3, HEAD + SD + AISLE + SD + .3       # pareti di fondo
Y0, Y1 = -24.0, 24.0
HEAD2 = HEAD + SD + AISLE + SD                                # testata della fila oltre la corsia

# ---------------------------------------------------------------- pavimento, soffitto, travi
plane('Floor', X0, X1, Y0, Y1, 0., uvs=True)
plane('Ceiling', X0, X1, Y0, Y1, CH, down=True)
y = Y0 + 4.5
while y < Y1:
    box('Ceiling', ((X0 + X1) / 2, y, CH - .22), (X1 - X0, .45, .44))      # travi
    y += 9.0

# ---------------------------------------------------------------- pareti con zoccolo scuro
for (cx, cy, sx, sy) in [(X0 - .15, 0, .3, Y1 - Y0), (X1 + .15, 0, .3, Y1 - Y0), ((X0 + X1) / 2, Y0 - .15, X1 - X0, .3), ((X0 + X1) / 2, Y1 + .15, X1 - X0, .3)]:
    box('Wall', (cx, cy, CH / 2 + .2), (sx, sy, CH - .4))
    box('WallBase', (cx, cy, .2), (sx + .02, sy + .02, .4))

# ---------------------------------------------------------------- stalli (strisce bianche) e pilastri
def stalls(head, side):
    """fila di stalli con testata in 'head', che si apre verso head + side * SD"""
    x_in, x_out = head, head + side * SD
    yl = Y0 + 1.5
    while yl <= Y1 - 1.5 + 1e-6:
        stripe('Paint', x_in, yl, x_out - side * .3, yl, .13)
        yl += SW
    stripe('Paint', x_in, Y0 + 1.5, x_in, Y1 - 1.5, .13)


stalls(HEAD, 1); stalls(HEAD, -1); stalls(HEAD2, -1)
COLS = []
for hx in (HEAD, HEAD2):
    for yc in (-22.5, -13.5, -4.5, 4.5, 13.5, 22.5):
        if not (Y0 + .5 < yc < Y1 - .5): continue
        box('Column', (hx, yc, CH / 2), (.6, .6, CH))
        box('ColumnBase', (hx, yc, .25), (.62, .62, .5))
        for face in (1, -1):
            letter('Sign', 'A', (hx + face * .305, yc, 1.75), .42, face)
        COLS.append((hx, yc))

# ---------------------------------------------------------------- percorso pedonale blu e attraversamenti
BAND = HEAD + SD + .25
box('PaintBlue', (BAND + .45, 0, .003), (.9, Y1 - Y0 - 1, .006))
for yc in (-9.0, 9.0):
    for i in range(7):
        xs = HEAD + SD + 1.4 + i * .85
        box('PaintBlue', (xs, yc, .004), (.45, 2.6, .008))
# frecce bianche di senso di marcia nella corsia
lx = HEAD + SD + AISLE / 2 + .6
for i, yc in enumerate((-16, -4, 8, 18)):
    d = 1 if i % 2 else -1
    bm = bm_for('Paint')
    bm.faces.new([bm.verts.new((x, y, .005)) for x, y in [(lx - .14, yc - d * 1.4), (lx + .14, yc - d * 1.4), (lx + .14, yc + d * .3), (lx - .14, yc + d * .3)][::d]])
    bm.faces.new([bm.verts.new((x, y, .005)) for x, y in [(lx - .5, yc + d * .3), (lx + .5, yc + d * .3), (lx, yc + d * 1.25)][::d]])

# ---------------------------------------------------------------- condotte, tubi e staffe sotto il soffitto
for (dx, r, z) in [(HEAD + 2.2, .26, CH - .42), (HEAD + SD + AISLE / 2 - 1.2, .2, CH - .38), (HEAD2 - 2.0, .22, CH - .4)]:
    cyl_y('Duct', dx, z, Y0 + .2, Y1 - .2, r, 18)
    for k in range(int((Y1 - Y0) / 2.4)):                      # fascette
        yy = Y0 + 1.2 + k * 2.4
        cyl_y('Pipe', dx, z, yy - .04, yy + .04, r + .025, 18)
        box('Pipe', (dx, yy, (z + r + CH) / 2), (.04, .04, CH - z - r))
for (px, r) in [(HEAD + 3.1, .07), (HEAD + 3.35, .05), (HEAD + SD + AISLE / 2 + .2, .06), (HEAD2 - 3.0, .07)]:
    cyl_y('Pipe', px, CH - .28, Y0 + .2, Y1 - .2, r, 10)
for yc in (-9.0, 9.0):
    cyl_x('Duct', yc, CH - .55, X0 + .2, X1 - .2, .16, 16)

# ---------------------------------------------------------------- plafoniere fluorescenti
LAMPS = []
def fixture(x, y):
    box('Fixture', (x, y, CH - .18), (.16, 1.5, .08))
    box('Tube', (x, y, CH - .225), (.1, 1.4, .012))
    box('Pipe', (x, y - .6, CH - .07), (.02, .02, .14)); box('Pipe', (x, y + .6, CH - .07), (.02, .02, .14))
    LAMPS.append((x, y, CH - .25))


for fx in (HEAD - SD / 2, HEAD + SD / 2, HEAD + SD + AISLE / 2, HEAD2 - SD / 2):
    yy = Y0 + 2.0
    while yy < Y1 - 1.5:
        fixture(fx, yy)
        yy += 4.5

# insegna d'uscita verde
box('Fixture', (X0 + .02, 12.0, CH - .45), (.06, 1.1, .32))
box('Exit', (X0 + .06, 12.0, CH - .45), (.02, 1.0, .24))

# ---------------------------------------------------------------- oggetti per materiale + punti luce
COLORS = {'Floor': (.25, .26, .28), 'Ceiling': (.4, .41, .43), 'Wall': (.8, .8, .86), 'WallBase': (.15, .15, .17),
          'Paint': (.9, .9, .92), 'PaintBlue': (.12, .3, .8), 'Column': (.88, .88, .9), 'ColumnBase': (.2, .21, .23),
          'Sign': (.1, .3, .85), 'Duct': (.55, .56, .58), 'Pipe': (.35, .36, .38), 'Fixture': (.75, .76, .78),
          'Tube': (1, 1, 1), 'Exit': (.1, .9, .3)}
for name, bm in BM.items():
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me); bm.free()
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*COLORS.get(name, (.5, .5, .5)), 1)
    me.materials.append(mat)
    for p in me.polygons: p.use_smooth = name in ('Duct', 'Pipe')
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
for i, (x, y, z) in enumerate(LAMPS):
    e = bpy.data.objects.new('Lamp_%02d' % i, None)
    e.location = (x, y, z)
    bpy.context.scene.collection.objects.link(e)

bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_draco_mesh_compression_enable=True,
                          export_draco_mesh_compression_level=6, export_apply=True, export_yup=True)
print('ESPORTATO', OUT, os.path.getsize(OUT) // 1024, 'KB')
