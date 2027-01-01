"""Gera src/data/teams.json: 100 times reais. Elencos do ranking oficial da Valve (07/12/2026); ordem do top 10 pela HLTV (21/12/2026).
  python3 tools/teams.py <clone de ValveSoftware/counter-strike_regional_standings>"""
import re,sys,json,glob,os
B=sys.argv[1]+'/live/2026/';D='2026_12_07';HERE=os.path.dirname(os.path.abspath(__file__))+'/..'
HLTV=[('FURIA',1000,'FalleN yuurih YEKINDAR KSCERATO molodoy'),('MOUZ',575,'torzsi Spinx xertioN PR xelex'),('Spirit',520,'sh1ro magixx tN1R zont1x donk'),('Vitality',493,'apEX ropz ZywOo flameZ mezii'),('Natus Vincere',462,'Aleksib iM b1t w0nderful makazze'),('G2',306,'huNter- NertZ r1nkle HeavyGod MATYS'),('FUT',299,'SunPayus xfl0ud dem0n Krabeni dziugss'),('Aurora',299,'XANTARES woxic Jimpphat kyxsan Wicadia'),('BETBOOM',284,'Boombl4 zorte S1ren d1Ledez Magnojez'),('1win',281,'Ax1Le nafany BELCHONOKK fame ArtFr0st')]
def rows(f): return [[c.strip() for c in l.split('|')[1:6]] for l in open(B+f) if re.match(r'\| *\d+ ',l)]
reg={}
for r in('europe','americas','asia'):
    for x in rows(f'standings_{r}_{D}.md'): reg.setdefault((x[2],x[3]),r)
T=[];used=set()
for h,p,ro in HLTV: used|=set(ro.split())
hl={h[0]:h for h in HLTV};rest=[];cands=rows(f'standings_global_{D}.md')
for pos,pts,name,ro,_ in cands:
    R=reg[(name,ro)];pl=ro.split(', ')
    if name in hl:
        if not any(t['name']==name for t in T): T.append(dict(name=name,region=R,vrs=int(pts),hltv=hl[name][1],players=hl[name][2].split()))
        continue
    if name=='Astralis': pl.append('Anlelele') # a tabela traz 4; o quinto é o das últimas partidas do arquivo de detalhe
    if name.startswith('ex-') or len(pl)!=5 or used&set(pl): continue # mesmo elenco em dois registros
    used|=set(pl);rest.append(dict(name=name,region=R,vrs=int(pts),hltv=0,players=pl))
T.sort(key=lambda t:-t['hltv']);rest=rest[:100-len(T)];hi,lo=rest[0]['vrs'],rest[-1]['vrs']
for t in rest: t['hltv']=round(12+263*((t['vrs']-lo)/(hi-lo))**1.5)
T+=rest;tags=set()
TAG={'Natus Vincere':'NAVI','The MongolZ':'MGLZ','Ninjas in Pyjamas':'NIP','Vitality':'VIT','Spirit':'TS','100 Thieves':'100T','Virtus.pro':'VP','GamerLegion':'GL','Lynn Vision':'LVG','Inner Circle':'IC','Liquid':'TL','Falcons':'FLC','PARIVISION':'PARI','Astralis':'AST','Imperial':'IMP','paiN':'PAIN','Eternal Fire':'EF','BETBOOM':'BB'}
for i,t in enumerate(T):
    g=TAG.get(t['name']) or re.sub(r'[^A-Za-z0-9]','',t['name']).upper()[:4]
    while g in tags: g=g[:3]+str(len(tags)%10)
    tags.add(g);t['tag']=g;t['rank']=i+1
json.dump(T,open(HERE+'/src/data/teams.json','w'),ensure_ascii=False,separators=(',',':'));print(len(T),len({p for t in T for p in t['players']}),T[0],T[10],T[-1]);print({r:sum(t['region']==r for t in T) for r in('europe','americas','asia')})
print([t['name'] for t in T[:45]])
