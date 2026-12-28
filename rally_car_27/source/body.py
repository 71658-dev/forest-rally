import sys;sys.path.insert(0,'/tmp/w')
import numpy as np,time
import field as Fd
from field import F,grad,project,sdpoly,sstep,hood,screen_x,roof,gplan
H=float(sys.argv[1]) if len(sys.argv)>1 and sys.argv[1][0]=='.' else .010
GAP=.0032;NOLIV=False
c_=lambda p:(p[:,0],np.abs(p[:,1]),p[:,2])
def uni(*a): return np.minimum.reduce(a)
def inter(*a): return np.maximum.reduce(a)
# ---------- regions
DLO=[(.60,.972),(1.0,.984),(1.6,.996),(2.2,1.006),(2.5,1.020),(2.74,1.075),(2.70,1.115),(2.52,1.215),(2.34,1.262),(2.05,1.290),(1.6,1.308),(1.3,1.300),(1.15,1.278),(.95,1.185),(.75,1.065)]
def dlo(p,o=0.): x,y,z=c_(p);return inter(sdpoly(x,z,DLO,.02)-o,.45-y)
def pane(poly,r=.025):
    def s(p): x,y,z=c_(p);return inter(sdpoly(x,z,poly,r),.45-y)
    return s
P1=pane([(.80,1.012),(1.0,1.006),(1.555,1.016),(1.535,1.286),(1.31,1.279),(1.17,1.258),(.98,1.180),(.80,1.075)])
P0=pane([(.655,.998),(.765,1.008),(.765,1.048)],.008)
P2=pane([(1.685,1.020),(2.20,1.028),(2.235,1.045),(2.235,1.235),(2.05,1.266),(1.655,1.284)])
def gsideT(p):
    x,y,z=c_(p);t=z-.97
    side=(y-(gplan(x)-.36*t-.25*t*np.abs(t)))*.93;top=z-(roof(x)-.17*y*y-.25*np.clip(y-.40,0,1)**2);return x,y,z,side,top
def wscreen(p,m=0.):
    x,y,z,side,top=gsideT(p);bot=(screen_x(y,z)-x)
    return inter(side+.040+m,top+.030+m,(1.012+.012*y*y-z)+m,x-1.35,(x-screen_x(y,z))*.5-.075)
def rscreen(p,m=0.):
    x,y,z,side,top=gsideT(p);return inter(side+.075+m,top+.045+m,1.085-z+m,2.45-x)
def door(p):
    x,y,z=c_(p);D=[(.475,.1),(.475,.955),(.66,1.0),(2.37,1.035),(2.41,.985),(2.40,.93),(2.24,.835),(2.10,.70),(1.985,.52),(1.95,.1)]
    return inter(uni(sdpoly(x,z,D,.015),dlo(p)-.020),.5-y)
def dsplit(p): x,y,z=c_(p);return x-(1.60-.05*sstep(1.0,1.3,z))
def hood_r(p):
    x,y,z=c_(p);H_=[(-.665,-.8),(-.665,.44),(-.60,.515),(-.35,.60),(0,.665),(.36,.715),(.60,.74),(.60,-.8)]
    cow=x-(.262+.42*y*y-.050);return inter(sdpoly(x,y,H_,.02),cow,.60-z,x-.5)
def cowl(p):
    x,y,z=c_(p);cow=x-(.262+.42*y*y-.050);return inter(-cow,y-.700,wscreen_bot(p),x-.60,.94-z)
def wscreen_bot(p): x,y,z=c_(p);return (z-(1.012+.012*y*y))
def headl(p):
    x,y,z=c_(p);P=[(.445,.612),(.475,.585),(.66,.560),(.755,.600),(.835,.700),(.86,.785),(.80,.782),(.70,.735),(.58,.672)]
    return inter(sdpoly(y,z,P,.012),x+.1)
