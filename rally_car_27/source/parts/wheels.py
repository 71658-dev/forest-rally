"""WHEELS: tyres, rims, brakes, suspension, mudflaps. python3 wheels.py -> wheels.blend"""
import sys, json, math, os
sys.path.insert(0,'/tmp/w')
import numpy as np, bpy, bmesh
from mathutils import Vector, Matrix, geometry
from shapely.geometry import Polygon, LineString, Point
import common
from common import reset, img, mat
HERE='/tmp/w/parts/'
rng=np.random.default_rng(7)
HX=[0.,2.58]; HY=.815; HZ=.325
reset()
COL=bpy.data.collections.new('WHEELS'); bpy.context.scene.collection.children.link(COL)
# ------------------------------------------------------------------ mesh builder
class MB:
    def __init__(s): s.v=[];s.f=[];s.m=[];s.uv=[];s.a=[];s.b=[];s.n=0
    def add(s,v,f,m=0,uv=None,mud=0.,tex=0.):
        v=np.asarray(v,float).reshape(-1,3);k=len(v)
        s.v.append(v);s.f+= [tuple(int(i)+s.n for i in q) for q in f];s.m+=[m]*len(f)
        s.uv.append(np.zeros((k,2)) if uv is None else np.asarray(uv,float))
        s.a.append(np.broadcast_to(np.asarray(mud,float),(k,)));s.b.append(np.broadcast_to(np.asarray(tex,float),(k,)));s.n+=k
        return s
    def mesh(s,name,mats,angle=38,clean=False,flipy=False,wn=False):
        v=np.concatenate(s.v);f=s.f
        if flipy: v=v*[1,-1,1];f=[q[::-1] for q in f]
        me=bpy.data.meshes.new(name);me.from_pydata(v.tolist(),[],f)
        uv=np.concatenate(s.uv);a=np.concatenate(s.a);b=np.concatenate(s.b)
        li=np.empty(len(me.loops),int);me.loops.foreach_get('vertex_index',li)
        l=me.uv_layers.new(name='UVMap');l.data.foreach_set('uv',uv[li].ravel().astype('f'))
        for n_,x in (('mud',a),('tex',b)):
            at=me.attributes.new(n_,'FLOAT','POINT');at.data.foreach_set('value',x.astype('f'))
        me.polygons.foreach_set('material_index',s.m)
        for m in mats: me.materials.append(m)
        me.polygons.foreach_set('use_smooth',[True]*len(f))
        if clean:
            bm=bmesh.new();bm.from_mesh(me);bmesh.ops.recalc_face_normals(bm,faces=bm.faces);bm.to_mesh(me);bm.free()
        me.set_sharp_from_angle(angle=math.radians(angle));me.update()
        return me
def obj(name,me,parent=None,loc=(0,0,0),rot=(0,0,0)):
    o=bpy.data.objects.new(name,me);COL.objects.link(o);o.parent=parent;o.location=loc;o.rotation_euler=rot;return o
# ------------------------------------------------------------------ 2D helpers
def resample(P,seg):
    P=np.asarray(P,float);out=[]
    for i in range(len(P)):
        a,b=P[i],P[(i+1)%len(P)];n=max(1,int(np.ceil(np.linalg.norm(b-a)/seg)))
        out+= [a+(b-a)*k/n for k in range(n)]
    return np.array(out)
def area(P): x,y=P[:,0],P[:,1];return .5*np.sum(x*np.roll(y,-1)-np.roll(x,-1)*y)
def inset(P,d):
    """offset to the left (inside for CCW)."""
    e=np.roll(P,-1,0)-P;e/=np.linalg.norm(e,axis=1)[:,None]+1e-12;n=np.stack([-e[:,1],e[:,0]],1);p=np.roll(n,1,0)
    k=1+np.sum(n*p,1);return P+d*(n+p)/np.maximum(k,.35)[:,None]
def relief(outer,holes,rings,hrings,seg,grid,floor=True,steiner=None):
    """returns (uvh, faces). rings: [(inset,h)...] outer edge base->top; hrings same for holes (bottom->top)."""
    V=[];F=[];n=0;tl=[]
    for k,(L,R) in enumerate([(outer,rings)]+[(h,hrings) for h in holes]):
        L=resample(L,seg if k==0 else seg*.7)
        if (area(L)>0)!=(k==0): L=L[::-1]
        m=len(L);st=n
        for ins,h in R: V.append(np.c_[inset(L,ins),np.full(m,h)]);n+=m
        for r in range(len(R)-1):
            a=st+r*m
            for i in range(m): j=(i+1)%m;F.append((a+i,a+j,a+m+j,a+m+i))
        if k>0 and floor: F.append(tuple(range(st,st+m)))
        tl.append(np.arange(n-m,n))
    V=np.concatenate(V);top=np.concatenate(tl);pts=V[top,:2]
    poly=Polygon(pts[:len(tl[0])],[pts[t] for t in np.split(np.arange(len(top)),np.cumsum([len(t) for t in tl])[:-1])[1:]])
    if not poly.is_valid: poly=poly.buffer(0)
    if steiner is None:
        x0,y0,x1,y1=poly.bounds;g=[(x+(.5*grid if i%2 else 0),y) for i,y in enumerate(np.arange(y0,y1,grid*.87)) for x in np.arange(x0,x1,grid)]
    else: g=steiner
    er=poly.buffer(-grid*.5);import shapely
    g=np.array(g);g=g[shapely.contains_xy(er,g[:,0],g[:,1])] if len(g) and not er.is_empty else np.zeros((0,2))
    ed=[];o=0
    for t in tl: m=len(t);ed+=[(o+i,o+(i+1)%m) for i in range(m)];o+=m
    P=np.r_[pts,g];r=geometry.delaunay_2d_cdt([Vector(p) for p in P],ed,[],0,1e-7)
    h=V[top[0],2];idx=[]
    base=len(V);new=[]
    for i,orig in enumerate(r[3]):
        orig=[q for q in orig]
        if orig and orig[0]<len(top): idx.append(int(top[orig[0]]))
        else: idx.append(base+len(new));new.append((*r[0][i],h))
    if new: V=np.r_[V,np.array(new)]
    tri=np.array([list(f) for f in r[2]]);co=np.array([tuple(q) for q in r[0]])
    c=co[tri].mean(1);ok=shapely.contains_xy(poly,c[:,0],c[:,1])
    for t in tri[ok]:
        q=co[t]
        cr=(q[1,0]-q[0,0])*(q[2,1]-q[0,1])-(q[1,1]-q[0,1])*(q[2,0]-q[0,0])
        if abs(cr)<1e-14: continue
        t=t if cr>0 else t[::-1];t=[idx[i] for i in t]
        if len(set(t))==3: F.append(tuple(t))
    return V,F
def thickline(P,w): return np.array(LineString(P).buffer(w/2,cap_style='flat',join_style='mitre').exterior.coords)[:-1]
def quarter(r,n=3): # convex rounding: list of (inset,drop)
    return [(r*(1-math.cos(a)),-r*(1-math.sin(a))) for a in np.linspace(0,math.pi/2,n+1)]
_n=[]
def noise2(u,v,k=0):
    """tileable smooth-ish fractal noise ~N(0,1); u,v in tiles"""
    while len(_n)<=k:
        z=np.random.default_rng(50+len(_n)).normal(size=(1024,1024));f=np.fft.fftfreq(1024)*1024;q=np.hypot(*np.meshgrid(f,f));q[0,0]=1e9
        b=[(3,1.1),(14,1.0),(60,.9)][len(_n)%3];z=np.fft.ifft2(np.fft.fft2(z)*np.where(q<b[0],0,q**-(b[1]+.6))).real;_n.append(z/z.std())
    from scipy.ndimage import map_coordinates
    return map_coordinates(_n[k],[np.asarray(v)*1024,np.asarray(u)*1024],order=1,mode='grid-wrap')
# ------------------------------------------------------------------ 3D primitives  -> (verts,faces)
def frame(d):
    d=Vector(d).normalized();u=d.orthogonal().normalized();return d,u,d.cross(u)
def revolve(prof,o=(0,0,0),d=(0,-1,0),seg=64,closed=False):
    d,u,w=frame(d);o=Vector(o);V=[];m=len(prof)
    for a,r in prof:
        for i in range(seg): t=2*math.pi*i/seg;V.append(o+d*a+(u*math.cos(t)+w*math.sin(t))*r)
    F=[((k%m)*seg+i,(k%m)*seg+(i+1)%seg,((k+1)%m)*seg+(i+1)%seg,((k+1)%m)*seg+i) for k in range(m if closed else m-1) for i in range(seg)]
    if not closed:
        if prof[0][1]>1e-6: F.append(tuple(range(seg))[::-1])
        if prof[-1][1]>1e-6: F.append(tuple((m-1)*seg+i for i in range(seg)))
    return V,F
