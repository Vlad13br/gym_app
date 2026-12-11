import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../static/logic.js';
const ex = { kind: 'w', start: 40, step: 2.5 };
const W = (n, sets, feel = '', dayId = 'a', id = 'x') => ({ start: new Date(2026, 11, n).getTime(), end: 1, dayId, items: [{ ex: id, sets, feel }] });
const H = (...ws) => L.history(ws, 'x');
const s = (a, b) => [[a, b], [a, b], [a, b]];
const sug = (e, ...ws) => { const r = L.suggest(e, H(...ws)); return [r.a, r.b]; };

test('перший раз', () => assert.deepEqual(sug(ex), [40, 10]));
test('легко: додаємо крок', () => assert.deepEqual(sug(ex, W(1, s(60, 8), 'Легко')), [62.5, 8]));
test('один раз добре: так само', () => assert.deepEqual(sug(ex, W(1, s(60, 8), 'Добре')), [60, 8]));
test('двічі закрив: додаємо', () => assert.deepEqual(sug(ex, W(1, s(60, 8)), W(3, s(60, 8), 'Добре')), [62.5, 8]));
test('важко: так само, навіть двічі', () => assert.deepEqual(sug(ex, W(1, s(60, 8)), W(3, s(60, 8), 'Важко')), [60, 8]));
test('недобрав повтори: так само', () => assert.deepEqual(sug(ex, W(1, [[60, 8], [60, 6]], 'Легко')), [60, 8]));
test('боліло: легше', () => assert.deepEqual(sug(ex, W(1, s(60, 8), 'Болить')), [52.5, 8]));
test('боліло з малою вагою: не нижче нуля', () => assert.deepEqual(sug(ex, W(1, s(2.5, 8), 'Болить')), [0, 8]));
test('гравітрон: допомога зменшується', () => assert.deepEqual(sug({ ...ex, kind: 'a', step: 5 }, W(1, s(35, 8), 'Легко')), [30, 8]));
test('гравітрон, боліло: допомоги більше', () => assert.deepEqual(sug({ ...ex, kind: 'a', step: 5 }, W(1, s(35, 8), 'Болить')), [40, 8]));
test('власна вага: плюс повтор', () => assert.deepEqual(sug({ ...ex, kind: 'b' }, W(1, s(0, 8), 'Легко')), [0, 9]));
test('секунди: плюс крок', () => assert.deepEqual(sug({ ...ex, kind: 's', step: 5 }, W(1, s(0, 30), 'Легко')), [0, 35]));
test('незавершене тренування не рахується', () => assert.equal(L.history([{ ...W(1, s(60, 8)), end: 0 }], 'x').length, 0));

const days = [{ id: 'c', order: 2 }, { id: 'a', order: 0 }, { id: 'b', order: 1 }];
test('черга: спершу перший', () => assert.equal(L.nextDay(days, []).id, 'a'));
test('черга: далі наступний', () => assert.equal(L.nextDay(days, [W(1, [], '', 'a')]).id, 'b'));
test('черга: по колу', () => assert.equal(L.nextDay(days, [W(1, [], '', 'a'), W(3, [], '', 'c')]).id, 'a'));
test('черга: вільне тренування її не рухає', () => assert.equal(L.nextDay(days, [W(1, [], '', 'a'), W(3, [], '', null)]).id, 'b'));
test('черга: ручний вибір', () => assert.equal(L.nextDay(days, [], 'c').id, 'c'));
test('черга: днів немає', () => assert.equal(L.nextDay([], []), null));

test('тижні поспіль', () => assert.equal(L.weeksInRow([W(1, []), W(8, [])], new Date(2026, 11, 10)), 2));
test('тижні: цього ще не був', () => assert.equal(L.weeksInRow([W(1, [])], new Date(2026, 11, 10)), 1));
test('тижні: перерва', () => assert.equal(L.weeksInRow([W(1, [])], new Date(2026, 11, 20)), 0));
test('рекорд', () => { const h = H(W(1, s(60, 8))); assert.equal(L.isRecord('w', h, s(62.5, 5)), true); assert.equal(L.isRecord('w', h, s(60, 9)), false); assert.equal(L.isRecord('a', h, s(55, 8)), true); });
test('підписи', () => { assert.equal(L.setLabel('w', [62.5, 8]), '62,5 × 8'); assert.equal(L.setLabel('c', [15, 2.5]), '15 хв 2,5 км'); assert.equal(L.plural(22, 'раз', 'рази', 'разів'), 'рази'); });

