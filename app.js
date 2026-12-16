import { FOODS, PRICE_DATE } from './data.js';
import * as L from './logic.js';
import { RECIPES, RICE } from './recipes.js';
const { F } = L;

// ---------- 保存（この端末のブラウザの中だけ） ----------
const KEY = 'gohan.v1', $ = id => document.getElementById(id);
const INIT = { pantry: [], log: [], prices: [], out: [], shop: {}, hide: {}, menu: null, week: null, staples: L.STAPLES, conds: [], condDay: '', people: 1, limit: 30, effort: 2, budget: '', set: { sex: '', age: '', allergy: [], ng: [] } };
const get = k => { try { return localStorage.getItem(k); } catch { return null; } };
let S = structuredClone(INIT);
try { const v = JSON.parse(get(KEY)); if (v) S = { ...S, ...v, set: { ...S.set, ...v.set } }; } catch { /* こわれた記録は使わない */ }
delete S.agreed; delete S.set.model;
try { localStorage.removeItem('ckey'); } catch { /* 前の版のAPIキーは使わないので消す */ }
let saveFailed = false;
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { if (!saveFailed) toast('この端末に保存できませんでした。画面を閉じると記録が消えます。'); saveFailed = true; } }
const today = () => L.ymd(Date.now());
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const md = s => `${+s.slice(5, 7)}/${+s.slice(8, 10)}`;
if (S.condDay !== today()) { S.conds = []; S.condDay = today(); }   // 体調は毎日えらび直す

let tab = 'today', skip = [], plans = [], meal = (h => h < 10 ? 'asa' : h < 15 ? 'hiru' : 'yoru')(new Date().getHours());

// ---------- 共通の部品 ----------
let toastT;
function toast(msg, undo) {
  const t = $('toast'); t.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button>元に戻す</button>' : ''}`; t.hidden = false;
  const host = $('dlg').open ? $('dlg') : document.body; host.append(t);
  if (undo) t.querySelector('button').onclick = () => { t.hidden = true; undo(); };
  clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, undo ? 9000 : 4500);
}
// 変える前の状態を取っておき、「元に戻す」で戻せるようにする
function change(msg, fn) { const old = structuredClone(S); fn(); save(); draw(); toast(msg, () => { S = old; save(); draw(); }); }
let onClose = null;
function dialog(html, setup, closed) { const d = $('dlg'); if (onClose) { onClose(); onClose = null; } $('dlgin').innerHTML = html; onClose = closed || null; if (!d.open) d.showModal(); d.scrollTop = 0; d.querySelectorAll('[data-x]').forEach(b => b.onclick = () => d.close()); setup && setup($('dlgin')); }
$('dlg').addEventListener('close', () => { if (onClose) { onClose(); onClose = null; } document.body.append($('toast')); });
$('dlg').addEventListener('click', e => { if (e.target === $('dlg') && !$('dlg').dataset.lock) $('dlg').close(); });
const opts = (o, v) => Object.entries(o).map(([k, n]) => `<option value="${esc(k)}"${String(k) === String(v) ? ' selected' : ''}>${esc(n)}</option>`).join('');
const leftTag = it => {
  const s = L.status(it, today()), est = it.by === 'est' ? '目安 ' : '';
  if (s.d == null) return '<span class="tag">期限わからない</span>';
  const t = s.d < 0 ? `${est}${-s.d}日すぎた` : s.d === 0 ? `${est}今日まで` : `${est}あと${s.d}日`;
  return `<span class="tag ${s.lv}">${t}</span>`;
};
const FIRST = { kcal: 0, pro: 1, fat: 1, fib: 1, salt: 1, ca: 0, fe: 1, vc: 0 };
const fmt = (k, v) => `${v.toFixed(FIRST[k])}${L.NUT_U[k]}`;