def rodprof(L,r,b=.001): return [(0,r-b),(b*.3,r-b*.3),(b,r),(L-b,r),(L-b*.3,r-b*.3),(L,r-b)]
def rod(a,b,r,bev=.001,seg=24):
    a,b=Vector(a),Vector(b);return revolve(rodprof((b-a).length,r,bev),a,b-a,seg)
def tube(P,r,seg=10,cap=True):
    P=[Vector(p) for p in P];n=len(P);R=[r(i/(n-1)) if callable(r) else r for i in range(n)];V=[]
    t=(P[1]-P[0]).normalized();u=t.orthogonal().normalized()
    for i in range(n):
        t=(P[min(i+1,n-1)]-P[max(i-1,0)]).normalized();u=(u-t*u.dot(t)).normalized();w=t.cross(u)
        V+=[P[i]+(u*math.cos(2*math.pi*j/seg)+w*math.sin(2*math.pi*j/seg))*R[i] for j in range(seg)]
    F=[(i*seg+j,i*seg+(j+1)%seg,(i+1)*seg+(j+1)%seg,(i+1)*seg+j) for i in range(n-1) for j in range(seg)]
    if cap: F+=[tuple(range(seg))[::-1],tuple((n-1)*seg+j for j in range(seg))]
    return V,F
def spline(P,n=12):
    P=[Vector(p) for p in P];Q=[2*P[0]-P[1]]+P+[2*P[-1]-P[-2]];o=[]
    for i in range(1,len(Q)-2):
        a,b,c,d=Q[i-1:i+3]
        for k in range(n):
            t=k/n;o.append(.5*((2*b)+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t**3))
    return o+[P[-1]]
def bmout(bm):
    bm.verts.ensure_lookup_table();bm.verts.index_update();r=[v.co.copy() for v in bm.verts],[tuple(v.index for v in f.verts) for f in bm.faces];bm.free();return r
def box(c,s,bev=.002,rot=None,segs=2):
    bm=bmesh.new();bmesh.ops.create_cube(bm,size=1);bmesh.ops.scale(bm,vec=s,verts=bm.verts)
    bmesh.ops.bevel(bm,geom=bm.edges[:],offset=bev,segments=segs,profile=.5,affect='EDGES')
    M=Matrix.Translation(c)@(rot.to_4x4() if rot else Matrix());bmesh.ops.transform(bm,matrix=M,verts=bm.verts);return bmout(bm)
def hexnut(o,d,af,h,bev=.0008,bore=0):
    """hex prism from point o along d; across-flats af, chamfered top."""
    d,u,w=frame(d);o=Vector(o);R=af/math.sqrt(3);V=[];rings=[(0,1,0),(h*.80,1,0),(h*.93,.965,.35),(h,.87,1)]
    N=36
    for a,k,rd in rings:
        for i in range(N):
            t=2*math.pi*i/N;hx=af/2/math.cos((t+math.pi/6)%(math.pi/3)-math.pi/6);hx=min(hx,R*.975);r=(hx*(1-rd)+af/2*rd)*k if rd else hx
            V.append(o+d*a+(u*math.cos(t)+w*math.sin(t))*r)
    F=[(k*N+i,k*N+(i+1)%N,(k+1)*N+(i+1)%N,(k+1)*N+i) for k in range(3) for i in range(N)]
    if bore:
        b=len(V)
        for a,r in ((h,bore*1.08),(h-.0012,bore),(h*.3,bore)): V+=[o+d*a+(u*math.cos(2*math.pi*i/N)+w*math.sin(2*math.pi*i/N))*r for i in range(N)]
        F+=[(3*N+i,3*N+(i+1)%N,b+(i+1)%N,b+i) for i in range(N)]+[(b+k*N+i,b+k*N+(i+1)%N,b+(k+1)*N+(i+1)%N,b+(k+1)*N+i) for k in range(2) for i in range(N)]
    else: F.append(tuple(3*N+i for i in range(N)))
    return V,F
def bolt(o,d,af=.010,h=.006):
    d=Vector(d).normalized();o=Vector(o);a=revolve(rodprof(.0014,af*.85,.0004),o,d,24);b=hexnut(o+d*.0013,d,af,h)
    n=len(a[0]);return list(a[0])+list(b[0]),a[1]+[tuple(i+n for i in f) for f in b[1]]
def cast(parts,voxel=.0022,smooth=6,ratio=.35,cut=()):
    """fuse solids to a cast-looking body: voxel remesh + smooth + decimate"""
    mb=MB()
    for p in parts: mb.add(*p)
    o=bpy.data.objects.new('tmp',mb.mesh('tmp',[],clean=True));bpy.context.scene.collection.objects.link(o)
    tmp=[o]
    m=o.modifiers.new('r','REMESH');m.mode='VOXEL';m.voxel_size=voxel
    for c in cut:
        q=bpy.data.objects.new('cut',MB().add(*c).mesh('cut',[],clean=True));bpy.context.scene.collection.objects.link(q);tmp.append(q)
        b=o.modifiers.new('b','BOOLEAN');b.operation='DIFFERENCE';b.solver='EXACT';b.object=q
    if cut: m=o.modifiers.new('r2','REMESH');m.mode='VOXEL';m.voxel_size=voxel*.8
    m=o.modifiers.new('s','SMOOTH');m.factor=.5;m.iterations=smooth
    m=o.modifiers.new('d','DECIMATE');m.ratio=ratio
    e=o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    V=[v.co.copy() for v in e.vertices];F=[tuple(p.vertices) for p in e.polygons]
    for q in tmp: bpy.data.objects.remove(q)
    return V,F
# ------------------------------------------------------------------ materials (object space so they turn with the wheel)
def nodes(m):
    nt=m.node_tree;n=nt.nodes;L=nt.links
    def N(t,**k):
        x=n.new(t)
        for a,b in k.items(): setattr(x,a,b)
        return x
    def M(op,a,b=None,c=None,clamp=False):
        x=N('ShaderNodeMath',operation=op,use_clamp=clamp)
        for i,v in enumerate((a,b,c)):
            if v is None: continue
            if isinstance(v,(int,float)): x.inputs[i].default_value=v
            else: L.new(v,x.inputs[i])
        return x.outputs[0]
    def mix(f,a,b,mode='MIX'):
        x=N('ShaderNodeMix',data_type='RGBA',blend_type=mode)
        for s,v in ((x.inputs[0],f),(x.inputs[6],a),(x.inputs[7],b)):
            if isinstance(v,(int,float)): s.default_value=v
            elif isinstance(v,tuple): s.default_value=(*v,1)
            else: L.new(v,s)
        return x.outputs[2]
    return N,M,mix,L,n
