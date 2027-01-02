# Desenha o mapa a partir do navmesh. Pacotes npm abertos só como dado em $CS2_GEO (ver maps.py).
import json,sys,os,numpy as np
from PIL import Image,ImageDraw
from scipy import ndimage as N
R=os.environ.get('CS2_GEO','.')+'/cs2dak_map-assets/package/';S=8 # 1 célula = 8 unidades do jogo
AWPY=os.environ.get('CS2_GEO','.')+'/rel/' # anexos do release do awpy-data: nav/, mesh/ e callouts.json
NEW={'de_nuke','de_cache','de_train','de_cbble'} # mapas que já saem da malha e das paredes do CS2
# telhado e topo de objeto: ninguém joga ali e tapam a vista de dentro
DROP=dict(de_nuke={'Roof','HutRoof','Crane','Silo'},de_cache={'MidRoof'},de_train=set(),de_cbble=set())
_L={}
def hull(m):
    c=json.load(open(AWPY+'callouts.json'));c=c.get('maps',c)[m];H=[(h['name'],np.array(h['planes'])) for h in c]
    def f(p):
        for n,q in H:
            if (q[:,:3]@p-q[:,3]<=8).all(): return n
        return ''
    return f
def load(m):
    if m in _L: return _L[m]
    if m in NEW:
        from awpy import NavMesh
        from pathlib import Path
        n=NavMesh(Path(AWPY+f'nav/{m}.nav'));f=hull(m);A=[];P=[]
        for i in n.areas['area_id'].to_list():
            a=n.area(i);p=np.array(a['corners'],float);c=p.mean(0);z=f(c+[0,0,30])
            if z in DROP[m] or (m=='de_nuke' and z=='' and c[2]>-330): continue
            A.append(dict(id=i,neighbors=list(n.neighbors(i)),zone=z));P.append(p)
    else:
        d=json.load(open(R+f'map-nav/{m}.nav.json'));A=d['areas']
        P=[np.array([[c['x'],c['y'],c['z']] for c in a['corners']]) for a in A]
    _L[m]=A,P;return A,P
def keep(A): # maior componente conexa: tira telhados soltos
    idx={a['id']:i for i,a in enumerate(A)};adj=[[] for _ in A]
    for i,a in enumerate(A):
        for n in a['neighbors']:
            if n in idx: adj[i].append(idx[n]);adj[idx[n]].append(i)
    seen=[-1]*len(A);best=[]
    for s in range(len(A)):
        if seen[s]>=0: continue
        st=[s];seen[s]=s;c=[]
        while st:
            u=st.pop();c.append(u)
            for v in adj[u]:
                if seen[v]<0: seen[v]=s;st.append(v)
        if len(c)>len(best): best=c
    return best
def grid(m,zmax=None,zmin=None):
    A,P=load(m);ids=keep(A);allp=np.vstack([P[i] for i in ids]);pad=260
    x0,y1=allp[:,0].min()-pad,allp[:,1].max()+pad;W=int((allp[:,0].max()+pad-x0)/S);H=int((y1-allp[:,1].min()+pad)/S)
    F=np.full((H,W),np.nan,np.float32)
    for i in sorted(ids,key=lambda i:P[i][:,2].mean()):
        p=P[i];z=p[:,2].mean()
        if zmax is not None and z>=zmax or zmin is not None and z<zmin: continue
        im=Image.new('L',(W,H));ImageDraw.Draw(im).polygon([((q[0]-x0)/S,(y1-q[1])/S) for q in p],fill=1,outline=1)
        k=np.array(im)>0
        # plano inclinado para rampas e escadas
        c=p.mean(0);M=np.c_[p[:,0]-c[0],p[:,1]-c[1]];g,*_=np.linalg.lstsq(M,p[:,2]-c[2],rcond=None);g=np.clip(g,-1,1)
        yy,xx=np.nonzero(k);F[yy,xx]=c[2]+g[0]*(x0+xx*S-c[0])+g[1]*(y1-yy*S-c[1])
    w=~np.isnan(F);w2=N.binary_dilation(w,iterations=2)|N.binary_closing(w,iterations=3)
    ix=N.distance_transform_edt(~w,return_distances=False,return_indices=True);near=F[ix[0],ix[1]]
    near=N.median_filter(near,3);lab,n=N.label(~w2);sz=np.bincount(lab.ravel());box=(~w2)&(sz[lab]*S*S<150*190) # furo pequeno = caixa/carro/pilar
    dist=N.distance_transform_edt(~w2)*S
    return dict(x0=x0,y1=y1,W=W,H=H,walk=w2,near=near,box=box,dist=dist,thin=thin(m,w2,near,x0,y1) if m in NEW else None)
