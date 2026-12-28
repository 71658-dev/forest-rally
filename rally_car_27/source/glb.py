import sys;sys.path.insert(0,'/tmp/w')
import bpy,numpy as np,time
from mathutils import Matrix
t0=time.time();log=lambda *a:print('LOG',round(time.time()-t0,1),*a,flush=True)
bpy.ops.wm.open_mainfile(filepath='/tmp/w/out/rally_car_27.blend')
S=bpy.context.scene;vl=bpy.context.view_layer
for o in list(bpy.data.collections['SHOWCASE'].objects): bpy.data.objects.remove(o)
def sel(obs,act=None):
    for o in vl.objects: o.select_set(False)
    for o in obs: o.select_set(True)
    vl.objects.active=act or obs[0]
# curves -> mesh, apply modifiers (one shared result per mesh where unmodified)
for o in list(bpy.data.objects):
    if o.type=='CURVE' or (o.type=='MESH' and o.modifiers):
        dg=bpy.context.evaluated_depsgraph_get();me=bpy.data.meshes.new_from_object(o.evaluated_get(dg));me.name=o.data.name+'_x'
        if o.type=='CURVE':
            n=bpy.data.objects.new(o.name+'_m',me);n.matrix_world=o.matrix_world
            for c in o.users_collection: c.objects.link(n)
            p=o.parent;bpy.data.objects.remove(o)
            if p: n.parent=p
        else: o.modifiers.clear();o.data=me
vl.update()
SPECIAL={'BODY_GLASS':((.02,.025,.025),.22,.02),'BODY_GLASS_SIDE':((.02,.025,.025),.34,.02),'BODY_LENS':((.02,.022,.025),.07,.02),'BODY_LENS_RED':((.55,.01,.01),.62,.05)}
S.render.engine='CYCLES';S.cycles.samples=4;S.cycles.use_denoising=False;S.render.threads_mode='FIXED';S.render.threads=4
bk=S.render.bake;bk.use_pass_direct=False;bk.use_pass_indirect=False;bk.use_pass_color=True;bk.margin=6;bk.use_clear=True
# flatten metals for DIFFUSE colour bake -> use emission of base colour instead
def base_sock(nt,node): return node.inputs['Base Color']
info={}
def to_emit(m,what):
    """rewire material so its surface emits blended base colour ('col') or roughness ('rough')"""
    nt=m.node_tree;n,L=nt.nodes,nt.links;out=[x for x in n if x.type=='OUTPUT_MATERIAL'][0];src=out.inputs[0].links[0].from_node
    def val(node):
        if node.type=='BSDF_PRINCIPLED':
            s=node.inputs['Base Color' if what=='col' else 'Roughness']
            if s.is_linked: return s.links[0].from_socket
            r=n.new('ShaderNodeRGB');v=s.default_value;r.outputs[0].default_value=tuple(v) if what=='col' else (v,v,v,1);return r.outputs[0]
        if node.type=='MIX_SHADER':
            a,b=[val(node.inputs[i].links[0].from_node) if node.inputs[i].is_linked else None for i in(1,2)]
            if a is None or b is None: return a or b
            x=n.new('ShaderNodeMix');x.data_type='RGBA';f=node.inputs[0]
            if f.is_linked: L.new(f.links[0].from_socket,x.inputs[0])
            else: x.inputs[0].default_value=f.default_value
            L.new(a,x.inputs[6]);L.new(b,x.inputs[7]);return x.outputs[2]
        if node.type=='GROUP' or 'Color' not in node.inputs: 
            r=n.new('ShaderNodeRGB');r.outputs[0].default_value=(.05,.05,.05,1) if what=='col' else (.6,.6,.6,1);return r.outputs[0]
        s=node.inputs['Color'];
        if s.is_linked: return s.links[0].from_socket
        r=n.new('ShaderNodeRGB');r.outputs[0].default_value=s.default_value;return r.outputs[0]
    v=val(src);e=n.new('ShaderNodeEmission');L.new(v,e.inputs[0]);old=out.inputs[0].links[0].from_socket;L.new(e.outputs[0],out.inputs[0]);return lambda:L.new(old,out.inputs[0])
# ---- originals' scalar props
for m in bpy.data.materials:
    if not m.node_tree: continue
    p=m.node_tree.nodes.get('BSDF_CLEAN') or next((x for x in m.node_tree.nodes if x.type=='BSDF_PRINCIPLED'),None)
    g=lambda k:p.inputs[k].default_value if p else 0
    info[m.name]=dict(rough=g('Roughness') if p and not p.inputs['Roughness'].is_linked else .6,metal=g('Metallic'),coat=g('Coat Weight'),es=g('Emission Strength') if p else 0,ec=tuple(g('Emission Color')) if p else (0,)*4,mud='DIRT' in m.node_tree.nodes)