// ---------- 今日の献立 ----------
function drawToday(m) {
  m.className = 'two';
  const t = today(), urgent = S.pantry.map(it => [L.status(it, t), it]).filter(([s]) => s.d != null && s.d <= 3).sort((a, b) => a[0].d - b[0].d);
  const bad = urgent.filter(([s]) => !s.use), soon = urgent.filter(([s]) => s.use);
  m.innerHTML = `<div class="col">
    ${bad.length ? `<section class="card"><h2>期限が過ぎています</h2><p class="sub">献立には使いません。食べずに、表示と状態を確かめてください。</p><ul class="list">${bad.map(([, it]) => `<li><span class="body">${esc(L.nameOf(it))} ${leftTag(it)}</span><button data-drop="${it.k}">捨てた</button></li>`).join('')}</ul></section>` : ''}
    <section class="card"><h2>早く食べたいもの</h2>${soon.length ? `<div class="chips">${soon.map(([, it]) => `<span>${esc(L.nameOf(it))} ${leftTag(it)}</span>`).join('')}</div>` : `<p class="sub">${S.pantry.length ? '3日以内に期限が来るものはありません。' : '食材がまだ入っていません。'}</p>`}
      <div class="row"><button class="pri" data-bulk>食材をまとめて入れる</button><button data-rcpt>レシートから</button></div></section>
    <section class="card"><h2>今日の体調</h2><div class="chips" id="conds">${Object.entries(L.CONDS).map(([k, c]) => `<button data-c="${k}" aria-pressed="${S.conds.includes(k)}">${c.n}</button>`).join('')}</div>
      <p class="sub">えらばなければ「ふつう」として考えます。体調が悪いのが続くときは、医療機関に相談してください。</p></section>
    <section class="card"><h2>条件</h2><div class="grid2">
      <label>いつ<select id="meal">${opts({ asa: '朝ごはん', hiru: '昼ごはん', yoru: '夜ごはん' }, meal)}</select></label>
      <label>人数<select id="people">${opts(Object.fromEntries([1, 2, 3, 4, 5, 6].map(i => [i, i + '人'])), S.people)}</select></label>
      <label>調理時間<select id="limit">${opts({ 10: '10分まで', 15: '15分まで', 20: '20分まで', 30: '30分まで', 45: '45分まで', 60: '60分まで' }, S.limit)}</select></label>
      <label>手間<select id="effort">${opts({ 1: 'かんたんに', 2: 'ふつう', 3: '手をかける' }, S.effort)}</select></label></div><button class="pri jump" id="jump">この条件の献立を見る</button></section>
    <section class="card" id="week"></section>
  </div><div class="col" id="plans"></div>`;
  m.querySelectorAll('#conds button').forEach(b => b.onclick = () => { const k = b.dataset.c; S.conds = S.conds.includes(k) ? S.conds.filter(x => x !== k) : [...S.conds, k]; S.condDay = today(); skip = []; save(); b.setAttribute('aria-pressed', S.conds.includes(k)); drawPlans(); });
  for (const id of ['people', 'limit', 'effort']) $(id).onchange = e => { S[id] = +e.target.value; skip = []; if (id === 'people') S.menu = null; save(); drawPlans(); };
  $('meal').onchange = e => { meal = e.target.value; skip = []; drawWeek(); drawPlans(); };
  m.querySelectorAll('[data-drop]').forEach(b => b.onclick = () => { const it = S.pantry.find(x => x.k === b.dataset.drop); change(`${L.nameOf(it)}を一覧から消しました`, () => S.pantry = S.pantry.filter(x => x !== it)); });
  $('jump').onclick = () => $('plans').scrollIntoView({ block: 'start' });
  drawWeek(); drawPlans();
}
function reasons(p) {
  const a = [];
  if (p.urgent.length) a.push(`<span class="tag soon">期限が近い：${p.urgent.map(id => esc(F[id].n)).join('・')}</span>`);
  a.push(`<span class="tag">約${p.time}分</span><span class="tag">手間 ${['', 'かんたん', 'ふつう', '手がかかる'][p.effort]}</span>`);
  a.push(p.missing.length ? '' : '<span class="tag good">買い足しなし</span>');
  return a.join(' ');
}
function drawPlans() {
  const box = $('plans'); if (!box) return;
  const r = L.plan({ pantry: S.pantry, today: today(), people: S.people, limit: S.limit, effort: S.effort, conds: S.conds, set: S.set, log: S.log, out: S.out, skip, meal });
  plans = r.plans;
  const why = [...S.conds.map(c => L.CONDS[c].why), ...(r.gap.low.length ? [`この1週間の記録で少なめの${r.gap.low.slice(0, 2).map(k => L.NUT_JA[k]).join('・')}を補えるように`] : [])];
  const noStock = !S.pantry.length;
  box.innerHTML = `<div class="between"><h2>${{ asa: '朝', hiru: '昼', yoru: '夜' }[meal]}ごはんの献立</h2><span class="sub">${S.people}人分</span></div>
    ${why.length ? `<p class="note">${esc(why.join('。'))}えらんでいます。</p>` : ''}
    ${noStock ? '<p class="note warn">食材が入っていないので、すべて買う前提の献立です。「食材をまとめて入れる」から入れると、家にあるもので考えます。</p>' : ''}
    ${plans.map((p, i) => `<section class="card plan${i === 0 ? ' best' : ''}">
      <div class="between"><span class="sub">${i === 0 ? 'いちばんのおすすめ' : '別の案'}</span></div>
      <ul class="dish">${p.dishes.map(d => `<li${d.role === 'rice' ? ' class="rice"' : ''}>${esc(d.n)}</li>`).join('')}</ul>
      <div>${reasons(p)}</div>
      ${p.missing.length ? `<p class="sub">足りないもの：${p.missing.map(x => `${esc(F[x.id].n)} ${esc(L.qty(x.id, x.g))}`).join('、')}</p>` : ''}
      ${p.noSeason.length ? `<p class="sub">切れている調味料を使います：${p.noSeason.map(id => esc(F[id].n)).join('、')}</p>` : ''}
      <p class="sub">1人分 ${fmt('kcal', p.nut.kcal)}　たんぱく質 ${fmt('pro', p.nut.pro)}　野菜・きのこ ${Math.round(p.nut.veg)}g　食塩 ${fmt('salt', p.nut.salt)}</p>
      <div class="row"><button class="pri" data-cook="${i}">作り方を見る</button>${p.missing.length ? `<button data-need="${i}">足りないものを買い物へ</button>` : ''}</div></section>`).join('') || '<p class="card">この条件に合う献立が見つかりませんでした。調理時間をのばすか、設定の「食べられないもの」を確かめてください。</p>'}
    <div class="row"><button id="other">ほかの案を見る</button></div>
    <p class="sub">献立は、アプリに入っているレシピから、この端末の中だけで選んでいます（通信なし・無料）。</p>`;
  box.querySelectorAll('[data-cook]').forEach(b => b.onclick = () => cook(plans[b.dataset.cook]));
  box.querySelectorAll('[data-need]').forEach(b => b.onclick = () => { const p = plans[b.dataset.need]; S.menu = { n: p.dishes.filter(d => d.role !== 'rice').map(d => d.n).join('、'), missing: p.missing, d: today() }; save(); go('shop'); });
  $('other').onclick = () => { if (!r.plans.length) { skip = []; toast('最初の案に戻りました'); } else skip.push(...r.plans.map(p => p.base)); drawPlans(); box.scrollIntoView({ block: 'start' }); if (!plans.length) { skip = []; drawPlans(); toast('ほかの案はここまでです。最初に戻りました'); } };
}
// ---------- 数日分の献立 ----------
const RB = Object.fromEntries([...RECIPES, RICE].map(x => [x.n, x]));
const WD = d => '日月火水木金土'[new Date(d + 'T00:00').getDay()];
const MEAL = { asa: '朝', hiru: '昼', yoru: '夜' };
// 記録しておいた料理名から、いまの在庫で献立の形を作り直す
function dayPlan(names) {
  const dishes = names.map(n => RB[n]).filter(Boolean), main = dishes.filter(d => d.role !== 'rice');
  if (!main.length) return null;
  const m = L.match(dishes, S.people, L.stockOf(S.pantry, today()), S.out);
  return { dishes, time: Math.max(...main.map(d => d.t)) + (main.length - 1) * 4, effort: Math.max(...dishes.map(d => d.e)), ...m, nut: L.nutri(dishes.flatMap(d => d.ing)), urgent: [] };
}
// まとめて買う量：残りの日の料理に要る量から家にある量を引き、1回に買う量に切り上げる
function weekBuy(days) {
  const all = days.flatMap(x => x.n.map(n => RB[n]).filter(Boolean));
  return L.match(all, S.people, L.stockOf(S.pantry, today()), S.out).missing.map(x => ({ id: x.id, g: Math.max(x.g, L.buyAmount(x.id, S.people)) }));
}
function makeWeek(n, skip = []) {
  const opt = { pantry: S.pantry, today: today(), people: S.people, limit: S.limit, effort: S.effort, conds: S.conds, set: S.set, log: S.log, out: S.out, meal, days: n };
  let r = L.multi({ ...opt, skip }); if (r.days.length < n && skip.length) r = L.multi(opt);
  if (!r.days.length) return toast('この条件に合う献立が見つかりませんでした。調理時間をのばしてみてください。');
  S.week = { meal, people: S.people, days: r.days.map(x => ({ d: x.d, n: x.dishes.map(d => d.n), base: x.base })) }; save(); drawWeek();
}
function drawWeek() {
  const box = $('week'); if (!box) return;
  if (S.week) { S.week.days = S.week.days.filter(x => x.d >= today()); if (!S.week.days.length) { S.week = null; save(); } }
  const w = S.week;
  if (!w) {
    box.innerHTML = `<h2>数日分の献立</h2><p class="sub">まとめ買い用に、何日か先までの${MEAL[meal]}ごはんを決めます。買った食材の残りを次の日にも使うように考えます。</p>
      <div class="row"><select id="nd" style="width:auto">${opts({ 2: '2日分', 3: '3日分', 4: '4日分', 5: '5日分', 7: '7日分' }, 3)}</select><button class="pri" id="mk">献立を立てる</button></div>`;
    $('mk').onclick = () => makeWeek(+$('nd').value);
    return;
  }
  const buy = weekBuy(w.days);
  box.innerHTML = `<div class="between"><h2>${w.days.length}日分の${MEAL[w.meal]}ごはん</h2><span class="sub">${w.people}人分</span></div>
    <ul class="list">${w.days.map((x, i) => `<li><span class="body"><b>${md(x.d)}（${WD(x.d)}）${x.d === today() ? ' 今日' : ''}</b><br>${esc(x.n.filter(n => n !== RICE.n).join('、'))}</span><button data-wk="${i}">作り方</button></li>`).join('')}</ul>
    <p class="sub">${buy.length ? `まとめて買うもの：${buy.map(x => esc(F[x.id].n)).join('、')}` : '家にあるもので作れます。'}</p>
    <div class="row">${buy.length ? '<button class="pri" id="wbuy">買い物リストにする</button>' : ''}<button id="wre">作り直す</button><button class="link" id="wdel">やめる</button></div>`;
  box.querySelectorAll('[data-wk]').forEach(b => b.onclick = () => { const p = dayPlan(w.days[b.dataset.wk].n); if (p) cook(p); else toast('この料理のレシピが見つかりませんでした'); });
  if ($('wbuy')) $('wbuy').onclick = () => { S.menu = { n: `${w.days.length}日分の献立`, missing: buy, d: today() }; save(); go('shop'); };
  $('wre').onclick = () => { const n = w.days.length; makeWeek(n, w.days.map(x => x.base).filter(Boolean)); toast('別の組み合わせにしました'); };
  $('wdel').onclick = () => change('数日分の献立をやめました', () => S.week = null);
}

