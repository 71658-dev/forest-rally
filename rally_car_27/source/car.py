import sys;sys.path.insert(0,'/tmp/w')
import numpy as np,bpy,bmesh,math,common as C,field as Fd,body as B
from field import F,grad,sdpoly,sstep
from mathutils import Vector
C.reset();S=bpy.context.scene
COL=bpy.data.collections.new('BODY');S.collection.children.link(COL)
D=np.load('/tmp/w/out/body.npz');V,T,lab,col=D['V'],D['T'],D['lab'],D['col']
# ------------------------------------------------------------ materials
def paint(name,c,rough=.28,metal=0.):
    m=C.mat(name,c,rough,metal,dirt=1.,dirt_top=.60,coat=1.);nt=m.node_tree;n,L=nt.nodes,nt.links;d=n['DIRT'];b=n['BSDF_CLEAN']
    if not d.inputs['Top'].is_linked:
        g=n.new('ShaderNodeNewGeometry');s=n.new('ShaderNodeSeparateXYZ');L.new(g.outputs['Position'],s.inputs[0])
        r=n.new('ShaderNodeValToRGB');mr=n.new('ShaderNodeMapRange');mr.inputs['From Min'].default_value=-.9;mr.inputs['From Max'].default_value=3.3;L.new(s.outputs[0],mr.inputs[0]);L.new(mr.outputs[0],r.inputs[0])
        e=r.color_ramp.elements;X=lambda x:(x+.9)/4.2
        pts=[(-.9,.44),(-.35,.42),(.35,.56),(.55,.72),(1.1,.60),(1.9,.52),(2.3,.50),(2.95,.66),(3.3,.74)]
        e[0].position,e[1].position=X(pts[0][0]),X(pts[-1][0]);e[0].color=(pts[0][1],)*3+(1,);e[1].color=(pts[-1][1],)*3+(1,)
        for x,v in pts[1:-1]: q=e.new(X(x));q.color=(v,v,v,1)
        L.new(r.outputs[0],d.inputs['Top'])
        # thin dust haze + fine scratches in the clean coat
        t=n.new('ShaderNodeTexNoise');t.inputs['Scale'].default_value=9;t.inputs['Detail'].default_value=7;L.new(g.outputs['Position'],t.inputs[0])
        mr2=n.new('ShaderNodeMapRange');mr2.inputs['From Min'].default_value=.42;mr2.inputs['From Max'].default_value=.75;mr2.inputs['To Min'].default_value=.02;mr2.inputs['To Max'].default_value=.22;L.new(t.outputs[0],mr2.inputs[0]);L.new(mr2.outputs[0],b.inputs['Coat Roughness'])
        mx=n.new('ShaderNodeMix');mx.data_type='RGBA';mx.inputs[6].default_value=(*c,1);mx.inputs[7].default_value=(.30,.22,.14,1)
        mr3=n.new('ShaderNodeMapRange');mr3.inputs['From Min'].default_value=.45;mr3.inputs['From Max'].default_value=.8;mr3.inputs['To Max'].default_value=.14;L.new(t.outputs[0],mr3.inputs[0]);L.new(mr3.outputs[0],mx.inputs[0]);L.new(mx.outputs[2],b.inputs['Base Color'])
    return m
