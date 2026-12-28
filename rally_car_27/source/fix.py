for o in bpy.data.objects:                         # C-pillar liners: pull inside the skin
    if o.type=='MESH' and o.name.startswith('INTERIOR_') and any(k in o.name for k in('InnerSkin','Headliner','DoorCards','WindowNet','Cage','RollPadding','Dashboard')):
        if 'InnerSkin' in o.name:
            bm=bmesh.new();bm.from_mesh(o.data)
            for _ in range(5):
                e=[x for x in bm.edges if x.calc_length()>.05 and max(v.co.x for v in x.verts)>2.2 and max(v.co.z for v in x.verts)>.9]
                if not e: break
                bmesh.ops.subdivide_edges(bm,edges=e,cuts=1,use_grid_fill=True);bmesh.ops.triangulate(bm,faces=[q for q in bm.faces if len(q.verts)>4])
            bm.to_mesh(o.data);bm.free()
        M=o.matrix_world.copy();Mi=M.inverted();P=np.array([(M@v.co)[:] for v in o.data.vertices])
        for _ in range(5):
            f=F(P);b=(f>-.022)&(P[:,2]>.5)
            if not b.any(): break
            g=grad(P[b]);P[b]-=g/np.maximum(np.linalg.norm(g,axis=1),.3)[:,None]*(f[b]+.024)[:,None]
        for v,p in zip(o.data.vertices,P): v.co=Mi@Vector(p)

pp=[(-.52,.215),(-.52,-.215),(.135,.35),(.135,-.35)]
for o,(x,y) in zip(sorted((o for o in bpy.data.objects if o.name.startswith('AERO_bonnet_pin')),key=lambda o:o.name),pp):
    P=solve([(x,y,0)],2,1,1.5);n=grad(P)[0];o.location=P[0]-n*.001;o.rotation_euler=Vector(n).to_track_quat('Z','X').to_euler();print(o.name,o.dimensions[:])
bpy.context.view_layer.update()
for o in bpy.data.objects:
    if o.type=='MESH' and o.name.startswith(('INTERIOR','AERO')):
        P=np.array([(o.matrix_world@v.co)[:] for v in o.data.vertices]);f=F(P);b=f>.0
        if o.name.startswith('INTERIOR') and b.any(): print('OUT',o.name,b.sum(),P[b].min(0).round(2),P[b].max(0).round(2),f.max().round(3))
        if o.name.startswith('AERO') and f.min()>.003: print('FLOAT',o.name,f.min().round(3),P.mean(0).round(2))
