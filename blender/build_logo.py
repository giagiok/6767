"""
L'AGENZIA - logo 3D (models/logo.glb) ricavato da agenzia-nobg.png
Uso:
  & "C:\\Program Files\\Blender Foundation\\Blender 5.3\\blender.exe" -b --factory-startup -P blender\\build_logo.py
Opzioni dopo "--":  --preview=CARTELLA

Separa le tre zone di colore del PNG (campiture bianche, contorni grigi, slancio blu),
ne ricava i contorni (marching squares + semplificazione) e li estrude a profondita' diverse.
Nel sito il logo viene mostrato solo come ologramma.
"""
import bpy, os, sys, math
import numpy as np
from mathutils import Vector, Matrix

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.normpath(os.path.join(HERE, '..', 'agenzia-nobg.png'))
OUT = os.path.normpath(os.path.join(HERE, '..', 'models', 'logo.glb'))
PREV = next((a.split('=', 1)[1] for a in ARGS if a.startswith('--preview=')), None)
N = 900          # risoluzione di lavoro

for o in list(bpy.data.objects):
    bpy.data.objects.remove(o, do_unlink=True)

# ---------- maschere di colore ----------
img = bpy.data.images.load(SRC)
W, H = img.size
px = np.array(img.pixels[:], dtype=np.float32).reshape(H, W, 4)[::-1]       # riga 0 = alto
step = max(1, W // N)
px = px[::step, ::step]
h, w = px.shape[:2]
r, g, b, a = px[..., 0], px[..., 1], px[..., 2], px[..., 3]
on = a > .5
blue = on & (b > .55) & (r < .45)
white = on & (r > .8) & (g > .8) & (b > .8)
grey = on & ~blue & ~white


# pulizia: i pixel sfumati ai confini fra i colori creavano schegge sottili (strisce di 1-2 px) che nell'ologramma
# si sovrapponevano agli altri strati. Apertura morfologica (erodi + dilata) e via i pezzetti piccoli.
def shift_all(m, r):
    p = np.pad(m, r)
    return [p[r + dy:r + dy + m.shape[0], r + dx:r + dx + m.shape[1]] for dy in range(-r, r + 1) for dx in range(-r, r + 1)]


def opening(m, r=1):
    er = np.logical_and.reduce(shift_all(m, r))
    return np.logical_or.reduce(shift_all(er, r)) & m


def drop_small(m, minpx):
    lab = np.zeros(m.shape, np.int32); out = np.zeros_like(m); cur = 0
    ys, xs = np.nonzero(m)
    for y0, x0 in zip(ys.tolist(), xs.tolist()):
        if lab[y0, x0]:
            continue
        cur += 1; st = [(y0, x0)]; lab[y0, x0] = cur; pix = []
        while st:
            y, x = st.pop(); pix.append((y, x))
            for yy, xx in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
                if 0 <= yy < m.shape[0] and 0 <= xx < m.shape[1] and m[yy, xx] and not lab[yy, xx]:
                    lab[yy, xx] = cur; st.append((yy, xx))
        if len(pix) >= minpx:
            for y, x in pix:
                out[y, x] = True
    return out


white = drop_small(opening(white, 1), 80)
blue = drop_small(opening(blue, 1), 80)
grey = drop_small(opening(grey & ~opening(white | blue, 0), 1), 80)
print('PIXEL', h, w, 'bianco', int(white.sum()), 'grigio', int(grey.sum()), 'blu', int(blue.sum()))


def contours(mask):
    """marching squares binario: restituisce anelli chiusi di punti (x, y) in pixel"""
    m = np.pad(mask.astype(np.uint8), 1)
    c = m[:-1, :-1] * 1 + m[:-1, 1:] * 2 + m[1:, 1:] * 4 + m[1:, :-1] * 8
    ys, xs = np.nonzero((c > 0) & (c < 15))
    # punti medi dei lati della cella: T, R, B, L
    E = {1: [('L', 'T')], 2: [('T', 'R')], 3: [('L', 'R')], 4: [('R', 'B')], 5: [('L', 'T'), ('R', 'B')], 6: [('T', 'B')], 7: [('L', 'B')],
         8: [('B', 'L')], 9: [('B', 'T')], 10: [('T', 'R'), ('B', 'L')], 11: [('B', 'R')], 12: [('R', 'L')], 13: [('R', 'T')], 14: [('T', 'L')]}
    nxt = {}
    for y, x in zip(ys.tolist(), xs.tolist()):
        mid = {'T': (x + .5, y), 'R': (x + 1, y + .5), 'B': (x + .5, y + 1), 'L': (x, y + .5)}
        for e0, e1 in E[int(c[y, x])]:
            nxt[mid[e0]] = mid[e1]
    loops, seen = [], set()
    for s in list(nxt.keys()):
        if s in seen:
            continue
        loop, p = [], s
        while p not in seen and p in nxt:
            seen.add(p); loop.append(p); p = nxt[p]
        if len(loop) > 8:
            loops.append(loop)
    return loops


def rdp(pts, eps):
    if len(pts) < 3:
        return pts
    a, b = np.array(pts[0]), np.array(pts[-1])
    ab = b - a
    n = np.linalg.norm(ab) or 1e-9
    d = np.abs(np.cross(ab, np.array(pts) - a)) / n
    i = int(np.argmax(d))
    if d[i] > eps:
        return rdp(pts[:i + 1], eps)[:-1] + rdp(pts[i:], eps)
    return [pts[0], pts[-1]]


SIZE = 4.0 / w           # il logo occupa ~4 unita' di larghezza


def make_layer(name, mask, depth, z, col):
    loops = contours(mask)
    cu = bpy.data.curves.new(name, 'CURVE')
    cu.dimensions = '2D'; cu.fill_mode = 'BOTH'
    cu.extrude = depth
    cu.bevel_depth = 0      # niente smusso: allargava i bordi e gli strati vicini si compenetravano
    total = 0
    for lp in loops:
        # anello chiuso: lo divido nel punto piu' lontano dal primo e semplifico le due meta'
        arr = np.array(lp)
        k = int(np.argmax(((arr - arr[0]) ** 2).sum(1)))
        s = rdp(lp[:k + 1], .55)[:-1] + rdp(lp[k:] + [lp[0]], .55)[:-1]
        if len(s) < 3:
            continue
        sp = cu.splines.new('POLY')
        sp.points.add(len(s) - 1)
        for i, (x, y) in enumerate(s):
            sp.points[i].co = ((x - w / 2) * SIZE, (h / 2 - y) * SIZE, 0, 1)
        sp.use_cyclic_u = True
        total += len(s)
    ob = bpy.data.objects.new(name + '_c', cu)
    bpy.context.scene.collection.objects.link(ob)
    ob.matrix_world = Matrix.Rotation(math.radians(90), 4, 'X') @ Matrix.Translation((0, 0, z))
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    me.transform(ob.matrix_world)
    bpy.data.objects.remove(ob, do_unlink=True)
    m = bpy.data.materials.new(name); m.diffuse_color = (*col, 1)
    me.materials.append(m)
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    try:
        me.set_sharp_from_angle(angle=math.radians(30))
    except Exception:
        pass
    print('STRATO', name, 'anelli', len(loops), 'punti', total, 'poligoni', len(me.polygons))
    return o


make_layer('LogoBianco', white, .05, 0, (1, 1, 1))
make_layer('LogoGrigio', grey, .07, .03, (.55, .58, .62))
make_layer('LogoBlu', blue, .09, .09, (.17, .3, 1))

bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_apply=True, export_yup=True,
                          export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7)
