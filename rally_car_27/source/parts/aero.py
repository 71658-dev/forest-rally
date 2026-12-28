import sys; sys.path.insert(0,'/tmp/w')
import bpy, bmesh, math, numpy as np
from mathutils import Vector, Matrix
import common as C
C.reset()
COL=bpy.data.collections.new('AERO'); bpy.context.scene.collection.children.link(COL)
pi=math.pi
def ss(a,b,x): t=np.clip((np.asarray(x,float)-a)/(b-a),0,1); return t*t*(3-2*t)
def nrm(v): return v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-12)
# ------------------------------------------------------------------ materials
def weave_group():
    """UV in metres -> 2x2 twill. Out: Warp mask 0/1, Height, Shade"""
    g=bpy.data.node_groups.new('AERO_TWILL','ShaderNodeTree'); n=g.nodes; L=g.links
    g.interface.new_socket('Tow',in_out='INPUT',socket_type='NodeSocketFloat').default_value=.0022
    for s in('Warp','Height','Fibre'): g.interface.new_socket(s,in_out='OUTPUT',socket_type='NodeSocketFloat')
    I=n.new('NodeGroupInput');O=n.new('NodeGroupOutput');uv=n.new('ShaderNodeUVMap');uv.uv_map='UVMap';S=n.new('ShaderNodeSeparateXYZ')
    # small warp so that tows are not perfectly straight
    nz=n.new('ShaderNodeTexNoise');nz.inputs['Scale'].default_value=9;L.new(uv.outputs[0],nz.inputs['Vector'])
    sc=n.new('ShaderNodeVectorMath');sc.operation='SCALE';sc.inputs['Scale'].default_value=.006;L.new(nz.outputs['Color'],sc.inputs[0])
    ad=n.new('ShaderNodeVectorMath');L.new(uv.outputs[0],ad.inputs[0]);L.new(sc.outputs[0],ad.inputs[1]);L.new(ad.outputs[0],S.inputs[0])
    def m(op,a,b=0.,c=None):
        k=n.new('ShaderNodeMath');k.operation=op
        for i,v in enumerate((a,b,c)):
            if v is None: continue
            if isinstance(v,(int,float)): k.inputs[i].default_value=v
            else: L.new(v,k.inputs[i])
        return k.outputs[0]
    u=m('DIVIDE',S.outputs[0],I.outputs[0]);v=m('DIVIDE',S.outputs[1],I.outputs[0])
    fu=m('FLOOR',u);fv=m('FLOOR',v)
    w=m('LESS_THAN',m('FLOORED_MODULO',m('ADD',fu,fv),4.),2.)      # 1 = U-tow... on top
    def hump(x): # rounded tow profile
        d=m('SUBTRACT',m('FRACT',x),.5); return m('SUBTRACT',1.,m('MULTIPLY',m('MULTIPLY',d,d),4.))
    # float phase along the tow : over 2, under 2 -> crimp
    ph_u=m('FRACT',m('DIVIDE',m('ADD',u,fv),4.)); ph_v=m('FRACT',m('DIVIDE',m('ADD',v,m('ADD',fu,2.)),4.))
    cr=lambda p:m('SINE',m('MULTIPLY',m('FLOORED_MODULO',p,.5),2*pi))
    hu=m('MULTIPLY',m('POWER',hump(v),.6),m('ADD',.45,m('MULTIPLY',cr(ph_u),.55)))
    hv=m('MULTIPLY',m('POWER',hump(u),.6),m('ADD',.45,m('MULTIPLY',cr(ph_v),.55)))
    h=m('ADD',m('MULTIPLY',hu,w),m('MULTIPLY',hv,m('SUBTRACT',1.,w)))
    # fibre streaks
    def streak(sx,sy):
        mp=n.new('ShaderNodeCombineXYZ');L.new(m('MULTIPLY',S.outputs[0],sx),mp.inputs[0]);L.new(m('MULTIPLY',S.outputs[1],sy),mp.inputs[1])
        t=n.new('ShaderNodeTexNoise');t.inputs['Scale'].default_value=1;t.inputs['Detail'].default_value=2;L.new(mp.outputs[0],t.inputs['Vector']);return t.outputs[0]
    f=m('ADD',m('MULTIPLY',streak(60,3500),w),m('MULTIPLY',streak(3500,60),m('SUBTRACT',1.,w)))
    L.new(w,O.inputs[0]);L.new(h,O.inputs[1]);L.new(f,O.inputs[2]); return g
TW=weave_group()
def carbon(name,ca=(.010,.010,.011),cb=(.030,.031,.034),dirt=.5,top=1.3,coat=1.,tow=.0022,metal=.22,rough=.40):
    m=C.mat(name,ca,rough,metal,dirt=dirt,dirt_top=top,coat=coat); n=m.node_tree.nodes;L=m.node_tree.links;b=n['BSDF_CLEAN']
    t=n.new('ShaderNodeGroup');t.node_tree=TW;t.inputs[0].default_value=tow
    mx=n.new('ShaderNodeMix');mx.data_type='RGBA';mx.inputs[6].default_value=(*ca,1);mx.inputs[7].default_value=(*cb,1);L.new(t.outputs[0],mx.inputs[0])
    sh=n.new('ShaderNodeMapRange');sh.inputs[1].default_value=.25;sh.inputs[2].default_value=.75;sh.inputs[3].default_value=.55;sh.inputs[4].default_value=1.5;L.new(t.outputs[2],sh.inputs[0])
    hh=n.new('ShaderNodeMapRange');hh.inputs[3].default_value=.35;hh.inputs[4].default_value=1.15;L.new(t.outputs[1],hh.inputs[0])
    mu=n.new('ShaderNodeMath');mu.operation='MULTIPLY';L.new(sh.outputs[0],mu.inputs[0]);L.new(hh.outputs[0],mu.inputs[1])
    vm=n.new('ShaderNodeVectorMath');vm.operation='SCALE';L.new(mx.outputs[2],vm.inputs[0]);L.new(mu.outputs[0],vm.inputs['Scale']);L.new(vm.outputs[0],b.inputs['Base Color'])
    bp=n.new('ShaderNodeBump');bp.inputs['Strength'].default_value=.55;bp.inputs['Distance'].default_value=.0003;L.new(t.outputs[1],bp.inputs['Height']);L.new(bp.outputs[0],b.inputs['Normal'])
    # real anisotropy: highlight direction flips 90deg between warp and weft
    b.inputs['Anisotropic'].default_value=.6;tg=n.new('ShaderNodeTangent');tg.direction_type='UV_MAP';tg.uv_map='UVMap';L.new(tg.outputs[0],b.inputs['Tangent'])
    ar=n.new('ShaderNodeMath');ar.operation='MULTIPLY';ar.inputs[1].default_value=.25;L.new(t.outputs[0],ar.inputs[0]);L.new(ar.outputs[0],b.inputs['Anisotropic Rotation'])
    # clear coat: orange peel + dusty/hazed patches
    tc=n.new('ShaderNodeTexCoord');nz=n.new('ShaderNodeTexNoise');nz.inputs['Scale'].default_value=9;nz.inputs['Detail'].default_value=8;nz.inputs['Roughness'].default_value=.7;L.new(tc.outputs['Object'],nz.inputs['Vector'])
    cr=n.new('ShaderNodeMapRange');cr.inputs[1].default_value=.4;cr.inputs[2].default_value=.75;cr.inputs[3].default_value=.05;cr.inputs[4].default_value=.38;L.new(nz.outputs[0],cr.inputs[0]);L.new(cr.outputs[0],b.inputs['Coat Roughness'])
    return m
def plastic(name,col,rough,dirt,top,scale=900,bump=.25,**k):
    m=C.mat(name,col,rough,0,dirt=dirt,dirt_top=top,**k);n=m.node_tree.nodes;L=m.node_tree.links;b=n['BSDF_CLEAN']
    tc=n.new('ShaderNodeTexCoord');nz=n.new('ShaderNodeTexNoise');nz.inputs['Scale'].default_value=scale;nz.inputs['Detail'].default_value=2;L.new(tc.outputs['Object'],nz.inputs['Vector'])
    bp=n.new('ShaderNodeBump');bp.inputs['Strength'].default_value=bump;bp.inputs['Distance'].default_value=.0004;L.new(nz.outputs[0],bp.inputs['Height']);L.new(bp.outputs[0],b.inputs['Normal']);return m
def scuffed(m,light=(.09,.088,.085)):
    """scratches / stone rash on composite"""
    n=m.node_tree.nodes;L=m.node_tree.links;b=n['BSDF_CLEAN'];tc=n.new('ShaderNodeTexCoord');mp=n.new('ShaderNodeMapping');mp.inputs['Scale'].default_value=(25,25,260)
    L.new(tc.outputs['Object'],mp.inputs[0]);z=n.new('ShaderNodeTexNoise');z.inputs['Scale'].default_value=1;z.inputs['Detail'].default_value=5;L.new(mp.outputs[0],z.inputs['Vector'])
    r=n.new('ShaderNodeValToRGB');r.color_ramp.elements[0].position=.60;r.color_ramp.elements[1].position=.72;c=b.inputs['Base Color'].default_value[:]
    r.color_ramp.elements[0].color=c;r.color_ramp.elements[1].color=(*light,1);L.new(z.outputs[0],r.inputs[0]);L.new(r.outputs[0],b.inputs['Base Color']);return m
