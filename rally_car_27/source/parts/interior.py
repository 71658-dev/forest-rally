"""INTERIOR part: cage, seats, harness, dash, console, wheel, trim. python3 interior.py [preview names...]"""
import sys, math, os, random
sys.path.insert(0,'/tmp/w')
import numpy as np, bpy, bmesh
from mathutils import Vector as V, Matrix
import common as C
from PIL import Image, ImageDraw, ImageFont
P='INTERIOR'; HERE='/tmp/w/parts/'
rng=random.Random(27); nrng=np.random.default_rng(27)
C.reset()
COL=bpy.data.collections.new(P); bpy.context.scene.collection.children.link(COL)

# ---------------------------------------------------------------- textures
def save_img(name,arr,noncolor=True):
    """arr float HxW or HxWx3 0..1 -> packed image"""
    if arr.ndim==2: arr=np.repeat(arr[...,None],3,2)
    im=Image.fromarray((np.clip(arr,0,1)*255).astype('uint8')); p='/tmp/w/tex/INTERIOR_'+name+'.png'; im.save(p)
    i=bpy.data.images.load(p); i.name=P+'_'+name
    if noncolor: i.colorspace_settings.name='Non-Color'
    i.pack(); return i
def tex_twill():
    n=256;t=16;c=n//t; y,x=np.mgrid[0:n,0:n]; cx=x//c; cy=y//c; over=((cx+cy)%4)<2
    fx=(x%c)/c-.5+.5/c; fy=(y%c)/c-.5+.5/c
    # warp tows run in y, weft in x ; tone differs by direction, darker at tow edges
    tone=np.where(over,.62,.30)
    edge=np.where(over,np.abs(fx),np.abs(fy)); tone=tone*(1-.55*(2*edge)**4)
    fib=np.where(over,np.sin(x*2.4),np.sin(y*2.4))*.03
    h=1-(2*edge)**3
    return np.clip(tone+fib,0,1),np.clip(h*.8,0,1)
