"""Gera src/data/maps/<id>.json e public/maps/<id>{,_2d}.webp.
Entrada: $CS2_GEO com os pacotes npm @cs2dak/map-assets (MIT) e @cs2-toolkit/assets abertos em pastas.
  CS2_GEO=/caminho python3 tools/maps.py de_mirage
Cada nó é um grupo de áreas vizinhas do navmesh real (~130 unidades). A Cache não tem navmesh aqui: sai do radar, plana."""
import sys,json,heapq,glob,os,base64
from render import *
GEO=os.environ.get('CS2_GEO','.');HERE=os.path.dirname(os.path.abspath(__file__))+'/..'
def pal(a,b,c,d,e,f,g,h,i): return dict(floorLo=a,floorHi=b,roof=c,rim=d,face=e,faceF=f,box=g,faceB=h,site=i)
PAL=dict(de_mirage=dict(SAND),
 de_inferno=pal('#c9ab86','#f1dcc0','#b65f43','#dd8a68','#7a3b2a','#8a6446','#54743f','#33492a','#1c4f7a'),
 de_nuke=pal('#8fa2ad','#dbe5e8','#4d7e96','#86b6cb','#2e5264','#61737d','#e0a92f','#94690f','#c23a1c'),
 de_dust2=pal('#c9a566','#f4dca0','#a98246','#d9b06d','#6f5127','#8c6b38','#7a5a3c','#4b3522','#b5331d'),
 de_ancient=pal('#9fae8a','#dde2c4','#55704f','#8aa87d','#344a34','#66755a','#b0643c','#713d22','#a8301c'),
 de_anubis=pal('#8dbab8','#f3e6c8','#c49a62','#e9c48e','#83602f','#8a7a55','#3d6f8c','#234558','#b5331d'),
 de_overpass=pal('#a9b59c','#e6e6d2','#7f9a6a','#afc698','#4c6040','#6d7862','#3f6f94','#26465e','#b5331d'),
 de_cache=pal('#b9c0b4','#cfd6ca','#7d8a7a','#abb8a6','#4d584b','#6e786b','#c9892f','#835516','#b5331d'))
CACHE_ROUTES=[('maina','Main A','A',[(1000,455),(820,300),(560,200),(330,262)]),('meioa','Meio pro A','A',[(1000,455),(760,505),(560,500),(400,400),(330,262)]),('mainb','Main B','B',[(1000,455),(900,700),(640,860),(352,812)]),('meiob','Meio pro B','B',[(1000,455),(760,505),(560,500),(400,620),(352,812)])]
# id, nome na tela, bomb, callouts por onde passa
ROUTES=dict(
 de_mirage=[('ramp','Ramp','A','TSpawn TRamp BombsiteA'),('palace','Palace','A','TSpawn PalaceInterior BombsiteA'),('conector','Meio e conector','A','TSpawn TopofMid Connector BombsiteA'),('apps','Apartamentos','B','TSpawn House Apartments BombsiteB'),('short','Meio e short','B','TSpawn TopofMid Catwalk BombsiteB')],
 de_inferno=[('meio','Meio','A','TSpawn Middle TopofMid BombsiteA'),('apps','Apartamentos','A','TSpawn Apartments Balcony BombsiteA'),('arco','Arco','A','TSpawn Middle Arch Library BombsiteA'),('banana','Banana','B','TSpawn TRamp Banana BombsiteB')],
 de_nuke=[('hut','Hut','A','TSpawn Lobby Hut BombsiteA'),('squeaky','Squeaky','A','TSpawn Lobby Squeaky BombsiteA'),('fora','Fora e main','A','TSpawn Outside Garage BombsiteA'),('ramp','Ramp','B','TSpawn Lobby Trophy Ramp BombsiteB'),('secret','Secret','B','TSpawn Outside Secret BombsiteB')],
 de_dust2=[('longo','Longo','A','TSpawn OutsideLong LongDoors LongA BombsiteA'),('curto','Curto','A','TSpawn TopofMid Catwalk ShortStairs BombsiteA'),('tunel','Túnel','B','TSpawn OutsideTunnel UpperTunnel BombsiteB'),('meiob','Meio pro B','B','TSpawn TopofMid MidDoors BDoors BombsiteB')],
 de_ancient=[('main','Main A','A','TSpawn TSideUpper MainHall BombsiteA'),('donut','Donut','A','TSpawn Middle SideHall BombsiteA'),('ramp','Ramp B','B','TSpawn TSideLower Ramp BombsiteB'),('meiob','Meio pro B','B','TSpawn Middle TSideUpper SideEntrance BombsiteB')],
 de_anubis=[('main','Main A','A','TSpawn Main BombsiteA'),('meio','Meio e conector','A','TSpawn Bridge Middle Walkway BombsiteA'),('mainb','Main B','B','TSpawn OutsideLong Ruins BombsiteB'),('meiob','Meio pro B','B','TSpawn Bridge Middle PalaceInterior BombsiteB')],
 de_overpass=[('parque','Parque','A','TSpawn LowerPark UpperPark BombsiteA'),('banheiro','Banheiro','A','TSpawn Playground Restroom BombsiteA'),('canal','Monster','B','TSpawn Canal Pipe BombsiteB'),('obra','Obra','B','TSpawn Tunnels Construction BombsiteB')])