# ---- 1. body group: planar atlas + 4K textures
PAINTY={'BODY_PAINT_WHITE','BODY_PAINT_ACCENT','BODY_PAINT_ORANGE','BODY_BLACK','BODY_WINDOW_FRAME','BODY_PLASTIC','BODY_VINYL_YELLOW','BODY_VINYL_NEON'}
SK=('Shell','Door_Front','Door_Rear','Hood','Tailgate','Bumper','GrilleFrame','Cowl','Windscreen_Frit','RearScreen_Frit','DoorHandle')
body=[o for o in bpy.data.objects if o.type=='MESH' and o.name.startswith('BODY_') and o.name[5:].startswith(SK)]
W,Hh=4096,4096
def atlas(o):
    me=o.data;n=len(me.vertices);v=np.empty(n*3);me.vertices.foreach_get('co',v);v=v.reshape(-1,3);nl=len(me.loops);li=np.empty(nl,int);me.loops.foreach_get('vertex_index',li)
    np_=len(me.polygons);pn=np.empty(np_*3);me.polygons.foreach_get('normal',pn);pn=pn.reshape(-1,3);lt=np.empty(np_,int);me.polygons.foreach_get('loop_total',lt);P=v[li];N=np.repeat(pn,lt,0)
    import field as Fd
    fc=np.add.reduceat(P,np.r_[0,np.cumsum(lt)[:-1]],0)/lt[:,None];g=Fd.grad(fc);g/=np.linalg.norm(g,axis=1)[:,None]+1e-9
    N=np.repeat(g,lt,0);fx=np.repeat(fc[:,0],lt);k=np.argmax(np.abs(N)*[1.,1.05,1.],1);uv=np.zeros((nl,2));x,y,z=P.T;s=1/4.30
    def put(q,u,w,u0,w0,f=1.): uv[q,0]=u[q]*s*f+u0;uv[q,1]=w[q]*s*f+w0
    put((k==1)&(N[:,1]<0),x+.92,z-.1,.005,.005);put((k==1)&(N[:,1]>=0),3.32-x,z-.1,.005,.320);put((k==2)&(N[:,2]>0),x+.92,y+.97,1.005,.005);put((k==2)&(N[:,2]<=0),x+.92,y+.97,1.005,.775,.49)
    f=(k==0)&(N[:,0]<0);e=(k==0)&(N[:,0]>=0);put(f&(fx<-.2),.97-y,z-.1,.005,.640);put(e&(fx>2.7),y+.97,z-.1,.475,.640);put(e&(fx<=2.7),y+.97,z-.1,1.005,.465);put(f&(fx>=-.2),.97-y,z-.1,1.475,.465)
    for l in list(me.uv_layers): me.uv_layers.remove(l)
    ul=me.uv_layers.new(name='UVMap');uv[:,0]/=2.02;ul.data.foreach_set('uv',uv.ravel())
sel(body);
for o in body:
    if o.data.users>1: o.data=o.data.copy()
    me=o.data;cn=np.empty(len(me.loops)*3)
    atlas(o)
bpy.ops.object.join();B=vl.objects.active;B.name='CAR_Body';log('body joined',len(B.data.polygons))
cimg=bpy.data.images.new('body_basecolor',8192,4096);rimg=bpy.data.images.new('body_rough',8192,4096);rimg.colorspace_settings.name='Non-Color'
def bake_img(im,what):
    und=[]
    for m in {s.material for s in B.material_slots}:
        und.append(to_emit(m,what));t=m.node_tree.nodes.new('ShaderNodeTexImage');t.image=im;m.node_tree.nodes.active=t
    sel([B]);bpy.ops.object.bake(type='EMIT',use_clear=True,margin=6,target='IMAGE_TEXTURES')
    for u in und: u()
bake_img(cimg,'col');log('col');bake_img(rimg,'rough');log('rough')
# glTF wants metallic-roughness packed: G=rough, B=metal(0)
r=np.empty(8192*4096*4,np.float32);rimg.pixels.foreach_get(r);r[0::4]=1;r[2::4]=0;rimg.pixels.foreach_set(r);del r
for im,f in((cimg,'body_basecolor'),(rimg,'body_orm')):
    im.filepath_raw=f'/tmp/w/out/{f}.jpg';im.file_format='JPEG';S.render.image_settings.quality=92;im.save()
import bmesh
for me in {o.data for o in bpy.data.objects if o.type=='MESH' and any(k in o.name for k in('splitter','skirt_L','skirt_R','diffuser','mudflap'))}:
    b_=bmesh.new();b_.from_mesh(me)
    for _ in range(6):
        e=[x for x in b_.edges if x.calc_length()>.016]
        if not e or len(b_.faces)>90000: break
        bmesh.ops.subdivide_edges(b_,edges=e,cuts=1);bmesh.ops.triangulate(b_,faces=[f for f in b_.faces if len(f.verts)>4])
    b_.to_mesh(me);b_.free();log('subd',me.name,len(me.polygons))
# ---- 2. everything else: vertex colours, one bake per unique mesh
done=set();rest=[]
for o in bpy.data.objects:
    if o.type=='MESH' and o is not B and o.data not in done: done.add(o.data);rest.append(o)