print('ESPORTATO', OUT, os.path.getsize(OUT) // 1024, 'KB')

if PREV:
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 24
    sc.render.resolution_x, sc.render.resolution_y = 900, 600
    for o in sc.objects:
        if o.type == 'MESH':
            mt = o.data.materials[0]; mt.use_nodes = True
            bsdf = mt.node_tree.nodes['Principled BSDF']; bsdf.inputs['Base Color'].default_value = mt.diffuse_color
    cd = bpy.data.cameras.new('c'); cd.lens = 40
    co = bpy.data.objects.new('c', cd); sc.collection.objects.link(co)
    co.location = (2.2, -6.5, 1.0)
    co.rotation_euler = (Vector((0, 0, 0)) - co.location).to_track_quat('-Z', 'Y').to_euler()
    sc.camera = co
    ld = bpy.data.lights.new('k', 'AREA'); ld.energy = 800; ld.size = 5
    lo = bpy.data.objects.new('k', ld); sc.collection.objects.link(lo); lo.location = (2, -5, 4)
    lo.rotation_euler = (Vector((0, 0, 0)) - lo.location).to_track_quat('-Z', 'Y').to_euler()
    w0 = bpy.data.worlds.new('w'); w0.color = (.05, .05, .07); sc.world = w0
    sc.render.filepath = os.path.join(PREV, 'logo.png')
    bpy.ops.render.render(write_still=True)
