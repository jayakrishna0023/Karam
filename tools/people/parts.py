import numpy as np
from scipy.spatial import ConvexHull, cKDTree
from scipy.ndimage import gaussian_filter
from PIL import Image, ImageDraw
def dress(S,M):
    v,pos,wear,put,W,N,who=(S[k] for k in('v','pos','wear','put','W','N','who')); BONES=M.BONES; sm=M.sm; B=S['B']; her=who=='her'; bi=BONES.index
    face=dict(eyes='eyes/high-poly',brows='eyebrows/eyebrow'+('001' if her else '012'),lash='eyelashes/eyelashes0'+('1' if her else '1'),teeth='teeth/teeth_base')
    for k,d in face.items(): put(wear(k,d,w='head',morph=k!='eyes',keep=(lambda c,t:not(t[0]>.86 and t[1]<.14)) if k=='eyes' else None)[2])
    for s,n in(('0','.R'),('1','.L')): B.head['eye'+s]=v[M.SK['joints'][M.SK['bones']['eye'+n]['head']]].mean(0).tolist()
    # ---- hair: long styles hang from a swaying bone
    ear=v[np.array(M.used)]; ear=ear[(W[np.array(M.used)][:,bi('head')]>.9)]; ex=ear[:,0].max(); lobe=ear[ear[:,0]>ex*.93]; lobe=lobe[lobe[:,1].argmin()]; top=ear[:,1].max(); eyeY=B.head['eye1'][1]
    B.head.update(lobe=lobe.tolist(),top=float(top),headX=float(ex))
    hx,hz=0,pos['head'][2]
    put(wear('short','hair/short04',w='head')[2]); put(wear('sweep','hair/short02',w='head')[2]); put(wear('quiff','hair/short01',w='head')[2]); put(wear('curly','hair/afro01',w='head')[2])
    chin=pos['head'][1]-.02
    def fall(q,ww):
        k=sm(chin+.09,chin-.14,q[:,1]); w=np.zeros_like(ww); w[:,bi('head')]=1-k; w[:,bi('sway')]=k; return q,w
    put(wear('long','hair/long01',shape=fall)[2])
    def wavy(q,w):
        q,w=fall(q,w); d=np.clip(eyeY-q[:,1],0,1); a=np.arctan2(q[:,0],q[:,2]-hz)
        amp=.011*sm(.02,.2,d); q=q.copy(); q[:,0]+=amp*np.sin(d*38+np.round(a*5)*1.7); q[:,2]+=amp*np.cos(d*31+a*6)-.012*sm(.05,.3,d)
        q[:,0]*=1-.12*sm(.0,.12,d); return q,w
    # her hair: drawn back off the ears, loose behind the shoulders
    earZ=lobe[2]
    put(wear('back','hair/long01',keep=lambda c,t:(c[2]<earZ-.012) and c[1]<top-.03,shape=wavy)[2])
    put(wear('tied','hair/ponytail01',keep=lambda c,t:c[1]>chin+.045 or c[2]>earZ,w='head')[2]); put(wear('tail','hair/ponytail01',keep=lambda c,t:c[2]<earZ-.05,shape=fall)[2]); put(wear('braid','hair/braid01',w='head')[2])
    # ---- clothes
    CH=pos['shoulder1'][1]; hipY=pos['hips'][1]; wa=hipY+.06
    loose=lambda e,b:lambda q:e+b*sm(CH-.12,wa,q[:,1])*(np.abs(q[:,0])<.26)
    fly=lambda c:not her and (abs(c[0])<.06 and c[1]<hipY-.03 or c[1]<hipY-.16)
    def slim(k_):
        def go(q,w):
            q=q.copy()
            for k in '01':
                a=pos['shoulder'+k]; d=M.unit(pos['elbow'+k]-a); r=q-a; t=r@d; ax=a+t[:,None]*d; s=np.sign(a[0]); g=sm(-.02,.05,t)*(1-.75*sm(.42,.7,t/np.linalg.norm(pos['elbow'+k]-a)))*(q[:,0]*s>0)*(np.linalg.norm(q-ax,axis=1)<.13); q=ax+(q-ax)*(1-(1-k_)*g)[:,None] if 0 else np.where(g[:,None]>0,ax+(q-ax)*(1-(1-k_)*g)[:,None],q)
            return q,w
        return go
    tee=wear('tee','clothes/'+('female_casualsuit01' if her else 'male_casualsuit04'),keep=lambda c,t:(t[1]>.56 or t[0]>.72) and not fly(c),ease=.004 if her else .008,shape=slim(.84 if her else .9)); put(tee[2])
    put(wear('jeans','clothes/'+('female_casualsuit01' if her else 'male_casualsuit04'),keep=lambda c,t:not(t[1]>.56 or t[0]>.72) or fly(c),ease=.004)[2])
    shirt=wear('shirt','clothes/male_casualsuit03',shape=slim(.88),keep=lambda c,t:not denim03(t),ease=lambda q:loose(.006,.006)(q)+.014*(np.abs(q[:,0])>abs(pos['shoulder1'][0])+.03),cut=[(np.array([sg*a[0],a[1],a[2]]),float(np.array([sg*a[0],a[1],a[2]])@(pos['shoulder'+k]+(pos['elbow'+k]-pos['shoulder'+k])*.80))) for k,sg in(('0',1),('1',1)) for a in [M.unit(pos['elbow'+k]-pos['shoulder'+k])]]); put(shirt[2])
    put(wear('jacket','clothes/male_casualsuit05',keep=lambda c,t:not(t[1]<.44 and t[0]<.63),ease=.006)[2])
    put(wear('shoes','clothes/shoes06',ease=.001)[2]); put(wear('boots','clothes/shoes01',ease=.001)[2])
    # ---- draped cloth: cloth pulled around a body follows its convex outline
    torsoW=W[:, [i for i,b in enumerate(BONES) if b[:4] in('clav','hand') or b[:5] in('shoul','elbow') or(b[0]=='f' and b[1].isdigit())]].sum(1)
    tri=M_tri(M); tri=tri[(torsoW[tri]<.5).all(1)&(W[tri][:,:,bi('head')]<.1).all(1)]
    tq=tee[0]; tf=np.array([[f[0][0],f[k][0],f[k+1][0]] for f in tee[1] for k in range(1,len(f)-1)]); tf=tf[(np.abs(tq[tf][:,:,0])<abs(pos['shoulder1'][0])+.0).all(1)]
    P=np.concatenate([v,tq]); T=np.concatenate([tri,tf+len(v)])
    def section(n,d): # points where the body crosses the plane n.x=d
        s=P@n-d; a=s[T]; out=[]
        for i,j in((0,1),(1,2),(2,0)):
            m=a[:,i]*a[:,j]<0; p,q=T[m,i],T[m,j]; t=(s[p]/(s[p]-s[q]))[:,None]; out.append(P[p]*(1-t)+P[q]*t)
        return np.concatenate(out)
    def polar(pts,ang): # distance from the middle to the convex outline
        h=pts[ConvexHull(pts).vertices]; r=np.zeros(len(ang)); d=np.stack([np.sin(ang),np.cos(ang)],1)
        for a,b in zip(h,np.roll(h,-1,0)):
            e=b-a; den=d[:,0]*e[1]-d[:,1]*e[0]; den=np.where(abs(den)<1e-12,1e-12,den); t=(a[0]*e[1]-a[1]*e[0])/den; u=(a[0]*d[:,1]-a[1]*d[:,0])/den
            ok=(t>0)&(u>=-1e-6)&(u<=1+1e-6); r=np.where(ok,np.maximum(r,t),r)
        return r
    def grid(nu,nv): 
        i=np.arange(nu*(nv+1)+nv+1).reshape(nv+1,nu+1); a,b,c,d=i[:-1,:-1],i[:-1,1:],i[1:,:-1],i[1:,1:]; return np.stack([a,c,b,b,c,d],-1).reshape(-1,3)
    knee,ank=pos['knee1'][1],pos['foot1'][1]; cz=pos['hips'][2]
    def skirtW(p,long):
        y=p[:,1]; w=np.zeros((len(p),len(BONES))); l=sm(hipY+.02,hipY-.3,y)*.62; r=sm(-.11,.11,p[:,0]); k=(sm(knee+.1,knee-.2,y)*.75 if long else 0*y); h=sm(hipY+.13,hipY-.02,y)
        w[:,bi('spine')]=(1-h)*(1-l); w[:,bi('hips')]=h*(1-l)
        for s,q in(('0',1-r),('1',r)): w[:,bi('hip'+s)]=l*q*(1-k); w[:,bi('knee'+s)]=l*q*k
        return w
    def loft(name,ys,rad,fold,nu=128,long=False,uv=(1,1)):
        ang=np.linspace(-np.pi,np.pi,nu+1); rows=[]
        for j,y in enumerate(ys):
            pts=section(np.array([0,1.,0]),y)[:,[0,2]]-[0,cz]; r=polar(pts,ang); rows.append(r)
        r=np.array(rows); r=gaussian_filter(r,(1.2,2),mode=('nearest','wrap')); r=rad(r,ys[:,None],ang[None]); r=r+fold(ang[None],ys[:,None])
        p=np.stack([np.sin(ang)*r,np.repeat(ys[:,None],nu+1,1),np.cos(ang)*r+cz],-1).reshape(-1,3); ix=grid(nu,len(ys)-1); n=M.normals(p,ix)
        q=n.reshape(len(ys),nu+1,3); e=M.unit(q[:,0]+q[:,-1]); q[:,0]=q[:,-1]=e
        U,V=np.meshgrid(np.linspace(0,uv[0],nu+1),np.linspace(uv[1],0,len(ys))); put((name,p,q.reshape(-1,3),np.stack([U,V],-1).reshape(-1,2),skirtW(p,long),ix,None)); return p,r
    gauss=lambda x,c,w:np.exp(-((x-c)/w)**2)
    waist=wa+.0
    # saree: wrapped skirt with pleats at the front
    ys=np.linspace(waist+.03,.012,48); hem=.235 if her else .27
    def rad(r,y,a):
        i=np.argmin(abs(ys-(hipY-.09))); hipr=r[i:i+1]; round_=.5*hipr+.5*hipr.mean(); t=sm(hipY-.09,0.,y); return np.where(y>hipY-.09,r,round_*(1-t)+hem*(.98-.12*abs(np.cos(a)))*t)+.012
    pleat=lambda a,y:sm(waist+.02,hipY-.12,y)*(gauss(a,-.12,.42)*(.010*np.abs(np.sin(a*17))+.012)+(1-gauss(a,-.12,.5))*.0045*np.sin(a*9+(waist-y)*3.5)*(.3+sm(hipY,.1,y)))+.003*np.sin(a*3+y*21)*gauss(y,hipY-.02,.12)
    loft('skirt',ys,rad,pleat,160,True)
    # saree: the pallu goes from the right hip, across the front and over the left shoulder
    nk=pos['neck'][1]; sh=np.array([.098 if her else .115,CH+.045,0]); hp=np.array([-.13,waist+.03,0]); e1=M.unit(sh-hp); n=np.array([e1[1],-e1[0],0]); C=(sh+hp)/2+[0,0,cz]; L=np.linalg.norm(sh-hp)
    nu,nv=80,30; off=np.linspace(-.2,.2,33); ang=np.linspace(-np.pi/2-.55,np.pi/2+.0,nu+1); tab=[]
    for o in off:
        q=section(n,C@n+o); q=q[q[:,1]<nk+.012]; d=np.stack([(q-C)@e1,q[:,2]-C[2]],1); tab.append(polar(d,ang))
    tab=gaussian_filter(np.array(tab),(1.5,1.2)); u=np.linspace(0,1,nu+1); vv=np.linspace(-1,1,nv+1); front=np.zeros((nu+1,nv+1,3)); nn=M.unit
    for i in range(nu+1):
        wd=.128*(1-sm(.35,1,u[i]))+.056*sm(.35,1,u[i]); mid=.004-.030*(1-sm(.0,.4,u[i])); o=mid+vv*wd; r=np.array([np.interp(x,off,tab[:,i]) for x in o]); r=r+.016+.020*sm(.6,1,u[i])*(.6+.4*vv**2)+.0055*np.sin(vv*(9+5*u[i])+u[i]*2.2)*sm(.0,.35,u[i])+.004*np.sin(vv*21+u[i]*4)*sm(.4,1,u[i])
        front[i]=C+e1*(np.sin(ang[i])*r)[:,None]+n*o[:,None]+np.outer(np.cos(ang[i])*r,[0,0,1])
    # behind the shoulder it simply hangs
    nb=46; back=np.zeros((nb,nv+1,3)); s0=front[-1]; xs=np.linspace(s0[0,0],s0[-1,0],nv+1)
    zb=[]; yb=np.linspace(s0[:,1].mean(),knee-.02,nb)
    prof=[]
    for y in yb:
        q=section(np.array([0,1.,0]),min(y,nk-.03)); q=q[(q[:,0]>.0)&(q[:,0]<.2)]; prof.append(q[:,2].min() if len(q) else cz-.1)
    prof=np.minimum.accumulate(gaussian_filter(np.array(prof),1.5)); 
    for j in range(nb):
        t=(j+1)/nb; k=sm(0,.16,t); y=s0[:,1]*(1-k)+(yb[j]+.0*vv)*k+(.012*np.sin(k*np.pi)); z=s0[:,2]*(1-k)+(prof[j]-.02+.01*np.sin(vv*8+t*2)*sm(.1,.6,t))*k; x=s0[:,0]+(vv*.05+.015)*sm(.1,.8,t); back[j]=np.stack([x,y,z],1)
    al=np.concatenate([front,back]); al=gaussian_filter(al,(1.4,0,0),mode='nearest'); nr=len(al)-1; p=al.reshape(-1,3); ix=grid(nv,nr)[:,[0,1,2]]; nm=M.normals(p,ix)
    if (nm.reshape(nr+1,nv+1,3)[nu//2,nv//2]@[0,0,1])<0: ix=ix[:,::-1]; nm=-nm
    le=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(al[:,nv//2],axis=0),axis=1))]); V,U=np.meshgrid(np.linspace(0,1,nv+1),le/le[-1]); 
    y=p[:,1]; w=np.zeros((len(p),len(BONES))); h=sm(waist+.06,waist-.03,y); row=np.repeat(np.arange(nr+1),nv+1); c=.35*np.exp(-((row-nu)/9.)**2); w[:,bi('spine')]=(1-h)*(1-c); w[:,bi('clav1')]=(1-h)*c; w[:,bi('hips')]=h
    put(('pallu',p,nm,np.stack([V,U],-1).reshape(-1,2),w,ix,None))
    # kurta and dress: a tunic flowing from the chest
    def tunic(name,end,flare,n,deep):
        y=np.linspace(CH-.16,end,40)
        def rd(r,yy,a):
            t=sm(waist,end,yy); base=r.copy(); 
            for i in range(1,len(base)): base[i]=np.maximum(base[i],base[i-1]*(.965 if name=='dress' and yy[i,0]>waist else .99))
            return base*(1+flare*t)+.015+.008*sm(CH-.16,CH-.24,yy)
        loft(name,y,rd,lambda a,yy:deep*sm(waist,end,yy)*np.sin(a*n)+.002*np.sin(a*5+yy*30),120)
    tunic('kurta',knee-.02,.08,7,.006); tunic('dress',knee+.02,.42,13,.014)
    # ---- places to hang things from
    ring=[]; ang=np.linspace(-np.pi,np.pi,41)[:-1]
    for h_,z_ in((nk-.002,-.5),):
        nrm=M.unit(np.array([0,1.,-z_])); s=v@nrm; d=np.array([0,h_,pos['neck'][2]])@nrm; q=[]
        TT=M_tri(M); a=(s-d)[TT]
        for i,j in((0,1),(1,2),(2,0)):
            m=a[:,i]*a[:,j]<0; A,Bb=TT[m,i],TT[m,j]; t=((s[A]-d)/(s[A]-s[Bb]))[:,None]; q.append(v[A]*(1-t)+v[Bb]*t)
        q=np.concatenate(q); q=q[(abs(q[:,0])<.11)&(abs(q[:,1]-h_)<.09)]; r=polar(q[:,[0,2]]-[0,pos['neck'][2]],ang); ring=[[float(np.sin(x)*k),float(h_+z_*np.cos(x)*k),float(pos['neck'][2]+np.cos(x)*k)] for x,k in zip(ang,r)]
    B.head['ring']=np.round(ring,4).ravel().tolist()
    sh_=shirt[0]; al_=np.concatenate([v,tq,sh_]); tr=np.concatenate([tri,tf+len(v),np.array([[f[0][0],f[k][0],f[k+1][0]] for f in shirt[1] for k in range(1,len(f)-1)])+len(v)+len(tq)])
    def front(x,y,pt=al_,T=tr):
        a,b,c=(pt[T[:,k]] for k in range(3)); d=(b[:,1]-c[:,1])*(a[:,0]-c[:,0])+(c[:,0]-b[:,0])*(a[:,1]-c[:,1]); d=np.where(abs(d)<1e-14,1e-14,d); l=((b[:,1]-c[:,1])*(x-c[:,0])+(c[:,0]-b[:,0])*(y-c[:,1]))/d; m=((c[:,1]-a[:,1])*(x-c[:,0])+(a[:,0]-c[:,0])*(y-c[:,1]))/d; o=(l>=0)&(m>=0)&(l+m<=1)&(abs(d)>1e-13); return float((l*a[:,2]+m*b[:,2]+(1-l-m)*c[:,2])[o].max()) if o.any() else 0.
    B.head['chest']=dict(x0=-.16,dx=.04,y0=round(waist,4),dy=.04,nx=9,z=[round(front(-.16+.04*i,waist+.04*j),4) for j in range(12) for i in range(9)])
    ht=M_tri(M); ht=ht[(W[ht][:,:,bi('head')]>.8).all(1)]
    B.head['brow']=[0,round(eyeY+.031,4),front(0,eyeY+.031,v,ht)]; B.head['nose']=front(0,eyeY-.03,v,ht)
    # ---- face paint: where every texel sits on the head
    paint(S,M,v,eyeY,lobe,her)
def denim03(t): # the jeans part of this suit's texture
    return t[1]>.40 and .08<t[0]<.80 and not(t[1]<.41)
def M_tri(M):
    if not hasattr(M,'_t'): M._t=np.array([[f[0][0],f[k][0],f[k+1][0]] for f in M.bodyF for k in range(1,len(f)-1)])
    return M._t
def paint(S,M,v,eyeY,lobe,her):
    U0,V0,U1,V1=.590,.185,.995,.889; Wd,Hd=832,1448; OUT=M.OUT; who=S['who']
    load=lambda d:Image.open(M.P+'skins/'+d).convert('RGB')
    box=lambda im:im.crop([round(q*2048) for q in(U0,1-V1,U1,1-V0)]).resize((Wd,Hd),Image.LANCZOS)
    pm=np.zeros((Hd,Wd,3)); ok=np.zeros((Hd,Wd),bool)
    for f in S['H']:
        for k in range(1,len(f)-1):
            c=[f[0],f[k],f[k+1]]; t=np.array([[(M.BT[b][0]-U0)/(U1-U0)*Wd,(V1-M.BT[b][1])/(V1-V0)*Hd] for _,b in c]); p=v[[a for a,_ in c]]
            x0,y0=np.floor(t.min(0)).astype(int); x1,y1=np.ceil(t.max(0)).astype(int); X,Y=np.meshgrid(np.arange(max(x0,0),min(x1+1,Wd)),np.arange(max(y0,0),min(y1+1,Hd)))
            d=(t[1,1]-t[2,1])*(t[0,0]-t[2,0])+(t[2,0]-t[1,0])*(t[0,1]-t[2,1])
            if abs(d)<1e-9: continue
            l=((t[1,1]-t[2,1])*(X-t[2,0])+(t[2,0]-t[1,0])*(Y-t[2,1]))/d; m=((t[2,1]-t[0,1])*(X-t[2,0])+(t[0,0]-t[2,0])*(Y-t[2,1]))/d; n=1-l-m; o=(l>-.02)&(m>-.02)&(n>-.02)
            pm[Y[o],X[o]]=l[o][:,None]*p[0]+m[o][:,None]*p[1]+n[o][:,None]*p[2]; ok[Y[o],X[o]]=True
    np.savez_compressed(f'pm_{who}.npz',pm=pm.astype(np.float32),ok=ok)
