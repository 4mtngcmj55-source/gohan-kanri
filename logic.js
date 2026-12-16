// 画面に関係ない計算だけを置く（test.mjs で確かめられるように）
import { FOODS, PRICE_DATE, EST_PRICE } from './data.js';
import { RECIPES, RICE } from './recipes.js';

export const F = Object.fromEntries(FOODS.map(f => [f.id, f]));
export const NUT = ['kcal', 'pro', 'fat', 'fib', 'salt', 'ca', 'fe', 'vc'];
export const NUT_JA = { kcal: 'エネルギー', pro: 'たんぱく質', fat: '脂質', fib: '食物繊維', salt: '食塩', ca: 'カルシウム', fe: '鉄', vc: 'ビタミンC' };
export const NUT_U = { kcal: 'kcal', pro: 'g', fat: 'g', fib: 'g', salt: 'g', ca: 'mg', fe: 'mg', vc: 'mg' };

// 厚生労働省「日本人の食事摂取基準（2025年版）」。エネルギーは身体活動レベル「ふつう」の推定必要量（参考表2）、
// たんぱく質・カルシウム・鉄・ビタミンCは推奨量、食物繊維・食塩は目標量（食塩は「未満」）
const T = (kcal, pro, fib, salt, ca, fe, vc) => ({ kcal, pro, fib, salt, ca, fe, vc });
const STD = {
  m: { 15: T(2850, 65, 19, 7.5, 800, 9, 100), 18: T(2600, 65, 20, 7.5, 800, 7, 100), 30: T(2750, 65, 22, 7.5, 750, 7.5, 100), 50: T(2650, 65, 22, 7.5, 750, 7, 100), 65: T(2350, 60, 21, 7.5, 750, 7, 100), 75: T(2250, 60, 20, 7.5, 750, 6.5, 100) },
  f: { 15: T(2300, 55, 18, 6.5, 650, 6.5, 100), 18: T(1950, 50, 18, 6.5, 650, 6, 100), 30: T(2050, 50, 18, 6.5, 650, 6, 100), 50: T(1950, 50, 18, 6.5, 650, 6, 100), 65: T(1850, 50, 18, 6.5, 650, 6, 100), 75: T(1750, 50, 17, 6.5, 600, 5.5, 100) }
};
const FE_M = { 15: 11, 18: 10, 30: 10.5, 50: 10.5 };   // 月経ありの鉄の推奨量
export const AGES = { 15: '15〜17歳', 18: '18〜29歳', 30: '30〜49歳', 50: '50〜64歳', 65: '65〜74歳', 75: '75歳以上' };
export function target(set) {
  const sex = set.sex === 'fm' ? 'f' : set.sex, s = STD[sex] && STD[sex][set.age];
  if (!s) return null;
  return set.sex === 'fm' && FE_M[set.age] ? { ...s, fe: FE_M[set.age] } : s;
}

// ---------- 日付 ----------
const DAY = 864e5;
export const ymd = d => { const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
const at0 = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d).getTime(); };
export const addDays = (s, n) => { const d = new Date(at0(s)); d.setDate(d.getDate() + n); return ymd(d); };
export const daysTo = (s, today) => Math.round((at0(s) - at0(today)) / DAY);

// ---------- 在庫 ----------
// 1件: {k, id, n, g, exp, by:'label'（表示を読んだ）|'user'（自分で入れた）|'est'（目安）, frozen}
export const nameOf = it => F[it.id] ? F[it.id].n : it.n;
export function estExp(id, today, frozen) {
  if (frozen) return addDays(today, 30);
  return F[id] && F[id].d ? addDays(today, F[id].d) : null;
}
// 期限を過ぎたときに献立に使わないもの
const RISKY = new Set(['肉', '魚', '卵・乳・大豆']);
export function status(it, today) {
  if (!it.exp) return { d: null, lv: 'unknown', use: true };
  const d = daysTo(it.exp, today), f = F[it.id];
  if (d < 0) return { d, lv: 'over', use: !(it.by !== 'est' || !f || RISKY.has(f.c) || it.id === 'moyashi') };
  return { d, lv: d <= 1 ? 'now' : d <= 3 ? 'soon' : 'ok', use: true };
}
export function stockOf(pantry, today) {
  const m = {};
  for (const it of pantry) { if (!F[it.id] || !status(it, today).use) continue; m[it.id] = (m[it.id] || 0) + it.g; }
  return m;
}

