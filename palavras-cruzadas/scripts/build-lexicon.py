"""Monta o lexico comum usado por generate-puzzles.mjs (nao vai para o repo, ~1 MB).
Obter: `npm pack dictionary-pt` (hunspell pt-BR), libhunspell (apt libhunspell-1.7-0) e `pip install wordfreq`.
Uso: python build-lexicon.py <pasta com index.aff/index.dic> <saida.json>
Une hunspell (validade) + wordfreq (familiaridade) + scripts/curadoria (listas revisadas a mao).
Saida: {"RESPOSTA": [grafia, zipf, classe]}, classe A=boa B=funcional V=verbo conjugado P=plural."""
import sys,re,json,glob,ctypes,unicodedata,pathlib
from wordfreq import top_n_list,zipf_frequency
dic,out=pathlib.Path(sys.argv[1]),sys.argv[2]
cur=pathlib.Path(__file__).parent/'curadoria'
H=ctypes.CDLL((glob.glob('/usr/lib/*/libhunspell-1.7.so*')+glob.glob('/opt/homebrew/lib/libhunspell-1.7*.dylib'))[0])
H.Hunspell_create.restype=ctypes.c_void_p; H.Hunspell_create.argtypes=[ctypes.c_char_p]*2
h=ctypes.c_void_p(H.Hunspell_create(str(dic/'index.aff').encode(),str(dic/'index.dic').encode()))
def spell(w): return H.Hunspell_spell(h,w.encode())!=0
def stems(w):
    p=ctypes.POINTER(ctypes.c_char_p)(); n=H.Hunspell_stem(h,ctypes.byref(p),w.encode())
    return {p[i].decode() for i in range(n)}-{w}
def norm(w): return ''.join(c for c in unicodedata.normalize('NFD',w) if not unicodedata.combining(c)).upper()
def lista(f): return [w for w in (cur/f).read_text().split()]
heads={l.strip().split('\t')[0].partition('/')[0] for l in open(dic/'index.dic',encoding='utf8')}
ban={norm(w.rstrip('-')) for w in lista('banidas.txt')}
for f in ('curtas-a.txt','curtas-b.txt','substantivos-verbo.txt'): ban|={norm(w[:-1]) for w in lista(f) if w.endswith('-')}
best={}
for w in top_n_list('pt',400000):
    n=norm(w)
    if not re.fullmatch('[A-Z]{3,13}',n): continue
    z=zipf_frequency(w,'pt')
    if z<2.6 or not spell(w): continue
    st=stems(w)
    sing=[s for s in (w[:-1],w[:-2] if w.endswith('es') else '') if w.endswith('s') and s and (s in st or s in heads)]
    if sing or (w.endswith(('ões','ães','ais','éis','óis','eis','is','ns')) and w not in heads and len(w)>4): c='P'
    elif w in heads or (w.endswith('a') and (w[:-1]+'o' in heads or w[:-1] in heads)): c='A'
    elif any(re.search('[aeiô]r$',s) for s in st): c='V'
    else: c='A'
    if n not in best or z>best[n][1]: best[n]=(w,z,c)
res={}
curtas={}
for f,c in (('verbos.txt','V'),('curtas-b.txt','B'),('curtas-a.txt','A')):
    for w in lista(f):
        if not w.endswith('-'): curtas[norm(w)]=(w,c)
func={norm(w) for w in lista('funcionais.txt')}
subst={norm(w):w for w in lista('substantivos-verbo.txt') if not w.endswith('-')}
for n,(w,z,c) in best.items():
    if n in ban: continue
    if len(n)<=4:
        if n not in curtas: continue
        g,c=curtas[n]
        if spell(g): w=g
    elif n in subst:
        c='A'
        if spell(subst[n]): w=subst[n]
    elif c=='V': continue
    elif c=='P' and z<3.5: continue
    if n in func: c='B'
    if len(n)>=9 and w.endswith('mente'): continue
    if len(n)<=4 and n.endswith('S') and n[:-1] in curtas and n not in('MES','GAS','TRES'): c='P'
    res[n]=[w,round(z,2),c]
for n,(g,c) in curtas.items():
    if n not in res and n not in ban and spell(g) and len(n)<=4: res[n]=[g,round(zipf_frequency(g,'pt'),2),c]
json.dump(dict(sorted(res.items())),open(out,'w'),ensure_ascii=False)
from collections import Counter
print(len(res)); k=Counter((len(n),v[2]) for n,v in res.items())
for i in range(3,14): print(i,{c:k[i,c] for c in 'ABVP'})
# Modo extra: confirma no hunspell todo "dicionario" de palavras-validas.json (python build-lexicon.py <dic> <saida> ja roda isto)
pv=cur.parent/'palavras-validas.json'
if pv.exists():
    reg=json.loads(pv.read_text())
    ruins=[r for r,e in reg.items() if e['tipo']=='dicionario' and not (spell(e['grafia']) and norm(e['grafia'])==r)]
    print('palavras-validas.json: dicionario confirmadas',sum(e['tipo']=='dicionario' for e in reg.values()),'reprovadas',ruins)
    sys.exit(1 if ruins else 0)
