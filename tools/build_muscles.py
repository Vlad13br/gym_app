"""М'язи вправ і силует тіла: дописує main/help/muscles у static/exercises.json і збирає static/body.json.
Контури тіла: react-muscle-highlighter (MIT, tools/body-src), груди, дельти, біцепс, трапеції та широкі порізано на частини тут."""
import json, pathlib
ROOT = pathlib.Path(__file__).parent.parent
STATIC = ROOT / 'app/static'
rows = lambda f: [l.split('|') for l in (ROOT / 'tools' / f).read_text().splitlines() if l and l[0] != '#']
muscles = [dict(id=i, name=n, group=g, set=s, need=int(k)) for i, n, g, s, k in rows('muscles.txt')]
NAME = {m['id']: m['name'] for m in muscles}

of = {}
for ids, main, help_ in rows('ex_muscles.txt'):
    main, help_ = main.split(), help_.split()
    assert not (set(main) | set(help_)) - set(NAME) and not set(main) & set(help_), ids
    for i in ids.split():
        assert i not in of, i
        of[i] = main, help_
ex = json.loads((STATIC / 'exercises.json').read_text())
for e in ex:
    e['main'], e['help'] = of.pop(e['id'], ([], []))
    if e['main'] or e['help']: e['muscles'] = ', '.join(NAME[m] for m in e['main'] + e['help'])
    elif e['kind'] != 'c': print('без м\'язів:', e['name'])
assert not of, of
dump = lambda r: '[\n' + ',\n'.join(json.dumps(e, ensure_ascii=False) for e in r) + '\n]\n'
(STATIC / 'exercises.json').write_text(dump(ex))

# (вигляд, контур, номер) -> м'яз або [(м'яз, багатокутник у частках меж лівого контуру)]
box = lambda y0, y1: [(0, y0), (1, y0), (1, y1), (0, y1)]
CUT = {
    ('f', 'chest'): [('ch-up', [(0, 0), (1, 0), (1, .33), (0, .4)]), ('ch-mid', [(0, .43), (1, .36), (1, .67), (0, .62)]), ('ch-low', [(0, .65), (1, .7), (1, 1), (0, 1)])],
    ('f', 'deltoids'): [('d-mid', [(0, 0), (.52, 0), (.34, 1), (0, 1)]), ('d-front', [(.56, 0), (1, 0), (1, 1), (.38, 1)])],
    ('f', 'biceps'): [('bi-long', [(0, 0), (.62, 0), (.4, .72), (0, .72)]), ('bi-short', [(.68, 0), (1, 0), (1, .72), (.46, .72)]), ('brach', box(.75, 1))],
    ('f', 'triceps'): 'tri-long', ('f', 'obliques'): 'obl', ('f', 'abs'): 'abs-up', ('f', 'abs', 3): 'abs-low', ('f', 'trapezius'): 'trap-up',
    ('f', 'adductors'): 'add', ('f', 'quadriceps'): 'quad', ('f', 'calves', 0): 'soleus', ('f', 'calves', 1): 'gastro', ('f', 'forearm'): 'fore',
    ('b', 'trapezius'): [('trap-up', box(0, .33)), ('mid', box(.345, .63)), ('trap-low', box(.645, 1))],
    ('b', 'deltoids'): [('d-mid', [(0, 0), (.46, 0), (.28, 1), (0, 1)]), ('d-rear', [(.52, 0), (1, 0), (1, 1), (.34, 1)])],
    ('b', 'upper-back'): 'mid', ('b', 'upper-back', 1): [('lat-up', box(0, .46)), ('lat-low', box(.475, 1))],
    ('b', 'triceps'): 'tri-lat', ('b', 'triceps', 1): 'tri-long', ('b', 'lower-back', 0): 'obl', ('b', 'lower-back', 1): 'low', ('b', 'forearm'): 'fore',
    ('b', 'gluteal', 0): 'gmed', ('b', 'gluteal', 1): 'glute', ('b', 'adductors'): 'add', ('b', 'hamstring'): 'ham', ('b', 'hamstring', 0): 'quad',
    ('b', 'calves', 0): 'gastro', ('b', 'calves', 2): 'gastro', ('b', 'calves', 1): 'soleus', ('b', 'calves', 3): 'soleus',
}
# лівий і правий контури в джерелі йдуть у різному порядку, тож номер правого шукаємо за дзеркальними межами
raw = json.loads((ROOT / 'tools/body-src/raw.json').read_text())
AXIS = dict(f=363, b=1083)
views = []
def frame(k):
    b = [p['b'] for p in raw[k]]; x0, y0 = min(x[0] for x in b), min(x[1] for x in b)
    return f"{x0 - 4} {y0 - 4} {max(x[0] + x[2] for x in b) - x0 + 8} {max(x[1] + x[3] for x in b) - y0 + 8}"
BOX = {k: frame(k) for k in 'fb'}
for k in 'fb':
    parts, rest = [], []
    for p in raw[k]:
        x, y, w, h = p['b']; n = p['i']; right = p['s'] == 'right'
        if right:
            mx = 2 * AXIS[k] - x - w
            n = min((q for q in raw[k] if q['slug'] == p['slug'] and q['s'] == 'left'), key=lambda q: abs(q['b'][0] - mx) + abs(q['b'][1] - y) + abs(q['b'][3] - h))['i']
        m = CUT.get((k, p['slug'], n)) or CUT.get((k, p['slug']))
        if not m: rest.append(p['d'])
        elif isinstance(m, str): parts.append([m, p['d']])
        else:
            for i, poly in m:
                parts.append([i, p['d'], ' '.join(f'{x + w * ((1 - a) if right else a):.1f},{y + h * b:.1f}' for a, b in poly)])
    views.append(dict(box=BOX[k], rest=rest, parts=parts))
seen = {p[0] for v in views for p in v['parts']}
assert seen == set(NAME), set(NAME) ^ seen
(STATIC / 'body.json').write_text(json.dumps(dict(muscles=muscles, views=views), ensure_ascii=False, separators=(',', ':')))
print(len(muscles), 'м\'язів;', {m: sum(m in e['main'] for e in ex) for m in NAME})