// ---------- 量の表し方 ----------
export function frac(x) {
  if (x < 0.06) return '少し';
  if (x >= 10) return String(Math.round(x));
  const w = Math.floor(x + 1e-9), r = x - w, c = [[0, ''], [.125, '1/8'], [.25, '1/4'], [.333, '1/3'], [.5, '1/2'], [.667, '2/3'], [.75, '3/4'], [1, '+']];
  const b = c.reduce((a, q) => Math.abs(q[0] - r) < Math.abs(a[0] - r) ? q : a);
  if (b[1] === '+') return String(w + 1);
  if (!b[1]) return w ? String(w) : '1/8';
  return w ? `${w}と${b[1]}` : b[1];
}
export function qty(id, g) {
  const f = F[id]; if (!f) return `${Math.round(g)}g`;
  if (f.c === '調味料') {
    if (id === 'salt' && g < 3) return g < .9 ? `${g.toFixed(1)}g（ひとつまみ）` : `${g.toFixed(1)}g（小さじ${frac(g / 6)}）`;
    if (f.u !== '小さじ') return `${+g.toFixed(1)}g（${frac(g / f.g)}${f.u}）`;
    const t = g / f.g; return t >= 2.75 ? `大さじ${frac(t / 3)}` : `小さじ${frac(t)}`;
  }
  if (f.u === 'g' || f.u === 'ml') return `${Math.round(g)}${f.u}`;
  return `${Math.round(g)}g（約${frac(g / f.g)}${f.u}）`;
}

// ---------- 栄養 ----------
export function nutri(ing) {
  const o = Object.fromEntries(NUT.map(k => [k, 0])); o.veg = 0; o.unknown = [];
  for (const { id, g, n } of ing) {
    const f = F[id]; if (!f) { o.unknown.push(n || id); continue; }
    NUT.forEach((k, i) => o[k] += f.nu[i] * g / 100);
    if (f.c === '野菜' || f.c === 'きのこ') o.veg += g;
  }
  return o;
}

// ---------- 体調 ----------
export const CONDS = {
  tired: { n: '疲れぎみ', want: ['pro', 'fe'], tags: { warm: 4, digest: 4 }, maxE: 1, why: '疲れぎみなので、手間が少なくたんぱく質がとれるものに' },
  cold: { n: 'かぜっぽい', want: ['vc', 'pro'], tags: { warm: 12, digest: 10, raw: -40, hearty: -5 }, maxE: 1, why: 'かぜっぽいので、あたたかく食べやすいものに' },
  stomach: { n: '胃腸が重い', want: [], tags: { digest: 20, hearty: -22, raw: -40, warm: 5 }, why: '胃腸が重いので、脂が少なくやさしいものに', lowFat: true },
  bowel: { n: '便秘ぎみ', want: ['fib'], tags: {}, why: '便秘ぎみなので、食物繊維が多いものに' },
  noapp: { n: '食欲がない', want: ['pro'], tags: { light: 12, digest: 8, hearty: -12 }, why: '食欲がないので、さっぱりしたものに' },
  train: { n: '運動した', want: ['pro'], tags: { hearty: 5 }, why: '運動した日なので、たんぱく質を多めに' },
  iron: { n: '鉄が気になる', want: ['fe', 'vc'], tags: {}, why: '鉄が気になるので、鉄とビタミンCが多いものに' }
};

// 食べた記録から足りない栄養を出す。1食＝1日の1/3として比べる
// log: {d, t:'meal'|'extra', n, dishes, nut}（nut は1人分）
export function gaps(log, tgt, today) {
  const rec = log.filter(l => { const d = daysTo(l.d, today); return d <= 0 && d > -7; });
  const meals = rec.filter(l => l.t === 'meal').length;
  if (!tgt || meals < 3) return { meals, ready: false, low: [], ratio: {} };
  const ratio = {};
  for (const k of ['kcal', 'pro', 'fib', 'ca', 'fe', 'vc', 'salt']) ratio[k] = rec.reduce((a, l) => a + (l.nut[k] || 0), 0) / (tgt[k] * meals / 3);
  const low = ['pro', 'fib', 'ca', 'fe', 'vc'].filter(k => ratio[k] < .8).sort((a, b) => ratio[a] - ratio[b]);
  return { meals, ready: true, ratio, low };
}

