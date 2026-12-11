"""Збирає static/art/*.svg і static/exercises.json з tools/exercises.txt.
Джерела (CC BY-SA 4.0): Everkinetic, Workout Guide, Open Exercise Art. Використання: build_art.py <тека з ek, wg, oea, fixed>; товщину й межі (tools/ink.json) перед цим рахує measure.mjs з виводу build_art.py <тека> raw.json --raw"""
import json, re, sys, pathlib
ROOT = pathlib.Path(__file__).parent.parent
SRC = pathlib.Path(sys.argv[1])
INK = '#15171d'
REL = .0092  # товщина лінії відносно розміру малюнка, одна для всіх
T = REL * 290
def P(d, w=8): return f'<path fill="none" stroke="{INK}" stroke-width="{T * 2 if w >= 10 else T:.2f}" stroke-linecap="round" stroke-linejoin="round" d="{d}"/>'

def man(head, *limbs):
    return '{' + ' '.join('M' + ' L'.join(f'{x} {y}' for x, y in l) for l in limbs) + f'|{head[0]}|{head[1]}' + '}'
STACK = P('M240 40 V250 M288 40 V250 M240 40 H288 M226 250 H298') + ''.join(P(f'M247 {y} H281', 9) for y in range(130, 240, 15)) + P('M264 40 V125', 4)
def backext(tx, hx, px, py):
    return P(f'M112 186 L{px} {py} M60 250 H226 M112 206 V250', 7) + P('M78 208 H150', 12) + P('M172 240 H214', 9) + man((hx, 74), [(112, 186), (tx, 108)], [(112, 186), (172, 182), (182, 234)]) + f'<circle cx="{px}" cy="{py}" r="13" fill="none" stroke="#15171d" stroke-width="{T:.2f}"/>' + STACK
def crunchm(sh, head, hand, piv):
    return P(f'M{piv[0]} {piv[1]} L{hand[0]} {hand[1]} M60 250 H226 M112 206 V250 M70 208 V110', 7) + P('M78 208 H150', 12) + man(head, [(112, 186), sh, ], [sh, hand], [(112, 186), (172, 182), (182, 234)]) + STACK
def rot(d):
    c = 150
    return P('M%d 34 q%d -22 %d 0 M%d 34 l%d -12 M%d 34 l%d 6' % (c - 40*d, 40*d, 80*d, c + 40*d, -4*d, c + 40*d, -16*d), 6) + man((c + 8*d, 78), [(c, 182), (c + 4*d, 112)], [(c + 4*d, 112), (c + 62*d, 128), (c + 74*d, 160)], [(c + 4*d, 112), (c - 30*d, 132), (c + 18*d, 158)], [(c - 20, 186), (c - 46, 206), (c - 46, 246)], [(c + 20, 186), (c + 46, 206), (c + 46, 246)]) + P('M%d 170 H%d M150 206 V256 M100 256 H200' % (c + 8*d, c + 90*d), 7) + P('M112 204 H188', 12)
def recumbent(k1, f1, k2, f2):
    return P('M20 254 H280 M86 204 V254 M206 190 V254 M206 190 L232 84 M222 84 H250', 8) + P('M54 112 L80 198 H126', 12) + P('M182 190 a24 24 0 1 0 48 0 a24 24 0 1 0 -48 0', 6) + man((78, 76), [(92, 182), (78, 112)], [(78, 112), (110, 150), (146, 138)], [(92, 182), k1, f1], [(92, 182), k2, f2])