M=dict(
 carbon=carbon('AERO_CARBON',dirt=.75,top=1.18),
 kevlar=carbon('AERO_CARBON_KEVLAR',ca=(.011,.011,.012),cb=(.060,.040,.013),dirt=1.0,top=.262,coat=.7,metal=.1,rough=.45),
 comp=scuffed(plastic('AERO_COMPOSITE_MUDDY',(.016,.016,.017),.5,1.,.42,scale=500,bump=.4)),
 under=scuffed(plastic('AERO_UNDERTRAY_MUDDY',(.018,.018,.019),.55,1.,.62,scale=500,bump=.4)),
 plastic=plastic('AERO_PLASTIC_BLACK',(.014,.014,.015),.46,.6,1.05),
 rubber=plastic('AERO_RUBBER',(.012,.012,.012),.72,.5,1.0,bump=.1),
 black=C.mat('AERO_VOID_BLACK',(.003,.003,.003),.95),
 satin=C.mat('AERO_METAL_SATIN_BLACK',(.02,.02,.021),.36,.2,dirt=.3,dirt_top=1.1),
 steel=C.mat('AERO_STEEL',(.50,.49,.47),.30,1.,dirt=.6,dirt_top=.8),
 alu=C.mat('AERO_ALU_ANODISED',(.55,.56,.58),.33,1.,dirt=.35,dirt_top=.9),
 glass=C.mat('AERO_MIRROR_GLASS',(.86,.88,.89),.012,1.,dirt=.35,dirt_top=1.05),
 accent=C.mat('BODY_PAINT_ACCENT',(.012,.025,.09),.32,0,coat=1),
 red=C.mat('AERO_RED_PLASTIC',(.55,.018,.012),.38,0,dirt=.3,dirt_top=1.),
 blue=C.mat('AERO_STICKER_BLUE',(.01,.07,.36),.35,0),
 white=C.mat('AERO_STICKER_WHITE',(.8,.8,.8),.4,0),
 mesh=C.mat('AERO_HONEYCOMB',(.012,.012,.013),.4,.4,dirt=.3,dirt_top=1.5),
)
def strap_mat():
    m=C.mat('AERO_WEBBING_RED',(.50,.012,.010),.78,0,dirt=.85,dirt_top=.75);n=m.node_tree.nodes;L=m.node_tree.links;b=n['BSDF_CLEAN'];uv=n.new('ShaderNodeUVMap');uv.uv_map='UVMap'
    w=n.new('ShaderNodeTexWave');w.wave_type='BANDS';w.bands_direction='DIAGONAL';w.inputs['Scale'].default_value=190;w.inputs['Distortion'].default_value=.6;L.new(uv.outputs[0],w.inputs['Vector'])
    bp=n.new('ShaderNodeBump');bp.inputs['Strength'].default_value=.8;bp.inputs['Distance'].default_value=.0007;L.new(w.outputs[1],bp.inputs['Height']);L.new(bp.outputs[0],b.inputs['Normal'])
    r=n.new('ShaderNodeValToRGB');r.color_ramp.elements[0].color=(.17,.004,.004,1);r.color_ramp.elements[1].color=(.55,.016,.012,1);L.new(w.outputs[1],r.inputs[0]);L.new(r.outputs[0],b.inputs['Base Color']);return m
M['strap']=strap_mat()
def exhaust_mat():
    m=C.mat('AERO_EXHAUST_HEATTINT',(.4,.38,.36),.28,1.,dirt=.22,dirt_top=.42);n=m.node_tree.nodes;L=m.node_tree.links;b=n['BSDF_CLEAN']
    g=n.new('ShaderNodeNewGeometry');s=n.new('ShaderNodeSeparateXYZ');L.new(g.outputs['Position'],s.inputs[0]);nz=n.new('ShaderNodeTexNoise');nz.inputs['Scale'].default_value=14;nz.inputs['Detail'].default_value=5;L.new(g.outputs['Position'],nz.inputs['Vector'])
    a=n.new('ShaderNodeMath');a.operation='MULTIPLY_ADD';a.inputs[1].default_value=.07;L.new(nz.outputs[0],a.inputs[0]);L.new(s.outputs[0],a.inputs[2])
    mr=n.new('ShaderNodeMapRange');mr.inputs[1].default_value=3.09;mr.inputs[2].default_value=3.31;L.new(a.outputs[0],mr.inputs[0])
    r=n.new('ShaderNodeValToRGB');e=r.color_ramp.elements;e[0].position=0;e[0].color=(.42,.39,.35,1);e[1].position=1;e[1].color=(.05,.045,.04,1)
    for p,c in((.25,(.50,.36,.17)),(.42,(.36,.16,.09)),(.55,(.17,.09,.20)),(.68,(.07,.12,.30)),(.8,(.22,.24,.24))):
        q=e.new(p);q.color=(*c,1)
    L.new(mr.outputs[0],r.inputs[0]);L.new(r.outputs[0],b.inputs['Base Color'])
    rr=n.new('ShaderNodeMapRange');rr.inputs[3].default_value=.2;rr.inputs[4].default_value=.55;L.new(nz.outputs[0],rr.inputs[0]);L.new(rr.outputs[0],b.inputs['Roughness']);return m
M['exh']=exhaust_mat(); M['soot']=C.mat('AERO_SOOT',(.006,.0055,.005),.95)
# ------------------------------------------------------------------ geometry helpers
def mk(name,V,F,mat,UV=None,ang=38,link=True,recalc=True):
    """V verts, F faces, UV per-loop list (parallel to F). welds doubles."""
    me=bpy.data.meshes.new(name);me.from_pydata([tuple(map(float,v)) for v in V],[],[tuple(int(i) for i in f) for f in F])
    ul=me.uv_layers.new(name='UVMap')
    if UV is not None: ul.data.foreach_set('uv',np.array([c for f in UV for uv in f for c in uv],dtype=np.float32))
    me.materials.append(M[mat] if isinstance(mat,str) else mat)
    bm=bmesh.new();bm.from_mesh(me);bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=2e-6);bmesh.ops.dissolve_degenerate(bm,edges=bm.edges,dist=1e-7)
    if recalc: bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
    bm.to_mesh(me);bm.free();me.shade_smooth();me.set_sharp_from_angle(angle=math.radians(ang))
    o=bpy.data.objects.new(name,me)
    if link: COL.objects.link(o)
    return o
def grid_faces(nu,nv,off=0,cu=False,cv=False):
    F=[]
    for i in range(nu-(0 if cu else 1)):
        for j in range(nv-(0 if cv else 1)):
            a,b=(i+1)%nu,(j+1)%nv; F.append((off+i*nv+j,off+a*nv+j,off+a*nv+b,off+i*nv+b))
    return F
def edge_samples(L,h,n,k=5):
    """param samples 0..1 over length L, half-round of radius h at both ends -> (t, thickness factor)"""
    th=np.linspace(0,pi/2,k+1);e=h*(1-np.cos(th))/L;f=np.sin(th);mid=np.linspace(e[-1],1-e[-1],n+2)[1:-1]
    return np.r_[e,mid,1-e[::-1]],np.r_[f,np.ones(n),f[::-1]]
def shell(name,S,Lu,Lv,h,nu,nv,mat,thick=None,uvrot=0.,ang=50,uround=True):
    """S(u,v)->(...,3) mid-surface; h half thickness (scalar) or thick(u,v)->half thickness; half-round edges all around"""
    hr=h;u,fu=edge_samples(Lu,hr,nu);v,fv=edge_samples(Lv,hr,nv);U,W=np.meshgrid(u,v,indexing='ij');P=S(U,W);e=1e-4
    Uc=np.clip(U,e,1-e);Wc=np.clip(W,e,1-e)
    N=nrm(np.cross(S(Uc+e,Wc)-S(Uc-e,Wc),S(Uc,Wc+e)-S(Uc,Wc-e)))
    T=(thick(U,W) if thick else h)*np.minimum(fu[:,None],1)*fv[None,:]
    A=P+N*T[...,None];B=P-N*T[...,None];n1,n2=U.shape
    du=np.r_[0,np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=-1).mean(1))];dv=np.r_[0,np.cumsum(np.linalg.norm(np.diff(P,axis=1),axis=-1).mean(0))]
    c,s=math.cos(uvrot),math.sin(uvrot);uv=np.stack(np.meshgrid(du,dv,indexing='ij'),-1).reshape(-1,2);uv=np.c_[uv[:,0]*c-uv[:,1]*s,uv[:,0]*s+uv[:,1]*c]
    f1=grid_faces(n1,n2);F=f1+[tuple(i+n1*n2 for i in f[::-1]) for f in f1];uvv=np.r_[uv,uv]
    return mk(name,np.r_[A.reshape(-1,3),B.reshape(-1,3)],F,mat,[[uvv[i] for i in f] for f in F],ang)
