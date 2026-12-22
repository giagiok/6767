"""L'AGENZIA - Koenigsegg Agera per la sezione reclutamenti (models/agera.glb)
Uso:
  blender -b "Koenigsegg Agera.blend" -P blender/export_agera.py

- tiene solo carrozzeria, ruote e freni (via rig, sfondo, camera, widget)
- riconosce i pezzi (LED, lenti, fari, sedili, abitacolo...) e da' a ognuno un materiale: il sito (crewcar.js) li rifinisce per nome
- aggiunge i filetti lungo il bordo di splitter e alette
- suddivisione 1 livello; unita' = 1/10 dell'originale, ruote a terra, muso verso +Z nel glb, perno a meta' auto
"""
import bpy, bmesh, os, math
from mathutils import Vector, Matrix

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.environ.get('AGERA_OUT') or os.path.normpath(os.path.join(HERE, '..', 'models', 'agera.glb'))
CX, PIVOT_Y, K = -.08, -12.0, .1

sc = bpy.context.scene
keep = [o for o in sc.objects if o.type == 'MESH' and o.name.startswith('Koen')]
MW = {o.name: o.matrix_world.copy() for o in keep}      # prima di togliere il rig: sono figli suoi e perderebbero la posizione
for o in list(sc.objects):
    if o not in keep: bpy.data.objects.remove(o, do_unlink=True)

mats = {}
def mat(n):
    if n not in mats:
        m = bpy.data.materials.new('A_' + n); m.use_nodes = True; mats[n] = m
    return mats[n]

def classify(src, n, lo, hi):
    c = [(a + b) / 2 for a, b in zip(lo, hi)]; big = max(b - a for a, b in zip(lo, hi))
    lamp = c[1] < -24 and c[2] > 4 and abs(c[0] - CX) > 3.8
    if src == 'Car Texture': return 'Roof' if n in (410, 33) or (n == 28 and c[2] > 9) else 'Paint'
    if src == 'Window Glass': return 'LampGlass' if lamp else ('TailGlass' if c[1] > 2 else 'Glass')
    if src == 'Rear Lights': return 'Tail'
    if src == 'Carbon1': return 'Grille'
    if src == 'Carbon2': return 'Seat' if n in (522, 72) else 'Cabin' if n == 294 else 'Trim'
    if src == 'Carbon3':
        if lamp:
            if n == 66: return 'Lens'
            if n == 63: return 'LensRing'
            if n == 12: leds.append(c); return 'Led'
            if big < .3: return 'LedB'
            if n in (34, 40, 16): return 'Lamp'
            if n == 3: return 'LensRing'
            print('LAMP?', n, [round(v, 2) for v in c], round(big, 2))
        return 'Carbon'
    return 'Badge' if c[1] < -28 and abs(c[0] - CX) < .5 else 'Wheel'

leds = []
edges = []      # punti del bordo di splitter e alette
def outline(vs, org, a0, a1, n):
    """bordo esterno visto dall'alto: per ogni angolo il punto piu' lontano dal centro (e piu' basso a parita')"""
    pts = []
    for i in range(n):
        a = a0 + (a1 - a0) * i / (n - 1); d = Vector((math.cos(a), math.sin(a)))
        w = abs(a1 - a0) / (n - 1) * .9; cand = []
        for v in vs:
            p = Vector((v.x - org[0], v.y - org[1])); r = p.length
            if r > .1 and abs((math.atan2(p.y, p.x) - a + math.pi) % (2 * math.pi) - math.pi) <= w: cand.append((r, v))
        if cand:
            far = max(r for r, _ in cand)
            q = min((v for r, v in cand if r > far - .1), key=lambda v: v.z).copy()      # il piu' basso fra i piu' esterni
            pts.append(q + Vector((d.x, d.y, 0)) * .04)                                  # appena fuori dal bordo
    return pts

meshes = []
for o in keep:
    for m in o.modifiers:
        if m.type == 'SUBSURF': m.levels = 1; m.render_levels = 1
        elif m.type == 'ARMATURE': m.show_viewport = False
    names = [m.name for m in o.data.materials]
    bm = bmesh.new(); bm.from_mesh(o.data); bm.faces.ensure_lookup_table()
    seen = set(); assign = {}; order = []
    for f in bm.faces:
        if f.index in seen: continue
        st = [f]; seen.add(f.index); isl = []
        while st:
            g = st.pop(); isl.append(g)
            for e in g.edges:
                for h in e.link_faces:
                    if h.index not in seen and h.material_index == f.material_index: seen.add(h.index); st.append(h)
        vs = [MW[o.name] @ v.co for v in {v for g in isl for v in g.verts}]
        lo = [min(v[i] for v in vs) for i in range(3)]; hi = [max(v[i] for v in vs) for i in range(3)]
        n = classify(names[f.material_index], len(isl), lo, hi)
        if n not in order: order.append(n)
        for g in isl: assign[g.index] = order.index(n)
    bm.free()
    o.data.materials.clear()
    for n in order: o.data.materials.append(mat(n))
    for p in o.data.polygons: p.material_index = assign[p.index]
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()), preserve_all_data_layers=False)
    me.transform(MW[o.name]); meshes.append(me)
    if o.name == 'Koenisegg-body':     # pezzi sciolti in carbonio sul muso, gia' suddivisi
        b2 = bmesh.new(); b2.from_mesh(me); b2.faces.ensure_lookup_table(); s2 = set(); ci = order.index('Carbon')
        for f in b2.faces:
            if f.index in s2 or f.material_index != ci: continue
            st = [f]; s2.add(f.index); isl = []
            while st:
                g = st.pop(); isl.append(g)
                for e in g.edges:
                    for h in e.link_faces:
                        if h.index not in s2 and h.material_index == ci: s2.add(h.index); st.append(h)
            vs = [v.co.copy() for v in {v for g in isl for v in g.verts}]
            ymin = min(v.y for v in vs); ymax = max(v.y for v in vs); zmax = max(v.z for v in vs); wd = max(v.x for v in vs) - min(v.x for v in vs)
            if ymin < -28 and zmax < 4.6 and ymax < -20 and wd > 1:
                cx = sum(v.x for v in vs) / len(vs)
                if wd > 10: edges.append(outline(vs, (CX, -22.5), math.pi * 1.10, math.pi * 1.90, 90))
                else:
                    sg = -1 if cx < CX else 1
                    a = (math.pi * 1.10, math.pi * 1.50) if sg < 0 else (math.pi * 1.90, math.pi * 1.50)
                    edges.append(outline(vs, (CX + sg * 2.4, -23.2), a[0], a[1], 34))
        b2.free()