def tex_weave():
    n=128;c=8;y,x=np.mgrid[0:n,0:n];o=((x//c+y//c)%2)==0
    a=np.sin(np.pi*((x%c)+.5)/c);b=np.sin(np.pi*((y%c)+.5)/c)
    return np.where(o,a*(.6+.4*b),b*(.6+.4*a)*.85)
tw,twh=tex_twill(); I_TW=save_img('twill',tw); I_WV=save_img('weave',tex_weave())
font=lambda s,b=True: ImageFont.truetype('/usr/share/fonts/opentype/inter/Inter-%s.otf'%('Bold' if b else 'SemiBoldItalic'),s)
def disp1():
    im=Image.new('RGB',(1024,600),(4,6,9)); d=ImageDraw.Draw(im)
    for i in range(24):
        col=(20,190,70) if i<13 else (235,170,15) if i<19 else (220,25,25)
        if i>=17: col=tuple(c//7 for c in col)
        d.rectangle([22+i*41,20,56+i*41,84-(0 if i>10 else (10-i)*3)],fill=col)
    d.rounded_rectangle([392,120,632,470],18,outline=(70,80,95),width=4,fill=(10,13,18))
    d.text((512,300),'3',font=font(330),fill=(250,250,250),anchor='mm')
    for k,(l,v,c) in enumerate([('WATER','88',(90,200,255)),('OIL','104',(255,190,40)),('BOOST','1.42',(240,240,240))]):
        y=125+k*118; d.rounded_rectangle([22,y,372,y+106],12,fill=(14,18,25)); d.text((40,y+12),l,font=font(26),fill=(130,140,155)); d.text((352,y+58),v,font=font(66),fill=c,anchor='rm')
    for k,(l,v,c) in enumerate([('SPEED','117',(240,240,240)),('STAGE','07',(255,120,30)),('FUEL','31.6',(120,235,120))]):
        y=125+k*118; d.rounded_rectangle([652,y,1002,y+106],12,fill=(14,18,25)); d.text((670,y+12),l,font=font(26),fill=(130,140,155)); d.text((982,y+58),v,font=font(66),fill=c,anchor='rm')
    d.rectangle([22,496,1002,574],fill=(12,40,24)); d.text((512,535),'STAGE MODE   5:41.8   -1.2',font=font(46),fill=(110,255,150),anchor='mm'); return np.asarray(im)/255.
def disp2():
    im=Image.new('RGB',(1024,640),(8,10,13)); d=ImageDraw.Draw(im)
    d.rectangle([0,0,1024,70],fill=(170,45,20)); d.text((24,35),'SS 07  PINE RIDGE',font=font(38),fill=(255,255,255),anchor='lm'); d.text((1000,35),'14:27',font=font(38),fill=(255,255,255),anchor='rm')
    d.text((24,130),'TRIP A',font=font(30),fill=(130,140,155)); d.text((1000,205),'12.437',font=font(170),fill=(255,255,255),anchor='rm')
    d.text((24,320),'TRIP B',font=font(30),fill=(130,140,155)); d.text((1000,385),'3.081',font=font(130),fill=(255,190,50),anchor='rm')
    for i,t in enumerate(['RESET','SOS','OK','ROUTE']):
        c=[(40,48,60),(170,20,20),(20,120,50),(40,48,60)][i]; d.rounded_rectangle([20+i*250,500,254+i*250,616],14,fill=c); d.text((137+i*250,558),t,font=font(40),fill=(255,255,255),anchor='mm')
    return np.asarray(im)/255.
def notes():
    im=Image.new('RGB',(600,840),(238,232,214)); d=ImageDraw.Draw(im); r=random.Random(3)
    for y in range(80,820,46): d.line([20,y,580,y],fill=(170,185,205),width=2)
    toks=['L4','R3','100','R5>','L2 !','60','K','hp L3','70','R6 cut','into','L5','!!','R2 dont','cr 40','150','L1']
    y=70
    while y<800:
        x=40+r.randint(0,30)
        while x<480: t=r.choice(toks); d.text((x,y-34),t,font=font(34,False),fill=(25,30,70) if r.random()>.15 else (190,20,20)); x+=int(d.textlength(t,font=font(34,False)))+34
        y+=46
    return np.asarray(im)/255.
I_D1=save_img('display1',disp1(),False); I_D2=save_img('display2',disp2(),False); I_NT=save_img('notes',notes(),False)

# ---------------------------------------------------------------- materials
def mk(name,*a,**k): return C.mat(P+'_'+name,*a,**k)
def boxtex(m,image,scale,bump=0,dist=.0004,colA=None,colB=None,rough=None):
    nt=m.node_tree;n=nt.nodes;L=nt.links;b=n['BSDF_CLEAN']
    tc=n.new('ShaderNodeTexCoord');mp=n.new('ShaderNodeMapping');mp.inputs['Scale'].default_value=(scale,)*3
    t=n.new('ShaderNodeTexImage');t.image=image;t.projection='BOX';t.projection_blend=.15
    L.new(tc.outputs['Object'],mp.inputs[0]);L.new(mp.outputs[0],t.inputs[0])
    if colA:
        r=n.new('ShaderNodeMix');r.data_type='RGBA';r.inputs[6].default_value=(*colA,1);r.inputs[7].default_value=(*colB,1);L.new(t.outputs[0],r.inputs[0]);L.new(r.outputs[2],b.inputs['Base Color'])
    if bump:
        bp=n.new('ShaderNodeBump');bp.inputs['Strength'].default_value=bump;bp.inputs['Distance'].default_value=dist;L.new(t.outputs[0],bp.inputs['Height']);L.new(bp.outputs[0],b.inputs['Normal'])
    return m
def noiserough(m,scale,lo,hi,bump=0,dist=.0005,colvar=0):
    nt=m.node_tree;n=nt.nodes;L=nt.links;b=n['BSDF_CLEAN'];tc=n.new('ShaderNodeTexCoord');t=n.new('ShaderNodeTexNoise');t.inputs['Scale'].default_value=scale;t.inputs['Detail'].default_value=6
    L.new(tc.outputs['Object'],t.inputs['Vector']);r=n.new('ShaderNodeMapRange');r.inputs[1].default_value=.3;r.inputs[2].default_value=.7;r.inputs[3].default_value=lo;r.inputs[4].default_value=hi;L.new(t.outputs[0],r.inputs[0]);L.new(r.outputs[0],b.inputs['Roughness'])
    if bump: bp=n.new('ShaderNodeBump');bp.inputs['Strength'].default_value=bump;bp.inputs['Distance'].default_value=dist;L.new(t.outputs[0],bp.inputs['Height']);L.new(bp.outputs[0],b.inputs['Normal'])
    return m
def imgmat(name,image,emit=0,rough=.12):
    m=mk(name,(0,0,0) if emit else (1,1,1),rough);nt=m.node_tree;t=nt.nodes.new('ShaderNodeTexImage');t.image=image;b=nt.nodes['BSDF_CLEAN']
    nt.links.new(t.outputs[0],b.inputs['Emission Color' if emit else 'Base Color'])
    if emit: b.inputs['Emission Strength'].default_value=emit; b.inputs['Coat Weight'].default_value=.5
    return m
M_CAGE=noiserough(mk('CagePaint',(.66,.675,.69),.34,coat=.25,Coat_Roughness=.12),60,.27,.42,.12,.0006)
M_WELD=noiserough(mk('Weld',(.60,.61,.62),.42),300,.35,.5)
M_FLOOR=noiserough(mk('FloorPaint',(.50,.515,.53),.45,dirt=.75,dirt_top=.33),9,.35,.6)
M_SKIN=noiserough(mk('InnerPaint',(.42,.435,.45),.45),7,.38,.55)
M_CARB=boxtex(mk('Carbon',(.03,.03,.03),.38,coat=1.,Coat_Roughness=.05),I_TW,32,.25,.0002,(.006,.006,.007),(.085,.087,.092))
M_CARBM=boxtex(mk('CarbonMatt',(.03,.03,.03),.55,coat=.15,Coat_Roughness=.35),I_TW,32,.3,.0002,(.008,.008,.009),(.06,.061,.064))
def fabric(name,c,r=.92,s=.3,scale=90,bump=.6,dist=.0006,tint=(.5,.5,.5)):
    m=mk(name,c,r,Sheen_Weight=s,Sheen_Roughness=.45); m.node_tree.nodes['BSDF_CLEAN'].inputs['Sheen Tint'].default_value=(*tint,1); return boxtex(m,I_WV,scale,bump,dist,tuple(x*.55 for x in c),tuple(min(1,x*1.25) for x in c))
M_FAB=fabric('SeatFabric',(.030,.031,.034),scale=48); M_BOL=noiserough(mk('Alcantara',(.016,.016,.018),.95,Sheen_Weight=.16,Sheen_Roughness=.45),900,.85,1,.5,.0006)
M_FLOCK=noiserough(mk('Flock',(.009,.009,.010),1.,Sheen_Weight=.07,Sheen_Roughness=.6),1400,.9,1,.7,.0008)
M_HEAD=noiserough(mk('Headliner',(.018,.018,.020),.95),700,.88,1,.5,.0006)
M_RED=fabric('StrapRed',(.50,.012,.014),.62,.12,42,.7,.0008,(1,.5,.5)); M_BLK=fabric('StrapBlack',(.014,.014,.016),.65,.08,42,.6,.0008)
M_FOAM=noiserough(mk('RollPad',(.017,.017,.018),.8),500,.7,.9,.5,.0006)
M_ALU=noiserough(mk('Alu',(.70,.71,.72),.32,1.),40,.29,.37); M_ALUD=noiserough(mk('AluDark',(.09,.092,.10),.38,1.),40,.3,.45)
M_STEEL=mk('Steel',(.55,.55,.56),.28,1.); M_PLA=noiserough(mk('Plastic',(.020,.020,.022),.45),300,.38,.52,.15,.0004)
M_RUB=mk('Rubber',(.014,.014,.014),.72); M_TYRE=mk('Tyre',(.022,.021,.020),.85,dirt=.35,dirt_top=.6)
M_RIM=mk('RimGrey',(.20,.20,.205),.42,.6,dirt=.25,dirt_top=.55)
M_BR=mk('BtnRed',(.62,.015,.012),.3); M_BG=mk('BtnGreen',(.02,.36,.07),.3); M_BB=mk('BtnBlue',(.02,.10,.55),.3); M_BY=mk('BtnYellow',(.80,.50,.02),.3); M_BW=mk('White',(.78,.78,.76),.4)
M_LED=mk('Led',(.1,.4,.1),.3,Emission_Color=(.1,1,.25,1),Emission_Strength=1.6); M_EXT=mk('ExtRed',(.55,.012,.010),.22,coat=.6); M_ANO=mk('AnoBlue',(.02,.09,.40),.3,1.); M_ANR=mk('AnoRed',(.5,.02,.02),.3,1.)
M_D1=imgmat('Display1',I_D1,1.0); M_D2=imgmat('Display2',I_D2,1.0); M_NT=imgmat('Notes',I_NT,0,.7)
M_ORG=mk('CableOrange',(.75,.16,.01),.45); M_LENS=mk('Lens',(.01,.01,.02),.04,coat=1.)

# ---------------------------------------------------------------- mesh builder
def Mf(o,x=(0,1,0),z=(1,0,0)):
    """frame: local z=normal, local x given, y=z cross x"""
    z=V(z).normalized(); x=V(x); x=(x-z*x.dot(z)).normalized(); y=z.cross(x); m=Matrix((x,y,z)).transposed().to_4x4(); m.translation=V(o); return m
def axis(p0,d):
    d=V(d).normalized(); a=V((0,0,1)) if abs(d.z)<.9 else V((1,0,0)); return Mf(p0,a.cross(d),d)
def fillet(pts,R,n=8,closed=False):
    pts=[V(p) for p in pts]; N=len(pts); out=[]
    for i in range(N):
        if not closed and i in (0,N-1): out.append(pts[i]); continue
        a,b,c=pts[i-1],pts[i],pts[(i+1)%N]; u=(a-b);w=(c-b); lu,lw=u.length,w.length; u/=lu; w/=lw; ang=u.angle(w); turn=math.pi-ang
        r=R[i] if isinstance(R,(list,tuple)) else R
        if turn<.02 or r<=0: out.append(b); continue
        t=min(r*math.tan(turn/2),lu*.49,lw*.49); r2=t/math.tan(turn/2); cen=b+(u+w).normalized()*(r2/math.cos(turn/2)); s=b+u*t-cen; e=b+w*t-cen
        k=max(2,int(math.ceil(n*turn/(math.pi/2))))
        for j in range(k+1): out.append(cen+s.normalized().slerp(e.normalized(),j/k)*r2)
    return out
def dens(pts,step):
    out=[V(pts[0])]
    for a,b in zip(pts,pts[1:]):
        a,b=V(a),V(b);k=max(1,int((b-a).length/step))
        for j in range(1,k+1): out.append(a.lerp(b,j/k))
    return out
def spline(pts,n):
    """catmull-rom resample"""
    p=[V(q) for q in pts]; p=[p[0]*2-p[1]]+p+[p[-1]*2-p[-2]]; out=[]; S=len(p)-3
    for i in range(n+1):
        t=i/n*S;k=min(int(t),S-1);t-=k;a,b,c,d=p[k:k+4]; out.append(.5*((2*b)+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t**3))
    return out
class B:
    def __init__(s,name): s.name=P+'_'+name; s.v=[];s.f=[];s.m=[];s.uv={};s.mats=[]
    def mi(s,m):
        if m not in s.mats: s.mats.append(m)
        return s.mats.index(m)
    def add(s,vs,fs,m,uvs=None):
        o=len(s.v); s.v+= [tuple(q) for q in vs]; k=s.mi(m)
        for i,f in enumerate(fs):
            if uvs: s.uv[len(s.f)]=uvs[i]
            s.f.append(tuple(o+j for j in f)); s.m.append(k)
    def rings(s,rings,m,closed=False,cap=True,wrap=True):
        n=len(rings[0]); vs=[q for r in rings for q in r]; fs=[]; R=len(rings)
        for i in range(R if closed else R-1):
            a=i*n;b=((i+1)%R)*n
            for j in range(n if wrap else n-1): k=(j+1)%n; fs.append((a+j,a+k,b+k,b+j))
        if cap and not closed: fs.append(tuple(range(n-1,-1,-1))); fs.append(tuple((R-1)*n+j for j in range(n)))
        s.add(vs,fs,m)
    def sweep(s,path,prof,m,up=None,closed=False,cap=True,scale=None):
        """prof [(a,b)] a along side vector, b along up"""
        path=[V(p) for p in path]; N=len(path); T=[]
        for i in range(N):
            a=path[i-1] if (i or closed) else path[i]; b=path[(i+1)%N] if (i<N-1 or closed) else path[i]; T.append((b-a).normalized())
        U=None; rr=[]
        for i in range(N):
            if up is not None: u=V(up[i]) if isinstance(up,list) else V(up)
            elif U is None: u=V((0,0,1)) if abs(T[0].z)<.9 else V((1,0,0))
            else: u=U
            U=(u-T[i]*u.dot(T[i])).normalized(); W=U.cross(T[i]); k=scale[i] if scale else 1
            rr.append([path[i]+W*(a*k)+U*(b*k) for a,b in prof])
        s.rings(rr,m,closed,cap)
    def tube(s,path,r,m,seg=16,closed=False,cap=True,scale=None): s.sweep(path,[(r*math.cos(t),r*math.sin(t)) for t in np.linspace(0,2*math.pi,seg,endpoint=False)],m,None,closed,cap,scale)
    def lathe(s,prof,M,m,seg=24,cap=True):
        s.rings([[M@V((r*math.cos(t),r*math.sin(t),h)) for t in np.linspace(0,2*math.pi,seg,endpoint=False)] for r,h in prof],m,False,cap)
    def cyl(s,p0,p1,r,m,seg=24,bev=.001,r2=None):
        d=V(p1)-V(p0);h=d.length;r2=r2 or r;b=min(bev,h*.4,r*.4); s.lathe([(r-b,0),(r-b*.3,b*.3),(r,b),(r2,h-b),(r2-b*.3,h-b*.3),(r2-b,h)],axis(p0,d),m,seg)
    def box(s,M,size,m,bev=.003,seg=2):
        if isinstance(M,(tuple,list,V)): M=Matrix.Translation(M)
        bm=bmesh.new(); bmesh.ops.create_cube(bm,size=1); 
        for q in bm.verts: q.co=V((q.co.x*size[0],q.co.y*size[1],q.co.z*size[2]))
        if bev: bmesh.ops.bevel(bm,geom=bm.edges[:],offset=min(bev,min(size)*.45),segments=seg,affect='EDGES',profile=.5)
        bm.verts.index_update(); s.add([M@q.co for q in bm.verts],[[q.index for q in f.verts] for f in bm.faces],m); bm.free()
    def plate(s,M,poly,t,m,bev=.0008,hole=None,uvface=False):
        """poly local xy CCW list; extruded 0..t in z. hole=(cx,cy,r)"""
        poly=[V((p[0],p[1],0)) for p in poly]
        def inset(b):
            N=len(poly);o=[]
            for i in range(N):
                e1=(poly[i]-poly[i-1]).normalized();e2=(poly[(i+1)%N]-poly[i]).normalized();n1=V((-e1.y,e1.x,0));n2=V((-e2.y,e2.x,0));k=(n1+n2); o.append(poly[i]+k*(b/max(.3,1+n1.dot(n2))))
            return o
        if hole:
            cx,cy,r=hole; an=sorted(set([round(math.atan2(p.y-cy,p.x-cx),5) for p in poly]+[round(a,5) for a in np.linspace(-math.pi,math.pi,32,endpoint=False)]))
            def ray(a):
                d=V((math.cos(a),math.sin(a),0));best=9
                for i in range(len(poly)):
                    p,q=poly[i-1],poly[i];e=q-p;den=d.x*e.y-d.y*e.x
                    if abs(den)<1e-12: continue
                    w=p-V((cx,cy,0));tt=(w.x*e.y-w.y*e.x)/den;u=(w.x*d.y-w.y*d.x)/den
                    if tt>0 and -1e-3<=u<=1+1e-3: best=min(best,tt)
                return best
            ds=[ray(a) for a in an]; ci=lambda dr,z:[M@V((cx+math.cos(a)*(dr(k)),cy+math.sin(a)*(dr(k)),z)) for k,a in enumerate(an)]
            s.rings([ci(lambda k:ds[k]-bev,0),ci(lambda k:ds[k],bev),ci(lambda k:ds[k],t-bev),ci(lambda k:ds[k]-bev,t),ci(lambda k:r+bev,t),ci(lambda k:r,t-bev),ci(lambda k:r,bev),ci(lambda k:r+bev,0)],m,closed=True)
        else:
            i=inset(bev); s.rings([[M@V((p.x,p.y,z)) for p in q] for q,z in ((i,0),(poly,bev),(poly,t-bev),(i,t))],m)
    def grid(s,P3,m,t=0,wrap=False):
        """P3 [nu][nv] points; optional thickness along -normal"""
        A=np.array([[tuple(q) for q in r] for r in P3],float); nu,nv=A.shape[:2]
        idx=lambda i,j:i*nv+j; fs=[(idx(i,j),idx(i,j+1),idx(i+1,j+1),idx(i+1,j)) for i in range(nu-1) for j in range(nv-1)]
        if not t: s.add(A.reshape(-1,3),fs,m); return
        n=np.cross(np.gradient(A,axis=1),np.gradient(A,axis=0)); n/=np.linalg.norm(n,axis=2,keepdims=True)+1e-12; D=A-n*t; K=nu*nv
        bd=[idx(0,j) for j in range(nv)]+[idx(i,nv-1) for i in range(1,nu)]+[idx(nu-1,j) for j in range(nv-2,-1,-1)]+[idx(i,0) for i in range(nu-2,0,-1)]
        f2=[tuple(K+k for k in reversed(f)) for f in fs]+[(bd[k],K+bd[k],K+bd[(k+1)%len(bd)],bd[(k+1)%len(bd)]) for k in range(len(bd))]
        s.add(np.concatenate([A.reshape(-1,3),D.reshape(-1,3)]),fs+f2,m)
    def text(s,txt,fn,size,m,align='CENTER'):
        """fn maps local (x,y)->point"""
        cu=bpy.data.curves.new('t','FONT');cu.body=txt;cu.size=size;cu.align_x=align;cu.align_y='CENTER';cu.resolution_u=3;cu.font=FONT
        o=bpy.data.objects.new('t',cu);me=bpy.data.meshes.new_from_object(o); s.add([fn(q.co.x,q.co.y) for q in me.vertices],[tuple(p.vertices) for p in me.polygons],m)
        bpy.data.objects.remove(o);bpy.data.curves.remove(cu);bpy.data.meshes.remove(me)
    def quad(s,M,w,h,m): s.add([M@V((x*w/2,y*h/2,0)) for x,y in ((-1,-1),(1,-1),(1,1),(-1,1))],[(0,1,2,3)],m,[[(0,0),(1,0),(1,1),(0,1)]])
    def done(s,angle=38,wn=True):
        me=bpy.data.meshes.new(s.name); me.from_pydata(s.v,[],s.f)
        for m in s.mats: me.materials.append(m)
        me.polygons.foreach_set('material_index',s.m)
        if s.uv:
            u=me.uv_layers.new(name='UVMap')
            for fi,c in s.uv.items():
                for k,li in enumerate(me.polygons[fi].loop_indices): u.data[li].uv=c[k]
        bm=bmesh.new();bm.from_mesh(me);bmesh.ops.recalc_face_normals(bm,faces=bm.faces);bm.to_mesh(me);bm.free()
        me.polygons.foreach_set('use_smooth',[True]*len(me.polygons)); me.set_sharp_from_angle(angle=math.radians(angle)); me.update()
        o=bpy.data.objects.new(s.name,me);COL.objects.link(o)
        if wn:
            w=o.modifiers.new('wn','WEIGHTED_NORMAL');w.keep_sharp=True
            with bpy.context.temp_override(object=o,active_object=o,selected_objects=[o]): bpy.ops.object.modifier_apply(modifier='wn')
        return o
FONT=bpy.data.fonts.load('/usr/share/fonts/opentype/inter/Inter-Bold.otf')
def bolt(b,p,d,r=.005,m=None):
    """hex-socket cap bolt with washer"""
    M=axis(p,d); b.lathe([(r*1.7,0),(r*1.7,r*.25),(r*1.55,r*.32)],M,M_STEEL,16); h=r*1.1
    b.lathe([(r,r*.3),(r,h),(r*.85,h+r*.15),(r*.55,h+r*.15),(r*.5,h-r*.45)],M,m or M_ALUD,16)

# clearance helpers
sideY=lambda z:.70-(z-1.0)*.4375            # inside of side glass
roofZ=lambda x:1.375-.045*(x-1.02)/1.53
# ================================================================= CAGE
RM,RB=.0225,.020
ZF=.232
b=B('Cage'); HX=1.50
hoop=fillet([(HX,-.685,ZF),(HX,-.685,.90),(HX,-.525,1.334),(HX,.525,1.334),(HX,.685,.90),(HX,.685,ZF)],[0,.25,.085,.085,.25,0],12); b.tube(hoop,RM,M_CAGE,24)
def weld(p,d,rb,pa,a,ra,m=None):
    """fillet weld bead where tube (axis thru p, direction d pointing away from joint) meets cylinder thru pa dir a"""
    p,d,pa,a=V(p),V(d).normalized(),V(pa),V(a).normalized(); M=axis(p,d); N=72; pts=[]
    for k in range(N):
        t=k/N*2*math.pi; g=M@V((rb*math.cos(t),rb*math.sin(t),0)); w=g-pa; dp=d-a*d.dot(a); wp=w-a*w.dot(a); A=dp.dot(dp);Bq=2*dp.dot(wp);Cq=wp.dot(wp)-ra*ra; D=Bq*Bq-4*A*Cq
        s=(-Bq+math.sqrt(max(D,0)))/(2*A); pts.append(g+d*s)
    b.tube(pts,.0034,m or M_WELD,8,closed=True,scale=[1+.17*math.sin(k*2*math.pi/3.0) for k in range(N)])
def bar(p0,p1,r=RB,w0=None,w1=None,seg=20):
    """w=(point,axisdir,radius) of tube joined at that end"""
    p0,p1=V(p0),V(p1); b.tube([p0,p1],r,M_CAGE,seg)
    if w0: weld(p0,p1-p0,r,*w0)
    if w1: weld(p1,p0-p1,r,*w1)
def foot(x,y,z=ZF-.006,r=RM):
    b.box((x,y,z),(.11,.075,.006),M_CAGE,.002)
    for sx in(-1,1):
        for sy in(-1,1): bolt(b,(x+sx*.042,y+sy*.025,z+.003),(0,0,1),.0045)
    ring=[(x+r*math.cos(t),y+r*math.sin(t),z+.004) for t in np.linspace(0,2*math.pi,60,endpoint=False)]; b.tube(ring,.0036,M_WELD,8,closed=True,scale=[1+.17*math.sin(k*2.1) for k in range(60)])
def gusset(c,u,w,L,t=.003,hole=.011):
    """triangular plate in corner c along directions u,w (unit), centred on thickness"""
    c,u,w=V(c),V(u).normalized(),V(w).normalized(); n=u.cross(w).normalized(); M=Mf(c-n*t/2,u,n); f=lambda q:(M.inverted()@(c+q)).xy
    A=[f(u*.012+w*.012),f(u*L+w*.012),f(u*L*.92+w*.022),f(u*.022+w*L*.92),f(u*.012+w*L)]; b.plate(M,A,t,M_CAGE,.0008,(*f(u*(.012+L*.27)+w*(.012+L*.27)),hole))
X=lambda s,p:(p[0],p[1]*s,p[2])
for s in(-1,1): foot(HX,.685*s)
RAIL=[(.42,.69,ZF),(.42,.69,.80),(.43,.668,.985),(1.0,.508,1.303),(1.10,.492,1.321),(1.50,.455,1.334)]
for s in(-1,1):
    b.tube(fillet([X(s,p) for p in RAIL],[0,.2,.14,.25,.3,0],12),RB,M_CAGE,24); foot(.42,.69*s,r=RB)
    weld(X(s,RAIL[-1]),V(X(s,RAIL[-2]))-V(X(s,RAIL[-1])),RB,(HX,0,1.334),(0,1,0),RM)
    ha=((HX,.685*s,.5),(0,0,1),RM); fa=((.42,.69*s,.5),(0,0,1),RB)
    # door X
    A,Bp,Cp,D=[(.42,.69*s,.30),(HX,.685*s,.80),(.42,.69*s,.80),(HX,.685*s,.30)]
    bar(A,Bp,RB,fa,ha); mid=(V(A)+V(Bp))/2; bar(Cp,mid,RB,fa,(mid,V(Bp)-V(A),RB)); bar(D,mid,RB,ha,(mid,V(Bp)-V(A),RB))
    d1=(V(Bp)-V(A)).normalized();d2=(V(D)-V(Cp)).normalized()
    for u,w in((d1,d2),(-d1,-d2),(d1,-d2),(-d1,d2)):
        if u.dot(w)>0: gusset(mid+(u+w).normalized()*.028,u,w,.12)
    # sill bar
    bar((.42,.69*s,.262),(HX,.685*s,.262),RB,fa,ha)
    # windscreen reinforcement
    q0=V(X(s,(.43,.668,.985)));q1=V(X(s,(1.0,.508,1.303)));q=q0.lerp(q1,.52); bar(q,(.42,.69*s,.60),.019,(q,q1-q0,RB),fa)
    # stays
    top=(HX,.43*s,1.334);bot=(2.55,.62*s,.752); bar(top,bot,RB,((HX,0,1.334),(0,1,0),RM)); sd=(V(bot)-V(top)).normalized()
    foot(2.55,.62*s,.748,RB)
    # longitudinal brace leg->stay
    q=V(top).lerp(V(bot),.62); bar((HX,.685*s,.42),q,RB,ha,(q,sd,RB))
    # gussets
    gusset((HX+.006,.43*s,1.318),(0,-s,-.0),(sd.x,sd.y,sd.z),.09)
    hz=V((0,.16*s,-.434)).normalized(); gusset(V((HX,.515*s,1.322))+V((0,-.004*s,-.004)),(0,-s,0),hz,.13)
    gusset((.436,.68*s,.985-.03),(0.57,-.16*s,.318),(0,0,-1),.10)
# stay cross
a0,a1=V((HX+.045,-.44,1.31)),V((2.46,.603,.80)); b0,b1=X(-1,a0),X(-1,a1); am=(a0+a1)/2
sL=((HX,-.43,1.334),(1.05,-.19,-.582),RB); sR=((HX,.43,1.334),(1.05,.19,-.582),RB)
bar(a0,a1,RB,sL,sR); bar(b0,am,RB,sR,(am,a1-a0,RB)); bar(b1,am,RB,sL,(am,a1-a0,RB))
d1=(a1-a0).normalized(); d2=(V(b1)-V(b0)).normalized()
for u,w in((d1,d2),(-d1,-d2),(d1,-d2),(-d1,d2)):
    if u.dot(w)>0: gusset(am+(u+w).normalized()*.03,u,w,.11)
# rear cross + harness bar + lower hoop X
sf=[((2.5,.611*s,.78),(1.05,.19*s,-.582),RB) for s in(-1,1)]; bar((2.49,-.609,.785),(2.49,.609,.785),RB,*sf)
hh=[((HX,.685*s,.5),(0,0,1),RM) for s in(-1,1)]; HB=.905; bar((HX,-.684,HB),(HX,.684,HB),RB,*hh)
a0,a1=V((HX,-.685,.32)),V((HX,.60,HB)); hb=((HX,0,HB),(0,1,0),RB); bar(a0,a1,RB,hh[0],hb); cm=(a0+a1)/2; cm.y=0; cm=a0.lerp(a1,.533); bar((HX,.685,.32),cm,RB,hh[1],(cm,a1-a0,RB)); bar((HX,-.60,HB),cm,RB,hb,(cm,a1-a0,RB))
# roof X  (rails at |y|~.49)
r0=((1.05,-.50,1.312),(.5,.04,.013),RB);r1=((1.05,.50,1.312),(.5,-.04,.013),RB); ht=((HX,0,1.334),(0,1,0),RM)
a0,a1=V((1.06,-.498,1.313)),V((HX,.40,1.332)); bar(a0,a1,RB,r0,ht); cm=a0.lerp(a1,.5548); bar((1.06,.498,1.313),cm,RB,r1,(cm,a1-a0,RB)); bar((HX,-.40,1.332),cm,RB,ht,(cm,a1-a0,RB))
bar((1.005,-.507,1.304),(1.005,.507,1.304),RB,r0,r1)      # windscreen header bar
bar((.425,-.69,.80),(.425,.69,.80),RB,((.42,-.69,.5),(0,0,1),RB),((.42,.69,.5),(0,0,1),RB))   # dash bar
b.done(50)
# roll padding + zip ties
b=B('RollPadding')
def pad(path,r0=RB,arc=None):
    p=dens(path,.02);n=len(p);sc=[1]*n; sc[0]=sc[-1]=.93
    b.tube(p,r0+.013,M_FOAM,20,scale=sc)
    for f in(.12,.5,.88):
        i=int(f*(n-1)); i=min(max(i,1),n-2); d=(p[i+1]-p[i]).normalized(); b.tube([p[i]-d*.002,p[i]+d*.002],r0+.0142,M_BLK,20); 
for s in(-1,1):
    pad([X(s,p) for p in((1.13,.4885,1.3215),(1.30,.473,1.3275),(1.455,.459,1.3325))],RB-.0035); pad([(HX,.665*s,.955),(HX,.594*s,1.147),(HX,.559*s,1.242)],RM-.004)
b.done()

# ================================================================= SEAT
def cr(vals,t):
    """catmull rom through rows vals at param t (station units), vectorised"""
    v=np.array(vals,float); v=np.vstack([2*v[0]-v[1],v,2*v[-1]-v[-2]]); k=np.clip(t.astype(int),0,len(vals)-2); f=(t-k)[:,None]; a,b_,c,d=v[k],v[k+1],v[k+2],v[k+3]
    return .5*(2*b_+(c-a)*f+(2*a-5*b_+4*c-d)*f**2+(3*b_-a-3*c+d)*f**3)
#        Cx   Cz    Ex   Ez    w    flare
ST=[(.800,.415,.800,.462,.195,.030),(.900,.372,.880,.515,.195,.032),(1.02,.335,.965,.555,.190,.030),(1.13,.318,1.050,.585,.185,.026),(1.21,.352,1.095,.625,.180,.026),
    (1.250,.455,1.118,.675,.180,.030),(1.287,.600,1.140,.750,.195,.030),(1.322,.750,1.170,.840,.222,.028),(1.352,.880,1.215,.925,.232,.020),(1.374,.965,1.205,.990,.200,.012),
    (1.392,1.035,1.165,1.045,.158,.020),(1.404,1.095,1.200,1.105,.150,.018),(1.408,1.130,1.290,1.135,.140,.012)]
NS=len(ST)-1; NU,NV=241,161
def section(nv):
    th=np.linspace(0,1,4001)*math.pi/2; p=.50; y=np.sin(th)**p; z=1-np.cos(th)**p
    s=np.r_[0,np.cumsum(np.hypot(np.diff(y),np.diff(z)))]; s/=s[-1]; q=np.linspace(-1,1,nv); return np.interp(abs(q),s,y)*np.sign(q),np.interp(abs(q),s,z)
stt=np.linspace(0,NS,NU); R=cr(ST,stt); fy,fz=section(NV)
SP=np.zeros((NU,NV,3)); SP[...,0]=R[:,0:1]+(R[:,2:3]-R[:,0:1])*fz; SP[...,2]=R[:,1:2]+(R[:,3:4]-R[:,1:2])*fz; SP[...,1]=fy*(R[:,4:5]+R[:,5:6]*fz)
SN=np.cross(np.gradient(SP,axis=0),np.gradient(SP,axis=1)); SN/=np.linalg.norm(SN,axis=2,keepdims=True)+1e-12
if SN[NU//2,NV//2,0]>0: SN=-SN
from scipy.ndimage import map_coordinates, gaussian_filter
for k in range(3): SN[...,k]=gaussian_filter(SN[...,k],2.0,mode='nearest')
SN/=np.linalg.norm(SN,axis=2,keepdims=True)
def surf(st,q,h):
    st=np.asarray(st,float);q=np.asarray(q,float);c=[st/NS*(NU-1),(q+1)/2*(NV-1)]; g=lambda A:np.stack([map_coordinates(A[...,k],c,order=1,mode='nearest') for k in range(3)],-1); n=g(SN); return g(SP)+n*np.asarray(h)[...,None]
OY=-.36
def off(A): A=np.array(A); A[...,1]+=OY; return A
b=B('Seat')
# shell inner + outer + rim
sub=SP[::3,::3]; out=(SP-SN*.010)[::3,::3]; b.grid(off(sub),M_CARBM); b.grid(off(out),M_CARB)
bd=np.concatenate([SP[0,::3],SP[3::3,-1],SP[-1,::-3][1:],SP[::-3,0][1:-1]]); bn=np.concatenate([SN[0,::3],SN[3::3,-1],SN[-1,::-3][1:],SN[::-3,0][1:-1]])
b.tube([V(p) for p in off(bd-bn*.005)],.0085,M_RUB,10,closed=True)
def pad(s0,s1,q0,q1,T,m,quilt=0,nu=60,nv=40,r=.03,piping=None):
    u=np.linspace(0,1,nu);v=np.linspace(0,1,nv); U,W=np.meshgrid(s0+(s1-s0)*u,q0+(q1-q0)*v,indexing='ij'); base=surf(U,W,np.zeros_like(U))
    Lu=np.linalg.norm(np.diff(base[:,nv//2],axis=0),axis=1).sum();Lv=np.linalg.norm(np.diff(base[nu//2],axis=0),axis=1).sum()
    a=(np.minimum(u,1-u)*Lu)[:,None]*np.ones(nv);c=np.ones(nu)[:,None]*(np.minimum(v,1-v)*Lv)
    dx=np.maximum(r-a,0);dy=np.maximum(r-c,0);e=np.clip(r-np.hypot(dx,dy),0,r)/r   # rounded rect distance
    h=T*np.sqrt(np.clip(1-(1-e)**2.4,0,1))
    if quilt:
        x=(v-.5)[None,:]*Lv;y=u[:,None]*Lu; f=np.abs(np.sin(math.pi*(x+y)/quilt)*np.sin(math.pi*(x-y)/quilt))**.42; h=h-(1-f)*.0075*np.clip(e*1.6,0,1)
    else: h=h+ (nrng.normal(0,.0002,h.shape))*0
    h-=.0025*(e<=0); b.grid(off(surf(U,W,h)),m)
    if piping:
        # stitched seam line loop slightly inside the edge
        pts=[]
        for t in np.linspace(0,1,120,endpoint=False):
            k=t*4;j=int(k);f=k-j;m_=.13;c4=[(m_,m_),(1-m_,m_),(1-m_,1-m_),(m_,1-m_)];A_=c4[j];B_=c4[(j+1)%4];pts.append((A_[0]+(B_[0]-A_[0])*f,A_[1]+(B_[1]-A_[1])*f))
        pts=np.array(pts); hh=map_coordinates(h,[pts[:,0]*(nu-1),pts[:,1]*(nv-1)],order=1); q=off(surf(s0+(s1-s0)*pts[:,0],q0+(q1-q0)*pts[:,1],hh+.0002)); b.tube([V(p) for p in q],.0011,piping,5,closed=True)
pad(.35,3.72,-.44,.44,.030,M_FAB,.062,120,80); pad(4.45,8.72,-.46,.46,.030,M_FAB,.062,150,80)
for s in(-1,1):
    q=lambda a,c:(a*s,c*s) if s>0 else (c*s,a*s)
    pad(.35,3.35,*q(.50,.93),.017,M_BOL,piping=M_RED); pad(4.55,7.05,*q(.52,.94),.020,M_BOL,piping=M_RED); pad(7.35,8.85,*q(.54,.94),.018,M_BOL,piping=M_RED); pad(9.55,11.35,*q(.50,.93),.032,M_BOL,piping=M_RED)
pad(9.75,11.75,-.43,.43,.034,M_BOL,0,50,50,.035,M_RED)
def seattext(t,st,h,size,m):
    rr=surf([st],[0],[h])[0]
    def fn(x,y):
        r=float(np.interp(st,stt,np.arange(NU))); Lq=np.linalg.norm(SP[int(r),NV//2+20]-SP[int(r),NV//2])/20; Ls=np.linalg.norm(SP[int(r)+5,NV//2]-SP[int(r),NV//2])/5
        p=off(surf([st+y/Ls*NS/(NU-1)],[-(x/Lq)/(NV-1)*2],[h]))[0]; return V(p)
    b.text(t,fn,size,m)
seattext('TERRAVOX',10.75,.0352,.026,M_BW)
# harness slots: bezels
def frame(st,q,h,flip=1):
    p=off(surf([st],[q],[h]))[0]; p2=off(surf([st+.05],[q],[h]))[0]; n=map_coordinates; c=[[st/NS*(NU-1)],[(q+1)/2*(NV-1)]]; nn=V([float(map_coordinates(SN[...,k],c,order=1)[0]) for k in range(3)]); up=V(p2-p); z=nn*flip; return Mf(p,up.cross(z),z)
def stadium(w,h,n=8): return [(math.cos(t)*h/2+(w/2-h/2),math.sin(t)*h/2) for t in np.linspace(-math.pi/2,math.pi/2,n)]+[(math.cos(t)*h/2-(w/2-h/2),math.sin(t)*h/2) for t in np.linspace(math.pi/2,1.5*math.pi,n)]
SLOTQ=.20;SLOT=9.18
for s in(-1,1):
    for fl,h in((1,.0),(-1,-.010)):
        M=frame(SLOT,SLOTQ*s,h,fl); b.plate(M,stadium(.086,.036),.0012,M_RUB,.0004); b.tube([M@V((x,y,.0015)) for x,y in stadium(.086,.036)],.0042,M_ALUD,8,closed=True)
    M=frame(3.95,.74*s,0); b.plate(M,stadium(.09,.036),.0012,M_RUB,.0004); b.tube([M@V((x,y,.0015)) for x,y in stadium(.09,.036)],.004,M_ALUD,8,closed=True)
# harness ribbons
def rib(w,t=.0026):
    a=w/2;e=t/2; return [(-a,-e*.4),(-a+.0012,-e),(a-.0012,-e),(a,-e*.4),(a,e*.4),(a-.0012,e),(-a+.0012,e),(-a,e*.4)]
def strap(keys,w,m,n=60,hw=0):
    """keys (st,q,h)"""
    K=np.array([tuple(p) for p in spline(keys,n)]); p=off(surf(K[:,0],K[:,1],K[:,2])); c=[K[:,0]/NS*(NU-1),(K[:,1]+1)/2*(NV-1)]; nn=np.stack([map_coordinates(SN[...,k],c,order=1) for k in range(3)],-1)
    b.sweep([V(q) for q in p],rib(w),m,up=[V(q) for q in nn]); return p,nn
BK=2.15
for s in(-1,1):
    strap([(SLOT,.20*s,.0),(8.95,.20*s,.026),(8.4,.205*s,.0365),(7.2,.20*s,.0355),(6,.175*s,.0355),(5,.13*s,.037),(4.1,.10*s,.046),(3.2,.075*s,.038),(BK+.25,.055*s,.037)],.050,M_RED,90)
    strap([(8.55,.205*s,.0385),(7.8,.203*s,.0395),(7.0,.197*s,.0395),(6.3,.184*s,.039)],.062,M_BLK,30)                      # shoulder sleeve
    strap([(3.95,.74*s,.0),(3.7,.66*s,.024),(3.3,.52*s,.034),(2.75,.33*s,.038),(BK+.1,.10*s,.037)],.050,M_RED,50)
    strap([(.30,.10*s,.030),(.8,.095*s,.0355),(1.3,.08*s,.036),(BK-.25,.05*s,.037)],.042,M_RED,30)
    # adjusters
    for st,q,rot in((4.95,.128*s,0),(3.05,.43*s,1)):
        M=frame(st,q,.0405); M=M@Matrix.Rotation(math.radians(62*s)*rot,4,'Z'); 
        for y in(-.017,0,.017): b.box(M@Matrix.Translation((0,y,.001)),(.064,.007,.005),M_STEEL,.0012)
        for x in(-.030,.030): b.box(M@Matrix.Translation((x,0,.001)),(.007,.042,.005),M_STEEL,.0012)
    # rear part of shoulder straps to harness bar
    y=OY+float(surf([SLOT],[SLOTQ*s],[0])[0][1]); p0=V(surf([SLOT],[SLOTQ*s],[-.010])[0]); p0.y=y
    path=[p0,V((1.45,y,HB+.052)),V((HX-.006,y,HB+.0225)),V((HX+.012,y,HB+.0185)),V((HX+.0225,y,HB+.002)),V((HX+.013,y,HB-.0185)),V((HX-.004,y,HB-.0225)),V((HX-.019,y,HB-.013)),V((1.462,y,HB+.036))]
    b.sweep(spline(path,48),rib(.050),M_RED,up=[V((-.3,0,1))]*1+[V((1,0,0)) for _ in range(0)] if False else None)
    b.box((1.452,y,HB+.047),(.03,.058,.007),M_STEEL,.0015)
# cam-lock buckle
M=frame(BK,0,.036)
for a in(38,142,0,180,-62,-118):
    R2=M@Matrix.Rotation(math.radians(a),4,'Z'); b.box(R2@Matrix.Translation((.038,0,.004)),(.034,.026,.004),M_STEEL,.001)
b.lathe([(.030,0),(.033,.002),(.034,.012),(.031,.016),(.027,.017)],M,M_ALUD,40); b.lathe([(.026,.016),(.026,.022),(.023,.024),(.012,.0245)],M,M_BR,40)
for a in(0,60,120): b.box(M@Matrix.Rotation(math.radians(a),4,'Z')@Matrix.Translation((0,0,.0245)),(.046,.007,.005),M_BR,.0015)
# mounts
for s in(-1,1):
    y=OY+.212*s; M=Mf((0,y,0),(1,0,0),(0,-1,0))   # local x=X, y=? 
    M=Mf((0,y+.002,0),(1,0,0),(0,-1,0)); b.plate(M,[(.88,.235),(1.24,.235),(1.24,.275),(1.20,.44),(1.14,.455),(1.06,.30),(1.00,.30),(.98,.44),(.92,.44),(.88,.27)],.004,M_ALU,.0008)
    b.box((1.06,y+.018*s,.2375),(.36,.036,.004),M_ALU,.001)
    for x in(.91,1.21): bolt(b,(x,y+.022*s,.2395),(0,0,1),.005)
    for x,z in((.95,.42),(1.17,.425)): bolt(b,(x,y+.003*s,z),(0,s,0),.006)
sd=b.done(60); sd.name=P+'_Seat_Driver'
sc=bpy.data.objects.new(P+'_Seat_Codriver',sd.data); sc.location.y=.72; COL.objects.link(sc)

# ================================================================= PANELS / INNER SKIN
b=B('InnerSkin')
def sheet(prof,y0,y1,m,step=.12,t=.002,ny=None,bead=None):
    """extruded profile [(x,z)] across y"""
    pr=[V((x,0,z)) for x,z in prof]; ys=np.linspace(y0,y1,ny or max(2,int((y1-y0)/step)+1)); b.grid([[V((p.x,y,p.z)) for y in ys] for p in pr],m,t)
fl=lambda pts,R:[(p.x,p.y) for p in fillet([V((a,c,0)) for a,c in pts],R,6)]
floorp=fl([(.38,.224),(2.14,.224),(2.20,.42),(3.00,.42),(3.00,.955)],.03)
sheet(floorp,-.757,.757,M_FLOOR)
sheet(fl([(.38,.224),(.375,.62),(.268,.80),(.268,.932)],.04),-.757,.757,M_SKIN)              # firewall
# pressed floor beads
for x0,x1 in((.95,1.42),(1.62,2.08)):
    for y in(-.60,-.50,-.22,.22,.50,.60) if x0>1.5 else (-.62,.62): b.sweep([(x0,y,.2245),(x0+.012,y,.2245),(x1-.012,y,.2245),(x1,y,.2245)],[(-.014,-.001),(-.008,.005),(.008,.005),(.014,-.001)],M_FLOOR,up=(0,0,1),scale=[.05,1,1,.05])
for y in np.linspace(-.42,.42,5): b.sweep([(2.26,y,.4205),(2.275,y,.4205),(2.945,y,.4205),(2.96,y,.4205)],[(-.014,-.001),(-.008,.005),(.008,.005),(.014,-.001)],M_FLOOR,up=(0,0,1),scale=[.05,1,1,.05])
# tunnel
tun=fl([(.225,.0),(.375,.05),(.42,.085)],.0); prof=[(-.135,.222),(-.118,.30),(-.105,.385),(-.075,.418),(.075,.418),(.105,.385),(.118,.30),(.135,.222)]
pf=[(p.x,p.y) for p in fillet([V((a,c,0)) for a,c in prof],.025,5)]
b.grid([[V((x,y,z)) for y,z in pf] for x in np.linspace(.36,2.18,20)],M_FLOOR,.002)
for s in(-1,1):
    # side skin following the glass base; z top .95
    M=lambda x,z,y=.757:V((x,y*s,z))
    top=lambda x:.955 if x<2.5 else .955
    xs=np.linspace(.27,2.17,20); zs=[.222,.5,.75,.92,.955]; b.grid([[V((x,s*(.757 if z<.93 else .728),z)) for z in zs] for x in xs],M_SKIN,.002)
    b.grid([[V((x,s*y,.9555)) for y in np.linspace(.728,.757,3)] for x in np.linspace(.27,3.0,8)],M_FLOCK,.002)
    # rear wheel tub: box with rounded top
    tb=fl([(.545,.42),(.545,.742),(.757,.742),(.757,.955)],[0,.05,.02,0]); b.grid([[V((x,s*y,z)) for y,z in tb] for x in np.linspace(2.165,3.0,14)],M_SKIN,.002)
    b.grid([[V((2.168,s*y,z)) for y in np.linspace(.545,.757,4)] for z in np.linspace(.222,.742,5)],M_SKIN,.002)
    # C-pillar inner panel closing behind the rear side glass
    q=[V((x,s*(sideY(z)-.004 if z>1 else .728),z)) for x,z in((2.36,.955),(2.42,1.31),(2.62,1.31),(2.95,1.0),(2.98,.955))]
    b.add(q+[p-V((0,.004*s,0)) for p in q],[(0,1,2,3,4),(9,8,7,6,5)]+[(i,(i+1)%5,5+(i+1)%5,5+i) for i in range(5)],M_HEAD)
    # B pillar liner
    b.grid([[V((x,s*y,z)) for x in np.linspace(1.545,1.66,4)] for y,z in((.728,.955),(.692,1.0),(.622,1.16),(.563,1.30))],M_HEAD,.003)
    b.box((1.60,.715*s,.60),(.09,.05,.72),M_SKIN,.012,3)     # B post inner
# cowl closing strip between firewall, dash and body sides
b.grid([[V((x,y,z)) for y in np.linspace(-.757,.757,30)] for x,z in((.266,.928),(.29,.929),(.33,.922))],M_FLOCK,.002)
for s in(-1,1): b.grid([[V((x,s*y,z-.03*(y-.60)/.157)) for y in np.linspace(.60,.757,6)] for x,z in((.30,.922),(.45,.932),(.56,.925),(.60,.90),(.605,.80))],M_FLOCK,.002)
# rear shelf lip
b.box((2.965,0,.948),(.05,1.44,.02),M_FLOCK,.006)
b.done()
b=B('Headliner')
ys=np.sin(np.linspace(-1,1,49)*math.pi/2)
b.grid([[V((x,.557*y,roofZ(x)-.004-.045*abs(y)**24)) for y in ys] for x in np.linspace(1.035,2.60,40)],M_HEAD,.003)
for x in(1.80,2.10,2.38): b.sweep([V((x,.55*y,roofZ(x)-.009-.045*abs(y)**24)) for y in ys],[(-.016,.003),(-.012,-.004),(.012,-.004),(.016,.003)],M_HEAD,up=(0,0,1))
# roof vent box with two eyeball outlets
b.box((1.14,0,1.337),(.13,.30,.052),M_CARB,.008,3)
for y in(-.08,.08):
    M=Mf((1.206,y,1.336),(0,1,0),(1,0,-.12)); b.lathe([(.019,0),(.020,.003),(.018,.006),(.015,.006),(.013,.001)],M,M_ALUD,28); b.lathe([(.013,.001),(.011,.005),(.006,.006)],M,M_PLA,24)
b.done()

# ================================================================= DASH
b=B('Dashboard')
dp=fl([(.300,.925),(.40,.953),(.565,.950),(.645,.905),(.650,.845),(.612,.77),(.590,.70),(.50,.665)],[0,.2,.05,.03,.04,.05,.05,0]); dv=dens([V((x,0,z)) for x,z in dp],.012)
Y=np.linspace(-.655,.655,111)
def dz(x,y,z):
    e=1-max(0,(abs(y)-.60)/.055)**3*.5 if abs(y)>.60 else 1
    hump=.034*math.exp(-((y+.36)/.155)**6)*min(1,max(0,(x-.45)/.12)) if z>.84 else 0
    if z>.84: hump*=min(1,(z-.84)/.06)
    ce=.010*math.exp(-(y/.13)**6)*(1 if z>.7 else 0)
    return V((x+ce-(.02*max(0,(abs(y)-.60)/.055)**2 if x>.5 else 0),y,z+hump-(.02*max(0,(abs(y)-.60)/.055)**2)))
b.grid([[dz(p.x,y,p.z) for y in Y] for p in dv],M_FLOCK,.004)
# demister slot vents on top, seam, fixings
for s in(-1,1):
    for k in range(3):
        y=s*(.14+k*.16); M=Mf((.355,y,.9425+(.0012 if k else 0)),(0,1,0),(-.26,0,1)); b.plate(M,stadium(.12,.026),.0015,M_PLA,.0005)
        for j in range(9): b.box(M@Matrix.Translation(((j-4)*.011,0,.0022)),(.0028,.018,.004),M_RUB,.0006,1)
    for y in(.20,.56):
        bolt(b,(.47,s*y,.9525),(0,0,1),.0045)
# face eyeball vents
for y in(-.585,-.155,.155,.585):
    M=Mf((.6545,y,.873),(0,1,0),(1,0,.05)); b.lathe([(.034,0),(.034,.004),(.031,.007),(.027,.006),(.025,-.004)],M,M_ALUD,40)
    b.lathe([(.025,-.004),(.024,.004),(.018,.008),(.017,.004)],M,M_PLA,32,False)
    for j in range(-2,3): b.box(M@Matrix.Translation((0,j*.0075,.004)),(.034*math.sqrt(1-(j/3.4)**2)+.004,.0016,.008),M_PLA,.0004,1)
# driver display
M=Mf((.672,-.36,.985),(0,1,0),(1,0,.20)); b.box(M@Matrix.Translation((0,0,-.010)),(.186,.118,.022),M_PLA,.006,3); b.quad(M@Matrix.Translation((0,.001,.0016)),.164,.096,M_D1); b.box((.645,-.36,.945),(.03,.07,.09),M_ALUD,.004)
for sx in(-1,1):
    for sy in(-1,1): bolt(b,M@V((sx*.0868,sy*.053,.001)),M.to_3x3()@V((0,0,1)),.0026,M_STEEL)
# shift lights strip
for j in range(9): b.lathe([(.0042,0),(.0042,.002),(.0028,.0034)],M@Matrix.Translation(((j-4)*.013,.0535,.0008)),[M_LED,M_LED,M_LED,M_BY,M_BY,M_BR,M_BR,M_BB,M_BB][j],12)
# codriver tablet
M=Mf((.676,.37,.925),(0,1,0),(1,0,.32)); b.box(M@Matrix.Translation((0,0,-.011)),(.212,.142,.024),M_PLA,.007,3); b.quad(M@Matrix.Translation((0,0,.0016)),.184,.115,M_D2); b.box((.645,.37,.90),(.04,.08,.06),M_ALUD,.004)
# codriver grab / trip buttons
for j,m in enumerate((M_BR,M_BY,M_BG)):
    M=Mf((.655,.505+j*.028-.0,.845),(0,1,0),(1,0,.05)); b.lathe([(.010,-.004),(.010,.003),(.0085,.004)],M,M_ALU,20); b.lathe([(.0075,.003),(.0075,.006),(.005,.0075)],M,m,20)
b.text('TERRAVOX',lambda x,y:V((.652+.006,x+.37,.822+y)) ,.016,M_BW)
# onboard GPS puck + accel sensor on dash top
b.cyl((.47,.03,.952),(.47,.03,.966),.026,M_PLA,32,.004); b.box((.50,-.09,.962),(.05,.04,.022),M_ALUD,.003)
b.done()

# ================================================================= CONSOLE
b=B('CenterConsole')
M0=Mf((.725,0,.805),(0,1,0),(1,0,.55)); b.box(M0@Matrix.Translation((0,0,-.055)),(.236,.245,.10),M_CARB,.010,3)
b.box((.655,0,.545),(.10,.20,.40),M_CARB,.012,3)
pz=-.0045
b.plate(M0@Matrix.Translation((0,0,pz)),[(p.x,p.y) for p in fillet([V((x,y,0)) for x,y in((-.107,-.112),(.107,-.112),(.107,.112),(-.107,.112))],.010,5,True)],.0055,M_ALUD,.0008)
Fz=.001
def at(x,y,z=0): return M0@Matrix.Translation((x,y,Fz+z))
nrm=lambda M:M.to_3x3()@V((0,0,1))
def toggle(M,up=1,guard=None):
    b.lathe([(.0072,0),(.0072,.0025),(.0055,.003),(.0055,.006),(.0045,.0065)],M,M_STEEL,6); T=M@Matrix.Translation((0,0,.005))@Matrix.Rotation(-.36*up,4,'X'); b.lathe([(.0022,0),(.0026,.010),(.0034,.018),(.0030,.0205),(.0016,.0215)],T,M_STEEL,14)
    if guard:
        for sx in(-1,1): b.box(M@Matrix.Translation((sx*.0115,0,.009)),(.0022,.030,.018),guard,.0008)
def button(M,m,r=.0085):
    b.lathe([(r*1.32,0),(r*1.32,.003),(r*1.2,.004),(r*1.05,.004)],M,M_ALU,24); b.lathe([(r,.002),(r,.0065),(r*.85,.0078),(r*.4,.0082)],M,m,24)
def label(M,t,dy=-.0165,s=.0055): b.text(t,lambda x,y:M@V((x,y+dy,.0003)),s,M_BW)
for j,(t,m) in enumerate((('MASTER',M_BR),('IGN',M_BR))): x=-.082+j*.034; toggle(at(x,.086),1,m); label(at(x,.086),t,-.021)
button(at(-.008,.086),M_BG,.011); label(at(-.008,.086),'START',-.0205)
for j,(t,m) in enumerate((('FIRE',M_BR),('SOS',M_BY))): x=.035+j*.042; button(at(x,.086),m,.0105); label(at(x,.086),t,-.0205)
for r_,ts in enumerate((['FUEL','PUMP','FAN','WIPE','WASH','HORN'],['MAIN','AUX','RAMP','FOG','DEMIST','CABIN'])):
    for j,t in enumerate(ts): M=at(-.088+j*.0352,.042-r_*.040); toggle(M,1 if (j*7+r_*3)%5>1 else -1); label(M,t,-.0145,.0048); b.lathe([(.0021,0),(.0021,.0012),(.0012,.002)],M@Matrix.Translation((0,.0135,0)),M_LED if (j*7+r_*3)%5>1 else M_BR,10)
for j,(m,t) in enumerate(((M_BB,'MODE'),(M_BW,'PAGE'),(M_BY,'ALS'),(M_BG,'LAUNCH'),(M_BR,'RESET'),(M_BW,'MAP'))): M=at(-.088+j*.0352,-.038); button(M,m,.0075); label(M,t,-.0155,.0048)
for x,t in((-.062,'DIFF'),(0,'BRAKE'),(.062,'BOOST')):
    M=at(x,-.082); n=48; b.rings([[M@V((r*(1+(.05 if k%2 else 0)*(1 if 0<i<3 else 0))*math.cos(k/n*2*math.pi),r*(1+(.05 if k%2 else 0)*(1 if 0<i<3 else 0))*math.sin(k/n*2*math.pi),h)) for k in range(n)] for i,(r,h) in enumerate(((.0135,0),(.0135,.0015),(.0125,.013),(.0115,.0145)))],M_ANR if t=='BRAKE' else M_ALUD); b.box(M@Matrix.Rotation(.6,4,'Z')@Matrix.Translation((0,.006,.0148)),(.0016,.009,.0012),M_BW,.0003,1); label(M,t,-.021,.005)
for sx in(-1,1):
    for sy in(-1,1): bolt(b,at(sx*.099,sy*.104).translation,nrm(M0),.0028,M_STEEL)
# rear console box on tunnel w/ intercom + fuse panel
b.box((1.18,0,.452),(.42,.17,.075),M_CARB,.010,3)
ic=(1.10,0,.505); b.box(ic,(.105,.125,.038),M_ALUD,.004,3); 
for y in(-.035,.035): M=Mf((1.085,y,.524),(0,1,0),(0,0,1)); b.lathe([(.011,0),(.0105,.011),(.009,.012)],M,M_PLA,24); b.box(M@Matrix.Translation((0,.005,.0125)),(.0014,.008,.001),M_BW,.0003,1)
b.text('INTERCOM',lambda x,y:V((1.13-y,x,.5243)),.011,M_BW)
for y in(-.045,-.015,.015,.045): b.cyl((1.152,y,.505),(1.166,y,.505),.007,M_STEEL,16)
for i in range(3):
    for j in range(4): b.box((1.24+i*.045,-.054+j*.036,.4925),(.030,.024,.010),(M_PLA,M_BR,M_BY,M_BB)[(i+j*2)%4],.0015)
b.done()

# ================================================================= LEVERS
b=B('Levers')
b.box((.775,-.045,.424),(.17,.12,.010),M_ALU,.002)
def boot(p,r,h): 
    pr=[(r,0)]+[(r*(1-.55*(k/12))+(.004 if k%2 else -.002),h*k/12) for k in range(1,13)]; b.lathe(pr,Matrix.Translation(p),M_RUB,28)
# shifter
sp=(.775,-.012,.428); boot(sp,.034,.06); pth=fillet([sp,(.782,-.02,.62),(.800,-.055,.745),(.812,-.062,.875)],.12,8); b.tube(pth,.0095,M_ALUD,18)
M=axis(pth[-1],(.05,0,1)); b.lathe([(.011,-.012),(.013,-.010),(.013,0),(.016,.006),(.0235,.020),(.0245,.034),(.021,.048),(.012,.056),(.004,.058)],M,M_BOL,32); b.lathe([(.0128,-.018),(.0142,-.016),(.0142,-.011),(.0128,-.009)],M,M_ANR,28)
b.box(axis((.79,-.03,.665),(.1,-.2,1)),(.028,.024,.05),M_ALUD,.004)                     # load cell
# handbrake
hp=(.775,-.088,.428); b.box((.745,-.088,.445),(.11,.034,.045),M_ALU,.004)
for s in(-1,1): b.plate(Mf((.0,-.088+s*.0125+.002,0),(1,0,0),(0,-1,0)),[(.745,.425),(.805,.425),(.800,.50),(.812,.60),(.796,.60),(.770,.50)],.004,M_ALUD,.0008,(.787,.47,.009))
b.tube([(.803,-.088,.58),(.815,-.098,.72)],.010,M_ALUD,18); M=axis((.8145,-.0975,.715),(.012,-.010,.14)); b.lathe([(.013,0),(.0175,.004)]+[(.0165+(.0014 if k%2 else 0),.010+k*.007) for k in range(14)]+[(.0185,.112),(.0165,.120),(.008,.123)],M,M_RUB,26)
b.cyl((.700,-.088,.462),(.60,-.088,.462),.012,M_ALUD); b.cyl((.79,-.088,.485),(.70,-.088,.462),.004,M_STEEL); b.cyl((.65,-.088,.472),(.65,-.088,.515),.013,M_BW,20); b.cyl((.65,-.088,.515),(.65,-.088,.525),.0145,M_PLA,20)
b.done()

# ================================================================= STEERING WHEEL
b=B('SteeringWheel'); WC=V((.835,-.36,.845)); WN=V((math.cos(math.radians(24)),0,math.sin(math.radians(24)))); W=Mf(WC,(0,1,0),WN)
rp=[]
for k in range(120):
    t=k/120*2*math.pi; x,y=.165*math.cos(t),.165*math.sin(t); fb=-.137
    if y<fb: y=fb+(y-fb)*.12
    rp.append(W@V((x,y,.012+0*x)))
# smooth the corners of the flat bottom
A=np.array([tuple(p) for p in rp]); 
for _ in range(6): A=(np.roll(A,1,0)+2*A+np.roll(A,-1,0))/4
prof=[(.0135*math.cos(t)*(1.0),.0158*math.sin(t)) for t in np.linspace(0,2*math.pi,18,endpoint=False)]; sc=[1+.10*math.exp(-((((k/120*360)-a+180)%360-180)/14)**2) if a is not None else 1 for k in range(120) for a in [min((38,142),key=lambda z:abs((k/120*360)-z))]]
b.sweep([V(p) for p in A],prof,M_BOL,up=WN,closed=True,scale=sc)
# baseball stitching on inner side + yellow centre mark
cen=np.array(tuple(W@V((0,0,.012))))
for k in range(0,120):
    p=A[k];q=A[(k+1)%120];inn=(cen-p);inn/=np.linalg.norm(inn);n_=np.array(tuple(WN)); r=.0142*sc[k]; 
    for sg in(-1,1): b.tube([V(p+inn*r*.93+n_*.0045*sg*0+n_*.004*sg),V((p+q)/2+inn*r*1.0)],.0006,M_RED,4)
mk_=[k for k in range(27,34)]; b.sweep([V(A[k]) for k in mk_],prof,M_BY,up=WN,scale=[1.035]*7)
# spokes: carbon/alu plate
def spoke(poly,m=M_CARB): b.plate(W@Matrix.Translation((0,0,.0)),poly,.006,m,.0012)
for s in(-1,1):
    q=[(s*.03,-.030),(s*.105,-.016),(s*.156,-.006),(s*.156,.030),(s*.105,.026),(s*.03,.030)]; spoke(q if s>0 else q[::-1])
spoke([(-.022,-.03),(-.030,-.137),(.030,-.137),(.022,-.03)][::1])
b.plate(W@Matrix.Translation((0,0,.006)),[(p.x,p.y) for p in fillet([V((x,y,0)) for x,y in((-.075,-.028),(-.045,-.055),(.045,-.055),(.075,-.028),(.075,.034),(.045,.050),(-.045,.050),(-.075,.034))],.012,5,True)],.012,M_CARB,.002)
def wb(x,y,m,r=.0075): button(W@Matrix.Translation((x,y,.018)),m,r)
for x,y,m in((-.055,.024,M_BR),(.055,.024,M_BG),(-.055,-.002,M_BY),(.055,-.002,M_BB),(-.055,-.027,M_BW),(.055,-.027,M_BR),(-.028,.034,M_BB),(.028,.034,M_BY)): wb(x,y,m)
for x in(-.024,.024):
    M=W@Matrix.Translation((x,-.036,.018)); b.lathe([(.010,0),(.010,.002),(.009,.011),(.008,.012)],M,M_ANO,20)
b.lathe([(.024,.018),(.024,.022),(.021,.024),(.012,.0245)],W,M_PLA,40); b.text('TX',lambda x,y:W@V((x,y,.0248)),.018,M_BW)
for a in range(6): t=a*math.pi/3; bolt(b,W@V((.105*math.cos(0)*(1 if a%2 else -1)+.0*t,(-.010,.006,.020)[a//2],.006)),WN,.0026,M_STEEL)
# paddle ring + column
for s in(-1,1): q=[(s*.045,-.012),(s*.115,-.020),(s*.140,.005),(s*.132,.050),(s*.105,.055),(s*.045,.030)]; b.plate(W@Matrix.Translation((0,0,-.022)),q if s>0 else q[::-1],.003,M_CARB,.0008)
b.lathe([(.030,0),(.034,-.004),(.034,-.018),(.026,-.022),(.026,-.040),(.036,-.043),(.036,-.050),(.022,-.054),(.020,-.24)],W,M_ALUD,36); b.lathe([(.0375,-.030),(.0385,-.028),(.0385,-.021),(.0375,-.019)],W,M_ANR,36)
cb=W@V((0,0,-.13)); b.box(Mf(cb,(0,1,0),WN),(.075,.065,.09),M_ALU,.006,3)
b.done()

# ================================================================= PEDALS / FOOTRESTS
b=B('Pedals')
PM=Mf((.485,0,.40),(0,1,0),(.95,0,.31))
for y,w,h in((-.255,.052,.13),(-.355,.074,.078),(-.462,.062,.078)):
    M=Mf((.505 if y!=-.255 else .52,y,.375),(0,1,0),(.95,0,.31)); hol=(0,0,.012)
    b.plate(M,[(p.x,p.y) for p in fillet([V((x*w/2,z*h/2,0)) for x,z in((-1,-1),(1,-1),(1,1),(-1,1))],.008,4,True)],.005,M_ALU,.001,hol)
    for gx in(-1,0,1):
        for gy in(-2,-1,1,2): b.lathe([(.0032,.004),(.0032,.0065),(.002,.007)],M@Matrix.Translation((gx*w*.33,gy*h*.19,0)),M_ALU,10)
    b.tube(fillet([(.495,y,.37),(.46,y,.42),(.445,y,.55)],.05,6),.008,M_ALUD,12)
b.box((.44,-.36,.56),(.05,.30,.05),M_ALU,.005,3)
for y in(-.40,-.31): b.cyl((.44,y,.56),(.378,y,.575),.016,M_ALUD)
def footplate(x,y0,y1,z0,dx,L):
    w=y1-y0; M=Mf((x,(y0+y1)/2,z0),(0,1,0),(L,0,dx)); b.plate(M,[(-w/2,0),(w/2,0),(w/2,.24),(-w/2,.24)],.004,M_ALU,.001)
    for k in range(6): b.box(M@Matrix.Translation((0,.03+k*.036,.005)),(w*.9,.008,.004),M_RUB,.001,1)
    for yy in(y0+.03,y1-.03): b.box((x-.055,yy,z0+.08),(.10,.006,.15),M_ALU,.001)
footplate(.60,-.60,-.515,.235,.12,.20); footplate(.60,.18,.54,.235,.12,.20)
b.box((.78,-.36,.2275),(.34,.42,.004),M_ALU,.0015)      # heel plate
for k in range(8): b.box((.64+k*.04,-.36,.2305),(.008,.38,.003),M_ALU,.001,1)
b.done()

# ================================================================= DOOR CARDS
b=B('DoorCards')
for s in(-1,1):
    def dy(x,z): return s*(.752-.012*math.exp(-((z-.60)/.12)**4)*math.exp(-((x-1.0)/.42)**6))
    xs=np.linspace(.47,1.47,41);zs=np.linspace(.265,.925,34); b.grid([[V((x,dy(x,z),z)) for z in zs] for x in xs],M_CARB,.003)
    ed=[(.47,.265),(1.47,.265),(1.47,.925),(.47,.925)]; b.tube([V((x,s*.7505,z)) for x,z in [(p.x,p.y) for p in fillet([V((*e,0)) for e in ed],.02,4,True)]],.004,M_RUB,8,closed=True)
    for x in(.50,.80,1.12,1.44):
        for z in(.285,.905): bolt(b,(x,s*.7475,z),(0,-s,0),.004)
    # red pull strap (fabric loop), latch cable handle
    b.sweep(spline([(1.18,s*.748,.862),(1.20,s*.738,.862),(1.27,s*.722,.852),(1.34,s*.738,.862),(1.36,s*.748,.862)],24),rib(.024,.003),M_RED,up=(0,-s,0)); 
    for x in(1.183,1.357): b.box((x,s*.7445,.862),(.022,.006,.034),M_ALUD,.0015); bolt(b,(x,s*.7415,.862),(0,-s,0),.0035)
    b.box((.62,s*.742,.862),(.10,.012,.045),M_ALUD,.003); b.tube(spline([(.66,s*.733,.862),(.62,s*.722,.862),(.585,s*.733,.862)],10),.005,M_ANR,10)
    # pocket
    pk=[[V((x,s*(.744-.034*math.sin(math.pi*min(1,max(0,(x-.84)/.36)))**.35*k),z)) for z,k in((.40,.02),(.405,.8),(.45,1),(.60,1))] for x in np.linspace(.84,1.20,25)]
    if s<0: b.grid(pk,M_CARBM,.0025)
b.done()
b=B('PaceNotes')
s=1; x0,z0=1.0,.86; M=Mf((x0,.716,.835),(-1,0,0),(0,-1,.25))
b.box(M@Matrix.Translation((0,0,-.006)),(.20,.215,.004),M_CARB,.001); b.box(M@Matrix.Translation((0,-.004,.004)),(.150,.200,.012),M_BW,.001); b.quad(M@Matrix.Translation((0,-.004,.0104)),.148,.198,M_NT)
for k in range(14): c=M@V((-.065+k*.01,.098,.006)); b.tube([M@V((-.065+k*.01,.098+.008*math.cos(t),.004+.009*math.sin(t))) for t in np.linspace(0,2*math.pi,12,endpoint=False)],.0007,M_STEEL,5,closed=True)
b.sweep([M@V((x,-.055,.0125)) for x in(-.10,0,.10)],rib(.018,.002),M_BLK,up=M.to_3x3()@V((0,0,1)))
b.box((x0,.735,.80),(.05,.02,.10),M_ALUD,.003); b.tube([M@V((.088,.07-.013*k,.004)) for k in range(2)]+[M@V((.088,-.06,.004))],.0038,M_BY,8)
# gooseneck map light
g=spline([(.52,.645,.925),(.55,.62,1.00),(.61,.58,1.055),(.68,.55,1.045)],40); b.tube(g,.0045,M_PLA,10,scale=[1+.13*(k%2) for k in range(41)]); b.cyl(g[-1],g[-1]+V((.03,-.013,-.018)),.010,M_ALUD,20,.002,.014)
b.done()

# ================================================================= WINDOW NETS
b=B('WindowNet')
for s in(-1,1):
    yo=lambda z:s*(sideY(z)-.020 if z>1 else .680+(1-z)*.0)
    x0,x1=1.06,1.435; zt,zb=1.262,.965; hs=np.linspace(zb,zt,6); pt=lambda x,z,k=0:V((x,yo(z)-s*(k+.004*math.sin((x-x0)/(x1-x0)*math.pi)),z))
    X0=lambda z:x0+(z-zb)*.12
    nrmY=V((0,-s,-.40)).normalized()
    b.tube([pt(X0(zt)-.02,zt+.006),pt(x1+.03,zt+.006)],.006,M_STEEL,12)
    for z in hs[:-1]: b.sweep([pt(x,z) for x in np.linspace(X0(z),x1,12)],rib(.019,.002),M_BLK,up=nrmY)
    for f in np.linspace(0,1,7): b.sweep([pt(X0(z)+(x1-X0(z))*f,z,.0028) for z in np.linspace(zb,zt+.01,8)],rib(.019,.002),M_BLK,up=nrmY)
    b.box(pt(x1+.012,zb+.02),(.03,.012,.024),M_BR,.002)
b.done()

# ================================================================= CABIN GEAR
b=B('FireExtinguisher')
def bottle(c,L,r,m,ax=(0,1,0)):
    M=axis(V(c)-V(ax)*L/2,ax); b.lathe([(r*.55,0),(r*.86,.006),(r,r*.45),(r,L-r*.7),(r*.92,L-r*.42),(r*.62,L-r*.12),(r*.36,L),(r*.34,L+.02)],M,m,48); b.lathe([(r*.42,L+.015),(r*.42,L+.045),(r*.3,L+.05)],M,M_ALU,24)
    for h in(L*.24,L*.70): b.lathe([(r+.0005,h-.012),(r+.0025,h-.011),(r+.0025,h+.011),(r+.0005,h+.012)],M,M_STEEL,48,False); b.box(M@Matrix.Translation((0,0,h))@Matrix.Translation((0,0,0)),(r*1.2,r*1.2,.02),M_ALUD,.002); 
    return M
c=(1.735,.33,.315); bottle(c,.36,.072,M_EXT)
for y in(.24,.42): b.box((1.735,y,.236),(.15,.022,.022),M_ALUD,.002)
b.text('FIRE SYSTEM',lambda x,y:V((1.735+.0726*math.sin(-y/.0726+.6),.33+x,.315+.0726*math.cos(-y/.0726+.6))),.026,M_BW)
b.tube(spline([(1.735,.555,.315),(1.75,.60,.32),(1.77,.61,.27),(1.80,.52,.245),(1.98,.40,.242),(2.10,.38,.25)],40),.004,M_ALU,8)
c=(1.735,-.40,.295); bottle(c,.27,.052,M_EXT); 
for y in(-.46,-.35): b.box((1.735,y,.235),(.11,.02,.02),M_ALUD,.002)
b.done()
b=B('Electronics')
def ecu(c,sz,m=M_ALUD,nc=3,lab=None):
    b.box(c,sz,m,.004,3); x,y,z=c
    for k in range(int(sz[1]/.016)-1): b.box((x-.0,y-sz[1]/2+.016*(k+1),z+sz[2]/2+.002),(sz[0]*.82,.004,.006),m,.001,1)
    for k in range(nc): yy=y+(k-(nc-1)/2)*.04; p=V((x+sz[0]/2,yy,z)); b.cyl(p,p+V((.022,0,0)),.013,M_ALUD if k%2 else M_ANO,20,.002); b.tube(spline([p+V((.02,0,0)),p+V((.055,0,-.003)),p+V((.09,(.02-yy)*.25,-.035)),(x+sz[0]/2+.16,y*.6+k*.012,.243)],16),.0065,M_BLK,10)
ecu((1.76,0,.462),(.13,.17,.055),M_ALUD,3); ecu((1.95,-.45,.262),(.13,.20,.05),M_ANO,2); ecu((1.93,.20-.0,.258),(.10,.13,.045),M_ALUD,2)
for sx in(-1,1):
    for sy in(-1,1): bolt(b,(1.76+sx*.055,sy*.078,.4897),(0,0,1),.003,M_STEEL)
b.done()

# ================================================================= CABLES
b=B('Cables')
def bundle(pts,n,r,mats,R=None,step=80,ties=0):
    p=spline(pts,step); R=R or r*1.3
    for k in range(n):
        o=[];a0=k/n*2*math.pi
        for i,q in enumerate(p):
            t=(p[min(i+1,step)]-p[max(i-1,0)]).normalized();u=V((0,0,1)) if abs(t.z)<.8 else V((1,0,0));u=(u-t*u.dot(t)).normalized();w=t.cross(u);a=a0+i*.05; o.append(q+u*math.cos(a)*R+w*math.sin(a)*R)
        b.tube(o,r,mats[k%len(mats)],7)
    for j in range(ties):
        i=int((j+.5)/ties*step); d=(p[i+1]-p[i]).normalized(); b.tube([p[i]-d*.0022,p[i]+d*.0022],R+r+.0012,M_PLA,14)
bundle([(.66,.09,.42),(.70,.125,.36),(.90,.128,.345),(1.30,.128,.345),(1.70,.128,.345),(1.80,.08,.432),(1.72,.03,.44)],5,.0032,[M_BLK,M_BLK,M_BR,M_BLK,M_BY],.006,120,9)
bundle([(.40,.60,.80),(.55,.55,.70),(.60,.40,.62),(.63,.12,.62),(.64,.09,.60)],4,.003,[M_BLK,M_BLK,M_ORG],.005,60,4)
bundle([(1.527,.68,.30),(1.529,.68,.60),(1.529,.68,.86),(1.527,.655,1.02),(1.527,.588,1.20),(1.52,.53,1.292)],3,.003,[M_BLK,M_BLK,M_BR],.004,60,8)
bundle([(2.10,-.05,.245),(2.02,-.09,.25),(1.98,-.18,.25),(1.98,-.30,.25)],3,.004,[M_BLK],.005,30,2)
b.tube(spline([(.60,-.055,.45),(.62,-.13,.34),(.9,-.128,.35),(1.6,-.128,.35),(2.15,-.128,.35)],60),.005,M_STEEL,10); b.tube(spline([(.60,-.045,.45),(.62,-.14,.325),(.9,-.134,.325),(1.6,-.134,.325),(2.15,-.134,.325)],60),.004,M_ANR,10)
# coiled intercom leads hanging from the cage behind the seats
for s in(-1,1):
    pts=[]; ax=spline([(1.166,.015*s,.505),(1.23,.06*s,.545),(1.42,.075*s,.56),(1.475,.10*s,.70),(1.47,.12*s,.87)],150)
    for i,q in enumerate(ax):
        for h in range(4): a=(i*4+h)*.42; f=min(1,i/25,(150-i)/25); pts.append(q+V((math.cos(a)*.009*f*.5,math.sin(a)*.009*f,math.cos(a)*.009*f)))
    b.tube(pts[:600],.0019,M_PLA,5)
b.done(80)
# onboard camera on roof bar
b=B('OnboardCam')
b.box((1.50,.0,1.290),(.034,.03,.05),M_ALUD,.003); b.tube([(1.50,-.014,1.334),(1.50,.014,1.334)],RM+.004,M_ALUD,24); b.box((1.485,0,1.250),(.045,.062,.042),M_PLA,.005,3); b.lathe([(.015,0),(.016,.002),(.016,.008),(.013,.009),(.011,.004)],Mf((1.4625,.012,1.252),(0,1,0),(-1,0,0)),M_PLA,28); b.lathe([(.011,.003),(.006,.005),(.002,.0055)],Mf((1.4625,.012,1.252),(0,1,0),(-1,0,0)),M_LENS,24)
b.done()

# ================================================================= SPARE WHEEL
b=B('SpareWheel'); SW=Matrix.Translation((2.565,0,.432))
wd=.205; ro=.322; rb=.205
tp=[(rb,.012),(rb+.012,.004),(rb+.045,.0),(rb+.085,.006),(ro-.016,.022),(ro-.004,.036),(ro,.06),(ro,wd-.06),(ro-.004,wd-.036),(ro-.016,wd-.022),(rb+.085,wd-.006),(rb+.045,wd),(rb+.012,wd-.004),(rb,wd-.012),(rb-.004,wd-.03),(rb-.004,.03)]
tp=[(p.x,p.y) for p in fillet([V((r,h,0)) for r,h in tp],.008,3,True)]
b.rings([[SW@V((r*math.cos(t),r*math.sin(t),h)) for t in np.linspace(0,2*math.pi,96,endpoint=False)] for r,h in tp],M_TYRE,closed=True)
for k in range(44):
    a=k/44*2*math.pi
    for j,(h,ln,sk) in enumerate(((.036,.042,.25),(.082,.036,-.3),(.123,.036,.3),(.169,.042,-.25))):
        M=SW@Matrix.Rotation(a+(j%2)*.07,4,'Z')@Matrix.Translation((ro+.0015,0,h))@Matrix.Rotation(sk,4,'X'); b.box(M,(.013,.034,ln),M_TYRE,.0018,1)
b.text('GRAVELWERK',lambda x,y:SW@(Matrix.Rotation(-x/.262,4,'Z')@V((0,.262+y,wd-.0005+.002-(.0015 if abs(y)>.01 else 0)))),.034,M_BY)
b.text('GRAVELWERK',lambda x,y:SW@(Matrix.Rotation(math.pi-x/.262,4,'Z')@V((0,.262+y,wd+.0015))),.034,M_BY)
rp=[(.199,.02),(.204,.016),(.206,.024),(.196,.035),(.188,.05),(.186,.15),(.198,.172),(.207,.186),(.206,.194),(.200,.196),(.193,.186),(.183,.172),(.178,.150),(.178,.05),(.188,.03)]
b.rings([[SW@V((r*math.cos(t),r*math.sin(t),h)) for t in np.linspace(0,2*math.pi,96,endpoint=False)] for r,h in rp],M_RIM,closed=True)
for k in range(10):
    R3=SW@Matrix.Rotation(k*math.pi/5,4,'Z'); prof=lambda w,t:[(-w,-t),(-w*.75,t),(w*.75,t),(w,-t)]
    b.sweep([R3@V((r,0,h)) for r,h in((.050,.150),(.085,.158),(.130,.160),(.165,.164),(.186,.170))],[(p.x,p.y) for p in fillet([V((*q,0)) for q in prof(.017,.010)],.004,3,True)],M_RIM,up=(0,0,1),scale=[1.0,.86,.84,.95,1.15])
b.lathe([(.066,.13),(.068,.166),(.062,.172),(.036,.172),(.034,.166),(.034,.14)],SW,M_RIM,48)
for k in range(5): a=k*2*math.pi/5+.3; M=SW@Matrix.Translation((.050*math.cos(a),.050*math.sin(a),.172)); b.lathe([(.0095,-.004),(.0095,.0004),(.006,.0006)],M,M_RUB,16)
# strap: over the tyre
for a in(.55,-.55,):
    R3=Matrix.Rotation(a,3,'Z'); path=[V((-.345,0,-.008)),V((-.343,0,.10)),V((-.338,0,.178)),V((-.300,0,.214)),V((-.21,0,.2125)),V((0,0,.2105+(.003 if a>0 else 0))),V((.21,0,.2125)),V((.300,0,.214)),V((.338,0,.178)),V((.343,0,.10)),V((.345,0,-.008))]
    pp=[SW.translation+R3@p for p in fillet(path,.02,4)]; ups=[]
    for i,p in enumerate(pp): q=R3.inverted()@(p-SW.translation); ups.append(R3@V((q.x*.9 if abs(q.x)>.32 else 0,0,1 if q.z>.19 else 0.02)))
    b.sweep(pp,rib(.045),M_BR if False else M_ORG if False else M_RED,up=ups)
    for s in(-1,1): b.box(Mf(SW.translation+R3@V((s*.352,0,-.008)),R3@V((0,1,0)),(0,0,1)),(.06,.03,.006),M_STEEL,.0015)
M=Mf(SW.translation+Matrix.Rotation(.55,3,'Z')@V((.16,0,.224)),Matrix.Rotation(.55,3,'Z')@V((1,0,0)),(0,0,1)); b.box(M,(.075,.056,.018),M_STEEL,.003); b.box(M@Matrix.Translation((.02,0,.013)),(.08,.040,.008),M_PLA,.003)
b.done()
# jack + wheel brace beside the wheel, on front boot bulkhead
b=B('Tools')
b.cyl((2.215,-.46,.462),(2.215,.0,.462),.026,M_ALU,28); b.cyl((2.215,.0,.462),(2.215,.10,.462),.015,M_STEEL,20); b.cyl((2.215,.10,.462),(2.215,.115,.462),.034,M_ALUD,24)
b.cyl((2.215,.18,.446),(2.215,.52,.446),.010,M_ANO,16); b.cyl((2.215,.18,.446),(2.215,.13,.446),.019,M_STEEL,6,.002)
for y in(-.36,-.12,.40): b.box((2.215,y,.452),(.07,.02,.064) if y<.3 else (.05,.02,.04),M_PLA,.004)
b.done()

# ================================================================= CHECKS + SAVE
def total(): return sum(len(o.data.polygons) for o in COL.objects)
def check():
    for o in COL.objects:
        v=np.empty(len(o.data.vertices)*3); o.data.vertices.foreach_get('co',v); v=v.reshape(-1,3)+np.array(o.location); x,y,z=v.T; y=abs(y); r={}
        ws=np.where(x<1.02,.98+(x-.27)*.5067,9)-z; r['wind']=ws[x<1.02].min() if (x<1.02).any() else 1
        k=z>1; r['side']=(sideY(z[k])-y[k]).min() if k.any() else 1; r['low']=(.76-y[z<=1]).min() if (z<=1).any() else 1
        k=x>=1.02; r['roof']=(roofZ(x[k])-z[k]).min() if k.any() else 1; k=(x>2.6); r['tail']=((1.30-(x[k]-2.65)*.8485)-z[k]).min() if k.any() else 1
        bad={a:round(float(c),4) for a,c in r.items() if c<0}
        print('%-28s %7d'%(o.name,len(o.data.polygons)),bad)
    print('TOTAL',total())
if __name__=='__main__':
    check(); bpy.ops.wm.save_as_mainfile(filepath=HERE+'interior.blend',compress=True)