def loft(name,secs,mat,cap=True,closed=True,ang=38,uvs=1.,link=True):
    P=np.array(secs,float);nu,nv,_=P.shape;F=grid_faces(nu,nv,cv=closed)
    Q=np.concatenate([P,P[:,:1]],1);dv=np.r_[0,np.cumsum(np.linalg.norm(np.diff(Q,axis=1),axis=-1).mean(0))];du=np.r_[0,np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=-1).mean(1))]
    UV=[]
    for f in F:
        i,j=divmod(f[0],nv);UV.append([(du[i],dv[j]),(du[i+1],dv[j]),(du[i+1],dv[j+1]),(du[i],dv[j+1])])
    V=P.reshape(-1,3)
    if cap:
        for r in(0,nu-1):
            f=[r*nv+j for j in range(nv)];
            if r==0:f=f[::-1]
            F.append(f);UV.append([(V[i][1]+V[i][0],V[i][2]) for i in f])
    return mk(name,V,F,mat,UV,ang,link=link)
def lathe(name,prof,mat,seg=32,ang=35,link=False,hexr=None):
    """prof [(r,z)] or (r,z,1) for hex-shaped ring; about Z"""
    a=np.linspace(0,2*pi,seg,endpoint=False);R=[]
    for p in prof:
        r=np.full(seg,max(p[0],0.))
        if len(p)>2: r=r*math.cos(pi/6)/np.cos((a%(pi/3))-pi/6)
        R.append(np.c_[r*np.cos(a),r*np.sin(a),np.full(seg,p[1])])
    return loft(name,R,mat,cap=False,ang=ang,link=link)
def sweep(name,path,sec,mat,up=(0,0,1),cap=True,ang=38,link=False):
    """sec: (k,2) or fn(t)->(k,2) in (side,up) frame"""
    p=np.array(path,float);T=nrm(np.gradient(p,axis=0));S=[]
    upv=np.array(up,float)
    for i in range(len(p)):
        s=nrm(np.cross(T[i],upv));w=np.cross(s,T[i]);q=sec(i/(len(p)-1)) if callable(sec) else sec;S.append(p[i]+q[:,:1]*s+q[:,1:2]*w)
    return loft(name,S,mat,cap=cap,ang=ang,link=link)
def ell(a,b,n=20,e=2.):
    t=np.linspace(0,2*pi,n,endpoint=False);c,s=np.cos(t),np.sin(t);return np.c_[a*np.sign(c)*np.abs(c)**(2/e),b*np.sign(s)*np.abs(s)**(2/e)]
def spline(pts,n):
    """Catmull-Rom by chord length"""
    p=np.array(pts,float);d=np.r_[0,np.cumsum(np.linalg.norm(np.diff(p,axis=0),axis=1))]
    from scipy.interpolate import PchipInterpolator,CubicSpline
    return CubicSpline(d,p)(np.linspace(0,d[-1],n))
def fillet(poly,r,k=7):
    p=np.array(poly,float);n=len(p);rr=r if hasattr(r,'__len__') else [r]*n;out=[]
    for i in range(n):
        a,b,c=p[i-1],p[i],p[(i+1)%n];u,v=nrm(a-b),nrm(c-b);ang=math.acos(np.clip(u@v,-1,1))
        if rr[i]<=0: out.append(b);continue
        if abs(ang-pi)<.02: out+=[b+(u if q<0 else v)*abs(q) for q in np.linspace(-.0015,.0015,k)];continue
        t=min(rr[i]/math.tan(ang/2),.45*np.linalg.norm(a-b),.45*np.linalg.norm(c-b));R=t*math.tan(ang/2)
        cen=b+nrm(u+v)*R/math.sin(ang/2);s=b+u*t-cen;e=b+v*t-cen
        a0=math.atan2(s[1],s[0]);da=(math.atan2(e[1],e[0])-a0+pi)%(2*pi)-pi
        for q in np.linspace(0,1,k): out.append(cen+R*np.array([math.cos(a0+da*q),math.sin(a0+da*q)]))
    return np.array(out)
def dens(poly,step=.02):
    out=[];n=len(poly)
    for i in range(n):
        a,b=poly[i],poly[(i+1)%n];k=max(1,int(np.linalg.norm(b-a)/step))
        for j in range(k): out.append(a+(b-a)*j/k)
    return np.array(out)
def plate(name,poly,h,frame,mat,k=4,re=None,uvrot=0.,link=True):
    """flat plate from 2D outline, half thickness h, rounded rim radius re, frame=(origin,a,b)"""
    p=np.array(poly,float);x,y=p[:,0],p[:,1]
    if (x*np.roll(y,-1)-y*np.roll(x,-1)).sum()<0:p=p[::-1]
    re=re or h;o,a,b=[np.array(q,float) for q in frame];n=np.cross(a,b)
    e1=nrm(p-np.roll(p,1,0));e2=nrm(np.roll(p,-1,0)-p);n1=np.c_[-e1[:,1],e1[:,0]];n2=np.c_[-e2[:,1],e2[:,0]];mm=(n1+n2);mm=mm/np.maximum((mm*n1).sum(1,keepdims=True),.5)
    R=[]
    for s in(-1,1):
        th=np.linspace(0,pi/2,k+1) if s==1 else np.linspace(pi/2,0,k+1)
        for t in th:
            if s==1 and t==0 and re>=h: continue
            q=p+mm*re*(1-math.cos(t));z=s*(h-re+re*math.sin(t));R.append((q,z))
    N=len(p);V=np.concatenate([o+q[:,:1]*a+q[:,1:]*b+z*n for q,z in R]);Q=np.concatenate([q for q,z in R]);F=grid_faces(len(R),N,cv=True);F.append(list(range(N))[::-1]);F.append([(len(R)-1)*N+i for i in range(N)])
    c,s=math.cos(uvrot),math.sin(uvrot);Q=np.c_[Q[:,0]*c-Q[:,1]*s,Q[:,0]*s+Q[:,1]*c]
    return mk(name,V,F,mat,[[Q[i] for i in f] for f in F],50,link=link)
def join(name,obs,link=True):
    me=bpy.data.meshes.new(name);bm=bmesh.new();mats=[]
    for o in obs:
        t=o.data.copy()
        idx=[]
        for m in t.materials:
            if m not in mats: mats.append(m)
            idx.append(mats.index(m))
        t.transform(o.matrix_basis)
        if o.matrix_basis.determinant()<0: t.flip_normals()
        off=len(bm.faces);bm.from_mesh(t);bm.faces.ensure_lookup_table()
        for f in bm.faces[off:]: f.material_index=idx[f.material_index]
        bpy.data.meshes.remove(t)
    bm.to_mesh(me);bm.free()
    for m in mats: me.materials.append(m)
    for o in obs: d=o.data;bpy.data.objects.remove(o);(d.users==0 and bpy.data.meshes.remove(d))
    o=bpy.data.objects.new(name,me)
    if link: COL.objects.link(o)
    return o
def mirY(o,name):
    me=o.data.copy();me.name=name;me.transform(o.matrix_basis);me.transform(Matrix.Scale(-1,4,(0,1,0)));me.flip_normals();q=bpy.data.objects.new(name,me);COL.objects.link(q);return q
def frameM(loc,n,spin=0.,xref=(1,0,0)):
    z=Vector(n).normalized();x=Vector(xref);x=(x-z*x.dot(z)).normalized();y=z.cross(x)
    return Matrix.Translation(loc)@Matrix((x,y,z)).transposed().to_4x4()@Matrix.Rotation(spin,4,'Z')
CNT={}
def place(me,base,loc,n,spin=0.,xref=(1,0,0)):
    CNT[base]=CNT.get(base,0)+1;o=bpy.data.objects.new('%s_%02d'%(base,CNT[base]),me);o.matrix_basis=frameM(loc,n,spin,xref);COL.objects.link(o);return o
def mv(o,m): o.matrix_basis=m@o.matrix_basis;return o
def rrect(w,h,r,k=6): return fillet([(-w/2,-h/2),(w/2,-h/2),(w/2,h/2),(-w/2,h/2)],r,k)
XY=((0,0,0),(1,0,0),(0,1,0))
# ------------------------------------------------------------------ reusable fasteners
def me_of(o,name): m=o.data;m.name=name;bpy.data.objects.remove(o);return m
bolt=me_of(join('b',[lathe('w',[(.0033,0),(.0033,.0011),(.0062,.0011),(.0066,.0008),(.0067,.0004),(.0067,-.003)],'steel',28),
  lathe('h',[(0,.0022),(.0021,.0022,1),(.0021,.0040,1),(.0024,.00425),(.0034,.0040),(.0044,.0033),(.0050,.0022),(.0052,.0010),(.0052,.0005)],'satin',36)],False),'AERO_bolt')
