"""
L'AGENZIA - esporta il posteriore della Skyline per il sito (models/skyline.glb)
Uso:
  & "C:\\Program Files\\Blender Foundation\\Blender 5.3\\blender.exe" -b Skyline.blend --factory-startup -P blender\\export_skyline.py
Opzioni dopo "--":  --preview=CARTELLA  (render di controllo)

- toglie luci e piano d'ombra
- applica i modificatori (suddivisione ridotta per alleggerire)
- tiene l'auto intera (XCUT permette di tagliarla)
- riduce i poligoni (Decimate) e le texture (max 1024 px)
- aggiunge i punti "Exhaust" / "ExhaustDir" da cui escono le fiamme
- esporta GLB compresso Draco
"""
import bpy, bmesh, os, sys, math
from mathutils import Vector, Matrix

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, '..', 'models', 'skyline.glb'))
PREV = next((a.split('=', 1)[1] for a in ARGS if a.startswith('--preview=')), None)
XCUT = -99                         # auto intera (mettere es. -0.35 per tenere solo il posteriore)
BOX = ((-3.5, 3.5), (-1.6, 1.6), (-0.2, 2.1))   # elimina geometria "vagante" fuori dall'auto
BIG = {'Front side kit', 'Chassi', 'hood', 'Glass connecting rubber', 'Tyre connector'}


# sportellino del carburante (fianco posteriore destro, sopra la ruota): e' un'isola di geometria a se'
CAP_BOX = ((2.1, 2.46), (1.0, 1.3), (1.0, 1.32))


def drop_islands(bm, box):
    bm.verts.ensure_lookup_table()
    seen, gone = set(), []
    for v in bm.verts:
        if v.index in seen:
            continue
        isl, stack = [], [v]
        seen.add(v.index)
        while stack:
            x = stack.pop(); isl.append(x)
            for e in x.link_edges:
                y = e.other_vert(x)
                if y.index not in seen:
                    seen.add(y.index); stack.append(y)
        if all(box[0][0] < q.co.x < box[0][1] and box[1][0] < q.co.y < box[1][1] and box[2][0] < q.co.z < box[2][1] for q in isl):
            gone += isl
    if gone:
        bmesh.ops.delete(bm, geom=gone, context='VERTS')
    print('TAPPO rimosso: vertici', len(gone))



def flatten_pocket(bm, box, pad=.05):
    """porta a filo della fiancata i vertici dell'incavo: superficie stimata (quadratica) dai vertici tutto intorno"""
    import numpy as np
    (x0, x1), (y0, y1), (z0, z1) = box
    ring, inner = [], []
    for v in bm.verts:
        x, y, z = v.co
        if y < y0 - .05:
            continue
        inx, inz = x0 + .02 < x < x1 - .02, z0 + .02 < z < z1 - .02
        if inx and inz:
            inner.append(v)
        elif x0 - pad < x < x1 + pad and z0 - pad < z < z1 + pad and y > y0:
            ring.append(v)
    if len(ring) < 12 or not inner:
        print('INCAVO: niente da sistemare', len(ring), len(inner)); return
    X = np.array([[1, v.co.x, v.co.z, v.co.x ** 2, v.co.z ** 2, v.co.x * v.co.z] for v in ring])
    Y = np.array([v.co.y for v in ring])
    coef, *_ = np.linalg.lstsq(X, Y, rcond=None)
    moved = 0
    for v in inner:
        ys = float(np.dot(coef, [1, v.co.x, v.co.z, v.co.x ** 2, v.co.z ** 2, v.co.x * v.co.z]))
        if v.co.y < ys - .001:
            v.co.y = ys; moved += 1
    bm.normal_update()
    print('INCAVO riempito: vertici spostati', moved, 'su', len(inner))



def mirror_paint(bm, me):
    """la carrozzeria verniciata del lato destro (+Y, dove c'e' il serbatoio) diventa lo specchio del lato sinistro"""
    sv = {i for i, m in enumerate(me.materials) if m and m.name.startswith('sv')}
    geom = list(bm.verts) + list(bm.edges) + list(bm.faces)
    bmesh.ops.bisect_plane(bm, geom=geom, plane_co=(0, 0, 0), plane_no=(0, 1, 0), dist=1e-5)
    bm.faces.ensure_lookup_table()
    right = [f for f in bm.faces if f.material_index in sv and f.calc_center_median().y > 1e-5]
    left = [f for f in bm.faces if f.material_index in sv and f.calc_center_median().y < -1e-5]
    bmesh.ops.delete(bm, geom=right, context='FACES')
    dup = bmesh.ops.duplicate(bm, geom=left)
    nf = [g for g in dup['geom'] if isinstance(g, bmesh.types.BMFace)]
    nv = [g for g in dup['geom'] if isinstance(g, bmesh.types.BMVert)]
    for v in nv:
        v.co.y = -v.co.y
    bmesh.ops.reverse_faces(bm, faces=nf)
    seam = [v for v in bm.verts if abs(v.co.y) < 2e-4]
    bmesh.ops.remove_doubles(bm, verts=seam, dist=2e-4)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    print('SPECCHIO fiancata: tolte', len(right), 'facce, copiate', len(nf))

# 1) pulizia
for o in list(bpy.data.objects):
    if o.type in ('LIGHT', 'CAMERA') or o.name == 'Plane':
        bpy.data.objects.remove(o, do_unlink=True)

