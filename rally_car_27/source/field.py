import numpy as np
from scipy.interpolate import PchipInterpolator, CubicSpline
from scipy.ndimage import gaussian_filter1d
def curve(pts,s=.05):
    p=np.array(pts,float);f=PchipInterpolator(p[:,0],p[:,1]);h=.005
    a=np.arange(p[0,0],p[-1,0]+h/2,h);v=f(a)
    # linear-extended gaussian smoothing
    n=int(6*s/h)+2
    L=v[0]+(np.arange(-n,0))*(v[1]-v[0]);R=v[-1]+np.arange(1,n+1)*(v[-1]-v[-2])
    vv=gaussian_filter1d(np.r_[L,v,R],s/h) if s>0 else np.r_[L,v,R]
    aa=a[0]+h*np.arange(-n,len(a)+n)
    st=max(1,int(.4*s/h));cs=CubicSpline(aa[::st],vv[::st]);lo,hi=aa[0],aa[::st][-1]
    return lambda x:cs(np.clip(x,lo,hi))
def smax(a,b,r):
    h=np.maximum(r-np.abs(a-b),0)/r
    return np.maximum(a,b)+h*h*h*r/6
def smin(a,b,r): return -smax(-a,-b,r)
def sstep(a,b,x):
    t=np.clip((x-a)/(b-a),0,1);return t*t*t*(t*(6*t-15)+10)
def sabs(x,r): return np.sqrt(x*x+r*r)-r
def ridge(x,r): return .5*(x+np.sqrt(x*x+r*r))   # soft relu
def sdpoly(u,v,poly,r=0.):
    """signed distance (neg inside) to polygon, corners rounded by r"""
    P=np.asarray(poly,float);d=np.full(u.shape,1e9);ins=np.zeros(u.shape,bool)
    if r>0:
        from shapely.geometry import Polygon
        q=Polygon(P).buffer(-r,join_style=2);P=np.array(q.exterior.coords)[:-1]
    for a,b in zip(P,np.roll(P,-1,0)):
        ex,ez=b-a;wx,wz=u-a[0],v-a[1];t=np.clip((wx*ex+wz*ez)/(ex*ex+ez*ez+1e-18),0,1)
        d=np.minimum(d,(wx-t*ex)**2+(wz-t*ez)**2)
        c=((a[1]<=v)!=(b[1]<=v));
        with np.errstate(divide='ignore',invalid='ignore'): xi=a[0]+(v-a[1])*(ex/(ez if ez!=0 else 1e-18))
        ins^=c&(u<xi)
    d=np.sqrt(d);return np.where(ins,-d,d)-r
def dent(cond,u,v,poly,r,depth,w):
    """smooth pocket: returns depth inside polygon falling to 0 over width w, evaluated only where cond"""
    out=np.zeros(u.shape);P=np.asarray(poly);m=cond&(u>P[:,0].min()-w)&(u<P[:,0].max()+w)&(v>P[:,1].min()-w)&(v<P[:,1].max()+w)
    if m.any(): out[m]=depth*sstep(w/2,-w/2,sdpoly(u[m],v[m],P,r))
    return out