OWN = {
 'sandbag': [P('M50 %d q-10 -50 30 -56 h140 q40 6 30 56 q10 50 -30 56 h-140 q-40 -6 -30 -56z M100 %d v112 M200 %d v112 M120 %d q30 -30 60 0 M125 %d h50' % (y, y-56, y-56, y-28, y+8)) for y in (170, 150)],
 'roller': [P('M30 240 H290', 6) + f'<circle cx="{x}" cy="208" r="26" fill="none" stroke="#15171d" stroke-width="{T:.2f}"/><circle cx="{x}" cy="208" r="9" fill="none" stroke="#15171d" stroke-width="{T:.2f}"/>' + man((64 + d, 128), [(78 + d, 158), (170 + d, 168)], [(78 + d, 158), (66 + d, 224)], [(170 + d, 168), (222 + d, 176), (274, 224)]) for x, d in ((150, 0), (180, 10))],
 'armtable': [P('M30 130 H270 M30 146 H270 M64 146 V250 M236 146 V250', 8) + P('M70 130 h50 M180 130 h50', 14) + man((62, 50), [(62, 72), (62, 120)], [(62, 78), (104, 120), (x, 88)]) + man((238, 50), [(238, 72), (238, 120)], [(238, 78), (196, 120), (x, 88)]) for x in (140, 160)],
 'frame': [P('M50 240 H250 M70 240 V150 H230 V240 M70 180 H230 M110 240 l-20 14 M190 240 l20 14') + P('M90 %d h120 a14 14 0 0 1 0 28 h-120 a14 14 0 0 1 0 -28z M100 %d v-14 M200 %d v-14' % (y, y+42, y+42)) for y in (104, 100)],
 'backext': [backext(146, 166, 118, 118), backext(84, 70, 54, 124)],
 'crunchm': [crunchm((106, 112), (106, 74), (84, 62), (70, 110)), crunchm((152, 128), (174, 98), (154, 70), (70, 110))],
 'rotation': [rot(-1), rot(1)],
 'recumbent': [recumbent((150, 132), (190, 168), (148, 176), (214, 210)), recumbent((158, 162), (222, 176), (140, 140), (190, 208))],
}

def outline(s):
    """Людина з палиць стає контуром, а меблі за нею не просвічують."""
    men = re.findall(r'\{([^|{}]+)\|(\d+)\|(\d+)\}', s); s = re.sub(r'\{[^{}]*\}', '', s)
    if not men: return s
    sil = lambda cut, c: ''.join(f'<path fill="none" stroke="{c}" stroke-width="{21 - cut * 2:.2f}" stroke-linecap="round" stroke-linejoin="round" d="{d}"/><circle cx="{x}" cy="{y}" r="{17 - cut:.2f}" fill="{c}"/>' for d, x, y in men)
    box = 'maskUnits="userSpaceOnUse" x="0" y="0" width="320" height="290"'
    full = '<rect width="320" height="290" fill="#fff"/>'
    return (f'<mask id="f" {box}>{full}{sil(0, "#000")}</mask><mask id="m" {box}>{sil(0, "#fff")}{sil(T, "#000")}</mask>'
            f'<g mask="url(#f)">{s}</g><rect width="320" height="290" fill="{INK}" mask="url(#m)"/>')