// 食べられないもの（アレルギー・苦手）
export function blocked(id, set) {
  const f = F[id]; if (!f) return false;
  return (set.ng || []).includes(id) || f.ag.some(a => (set.allergy || []).includes(a));
}

// ---------- 献立 ----------
const isSeason = f => f.c === '調味料';
export function urgency(pantry, today) {
  const urg = {};
  for (const it of pantry) {
    const s = status(it, today); if (!s.use || !F[it.id] || s.d == null) continue;
    const w = s.d <= 0 ? 30 : s.d <= 1 ? 24 : s.d <= 3 ? 13 : s.d <= 5 ? 5 : 0;
    urg[it.id] = Math.max(urg[it.id] || 0, w);
  }
  return urg;
}
// 1人分の材料費（家にある食材も、買ったときの値段で数える）
export function cost(dishes, prices = [], today) {
  let y = 0;
  for (const d of dishes) for (const x of d.ing) { const p = F[x.id] && priceOf(x.id, prices, today).y; if (p) y += p * x.g / 100; }
  return Math.round(y);
}
// opt: {pantry, today, people, limit, effort, conds[], set, log, out[], skip[], meal, prices[]}
export function plan(opt) {
  const { pantry, today, people = 1, limit = 40, effort = 2, conds = [], set = {}, log = [], out = [], skip = [], meal, prices = [] } = opt;
  const stock = stockOf(pantry, today), tgt = target(set), gap = gaps(log, tgt, today), urg = urgency(pantry, today);
  const C = conds.map(c => CONDS[c]).filter(Boolean), want = [...new Set([...C.flatMap(c => c.want), ...gap.low])];
  const recent = {};
  log.forEach(l => { const d = -daysTo(l.d, today); if (d >= 0 && d < 5) (l.dishes || []).forEach(n => recent[n] = Math.max(recent[n] || 0, 5 - d)); });
  const noRaw = C.some(c => c.tags.raw < 0);
  const pool = RECIPES.filter(r => !r.ing.some(x => blocked(x.id, set)) && r.t <= limit && !(noRaw && r.tag.includes('raw')));
  // 組み合わせが多いので、材料が家にあるものを先にしぼる
  const pre = r => {
    let s = 0;
    for (const { id, g } of r.ing) { if (isSeason(F[id])) continue; const h = Math.min(1, (stock[id] || 0) / (g * people)); s += h * (1 + (urg[id] || 0) / 8) - (1 - h) * 1.3; }
    for (const c of C) for (const t of r.tag) s += (c.tags[t] || 0) / 12;
    return s - (recent[r.n] || 0) * .5;
  };
  const top = (role, n) => pool.filter(r => r.role === role).map(r => [pre(r), r]).sort((a, b) => b[0] - a[0]).slice(0, n).map(x => x[1]);
  const riceOk = !blocked('rice', set), sides = [null, ...top('side', 12)], soups = [null, ...top('soup', 6)], bases = [...top('main', 16), ...top('one', 10)];
  const ctx = { stock, urg, people, C, want, tgt, effort, recent, out, meal, prices, today }, res = [];
  for (const b of bases) for (const sd of sides) for (const sp of soups) {
    const dishes = [b, sd, sp].filter(Boolean);
    const time = Math.max(...dishes.map(d => d.t)) + (dishes.length - 1) * 4;   // 同時に進める前提の目安
    if (time > limit) continue;
    if (b.role === 'main' && riceOk) dishes.unshift(RICE);
    const r = score(dishes, time, ctx);
    if (!skip.includes(r.base)) res.push(r);
  }
  res.sort((a, b) => b.score - a.score);
  const pick = [];
  for (const r of res) { if (pick.some(p => p.base === r.base)) continue; pick.push(r); if (pick.length === 3) break; }
  return { plans: pick, gap, tgt, want };
}

