# Paints skin, beard, lips and hair colours. Output sizes stay small enough for a phone.
import sys; sys.path.insert(0,'.')
from mh import *; from people import *
from scipy.ndimage import gaussian_filter, map_coordinates
from PIL import Image, ImageDraw
import bake
OUT=sys.argv[1]; S='../pack/skins/'; U0,V0,U1,V1=.590,.185,.995,.889; Wd,Hd=832,1448; rng=np.random.default_rng(7)
sm=bake.sm
def box(d): return np.asarray(Image.open(S+d).convert('RGB').crop([round(q*2048) for q in(U0,1-V1,U1,1-V0)]).resize((Wd,Hd),Image.LANCZOS),float)/255
def body(d): return np.asarray(Image.open(S+d).convert('RGB').resize((1024,1024),Image.LANCZOS),float)/255
def save(a,n,q=82): Image.fromarray((np.clip(a,0,1)*255+.5).astype(np.uint8)).save(f'{OUT}/{n}.webp',quality=q,method=6,alpha_quality=85); print(n,os.path.getsize(f'{OUT}/{n}.webp')//1000,'KB')
hexc=lambda h:np.array([int(h[i:i+2],16) for i in(1,3,5)])/255
def fill(a,ok):# spread skin past the seams
    w=ok.astype(float); b=a*w[...,None]; 
    for s in(3,12,40): 
        k=gaussian_filter(w,s); c=np.stack([gaussian_filter(b[...,i],s) for i in range(3)],-1)/np.maximum(k,1e-4)[...,None]; a=np.where((ok|(k<1e-3))[...,None],a,c); ok=ok|(k>=1e-3); w=ok.astype(float); b=a*w[...,None]
    return a
def go(who,p):
    z=np.load(f'pm_{who}.npz'); pm,ok=z['pm'],z['ok']; X,Y,Z=pm[...,0],pm[...,1],pm[...,2]; raw=person(p); lo=raw[bake.used,1].min(); K=p['tall']/(raw[bake.used,1].max()-lo); v=(raw-[0,lo,0])*K
    J=lambda b,e='head':v[SK['joints'][SK['bones'][b][e]]].mean(0)
    ey=J('eye.L')[1]; ex=J('eye.L')[0]
    if who=='him': srcs=[('young_african_male/young_darkskinned_male_diffuse.png',.55),('young_caucasian_male/young_lightskinned_male_diffuse.png',.45)]; tone=hexc('#93664c')
    else: srcs=[('young_asian_female/young_lightskinned_female_diffuse3.png',.75),('young_african_female/young_darkskinned_female_diffuse.png',.25)]; tone=hexc('#cf9a76')
    face=ok&(abs(X)<ex*1.9)&(Y<ey-.01)&(Y>ey-.05)&(Z>np.percentile(Z[ok],80)); h=np.ones((Hd,Wd,3)); b=np.ones((1024,1024,3))
    for d,w in srcs:
        t=box(d); m=np.median(t[face],0); h*=np.clip(t/m,.02,3)**w; q=body(d); b*=np.clip(q/m,.02,3)**w
    h=fill(np.clip(h,.05,1.5),ok)
    if who=='him': h=1+(h-1)*.8
    out=h*tone; bod=b*tone
    # the torso is never drawn; paint it flat so nothing is left there
    yy,xx=np.mgrid[0:1024,0:1024]/1024; mask=(xx<.60)&(yy>.09)&(yy<.80); 
    mask=mask&~((yy<.24)&((xx<.16)|(xx>.44))); mm=gaussian_filter(mask.astype(float),6)[...,None]; bod=bod*(1-mm)+tone*mm*.98
    # mouth landmarks come from the mesh itself
    lipm=box(srcs[0][0]); red=(lipm[...,0]-lipm[...,1])/(lipm.sum(-1)+.01)
    cor=J('oris03.L','tail'); cor2=J('oris07.L','tail'); mid=J('oris05','tail'); print(who,'eye',J('eye.L').round(4),'corner',cor.round(4),cor2.round(4),'mid',mid.round(4),J('oris01','tail').round(4),'jaw',J('jaw','tail').round(4),J('special03').round(4))
    np.savez(f'lm_{who}.npz',eye=J('eye.L'),cor=cor)
    x=X; a=abs(X)
    if who=='her':
        mz=Z>J('eye.L')[2]-.03; mY=(cor[1]+mid[1])/2
        lip=np.exp(-((a/.0235)**4))*np.exp(-(((Y-LM['her'])/.0095)**4))*mz*sm(.0,.035,gaussian_filter(red-np.median(red[face]),1.2)); lip=gaussian_filter(np.clip(lip,0,1),1.5)[...,None]
        lum=(out.mean(-1,keepdims=True)/out[face].mean()); out=out*(1-.62*lip)+.62*lip*hexc('#c55f6c')*np.clip(lum*1.12,.5,1.4)
        ch=np.exp(-(((a-.040)/.018)**2)-(((Y-(ey-.038))/.016)**2))*mz; out*=1-ch[...,None]*np.array([-.01,.03,.025])
        # kajal
        r=np.hypot((a-ex)/.0165,(Y-ey)/.0082); kj=np.exp(-((r-1)/.16)**2)*mz*ok; lid=np.exp(-((r/2.6)**4))*mz*ok; lid=gaussian_filter(lid,4)[...,None]*(r>.9)[...,None]; out=out*(1-.6*lid)+.6*lid*tone*np.array([.97,.93,.92]); out*=1-.30*gaussian_filter(kj,1)[...,None]
        scalp=None
    # scalp under the hair takes the hair's shade so no skin shows through
    top=J('head','tail')[1]
    np.savez_compressed(f'skin_{who}.npz',out=out.astype(np.float32))
    if who=='him':
        L=LM['him']; mz=Z>J('eye.L')[2]-.10; cy=L; chinY=Y[ok&(a<.012)&(Z>J('eye.L')[2]-.02)&(Y>cy-.09)].min() if 0 else cy-.047
        # moustache follows the lip and turns down at the corners; beard runs along the jaw and thickens on the chin
        front=sm(J('eye.L')[2]-.035,J('eye.L')[2]-.015,Z)
        arch=cy+.0165-.010*(a/.028)**2; mou=np.exp(-(((Y-arch)/.0058)**4))*sm(.0345,.028,a)*front*(.72+.28*sm(.0,.006,a))
        side=np.exp(-(((a-.0315-.05*np.clip(cy-Y,0,.05))/.0048)**2))*sm(cy+.008,cy,Y)*sm(cy-.034,cy-.022,Y)*front*.5
        soul=np.exp(-((a/.007)**2))*np.exp(-(((Y-(cy-.0185))/.006)**2))*front*.6
        jawY=cy-.034+.052*np.clip((a-.018)/.052,0,1)**1.55 # upper edge of the beard, rising to the ear
        ch=sm(jawY+.007,jawY-.006,Y)*sm(cy-.082,cy-.056,Y)*sm(.082,.074,a)*(Z>J('eye.L')[2]-.105)
        chin=ch*(.80-.45*sm(.022,.055,a)); den=np.clip(np.maximum.reduce([mou*.92,side,soul,chin]),0,1)*ok; den=gaussian_filter(den,2.2)
        stroke=Image.new('L',(Wd*2,Hd*2),0); g=ImageDraw.Draw(stroke); ys,xs=np.where(den>.06); gy=[gaussian_filter(np.gradient(q,axis=0),2) for q in(X,Y,Z)]; gx=[gaussian_filter(np.gradient(q,axis=1),2) for q in(X,Y,Z)]
        pick=rng.integers(0,len(ys),46000); 
        for k in pick:
            j,i=ys[k],xs[k]; d=den[j,i]
            if rng.random()>d: continue
            # which way is "down and outwards" on the texture
            A=np.array([[gx[0][j,i],gy[0][j,i]],[gx[1][j,i],gy[1][j,i]]]); w=np.array([np.sign(X[j,i])*(.55 if Y[j,i]>cy else .15)+rng.normal(0,.3),-1.]); 
            if abs(np.linalg.det(A))<1e-12: continue
            q=np.linalg.solve(A,w); q/=np.linalg.norm(q)+1e-9; n=rng.uniform(5,12)*(1.15 if Y[j,i]>cy else 1); g.line([i*2,j*2,i*2+q[0]*n,j*2+q[1]*n],fill=int(rng.uniform(120,235)),width=1 if rng.random()<.45 else 2)
        st=np.asarray(stroke.resize((Wd,Hd),Image.LANCZOS),float)/255; al=np.clip(den*.45+st*.62,0,.92)
        # crop to a smaller overlay
        rgba=np.dstack([np.tile(hexc('#14100f'),(Hd,Wd,1)),al]); Image.fromarray((np.clip(rgba,0,1)*255).astype(np.uint8)).save(f'{OUT}/beard.webp',quality=80,method=6); print('beard',os.path.getsize(f'{OUT}/beard.webp')//1000)
    save(out,'skin-'+who); save(bod,'body-'+who,78)
# height of the line between the lips, read off the mesh: the inner lips sit deepest there
LM={}
for w,p in(('him',HIM),('her',HER)):
    raw=person(p); lo=raw[bake.used,1].min(); K=p['tall']/(raw[bake.used,1].max()-lo); v=(raw-[0,lo,0])*K; o=raw.copy(); apply(o,'expression/units/caucasian/mouth-open',1); d=((o-raw)*K)[:,1]
    hY=v[SK['joints'][SK['bones']['head']['head']],1].mean(); q=np.array(bake.used); q=q[(v[q,1]>hY-.06)]; q=q[(abs(v[q,0])<.004)&(v[q,2]>v[q,2].max()-.045)]; q=q[np.argsort(v[q,1])]; low=q[d[q]<d[q].min()*.55]; LM[w]=float(v[low,1].max()); print(w,'lip line',LM[w])
def hair(n,src,size,gain=1.0,out=None):
    a=np.asarray(Image.open(P+f'hair/{src}').convert('RGBA').resize((size,size),Image.LANCZOS),float)/255; l=a[...,:3].max(-1); m=a[...,3]>.5; l=l/np.percentile(l[m],90); l=np.clip(.30+.62*np.clip(l,0,1.25)**gain,0,1)
    al=a[...,3]; bleed=l.copy(); k=gaussian_filter(m.astype(float),6); b=gaussian_filter(l*m,6)/np.maximum(k,1e-3); l=np.where(m,l,np.where(k>1e-3,b,.6)); save(np.dstack([l,l,l,al]),out or 'hair-'+n,72)
if __name__=='__main__':
    for w in sys.argv[2:]:
        if w=='him': go('him',HIM)
        elif w=='her': go('her',HER)
        else:
            hair('short','short04/short04_diffuse.png',512); hair('sweep','short02/short02_diffuse.png',1024,1.5); hair('quiff','short01/short01_diffuse.png',1024,.8); hair('curly','afro01/afro_diffuse.png',512); hair('long','long01/long01_diffuse.png',1024,1.0); hair('tail','ponytail01/ponytail01_diffuse.png',1024,1.1); hair('braid','braid01/braid01_diffuse.png',512)
            for n,s in(('brows-him','eyebrows/eyebrow012/eyebrow012.png'),('brows-her','eyebrows/eyebrow001/eyebrow001.png'),('lash-him','eyelashes/eyelashes01/eyelashes01.png'),('lash-her','eyelashes/eyelashes01/eyelashes01.png')): 
                a=np.asarray(Image.open(P+s).convert('RGBA').resize((512,512),Image.LANCZOS),float)/255; save(np.dstack([a[...,:3]*.7,a[...,3]]),n,75)
            e=Image.open(P+'eyes/materials/brown_eye.png').convert('RGB').resize((512,512),Image.LANCZOS); e=np.asarray(e,float)/255; sat=(e.max(-1)-e.min(-1)); w_=sm(.12,.3,sat)[...,None]; l=e.mean(-1,keepdims=True); e=e*(1-w_)+w_*np.clip(l*2.0,0,1)*hexc('#7a4a2c'); save(e,'eye')
            t=Image.open(P+'teeth/teeth_base/teeth.png').convert('RGB').resize((256,256)); t.save(OUT+'/teeth.webp',quality=75)
            for n,s in(('jeans-him','male_casualsuit04'),('jeans-her','female_casualsuit01'),('jacket','male_casualsuit05'),('shirt','male_casualsuit03')): Image.open(P+f'clothes/{s}/{s}_diffuse.png').convert('RGB').resize((1024,1024),Image.LANCZOS).save(f'{OUT}/{n}.webp',quality=72,method=6)
            for n,s in(('shoes','shoes06'),('boots','shoes01')): Image.open(P+f'clothes/{s}/{s}_diffuse.png').convert('RGB').resize((512,512),Image.LANCZOS).save(f'{OUT}/{n}.webp',quality=75,method=6)
