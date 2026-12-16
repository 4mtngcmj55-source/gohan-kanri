import { FOODS, PRICE_DATE } from './data.js';
import * as L from './logic.js';
import * as AI from './ai.js';
const { F } = L;

// ---------- 保存（この端末のブラウザの中だけ） ----------
const KEY = 'gohan.v1', $ = id => document.getElementById(id);
const INIT = { pantry: [], log: [], prices: [], out: [], shop: {}, hide: {}, menu: null, staples: L.STAPLES, conds: [], condDay: '', people: 1, limit: 30, effort: 2, budget: '', agreed: false, set: { sex: '', age: '', allergy: [], ng: [], model: 'claude-opus-5-5' } };
const get = k => { try { return localStorage.getItem(k); } catch { return null; } };
let S = structuredClone(INIT);
try { const v = JSON.parse(get(KEY)); if (v) S = { ...S, ...v, set: { ...S.set, ...v.set } }; } catch { /* こわれた記録は使わない */ }
let saveFailed = false;
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { if (!saveFailed) toast('この端末に保存できませんでした。画面を閉じると記録が消えます。'); saveFailed = true; } }
const today = () => L.ymd(Date.now());
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const md = s => `${+s.slice(5, 7)}/${+s.slice(8, 10)}`;
if (S.condDay !== today()) { S.conds = []; S.condDay = today(); }   // 体調は毎日えらび直す

