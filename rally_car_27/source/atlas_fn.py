import numpy as np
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
