import numpy as np, json, os, re
H='../human/'; P='../pack/'
def obj(path, groups=False):
    v=[];vt=[];f=[];g=''
    for l in open(path,encoding='utf-8',errors='ignore'):
        if l.startswith('v '): v.append([float(x) for x in l.split()[1:4]])
        elif l.startswith('vt '): vt.append([float(x) for x in l.split()[1:3]])
        elif l.startswith('g '): g=l.split()[1]
        elif l.startswith('f '):
            c=[(int(p.split('/')[0])-1,int(p.split('/')[1])-1 if '/' in p and p.split('/')[1] else 0) for p in l.split()[1:]]
            f.append((g,c))
    return np.array(v),np.array(vt),f
def target(path):
    i=[];d=[]
    for l in open(path):
        if l[0] in '#\n': continue
        a=l.split(); 
        if len(a)==4: i.append(int(a[0])); d.append([float(x) for x in a[1:]])
    return np.array(i,int),np.array(d).reshape(-1,3)
BV,BT,BF=obj(H+'3dobjs/base.obj')
def apply(v,name,w,cache={}):
    if name not in cache: cache[name]=target(H+'targets/'+name+'.target')
    i,d=cache[name]
    if len(i): np.add.at(v,i,d*w)
def mhclo(path):
    sc=[None]*3; rows=[]; on=False; dele=[]
    for l in open(path,encoding='utf-8',errors='ignore'):
        a=l.split()
        if not a: continue
        if a[0] in('x_scale','y_scale','z_scale'): sc['xyz'.index(a[0][0])]=(int(a[1]),int(a[2]),float(a[3])); continue
        if a[0]=='verts': on=True; continue
        if a[0]=='delete_verts': on=False; mode='del'; continue
        if on:
            try: n=[float(x) for x in a]
            except ValueError: continue
            if len(n)==1: rows.append([n[0]]*3+[1,0,0,0,0,0])
            elif len(n)>=6: rows.append((n+[0]*9)[:9])
    r=np.array(rows); return r[:,:3].astype(int),r[:,3:6],r[:,6:9],sc
def fit(c,v):
    i,w,d,sc=c; s=np.array([abs(v[q[0]][k]-v[q[1]][k])/q[2] if q else 1 for k,q in enumerate(sc)])
    return (v[i]*w[:,:,None]).sum(1)+d*s
SK=json.load(open(H+'rigs/default.mhskel')); WT=json.load(open(H+'rigs/default_weights.mhw'))['weights']
def joint(v,name):
    b,e=name; return v[SK['joints'][SK['bones'][b][e]]].mean(0)
def bonemap(b):
    s={'L':'1','R':'0'}.get(b[-1],'') if b[-2]=='.' else ''; n=b.split('.')[0]
    if n in('root','pelvis'): return 'hips'
    if n=='spine05': return 'hips'
    if n.startswith('spine') or n=='breast': return 'spine'
    if n.startswith('neck'): return 'neck'
    if n in('clavicle','shoulder01'): return 'clav'+s
    if n.startswith('upperarm'): return 'shoulder'+s
    if n.startswith('lowerarm'): return 'elbow'+s
    if n=='wrist' or n.startswith('metacarpal'): return 'hand'+s
    m=re.match(r'finger(\d)-(\d)',n)
    if m: return f'f{m[1]}{m[2]}{s}'
    if n.startswith('upperleg'): return 'hip'+s
    if n.startswith('lowerleg'): return 'knee'+s
    if n=='foot' or n.startswith('toe'): return 'foot'+s
    return 'head'
BONES=['hips','spine','neck','head']+[b+s for s in '01' for b in ('clav','shoulder','elbow','hand')]+[f'f{i}{j}{s}' for s in '01' for i in range(1,6) for j in range(1,4)]+[b+s for s in '01' for b in('hip','knee','foot')]+['sway']
W=np.zeros((len(BV),len(BONES)))
for b,l in WT.items():
    k=BONES.index(bonemap(b))
    for i,w in l: W[i,k]+=w
W/=np.maximum(W.sum(1,keepdims=True),1e-9)
def person(p):
    v=BV.copy(); g=p['sex']; 
    for r,w in p['race'].items(): apply(v,f'macrodetails/{r}-{g}-young',w)
    m,w=p['muscle'],p['weight'] # -1..1
    for mn,mw in(('maxmuscle',max(m,0)),('averagemuscle',1-abs(m)),('minmuscle',max(-m,0))):
        for wn,ww in(('maxweight',max(w,0)),('averageweight',1-abs(w)),('minweight',max(-w,0))):
            if mw*ww: apply(v,f'macrodetails/universal-{g}-young-{mn}-{wn}',mw*ww)
    apply(v,f'macrodetails/proportions/{g}-young-averagemuscle-averageweight-idealproportions',p.get('ideal',.5))
    for n,w in p['face'].items():
        for s in(['l-','r-'] if '*' in n else ['']): apply(v,n.replace('*',s),w)
    return v