// 在庫と照らし合わせて、使う量・足りない量を出す
export function match(dishes, people, stock, out = []) {
  const need = {}, used = {}, missing = [], noSeason = [];
  for (const d of dishes) for (const x of d.ing) if (F[x.id]) need[x.id] = (need[x.id] || 0) + x.g * people;
  for (const id in need) {
    if (isSeason(F[id])) { if (out.includes(id)) noSeason.push(id); continue; }
    const h = Math.min(stock[id] || 0, need[id]);
    if (h > 0) used[id] = h;
    if (need[id] - h > need[id] * .15) missing.push({ id, g: need[id] - h });
  }
  return { need, used, missing, noSeason };
}

function score(dishes, time, c) {
  const { need, used, missing, noSeason } = match(dishes, c.people, c.stock, c.out);
  let s = -8 * noSeason.length;
  for (const id in used) s += Math.min(1, used[id] / need[id]) * (5 + (c.urg[id] || 0));
  for (const m of missing) s -= (need[m.id] / c.people >= 60 ? 20 : 9) * (m.g / need[m.id]) * (m.id === 'rice' ? .5 : 1);
  const nut = nutri(dishes.flatMap(d => d.ing));
  const e = Math.max(...dishes.map(d => d.e)), maxE = Math.min(c.effort, ...c.C.map(x => x.maxE || 3));
  // 手間がかからないこと・安いことを重く見る
  const yen = cost(dishes, c.prices, c.today);
  s -= Math.max(0, e - maxE) * 14 + (e - 1) * 8; s -= time * .45; s -= yen * .06;
  // 栄養：1食＝1日の1/3。基準が未設定のときは、おおまかな量で並べるだけ（画面に割合は出さない）
  const t = c.tgt;
  if (t) {
    const q = k => nut[k] / (t[k] / 3);
    for (const k of ['pro', 'fib', 'ca', 'fe', 'vc']) s += Math.min(1, q(k)) * (c.want.includes(k) ? 12 : 4);
    s -= Math.max(0, q('salt') - 1) * 12; s -= Math.max(0, q('kcal') - 1.25) * 10;
  } else {
    const ref = { pro: 25, fib: 7, ca: 250, fe: 3, vc: 33 };
    s += Math.min(1, nut.pro / 20) * 8; c.want.forEach(k => s += Math.min(1, nut[k] / ref[k]) * 10);
    s -= Math.max(0, nut.salt - 2.5) * 5;
  }
  s += Math.min(1, nut.veg / 120) * 10;
  for (const x of c.C) {
    for (const d of dishes) for (const g of d.tag) s += (x.tags[g] || 0) / Math.max(1, dishes.length - 1);
    if (x.lowFat) s -= Math.max(0, nut.fat - 15) * .8;
  }
  if (c.meal === 'asa') s -= dishes.filter(d => d.tag.includes('hearty')).length * 6;
  for (const d of dishes) s -= (c.recent[d.n] || 0) * 5;
  // 同じ食材ばかりにしない
  const cnt = {};
  dishes.forEach(d => d.ing.forEach(x => { if (!isSeason(F[x.id])) cnt[x.id] = (cnt[x.id] || 0) + 1; }));
  Object.values(cnt).forEach(n => s -= (n - 1) * 7);
  const base = dishes.find(d => d.role === 'main' || d.role === 'one');
  return { base: base.id, dishes, time, effort: e, yen, score: s, used, missing, noSeason, nut, urgent: Object.keys(used).filter(id => (c.urg[id] || 0) >= 13) };
}

// 食べたあとに在庫を減らす（期限の早いものから）
export function consume(pantry, dishes, people, today) {
  const need = {};
  for (const d of dishes) for (const x of d.ing) if (F[x.id] && !isSeason(F[x.id])) need[x.id] = (need[x.id] || 0) + x.g * people;
  const all = pantry.map(x => ({ ...x })).sort((a, b) => (a.exp || '9') < (b.exp || '9') ? -1 : 1), hit = new Set();
  for (const it of all) {
    if (!need[it.id] || !status(it, today).use) continue;
    const g = Math.min(it.g, need[it.id]); it.g -= g; need[it.id] -= g; hit.add(it);
  }
  return all.filter(it => !hit.has(it) || it.g > Math.max(1, F[it.id].g * .04));
}