def thin(m,w,near,x0,y1):
    """parede fina entre duas salas: raio curto de célula a célula, na altura do peito, contra a geometria do jogo"""
    from awpy import VisibilityChecker
    from pathlib import Path
    V=VisibilityChecker(Path(AWPY+f'mesh/{m}.mesh'));out=np.zeros_like(w);z=N.minimum_filter(near,3)
    for dx,dy in((2,0),(0,2)):
        yy,xx=np.nonzero(w);k=(xx+dx<w.shape[1])&(yy+dy<w.shape[0]);yy,xx=yy[k],xx[k];k=w[yy+dy,xx+dx]&(abs(near[yy,xx]-near[yy+dy,xx+dx])<30);yy,xx=yy[k],xx[k]
        q=lambda X,Y,h:np.c_[x0+X*S,y1-Y*S,near[yy,xx]+h].astype(float)
        # fechada no peito e acima da cabeça: caixa e mureta não contam
        hit=~np.array(V.is_visible_many(q(xx,yy,52),q(xx+dx,yy+dy,52)).to_list())&~np.array(V.is_visible_many(q(xx,yy,84),q(xx+dx,yy+dy,84)).to_list())
        out[yy[hit]+dy//2,xx[hit]+dx//2]=True
    l,n=N.label(out,np.ones((3,3)));sz=np.bincount(l.ravel());return N.binary_dilation(out&(sz[l]>6))
def field(G,wall=92,crate=50):
    w,near,box,dist=G['walk'],G['near'],G['box'],G['dist'];base=np.nanmin(near)
    bl,bn=N.label(box);med=np.r_[0,N.median(near,bl,range(1,bn+1))] if bn else np.zeros(1)
    sm=N.gaussian_filter(N.median_filter(near,9),22)
    h=np.where(w,near,np.where(box,med[bl]+crate,np.maximum(sm+wall,N.grey_dilation(np.where(w,near,-9e3),5)+34)));kind=np.where(w,0,np.where(box,2,1))
    if G.get('thin') is not None: t=G['thin']&w;h=np.where(t,near+74,h);kind=np.where(t,1,kind)
    rim=150 # espessura do prédio em volta; buracos internos são cheios
    lab,_=N.label(~w&~box);out=(lab==lab[0,0])&(dist>rim);h=np.where(out,base-90,h);kind=np.where(out,3,kind)
    return h.astype(np.float32),kind,base
hexc=lambda s:np.array([int(s[i:i+2],16) for i in(1,3,5)],float)
def render(m,out,pal,rot=-14,tilt=.72,width=1000,wall=92,zmax=None,G=None,sc=None):
    G=G or grid(m,zmax);h,kind,base=field(G,wall);a=np.deg2rad(rot)
    # gira a grade e varre de trás para a frente, guardando o ponto mais alto por coluna (voxel space)
    H,W=h.shape;ca,sa=np.cos(a),np.sin(a);cx,cy=W/2,H/2;RW=int(abs(W*ca)+abs(H*sa))+4;RH=int(abs(W*sa)+abs(H*ca))+4
    ss=2;X,Y=np.meshgrid((np.arange(RW*ss)/ss-RW/2),(np.arange(RH*ss)/ss-RH/2));sx=X*ca+Y*sa+cx;sy=-X*sa+Y*ca+cy
    h2=N.map_coordinates(h,[sy,sx],order=0,cval=base-90);k2=N.map_coordinates(kind,[sy,sx],order=0,cval=3)
    sh=np.zeros_like(h2,bool) # sombra: luz vindo de cima à esquerda
    for d in range(1,26): sh|=np.roll(np.roll(h2,d,1),int(d*.6),0)>h2+d*S/ss*1.05
    ao=np.clip((N.uniform_filter(h2,21)-h2)/150,0,.35);col=np.zeros(h2.shape+(3,))
    t=np.clip((h2-base)/max(1,np.ptp(h2[k2==0])),0,1)[...,None]
    col[:]=hexc(pal['floorLo'])*(1-t)+hexc(pal['floorHi'])*t
    for k,c in((1,'roof'),(2,'box')): col[k2==k]=hexc(pal[c])
    if 'sites' in pal:
        for (wx,wy,rad) in pal['sites']:
            gx,gy=(wx-G['x0'])/S,(G['y1']-wy)/S;r=np.hypot(sx-gx,sy-gy)*S;col[(k2==0)&(abs(r-rad)<9)]=hexc(pal['site'])
    lit=np.where(sh,.66,1.)*(1-ao);lit=np.where(k2==1,1.,lit);col*=lit[...,None]
    edge=(k2==1)&(N.grey_erosion(h2,3)<h2-25);col[edge]=hexc(pal['rim'])
    zs=np.sqrt(max(0,1-tilt**2))*ss/S;rows=int(h2.shape[0]*tilt+(h2.max()-h2.min())*zs)+6;img=np.zeros((rows,h2.shape[1],4));top=(h2.max())*zs+2
    face={0:hexc(pal['faceF']),1:hexc(pal['face']),2:hexc(pal['faceB']),3:hexc(pal['faceF'])};cols=np.arange(h2.shape[1])
    fc=np.zeros(h2.shape+(3,))
    for k,v in face.items(): fc[k2==k]=v
    scr=lambda r,hh:(r*tilt+top-hh*zs)
    R=np.arange(rows)[:,None]
    for r in range(h2.shape[0]): # fundo -> frente: a linha r pinta do seu topo até o chão
        y0=scr(r,h2[r]);vis=k2[r]!=3
        y2=scr(r,np.full_like(h2[r],base-60));nxt=h2[min(r+1,h2.shape[0]-1)]
        yT=np.floor(y0).astype(int);yB=np.ceil(np.minimum(y2,rows-1)).astype(int)
        lo=yT.min();hi=int(min(rows,yB.max()+1))
        rr=R[lo:hi];mask=vis[None,:]&(rr>=yT[None])&(rr<=yB[None]);topm=rr<=yT[None]+1
        shade=np.clip(1-(rr-yT[None])/(150*zs)*.35,.6,1)
        px=np.where(topm[...,None],col[r][None],fc[r][None]*shade[...,None])
        seg=img[lo:hi];seg[mask]=np.concatenate([px,np.full(px.shape[:2]+(1,),255.)],2)[mask]
    im=Image.fromarray(np.clip(img,0,255).astype(np.uint8),'RGBA');bb=im.getbbox();im=im.crop(bb);sc=sc or width/im.width;im=im.resize((int(im.width*sc),int(im.height*sc)),Image.LANCZOS)
    if out: im.save(out+'.webp',quality=82,method=5)
    def proj(wx,wy,wz=None):
        gx,gy=(wx-G['x0'])/S-cx,(G['y1']-wy)/S-cy;X_=gx*ca-gy*sa;Y_=gx*sa+gy*ca
        if wz is None: wz=float(h[int(np.clip(gy+cy,0,H-1)),int(np.clip(gx+cx,0,W-1))])
        return [round(((X_+RW/2)*ss-bb[0])*sc,1),round((((Y_+RH/2)*ss)*tilt+top-wz*zs-bb[1])*sc,1)]
    proj.sc=sc;return im,proj,G
SAND=dict(floorLo='#d9bb86',floorHi='#f6e6c2',roof='#b98a5b',rim='#e0b483',face='#85593a',faceF='#8f6c43',box='#4f8a86',faceB='#2d5b58',site='#b5331d')
def sites(m):
    if m in NEW:
        A,P=load(m);ok=set(keep(A));o={}
        for i,a in enumerate(A):
            if i in ok and a['zone']: o.setdefault(a['zone'],[]).append(P[i].mean(0))
        # a área mais perto do centro: o meio da zona pode cair dentro de uma parede
        return {k:[float(x) for x in min(v,key=lambda p:np.linalg.norm(p-np.mean(v,0)))] for k,v in o.items()}
    c=json.load(open(R+f'callout-grid/{m}.json'));V=c['vocabulary'];o={}
    for k,v in c['cells'].items():
        o.setdefault(V[v[0]] if v[0]<len(V) else '?',[]).append([float(q) for q in k.split(',')]+[v[2]])
    return {k:[round(float(x),1) for x in np.average(np.array(v)[:,:3],axis=0,weights=np.array(v)[:,3])] for k,v in o.items()}
