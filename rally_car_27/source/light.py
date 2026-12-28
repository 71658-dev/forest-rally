import sys;sys.path.insert(0,'/tmp/w')
import bpy,numpy as np
from atlas_fn import atlas
bpy.ops.wm.open_mainfile(filepath='/tmp/w/out/glb_src.blend')
R={'CAR_Interior':.16,'CAR_Aero':.24,'CAR_Suspension':.12,'CAR_Details':.40,'CAR_Glass':.35};W={'tyre':.16,'rim':.30,'brake_disc':.12,'caliper':.15,'upright':.12}
import body as Bd,field as Fd
Bd.H=.018;Bd.NOLIV=True;V,T,lab,col=Bd.build()
D=np.load('/tmp/w/out/body.npz');VV=[];NN=[];TT=[];n0=0
for labs in(['shell','quarter'],['door_f'],['door_r'],['hood'],['tailgate'],['fbumper'],['rbumper'],['gframe'],['cowl'],['wfrit'],['rfrit']):
    v,t=Bd.compact(V,T[np.isin(lab,labs)]) if labs!=['gframe'] else Bd.compact(D['V'],D['T'][D['lab']=='gframe']);v,n,t,_=Bd.rims(v,t,.016 if labs[0][1:]!='frit' else .004)
    for s in(1,-1): VV.append(v*[1,s,1]);NN.append(n*[1,s,1]);TT.append((t if s>0 else t[:,::-1])+n0);n0+=len(v)
B=bpy.data.objects['CAR_Body'];me0=B.data
k=len(me0.vertices);p=np.empty(k*3);me0.vertices.foreach_get('co',p);p=p.reshape(-1,3);tri=np.array([list(q.vertices)[:3] for q in me0.polygons]);c=p[tri].mean(1)
q=(c[:,0]>1.24)&(c[:,0]<1.47)&(c[:,2]>.78)&(c[:,2]<.86)&(np.abs(c[:,1])>.7);q[q]=Fd.F(c[q])>.0008;v,t=Bd.compact(p,tri[q]);VV.append(v);TT.append(t+n0)
fn=np.cross(v[t[:,1]]-v[t[:,0]],v[t[:,2]]-v[t[:,0]]);nn=np.zeros_like(v);[np.add.at(nn,t[:,i],fn) for i in range(3)];NN.append(nn)
v=np.concatenate(VV);n=np.concatenate(NN);t=np.concatenate(TT);me=bpy.data.meshes.new('CAR_Body_light');me.from_pydata(v.tolist(),[],t.tolist());me.polygons.foreach_set('use_smooth',[True]*len(t));B.data=me;atlas(B)
me.normals_split_custom_set_from_vertices((n/(np.linalg.norm(n,axis=1)[:,None]+1e-9)).tolist());me.materials.append(me0.materials[0]);print('LOG body tris',len(t))
seen={};vl=bpy.context.view_layer
for o in list(bpy.data.objects):
    if o.type!='MESH': continue
    r=R.get(o.name) or next((v for k,v in W.items() if o.name.endswith(k)),None)
    if not r: continue
    old=o.data
    if old in seen: o.data=seen[old];continue
    m=o.modifiers.new('d','DECIMATE');m.ratio=r;m.use_collapse_triangulate=True
    me=bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()));o.modifiers.clear();o.data=me;seen[old]=me
for i in bpy.data.images:
    if i.name.startswith('body_') and i.size[0]==8192: i.scale(4096,2048)
print('LOG tris',sum(sum(len(p.vertices)-2 for p in o.data.polygons) for o in bpy.data.objects if o.type=='MESH'))
bpy.ops.export_scene.gltf(filepath='/tmp/w/out/rally_car_27_light.glb',export_format='GLB',export_animations=False,export_vertex_color='MATERIAL',export_image_format='JPEG')