pxc=lambda x,y:(-2000+x*5.5,3250-y*5.5)
def cache():
    a=np.array(Image.open(glob.glob(GEO+'/cs2-toolkit_assets/package/files/maps/de_cache/*.png')[0]).convert('RGBA'));A=a[...,3]>140
    k=N.zoom(A.astype(float),5.5/S,order=1)>.5;k=np.pad(k,35);H,W=k.shape;w=N.binary_opening(k,iterations=1);l,n=N.label(w);w=l==np.bincount(l.ravel())[1:].argmax()+1
    w=N.binary_closing(w,iterations=2);l,n=N.label(~w);sz=np.bincount(l.ravel());box=(~w)&(sz[l]*64<150*190)
    return dict(x0=-2000-35*S,y1=3250+35*S,W=W,H=H,walk=w,near=np.zeros((H,W),np.float32),box=box,dist=N.distance_transform_edt(~w)*S)
def cluster(C,adj,ok,R):
    """sementes espaçadas por distância no chão; cada área vai para a semente mais próxima"""
    own={};seeds=[]
    D={i:1e18 for i in ok}
    order=sorted(ok,key=lambda i:-len(adj[i]))
    for s in order:
        if D[s]<R: continue
        k=len(seeds);seeds.append(s);h=[(0,s)];D[s]=0;own[s]=k
        while h:
            d,u=heapq.heappop(h)
            if d>D[u]: continue
            for v in adj[u]:
                e=d+np.linalg.norm(C[v]-C[u])
                if e<D[v] and e<R*1.6: D[v]=e;own[v]=k;heapq.heappush(h,(e,v))
    for i in ok:
        if i not in own: own[i]=len(seeds);seeds.append(i)
    return seeds,own
def layers(A,P,ids,G):
    W,H=G['W'],G['H'];L=np.full((4,H,W),np.nan,np.float32)
    for i in sorted(ids,key=lambda i:P[i][:,2].mean()):
        p=P[i];im=Image.new('L',(W,H));ImageDraw.Draw(im).polygon([((q[0]-G['x0'])/S,(G['y1']-q[1])/S) for q in p],fill=1,outline=1)
        k=N.binary_dilation(np.array(im)>0,iterations=2);z=p[:,2].mean()
        for l in range(4):
            free=k&(np.isnan(L[l])|(abs(L[l]-z)<70));L[l][free]=np.where(np.isnan(L[l][free]),z,np.maximum(L[l][free],z));k&=~free
            if not k.any(): break
    return L
def sight(X,L,G):
    n=len(X);bits=np.zeros((n,n),bool)
    for i in range(n):
        d=X[i+1:]-X[i]
        if not len(d): break
        m=int(np.linalg.norm(d[:,:2],axis=1).max()/12)+2;t=np.linspace(0,1,m)[None,:,None];p=X[i]+d[:,None]*t
        gx=np.clip(((p[...,0]-G['x0'])/S).astype(int),0,G['W']-1);gy=np.clip(((G['y1']-p[...,1])/S).astype(int),0,G['H']-1)
        z=L[:,gy,gx];eye=p[...,2][None]+62
        under=((z<eye)&(z>eye-520)).any(0);slab=((z>eye-22)&(z<eye+70)).any(0)
        bits[i,i+1:]=(under&~slab).all(1)
    return bits|bits.T|np.eye(n,dtype=bool)
