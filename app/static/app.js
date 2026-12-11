import * as S from './store.js';
import { num, setLabel, plural, finished, history, suggest, nextDay, monday, sameDay, weeksInRow, series, unit, isRecord, isHidden, reorder, loads, level, since, weeksOf, scale, PLACES, painStats, painFor } from './logic.js';

let drag = null, held = 0, justDragged = 0, missed = false;
const $ = i => document.getElementById(i), app = $('app'), dlg = $('dlg');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const COL = { 'Груди': '#ff6b4a', 'Спина': '#5b9bff', 'Ноги': '#b79bff', 'Руки': '#ffc83d', 'Плечі': '#3fd0d4', 'Прес': '#ff8fc0', 'Кардіо': '#ff9f43', 'Функціонал': '#c9ccd4' };
const KIND = { w: ['Вага, кг', 'Повтори'], a: ['Допомога, кг', 'Повтори'], b: ['+ вага, кг', 'Повтори'], c: ['Хвилини', 'Кілометри'], s: ['+ вага, кг', 'Секунди'] };
const steps = e => e.kind == 'c' ? [e.step, .1] : e.kind == 's' ? [2.5, e.step] : [e.step, 1];
const [LIB, EQ, BODY] = await Promise.all(['exercises.json', 'equipment.json', 'body.json'].map(async f => (await fetch(f)).json()));
const MUS = BODY.muscles.map(m => ({ ...m, base: m.need })), musOf = id => MUS.find(m => m.id == id);
const ui = { tab: 'home', span: 7, allMus: false, part: '', ex: null, edit: -1, more: false, vals: {}, day: undefined, editDay: null, month: new Date(), manage: false, gone: false, group: '', q: '', chat: (() => { try { return JSON.parse(localStorage.getItem('gymchat')) || []; } catch { return []; } })(), asking: false, rest: 0, len: 90, rang: true };

// дані
const workouts = () => S.all('workout'), active = () => workouts().find(w => !w.end) || null;
const days = () => S.all('day').sort((a, b) => a.order - b.order);
const me = () => S.get('profile', 'me') || { id: 'me', injuries: '', goal: '', hidden: [], gone: [], rest: 90 };
const off = id => isHidden(exOf(id), me());
const lib = () => [...LIB, ...S.all('custom')];
const exOf = id => lib().find(e => e.id == id) || { id, name: 'Видалена вправа', group: 'Функціонал', kind: 'w', start: 0, step: 2.5, muscles: '', custom: true };
const col = e => COL[e.group] || '#c9ccd4';
const hist = id => history(workouts(), id);
const goal = e => me().sets?.[e.id] || hist(e.id).at(-1)?.item.sets.length || (e.kind == 'c' ? 1 : 3);
const today = () => ui.day !== undefined ? days().find(d => d.id == ui.day) || null : nextDay(days(), workouts(), me().nextDay);
const dateText = t => new Date(t).toLocaleDateString('uk-UA', { day: 'numeric', month: 'long' });

function seed() {
  if (!S.hasData()) ['Спина + плечі', 'Ноги + плечі', 'Груди + руки'].forEach((name, i) => S.put('day', { id: 'day' + (i + 1), name, order: i, ex: [] }));
}
// забуте тренування закриваємо самі, коли з останнього підходу минуло 6 годин
function closeStale() {
  const w = active(); if (!w) return;
  const last = Math.max(w.resumed || w.start, ...w.items.flatMap(i => i.sets.map(s => s[2] || 0)));
  if (Date.now() - last > 6 * 36e5) finish(w, last);
}
function finish(w, end) {
  w.items = w.items.filter(i => i.sets.length);
  if (!w.items.length) return S.del('workout', w);
  w.end = end; S.put('workout', w);
  const p = me(); if (p.nextDay) { delete p.nextDay; S.put('profile', p); }
}
function ensureActive() {
  let w = active(); if (w) return w;
  const d = today();
  w = { id: uid(), start: Date.now(), end: 0, dayId: d?.id || null, title: d?.name || 'Вільне тренування', items: (d?.ex || []).map(ex => ({ ex, sets: [], feel: '', note: '' })), feel: '', note: '' };
  S.put('workout', w); return w;
}
const itemIn = (w, id) => { let i = w.items.find(x => x.ex == id); if (!i) w.items.push(i = { ex: id, sets: [], feel: '', note: '' }); return i; };
const item = id => active()?.items.find(i => i.ex == id) || { ex: id, sets: [], feel: '', note: '' };
function addExercise(id, plan) {
  const w = active(), d = w ? days().find(x => x.id == w.dayId) : today();
  if (d && (plan || !w) && !d.ex.includes(id)) { d.ex.push(id); S.put('day', d); }
  if (w || !d) { const x = ensureActive(); itemIn(x, id); S.put('workout', x); }
}