WHITE=paint('BODY_PAINT_WHITE',(.60,.62,.655));NAVY=paint('BODY_PAINT_ACCENT',(.007,.016,.068));ORG=paint('BODY_PAINT_ORANGE',(.80,.040,.004))
BLK=paint('BODY_BLACK',(.012,.012,.013),.35);PLA=C.mat('BODY_PLASTIC',(.018,.018,.019),.55,dirt=.9,dirt_top=.55)
DARK=C.mat('BODY_DARK',(.008,.008,.009),.8);TUB=C.mat('BODY_ARCHLINER',(.02,.019,.018),.85,dirt=1.,dirt_top=1.1)
def thin(name,tint,refl=1.,rough=.0,dirt=0.,film=.0):
    m=bpy.data.materials.get(name)
    if m:return m
    m=bpy.data.materials.new(name);m.use_nodes=True;n=m.node_tree.nodes;L=m.node_tree.links;n.clear()
    a=n.new('ShaderNodeBsdfTransparent');a.inputs[0].default_value=(*tint,1);g=n.new('ShaderNodeBsdfGlossy');g.inputs['Roughness'].default_value=rough
    f=n.new('ShaderNodeFresnel');f.inputs[0].default_value=1.52;x=n.new('ShaderNodeMath');x.operation='MULTIPLY';x.inputs[1].default_value=1.7*refl;x.use_clamp=True;L.new(f.outputs[0],x.inputs[0])
    mx=n.new('ShaderNodeMixShader');L.new(x.outputs[0],mx.inputs[0]);L.new(a.outputs[0],mx.inputs[1]);L.new(g.outputs[0],mx.inputs[2]);o=n.new('ShaderNodeOutputMaterial');last=mx.outputs[0]
    # dusty film
    df=n.new('ShaderNodeBsdfDiffuse');df.inputs[0].default_value=(.34,.27,.19,1);ge=n.new('ShaderNodeNewGeometry');t=n.new('ShaderNodeTexNoise');t.inputs['Scale'].default_value=7;t.inputs['Detail'].default_value=9;t.inputs['Roughness'].default_value=.72;L.new(ge.outputs['Position'],t.inputs[0])
    mr=n.new('ShaderNodeMapRange');mr.inputs['From Min'].default_value=.35;mr.inputs['From Max'].default_value=.85;mr.inputs['To Max'].default_value=film;L.new(t.outputs[0],mr.inputs[0]);m2=n.new('ShaderNodeMixShader');L.new(mr.outputs[0],m2.inputs[0]);L.new(last,m2.inputs[1]);L.new(df.outputs[0],m2.inputs[2]);L.new(m2.outputs[0],o.inputs[0])
    m.surface_render_method='BLENDED';m.diffuse_color=(*tint,.3);return m
GLASS=thin('BODY_GLASS',(.86,.89,.88),film=.16);SGLASS=thin('BODY_GLASS_SIDE',(.72,.75,.75),film=.16);LENS=thin('BODY_LENS',(.93,.95,.96),film=.10);RLENS=thin('BODY_LENS_RED',(.70,.03,.025),.8,film=.10)
def emis(name,c,s):
    m=C.mat(name,c,.3);m.node_tree.nodes['BSDF_CLEAN'].inputs['Emission Color'].default_value=(*c,1);m.node_tree.nodes['BSDF_CLEAN'].inputs['Emission Strength'].default_value=s;return m
DRL=emis('BODY_DRL',(.95,.97,1.),6.);REDL=emis('BODY_TAIL_LED',(1.,.02,.01),5.);REDB=C.mat('BODY_TAIL_INNER',(.55,.02,.02),.4)
CHR=C.mat('BODY_CHROME',(.8,.8,.82),.12,1.);BEZ=C.mat('BODY_LAMP_BEZEL',(.03,.031,.034),.28,.2);ALU=C.mat('BODY_RADIATOR',(.16,.16,.165),.5,.9,dirt=.6,dirt_top=.9);STEEL=C.mat('BODY_STEEL',(.45,.45,.46),.35,1.)
FRAME=C.mat('BODY_WINDOW_FRAME',(.009,.009,.010),.62,dirt=.7,dirt_top=.5,Specular_IOR_Level=.22);PM=[WHITE,NAVY,ORG,FRAME]
# ------------------------------------------------------------ mesh helpers
def obj(name,v,f,mats,mi=None,nrm=None,smooth=True,mirror=True):
    v=np.asarray(v,float);f=[tuple(q) for q in f] if not isinstance(f,np.ndarray) else f
    if mirror and isinstance(f,np.ndarray):
        y0=np.abs(v[:,1])<1e-6;mp=np.where(y0,np.arange(len(v)),0);k=(~y0).sum();mp[~y0]=len(v)+np.arange(k)
        v2=v[~y0]*[1,-1,1];f2=mp[f][:,::-1];n0=nrm
        if nrm is not None: nrm=nrm.copy();nrm[y0,1]=0;nrm=np.concatenate([nrm,nrm[~y0]*[1,-1,1]])
        v=np.concatenate([v,v2]);f=np.concatenate([f,f2]);mi=None if mi is None else np.concatenate([mi,mi])
    me=bpy.data.meshes.new('BODY_'+name);me.from_pydata(v.tolist(),[],f.tolist() if isinstance(f,np.ndarray) else f)
    for m in (mats if isinstance(mats,(list,tuple)) else [mats]): me.materials.append(m)
    if mi is not None: me.polygons.foreach_set('material_index',np.asarray(mi,np.int32))
    me.polygons.foreach_set('use_smooth',np.full(len(me.polygons),smooth))
    if nrm is not None: me.normals_split_custom_set_from_vertices((nrm/(np.linalg.norm(nrm,axis=1)[:,None]+1e-9)).tolist())
    me.update();o=bpy.data.objects.new('BODY_'+name,me);COL.objects.link(o);return o
