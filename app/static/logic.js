// Чиста логіка без екрана: підказки ваг, черга днів, статистика. Тести: app/tests/logic.test.mjs
// Підхід: [a, b, час]. Типи: w вага×повтори, b власна вага, a допомога гравітрона, c хвилини+км, s секунди (у b).
export const num = n => String(+(+n).toFixed(2)).replace('.', ',');
export const setLabel = (k, s) => k == 'c' ? `${num(s[0])} хв${s[1] ? ` ${num(s[1])} км` : ''}` : k == 's' ? `${s[1]} с` : k == 'b' ? (s[0] ? `+${num(s[0])} × ${s[1]}` : `${s[1]} р.`) : `${num(s[0])} × ${s[1]}`;
export const plural = (n, a, b, c) => n % 10 == 1 && n % 100 != 11 ? a : n % 10 > 1 && n % 10 < 5 && (n % 100 < 12 || n % 100 > 14) ? b : c;

// вправа схована, якщо її прибрали саму або без прибраних тренажерів її ніде зробити
export const isHidden = (e, p) => !!p.hidden?.includes(e.id) || !!(e.need?.length && p.gone?.length && e.need.every(alt => alt.some(n => p.gone.includes(n))));

// новий порядок видимих серед усіх: сховані лишаються на своїх місцях
export const reorder = (all, shown) => { const s = new Set(shown); let k = 0; return all.map(x => s.has(x) ? shown[k++] : x); };

export const finished = ws => ws.filter(w => w.end).sort((x, y) => x.start - y.start);
export const history = (ws, id) => finished(ws).map(w => ({ w, item: w.items.find(i => i.ex == id && i.sets.length) })).filter(x => x.item);

const clean = (k, it) => it.sets.length > 1 && it.sets.every(s => (k == 'a' ? s[0] <= it.sets[0][0] : s[0] >= it.sets[0][0]) && s[1] >= it.sets[0][1]);

export function suggest(ex, hist) {
  const k = ex.kind;
  if (!hist.length) return { a: ex.start, b: k == 'c' ? 0 : k == 's' ? 30 : 10, sets: k == 'c' ? 1 : 3, why: k == 'c' || k == 's' ? '' : 'Перший раз, почни з легкої ваги' };
  const it = hist.at(-1).item, prev = hist.at(-2)?.item, [a, b] = it.sets[0], out = { a, b, sets: it.sets.length, why: 'Як минулого разу' };
  if (k == 'c') return out;
  const bare = k == 's' || (k == 'b' && !a), stepB = k == 's' ? ex.step : 1;
  if (it.feel == 'Болить') {
    if (bare) out.b = Math.max(1, b - 2 * stepB);
    else if (k == 'a') out.a = a + ex.step;
    else out.a = Math.max(0, Math.min(a - ex.step, Math.floor(a * .9 / ex.step) * ex.step));
    out.why = 'Минулого разу боліло, тому легше';
    return out;
  }
  if (it.feel == 'Важко' || !clean(k, it)) return out;
  const twice = prev && prev.feel != 'Болить' && clean(k, prev) && prev.sets[0][0] == a && prev.sets[0][1] >= b;
  if (it.feel != 'Легко' && !twice) return out;
  if (bare) out.b = b + stepB;
  else if (k == 'a') out.a = Math.max(0, a - ex.step);
  else out.a = a + ex.step;
  out.why = it.feel == 'Легко' ? 'Минулого разу було легко, додаємо' : 'Двічі закрив усі підходи, додаємо';
  return out;
}

export function nextDay(days, ws, override) {
  const ds = [...days].sort((x, y) => x.order - y.order);
  if (!ds.length) return null;
  const o = ds.find(d => d.id == override); if (o) return o;
  const last = finished(ws).filter(w => ds.some(d => d.id == w.dayId)).at(-1);
  return last ? ds[(ds.findIndex(d => d.id == last.dayId) + 1) % ds.length] : ds[0];
}

export const monday = t => { const d = new Date(t); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return d; };
export const sameDay = (x, y) => new Date(x).toDateString() == new Date(y).toDateString();

export function weeksInRow(ws, now) {
  const has = new Set(ws.map(w => monday(w.start).getTime())), d = monday(now);
  if (!has.has(d.getTime())) d.setDate(d.getDate() - 7);
  let n = 0;
  while (has.has(monday(d).getTime())) { n++; d.setDate(d.getDate() - 7); }
  return n;
}