# домальоване поверх чужих малюнків. LW: товщина лінії в одиницях малюнка
def Q(d, w=1): return f'<path fill="none" stroke="{INK}" stroke-width="LW{w}" stroke-linecap="round" stroke-linejoin="round" d="{d}"/>'
def circ(x, y, r): return f'M{x - r} {y}a{r} {r} 0 1 0 {2 * r} 0a{r} {r} 0 1 0 {-2 * r} 0z'
def rect(x, y, w, h): return f'M{x} {y}h{w}v{h}h{-w}z'
def without(body, d): return f'<clipPath id="c"><path clip-rule="evenodd" d="M-900 -900H2400V2400H-900z{d}"/></clipPath><g clip-path="url(#c)">{body}</g>'
def only(body, d, i='k'): return f'<clipPath id="{i}"><path d="{d}"/></clipPath><g clip-path="url(#{i})">{body}</g>'
def disc(body, x, y, r, cut=''): return without(body, circ(x, y, r) + cut) + Q(circ(x, y, r)) + Q(circ(x, y, r * .62)) + Q(circ(x, y, r * .14))
def poly(*p): return 'M' + 'L'.join(f'{x} {y}' for x, y in p) + 'z'
EXTRA = {
 'gravdips': lambda b, j: b + (lambda y: Q(f'M18 {y} H128 V{y + 7} H18z M128 {y + 4} H146 M146 60 V284 M40 284 H156'))((265, 229)[j]),
 'chestplates': lambda b, j: disc(b, *((150, 112), (125, 112))[j], 21),
 'shoulderplates': lambda b, j: disc(b, 418, 245, 46, rect(334, 245, 36, 140)),
 'pullplates': lambda b, j: disc(b, 372, 130, 44, rect(290, 275, 46, 150)),
 'upright': lambda b, j: f'<g transform="rotate(40 256 256)">{b}</g>',
 'bag': lambda b, j: (lambda y, x, h: without(b, rect(x, y, 150, 76) + rect(x + 34, h[0], 64, h[1])) + Q(f'M{x + 22} {y} h106 q22 0 22 22 v32 q0 22 -22 22 h-106 q-22 0 -22 -22 v-32 q0 -22 22 -22z M{x + 55} {y + 22} q20 -14 40 0'))(*((108, 173, (93, 100)), (152, 180, (128, 126)))[j]),
 'curve': lambda b, j: only(b, (poly((80, 0), (345, 0), (345, 168), (262, 205), (262, 250), (322, 250), (322, 422), (245, 422), (245, 365), (80, 365)), poly((80, 0), (345, 0), (345, 168), (262, 205), (262, 250), (310, 250), (310, 362), (80, 365)))[j]) + Q('M60 385 Q240 470 430 355 V378 Q240 496 60 408z M110 428 V470 M390 400 V470 M70 470 H430 M412 360 L392 215 H350'),
 'swing': lambda b, j: b if j == 0 else only(b, 'M-100 -100H712V1200H-100z') + f'<g transform="rotate(-5 780 0)">{only(b, "M712 -100H1100V1200H712z", "k2")}</g>',
 'ladder': lambda b, j: f'<g transform="translate({j * 737} 0) scale({1 - 2 * j} 1)">{b}</g>' + Q('M20 40 L150 -140 M717 40 L587 -140 M85 -50 H652 M150 -140 H587 M20 40 H717'),
 'rungs': lambda b, j: b + ''.join(Q(f'M70 {y} H440', .5) for y in range(70, 500, 48)),
}
TWICE = {'swing', 'ladder'}  # один кадр, другий робимо самі
# [(малюнок без домальованого, домалювати)], тут же товщина чужих ліній
def src_file(name):  # fixed: вичищені кадри, їх робить tools/fix_dirty.mjs
    f = SRC / 'fixed' / name.split('/')[1]
    return f if f.exists() else SRC / name
def frames(spec):
    t = spec.split(':'); more = t[-1] if t[-1] in EXTRA else None
    if t[0] == 'own': return [outline(x) for x in OWN[t[1]]], '14 24 290 240', None
    if t[0] == 'ek':
        out = []
        for k in ('relaxation', 'tension'):
            s = (SRC / f'ek/{t[1]}-{k}.svg').read_text()
            vb = re.search(r'viewBox="([^"]+)"', s).group(1)
            g = re.findall(r'<g fill="#333[^>]*>(.*?)</g>', s, re.S)
            ps = [p for x in g for p in re.findall(r'<path[^>]*>', x)] + re.findall(r'<path[^>]*fill="#3[^>]*>', s)
            out.append(f'<path d="{"".join(re.search(r" d=.([^>]+?)[\"\x27]", p).group(1) for p in ps)}"/>')
    elif t[0] == 'oea':
        s = (SRC / f'oea/{t[1]}.svg').read_text()
        vb = re.search(r'viewBox="([^"]+)"', s).group(1)
        out = [''.join(f'<path{"".join(re.findall(r" (?:d|transform)=.[^>]*?[\"\x27]", p))}/>' for p in re.findall(r'<path[^>]*/>', s))]
        if more in TWICE: out *= 2
    else:
        out, vb = [], '0 0 512 512'
        for n in t[2].split(','):
            out.append('<path d="' + ''.join(re.findall(r' d="([^"]+)"', src_file(f'wg/{t[1]}-{n}.svg').read_text())) + '"/>')
    return out, vb, more