def gframe(p): x,y,z=c_(p);return inter(sdpoly(y,z,Fd.GF,.03)-.013,x+.5)
GI=[(-.285,.590),(.285,.590),(.345,.545),(.435,.425),(.435,.352),(-.435,.352),(-.435,.425),(-.345,.545)]
def gopen(p): x,y,z=c_(p);return inter(sdpoly(y,z,GI,.02),x+.5)
def fog(p): x,y,z=c_(p);return inter(np.hypot(y-.635,z-.44)-.056,x+.4)
VA=[(-.50,.425),(-.14,.350),(-.16,.455),(-.48,.505)];VB=[(-.06,.455),(.175,.480),(.13,.625),(-.07,.560)]
def vent(p): x,y,z=c_(p);return inter(uni(sdpoly(x,y,VA,.015),sdpoly(x,y,VB,.015)),x-.4,.7-z)
def nose(p): x,y,z=c_(p);return inter(sdpoly(x,y,[(-.775,-.105),(-.775,.105),(-.715,.12),(-.715,-.12)],.018),x+.4,.67-z)
def arch(p):
    x,y,z=c_(p);a=np.hypot(x-.02,z-.33)-.405;a=uni(a,inter(np.abs(x-.02)-.405,z-.33))
    b=np.hypot(x-2.58,z-.33)-.395;b=uni(b,inter(np.abs(x-2.58)-.395,z-.33));return inter(uni(a,b),.5-y)
def lamp(p):
    x,y,z=c_(p);P=[(.335,.932),(.345,.905),(.50,.872),(.60,.822),(.95,.822),(.95,.960),(.62,.955)]
    return inter(sdpoly(y,z,P,.012),2.735+1.4*np.abs(z-.90)-x)
def lbar(p): x,y,z=c_(p);return inter(np.abs(z-.919)-.012,y-.32,2.8-x)
def tgate(p):
    x,y,z=c_(p);P=[(-.44,.625),(.44,.625),(.53,.70),(.575,.80),(.62,1.0),(.60,1.09),(.60,1.6),(-.6,1.6),(-.6,1.09),(-.62,1.0),(-.575,.80),(-.53,.70)]
    return inter(sdpoly(y,z,P,.03),2.72-x)
def rvent(p): x,y,z=c_(p);return inter(sdpoly(y,z,[(.36,.455),(.66,.455),(.64,.53),(.38,.53)],.015),3.0-x)
def diffo(p): x,y,z=c_(p);return inter(sdpoly(y,z,[(-.56,.1),(-.56,.36),(-.50,.415),(.50,.415),(.56,.36),(.56,.1)],.01),3.0-x)
def sun(p): x,y,z,side,top=gsideT(p);return inter(wscreen(p,.028),1.270-.035*y*y*4-z)
def scoop(p): x,y,z=c_(p);return inter(sdpoly(x,z,[(1.80,.545),(2.015,.555),(2.005,.655)],.012),.5-y)
def fvent(p):   # rear-facing outlet of front fender
    x,y,z=c_(p);return inter(.4435-x,x-.452,.872-y,.36-z,z-.80)
def bseam(p): # front bumper seam: headlight to arch
    x,y,z=c_(p);return x+.315
def bump(p): x,y,z=c_(p);return inter(bseam(p),z-.80,.5-y)
def rbump(p): x,y,z=c_(p);return inter(z-(.605+.08*sstep(3.1,2.85,x)),2.9-x)
def rooftrim(p):
    x,y,z=c_(p);return x-2.60
# ---------- livery (two zones)
def top_zone(p):
    x,y,z=c_(p);yl=np.where(x<.45,np.interp(x,[-.9,-.665,-.60,-.35,0,.45],[.40,.44,.515,.60,.665,.73]),.535)
    return inter(yl-y,-np.minimum(1,1.))if False else yl-y   # >0 inside top
S_NAVY=[[(1.10,.50),(1.50,.60),(1.90,.725),(2.30,.845),(2.65,.955),(2.95,1.02),(3.5,1.05),(3.5,0),(1.0,0)],
 [(1.84,.71),(2.04,.990),(2.16,.990),(1.98,.71)],[(.40,0),(.40,.40),(.78,.585),(1.12,.50),(1.35,0)],[(.17,.05),(.17,.93),(.452,.96),(.452,.05)],
 [(-.86,.20),(-.86,.585),(-.70,.56),(-.52,.47),(-.45,.20)]]
S_WHITE=[[(2.30,.90),(2.62,.985),(3.2,1.06),(3.3,1.02),(2.66,.94),(2.36,.875)],[(1.30,.43),(1.72,.56),(1.70,.60),(1.22,.455)]]
S_ORG=[[(1.74,.50),(2.13,.835),(2.31,.775),(2.24,.62),(2.17,.42),(2.10,.35),(1.95,.42)],
 [(.455,.99),(.60,.99),(1.30,.955),(1.02,.875),(.66,.82),(.455,.815)],
 [(.50,.47),(.80,.66),(.62,.36)],[(2.97,.05),(3.08,.60),(3.5,.70),(3.5,.05)],
 [(-.62,.20),(-.44,.52),(-.30,.62),(-.24,.72),(-.40,.70),(-.62,.60),(-.74,.44),(-.70,.44),(-.55,.55),(-.50,.50),(-.68,.20)]]