// головне число вправи за тренування: вага, допомога (менше краще), повтори, хвилини або секунди
export const metric = (k, sets) => k == 'w' ? Math.max(...sets.map(s => s[0])) : k == 'a' ? Math.min(...sets.map(s => s[0])) : k == 'c' ? sets.reduce((n, s) => n + s[0], 0) : Math.max(...sets.map(s => s[1]));
export const unit = k => k == 'w' || k == 'a' ? 'кг' : k == 'c' ? 'хв' : k == 's' ? 'с' : 'разів';
export const series = (k, hist) => hist.map(h => ({ t: h.w.start, v: metric(k, h.item.sets) }));
export const isRecord = (k, hist, sets) => hist.length > 0 && (k == 'a' ? metric(k, sets) < Math.min(...series(k, hist).map(x => x.v)) : metric(k, sets) > Math.max(...series(k, hist).map(x => x.v)));

// навантаження м'язів: підхід = 1 головному м'язу і 0,5 допоміжному; для групи підхід рахується один раз
export function loads(ws, exOf, muscles) {
  const setOf = Object.fromEntries(muscles.map(m => [m.id, m.set])), out = { part: {}, set: {}, by: {}, main: new Set() };
  const add = (o, k, n) => o[k] = (o[k] || 0) + n;
  for (const w of ws) for (const it of w.items) {
    const n = it.sets.length, e = exOf(it.ex), sets = {}; if (!n) continue;
    for (const [list, k] of [[e.help || [], .5], [e.main || [], 1]]) for (const m of list) {
      if (!setOf[m]) continue;
      add(out.part, m, n * k); add(out.by[m] ||= {}, it.ex, n * k); sets[setOf[m]] = k; if (k == 1) out.main.add(m);
    }
    for (const s in sets) add(out.set, s, n * sets[s]);
  }
  return out;
}
// 0 не чіпав, 1 мало, 2 досить, 3 забагато: уся група набрала вдвічі більше за норму
export function level(m, l, weeks, muscles) {
  const v = (l.part[m.id] || 0) / weeks, norm = muscles.filter(x => x.set == m.set).reduce((s, x) => s + x.need, 0);
  return !v ? 0 : v < m.need ? 1 : (l.set[m.set] || 0) / weeks >= 2 * norm ? 3 : 2;
}
// перший день проміжку з n днів разом із сьогодні
export const since = (n, now) => { const d = new Date(now); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - n + 1); return +d; };
// на скільки тижнів ділити: 30 днів, але не більше, ніж людина веде записи, і не менше тижня
export const weeksOf = (n, ws, now) => { const a = Math.min(...ws.map(w => w.start)); return isFinite(a) ? Math.min(n, Math.max(7, (now - a) / 864e5)) / 7 : 1; };
// норма частини м'яза, коли людина змінила норму групи
export const scale = (need, base, norm) => Math.max(.5, Math.round(need * norm / base * 2) / 2);

// біль: місце -> що з полів "load" вправ його навантажує (tools/load.txt)
export const PLACES = { 'Шия': ['хребет згори'], 'Верх спини': ['хребет згори', 'скручування хребта'], 'Поперек': ['поперек', 'хребет згори', 'скручування хребта'], 'Плече': ['плечові суглоби'], 'Лікоть': [], 'Зап\'ястя': ['зап\'ястя'], 'Стегно, таз': [], 'Коліно': ['коліна'], 'Стопа': ['удар на стопи'], 'Інше': [] };
export const hurts = (e, place) => !!e.load?.some(x => PLACES[place]?.includes(x));
// для кожного місця: ex під час яких вправ боліло, sus які вправи на це місце були за 2 дні до болю
export function painStats(pains, ws, exOf) {
  const out = {};
  for (const p of [...pains].sort((a, b) => a.t - b.t)) {
    const o = out[p.place] ||= { list: [], ex: {}, sus: {} };
    o.list.push(p); if (p.ex) o.ex[p.ex] = (o.ex[p.ex] || 0) + 1;
    const near = new Set(ws.filter(w => w.start <= p.t && w.start > p.t - 2 * 864e5).flatMap(w => w.items.filter(i => i.sets.length && i.ex != p.ex && hurts(exOf(i.ex), p.place)).map(i => i.ex)));
    for (const x of near) o.sus[x] = (o.sus[x] || 0) + 1;
  }
  return out;
}
// найсвіжіший біль за 2 тижні, який стосується вправи: під час неї самої або сильний у місці, яке вона навантажує
export const painFor = (pains, e, now) => pains.filter(p => p.t > now - 14 * 864e5 && (p.ex == e.id || p.level >= 4 && hurts(e, p.place))).sort((a, b) => b.t - a.t)[0] || null;