const stepper = (label, v, attr) => `<div class="cnt"><span>${label}</span><button ${attr}="-" aria-label="${label}: менше">−</button><b>${v}</b><button ${attr}="+" aria-label="${label}: більше">+</button></div>`;
// норма групи за тиждень: своя з профілю або звичайна, між частинами ділиться порівну з базовою
const base = set => MUS.filter(m => m.set == set).reduce((s, m) => s + m.base, 0), normOf = set => me().norm?.[set] || base(set);
function norms() { for (const m of MUS) m.need = scale(m.base, base(m.set), normOf(m.set)); }
// екран
const art = (e, mv) => e.custom ? `<span class="art"><svg viewBox="0 0 100 60" width="100%" height="100%"><path fill="#15171d" d="M8 22h8v-8h10v13h48V14h10v8h8v16h-8v8H74V33H26v13H16v-8H8z"/></svg></span>` : `<span class="art ${mv && !e.still ? 'mv' : ''}"><img src="art/${e.id}-0.svg" alt="" loading="lazy">${mv && !e.still ? `<img src="art/${e.id}-1.svg" alt="">` : ''}</span>`;
const row = (e, attr, sub, right = '') => `<button class="it ${off(e.id) ? 'off' : ''}" ${attr}><span class="sq" style="background:${col(e)}">${art(e)}</span><span><b>${esc(e.name)}</b><small>${sub}</small></span><span>${right}</span></button>`;
const NAV = [['home', 'Зал', 'M3 9v6M6 6v12M18 6v12M21 9v6M6 12h12'], ['stats', 'Прогрес', 'M4 20V10M10 20V4M16 20v-8M22 20H2'], ['ai', 'ШІ', 'M4 5h16v11H11l-5 4v-4H4zM8 10.5h8'], ['lib', 'Тренажери', 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z']];
const nav = () => `<nav>${NAV.map(([k, n, d]) => `<button data-tab="${k}" aria-current="${ui.tab == k}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>${n}</button>`).join('')}</nav>`;

function render(top) {
  if (drag || held) { missed = true; return; } // не міняти картку під пальцем, намалюємо, коли відпустить
  const old = app.querySelector('.scroll')?.scrollTop || 0;
  if (S.status.login && !S.hasData()) app.innerHTML = loginView();
  else if (ui.ex) app.innerHTML = exView();
  else if (ui.editDay) app.innerHTML = dayView();
  else app.innerHTML = { home: homeView, stats: statsView, ai: aiView, lib: libView }[ui.tab]() + nav();
  const s = app.querySelector('.scroll'); if (s) s.scrollTop = ui.tab == 'ai' && !ui.ex && !ui.editDay ? 1e6 : top ? 0 : old;
  tick();
}
const loginForm = () => `<form id="login"><h1>Зал</h1><p class="why">Введи пароль. Далі вхід запам'ятається.</p><input type="text" name="username" value="gym" autocomplete="username" hidden><input class="q" type="password" id="pw" autocomplete="current-password" aria-label="Пароль" placeholder="Пароль"><p class="bad" id="pwErr"></p><button class="cta">Увійти</button></form>`;
const loginView = () => `<div class="scroll" style="display:grid;align-content:center">${loginForm()}</div>`;
const note = () => S.status.login ? `<button class="sec" data-a="relogin">Увійди ще раз, щоб зберегти на сервер</button>` : S.status.full ? `<div class="box bad">На телефоні немає місця для даних. Не закривай додаток, поки не з'явиться інтернет.</div>` : S.status.offline ? `<p class="src">Немає зв'язку. Записуй далі, відправлю пізніше.</p>` : '';

const grip = e => `<button class="grip" aria-label="Перетягнути: ${esc(e.name)}. Стрілки вгору і вниз"><svg viewBox="0 0 24 24" width="24" fill="currentColor" aria-hidden="true"><path d="M9 4a2 2 0 1 0 .01 0zM15 4a2 2 0 1 0 .01 0zM9 10a2 2 0 1 0 .01 0zM15 10a2 2 0 1 0 .01 0zM9 16a2 2 0 1 0 .01 0zM15 16a2 2 0 1 0 .01 0z"/></svg></button>`;
function homeView() {
  const w = active(), d = today(), ids = (w ? w.items.map(i => i.ex) : d?.ex || []).filter(id => !off(id) || item(id).sets.length), now = new Date(), mon = monday(now);
  const week = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Нд'].map((n, i) => { const t = new Date(mon); t.setDate(t.getDate() + i); return `<div class="${sameDay(t, now) ? 'now ' : ''}${workouts().some(x => sameDay(x.start, t)) ? 'on' : ''}">${n}<i>${t.getDate()}</i></div>`; }).join('');
  const cards = ids.map(id => { const e = exOf(id), n = item(id).sets.length, g = Math.max(goal(e), n); return `<div class="cardw" data-id="${esc(id)}"><button class="card" data-ex="${esc(id)}" style="background:${col(e)}">${art(e)}<b>${esc(e.name)}</b><span class="dots">${Array.from({ length: g }, (_, k) => `<i class="${k < n ? 'f' : ''}"></i>`).join('')}<span>${n >= g ? 'Готово' : `${n} з ${g}`}</span></span></button>${ids.length > 1 ? grip(e) : ''}</div>`; }).join('');
  return `<div class="scroll"><div class="hd"><div><p>${now.toLocaleDateString('uk-UA', { weekday: 'long', day: 'numeric', month: 'long' }).replace(/^./, c => c.toUpperCase())}</p><h1>${esc(w ? w.title : d?.name || 'Вільне тренування')}</h1></div>${w ? '<b id="clock"></b>' : `<button class="icon" data-a="me" aria-label="Про мене"><svg viewBox="0 0 24 24" width="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="8" r="4"/><path d="M4 21q0-7 8-7t8 7"/></svg></button>`}</div><div class="week">${week}</div>
${w ? '' : `<div class="chips">${days().map(x => `<button data-day="${esc(x.id)}" aria-pressed="${x.id == d?.id}">${esc(x.name)}</button>`).join('')}<button data-day="" aria-pressed="${!d}">Вільне</button><button data-a="editday">${d ? 'Змінити день' : '+ День'}</button></div>`}
${cards ? `<div data-sort>${cards}</div>` : `<div class="empty">${d ? 'Додай вправи до цього дня, і наступного разу вони вже чекатимуть тут.' : 'Додай вправу, і тренування почнеться.'}</div>`}
<button class="plus" data-a="add">+ Додати вправу</button>${ids.length ? '<button class="sec" data-a="next">Що далі? Запитати ШІ</button>' : ''}${note()}</div>${w ? '<div class="foot"><button class="cta" data-a="fin">Завершити тренування</button></div>' : ''}`;
}

function vals(e) {
  if (!ui.vals[e.id]) { const it = item(e.id), l = it.sets.at(-1); const s = suggest(e, hist(e.id)); ui.vals[e.id] = l ? [l[0], l[1]] : [s.a, s.b]; }
  return ui.vals[e.id];
}
function exView() {
  const ache = painFor(pains(), exOf(ui.ex), Date.now());
  const e = exOf(ui.ex), it = item(e.id), h = hist(e.id), s = suggest(e, h), n = it.sets.length, g = goal(e), last = h.at(-1)?.item.sets || [], [a, b] = vals(e);
  const done = n >= g && !ui.more && ui.edit < 0, nx = active()?.items.find(i => i.ex != e.id && !off(i.ex) && i.sets.length < goal(exOf(i.ex)));
  let p = it.sets.map((x, i) => `<button class="pill ${ui.edit == i ? 'on' : 'ok'}" data-set="${i}" aria-label="Змінити підхід ${i + 1}"><b>${setLabel(e.kind, x)}</b><small>підхід ${i + 1}</small></button>`).join('');
  for (let i = n; i < Math.max(g, n + (ui.more ? 1 : 0)); i++) p += `<div class="pill ${i == n && ui.edit < 0 ? 'on' : ''}">${last[i] ? `<b>${setLabel(e.kind, last[i])}</b><small>минулого разу</small>` : `<b>${i + 1}</b><small>підхід</small>`}</div>`;
  const box = (k, v) => `<div class="num"><label for="v${k}">${KIND[e.kind][k]}</label><div><button data-step="${k}-" aria-label="${KIND[e.kind][k]}: менше">−</button><input id="v${k}" value="${num(v)}" inputmode="decimal" autocomplete="off"><button data-step="${k}+" aria-label="${KIND[e.kind][k]}: більше">+</button></div></div>`;
  return `<div class="hero" style="background:${col(e)}"><div class="bar"><button data-a="back">‹ Назад</button><button data-info="${esc(e.id)}">Що це?</button></div>${art(e, 1)}</div><div class="sheet" style="--c:${col(e)}"><h1>${esc(e.name)}</h1>${!n && s.why ? `<p class="why">${s.why}</p>` : ''}${ache && !done ? `<p class="why bad">${dateText(ache.t)} боліло: ${esc(painText(ache).toLowerCase())}. Обережно</p>` : ''}<div class="pills">${p}</div>${done || ui.edit >= 0 || e.kind == 'c' ? '' : stepper('Скільки підходів', Math.max(g, n), 'data-goal')}<div class="rest" id="rest" hidden><b id="restT"></b><button data-a="r30">+30 с</button><button data-a="rstop">Досить</button></div>` + (done ?
    `<div class="feel">${['Легко', 'Добре', 'Важко', 'Болить'].map(x => `<button data-feel="${x}" aria-pressed="${it.feel == x}">${x}</button>`).join('')}</div><textarea id="note" rows="2" placeholder="Як пішло? Що відчував?" aria-label="Нотатка про вправу">${esc(it.note)}</textarea><button class="cta" data-a="${nx ? 'go' : 'nomore'}" data-to="${esc(nx?.ex)}">${nx ? 'Далі: ' + esc(short(exOf(nx.ex).name)) : 'До списку вправ'}</button><button class="link" data-a="more">Ще підхід</button>` :
    `<div class="two">${box(0, a)}${box(1, b)}</div><button class="cta" data-a="log">${ui.edit >= 0 ? 'Зберегти зміни' : e.kind == 'c' ? 'Записати' : `Підхід ${n + 1} зроблено`}</button>${ui.edit >= 0 ? '<button class="link" data-a="delset">Видалити підхід</button>' : ''}`) + '</div>';
}
const short = s => s.length > 22 ? s.slice(0, 20).trim() + '…' : s;
function pull() {
  const e = exOf(ui.ex), v = vals(e);
  [0, 1].forEach(k => { const x = parseFloat($('v' + k)?.value.replace(',', '.')); if (x >= 0 && x <= 999) v[k] = k && e.kind != 'c' ? Math.max(1, Math.round(x)) : x; if ($('v' + k)) $('v' + k).value = num(v[k]); });
  return v;
}

function dayView() {
  const d = S.get('day', ui.editDay);
  if (!d) { ui.editDay = null; return homeView() + nav(); }
  const i = days().findIndex(x => x.id == d.id);
  return `<div class="scroll"><button class="link" style="text-align:left" data-a="dayback">‹ Готово</button><label class="lab" for="dname">Назва дня</label><input class="q" id="dname" value="${esc(d.name)}" maxlength="40"><div class="row" style="margin-bottom:14px"><button class="sec" data-a="dup" ${i ? '' : 'disabled'}>Раніше в черзі</button><button class="sec" data-a="ddown" ${i < days().length - 1 ? '' : 'disabled'}>Пізніше</button></div><h2>Вправи</h2><div data-sort>${d.ex.map((id, k) => `<div class="row" data-id="${esc(id)}" style="margin-bottom:4px">${grip(exOf(id))}${row(exOf(id), `data-info="${esc(id)}"`, esc(exOf(id).group))}<button class="icon" data-exdel="${k}" aria-label="Прибрати">✕</button></div>`).join('')}</div><button class="plus" data-a="addday">+ Додати вправу</button><button class="sec" data-a="newday">+ Новий день</button><button class="link bad" data-a="deld">Видалити день</button></div>`;
}

// силует тіла: fill(id м'яза) повертає клас кольору
let clipN = 0;
const bodySvg = (cls, tap) => `<div class="body ${tap ? 'tap' : ''}">${BODY.views.map((v, k) => { const n = ++clipN; return `<svg viewBox="${v.box}" width="${v.box.split(' ')[2]}" height="${v.box.split(' ')[3]}" role="img" aria-label="${k ? 'Тіло ззаду' : 'Тіло спереду'}">${v.rest.map(d => `<path d="${d}"/>`).join('')}${v.parts.map(([m, d, cut], i) => `${cut ? `<clipPath id="c${n}-${i}"><polygon points="${cut}"/></clipPath>` : ''}<path d="${d}" class="${cls(m)}" ${cut ? `clip-path="url(#c${n}-${i})"` : ''} ${tap ? `data-mus="${m}"` : ''}/>`).join('')}</svg>`; }).join('')}</div>`;
const cap = t => t[0].toUpperCase() + t.slice(1);
const LEVEL = ['не чіпав', 'мало', 'досить', 'забагато'];
// тренування за вибраний проміжок; 0 означає останнє (або поточне) тренування
function spanLoad() {
  const ws = workouts().filter(w => w.items.some(i => i.sets.length)), now = Date.now(), last = active() || finished(ws).at(-1);
  const use = ui.span ? ws.filter(w => w.start >= since(ui.span, now)) : last ? [last] : [];
  return { use, weeks: ui.span > 7 ? weeksOf(ui.span, use, now) : 1, l: loads(use, exOf, MUS) };
}
const canDo = m => lib().some(e => !off(e.id) && (e.main?.includes(m) || e.help?.includes(m)));
function musRow(m, l, weeks) {
  const v = Math.round((l.part[m.id] || 0) / weeks * 2) / 2, c = level(m, l, weeks, MUS);
  return `<button class="mus" data-mus="${m.id}"><span>${cap(m.name)}</span><b>${ui.span ? `${num(v)} з ${num(m.need)}` : num(v)}</b>${ui.span ? `<i class="l${c}"><s style="width:${Math.min(100, v / m.need * 100)}%"></s></i>` : ''}</button>`;
}
function muscleView() {
  norms();
  const { use, weeks, l } = spanLoad(), lv = m => ui.span ? 'l' + level(musOf(m), l, weeks, MUS) : !l.part[m] ? 'l0' : l.main.has(m) ? 'm2' : 'm1';
  const key = ui.span ? LEVEL.map((t, i) => `<span><i class="l${i}"></i>${t}</span>`).join('') : '<span><i class="m2"></i>головне</span><span><i class="m1"></i>допоміжне</span>';
  const left = MUS.filter(m => canDo(m.id) && (l.part[m.id] || 0) / weeks < m.need).sort((a, b) => (l.part[a.id] || 0) / a.need - (l.part[b.id] || 0) / b.need || b.need - a.need);
  const list = ui.allMus ? MUS : ui.span ? left.slice(0, 5) : MUS.filter(m => l.part[m.id]).sort((a, b) => l.part[b.id] - l.part[a.id]).slice(0, 5);
  const title = ui.allMus ? 'Норма на тиждень' : ui.span ? 'Бракує' : 'Найбільше працювали';
  let g = '';
  return `<div class="chips" style="margin-top:14px">${[[0, active() ? 'Це тренування' : 'Останнє тренування'], [7, '7 днів'], [30, '30 днів']].map(([n, t]) => `<button data-span="${n}" aria-pressed="${ui.span == n}">${t}</button>`).join('')}</div>${bodySvg(lv, 1)}<div class="key">${key}</div>${use.length ? '' : `<div class="empty">${ui.span ? 'За цей час записаних тренувань немає.' : 'Ще немає тренувань.'} Запиши підходи, і м'язи зафарбуються.</div>`}${use.length || ui.allMus ? `<h2>${title}</h2>${ui.span ? `<p class="why" style="margin:-6px 0 8px">Підходів ${ui.span > 7 ? 'в середньому за тиждень' : 'за 7 днів'} і скільки треба</p>` : ''}${list.map(m => (ui.allMus && m.set != g ? stepper(g = m.set, normOf(m.set), `data-set-name="${g}" data-norm`) : '') + musRow(m, l, weeks)).join('') || '<div class="empty">Усім м\'язам вистачає, молодець.</div>'}` : ''}<button class="sec" data-a="allmus">${ui.allMus ? 'Сховати' : 'Усі м\'язи й норми'}</button>`;
}
function musDlg(id) {
  norms();
  const m = musOf(id), { l, weeks } = spanLoad(), v = Math.round((l.part[id] || 0) / weeks * 2) / 2;
  const by = Object.entries(l.by[id] || {}).sort((a, b) => b[1] - a[1]);
  const ex = lib().filter(e => !off(e.id)), main = ex.filter(e => e.main?.includes(id)), help = ex.filter(e => e.help?.includes(id));
  const rows = a => a.map(e => row(e, `data-info="${esc(e.id)}"`, esc(cap((e.main?.length ? e.main : e.help).map(m => musOf(m)?.name || m).join(', '))))).join('');
  show(`<h1 style="font-size:26px">${cap(m.name)}</h1><p class="why">${m.set}${ui.span ? `. Підходів ${ui.span > 7 ? 'в середньому за тиждень' : 'за 7 днів'}: ${num(v)} з ${num(m.need)}, ${LEVEL[level(m, l, weeks, MUS)]}` : `. За тренування: ${num(v)}`}</p>${bodySvg(x => x == id ? 'm2' : 'l0')}${by.length ? `<h2>Чим навантажив</h2>${by.map(([x, n]) => `<div class="log"><span>${esc(exOf(x).name)}</span><span>${num(n)}</span></div>`).join('')}<p class="why">Підхід рахую за 1, а якщо м'яз лише допомагав, то за 0,5.</p>` : ''}${main.length ? '<h2>Вправи на нього</h2>' + rows(main) : ''}${help.length ? '<h2>Допомагає у вправах</h2>' + rows(help) : ''}${main.length || help.length ? '' : '<div class="empty" style="margin-top:14px">У залі немає вправ на цей м\'яз.</div>'}<button class="link" data-a="close">Закрити</button>`);
}

function statsView() {
  const ws = workouts(), now = new Date(), m = ui.month, f = new Date(m.getFullYear(), m.getMonth(), 1), len = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
  const wk = ws.filter(w => +monday(w.start) == +monday(now)).length, mo = ws.filter(w => { const t = new Date(w.start); return t.getMonth() == now.getMonth() && t.getFullYear() == now.getFullYear(); }).length, st = weeksInRow(ws, now);
  let cal = '<div></div>'.repeat((f.getDay() + 6) % 7);
  for (let i = 1; i <= len; i++) { const t = new Date(m.getFullYear(), m.getMonth(), i), w = ws.find(x => sameDay(x.start, t)); cal += `<button ${w ? `data-w="${esc(w.id)}"` : 'tabindex="-1"'} class="${w ? 'on' : ''} ${sameDay(t, now) ? 'now' : ''}"><i>${i}</i></button>`; }
  const used = [...new Set(finished(ws).reverse().flatMap(w => w.items.map(i => i.ex)))];
  return `<div class="scroll"><h1>Прогрес</h1><div class="st"><div style="background:#ffc83d"><b>${wk}</b><span>${plural(wk, 'раз', 'рази', 'разів')} за тиждень</span></div><div style="background:#5b9bff"><b>${mo}</b><span>${plural(mo, 'раз', 'рази', 'разів')} за місяць</span></div><div style="background:#ff6b4a"><b>${st}</b><span>${plural(st, 'тиждень', 'тижні', 'тижнів')} поспіль</span></div></div>${muscleView()}${measCard()}${painCard()}
<div class="hd" style="margin:18px 0 8px;align-items:center"><button class="icon" data-mon="-1" aria-label="Попередній місяць">‹</button><b style="font-size:17px">${m.toLocaleDateString('uk-UA', { month: 'long', year: 'numeric' })}</b><button class="icon" data-mon="1" aria-label="Наступний місяць">›</button></div><div class="week month">${cal}</div>
<h2>Вправи</h2>${used.map(id => { const e = exOf(id), x = series(e.kind, hist(id)), d = x.at(-1).v - x[0].v; return row(e, `data-info="${esc(id)}"`, `${num(x.at(-1).v)} ${unit(e.kind)}, ${x.length} ${plural(x.length, 'тренування', 'тренування', 'тренувань')}`, x.length > 1 && d ? `<b>${d > 0 ? '+' : '−'}${num(Math.abs(d))}</b>` : ''); }).join('') || '<div class="empty">Тут з\'являться вправи після першого тренування.</div>'}
<h2>Тренування</h2>${finished(ws).reverse().slice(0, 30).map(w => `<button class="log" data-w="${esc(w.id)}"><span>${esc(w.title)}</span><span>${dateText(w.start)}</span></button>`).join('') || '<div class="empty">Ще жодного.</div>'}</div>`;
}

const chart = e => lineChart(series(e.kind, hist(e.id)), { w: 'Найбільша вага', a: 'Найменша допомога', c: 'Хвилини', s: 'Найдовше, секунд', b: 'Найбільше повторів' }[e.kind], unit(e.kind));
function lineChart(all, title, u) {
  const p = all.slice(-20); if (p.length < 2) return '';
  const W = 340, H = 170, vs = p.map(x => x.v), lo = Math.min(...vs), hi = Math.max(...vs), y = v => hi == lo ? 85 : 130 - (v - lo) / (hi - lo) * 95, x = i => 16 + i * (W - 50) / (p.length - 1), pick = ui.pt ?? p.length - 1, q = p[pick] || p.at(-1), px = x(Math.min(pick, p.length - 1));
  const dt = t => new Date(t).toLocaleDateString('uk-UA', { day: 'numeric', month: 'short' });
  return `<h2>${title}</h2><svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Графік, остання точка ${num(p.at(-1).v)} ${u}"><line x1="0" x2="${W}" y1="145" y2="145" stroke="var(--line)"/><path d="M${p.map((v, i) => x(i).toFixed(1) + ' ' + y(v.v).toFixed(1)).join('L')}" fill="none" stroke="var(--ink)" stroke-width="2" stroke-linejoin="round"/>${p.map((v, i) => `<circle cx="${x(i)}" cy="${y(v.v)}" r="${i == pick ? 6 : 4}" fill="var(--ink)"/><rect data-pt="${i}" x="${x(i) - (W - 50) / (p.length - 1) / 2}" y="0" width="${(W - 50) / (p.length - 1)}" height="145" fill="transparent"/>`).join('')}<text class="v" x="${Math.min(W - 40, Math.max(40, px))}" y="${y(q.v) - 14}" text-anchor="middle">${num(q.v)} ${u}</text><text x="${Math.min(W - 36, Math.max(36, px))}" y="164" text-anchor="middle">${dt(q.t)}</text></svg>`;
}
// заміри тіла
const MEAS = { weight: ['Вага', 'кг', 25, 300], chest: ['Груди', 'см', 40, 200], arm: ['Рука', 'см', 15, 80], waist: ['Талія', 'см', 40, 200], thigh: ['Стегно', 'см', 25, 120] };
const meas = () => S.all('body').sort((a, b) => a.id < b.id ? -1 : 1), dayId = t => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }, dayMs = id => +new Date(id + 'T12:00');
const measOf = k => meas().filter(x => x[k]).map(x => ({ t: dayMs(x.id), v: x[k] }));
const diff = a => a.length > 1 ? a.at(-1).v - a[0].v : 0, signed = v => `${v > 0 ? '+' : v < 0 ? '−' : ''}${num(Math.abs(v))}`;
function measCard() {
  const on = Object.keys(MEAS).filter(k => measOf(k).length);
  return `<h2>Заміри тіла</h2>${on.length ? `<button class="log" data-a="meas"><span>${on.map(k => MEAS[k][0]).map((n, i) => `${i ? '<br>' : ''}${n}`).join('')}</span><span>${on.map((k, i) => { const a = measOf(k); return `${i ? '<br>' : ''}${num(a.at(-1).v)} ${MEAS[k][1]}${a.length > 1 ? ` (${signed(diff(a))})` : ''}`; }).join('')}</span></button>` : '<p class="why" style="margin:-4px 0 4px">Запиши вагу й заміри, щоб бачити, чи ростеш.</p>'}<button class="sec" data-a="${on.length ? 'meas' : 'measadd'}">${on.length ? 'Графік і новий запис' : 'Записати заміри'}</button>`;
}
function measDlg() {
  const on = Object.keys(MEAS).filter(k => measOf(k).length); if (!on.length) return measAdd();
  const k = on.includes(ui.mf) ? ui.mf : on[0], a = measOf(k), [n, u] = MEAS[k];
  show(`<h1>Заміри тіла</h1><div class="chips" style="margin-top:14px">${on.map(x => `<button data-mf="${x}" aria-pressed="${x == k}">${MEAS[x][0]}</button>`).join('')}</div>${a.length > 1 ? lineChart(a, n, u) + `<p class="why">Від першого запису: ${signed(diff(a))} ${u}</p>` : `<p class="why">${num(a[0].v)} ${u}. Графік з'явиться після другого запису.</p>`}<button class="cta" style="margin-top:14px" data-a="measadd">Записати заміри</button><h2>Записи</h2>${meas().reverse().slice(0, 30).map(x => `<div class="log" style="align-items:center"><button style="text-align:left;flex:1" data-medit="${x.id}">${dateText(dayMs(x.id))}<br><small class="why">${Object.keys(MEAS).filter(m => x[m]).map(m => `${MEAS[m][0].toLowerCase()} ${num(x[m])}`).join(', ')}</small></button><button class="icon" data-mdel="${x.id}" aria-label="Видалити запис">✕</button></div>`).join('')}<button class="link" data-a="close">Закрити</button>`, { meas: 1 });
}
function measAdd(id = dayId(Date.now())) {
  const x = S.get('body', id) || {}, all = meas();
  show(`<h1>Записати заміри</h1><p class="why">Зранку, раз на тиждень. Заповни, що міряв.</p><label class="lab" for="md" style="margin-top:14px">День</label><input class="q" type="date" id="md" value="${id}" max="${dayId(Date.now())}">${Object.entries(MEAS).map(([k, [n, u]]) => { const l = all.filter(y => y[k] && y.id < id).at(-1)?.[k]; return `<label class="lab" for="m-${k}">${n}, ${u}</label><input class="q" id="m-${k}" inputmode="decimal" autocomplete="off" value="${x[k] ? num(x[k]) : ''}" placeholder="${l ? 'минулого разу ' + num(l) : ''}">`; }).join('')}<button class="cta" data-a="savemeas">Зберегти</button><button class="link" data-a="close">Закрити</button>`);
}
function saveMeas() {
  const id = $('md').value; if (!/^\d{4}-\d\d-\d\d$/.test(id) || id > dayId(Date.now())) return toast('Вибери день');
  const x = { id };
  for (const [k, [n, u, lo, hi]] of Object.entries(MEAS)) {
    const t = $('m-' + k).value.trim().replace(',', '.'); if (!t) continue;
    const v = +t; if (!(v >= lo && v <= hi)) return toast(`${n}: від ${lo} до ${hi} ${u}`);
    x[k] = Math.round(v * 10) / 10;
  }
  if (Object.keys(x).length < 2) return toast('Впиши хоч одне число');
  S.put('body', x); ui.pt = undefined; measDlg(); toast('Записав');
}
// журнал болю
const pains = () => S.all('pain'), sideText = p => p.side ? ` ${p.side.toLowerCase()}` : '';
const painText = p => `${p.place}${sideText(p)}, ${p.level} з 10${p.numb ? ', німіє або віддає' : ''}`;
const oneOf = (name, a, v) => `<div class="pick" id="${name}">${a.map(x => `<button data-one="${x}" aria-pressed="${x == v}">${x}</button>`).join('')}</div>`;
let pf = null;
function painDlg(ex) {
  const w = active(), old = ex && w ? pains().find(p => p.ex == ex && p.w == w.id) : null;
  pf = old || { id: uid(), t: Date.now(), ex: ex || '', w: ex && w ? w.id : '', place: '', side: '', level: 0, numb: false, note: '' };
  show(`<h1>Що болить?</h1><p class="why">${ex ? esc(exOf(ex).name) : 'Запиши й наступного дня, якщо заболіло після тренування.'}</p><h2>Де</h2>${oneOf('pPlace', Object.keys(PLACES), pf.place)}<h2>З якого боку</h2>${oneOf('pSide', ['Зліва', 'Справа', 'З обох боків'], pf.side)}<h2>Наскільки, від 1 до 10</h2>${oneOf('pLevel', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], pf.level)}<label class="row" style="gap:12px;min-height:44px"><input type="checkbox" id="pNumb" style="flex:none;width:24px;height:24px" ${pf.numb ? 'checked' : ''}><span>Німіє, слабне або віддає в руку чи ногу</span></label><textarea id="pNote" rows="2" maxlength="300" placeholder="Який біль, у якому русі" aria-label="Нотатка про біль">${esc(pf.note)}</textarea><button class="cta" data-a="savepain">Зберегти</button><button class="link" data-a="close">Закрити</button>`);
}
function savePain() {
  const v = i => $(i).querySelector('[aria-pressed=true]')?.dataset.one || '';
  if (!v('pPlace')) return toast('Обери, де болить');
  if (!v('pLevel')) return toast('Обери, наскільки болить');
  const p = { ...pf, place: v('pPlace'), side: v('pSide'), level: +v('pLevel'), numb: $('pNumb').checked, note: $('pNote').value.trim() };
  S.put('pain', p);
  if (p.numb || p.level >= 7) return show(`<h1>Зупинись на сьогодні</h1><p style="margin:12px 0">${p.numb ? 'Оніміння, слабкість або біль, що віддає в руку чи ногу, треба показати лікарю. Не тренуй це місце, поки не покажеш.' : 'Біль сильний: більше не навантажуй це місце. Якщо не мине за кілька днів, покажи лікарю.'}</p><p class="why" style="margin-bottom:14px">Якщо німіє в паху, слабшають ноги чи важко сходити в туалет, дзвони 103 одразу.</p><button class="cta" data-a="close">Зрозумів</button>`);
  close(); toast('Записав');
}
function painCard() {
  const a = pains().sort((x, y) => y.t - x.t);
  return `<h2>Біль</h2>${a.length ? a.slice(0, 2).map(p => `<button class="log" data-a="painlog"><span>${esc(painText(p))}</span><span>${dateText(p.t)}</span></button>`).join('') : '<p class="why" style="margin:-4px 0 4px">Записуй, де болить, і побачиш, після яких вправ.</p>'}<div class="row">${a.length ? '<button class="sec" data-a="painlog">Журнал</button>' : ''}<button class="sec" data-a="painadd">Записати біль</button></div>`;
}
function painLog() {
  const st = painStats(pains(), workouts(), exOf), names = o => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([x, n]) => `${esc(exOf(x).name)}${n > 1 ? ` (${n})` : ''}`).join(', ');
  const lastT = o => o.list.at(-1).t;
  show(`<h1>Журнал болю</h1>${Object.entries(st).sort((a, b) => lastT(b[1]) - lastT(a[1])).map(([pl, o]) => `<h2>${esc(pl)}</h2>${Object.keys(o.ex).length ? `<p>Боліло під час: ${names(o.ex)}</p>` : ''}${Object.keys(o.sus).length ? `<p class="why">За 2 дні до болю робив вправи на це місце, може бути збіг: ${names(o.sus)}</p>` : ''}${[...o.list].reverse().slice(0, 15).map(p => `<div class="log" style="align-items:center"><span style="flex:1">${dateText(p.t)}: ${p.level} з 10${sideText(p)}${p.numb ? ', німіє або віддає' : ''}${p.ex ? `<br><small class="why">${esc(exOf(p.ex).name)}</small>` : ''}${p.note ? `<br><small class="why">${esc(p.note)}</small>` : ''}</span><button class="icon" data-pdel="${esc(p.id)}" aria-label="Видалити запис">✕</button></div>`).join('')}`).join('') || '<div class="empty" style="margin-top:14px">Записів немає.</div>'}<button class="cta" style="margin-top:14px" data-a="painadd">Записати біль</button><button class="link" data-a="close">Закрити</button>`);
}
const musText = e => [[e.main, 'm2', 'Головні'], [e.help, 'm1', 'Допомагають']].filter(x => x[0]?.length).map(([a, c, t]) => `<span class="key1"><i class="${c}"></i><span>${t}: ${a.map(m => esc(musOf(m)?.name || m)).join(', ')}</span></span>`).join('');
function infoDlg(id, fromAdv) {
  const e = exOf(id), h = hist(id), gone = off(id), w = active(), inNow = w ? w.items.some(i => i.ex == id) : today()?.ex.includes(id);
  show(`<div class="poster" style="background:${col(e)}">${art(e, 1)}</div><h1 style="font-size:26px">${esc(e.name)}</h1><p class="why">${esc(e.group)}${e.muscles && !e.main?.length && !e.help?.length ? ': ' + esc(e.muscles) : ''}${e.unsure ? '. Не впевнений, що є в залі, звір.' : ''}</p>${e.how ? `<p style="margin-top:10px">${esc(e.how)}</p>` : ''}${e.main?.length || e.help?.length ? `<h2>М'язи</h2>${bodySvg(m => e.main?.includes(m) ? 'm2' : e.help?.includes(m) ? 'm1' : 'l0')}<p>${musText(e)}</p>` : ''}${chart(e)}${h.length ? `<h2>Історія</h2>${[...h].reverse().slice(0, 12).map(x => `<div class="log"><span>${dateText(x.w.start)}${x.item.feel ? `<br><small>${x.item.feel}</small>` : ''}</span><span>${x.item.sets.map(s => setLabel(e.kind, s)).join(', ')}${x.item.note ? '<br>' + esc(x.item.note) : ''}</span></div>`).join('')}` : ''}${ui.ex || ui.editDay || fromAdv ? '' : `<button class="cta" style="margin-top:14px" ${inNow ? `data-ex="${esc(id)}">Відкрити` : `data-addto="${esc(id)}">Додати${w ? ' в тренування' : today() ? ': ' + esc(short(today().name)) : ''}`}</button>`}<button class="sec" data-hide="${esc(id)}">${gone ? 'Повернути вправу' : 'Прибрати вправу'}</button>${e.custom ? `<button class="link bad" data-delex="${esc(id)}">Видалити вправу</button>` : ''}<button class="link" data-a="${fromAdv ? 'advback' : 'close'}">${fromAdv ? '‹ До поради' : 'Закрити'}</button>`, { info: id, adv0: fromAdv });
}
function workoutDlg(id) {
  const w = S.get('workout', id); if (!w) return;
  show(`<h1 style="font-size:26px">${esc(w.title)}</h1><p class="why">${dateText(w.start)}${w.end ? `, ${Math.max(1, Math.round((w.end - w.start) / 6e4))} хв` : ''}${w.feel ? `, ${esc(w.feel.toLowerCase())}` : ''}</p>${w.note ? `<p class="box" style="margin-top:10px">${esc(w.note)}</p>` : ''}${w.items.map(i => { const e = exOf(i.ex); return `<div class="log"><span>${esc(e.name)}${i.feel ? `<br><small>${i.feel}</small>` : ''}</span><span>${i.sets.map(s => setLabel(e.kind, s)).join(', ')}${i.note ? '<br>' + esc(i.note) : ''}</span></div>`; }).join('')}${w.ai ? `<div class="box" style="margin-top:12px">${esc(w.ai)}</div>` : ''}${active() ? '' : `<button class="sec" data-reopen="${esc(id)}">Відкрити й виправити</button>`}<button class="link bad" data-delw="${esc(id)}">Видалити тренування</button><button class="link" data-a="close">Закрити</button>`);
}

// порада: що радить ШІ, а вагу рахує додаток з історії
const tip = o => { const e = exOf(o.exercise), h = hist(e.id), s = suggest(e, h), n = o.sets || s.sets; return e.kind == 'c' ? (s.a ? `${num(s.a)} хв` : '') : e.kind == 's' ? `${num(n)} × ${s.b} с` : `${num(n)} × ${num(o.reps || s.b)}${h.length && s.a ? `, ${e.kind == 'a' ? 'допомога ' : ''}${num(s.a)} кг` : ''}`; };
const optCard = (o, btns) => { const e = exOf(o.exercise); return `<div class="opt">${row(e, `data-info="${esc(e.id)}"`, esc(tip(o)))}${o.why ? `<p>${esc(o.why)}</p>` : ''}<div class="row">${btns(o)}</div></div>`; };
const aiCard = m => `<div class="box ${m.me ? 'me' : ''}">${esc(m.text)}</div>${(m.options || []).map(o => optCard(o, o => `<button class="cta" data-take="${esc(o.exercise)}">Зробити</button><button class="sec" data-no="${esc(o.exercise)}">Немає в залі</button>`)).join('')}`;
const QUICK = () => [active() ? 'Що далі?' : 'Що сьогодні робити?', 'Що я недовантажую?', 'Яку вагу взяти далі?', 'Тренажер зайнятий, чим замінити?', 'Як мій прогрес?'];
const aiView = () => `<div class="scroll"><div class="hd"><h1>Тренер</h1>${ui.chat.length ? '<button class="sec act" data-a="clearchat">Очистити</button>' : ''}</div>${ui.chat.map(aiCard).join('') || '<div class="empty">Бачу твої тренування, план, відчуття й травми. Запитай, що робити далі, яку вагу взяти або чим замінити вправу.</div>'}${ui.asking ? '<p class="why">Думаю…</p>' : ''}${note()}</div><form class="foot" id="askF"><div class="chips" style="margin-bottom:4px">${QUICK().map(q => `<button type="button" data-quick="${q}" ${ui.asking ? 'disabled' : ''}>${q}</button>`).join('')}</div><div class="row"><input class="q" style="margin:4px 0" id="askQ" placeholder="Своє запитання" aria-label="Запитання до ШІ" maxlength="1000"><button class="icon" aria-label="Надіслати" ${ui.asking ? 'disabled' : ''}>↑</button></div></form>`;
const failed = r => r.error == 'auth' ? 'Увійди ще раз, і спитаємо.' : r.error || 'Щось пішло не так.';
async function askAi(body) { try { return await S.ask({ ...body, workout: active()?.id }); } catch { return { error: 'Немає інтернету. Порада буде, коли з\'явиться зв\'язок.' }; } }
function keepChat() { try { localStorage.setItem('gymchat', JSON.stringify(ui.chat = ui.chat.slice(-30))); } catch { /* не страшно */ } }
async function ask(mode, question) {
  if (ui.asking) return;
  const history = ui.chat.filter(m => !m.err).slice(-8).map(m => ({ me: m.me, text: m.text + (m.options?.length ? ' Варіанти: ' + m.options.map(o => exOf(o.exercise).name).join(', ') : '') }));
  ui.ex = null; ui.tab = 'ai'; ui.asking = true; ui.chat.push({ me: 1, text: question || 'Що робити далі?' }); render();
  const r = await askAi({ mode, question, history });
  ui.asking = false; ui.chat.push(r.text ? { text: r.text, options: r.options } : { text: failed(r), err: 1 }); keepChat(); if (ui.tab == 'ai') render();
}
// "Порадитись з ШІ" у вікні додавання вправи
let adv = null;
const advTarget = () => { const w = active(), d = ui.editDay ? S.get('day', ui.editDay) : w ? null : today(); return d ? { title: d.name, list: d.ex } : { title: w?.title || 'Вільне тренування', list: w ? w.items.map(i => i.ex) : [] }; };
function adviseDlg() {
  if (!adv) return;
  const o = adv.options || [];
  show(`<h1>Порада ШІ</h1><p class="why">${esc(advTarget().title)}${adv.group ? ', ' + esc(adv.group.toLowerCase()) : ''}</p><form class="row" id="advF"><input class="q" id="advQ" value="${esc(adv.wish)}" placeholder="Побажання: на біцепс, без штанги" aria-label="Побажання" maxlength="300"><button class="icon" aria-label="Запитати" ${adv.busy ? 'disabled' : ''}>↑</button></form>${adv.busy ? '<p class="why" role="status" style="margin-bottom:14px">Дивлюся твій план, історію й травми…</p>' : `<div class="box" role="status">${esc(adv.text)}</div>`}${o.map(o => optCard(o, o => adv.added.includes(o.exercise) ? '<button class="sec" disabled>Додано</button>' : `<button class="cta" data-advadd="${esc(o.exercise)}">Додати</button>`)).join('')}${adv.busy ? '' : `<button class="sec" data-a="advmore">${o.length ? 'Інші варіанти' : 'Спробувати ще раз'}</button>`}<button class="link" data-a="${adv.added.length ? 'close' : 'add'}">${adv.added.length ? 'Готово' : 'До списку вправ'}</button>`, { adv: 1 });
}
async function advise(wish = '', seen = []) {
  const me = adv = { wish, seen, group: ui.group, busy: true, added: adv?.added || [], options: [], text: '' };
  adviseDlg();
  const r = await askAi({ mode: 'pick', question: wish, group: me.group, seen, ...advTarget() });
  if (adv != me) return;
  Object.assign(me, { busy: false, text: r.text || failed(r), options: r.options || [], seen: [...seen, ...(r.options || []).map(o => o.exercise)] });
  if (dlg.open && dstate.adv) adviseDlg();
}

function listHtml(attr) {
  if (attr == 'manage') return manageHtml();
  const q = ui.q.trim().toLowerCase();
  const a = lib().filter(e => (!ui.group || ui.part || e.group == ui.group) && (!ui.part || e.main?.includes(ui.part) || e.help?.includes(ui.part)) && !off(e.id) && (e.name + ' ' + e.group + ' ' + e.muscles).toLowerCase().includes(q));
  if (ui.part) a.sort((x, y) => !!y.main?.includes(ui.part) - !!x.main?.includes(ui.part));
  return a.map(e => row(e, `${attr}="${esc(e.id)}"`, esc(e.main?.length ? cap(e.main.map(m => musOf(m)?.name || m).join(', ')) : e.group) + (ui.part && !e.main?.includes(ui.part) ? ', цей допомагає' : '') + (e.unsure ? ', звір у залі' : ''))).join('') + (a.length ? '' : '<div class="empty">Нічого не знайшов.</div>') + `<button class="plus" data-a="custom">+ Своя вправа${q ? ': ' + esc(ui.q.trim()) : ''}</button>`;
}
const partChips = () => { const a = MUS.filter(m => m.group == ui.group); return a.map(m => `<button data-part="${m.id}" aria-pressed="${ui.part == m.id}">${cap(m.name)}</button>`).join(''); };
const groups = () => `<div class="chips">${['', ...Object.keys(COL)].map(g => `<button data-group="${g}" aria-pressed="${ui.group == g}">${g || 'Усі'}</button>`).join('')}</div><div class="chips sub" id="parts">${partChips()}</div>`;
// керування: прибрати тренажер, якого немає в залі, або повернути
const eqEx = n => LIB.filter(e => e.need.some(a => a.includes(n)));
function manageHtml() {
  const p = me(), gone = p.gone || [], q = ui.q.trim().toLowerCase(), hit = s => s.toLowerCase().includes(q);
  if (ui.gone) {
    const eq = EQ.filter(x => gone.includes(x.no) && hit(x.name)), ex = lib().filter(e => p.hidden?.includes(e.id) && hit(e.name));
    return eq.map(x => eqRow(x, true)).join('') + (ex.length ? '<h2>Окремі вправи</h2>' + ex.map(e => `<div class="row" style="margin-bottom:8px">${row(e, `data-info="${esc(e.id)}"`, esc(e.group))}<button class="sec act" data-hide="${esc(e.id)}">Повернути</button></div>`).join('') : '') || '<div class="empty">Нічого не прибрано.</div>';
  }
  const list = EQ.filter(x => !gone.includes(x.no) && hit(x.name));
  return [...new Set(list.map(x => x.group))].map(g => `<h2>${esc(g)}</h2>` + list.filter(x => x.group == g).map(x => eqRow(x)).join('')).join('') || '<div class="empty">Нічого не знайшов.</div>';
}
function eqRow(x, gone) {
  const ex = eqEx(x.no), e = ex.find(e => e.need[0][0] == x.no) || ex[0];
  return `<div class="row" style="margin-bottom:8px"><button class="it ${gone ? 'off' : ''}" style="margin:0" data-info="${e.id}"><span class="sq" style="background:${col(e)}">${art(e)}</span><span><b>${esc(x.name)}</b><small>${x.unsure ? 'звір у залі' : `${ex.length} ${plural(ex.length, 'вправа', 'вправи', 'вправ')}`}</small></span><span></span></button><button class="sec act ${gone ? '' : 'bad'}" data-eq="${x.no}" aria-label="${gone ? 'Повернути' : 'Прибрати'}: ${esc(x.name)}">${gone ? 'Повернути' : 'Прибрати'}</button></div>`;
}
const manageView = () => `<div class="scroll"><div class="hd"><h1>Що є в залі</h1><button class="cta act" data-a="manage">Готово</button></div><input class="q" id="q" value="${esc(ui.q)}" placeholder="Пошук" aria-label="Пошук тренажера"><div class="chips"><button data-gone="" aria-pressed="${!ui.gone}">У залі: ${EQ.length - (me().gone || []).length}</button><button data-gone="1" aria-pressed="${ui.gone}">Прибрані: ${(me().gone || []).length + lib().filter(e => me().hidden?.includes(e.id)).length}</button></div><div id="list" data-attr="manage">${manageHtml()}</div></div>`;
const libView = () => ui.manage ? manageView() : `<div class="scroll"><div class="hd" style="margin:0"><h1>Тренажери</h1><button class="sec act" style="margin:0" data-a="manage">Керувати</button></div><input class="q" id="q" value="${esc(ui.q)}" placeholder="Пошук" aria-label="Пошук вправи">${groups()}<div id="list" data-attr="data-info">${listHtml('data-info')}</div></div>`;
function addDlg() {
  ui.q = ''; ui.group = ''; ui.part = ''; adv = null;
  const w = active(), d = w && days().find(x => x.id == w.dayId);
  show(`<h1>Яка вправа?</h1><button class="cta" style="margin-top:14px" data-a="advise">Порадитись з ШІ</button>${d && !ui.editDay ? `<label class="row" style="margin-top:12px;min-height:44px"><input type="checkbox" id="plan" style="flex:none;width:24px;height:24px" ${d.ex.length ? '' : 'checked'}><span>Додати й у план: ${esc(d.name)}</span></label>` : ''}<input class="q" id="q" placeholder="Пошук" aria-label="Пошук вправи">${groups()}<div id="list" data-attr="data-pick">${listHtml('data-pick')}</div><button class="link" data-a="close">Закрити</button>`, { add: 1 });
}
function customDlg() {
  show(`<h1>Своя вправа</h1><label class="lab" for="cn" style="margin-top:14px">Назва</label><input class="q" id="cn" value="${esc(ui.q.trim())}" maxlength="60"><label class="lab" for="cg">Група</label><select id="cg">${Object.keys(COL).map(g => `<option ${g == ui.group ? 'selected' : ''}>${g}</option>`).join('')}</select><label class="lab" for="ck">Що записувати</label><select id="ck"><option value="w">Вага й повтори</option><option value="b">Повтори</option><option value="s">Секунди</option><option value="c">Хвилини й кілометри</option></select><span class="lab">М'язи: натисни раз, якщо головний, двічі, якщо допоміжний</span><div class="pick" id="cm">${MUS.map(m => `<button data-cmus="${m.id}" data-lv="0" aria-label="${m.name}: ні">${cap(m.name)}</button>`).join('')}</div><button class="cta" data-a="savecustom">Зберегти</button><button class="link" data-a="close">Закрити</button>`);
}
function meDlg() {
  const p = me();
  show(`<h1>Про мене</h1><p class="why">Це бачить ШІ, коли дає поради.</p><label class="lab" for="inj" style="margin-top:14px">Травми, що болить, чого не можна</label><textarea id="inj" rows="3">${esc(p.injuries)}</textarea><label class="lab" for="goal">Мета</label><textarea id="goal" rows="2" placeholder="Набрати масу, схуднути, сила">${esc(p.goal)}</textarea><label class="lab" for="rs">Відпочинок між підходами, секунд</label><input class="q" id="rs" inputmode="numeric" value="${p.rest || 90}"><button class="cta" data-a="saveme">Зберегти</button><p class="src"><a href="api/export">Завантажити всі мої дані</a></p><p class="src">Малюнки: <a href="https://github.com/everkinetic/data">Everkinetic</a> і <a href="https://github.com/bryllim/workout-guide">Workout Guide</a> (Bryl Lim), <a href="https://github.com/AlexMollard/Open-Exercise-Art">Open Exercise Art</a> (Alex Mollard), <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>; перефарбовано й обрізано. Силует: <a href="https://github.com/soroojshehryar/react-muscle-highlighter">react-muscle-highlighter</a>, MIT.</p><button class="link" data-a="close">Закрити</button>`);
}
function finishDlg() {
  const w = active(), d = w.items.filter(i => i.sets.length), n = d.reduce((s, i) => s + i.sets.length, 0), mi = Math.max(1, Math.round((Date.now() - w.start) / 6e4));
  if (!d.length) return show(`<h1>Ще немає підходів</h1><p class="why" style="margin-bottom:14px">Порожнє тренування не збережеться.</p><button class="cta" data-a="drop">Скасувати тренування</button><button class="link" data-a="close">Ще тренуюсь</button>`);
  const rec = d.filter(i => isRecord(exOf(i.ex).kind, hist(i.ex), i.sets)).map(i => exOf(i.ex).name);
  show(`<h1>Гарна робота!</h1><div class="st"><div style="background:#ffc83d"><b>${mi}</b><span>${plural(mi, 'хвилина', 'хвилини', 'хвилин')}</span></div><div style="background:#5b9bff"><b>${d.length}</b><span>${plural(d.length, 'вправа', 'вправи', 'вправ')}</span></div><div style="background:#ff6b4a"><b>${n}</b><span>${plural(n, 'підхід', 'підходи', 'підходів')}</span></div></div>${rec.length ? `<div class="box"><b>Новий рекорд:</b> ${esc(rec.join(', '))}</div>` : ''}<h2>Як почуваєшся?</h2><div class="feel" id="wf">${['Погано', 'Так собі', 'Добре', 'Супер'].map(x => `<button data-wf="${x}" aria-pressed="${w.feel == x}">${x}</button>`).join('')}</div><textarea id="wn" rows="2" placeholder="Сон, енергія, що сподобалось" aria-label="Нотатка про тренування">${esc(w.note)}</textarea><button class="cta" data-a="save">Зберегти</button><button class="link" data-a="close">Ще тренуюсь</button>`);
}
async function saveWorkout() {
  const w = active(); w.note = $('wn').value.trim(); w.feel = document.querySelector('#wf [aria-pressed=true]')?.dataset.wf || '';
  finish(w, w.wasEnd || Date.now()); ui.vals = {}; ui.rest = 0; ui.day = undefined; ui.ex = null; render(1); lock();
  const nx = nextDay(days(), workouts());
  show(`<h1>Збережено</h1><p class="why" style="margin-bottom:14px">${nx ? 'Наступного разу: ' + esc(nx.name) : ''}</p><div class="box" id="rev">Питаю ШІ, як пройшло…</div><button class="cta" data-a="close">Готово</button>`);
  const box = $('rev'); let t;
  try { const r = await S.ask({ mode: 'review', workout: w.id }); t = r.text; if (t) { const x = S.get('workout', w.id); if (x) S.put('workout', { ...x, ai: t }); } } catch { /* без інтернету */ }
  if (t) box.textContent = t; else box.remove();
}

let dstate = {};
function show(html, st = {}) { dstate = st; $('dlgIn').innerHTML = html; if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0; }
const close = () => dlg.open && dlg.close();
dlg.addEventListener('close', () => { document.body.append($('toast')); ui.pt = undefined; $('dlgIn').innerHTML = ''; render(); });
dlg.addEventListener('click', ev => { if (ev.target == dlg) close(); });
let tt; function toast(t) { (dlg.open ? dlg : document.body).append($('toast')); $('toast').textContent = t; $('toast').hidden = false; clearTimeout(tt); tt = setTimeout(() => $('toast').hidden = true, 2600); }

// таймер, звук, екран не гасне
let ac; const wake = () => { try { ac ||= new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); } catch { /* без звуку */ } };
function beep() { if (!ac) return; [0, .25, .5].forEach(t => { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = 880; o.connect(g); g.connect(ac.destination); g.gain.setValueAtTime(.35, ac.currentTime + t); g.gain.exponentialRampToValueAtTime(.001, ac.currentTime + t + .2); o.start(ac.currentTime + t); o.stop(ac.currentTime + t + .2); }); }
let wl = null; async function lock() {
  if (!active()) { wl?.release().catch(() => { }); wl = null; return; }
  if (wl && !wl.released || document.hidden) return;
  try { wl = await navigator.wakeLock.request('screen'); } catch { wl = null; }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) lock(); });