def panel(name,labs,mats=PM,mi=None,depth=.016,rim=True):
    k=np.isin(lab,labs);v,t,=B.compact(V,T[k]);c=col[k] if mi is None else np.full(k.sum(),mi)
    if rim: v,n,t,fi=B.rims(v,t,depth);c=c[fi]
    else: n=grad(v)
    return obj(name,v,t,mats,c,n)
def bedge(t,v):
    E=np.concatenate([t[:,[0,1]],t[:,[1,2]],t[:,[2,0]]]);k=np.minimum(E[:,0],E[:,1])*(len(v)+1)+np.maximum(E[:,0],E[:,1]);_,i,c=np.unique(k,return_inverse=True,return_counts=True)
    E=E[c[i]==1];return E[~((np.abs(v[E[:,0],1])<1e-6)&(np.abs(v[E[:,1],1])<1e-6))]
def pocket(name,lb,off,mw,mf,start=.012):
    """walls + floor behind an opening; off = displacement vector of the floor"""
    v,t=B.compact(V,T[lab==lb]);n=grad(v);n/=np.linalg.norm(n,axis=1)[:,None];E=bedge(t,v);top=v+n*-.0005;fl=v+np.asarray(off)
    N=len(v);w=np.concatenate([np.stack([E[:,0],E[:,1],E[:,1]+N],1),np.stack([E[:,0],E[:,1]+N,E[:,0]+N],1)])
    a=obj(name+'_wall',np.concatenate([top,fl]),w,mw,smooth=False);b=None
    if mf is not None: b=obj(name+'_floor',fl,t,mf,smooth=True)
    return a,b
def solve(P,ax,sgn,far):
    """project points along axis onto skin starting from outside (sgn: outward sign)"""
    P=np.asarray(P,float).copy();s=np.linspace(0,2.4,400);lo=np.full(len(P),np.nan)
    Q=np.repeat(P[:,None],len(s),1);Q[...,ax]=sgn*(far-s);f=F(Q.reshape(-1,3)).reshape(len(P),-1);i=np.argmax(f<0,1);i=np.maximum(i,1)
    a=sgn*(far-s[i-1]);b=sgn*(far-s[i])
    for _ in range(22):
        m=(a+b)/2;P[:,ax]=m;o=F(P)>0;a=np.where(o,m,a);b=np.where(o,b,m)
    P[:,ax]=(a+b)/2;return P
