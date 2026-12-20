"""L'AGENZIA - Koenigsegg Agera per la sezione reclutamenti (models/agera.glb)
Uso:
  blender -b "Koenigsegg Agera.blend" -P blender/export_agera.py

- tiene solo carrozzeria, ruote e freni (via rig, sfondo, camera, widget)
- suddivisione 1 livello (il file usa 3 in render: 1,8 milioni di triangoli, troppi per il web)
- un solo oggetto, materiali Principled (il sito li sostituisce per nome)
- lunghezza reale 4,29 m, centrato, ruote a terra (z = 0), muso verso -Y come nell'originale
"""
import bpy, os, math
from mathutils import Vector, Matrix

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, '..', 'models', 'agera.glb'))
LEN = 4.29

keep = [o for o in bpy.context.scene.objects if o.type == 'MESH' and o.name.startswith('Koen')]
for o in list(bpy.context.scene.objects):
    if o not in keep:
        bpy.data.objects.remove(o, do_unlink=True)

dg = bpy.context.evaluated_depsgraph_get()
meshes = []
for o in keep:
    for m in o.modifiers:
        if m.type == 'SUBSURF':
            m.levels = 1; m.render_levels = 1
        elif m.type == 'ARMATURE':
            m.show_viewport = False
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=False)
    me.transform(o.matrix_world)
    meshes.append(me)
    bpy.data.objects.remove(o, do_unlink=True)

# un solo oggetto
objs = []
for me in meshes:
    ob = bpy.data.objects.new(me.name, me); bpy.context.scene.collection.objects.link(ob); objs.append(ob)
bpy.ops.object.select_all(action='DESELECT')
for ob in objs: ob.select_set(True)
bpy.context.view_layer.objects.active = objs[0]
bpy.ops.object.join()
car = bpy.context.view_layer.objects.active
car.name = 'Agera'

# scala, centro, a terra
me = car.data
xs = [v.co.x for v in me.vertices]; ys = [v.co.y for v in me.vertices]; zs = [v.co.z for v in me.vertices]
L = max(ys) - min(ys); k = LEN / L
c = Vector(((max(xs) + min(xs)) / 2, (max(ys) + min(ys)) / 2, min(zs)))
me.transform(Matrix.Diagonal((k, k, k, 1)) @ Matrix.Translation(-c))
for p in me.polygons: p.use_smooth = True
print('DIM', round((max(xs) - min(xs)) * k, 3), round(L * k, 3), round((max(zs) - min(zs)) * k, 3), 'tris', sum(len(p.vertices) - 2 for p in me.polygons))

# materiali: Principled semplici (il sito li rifinisce per nome)
LOOK = {'Car Texture': ((.02, .02, .022), .4, .08), 'Carbon1': ((.012, .012, .013), 0, .45), 'Carbon2': ((.035, .035, .037), 0, .45),
        'Carbon3': ((.012, .012, .013), 0, .5), 'Carbon4': ((0, 0, 0), 0, .5), 'Window Glass': ((.02, .025, .03), 0, .05),
        'Rear Lights': ((.6, .02, .02), 0, .15)}
for mt in me.materials:
    if not mt: continue
    col, met, rou = LOOK.get(mt.name, ((.2, .2, .2), 0, .5))
    mt.use_nodes = True
    nt = mt.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial'); bs = nt.nodes.new('ShaderNodeBsdfPrincipled')
    bs.inputs['Base Color'].default_value = (*col, 1); bs.inputs['Metallic'].default_value = met; bs.inputs['Roughness'].default_value = rou
    nt.links.new(bs.outputs['BSDF'], out.inputs['Surface'])

bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_apply=True, export_yup=True,
                          export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7,
                          export_draco_position_quantization=14, export_draco_normal_quantization=10)
print('ESPORTATO', OUT, os.path.getsize(OUT) // 1024, 'KB')