def mk_dzus():
    cup=lathe('c',[(0,.0006),(.0080,.0006),(.0086,.0009),(.0092,.0016),(.0100,.0021),(.0112,.0021),(.0121,.0016),(.0125,.0006),(.0126,-.003)],'alu',40)
    P=[cup]
    for q in(0,pi):  # two half-moons leave a real screwdriver slot
        t0=math.asin(.0009/.0066);a=np.linspace(t0,pi-t0,22)+q;D=np.c_[.0066*np.cos(a),.0066*np.sin(a)]
        P.append(plate('h',D,.0016,((0,0,.0016),(1,0,0),(0,1,0)),'steel',re=.0007,k=3,link=False))
    return me_of(join('d',P,False),'AERO_dzus')
dzus=mk_dzus()
# ================================================================== 1. REAR WING
def yz(t,yflat,ztop,ry,rz,zlip,flick):
    """half-span path t in 0..1 : flat -> elliptical shoulder -> vertical lip with outward flick"""
    a=np.clip(t/.70,0,1);b=np.clip((t-.70)/.19,0,1);c=np.clip((t-.89)/.11,0,1)
    y=a*yflat+ry*np.sin(b*pi/2)+flick*c*c;z=ztop-rz*(1-np.cos(b*pi/2))+(zlip-(ztop-rz))*c;return y,z
def upper(U,W,off=0.):
    t=np.abs(2*U-1);sg=np.sign(2*U-1);sg=np.where(sg==0,1,sg)
    yl,zl=yz(t,.575,1.338,.122,.062,1.236,.016);yt,zt=yz(t,.590,1.405,.112,.085,1.283,.012)
    k=ss(.66,.93,t);xl=3.043-.125*k;xt=3.262+.012*k
    y=yl+(yt-yl)*W;z=zl+(zt-zl)*W;x=xl+(xt-xl)*W
    f=4*W*(1-W)
    z=z-.020*(1-ss(.70,.86,t))*f*(1.15-.3*W)-.022*ss(.86,1,t)*f          # concave upper skin / sagging lip edge
    y=y+.010*np.sin(ss(.72,1,t)*pi)*f
    return np.stack([x,y*sg,z],-1)
def naca(c,tm): # half thickness, blunt TE
    c=np.clip(c,0,1);return tm*(1.4845*np.sqrt(c+.0008)-.63*c-1.758*c**2+1.4215*c**3-.5075*c**4)*2*.5+.0011
def thU(U,W):
    t=np.abs(2*U-1);return naca(W,.0225)*(1-.55*ss(.80,1,t))
def aero_shell(name,S,Lu,h_end,nu,nv,thf,mat,uvrot):
    """wing: explicit aerofoil loop (cosine spacing), rounded tips"""
    u,fu=edge_samples(Lu,h_end,nu);c=.5*(1-np.cos(np.linspace(0,pi,nv)));U,W=np.meshgrid(u,c,indexing='ij');P=S(U,W);e=1e-4;Uc=np.clip(U,e,1-e);Wc=np.clip(W,e,1-e)
    N=nrm(np.cross(S(Uc+e,Wc)-S(Uc-e,Wc),S(Uc,Wc+e)-S(Uc,Wc-e)));T=thf(U,W)*fu[:,None];T[:,0]=0
    A=P+N*T[...,None];B=P-N*T[...,None];n1,n2=U.shape;du=np.r_[0,np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=-1).mean(1))];dv=np.r_[0,np.cumsum(np.linalg.norm(np.diff(P,axis=1),axis=-1).mean(0))]
    co,s=math.cos(uvrot),math.sin(uvrot);uv=np.stack(np.meshgrid(du,dv,indexing='ij'),-1).reshape(-1,2);uv=np.c_[uv[:,0]*co-uv[:,1]*s,uv[:,0]*s+uv[:,1]*co]
    f1=grid_faces(n1,n2);K=n1*n2;F=f1+[tuple(i+K for i in f[::-1]) for f in f1]
    F+=[(i*n2+n2-1,(i+1)*n2+n2-1,K+(i+1)*n2+n2-1,K+i*n2+n2-1) for i in range(n1-1)] # blunt TE
    uvv=np.r_[uv,uv];return mk(name,np.r_[A.reshape(-1,3),B.reshape(-1,3)],F,mat,[[uvv[i] for i in f] for f in F],45)
aero_shell('AERO_wing_upper',upper,1.75,.004,150,34,thU,'carbon',0)
def lower(U,W):
    y=(2*U-1)*.553;q=(y/.553)**2;xl=2.822-.030*q;xt=3.235;x=xl+(xt-xl)*W
    z=1.252+(1.212-1.252)*W-.066*np.sin(pi*W**.85)*(1-.12*q);return np.stack([x,y,z],-1)
aero_shell('AERO_wing_lower',lower,1.106,.004,90,40,lambda U,W:naca(W,.024),'carbon',0)
# gurney flaps (L-section) between fins
FY=(.55,.295)
def gurney(name,S,u0,u1,H,n):
    u=np.linspace(u0,u1,n);W=np.ones(n);p=S(u,W);N=nrm(np.cross(S(u+1e-4,W)-S(u-1e-4,W),S(u,W)-S(u,W-1e-3)));N*=np.sign(N[:,2:3]);X=nrm(S(u,W)-S(u,W-1e-3))
    sec=fillet([(-.020,.0026),(-.0012,.0026),(-.0012,H),(.0012,H),(.0012,-.0022),(.0004,-.0022),(.0004,.0011),(-.020,.0011)],[.0004,.0015,.0010,.0010,.0004,.0,.0,.0004],4)
    return loft(name,[p[i]+X[i]*(sec[:,:1]+.0006)+N[i]*(sec[:,1:]) for i in range(n)],'carbon',ang=40)
gurney('AERO_wing_upper_gurney',upper,.1745,.8255,.0165,60);gurney('AERO_wing_lower_gurney',lower,.012,.988,.010,30)
# vertical fins
outer=[(2.795,1.262),(2.955,1.4300),(3.284,1.4300),(3.284,1.095),(3.10,1.047),(3.02,1.000),(2.965,1.012),(2.838,1.118),(2.793,1.200)]
inner=[(2.868,1.196),(3.008,1.4290),(3.281,1.4290),(3.262,1.190)]
FR=lambda y:((0,y,0),(1,0,0),(0,0,1))
op=dens(fillet(outer,[.02,.055,.012,.03,.10,.025,.03,.05,.03]));ip=dens(fillet(inner,[.01,.06,.012,.006]))
for s,sn in((-1,'L'),(1,'R')):
    plate('AERO_wing_fin_outer_'+sn,op,.0042,FR(s*FY[0]),'carbon',uvrot=.785)
    plate('AERO_wing_fin_inner_'+sn,ip,.0032,FR(s*FY[1]),'carbon',uvrot=.785)
# lower winglet box flowing up into the endplate
def winglet(U,W):
    a=np.clip(U/.42,0,1);b=np.clip((U-.42)/.22,0,1);c=np.clip((U-.64)/.36,0,1)
    r=.034;y=.551+a*(.660-.551)+r*np.sin(b*pi/2)+.006*c;zt=1.092-.0
    k=ss(0,.75,U);xl=2.868+.055*k+.018*c;xt=3.272+.004*k;x=xl+(xt-xl)*W
    z0=1.068+.034*W**1.8-.010*np.sin(pi*W);top=1.262+.030*W
    z=z0+r*(1-np.cos(b*pi/2))+c*(top-z0-r);return np.stack([x,y,z],-1)
w=shell('AERO_wing_endplate_R',winglet,.33,.38,.0035,44,36,'carbon',uvrot=0.);mirY(w,'AERO_wing_endplate_L')
# strake on the endplate box floor + slot vane
def vane(U,W):
    y=.551+U*(.6925-.551);xl=2.955+.02*U;x=xl+(3.262-xl)*W;z=1.150+.032*W**1.6-.012*np.sin(pi*W);return np.stack([x,y,z],-1)
w=aero_shell('AERO_wing_vane_R',vane,.15,.003,10,20,lambda U,W:naca(W,.013),'carbon',0);mirY(w,'AERO_wing_vane_L')
# angle brackets + bolts : lower element to fins, upper element to fins, feet
def bracket(w=.046,a=.020,t=.0018):
    sec=fillet([(0,0),(a,0),(a,t),(t,t),(t,a),(0,a)],[.0003,.0006,.0006,.003,.0006,.0006],4);xs=[-w/2,-w/2+.0005,w/2-.0005,w/2];return me_of(loft('br',[[(x,*q) for q in (sec if 0<i<3 else (sec-.4*a*0-t/2)*.96+t/2)] for i,x in enumerate(xs)],'satin',link=False),'AERO_wing_bracket')
BR=bracket()
def onsurf(S,x,y,ylim,side):
    """point+normal of thick wing skin at x,y"""
    u=.5+.5*y/ylim;W=np.linspace(0,1,400);p=S(np.full(400,u),W);i=int(np.argmin(abs(p[:,0]-x)));w0=np.clip(W[i],.01,.99);a=S(u,w0-.004);b=S(u,w0+.004);t=nrm(b-a);n=np.array([-t[2],0,t[0]]);n*=np.sign(n[2])*side;return S(np.array(u),np.array(w0)),n,t