test('прибрані тренажери', () => {
  const e = { id: 'x', need: [[50, 56], [46]] };
  assert.equal(L.isHidden(e, {}), false);
  assert.equal(L.isHidden(e, { gone: [56] }), false); // лишився інший тренажер
  assert.equal(L.isHidden(e, { gone: [46, 56] }), true);
  assert.equal(L.isHidden(e, { hidden: ['x'] }), true);
  assert.equal(L.isHidden({ id: 'my', custom: true }, { gone: [1] }), false);
});

test('новий порядок не губить схованих', () => {
  assert.deepEqual(L.reorder(['a', 'x', 'b', 'c'], ['c', 'a', 'b']), ['c', 'x', 'a', 'b']);
  assert.deepEqual(L.reorder([], []), []);
});

const MU = [{ id: 'a', set: 'X', need: 4 }, { id: 'b', set: 'X', need: 6 }, { id: 'c', set: 'Y', need: 4 }];
const EXM = { p: { main: ['a'], help: ['b', 'c'] }, q: { main: ['b'] }, z: {} };
const lo = (...a) => L.loads([{ items: a.map(([ex, n]) => ({ ex, sets: Array(n).fill([1, 1]) })) }], id => EXM[id] || {}, MU);
test('навантаження: головний 1, допоміжний 0,5, група раз', () => {
  const l = lo(['p', 4], ['q', 2], ['z', 9], ['нема', 3], ['p', 0]);
  assert.deepEqual(l.part, { a: 4, b: 4, c: 2 }); assert.deepEqual(l.set, { X: 6, Y: 2 }); assert.deepEqual(l.by.b, { p: 2, q: 2 });
});
test('рівні навантаження', () => {
  const lv = (i, l, w = 1) => L.level(MU[i], l, w, MU);
  assert.deepEqual([lv(0, lo()), lv(0, lo(['p', 3])), lv(0, lo(['p', 4])), lv(0, lo(['p', 20])), lv(0, lo(['p', 20]), 2)], [0, 1, 2, 3, 2]);
  assert.equal(lv(1, lo(['p', 20])), 3); assert.equal(lv(0, lo(['p', 3], ['q', 20])), 1); // бракує, хоч групи й забагато
});
test('проміжок і тижні', () => {
  const now = +new Date(2026, 11, 10, 15); assert.equal(L.since(7, now), +new Date(2026, 11, 4));
  assert.equal(L.weeksOf(30, [], now), 1); assert.equal(L.weeksOf(30, [{ start: now - 2 * 864e5 }], now), 1); assert.equal(L.weeksOf(30, [{ start: now - 14 * 864e5 }], now), 2);
});
test('своя норма', () => { assert.equal(L.scale(4, 10, 10), 4); assert.equal(L.scale(3, 10, 15), 4.5); assert.equal(L.scale(1, 10, 1), .5); });

test('біль: під час вправи й підозрювані за 2 дні', () => {
  const E = { sq: { id: 'sq', load: ['коліна', 'поперек'] }, cu: { id: 'cu', load: [] } }, D = 864e5, w = (t, ...ex) => ({ start: t, items: ex.map(x => ({ ex: x, sets: [[1, 1]] })) });
  const ps = [{ t: 10 * D, place: 'Коліно', level: 5 }, { t: 11 * D, place: 'Поперек', level: 3, ex: 'sq' }];
  const r = L.painStats(ps, [w(9 * D, 'sq', 'cu'), w(5 * D, 'sq')], x => E[x]);
  assert.deepEqual(r['Коліно'].sus, { sq: 1 }); assert.deepEqual(r['Поперек'].ex, { sq: 1 }); assert.deepEqual(r['Поперек'].sus, {});
  assert.equal(L.painFor(ps, E.sq, 12 * D).place, 'Поперек'); assert.equal(L.painFor(ps, E.cu, 12 * D), null); assert.equal(L.painFor(ps, E.sq, 40 * D), null);
  assert.equal(L.painFor([{ t: 10 * D, place: 'Коліно', level: 2 }], E.sq, 11 * D), null);
});