function tick() {
  const p = n => String(n).padStart(2, '0'), w = active(), c = $('clock');
  if (w && c) { const s = Math.max(0, Math.floor((Date.now() - w.start) / 1000)); c.textContent = s >= 3600 ? Math.floor(s / 3600) + ':' + p(Math.floor(s / 60) % 60) + ':' + p(s % 60) : Math.floor(s / 60) + ':' + p(s % 60); }
  const l = Math.ceil((ui.rest - Date.now()) / 1000);
  if (ui.rest && l <= 0 && !ui.rang) { ui.rang = true; beep(); }
  if (ui.rest && l < -120) ui.rest = 0;
  const b = $('rest'); if (!b) return; b.hidden = !ui.rest;
  if (ui.rest) { $('restT').textContent = l > 0 ? `Відпочинок ${Math.floor(l / 60)}:${p(l % 60)}` : 'Час на підхід!'; b.style.setProperty('--p', Math.min(100, Math.max(0, l / ui.len * 100)) + '%'); }
}
setInterval(tick, 500);
const startRest = s => { ui.len = s; ui.rest = Date.now() + s * 1000; ui.rang = false; };
function openEx(id) { close(); if (!item(id).sets.length) delete ui.vals[id]; ui.ex = id; ui.edit = -1; ui.more = false; render(1); }
function moveDay(by) { const ds = days(), i = ds.findIndex(d => d.id == ui.editDay), o = ds[i + by]; if (!o) return; ds[i] = o; ds[i + by] = S.get('day', ui.editDay); ds.forEach((d, k) => { if (d.order != k) S.put('day', { ...d, order: k }); }); render(); }
function edDay(f) { const d = S.get('day', ui.editDay); f(d); S.put('day', d); render(); }
function hide(id, away) {
  const p = me(); p.hidden = (p.hidden || []).filter(x => x != id);
  if (away) p.hidden.push(id); else p.gone = (p.gone || []).filter(n => !exOf(id).need?.flat().includes(n)); // повернути вправу разом з її тренажером
  S.put('profile', p);
}
function eqToggle(n) { const p = me(), was = p.gone?.includes(n); p.gone = (p.gone || []).filter(x => x != n); if (!was) p.gone.push(n); S.put('profile', p); render(); }
// друге натискання підтверджує видалення
function sure(b, f) { if (b.dataset.sure) f(); else { b.dataset.sure = 1; b.textContent = b.classList.contains('icon') ? 'Точно?' : 'Точно видалити? Натисни ще раз'; b.classList.remove('icon'); } }