# 2) suddivisione ridotta, poi applica tutto in mesh "cotte" in coordinate mondo
dg = bpy.context.evaluated_depsgraph_get()
meshes = [o for o in bpy.data.objects if o.type == 'MESH']
for o in meshes:
    for m in o.modifiers:
        if m.type == 'SUBSURF':
            n = len(o.data.polygons)
            m.levels = 0 if n > 30000 else min(m.levels, 1)
            m.render_levels = m.levels
dg = bpy.context.evaluated_depsgraph_get()
dg.update()
total_before = total_after = 0
for o in meshes:
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
    me.transform(o.matrix_world)
    o.modifiers.clear()
    o.parent = None
    o.matrix_world = Matrix()
    o.data = me
    bm = bmesh.new()
    bm.from_mesh(me)
    kill = [f for f in bm.faces if all(v.co.x < XCUT for v in f.verts) or
            any(not (BOX[0][0] < v.co.x < BOX[0][1] and BOX[1][0] < v.co.y < BOX[1][1] and BOX[2][0] < v.co.z < BOX[2][1]) for v in f.verts)]
    bmesh.ops.delete(bm, geom=kill, context='FACES')
    if o.name.split('.')[0] == 'Front side kit':
        mirror_paint(bm, o.data)           # fiancata destra = specchio della sinistra (niente serbatoio)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    bm.to_mesh(me)
    bm.free()
    total_before += len(me.polygons)
    if not me.polygons:
        bpy.data.objects.remove(o, do_unlink=True)
        continue
    n = len(me.polygons)
    budget = 18000 if o.name.split('.')[0] in BIG else 1400
    if n > budget:
        d = o.modifiers.new('dec', 'DECIMATE')
        d.ratio = max(.04, budget / n)
        d.use_collapse_triangulate = True
        dg = bpy.context.evaluated_depsgraph_get()
        me2 = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
        o.modifiers.clear()
        o.data = me2
    try:
        o.data.set_sharp_from_angle(angle=math.radians(40))
    except Exception:
        pass
    total_after += len(o.data.polygons)
print('POLIGONI prima', total_before, 'dopo', total_after)

for e in [o for o in bpy.data.objects if o.type == 'EMPTY']:
    bpy.data.objects.remove(e, do_unlink=True)

# 3) texture leggere; le immagini mancanti nel .blend (0x0 px) vengono scollegate, altrimenti il GLB e' invalido
for m in bpy.data.materials:
    if m.node_tree:
        for n in list(m.node_tree.nodes):
            if n.type == 'TEX_IMAGE' and (not n.image or n.image.size[0] == 0):
                m.node_tree.nodes.remove(n)
for img in bpy.data.images:
    try:
        if img.size[0] > 1024:
            img.scale(1024, int(1024 * img.size[1] / img.size[0]))
    except Exception as ex:
        print('img', img.name, ex)

# 4) punti di uscita delle fiamme (in fondo al terminale di scarico)
ex = bpy.data.objects.get('Exhaust pipe')
if ex:
    vs = [v.co for v in ex.data.vertices]
    xm = max(v.x for v in vs)
    tip = [v for v in vs if v.x > xm - .03]
    c = Vector((xm, sum(v.y for v in tip) / len(tip), sum(v.z for v in tip) / len(tip)))
else:
    c = Vector((3.23, -0.585, 0.49))
for nm, loc in (('Exhaust', c), ('ExhaustDir', c + Vector((1, 0, -.04)))):
    e = bpy.data.objects.new(nm, None)
    e.location = loc
    bpy.context.scene.collection.objects.link(e)
print('SCARICO', tuple(round(x, 3) for x in c))

# 5) esporta
kw = dict(filepath=OUT, export_format='GLB', export_apply=True, export_yup=True)
try:
    bpy.ops.export_scene.gltf(**kw, export_cameras=False, export_lights=False, export_draco_mesh_compression_enable=True,
                              export_draco_mesh_compression_level=7, export_image_format='WEBP')
except TypeError:
    bpy.ops.export_scene.gltf(**kw, export_draco_mesh_compression_enable=True)
print('ESPORTATO', OUT, os.path.getsize(OUT) // 1024, 'KB')

# 6) anteprima
if PREV:
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.samples = 32
    sc.render.resolution_x, sc.render.resolution_y = 900, 640
    cd = bpy.data.cameras.new('cam'); cd.lens = 40
    co = bpy.data.objects.new('cam', cd); sc.collection.objects.link(co)
    co.location = (8.5, -4.2, 2.0)
    co.rotation_euler = (Vector((2.2, 0, .8)) - co.location).to_track_quat('-Z', 'Y').to_euler()
    sc.camera = co
    for nm, loc, en in (('k', (6, -5, 5), 2500), ('r', (2, 5, 4), 1500), ('f', (9, 0, 1), 800)):
        ld = bpy.data.lights.new(nm, 'AREA'); ld.energy = en; ld.size = 4
        lo = bpy.data.objects.new(nm, ld); sc.collection.objects.link(lo); lo.location = loc
        lo.rotation_euler = (Vector((2, 0, .6)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = os.path.join(PREV, 'skyline.png')
    bpy.ops.render.render(write_still=True)
    print('ANTEPRIMA', sc.render.filepath)