def even(path, have, want, vb):
    """Лінії чужого малюнка стають потрібної товщини: тонші обводимо, товщі підрізаємо маскою."""
    rule = 'evenodd' if 'ek' != path[1] else 'nonzero'
    d = path[0].replace('<path ', f'<path fill-rule="{rule}" ')
    k = want - have
    if k >= 0: return f'<g fill="{INK}" stroke="{INK}" stroke-width="{k:.3f}" stroke-linejoin="round">{d}</g>'
    x, y, w, h = map(float, vb.split()); r = f'x="{x - w}" y="{y - h}" width="{3 * w}" height="{3 * h}"'
    return f'<mask id="t" maskUnits="userSpaceOnUse" {r}><g fill="#fff" stroke="#000" stroke-width="{-k:.3f}">{d}</g></mask><rect {r} fill="{INK}" mask="url(#t)"/>'

ART = ROOT / 'app/static/art'
INK_FILE = ROOT / 'tools/ink.json'  # товщина ліній і межі малюнків, рахує tools/measure.mjs
RAW = '--raw' in sys.argv
ink = {} if RAW else json.loads(INK_FILE.read_text())
raw = {}
if not RAW:
    for old in ART.glob('*.svg'): old.unlink()
how = dict(l.split('|', 1) for l in (ROOT / 'tools/how.txt').read_text().splitlines() if '|' in l)
load = {}
for l in (ROOT / 'tools/load.txt').read_text().splitlines():
    if l[0] != '#':
        place, ids = l.split('|')
        for i in ids.split(): load.setdefault(i, []).append(place)
ex = []
for line in (ROOT / 'tools/exercises.txt').read_text().splitlines():
    if not line or line[0] == '#': continue
    i, n, nos, g, k, st, step, mus, art = line.split('|')
    back = art.endswith(':r')
    spec = art.removesuffix(':r')
    fs, vb, more = frames(spec)
    src = spec.split(':')[0]
    if back: fs = fs[::-1]
    if RAW:
        raw[i] = dict(vb=vb, src=src, base=fs, full=[EXTRA[more](f, j) if more else f for j, f in enumerate(fs)])
    else:
        m = ink[i]; box = m['box']
        size = max(box[2], box[3]); lw = REL * size
        for j, f in enumerate(fs):
            if src != 'own': f = even((f, src), m['have'][j], lw, vb)
            if more: f = EXTRA[more](f, j)
            f = re.sub(r'LW([\d.]+)', lambda x: f'{lw * float(x.group(1)):.3f}', f)
            (ART / f'{i}-{j}.svg').write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{" ".join(f"{v:.2f}" for v in box)}">{f}</svg>')
    need = [[int(x) for x in alt.split('+')] for alt in nos.replace('?', '').split(',') if alt]
    ex.append(dict(id=i, name=n, need=need, unsure='?' in nos, group=g, kind=k, start=float(st), step=float(step), muscles=mus, how=how[i], load=load.pop(i, []), still=len(fs) == 1))
if RAW:
    pathlib.Path(sys.argv[2]).write_text(json.dumps(raw)); sys.exit()
assert not load, load  # невідомі id
dump = lambda rows: '[\n' + ',\n'.join(json.dumps(e, ensure_ascii=False) for e in rows) + '\n]\n'
(ROOT / 'app/static/exercises.json').write_text(dump(ex))
eq = []
for l in (ROOT / 'trenazhery.md').read_text().splitlines():
    c = [x.strip() for x in l.strip('|').split('|')]
    if c[0].isdigit(): eq.append(dict(no=int(c[0]), name=c[2], group=c[1], unsure='(?)' in c[4]))
(ROOT / 'app/static/equipment.json').write_text(dump(eq))
missing = {e['no'] for e in eq} - {n for e in ex for a in e['need'] for n in a}
print(len(ex), 'вправ,', len(eq), 'тренажерів; без вправ:', sorted(missing))
import subprocess; subprocess.run([sys.executable, '-I', str(ROOT / 'tools/build_muscles.py')], check=True)
