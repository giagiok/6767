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


# ------------------------------------------------------------------ utilità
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
    kw = dict(filepath=path, export_format='GLB', export_apply=True, export_yup=True)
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


def build_turbo():
    wipe()
    alu = mat('AlluminioFuso', '#b9bec7', 1, .36)
    polish = mat('AlluminioLucido', '#e9ecf1', 1, .12)
    iron = mat('GhisaTurbina', '#3a3735', .85, .55)
    chra = mat('Ghisa', '#55575c', .8, .48)
    chrome = mat('Cromo', '#f2f4f8', 1, .06)
    blue = mat('AnodizzatoBlu', '#1647d8', .9, .28, coat=.4)
    heat = mat('TitanioTermico', '#ffffff', 1, .22, img=heat_img())
    dark = mat('InternoScuro', '#0b0c10', .5, .6)
    bolt = mat('Bulloneria', '#8d9098', 1, .3)

    groups = {}
    # girante del compressore + dado
    groups['CompWheel'] = wheel_blades('cw_', polish) + [hexnut('cw_nut', .085, .16, chrome, TR(0, 0, .62))]
    # coperchio del compressore: bocca di aspirazione + profilo della chiocciola
    shr = [bez(*SHR, i / 16) for i in range(17)]
    cover = [(1.32, -.05), (1.2, .18), (1.0, .36), (.86, .5), (.8, .62), (.79, .98), (.85, 1.0), (.86, 1.08), (.8, 1.1),
             (.79, 1.2), (.76, 1.25), (.7, 1.27), (.65, 1.25), (.63, 1.18), (.63, .62)] + [(r + .025, z + .025) for r, z in shr] + [(1.12, -.1)]
    comp = [lathe('cc_cover', cover, alu, seg=112),
            tube('cc_volute', volute_rings(1.15, .14, .44, TAU * .93, -.22, 120, out_len=1.15, out_steps=8), alu, seg=44)]
    # bulloni sul bordo della chiocciola
    for i in range(6):
        a = TAU * (i + .5) / 6
        comp.append(hexnut('cc_bolt%d' % i, .05, .06, bolt, TR(1.45 * math.cos(a), 1.45 * math.sin(a), -.42) @ RX(180)))
    groups['CompHousing'] = comp
    groups['Backplate'] = [lathe('bp', [(0, -.62), (1.5, -.62), (1.56, -.57), (1.56, -.45), (1.5, -.4), (1.2, -.38), (0, -.38)], alu, seg=96)]
    # cartuccia centrale con raccordi olio e acqua
    ch = [lathe('ch_body', [(0, -1.32), (.48, -1.32), (.55, -1.26), (.55, -1.12), (.6, -1.1), (.6, -1.04), (.55, -1.02), (.55, -.75), (.64, -.7), (.64, -.64), (0, -.64)], chra, seg=72)]
    ch.append(hexnut('ch_oilnut', .13, .12, bolt, TR(0, .5, -.98) @ RX(-90)))
    ch.append(lathe('ch_oil', [(.06, 0), (.065, .3), (.08, .32), (.08, .4), (.06, .42), (.04, .42), (.04, .0)], chrome, seg=32, xf=TR(0, .62, -.98) @ RX(-90)))
    ch.append(box('ch_drain', .5, .1, .34, chra, TR(0, -.6, -.98), bev=.03))
    for sx in (-1, 1):
        ch.append(hexnut('ch_drainbolt%d' % sx, .045, .05, bolt, TR(.17 * sx, -.65, -.98) @ RX(90)))
        ch.append(hexnut('ch_water%d' % sx, .1, .1, bolt, TR(.5 * sx, 0, -.98) @ RY(90 * sx)))
        ch.append(lathe('ch_waterfit%d' % sx, [(.05, 0), (.05, .22), (.065, .24), (.065, .3), (.035, .3), (.035, 0)], chrome, seg=24, xf=TR(.58 * sx, 0, -.98) @ RY(90 * sx)))
    groups['CHRA'] = ch
    # chiocciola della turbina (ghisa) + flangia di ingresso
    tv = volute_rings(.85, .4, .13, TAU * .9, -1.6, 100, start_len=1.0, start_steps=6)
    th = [tube('th_volute', tv, iron, seg=40),
          lathe('th_center', [(.42, -1.8), (.42, -2.3), (.47, -2.34), (.6, -2.34), (.64, -2.3), (.64, -2.2), (.56, -2.16), (.53, -2.0),
                              (.7, -1.9), (.9, -1.78), (1.0, -1.62), (.98, -1.45), (.85, -1.33), (.6, -1.28), (0, -1.27)], iron, seg=96),
          lathe('th_cap', [(0, -1.85), (.43, -1.85), (.43, -1.8), (0, -1.8)], dark, seg=48),
          box('th_flange', 1.2, .14, 1.1, iron, TR(1.25, -1.02, -1.6), bev=.04)]
    for i, (dx, dz) in enumerate(((-1, -1), (-1, 1), (1, -1), (1, 1))):
        th.append(hexnut('th_stud%d' % i, .06, .07, bolt, TR(1.25 + .44 * dx, -1.09, -1.6 + .4 * dz) @ RX(90)))
    groups['TurbineHousing'] = th
    groups['TurbineWheel'] = wheel_blades('tw_', chra, sc=.4, nb=6, xf=TR(0, 0, -2.02) @ RX(180))
    # downpipe in titanio con colorazione da calore + fascetta V-band
    dp = []
    rings = []
    N = 40
    for i in range(N + 1):
        f = i / N
        if f < .55:
            p = f / .55 * math.pi / 2
            c = Vector((1 - math.cos(p), 0, -2.3 - math.sin(p)))
            T = Vector((math.sin(p), 0, -math.cos(p)))
        else:
            c = Vector((1 + (f - .55) / .45 * .95, 0, -3.3))
            T = Vector((1, 0, 0))
        u = Vector((0, 1, 0))
        rings.append((c, u, T.cross(u).normalized(), .5, .5))
    dp.append(tube('dp_pipe', rings, heat, seg=48, uv=lambda i, k: (i / N, k)))
    dp.append(lathe('dp_tip', [(.53, 0), (.53, .34), (.51, .38), (.47, .38), (.45, .34), (.45, .02)], chrome, seg=64, xf=TR(1.92, 0, -3.3) @ RY(90)))
    dp.append(torus('dp_vband', .62, .06, chrome, TR(0, 0, -2.3)))
    dp.append(box('dp_vbolt', .1, .26, .12, chrome, TR(.68, 0, -2.3), bev=.02))
    groups['Downpipe'] = dp
    # attuatore della wastegate (blu anodizzato)
    act = [lathe('ac_can', [(0, 0), (.28, 0), (.36, .06), (.38, .14), (.42, .15), (.42, .19), (.38, .2), (.34, .3), (.2, .36), (0, .37)], blue, seg=72, xf=TR(-1.05, 1.2, -1.28)),
           lathe('ac_nip', [(.04, 0), (.04, .14), (.055, .16), (.04, .2), (.03, .2), (.03, 0)], chrome, seg=24, xf=TR(-1.05, 1.2, -.92)),
           lathe('ac_rod', [(.03, 0), (.03, .42), (0, .42)], chrome, seg=20, xf=TR(-1.05, 1.2, -1.7)),
           box('ac_arm', .12, .5, .08, polish, TR(-1.0, .98, -1.7) @ RZ(15), bev=.02),
           box('ac_brk', .1, .5, .42, alu, TR(-.95, 1.0, -.95) @ RZ(35), bev=.02)]
    groups['Actuator'] = act

    objs = {}
    for name, parts in groups.items():
        objs[name] = join(parts, name)
    empty('Exhaust', (2.3, 0, -3.3), objs['Downpipe'])
    empty('ExhaustDir', (3.3, 0, -3.3), objs['Downpipe'])
    export('turbo.glb')
    if PREV:
        preview('turbo', (4.6, 3.4, 6.2), (0, 0, -.9), 32)


