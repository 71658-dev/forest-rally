import sys;sys.path.insert(0,'/tmp/w')
import bpy,common as C,math,numpy as np
from mathutils import Vector
def stage():
    s=bpy.context.scene;col=bpy.data.collections.new('SHOWCASE');s.collection.children.link(col)
    n=300;L=48;g=np.linspace(-L/2,L/2,n);rng=np.random.default_rng(3)
    X,Y=np.meshgrid(g,g,indexing='ij');Z=.010*np.sin(X*.9+Y*.4)+.008*np.sin(Y*1.7-X*.3)
    r=np.hypot(X-1.2,Y);Z=Z*np.clip((r-2.8)/3,0,1)
    me=bpy.data.meshes.new('SHOW_Gravel');idx=lambda i,j:i*n+j
    I,J=np.meshgrid(np.arange(n-1),np.arange(n-1),indexing='ij');f=np.stack([idx(I,J),idx(I+1,J),idx(I+1,J+1),idx(I,J+1)],-1).reshape(-1,4)
    me.from_pydata(np.stack([X,Y,Z],-1).reshape(-1,3).tolist(),[],f.tolist());me.polygons.foreach_set('use_smooth',[True]*len(f))
    o=bpy.data.objects.new('SHOW_Gravel',me);col.objects.link(o)
    m=bpy.data.materials.new('SHOW_GRAVEL');m.use_nodes=True;N=m.node_tree.nodes;K=m.node_tree.links;b=N['Principled BSDF']
    ge=N.new('ShaderNodeNewGeometry');mp=N.new('ShaderNodeMapping');mp.inputs['Scale'].default_value=(1/3.93,)*3;mp.inputs['Rotation'].default_value[2]=1.5708;mp.inputs['Location'].default_value=(.495,.1,0);K.new(ge.outputs['Position'],mp.inputs[0])
    def t(nm,nc):
        q=N.new('ShaderNodeTexImage');q.image=C.img(nm,nc);K.new(mp.outputs[0],q.inputs[0]);return q
    a=t('road_gravel_albedo.png',False);ro=t('road_gravel_roughness.png',True);nm=t('road_gravel_normal.png',True)
    v=N.new('ShaderNodeTexNoise');v.inputs['Scale'].default_value=.6;K.new(ge.outputs['Position'],v.inputs[0]);mx=N.new('ShaderNodeMix');mx.data_type='RGBA';mx.blend_type='MULTIPLY';mx.inputs[0].default_value=.5;K.new(a.outputs[0],mx.inputs[6]);K.new(v.outputs[0],mx.inputs[7]);K.new(mx.outputs[2],b.inputs['Base Color'])
    K.new(ro.outputs[0],b.inputs['Roughness']);nn=N.new('ShaderNodeNormalMap');nn.inputs[0].default_value=1.4;K.new(nm.outputs[0],nn.inputs[1])
    bp=N.new('ShaderNodeBump');bp.inputs['Strength'].default_value=.6;bp.inputs['Distance'].default_value=.02;K.new(a.outputs[0],bp.inputs['Height']);K.new(nn.outputs[0],bp.inputs['Normal']);K.new(bp.outputs[0],b.inputs['Normal']);me.materials.append(m)
    # forest backdrop (camera only)
    R=22;h=R*math.pi*640/1493;k=192;v=[];f=[];
    for i in range(k+1):
        a=2*math.pi*i/k;v+=[(1.2+R*math.cos(a),R*math.sin(a),-1.2),(1.2+R*math.cos(a),R*math.sin(a),h-1.2)]
    f=[(2*i,2*i+2,2*i+3,2*i+1) for i in range(k)];bm_=bpy.data.meshes.new('SHOW_Backdrop');bm_.from_pydata(v,[],f);uv=bm_.uv_layers.new()
    for p in bm_.polygons:
        for li in p.loop_indices:
            vi=bm_.loops[li].vertex_index;uv.data[li].uv=(-(vi//2)/k*2+.52,vi%2)
    bo=bpy.data.objects.new('SHOW_Backdrop',bm_);col.objects.link(bo)
    for at in('visible_diffuse','visible_glossy','visible_shadow','visible_volume_scatter'): setattr(bo,at,False)
    bm=bpy.data.materials.new('SHOW_BACKDROP');bm.use_nodes=True;N=bm.node_tree.nodes;K=bm.node_tree.links;N.clear();ti=N.new('ShaderNodeTexImage');ti.image=C.img('skybox_nordic_golden_hour.png');ti.extension='MIRROR';em=N.new('ShaderNodeEmission');em.inputs[1].default_value=.85;K.new(ti.outputs[0],em.inputs[0]);oo=N.new('ShaderNodeOutputMaterial');K.new(em.outputs[0],oo.inputs[0]);bm_.materials.append(bm)
    # loose stones
    import bmesh
    st=[]
    for k in range(4):
        bm=bmesh.new();bmesh.ops.create_icosphere(bm,subdivisions=2,radius=1)
        for vt in bm.verts: vt.co*=1+.35*rng.normal()*.5;vt.co.z*=.65
        q=bpy.data.meshes.new(f'SHOW_Stone{k}');bm.to_mesh(q);bm.free();q.materials.append(C.mat('SHOW_STONE',(.13,.105,.08),.95));st.append(q)
    for k in range(900):
        x,y=rng.uniform(-5,7),rng.uniform(-5,5)
        if min(abs(abs(y)-.81),9)<.16 and -.4<x<3.0: continue
        q=bpy.data.objects.new('SHOW_Stone',st[k%4]);z=rng.uniform(.004,.013)*(1 if rng.random()<.93 else 1.9);q.scale=(z,z*rng.uniform(.7,1.2),z);q.rotation_euler=(0,0,rng.uniform(0,6));q.location=(x,y,z*.3);col.objects.link(q)
    l=bpy.data.lights.new('SHOW_Sun','SUN');l.energy=2.7;l.angle=.02;l.color=(1.,.84,.66);so=bpy.data.objects.new('SHOW_Sun',l);so.rotation_euler=(Vector((.50,.72,-.52))).to_track_quat('-Z','Y').to_euler();col.objects.link(so)
    return col
CAMS={'hero':((-3.55,-3.35,.95),(.92,-.08,.60),45),'rear':((6.1,-3.3,1.45),(1.55,-.05,.62),45),'side':((1.2,-8.2,.95),(1.22,0,.66),57),'front':((-6.8,-1.1,.8),(0,0,.66),85),'cockpit':((-1.7,-1.55,1.45),(.75,-.25,1.03),46),
 'detail':((-2.15,-1.75,.80),(-.42,-.52,.56),45),'top':((-2.6,-3.6,3.9),(1.15,0,.5),45)}
def cam(k):
    l,t,f=CAMS[k];s=bpy.context.scene;c=bpy.data.objects.new('CAM_'+k,bpy.data.cameras.new('CAM_'+k));bpy.data.collections['SHOWCASE'].objects.link(c);c.location=l;c.rotation_euler=(Vector(t)-Vector(l)).to_track_quat('-Z','Y').to_euler();c.data.lens=f
    d=(Vector(t)-Vector(l)).length;c.data.dof.use_dof=True;c.data.dof.focus_distance=d*(.80 if k in('hero','rear','top') else .95);c.data.dof.aperture_fstop=5.6 if k not in('cockpit','detail') else 9;return c
def world(rot=2.2,st=.9):
    C_=bpy.context.scene;import os
    w=bpy.data.worlds.new('SHOW_World');C_.world=w;w.use_nodes=True;n=w.node_tree.nodes;L=w.node_tree.links;e=n.new('ShaderNodeTexEnvironment');e.image=bpy.data.images.load(os.path.join(bpy.utils.resource_path('LOCAL'),'datafiles/studiolights/world/forest.exr'));tc=n.new('ShaderNodeTexCoord');mp=n.new('ShaderNodeMapping');mp.inputs['Rotation'].default_value[2]=rot
    L.new(tc.outputs['Generated'],mp.inputs[0]);L.new(mp.outputs[0],e.inputs[0]);L.new(e.outputs[0],n['Background'].inputs[0]);n['Background'].inputs[1].default_value=st
def setup(res,sm,threads=4):
    s=bpy.context.scene;r=s.render;r.engine='CYCLES';s.cycles.samples=sm;s.cycles.use_denoising=True;s.cycles.adaptive_threshold=.02;s.cycles.max_bounces=8;s.cycles.transparent_max_bounces=16;s.cycles.sample_clamp_indirect=6
    r.resolution_x,r.resolution_y=res;r.resolution_percentage=100;s.view_settings.view_transform='AgX';s.view_settings.look='AgX - Medium High Contrast'
    if threads: r.threads_mode='FIXED';r.threads=threads
if __name__=='__main__':
    bpy.ops.wm.open_mainfile(filepath='/tmp/w/out/car.blend');stage();world()
    for k in CAMS: cam(k)
    if sys.argv[1]=='save':
        setup((1920,1080),160,0);S=bpy.context.scene;S.camera=bpy.data.objects['CAM_hero'];S.render.filepath='//render_hero.png';S.name='Rally27'
        o=bpy.data.objects.get('PREVIEW_CAM')
        if o: bpy.data.objects.remove(o)
        root=bpy.data.objects.new('CAR_ROOT',None);root.empty_display_size=.6;bpy.data.collections['BODY'].objects.link(root)
        for c in('BODY','WHEELS','INTERIOR','AERO'):
            for q in bpy.data.collections[c].all_objects:
                if q is not root and q.parent is None: q.parent=root
        bpy.ops.outliner.orphans_purge(do_recursive=True);bpy.ops.file.pack_all();bpy.ops.wm.save_as_mainfile(filepath='/tmp/w/out/rally_car_27.blend',compress=True);sys.exit()
    W,H,sm=map(int,sys.argv[2:5]);setup((W,H),sm)
    for k in sys.argv[1].split(','):
        s=bpy.context.scene;s.camera=bpy.data.objects['CAM_'+k];s.render.filepath=f'/tmp/w/out/r_{k}.png';bpy.ops.render.render(write_still=True)