def objmat(name,base,rough,metal=0.,dust=.5,mudgain=1.,kind='plain',spec=.5,world=0.):
    """dirt: 'mud' vertex attr + object-space noises. dust = thin film amount."""
    m=bpy.data.materials.new('WHEELS_'+name);m.use_nodes=True;N,M,mix,L,n=nodes(m);n.clear()
    b=N('ShaderNodeBsdfPrincipled');o=N('ShaderNodeOutputMaterial');L.new(b.outputs[0],o.inputs[0]);b.name='BSDF_CLEAN'
    tc=N('ShaderNodeTexCoord');oi=N('ShaderNodeObjectInfo');W=M('MULTIPLY',oi.outputs['Random'],20.)
    def noise(sc,det=5,ro=.6,dist=0):
        t=N('ShaderNodeTexNoise',noise_dimensions='4D');t.inputs['Scale'].default_value=sc;t.inputs['Detail'].default_value=det;t.inputs['Roughness'].default_value=ro;t.inputs['Distortion'].default_value=dist
        L.new(tc.outputs['Object'],t.inputs['Vector']);L.new(W,t.inputs['W']);return t.outputs[0]
    big=noise(9,4);mid=noise(38,6,.68);fine=noise(420,3,.7)
    at=N('ShaderNodeAttribute',attribute_name='mud').outputs['Fac']
    c=lambda x:M('SUBTRACT',x,.5)
    film=M('MULTIPLY',M('ADD',M('MULTIPLY',c(big),2.2),M('ADD',M('MULTIPLY',c(mid),1.6),.55)),dust,clamp=True)
    v=M('ADD',M('MULTIPLY',at,mudgain),M('ADD',M('MULTIPLY',c(big),1.3),M('ADD',M('MULTIPLY',c(mid),2.0),M('MULTIPLY',c(fine),.5))))
    if world:
        g=N('ShaderNodeNewGeometry');s=N('ShaderNodeSeparateXYZ');L.new(g.outputs['Position'],s.inputs[0])
        v=M('ADD',v,M('MULTIPLY',M('SUBTRACT',.45,s.outputs[2]),world))
    cake=M('MULTIPLY',M('SUBTRACT',v,.52),5.,clamp=True)
    mudc=mix(M('MULTIPLY',M('ADD',M('MULTIPLY',mid,.8),M('MULTIPLY',fine,.4)),1.,clamp=True),(.062,.042,.026),(.25,.18,.118))
    col=base;ro=rough
    if kind=='tread':
        uv=N('ShaderNodeUVMap',uv_map='UVMap')
        T=[]
        for f,nc in (('albedo',0),('roughness',1),('normal',1)):
            i=N('ShaderNodeTexImage');i.image=img('tire_tread_%s.png'%f,bool(nc));L.new(uv.outputs[0],i.inputs[0]);T.append(i.outputs[0])
        tx=N('ShaderNodeAttribute',attribute_name='tex').outputs['Fac']
        col=mix(tx,base,mix(.35,T[0],mix(1.,T[0],(1.7,1.6,1.5),'MULTIPLY')))
        r=N('ShaderNodeSeparateColor');L.new(T[1],r.inputs[0]);ro=M('ADD',M('MULTIPLY',r.outputs[0],tx),M('MULTIPLY',M('SUBTRACT',1.,tx),rough))
        nm=N('ShaderNodeNormalMap',uv_map='UVMap');L.new(M('MULTIPLY',tx,.7),nm.inputs['Strength']);L.new(T[2],nm.inputs['Color'])
    if kind=='rim':
        # real mud distribution from the reference photo (brown = R-B), projected on the face; scratches procedural
        uv=N('ShaderNodeUVMap',uv_map='UVMap');i=N('ShaderNodeTexImage',extension='CLIP');i.image=img('wheel_rim.png');L.new(uv.outputs[0],i.inputs[0])
        r=N('ShaderNodeSeparateColor');L.new(i.outputs[0],r.inputs[0]);tx=N('ShaderNodeAttribute',attribute_name='tex').outputs['Fac']
        brown=M('MULTIPLY',M('SUBTRACT',M('SUBTRACT',r.outputs[0],r.outputs[2]),.010),22.,clamp=True)
        cake=M('MAXIMUM',cake,M('MULTIPLY',M('MULTIPLY',brown,tx),.8))
        sc=None
        for k,(ang,s1) in enumerate(((.5,1),(2.1,2),(1.2,3))):
            mp=N('ShaderNodeMapping');mp.inputs['Rotation'].default_value=(0,ang,0);mp.inputs['Scale'].default_value=(9,60,900);mp.inputs['Location'].default_value=(s1,0,s1*3)
            L.new(tc.outputs['Object'],mp.inputs[0]);t=N('ShaderNodeTexNoise');t.inputs['Scale'].default_value=1;t.inputs['Detail'].default_value=2;t.inputs['Distortion'].default_value=.15;L.new(mp.outputs[0],t.inputs['Vector'])
            q=M('MULTIPLY',M('SUBTRACT',t.outputs[0],.70),14.,clamp=True);sc=q if sc is None else M('MAXIMUM',sc,q)
        chip=M('MULTIPLY',M('SUBTRACT',noise(260,2,.5),.70),20.,clamp=True)
        sc=M('MAXIMUM',M('MULTIPLY',sc,.55),chip)
        col=mix(sc,col,(.42,.42,.41));ro=mix(sc,(rough,)*3,(.33,)*3)
    if kind=='letter':
        wear=M('MULTIPLY',M('SUBTRACT',M('ADD',M('MULTIPLY',mid,.9),M('MULTIPLY',big,.5)),.685),8.,clamp=True)
        col=mix(wear,base,(.05,.047,.042))
    if kind=='carbon': pass
    col=mix(M('MULTIPLY',film,.75),col,(.15,.115,.082));col=mix(cake,col,mudc)
    L.new(col,b.inputs['Base Color'])
    d_=M('MAXIMUM',M('MULTIPLY',film,.7),cake)
    rr=N('ShaderNodeMix',data_type='FLOAT');L.new(d_,rr.inputs[0]);rr.inputs[3].default_value=.92
    if isinstance(ro,(int,float)): rr.inputs[2].default_value=ro
    else: L.new(ro,rr.inputs[2])
    L.new(rr.outputs[0],b.inputs['Roughness'])
    mt=M('MULTIPLY',M('SUBTRACT',1.,d_),metal);L.new(mt,b.inputs['Metallic'])
    b.inputs['Specular IOR Level'].default_value=spec
    bp=N('ShaderNodeBump');bp.inputs['Strength'].default_value=.55;bp.inputs['Distance'].default_value=.0012
    L.new(M('ADD',M('MULTIPLY',cake,M('ADD',.4,fine)),M('MULTIPLY',fine,.08 if metal else .13)),bp.inputs['Height'])
    if kind=='tread': L.new(nm.outputs[0],bp.inputs['Normal'])
    L.new(bp.outputs[0],b.inputs['Normal'])
    m.diffuse_color=(*base,1);return m
RUB=(.030,.029,.028)
M_TREAD=objmat('tyre_tread',RUB,.75,dust=.42,mudgain=1.12,kind='tread',spec=.35)
M_SIDE=objmat('tyre_sidewall',(.036,.035,.034),.66,dust=.70,mudgain=1.,spec=.4)
M_YEL=objmat('tyre_letter_yellow',(.42,.275,.05),.7,dust=.62,mudgain=.6,kind='letter',spec=.35)
M_STONE=objmat('gravel_stone',(.22,.19,.16),.85,dust=.5,mudgain=1)
M_RIM=objmat('rim_anthracite',(.135,.134,.132),.47,metal=.5,dust=.72,mudgain=1.12,kind='rim')
M_STEEL=objmat('steel_worn',(.22,.205,.19),.40,metal=1.,dust=.60,mudgain=1.05)
M_DISC=objmat('brake_disc',(.40,.385,.37),.30,metal=1.,dust=.12,mudgain=.9)
M_IRON=objmat('cast_iron',(.10,.085,.075),.62,metal=.6,dust=.6,mudgain=.9)
M_CAL=objmat('caliper_anodised',(.30,.20,.075),.40,metal=.8,dust=.5,mudgain=.7)
M_UPR=objmat('upright_cast',(.20,.20,.20),.5,metal=.8,dust=.6,mudgain=.8,world=.8)
M_ARM=objmat('arm_black',(.035,.035,.037),.45,metal=.2,dust=.55,mudgain=.8,world=1.6)
M_RED=objmat('spring_red',(.52,.018,.012),.36,dust=.30,mudgain=.6,world=.6)
M_DAMP=objmat('damper_body',(.33,.33,.34),.33,metal=.95,dust=.5,mudgain=.7,world=.6)
M_CHR=objmat('damper_rod',(.62,.62,.62),.12,metal=1.,dust=.08,mudgain=.4)
M_BOOT=objmat('boot_rubber',(.022,.022,.022),.55,dust=.6,mudgain=.8,world=1.)
M_FLAP=objmat('mudflap',(.022,.021,.020),.55,dust=.75,mudgain=1.,world=1.6)
M_BLK=objmat('hose_black',(.02,.02,.02),.4,dust=.4)
# ------------------------------------------------------------------ TYRE
A=np.array([(0,.3195),(.03,.3193),(.055,.3184),(.075,.3168),(.087,.3138),(.0945,.3080),(.0995,.2995),(.1030,.288),(.1054,.275),(.1064,.262),(.1058,.248),(.1037,.236),(.1008,.2265),(.0980,.2200),(.0935,.2150),(.0870,.2115),(.080,.2085)])
from scipy.interpolate import CubicSpline
s=np.r_[0,np.cumsum(np.hypot(*np.diff(A,axis=0).T))]
Amir=np.r_[A[:0:-1]*[-1,1],A];smir=np.r_[-s[:0:-1],s];PS=CubicSpline(smir,Amir);DS=PS.derivative();TMAX=s[-1]
fine_t=np.linspace(0,TMAX,3000);R_T=lambda r:float(np.interp(-r,-PS(fine_t)[:,1],fine_t))  # arc param at radius r (sidewall)
RT=.3280
def tyre_pos(t,th,h):
    p=PS(np.clip(t,-TMAX,TMAX));d=DS(np.clip(t,-TMAX,TMAX));d/=np.linalg.norm(d,axis=-1)[...,None]
    n=np.stack([-d[...,1],d[...,0]],-1);q=p+n*np.asarray(h)[...,None];return np.stack([q[...,1]*np.cos(th),q[...,0],q[...,1]*np.sin(th)],-1)