// ---------- 買い物 ----------
// prices: [{id, per100, d}] 自分で入れた値段・チラシから読んだ値段
export function priceOf(id, prices, today) {
  const f = F[id], mine = prices.filter(p => p.id === id).sort((a, b) => a.d < b.d ? 1 : -1);
  const now = mine.find(p => daysTo(p.d, today) >= -3);
  const old = mine.filter(p => p !== now).map(p => p.per100).sort((a, b) => a - b);
  const own = old.length >= 2, usual = own ? old[Math.floor(old.length / 2)] : f && f.p;
  if (now) return { y: now.per100, src: 'mine', d: now.d, ratio: usual ? now.per100 / usual : null, vs: own ? 'いつもの値段' : '全国平均' };
  if (f && f.p) return { y: f.p, src: 'maff', d: PRICE_DATE, ratio: daysTo(PRICE_DATE, today) >= -35 && f.r ? f.r : null, vs: '平年' };
  if (mine[0]) return { y: mine[0].per100, src: 'mine', d: mine[0].d, ratio: null };
  if (EST_PRICE[id]) return { y: EST_PRICE[id], src: 'est', ratio: null };
  return { y: null, ratio: null };
}
// 1回に買う量の目安
const PACK = { rice: 2000, milk: 1000, egg: 500, yogurt: 400, pasta: 500, wakame: 20, bread: 360, kimchi: 200, banana: 400, cheese: 126, bacon: 70, ham: 48, wiener: 108, ebi: 120, asari: 200, sasami: 180, shiitake: 72, natto: 135, shoga: 36, ninniku: 36 };
export function buyAmount(id, people) {
  const f = F[id];
  if (PACK[id]) return PACK[id];
  if (['hakusai', 'cabbage', 'daikon', 'kabocha'].includes(id)) return people > 2 ? f.g : f.g / (id === 'hakusai' || id === 'kabocha' ? 4 : 2);
  if (f.u === 'g') return Math.max(200, 100 * people);
  if (f.u === '切れ') return f.g * Math.max(2, people);
  if (f.c === 'きのこ') return f.g * Math.max(1, Math.ceil(people / 2));
  if (f.g < 60) return f.g * Math.ceil(120 / f.g);
  return f.g * Math.max(1, Math.ceil(people * 100 / f.g));
}
// いつも切らしたくないもの（設定で変えられる）と、残りが少ないとみなす量
export const STAPLES = ['rice', 'egg', 'milk', 'tamanegi', 'ninjin', 'momen', 'natto'];
export const lowLine = (id, people) => id === 'rice' ? 225 * people : id === 'milk' ? 200 * people : Math.max(F[id].g, 60 * people);

// 1回に食べる量の目安。栄養がどれだけ補えるかを比べるときに使う
const SERVE = { milk: 200, yogurt: 120, wakame: 2, cheese: 18, shirasu: 15, kimchi: 40, aburaage: 20, natto: 45, egg: 50, shoga: 5, ninniku: 5, bacon: 34, ham: 24, wiener: 54, chikuwa: 30, maguro: 80 };
const serve = f => SERVE[f.id] || (f.c === '肉' || f.c === '魚' ? 90 : f.c === '果物' ? 100 : 80);
const GENTLE = ['kinu', 'udon', 'tara', 'daikon', 'sasami', 'egg'], EASY = ['udon', 'kinu', 'egg', 'yogurt', 'mikan', 'banana'];