def walk(X,L,G,R):
    o=set()
    for i in range(len(X)):
        for j in np.nonzero((np.linalg.norm((X-X[i])[:,:2],axis=1)<R)&(abs(X[:,2]-X[i,2])<130))[0]:
            if j==i: continue
            d=X[j]-X[i];k=int(np.linalg.norm(d[:2])/S)+2;q=X[i]+d*np.linspace(0,1,k)[:,None]
            gx=((q[:,0]-G['x0'])/S).astype(int);gy=((G['y1']-q[:,1])/S).astype(int);z=L[:,gy,gx]
            if (np.nanmin(np.where(np.isnan(z),9e9,abs(z-q[:,2])),axis=0)<34).all(): o.add((i,int(j)))
    return o
def main(m):
    flat=m=='de_cache';p=PAL[m]
    if flat:
        G=cache();g=20 # malha regular sobre o radar
        pts=[];ix={}
        for gy in range(0,G['H'],g):
            for gx in range(0,G['W'],g):
                c=G['walk'][gy:gy+g,gx:gx+g]
                if c.mean()>.3:
                    yy,xx=np.nonzero(c);k=np.argmin((yy-g/2)**2+(xx-g/2)**2);ix[gx//g,gy//g]=len(pts);pts.append([G['x0']+(gx+xx[k])*S,G['y1']-(gy+yy[k])*S,0])
        X=np.array(pts,float);L=np.where(N.binary_dilation(G['walk'],iterations=1),0,np.nan)[None].astype(np.float32);see=sight(X,L,G);E=set()
        for (a,b),i in ix.items():
            for dx in(-1,0,1):
                for dy in(-1,0,1):
                    j=ix.get((a+dx,b+dy))
                    if j is not None and j!=i and see[i,j]: E.add((i,j))
        names=['']*len(X);site=dict(A=(*pxc(330,262),0),B=(*pxc(352,812),0));spawn=dict(T=(*pxc(1000,455),0),CT=(*pxc(165,520),0))
        routes=[(r,t_,s,[(*pxc(*q),0) for q in w]) for r,t_,s,w in CACHE_ROUTES]
    else:
        A,P=load(m);C=np.array([q.mean(0) for q in P]);ok=set(keep(A));ids={a['id']:i for i,a in enumerate(A)}
        adj=[[ids[x] for x in a['neighbors'] if x in ids and ids[x] in ok] for a in A];G=grid(m);s=sites(m)
        seeds,own=cluster(C,adj,ok,135);grp=[[] for _ in seeds]
        for i,k in own.items(): grp[k].append(i)
        ar=[abs(np.cross(q[1]-q[0],q[-1]-q[0])[2])+1 for q in P];X=[]
        for gr in grp:
            c=np.average(C[gr],axis=0,weights=[ar[i] for i in gr]);X.append(C[min(gr,key=lambda i:np.linalg.norm(C[i]-c))])
        X=np.array(X);E={(own[i],own[j]) for i in ok for j in adj[i] if own[i]!=own[j]}
        L=layers(A,P,ok,G);see=sight(X,L,G)
        g=json.load(open(R+f'callout-grid/{m}.json'));cz=np.array([[float(v) for v in k.split(',')] for k in g['cells']]);cv=[g['vocabulary'][v[0]] for v in g['cells'].values()]
        # rótulo = callout da célula mais próxima; coordenadas do grid são do mundo (mesma conta de sites())
        names=[cv[int(np.argmin((((cz-x)*[1,1,1.5])**2).sum(1)))] for x in X]
        site=dict(A=s['BombsiteA'],B=s['BombsiteB']);spawn=dict(T=s['TSpawn'],CT=s.get('CTSpawn') or (s.get('BackofA') if m=='de_overpass' else s['BombsiteA']))
        for _,_,_,w in ROUTES[m]:
            for z in w.split():
                if z not in s: print('SEM CALLOUT',m,z)
        routes=[(r,t_,b,[s[z] for z in w.split() if z in s]) for r,t_,b,w in ROUTES[m]]
    # atalhos: pares próximos com chão contínuo em linha reta, para a corrida não fazer zigue-zague
    E|=walk(X,L,G,420)
    n=len(X);out=[[] for _ in range(n)]
    for i,j in E: out[i].append((float(np.linalg.norm(X[j]-X[i])),j))
    def dij(s,rev=False):
        D=np.full(n,1e9);pr=np.full(n,-1);D[s]=0;h=[(0,s)]
        while h:
            d,u=heapq.heappop(h)
            if d>D[u]: continue
            for w,v in out[u]:
                if d+w<D[v]: D[v]=d+w;pr[v]=u;heapq.heappush(h,(d+w,v))
        return D,pr
    near=lambda q:int(np.argmin((((X-np.array(q))*[1,1,2])**2).sum(1)))
    # só fica o que liga com a base T nos dois sentidos
    DA=[dij(i)[0] for i in range(n)];t=near(spawn['T']);good=[i for i in range(n) if DA[t][i]<1e8 and DA[i][t]<1e8];re={o:k for k,o in enumerate(good)}
    X=X[good];see=see[np.ix_(good,good)];E=sorted((re[i],re[j]) for i,j in E if i in re and j in re);names=[names[i] for i in good];n=len(X);out=[[] for _ in range(n)]
    for i,j in E: out[i].append((float(np.linalg.norm(X[j]-X[i])),j))
    near=lambda q:int(np.argmin((((X-np.array(q))*[1,1,2])**2).sum(1)));sp={};sn={}
    for k in('T','CT'): D,_=dij(near(spawn[k]));sp[k]=[int(i) for i in np.argsort(D)[:5]]
    for k in('A','B'): D,_=dij(near(site[k]));sn[k]=[int(i) for i in np.argsort(D) if D[i]<330]
    rt=[]
    for r,nome,s_,w in routes:
        pth=[sp['T'][0]]
        for q in w[1:]:
            b=near(q);D,pr=dij(pth[-1])
            if D[b]>1e8: break
            seg=[b]
            while seg[-1]!=pth[-1]: seg.append(int(pr[seg[-1]]))
            pth+=seg[::-1][1:]
        # corta voltas: quando um nó se repete, tira o laço
        o=[]
        for q in pth:
            if q in o: o=o[:o.index(q)+1]
            else: o.append(q)
        rt.append(dict(id=r,name=nome,site=s_,path=o,len=round(float(sum(np.linalg.norm(X[b]-X[a]) for a,b in zip(o,o[1:]))))))
    # posições de defesa: veem o fim das rotas do bomb, são pouco expostas e ficam perto
    hold={};expo=see.sum(1)
    for k in('A','B'):
        D=np.array([dij(i)[0][near(site[k])] for i in range(n)]);H=[]
        tail=[x for r in rt if r['site']==k for x in r['path'][len(r['path'])//2:]]
        score=see[:,tail].sum(1)/max(1,len(tail))-expo/n*.9-np.maximum(0,D-500)/2500;score[D>1500]=-9
        for i in np.argsort(-score):
            if all(np.linalg.norm(X[i]-X[j])>230 for j in H): H.append(int(i))
            if len(H)==10: break
        hold[k]=H
    zoneN=sorted(set(names));im=[]
    for k in('A','B'): p.setdefault('sites',[]).append((site[k][0],site[k][1],110))
    for suf,kw in(('',{}),('_2d',dict(rot=0,tilt=1))):
        pic,pj,_=render(m,HERE+'/public/maps/'+m+suf,p,width=1400,G=G,**kw)
        o=np.array(pj(0,0,0));m_=[[(pj(4000,0,0)[i]-o[i])/4000,(pj(0,4000,0)[i]-o[i])/4000,(pj(0,0,1000)[i]-o[i])/1000,o[i]] for i in(0,1)]
        im.append(dict(w=pic.width,h=pic.height,m=[[round(float(v),6) for v in q] for q in m_]))
    b=np.packbits(see.ravel());J=dict(id=m,flat=flat,zones=zoneN,nodes=[[round(float(v)) for v in x]+[zoneN.index(z)] for x,z in zip(X,names)],edges=[v for e in E for v in e],los=base64.b64encode(b.tobytes()).decode(),site={k:near(site[k]) for k in site},siteNodes=sn,spawn=sp,routes=rt,hold=hold,img3=im[0],img2=im[1])
    f=HERE+f'/src/data/maps/{m}.json';json.dump(J,open(f,'w'),separators=(',',':'));print(m,'nós',n,'arestas',len(E),'visão %.1f%%'%(see.mean()*100),os.path.getsize(f)//1024,'KB',[(r['id'],r['site'],round(r['len']/250,1)) for r in rt])
main(sys.argv[1])