def side_l(p,polys): x,y,z=c_(p);return uni(*[sdpoly(x,z,q) for q in polys])
def cant(p):  # cantrail / A pillar bands, z>.96
    x,y,z=c_(p);return inter(uni(x-1.72+.5*(z-1.33),2.38+.6*(z-1.3)-x),.985-z)
def hatch(p):
    x,y,z=c_(p);u=(x-.55*(z-.6));return inter(np.abs(((u+5)%.034)-.017)-.0075,-.20-u,u-.10,.40-z,.80-y)
T_NAVY=[[(-.90,.20),(-.90,.60),(-.52,.57),(-.12,.485),(.02,.40),(.04,.335),(-.10,.325),(-.50,.40)],
 [(1.72,.46),(1.92,.60),(2.36,.60),(2.62,.36),(2.0,.345)]]
T_ORG=[[(-.70,.62),(-.50,.545),(-.12,.485),(.05,.60),(.30,.68),(.30,.80),(-.70,.80)],[(1.0,.27),(1.0,.62),(1.62,.62),(1.80,.40),(1.45,.30)],[(2.40,.62),(2.60,.36),(2.90,.33),(2.90,.70)],
 [(-.35,.24),(-.06,.18),(-.22,.27)]]
def top_l(p,polys): x,y,z=c_(p);return uni(*[sdpoly(x,y,q) for q in polys])
def f_navy(p): x,y,z=c_(p);return inter(sdpoly(y,z,[(.34,.66),(.60,.55),(.78,.50),(.74,.30),(.30,.2)]),x+.45)
def f_org(p): x,y,z=c_(p);return inter(uni(sdpoly(y,z,[(.76,.62),(.84,.60),(.80,.42),(.70,.2),(.62,.2),(.74,.44)]),sdpoly(y,z,[(.30,.655),(.44,.655),(.62,.735),(.86,.83),(.86,.80),(.62,.69),(.46,.625)])),x+.30)
def r_white(p): x,y,z=c_(p);return inter(sdpoly(y,z,[(-.3,.40),(.12,.60),(.45,.90),(-.45,.90),(-.12,.60),(-.2,.4)]),2.95-x)
def r_org(p): x,y,z=c_(p);return inter(uni(sdpoly(y,z,[(.12,.60),(.45,.90),(.62,.90),(.56,.70),(.66,.60),(.52,.46),(.40,.56)])),3.0-x)
# ---------- mesh cutting
LOCK=np.zeros(0,bool)
def cut(V,T,s,snap=.28,h=H,only=None):
    global LOCK
    if len(LOCK)!=len(V): LOCK=np.zeros(len(V),bool)
    d=s(V);d[np.abs(d)<1e-5]=0
    near=np.where((np.abs(d)<snap*h)&~LOCK&(d!=0))[0]
    if len(near):
        p=V[near];e=.0008;g=np.zeros_like(p)
        for i in range(3):
            q=np.zeros(3);q[i]=e;g[:,i]=(s(p+q)-s(p-q))/(2*e)
        n=grad(p);n/=np.linalg.norm(n,axis=1)[:,None]+1e-9
        g-=(g*n).sum(1)[:,None]*n;m2=(g*g).sum(1);ok=m2>.25
        ok&=~((np.abs(p[:,1])<1e-6)&(np.abs(g[:,0]*0)>0))
        mv=-(d[near]/np.maximum(m2,.25))[:,None]*g;mv[np.abs(p[:,1])<1e-6,1]=0
        q=p.copy();q[ok]+=mv[ok];q=np.where(np.abs(q-p)<.6*h,q,p);nd=s(q)
        good=np.abs(nd)<2e-4;V[near[good]]=q[good];d[near[good]]=0.
    LOCK[(d==0)]=True
    sg=np.sign(d);a=sg[T];mix=(a.min(1)<0)&(a.max(1)>0);keep=T[~mix];M=T[mix]
    if not len(M): return V,T
    E=np.sort(np.concatenate([M[:,[0,1]],M[:,[1,2]],M[:,[2,0]]]),1);key=E[:,0]*(len(V)+1)+E[:,1];cr=sg[E[:,0]]*sg[E[:,1]]<0
    uk,ix=np.unique(key[cr],return_index=True);EE=E[cr][ix];t=(d[EE[:,0]]/(d[EE[:,0]]-d[EE[:,1]]))[:,None]
    NV=V[EE[:,0]]*(1-t)+V[EE[:,1]]*t;y0=np.abs(NV[:,1])<1e-6;NV=project(NV,2);NV[y0,1]=0
    base=len(V);mid=np.full(len(E),-1);mid[cr]=base+np.searchsorted(uk,key[cr]);mid=mid.reshape(3,-1).T
    out=[]
    for (a,b,c),(ab,bc,ca) in zip(M,mid):
        n=int(ab>=0)+int(bc>=0)+int(ca>=0)
        if n==1:
            if ab>=0: out+=[(a,ab,c),(ab,b,c)]
            elif bc>=0: out+=[(b,bc,a),(bc,c,a)]
            else: out+=[(c,ca,b),(ca,a,b)]
        else:
            if ab<0: out+=[(c,ca,bc),(ca,a,b),(ca,b,bc)]
            elif bc<0: out+=[(a,ab,ca),(ab,b,c),(ab,c,ca)]
            else: out+=[(b,bc,ab),(bc,c,a),(bc,a,ab)]
    LOCK=np.concatenate([LOCK,np.ones(len(NV),bool)])
    return np.concatenate([V,NV]),np.concatenate([keep,np.array(out)])