def addbr(S,thm,x,y,ylim,side,inw):
    p,n,t=onsurf(S,x,y,ylim,side);W=(x-2.8)/.43 if thm=='l' else (x-3.043)/.22;h=float(naca(np.array(np.clip(W,0,1)),.024 if thm=='l' else .0225))
    y0=y+inw*(.0042 if abs(abs(y)-.55)<.01 else .0032);base=np.array([p[0],y0,p[2]])+n*(h-.0002)
    zv=Vector(n);yv=Vector((0,inw,0));xv=yv.cross(zv)
    m=Matrix.Translation(base)@Matrix((xv,yv,zv)).transposed().to_4x4()
    CNT['br']=CNT.get('br',0)+1;o=bpy.data.objects.new('AERO_wing_bracket_%02d'%CNT['br'],BR);o.matrix_basis=m;COL.objects.link(o)
    for dx in(-.014,.014):
        place(bolt,'AERO_bolt',m@Vector((dx,.0125,.0017)),zv,dx*9);place(bolt,'AERO_bolt',m@Vector((dx,.0017,.0125)),yv,dx*7)
for s in(-1,1):
    for y,inw in((.55,-1),(.295,-1),(.295,1)):
        addbr(lower,'l',2.93 if y>.5 else 2.96,s*y,.553,1,s*inw);addbr(lower,'l',3.17,s*y,.553,1,s*inw)
    addbr(upper,'u',3.16,s*.55,.575/.70,-1,-s);addbr(upper,'u',3.16,s*.295,.575/.70,-1,-s)
    # visible bolt heads on the outer faces of outer fins (backing brackets) and body-foot row
    for x,z in((2.915,1.186),(2.945,1.180),(3.156,1.200),(3.184,1.204)): place(bolt,'AERO_bolt',(x,s*.5542,z),(0,s,0),x*40)
    for x,z in((2.900,1.095),(2.945,1.055),(2.99,1.03),(3.05,1.045)):
        place(bolt,'AERO_bolt',(x,s*(.55-.0042),z),(0,-s,0),x*30)
# feet: machined flange each side, inner face
ft=[(2.86,1.112),(2.985,.998),(3.075,1.020),(3.085,1.062),(3.02,1.052),(2.875,1.135)]
for s,sn in((-1,'L'),(1,'R')): plate('AERO_wing_foot_'+sn,dens(fillet(ft,.010)),.0018,FR(s*(.55-.0042-.0016)),'satin',re=.0008,k=3)
for o in [o for o in COL.objects if o.data==bolt]:
    if o.location.z<1.10 and o.location.x>2.88 and abs(abs(o.location.y)-.5458)<1e-3: o.location.y-=math.copysign(.0034,o.location.y)
# ================================================================== 2. MIRRORS
def mirror_side():
    parts=[];cen=np.array([0,0,0.]);L=.150;hy,hz=.0775,.047
    xs=np.r_[0,(1-np.cos(np.linspace(0,pi/2,22)))[1:]]  # from nose
    secs=[]
    for q in np.linspace(.0,1,30):
        s=max(q,1e-4)**1.7;k=(1-(1-s)**2.3)**(1/2.1)
        cy=-.016*(1-s)**1.5;cz=.004*(1-s);e=2.35+2.0*s
        r=ell(hy*k,hz*(k**1.06),56,e);secs.append(np.c_[np.full(56,-L+L*s)+.0,cy+r[:,0]+.010*s*0,cz+r[:,1]])
    # rim roll, bezel, recess
    r0=ell(hy,hz,56,4.35)
    for dx,k in((.0025,.0006),(.0040,.0022),(.0043,.0040),(.0036,.0055),(.0010,.0062),(-.0045,.0064)):
        rr=ell(hy-k,hz-k,56,4.35);secs.append(np.c_[np.full(56,dx),rr[:,0],rr[:,1]])
    parts.append(loft('house',secs,'plastic',cap=True,ang=40,link=False))
    # part line groove strip near rim (separate bezel ring)
    ring=[]
    for dx,k in((-.0200,-.0002),(-.0195,.0009),(-.0180,.0009),(-.0175,-.0002)): 
        s=(L+dx)/L;kk=(1-(1-s)**2.3)**(1/2.1);rr=ell(hy*kk+k,hz*kk**1.06+k,56,2.35+2*s);ring.append(np.c_[np.full(56,dx),rr[:,0]-.016*(1-s)**1.5,rr[:,1]+.004*(1-s)])
    parts.append(loft('ring',ring,'rubber',cap=False,ang=30,link=False))
    # glass, slightly convex
    G=[]
    for k in(1,.97,.8,.6,.4,.2,.02):
        rr=ell((hy-.0068)*k,(hz-.0068)*k,56,4.35);G.append(np.c_[-.0022+.0022*(1-k*k)-(.0010 if k==1 else 0),rr[:,0],rr[:,1]] if False else np.c_[-.0020+.0022*(1-(rr[:,0]/hy)**2*.7-(rr[:,1]/hz)**2*.3)*1.0-(.0012 if k==1 else 0),rr[:,0],rr[:,1]])
    g=loft('glass',G,'glass',cap=True,ang=60,link=False);parts.append(g)
    H=Matrix.Translation((.676,.912,1.058))@Matrix.Rotation(math.radians(-9),4,'Z')@Matrix.Rotation(math.radians(3),4,'Y')
    for p in parts: mv(p,H)
    # stalk: flat aerofoil arm out of the door triangle, then curving up into the housing
    path=spline([(.628,.725,.962),(.626,.775,.9625),(.623,.835,.964),(.619,.878,.968),(.614,.903,.984),(.611,.910,1.008),(.610,.911,1.034)],44)
    def sec(t):
        w=.041-.010*float(ss(0,.5,t))+.004*float(ss(.75,1,t));h=.0135-.0035*float(ss(0,.4,t));a=ell(w,h,40,2.5);a[:,1]+=0;return a
    T=nrm(np.gradient(path,axis=0));S=[]
    for i,p in enumerate(path):
        t=T[i];xax=np.array([1.,0,0]);xax=nrm(xax-t*(xax@t));w=np.cross(t,xax);q=sec(i/43);S.append(p+q[:,:1]*xax+q[:,1:]*w)
    parts.append(loft('stalk',S,'plastic',ang=40,link=False))
    # foot : stepped oval base plate with gasket
    def foot(r0):
        out=[]
        for y,k in r0:
            e=ell(.056*k,.026*k,40,2.8);out.append(np.c_[.628+e[:,0],np.full(40,y),.962+e[:,1]])
        return out
    parts.append(loft('gask',foot([(.722,1.05),(.7475,1.05),(.7485,1.035),(.7485,.9)]),'rubber',link=False));parts.append(loft('foot',foot([(.735,1.0),(.7535,1.0),(.7555,.985),(.7565,.95),(.7575,.88),(.760,.80),(.766,.735),(.776,.70)]),'plastic',link=False))
    return parts
mr=join('AERO_mirror_R',mirror_side());mirY(mr,'AERO_mirror_L')
for s in(-1,1):
    for x in(.582,.674): place(bolt,'AERO_bolt',(x,s*.7565,.962),(0,s,0),x)
# ================================================================== 3. ROOF SCOOP
def roof(x,y):
    x=np.asarray(x,float);y=np.asarray(y,float);return 1.388+.030*np.sin(np.clip((x-1.02)/.55,0,1)*pi/2)-.055*np.clip((x-1.7)/.85,0,1)**1.5-.22*y*y
def scoop_dims(v):
    x=1.022+.428*v;hw=.187-.012*ss(0,.5,v)-.060*ss(.45,1,v);h=.041*(1-ss(.35,1.0,v))-.004*ss(.8,1,v);return x,hw,h
def scoop(U,W,inset=0.):
    x,hw,h=scoop_dims(W);hw=hw-inset;h=h-inset
    # cross path: skirt up, rounded shoulder, across
    t=2*U-1;a=np.abs(t);sg=np.sign(t);r=.024
    f=np.clip(a/.70,0,1);b=np.clip((a-.70)/.16,0,1);c=np.clip((a-.86)/.14,0,1)
    y=f*(hw-r)+r*np.sin(b*pi/2)+.003*c;drop=r*(1-np.cos(b*pi/2))+c*(.041+.010-r)
    lead=.020*(1-f**2)*0+0.026*ss(.6,1,a)*(1-W)**3     # intake sides swept rearwards
    X=x+lead;z=roof(X,y*0+0)-.22*y*y+h-drop
    return np.stack([X,y*sg,z],-1)
shell('AERO_roof_scoop_skin',scoop,.44,.43,.0022,70,50,'accent',ang=50)
def scoop_in(U,W):
    p=scoop(U,W*.10+.006,.0060);return p
# intake floor (lower lip) and dark duct
def sfloor(U,W):
    y=(2*U-1)*.176;x=1.030+.09*W+.022*(np.abs(2*U-1)**4)*(1-W);return np.stack([x,y,roof(x,0)-.22*y*y+.0035],-1)