mb=MB();W=.205;PX=W/1024;REP=10
smooth=lambda x,a,b:np.clip((x-a)/(b-a),0,1)**2*(3-2*np.clip((x-a)/(b-a),0,1))
# carcass (ribs on sidewalls)
ribs=[(.2905,.0010),(.2868,.0010),(.2831,.0010),(.2794,.0010),(.2290,.0016),(.2215,.0012)]
ts=list(np.linspace(-.098,.098,40));side=[]
for r,h in ribs: c=R_T(r);side+=[c-.0014,c-.0009,c-.0003,c+.0003,c+.0009,c+.0014]
side=np.array(sorted(side));fill=np.linspace(.101,TMAX,34);fill=fill[np.min(abs(fill[:,None]-side[None]),1)>.0016]
side=np.sort(np.r_[side,fill]);ts=np.sort(np.r_[ts,side,-side]);SEG=320
tt,th=np.meshgrid(ts,np.arange(SEG)/SEG*2*np.pi)
h=np.zeros_like(tt)
for r,a in ribs: h+=a*np.clip((.00125-abs(abs(tt)-R_T(r)))/.0006,0,1)
gz=1-smooth(abs(tt),.082,.098)                          # groove zone: caked mud relief
u_=th/2/np.pi*4;h+=gz*(.0006+.0011*np.clip(noise2(u_,tt/W,0)*.5+noise2(u_*2,tt/W*2,1)*.5+.2,-.6,2.2))
h+=(1-gz)*(1-smooth(-PS(tt)[...,1],-.232,-.222))*.00020*noise2(u_,tt/W,1)
# fine radial moulding witness marks & wear-indicator ticks
V=tyre_pos(tt,th,h).reshape(-1,3);n=len(ts)
F=[(i*n+j,((i+1)%SEG)*n+j,((i+1)%SEG)*n+j+1,i*n+j+1) for i in range(SEG) for j in range(n-1)]
rr=PS(tt)[...,1]
mud=(gz*.62+(1-gz)*(.12+.26*smooth(rr,.262,.300)+.32*smooth(-rr,-.226,-.212)));tex=(1-smooth(abs(tt),.090,.100))*.85
# UV seam-safe: duplicate handled by unwrapped theta in uv (REP tiles) with last ring duplicated
V2=np.r_[V,V[:n]];uv=np.c_[(tt/W+.5).ravel(),(th/2/np.pi*REP).ravel()];uv=np.r_[uv,np.c_[(ts/W+.5),np.full(n,REP)]]
F=[(i*n+j,(i+1)*n+j,(i+1)*n+j+1,i*n+j+1) for i in range(SEG) for j in range(n-1)]
midt=.5*(ts[1:]+ts[:-1])
Fm=[0 if abs(midt[j])<.099 else 1 for i in range(SEG) for j in range(n-1)]
mb.add(V2,F,0,uv,np.r_[mud.ravel(),mud[0]],np.r_[tex.ravel(),tex[0]]);mb.m[:]=Fm
# tread blocks
BL=json.load(open(HERE+'wheels_blocks.json'));CIRC=2*np.pi*RT;TILE=CIRC/REP;KV=TILE/1024 # v scale (matches tile height)
polys=[]
for b in BL:
    P=np.array(b['p'],float);k=b['k'];hl=[]
    if k=='LS': P[0,0]=P[-1,0]=-68
    if k=='RS': P[2,0]=P[3,0]=1092
    loc=lambda q:np.c_[(np.asarray(q,float)[:,0]-512)*PX,-np.asarray(q,float)[:,1]*KV]
    base=loc(P);bar=k[0]=='b';polys.append((base,bar))
    hl=[thickline(loc(z),.0013) for z in b['s']]
    ym=P[:,1].mean()
    if k in('LS','RS'): # shoulder notch + sidewall lug groove
        nx=(27,57) if k=='LS' else (968,998);ny=ym+(5 if k=='LS' else 6)
        hl.append(loc([(nx[0],ny-14),(nx[1],ny-14),(nx[1],ny+14),(nx[0],ny+14)]))
    H=.0045 if bar else RT-.3195
    top=lambda t:H if bar else H
    R=[(-.0012,-.0012),(0-.0002,H*.55),(.0002,H-.0009),(.00045,H-.0003),(.0010,H)]
    if bar: R=[(-.0006,-.001),(0,H-.0006),(.0006,H)]
    HR=[(0,H-.0048),(0,H-.0003),(.0003,H)]
    V,F=relief(base,hl,R,HR,.0095,.0120)
    t=V[:,0];hh=V[:,2].copy()
    if not bar: # thin out down the shoulder; crown follows carcass
        f=1-.68*smooth(abs(t),.090,.112);hh=np.where(hh>0,hh*f,hh)
    px=t/PX+512;tex=np.where(k[0] in'LR' and True,1-smooth(abs(t),.094,.099),1.);tex=np.broadcast_to(tex,t.shape)
    uv=np.c_[px/1024,1+V[:,1]/KV/1024]
    F_=F
    for r in range(REP):
        s_=V[:,1]+r*TILE;th=s_/RT
        wear=(.00012*noise2(th*3,t/W,1)-.00030*np.clip(noise2(th*2,t/W*2,2),0,3)) if not bar else 0
        h2=hh+np.where(V[:,2]>H-.0011,wear,0)
        mud=.10+.55*np.clip(1-V[:,2]/H,0,1)+.12*rng.uniform(-1,1.4)+.22*smooth(abs(t),.092,.11)
        mb.add(tyre_pos(t,th,h2),F,0,uv,mud,tex)
print('tyre blocks',len(mb.f))
# stones stuck in the grooves
bm=bmesh.new();bmesh.ops.create_icosphere(bm,subdivisions=2,radius=1);IV,IF=bmout(bm);IV=np.array(IV)
from shapely.ops import unary_union
BP=unary_union([Polygon(p+[0,o*TILE]).buffer(.0012) for p,_ in polys for o in(-1,0,1)]);cnt=0
while cnt<220:
    t=rng.uniform(-.09,.09);v=rng.uniform(-TILE,0);r=min(.0042,.0011*(1+rng.pareto(2.2)))
    if BP.distance(Point(t,v))<r*.75: continue
    th=(v+rng.integers(REP)*TILE)/RT;c=tyre_pos(np.array([t]),np.array([th]),np.array([.0012+r*.45]))[0]
    q=IV*(1+.16*np.sin(IV@rng.normal(size=(3,3))*2.2+rng.uniform(0,6,3)))*r*rng.uniform(.65,1.15,3);M_=np.linalg.qr(rng.normal(size=(3,3)))[0]
    if np.linalg.det(M_)<0: M_[:,0]*=-1
    mb.add(q@M_.T+c,IF,2,None,rng.uniform(0,.75));cnt+=1
# sidewall lettering ------------------------------------------------
_fc={}
def glyphs(text,font,size,space=1.0):
    cu=bpy.data.curves.new('t','FONT');cu.body=text;cu.size=size;cu.font=_fc.setdefault(font,bpy.data.fonts.load(font));cu.align_x='CENTER';cu.align_y='CENTER';cu.resolution_u=4 if size>.015 else 2;cu.space_character=space
    o=bpy.data.objects.new('t',cu);bpy.context.scene.collection.objects.link(o);me=o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    bm=bmesh.new();bm.from_mesh(me);bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-6);nx={}
    for e in bm.edges:
        if len(e.link_faces)==1: 
            a,b=e.verts;nx.setdefault(a,[]).append(b);nx.setdefault(b,[]).append(a)
    loops=[];seen=set()
    for v0 in nx:
        if v0 in seen: continue
        L=[v0];seen.add(v0);v=v0
        while True:
            w=[q for q in nx[v] if q not in seen]
            if not w: break
            v=w[0];seen.add(v);L.append(v)
        if len(L)>2: loops.append(np.array([(q.co.x,q.co.y) for q in L]))
    bm.free();bpy.data.objects.remove(o);bpy.data.curves.remove(cu)
    P=[Polygon(l) for l in loops];out=[]
    for i,p in enumerate(P):
        if sum(q.contains(p) for j,q in enumerate(P) if j!=i)%2==0: out.append((loops[i],[loops[j] for j,q in enumerate(P) if j!=i and p.contains(q)]))
    return out
FB='/usr/share/fonts/truetype/freefont/FreeSansBoldOblique.ttf';FR='/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf';FC='/usr/share/fonts/truetype/crosextra/Carlito-Bold.ttf'
def side_map(V,ang,R0,sgn=-1):
    th=ang-V[:,0]/R0;t0=R_T(R0);return tyre_pos(-(t0-V[:,1]),th,V[:,2])   # outer side = -Y = negative t
def label(text,font,size,ang,R0,h,mi,bev=.0003,space=1.,sx=1.,grid=None):
    for o,hs in glyphs(text,font,size,space):
        o=o*[sx,1];hs=[q*[sx,1] for q in hs]
        V,F=relief(o,hs,[(-.0002,-.0006),(0,h-bev),(bev,h)],[(-.0002,-.0006),(0,h-bev),(bev,h)],size*.16,grid or size*.25,floor=False)
        mb.add(side_map(V,ang,R0),F,mi,None,.05)