GF=[(-.30,.652),(.30,.652),(.375,.612),(.475,.435),(.475,.322),(-.475,.322),(-.475,.435),(-.375,.612)]
PLATE=[(-.34,.80),(.34,.80),(.44,.70),(.40,.655),(-.40,.655),(-.44,.70)]
HAND=[(1.225,.805),(1.26,.84),(1.44,.85),(1.475,.825),(1.44,.795),(1.27,.785)]
# ---- longitudinal curves
hood=curve([(-1.0,.60),(-.84,.665),(-.70,.735),(-.546,.798),(-.306,.888),(.055,.968),(.27,.998),(.6,1.02),(1,1.02)],.05)   # centreline
W0=curve([(-1.,.50),(-.8,.63),(-.6,.745),(-.35,.80),(0,.822),(.5,.843),(1.1,.858),(1.7,.858),(2.2,.848),(2.7,.822),(3.0,.79),(3.3,.74)],.12)
crease=curve([(-1,.70),(-.6,.78),(0,.845),(.5,.868),(1.3,.888),(2.2,.915),(2.8,.94),(3.3,.95)],.15)
xf_plan=curve([(0,-.848),(.25,-.845),(.44,-.832),(.63,-.765),(.76,-.66),(.86,-.52),(.93,-.33),(1.1,.4)],.03)
Fw=curve([(-1.,.70),(-.80,.71),(-.66,.80),(-.5,.875),(-.33,.925),(-.15,.9375),(.6,.9375)],.04)
Ftop=curve([(-1.,.52),(-.7,.60),(-.5,.70),(-.3,.79),(-.1,.845),(.1,.868),(.3,.872),(.6,.868)],.06)
Rw=curve([(1.7,.80),(1.98,.835),(2.10,.88),(2.24,.930),(2.40,.9375),(2.8,.9375),(3.0,.925),(3.15,.895),(3.3,.84)],.03)
Rtop=curve([(1.7,.52),(2.0,.62),(2.2,.755),(2.38,.835),(2.58,.862),(2.8,.852),(3.0,.822),(3.3,.785)],.05)
roof=curve([(.6,1.33),(1.02,1.388),(1.25,1.407),(1.57,1.418),(2.0,1.406),(2.55,1.363),(2.80,1.335),(3.2,1.28)],.08)
gplan=curve([(0,.735),(.45,.752),(1.0,.768),(1.6,.768),(2.2,.748),(2.7,.705),(3.1,.65)],.12)   # half width at belt Z=.97
tail=curve([(.15,3.262),(.30,3.262),(.60,3.262),(.75,3.255),(.80,3.235),(.90,3.14),(.98,3.105),(1.06,3.07),(1.3,3.0)],.018)
def body_lower(x,y,z):
    zc=crease(x);w=W0(x);t=z-zc
    up=ridge(t,.018)               # above crease leans in
    sec=w-.50*up-.9*up*up
    dn=ridge(-t,.018)
    sec=sec-.020*np.sin(np.clip(dn/.30,0,1)*np.pi)**2*sstep(.35,.7,x)*(1-sstep(1.9,2.3,x))   # concave door
    sec=sec-.05*sstep(.33,.10,z)                                    # sill tuck
    # lower door feature line rising to the rear
    zl=.40+.075*(x-1.1)+.10*np.clip(x-1.6,0,1)**1.5
    sec=sec+.014*(sstep(-.10,.0,-(z-zl))*sstep(.42,.75,x)*(1-sstep(1.8,2.15,x)))
    side=y-sec
    c=hood(x)-.085*y*y-.16*np.clip(y-.45,0,2)**2
    # hood power lines: raised centre between converging lines
    yl=.40+.17*(x+.55)
    c=c+.013*(1-sstep(-.035,.035,y-yl))*sstep(-.75,-.45,x)
    top=z-c
    xf=xf_plan(y)
    lean=.55*ridge(z-.655,.02)+.05*np.clip(.62-z,0,1)*0
    front=(xf+lean)-x+dent(x<-.4,y,z,GF,.03,.024,.022)*-1
    front=front+.035*np.exp(-((y-.63)/.11)**2-((z-.44)/.10)**2)
    rear=x-(tail(z)-.42*np.clip(y-.25,0,2)**2.2)+dent(x>2.8,y,z,PLATE,.02,.014,.016)
    side=side+dent((y>.5),x,z,HAND,.018,.016,.022)
    f=smax(side,top,.10);f=smax(f,front*.95,.055);f=smax(f,rear*.95,.07)
    return smax(f,.185-z,.02)
