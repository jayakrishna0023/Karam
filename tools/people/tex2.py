import sys; sys.path.insert(0,'.')
from tex import *
C=P+'clothes/'
for n,s in(('shirt-n','male_casualsuit03'),('jacket-n','male_casualsuit05'),('cloth-him-n','male_casualsuit04'),('cloth-her-n','female_casualsuit01')):
    Image.open(C+f'{s}/{s}_normal.png').convert('RGB').resize((1024,1024),Image.LANCZOS).save(f'{OUT}/{n}.webp',quality=70,method=6); print(n,os.path.getsize(f'{OUT}/{n}.webp')//1000)
a=np.asarray(Image.open(C+'male_casualsuit03/male_casualsuit03_diffuse.png').convert('RGB'),float)/255; r=a[...,0];g=a[...,1]
light=sm(.16,.34,g); Y,X=np.mgrid[0:2048,0:2048]; base=gaussian_filter(r,9); m=(r>.12); sh=np.clip(base/np.median(base[m]),.6,1.25)**.35
o=hexc('#efe8da')*sh[...,None]; o=o*(1-light[...,None]*.80)+hexc('#4b4a50')*light[...,None]*.80
Image.fromarray((np.clip(o,0,1)*255).astype(np.uint8)).resize((1024,1024),Image.LANCZOS).save(f'{OUT}/shirt.webp',quality=80,method=6)
Image.open(f'{OUT}/shirt.webp').save('shirt.png')