EX=set(SPECIAL)|{m.name for m in bpy.data.materials if info.get(m.name,{}).get('es',0)>0}
und=[]
usedm={s.material for o in rest for s in o.material_slots if s.material}
for m in usedm: und.append(to_emit(m,'col'))
def flat(o): 
    return not any(s.material and (any(l.to_node.type in('BSDF_PRINCIPLED','EMISSION') and l.to_socket.name in('Base Color','Color') for l in s.material.node_tree.links)) for s in o.material_slots)
for o in rest:
    a=o.data.color_attributes
    for c in list(a): a.remove(c)
    c=a.new('Col','BYTE_COLOR','CORNER');a.active_color=c;a.render_color_index=0
for i in range(0,len(rest),1):
    pass
sel(rest);log('vcol start',len(rest));
for o in bpy.data.objects: o.hide_render=True
for o in rest:
    o.hide_render=False;sel([o]);bpy.ops.object.bake(type='EMIT',target='VERTEX_COLORS');o.hide_render=True
for o in bpy.data.objects: o.hide_render=False
log('vcol done')
for u in und:u()
# ---- 3. exportable materials
def fresh(m):
    i=info[m.name];nt=m.node_tree;nt.nodes.clear();n=nt.nodes;b=n.new('ShaderNodeBsdfPrincipled');o=n.new('ShaderNodeOutputMaterial');nt.links.new(b.outputs[0],o.inputs[0])
    if m.name in SPECIAL:
        c,a,r=SPECIAL[m.name];b.inputs['Base Color'].default_value=(*c,1);b.inputs['Alpha'].default_value=a;b.inputs['Roughness'].default_value=r;m.surface_render_method='BLENDED';return
    b.inputs['Metallic'].default_value=i['metal'] if not i['mud'] else i['metal']*.6;b.inputs['Roughness'].default_value=min(1,i['rough']+(.15 if i['mud'] else 0));b.inputs['Coat Weight'].default_value=0
    v=n.new('ShaderNodeVertexColor');v.layer_name='Col';nt.links.new(v.outputs[0],b.inputs['Base Color'])
    if i['es']>0: b.inputs['Emission Color'].default_value=i['ec'];b.inputs['Emission Strength'].default_value=min(i['es'],5)
for m in usedm: fresh(m)
bm=bpy.data.materials.new('CAR_BODY_PAINT');bm.use_nodes=True;n=bm.node_tree.nodes;L=bm.node_tree.links;b=n['Principled BSDF']
def tx(f,nc):
    t=n.new('ShaderNodeTexImage');t.image=bpy.data.images.load(f'/tmp/w/out/{f}.jpg');t.image.colorspace_settings.name='Non-Color' if nc else 'sRGB';return t
c=tx('body_basecolor',0);o_=tx('body_orm',1);sp=n.new('ShaderNodeSeparateColor');L.new(c.outputs[0],b.inputs['Base Color']);L.new(o_.outputs[0],sp.inputs[0]);L.new(sp.outputs[1],b.inputs['Roughness']);L.new(sp.outputs[2],b.inputs['Metallic'])
b.inputs['Coat Weight'].default_value=.6;b.inputs['Coat Roughness'].default_value=.08
B.data.materials.clear();B.data.materials.append(bm);B.data.polygons.foreach_set('material_index',np.zeros(len(B.data.polygons),np.int32))
# ---- 4. merge the static loose parts so the file has few draw calls; wheels stay separate & named
def merge(name,test):
    obs=[o for o in bpy.data.objects if o.type=='MESH' and o is not B and test(o)]
    for o in obs:
        if o.data.users>1: o.data=o.data.copy()
    act=max(obs,key=lambda o:len(o.data.polygons));sel(obs,act);bpy.ops.object.join();vl.objects.active.name=name
gl=lambda o:any(s.material and s.material.name in SPECIAL for s in o.material_slots)
merge('CAR_Glass',lambda o:o.name.startswith('BODY_') and gl(o));merge('CAR_Details',lambda o:o.name.startswith('BODY_'));merge('CAR_Interior',lambda o:o.name.startswith('INTERIOR'));merge('CAR_Aero',lambda o:o.name.startswith('AERO'))
merge('CAR_Suspension',lambda o:o.name.startswith('WHEELS') and any(k in o.name for k in('_strut','_wishbone','_driveshaft','_trackrod','_mudflap')))
bpy.ops.wm.save_as_mainfile(filepath='/tmp/w/out/glb_src.blend',compress=False)
log('objects',[(o.name,o.type) for o in bpy.data.objects if o.type=='EMPTY' or o.type=='MESH'])
bpy.ops.export_scene.gltf(filepath='/tmp/w/out/rally_car_27.glb',export_format='GLB',export_yup=True,export_apply=False,export_animations=False,export_cameras=False,export_lights=False,export_vertex_color='MATERIAL',export_image_format='AUTO',export_materials='EXPORT')
log('exported')