def build():
    t0=time.time();V,T=Fd.mesh(H);V=project(V,4)
    # symmetric plane
    d=V[:,1];V[np.abs(d)<.3*H,1]=0
    V,T=cut(V,T,lambda p:p[:,1],snap=0);T=T[(V[T][:,:,1]>-1e-7).all(1)]
    V[np.abs(V[:,1])<1e-7,1]=0
    a=V[T];fn=np.cross(a[:,1]-a[:,0],a[:,2]-a[:,0]);
    if (fn*grad(a.mean(1))).sum()<0: T=T[:,::-1]
    c=V[T].mean(1);n=grad(c);T=T[~((n[:,2]<-.6)&(c[:,2]<.34))]
    print('skin',len(T),time.time()-t0)
    G=GAP/2
    iso=lambda f,o:(lambda p:f(p)-o)
    for f in (door,hood_r,tgate): 
        for o in (-G,G): V,T=cut(V,T,iso(f,o))
    for f in (dsplit,bseam):
        for o in (-G,G): V,T=cut(V,T,iso(f,o))
    for f in (dlo,wscreen,lambda p:wscreen(p,.028),rscreen,lambda p:rscreen(p,.028),P0,P1,P2,sun,cowl,diffo,headl,gframe,gopen,fog,vent,nose,arch,lamp,lbar,rvent,scoop,fvent,
              lambda p:rbump(p)-G,lambda p:rbump(p)+G): V,T=cut(V,T,f)
    T=T.astype(np.int64);print('cuts',len(T),time.time()-t0)
    # livery cuts
    for f in () if NOLIV else (top_zone,lambda p:side_l(p,S_NAVY),lambda p:side_l(p,S_ORG),lambda p:side_l(p,S_WHITE),lambda p:top_l(p,T_NAVY),lambda p:top_l(p,T_ORG),cant,hatch,f_navy,f_org,r_white,r_org): V,T=cut(V,T,f,snap=.2)
    print('livery',len(T),time.time()-t0)
    p=V[T].mean(1);N=len(T);x,y,z=c_(p)
    I=lambda f:f(p)<0
    lab=np.full(N,'shell',dtype='U12');nn=grad(p);nn/=np.linalg.norm(nn,axis=1)[:,None]
    dr=door(p);ds=dsplit(p)
    lab[I(bump)]='fbumper';lab[I(rbump)]='rbumper'
    lab[(dr<0)&(ds<0)]='door_f';lab[(dr<0)&(ds>0)]='door_r'
    lab[I(hood_r)]='hood';lab[I(tgate)]='tailgate'
    lab[I(cowl)&(lab!='hood')]='cowl'
    gapm=(np.abs(dr)<G)|((np.abs(ds)<G)&(dr<0))|(np.abs(hood_r(p))<G)|(np.abs(tgate(p))<G)|((np.abs(bseam(p))<G)&(z<.80)&(y>.6)&(hood_r(p)>0))|((np.abs(rbump(p))<G)&(x>2.92))
    d=dlo(p)<0;lab[d&(lab=='shell')]='quarter'
    blk=d.copy()                                  # black window frames
    for f,nm in((gframe,'gframe'),(lamp,'lamp'),(lbar,'lamp'),(headl,'headl')): lab[I(f)]=nm
    lab[I(wscreen)]='wfrit';lab[I(lambda q:wscreen(q,.028))]='wscreen'
    lab[I(sun)]='wfrit'
    lab[I(rscreen)]='rfrit';lab[I(lambda q:rscreen(q,.028))]='rscreen'
    lab[I(P0)]='pane0';lab[I(P1)]='pane1';lab[I(P2)]='pane2'
    lab[gapm&~np.isin(lab,['lamp','headl','wfrit','wscreen','rfrit','rscreen','cowl'])]='X'
    for f in(gopen,fog,vent,nose,rvent,scoop,fvent): lab[I(f)]='X_'+{gopen:'gopen',fog:'fog',vent:'vent',nose:'nose',rvent:'rvent',scoop:'scoop',fvent:'fvent'}[f]
    lab[I(arch)]='X';lab[I(diffo)]='X'
    # colours 0 white 1 navy 2 orange 3 black
    col=np.zeros(N,int);tz=top_zone(p)>0;sd=~tz&(x>-.60)&(x<3.05);
    sd=~tz
    low=z<.985
    col[sd&low&I(lambda q:side_l(q,S_NAVY))]=1;col[sd&low&I(lambda q:side_l(q,S_ORG))]=2;col[sd&low&I(lambda q:side_l(q,S_WHITE))]=0
    col[sd&I(cant)&(z>.985)]=2;col[sd&I(hatch)&(col!=1)]=2
    fr=x<-.45;col[I(f_navy)]=1;col[I(f_org)]=2
    col[tz&I(lambda q:top_l(q,T_NAVY))&(z>.655)&(x<2.9)]=1;col[tz&I(lambda q:top_l(q,T_ORG))&(z>.655)&(x<2.9)]=2
    re=(x>2.9)&(nn[:,0]>.45);col[re]=1;col[re&I(r_org)]=2;col[re&I(r_white)]=0
    col[blk]=3
    return V,T,lab,col