shell('AERO_roof_scoop_lip',sfloor,.35,.09,.003,40,10,'accent',ang=50)
def honeycomb(name,W,H,cell,wall,depth,xf,inside,mat):
    """hex grid in (y,z), open cells with walls; xf maps (y,z,d)->xyz"""
    V=[];F=[];dx=cell;dy=cell*math.sqrt(3)/2;ro=(cell)/math.sqrt(3);ri=(cell-wall)/math.sqrt(3);a=[pi/6+pi/3*i for i in range(6)]
    j=0;z=-H/2
    while z<=H/2:
        y=-W/2+(dx/2 if j%2 else 0)
        while y<=W/2:
            if inside(y,z):
                k=len(V)
                for r,d in((ro,0),(ri,0),(ri,depth)):
                    for t in a: V.append(xf(y+r*math.cos(t),z+r*math.sin(t),d))
                for i in range(6):
                    n=(i+1)%6;F.append((k+i,k+n,k+6+n,k+6+i));F.append((k+6+i,k+6+n,k+12+n,k+12+i))
            y+=dx
        z+=dy;j+=1
    return mk(name,V,F,mat,None,20)
def inscoop(y,z):
    hw=.180;return abs(y)<hw and z<.0165-.018*max(0,(abs(y)-(hw-.018))/.018)**2
honeycomb('AERO_roof_scoop_mesh',.36,.044,.0066,.0011,.008,lambda y,z,d:(1.052+d,y,float(roof(1.052,0))-.22*y*y+.0195+z),inscoop,'mesh')
def back(U,W):
    y=(2*U-1)*.180;return np.stack([np.full_like(y,1.068),y,roof(1.068,0)-.22*y*y+.034*W],-1)
shell('AERO_roof_scoop_duct',back,.36,.034,.0006,24,3,'black')
for s in(-1,1):
    for x in(1.17,1.30):
        v=(x-1.022)/.428;_,hw,h=scoop_dims(v);y=float(hw)-.05;place(bolt,'AERO_bolt',(x,s*y,float(roof(x,0))-.22*y*y+float(h)+.0020),(0.0,s*.05,1))
# ================================================================== 4. ANTENNAS
def onroof(x,y): 
    e=.01;n=nrm(np.array([-(roof(x+e,y)-roof(x-e,y))/2/e,-(roof(x,y+e)-roof(x,y-e))/2/e,1.]));return (x,y,float(roof(x,y))),n
whip=join('AERO_antenna_whip',[lathe('a',[(.021,-.018),(.021,.002),(.0202,.0045),(.0180,.0062),(.0125,.0095),(.0095,.015),(.0082,.024),(.0074,.034),(.0066,.036),(.0060,.0375),(.0,.0375)],'rubber',36),
  lathe('b',[(.0042,.037),(.0042,.050),(.0036,.0515),(.0024,.052)],'steel',24),
  lathe('c',[(.0021,.052),(.0021,.085),(.0016,.087),(.0014,.12),(.0011,.243),(.0011,.2435)],'satin',14),lathe('d',[(.0011,.2425),(.0024,.2435),(.0028,.2458),(.0024,.2481),(0,.249)],'rubber',14)])
whip.matrix_basis=Matrix.Translation(onroof(1.60,0)[0])@Matrix.Rotation(math.radians(3),4,'Y')
stub=me_of(join('s',[lathe('a',[(.0165,-.018),(.0165,.0025),(.0155,.0045),(.0105,.0062),(.0088,.0085)],'rubber',32),lathe('b',[(.0088,.006),(.0086,.010),(.0076,.040),(.0066,.052),(.0050,.0560),(.0025,.0578),(0,.0582)],'plastic',28)],False),'AERO_antenna_stub')
for y in(-.30,.30): p,n=onroof(1.95,y);place(stub,'AERO_antenna_stub',p,(n[0],n[1]*.4,1))
P=[]
pk=[(-.016,1.03),(.002,1.03),(.003,1.0),(.0125,.975),(.0155,.945),(.0175,.88),(.0183,.78)]
P.append(loft('p',[[(x*k,y*k,z) for x,y in rrect(.080,.052,.014)] for z,k in pk],'plastic',ang=45,link=False))
P.append(loft('g',[[(x*k,y*k,z) for x,y in rrect(.080,.052,.014)] for z,k in((-.016,1.10),(.0012,1.10),(.0018,1.08),(.0018,1.0))],'rubber',ang=45,link=False))
pu=join('AERO_gps_puck',P);p,n=onroof(2.35,0);pu.matrix_basis=frameM(p,n)
for d in(-.031,.031): pass
# roof vent: low hooded extractor, opening rearwards
def vent(U,W):
    t=2*U-1;a=abs(t);x=2.035+.150*W;hw=.070-.022*(1-ss(0,.7,W));h=.020*ss(0,.85,W)+.0;y=hw*np.sin(t*pi/2)**1*1.0;prof=(1-np.abs(np.sin(t*pi/2))**6)
    z=roof(x,0)-.22*y*y-.012+(h+.012)*prof;return np.stack([x,y,z],-1)
shell('AERO_roof_vent',vent,.17,.15,.0017,44,26,'accent',ang=50)
honeycomb('AERO_roof_vent_mesh',.124,.030,.0066,.0011,.006,lambda y,z,d:(2.168-d,y,float(roof(2.168,0))+.003+z),lambda y,z:abs(y)<.064 and z<.0125*(1-(abs(y)/.074)**6) ,'mesh')
def vb(U,W): y=(2*U-1)*.062;return np.stack([np.full_like(y,2.155),y,roof(2.155,0)-.22*y*y+.0145*W*(1-(np.abs(y)/.075)**6)],-1)
shell('AERO_roof_vent_duct',vb,.12,.02,.0005,10,3,'black')
# ================================================================== 5. WIPERS
def xb(y): return .27+.18*(np.asarray(y)/.62)**2
def glassz(x,y): return .985+(x-xb(y))*(1.36-.985)/(1.02-xb(y)*0-.27)
GN=np.array([-.447,0,.894])
def gpt(d,y,h=0.):  # d metres up from the base line, h off glass
    x=xb(y)+d;e=.002;sx=.5;sy=(glassz(x,y+e)-glassz(x,y-e))/2/e;n=nrm(np.array([-sx,-sy,1.]));return np.array([x,y,float(glassz(x,y))])+n*h,n
def wiper(tag,yp,y0,y1):
    parts=[];n=44;ys=np.linspace(y0,y1,n);d=.052
    for i_,(sec,mt,h) in enumerate(((fillet([(-.0012,0),(.0012,0),(.0012,.0035),(.0040,.0045),(.0040,.0075),(-.0040,.0075),(-.0040,.0045),(-.0012,.0035)],.0004,3),'rubber',.0006),
                      (fillet([(-.0065,.0068),(.0075,.0068),(.0078,.0085),(.0030,.0115),(-.0010,.0165),(-.0030,.0168),(-.0052,.0115)],.0012,4),'plastic',.0006))):
        S=[]
        for k,y in enumerate(ys):
            p,nn=gpt(d,y);p2,_=gpt(d,y+.001);t=nrm(p2-p);s=nrm(np.cross(nn,t));f=1-.35*ss(.92,1,k/(n-1))-.35*ss(.92,1,1-k/(n-1)) if i_ else 1
            S.append(p+nn*h+(sec[:,:1]*s*f+sec[:,1:]*nn*(f if i_ else 1)))
        parts.append(loft('b',S,mt,ang=35,link=False))
    ym=(y0+y1)/2;pc,nc=gpt(d,ym,.015)
    pv,nv=gpt(-.030,yp,-.004);pv=pv+np.array([0,0,.012])
    # arm : cast head -> pressed steel channel -> hook over blade centre
    dirv=nrm(pc-pv);side=nrm(np.cross(nv,dirv));path=spline([pv+nv*.010,pv+dirv*.035+nv*.017,pv+(pc-pv)*.45+nv*.017,pv+(pc-pv)*.82+nc*.010,pc+nc*.004],40)
    def asec(t):
        w=.0125-.0062*float(ss(.08,.5,t))-.0015*float(ss(.5,1,t));h=.0070-.0040*float(ss(.12,.3,t));return fillet([(-w,-h),(w,-h),(w*.82,h),(-w*.82,h)],.0016,4)
    parts.append(sweep('arm',path,asec,'satin',up=nv,ang=35))
    # hinge pin, spindle nut cap, blade adapter
    hp=lathe('hp',[(0,-.0150),(.0030,-.0150),(.0034,-.0146),(.0034,.0146),(.0030,.0150),(0,.0150)],'steel',18);mv(hp,frameM(pv+dirv*.034+nv*.016,side));parts.append(hp)
    cp=lathe('cp',[(.0150,-.030),(.0150,.006),(.0145,.012),(.0125,.0165),(.0090,.0195),(.0045,.0208),(0,.0212)],'rubber',36);mv(cp,frameM(pv,nv));parts.append(cp)
    bt=nrm(gpt(d,ym+.01)[0]-gpt(d,ym-.01)[0]);bs=np.cross(nc,bt);ad=[]
    for a,k in((-.024,.75),(-.022,.95),(-.012,1),(.012,1),(.022,.95),(.024,.75)):
        q=fillet([(-.0085,-.008),(.0085,-.008),(.0075,.0045),(-.0075,.0045)],.002,4)*k;ad.append(pc+bt*a+q[:,:1]*bs+q[:,1:]*nc)
    parts.append(loft('ad',ad,'plastic',ang=35,link=False));return join('AERO_wiper_'+tag,parts)