export function shopping(opt) {
  const { pantry, today, people = 1, conds = [], set = {}, log = [], prices = [], out = [], menu = null, budget = null, staples = STAPLES } = opt;
  const stock = stockOf(pantry, today), tgt = target(set), gap = gaps(log, tgt, today), month = +today.slice(5, 7), C = conds.map(c => CONDS[c]).filter(Boolean);
  const ref = tgt || { pro: 60, fib: 19, ca: 700, fe: 7, vc: 100 };
  const list = [];
  for (const id of out) if (F[id] && !blocked(id, set)) list.push({ id, g: null, score: 60, must: true, why: [['stock', '切れている']], price: priceOf(id, prices, today) });
  const miss = {}; if (menu) menu.missing.forEach(m => miss[m.id] = m.g);
  const lowFat = C.some(c => c.lowFat), noRaw = C.some(c => c.tags.raw < 0);
  for (const f of FOODS) {
    if (f.c === '調味料' || blocked(f.id, set)) continue;
    const have = stock[f.id] || 0, line = lowLine(f.id, people), st = staples.includes(f.id), why = [];
    let s = 0, must = false, g = buyAmount(f.id, people);
    if (miss[f.id]) { why.push(['menu', '選んだ献立に足りない']); s += 50; must = true; g = Math.max(miss[f.id], g); }
    if (st && have < line) { why.push(['stock', have > 0 ? `残り少ない（${qty(f.id, have)}）` : '家にない']); s += 32; must = must || have <= 0; }
    if (!miss[f.id] && have >= line * (st ? 1 : .8)) continue;         // 足りているものはすすめない
    const rich = k => f.nu[NUT.indexOf(k)] * serve(f) / 100 / ref[k];
    for (const k of gap.low) if (rich(k) >= .15) { why.push(['nut', `最近${NUT_JA[k]}が足りない`]); s += 14 + Math.min(.6, rich(k)) * 20; }
    for (const c of C) for (const k of c.want) if (rich(k) >= .2 && !(k === 'pro' && f.nu[2] > 12)) { why.push(['cond', `${c.n}→${NUT_JA[k]}が多い`]); s += 10 + Math.min(.6, rich(k)) * 12; }
    if (conds.includes('stomach') && GENTLE.includes(f.id)) { why.push(['cond', '胃腸が重い→脂が少なめ']); s += 18; }
    if ((conds.includes('noapp') || conds.includes('cold')) && EASY.includes(f.id)) { why.push(['cond', '食べやすい']); s += 10; }
    const price = priceOf(f.id, prices, today), r = price.ratio;
    if (r && r <= .93) { why.push(['price', `${price.vs}より${Math.round((1 - r) * 100)}%安い`]); s += 10 + (1 - r) * 50; }
    if (f.se.includes(month)) { why.push(['season', '旬']); s += 9; }
    if (r && r >= 1.1) { if (why.length) why.push(['high', `${price.vs}より${Math.round((r - 1) * 100)}%高い`]); s -= (r - 1) * 45; }
    if (!miss[f.id]) { if (lowFat && f.nu[2] > 15) s -= 30; if (noRaw && f.id === 'maguro') s -= 40; if (have > 0 && !st) s -= 8; }
    if (!why.some(w => w[0] !== 'high') || (!must && s < 9)) continue;
    list.push({ id: f.id, g, score: s, must, why, price });
  }
  // 安く買えるものを先に（1回分の値段が高いものは下げる）
  for (const x of list) { const y = x.price.y == null || x.g == null ? 0 : x.price.y * x.g / 100; if (!x.must) x.score -= y * .05; }
  list.sort((a, b) => b.must - a.must || b.score - a.score);
  // 種類がかたよらないように、予算とあわせて選ぶ
  const pick = [], per = {}; let sum = 0, unknown = 0;
  for (const x of list) {
    const c = F[x.id].c; x.yen = x.price.y == null || x.g == null ? null : Math.round(x.price.y * x.g / 100);
    if (!x.must) { if (pick.filter(y => !y.must).length >= 4 || x.score < 9 || (per[c] || 0) >= (c === '野菜' ? 2 : 1)) continue; if (budget && x.yen != null && sum + x.yen > budget) continue; }
    per[c] = (per[c] || 0) + 1; pick.push(x); if (x.yen == null) unknown++; else sum += x.yen;
  }
  return { items: pick, sum, unknown, gap, over: !!budget && sum > budget };
}

// 入力した名前から食材を見つける
const norm = s => String(s || '').normalize('NFKC').toLowerCase().replace(/[\s　・（）()]/g, '').replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));
export function find(q) {
  const x = norm(q); if (!x) return [];
  const sc = f => Math.max(...[f.n, ...f.al].map(norm).map(n => n === x ? 3 : n.startsWith(x) ? 2 : n.includes(x) ? 1 : 0));
  return FOODS.map(f => [sc(f), f]).filter(a => a[0]).sort((a, b) => b[0] - a[0]).map(a => a[1]);
}