def rims(V,T,depth=.016,r=.0011):
    """rounded inward return flange along open boundary (skip y=0). returns V,N,T(extended), srcface index for new faces"""
    n=grad(V);n/=np.linalg.norm(n,axis=1)[:,None]+1e-12
    E=np.concatenate([T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]]);fi=np.tile(np.arange(len(T)),3)
    k=np.minimum(E[:,0],E[:,1])*(len(V)+1)+np.maximum(E[:,0],E[:,1]);u,inv,ct=np.unique(k,return_inverse=True,return_counts=True)
    b=ct[inv]==1;b&=~((np.abs(V[E[:,0],1])<1e-6)&(np.abs(V[E[:,1],1])<1e-6));E=E[b];fi=fi[b]
    if not len(E): return V,n,T,np.arange(len(T))
    ids=np.unique(E);mp=np.full(len(V),-1);mp[ids]=np.arange(len(ids))
    out=np.zeros((len(ids),3))
    e=V[E[:,1]]-V[E[:,0]];L=np.linalg.norm(e,axis=1)[:,None]+1e-12;o=np.cross(e/L,n[E[:,0]])
    for j in(0,1): np.add.at(out,mp[E[:,j]],o)
    out/=np.linalg.norm(out,axis=1)[:,None]+1e-9;out[np.abs(V[ids,1])<1e-6,1]=0
    P=V[ids];nb=n[ids];rings=[];nr=[]
    for a in(.45,.9,1.35): rings.append(P+out*r*np.sin(a)-nb*r*(1-np.cos(a)));nr.append(nb*np.cos(a)+out*np.sin(a))
    rings.append(P+out*r-nb*r);nr.append(out);rings.append(P+out*r-nb*depth);nr.append(out)
    B=len(V);m=len(ids);VV=[V]+rings;NN=[n]+nr;TT=[T];FF=[np.arange(len(T))];prev=ids
    for q in range(5):
        cur=B+q*m+np.arange(m);a,b_=prev[mp[E[:,0]]],prev[mp[E[:,1]]];c,d=cur[mp[E[:,0]]],cur[mp[E[:,1]]]
        TT+= [np.stack([b_,a,c],1),np.stack([b_,c,d],1)];FF+=[fi,fi];prev=cur
    return np.concatenate(VV),np.concatenate(NN),np.concatenate(TT),np.concatenate(FF)
def compact(V,T,*A):
    u,i=np.unique(T,return_inverse=True);return (V[u],i.reshape(-1,3))+tuple(a[u] for a in A)
if __name__=='__main__':
    V,T,lab,col=build();np.savez('/tmp/w/out/body.npz',V=V,T=T,lab=lab,col=col)
    print({k:int((lab==k).sum()) for k in np.unique(lab)})
