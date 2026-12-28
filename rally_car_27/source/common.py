"""Shared helpers. Units m. X=rearward (front axle X=0, rear axle X=2.58), Y=lateral (car LEFT = -Y), Z=up, ground Z=0."""
import bpy, math, os
from mathutils import Vector
TEX='/tmp/w/tex/'
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
def img(name, noncolor=False):
    p=TEX+name; i=bpy.data.images.load(p, check_existing=True)
    if noncolor: i.colorspace_settings.name='Non-Color'
    return i
def dirt_group():
    """Node group 'DIRT': outputs mask 0..1 of dried mud from WORLD position (more at low Z, splattered) ."""
    g=bpy.data.node_groups.get('DIRT')
    if g: return g
    g=bpy.data.node_groups.new('DIRT','ShaderNodeTree')
    g.interface.new_socket('Amount',in_out='INPUT',socket_type='NodeSocketFloat').default_value=1.0
    g.interface.new_socket('Top',in_out='INPUT',socket_type='NodeSocketFloat').default_value=0.75
    g.interface.new_socket('Mask',in_out='OUTPUT',socket_type='NodeSocketFloat')
    g.interface.new_socket('Color',in_out='OUTPUT',socket_type='NodeSocketColor')
    n=g.nodes; L=g.links
    I=n.new('NodeGroupInput');O=n.new('NodeGroupOutput');P=n.new('ShaderNodeNewGeometry');S=n.new('ShaderNodeSeparateXYZ')
    L.new(P.outputs['Position'],S.inputs[0])
    def math_(op,a,b=None,c=None,clamp=False):
        m=n.new('ShaderNodeMath');m.operation=op;m.use_clamp=clamp
        for k,v in enumerate((a,b,c)):
            if v is None: continue
            if isinstance(v,(int,float)): m.inputs[k].default_value=v
            else: L.new(v,m.inputs[k])
        return m.outputs[0]
    def noise(scale,detail,rough=.6):
        t=n.new('ShaderNodeTexNoise');t.inputs['Scale'].default_value=scale;t.inputs['Detail'].default_value=detail;t.inputs['Roughness'].default_value=rough
        L.new(P.outputs['Position'],t.inputs['Vector']);return t.outputs[0]
    big=noise(3.2,5);mid=noise(16,6,.7);fine=noise(140,3,.7);spk=noise(75,2,.5)
    h=math_('SUBTRACT',1.0,math_('DIVIDE',S.outputs[2],I.outputs['Top']))          # 1 at ground, 0 at Top
    v=math_('ADD',h,math_('MULTIPLY',math_('SUBTRACT',big,.5),1.1))
    v=math_('ADD',v,math_('MULTIPLY',math_('SUBTRACT',mid,.5),.9))
    v=math_('ADD',v,math_('MULTIPLY',math_('SUBTRACT',fine,.5),.35))
    film=math_('MULTIPLY',math_('SMOOTH_MIN' if False else 'MULTIPLY',v,1.5),1.0,clamp=True)
    # splatter specks reaching higher
    sp=math_('GREATER_THAN',math_('ADD',spk,math_('MULTIPLY',h,.22)),.70)
    m=math_('MAXIMUM',film,math_('MULTIPLY',sp,.85))
    m=math_('MULTIPLY',m,I.outputs['Amount'],clamp=True)
    L.new(m,O.inputs['Mask'])
    r=n.new('ShaderNodeValToRGB');r.color_ramp.elements[0].color=(.055,.034,.019,1);r.color_ramp.elements[1].color=(.26,.175,.105,1)
    r.color_ramp.elements[0].position=.3;r.color_ramp.elements[1].position=.72
    L.new(mid,r.inputs[0]);L.new(r.outputs[0],O.inputs['Color'])
    return g
