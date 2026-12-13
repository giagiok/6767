"""
L'AGENZIA - generatore dei modelli 3D (Blender 4.x / 5.x)
==========================================================
Crea i tre modelli usati dal sito e li esporta in ../models/ come .glb:
  nos.glb    bombola NOS 3.0 (valvola, manometro, staffe, raccordo AN)
  turbo.glb  turbocompressore completo (Antilag 2.0)
  wheel.glb  volante da corsa con tasto Launch (Launch Control 2.0)

Uso (da un terminale nella cartella del sito):
  & "C:\\Program Files\\Blender Foundation\\Blender 5.3\\blender.exe" -b --factory-startup -P blender\\build_models.py
Opzioni dopo "--":
  --preview=CARTELLA   salva anche un'anteprima renderizzata di ogni modello

Convenzioni:
  turbo: asse della girante = Z, aspirazione verso +Z, alto = +Y
         (nel sito il gruppo viene ruotato di 90 gradi su X)
  nos, wheel: alto = Z, fronte = -Y (nessuna rotazione nel sito)
"""
import bpy, math, sys, os
from mathutils import Vector, Matrix

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, '..', 'models'))
PREV = None
for a in ARGS:
    if a.startswith('--preview='):
        PREV = a.split('=', 1)[1]
    elif a.startswith('--out='):
        OUT = a.split('=', 1)[1]
os.makedirs(OUT, exist_ok=True)
TAU = math.tau
RX = lambda d: Matrix.Rotation(math.radians(d), 4, 'X')
RY = lambda d: Matrix.Rotation(math.radians(d), 4, 'Y')
RZ = lambda d: Matrix.Rotation(math.radians(d), 4, 'Z')
TR = lambda x, y, z: Matrix.Translation((x, y, z))


# ------------------------------------------------------------------ utilitÃ 
def lin(h):
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c)


def wipe():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)