D=math.radians
for a in (62,242): label('GRAVELWERK',FB,.0265,D(a),.2478,.0011,3,space=1.08)
for a in (152,332): label('215/60 R15',FB,.0195,D(a),.2478,.0010,3,space=1.05)
for a in (107,287): label('RADIAL  TUBELESS   94Q   M+S',FR,.0068,D(a),.2555,.0006,1,bev=.00015)
for a in (107,287): label('GW-7 GRAVEL SOFT',FC,.0110,D(a),.2435,.0007,1,bev=.00015)
for a in (17,197): label('ROTATION  <<<  MAX LOAD 670 KG  300 KPA',FR,.0055,D(a),.2435,.0005,1,bev=.00012)
for a in (17,197): label('GW RALLY',FC,.0120,D(a),.2560,.0007,1,bev=.00015)
ME_TYRE=mb.mesh('WHEELS_tyre',[M_TREAD,M_SIDE,M_STONE,M_YEL],angle=42)
print('TYRE faces',len(ME_TYRE.polygons))
# ------------------------------------------------------------------ RIM   local: outward = -Y
NS=15;RB=.1955
def zf(r): # axial position of the front face
    k=[(0,.0635),(.036,.0635),(.066,.0640),(.0735,.0655),(.0785,.0700),(.0830,.0748),(.0890,.0776),(.100,.0792),(.125,.0818),(.160,.0862),(.1955,.0900)]
    from scipy.interpolate import PchipInterpolator
    global _pz
    if '_pz' not in globals(): _pz=PchipInterpolator(*np.array(k).T)
    return _pz(r)
def ringpoly(r,n,c=(0,0)): a=np.arange(n)/n*2*np.pi;return np.c_[c[0]+r*np.cos(a),c[1]+r*np.sin(a)]
wins=[]
for k in range(NS):
    a0=-math.pi/2+2*math.pi*k/NS;L=[];hw=lambda r:np.interp(r,[.122,.150,.1915],[.0100,.0078,.0082])
    rs=np.linspace(.1225,.1912,8);g=math.pi/NS
    L=[(r,g-math.asin(hw(r)/r)) for r in rs];top=L[-1][1]
    pts=[(r,-a) for r,a in L]+[(.1912,x) for x in np.linspace(-top,top,9)[1:-1]]+[(r,a) for r,a in L[::-1]]+[(.1225+.0*x,x) for x in np.linspace(L[0][1],-L[0][1],5)[1:-1]]
    P=Polygon([(r*math.cos(a),r*math.sin(a)) for r,a in pts]).buffer(-.0085).buffer(.0085,quad_segs=5).simplify(.00008)
    q=np.array(P.exterior.coords)[:-1];c,s_=math.cos(a0),math.sin(a0);wins.append(q@np.array([[c,s_],[-s_,c]]))
TH=.021
LUG=[(.0605*math.cos(math.pi/2+2*math.pi*k/5),.0605*math.sin(math.pi/2+2*math.pi*k/5)) for k in range(5)]
SM=[(.0600*math.cos(math.pi/2+2*math.pi*(k+.5)/5),.0600*math.sin(math.pi/2+2*math.pi*(k+.5)/5)) for k in range(5)]
st=[(r*math.cos(a+ (i%2)*math.pi/150),r*math.sin(a+(i%2)*math.pi/150)) for i,r in enumerate(np.arange(.040,.1955,.0036)) for a in np.arange(max(40,int(2*math.pi*r/.0045)))*2*np.pi/max(40,int(2*math.pi*r/.0045))]
# window rounding is wide, lug pockets small: build with per-hole ring set by calling relief on a merged polygon
def rim_face():
    HRw=[(0,-TH),(0,-.0052)]+[(a+.0,b) for a,b in quarter(.0050,5)]
    HRs=[(0,-.0085),(0,-.0008),(.0003,-.0002),(.0009,0)]
    # trick: pre-inset lug circles so a single relief call can handle them separately
    V=[];F=[];n=0
    outs=ringpoly(RB,360);bore=ringpoly(.0385,72)
    loops=[(w,HRw,False,.0032) for w in wins]+[(ringpoly(.0150,40,c),HRs,True,.004) for c in LUG]+[(ringpoly(.0052,20,c),HRs,True,.004) for c in SM]+[(bore,[(0,-TH),(0,-.0018),(.0005,-.0005),(.0018,0)],False,.004)]
    tops=[]
    for L,R,fl,sg in loops:
        L=resample(L,sg);L=L if area(L)<0 else L[::-1];m=len(L)
        for ins,h in R: V.append(np.c_[inset(L,ins),np.full(m,h)])
        for r in range(len(R)-1): F+=[(n+r*m+i,n+r*m+(i+1)%m,n+(r+1)*m+(i+1)%m,n+(r+1)*m+i) for i in range(m)]
        if fl: F.append(tuple(range(n,n+m)))
        tops.append((n+(len(R)-1)*m,m));n+=m*len(R)
    V=np.concatenate(V)
    T=[V[a:a+m,:2] for a,m in tops]
    v2,f2=relief(outs,[t for t in T],[(0,0)],[(0,0)],10,.0036,floor=False,steiner=st)
    # weld f2's hole loops to ring tops by position
    from scipy.spatial import cKDTree
    d,i=cKDTree(V[:,:2]+0).query(v2[:,:2]);topset=set(sum([list(range(a,a+m)) for a,m in tops],[]))
    tv=np.array(sorted(topset));d,i=cKDTree(V[tv,:2]).query(v2[:,:2]);mp=np.where(d<1e-6,tv[i],np.arange(len(v2))+n)
    V=np.r_[V,v2];F+=[tuple(int(mp[j]) for j in f) for f in f2]
    return V,F,T
V,F,T=rim_face();r=np.hypot(V[:,0],V[:,1])
rb=MB();mapf=lambda V:np.c_[V[:,0],-(zf(np.hypot(V[:,0],V[:,1]))+V[:,2]),V[:,1]]
S_=1/(500*2)*1/.325*500/1024*2;uvr=lambda V:np.c_[.5+V[:,0]*(500/.325)/1024,.5+V[:,1]*(500/.325)/1024]
mud=.06+.45*np.clip(-V[:,2]/.02,0,1)+.38*np.exp(-((r-.077)/.007)**2)+.28*smooth(r,.186,.196)+np.where((r>.04)&(r<.073),.16,0)
rb.add(mapf(V),F,0,uvr(V),mud,np.where(V[:,2]>-.004,1.,0.))
# back of the centre
V,F=relief(ringpoly(RB-.002,180),wins+[ringpoly(.0385,72)],[(0,0)],[(0,0)],10,.012,floor=False);rb.add(np.c_[V[:,0],-(zf(np.hypot(V[:,0],V[:,1]))-TH),V[:,1]],[f[::-1] for f in F],0,None,.4)
# lip + barrel (closed section, axial a outward)
lip=[(.0900,.1955),(.0906,.1968),(.0922,.1980),(.0950,.1990),(.0975,.1999),(.0992,.2013),(.1002,.2032),(.1006,.2055),(.1006,.2095),(.1002,.2118),(.0990,.2136),(.0970,.2145),(.0935,.2147),(.0905,.2142),(.0890,.2125),(.0885,.2095),(.0880,.2050),(.0850,.2000),(.0800,.1965),(.0690,.1945),(.0620,.1935),(.0540,.1880),(.0450,.1800),(.0300,.1780),(.0050,.1790),(-.0150,.1850),(-.0300,.1905),(-.0780,.1945),(-.0860,.2000),(-.0890,.2080),(-.0915,.2130),(-.0950,.2140),(-.0980,.2125),(-.0985,.2090),(-.0960,.2030),(-.0920,.1965),(-.0850,.1915),(-.0750,.1895),(-.0320,.1858),(-.0180,.1805),(.0020,.1745),(.0300,.1735),(.0480,.1755),(.0580,.1830),(.0650,.1880),(.0688,.1915)]
def revq(prof,seg,uvscale=True):
    V,F=revolve(prof,seg=seg);return np.array(V),F
V,F=revq(lip,240);F=F[:-2] if len(F[-1])>10 else F
ra=np.hypot(V[:,0],V[:,2]);ax=-V[:,1]
mud=np.where(ax<.066,.50,.10)+.30*np.exp(-((ra-.2005)/.003)**2)*(ax>.085)
rb.add(V,[f for f in F if len(f)==4],0,uvr(np.c_[V[:,0],V[:,2]]),mud,np.where(ax>.089,1.,0.))
# valve
va=-math.pi/2+.06;vr=.1868;vc=Vector((vr*math.cos(va),-.057,vr*math.sin(va)));vd=Vector((-.28*math.cos(va),-1,-.28*math.sin(va))).normalized()
rb.add(*revolve([(0,.0075),(.004,.0072),(.0055,.0058),(.012,.0045),(.018,.0040),(.0185,.0034),(.0205,.0034),(.0206,.0042),(.0245,.0042),(.027,.0036),(.0275,.002)],vc,vd,20),1,None,.2)
# lug nuts & studs
for c in LUG:
    o=(c[0],-(float(zf(np.hypot(*c)))-.0085),c[1]);rb.add(*revolve([(0,.0128),(.0012,.0132),(.0026,.0128),(.0032,.0112)],o,(0,-1,0),32),2,None,.15)
    rb.add(*hexnut((c[0],o[1]-.0028,c[1]),(0,-1,0),.0190,.0175,bore=.0062),2,None,.12);rb.add(*rod((c[0],o[1],c[1]),(c[0],o[1]-.0225,c[1]),.0059,.0009,24),2,None,.1)