let tab = 'today', skip = [], plans = [], meal = (h => h < 10 ? 'asa' : h < 15 ? 'hiru' : 'yoru')(new Date().getHours()), aiPlan = null;
const api = () => ({ key: get('ckey') || '', model: AI.MODELS[S.set.model] ? S.set.model : 'claude-opus-5-5' });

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
      <button class="pri" data-photo="fridge">冷蔵庫の写真を撮る</button></section>
    <section class="card"><h2>今日の体調</h2><div class="chips" id="conds">${Object.entries(L.CONDS).map(([k, c]) => `<button data-c="${k}" aria-pressed="${S.conds.includes(k)}">${c.n}</button>`).join('')}</div>
      <p class="sub">えらばなければ「ふつう」として考えます。体調が悪いのが続くときは、医療機関に相談してください。</p></section>
    <section class="card"><h2>条件</h2><div class="grid2">
      <label>いつ<select id="meal">${opts({ asa: '朝ごはん', hiru: '昼ごはん', yoru: '夜ごはん' }, meal)}</select></label>
      <label>人数<select id="people">${opts(Object.fromEntries([1, 2, 3, 4, 5, 6].map(i => [i, i + '人'])), S.people)}</select></label>
      <label>調理時間<select id="limit">${opts({ 10: '10分まで', 15: '15分まで', 20: '20分まで', 30: '30分まで', 45: '45分まで', 60: '60分まで' }, S.limit)}</select></label>
      <label>手間<select id="effort">${opts({ 1: 'かんたんに', 2: 'ふつう', 3: '手をかける' }, S.effort)}</select></label></div><button class="pri jump" id="jump">この条件の献立を見る</button></section>
  </div><div class="col" id="plans"></div>`;
  m.querySelectorAll('#conds button').forEach(b => b.onclick = () => { const k = b.dataset.c; S.conds = S.conds.includes(k) ? S.conds.filter(x => x !== k) : [...S.conds, k]; S.condDay = today(); skip = []; save(); b.setAttribute('aria-pressed', S.conds.includes(k)); drawPlans(); });
  for (const id of ['people', 'limit', 'effort']) $(id).onchange = e => { S[id] = +e.target.value; skip = []; if (id === 'people') S.menu = null; save(); drawPlans(); };
  $('meal').onchange = e => { meal = e.target.value; skip = []; drawPlans(); };
  m.querySelectorAll('[data-drop]').forEach(b => b.onclick = () => { const it = S.pantry.find(x => x.k === b.dataset.drop); change(`${L.nameOf(it)}を一覧から消しました`, () => S.pantry = S.pantry.filter(x => x !== it)); });
  $('jump').onclick = () => $('plans').scrollIntoView({ block: 'start' });
  drawPlans();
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
  plans = aiPlan ? [aiPlan, ...r.plans] : r.plans;
  const why = [...S.conds.map(c => L.CONDS[c].why), ...(r.gap.low.length ? [`この1週間の記録で少なめの${r.gap.low.slice(0, 2).map(k => L.NUT_JA[k]).join('・')}を補えるように`] : [])];
  const noStock = !S.pantry.length;
  box.innerHTML = `<div class="between"><h2>${{ asa: '朝', hiru: '昼', yoru: '夜' }[meal]}ごはんの献立</h2><span class="sub">${S.people}人分</span></div>
    ${why.length ? `<p class="note">${esc(why.join('。'))}えらんでいます。</p>` : ''}
    ${noStock ? '<p class="note warn">食材が入っていないので、すべて買う前提の献立です。「冷蔵庫の写真を撮る」か「食材」から入れると、家にあるもので考えます。</p>' : ''}
    ${plans.map((p, i) => `<section class="card plan${i === 0 ? ' best' : ''}">
      <div class="between"><span class="sub">${p.ai ? 'AIが考えた献立' : i === (aiPlan ? 1 : 0) ? 'いちばんのおすすめ' : '別の案'}</span></div>
      <ul class="dish">${p.dishes.map(d => `<li${d.role === 'rice' ? ' class="rice"' : ''}>${esc(d.n)}</li>`).join('')}</ul>
      ${p.reason ? `<p>${esc(p.reason)}</p>` : ''}
      <div>${reasons(p)}</div>
      ${p.missing.length ? `<p class="sub">足りないもの：${p.missing.map(x => `${esc(F[x.id].n)} ${esc(L.qty(x.id, x.g))}`).join('、')}</p>` : ''}
      ${p.noSeason.length ? `<p class="sub">切れている調味料を使います：${p.noSeason.map(id => esc(F[id].n)).join('、')}</p>` : ''}
      <p class="sub">1人分 ${fmt('kcal', p.nut.kcal)}　たんぱく質 ${fmt('pro', p.nut.pro)}　野菜・きのこ ${Math.round(p.nut.veg)}g　食塩 ${fmt('salt', p.nut.salt)}</p>
      <div class="row"><button class="pri" data-cook="${i}">作り方を見る</button>${p.missing.length ? `<button data-need="${i}">足りないものを買い物へ</button>` : ''}</div></section>`).join('') || '<p class="card">この条件に合う献立が見つかりませんでした。調理時間をのばすか、設定の「食べられないもの」を確かめてください。</p>'}
    <div class="row"><button id="other">ほかの案を見る</button><button id="askai">AIに考えてもらう</button></div>
    <p class="sub">上の案は、アプリに入っているレシピから端末の中で選んでいます（通信なし・無料）。「AIに考えてもらう」は、食材と条件をClaudeに送って新しい献立を作ります（APIの料金がかかります）。</p>`;
  box.querySelectorAll('[data-cook]').forEach(b => b.onclick = () => cook(plans[b.dataset.cook]));
  box.querySelectorAll('[data-need]').forEach(b => b.onclick = () => { const p = plans[b.dataset.need]; S.menu = { n: p.dishes.filter(d => d.role !== 'rice').map(d => d.n).join('、'), missing: p.missing, d: today() }; save(); go('shop'); });
  $('other').onclick = () => { aiPlan = null; if (!r.plans.length) { skip = []; toast('最初の案に戻りました'); } else skip.push(...r.plans.map(p => p.base)); drawPlans(); box.scrollIntoView({ block: 'start' }); if (!plans.length) { skip = []; drawPlans(); toast('ほかの案はここまでです。最初に戻りました'); } };
  $('askai').onclick = askAI;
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
        S.log = S.log.slice(-400); S.menu = null; aiPlan = null; skip = [];
      });
    };
  });
}

// ---------- AI ----------
function needKey() {
  if (api().key) return true;
  dialog(`<h2>AIを使う準備</h2><p>写真から食材を見分けるには、Claude の APIキーが必要です。キーがなくても、食材を手で入れれば献立と買い物は使えます。</p>
    <label>APIキー<input id="k" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="sk-ant-…"></label>
    <p class="sub">キーは Claude Console（platform.claude.com）で作れます。キーはこの端末のブラウザの中だけに保存し、Anthropic への通信にだけ使います。料金はあなたのAPIのクレジットから引かれます。</p>
    <div class="foot"><button data-x>やめる</button><button class="pri" id="ks">保存する</button></div>`, el => el.querySelector('#ks').onclick = () => { const v = el.querySelector('#k').value.trim(); if (!v) return toast('キーを入れてください'); try { localStorage.setItem('ckey', v); } catch { return toast('保存できませんでした'); } $('dlg').close(); toast('保存しました。もう一度ボタンを押してください'); });
  return false;
}
// 外に送る前に、何をどこへ送るかを見せて同意をとる（最初の1回）
function agree(next) {
  if (S.agreed) return next();
  dialog(`<h2>送る前に確認してください</h2><p>AIの機能を使うと、次のものがこの端末から Anthropic（api.anthropic.com）に送られます。</p>
    <ul><li>えらんだ写真（小さくし、撮影場所などの情報は消してから送ります）</li><li>献立を頼むとき：食材の一覧、人数、時間、えらんだ体調、アレルギーと苦手なもの、足りない栄養、最近の料理名</li></ul>
    <p>名前や住所が写った郵便物・薬の袋・レシートの会員番号などが写らないようにしてください。</p>
    <div class="foot"><button data-x>やめる</button><button class="pri" id="ok">わかった・送る</button></div>`, el => el.querySelector('#ok').onclick = () => { S.agreed = true; save(); next(); });
}
let job = 0;
async function wait(title, fn, done) {
  const me = ++job; dialog(`<h2>${title}</h2><div class="row"><div class="spin"></div><span class="sub">少し時間がかかります。</span></div><div class="foot"><button data-x>やめる</button></div>`, null, () => { if (job === me) job++; });
  $('dlg').dataset.lock = 1;
  try { const r = await fn(); if (job !== me) return; onClose = null; delete $('dlg').dataset.lock; done(r); }
  catch (e) { if (job !== me) return; onClose = null; delete $('dlg').dataset.lock; dialog(`<h2>うまくいきませんでした</h2><p>${esc(e.message)}</p><div class="foot"><button data-x>閉じる</button></div>`); }
  finally { delete $('dlg').dataset.lock; }
}
const cost = usd => usd == null ? '' : `<p class="sub">今回のAPI料金の目安：約${usd < .01 ? usd.toFixed(4) : usd.toFixed(3)}ドル</p>`;
function askAI() {
  if (!needKey()) return;
  agree(() => dialog(`<h2>AIに考えてもらう</h2><label>食べたいもの・伝えたいこと（なくてもよい）<input id="wish" maxlength="120" placeholder="例：汁物がほしい、フライパン1つで"></label><div class="foot"><button data-x>やめる</button><button class="pri" id="go">考えてもらう</button></div>`, el => el.querySelector('#go').onclick = () => {
    const t = today(), wish = el.querySelector('#wish').value.trim(), gap = L.gaps(S.log, L.target(S.set), t);
    const c = {
      pantry: S.pantry.filter(it => L.status(it, t).use && it.g > 0).map(it => ({ id: it.id, name: L.nameOf(it), grams: Math.round(it.g), daysLeft: L.status(it, t).d })),
      people: S.people, maxMinutes: S.limit, maxEffort: S.effort, meal: { asa: '朝', hiru: '昼', yoru: '夜' }[meal], condition: S.conds.map(k => L.CONDS[k].n),
      lowNutrients: gap.low.map(k => L.NUT_JA[k]), allergies: S.set.allergy, dislikes: S.set.ng.map(id => F[id] ? F[id].n : id), outOfStockSeasonings: S.out.map(id => F[id].n),
      recentDishes: [...new Set(S.log.slice(-6).flatMap(l => l.dishes || []))], wish
    };
    wait('献立を考えています', () => AI.thinkMenu(api(), c), r => {
      // AIがアレルギー・苦手の食材を入れていないか、アプリでも確かめる
      const words = [...S.set.allergy, ...S.set.ng.flatMap(id => F[id] ? [F[id].n, ...F[id].al] : [])];
      const hit = r.dishes.flatMap(d => d.ing).filter(x => L.blocked(x.id, S.set) || (x.id === 'other' && words.some(w => x.n.includes(w))));
      if (!r.dishes.length || hit.length) return dialog(`<h2>この献立は使えません</h2><p>${hit.length ? `食べられないものに設定した食材（${esc(hit.map(x => x.n).join('、'))}）が入っていたので、表示をやめました。` : '料理が返ってきませんでした。'}もう一度頼んでください。</p>${cost(r.usd)}<div class="foot"><button data-x>閉じる</button></div>`);
      const m = L.match(r.dishes, S.people, L.stockOf(S.pantry, t), S.out), urg = L.urgency(S.pantry, t);
      aiPlan = { ai: true, reason: r.reason, time: r.time, effort: r.effort, dishes: r.dishes, ...m, nut: L.nutri(r.dishes.flatMap(d => d.ing)), urgent: Object.keys(m.used).filter(id => urg[id] >= 13) };
      $('dlg').close(); if (tab !== 'today') go('today'); else drawPlans(); $('plans').scrollIntoView({ block: 'start' });
      toast(`献立ができました（API料金の目安 約${r.usd < .01 ? r.usd.toFixed(4) : r.usd.toFixed(3)}ドル）`);
    });
  }));
}

// ---------- 写真 ----------
let shots = [], kind = 'fridge';
const KIND = { fridge: ['冷蔵庫・棚の写真', '写っている食材は、今ある量に直します。写っていない食材はそのまま残します。'], bought: ['買ってきたものの写真', '写っている食材を、今ある量に足します。'], price: ['チラシ・値札・レシートの写真', '値段を読み取って、買い物のおすすめに使います。'] };
function photo(k) { if (!needKey()) return; kind = k; shots = []; agree(photoBox); }
function photoBox() {
  const touch = matchMedia('(pointer:coarse)').matches;
  dialog(`<h2>${KIND[kind][0]}</h2>
    ${kind !== 'price' ? `<div class="chips"><button data-k="fridge" aria-pressed="${kind === 'fridge'}">冷蔵庫の中</button><button data-k="bought" aria-pressed="${kind === 'bought'}">買ってきたもの</button></div>` : ''}
    <p class="sub">${KIND[kind][1]}重なりを減らして明るく撮ると、正確になります。4枚まで。</p>
    <div class="shots">${shots.map((s, i) => `<img src="${s}" alt="写真${i + 1}">`).join('')}</div><div id="live"></div>
    <div class="row"><button class="${shots.length ? '' : 'pri'}" id="snap" ${shots.length >= 4 ? 'disabled' : ''}>カメラで撮る</button><button id="pickf" ${shots.length >= 4 ? 'disabled' : ''}>写真をえらぶ</button>${shots.length ? '<button class="link" id="clr">写真を消す</button>' : ''}</div>
    <div class="foot"><button data-x>やめる</button><button class="pri" id="send" ${shots.length ? '' : 'disabled'}>${shots.length}枚を読み取る</button></div>`, el => {
    el.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { kind = b.dataset.k; photoBox(); });
    el.querySelector('#pickf').onclick = () => $('file').click();
    el.querySelector('#snap').onclick = () => touch ? $('cam').click() : live();
    if (shots.length) el.querySelector('#clr').onclick = () => { shots = []; photoBox(); };
    el.querySelector('#send').onclick = () => kind === 'price' ? wait('値段を読み取っています', () => AI.readPrices(api(), shots), checkPrices) : wait('食材を見分けています', () => AI.readFood(api(), shots, today()), checkFood);
  });
}
for (const id of ['file', 'cam']) $(id).onchange = async e => {
  const fs = [...e.target.files]; e.target.value = '';
  for (const f of fs.slice(0, 4 - shots.length)) try { shots.push(await AI.shrink(f)); } catch (x) { toast(x.message); }
  if ($('dlg').open) photoBox();
};
// パソコンのカメラ
async function live() {
  let st; try { st = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 } } }); }
  catch { return toast('カメラを使えませんでした。「写真をえらぶ」を使ってください。'); }
  const stop = () => st.getTracks().forEach(t => t.stop()), box = $('live');
  if (!box || !$('dlg').open) return stop();
  onClose = stop; box.innerHTML = '<video autoplay playsinline muted></video><div class="row"><button class="pri">この画面を撮る</button></div>';
  const v = box.querySelector('video'); v.srcObject = st; $('snap').disabled = true;
  box.querySelector('button').onclick = async () => { if (!v.videoWidth) return toast('カメラの準備中です。少し待ってください。'); shots.push(await AI.shrink(v)); photoBox(); };
}
const CONF = { high: '', mid: '<span class="tag soon">少し自信なし</span>', low: '<span class="tag now">自信なし・確かめて</span>' };
const foodOpts = id => `<option value="other"${F[id] ? '' : ' selected'}>その他（表にない食材）</option>` + FOODS.filter(f => f.c !== '調味料').map(f => `<option value="${f.id}"${f.id === id ? ' selected' : ''}>${esc(f.n)}</option>`).join('');
function checkFood(r) {
  const items = r.items.filter(x => !F[x.id] || F[x.id].c !== '調味料'), seas = r.items.filter(x => F[x.id] && F[x.id].c === '調味料');
  if (!items.length) return dialog(`<h2>食材を見つけられませんでした</h2><p>明るい場所で、食材に近づいて撮ってみてください。${r.unclear.length ? '中身が分からなかったもの：' + esc(r.unclear.join('、')) : ''}</p>${cost(r.usd)}<div class="foot"><button data-x>閉じる</button><button class="pri" id="re">撮り直す</button></div>`, el => el.querySelector('#re').onclick = () => { shots = []; photoBox(); });
  dialog(`<h2>${items.length}種類見つかりました</h2><p class="sub">AIはまちがえることがあります。名前・量・期限を確かめてください。期限は、表示が読めたものだけ日付が入っています。空のままなら保存日数の目安を使います。</p>
    ${items.map((x, i) => `<div class="edit" data-i="${i}"><label class="ck"><input type="checkbox" ${x.confidence === 'low' ? '' : 'checked'}><b>${esc(x.name)}</b>${CONF[x.confidence] || ''}</label>${x.note ? `<p class="sub">${esc(x.note)}</p>` : ''}
      <label>食材<select class="id">${foodOpts(x.id)}</select></label><div class="f"><label>量（g）<input class="g" type="number" inputmode="decimal" min="1" value="${Math.round(x.grams)}"></label><label>期限<input class="e" type="date" value="${x.expiry}"></label></div></div>`).join('')}
    ${r.unclear.length ? `<p class="note warn">中身が分からなかったもの：${esc(r.unclear.join('、'))}</p>` : ''}${seas.length ? `<p class="sub">調味料（${esc(seas.map(x => x.name).join('、'))}）は「家にあるもの」として扱うので、一覧には入れません。</p>` : ''}${cost(r.usd)}
    <div class="foot"><button data-x>やめる</button><button class="pri" id="add">${kind === 'bought' ? '食材に足す' : '食材に反映する'}</button></div>`, el => {
    el.querySelector('#add').onclick = () => {
      const rows = [...el.querySelectorAll('.edit')].filter(d => d.querySelector('[type=checkbox]').checked).map(d => ({ id: d.querySelector('.id').value, n: items[d.dataset.i].name, g: +d.querySelector('.g').value, exp: d.querySelector('.e').value, read: items[d.dataset.i].expiry })).filter(x => x.g > 0);
      if (!rows.length) return toast('反映する食材にチェックを入れてください');
      $('dlg').close(); change(`${rows.length}種類を反映しました`, () => merge(rows, kind === 'bought'));
    };
  });
}
const lot = x => ({ k: uid(), id: F[x.id] ? x.id : 'other', n: F[x.id] ? F[x.id].n : x.n, g: x.g, exp: x.exp || L.estExp(x.id, today(), x.frozen), by: x.exp ? (x.exp === x.read ? 'label' : 'user') : F[x.id] ? 'est' : null, frozen: !!x.frozen, d: today() });
function merge(rows, add) {
  const same = x => it => F[x.id] ? it.id === x.id : it.id === 'other' && it.n === x.n;
  // 同じ食材が2行あるときは別々の束として扱う
  const groups = {}; rows.forEach(x => (groups[F[x.id] ? x.id : 'o:' + x.n] ||= []).push(x));
  for (const g of Object.values(groups)) {
    const old = S.pantry.filter(same(g[0]));
    if (!add && old.length) {
      // 前からあるもの：量だけ写真に合わせ、期限は前の記録を残す（買った日からの日数がずれないように）
      const total = g.reduce((a, x) => a + x.g, 0), was = old.reduce((a, x) => a + x.g, 0), dated = g.filter(x => x.exp);
      if (dated.length) { S.pantry = S.pantry.filter(it => !old.includes(it)); S.pantry.push(...g.map(lot)); }
      else if (total <= was) old.forEach(it => it.g = it.g * total / was);
      else { const z = old[old.length - 1]; z.g += total - was; }
    } else S.pantry.push(...g.map(lot));
  }
}

// ---------- 食材 ----------
function drawStock(m) {
  m.className = '';
  const t = today(), cats = {};
  [...S.pantry].sort((a, b) => (a.exp || '9') < (b.exp || '9') ? -1 : 1).forEach(it => (cats[F[it.id] ? F[it.id].c : 'その他'] ||= []).push(it));
  m.innerHTML = `<section class="card"><h2>食材を入れる</h2><div class="row"><button class="pri" data-photo="fridge">冷蔵庫の写真</button><button data-photo="bought">買ってきたものの写真</button><button id="hand">手で入れる</button></div></section>
    ${S.pantry.length ? Object.entries(cats).map(([c, a]) => `<section class="card"><h2>${esc(c)}</h2><ul class="list">${a.map(it => `<li><button class="tap" data-e="${it.k}"><span class="body">${esc(L.nameOf(it))}${it.frozen ? ' <span class="tag">冷凍</span>' : ''}<br><span class="sub">${esc(L.qty(it.id, it.g))}</span></span>${leftTag(it)}</button></li>`).join('')}</ul></section>`).join('') : '<p class="card sub">まだ何も入っていません。写真を撮るか、手で入れてください。</p>'}
    <section class="card"><h2>調味料</h2><p class="sub">ふだんは「ある」として献立を考えます。切れたものを押すと、買い物に入ります。</p><div class="chips">${FOODS.filter(f => f.c === '調味料').map(f => `<button data-o="${f.id}" aria-pressed="${S.out.includes(f.id)}">${esc(f.n)}${S.out.includes(f.id) ? ' 切れた' : ''}</button>`).join('')}</div></section>
    <p class="sub">「目安」は、入れた日からの一般的な保存日数です。商品の表示と、におい・見た目を優先してください。</p>`;
  $('hand').onclick = () => edit(null);
  m.querySelectorAll('[data-e]').forEach(b => b.onclick = () => edit(S.pantry.find(x => x.k === b.dataset.e)));
  m.querySelectorAll('[data-o]').forEach(b => b.onclick = () => { const id = b.dataset.o; S.out = S.out.includes(id) ? S.out.filter(x => x !== id) : [...S.out, id]; save(); drawStock(m); bindPhoto(); m.querySelector(`[data-o="${id}"]`).focus({ preventScroll: true }); });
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
      <div class="row"><button data-photo="price">チラシ・値札を撮る</button><button id="pin">値段を手で入れる</button></div>
      <p class="sub">値段のもと：自分で入れた値段があればそれを使います。なければ農林水産省「食品価格動向調査」の全国平均（${md(PRICE_DATE)}の週、特売なし・税込み）です。この調査にない食材は「値段不明」と出します。</p>
      ${age > 35 ? `<p class="note warn">全国平均の値段は${age}日前のものです。「安い・高い」の判定には使っていません。</p>` : ''}</section>
    <section class="card"><h2>考えに入れたこと</h2><p class="sub">体調：${S.conds.length ? esc(S.conds.map(c => L.CONDS[c].n).join('、')) : 'ふつう'}<br>献立：${S.menu ? esc(S.menu.n) : 'えらんでいない（「今日の献立」の「足りないものを買い物へ」で入ります）'}<br>栄養：${r.gap.ready ? (r.gap.low.length ? `少なめなのは ${r.gap.low.map(k => L.NUT_JA[k]).join('、')}` : '大きく足りないものはありません') : L.target(S.set) ? `記録が${r.gap.meals}食分です。3食分たまると判断に使います` : '設定で「栄養の基準」をえらぶと判断に使います'}</p>${S.menu ? '<button class="link" id="nomenu">献立の分を外す</button>' : ''}</section></div>
    <div class="col"><section class="card"><div class="between"><h2>今日買うもの</h2><span class="num"><b>合計 約${sum.toLocaleString()}円</b>${unk ? ` <span class="sub">＋値段不明${unk}点</span>` : ''}</span></div>
      ${b && sum > b ? `<p class="note bad">必要なものだけで予算を約${(sum - b).toLocaleString()}円こえています。</p>` : ''}
      ${must.length ? `<h3>必要なもの</h3><ul class="list">${must.map(li).join('')}</ul>` : ''}${rec.length ? `<h3>おすすめ</h3><ul class="list">${rec.map(li).join('')}</ul>` : ''}${r.items.length ? '' : '<p class="sub">今日は買い足さなくてよさそうです。</p>'}
      <div class="row"><button class="pri" id="bought" ${S.shop.ids.some(id => r.items.some(x => x.id === id)) ? '' : 'disabled'}>チェックしたものを買った</button><button id="more">自分で追加</button>${S.hide.ids.length ? '<button class="link" id="unhide">外したものを戻す</button>' : ''}</div></section></div>`;
  const redo = () => { save(); drawShop(m); bindPhoto(); };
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
function checkPrices(r) {
  if (!r.items.length) return dialog(`<h2>値段を読み取れませんでした</h2><p>文字がはっきり写るように、近くから撮ってみてください。</p>${cost(r.usd)}<div class="foot"><button data-x>閉じる</button></div>`);
  dialog(`<h2>${r.items.length}件読み取りました</h2><p class="sub">数字を確かめてください。「税抜」は税込みに直してから入れてください。</p>${r.items.map((x, i) => `<div class="edit" data-i="${i}"><label class="ck"><input type="checkbox" checked><b>${esc(x.name)}</b> <span class="sub">${esc(F[x.id].n)}</span>${x.tax === '込' ? '' : `<span class="tag soon">税${esc(x.tax)}</span>`}${x.gramsSource === 'est' ? '<span class="tag">重さは目安</span>' : ''}</label><div class="f"><label>円<input class="y" type="number" min="1" value="${Math.round(x.yen)}"></label><label>量（g）<input class="g" type="number" min="1" value="${Math.round(x.grams)}"></label></div></div>`).join('')}${cost(r.usd)}<div class="foot"><button data-x>やめる</button><button class="pri" id="ok">値段を入れる</button></div>`, el => el.querySelector('#ok').onclick = () => {
    const a = [...el.querySelectorAll('.edit')].filter(d => d.querySelector('[type=checkbox]').checked).map(d => ({ id: r.items[d.dataset.i].id, yen: +d.querySelector('.y').value, grams: +d.querySelector('.g').value })).filter(x => x.yen > 0 && x.grams > 0);
    $('dlg').close(); change(`${a.length}件の値段を入れました`, () => addPrice(a));
  });
}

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
  const s = S.set, key = api().key;
  const chips = (cls, items, on) => `<div class="chips" data-g="${cls}">${items.map(([v, n]) => `<button type="button" data-v="${esc(v)}" aria-pressed="${on.includes(v)}">${esc(n)}</button>`).join('')}</div>`;
  const foods = FOODS.filter(f => f.c !== '調味料').map(f => [f.id, f.n]);
  dialog(`<h2>設定</h2>
    <section class="edit"><h3>栄養の基準</h3><div class="f"><label>性別など<select id="sex">${opts({ '': 'えらんでいない', m: '男性', f: '女性（月経なし）', fm: '女性（月経あり）' }, s.sex)}</select></label><label>年齢<select id="age">${opts({ '': 'えらんでいない', ...L.AGES }, s.age)}</select></label></div><p class="sub">鉄の必要量が違うため、月経の有無で分けています。エネルギーは体を動かす量が「ふつう」の場合の値です。</p></section>
    <section class="edit"><h3>アレルギー</h3>${chips('allergy', ALL.map(a => [a, a]), s.allergy)}<p class="sub">アプリの食材表で分かる範囲で外します。加工品は原材料の表示を必ず確かめてください。一覧にないアレルギーは、下の「苦手・食べない」で食材ごとに外せます。</p></section>
    <details class="edit"><summary>苦手・食べない食材（${s.ng.length}）</summary>${chips('ng', foods, s.ng)}</details>
    <details class="edit"><summary>いつも切らしたくない食材（${S.staples.length}）</summary>${chips('staples', foods, S.staples)}</details>
    <section class="edit"><h3>AI（写真の読み取り・献立）</h3><label>Claude の APIキー<input id="k" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${key ? '保存してあります（変えるときだけ入れる）' : 'sk-ant-…'}"></label>${key ? '<button class="link danger" id="kd" style="justify-self:start">キーを消す</button>' : ''}<label>使うAI<select id="model">${opts(Object.fromEntries(Object.entries(AI.MODELS).map(([k, v]) => [k, v.n])), api().model)}</select></label><p class="sub">キーはこの端末のブラウザの中だけに保存します。だれかと共用の端末では入れないでください。</p></section>
    <section class="edit"><h3>記録の保存</h3><p class="sub">食材・記録・設定は、この端末の中だけにあります。機種変更のときは書き出したファイルを使ってください（APIキーは入りません。体調・アレルギー・食事の記録が入るので、扱いに気をつけてください）。</p><div class="row"><button id="exp">ファイルに書き出す</button><button id="imp">ファイルから戻す</button><button class="danger" id="wipe">記録を全部消す</button></div></section>
    <div class="foot"><button data-x>やめる</button><button class="pri" id="ok">保存する</button></div>`, el => {
    const q = x => el.querySelector(x), sel = g => [...el.querySelectorAll(`[data-g="${g}"] [aria-pressed=true]`)].map(b => b.dataset.v);
    el.querySelectorAll('[data-g] button').forEach(b => b.onclick = () => b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true'));
    if (q('#kd')) q('#kd').onclick = () => { localStorage.removeItem('ckey'); settings(); toast('キーを消しました'); };
    q('#exp').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(S)], { type: 'application/json' })); a.download = `ごはん管理_${today()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 9000); };
    q('#imp').onclick = () => $('restore').click();
    q('#wipe').onclick = () => dialog('<h2>記録を全部消しますか？</h2><p>食材、食べた記録、値段、設定が消えます。APIキーは残ります。</p><div class="foot"><button data-x>やめる</button><button class="danger" id="y">全部消す</button></div>', e => e.querySelector('#y').onclick = () => { $('dlg').close(); aiPlan = null; change('全部消しました', () => S = structuredClone(INIT)); });
    q('#ok').onclick = () => {
      const k = q('#k').value.trim(); if (k) try { localStorage.setItem('ckey', k); } catch { return toast('キーを保存できませんでした'); }
      S.set = { ...S.set, sex: q('#sex').value, age: q('#age').value, allergy: sel('allergy'), ng: sel('ng'), model: q('#model').value }; S.staples = sel('staples');
      aiPlan = null; S.menu = null; skip = []; save(); $('dlg').close(); draw(); toast('保存しました');
    };
  });
}
$('restore').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try {
    const v = JSON.parse(await f.text()); if (!v || !Array.isArray(v.pantry) || !Array.isArray(v.log) || !v.set) throw 0;
    const str = a => Array.isArray(a) ? a.filter(x => typeof x === 'string') : [], day = d => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d);
    const safe = structuredClone(INIT);   // 知っている項目だけを、形を確かめてから取りこむ
    safe.pantry = v.pantry.filter(x => x && x.g > 0).map(x => ({ k: uid(), id: F[x.id] ? x.id : 'other', n: String(x.n || 'その他').slice(0, 30), g: +x.g, exp: day(x.exp) ? x.exp : null, by: ['label', 'user', 'est'].includes(x.by) ? x.by : null, frozen: !!x.frozen, d: day(x.d) ? x.d : today() }));
    safe.log = v.log.filter(l => l && day(l.d) && l.nut).map(l => ({ k: uid(), d: l.d, t: l.t === 'meal' ? 'meal' : 'extra', meal: ['asa', 'hiru', 'yoru'].includes(l.meal) ? l.meal : undefined, n: String(l.n).slice(0, 200), dishes: str(l.dishes), nut: Object.fromEntries([...L.NUT, 'veg'].map(k => [k, +l.nut[k] || 0])) }));
    safe.prices = (Array.isArray(v.prices) ? v.prices : []).filter(p => p && F[p.id] && p.per100 > 0 && day(p.d)).map(p => ({ k: uid(), id: p.id, per100: +p.per100, d: p.d }));
    safe.out = str(v.out).filter(i => F[i]); safe.staples = str(v.staples).filter(i => F[i]);
    for (const k of ['people', 'limit', 'effort']) if (+v[k] > 0) safe[k] = +v[k];
    safe.budget = +v.budget > 0 ? String(+v.budget) : '';
    safe.set = { ...INIT.set, sex: ['m', 'f', 'fm'].includes(v.set.sex) ? v.set.sex : '', age: L.AGES[v.set.age] ? v.set.age : '', allergy: str(v.set.allergy).filter(a => ALL.includes(a)), ng: str(v.set.ng).filter(i => F[i]), model: AI.MODELS[v.set.model] ? v.set.model : INIT.set.model };
    $('dlg').close(); change('ファイルから戻しました', () => S = safe);
  } catch { toast('このファイルは読みこめませんでした。書き出したファイルをえらんでください。'); }
};

// ---------- 画面の切り替え ----------
function bindPhoto() { document.querySelectorAll('[data-photo]').forEach(b => b.onclick = () => photo(b.dataset.photo)); }
function draw() {
  const m = $('main'); $('date').textContent = new Date().toLocaleDateString('ja-JP', { month: 'long', day: 'numeric', weekday: 'short' });
  document.querySelectorAll('#tabs button').forEach(b => b.dataset.tab === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  ({ today: drawToday, stock: drawStock, shop: drawShop, log: drawLog })[tab](m); bindPhoto();
}
function go(t) { tab = t; draw(); scrollTo(0, 0); $('main').focus({ preventScroll: true }); }
document.querySelectorAll('#tabs button').forEach(b => b.onclick = () => go(b.dataset.tab));
$('gear').onclick = settings;
let shown = today();
document.addEventListener('visibilitychange', () => { if (!document.hidden && shown !== today()) { shown = today(); S.conds = []; S.condDay = shown; skip = []; aiPlan = null; if (!$('dlg').open) draw(); } });
draw();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