wiper('L',-.50,-.565,-.035);wiper('R',.075,.030,.560)
# ================================================================== 6. SIDE SKIRTS
def skirt():
    n=120;xs=np.linspace(.42,2.18,n);S=[]
    for i,x in enumerate(xs):
        q=(x-.42)/1.76;f0=float(ss(0,.10,q));kick=float(ss(.80,1,q));fl=float(ss(.05,.75,q))
        e=.880+.026*fl+.012*kick-.045*(1-f0);zt=.262+.006*q+.016*kick;zb=.187+.012*kick**1.5;lip=.216+.050*kick**1.4+.004*fl
        ins=.030+.006*math.sin(q*pi)
        poly=[(.738,zb),(e-.050,zb),(e-.010,lip-.014),(e,lip-.003),(e-.001,lip+.005),(e-.006,lip+.006),(e-.014,lip-.001),(e-ins-.018,lip+.010),(e-ins-.034,zt-.012),(.795,zt),(.738,zt+.004)]
        S.append(np.c_[np.full(1,x).repeat(1)*0+0] if False else (x,fillet(poly,[.004,.020,.012,.0035,.0022,.0022,.010,.012,.012,.012,.003],6)))
    secs=[np.c_[np.full(len(p),x),p] for x,p in S]
    # rounded ends
    def shrink(sec,k,dx): c=sec.mean(0);r=c+(sec-c)*[1,k,k];r[:,0]+=dx;return r
    secs=[shrink(secs[0],.90,-.003),shrink(secs[0],.965,-.0022)]+secs+[shrink(secs[-1],.965,.0022),shrink(secs[-1],.90,.003)]
    return loft('AERO_skirt_R',secs,'kevlar',ang=42)
sk=skirt();mirY(sk,'AERO_skirt_L')
for s in(-1,1):
    for x in np.linspace(.60,2.02,6): place(dzus,'AERO_dzus',(x,s*.808,.2632+.006*(x-.42)/1.76),(0,s*.10,1),x*3)
# two vertical winglet tabs at the rear end of each skirt
tab=dens(fillet([(1.955,.222),(2.05,.231),(2.12,.247),(2.174,.262),(2.174,.326),(2.135,.326),(2.05,.262)],[.004,.05,.05,.004,.010,.02,.05]),.01)
for s,sn in((-1,'L'),(1,'R')): plate('AERO_skirt_tab_'+sn,tab,.0022,((0,s*.9150,0),(1,0,0),(0,0,1)),'kevlar')
# ================================================================== 7. FRONT SPLITTER
half=[(-.870,0),(-.8695,.10),(-.866,.22),(-.853,.38),(-.806,.55),(-.745,.665),(-.655,.772),(-.555,.850),(-.450,.905),(-.352,.9375)]
full=[(x,-y) for x,y in half[:0:-1]]+half
cur=spline(full,170)
tn=nrm(np.gradient(cur,axis=0));inn=np.c_[tn[:,1],-tn[:,0]]*1.0
if inn[85,0]<0: inn=-inn
prof=fillet([(.050,.290),(.034,.3085),(.0105,.3085),(-.0005,.296),(-.0005,.200),(.013,.1855),(.060,.1855),(.060,.1915),(.0165,.1925),(.0070,.203),(.0070,.292),(.0130,.3015),(.031,.3015),(.046,.286)],[.001,.012,.012,.010,.012,.010,.002,.002,.010,.008,.007,.006,.008,.001],6)
secs=[]
for i in range(len(cur)):
    # small dents/waviness from use
    w=.0016*math.sin(i*.31)+.0011*math.sin(i*.83+1)
    q=np.c_[cur[i,0]+inn[i,0]*(prof[:,0]+w),cur[i,1]+inn[i,1]*(prof[:,0]+w),prof[:,1]+.6*w*(prof[:,1]>.25)];secs.append(q)
loft('AERO_splitter_lip',secs,'comp',ang=42)
ed=cur+inn*.055;ed=ed[(ed[:,0]<-.352)]
poly=np.r_[ed,[[-.352,ed[-1,1]]],[[-.352,ed[0,1]]]] if ed[-1,0]<-.353 else ed
plate('AERO_splitter_floor',dens(poly,.03),.003,((0,0,.1885),(1,0,0),(0,1,0)),'comp',re=.001,k=2)
for i in(12,34,58,111,135,157):
    p=cur[i]+inn[i]*.0225;place(dzus,'AERO_dzus',(p[0],p[1],.3085),(0,0,1),i)
for i in(20,46,72,97,123,149):
    p=cur[i]-inn[i]*.0008;place(bolt,'AERO_bolt',(p[0],p[1],.222),(-inn[i][0],-inn[i][1],0),i)
# ================================================================== 8. DIFFUSER + EXHAUST
def diff_mid(y,w):
    """w 0 top edge -> 1 front underside"""
    ctrl=np.array([(3.205,.425),(3.243,.418),(3.252,.385),(3.238,.340),(3.190,.300),(3.10,.266),(3.02,.249),(2.95,.243)]);
    from scipy.interpolate import CubicSpline
    d=np.r_[0,np.cumsum(np.linalg.norm(np.diff(ctrl,axis=0),axis=1))];f=CubicSpline(d/d[-1],ctrl);p=f(w);x=p[...,0];z=p[...,1]
    a=np.abs(y);hw=.070+.055*ss(.25,.75,w)                       # recess, widening downwards
    rec=(1-ss(hw-.004,hw+.040,a))*ss(.10,.20,w)*(1-ss(.72,.98,w));x=x-.105*rec;z=z+.018*rec*ss(.4,.7,w)
    out=ss(.50,.62,a);x=x-.030*out**1.5;z=z+.022*out*ss(.3,.8,w)
    ch=.0035*(np.cos(a*0)+0)*0;return np.stack([x,y,z+ch],-1)
shell('AERO_diffuser_tray',lambda U,W:diff_mid((2*U-1)*.612,W),1.23,.40,.0026,190,44,'under',ang=50)
for y in(.205,.43):
    w=np.linspace(.20,.985,40);mid=diff_mid(np.full(40,y),w);base=np.c_[mid[:,0],mid[:,2]];t=nrm(np.gradient(base,axis=0));nn=np.c_[t[:,1],-t[:,0]];nn=nn if nn[5,0]>0 else -nn
    low=fillet([base[0]+[.002,0],(3.246,.236),(2.985,.226),base[-1]],[0,.014,.03,0],8);poly=np.r_[low,(base-nn*.004)[::-1]]
    for s,sn in((-1,'L'),(1,'R')): plate('AERO_diffuser_strake_%s_%d'%(sn,round(y*1000)),poly,.0024,((0,s*y,0),(1,0,0),(0,0,1)),'under',re=.0018,k=3)
for s in(-1,1):
    for y in(.12,.32,.53):
        p=diff_mid(np.array([s*y]),np.array([.10]))[0];q=diff_mid(np.array([s*y]),np.array([.13]))[0];t=nrm(q-p);place(dzus,'AERO_dzus',p+np.array([-t[2],0,t[0]])*.0026,(-t[2],0,t[0]),y*9)
ex=[lathe('o',[(.031,-.20),(.031,-.075),(.0325,-.068),(.0372,-.055),(.0375,-.050),(.0375,-.0030),(.0378,-.0012),(.0374,.0002),(.0364,.0004),(.0357,-.0010),(.0356,-.006)],'exh',64),
    lathe('i',[(.0356,-.006),(.0354,-.05),(.0292,-.064),(.0290,-.18),(0,-.18)],'soot',64),
    lathe('bd',[(.0374,-.0565),(.0388,-.0555),(.0392,-.0535),(.0388,-.0515),(.0374,-.0505)],'exh',64)]
