"""L'AGENZIA - piattaforma girevole per la Koenigsegg (models/platform.glb)
Uso:
  blender -b --factory-startup -P blender/build_platform.py [-- --preview=FILE.png]

Disco tondo (raggio 2.9 m, alto 0.24 m) con bordo smussato, gola inferiore rientrata dove corre
l'anello di LED blu (materiale PlatLed, emissivo nel sito), anello in acciaio sul bordo e scanalature
concentriche sul piano. Il piano superiore e' a z = 0.24: l'auto poggia li'.
"""
import bpy, bmesh, math, os, sys

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
PREV = next((a.split('=', 1)[1] for a in ARGS if a.startswith('--preview=')), None)
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, '..', 'models', 'platform.glb'))
SEG = 96

for o in list(bpy.data.objects):
    bpy.data.objects.remove(o, do_unlink=True)
BM = {}
def bm_for(m):
    if m not in BM: BM[m] = bmesh.new()
    return BM[m]


def lathe(mat, prof, seg=SEG, cap_center=None):
    """superficie di rivoluzione attorno a Z da un profilo [(r, z), ...]"""
    bm = bm_for(mat); rings = []
    for (r, z) in prof:
        if r < 1e-6:
            rings.append([bm.verts.new((0, 0, z))])
        else:
            rings.append([bm.verts.new((r * math.cos(2 * math.pi * i / seg), r * math.sin(2 * math.pi * i / seg), z)) for i in range(seg)])
    for a, b in zip(rings, rings[1:]):
        for i in range(seg):
            j = (i + 1) % seg
            if len(a) == 1: bm.faces.new([a[0], b[i], b[j]])
            elif len(b) == 1: bm.faces.new([a[i], b[0], a[j]])
            else: bm.faces.new([a[i], b[i], b[j], a[j]])


def torus(mat, R, r, z, seg=SEG, ring=10):
    bm = bm_for(mat); vs = []
    for i in range(seg):
        a = 2 * math.pi * i / seg
        vs.append([bm.verts.new(((R + r * math.cos(2 * math.pi * j / ring)) * math.cos(a), (R + r * math.cos(2 * math.pi * j / ring)) * math.sin(a), z + r * math.sin(2 * math.pi * j / ring))) for j in range(ring)])
    for i in range(seg):
        for j in range(ring):
            bm.faces.new([vs[i][j], vs[(i + 1) % seg][j], vs[(i + 1) % seg][(j + 1) % ring], vs[i][(j + 1) % ring]])


H = .24
# piano superiore (dal centro verso il bordo, normali in su), con scanalature concentriche ribassate
top = [(0, H)]
for (r0, r1) in ((1.18, 1.22), (2.0, 2.04), (2.5, 2.53)):
    top += [(r0, H), (r0, H - .012), (r1, H - .012), (r1, H)]
top += [(2.66, H)]
lathe('PlatTop', top)
# anello in acciaio rialzato sul bordo del piano
lathe('PlatTrim', [(2.66, H), (2.66, H + .012), (2.74, H + .012), (2.76, H)])
# fianco smussato e gola inferiore (dove stanno i LED)
lathe('PlatBody', [(2.76, H), (2.86, H - .025), (2.9, H - .07), (2.9, .1), (2.86, .075), (2.72, .07), (2.66, .05), (2.66, .0)])
# fondo
lathe('PlatBody', [(2.66, 0), (0, 0)])
# anello LED nella gola, guardando verso il basso/esterno
torus('PlatLed', 2.74, .018, .055, ring=8)
# piccoli LED a punti sul fianco, ogni 7.5 gradi
bm = bm_for('PlatLed')
for i in range(48):
    a = 2 * math.pi * i / 48
    m = (__import__('mathutils').Matrix.Translation((2.905 * math.cos(a), 2.905 * math.sin(a), .155)) @
         __import__('mathutils').Matrix.Rotation(a, 4, 'Z') @ __import__('mathutils').Matrix.Diagonal((.006, .05, .012, 1)))
    bmesh.ops.create_cube(bm, size=1., matrix=m)

COL = {'PlatTop': (.04, .045, .055), 'PlatTrim': (.75, .77, .8), 'PlatBody': (.015, .016, .02), 'PlatLed': (.2, .5, 1)}
tris = 0
for name, b in BM.items():
    me = bpy.data.meshes.new(name); b.to_mesh(me); b.free()
    bmx = bmesh.new(); bmx.from_mesh(me); bmesh.ops.recalc_face_normals(bmx, faces=bmx.faces); bmx.to_mesh(me); bmx.free()
    for p in me.polygons: p.use_smooth = name != 'PlatLed'
    tris += sum(len(p.vertices) - 2 for p in me.polygons)
    mt = bpy.data.materials.new(name); mt.diffuse_color = (*COL[name], 1); me.materials.append(mt)
    try: me.set_sharp_from_angle(angle=math.radians(35))
    except Exception: pass
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_apply=True, export_yup=True,
                          export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7)
print('ESPORTATO', OUT, os.path.getsize(OUT) // 1024, 'KB', 'triangoli', tris)

if PREV:
    bpy.ops.import_scene.gltf(filepath=os.path.normpath(os.path.join(HERE, '..', 'models', 'agera.glb')))
    for o in bpy.context.selected_objects:
        o.location.z += H
    sc = bpy.context.scene
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
    cam.location = (7.5, -6.5, 3.6)
    from mathutils import Vector
    cam.rotation_euler = (Vector((0, 0, .5)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    sc.render.engine = 'BLENDER_WORKBENCH'
    sc.display.shading.light = 'STUDIO'; sc.display.shading.color_type = 'MATERIAL'
    sc.render.resolution_x, sc.render.resolution_y = 1100, 700
    sc.render.filepath = PREV
    bpy.ops.render.render(write_still=True)