function nutTable(n) {
  const t = L.target(S.set);
  return `<div class="bars">${['kcal', 'pro', 'fib', 'ca', 'fe', 'vc', 'salt'].map(k => {
    if (!t) return `<div class="bar" style="grid-template-columns:1fr auto"><span>${L.NUT_JA[k]}</span><span class="num">${fmt(k, n[k])}</span></div>`;
    const r = n[k] / (t[k] / 3); return bar(L.NUT_JA[k], r, `${fmt(k, n[k])}（${Math.round(r * 100)}%）`, k);
  }).join('')}</div><p class="sub">${t ? '％は、1日の基準の3分の1（1食分）に対する割合です。食塩は「これ未満に」の値です。' : '設定で「栄養の基準」をえらぶと、1食分に対する割合も出ます。'}生の材料から計算した目安で、調理で減る分は入っていません。${n.unknown.length ? `<br>栄養がわからず計算に入っていないもの：${esc(n.unknown.join('、'))}` : ''}</p>`;
}
const bar = (n, r, txt, k) => `<div class="bar ${k === 'salt' || k === 'kcal' ? (r > (k === 'salt' ? 1 : 1.3) ? 'hi' : '') : r < .8 ? 'low' : ''}"><span>${n}</span><i><b style="width:${Math.min(100, r * 100)}%"></b></i><span class="num">${txt}</span></div>`;
function cook(p) {
  dialog(`<h2>${esc(p.dishes.filter(d => d.role !== 'rice').map(d => d.n).join('、'))}</h2><div>${reasons(p)}</div>
    ${p.dishes.map(d => `<section><h3>${esc(d.n)}</h3><table>${d.ing.map(x => `<tr><td>${esc(F[x.id] ? F[x.id].n : x.n)}</td><td>${esc(L.qty(x.id, x.g * S.people))}</td></tr>`).join('')}</table><ol class="steps">${d.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol></section>`).join('')}
    <p class="sub">材料は${S.people}人分です。手順の中の水の量は1人分なので、人数に合わせて増やしてください。人数が多いと加熱時間は長くなります。肉・魚・卵は中まで火が通ったか確かめてください。市販の調味料や加工品のアレルギーは、必ず商品の表示を確かめてください。</p>
    <h3>1人分の栄養</h3>${nutTable(p.nut)}
    <div class="foot"><button data-x>閉じる</button><button class="pri" id="ate">食べた（食材を減らす）</button></div>`, el => {
    el.querySelector('#ate').onclick = () => {
      $('dlg').close();
      change('記録して、使った食材を減らしました', () => {
        S.pantry = L.consume(S.pantry, p.dishes, S.people, today());
        S.log.push({ k: uid(), d: today(), t: 'meal', meal, n: p.dishes.map(d => d.n).join('、'), dishes: p.dishes.filter(d => d.role !== 'rice').map(d => d.n), nut: Object.fromEntries([...L.NUT, 'veg'].map(k => [k, +p.nut[k].toFixed(2)])) });
        S.log = S.log.slice(-400); S.menu = null; skip = [];
      });
    };
  });
}

// ---------- まとめて入れる ----------
const foodOpts = id => `<option value="other"${F[id] ? '' : ' selected'}>その他（表にない食材）</option>` + FOODS.filter(f => f.c !== '調味料').map(f => `<option value="${f.id}"${f.id === id ? ' selected' : ''}>${esc(f.n)}</option>`).join('');
const lot = x => ({ k: uid(), id: F[x.id] ? x.id : 'other', n: F[x.id] ? F[x.id].n : x.n, g: x.g, exp: x.exp || L.estExp(x.id, today(), x.frozen), by: x.exp ? (x.exp === x.read ? 'label' : 'user') : F[x.id] ? 'est' : null, frozen: !!x.frozen, d: today() });
const cnt = f => f && !['g', 'ml'].includes(f.u);   // 個・本などで数えるか
let pick = {};   // えらんだ食材 id → 量（数えるものは個数、ほかはg）
function bulk(pre = {}, note = '', seas = []) {
  pick = { ...pre };
  const cats = {}; FOODS.filter(f => f.c !== '調味料').forEach(f => (cats[f.c] ||= []).push(f));
  dialog(`<h2>食材をまとめて入れる</h2>${note || '<p class="sub">家にある食材や買ってきた食材を押してえらび、量を確かめて「入れる」を押します。期限は保存日数の目安が入ります（あとで「食材」から直せます）。</p>'}
    ${Object.keys(pick).length ? '<div id="picked"></div><h3>ほかに足すもの</h3>' : ''}
    <label>名前でさがす<input id="q" autocomplete="off" placeholder="例：にんじん"></label>
    <div id="cats">${Object.entries(cats).map(([c, a]) => `<section data-cat><h3>${esc(c)}</h3><div class="chips">${a.map(f => `<button type="button" data-p="${f.id}" aria-pressed="${pick[f.id] != null}">${esc(f.n)}</button>`).join('')}</div></section>`).join('')}</div>
    <p class="sub" id="none" hidden>見つかりません。「食材」の「1つずつ入れる」で、表にない食材も入れられます。</p>
    ${Object.keys(pick).length ? '' : '<div id="picked"></div>'}
    <div class="foot"><button data-x>やめる</button><button class="pri" id="add" disabled>入れる</button></div>`, el => {
    const q = s => el.querySelector(s);
    const list = () => {
      const ids = Object.keys(pick); q('#add').disabled = !ids.length && !seas.length; q('#add').textContent = ids.length ? `${ids.length}種類を入れる` : '入れる';
      q('#picked').innerHTML = ids.length ? `<h3>えらんだ食材</h3><ul class="list">${ids.map(id => { const f = F[id]; return `<li><span class="body">${esc(f.n)}${cnt(f) ? `<br><span class="sub">1${esc(f.u)} 約${f.g}g</span>` : ''}</span><input data-g="${id}" type="number" inputmode="decimal" min="0" step="any" value="${pick[id]}" style="width:6.5em" aria-label="${esc(f.n)}の量"><span style="width:2.6em">${esc(cnt(f) ? f.u : f.u === 'ml' ? 'ml' : 'g')}</span><button class="link" data-r="${id}" aria-label="${esc(f.n)}を外す">外す</button></li>`; }).join('')}</ul>` : '';
      q('#picked').querySelectorAll('[data-g]').forEach(i => i.oninput = () => pick[i.dataset.g] = +i.value);
      q('#picked').querySelectorAll('[data-r]').forEach(b => b.onclick = () => { delete pick[b.dataset.r]; el.querySelector(`[data-p="${b.dataset.r}"]`).setAttribute('aria-pressed', 'false'); list(); });
    };
    el.querySelectorAll('[data-p]').forEach(b => b.onclick = () => {
      const id = b.dataset.p, f = F[id];
      if (pick[id] != null) delete pick[id]; else { const g = L.buyAmount(id, S.people); pick[id] = cnt(f) ? +(g / f.g).toFixed(2) : Math.round(g); }
      b.setAttribute('aria-pressed', pick[id] != null); list();
    });
    q('#q').oninput = e => {
      const v = e.target.value.trim(), hit = new Set(L.find(v).map(f => f.id));
      el.querySelectorAll('[data-p]').forEach(b => b.hidden = !!v && !hit.has(b.dataset.p));
      el.querySelectorAll('[data-cat]').forEach(c => c.hidden = ![...c.querySelectorAll('[data-p]')].some(b => !b.hidden));
      q('#none').hidden = !v || hit.size > 0;
    };
    list();
    q('#add').onclick = () => {
      const rows = Object.entries(pick).map(([id, v]) => ({ id, g: cnt(F[id]) ? v * F[id].g : v })).filter(x => x.g > 0);
      if (!rows.length && !seas.length) return toast('量を入れてください');
      $('dlg').close(); change(rows.length ? `${rows.length}種類を食材に入れました` : '調味料を「ある」にしました', () => { S.pantry.push(...rows.map(lot)); S.out = S.out.filter(id => !seas.includes(id)); });
    };
  });
}

// ---------- レシート（この端末の中で文字を読む。写真はどこにも送らない） ----------
let ocrLib = null;
const loadOCR = () => ocrLib ||= new Promise((ok, ng) => {
  const sc = document.createElement('script'); sc.src = 'ocr/tesseract.min.js';
  sc.onload = () => ok(window.Tesseract); sc.onerror = () => { ocrLib = null; sc.remove(); ng(new Error('読み取りの部品を読みこめませんでした。ネットにつながっているか確かめてください。')); };
  document.head.append(sc);
});
// 文字が読みやすいように、大きさをそろえて白黒にし、濃淡をはっきりさせる
async function prep(file) {
  const bmp = await createImageBitmap(file), k = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  const x = c.getContext('2d'); x.drawImage(bmp, 0, 0, c.width, c.height); bmp.close && bmp.close();
  const im = x.getImageData(0, 0, c.width, c.height), d = im.data;
  for (let i = 0; i < d.length; i += 4) { const v = Math.max(0, Math.min(255, (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2] - 128) * 1.5 + 140)); d[i] = d[i + 1] = d[i + 2] = v; }
  x.putImageData(im, 0, 0); return c;
}
const STEP = { 'loading tesseract core': '読み取りの部品を準備しています', 'loading language traineddata': '日本語の文字のデータを読みこんでいます', 'initializing api': '準備しています', 'recognizing text': '文字を読んでいます' };
const BIG = ['hakusai', 'cabbage', 'daikon', 'kabocha'];
async function readReceipt(file) {
  if (location.protocol === 'file:') return dialog(`<h2>ここでは読み取れません</h2><p>レシートの読み取りは、ネットのページで開いたときに使えます。このファイルを直接開いているときは「まとめて入れる」を使ってください。</p><div class="foot"><button data-x>閉じる</button></div>`);
  let stop = false, w = null;
  dialog(`<h2>レシートを読んでいます</h2><p id="pg">準備しています</p><progress id="pb" max="1" value="0" style="width:100%;height:12px"></progress>
    <p class="sub">はじめての時は、読み取りの部品（約10MB）をダウンロードします。2回目からは速くなります。写真はどこにも送らず、この端末の中で読みます。</p><div class="foot"><button data-x>やめる</button></div>`, null, () => { stop = true; if (w) w.terminate(); });
  try {
    const T = await loadOCR(), img = await prep(file); if (stop) return;
    const base = new URL('ocr/', location.href).href;
    w = await T.createWorker('jpn', 1, { workerPath: base + 'worker.min.js', corePath: base, langPath: base, workerBlobURL: false, logger: m => { if (stop) return; const pg = $('pg'), pb = $('pb'); if (pg && STEP[m.status]) pg.textContent = STEP[m.status]; if (pb && typeof m.progress === 'number') pb.value = m.progress; } });
    if (stop) return w.terminate();
    const { data } = await w.recognize(img); await w.terminate(); w = null; if (stop) return;
    onClose = null;
    const r = L.receipt(data.text), pre = {}, seas = [];
    for (const { id, n } of r.items) {
      const f = F[id]; if (f.c === '調味料') { seas.push(id); continue; }
      const g = n * (BIG.includes(id) ? f.g : L.buyAmount(id, 1));
      pre[id] = cnt(f) ? +(g / f.g).toFixed(2) : Math.round(g);
    }
    const found = Object.keys(pre).length;
    const note = `<p class="${found ? 'sub' : 'note warn'}">${found ? `レシートから${found}種類見つけました。読みまちがいがあるので、えらばれた食材と量を確かめてください。足りないものは下から押して足せます。` : '食材を見つけられませんでした。明るい場所で、レシートをまっすぐ平らにして撮ると読みやすくなります。下から押して入れることもできます。'}</p>`
      + (seas.length ? `<p class="sub">調味料（${esc(seas.map(id => F[id].n).join('、'))}）は「入れる」で「ある」にします。</p>` : '')
      + (r.rest.length ? `<details><summary class="sub">食材と分からなかった行（${r.rest.length}）</summary><p class="sub">${r.rest.map(esc).join('<br>')}</p></details>` : '');
    bulk(pre, note, seas);
  } catch (e) {
    if (stop) return; onClose = null; if (w) w.terminate();
    dialog(`<h2>読み取れませんでした</h2><p>${esc(e && e.message || e)}</p><div class="foot"><button data-x>閉じる</button></div>`);
  }
}
$('rcpt').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) readReceipt(f); };