for o in keep: bpy.data.objects.remove(o, do_unlink=True)
print('BORDI', [len(e) for e in edges])

objs = []
for me in meshes:
    ob = bpy.data.objects.new('p', me); sc.collection.objects.link(ob); objs.append(ob)
leds = [p for p in leds if p[1] < -25]
strips = [(e, .05, 'Edge') for e in edges]
for sg in (-1, 1):      # linea di luce che unisce i LED di ogni faro
    pts = sorted([Vector(p) for p in leds if (p[0] - CX) * sg > 0], key=lambda p: p.x * sg)
    strips.append((pts, .03, 'Drl'))
for pts, rad, nm in strips:
    cu = bpy.data.curves.new('e', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = rad; cu.bevel_resolution = 1; cu.resolution_u = 1
    sp = cu.splines.new('POLY'); sp.points.add(len(pts) - 1)
    for i, p in enumerate(pts):
        q = sum((pts[j] for j in range(max(0, i - 1), min(len(pts), i + 2))), Vector()) / (min(len(pts), i + 2) - max(0, i - 1))
        sp.points[i].co = (*q, 1)
    ob = bpy.data.objects.new('e', cu); sc.collection.objects.link(ob)
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(ob)
    me.materials.clear(); me.materials.append(mat(nm))
    ob = bpy.data.objects.new('p', me); sc.collection.objects.link(ob); objs.append(ob)
bpy.ops.object.select_all(action='DESELECT')
for ob in objs: ob.select_set(True)
bpy.context.view_layer.objects.active = objs[0]
bpy.ops.object.join()
car = bpy.context.view_layer.objects.active; car.name = 'Agera'
car['leds'] = [round(v, 4) for p in leds for v in ((p[0] - CX) * K, p[2] * K, -(p[1] - PIVOT_Y) * K)]      # coordinate glb: aloni in crewcar.js
me = car.data
me.transform(Matrix.Diagonal((K, K, K, 1)) @ Matrix.Translation((-CX, -PIVOT_Y, 0)))
for p in me.polygons: p.use_smooth = True
while me.uv_layers: me.uv_layers.remove(me.uv_layers[0])
cnt = {}
for p in me.polygons: cnt[me.materials[p.material_index].name] = cnt.get(me.materials[p.material_index].name, 0) + len(p.vertices) - 2
print('TRIS', sum(cnt.values()), cnt)

bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_apply=True, export_extras=True, export_yup=True,
                          export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7,
                          export_draco_position_quantization=14, export_draco_normal_quantization=10)
print('ESPORTATO', OUT, os.path.getsize(OUT) // 1024, 'KB')

if os.environ.get('AGERA_PREV'):
    cols = {'Paint': (.9, .9, .9, 1), 'Carbon': (.1, .1, .12, 1), 'Edge': (0, .4, 1, 1), 'Seat': (0, .5, 1, 1), 'Cabin': (.05, .15, .25, 1), 'Led': (1, 1, .3, 1), 'LedB': (1, .5, 0, 1),
            'Lens': (.4, 1, 1, 1), 'LensRing': (1, 0, 1, 1), 'Lamp': (.25, .05, .05, 1), 'Grille': (0, .5, .1, 1), 'Badge': (1, .8, .1, 1), 'Drl': (1, 1, 1, 1), 'Roof': (.15, .15, .15, 1), 'Trim': (.3, .3, .3, 1)}
    for n, m in mats.items(): m.diffuse_color = cols.get(n, (.5, .5, .5, 1))
    gi = [i for i, m in enumerate(me.materials) if m.name in ('A_Glass', 'A_LampGlass')]
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index in gi], context='FACES'); bm.to_mesh(me)
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam
    f = 5176.8                                          # camera ricavata dalla foto (1012x2000, centro x = 1012)
    cam.location = (0, -6.4085, 1.33695); cam.rotation_euler = (math.pi / 2 - .159451, 0, 0)
    cam.data.sensor_fit = 'VERTICAL'; cam.data.sensor_height = 24; cam.data.lens = f / 2000 * 24; cam.data.shift_x = -506 / 2000
    sc.render.resolution_x = 1012; sc.render.resolution_y = 2000; sc.render.engine = 'BLENDER_WORKBENCH'
    sc.display.shading.light = 'STUDIO'; sc.display.shading.color_type = 'MATERIAL'; sc.display.shading.show_cavity = True
    sc.render.filepath = os.environ['AGERA_PREV']; bpy.ops.render.render(write_still=True)