// ---------- レシート ----------
// レシートでよく見る書き方（食材表の名前・別名に足して使う）
const RCPT = {
  tamanegi: ['玉葱'], kyuri: ['胡瓜'], ninjin: ['ニンジン'], egg: ['玉子', '卵'], cabbage: ['甘藍'],
  pork_koma: ['豚小間', '豚切落し', '豚切り落とし'], chicken_momo: ['鶏もも', 'とりもも', '若鶏もも'], chicken_mune: ['鶏むね', 'とりむね', '鶏胸', '若鶏むね'],
  momen: ['もめん'], kinu: ['絹豆腐', 'きぬ豆腐', 'きぬごし'], milk: ['成分無調整'], buri: ['鰤'], saba: ['鯖'], aji: ['鯵'], tara: ['鱈'], maguro: ['鮪'], ebi: ['海老'], asari: ['浅蜊'], sake_fish: ['秋鮭', '銀鮭'],
  shimeji: ['シメジ'], hakusai: ['白菜'], horenso: ['ほうれんそう'], negi: ['葱'], natto: ['なっとう']
};
// 1文字の名前は、ほかの言葉の一部にまぎれやすい（「米国産」の米など）ので、短い行だけで使う
const SHORT_ONLY = ['米', '塩', '酢', '酒', '油', '葱'];
const NOT_ITEM = /合計|小計|税|釣|現金|クレジット|カード|ポイント|値引|割引|点数|お預|領収|レシート|電話|tel|登録番号|店|様|ありがとう/i;
// 読み取った文字から、食材と個数を拾う。拾えなかった品物らしい行は rest に入れる
export function receipt(text) {
  const names = FOODS.map(f => [f, [...new Set([f.n, ...f.al, ...(RCPT[f.id] || [])].map(norm))].filter(Boolean)]);
  const got = {}, rest = [];
  for (const raw of String(text).split('\n')) {
    const line = raw.trim(); if (!line || NOT_ITEM.test(line) || /\d\s*年\s*\d+\s*月|\d{1,2}\s*:\s*\d\d/.test(line)) continue;
    const word = norm(line.replace(/[0-9０-９,，.．¥￥円*＊×xX%％\-－]+/g, ' ')).replace(/[^ぁ-んァ-ヶ一-龠ー々a-z]/g, '');
    if (word.length < 1) continue;
    let best = null, len = 0;
    for (const [f, ns] of names) for (const n of ns) {
      if (n.length <= len || !word.includes(n)) continue;
      if (n.length === 1 && SHORT_ONLY.includes(n) && word.length > 3) continue;
      best = f; len = n.length;
    }
    if (!best) { if (/\d/.test(line) && word.length >= 2) rest.push(line.slice(0, 40)); continue; }
    const m = line.normalize('NFKC').match(/(?:[×xX*]\s*(\d{1,2})(?!\d)|(\d{1,2})\s*(?:個|点|コ)(?!\s*入))/), n = m ? +(m[1] || m[2]) : 1;
    got[best.id] = (got[best.id] || 0) + Math.max(1, Math.min(n, 20));
  }
  return { items: Object.entries(got).map(([id, n]) => ({ id, n })), rest };
}

// ---------- 数日分の献立 ----------
// 1日ずつ献立を決め、足りないものは今日まとめて買う前提で在庫に足し、食べた分を減らして次の日へ進む。
// こうすると、買ったキャベツの残りを次の日の献立で使う、といった選び方になる。
export function multi(opt) {
  const { days = 3, people = 1, today } = opt;
  let pantry = opt.pantry.map(x => ({ ...x }));
  const skip = [...(opt.skip || [])], log = [...(opt.log || [])], buy = {}, res = [];
  for (let i = 0; i < days; i++) {
    const d = addDays(today, i), p = plan({ ...opt, pantry, today: d, skip, log }).plans[0];
    if (!p) break;
    for (const m of p.missing) {
      const g = Math.max(m.g, buyAmount(m.id, people));
      buy[m.id] = (buy[m.id] || 0) + g;
      pantry.push({ k: `b${i}${m.id}`, id: m.id, g, exp: estExp(m.id, today), by: 'est', d: today });
    }
    pantry = consume(pantry, p.dishes, people, d);
    log.push({ d, t: 'plan', dishes: p.dishes.map(x => x.n), nut: {} });
    skip.push(p.base); res.push({ d, ...p });
  }
  return { days: res, buy: Object.entries(buy).map(([id, g]) => ({ id, g })) };
}