// ---------- 食材 ----------
function drawStock(m) {
  m.className = '';
  const t = today(), cats = {};
  [...S.pantry].sort((a, b) => (a.exp || '9') < (b.exp || '9') ? -1 : 1).forEach(it => (cats[F[it.id] ? F[it.id].c : 'その他'] ||= []).push(it));
  m.innerHTML = `<section class="card"><h2>食材を入れる</h2><div class="row"><button class="pri" data-bulk>まとめて入れる</button><button data-rcpt>レシートから入れる</button><button id="hand">1つずつ入れる（期限・冷凍も）</button></div></section>
    ${S.pantry.length ? Object.entries(cats).map(([c, a]) => `<section class="card"><h2>${esc(c)}</h2><ul class="list">${a.map(it => `<li><button class="tap" data-e="${it.k}"><span class="body">${esc(L.nameOf(it))}${it.frozen ? ' <span class="tag">冷凍</span>' : ''}<br><span class="sub">${esc(L.qty(it.id, it.g))}</span></span>${leftTag(it)}</button></li>`).join('')}</ul></section>`).join('') : '<p class="card sub">まだ何も入っていません。「まとめて入れる」から入れてください。</p>'}
    <section class="card"><h2>調味料</h2><p class="sub">ふだんは「ある」として献立を考えます。切れたものを押すと、買い物に入ります。</p><div class="chips">${FOODS.filter(f => f.c === '調味料').map(f => `<button data-o="${f.id}" aria-pressed="${S.out.includes(f.id)}">${esc(f.n)}${S.out.includes(f.id) ? ' 切れた' : ''}</button>`).join('')}</div></section>
    <p class="sub">「目安」は、入れた日からの一般的な保存日数です。商品の表示と、におい・見た目を優先してください。</p>`;
  $('hand').onclick = () => edit(null);
  m.querySelectorAll('[data-e]').forEach(b => b.onclick = () => edit(S.pantry.find(x => x.k === b.dataset.e)));
  m.querySelectorAll('[data-o]').forEach(b => b.onclick = () => { const id = b.dataset.o; S.out = S.out.includes(id) ? S.out.filter(x => x !== id) : [...S.out, id]; save(); drawStock(m); bindBulk(); m.querySelector(`[data-o="${id}"]`).focus({ preventScroll: true }); });
}
function edit(it) {
  const isNew = !it, x = it || { id: 'egg', g: 500, exp: '', by: null };
  dialog(`<h2>${isNew ? '食材を入れる' : esc(L.nameOf(x))}</h2>
    ${isNew ? '<label>名前でさがす<input id="q" autocomplete="off" placeholder="例：にんじん"></label>' : ''}
    <label>食材<select id="id">${foodOpts(x.id)}</select></label><label id="nm" ${x.id === 'other' ? '' : 'hidden'}>名前<input id="n" maxlength="30" value="${esc(x.n || '')}"></label>
    <div class="edit"><div class="f"><label id="cl">個数<input id="c" type="number" inputmode="decimal" min="0" step="any"></label><label>重さ（g）<input id="g" type="number" inputmode="decimal" min="0" step="any" value="${Math.round(x.g)}"></label></div></div>
    <label>期限（空なら保存日数の目安を使う）<input id="e" type="date" value="${x.by && x.by !== 'est' ? x.exp || '' : ''}"></label>
    <label class="ck"><input id="z" type="checkbox" ${x.frozen ? 'checked' : ''}>冷凍している（目安は30日）</label>
    <div class="foot">${isNew ? '' : '<button class="danger" id="del">なくなった</button>'}<button data-x>やめる</button><button class="pri" id="ok">${isNew ? '入れる' : '保存する'}</button></div>`, el => {
    const q = s => el.querySelector(s), id = q('#id'), g = q('#g'), c = q('#c');
    const unit = first => { const f = F[id.value]; q('#nm').hidden = !!f; const cnt = f && !['g', 'ml'].includes(f.u); q('#cl').hidden = !cnt; if (cnt) { q('#cl').firstChild.textContent = `${f.u}の数（1${f.u} 約${f.g}g）`; if (first) c.value = +(g.value / f.g).toFixed(2); else { c.value = 1; g.value = f.g; } } else if (!first) g.value = f ? L.buyAmount(f.id, 1) : 100; };
    unit(true); id.onchange = () => unit(false); c.oninput = () => { if (F[id.value]) g.value = Math.round(c.value * F[id.value].g); }; g.oninput = () => { if (F[id.value]) c.value = +(g.value / F[id.value].g).toFixed(2); };
    if (isNew) q('#q').oninput = e => { const f = L.find(e.target.value).find(f => f.c !== '調味料'); if (f) { id.value = f.id; unit(false); } else if (e.target.value.trim()) { id.value = 'other'; q('#n').value = e.target.value.trim(); unit(false); } };
    q('#ok').onclick = () => {
      const v = { id: id.value, n: q('#n').value.trim(), g: +g.value, exp: q('#e').value, frozen: q('#z').checked };
      if (!(v.g > 0)) return toast('量を入れてください'); if (v.id === 'other' && !v.n) return toast('名前を入れてください');
      $('dlg').close();
      change(isNew ? '食材に入れました' : '直しました', () => {
        if (isNew) return S.pantry.push(lot(v));
        const keep = v.id === x.id && v.frozen === !!x.frozen && x.by === 'est' && !v.exp, i = S.pantry.findIndex(p => p.k === x.k), nw = lot(v);
        S.pantry[i] = { ...nw, k: x.k, d: x.d, ...(keep ? { exp: x.exp, by: 'est' } : x.by === 'label' && v.exp === x.exp ? { by: 'label' } : {}) };
      });
    };
    if (!isNew) q('#del').onclick = () => { $('dlg').close(); change(`${L.nameOf(x)}を一覧から消しました`, () => S.pantry = S.pantry.filter(p => p.k !== x.k)); };
  });
}