// перетягування: за ручку одразу, за саму картку після довгого натискання
const unhold = () => { clearTimeout(held); held = 0; if (missed && !drag) { missed = false; setTimeout(() => { if (!dlg.open) render(); }, 60); } };
const calm = matchMedia('(prefers-reduced-motion:reduce)');
function saveOrder(shown) {
  if (ui.editDay) { const d = S.get('day', ui.editDay); if (d) S.put('day', { ...d, ex: reorder(d.ex, shown) }); return; }
  const w = active();
  if (w) S.put('workout', { ...w, items: reorder(w.items.map(i => i.ex), shown).map(id => w.items.find(i => i.ex == id)) });
  else { const d = today(); if (d) S.put('day', { ...d, ex: reorder(d.ex, shown) }); }
}
const order = box => [...box.children].map(x => x.dataset.id);
function dragStart(el, ev) {
  clearTimeout(held); held = 0;
  if (!el.isConnected) return;
  const sc = el.closest('.scroll');
  drag = { el, sc, pid: ev.pointerId, y: ev.clientY, y0: ev.clientY + sc.scrollTop, top: el.offsetTop };
  el.classList.add('drag'); dragFrame();
}
function dragFrame() {
  if (!drag) return;
  const { el, sc } = drag, r = sc.getBoundingClientRect(), up = r.top + 70 - drag.y, down = drag.y - r.bottom + 70;
  if (up > 0) sc.scrollTop -= Math.min(14, up / 5); else if (down > 0) sc.scrollTop += Math.min(14, down / 5);
  const want = drag.top + drag.y + sc.scrollTop - drag.y0;
  const swap = (o, place) => { const was = o.offsetTop; place(o); if (!calm.matches) o.animate([{ transform: `translateY(${was - o.offsetTop}px)` }, { transform: 'none' }], 160); };
  // рухаємо сусідів, а не саму картку, інакше айфон губить дотик
  for (let o; (o = el.nextElementSibling) && want + el.offsetHeight > o.offsetTop + o.offsetHeight / 2;) swap(o, x => el.before(x));
  for (let o; (o = el.previousElementSibling) && want < o.offsetTop + o.offsetHeight / 2;) swap(o, x => el.after(x));
  el.style.transform = `translateY(${want - el.offsetTop}px)`;
  requestAnimationFrame(dragFrame);
}
function dragEnd(ok) {
  if (!drag) return unhold();
  const box = drag.el.parentNode; drag = null; missed = false; justDragged = Date.now();
  if (ok) saveOrder(order(box)); render();
}
let press = null;
document.addEventListener('pointerdown', ev => {
  const el = ev.target.closest('[data-sort]>[data-id]'); if (!el || drag || ev.button || !ev.isPrimary || el.parentNode.children.length < 2) return;
  press = { x: ev.clientX, y: ev.clientY };
  if (ev.target.closest('.grip')) { ev.target.setPointerCapture?.(ev.pointerId); dragStart(el, ev); }
  else if (ev.target.closest('.card,.it')) { clearTimeout(held); held = setTimeout(() => dragStart(el, ev), 380); }
});
document.addEventListener('pointermove', ev => {
  if (drag && ev.pointerId == drag.pid) drag.y = ev.clientY;
  else if (held && Math.hypot(ev.clientX - press.x, ev.clientY - press.y) > 8) unhold();
});
document.addEventListener('pointerup', ev => { if (!drag || ev.pointerId == drag.pid) dragEnd(true); });
// браузер може скасувати вказівник посеред довгого натискання, тоді палець ведуть події дотику
document.addEventListener('pointercancel', ev => { if (!drag) dragEnd(false); else if (ev.pointerId == drag.pid && ev.pointerType != 'touch') dragEnd(false); });
document.addEventListener('touchend', ev => { if (drag && !ev.touches.length) dragEnd(true); });
document.addEventListener('touchcancel', () => { if (drag) dragEnd(false); });
document.addEventListener('touchmove', ev => { if (drag) { ev.preventDefault(); drag.y = ev.touches[0].clientY; } }, { passive: false });
document.addEventListener('contextmenu', ev => { if (ev.target.closest('[data-sort]')) ev.preventDefault(); });
document.addEventListener('dragstart', ev => { if (ev.target.closest?.('[data-sort]')) ev.preventDefault(); });
document.addEventListener('click', ev => { if (Date.now() - justDragged < 300) { ev.stopPropagation(); ev.preventDefault(); } }, true);
document.addEventListener('keydown', ev => {
  const el = ev.target.closest?.('.grip') && ev.target.closest('[data-id]'); if (!el || !/^Arrow(Up|Down)$/.test(ev.key)) return;
  ev.preventDefault();
  const id = el.dataset.id, o = ev.key == 'ArrowUp' ? el.previousElementSibling : el.nextElementSibling; if (!o) return;
  ev.key == 'ArrowUp' ? o.before(el) : o.after(el);
  saveOrder(order(el.parentNode)); render(); app.querySelector(`[data-id="${CSS.escape(id)}"] .grip`)?.focus();
});