def mat(name,color=(.5,.5,.5),rough=.5,metal=0.,dirt=0.,dirt_top=.75,coat=0.,**kw):
    """Principled material with optional mud. kw: any Principled input name -> value. Returns material (cached by name).
    To plug textures afterwards: find node 'BSDF_CLEAN' (clean shader) in mat.node_tree.nodes."""
    m=bpy.data.materials.get(name)
    if m: return m
    m=bpy.data.materials.new(name);m.use_nodes=True;nt=m.node_tree;n=nt.nodes;L=nt.links;n.clear()
    b=n.new('ShaderNodeBsdfPrincipled');b.name='BSDF_CLEAN'
    b.inputs['Base Color'].default_value=(*color,1);b.inputs['Roughness'].default_value=rough;b.inputs['Metallic'].default_value=metal;b.inputs['Coat Weight'].default_value=coat
    b.inputs['Coat Roughness'].default_value=.03
    for k,v in kw.items(): b.inputs[k.replace('_',' ')].default_value=v
    o=n.new('ShaderNodeOutputMaterial')
    if dirt>0:
        d=n.new('ShaderNodeGroup');d.node_tree=dirt_group();d.name='DIRT';d.inputs['Amount'].default_value=dirt;d.inputs['Top'].default_value=dirt_top
        b2=n.new('ShaderNodeBsdfPrincipled');b2.name='BSDF_MUD';b2.inputs['Roughness'].default_value=.93;L.new(d.outputs['Color'],b2.inputs['Base Color'])
        bp=n.new('ShaderNodeBump');bp.inputs['Strength'].default_value=.5;bp.inputs['Distance'].default_value=.002;L.new(d.outputs['Mask'],bp.inputs['Height']);L.new(bp.outputs[0],b2.inputs['Normal'])
        mx=n.new('ShaderNodeMixShader');mx.name='MIX';L.new(d.outputs['Mask'],mx.inputs[0]);L.new(b.outputs[0],mx.inputs[1]);L.new(b2.outputs[0],mx.inputs[2]);L.new(mx.outputs[0],o.inputs[0])
    else: L.new(b.outputs[0],o.inputs[0])
    m.diffuse_color=(*color,1);m.metallic=metal;m.roughness=rough
    return m
def render(path,loc,target,lens=50,res=(960,540),samples=24,hdri='forest',strength=1.0,ortho=None,ground=True,rot=0.,threads=2):
    s=bpy.context.scene
    d=os.path.join(bpy.utils.resource_path('LOCAL'),'datafiles/studiolights/world',hdri+'.exr')
    w=bpy.data.worlds.get('W') or bpy.data.worlds.new('W');s.world=w;w.use_nodes=True;n=w.node_tree.nodes;n.clear()
    e=n.new('ShaderNodeTexEnvironment');e.image=bpy.data.images.load(d,check_existing=True);b=n.new('ShaderNodeBackground');b.inputs[1].default_value=strength;o=n.new('ShaderNodeOutputWorld')
    tc=n.new('ShaderNodeTexCoord');mp=n.new('ShaderNodeMapping');mp.inputs['Rotation'].default_value[2]=rot
    L=w.node_tree.links;L.new(tc.outputs['Generated'],mp.inputs[0]);L.new(mp.outputs[0],e.inputs[0]);L.new(e.outputs[0],b.inputs[0]);L.new(b.outputs[0],o.inputs[0])
    c=bpy.data.objects.get('PREVIEW_CAM')
    if not c: c=bpy.data.objects.new('PREVIEW_CAM',bpy.data.cameras.new('PREVIEW_CAM'));s.collection.objects.link(c)
    c.location=loc;c.rotation_euler=(Vector(target)-Vector(loc)).to_track_quat('-Z','Y').to_euler();c.data.lens=lens
    c.data.type='ORTHO' if ortho else 'PERSP'
    if ortho: c.data.ortho_scale=ortho
    s.camera=c
    g=bpy.data.objects.get('PREVIEW_GROUND')
    if ground and not g:
        me=bpy.data.meshes.new('PREVIEW_GROUND');k=30;me.from_pydata([(-k,-k,0),(k,-k,0),(k,k,0),(-k,k,0)],[],[(0,1,2,3)]);g=bpy.data.objects.new('PREVIEW_GROUND',me);s.collection.objects.link(g);me.materials.append(mat('PREVIEW_GROUND',(.18,.17,.16),.9))
    if g: g.hide_render=not ground
    r=s.render;r.engine='CYCLES';s.cycles.samples=samples;s.cycles.use_denoising=True;s.cycles.max_bounces=6;r.threads_mode='FIXED';r.threads=threads
    r.resolution_x,r.resolution_y=res;r.resolution_percentage=100;r.filepath=path;s.view_settings.view_transform='AgX'
    bpy.ops.render.render(write_still=True)