# ------------------------------------------------------------ panels
panel('Shell',['shell','quarter'],depth=.02);panel('Door_Front',['door_f']);panel('Door_Rear',['door_r']);panel('Hood',['hood']);panel('Tailgate',['tailgate']);panel('Bumper_Front',['fbumper']);panel('Bumper_Rear',['rbumper'])
panel('GrilleFrame',['gframe'],[PLA],0);panel('Cowl',['cowl'],[PLA],0,.01)
panel('Windscreen_Frit',['wfrit'],[BLK],0,.004);panel('RearScreen_Frit',['rfrit'],[BLK],0,.004)
for nm,lb,g in(('Windscreen','wscreen',GLASS),('RearScreen','rscreen',SGLASS),('SideGlass_Front','pane1',SGLASS),('SideGlass_Rear','pane2',SGLASS),('SideGlass_Quarter','pane0',SGLASS)): panel(nm,[lb],[g],0,rim=False)
panel('HeadlightLens',['headl'],[LENS],0,rim=False);panel('TailLens',['lamp'],[RLENS],0,rim=False)
# ------------------------------------------------------------ lamps
pocket('HeadlightBucket','headl',(.085,-.012,-.004),BEZ,BEZ);pocket('TailBucket','lamp',(-.045,-.025,0),REDB,REDB)
def prim(name,fn,mat,loc=(0,0,0),rot=(0,0,0),both=True,smooth=True):
    bm=bmesh.new();fn(bm);me=bpy.data.meshes.new('BODY_'+name);bm.to_mesh(me);bm.free();me.materials.append(mat);me.polygons.foreach_set('use_smooth',np.full(len(me.polygons),smooth));out=[]
    for s in((1,-1) if both else (1,)):
        o=bpy.data.objects.new('BODY_'+name+('_R' if s>0 else '_L') if both else 'BODY_'+name,me);o.location=(loc[0],loc[1]*s,loc[2]);o.rotation_euler=(rot[0]*s,rot[1],rot[2]*s);COL.objects.link(o);out.append(o)
    return out
def lathe(prof,n=48):   # profile (r,x) spun about X
    def f(bm):
        R=[[bm.verts.new((x,r*math.cos(2*math.pi*k/n),r*math.sin(2*math.pi*k/n))) for k in range(n)] for r,x in prof]
        for a,b in zip(R,R[1:]):
            for k in range(n): bm.faces.new((a[k],a[(k+1)%n],b[(k+1)%n],b[k]))
        bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-6);bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
    return f
def projector(i,y,z,r,dx=.034):
    x=float(solve([(0,y,z)],0,-1,.95)[0,0])+dx
    prim(f'HeadProj{i}_ring',lathe([(r*1.02,.03),(r*1.08,.0),(r*1.05,-.004),(r*.97,-.004),(r*.90,.004),(r*.86,.02)]),CHR,(x,y,z))
    prim(f'HeadProj{i}_lens',lathe([(r*.88,.012)]+[(r*.88*math.cos(a),.012-.45*r*math.sin(a)) for a in np.linspace(.1,1.5,9)]+[(.0001,.012-.45*r)]),C.mat('BODY_PROJECTOR',(.02,.025,.035),.03,coat=1.,**{'Specular_IOR_Level':1.}),(x,y,z))
projector(0,.600,.634,.026,.045);projector(1,.683,.664,.031,.045);projector(2,.765,.704,.031,.050)
def strip(name,pts,ax,sgn,far,inset,r,mat,n=60,sq=1.):
    P=np.array(pts,float);d=np.r_[0,np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=1))];t=np.linspace(0,d[-1],n);Q=np.stack([np.interp(t,d,P[:,k]) for k in range(3)],1)
    Q=solve(Q,ax,sgn,far);g=grad(Q);Q-=g/np.linalg.norm(g,axis=1)[:,None]*inset
    cu=bpy.data.curves.new('BODY_'+name,'CURVE');cu.dimensions='3D';cu.bevel_depth=r;cu.bevel_resolution=3;cu.use_fill_caps=True
    for s in(1,-1):
        sp=cu.splines.new('POLY');sp.points.add(n-1)
        for q,p in zip(sp.points,Q): q.co=(p[0],p[1]*s,p[2],1)
    cu.materials.append(mat);o=bpy.data.objects.new('BODY_'+name,cu);COL.objects.link(o);return o
