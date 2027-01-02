"""Logos e nascimentos. Uso: python3 -I tools/people.py <stickers.json> <lista de arquivos do repo de logos>
stickers.json: github.com/ByMykel/CSGO-API (MIT), dados do próprio CS2. Lista: git ls-tree -r --name-only de lootmarket/esport-team-logos.
Só grava endereços: nenhuma imagem entra no repo."""
import json, re, sys, unicodedata
from pathlib import Path
D = Path(__file__).resolve().parent.parent / 'src/data'
K = json.load(open(sys.argv[1])); paths = set(Path(sys.argv[2]).read_text().split('\n')); T = json.load(open(D / 'teams.json'))
slug = lambda s: re.sub(r'[^a-z0-9.]+', '-', unicodedata.normalize('NFD', s).encode('ascii', 'ignore').decode().lower()).strip('-')
cdn = lambda repo, ref, p: f'https://cdn.jsdelivr.net/gh/{repo}@{ref}/{p}'
# sticker liso mais novo de cada time
st = {}
for s in K:
    m = re.match(r'Sticker \| ([^()]+?) \| ', s['name'])
    if m and s.get('type') == 'Team' and s.get('image'): st[m[1].strip().lower()] = s
FILE = {'FORZE Reload': 'forze'}
logo = {}
for t in T:
    # primeiro o logo limpo; o sticker do Major traz a moldura do torneio
    n = t['name']; b = FILE.get(n, slug(n)); p = next((q for v in (b, 'team-' + b, b + '-esports', b + '-gaming', b + '-clan') if (q := f'csgo/{v}/{v}-logo.png') in paths), None)
    s = next((st[k] for k in (n.lower(), 'team ' + n.lower(), n.lower() + ' esports', n.lower() + ' gaming') if k in st), None)
    if p: logo[n] = cdn('lootmarket/esport-team-logos', 'master', p)
    elif s:
        m = re.match(r'https://raw\.githubusercontent\.com/([^/]+/[^/]+)/([^/]+)/(.+)$', s['image']); logo[n] = cdn(m[1], m[2], m[3]) if m else s['image']
# o autógrafo mais novo de cada nick; sem data válida nele, não vale usar o de um xará antigo
last = {}
for x in sorted((x for x in K if x.get('player') and x.get('tournament')), key=lambda x: x['tournament']['id']): last[str(x['player']['name'])] = x
team = {n: t['name'] for t in T for n in t['players']}; out = {}
for n in sorted(team.keys() & last.keys()):
    p = last[n]['player']; y = str(p.get('dob') or '')[:4]; g = p.get('geo') or ''
    if y > '1980': out[n] = [int(y), 'BA' if g == 'BH' else g if len(g) == 2 else '']  # a Valve grava a Bósnia como BH
    if last[n]['tournament']['id'] < 24 and y > '1980': print('conferir:', n, team[n], '<-', last[n]['team']['name'], last[n]['tournament']['name'], out[n])
(D / 'logos.json').write_text(json.dumps(logo, ensure_ascii=False, indent=0) + '\n'); (D / 'births.json').write_text(json.dumps(out, ensure_ascii=False).replace('], ', '],\n') + '\n')
print(len(logo), 'logos;', len(out), 'nascimentos;', 'sem logo:', [t['name'] for t in T if t['name'] not in logo])
known = {l.split(',')[0]: l.split(',') for l in (D / 'known.csv').read_text().split('\n') if l and l[0] != '#'}
print('divergem do known.csv:', [(n, known[n][2], out[n][0], known[n][1], out[n][1]) for n in out if n in known and (int(known[n][2]) != out[n][0])])
