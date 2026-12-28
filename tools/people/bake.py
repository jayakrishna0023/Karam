# Builds public/him.bin, public/her.bin and their textures from MakeHuman's public-domain (CC0) assets.
import sys; sys.path.insert(0,'.')
from mh import *; from people import *
from scipy.spatial import ConvexHull, cKDTree
from scipy.ndimage import gaussian_filter
from PIL import Image
OUT=sys.argv[1]; os.makedirs(OUT,exist_ok=True); WHO=sys.argv[2:] or ['him','her']
sm=lambda a,b,x: (lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
unit=lambda x: x/np.maximum(np.linalg.norm(x,axis=-1,keepdims=True),1e-12)
bodyF=[f for n,f in BF if n=='body']; used=sorted({c[0] for f in bodyF for c in f})
E_='expression/units/caucasian/'
MORPHS={'blinkR':[(E_+'eye-right-closure',1)],'blinkL':[(E_+'eye-left-closure',1)],'smile':[(E_+'mouth-corner-puller',1)],'open':[(E_+'mouth-open',1)],
 'round':[(E_+'mouth-protusion',.8),(E_+'mouth-pursing',.6)],'browUp':[(E_+f'eyebrows-{s}-{k}',.6) for s in('left','right') for k in('up','extern-up')],
 'browSad':[(E_+f'eyebrows-{s}-inner-up',1) for s in('left','right')],'squint':[(E_+f'eye-{s}-slit',1) for s in('left','right')],'wide':[(E_+f'eye-{s}-opened-up',1) for s in('left','right')],'teeth':[(E_+'mouth-upward-retraction',.6),(E_+'mouth-parling',.7)]}
def triangulate(faces):
    key={};vi=[];ti=[];ix=[]
    for c in faces:
        q=[]
        for a,b in c:
            if (a,b) not in key: key[a,b]=len(vi); vi.append(a); ti.append(b)
            q.append(key[a,b])
        for k in range(1,len(q)-1): ix+=[q[0],q[k],q[k+1]]
    return np.array(vi),np.array(ti),np.array(ix)
def normals(v,tri):
    n=np.zeros_like(v); f=np.cross(v[tri[:,1]]-v[tri[:,0]],v[tri[:,2]]-v[tri[:,0]])
    for k in range(3): np.add.at(n,tri[:,k],f)
    return unit(n)
def clip(a,ix,nr,d): # slice cloth cleanly along a plane, keeping the side where nr.p < d
    arm=a[3][:,[i for i,b in enumerate(BONES) if b[:5] in('shoul','elbow') or b[:4]=='hand']].sum(1); s=np.where(arm>.5,a[0]@nr-d,-1.); s=np.where((s>0)&(np.sign(a[0][:,0])!=np.sign(nr[0])),-1.,s); a=[list(x) for x in a]; out=[]; new={}
    def mid(i,j):
        k=(min(i,j),max(i,j))
        if k not in new:
            t=s[i]/(s[i]-s[j]); new[k]=len(a[0])
            for x in a: x.append(x[i]*(1-t)+x[j]*t)
        return new[k]
    for t in ix.reshape(-1,3):
        q=[]
        for i,j in zip(t,np.roll(t,-1)):
            if s[i]<=0: q.append(i)
            if (s[i]<=0)!=(s[j]<=0): q.append(mid(i,j))
        for k in range(1,len(q)-1): out+=[q[0],q[k],q[k+1]]
    a=[np.array(x) for x in a]; a[1]=unit(a[1]); u,inv=np.unique(np.array(out),return_inverse=True); return [x[u] for x in a],inv
class Bin:
    def __init__(s): s.head={'mesh':{}}; s.data=b''
    def arr(s,a):
        while len(s.data)%4: s.data+=b'\0'
        o=len(s.data); s.data+=np.ascontiguousarray(a).tobytes(); return [o,a.size]
    def mesh(s,name,p,n,uv,w,ix,morph=None,extra=None):
        lo=p.min(0); sz=(p.max(0)-lo).max(); m={'lo':lo.tolist(),'sz':float(sz)}
        m['p']=s.arr(np.round((p-lo)/sz*65535).astype(np.uint16)); m['n']=s.arr(np.round(n*127).astype(np.int8)); 
        u0=uv.min(0); us=float(max((uv.max(0)-u0).max(),1e-6)); m['u0']=u0.tolist(); m['us']=us; m['t']=s.arr(np.round((uv-u0)/us*65535).astype(np.uint16))
        o=np.argsort(-w,1)[:,:4]; ww=np.take_along_axis(w,o,1); ww/=np.maximum(ww.sum(1,keepdims=True),1e-9); q=np.round(ww*255); q[:,0]+=255-q.sum(1)
        m['bi']=s.arr(o.astype(np.uint8)); m['bw']=s.arr(q.astype(np.uint8)); m['ix']=s.arr(ix.astype(np.uint16)); assert len(p)<65536
        if morph:
            m['mo']={}
            for k,d in morph.items():
                j=np.where(np.abs(d).max(1)>2e-5)[0]
                if len(j): z=float(np.abs(d[j]).max()); m['mo'][k]=[s.arr(j.astype(np.uint16)),s.arr(np.round(d[j]/z*32767).astype(np.int16)),z]
        m.update(extra or {}); s.head['mesh'][name]=m; print('  ',name,len(p),len(ix)//3)
    def save(s,path):
        h=json.dumps(s.head,separators=(',',':')).encode(); h+=b' '*(-len(h)%4); open(path,'wb').write(np.uint32(len(h)).tobytes()+h+s.data); print(path,os.path.getsize(path)//1000,'KB')
def run(who,p):
    print(who); B=Bin(); raw=person(p); lo=raw[used,1].min(); K=p['tall']/(raw[used,1].max()-lo)
    fix=lambda v:(v-[0,lo,0])*K
    v=fix(raw); mv={}
    for k,l in MORPHS.items():
        x=raw.copy()
        for n,w in l: apply(x,n,w)
        mv[k]=x
    # ---- skeleton
    J=lambda b,e='head':v[SK['joints'][SK['bones'][b][e]]].mean(0)
    pos={'hips':J('spine05'),'spine':J('spine05')+[0,.02,0],'neck':J('neck01'),'head':J('head')}; R={k:np.eye(3) for k in pos}; par={'hips':None,'spine':'hips','neck':'spine','head':'neck'}
    fr=lambda y,z:(lambda Y:(lambda X:np.stack([X,Y,unit(np.cross(X,Y))],1))(unit(np.cross(Y,z))))(unit(y))
    for s,L,sg in(('0','.R',-1),('1','.L',1)):
        a,b,c=J('upperarm01'+L),J('lowerarm01'+L),J('wrist'+L); k2,k5,k3=J('finger2-1'+L),J('finger5-1'+L),J('finger3-1'+L)
        nx=-unit(np.cross(b-a,c-b)); 
        def fx(d): Y=unit(-d); X=unit(nx-Y*(nx@Y)); return np.stack([X,Y,np.cross(X,Y)],1)
        pos['clav'+s]=J('clavicle'+L); R['clav'+s]=np.eye(3); par['clav'+s]='spine'
        pos['shoulder'+s],R['shoulder'+s],par['shoulder'+s]=a,fx(b-a),'clav'+s
        pos['elbow'+s],R['elbow'+s],par['elbow'+s]=b,fx(c-b),'shoulder'+s
        zz=k2-k5; pos['hand'+s],R['hand'+s],par['hand'+s]=c,fr(-(k3-c),zz),'elbow'+s
        for f in range(1,6):
            for j in range(1,4):
                n=f'finger{f}-{j}'+L; k=f'f{f}{j}{s}'; pos[k]=J(n); R[k]=fr(-(J(n,'tail')-J(n)),zz); par[k]='hand'+s if j==1 else f'f{f}{j-1}{s}'
        for k,b_ in(('hip','upperleg01'),('knee','lowerleg01'),('foot','foot')): pos[k+s]=J(b_+L); R[k+s]=np.eye(3)
        par['hip'+s],par['knee'+s],par['foot'+s]='hips','hip'+s,'knee'+s
    pos['sway']=np.array([0,pos['head'][1]+.02,pos['head'][2]-.05]); R['sway']=np.eye(3); par['sway']='head'
    B.head['bones']=[[b,BONES.index(par[b]) if par[b] else -1,np.round(pos[b],5).tolist(),np.round(R[b].T,5).ravel().tolist()] for b in BONES]
    # ---- things worn on the body share its weights
    def wear(name,dirn,keep=None,ease=0,w=None,morph=False,uvfn=None,shape=None,cut=()):
        n=dirn.split('/')[-1]; ov,ot,of=obj(P+dirn+'/'+n+'.obj'); c=mhclo(P+dirn+'/'+n+'.mhclo'); q=fix(fit(c,raw)); ww=np.clip((W[c[0]]*c[1][:,:,None]).sum(1),0,None); ww/=np.maximum(ww.sum(1,keepdims=True),1e-9)
        F=[f for _,f in of]; tr=np.array([[f[0][0],f[k][0],f[k+1][0]] for f in F for k in range(1,len(f)-1)]); nn=normals(q,tr)
        if ease: q=q+nn*(ease(q) if callable(ease) else ease)[...,None] if callable(ease) else q+nn*ease
        if shape: q,ww=shape(q,ww)
        if keep is not None: F=[f for f in F if keep(q[[a for a,_ in f]].mean(0),ot[[b for _,b in f]].mean(0))]
        nn=normals(q,np.array([[f[0][0],f[k][0],f[k+1][0]] for f in F for k in range(1,len(f)-1)])); vi,ti,ix=triangulate(F)
        if w: ww=np.tile(np.eye(len(BONES))[BONES.index(w)],(len(q),1))
        mo={k:(fix(fit(c,x))-fix(fit(c,raw)))[vi] for k,x in mv.items()} if morph else None
        a=[q[vi],nn[vi],ot[ti],ww[vi]]
        for nr,d in cut: a,ix=clip(a,ix,nr,d)
        return q,F,(name,*a,ix,mo)
    AT={}
    def put(t): B.mesh(*t); AT[t[0]]=t
    # ---- skin: only what clothes never cover
    cen=np.array([v[[a for a,_ in f]].mean(0) for f in bodyF]); fw=np.array([W[[a for a,_ in f]].mean(0) for f in bodyF]); ix=lambda *n:[BONES.index(x) for x in n]
    headish=fw[:,ix('head','neck')].sum(1); arm=fw[:,[i for i,b in enumerate(BONES) if b[:5] in('shoul','elbow') or b[:4]=='hand' or(b[0]=='f' and b[1].isdigit())]].sum(1)
    uvc=np.array([BT[[b for _,b in f]].mean(0) for f in bodyF])
    collar=pos['neck'][1]-.075
    H_=[f for f,h in zip(bodyF,uvc) if h[0]>.60 and h[1]>.2 and h[1]<.95]
    legs=cen[:,1]<pos['knee0'][1]+.02
    isH={id(f) for f in H_}; notH=[(f,c,a,l) for f,c,a,l in zip(bodyF,cen,arm,legs) if id(f) not in isH]; Bd=[f for f,c,a,l in notH if a>.35 and not l]; up=lambda c:min(((c-pos['shoulder'+k])@(pos['elbow'+k]-pos['shoulder'+k]))/((pos['elbow'+k]-pos['shoulder'+k])@(pos['elbow'+k]-pos['shoulder'+k])) for k in('1' if c[0]>0 else '0')); Bd=[f for f,c,a,l in notH if a>.35 and not l and up(c)>.45]; Co=[f for f,c,a,l in notH if a<=.35 and c[1]>collar]; Le=[f for f,c,a,l in notH if l]
    alltri=np.array([[f[0][0],f[k][0],f[k+1][0]] for f in bodyF for k in range(1,len(f)-1)]); N=normals(v,alltri)
    print('head uv',np.array([BT[b] for f in H_ for _,b in f]).min(0),np.array([BT[b] for f in H_ for _,b in f]).max(0),len(H_),len(Bd))
    for name,F in(('head',H_),('arms',Bd),('collar',Co),('legs',Le)):
        vi,ti,ii=triangulate(F); put((name,v[vi],N[vi],BT[ti],W[vi],ii,{k:(fix(x)-v)[vi] for k,x in mv.items()} if name=='head' else None))
    S=dict(v=v,pos=pos,B=B,wear=wear,put=put,AT=AT,W=W,N=N,H=H_,who=who,p=p,K=K)
    import importlib,parts; parts.dress(S,sys.modules[__name__]); B.save(f'{OUT}/{who}.bin'); return S
if __name__=='__main__':
    for w in WHO: run(w,HIM if w=='him' else HER)