strip('DRL_low',[(0,.49,.597),(0,.655,.573),(0,.745,.608),(0,.815,.695)],0,-1,.95,.016,.0045,DRL)
strip('DRL_up',[(0,.52,.640),(0,.60,.676),(0,.70,.722)],0,-1,.95,.03,.003,DRL)
for i,(a) in enumerate([[(0,.37,.918),(0,.52,.915),(0,.66,.918),(0,.745,.915)],[(0,.52,.880),(0,.62,.840),(0,.72,.838)],[(0,.52,.880),(0,.66,.877),(0,.74,.873)]]): strip(f'TailLED{i}',a,0,1,3.4,.014,.0045,REDL)
# fog
fx=float(solve([(0,.635,.44)],0,-1,.95)[0,0])
prim('FogRing',lathe([(.060,.05),(.058,.0),(.054,-.005),(.050,-.004),(.047,.004),(.046,.05)]),PLA,(fx,.635,.44));prim('FogReflector',lathe([(.047,.004),(.040,.03),(.02,.045),(.0001,.048)]),CHR,(fx,.635,.44));prim('FogLens',lathe([(.047,.004),(.035,-.001),(.018,-.004),(.0001,-.005)]),LENS,(fx,.635,.44))
# ------------------------------------------------------------ grilles
from shapely.geometry import Polygon,LineString
from shapely.ops import triangulate
def hexmesh(name,poly,cell,w,mapper,mat,th=.004,both=False):
    P=Polygon(poly).buffer(-.001);x0,y0,x1,y1=P.bounds;v=[];f=[];s=cell/math.sqrt(3);j=0;Y=y0-cell
    while Y<y1+cell:
        X=x0-cell+(cell/2 if j%2 else 0)
        while X<x1+cell:
            o=[(X+s*math.cos(math.pi*(1/6+k/3)),Y+s*math.sin(math.pi*(1/6+k/3))) for k in range(6)]
            if P.contains(Polygon(o).centroid):
                k0=(s-w/2*1.155)/s;i=len(v);v+=o+[(X+(a-X)*k0,Y+(b-Y)*k0) for a,b in o]
                f+=[(i+k,i+(k+1)%6,i+6+(k+1)%6,i+6+k) for k in range(6)]
            X+=cell
        Y+=cell*math.sqrt(3)/2;j+=1
    v=mapper(np.array(v));o=obj(name,v,f,mat,smooth=False,mirror=False)
    m=o.modifiers.new('th','SOLIDIFY');m.thickness=th;m.offset=0
    if both: q=o.copy();q.name=o.name+'_L';q.scale=(1,-1,1);COL.objects.link(q)
    return o
gx=lambda y:Fd.xf_plan(np.abs(y))
def mapg(d): return lambda p:np.stack([gx(p[:,0])-.024+d,p[:,0],p[:,1]],1)
hexmesh('Grille',B.GI,.0125,.0022,mapg(.05),PLA,.005)
pocket('GrilleDuct','X_gopen',(.13,0,0),PLA,None)
# radiator core with real fins
v=[];f=[]
def box(x0,x1,y0,y1,z0,z1):
    i=len(v);v.extend([(x,y,z) for x in(x0,x1) for y in(y0,y1) for z in(z0,z1)]);f.extend([(i,i+1,i+3,i+2),(i+4,i+6,i+7,i+5),(i,i+4,i+5,i+1),(i+2,i+3,i+7,i+6),(i,i+2,i+6,i+4),(i+1,i+5,i+7,i+3)])
for z in np.arange(.36,.60,.011): box(-.735,-.70,-.40,.40,z,z+.003)
for y in np.arange(-.40,.40,.005): box(-.732,-.715,y,y+.0008,.355,.60)
box(-.70,-.69,-.45,.45,.33,.62);obj('Radiator',v,f,ALU,smooth=False,mirror=False)
v=[];f=[]
for y in(-.205,.205): box(-.845,-.76,y-.007,y+.007,.352,.590)
box(-.835,-.77,-.43,.43,.468,.478);o=obj('GrilleBars',v,f,PLA,smooth=False,mirror=False);b=o.modifiers.new('b','BEVEL');b.width=.003;b.segments=2
def mapt(d):
    def f_(p): q=solve(np.stack([p[:,0],p[:,1],np.zeros(len(p))],1),2,1,1.5);q[:,2]-=d;return q
    return f_
