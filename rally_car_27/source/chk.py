import sys;sys.path.insert(0,'/tmp/w')
import bpy,common as C,show,numpy as np
from mathutils import Vector
C.reset();bpy.ops.import_scene.gltf(filepath=sys.argv[1])
P=[o.matrix_world@Vector(b) for o in bpy.data.objects if o.type=='MESH' for b in o.bound_box]
print('LOG bbox',np.min(P,0).round(3),np.max(P,0).round(3));print('LOG objs',[(o.name,len(o.data.polygons)) for o in bpy.data.objects if o.type=='MESH']);print('LOG imgs',[(i.name,i.size[:]) for i in bpy.data.images])
show.stage();show.world();show.setup((960,540),12)
for k in sys.argv[2].split(','):
    show.cam(k);s=bpy.context.scene;s.camera=bpy.data.objects['CAM_'+k];s.render.filepath=f'/tmp/w/out/{sys.argv[3]}_{k}.png';bpy.ops.render.render(write_still=True)
