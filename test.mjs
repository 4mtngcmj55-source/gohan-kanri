// 判断の中身の確認（node test.mjs）
import assert from 'node:assert/strict';
import * as L from './logic.js';
import { RECIPES } from './recipes.js';
import { FOODS } from './data.js';

const D = '2026-12-16'; let n = 0;
const t = (s, f) => { f(); n++; console.log('ok', s); };
const P = (id, g, dd, by = 'est') => ({ k: id + dd, id, g, exp: L.addDays(D, dd), by });

t('食材表：番号の重複なし・栄養が8項目', () => { assert.equal(new Set(FOODS.map(f => f.id)).size, FOODS.length); assert(FOODS.every(f => f.nu.length === 8 && f.g > 0)); });
t('レシピの材料はすべて食材表にある', () => {
  for (const r of RECIPES) { assert(['main', 'one', 'side', 'soup'].includes(r.role), r.n); assert(r.t > 0 && r.e >= 1 && r.steps.length >= 2, r.n); for (const x of r.ing) assert(L.F[x.id] && x.g > 0, r.n + x.id); }
  assert.equal(new Set(RECIPES.map(r => r.n)).size, RECIPES.length);
});
t('作り方と材料表が食いちがっていない', () => {
  const W = { しょうゆ: 'shoyu', みりん: 'mirin', ごま油: 'gomaoil', 片栗粉: 'starch', だしの素: 'dashi', コンソメ: 'bouillon', バター: 'butter', 砂糖: 'sugar', ケチャップ: 'ketchup', にんにく: 'ninniku', しょうが: 'shoga', 卵: 'egg', みそ: 'miso', ねぎ: 'negi', 小麦粉: 'flour' };
  const bad = [];
  for (const r of RECIPES) for (const w in W) {
    const s = r.steps.join('').replace(/玉ねぎ/g, ''), has = r.ing.some(x => x.id === W[w]);
    if (s.includes(w) && !has) bad.push(`${r.n}: 材料に${w}がない`);
    if (has && !s.includes(w) && !/香味野菜|たれ/.test(s)) bad.push(`${r.n}: 作り方に${w}がない`);
  }
  assert.deepEqual(bad, []);
});
t('栄養計算', () => { const a = L.nutri([{ id: 'egg', g: 50 }]); assert.equal(a.kcal, 71); assert.equal(+a.pro.toFixed(1), 6.1); });
t('主食こみの一品の栄養が現実的', () => { for (const r of RECIPES.filter(r => r.role === 'one')) { const x = L.nutri(r.ing); assert(x.kcal > 220 && x.kcal < 900 && x.salt < 5, r.n + JSON.stringify(x)); } });
t('期限が過ぎた肉魚は使わず、期限が近いものを先に使う', () => {
  assert.equal(L.status(P('pork_koma', 200, -1), D).use, false); assert.equal(L.status(P('ninjin', 200, -1), D).use, true); assert.equal(L.status(P('ninjin', 200, -1, 'label'), D).use, false);
  const pantry = [P('pork_koma', 200, 0), P('tamanegi', 400, 20), P('moyashi', 200, 0), P('rice', 2000, 50), P('egg', 300, 10), P('kinu', 300, 2), P('wakame', 20, 90), P('sake_fish', 90, -2)];
  const r = L.plan({ pantry, today: D }); assert.equal(r.plans.length, 3); assert(r.plans[0].used.pork_koma > 0); assert(r.plans.every(p => !p.used.sake_fish)); assert(r.plans[0].urgent.includes('pork_koma'));
  console.log('   ', r.plans.map(p => p.dishes.map(d => d.n).join('＋') + ` ${p.time}分 不足:${p.missing.map(m => L.F[m.id].n)}`).join('\n    '));
});
t('アレルギー・苦手は献立にも買い物にも出ない', () => {
  const set = { allergy: ['卵', '小麦'], ng: ['natto'] }, pantry = [P('egg', 500, 2), P('chicken_momo', 500, 1), P('rice', 999, 9)];
  for (const p of L.plan({ pantry, today: D, set, limit: 60 }).plans) for (const d of p.dishes) for (const x of d.ing) assert(!L.blocked(x.id, set), d.n);
  assert(L.shopping({ pantry: [], today: D, set }).items.every(x => !L.blocked(x.id, set)));
});
t('時間の上限を守る', () => { for (const limit of [10, 20, 40]) { const r = L.plan({ pantry: [P('egg', 300, 5), P('rice', 900, 9), P('natto', 90, 2), P('kyuri', 100, 2)], today: D, limit }); assert(r.plans.length && r.plans.every(p => p.time <= limit), String(limit)); } });
t('体調で献立が変わる', () => {
  const pantry = [P('maguro', 90, 1), P('rice', 900, 9), P('egg', 300, 5), P('negi', 100, 5), P('pork_bara', 200, 1), P('udon', 400, 3), P('ninjin', 200, 9)];
  const a = L.plan({ pantry, today: D, conds: ['stomach'] }); assert(a.plans.every(p => !p.dishes.some(d => d.tag.includes('raw')))); assert(a.plans[0].nut.fat < 25, String(a.plans[0].nut.fat));
});
t('食べたら期限の早い方から減る', () => {
  const p = L.consume([P('egg', 100, 9), P('egg', 50, 1), { k: 'x', id: 'other', n: 'なぞ', g: 0, exp: null }], [{ ing: [{ id: 'egg', g: 60 }] }], 1, D);
  assert.equal(p.length, 2); assert.equal(p.find(x => x.id === 'egg').g, 90);
});
t('買い物：在庫切れ・安い・献立の不足・予算', () => {
  const s = L.shopping({ pantry: [], today: D }), g = id => s.items.find(x => x.id === id);
  assert(g('egg').why.some(w => w[0] === 'stock')); assert(g('tamanegi').why.some(w => w[0] === 'price' && w[1].includes('25%')));
  const full = L.shopping({ pantry: [P('egg', 600, 9), P('tamanegi', 800, 20)], today: D }); assert(!full.items.some(x => x.id === 'egg' || x.id === 'tamanegi'));
  assert(L.shopping({ pantry: [], today: D, menu: { missing: [{ id: 'saba', g: 80 }] } }).items.find(x => x.id === 'saba').must);
  assert(L.shopping({ pantry: [], today: D, budget: 500, staples: [] }).sum <= 500);
  console.log('   ', s.items.map(x => `${L.F[x.id].n}[${x.why.map(w => w[1])}]${x.yen ?? '値段不明'}`).join('\n    '));
});
t('栄養の不足は、基準と3食分の記録がそろってから出す', () => {
  const set = { sex: 'm', age: 18 }, log = [1, 2, 3].map(i => ({ d: L.addDays(D, -i), t: 'meal', nut: { kcal: 800, pro: 25, fib: 3, salt: 2, ca: 60, fe: 2.5, vc: 40 } }));
  assert.equal(L.gaps(log.slice(1), L.target(set), D).ready, false); const g = L.gaps(log, L.target(set), D); assert.deepEqual(g.low, ['ca', 'fib']);
  assert(L.shopping({ pantry: [], today: D, set, log }).items.some(x => x.why.some(w => w[0] === 'nut' && /カルシウム/.test(w[1]))));
  assert.equal(L.target({ sex: 'fm', age: 18 }).fe, 10); assert.equal(L.target({}), null);
});
t('自分で入れた値段は全国平均より優先', () => { const p = L.priceOf('cabbage', [{ id: 'cabbage', per100: 12, d: D }], D); assert.equal(p.src, 'mine'); assert(p.ratio < .6); assert.equal(L.priceOf('nira', [], D).src, 'est'); });
t('量の表し方', () => { assert.equal(L.qty('shoyu', 18), '大さじ1'); assert.equal(L.qty('egg', 50), '50g（約1個）'); assert.equal(L.qty('tamanegi', 95), '95g（約1/2個）'); assert.equal(L.frac(1.5), '1と1/2'); console.log('   ', L.qty('salt', .8)); });
t('名前から食材を探す', () => { assert.equal(L.find('たまねぎ')[0].id, 'tamanegi'); assert.equal(L.find('ﾆﾝｼﾞﾝ')[0].id, 'ninjin'); assert.equal(L.find('豚肉')[0].id, 'pork_koma'); });
t('レシートから食材を拾う', () => {
  const r = L.receipt(`スーパーまるまる\n2026年12月16日\nキャベツ        198\nﾀﾏﾈｷﾞ 3 個 入     238\n国産豚こま切れ   398\n若鶏もも肉       512\nブロッコリー     198\n木綿豆腐 2コ      176\n米国産牛ロース   980\nなぞの品物       120\n小計            2820\n合計            3045`);
  const got = Object.fromEntries(r.items.map(x => [x.id, x.n]));
  assert.deepEqual(Object.keys(got).sort(), ['broccoli', 'cabbage', 'chicken_momo', 'momen', 'pork_koma', 'tamanegi']);
  assert.equal(got.momen, 2); assert.equal(got.tamanegi, 1);
  assert(!got.rice, '米国産で米にしない'); assert(r.rest.some(l => l.includes('なぞ'))); assert(!r.rest.some(l => l.includes('2026')));
});
t('数日分の献立：毎日ちがう主菜・買った残りを次の日に使う', () => {
  const pantry = [P('cabbage', 500, 5), P('egg', 300, 10), P('rice', 1000, 60)];
  const r = L.multi({ pantry, today: D, people: 2, days: 3, limit: 30, effort: 2, set: {}, log: [], out: [], meal: 'yoru' });
  assert.equal(r.days.length, 3); assert.equal(new Set(r.days.map(d => d.base)).size, 3);
  assert.deepEqual(r.days.map(d => d.d), [D, L.addDays(D, 1), L.addDays(D, 2)]);
  const sum = r.buy.reduce((a, x) => a + x.g, 0); assert(sum > 0 && r.buy.every(x => L.F[x.id] && x.g > 0));
  console.log('   ', r.days.map(d => d.dishes.filter(x => x.role !== 'rice').map(x => x.n).join('+')).join(' / '));
});
t('すべての食材に値段がある・1食の材料費', () => {
  assert(FOODS.every(f => L.priceOf(f.id, [], D).y > 0));
  const y = L.cost([{ ing: [{ id: 'cabbage', g: 100 }, { id: 'pork_koma', g: 100 }] }], [], D); assert.equal(y, 22 + 160);
});
t('手間が少なく安い献立を先にすすめる', () => {
  const r = L.plan({ pantry: [], today: D, people: 1, limit: 60, effort: 3, set: {}, log: [], out: [], meal: 'yoru' });
  const all = RECIPES.filter(x => x.role === 'main' || x.role === 'one');
  const avgE = all.reduce((a, x) => a + x.e, 0) / all.length;
  assert(r.plans[0].effort <= Math.ceil(avgE), 'いちばんのおすすめは手間が平均以下');
  console.log('   ', r.plans.map(p => `${p.dishes.map(d => d.n).join('+')} ${p.time}分 手間${p.effort} ${p.yen}円`).join(' / '));
});
console.log(`${n}件すべて合格`);