# ================================================================= NOS
def build_nos():
    wipe()
    paint = mat('VernicePerlata', '#0b2fa8', .55, .2, coat=1, coat_r=.03)
    label = mat('Label', '#ffffff', 0, .45)
    alu = mat('AlluminioSpazzolato', '#c4c9d2', 1, .3)
    chrome = mat('Cromo', '#f2f4f8', 1, .06)
    blue = mat('AnodizzatoBlu', '#1647d8', .9, .28, coat=.4)
    black = mat('Nero', '#0d0e12', .3, .4)
    face = mat('GaugeFace', '#ffffff', 0, .35)
    glass = mat('Vetro', '#dfe8ff', 0, .02, alpha=.15)

    body = [lathe('body', [(0, -1.55), (.42, -1.55), (.52, -1.52), (.58, -1.45), (.6, -1.32), (.6, .78), (.58, .95), (.5, 1.1), (.38, 1.22),
                           (.24, 1.3), (.19, 1.34), (.18, 1.5), (0, 1.5)], paint, seg=112)]
    lab = lathe('Label', [(.6045, -.85), (.6045, .55)], label, seg=112, uv=True)
    parts = [join(body, 'Bottle'), lab]
    hw = []
    for z in (-1.05, .66):
        hw.append(lathe('band', [(.6, z - .07), (.626, z - .07), (.632, z - .05), (.632, z + .05), (.626, z + .07), (.6, z + .07)], alu, seg=96))
        hw.append(box('blk', .22, .16, .16, alu, TR(0, .68, z), bev=.02))
        hw.append(hexnut('bolt', .045, .05, chrome, TR(.11, .68, z) @ RY(90)))
        hw.append(hexnut('bolt', .045, .05, chrome, TR(-.11, .68, z) @ RY(-90)))
    parts.append(join(hw, 'Brackets'))
    v = [lathe('collar', [(.2, 1.46), (.225, 1.48), (.225, 1.52), (.215, 1.53), (.225, 1.54), (.225, 1.56), (.215, 1.57), (.225, 1.58), (.225, 1.6), (.2, 1.62)], chrome, seg=96, sharp=60),
         box('valvebody', .34, .3, .3, chrome, TR(0, 0, 1.76), bev=.05),
         lathe('stem', [(.06, 1.9), (.06, 2.05), (0, 2.05)], chrome, seg=32),
         lathe('gauge', [(0, 0), (.17, 0), (.18, .02), (.18, .08), (.165, .095), (.15, .09), (.15, .02), (0, .02)], chrome, seg=64, xf=TR(.34, -.1, 1.8) @ RX(90)),
         lathe('gstem', [(.04, 0), (.04, .2), (0, .2)], chrome, seg=20, xf=TR(.16, 0, 1.8) @ RY(90)),
         hexnut('an_hex', .1, .12, blue, TR(-.17, 0, 1.74) @ RY(-90)),
         lathe('an_fit', [(.06, 0), (.06, .32), (.08, .34), (.08, .42), (.05, .44), (.04, .44), (.04, 0)], blue, seg=32, xf=TR(-.27, 0, 1.74) @ RY(-90))]
    parts.append(join(v, 'Valve'))
    # volantino della valvola (blu anodizzato)
    hwheel = [torus('rim', .26, .035, blue, TR(0, 0, 2.06), sR=64, sr=14),
              lathe('hub', [(0, 2.0), (.08, 2.0), (.08, 2.1), (0, 2.1)], blue, seg=32)]
    for i in range(3):
        hwheel.append(box('spk', .48, .04, .035, blue, TR(0, 0, 2.06) @ RZ(i * 60), bev=.01))
    parts.append(join(hwheel, 'Handwheel'))
    gf = lathe('GaugeFace', [(0, .072), (.15, .072)], face, seg=48, xf=TR(.34, -.1, 1.8) @ RX(90))
    me = gf.data
    uvl = me.uv_layers.new(name='UVMap')
    for l in me.loops:
        co = me.vertices[l.vertex_index].co
        uvl.data[l.index].uv = (co.x / .3 + .5, co.y / .3 + .5)
    parts.append(gf)
    p = empty('Purge', (-.73, 0, 1.74))
    empty('PurgeDir', (-1.5, 0, 2.2))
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


build_turbo()
build_nos()
build_wheel()
print('FATTO')