// ---------- 買い物 ----------
function drawShop(m) {
  m.className = 'two';
  if (S.menu && S.menu.d !== today()) S.menu = null;
  if (S.hide.d !== today()) S.hide = { d: today(), ids: [] };
  if (S.shop.d !== today()) S.shop = { d: today(), ids: [], extra: [] };
  const r = L.shopping({ pantry: S.pantry, today: today(), people: S.people, conds: S.conds, set: S.set, log: S.log, prices: S.prices, out: S.out, menu: S.menu, budget: +S.budget || null, staples: S.staples });
  r.items = r.items.filter(x => !S.hide.ids.includes(x.id));
  for (const id of S.shop.extra) if (F[id] && !r.items.some(x => x.id === id)) { const p = L.priceOf(id, S.prices, today()), g = L.buyAmount(id, S.people); r.items.push({ id, g, must: false, why: [['menu', '自分で追加']], price: p, yen: p.y == null ? null : Math.round(p.y * g / 100) }); }
  const sum = r.items.reduce((a, x) => a + (x.yen || 0), 0), unk = r.items.filter(x => x.yen == null).length, b = +S.budget || 0;
  const li = x => `<li><label class="ck" style="flex:1;min-width:0"><input type="checkbox" data-b="${x.id}" ${S.shop.ids.includes(x.id) ? 'checked' : ''}><span class="body">${esc(F[x.id].n)}${x.g ? ` <span class="sub">${esc(L.qty(x.id, x.g))}</span>` : ''}<br>${x.why.map(w => `<span class="tag ${w[0]}">${esc(w[1])}</span>`).join(' ')}</span></label><span class="num">${x.yen == null ? '<span class="sub">値段不明</span>' : `約${x.yen}円`}</span><button class="link" data-h="${x.id}" aria-label="${esc(F[x.id].n)}を今日は買わない">外す</button></li>`;
  const must = r.items.filter(x => x.must), rec = r.items.filter(x => !x.must);
  const age = -L.daysTo(PRICE_DATE, today());
  m.innerHTML = `<div class="col"><section class="card"><h2>予算と値段</h2><label>今日の予算（円・空でもよい）<input id="bud" type="number" inputmode="numeric" min="0" step="100" value="${esc(S.budget)}"></label>
      <div class="row"><button id="pin">値段を入れる</button></div>
      <p class="sub">値段のもと：自分で入れた値段があればそれを使います。なければ農林水産省「食品価格動向調査」の全国平均（${md(PRICE_DATE)}の週、特売なし・税込み）です。この調査にない食材は「値段不明」と出します。</p>
      ${age > 35 ? `<p class="note warn">全国平均の値段は${age}日前のものです。「安い・高い」の判定には使っていません。</p>` : ''}</section>
    <section class="card"><h2>考えに入れたこと</h2><p class="sub">体調：${S.conds.length ? esc(S.conds.map(c => L.CONDS[c].n).join('、')) : 'ふつう'}<br>献立：${S.menu ? esc(S.menu.n) : 'えらんでいない（「今日の献立」の「足りないものを買い物へ」で入ります）'}<br>栄養：${r.gap.ready ? (r.gap.low.length ? `少なめなのは ${r.gap.low.map(k => L.NUT_JA[k]).join('、')}` : '大きく足りないものはありません') : L.target(S.set) ? `記録が${r.gap.meals}食分です。3食分たまると判断に使います` : '設定で「栄養の基準」をえらぶと判断に使います'}</p>${S.menu ? '<button class="link" id="nomenu">献立の分を外す</button>' : ''}</section></div>
    <div class="col"><section class="card"><div class="between"><h2>今日買うもの</h2><span class="num"><b>合計 約${sum.toLocaleString()}円</b>${unk ? ` <span class="sub">＋値段不明${unk}点</span>` : ''}</span></div>
      ${b && sum > b ? `<p class="note bad">必要なものだけで予算を約${(sum - b).toLocaleString()}円こえています。</p>` : ''}
      ${must.length ? `<h3>必要なもの</h3><ul class="list">${must.map(li).join('')}</ul>` : ''}${rec.length ? `<h3>おすすめ</h3><ul class="list">${rec.map(li).join('')}</ul>` : ''}${r.items.length ? '' : '<p class="sub">今日は買い足さなくてよさそうです。</p>'}
      <div class="row"><button class="pri" id="bought" ${S.shop.ids.some(id => r.items.some(x => x.id === id)) ? '' : 'disabled'}>チェックしたものを買った</button><button id="more">自分で追加</button>${S.hide.ids.length ? '<button class="link" id="unhide">外したものを戻す</button>' : ''}</div></section></div>`;
  const redo = () => { save(); drawShop(m); };
  $('bud').onchange = e => { S.budget = e.target.value; redo(); };
  $('pin').onclick = () => priceDlg(); $('more').onclick = extraDlg;
  if ($('nomenu')) $('nomenu').onclick = () => { S.menu = null; redo(); };
  if ($('unhide')) $('unhide').onclick = () => { S.hide.ids = []; redo(); };
  m.querySelectorAll('[data-h]').forEach(x => x.onclick = () => { const id = x.dataset.h; S.shop.extra = S.shop.extra.filter(i => i !== id); S.shop.ids = S.shop.ids.filter(i => i !== id); S.hide.ids.push(id); redo(); });
  m.querySelectorAll('[data-b]').forEach(x => x.onchange = () => { const id = x.dataset.b; S.shop.ids = x.checked ? [...S.shop.ids, id] : S.shop.ids.filter(i => i !== id); save(); $('bought').disabled = !S.shop.ids.length; });
  $('bought').onclick = () => {
    const got = r.items.filter(x => S.shop.ids.includes(x.id)); if (!got.length) return;
    change(`${got.length}点を食材に入れました。量と期限は「食材」で直せます`, () => { for (const x of got) { if (F[x.id].c === '調味料') S.out = S.out.filter(i => i !== x.id); else S.pantry.push(lot({ id: x.id, g: x.g })); } S.shop.ids = []; S.shop.extra = S.shop.extra.filter(id => !got.some(x => x.id === id)); if (S.menu) { S.menu.missing = S.menu.missing.filter(q => !got.some(x => x.id === q.id)); if (!S.menu.missing.length) S.menu = null; } });
  };
}
const pickOpts = all => FOODS.filter(f => all || f.c !== '調味料').map(f => `<option value="${f.id}">${esc(f.n)}</option>`).join('');
function extraDlg() {
  dialog(`<h2>買い物に追加</h2><label>名前でさがす<input id="q" autocomplete="off"></label><label>食材<select id="id">${pickOpts()}</select></label><div class="foot"><button data-x>やめる</button><button class="pri" id="ok">追加する</button></div>`, el => {
    const id = el.querySelector('#id'); el.querySelector('#q').oninput = e => { const f = L.find(e.target.value).find(f => f.c !== '調味料'); if (f) id.value = f.id; };
    el.querySelector('#ok').onclick = () => { S.hide.ids = S.hide.ids.filter(i => i !== id.value); if (!S.shop.extra.includes(id.value)) S.shop.extra.push(id.value); save(); $('dlg').close(); draw(); };
  });
}
function priceDlg() {
  dialog(`<h2>値段を入れる</h2><p class="sub">同じ食材の値段が2回以上たまると、「いつもの値段」とくらべて安いか高いかを出します。</p><label>食材<select id="id">${pickOpts(true)}</select></label><div class="edit"><div class="f"><label>値段（円）<input id="y" type="number" inputmode="numeric" min="1"></label><label>その量（g）<input id="g" type="number" inputmode="decimal" min="1"></label></div></div>
    ${S.prices.length ? `<h3>最近入れた値段</h3><ul class="list">${S.prices.slice(-8).reverse().map(p => `<li><span class="body">${esc(F[p.id]?.n)} <span class="sub">${md(p.d)}</span></span><span class="num">100gあたり ${p.per100.toFixed(0)}円</span><button class="link" data-pd="${p.k}">消す</button></li>`).join('')}</ul>` : ''}
    <div class="foot"><button data-x>閉じる</button><button class="pri" id="ok">入れる</button></div>`, el => {
    const q = s => el.querySelector(s), w = () => q('#g').value = F[q('#id').value].g > 1 ? F[q('#id').value].g : 100; w(); q('#id').onchange = w;
    el.querySelectorAll('[data-pd]').forEach(b => b.onclick = () => { S.prices = S.prices.filter(p => p.k !== b.dataset.pd); save(); draw(); priceDlg(); });
    q('#ok').onclick = () => { const y = +q('#y').value, g = +q('#g').value; if (!(y > 0 && g > 0)) return toast('値段と量を入れてください'); addPrice([{ id: q('#id').value, yen: y, grams: g }]); $('dlg').close(); draw(); toast('値段を入れました'); };
  });
}
function addPrice(a) { for (const x of a) { S.prices = S.prices.filter(p => !(p.id === x.id && p.d === today())); S.prices.push({ k: uid(), id: x.id, per100: x.yen / x.grams * 100, d: today() }); } S.prices = S.prices.slice(-600); save(); }
// ---------- 栄養と記録 ----------
function drawLog(m) {
  m.className = 'two';
  const t = L.target(S.set), g = L.gaps(S.log, t, today());
  m.innerHTML = `<div class="col"><section class="card"><h2>この1週間の栄養</h2>${!t ? '<p>栄養の基準がまだえらばれていません。</p><button class="pri" id="toset">基準をえらぶ</button>' : !g.ready ? `<p class="sub">記録が${g.meals}食分あります。3食分たまると、足りない栄養が分かるようになります。</p>` : `<div class="bars">${['kcal', 'pro', 'fib', 'ca', 'fe', 'vc', 'salt'].map(k => bar(L.NUT_JA[k], g.ratio[k], Math.round(g.ratio[k] * 100) + '%', k)).join('')}</div><p class="sub">記録した${g.meals}食について、1食＝1日の基準の3分の1としてくらべた割合です。記録していない食事は入っていません。食塩は100%未満が目標です。</p>`}
      <p class="sub">基準：厚生労働省「日本人の食事摂取基準（2025年版）」。栄養の値：文部科学省「日本食品標準成分表（八訂）増補2023年」。病気の治療中や妊娠中の方は、医師・管理栄養士の指示を優先してください。</p></section></div>
    <div class="col"><section class="card"><div class="between"><h2>食べた記録</h2><button id="ex">ほかに食べたものを足す</button></div>${S.log.length ? `<ul class="list">${[...S.log].sort((a, b) => a.d < b.d ? 1 : -1).slice(0, 60).map(l => `<li><span class="body">${esc(l.n)}<br><span class="sub">${md(l.d)} ${l.meal ? { asa: '朝', hiru: '昼', yoru: '夜' }[l.meal] : '追加'}　${fmt('kcal', l.nut.kcal)}　たんぱく質 ${fmt('pro', l.nut.pro)}</span></span><button class="link" data-l="${l.k}">消す</button></li>`).join('')}</ul>` : '<p class="sub">献立の「食べた」を押すと、ここに残ります。</p>'}</section></div>`;
  if ($('toset')) $('toset').onclick = settings;
  $('ex').onclick = () => dialog(`<h2>ほかに食べたもの</h2><p class="sub">間食の果物や牛乳などを足せます。外食は材料が分からないので、栄養には入れられません。</p><label>名前でさがす<input id="q" autocomplete="off"></label><label>食材<select id="id">${pickOpts()}</select></label><label>量（g）<input id="g" type="number" inputmode="decimal" min="1"></label><div class="foot"><button data-x>やめる</button><button class="pri" id="ok">足す</button></div>`, el => {
    const q = s => el.querySelector(s), w = () => q('#g').value = F[q('#id').value].g > 1 && F[q('#id').value].g < 400 ? F[q('#id').value].g : 100; w(); q('#id').onchange = w;
    q('#q').oninput = e => { const f = L.find(e.target.value).find(f => f.c !== '調味料'); if (f) { q('#id').value = f.id; w(); } };
    q('#ok').onclick = () => { const id = q('#id').value, gr = +q('#g').value; if (!(gr > 0)) return toast('量を入れてください'); const n = L.nutri([{ id, g: gr }]); $('dlg').close(); change('記録に足しました', () => S.log.push({ k: uid(), d: today(), t: 'extra', n: `${F[id].n} ${L.qty(id, gr)}`, nut: Object.fromEntries([...L.NUT, 'veg'].map(k => [k, +n[k].toFixed(2)])) })); };
  });
  m.querySelectorAll('[data-l]').forEach(b => b.onclick = () => change('記録を消しました', () => S.log = S.log.filter(l => l.k !== b.dataset.l)));
}