const ACT = {
  back() { ui.ex = null; render(1); }, close, add: addDlg, addday: addDlg, me: meDlg, fin: finishDlg, save: saveWorkout, custom: customDlg,
  next() { close(); ask('next'); },
  clearchat() { ui.chat = []; keepChat(); render(); },
  advise() { wantPlan = !!$('plan')?.checked; advise(); },
  advmore() { advise($('advQ').value.trim(), adv.seen); },
  nomore() { ui.ex = null; render(1); },
  go(b) { openEx(b.dataset.to); },
  log() {
    wake(); const e = exOf(ui.ex), v = pull();
    if (!v[0] && e.kind == 'c') return toast('Скільки хвилин?');
    const w = ensureActive(), it = itemIn(w, e.id), old = hist(e.id);
    if (ui.edit >= 0) { it.sets[ui.edit] = [v[0], v[1], it.sets[ui.edit][2]]; ui.edit = -1; }
    else { const was = it.sets.length && isRecord(e.kind, old, it.sets); it.sets.push([v[0], v[1], Date.now()]); ui.more = false; if (e.kind != 'c') startRest(+me().rest || 90); if (!was && isRecord(e.kind, old, it.sets)) toast('Новий рекорд!'); }
    S.put('workout', w); lock(); render();
  },
  delset(b) { sure(b, () => { const w = active(), it = itemIn(w, ui.ex); it.sets.splice(ui.edit, 1); ui.edit = -1; S.put('workout', w); render(); }); },
  more() { ui.more = true; render(); },
  r30() { const l = Math.max(0, (ui.rest - Date.now()) / 1000) + 30; startRest(l); tick(); }, rstop() { ui.rest = 0; tick(); },
  drop() { const w = active(); S.del('workout', w); ui.ex = null; close(); lock(); },
  editday() { const d = today(); if (d) ui.editDay = d.id; else return ACT.newday(); render(1); },
  meas: measDlg, measadd() { measAdd(); }, savemeas: saveMeas, painadd() { painDlg(); }, savepain: savePain, painlog: painLog,
  allmus() { ui.allMus = !ui.allMus; render(); },
  dayback() { ui.editDay = null; render(1); },
  newday() { const id = uid(); S.put('day', { id, name: 'Новий день', order: Math.max(-1, ...days().map(d => d.order)) + 1, ex: [] }); ui.editDay = ui.day = id; render(1); },
  dup() { moveDay(-1); }, ddown() { moveDay(1); },
  deld(b) { sure(b, () => { S.del('day', S.get('day', ui.editDay)); ui.editDay = null; ui.day = undefined; render(1); }); },
  saveme() { const p = me(); p.injuries = $('inj').value.trim(); p.goal = $('goal').value.trim(); p.rest = Math.min(600, Math.max(10, parseInt($('rs').value) || 90)); S.put('profile', p); close(); toast('Збережено'); },
  savecustom() { const name = $('cn').value.trim(); if (!name) return toast('Напиши назву'); const k = $('ck').value, id = 'my-' + uid(), cm = n => [...$('cm').children].filter(x => x.dataset.lv == n).map(x => x.dataset.cmus); S.put('custom', { id, name, group: $('cg').value, kind: k, start: k == 'c' ? 10 : k == 'w' ? 10 : 0, step: k == 's' || k == 'c' ? 5 : 2.5, main: cm(1), help: cm(2), muscles: [...cm(1), ...cm(2)].map(m => musOf(m).name).join(', '), custom: true }); if (ui.tab == 'lib') { ui.q = ''; close(); toast('Додано'); } else pickEx(id); },
  manage() { ui.manage = !ui.manage; ui.gone = false; ui.q = ''; ui.group = ''; ui.part = ''; render(1); },
  advback() { adviseDlg(); },
  relogin() { show(loginForm()); },
};
let wantPlan = false;
function pickEx(id) {
  if (ui.editDay) { edDay(d => { if (!d.ex.includes(id)) d.ex.push(id); }); close(); return; }
  addExercise(id, wantPlan); const w = active(); close(); if (w) openEx(id);
}
document.addEventListener('click', ev => {
  const b = ev.target.closest('button,[data-pt],[data-mus]'); if (!b) return; const d = b.dataset, e = ui.ex && exOf(ui.ex);
  if (d.a) ACT[d.a](b);
  else if (d.eq) eqToggle(+d.eq);
  else if ('gone' in d) { ui.gone = !!d.gone; render(1); }
  else if (d.tab) { ui.tab = d.tab; ui.manage = false; ui.q = ''; ui.group = ''; ui.part = ''; render(1); }
  else if (d.ex) openEx(d.ex);
  else if (d.quick) ask('chat', d.quick);
  else if (d.advadd) { if (active()) pickEx(d.advadd); else { const day = ui.editDay ? S.get('day', ui.editDay) : today(); if (!day) return addExercise(d.advadd), close(), openEx(d.advadd); if (!day.ex.includes(d.advadd)) { day.ex.push(d.advadd); S.put('day', day); } adv.added.push(d.advadd); const t = dlg.scrollTop; adviseDlg(); dlg.scrollTop = t; } }
  else if (d.info) infoDlg(d.info, dstate.adv);
  else if (d.step) { const v = pull(), k = +d.step[0]; v[k] = Math.max(k && e.kind != 'c' ? 1 : 0, +(v[k] + (d.step[1] == '+' ? 1 : -1) * steps(e)[k]).toFixed(2)); $('v' + k).value = num(v[k]); }
  else if (d.set) { const i = +d.set; if (ui.edit == i) { ui.edit = -1; delete ui.vals[e.id]; } else { ui.edit = i; ui.vals[e.id] = item(e.id).sets[i].slice(0, 2); } render(); }
  else if (d.feel) { const w = ensureActive(), it = itemIn(w, e.id); it.feel = it.feel == d.feel ? '' : d.feel; it.note = $('note').value; S.put('workout', w); render(); if (it.feel == 'Болить') painDlg(e.id); }
  else if (d.medit) measAdd(d.medit);
  else if (d.wf) for (const x of b.parentNode.children) x.setAttribute('aria-pressed', x == b);
  else if ('day' in d) { ui.day = d.day || null; const p = me(); if (d.day) p.nextDay = d.day; else delete p.nextDay; S.put('profile', p); render(); }
  else if (d.exdel) edDay(x => { x.ex.splice(+d.exdel, 1); });
  else if (d.mon) { ui.month = new Date(ui.month.getFullYear(), ui.month.getMonth() + +d.mon, 1); render(); }
  else if (d.w) workoutDlg(d.w);
  else if (d.pt) { ui.pt = +d.pt; const t = dlg.scrollTop; dstate.meas ? measDlg() : infoDlg(dstate.info, dstate.adv0); dlg.scrollTop = t; }
  else if (d.mf) { ui.mf = d.mf; ui.pt = undefined; const t = dlg.scrollTop; measDlg(); dlg.scrollTop = t; }
  else if (d.mdel) sure(b, () => { S.del('body', S.get('body', d.mdel)); ui.pt = undefined; measDlg(); });
  else if (d.pdel) sure(b, () => { S.del('pain', S.get('pain', d.pdel)); painLog(); });
  else if (d.one) for (const x of b.parentNode.children) x.setAttribute('aria-pressed', x == b && x.getAttribute('aria-pressed') != 'true');
  else if ('group' in d) { ui.group = d.group; ui.part = ''; for (const x of b.parentNode.children) x.setAttribute('aria-pressed', x == b); if ($('parts')) $('parts').innerHTML = partChips(); relist(); }
  else if (d.part) { ui.part = ui.part == d.part ? '' : d.part; for (const x of b.parentNode.children) x.setAttribute('aria-pressed', x.dataset.part == ui.part); relist(); }
  else if (d.goal) { const p = me(), n = Math.max(1, item(e.id).sets.length, Math.min(12, goal(e) + (d.goal == '+' ? 1 : -1))); pull(); p.sets = { ...p.sets, [e.id]: n }; S.put('profile', p); render(); refocus(`[data-goal="${d.goal}"]`); }
  else if (d.norm) { const p = me(), k = d.setName; p.norm = { ...p.norm, [k]: Math.max(1, Math.min(40, normOf(k) + (d.norm == '+' ? 1 : -1))) }; S.put('profile', p); render(); refocus(`[data-set-name="${CSS.escape(k)}"][data-norm="${d.norm}"]`); }
  else if (d.span) { ui.span = +d.span; render(); }
  else if (d.cmus) { const n = (+b.dataset.lv + 1) % 3; b.dataset.lv = n; b.className = ['', 'm2', 'm1'][n]; b.setAttribute('aria-label', musOf(d.cmus).name + [': ні', ': головний', ': допоміжний'][n]); }
  else if (d.mus) musDlg(d.mus);
  else if (d.pick) { wantPlan = !!$('plan')?.checked; pickEx(d.pick); }
  else if (d.addto) { wantPlan = false; pickEx(d.addto); }
  else if (d.take) { const w = ensureActive(); itemIn(w, d.take); S.put('workout', w); ui.tab = 'home'; openEx(d.take); }
  else if (d.no) { hide(d.no, true); ask('next', `Тренажера для вправи "${exOf(d.no).name}" немає в залі. Чим замінити?`); }
  else if (d.hide) { const away = !off(d.hide); hide(d.hide, away); if (dlg.open) close(); else render(); toast(away ? 'Прибрав' : 'Повернув'); }
  else if (d.delex) sure(b, () => { S.del('custom', S.get('custom', d.delex)); for (const x of days()) if (x.ex.includes(d.delex)) S.put('day', { ...x, ex: x.ex.filter(i => i != d.delex) }); close(); });
  else if (d.delw) sure(b, () => { S.del('workout', S.get('workout', d.delw)); close(); });
  else if (d.reopen) { const w = S.get('workout', d.reopen); S.put('workout', { ...w, wasEnd: w.end, end: 0, resumed: Date.now() }); ui.tab = 'home'; close(); render(1); }
});
const refocus = q => app.querySelector(q)?.focus({ preventScroll: true });
function relist() { const l = $('list'); l.innerHTML = listHtml(l.dataset.attr); }
let nt; document.addEventListener('input', ev => {
  const t = ev.target;
  if (t.id == 'q') { ui.q = t.value; relist(); }
  if (t.id == 'note') { const id = ui.ex, v = t.value; clearTimeout(nt); nt = setTimeout(() => { const w = active(); if (w) { itemIn(w, id).note = v; S.put('workout', w); } }, 400); }
  if (t.id == 'dname') { const d = S.get('day', ui.editDay); if (d) S.put('day', { ...d, name: t.value.trim() || 'День' }); }
});
document.addEventListener('change', ev => { if (ev.target.id == 'md' && ev.target.value) measAdd(ev.target.value); if (/^v[01]$/.test(ev.target.id)) pull(); });
document.addEventListener('focusin', ev => { if (/^v[01]$/.test(ev.target.id)) ev.target.select(); });
document.addEventListener('submit', async ev => {
  ev.preventDefault();
  if (ev.target.id == 'advF') { const q = $('advQ').value.trim(); advise(q); }
  if (ev.target.id == 'askF') { const q = $('askQ').value.trim(); if (q) ask('chat', q); }
  if (ev.target.id == 'login') { try { await S.login($('pw').value); seed(); close(); render(1); } catch (x) { $('pwErr').textContent = x.message == 'Failed to fetch' || x.message == 'Load failed' ? 'Немає інтернету' : x.message; } }
});
// не перемальовувати, коли людина саме щось вводить
S.listen(fresh => { if (fresh) closeStale(); if (!dlg.open && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) && (fresh || ui.tab == 'home' && !ui.ex)) render(); });

closeStale(); render(); lock();
S.sync().then(() => { if (!S.status.login && !S.status.offline) seed(); render(); });
// нова версія: перевіряємо щоразу, коли відкрили додаток, і перезапускаємось самі, якщо нічого не перервемо
if ('serviceWorker' in navigator) {
  const sw = navigator.serviceWorker; let fresh = false, had = !!sw.controller;
  const reload = () => { if (fresh && !active() && !dlg.open && !drag && !ui.editDay && !ui.asking && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName)) location.reload(); };
  sw.addEventListener('controllerchange', () => { if (had) { fresh = true; reload(); } had = true; });
  sw.register('sw.js').then(reg => { document.addEventListener('visibilitychange', () => { if (document.hidden) return; reload(); reg.update().catch(() => { }); }); return sw.ready; }).then(r => r.active.postMessage('art')).catch(() => { });
}
