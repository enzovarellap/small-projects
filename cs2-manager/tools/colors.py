"""Cor principal de cada logo de src/data/logos.json → src/data/colors.json. Precisa de Pillow e rede. Uso: python3 -I tools/colors.py"""
import colorsys, io, json, urllib.request
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from PIL import Image
D = Path(__file__).resolve().parent.parent / 'src/data'
def main(item):
    name, url = item
    im = Image.open(io.BytesIO(urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'}), timeout=30).read())).convert('RGBA'); im.thumbnail((96, 96))
    px = [(r, g, b) for r, g, b, a in im.getdata() if a > 128]; vivid = Counter(); light = 0
    for c in px:
        h, s, v = colorsys.rgb_to_hsv(*(x / 255 for x in c)); light += v > .6
        if s > .45 and v > .35: vivid[int(h * 24)] += 1
    # sem cor que conte, é logo preto ou branco
    if not vivid or sum(vivid.values()) < .08 * len(px): return name, '#e6eef1' if light * 2 > len(px) else '#3d4650'
    k = vivid.most_common(1)[0][0]; L = [c for c in px if (t := colorsys.rgb_to_hsv(*(x / 255 for x in c)))[1] > .45 and t[2] > .35 and int(t[0] * 24) == k]
    return name, '#%02x%02x%02x' % tuple(sorted(c[i] for c in L)[len(L) // 2] for i in range(3))
with ThreadPoolExecutor(8) as ex: out = dict(ex.map(main, json.loads((D / 'logos.json').read_text()).items()))
(D / 'colors.json').write_text(json.dumps(out, ensure_ascii=False, indent=0) + '\n'); print(len(out), {k: out[k] for k in ('Falcons', 'Vitality', 'FURIA', 'MOUZ', 'Spirit', 'Astralis', 'G2', 'MIBR')})