ME_RIM=rb.mesh('WHEELS_rim',[M_RIM,M_BLK,M_STEEL],angle=45);print('RIM faces',len(ME_RIM.polygons))
# ------------------------------------------------------------------ DISC + HUB (spin with wheel)
db=MB();DA,DBK=.0300,.0020   # outer / inner faces (axial)
slots=[];holes=[]
for k in range(12):
    a=2*math.pi*k/12;P=[((.098+.046*x)*math.cos(a+.42*x),(.098+.046*x)*math.sin(a+.42*x)) for x in np.linspace(0,1,7)]
    slots.append(np.array(LineString(P).buffer(.0014,quad_segs=3).exterior.coords)[:-1])
    for j in(0,1): x=.25+.5*j;b=a+.26+.42*x;holes.append(ringpoly(.0030,14,((.098+.046*x)*math.cos(b),(.098+.046*x)*math.sin(b))))
for face,sg in ((DA,1),(DBK,-1)):
    V,F=relief(ringpoly(.1475,200),slots+holes+[ringpoly(.0900,120)],[(0,-.0085),(0,-.0009),(.0009,0)],[(0,-.0022),(0,-.0003),(.0003,0)],.0055,.010,floor=True)
    # drop the floor of the big inner bore
    F=[f for f in F if len(f)<60]
    r=np.hypot(V[:,0],V[:,1]);P=np.c_[V[:,0],-(face+sg*V[:,2]),V[:,1]]
    db.add(P,F if sg>0 else [f[::-1] for f in F],0,None,np.where(V[:,2]<-.0005,.45,.08)+.35*smooth(-r,-.097,-.091)+.3*smooth(r,.1455,.1475))
    db.add(*revolve([(face-sg*.0085,.0895),(face-sg*.0085,.1470)] if 0 else [(0,.0900),(sg*.0001,.1475)],(0,-(face-sg*.0085),0),(0,-1,0),120),1,None,.5) if 0 else None
    V=[];F=[] # inner wall plate (vent side)
    q=ringpoly(.0900,120);w=ringpoly(.1475,120);V=np.r_[np.c_[q[:,0],np.full(120,-(face-sg*.0085)),q[:,1]],np.c_[w[:,0],np.full(120,-(face-sg*.0085)),w[:,1]]];F=[(i,(i+1)%120,120+(i+1)%120,120+i) for i in range(120)]
    db.add(V,F if sg>0 else [f[::-1] for f in F],1,None,.4)
for k in range(40): # vanes
    a=2*math.pi*k/40;rot=Matrix.Rotation(-a,3,'Y');db.add(*box(rot@Vector((.1185,-(DA+DBK)/2,0)),(.052,.0125,.0042),.0006,rot,1),1,None,.35)
# hat / bell
db.add(*revolve([(.0060,.0930),(.0060,.0905),(.0070,.0890),(.0240,.0850),(.0360,.0835),(.0405,.0815),(.0420,.0780),(.0420,.0350),(.0380,.0350),(.0380,.0760),(.0340,.0795),(.0060,.0845),(.0035,.0860),(.0035,.0925)],seg=120,closed=True),1,None,.35)
for k in range(10): a=2*math.pi*(k+.5)/10;db.add(*bolt((.0735*math.cos(a),-.0418,.0735*math.sin(a)),(0,-1,0),.008,.0045),2,None,.2)
# hub nose, bearing cap and axle nut visible through the bore
db.add(*revolve([(-.045,.0420),(-.043,.0440),(.0400,.0440),(.0425,.0425),(.0430,.0372),(.0600,.0368),(.0622,.0350),(.0626,.0310),(.0560,.0300),(.0545,.0290),(.0545,.0180)],seg=80),2,None,.25)
db.add(*revolve([(.0540,.0215),(.0560,.0220),(.0572,.0212)],seg=48),2,None,.2)
db.add(*hexnut((0,-.0560,0),(0,-1,0),.0320,.0120,bore=.0112),2,None,.2);db.add(*revolve(rodprof(.022,.0108,.0014),(0,-.050,0),(0,-1,0),32),2,None,.2)
ME_DISC=db.mesh('WHEELS_brake_disc',[M_DISC,M_IRON,M_STEEL],angle=40);print('DISC',len(ME_DISC.polygons))
# ------------------------------------------------------------------ CORNER HARDWARE (front-left, wheel-centre local; outward = -Y)
# coordinates helper: (x, d=|Y| world, z world) -> local
C=lambda x,d,z:Vector((x,-(d-HY),z-HZ))
def sector(r0,r1,a0,a1,y0,y1,bev=.003,n=14):
    A_=np.linspace(a0,a1,n);P=[(r1*math.cos(a),r1*math.sin(a)) for a in A_]+[(r0*math.cos(a),r0*math.sin(a)) for a in A_[::-1]]
    bm=bmesh.new();v=[bm.verts.new((x,-y0,z)) for x,z in P];f=bm.faces.new(v);r=bmesh.ops.extrude_face_region(bm,geom=[f]);bmesh.ops.translate(bm,vec=(0,-(y1-y0),0),verts=[q for q in r['geom'] if isinstance(q,bmesh.types.BMVert)])
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
    if bev: bmesh.ops.bevel(bm,geom=[e for e in bm.edges if e.calc_face_angle(0)>.6],offset=bev,segments=2,profile=.5,affect='EDGES')
    return bmout(bm)
def shift(p,o): return [Vector(v)+Vector(o) for v in p[0]],p[1]
# --- caliper: behind axle, centred 12 deg above horizontal
ca=D(12);h_=D(33);P2=lambda r,a,y:Vector((r*math.cos(a),-y,r*math.sin(a)))
parts=[sector(.106,.1600,ca-h_,ca+h_,-.0270,-.0025,.004),sector(.106,.1600,ca-h_,ca+h_,.0345,.0545,.004),sector(.1505,.1630,ca-h_,ca-h_*.42,-.024,.052,.003),sector(.1505,.1630,ca+h_*.42,ca+h_,-.024,.052,.003),sector(.1505,.1625,ca-.07,ca+.07,-.024,.052,.002)]
for s_ in(-1,1): parts+=[revolve(rodprof(.0055,.0205-.002*(s_>0),.002),P2(.131,ca+s_*.27,.0535),(0,-1,0),32),revolve(rodprof(.012,.0215,.003),P2(.131,ca+s_*.27,-.024),(0,1,0),32)]
for s_ in(-1,1): parts.append(rod(P2(.104,ca+s_*.47,-.036),P2(.104,ca+s_*.47,-.006),.0125,.002))
cb=MB();cb.add(*cast(parts,.0016,5,.15),0,None,.18)
for s_ in(-1,1):
    cb.add(*revolve([(0,.0135),(.001,.0140),(.0016,.0135),(.0016,.0100),(.0006,.0095),(.0006,.0001)],P2(.131,ca+s_*.27,.0582),(0,-1,0),32),1,None,.2)
    for x in(.62,.86): cb.add(*bolt(P2(.1565,ca+s_*h_*x,.0535),(0,-1,0),.0080,.0055),1,None,.1)
    cb.add(*bolt(P2(.104,ca+s_*.47,-.0355),(0,1,0),.013,.008),1,None,.2)
for y0,y1 in((-.0030,.0010),(.0310,.0350)):
    cb.add(*sector(.108,.1530,ca-h_*.40,ca+h_*.40,y0,y1,.0006),2,None,.3)
cb.add(*rod(P2(.1530,ca-.2,.018),P2(.1530,ca-.2,.017),.002),1)
# bleed nipple + crossover pipe + braided hose to the inner arch
cb.add(*revolve([(0,.0045),(.004,.0045),(.0045,.0030),(.010,.0028),(.0105,.0036),(.0135,.0036),(.014,.0025)],P2(.158,ca+.42,.046),(.45,-.35,.8),16),1,None,.1)
cb.add(*tube(spline([P2(.1605,ca-.44,.046),P2(.1690,ca-.45,.036),P2(.1705,ca-.43,.012),P2(.1690,ca-.42,-.012),P2(.1600,ca-.40,-.0235)],8),.0022,10),1,None,.1)
ho=spline([P2(.150,ca+.30,-.034),C(.150,.755,.43),C(.158,.70,.47),C(.172,.62,.45),C(.150,.54,.42),C(.09,.46,.42),C(.08,.41,.43)],10)
cb.add(*revolve(rodprof(.012,.0055),ho[0]+Vector((0,-.006,0)),ho[1]-ho[0],16),1);cb.add(*tube(ho,.0048,10),3,None,.2)
# --- upright (cast + machined)
ub=MB();sb=lambda z:.655-(z-.30)*.19     # strut axis |Y| at height z
SX=.068;S=lambda z:C(SX,sb(z),z)
parts=[revolve(rodprof(.052,.0560,.004),C(0,.742,HZ),(0,-1,0),48),rod(C(0,.768,.29),C(.012,.752,.210),.0200,.003),rod(C(0.02,.768,.36),C(SX*.95,.716,.405),.0190,.003),rod(C(.02,.760,.32),C(SX*.95,.716,.355),.0160,.003),
 rod(C(-.02,.768,.32),C(-.112,.742,.302),.0135,.003),rod(C(.02,.774,HZ+.0),P2(.104,ca-.47,-.034),.0130,.002),rod(C(.02,.774,HZ+.0),P2(.104,ca+.47,-.034),.0130,.002),
 box(C(.012,.750,.206),(.046,.036,.020),.003),box(C(SX*.95,.712,.380),(.050,.016,.082),.003),box(C(-.112,.740,.302),(.034,.030,.022),.003)]
