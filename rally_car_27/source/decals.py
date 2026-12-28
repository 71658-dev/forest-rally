YEL=paint('BODY_VINYL_YELLOW',(.85,.55,.02),.4);FNT={w:bpy.data.fonts.load(f'/tmp/w/fonts/saira{w}.ttf') for w in(700,900)}
def textmesh(txt,w=900,shear=0.,sp=1.):
    cu=bpy.data.curves.new('t','FONT');cu.body=txt;cu.font=FNT[w];cu.align_x='LEFT';cu.shear=shear;cu.space_character=sp;cu.resolution_u=6;o=bpy.data.objects.new('t',cu);S.collection.objects.link(o)
    bpy.context.view_layer.update();me=bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()));bpy.data.objects.remove(o);bpy.data.curves.remove(cu);return me
def drape(name,me,fmap,mat,off=.0006,seg=.014):
    """fmap: (u,v)->(P, ax, sgn, far) ; me already in metres in uv"""
    bm=bmesh.new();bm.from_mesh(me);bmesh.ops.triangulate(bm,faces=bm.faces)
    for _ in range(7):
        e=[x for x in bm.edges if x.calc_length()>seg]
        if not e: break
        bmesh.ops.subdivide_edges(bm,edges=e,cuts=1);bmesh.ops.triangulate(bm,faces=[f for f in bm.faces if len(f.verts)>3])
    bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-5)
    uv=np.array([v.co[:] for v in bm.verts])
    P,ax,sgn,far=fmap(uv[:,0],uv[:,1]);P=solve(P,ax,sgn,far);n=grad(P);n/=np.linalg.norm(n,axis=1)[:,None];P=P+n*off
    f=np.array([[v.index for v in q.verts] for q in bm.faces]);bm.free()
    fn=np.cross(P[f[:,1]]-P[f[:,0]],P[f[:,2]]-P[f[:,0]]);fl=(fn*n[f[:,0]]).sum(1)<0;f[fl]=f[fl][:,::-1]
    return obj('Decal_'+name,P,f,mat,nrm=n,mirror=False)
def fit(me,cx,cy,h,wmax=None,rot=0.):
    a=np.array([v.co[:2] for v in me.vertices]);lo,hi=a.min(0),a.max(0);k=h/(hi[1]-lo[1]);
    kx=k if wmax is None else min(k,wmax/(hi[0]-lo[0]))
    for v in me.vertices:
        x,y=(v.co.x-(lo[0]+hi[0])/2)*kx,(v.co.y-(lo[1]+hi[1])/2)*k;v.co=(cx+x*math.cos(rot)-y*math.sin(rot),cy+x*math.sin(rot)+y*math.cos(rot),0)
    return me
def rrect(cx,cy,w,h,r=.012):
    p=[]
    for (sx,sy,a0) in((1,1,0),(-1,1,90),(-1,-1,180),(1,-1,270)):
        for k in range(7): a=math.radians(a0+15*k);p.append((cx+sx*(w/2-r)+r*math.cos(a),cy+sy*(h/2-r)+r*math.sin(a),0))
    me=bpy.data.meshes.new('r');me.from_pydata(p,[],[tuple(range(len(p)))]);return me
z0=lambda u:np.zeros_like(u)
def SIDE(s,ref):      # u measured from ref X in reading direction
    return lambda u,v:(np.stack([ref+u*(1 if s<0 else -1),z0(u),v],1),1,s,1.05)
FRONT=lambda u,v:(np.stack([z0(u),-u,v],1),0,-1,.95)
REAR=lambda u,v:(np.stack([z0(u),u,v],1),0,1,3.4)
HOODM=lambda u,v:(np.stack([v,-u,z0(u)],1),2,1,1.5)
ROOFM=lambda u,v:(np.stack([-v,u,z0(u)],1),2,1,1.5)
def T_(name,txt,m,cx,cy,h,mat,w=900,wmax=None,rot=0.,off=.0009,shear=0.,sp=1.): return drape(name,fit(textmesh(txt,w,shear,sp),cx,cy,h,wmax,rot),m,mat,off)
def R_(name,m,cx,cy,w,h,mat,r=.012,off=.0005): return drape(name,rrect(cx,cy,w,h,r),m,mat,off)
for s,t in((-1,'L'),(1,'R')):
    # door competition plate
    M=SIDE(s,.835);k=1 if s<0 else -1
    R_('DoorPlate_'+t,M,0,.742,.60,.205,BLK,.01);R_('DoorPlateLine_'+t,M,0,.668,.575,.004,WHITE,.0015,.0009)
    R_('DoorNoBox_'+t,M,.215,.762,.145,.150,YEL,.006,.0009);T_('DoorNo_'+t,'27',M,.215,.762,.115,BLK,off=.0013)
    T_('DoorRally_'+t,'NOODLE RALLY',M,-.075,.785,.052,WHITE,wmax=.38);T_('DoorSub_'+t,'FOREST STAGE CUP',M,-.075,.722,.026,ORG,700,wmax=.38);T_('DoorSub2_'+t,'NOODLE RACING  -  GRAVEL SERIES',M,0,.652,.012,WHITE,700)
    M=SIDE(s,1.36);T_('Terravox_'+t,'TERRAVOX',M,.02,.705,.062,NAVY,wmax=.36,shear=.2)
    M=SIDE(s,1.78);T_('WinNo_'+t,'27',M,0,1.150,.150,C.mat('BODY_VINYL_NEON',(1.,.22,.01),.45),off=.0012)
    M=SIDE(s,1.30);T_('Driver_'+t,'K. SORANO' if s<0 else 'M. TAVIK',M,0,1.045,.034,WHITE,off=.0012)
    M=SIDE(s,3.02);R_('RPatch_'+t,M,0,.44,.15,.046,YEL,.004);T_('RPatchT_'+t,'GRAVELWERK',M,0,.44,.022,BLK,off=.0011,wmax=.13)
    M=SIDE(s,2.90);T_('RearFl_'+t,'KUMOLITE',M,.17,.70,.040,WHITE,shear=.2,wmax=.21)
    M=SIDE(s,.345);T_('FenderNR_'+t,'NR',M,0,.80,.040,WHITE,shear=.25)
    M=SIDE(s,-.50);R_('FPatch_'+t,M,0,.375,.13,.040,YEL,.004);T_('FPatchT_'+t,'GRAVELWERK',M,0,.375,.019,BLK,off=.0011,wmax=.115)
T_('Hood','TERRAVOX',HOODM,0,-.30,.082,NAVY,wmax=.50,shear=.15);T_('Hood2','KUMOLITE',HOODM,0,-.05,.040,ORG,shear=.15)
T_('SunStrip','KUMOLITE',FRONT,0,1.312,.050,WHITE,off=.001,shear=.15);T_('Nose','NOODLE RACING',FRONT,0,.631,.017,WHITE,700)
R_('RoofPlate',ROOFM,0,-1.79,.44,.20,WHITE,.012);R_('RoofBar',ROOFM,-.165,-1.79,.09,.185,BLK,.006,.0009);T_('RoofNo','27',ROOFM,.045,-1.79,.150,BLK,off=.0009);T_('RoofBarT','NR',ROOFM,-.165,-1.79,.045,WHITE,off=.0013)
T_('Tail','TERRAVOX',REAR,0,.748,.046,NAVY,shear=.15);T_('Tail2','NOODLE RACING',REAR,0,.694,.016,NAVY,700);T_('RearNo','27',REAR,.36,1.16,.085,bpy.data.materials['BODY_VINYL_NEON'],off=.0012)