for i,P in enumerate((B.VA,B.VB)): hexmesh(f'VentMesh{i}',P,.010,.0022,mapt(.014),PLA,.003,True)
pocket('HoodVent','X_vent',(.02,0,-.055),PLA,DARK);pocket('NoseSlot','X_nose',(.06,0,-.02),PLA,DARK);pocket('RearVent','X_rvent',(-.07,0,0),PLA,DARK);pocket('SideScoop','X_scoop',(.05,-.05,0),PLA,DARK);pocket('FenderOutlet','X_fvent',(-.05,0,0),PLA,DARK)
hexmesh('RearVentMesh',[(.36,.455),(.66,.455),(.64,.53),(.38,.53)],.0125,.0022,lambda p:solve(np.stack([0*p[:,0],p[:,0],p[:,1]],1),0,1,3.4)-[.014,0,0],PLA,.003,True)
# ------------------------------------------------------------ arch liners, undertray
for nm,cx,R in(('F',.02,.425),('R',2.58,.415)):
    a=np.r_[np.linspace(-.35,math.pi+.35,60)];ys=[.50,.62,.75,.895];v=[];f=[]
    for y in ys:
        for t in a: v.append((cx+R*math.cos(t),y,.33+R*math.sin(t)))
    n=len(a)
    for j in range(3):
        for k in range(n-1): f.append((j*n+k,j*n+k+1,(j+1)*n+k+1,(j+1)*n+k))
    c=len(v);v.append((cx,.50,.33));f+=[(k,k+1,c) for k in range(n-1)]
    v=np.array(v);k=[]
    for q in f: k+= [q] if len(q)==3 else [(q[0],q[1],q[2]),(q[0],q[2],q[3])]
    obj('ArchLiner_'+nm,v,np.array(k),TUB)
v=[];f=[];box(-.80,.40,-.50,.50,.225,.235);box(2.10,3.05,-.50,.50,.235,.245);box(.35,2.2,-.72,.72,.19,.20);obj('Undertray',v,f,PLA,smooth=False,mirror=False)
# door handles
v=[];f=[];P=np.array([(1.245,.818),(1.30,.834),(1.38,.838),(1.44,.834),(1.462,.824),(1.44,.814),(1.38,.812),(1.30,.808)]);
q=np.array([(x,z) for x in np.linspace(1.245,1.462,24) for z in (0,)]);w=.013*np.sqrt(np.clip(1-((q[:,0]-1.3535)/.112)**2,0.02,1));cz=.822+.05*(q[:,0]-1.35)
xs=q[:,0];ring=12;yy=solve(np.stack([xs,0*xs,cz+.034],1),1,1,1.1)[:,1]-.002
vv=[];ff=[]
for i in range(24):
    for k in range(ring): a=2*math.pi*k/ring;vv.append((xs[i],yy[i]+.006*math.cos(a)*min(1,w[i]/.006),cz[i]+w[i]*math.sin(a)))
for i in range(23):
    for k in range(ring): a,b,c,d=i*ring+k,i*ring+(k+1)%ring,(i+1)*ring+(k+1)%ring,(i+1)*ring+k;ff+=[(a,b,c),(a,c,d)]
ff+=[(0,k,k+1) for k in range(1,ring-1)]+[(23*ring,23*ring+k+1,23*ring+k) for k in range(1,ring-1)]
obj('DoorHandle',np.array(vv),np.array(ff),BLK)
exec(open('/tmp/w/decals.py').read())
# ------------------------------------------------------------ other parts
from asm_parts import append
append(['wheels','interior','aero'])
for o in bpy.data.objects:                         # tuck cabin skin clear of the front wheels
    if o.name.startswith('INTERIOR_') and o.type=='MESH' and ('InnerSkin' in o.name):
        M=o.matrix_world;Mi=M.inverted()
        for vt in o.data.vertices:
            p=M@vt.co
            if abs(p.y)>.49 and math.hypot(p.x-.02,p.z-.33)<.445: p.y=math.copysign(.49,p.y);vt.co=Mi@p
for m in list(bpy.data.materials):
    b=m.name.split('.')[0]
    if m.name!=b and bpy.data.materials.get(b): m.user_remap(bpy.data.materials[b]);bpy.data.materials.remove(m)
for g in list(bpy.data.node_groups):
    b=g.name.split('.')[0]
    if g.name!=b and bpy.data.node_groups.get(b): g.user_remap(bpy.data.node_groups[b])
exec(open('/tmp/w/fix.py').read())
if __name__=='__main__':
    bpy.ops.wm.save_as_mainfile(filepath='/tmp/w/out/car.blend',compress=True)
    print('tris',sum(len(o.data.polygons) for o in bpy.data.objects if o.type=='MESH'))