ub.add(*cast(parts,.0022,6,.14,cut=[rod(C(0,.735,HZ),C(0,.80,HZ),.034,.001,32)]),0,None,.25)
ub.add(*revolve([(0,.0335),(.001,.0338),(.003,.0338),(.003,.022)],C(0,.7455,HZ),(0,-1,0),40),1,None,.3)
# strut clamp knuckle
q=[S(.375),S(.413),S(.350)]
cl=[rod(S(.340),S(.418),.0355,.003,40)]+[box(C(SX,.690,z),(.030,.050,.030),.003) for z in(.358,.400)]
ub.add(*cast(cl,.0020,4,.14,cut=[rod(S(.30),S(.46),.0262,.001,32)]),0,None,.25)
for z in(.358,.400): ub.add(*rod(C(SX-.0215,.697,z),C(SX+.0215,.697,z),.0055),1);ub.add(*bolt(C(SX+.0150,.697,z),(1,0,0),.013,.009),1,None,.15);ub.add(*bolt(C(SX-.0150,.697,z),(-1,0,0),.013,.009),1,None,.15)
# --- damper + spring
sp=MB();ax=(S(.80)-S(.30)).normalized();L=(S(.79)-S(.285)).length;o=S(.285);at_=lambda z:(S(z)-o).length
sp.add(*revolve([(0,.014),(.003,.021),(.006,.0245),(.010,.0250),(at_(.50),.0250),(at_(.502),.0262),(at_(.525),.0262),(at_(.526),.0245),(at_(.528),.0150),(at_(.530),.0112)],o,ax,40),0,None,.2)
for i in range(12): z=.440+i*.005;sp.add(*revolve([(0,.0250),(.0008,.0262),(.0018,.0262),(.0026,.0250)],S(z),ax,40),0,None,.35)
def perch(z,up): 
    g=1 if up else -1;return revolve([(0,.0262),(0,.0560),(.0012,.0575),(.0050,.0575),(.0062,.0560),(.0062,.0470),(.0100,.0462),(.0125,.0440),(.0125,.0262)],S(z),ax*g,56,closed=True)
sp.add(*perch(.4985,True),1,None,.3)
sp.add(*revolve([(0,.0262),(0,.0360),(.001,.0370),(.008,.0370),(.009,.0360),(.009,.0262)],S(.4985)-ax*.0105,ax,18,closed=True),1,None,.3)
sp.add(*rod(S(.520),S(.79),.0110,.001,28),2)
sp.add(*revolve([(0,.0110),(0,.0220),(.004,.0245),(.010,.0215),(.015,.0245),(.021,.0215),(.026,.0235),(.032,.0190),(.036,.0110)],S(.705),ax,32,closed=True),3,None,.1) # bump stop
sp.add(*perch(.762,False),1,None,.15)
sp.add(*revolve([(0,.012),(0,.054),(.003,.058),(.010,.058),(.014,.054),(.018,.040),(.030,.036),(.032,.012)],S(.7625),ax,48,closed=True),4,None,.1)
u=ax.orthogonal().normalized();w=ax.cross(u);z0=at_(.4985)+.0125;z1=at_(.762)-.0108;H=z1-z0-.0136;turn=8.5;n=int(turn*30);P=[]
for i in range(n+1):
    f=i/n;k=f*turn;e=lambda x:x*x/2 if x<1 else x-.5   # closed ends
    pos=(e(min(k,1.))+ (max(k-1,0)))/1.;tot=turn-1.;e1=turn-k
    pos=(k*k/2 if k<1 else (k-.5 if e1>1 else turn-1-e1*e1/2))/tot
    P.append(o+ax*(z0+.0066+H*pos)+(u*math.cos(k*2*math.pi)+w*math.sin(k*2*math.pi))*.0475)
sp.add(*tube(P,.0063,14),5,None,.05)
sp.add(*revolve([(0,.010),(.0,.0235),(.004,.0245),(.060,.0245),(.066,.022),(.068,.010)],C(SX+.050,sb(.42)-.030,.40),ax,32),0,None,.2)  # remote reservoir
sp.add(*box(C(SX+.030,sb(.436)-.018,.436),(.050,.030,.016),.002),0,None,.2)
sp.add(*tube(spline([C(SX+.050,sb(.46)-.030,.462),C(SX+.050,sb(.50)-.05,.50),C(SX+.03,sb(.5)-.07,.505),C(SX+.004,sb(.485)-.040,.480),C(SX,sb(.475)-.022,.475)],8),.0045,10),3,None,.1)
# --- lower wishbone
ab=MB();bj=C(.012,.748,.2020)
f1,f2=C(-.120,.412,.226),C(.150,.412,.226);k0=C(.012,.735,.1985)
parts=[tube(spline([k0,C(-.018,.650,.2045),C(-.085,.500,.219),f1],8),lambda t:.0165-.003*t,16),tube(spline([k0,C(.042,.650,.2045),C(.112,.500,.219),f2],8),lambda t:.0165-.003*t,16),rod(C(-.070,.532,.2150),C(.098,.532,.2150),.0110,.002),rod(C(.012,.728,.1975),C(.012,.768,.1985),.0215,.003),
 rod(f1-Vector((.022,0,0)),f1+Vector((.022,0,0)),.0205,.002,32),rod(f2-Vector((.022,0,0)),f2+Vector((.022,0,0)),.0205,.002,32),box(C(.012,.655,.2045),(.052,.090,.008),.002)]
ab.add(*cast(parts,.0024,5,.18),0,None,.25)
for f in(f1,f2):
    ab.add(*rod(f-Vector((.026,0,0)),f+Vector((.026,0,0)),.0150,.002,28),1,None,.2);ab.add(*bolt(f+Vector((.026,0,0)),(1,0,0),.017,.010),2,None,.2);ab.add(*bolt(f-Vector((.026,0,0)),(-1,0,0),.017,.010),2,None,.2)
ab.add(*revolve([(0,.0180),(.003,.0195),(.007,.0165),(.010,.0175),(.013,.0130),(.015,.0110)],C(.012,.748,.1900+.010),(0,0,1),28),1,None,.3)
ab.add(*bolt(C(.012,.748,.1870),(0,0,-1),.018,.011),2,None,.3)
# --- driveshaft with bellows
ds=MB();a_=C(0,.735,HZ);b_=C(0,.385,.300);dv=(b_-a_).normalized();LL=(b_-a_).length;ds.add(*rod(a_,b_,.0135,.001,28),0,None,.25)
def bellow(p,d,r0,r1,L,n=6):
    pr=[(0,r0-.002),(.001,r0),(.007,r0),(.008,r0-.003)];m=n*8
    for i in range(m+1): f=i/m;r=r0-.003+(r1+.003-r0)*f;pr.append((.009+f*(L-.018),r+.0042*(1-f*.45)*math.cos(2*math.pi*n*f+math.pi)))
    return revolve(pr+[(L-.008,r1),(L-.001,r1),(L,r1-.002)],p,d,40)