def flares(x,y,z):
    ra=np.hypot(x-.02,z-.33);rb=np.hypot(x-2.58,z-.33)
    f=smax(y-Fw(x)+.16*(z-.52)**2-.010*np.exp(-((ra-.415)/.022)**2),(z-Ftop(x)-.10*(.9375-y))*.98,.035)
    f=smax(f,(xf_plan(y)+.30*ridge(z-.50,.03))-x,.05)
    f=smax(f,x-.445,.014);f=f+.04*sstep(.80,.50,y);f=smax(f,.24-z,.02);f=smax(f,.45-y,.02)
    g=smax(y-Rw(x)+.16*(z-.52)**2-.010*np.exp(-((rb-.405)/.022)**2),(z-Rtop(x)-.12*(.9375-y))*.98,.05)
    g=smax(g,(x-(3.262-.42*np.clip(y-.25,0,2)**2.2))*.95,.045)
    g=smax(g,1.85-x,.02);g=g+.05*sstep(.80,.45,y);g=smax(g,.27-z,.02);g=smax(g,.40-y,.02)
    return f,g
SL=.40
def screen_x(y,z):
    u=np.clip((z-.985)/.40,-1,1.4);return .262+1.875*(z-.985)-.0+ (.42-.20*u)*y*y -.02*np.sin(np.clip(u,0,1)*np.pi)
def greenhouse(x,y,z):
    t=z-.97
    side=(y-(gplan(x)-.36*t-.25*t*np.abs(t)))*.93
    top=z-(roof(x)-.17*y*y-.25*np.clip(y-.40,0,1)**2)
    top=top+.007*np.exp(-((y-.535-.0*x)/.008)**2)*sstep(1.04,1.10,x)*sstep(2.62,2.56,x)
    fr=(screen_x(y,z)-x)*.47
    rr=(x-(2.775+1.12*np.minimum(1.325-z,.275)+.25*np.maximum(1.05-z,0)-.16*y*y+.018*np.sin(np.clip((1.325-z)/.3,0,1)*np.pi)))*.66
    f=smax(side,top,.075);f=smax(f,fr,.030);f=smax(f,rr,.035)
    return smax(f,.80-z,.01)
def F(p):
    x,y,z=p[...,0],np.abs(p[...,1]),p[...,2]
    b=body_lower(x,y,z);a,r=flares(x,y,z);g=greenhouse(x,y,z)
    f=smin(b,g,.045);f=smin(f,a,.045);f=smin(f,r,.055)
    return f
def grad(p,h=.0012):
    g=np.zeros_like(p)
    for i in range(3):
        d=np.zeros(3);d[i]=h;g[:,i]=(F(p+d)-F(p-d))/(2*h)
    return g
def project(p,n=4):
    for _ in range(n):
        g=grad(p);p=p-(F(p)/np.maximum((g*g).sum(1),.05))[:,None]*g
    return p
def mesh(h=.01):
    from skimage.measure import marching_cubes
    k=4;xs=np.arange(-.96,3.36,h);ys=np.arange(-3*h,1.02,h);zs=np.arange(.10,1.50,h)
    nx,ny,nz=[(len(a)//k)*k+1 for a in(xs,ys,zs)];xs,ys,zs=[a0+h*np.arange(n) for a0,n in((xs[0],nx),(ys[0],ny),(zs[0],nz))]
    G=np.stack(np.meshgrid(xs[::k],ys[::k],zs[::k],indexing='ij'),-1);c=F(G)
    from scipy.ndimage import zoom
    vol=c.astype(np.float32)
    for ax in range(3):   # linear upsample
        a=np.moveaxis(vol,ax,0);o=np.empty(((a.shape[0]-1)*k+1,)+a.shape[1:],np.float32)
        for j in range(k): o[j::k][:a.shape[0]-1]=a[:-1]*(1-j/k)+a[1:]*(j/k)
        o[-1]=a[-1];vol=np.moveaxis(o,0,ax)
    m=np.abs(vol)<h*k*1.3;I=np.nonzero(m)
    P=np.stack([xs[I[0]],ys[I[1]],zs[I[2]]],-1);o=np.empty(len(P),np.float32)
    for i in range(0,len(P),400000): o[i:i+400000]=F(P[i:i+400000])
    vol=vol.copy();vol[I]=o
    v,t,_,_=marching_cubes(vol,0.);v=v*h+np.array([xs[0],ys[0],zs[0]])
    return v.astype(float),t[:,::-1]