// ---------- 設定 ----------
const ALL = [...new Set(FOODS.flatMap(f => f.ag))];
function settings() {
  const s = S.set;
  const chips = (cls, items, on) => `<div class="chips" data-g="${cls}">${items.map(([v, n]) => `<button type="button" data-v="${esc(v)}" aria-pressed="${on.includes(v)}">${esc(n)}</button>`).join('')}</div>`;
  const foods = FOODS.filter(f => f.c !== '調味料').map(f => [f.id, f.n]);
  dialog(`<h2>設定</h2>
    <section class="edit"><h3>栄養の基準</h3><div class="f"><label>性別など<select id="sex">${opts({ '': 'えらんでいない', m: '男性', f: '女性（月経なし）', fm: '女性（月経あり）' }, s.sex)}</select></label><label>年齢<select id="age">${opts({ '': 'えらんでいない', ...L.AGES }, s.age)}</select></label></div><p class="sub">鉄の必要量が違うため、月経の有無で分けています。エネルギーは体を動かす量が「ふつう」の場合の値です。</p></section>
    <section class="edit"><h3>アレルギー</h3>${chips('allergy', ALL.map(a => [a, a]), s.allergy)}<p class="sub">アプリの食材表で分かる範囲で外します。加工品は原材料の表示を必ず確かめてください。一覧にないアレルギーは、下の「苦手・食べない」で食材ごとに外せます。</p></section>
    <details class="edit"><summary>苦手・食べない食材（${s.ng.length}）</summary>${chips('ng', foods, s.ng)}</details>
    <details class="edit"><summary>いつも切らしたくない食材（${S.staples.length}）</summary>${chips('staples', foods, S.staples)}</details>
    <section class="edit"><h3>記録の保存</h3><p class="sub">食材・記録・設定は、この端末の中だけにあります。機種変更のときは書き出したファイルか、コピーした文字を使ってください（体調・アレルギー・食事の記録が入るので、扱いに気をつけてください）。</p><div class="row"><button id="exp">ファイルに書き出す</button><button id="cp">文字でコピー</button><button id="imp">戻す</button><button class="danger" id="wipe">記録を全部消す</button></div></section>
    <div class="foot"><button data-x>やめる</button><button class="pri" id="ok">保存する</button></div>`, el => {
    const q = x => el.querySelector(x), sel = g => [...el.querySelectorAll(`[data-g="${g}"] [aria-pressed=true]`)].map(b => b.dataset.v);
    el.querySelectorAll('[data-g] button').forEach(b => b.onclick = () => b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true'));
    q('#exp').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(S)], { type: 'application/json' })); a.download = `ごはん管理_${today()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 9000); };
    q('#cp').onclick = () => navigator.clipboard.writeText(JSON.stringify(S)).then(() => toast('コピーしました。メモなどに貼って保管してください'), () => toast('コピーできませんでした'));
    q('#imp').onclick = () => dialog(`<h2>記録を戻す</h2><p class="sub">いまの記録は、戻した内容に置きかわります。</p><button id="pf">書き出したファイルをえらぶ</button><label>またはコピーした文字を貼る<textarea id="tx" rows="5" style="width:100%;font:inherit;border:1px solid #aebbb2;border-radius:10px;padding:8px"></textarea></label><div class="foot"><button data-x>やめる</button><button class="pri" id="tg">貼った文字から戻す</button></div>`, e => { e.querySelector('#pf').onclick = () => $('restore').click(); e.querySelector('#tg').onclick = () => restore(e.querySelector('#tx').value); });
    q('#wipe').onclick = () => dialog('<h2>記録を全部消しますか？</h2><p>食材、食べた記録、値段、設定が消えます。</p><div class="foot"><button data-x>やめる</button><button class="danger" id="y">全部消す</button></div>', e => e.querySelector('#y').onclick = () => { $('dlg').close(); change('全部消しました', () => S = structuredClone(INIT)); });
    q('#ok').onclick = () => {
      const k = q('#k').value.trim(); if (k) try { localStorage.setItem('ckey', k); } catch { return toast('キーを保存できませんでした'); }
      S.set = { ...S.set, sex: q('#sex').value, age: q('#age').value, allergy: sel('allergy'), ng: sel('ng') }; S.staples = sel('staples');
      S.menu = null; skip = []; save(); $('dlg').close(); draw(); toast('保存しました');
    };
  });
}
$('restore').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (f) restore(await f.text()); };
function restore(text) {
  try {
    const v = JSON.parse(text); if (!v || !Array.isArray(v.pantry) || !Array.isArray(v.log) || !v.set) throw 0;
    const str = a => Array.isArray(a) ? a.filter(x => typeof x === 'string') : [], day = d => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d);
    const safe = structuredClone(INIT);   // 知っている項目だけを、形を確かめてから取りこむ
    safe.pantry = v.pantry.filter(x => x && x.g > 0).map(x => ({ k: uid(), id: F[x.id] ? x.id : 'other', n: String(x.n || 'その他').slice(0, 30), g: +x.g, exp: day(x.exp) ? x.exp : null, by: ['label', 'user', 'est'].includes(x.by) ? x.by : null, frozen: !!x.frozen, d: day(x.d) ? x.d : today() }));
    safe.log = v.log.filter(l => l && day(l.d) && l.nut).map(l => ({ k: uid(), d: l.d, t: l.t === 'meal' ? 'meal' : 'extra', meal: ['asa', 'hiru', 'yoru'].includes(l.meal) ? l.meal : undefined, n: String(l.n).slice(0, 200), dishes: str(l.dishes), nut: Object.fromEntries([...L.NUT, 'veg'].map(k => [k, +l.nut[k] || 0])) }));
    safe.prices = (Array.isArray(v.prices) ? v.prices : []).filter(p => p && F[p.id] && p.per100 > 0 && day(p.d)).map(p => ({ k: uid(), id: p.id, per100: +p.per100, d: p.d }));
    safe.out = str(v.out).filter(i => F[i]); if (Array.isArray(v.staples)) safe.staples = str(v.staples).filter(i => F[i]);
    for (const k of ['people', 'limit', 'effort']) if (+v[k] > 0) safe[k] = +v[k];
    safe.budget = +v.budget > 0 ? String(+v.budget) : '';
    safe.set = { ...INIT.set, sex: ['m', 'f', 'fm'].includes(v.set.sex) ? v.set.sex : '', age: L.AGES[v.set.age] ? v.set.age : '', allergy: str(v.set.allergy).filter(a => ALL.includes(a)), ng: str(v.set.ng).filter(i => F[i]) };
    $('dlg').close(); change('ファイルから戻しました', () => S = safe);
  } catch { toast('読みこめませんでした。書き出したファイルか、コピーした文字をそのまま使ってください。'); }
}

// ---------- 画面の切り替え ----------
function bindBulk() { document.querySelectorAll('[data-bulk]').forEach(b => b.onclick = () => bulk()); document.querySelectorAll('[data-rcpt]').forEach(b => b.onclick = () => $('rcpt').click()); }
function draw() {
  const m = $('main'); $('date').textContent = new Date().toLocaleDateString('ja-JP', { month: 'long', day: 'numeric', weekday: 'short' });
  document.querySelectorAll('#tabs button').forEach(b => b.dataset.tab === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  ({ today: drawToday, stock: drawStock, shop: drawShop, log: drawLog })[tab](m); bindBulk();
}
function go(t) { tab = t; draw(); scrollTo(0, 0); $('main').focus({ preventScroll: true }); }
document.querySelectorAll('#tabs button').forEach(b => b.onclick = () => go(b.dataset.tab));
$('gear').onclick = settings;
let shown = today();
document.addEventListener('visibilitychange', () => { if (!document.hidden && shown !== today()) { shown = today(); S.conds = []; S.condDay = shown; skip = []; if (!$('dlg').open) draw(); } });
draw();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