e=join('AERO_exhaust_tip',ex);e.matrix_basis=Matrix.Translation((3.262,0,.360))@Matrix.Rotation(pi/2,4,'Y')@Matrix.Rotation(math.radians(3),4,'Y')
# heat shield collar where pipe leaves the recess
_w=np.linspace(.2,.7,400);_p=diff_mid(np.zeros(400),_w);_i=int(np.argmin(abs(_p[:,2]-.367)));_t=_p[_i+4]-_p[_i-4];_n=(-_t[2],0,_t[0]) if -_t[2]>0 else (_t[2],0,-_t[0])
col=lathe('AERO_exhaust_collar',[(.0360,-.016),(.0360,.004),(.0370,.0065),(.0400,.0070),(.0500,.0068),(.0512,.0058),(.0515,-.016)],'steel',56,link=True);col.matrix_basis=frameM(tuple(_p[_i]),_n)
# ================================================================== 9. DETAILS
def strap():
    # webbing loop: two plies pinched at the clamp, teardrop loop hanging outwards (local +X out, Z up)
    path=spline([(-.030,0,.0022),(.004,0,.0024),(.030,0,.0065),(.060,0,.0150),(.088,0,.0165),(.106,0,.004),(.105,0,-.013),(.088,0,-.0215),(.060,0,-.0165),(.030,0,-.0065),(.004,0,-.0024),(-.030,0,-.0022)],90)
    sec=fillet([(-.0175,-.0014),(.0175,-.0014),(.0175,.0014),(-.0175,.0014)],.0012,4)
    S=[];T=nrm(np.gradient(path,axis=0))
    for i,p in enumerate(path):
        t=T[i];s=np.array([0,1.,0]);w=np.cross(t,s);S.append(p+sec[:,:1]*s*(1+.02*math.sin(i*.5))+sec[:,1:]*w)
    pr=[loft('s',S,'strap',ang=50,link=False)]
    cl=[(x,y) for x,y in rrect(.030,.052,.005)]
    for z in(.0046,-.0046): pr.append(mv(plate('c',cl,.0012,XY,'steel',re=.0006,k=2,link=False),Matrix.Translation((.006,0,z))))
    # stitching
    for i in range(7):
        for zz in(1,):
            b=lathe('t',[(0,-.0010),(.0005,-.0008),(.0007,0),(.0005,.0008),(0,.0010)],'white',8);b.matrix_basis=Matrix.Translation((.0265,-.0125+i*.00417,.0072))@Matrix.Rotation(pi/2,4,'Y')@Matrix.Diagonal((1,1,2.0,1));pr.append(b)
    for y in(-.0215,.0215):
        b=bpy.data.objects.new('b',bolt.copy());b.matrix_basis=Matrix.Translation((.006,y,.0058));pr.append(b)
    return me_of(join('s',pr,False),'AERO_tow_strap')
ST=strap()
def pl(name,loc,rot,me): o=bpy.data.objects.new(name,me);o.matrix_basis=Matrix.Translation(loc)@rot;COL.objects.link(o)
pl('AERO_tow_strap_front',(-.842,.330,.365),Matrix.Rotation(pi,4,'Z')@Matrix.Rotation(math.radians(24),4,'Y')@Matrix.Rotation(math.radians(6),4,'X'),ST)
pl('AERO_tow_strap_rear',(3.262,.330,.452),Matrix.Rotation(math.radians(28),4,'Y')@Matrix.Rotation(math.radians(-5),4,'X'),ST)
# bonnet pin : scuff plate, stud with cross hole, quick-release R-clip with lanyard eye
def pin():
    P=[lathe('pl',[(.0068,-.004),(.0068,.0012),(.0080,.0024),(.0105,.0026),(.0200,.0016),(.0236,.0011),(.0246,.0003),(.0247,-.006)],'alu',48),
       lathe('st',[(0,.0245),(.0022,.0243),(.0042,.0230),(.0052,.0205),(.0054,.018),(.0054,-.012)],'steel',28),
       lathe('nt',[(.0056,.0022),(.0088,.0022,1),(.0092,.0030,1),(.0092,.0062,1),(.0086,.0070,1),(.0056,.0070)],'steel',36,ang=25)]
    P.append(mv(lathe('rv',[(.0026,-.002),(.0026,.0010),(.0018,.0020),(0,.0023)],'steel',14),Matrix.Translation((.0175,0,.0014)))) 
    P.append(mv(lathe('rv',[(.0026,-.002),(.0026,.0010),(.0018,.0020),(0,.0023)],'steel',14),Matrix.Translation((-.0175,0,.0014))))
    path=spline([(-.017,0,.0125),(0,0,.0125),(.020,0,.0125),(.0268,.0020,.0123),(.0300,.0070,.0120),(.0268,.0118,.0120),(.0205,.0112,.0121),(.0130,.0072,.0124),(.0060,.0068,.0126),(.0,.0078,.0127),(-.0060,.0068,.0128),(-.0130,.0090,.0130)],110)
    P.append(sweep('clip',path,ell(.00115,.00115,10),'steel',up=(0,0,1)))
    # split ring + short lanyard to rivet
    a=np.linspace(0,2*pi,40);rg=np.c_[.0345+.0062*np.cos(a),.0070+.0062*np.sin(a),.0112+.0010*np.sin(a)]
    P.append(sweep('ring',rg,ell(.0007,.0007,8),'steel'))
    ln=spline([(.0400,.0060,.0100),(.0440,-.0020,.0040),(.0420,-.0110,.0022),(.0330,-.0165,.0022),(.0240,-.0120,.0030),(.0178,-.0010,.0042)],60)
    P.append(sweep('lan',ln,ell(.0008,.0008,8),'red'));return me_of(join('p',P,False),'AERO_bonnet_pin')
PN=pin();HN=(-.265,0,.964)
for i,(x,y,z) in enumerate(((-.45,-.5,.80),(-.45,.5,.80),(.15,-.45,.965),(.15,.45,.965))): place(PN,'AERO_bonnet_pin',(x,y,z),(HN[0],.10*np.sign(y),HN[2]),(.5 if y>0 else -.7)+i*.35)
# fuel filler cap
F=[lathe('f',[(.052,-.022),(.052,.0020),(.0510,.0032),(.0480,.0036),(.0425,.0036),(.0418,.0028),(.0418,-.004)],'satin',64),
   lathe('c',[(0,.0090),(.0200,.0092),(.0330,.0086),(.0375,.0070),(.0392,.0045),(.0394,-.004)],'alu',64)]
g=plate('g',dens(fillet([(-.031,-.0065),(.031,-.0065),(.031,.0065),(-.031,.0065)],.0062),.006),.0060,((0,0,.0135),(1,0,0),(0,1,0)),'alu',re=.0028,link=False);F.append(g)
for i in range(6):
    b=bpy.data.objects.new('b',bolt.copy());b.matrix_basis=Matrix.Translation((.0468*math.cos(i*pi/3+.3),.0468*math.sin(i*pi/3+.3),.0034))@Matrix.Scale(.62,4);F.append(b)
f=join('AERO_fuel_cap',F);f.matrix_basis=frameM((2.40,.800,.900),(0,.80,.60),.5)
# battery cut-off switch with sticker
B=[lathe('b',[(.0215,-.020),(.0215,.0022),(.0206,.0036),(.0150,.0042),(.0138,.0060),(.0132,.0125),(.0120,.0140),(0,.0142)],'plastic',44)]
B.append(lathe('s',[(.0062,.013),(.0062,.0215),(.0054,.0225),(0,.0227)],'red',28))
B.append(mv(plate('k',dens(fillet([(-.019,-.0042),(.019,-.0042),(.019,.0042),(-.019,.0042)],.0040),.004),.0058,((0,0,.0275),(1,0,0),(0,1,0)),'red',re=.0020,link=False),Matrix.Rotation(.6,4,'Z')))
for a in(.9,.9+pi): b=bpy.data.objects.new('b',bolt.copy());b.matrix_basis=Matrix.Translation((.0177*math.cos(a),.0177*math.sin(a),.0036))@Matrix.Scale(.5,4);B.append(b)
def flat(poly,z,mt,off): return mv(plate('t',poly,.0002,((0,0,z),(1,0,0),(0,1,0)),mt,re=.0001,k=1,link=False),Matrix.Translation(off))
tri=fillet([(-.017,-.0147),(.017,-.0147),(0,.0147)],.0022,5);off=(.048,0,0)
base=mv(plate('t',fillet([(-.021,-.0185),(.021,-.0185),(0,.0190)],.0035,5),.004,((0,0,-.0032),(1,0,0),(0,1,0)),'white',re=.0002,k=2,link=False),Matrix.Translation(off));B.append(base)
B.append(flat(tri,.0010,'blue',off));B.append(flat(np.array([(.0010,.0062),(-.0040,-.0032),(-.0004,-.0032),(-.0016,-.0112),(.0044,-.0012),(.0008,-.0012),(.0030,.0062)]),.0013,'white',off))
b=join('AERO_battery_cutoff',B);b.matrix_basis=frameM((.235,-.545,.972),(-.25,-.16,.955),pi/2)
# ================================================================== finish
nf=sum(len(o.data.polygons) for o in COL.objects);nt=0
for o in COL.objects:
    o.data.calc_loop_triangles();nt+=len(o.data.loop_triangles)
    o.name=o.name if o.name.startswith('AERO_') else 'AERO_'+o.name
for g in(bpy.data.meshes,bpy.data.materials):
    for x in list(g):
        if x.users==0: g.remove(x)
print('OBJECTS',len(COL.objects),'FACES',nf,'TRIS',nt)
for m in {o.data.name:o.data for o in COL.objects}.values(): print('  %-34s %6d  users %d'%(m.name,len(m.polygons),m.users))
if __name__=='__main__': bpy.ops.wm.save_as_mainfile(filepath='/tmp/w/parts/aero.blend',compress=True)