def mat(name, col, metal=0., rough=.5, coat=0., coat_r=.04, emit=None, es=0., img=None, alpha=1.):
    m = bpy.data.materials.new(name)
    try:
        m.use_nodes = True
    except Exception:
        pass
    nt = m.node_tree
    b = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if b is None:
        b = nt.nodes.new('ShaderNodeBsdfPrincipled')
        out = next((n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'), None) or nt.nodes.new('ShaderNodeOutputMaterial')
        nt.links.new(b.outputs[0], out.inputs[0])

    def s(k, v):
        if k in b.inputs:
            b.inputs[k].default_value = v
    s('Base Color', (*lin(col), 1))
    s('Metallic', metal)
    s('Roughness', rough)
    s('Coat Weight', coat)
    s('Coat Roughness', coat_r)
    if emit:
        s('Emission Color', (*lin(emit), 1))
        s('Emission Strength', es)
    if img is not None:
        t = nt.nodes.new('ShaderNodeTexImage')
        t.image = img
        nt.links.new(t.outputs['Color'], b.inputs['Base Color'])
    m.diffuse_color = (*lin(col), 1)
    return m


def image(name, w, h, fn):
    """immagine generata pixel per pixel: fn(x, y) -> (r, g, b) in sRGB 0..1"""
    img = bpy.data.images.new(name, w, h, alpha=False)
    px = [0.0] * (w * h * 4)
    for y in range(h):
        for x in range(w):
            r, g, b = fn(x, y)
            i = (y * w + x) * 4
            px[i], px[i + 1], px[i + 2], px[i + 3] = r, g, b, 1.0
    img.pixels = px
    try:
        img.pack()
    except Exception:
        pass
    return img


def shade(me, smooth=True, sharp=35):
    me.polygons.foreach_set('use_smooth', [smooth] * len(me.polygons))
    if smooth and sharp:
        try:
            me.set_sharp_from_angle(angle=math.radians(sharp))
        except Exception:
            pass
    me.update()


def mk(name, verts, faces, mats, mi=None, uvs=None, smooth=True, sharp=35, xf=None):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    me.validate()
    if uvs is not None:
        uvl = me.uv_layers.new(name='UVMap')
        for l in me.loops:
            uvl.data[l.index].uv = uvs[l.vertex_index]
    for m in (mats if isinstance(mats, (list, tuple)) else [mats]):
        me.materials.append(m)
    if mi is not None:
        me.polygons.foreach_set('material_index', mi)
    shade(me, smooth, sharp)
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    if xf is not None:
        ob.matrix_world = xf
    return ob


def apply_mods(ob, sharp=35):
    if not ob.modifiers:
        return ob
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    ob.modifiers.clear()
    old = ob.data
    ob.data = me
    if old.users == 0:
        bpy.data.meshes.remove(old)
    shade(me, True, sharp)
    return ob


def lathe(name, prof, mats, seg=96, uv=False, sharp=35, xf=None, rip=None, mi_fn=None):
    """superficie di rivoluzione attorno a Z. prof = [(r, z), ...]: fuori dal basso verso l'alto, dentro dall'alto verso il basso"""
    verts, faces, uvs, idx, mi = [], [], [], [], []
    cols = seg + (1 if uv else 0)
    L = [0.]
    for i in range(1, len(prof)):
        L.append(L[-1] + math.dist(prof[i], prof[i - 1]))
    for i, (r, z) in enumerate(prof):
        v = L[i] / (L[-1] or 1)
        if r < 1e-6 and not uv:
            idx.append([len(verts)] * cols)
            verts.append((0, 0, z))
            uvs.append((0, v))
            continue
        row = []
        for k in range(cols):
            a = TAU * k / seg
            rr = r * (1 + rip[1] * math.cos(rip[0] * a)) if rip else r
            row.append(len(verts))
            verts.append((rr * math.cos(a), rr * math.sin(a), z))
            uvs.append((k / seg, v))
        idx.append(row)
    for i in range(len(prof) - 1):
        A, B = idx[i], idx[i + 1]
        for k in range(seg):
            k2 = k + 1 if uv else (k + 1) % seg
            f = []
            for x in (A[k], A[k2], B[k2], B[k]):
                if x not in f:
                    f.append(x)
            if len(f) >= 3:
                faces.append(f)
                mi.append(mi_fn(i, k) if mi_fn else 0)
    return mk(name, verts, faces, mats, mi=mi if mi_fn else None, uvs=uvs if uv else None, sharp=sharp, xf=xf)


def tube(name, rings, mats, seg=40, closed=False, uv=None, mi_fn=None, sharp=0, xf=None):
    """tubo lungo un percorso. rings = [(centro, u, v, ru, rv)]  (u, v = assi della sezione)"""
    verts, faces, uvs, mi = [], [], [], []
    n = len(rings)
    cols = seg + (1 if uv else 0)
    for i, (c, u, v, ru, rv) in enumerate(rings):
        for k in range(cols):
            a = TAU * k / seg
            verts.append(c + u * (ru * math.cos(a)) + v * (rv * math.sin(a)))
            if uv:
                uvs.append(uv(i, k / seg))
    c0, u0, v0 = rings[0][:3]
    flip = u0.cross(v0).dot(rings[1][0] - c0) < 0
    for i in range(n if closed else n - 1):
        i2 = (i + 1) % n
        for k in range(seg):
            k2 = k + 1 if uv else (k + 1) % seg
            a, b, c, d = i * cols + k, i * cols + k2, i2 * cols + k2, i2 * cols + k
            faces.append((a, d, c, b) if flip else (a, b, c, d))
            mi.append(mi_fn(i, k) if mi_fn else 0)
    return mk(name, verts, faces, mats, mi=mi if mi_fn else None, uvs=uvs if uv else None, sharp=sharp, xf=xf)


def torus(name, R, r, mats, xf=None, sR=72, sr=18):
    rings = []
    for i in range(sR):
        a = TAU * i / sR
        u = Vector((math.cos(a), math.sin(a), 0))
        rings.append((u * R, u, Vector((0, 0, 1)), r, r))
    return tube(name, rings, mats, seg=sr, closed=True, xf=xf)


def box(name, sx, sy, sz, mats, xf=None, bev=.03, segs=3, uvfn=None, sharp=30):
    v = [(x * sx / 2, y * sy / 2, z * sz / 2) for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)]
    f = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    ob = mk(name, v, f, mats, sharp=sharp, xf=xf)
    if bev > 0:
        m = ob.modifiers.new('bev', 'BEVEL')
        m.width = bev
        m.segments = segs
        m.limit_method = 'NONE'
        apply_mods(ob, sharp)
    if uvfn:
        me = ob.data
        uvl = me.uv_layers.new(name='UVMap')
        for l in me.loops:
            uvl.data[l.index].uv = uvfn(me.vertices[l.vertex_index].co)
    return ob


def hexnut(name, r, h, mats, xf):
    ob = lathe(name, [(0, 0), (r * .92, 0), (r, h * .12), (r, h * .88), (r * .92, h), (r * .55, h), (r * .5, h * 1.25), (0, h * 1.25)], mats, seg=6, sharp=30, xf=xf)
    return ob


def empty(name, loc, parent=None):
    e = bpy.data.objects.new(name, None)
    e.empty_display_size = .1
    e.location = loc
    bpy.context.scene.collection.objects.link(e)
    if parent:
        e.parent = parent
    return e


def join(objs, name):
    objs = [apply_mods(o) for o in objs]
    for o in bpy.context.scene.objects:
        o.select_set(False)
    for o in objs:
        o.select_set(True)
    vl = bpy.context.view_layer
    vl.objects.active = objs[0]
    with bpy.context.temp_override(active_object=objs[0], object=objs[0], selected_objects=objs, selected_editable_objects=objs):
        bpy.ops.object.join()
    ob = vl.objects.active
    ob.name = name
    ob.data.name = name
    # porta la trasformazione dentro la mesh: tutti i pezzi restano con origine nel centro del modello
    ob.data.transform(ob.matrix_world)
    ob.matrix_world = Matrix()
    return ob


def bez(p0, p1, p2, t):
    return tuple((1 - t) ** 2 * a + 2 * (1 - t) * t * b + t * t * c for a, b, c in zip(p0, p1, p2))


def export(fname):
    path = os.path.join(OUT, fname)
    kw = dict(filepath=path, export_format='GLB', export_apply=True, export_yup=True, export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7)
    try:
        bpy.ops.export_scene.gltf(**kw, export_cameras=False, export_lights=False)
    except TypeError:
        bpy.ops.export_scene.gltf(**kw)
    print('ESPORTATO', path, os.path.getsize(path) // 1024, 'KB')


# ---------------------------------------------------------------- texture
def carbon_img():
    def f(x, y):
        cx, cy = x // 8, y // 8
        fx, fy = (x % 8) / 8, (y % 8) / 8
        horiz = ((cx + cy) % 4) < 2
        t = fy if horiz else fx
        s = math.sin(math.pi * t) ** .7
        base = (.05 + .11 * s) if horiz else (.035 + .07 * s)
        return (base * .92, base * .96, base * 1.08)
    return image('carbon', 128, 128, f)


def heat_img():
    stops = [(0, (.78, .79, .82)), (.12, (.86, .72, .42)), (.3, (.55, .3, .55)), (.5, (.18, .25, .72)),
             (.72, (.32, .42, .78)), (.88, (.7, .72, .76)), (1, (.8, .81, .84))]

    def f(x, y):
        t = x / 255
        for i in range(len(stops) - 1):
            a, ca = stops[i]
            b, cb = stops[i + 1]
            if a <= t <= b:
                k = (t - a) / (b - a)
                k = k * k * (3 - 2 * k)
                return tuple(ca[j] + (cb[j] - ca[j]) * k for j in range(3))
        return stops[-1][1]
    return image('heat', 256, 4, f)


# ================================================================= TURBO
HUB = ((.12, .55), (.17, -.18), (1.0, -.29))
SHR = ((.6, .6), (.63, .0), (1.0, -.13))


def wheel_blades(prefix, M, sc=1., nb=7, xf=None):
    parts = []
    hub = [(0, -.36), (1.02, -.36), (1.02, -.3)] + [bez(*HUB, 1 - i / 24) for i in range(25)] + [(.1, .6), (.075, .64), (0, .65)]
    parts.append(lathe(prefix + 'hub', [(r * sc, z * sc) for r, z in hub], M, seg=96))
    for b in range(nb * 2):
        base = TAU * b / (nb * 2)
        s0 = 0 if b % 2 == 0 else .38
        ns, nt = 18, 6
        verts = []
        for i in range(ns):
            s = s0 + (1 - s0) * i / (ns - 1)
            h, sh = bez(*HUB, s), bez(*SHR, s)
            for j in range(nt):
                t = j / (nt - 1)
                r = h[0] + (sh[0] - h[0]) * t
                z = h[1] + (sh[1] - h[1]) * t
                phi = base + 1.05 * (1 - s) ** 2 * (1 + .45 * t) - .32 * s * s
                verts.append((r * math.cos(phi) * sc, r * math.sin(phi) * sc, z * sc))
        faces = [(i * nt + j, (i + 1) * nt + j, (i + 1) * nt + j + 1, i * nt + j + 1) for i in range(ns - 1) for j in range(nt - 1)]
        ob = mk(prefix + 'blade%d' % b, verts, faces, M, sharp=0)
        m = ob.modifiers.new('sol', 'SOLIDIFY')
        m.thickness = .03 * sc
        m.offset = 0
        parts.append(apply_mods(ob, 50))
    if xf is not None:
        for p in parts:
            p.matrix_world = xf
    return parts


def volute_rings(R0, r0, r1, span, zc, steps, out_len=0., out_steps=0, start_len=0., start_steps=0, sign=1):
    rings = []
    Z = Vector((0, 0, 1))
    if start_len:
        Rc = R0 + r0
        for i in range(start_steps):
            s = start_len * (1 - i / start_steps)
            rings.append((Vector((Rc, -s * sign, zc)), Vector((1, 0, 0)), Z, r0, r0))
    for i in range(steps + 1):
        f = i / steps
        th = span * f * sign
        rt = r0 + (r1 - r0) * f
        u = Vector((math.cos(th), math.sin(th), 0))
        rings.append((u * (R0 + rt) + Z * zc, u, Z, rt, rt))
    if out_len:
        th = span * sign
        u = Vector((math.cos(th), math.sin(th), 0))
        T = Vector((-math.sin(th), math.cos(th), 0)) * sign
        c0 = u * (R0 + r1) + Z * zc
        for i in range(1, out_steps + 1):
            rings.append((c0 + T * (out_len * i / out_steps), u, Z, r1, r1))
        end = c0 + T * out_len
        rings.append((end + T * .02, u, Z, r1 + .05, r1 + .05))     # labbro
        rings.append((end + T * .1, u, Z, r1 + .05, r1 + .05))
        rings.append((end + T * .12, u, Z, r1 - .01, r1 - .01))
        rings.append((end - T * .25, u, Z, r1 - .05, r1 - .05))     # parete interna
    return rings


def normal_img(name, S, octs, strength=2.0, seed=3):
    """mappa normale da rumore: microfusione dell'alluminio / ghisa"""
    import random
    grids = []
    for g, a in octs:
        random.seed(g * 13 + seed)
        grids.append(([[random.random() for _ in range(g)] for _ in range(g)], g, a))

    def h(x, y):
        v = 0.
        for grid, g, a in grids:
            fx, fy = (x % S) / S * g, (y % S) / S * g
            ix, iy = int(fx), int(fy)
            tx, ty = fx - ix, fy - iy
            tx, ty = tx * tx * (3 - 2 * tx), ty * ty * (3 - 2 * ty)
            x0, x1, y0, y1 = ix % g, (ix + 1) % g, iy % g, (iy + 1) % g
            top = grid[y0][x0] * (1 - tx) + grid[y0][x1] * tx
            bot = grid[y1][x0] * (1 - tx) + grid[y1][x1] * tx
            v += (top * (1 - ty) + bot * ty) * a
        return v
    H = [[h(x, y) for x in range(S)] for y in range(S)]

    def f(x, y):
        dx = (H[y][(x + 1) % S] - H[y][(x - 1) % S]) * strength
        dy = (H[(y + 1) % S][x] - H[(y - 1) % S][x]) * strength
        n = Vector((-dx, -dy, 1)).normalized()
        return (n.x * .5 + .5, n.y * .5 + .5, n.z * .5 + .5)
    img = image(name, S, S, f)
    try:
        img.colorspace_settings.name = 'Non-Color'
    except Exception:
        pass
    return img


def mat_n(name, col, metal, rough, nimg, strength=.6, coat=0.):
    """materiale PBR con mappa normale (esportata nel GLB)"""
    m = mat(name, col, metal, rough, coat=coat)
    nt = m.node_tree
    b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    t = nt.nodes.new('ShaderNodeTexImage')
    t.image = nimg
    nm = nt.nodes.new('ShaderNodeNormalMap')
    nm.inputs['Strength'].default_value = strength
    nt.links.new(t.outputs['Color'], nm.inputs['Color'])
    nt.links.new(nm.outputs['Normal'], b.inputs['Normal'])
    return m


def cyl_uv(ob, su=4., sv=2.):
    me = ob.data
    uvl = me.uv_layers[0] if me.uv_layers else me.uv_layers.new(name='UVMap')
    for l in me.loops:
        co = me.vertices[l.vertex_index].co
        uvl.data[l.index].uv = ((math.atan2(co.y, co.x) / TAU + .5) * su, co.z * sv + (co.x + co.y) * .15)
    return ob


def bolt(name, r, h, mats, xf, washer=None):
    """bullone a testa esagonale con rondella"""
    parts = [hexnut(name + '_h', r, h, mats, xf)]
    if washer is not None:
        parts.append(lathe(name + '_w', [(r * .55, -h * .18), (r * 1.45, -h * .18), (r * 1.45, 0), (r * .55, 0)], washer, seg=24, xf=xf))
    return parts


def text_mesh(name, body, size, depth, m, xf, font=None):
    """scritta in rilievo (testo di Blender convertito in mesh)"""
    cu = bpy.data.curves.new(name, 'FONT')
    cu.body = body
    cu.size = size
    cu.extrude = depth
    cu.align_x, cu.align_y = 'CENTER', 'CENTER'
    try:
        cu.bevel_depth = depth * .35
        cu.bevel_resolution = 1
    except Exception:
        pass
    if font:
        cu.font = font
    tmp = bpy.data.objects.new(name + '_t', cu)
    bpy.context.scene.collection.objects.link(tmp)
    tmp.matrix_world = xf
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(tmp.evaluated_get(dg))
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    ob.matrix_world = tmp.matrix_world.copy()
    bpy.data.objects.remove(tmp, do_unlink=True)
    me.materials.clear()
    me.materials.append(m)
    shade(me, True, 30)
    return ob


def load_font():
    for p in (r'C:\Windows\Fonts\ariblk.ttf', r'C:\Windows\Fonts\arialbd.ttf'):
        if os.path.exists(p):
            try:
                return bpy.data.fonts.load(p)
            except Exception:
                pass
    return None


def volute2(R0, r0, r1, span, zc, steps, sq=.86, out_len=0., out_steps=0, start_len=0., start_steps=0, sign=1, bead=True):
    """chiocciola con sezione leggermente ovale (piu' realistica) e bordino per il manicotto"""
    rings = []
    Z = Vector((0, 0, 1))
    if start_len:
        Rc = R0 + r0
        for i in range(start_steps):
            s = start_len * (1 - i / start_steps)
            rings.append((Vector((Rc, -s * sign, zc)), Vector((1, 0, 0)), Z, r0, r0 * sq))
    for i in range(steps + 1):
        f = i / steps
        th = span * f * sign
        rt = r0 + (r1 - r0) * f
        u = Vector((math.cos(th), math.sin(th), 0))
        rings.append((u * (R0 + rt) + Z * (zc + rt * (1 - sq) * .5), u, Z, rt, rt * sq))
    if out_len:
        th = span * sign
        u = Vector((math.cos(th), math.sin(th), 0))
        T = Vector((-math.sin(th), math.cos(th), 0)) * sign
        c0 = u * (R0 + r1) + Z * (zc + r1 * (1 - sq) * .5)
        for i in range(1, out_steps + 1):
            f = i / out_steps
            rr = r1 + (r1 * sq - r1) * 0 - .04 * f        # il tubo di uscita si arrotonda
            rings.append((c0 + T * (out_len * f), u, Z, rr, r1 * sq + (rr - r1 * sq) * f))
        end = c0 + T * out_len
        rr = r1 - .04
        if bead:
            for d, k in ((-.22, 0), (-.18, .045), (-.12, .045), (-.08, 0)):
                rings.append((end + T * d, u, Z, rr + k, rr + k))
            rings = [r for r in rings if (r[0] - c0).dot(T) <= out_len - .22 + 1e-6 or r[3] != rr] if False else rings
        rings.append((end + T * .02, u, Z, rr + .02, rr + .02))
        rings.append((end + T * .04, u, Z, rr - .025, rr - .025))
        rings.append((end - T * .3, u, Z, rr - .05, rr - .05))
    return rings


def build_turbo():
    """turbocompressore realistico, scomponibile in molti pezzi (vista esplosa nel sito).
    Asse della girante = Z, aspirazione verso +Z, alto = +Y."""
    wipe()
    font = load_font()
    n_alu = normal_img('n_alluminio', 256, [(64, .35), (128, .35), (256, .3)], strength=1.1, seed=5)
    n_iron = normal_img('n_ghisa', 256, [(32, .3), (128, .35), (256, .35)], strength=1.8, seed=9)
    braid = image('treccia', 64, 64, lambda x, y: (lambda v: (v, v, v * 1.04))(
        .25 + .45 * (math.sin((x + y) * math.pi / 8) ** 2) * (.6 + .4 * math.sin((x - y) * math.pi / 8) ** 2)))
    cast = mat_n('AlluFuso', '#b3b8c1', .9, .46, n_alu, .3)
    mach = mat('AlluLavorato', '#dfe3e8', 1, .2)
    billet = mat('Billet', '#eef0f3', 1, .1)
    iron = mat_n('GhisaTurbina', '#3a3734', .85, .6, n_iron, .45)
    chra_m = mat_n('Ghisa', '#4b4e54', .8, .5, n_iron, .35)
    iron_mach = mat('GhisaLavorata', '#8d9097', 1, .28)
    chrome = mat('Cromo', '#f2f4f8', 1, .08)
    steel = mat('Bulloneria', '#9aa0a8', 1, .32)
    inconel = mat('Inconel', '#6f6b66', .95, .38)
    blue = mat('AnodizzatoBlu', '#1647d8', .9, .28, coat=.4)
    hose = mat('SiliconeBlu', '#1745c8', 0, .55)
    braid_m = mat('Treccia', '#ffffff', .95, .42, img=braid)
    heat = mat('TitanioTermico', '#ffffff', 1, .22, img=heat_img())
    dark = mat('InternoScuro', '#0b0c10', .5, .6)
    stain = mat('InoxScudo', '#c8ccd3', 1, .3)

    G = {}
    # ---------- girante del compressore (billet) + dado ----------
    G['CompNut'] = bolt('cn', .085, .17, chrome, TR(0, 0, .62))
    G['CompWheel'] = wheel_blades('cw_', billet, nb=7)
    # ---------- coperchio: bocca di aspirazione con anello anti-pompaggio ----------
    cov = [(1.34, -.05), (1.34, .3), (1.32, .39), (1.27, .43), (.97, .43), (.95, .45), (.92, .47), (.9, .6), (.9, .8), (.88, .81), (.88, .85),
           (.9, .86), (.9, 1.0), (.93, 1.02), (.95, 1.06), (.93, 1.1), (.9, 1.12), (.9, 1.22), (.87, 1.26), (.8, 1.27), (.76, 1.24),
           (.75, 1.1), (.75, .55), (.74, .5)]
    shr = [bez(*SHR, i / 16) for i in range(17)]
    sleeve = [(.7, .48), (.7, 1.0), (.69, 1.03), (.66, 1.04), (.64, 1.02), (.64, .62)] + [(r + .03, z + .02) for r, z in shr] + [(1.12, -.1)]
    ic = [cyl_uv(lathe('ic_cover', cov, cast, seg=128, sharp=28)), lathe('ic_sleeve', sleeve, mach, seg=128, sharp=28),
          lathe('ic_face', [(.97, .431), (1.27, .431), (1.27, .434), (.97, .434)], mach, seg=128)]
    for i in range(6):
        ic.append(box('rib%d' % i, .06, .05, .14, cast, TR(0, 0, .95) @ RZ(i * 60 + 30) @ TR(.725, 0, 0), bev=.01))
    # scritte in rilievo sulla faccia frontale (si leggono dalla camera)
    ic.append(text_mesh('logo', "L'AGENZIA", .2, .03, mach, TR(0, -1.1, .462), font))
    ic.append(text_mesh('model', 'AGZ-6262  ·  1.05 A/R', .075, .014, mach, TR(0, 1.12, .448), font))
    G['IntakeCover'] = ic
    # ---------- chiocciola del compressore + piastrina di fusione ----------
    vol = cyl_uv(tube('cv_volute', volute2(1.12, .16, .44, TAU * .93, -.2, 140, out_len=1.2, out_steps=10), cast, seg=48), 6, 3)
    cv = [vol, lathe('cv_nipple', [(.04, 0), (.04, .16), (.055, .18), (.04, .22), (.03, .22), (.03, 0)], steel, seg=20,
                     xf=TR(1.95, .2, -.2) @ RX(-90))]
    G['CompVolute'] = cv
    # anello di serraggio + 8 bulloni
    cb = [lathe('cb_ring', [(1.42, -.44), (1.62, -.44), (1.62, -.4), (1.42, -.4)], mach, seg=96)]
    for i in range(8):
        a = TAU * (i + .5) / 8
        cb += bolt('cb%d' % i, .045, .055, steel, TR(1.52 * math.cos(a), 1.52 * math.sin(a), -.4), steel)
    G['CompBolts'] = cb
    G['Backplate'] = [cyl_uv(lathe('bp', [(0, -.66), (1.62, -.66), (1.66, -.62), (1.66, -.5), (1.62, -.46), (1.2, -.44), (.2, -.44), (.2, -.42), (0, -.42)],
                                   cast, seg=112, sharp=28))]
    G['Seal'] = [torus('seal1', .2, .018, chrome, TR(0, 0, -.5), sR=48, sr=10), torus('seal2', .16, .014, chrome, TR(0, 0, -.56), sR=48, sr=10),
                 lathe('collar', [(.07, -.62), (.24, -.62), (.24, -.58), (.07, -.58)], mach, seg=48)]
    # ---------- cartuccia centrale (CHRA) ----------
    ch = [cyl_uv(lathe('ch_core', [(0, -1.34), (.46, -1.34), (.52, -1.3), (.52, -1.2), (.56, -1.18), (.56, -.76), (.62, -.72), (.66, -.66), (0, -.66)], chra_m, seg=64, sharp=30)),
          cyl_uv(lathe('ch_oct', [(.6, -1.15), (.66, -1.12), (.66, -.82), (.6, -.79)], chra_m, seg=8, sharp=20))]
    ch.append(box('ch_oilpad', .42, .1, .32, chra_m, TR(0, .66, -.97), bev=.02))
    ch.append(box('ch_drain', .5, .1, .34, chra_m, TR(0, -.66, -.97), bev=.02))
    for sx in (-1, 1):
        ch += bolt('ch_ob%d' % sx, .038, .05, steel, TR(.15 * sx, .71, -.97) @ RX(-90), steel)
        ch += bolt('ch_db%d' % sx, .04, .05, steel, TR(.17 * sx, -.71, -.97) @ RX(90), steel)
        ch += bolt('ch_banjo%d' % sx, .07, .08, steel, TR(.66 * sx, 0, -.97) @ RY(90 * sx), steel)
    ch.append(lathe('ch_drainpipe', [(.1, 0), (.1, .45), (.12, .47), (.12, .55), (.08, .55), (.08, 0)], steel, seg=32, xf=TR(0, -.71, -.97) @ RX(90)))
    G['CHRA'] = ch
    # linee dell'olio e dell'acqua in treccia con raccordi AN blu
    ol = []
    pts = [Vector((0, .7, -.97)), Vector((0, 1.0, -.97)), Vector((0, 1.3, -.8)), Vector((0, 1.45, -.4)), Vector((0, 1.5, .1))]

    def hose_tube(nm, P, r, m, n=36):
        rings = []
        for i in range(n + 1):
            t = i / n * (len(P) - 1)
            k = min(int(t), len(P) - 2)
            f = t - k
            p0, p1 = P[k], P[k + 1]
            pm = P[k - 1] if k > 0 else p0 - (p1 - p0)
            p2 = P[k + 2] if k + 2 < len(P) else p1 + (p1 - p0)
            c = .5 * ((2 * p0) + (-pm + p1) * f + (2 * pm - 5 * p0 + 4 * p1 - p2) * f * f + (-pm + 3 * p0 - 3 * p1 + p2) * f * f * f)
            T = (p1 - p0).normalized()
            u = T.cross(Vector((1, 0, 0)) if abs(T.x) < .9 else Vector((0, 1, 0))).normalized()
            rings.append((c, u, T.cross(u).normalized(), r, r))
        return tube(nm, rings, m, seg=16, uv=lambda i, k: (i / n * 14, k * 2))
    ol.append(hose_tube('oilline', pts, .045, braid_m))
    ol.append(hexnut('an1', .07, .09, blue, TR(0, .72, -.97) @ RX(-90)))
    ol.append(hexnut('an2', .07, .09, blue, TR(0, 1.5, .02) @ RX(0)))
    for sx in (-1, 1):
        wp = [Vector((.72 * sx, 0, -.97)), Vector((.95 * sx, -.1, -1.0)), Vector((1.1 * sx, -.5, -1.1)), Vector((1.1 * sx, -1.0, -1.15))]
        ol.append(hose_tube('waterline%d' % sx, wp, .04, braid_m, 24))
    G['OilLines'] = ol
    G['HeatShield'] = [lathe('hs', [(.5, -1.38), (1.02, -1.38), (1.05, -1.35), (1.05, -1.33), (.5, -1.33)], stain, seg=96, rip=(36, .012))]
    # ---------- albero con girante della turbina ----------
    G['TurbineShaft'] = [lathe('shaft', [(0, -1.95), (.055, -1.95), (.055, .58), (0, .58)], mach, seg=24)] + \
        wheel_blades('tw_', inconel, sc=.42, nb=6, xf=TR(0, 0, -2.02) @ RX(180))
    # ---------- chiocciola della turbina (ghisa) ----------
    tv = volute2(.85, .4, .13, TAU * .9, -1.62, 110, sq=.9, start_len=1.0, start_steps=6)
    th = [cyl_uv(tube('th_volute', tv, iron, seg=44), 6, 3),
          cyl_uv(lathe('th_center', [(.42, -1.8), (.42, -2.26), (.47, -2.3), (.62, -2.3), (.66, -2.26), (.66, -2.18), (.56, -2.14), (.53, -2.0),
                                     (.7, -1.9), (.9, -1.78), (1.0, -1.62), (.98, -1.45), (.85, -1.4), (.6, -1.4), (0, -1.39)], iron, seg=112, sharp=30)),
          lathe('th_vflange', [(.56, -2.3), (.66, -2.3), (.66, -2.36), (.56, -2.36)], iron_mach, seg=96),
          lathe('th_cap', [(0, -1.85), (.43, -1.85), (.43, -1.8), (0, -1.8)], dark, seg=48),
          box('th_flange', 1.22, .16, 1.12, iron, TR(1.25, -1.03, -1.62), bev=.035)]
    for i, (dx, dz) in enumerate(((-1, -1), (-1, 1), (1, -1), (1, 1))):
        th.append(lathe('stud%d' % i, [(.03, 0), (.03, .22), (0, .22)], steel, seg=12, xf=TR(1.25 + .44 * dx, -1.11, -1.62 + .4 * dz) @ RX(90)))
        th += bolt('thn%d' % i, .06, .07, steel, TR(1.25 + .44 * dx, -1.12, -1.62 + .4 * dz) @ RX(90), steel)
    G['TurbineHousing'] = th
    # ---------- fascetta V-band + downpipe in titanio ----------
    vb = []
    for k in (0, 1):
        rings = []
        for i in range(37):
            a = math.pi * k + math.pi * .96 * i / 36 + .06
            u = Vector((math.cos(a), math.sin(a), 0))
            rings.append((u * .7 + Vector((0, 0, -2.36)), u, Vector((0, 0, 1)), .06, .05))
        vb.append(tube('vb%d' % k, rings, chrome, seg=12))
    vb.append(box('vb_bolt', .1, .3, .12, steel, TR(.76, 0, -2.36), bev=.02))
    vb += bolt('vb_nut', .045, .06, steel, TR(.76, .17, -2.36) @ RX(-90))
    G['VBand'] = vb
    dp, rings, N = [], [], 44
    for i in range(N + 1):
        f = i / N
        if f < .55:
            p = f / .55 * math.pi / 2
            c = Vector((1 - math.cos(p), 0, -2.38 - math.sin(p)))
            T = Vector((math.sin(p), 0, -math.cos(p)))
        else:
            c = Vector((1 + (f - .55) / .45 * .95, 0, -3.38))
            T = Vector((1, 0, 0))
        u = Vector((0, 1, 0))
        rings.append((c, u, T.cross(u).normalized(), .5, .5))
    dp.append(tube('dp_pipe', rings, heat, seg=48, uv=lambda i, k: (i / N, k)))
    dp.append(lathe('dp_flange', [(.5, 0), (.64, 0), (.64, .06), (.5, .06)], iron_mach, seg=96, xf=TR(0, 0, -2.44)))
    dp.append(lathe('dp_tip', [(.53, 0), (.53, .34), (.51, .38), (.47, .38), (.45, .34), (.45, .02)], chrome, seg=64, xf=TR(1.92, 0, -3.38) @ RY(90)))
    G['Downpipe'] = dp
    # ---------- attuatore della wastegate ----------
    act = [lathe('ac_can', [(0, 0), (.28, 0), (.36, .06), (.38, .14), (.42, .15), (.43, .17), (.42, .19), (.38, .2), (.34, .3), (.2, .36), (0, .37)], blue, seg=80,
                 xf=TR(-1.05, 1.25, -1.32)),
           lathe('ac_nip', [(.04, 0), (.04, .14), (.055, .16), (.04, .2), (.03, .2), (.03, 0)], steel, seg=24, xf=TR(-1.05, 1.25, -.96)),
           lathe('ac_rod', [(.03, 0), (.03, .45), (0, .45)], chrome, seg=20, xf=TR(-1.05, 1.25, -1.78)),
           lathe('ac_thread', [(.045, 0), (.045, .2), (0, .2)], steel, seg=24, rip=(18, .08), xf=TR(-1.05, 1.25, -1.72)),
           box('ac_clevis', .14, .12, .14, steel, TR(-1.05, 1.2, -1.82), bev=.015),
           box('ac_arm', .12, .55, .07, mach, TR(-1.0, 1.0, -1.82) @ RZ(15), bev=.015),
           box('ac_brk', .1, .55, .5, cast, TR(-.95, 1.02, -.92) @ RZ(35), bev=.02)]
    act += bolt('ac_b1', .04, .05, steel, TR(-.82, .85, -.9) @ RX(90) @ RY(0), steel)
    # tubetto in silicone dal compressore all'attuatore
    hp = [Vector((1.95, .38, -.2)), Vector((1.6, 1.4, -.3)), Vector((.3, 1.9, -.6)), Vector((-.8, 1.55, -.85)), Vector((-1.05, 1.25, -.93))]
    G['Actuator'] = act

    objs = {name: join(parts, name) for name, parts in G.items()}
    empty('Exhaust', (2.3, 0, -3.38), objs['Downpipe'])
    empty('ExhaustDir', (3.3, 0, -3.38), objs['Downpipe'])
    export('turbo.glb')
    if PREV:
        preview('turbo', (4.6, 3.4, 6.2), (0, 0, -.9), 32)
        bpy.data.objects['cam'].location = (1.2, -.4, 7.5)
        bpy.data.objects['cam'].rotation_euler = (Vector((0, -.2, 0)) - Vector((1.2, -.4, 7.5))).to_track_quat('-Z', 'Y').to_euler()
        bpy.context.scene.render.filepath = os.path.join(PREV, 'turbo_front.png')
        bpy.ops.render.render(write_still=True)


# ================================================================= NOS
def build_nos():
    wipe()
    """bombola da 10 lb in alluminio anodizzato blu, valvola cromata con manopola blu a lobi
    e manometro laterale; etichetta arancione solo sul fronte (texture disegnata dal sito)"""
    paint = mat('VernicePerlata', '#1c4fd0', .85, .16, coat=.7, coat_r=.05)
    label = mat('Label', '#ffffff', 0, .4)
    chrome = mat('Cromo', '#f2f4f8', 1, .08)
    blue = mat('AnodizzatoBlu', '#1d4ad1', .8, .24, coat=.5)
    logo = mat('KnobLogo', '#ffffff', 0, .3)
    face = mat('GaugeFace', '#ffffff', 0, .35)

    def disc_uv(ob, R):
        me = ob.data
        uvl = me.uv_layers.new(name='UVMap')
        for l in me.loops:
            co = me.vertices[l.vertex_index].co
            uvl.data[l.index].uv = (co.x / (2 * R) + .5, co.y / (2 * R) + .5)

    # corpo: cilindro con spalla a cupola e collo corto
    lathe('Bottle', [(0, -1.55), (.5, -1.55), (.57, -1.535), (.594, -1.5), (.6, -1.44), (.6, 1.0), (.596, 1.07), (.575, 1.16), (.53, 1.25),
                     (.45, 1.33), (.35, 1.39), (.25, 1.425), (.2, 1.44), (.19, 1.46), (.19, 1.5), (0, 1.5)], paint, seg=128)
    # etichetta: porzione di cilindro sul fronte (-Y), 130 gradi
    span, segs, z0, z1, R = math.radians(130), 64, -.72, .65, .6045
    a0 = -math.pi / 2 - span / 2
    verts, uvs = [], []
    for zi, z in enumerate((z0, z1)):
        for i in range(segs + 1):
            a = a0 + span * i / segs
            verts.append((R * math.cos(a), R * math.sin(a), z))
            uvs.append((i / segs, zi))
    faces = [(i, i + 1, segs + 2 + i, segs + 1 + i) for i in range(segs)]
    mk('Label', verts, faces, label, uvs=uvs, sharp=0)
    # valvola: dado cromato, corpo, manopola blu a sei lobi con logo
    v = [lathe('v_nut', [(.19, 1.48), (.215, 1.49), (.215, 1.55), (.2, 1.56)], chrome, seg=12, sharp=25),
         lathe('v_body', [(.15, 1.555), (.15, 1.6), (.12, 1.625), (.112, 1.64), (.112, 1.75), (.13, 1.765), (.13, 1.8), (0, 1.8)], chrome, seg=64),
         lathe('g_stem', [(.045, 0), (.045, .2), (.06, .21), (.06, .24), (0, .24)], chrome, seg=32, xf=TR(.08, 0, 1.69) @ RY(90)),
         lathe('g_case', [(0, 0), (.13, 0), (.14, .015), (.14, .06), (.132, .074), (.12, .072), (.12, .024), (0, .024)], chrome, seg=64,
               xf=TR(.36, -.03, 1.69) @ RZ(22) @ RX(90))]
    join(v, 'Valve')
    lathe('Knob', [(0, 1.795), (.12, 1.795), (.155, 1.82), (.19, 1.88), (.205, 1.96), (.205, 2.05), (.195, 2.09), (.17, 2.11), (.1, 2.118), (0, 2.12)],
          blue, seg=96, rip=(6, .11), sharp=50)
    kl = lathe('KnobLogo', [(0, 2.123), (.145, 2.123)], logo, seg=48)
    disc_uv(kl, .145)
    gf = lathe('GaugeFace', [(0, .06), (.12, .06)], face, seg=48, xf=TR(.36, -.03, 1.69) @ RZ(22) @ RX(90))
    disc_uv(gf, .12)
    empty('Purge', (-.16, 0, 1.7))
    empty('PurgeDir', (-1.2, 0, 2.2))
    export('nos.glb')
    if PREV:
        preview('nos', (2.6, -5.2, 1.6), (0, 0, .2), 36)


# ================================================================= VOLANTE
def build_wheel():
    wipe()
    cimg = carbon_img()
    carbon = mat('Carbonio', '#ffffff', .2, .32, coat=1, coat_r=.05, img=cimg)
    alc = mat('Alcantara', '#141416', 0, .95)
    leather = mat('PelleForata', '#0d0d10', 0, .62)
    stripe = mat('StripeBlu', '#1f6bff', .1, .45)
    alu = mat('AlluminioSpazzolato', '#c4c9d2', 1, .26)
    chrome = mat('Cromo', '#f2f4f8', 1, .06)
    blue = mat('AnodizzatoBlu', '#1647d8', .9, .28, coat=.4)
    black = mat('Nero', '#0b0b0e', .2, .45)
    screen = mat('Screen', '#000000', 0, .2, emit='#ffffff', es=1.0)
    launch = mat('LaunchGlow', '#0a2a8a', 0, .3, emit='#2f6bff', es=3.0)

    # corona a "D" (fondo piatto), sezione ovale con rilievi per i pollici
    R, N = 1.3, 200
    pts = []
    for i in range(N):
        a = TAU * i / N
        x, z = R * math.cos(a), R * math.sin(a)
        pts.append([x, max(z, -1.04), a])
    for _ in range(3):   # arrotonda gli spigoli del fondo piatto
        pts = [[(pts[i - 1][0] + 2 * pts[i][0] + pts[(i + 1) % N][0]) / 4, (pts[i - 1][1] + 2 * pts[i][1] + pts[(i + 1) % N][1]) / 4, pts[i][2]] for i in range(N)]
    rings = []
    for i in range(N):
        p0, p1 = pts[i - 1], pts[(i + 1) % N]
        T = Vector((p1[0] - p0[0], 0, p1[1] - p0[1])).normalized()
        u = Vector((T.z, 0, -T.x))
        a = pts[i][2]
        bump = 1 + .28 * math.exp(-((a - .22) / .13) ** 2) + .28 * math.exp(-((a - (math.pi - .22)) / .13) ** 2)
        rings.append((Vector((pts[i][0], 0, pts[i][1])), u, Vector((0, 1, 0)), .115 * bump, .15))

    def rim_mat(i, k):
        a = pts[i][2]
        if abs(a - math.pi / 2) < .045:
            return 3
        if a < .8 or a > TAU - 1.3 or (math.pi - .8 < a < math.pi + 1.3):
            return 1
        return 0
    rim = tube('Rim', rings, [carbon, alc, leather, stripe], seg=36, closed=True, mi_fn=rim_mat, uv=lambda i, k: (i / N * 60, k * 4))
    # le zone in pelle: alterna alcantara e pelle forata
    me = rim.data
    for pgn in me.polygons:
        if pgn.material_index == 1 and pgn.center.z < -.2:
            pgn.material_index = 2
    cuv = lambda co: (co.x * 2.2 + .5, co.z * 2.2 + .5)
    sp = [box('spokeL', .95, .1, .28, carbon, TR(-.8, 0, -.1) @ RY(-6), bev=.04, uvfn=cuv),
          box('spokeR', .95, .1, .28, carbon, TR(.8, 0, -.1) @ RY(6), bev=.04, uvfn=cuv),
          box('spokeB', .26, .1, .9, carbon, TR(0, 0, -.62), bev=.04, uvfn=cuv),
          box('panel', 1.02, .16, .68, carbon, TR(0, -.02, -.04), bev=.08, segs=4, uvfn=cuv),
          box('screenbezel', .6, .04, .28, black, TR(0, -.105, .12), bev=.015)]
    hubm = join(sp, 'Spokes')
    scr = box('Screen', .52, .02, .2, screen, TR(0, -.13, .12), bev=0, uvfn=lambda co: (co.x / .52 + .5, co.z / .2 + .5))
    # shift light: 9 LED con materiali separati, animati dal sito
    leds = []
    for i in range(9):
        x = -.32 + i * .08
        m = mat('LED%d' % i, '#050608', 0, .3, emit='#000000', es=1.0)
        leds.append(box('LED%d' % i, .055, .03, .035, m, TR(x, -.1, .3 - (x * x) * .25), bev=.006, segs=2))
    # pulsanti
    btn = []

    def button(name, x, z, r, cap, glow=False):
        ring = lathe(name + '_ring', [(r * .9, 0), (r * 1.25, 0), (r * 1.3, .02), (r * 1.25, .035), (r * 1.05, .035), (r * 1.0, .02)], chrome, seg=40, xf=TR(x, -.1, z) @ RX(90))
        c = lathe(name, [(0, 0), (r, 0), (r, .03), (r * .92, .045), (0, .05)], cap, seg=40, xf=TR(x, -.1, z) @ RX(90))
        btn.append(ring)
        return c
    btn.append(button('b1', -.38, -.04, .045, mat('CapRosso', '#c4161c', 0, .35)))
    btn.append(button('b2', -.38, -.17, .045, mat('CapGiallo', '#e8b400', 0, .35)))
    btn.append(button('b3', -.38, -.30, .045, mat('CapBianco', '#e8eaee', 0, .35)))
    btn.append(button('b4', .38, -.04, .045, black))
    lb = button('LaunchBtn', .36, -.24, .08, launch)
    # manopole zigrinate sulla razza bassa
    for i, x in enumerate((-.085, .085)):
        btn.append(lathe('knob%d' % i, [(0, 0), (.06, 0), (.065, .01), (.065, .07), (.055, .085), (0, .09)], alu, seg=48, rip=(24, .06), xf=TR(x, -.06, -.6) @ RX(90)))
    btns = join(btn, 'Buttons')
    # paddle del cambio + attacco rapido
    back = [box('paddleL', .5, .035, .26, alu, TR(-.66, .24, .02) @ RY(8), bev=.03),
            box('paddleR', .5, .035, .26, alu, TR(.66, .24, .02) @ RY(-8), bev=.03),
            lathe('qr', [(0, 0), (.24, 0), (.26, .03), (.26, .16), (.22, .18), (.22, .45), (.16, .5), (0, .5)], chrome, seg=64, xf=TR(0, .06, -.05) @ RX(-90)),
            lathe('qrring', [(.225, .2), (.245, .2), (.245, .32), (.225, .32)], blue, seg=64, xf=TR(0, .06, -.05) @ RX(-90))]
    join(back, 'Back')
    export('wheel.glb')
    if PREV:
        preview('wheel', (1.8, -5.6, 1.4), (0, 0, -.05), 32)


# ================================================================= anteprime
def grad_img(name, stops, w=256):
    def f(x, y):
        t = x / (w - 1)
        for i in range(len(stops) - 1):
            a, ca = stops[i]
            b, cb = stops[i + 1]
            if a <= t <= b:
                k = (t - a) / (b - a)
                return tuple(ca[j] + (cb[j] - ca[j]) * k for j in range(3))
        return stops[-1][1]
    return image(name, w, 4, f)


def hexrgb(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))


# ================================================================= CHIP (Launch Control 2.0)
def build_chip():
    """chip nero a strati con profili luminosi rosa-viola-azzurro, tacca a mezzaluna e piedini;
    sul coperchio una zona 'ChipLogo' dove il sito applica il logo dell'Agenzia"""
    wipe()
    gimg = grad_img('chipglow', [(0, hexrgb('#ff3fd8')), (.35, hexrgb('#a24bff')), (.65, hexrgb('#3b6bff')), (1, hexrgb('#22e3ff'))])
    black = mat('ChipNero', '#121318', .2, .42, coat=.3)
    top = mat('ChipTop', '#1b1d24', .25, .3, coat=.8, coat_r=.08)
    glow = mat('ChipGlow', '#ffffff', 0, .3, emit='#ffffff', es=2.5, img=gimg)
    m = glow.node_tree.nodes
    tex = next(n for n in m if n.type == 'TEX_IMAGE')
    b = next(n for n in m if n.type == 'BSDF_PRINCIPLED')
    glow.node_tree.links.new(tex.outputs['Color'], b.inputs['Emission Color'])
    pin = mat('ChipPin', '#c9ced8', 1, .22)
    chrome = mat('Cromo', '#f2f4f8', 1, .08)
    logo = mat('ChipLogo', '#ffffff', 0, .35)

    def guv(sx):
        return lambda co: (co.x / sx + .5, .5)
    body = [box('base', 2.6, 2.0, .3, black, TR(0, 0, .15), bev=.03),
            box('mid', 2.5, 1.92, .12, black, TR(0, 0, .42), bev=.02),
            box('top', 2.4, 1.85, .22, top, TR(0, 0, .6), bev=.07, segs=4)]
    join(body, 'Chip')
    join([box('g1', 2.66, 2.06, .05, glow, TR(0, 0, .325), bev=.012, segs=2, uvfn=guv(2.66)),
          box('g2', 2.55, 1.97, .04, glow, TR(0, 0, .5), bev=.01, segs=2, uvfn=guv(2.55))], 'ChipGlowStrips')
    # tacca a mezzaluna sul lato destro, con arco luminoso e arco cromato
    arc = []
    for nm, R, r, mt, n in (('arcGlow', .5, .028, glow, 0), ('arcChrome', .43, .022, chrome, 1)):
        rings = []
        for i in range(41):
            a = math.pi / 2 + math.pi * i / 40
            u = Vector((math.cos(a), math.sin(a), 0))
            rings.append((Vector((1.2, 0, .715)) + u * R, u, Vector((0, 0, 1)), r, r))
        arc.append(tube(nm, rings, mt, seg=12, uv=(lambda i, k: (i / 40, .5)) if n == 0 else None))
    fan = [(1.2, 0, .717)] + [(1.2 + .47 * math.cos(math.pi / 2 + math.pi * i / 40), .47 * math.sin(math.pi / 2 + math.pi * i / 40), .717) for i in range(41)]
    arc.append(mk('notch', fan, [(0, i, i + 1) for i in range(1, 41)], black, sharp=0))
    join(arc, 'ChipArc')
    # piedini piegati, 4 per lato
    legs = []
    for sy in (-1, 1):
        for x in (-.9, -.3, .3, .9):
            path = [(0, .92, .16), (0, 1.12, .16), (0, 1.2, .1), (0, 1.24, -.28), (0, 1.3, -.36), (0, 1.42, -.38)]
            rings = []
            for i, p in enumerate(path):
                c = Vector((x, p[1] * sy, p[2]))
                nx = path[min(i + 1, len(path) - 1)]
                pv = path[max(i - 1, 0)]
                T = Vector((0, (nx[1] - pv[1]) * sy, nx[2] - pv[2])).normalized()
                u = Vector((1, 0, 0))
                rings.append((c, u, T.cross(u).normalized(), .085, .022))
            legs.append(tube('leg', rings, pin, seg=8, sharp=40))
    join(legs, 'ChipPins')
    s = .62
    v =[(-.35 - s, -s, .745), (-.35 + s, -s, .745), (-.35 + s, s, .745), (-.35 - s, s, .745)]
    mk('ChipLogo', v, [(0, 1, 2, 3)], logo, uvs=[(0, 0), (1, 0), (1, 1), (0, 1)], sharp=0)
    export('chip.glb')
    if PREV:
        preview('chip', (2.4, -5.0, 3.8), (0, 0, .2), 40)


# ================================================================= GARAGE
def noise_img(name, S, octs, base, contrast, joint=True, tint=(1, 1, 1.04)):
    import random
    grids = []
    for g, a in octs:
        random.seed(g * 7 + 1)
        grids.append(([[random.random() for _ in range(g)] for _ in range(g)], g, a))

    def f(x, y):
        v = 0.
        for grid, g, a in grids:
            fx, fy = x / S * g, y / S * g
            ix, iy = int(fx), int(fy)
            tx, ty = fx - ix, fy - iy
            tx, ty = tx * tx * (3 - 2 * tx), ty * ty * (3 - 2 * ty)
            x0, x1, y0, y1 = ix % g, (ix + 1) % g, iy % g, (iy + 1) % g
            top = grid[y0][x0] * (1 - tx) + grid[y0][x1] * tx
            bot = grid[y1][x0] * (1 - tx) + grid[y1][x1] * tx
            v += (top * (1 - ty) + bot * ty) * a
        c = base + contrast * (v - .5)
        if joint and (x < 3 or y < 3):
            c *= .45
        return (c * tint[0], c * tint[1], c * tint[2])
    return image(name, S, S, f)


def corrugated(name, L, H, mats, xf, period=.22, amp=.03):
    n = int(L / period * 4)
    verts, faces = [], []
    for i in range(n + 1):
        u = L * i / n
        w = amp * math.sin(TAU * u / period)
        for j in range(2):
            verts.append((u - L / 2, w, H * j))
    for i in range(n):
        a = i * 2
        faces.append((a, a + 2, a + 3, a + 1))
    return mk(name, verts, faces, mats, sharp=0, xf=xf)


def plane(name, x0, x1, y0, y1, z, mats, down=False, uvs=None):
    v = [(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)]
    f = [(0, 3, 2, 1)] if down else [(0, 1, 2, 3)]
    return mk(name, v, f, mats, uvs=uvs, sharp=0)


def build_garage():
    """officina industriale in penombra (unita' = metri, pavimento a z=0, ingresso verso -Y).
    Lunga 64 m: nel sito la camera la percorre man mano che si scorre la pagina.
    Tutto viene unito per materiale (poche chiamate di disegno = sito fluido)."""
    wipe()
    font = load_font()
    X, Y0, Y1, H = 11, -8, 56, 7

    # ---------- texture ----------
    def floor_f():
        import random
        random.seed(7)
        stains = [(random.uniform(0, 512), random.uniform(0, 512), random.uniform(18, 70), random.uniform(.25, .6)) for _ in range(9)]
        base = noise_img('tmp_c', 512, [(4, .55), (16, .25), (64, .14), (256, .08)], .2, .22)
        px = list(base.pixels)
        bpy.data.images.remove(base)

        def f(x, y):
            i = (y * 512 + x) * 4
            c = px[i]
            for sx, sy, r, k in stains:
                d = math.hypot(x - sx, y - sy) / r
                if d < 1:
                    c *= 1 - k * (1 - d * d) * .8
            return (c, c, c * 1.04)
        return image('cemento', 512, 512, f)
    conc = floor_f()
    # ruvidezza: zone lucide e pozzanghere (riflessi piu' nitidi)
    def rough_f(x, y):
        r = .3 + .28 * (.5 + .5 * math.sin(x * .09 + math.sin(y * .05) * 2) * math.sin(y * .07))
        for px_, py_, rr in ((30, 40, 14), (90, 100, 10), (64, 20, 8), (110, 60, 12)):
            d = math.hypot(x - px_, y - py_) / rr
            if d < 1: r = min(r, .06 + .3 * d * d)
        return (1, r, 0)
    rough = image('ruvidezza', 128, 128, rough_f)
    try:
        rough.colorspace_settings.name = 'Non-Color'
    except Exception:
        pass
    haz = image('hazard', 128, 32, lambda x, y: (.85, .65, .05) if ((x + y) // 16) % 2 else (.04, .04, .05))
    n_fab = normal_img('n_telo', 128, [(8, .5), (24, .3), (64, .2)], strength=4, seed=21)

    floor = mat('G_Pavimento', '#ffffff', 0, .4, coat=.35, coat_r=.2, img=conc)
    nt = floor.node_tree
    b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    tr = nt.nodes.new('ShaderNodeTexImage'); tr.image = rough
    sep = nt.nodes.new('ShaderNodeSeparateColor')
    nt.links.new(tr.outputs['Color'], sep.inputs[0])
    nt.links.new(sep.outputs[1], b.inputs['Roughness'])
    wallm = mat('G_Lamiera', '#363a42', .6, .48)
    paintw = mat('G_Muro', '#24262b', 0, .85)
    stripe = mat('G_StrisciaBlu', '#1238a8', .1, .5)
    steel = mat('G_Acciaio', '#2b2e35', .8, .42)
    steel_l = mat('G_AcciaioChiaro', '#5d636d', .9, .35)
    hazm = mat('G_Hazard', '#ffffff', 0, .6, img=haz)
    white = mat('G_LuceBianca', '#ffffff', 0, .3, emit='#e6eeff', es=7)
    warm = mat('G_LuceCalda', '#ffffff', 0, .3, emit='#ffd9a8', es=6)
    neon = mat('G_NeonBlu', '#1f6bff', 0, .3, emit='#2f6bff', es=10)
    win = mat('G_Finestra', '#0a1430', .2, .1, emit='#1a3a7a', es=.6)
    exitm = mat('G_Uscita', '#00aa33', 0, .3, emit='#16ff7a', es=3)
    shade_m = mat('G_Paralume', '#1b2a26', .5, .45)
    blackp = mat('G_VerniceNera', '#0d0e12', .4, .28, coat=.8)
    bluep = mat('G_VerniceBlu', '#123aa8', .4, .35, coat=.5)
    chrome = mat('G_Cromo', '#d8dde6', 1, .15)
    rubber = mat('G_Gomma', '#101012', 0, .8)
    wood = mat('G_Banco', '#2a2522', 0, .7)
    peg = mat('G_Pannello', '#202329', .2, .6)
    lines = mat('G_Strisce', '#c9ced9', 0, .6)
    yel = mat('G_GialloPav', '#c99a12', 0, .6)
    cover = mat_n('G_Telo', '#2c3442', 0, .9, n_fab, .9)
    card = mat('G_Cartone', '#8a6a43', 0, .85)
    red = mat('G_Rosso', '#a3150f', .3, .35, coat=.6)
    orange = mat('G_Arancio', '#e2560e', 0, .5)
    logo = mat('G_Logo', '#ffffff', 0, .4)

    P = []          # tutti i pezzi (poi uniti per materiale)
    # ---------- pavimento, soffitto, pareti ----------
    fl = plane('Floor', -X, X, Y0, Y1, 0, floor, uvs=[(-X / 3, Y0 / 3), (X / 3, Y0 / 3), (X / 3, Y1 / 3), (-X / 3, Y1 / 3)])
    P.append(plane('Ceiling', -X, X, Y0, Y1, H, steel, down=True))
    L, YC = Y1 - Y0, (Y0 + Y1) / 2
    P.append(corrugated('wallL', L, H - 2.4, wallm, TR(-X, YC, 2.4) @ RZ(90)))
    P.append(corrugated('wallR', L, H - 2.4, wallm, TR(X, YC, 2.4) @ RZ(-90)))
    P.append(corrugated('wallB', 2 * X, H, wallm, TR(0, Y1, 0)))
    for sx in (-1, 1):
        P.append(box('lower', .25, L, 2.4, paintw, TR(sx * (X - .12), YC, 1.2), bev=0))
        P.append(box('band', .02, L, .35, stripe, TR(sx * (X - .26), YC, 1.05), bev=0))
        P.append(box('neon', .05, L, .05, neon, TR(sx * (X - .3), YC, 2.6), bev=0))
        # finestre alte
        for y in range(-4, 54, 8):
            P.append(box('wframe', .12, 3.2, 1.3, steel, TR(sx * (X - .05), y + 2, 5.1), bev=0))
            P.append(box('wglass', .05, 3.0, 1.1, win, TR(sx * (X - .12), y + 2, 5.1), bev=0))
            P.append(box('wmull', .07, .06, 1.1, steel, TR(sx * (X - .14), y + 2, 5.1), bev=0))
    # ---------- colonne in acciaio a H + capriate ----------
    for y in range(0, 56, 8):
        for sx in (-1, 1):
            x = sx * (X - .7)
            P.append(box('flange1', .35, .04, H, steel_l, TR(x, y - .17, H / 2), bev=0))
            P.append(box('flange2', .35, .04, H, steel_l, TR(x, y + .17, H / 2), bev=0))
            P.append(box('web', .04, .34, H, steel_l, TR(x, y, H / 2), bev=0))
            P.append(box('base', .6, .6, .04, steel, TR(x, y, .02), bev=.005))
            P.append(box('hazc', .4, .4, .9, hazm, TR(x, y, .45), bev=.01, uvfn=lambda co: (co.x * 2 + co.y * 2, co.z * 1.25)))
        # capriata
        zb, zt = H - 1.1, H - .15
        P.append(box('chordB', 2 * X, .14, .16, steel, TR(0, y, zb), bev=0))
        P.append(box('chordT', 2 * X, .14, .16, steel, TR(0, y, zt), bev=0))
        n = 14
        for i in range(n):
            x0 = -X + 2 * X * i / n
            x1 = -X + 2 * X * (i + 1) / n
            za, zb2 = (zb, zt) if i % 2 == 0 else (zt, zb)
            ln = math.hypot(x1 - x0, zb2 - za)
            ang = math.atan2(zb2 - za, x1 - x0)
            P.append(box('webd', ln, .08, .08, steel, TR((x0 + x1) / 2, y, (za + zb2) / 2) @ RY(-math.degrees(ang)), bev=0))
    for x in (-7, -3.5, 0, 3.5, 7):
        P.append(box('purlin', .12, L, .14, steel, TR(x, YC, H - .25), bev=0))
    # ---------- lampade industriali sospese + strisce LED ----------
    for y in range(4, 56, 8):
        for x in (-5.5, 0, 5.5):
            z = H - 2.2
            P.append(box('cable', .015, .015, 1.2, steel, TR(x, y, z + .9), bev=0))
            P.append(lathe('shade', [(.06, .35), (.1, .33), (.45, .02), (.47, 0), (.44, 0), (.08, .3), (.05, .32)], shade_m, seg=32, xf=TR(x, y, z)))
            on = (x == 0) or (y % 16 == 4)
            P.append(lathe('bulb', [(0, .05), (.16, .05), (.12, .2), (0, .22)], warm if on else shade_m, seg=20, xf=TR(x, y, z)))
        P.append(box('led', 6, .12, .04, white, TR(0, y + 4, H - 1.0), bev=0))
    # ---------- fondo: saracinesca, porta d'uscita, insegna ----------
    for i in range(22):
        P.append(box('slat', 8.2, .12, .22, steel_l, TR(-2, Y1 - .2, .2 + i * .23), bev=.01))
    P.append(box('doorframeL', .3, .4, 5.3, steel, TR(-6.25, Y1 - .25, 2.65), bev=.02))
    P.append(box('doorframeR', .3, .4, 5.3, steel, TR(2.25, Y1 - .25, 2.65), bev=.02))
    P.append(box('doorbox', 8.8, .7, .7, steel, TR(-2, Y1 - .4, 5.4), bev=.03))
    P.append(box('pdoor', 1.1, .08, 2.2, steel_l, TR(5.5, Y1 - .08, 1.1), bev=.02))
    P.append(box('exit', .6, .06, .2, exitm, TR(5.5, Y1 - .12, 2.5), bev=.01))
    P.append(box('logoback', 3.6, .08, 3.6, blackp, TR(6.8, Y1 - .1, 4.2), bev=.04))
    s = 1.6
    mk('Logo', [(6.8 - s, Y1 - .16, 4.2 - s), (6.8 + s, Y1 - .16, 4.2 - s), (6.8 + s, Y1 - .16, 4.2 + s), (6.8 - s, Y1 - .16, 4.2 + s)], [(0, 1, 2, 3)], logo,
       uvs=[(0, 0), (1, 0), (1, 1), (0, 1)], sharp=0)
    # ---------- arredo ----------

    def chest(x, y, rz):
        p = [box('c', 2.0, .6, .95, blackp, None, bev=.03), box('t', 2.0, .55, .5, blackp, None, bev=.03)]
        p[0].matrix_world = TR(x, y, .55) @ RZ(rz)
        p[1].matrix_world = TR(x, y, 1.28) @ RZ(rz) @ TR(0, .02, 0)
        for i in range(6):
            z = .2 + i * .14 if i < 5 else 1.2
            g = box('gap', 1.9, .02, .012, steel, None, bev=0)
            g.matrix_world = TR(x, y, z) @ RZ(rz) @ TR(0, -.305, 0)
            h = box('h', 1.2, .025, .02, chrome, None, bev=0)
            h.matrix_world = TR(x, y, z + .06) @ RZ(rz) @ TR(0, -.32, 0)
            p += [g, h]
        return p
    P += chest(X - .9, 5, -90) + chest(X - .9, 7.3, -90) + chest(-X + .9, 30, 90)

    def tire(x, y, z, rot=None):
        xf = TR(x, y, z) @ (rot or Matrix())
        return lathe('tire', [(.22, .02), (.26, 0), (.32, 0), (.345, .03), (.35, .12), (.345, .21), (.32, .24), (.26, .24), (.22, .22), (.22, .02)],
                     rubber, seg=40, rip=(36, .012), xf=xf)
    for k, (x, y) in enumerate(((-X + .8, 14), (-X + .8, 14.8), (-X + 1.5, 14.4), (X - .8, 38), (X - .8, 38.8))):
        for i in range(4 if k != 2 else 2):
            P.append(tire(x, y, i * .245))
    # scaffali con gomme e scatoloni

    def rack(x, y, rz, tires=False):
        p = []
        for sxx in (-1.4, 1.4):
            for syy in (-.35, .35):
                o = box('up', .07, .07, 3, bluep, None, bev=0); o.matrix_world = TR(x, y, 1.5) @ RZ(rz) @ TR(sxx, syy, 0); p.append(o)
        for z in (.3, 1.2, 2.1, 2.95):
            o = box('sh', 2.9, .8, .05, steel_l, None, bev=0); o.matrix_world = TR(x, y, z) @ RZ(rz); p.append(o)
            if z < 2.9:
                if tires:
                    for i in range(4):
                        t = tire(0, 0, 0); t.matrix_world = TR(x, y, z + .37) @ RZ(rz) @ TR(-1.05 + i * .7, 0, 0) @ RX(90) @ TR(0, 0, -.12); p.append(t)
                else:
                    import random
                    random.seed(int(x * 10 + y + z * 3))
                    cx = -1.3
                    while cx < 1.2:
                        w = random.uniform(.35, .7); hh = random.uniform(.3, .75)
                        o = box('box', w, random.uniform(.45, .7), hh, card, None, bev=.01)
                        o.matrix_world = TR(x, y, z + .025 + hh / 2) @ RZ(rz) @ TR(cx + w / 2, 0, 0) @ RZ(random.uniform(-6, 6))
                        p.append(o); cx += w + .05
        return p
    P += rack(-X + .7, 22, 90, True) + rack(-X + .7, 26, 90) + rack(X - .7, 46, -90) + rack(X - .7, 50, -90, True)
    # banco con pannello forato
    P += [box('wbtop', 3.2, .8, .07, wood, TR(-6.2, Y1 - 1.2, .95), bev=.01), box('wbcab', 3.1, .7, .85, blackp, TR(-6.2, Y1 - 1.2, .45), bev=.02),
          box('peg', 3.2, .05, 1.3, peg, TR(-6.2, Y1 - .3, 1.75), bev=0), box('vise', .2, .25, .18, bluep, TR(-7.4, Y1 - 1.3, 1.08), bev=.02)]
    for i in range(7):
        P.append(box('tool', .05, .05, .35 + (i % 3) * .1, chrome, TR(-7.5 + i * .42, Y1 - .36, 1.8), bev=0))
    # auto coperte dal telo

    def covered_car(x, y, rz):
        p = []
        b1 = box('cbody', 4.5, 1.9, .9, cover, None, bev=.42, segs=6); b1.matrix_world = TR(x, y, .72) @ RZ(rz)
        b2 = box('ccab', 2.3, 1.6, .7, cover, None, bev=.33, segs=6); b2.matrix_world = TR(x, y, 1.25) @ RZ(rz) @ TR(-.25, 0, 0)
        p += [b1, b2]
        for wx in (-1.35, 1.35):
            for wy in (-.82, .82):
                w = lathe('cw', [(0, -.12), (.34, -.12), (.34, .12), (0, .12)], rubber, seg=24)
                w.matrix_world = TR(x, y, .34) @ RZ(rz) @ TR(wx, wy, 0) @ RX(90)
                p.append(w)
        return p
    P += covered_car(-6, 18, 8) + covered_car(6.2, 34, -6) + covered_car(-5.6, 44, 2)
    # compressore, fusti, estintori, coni, crick
    P += [lathe('tank', [(0, -.9), (.3, -.9), (.36, -.85), (.38, -.7), (.38, .7), (.36, .85), (.3, .9), (0, .9)], red, seg=32, xf=TR(X - 1, 26, .5) @ RX(90)),
          box('motor', .4, .5, .4, blackp, TR(X - 1, 25.6, 1.05), bev=.04)]
    for x, y in ((X - .7, 20), (X - .7, 20.7), (X - 1.3, 20.35)):
        P.append(lathe('drum', [(0, 0), (.29, 0), (.3, .02), (.3, .3), (.315, .31), (.3, .32), (.3, .6), (.315, .61), (.3, .62), (.3, .88), (.29, .9), (0, .9)],
                       bluep, seg=32, xf=TR(x, y, 0)))
    for y in (8, 24, 40):
        for sx in (-1, 1):
            P.append(lathe('ext', [(0, 0), (.09, 0), (.1, .05), (.1, .55), (.07, .62), (.03, .66), (0, .66)], red, seg=20, xf=TR(sx * (X - .5), y - .5, 1.0)))
    for x, y in ((-2.5, 12), (-2.1, 12.6), (3, 28)):
        P.append(lathe('cone', [(0, 0), (.22, 0), (.22, .03), (.16, .05), (.03, .6), (0, .6)], orange, seg=24, xf=TR(x, y, 0)))
    P += [box('jack', .35, 1.0, .18, red, TR(2.5, 9, .12), bev=.03), box('jackh', .04, 1.1, .04, steel, TR(2.5, 9.9, .5) @ RX(30), bev=0)]
    # ponte sollevatore
    for x in (-8.0, -4.6):
        P += [box('post', .35, .45, 3.6, bluep, TR(x, 30, 1.8), bev=.02), box('foot', .7, .8, .05, steel, TR(x, 30, .025), bev=.01)]
    P.append(box('beamTop', 3.8, .25, .25, bluep, TR(-6.3, 30, 3.65), bev=.02))
    # segnaletica a terra + scritta dipinta
    for y0 in (-6, 20, 40):
        P += [box('l1', .1, 7, .006, lines, TR(-3.4, y0 + 3.5, .003), bev=0), box('l2', .1, 7, .006, lines, TR(3.4, y0 + 3.5, .003), bev=0)]
    for sx in (-1, 1):
        P.append(box('walk', .12, L, .006, yel, TR(sx * 8.6, YC, .003), bev=0))
    P.append(text_mesh('floortext', "L'AGENZIA", 1.6, .002, lines, TR(0, 15, .004), font))

    # ---------- dettagli extra: canaline, condotto di ventilazione, scritta sulla parete, griglie a terra ----------
    for sx in (-1, 1):
        for z, r in ((3.55, .055), (3.75, .04)):
            P.append(lathe('conduit', [(r, 0), (r, L), (0, L)], steel_l, seg=12, xf=TR(sx * (X - .38), Y0, z) @ RX(-90)))
        for y in range(-6, 56, 4):
            P.append(box('clip', .14, .06, .32, steel, TR(sx * (X - .33), y, 3.65), bev=0))
    P.append(box('duct', 1.0, L, .7, steel_l, TR(-8.2, YC, H - 1.55), bev=.04, segs=2))
    for y in range(-6, 56, 6):
        P.append(box('ductband', 1.06, .08, .76, steel, TR(-8.2, y, H - 1.55), bev=.01))
        P.append(box('hanger', .03, .03, 1.2, steel, TR(-8.2, y, H - .6), bev=0))
    # scritta dipinta sulla parete sinistra (si legge dall'interno)
    wm = Matrix(((0, 0, 1, 0), (1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
    P.append(text_mesh('walltext', "L'AGENZIA  ·  PERFORMANCE DIVISION", .62, .004, lines, TR(-X + .27, 22, 1.75) @ wm, font))
    P.append(text_mesh('walltext2', "AREA 02  //  ANTILAG", .4, .004, yel, TR(-X + .27, 40, 1.75) @ wm, font))
    for y in range(-4, 54, 10):
        P.append(box('grate', .5, 2.2, .012, steel, TR(0, y, .006), bev=0))

    # ---------- tutto in un unico oggetto (una lightmap condivisa) ----------
    fl_obj = fl
    allp = [apply_mods(o) for o in P] + [fl_obj]
    G = join(allp, 'Garage')
    me = G.data
    if not me.uv_layers:
        me.uv_layers.new(name='UVMap')
    me.uv_layers[0].name = 'UVMap'
    lm = me.uv_layers.new(name='Lightmap')
    me.uv_layers.active = lm
    for o in bpy.context.scene.objects:
        o.select_set(False)
    G.select_set(True)
    bpy.context.view_layer.objects.active = G
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=.004, area_weight=0.0, correct_aspect=True, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    print('POLIGONI GARAGE', len(me.polygons))

    # ---------- luci per la cottura ----------
    sc = bpy.context.scene
    w = bpy.data.worlds.new('w'); w.color = (.004, .005, .009); sc.world = w

    def alight(name, loc, size, energy, col, size_y=None, rot=(0, 0, 0)):
        ld = bpy.data.lights.new(name, 'AREA')
        ld.energy = energy; ld.color = col
        if size_y:
            ld.shape = 'RECTANGLE'; ld.size = size; ld.size_y = size_y
        else:
            ld.shape = 'DISK'; ld.size = size
        lo = bpy.data.objects.new(name, ld); sc.collection.objects.link(lo)
        lo.location = loc; lo.rotation_euler = rot
        return lo
    for y in range(4, 56, 8):
        for x in (-5.5, 0, 5.5):
            if x == 0 or y % 16 == 4:
                alight('lamp', (x, y, H - 2.26), .7, 1300, (1, .86, .68))
        alight('led', (0, y + 4, H - 1.05), 6, 500, (.88, .93, 1), size_y=.14)
    for sx in (-1, 1):
        for y in range(-4, 56, 8):
            alight('neon', (sx * (X - .32), y + 2, 2.6), 7.5, 260, (.18, .4, 1), size_y=.06, rot=(0, math.radians(90 * sx), 0))
            alight('win', (sx * (X - .2), y + 2, 5.1), 3, 40, (.35, .5, 1), size_y=1.1, rot=(0, math.radians(90 * sx), 0))
    alight('logo', (6.8, Y1 - .6, 4.2), 3, 120, (.5, .7, 1), rot=(math.radians(90), 0, 0))

    # ---------- cottura (GPU se disponibile) ----------
    sc.render.engine = 'CYCLES'
    try:
        prefs = bpy.context.preferences.addons['cycles'].preferences
        for dev in ('OPTIX', 'CUDA', 'HIP', 'METAL', 'ONEAPI'):
            try:
                prefs.compute_device_type = dev
                prefs.get_devices()
                if any(d.type == dev for d in prefs.devices):
                    for d in prefs.devices:
                        d.use = True
                    sc.cycles.device = 'GPU'
                    print('BAKE SU', dev)
                    break
            except Exception:
                pass
    except Exception as e:
        print('GPU non disponibile', e)
    sc.cycles.samples = int(os.environ.get('LM_SAMPLES', '160'))
    S = int(os.environ.get('LM_SIZE', '2048'))
    img = bpy.data.images.new('lightmap', S, S, float_buffer=True)
    for m in me.materials:
        nt = m.node_tree
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = img
        for n in nt.nodes:
            n.select = False
        t.select = True; nt.nodes.active = t
    import time
    t0 = time.time()
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=8, use_clear=True, target='IMAGE_TEXTURES')
    print('BAKE secondi', round(time.time() - t0, 1))
    # i nodi di cottura non devono finire nel GLB
    for m in me.materials:
        for n in list(m.node_tree.nodes):
            if n.type == 'TEX_IMAGE' and n.image == img:
                m.node_tree.nodes.remove(n)
    for o in [o for o in sc.objects if o.type == 'LIGHT']:
        bpy.data.objects.remove(o, do_unlink=True)

    # ---------- ammorbidisci il rumore, normalizza, salva in JPEG sRGB ----------
    import numpy as np, json
    px = np.array(img.pixels[:], dtype=np.float32).reshape(S, S, 4)
    rgb = px[..., :3]
    for _ in range(3):
        rgb = (rgb * 2 + np.roll(rgb, 1, 0) + np.roll(rgb, -1, 0) + np.roll(rgb, 1, 1) + np.roll(rgb, -1, 1)) / 6
    lum = rgb.mean(-1)
    p = float(np.percentile(lum[lum > 1e-5], 99.3)) or 1.
    k = .92 / p
    rgb = np.clip(rgb * k, 0, 1)
    srgb = np.where(rgb <= .0031308, rgb * 12.92, 1.055 * np.power(rgb, 1 / 2.4) - .055)
    out = bpy.data.images.new('lm8', S, S)
    out.pixels = np.concatenate([srgb, np.ones((S, S, 1), np.float32)], -1).ravel().tolist()
    sc.render.image_settings.quality = 88
    path = os.path.join(OUT, 'garage_light.jpg')
    out.filepath_raw = path; out.file_format = 'JPEG'
    out.save()
    with open(os.path.join(OUT, 'garage_light.json'), 'w') as fjs:
        json.dump({'scale': 1 / k}, fjs)
    print('LIGHTMAP', path, os.path.getsize(path) // 1024, 'KB', 'scala', round(1 / k, 3))
    me.uv_layers.active = me.uv_layers[0]
    export('garage.glb')
    if PREV:
        preview('garage', (0, -7.5, 2.6), (0, 14, 1.6), 22)


def preview(name, cam, tgt, lens):
    sc = bpy.context.scene
    try:
        sc.render.engine = 'CYCLES'
        sc.cycles.samples = 48
        sc.cycles.device = 'CPU'
        try:
            sc.cycles.use_denoising = True
        except Exception:
            pass
    except Exception:
        pass
    sc.render.resolution_x, sc.render.resolution_y = 900, 680
    try:
        sc.view_settings.view_transform = 'AgX'
    except Exception:
        pass
    w = bpy.data.worlds.new('w')
    w.color = (0.004, 0.006, 0.012)
    sc.world = w
    cd = bpy.data.cameras.new('cam')
    cd.lens = lens
    co = bpy.data.objects.new('cam', cd)
    sc.collection.objects.link(co)
    co.location = cam
    co.rotation_euler = (Vector(tgt) - Vector(cam)).to_track_quat('-Z', 'Y').to_euler()
    sc.camera = co
    for nm, loc, en, col, size in (('key', (4, -4, 6), 900, (1, 1, 1), 4), ('rim', (-5, 4, 3), 1500, (.25, .45, 1), 3),
                                   ('fill', (-4, -5, -1), 300, (.6, .75, 1), 5), ('top', (0, 2, 8), 500, (1, 1, 1), 6)):
        ld = bpy.data.lights.new(nm, 'AREA')
        ld.energy = en
        ld.color = col
        ld.size = size
        lo = bpy.data.objects.new(nm, ld)
        sc.collection.objects.link(lo)
        lo.location = loc
        lo.rotation_euler = (Vector(tgt) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = os.path.join(PREV, name + '.png')
    bpy.ops.render.render(write_still=True)
    print('ANTEPRIMA', sc.render.filepath)


ONLY = [a.split('=', 1)[1] for a in ARGS if a.startswith('--only=')]
for nm, fn in (('turbo', build_turbo), ('nos', build_nos), ('chip', build_chip), ('garage', build_garage)):
    if not ONLY or nm in ONLY[0].split(','):
        fn()
print('FATTO')