ds.add(*revolve([(0,.030),(.002,.0325),(.020,.0325),(.024,.0320),(.026,.030)],a_-dv*.010,dv,40),0,None,.3)
ds.add(*bellow(a_+dv*.013,dv,.0325,.0165,.070),1,None,.3);ds.add(*bellow(b_-dv*.022,-dv,.0365,.0165,.085),1,None,.25)
ds.add(*revolve([(0,.040),(.002,.042),(.030,.042),(.034,.038)],b_-dv*.026,dv,40),0,None,.3)
for p,r in((a_+dv*.017,.0330),(a_+dv*.079,.0172),(b_-dv*.026,.0370),(b_-dv*.103,.0172)): ds.add(*revolve([(-.0028,r),(-.0028,r+.0008),(.0028,r+.0008),(.0028,r)],p,dv,36,closed=True),2,None,.1)
# --- track rod
tb=MB();to,ti=C(-.112,.740,.2790),C(-.105,.395,.272);tv=(ti-to).normalized()
tb.add(*rod(to+tv*.012,ti,.0075,.001,20),0,None,.2);tb.add(*rod(to+tv*.010,to+tv*.075,.0105,.0015,20),0,None,.2);tb.add(*hexnut(to+tv*.075,tv,.020,.009),0,None,.2)
tb.add(*revolve([(-.0125,.008),(-.0115,.0130),(-.004,.0165),(.004,.0165),(.0095,.0135),(.0110,.008)],to,(0,0,1),28),0,None,.2)
tb.add(*revolve([(0,.0130),(.002,.0145),(.005,.0125),(.0075,.0085)],to+Vector((0,0,.0100)),(0,0,1),24),1,None,.3);tb.add(*rod(to,C(-.112,.740,.322),.0060),0);tb.add(*bolt(C(-.112,.740,.3135),(0,0,1),.015,.009),0,None,.2)
tb.add(*bellow(ti-tv*.004,-tv,.0235,.0095,.100,8),1,None,.2)
print({k:len(b.f) for k,b in dict(cal=cb,upr=ub,strut=sp,arm=ab,drv=ds,rod=tb).items()})
HW={}
for sd,fl in(('A',False),('B',True)):
    HW[sd]={n:b.mesh('WHEELS_%s_%s'%(n,sd),ms,angle=a,clean=True,flipy=fl) for n,b,ms,a in(('caliper',cb,[M_CAL,M_STEEL,M_IRON,M_BLK],40),('upright',ub,[M_UPR,M_STEEL],50),('strut',sp,[M_DAMP,M_ARM,M_CHR,M_BOOT,M_UPR,M_RED],40),('wishbone',ab,[M_ARM,M_BOOT,M_STEEL],50),('driveshaft',ds,[M_IRON,M_BOOT,M_STEEL],50),('trackrod',tb,[M_STEEL,M_BOOT],50))}
# ------------------------------------------------------------------ MUDFLAP
fb=MB();fw,fh,ft=.21,.28,.0035
def flapmap(V,sg):
    u,v,h=V.T;z=v;dn=np.clip(.5-v/fh,0,1)     # 0 top..1 bottom
    x=.020*dn**1.8+.004*np.sin(u*24+1.)*dn+.0035*np.sin(v*31+u*19)*dn+.010*dn**2*(u/fw)
    return np.c_[x+sg*h,u,z]
R0=Polygon([(-fw/2,-fh/2),(fw/2,-fh/2),(fw/2,fh/2),(-fw/2,fh/2)]).buffer(-.016).buffer(.016,quad_segs=6);O=np.array(R0.exterior.coords)[:-1]
for sg in(1,-1):
    V,F=relief(O,[],[(0,0),(0,ft/2-.0007),(.0002,ft/2-.0002),(.0008,ft/2)],[],.008,.009)
    dn=np.clip(.5-V[:,1]/fh,0,1);fb.add(flapmap(V,sg),F if sg>0 else F,0,None,.18+.42*dn+.10*(sg<0))
for sg in(1,-1): fb.add(*box((sg*(ft/2+.0013),0,fh/2-.020),(.0022,fw-.030,.022),.0006),1,None,.15)
for y in(-.075,0,.075): fb.add(*bolt((ft/2+.0022,y,fh/2-.020),(1,0,0),.010,.005),1,None,.1);fb.add(*bolt((-ft/2-.0022,y,fh/2-.020),(-1,0,0),.010,.005),1,None,.1)
ME_FLAP=fb.mesh('WHEELS_mudflap',[M_FLAP,M_STEEL],angle=45,clean=True);ME_FLAPR=fb.mesh('WHEELS_mudflap_R',[M_FLAP,M_STEEL],angle=45,clean=True,flipy=True)
# ------------------------------------------------------------------ contact patch (geometry nodes: stays at the ground when the wheel spins)
def contact_group():
    g=bpy.data.node_groups.new('WHEELS_contact_patch','GeometryNodeTree');I=g.interface
    I.new_socket('Geometry',in_out='INPUT',socket_type='NodeSocketGeometry');I.new_socket('Hub',in_out='INPUT',socket_type='NodeSocketObject');I.new_socket('Loaded radius',in_out='INPUT',socket_type='NodeSocketFloat').default_value=.3248
    I.new_socket('Geometry',in_out='OUTPUT',socket_type='NodeSocketGeometry');n=g.nodes;L=g.links
    a=n.new('NodeGroupInput');o=n.new('NodeGroupOutput');oi=n.new('GeometryNodeObjectInfo');oi.transform_space='RELATIVE';L.new(a.outputs['Hub'],oi.inputs['Object'])
    inv=n.new('FunctionNodeInvertMatrix');L.new(oi.outputs['Transform'],inv.inputs[0]);p=n.new('GeometryNodeInputPosition')
    t1=n.new('FunctionNodeTransformPoint');L.new(p.outputs[0],t1.inputs[0]);L.new(inv.outputs[0],t1.inputs[1]);s=n.new('ShaderNodeSeparateXYZ');L.new(t1.outputs[0],s.inputs[0])
    def M(op,*v):
        x=n.new('ShaderNodeMath');x.operation=op
        for i,q in enumerate(v):
            if isinstance(q,(int,float)): x.inputs[i].default_value=q
            else: L.new(q,x.inputs[i])
        return x.outputs[0]
    zmin=M('MULTIPLY',a.outputs['Loaded radius'],-1.);z=M('MAXIMUM',s.outputs[2],zmin)
    mr=n.new('ShaderNodeMapRange');mr.interpolation_type='SMOOTHSTEP';L.new(s.outputs[2],mr.inputs[0]);mr.inputs[1].default_value=-.205;mr.inputs[2].default_value=-.300;mr.inputs[3].default_value=0;mr.inputs[4].default_value=1
    m2=n.new('ShaderNodeMapRange');m2.interpolation_type='SMOOTHSTEP';L.new(M('ABSOLUTE',s.outputs[0]),m2.inputs[0]);m2.inputs[1].default_value=.17;m2.inputs[2].default_value=0;m2.inputs[3].default_value=0;m2.inputs[4].default_value=1
    y=M('MULTIPLY',s.outputs[1],M('ADD',1.,M('MULTIPLY',M('MULTIPLY',mr.outputs[0],m2.outputs[0]),.032)))
    c=n.new('ShaderNodeCombineXYZ');L.new(s.outputs[0],c.inputs[0]);L.new(y,c.inputs[1]);L.new(z,c.inputs[2])
    t2=n.new('FunctionNodeTransformPoint');L.new(c.outputs[0],t2.inputs[0]);L.new(oi.outputs['Transform'],t2.inputs[1])
    sp_=n.new('GeometryNodeSetPosition');L.new(a.outputs['Geometry'],sp_.inputs['Geometry']);L.new(t2.outputs[0],sp_.inputs['Position']);L.new(sp_.outputs[0],o.inputs[0]);return g
CG=contact_group()
# ------------------------------------------------------------------ ASSEMBLY
spin={'FL':-14,'FR':37,'RL':23,'RR':-52}
for ci,(fa,x) in enumerate((('F',HX[0]),('R',HX[1]))):
    for sd,s_ in(('L',-1),('R',1)):
        nm=fa+sd;c=(x,s_*HY,HZ)
        e=obj('WHEELS_'+nm,None,None,c);e.empty_display_type='ARROWS';e.empty_display_size=.15
        q=obj('WHEELS_%s_SPIN'%nm,None,e,(0,0,0),(0,D(spin[nm]),0));q.empty_display_size=.1;q.empty_display_type='CIRCLE'
        rz=math.pi if s_>0 else 0
        ty=obj('WHEELS_%s_tyre'%nm,ME_TYRE,q,rot=(0,0,rz));obj('WHEELS_%s_rim'%nm,ME_RIM,q,rot=(0,D(9*ci),rz));obj('WHEELS_%s_brake_disc'%nm,ME_DISC,q,rot=(0,D(9*ci),rz))
        md=ty.modifiers.new('contact_patch','NODES');md.node_group=CG
        for it in CG.interface.items_tree:
            if it.name=='Hub':
                try: md[it.identifier]=e
                except Exception: getattr(md.properties.inputs,it.identifier).value=e
        # hardware: FL=A, FR=B(mirror Y); rear = opposite-hand set turned 180 deg (=mirror X)
        rear=fa=='R';var='A' if (s_<0)!=rear else 'B';rot=(0,0,math.pi if rear else 0)
        for k,me in HW[var].items():
            p=e if k in('caliper','upright') else None
            obj('WHEELS_%s_%s'%(nm,k),me,p,(0,0,0) if p else c,rot)
        f=obj('WHEELS_%s_mudflap'%nm,ME_FLAP if s_<0 else ME_FLAPR,None,((.40,2.97)[ci],s_*.825,.24))
bpy.context.view_layer.update()
bpy.ops.outliner.orphans_purge(do_recursive=True)
tot=sum(len(m.polygons) for m in bpy.data.meshes);inst=sum(len(o.data.polygons) for o in COL.objects if o.type=='MESH')
print('UNIQUE faces',tot,'instanced',inst,'objects',len(COL.objects))
if '--nosave' not in sys.argv:
    bpy.ops.wm.save_as_mainfile(filepath=HERE+'wheels.blend',compress=True)
