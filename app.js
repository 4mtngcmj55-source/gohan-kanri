import { FOODS, PRICE_DATE } from './data.js';
import * as L from './logic.js';
import * as G from './gemini.js';
import { dishArt } from './art.js';
import * as P from './photo.js';
const purl = () => get('imgurl') || '';
const { F } = L;

// ---------- 保存（この端末のブラウザの中だけ） ----------
const KEY = 'gohan.v1', $ = id => document.getElementById(id);
const INIT = { pantry: [], log: [], prices: [], out: [], shop: {}, hide: {}, menu: null, staples: L.STAPLES, always: ['rice'], people: 1, budget: '', set: { allergy: [], ng: [] } };
const get = k => { try { return localStorage.getItem(k); } catch { return null; } };
let S = structuredClone(INIT);
try { const v = JSON.parse(get(KEY)); if (v) S = { ...S, ...v, set: { ...S.set, ...v.set } }; } catch { /* こわれた記録は使わない */ }
for (const k of ['agreed', 'week', 'conds', 'condDay', 'limit', 'effort']) delete S[k];
if (!Array.isArray(S.always)) S.always = ['rice'];
S.conds = []; S.set = { allergy: S.set.allergy || [], ng: S.set.ng || [] };   // 前の版の項目は使わない
try { localStorage.removeItem('ckey'); } catch { /* 前の版のAPIキーは使わないので消す */ }
let saveFailed = false;
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { if (!saveFailed) toast('この端末に保存できませんでした。画面を閉じると記録が消えます。'); saveFailed = true; } }
const today = () => L.ymd(Date.now());
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const md = s => `${+s.slice(5, 7)}/${+s.slice(8, 10)}`;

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
const CAM = '<svg viewBox="0 0 24 24"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>';
const RCP = '<svg viewBox="0 0 24 24"><path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6M9 16h3"/></svg>';
function drawToday(m) {
  m.className = 'home';
  const t = today(), st = S.pantry.map(it => L.status(it, t));
  const soon = st.filter(x => x.use && x.d != null && x.d <= 2).length, bad = st.filter(x => x.d != null && !x.use).length;
  const sel = (id, o, v, label) => `<label class="pill"><span class="vh">${label}</span><select id="${id}">${opts(o, v)}</select></label>`;
  m.innerHTML = `<section class="hero">
      <div class="snap"><button class="cam" data-photo="fridge">${CAM}<span>冷蔵庫を撮る</span></button><button class="cam" data-photo="receipt">${RCP}<span>レシートを撮る</span></button></div>
      <button class="stock" id="tostock">家の食材 <b>${S.pantry.length}</b>品${soon ? `<span class="dot">期限が近い ${soon}</span>` : ''}${bad ? `<span class="dot bad">期限切れ ${bad}</span>` : ''}</button>
    </section>
    <div class="opts">${sel('meal', { asa: '朝ごはん', hiru: '昼ごはん', yoru: '夜ごはん' }, meal, 'いつ')}${sel('people', Object.fromEntries([1, 2, 3, 4, 5, 6].map(i => [i, i + '人分'])), S.people, '人数')}</div>
    <div id="plans"></div>`;
  $('people').onchange = e => { S.people = +e.target.value; skip = []; S.menu = null; save(); drawPlans(); };
  $('meal').onchange = e => { meal = e.target.value; skip = []; drawPlans(); };
  $('tostock').onclick = () => go('stock');
  drawPlans();
}
// 手間がかからず安いものを選ぶ（調理時間は30分まで）
const EASY = { limit: 30, effort: 1 };
const meta = p => `${p.time}分・1人分 約${p.yen}円${p.effort > 1 ? '' : '・かんたん'}`;
function drawPlans() {
  const box = $('plans'); if (!box) return;
  const r = L.plan({ pantry: S.pantry, today: today(), people: S.people, ...EASY, conds: S.conds, set: S.set, log: S.log, out: S.out, prices: S.prices, skip, meal, always: S.always, strict: true });
  plans = r.plans;
  const names = p => p.dishes.filter(d => d.role !== 'rice').map(d => esc(d.n));
  const [best, ...rest] = plans;
  box.innerHTML = best ? `<section class="card plan best">
      <div class="art">${dishArt(best.dishes)}</div>
      <p class="kicker">${{ asa: '今朝', hiru: '今日のお昼', yoru: '今夜' }[meal]}はこれ</p>
      <ul class="dish">${names(best).map(n => `<li>${n}</li>`).join('')}${best.dishes.some(d => d.role === 'rice') ? '<li class="rice">ごはん</li>' : ''}</ul>
      <p class="meta">${meta(best)}</p>
      <button class="pri" data-cook="0">作り方を見る</button></section>
    ${rest.length ? `<section class="card"><h3>ほかの案</h3><ul class="list">${rest.map((p, i) => `<li><button class="tap" data-cook="${i + 1}"><span class="body"><b>${names(p).join('、')}</b><br><span class="sub">${meta(p)}</span></span><span class="chev"></span></button></li>`).join('')}</ul></section>` : ''}
    <button id="other" class="wide">別の案を出す</button>`
    : `<section class="card empty"><h3>家の食材で作れる献立がありません</h3><p class="sub">${S.pantry.length ? '食材が足りないようです。冷蔵庫やレシートを撮って食材を入れてください。' : 'まず冷蔵庫かレシートを撮って、家の食材を入れてください。'}</p><div class="row"><button data-photo="fridge">冷蔵庫を撮る</button><button data-photo="receipt">レシートを撮る</button></div></section>`;
  bindBulk();
  if (best) P.load(P.keyOf(best.dishes)).then(u => { const a = box.querySelector('.art'); if (u && a) a.innerHTML = `<img src="${u}" alt="できあがりの画像">`; });
  box.querySelectorAll('[data-cook]').forEach(b => b.onclick = () => cook(plans[b.dataset.cook]));
  if ($('other')) $('other').onclick = () => { skip.push(...r.plans.map(p => p.base)); drawPlans(); if (!plans.length) { skip = []; drawPlans(); toast('最初の案に戻りました'); } };
}
// 分量は短く：「120g（約2/3個）」→「約2/3個」
const short = (id, g) => { const t = L.qty(id, g), m = t.match(/（(約[^）]+)）/); return m ? m[1] : t; };
const nm = x => F[x.id] ? F[x.id].n : x.n;
function cook(p) {
  const title = p.dishes.filter(d => d.role !== 'rice').map(d => d.n).join('、');
  dialog(`<div class="art big" id="pic">${dishArt(p.dishes)}</div><p class="sub center" id="picnote">できあがりのイメージ（イラスト）${purl() ? ' <button class="link" id="mk">写真風の画像を作る</button>' : ''}</p>
    <h2>${esc(title)}</h2><p class="meta">${meta(p)}${S.people > 1 ? `（材料は${S.people}人分）` : ''}</p>
    ${p.dishes.map(d => { const r = L.stepsWithQty(d, S.people, short); return `<section class="rcp"><h3>${esc(d.n)}</h3>
      ${d.role === 'rice' ? '' : `<p class="use">${d.ing.map(x => `<span${F[x.id] && F[x.id].c === '調味料' ? ' class="s"' : ''}>${esc(nm(x))}${L.optional(x) ? '（あれば）' : ''}</span>`).join('')}</p>`}
      ${d.steps.length ? `<ol class="steps">${r.rest.length ? `<li class="prep">用意：${esc(r.rest.map(x => `${nm(x)} ${short(x.id, x.g * S.people)}`).join('、'))}</li>` : ''}${r.steps.map(t => `<li>${esc(t)}</li>`).join('')}</ol>` : ''}</section>`; }).join('')}
    <p class="sub">肉・魚・卵は中まで火を通してください。</p>
    <div class="foot"><button data-x>閉じる</button><button class="pri" id="ate">作った（食材を減らす）</button></div>`, el => {
    const pic = el.querySelector('#pic'), note = el.querySelector('#picnote');
    const show = (u, again) => { pic.innerHTML = `<img src="${u}" alt="できあがりの画像">`; note.innerHTML = 'AIが作ったイメージです。実際の見た目とはちがいます。' + (again ? ' <button class="link" id="mk">作り直す</button>' : ''); bindMk(); };
    const bindMk = () => { const b = el.querySelector('#mk'); if (b) b.onclick = async () => {
      note.innerHTML = '<span class="row" style="justify-content:center"><span class="spin"></span>画像を作っています（10〜30秒）</span>';
      try { show(await P.make(purl(), p.dishes), true); } catch (e) { note.innerHTML = `<span class="danger">${esc(e.message)}</span> <button class="link" id="mk">もう一度</button>`; bindMk(); }
    }; };
    bindMk();
    P.load(P.keyOf(p.dishes)).then(u => { if (u && $('dlg').open && el.contains(pic)) show(u, !!purl()); });
    el.querySelector('#ate').onclick = () => {
      $('dlg').close();
      change('記録して、使った食材を減らしました', () => {
        S.pantry = L.consume(S.pantry, p.dishes, S.people, today());
        S.log.push({ k: uid(), d: today(), t: 'meal', dishes: p.dishes.filter(d => d.role !== 'rice').map(d => d.n), nut: {} });   // 同じ料理が続かないように名前だけ残す
        S.log = S.log.slice(-60); S.menu = null; skip = [];
      });
    };
  });
}

// ---------- まとめて入れる ----------
const foodOpts = id => `<option value="other"${F[id] ? '' : ' selected'}>その他（表にない食材）</option>` + FOODS.filter(f => f.c !== '調味料').map(f => `<option value="${f.id}"${f.id === id ? ' selected' : ''}>${esc(f.n)}</option>`).join('');
const lot = x => ({ k: uid(), id: F[x.id] ? x.id : 'other', n: F[x.id] ? F[x.id].n : x.n, g: x.g, exp: x.exp || L.estExp(x.id, today(), x.frozen), by: x.exp ? (x.exp === x.read ? 'label' : 'user') : F[x.id] ? 'est' : null, frozen: !!x.frozen, d: today() });
const cnt = f => f && !['g', 'ml'].includes(f.u);   // 個・本などで数えるか
let pick = {};   // えらんだ食材 id → 量（数えるものは個数、ほかはg）
function bulk(pre = {}, note = '', seas = [], o = {}) {
  pick = { ...pre };
  const cats = {}; FOODS.filter(f => f.c !== '調味料').forEach(f => (cats[f.c] ||= []).push(f));
  dialog(`<h2>食材を入れる</h2>${note}
    ${Object.keys(pick).length ? '<div id="picked"></div><h3>ほかに足すもの</h3>' : ''}
    <label>名前でさがす<input id="q" autocomplete="off" placeholder="例：にんじん"></label>
    <div id="cats">${Object.entries(cats).map(([c, a]) => `<section data-cat><h3>${esc(c)}</h3><div class="chips">${a.map(f => `<button type="button" data-p="${f.id}" aria-pressed="${pick[f.id] != null}">${esc(f.n)}</button>`).join('')}</div></section>`).join('')}</div>
    <p class="sub" id="none" hidden>見つかりません。</p>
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
      $('dlg').close(); change(rows.length ? `${rows.length}種類を食材に入れました` : '調味料を「ある」にしました', () => {
        for (const x of rows) {
          const old = S.pantry.filter(it => it.id === x.id).sort((a, b) => (a.exp || '9') < (b.exp || '9') ? -1 : 1);
          // 冷蔵庫の写真は「今ある量」なので、前からある同じ食材は量だけ写真に合わせる（期限は前の記録を残す）
          if (o.fridge && old.length) { old[0].g = x.g; S.pantry = S.pantry.filter(it => !old.slice(1).includes(it)); } else S.pantry.push(lot(x));
          if (o.yen && o.yen[x.id]) addPrice([{ id: x.id, yen: o.yen[x.id].yen * x.g / o.yen[x.id].g, grams: x.g }]);
        }
        S.out = S.out.filter(id => !seas.includes(id));
      });
    };
  });
}

// ---------- 写真で食材を入れる（Gemini で読み取る） ----------
const gkey = () => get('gkey') || '';
let shots = [], kind = 'fridge', job = 0;
const KIND = { fridge: '冷蔵庫の写真', receipt: 'レシートの写真' };
function photo(k) { kind = k; shots = []; if (!gkey()) return keyDlg(pickDlg); $('file').click(); }
// 画面の中（ダイアログ）からも押せるように、写真をえらぶ欄はダイアログの中に置く
function pickDlg() { dialog(`<h2>${KIND[kind]}</h2><p class="sub">撮るか、写真をえらんでください。</p><div class="foot"><button data-x>やめる</button><label class="btn pri">写真をえらぶ<input type="file" accept="image/*" multiple hidden data-add></label></div>`, bindAdd); }
function bindAdd(el) { el.querySelectorAll('[data-add]').forEach(i => i.onchange = addFiles); }
async function addFiles(e) {
  const fs = [...e.target.files]; e.target.value = '';
  // レシートは細かい文字があるので大きめ、冷蔵庫は小さくして速く送る
  for (const f of fs.slice(0, 4 - shots.length)) try { shots.push(await G.shrink(f, kind === 'receipt' ? 1600 : 1024)); } catch { toast('この写真は読みこめませんでした'); }
  if (shots.length) shotDlg();
}
$('file').onchange = addFiles;
function shotDlg() {
  dialog(`<h2>${KIND[kind]}</h2><div class="shots">${shots.map((u, i) => `<img src="${u}" alt="写真${i + 1}">`).join('')}</div>
    <div class="row">${shots.length < 4 ? '<label class="btn">写真を足す<input type="file" accept="image/*" multiple hidden data-add></label>' : ''}<button class="link" id="clr">撮り直す</button></div>
    <div class="foot"><button data-x>やめる</button><button class="pri" id="go">読み取る</button></div>`, el => {
    bindAdd(el);
    el.querySelector('#clr').onclick = () => { shots = []; pickDlg(); };
    el.querySelector('#go').onclick = readShots;
  });
}
async function readShots() {
  const me = ++job;
  dialog(`<h2>読み取っています</h2><div class="row"><div class="spin"></div><span class="sub">10〜30秒ほどかかります</span></div><div class="foot"><button data-x>やめる</button></div>`, null, () => job++);
  try {
    const items = await G.read(gkey(), kind, shots); if (me !== job) return; onClose = null;
    const grams = {}, yen = {}, seas = [], other = [];
    for (const x of items) {
      const f = F[x.id]; if (!f) { other.push(x.name); continue; } if (f.c === '調味料') { seas.push(x.id); continue; }
      grams[x.id] = (grams[x.id] || 0) + x.grams;
      if (x.yen) yen[x.id] = { yen: (yen[x.id]?.yen || 0) + x.yen, g: (yen[x.id]?.g || 0) + x.grams };
    }
    const pre = Object.fromEntries(Object.entries(grams).map(([id, g]) => [id, cnt(F[id]) ? +(g / F[id].g).toFixed(2) : Math.round(g)]));
    const n = Object.keys(pre).length;
    const note = `<p class="${n || seas.length ? 'sub' : 'note warn'}">${n ? `${n}種類見つかりました。量を確かめて「入れる」を押してください。` : seas.length ? '' : '食材が見つかりませんでした。明るい場所で近くから撮ってみてください。'}</p>`
      + (seas.length ? `<p class="sub">調味料：${esc([...new Set(seas)].map(id => F[id].n).join('、'))}（「ある」にします）</p>` : '')
      + (other.length ? `<p class="sub">表にないもの：${esc(other.join('、'))}</p>` : '');
    bulk(pre, note, [...new Set(seas)], { fridge: kind === 'fridge', yen });
  } catch (e) {
    if (me !== job) return; onClose = null;
    const d = e.detail || [], allBusy = d.length && d.every(x => x.endsWith('回数切れ'));
    dialog(`<h2>読み取れませんでした</h2><p>${esc(allBusy ? '今日の無料の回数を使い切ったようです。時間をおいてください。' : e.message || e)}</p>${d.length ? `<ul class="sub">${d.map(x => `<li>${esc(x)}</li>`).join('')}</ul><p class="sub">うまくいかないときは、この画面を送ってください。</p>` : ''}<div class="foot">${e.key ? '<button id="kk">キーを入れ直す</button>' : ''}<button data-x>閉じる</button>${e.key ? '' : '<button class="pri" id="again">もう一度</button>'}</div>`, el => {
      if (el.querySelector('#kk')) el.querySelector('#kk').onclick = () => keyDlg(readShots);
      if (el.querySelector('#again')) el.querySelector('#again').onclick = readShots;
    });
  }
}
function keyDlg(next) {
  dialog(`<h2>写真を読む準備</h2><p>写真の読み取りには、Google の Gemini API キー（無料）を使います。最初に1回入れるだけです。</p>
    <ol class="steps"><li><a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">Google AI Studio</a> を開いて、Google アカウントでログイン</li><li>「API キーを作成」を押して、できたキー（AQ. か AIza で始まる）をコピー</li><li>下に貼り付けて「保存」</li></ol>
    <label>API キー<input id="k" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="AQ.… または AIza…"></label>
    <p class="sub">写真は Google に送られ、無料枠では Google のサービス改善に使われることがあります。名前や住所が写らないようにしてください。キーはこの端末にだけ保存します。</p>
    <div class="foot"><button class="link" id="hand">キーなしで、押して入れる</button><button data-x>やめる</button><button class="pri" id="ks">保存</button></div>`, el => {
    el.querySelector('#hand').onclick = () => bulk();
    el.querySelector('#ks').onclick = () => { const v = el.querySelector('#k').value.trim(); if (!v) return toast('キーを貼り付けてください'); try { localStorage.setItem('gkey', v); localStorage.removeItem('gmodels'); } catch { return toast('保存できませんでした'); } $('dlg').close(); next && next(); };
  });
}

// ---------- 食材 ----------
function drawStock(m) {
  m.className = '';
  const t = today(), cats = {};
  [...S.pantry].sort((a, b) => (a.exp || '9') < (b.exp || '9') ? -1 : 1).forEach(it => (cats[F[it.id] ? F[it.id].c : 'その他'] ||= []).push(it));
  const outN = S.out.map(id => F[id].n);
  m.innerHTML = `<div class="snap small"><button class="cam" data-photo="fridge">${CAM}<span>冷蔵庫を撮る</span></button><button class="cam" data-photo="receipt">${RCP}<span>レシートを撮る</span></button></div>
    <section class="card">${S.pantry.length ? Object.entries(cats).map(([c, a]) => `<h3>${esc(c)}</h3><ul class="list">${a.map(it => `<li><button class="tap" data-e="${it.k}"><span class="body">${esc(L.nameOf(it))}${it.frozen ? '（冷凍）' : ''} <span class="sub">${esc(L.qty(it.id, it.g))}</span></span>${leftTag(it)}</button></li>`).join('')}</ul>`).join('') : '<p class="sub">まだ何も入っていません</p>'}</section>
    <details class="card fold"><summary><span>調味料</span><span class="sub">${outN.length ? '切れ：' + esc(outN.join('、')) : 'ぜんぶある'}</span></summary><div class="chips">${FOODS.filter(f => f.c === '調味料').map(f => `<button data-o="${f.id}" aria-pressed="${S.out.includes(f.id)}">${esc(f.n)}${S.out.includes(f.id) ? ' 切れた' : ''}</button>`).join('')}</div></details>
    <div class="row"><button data-bulk>押して入れる</button><button class="link" id="hand">表にない食材を入れる</button></div>`;
  $('hand').onclick = () => edit(null);
  m.querySelectorAll('[data-e]').forEach(b => b.onclick = () => edit(S.pantry.find(x => x.k === b.dataset.e)));
  m.querySelectorAll('[data-o]').forEach(b => b.onclick = () => { const id = b.dataset.o; S.out = S.out.includes(id) ? S.out.filter(x => x !== id) : [...S.out, id]; save(); drawStock(m); bindBulk(); m.querySelector('details.fold').open = true; m.querySelector(`[data-o="${id}"]`).focus({ preventScroll: true }); });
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
  const r = L.shopping({ pantry: S.pantry, today: today(), people: S.people, conds: S.conds, set: S.set, log: S.log, prices: S.prices, out: S.out, menu: S.menu, budget: +S.budget || null, staples: S.staples, always: S.always });
  r.items = r.items.filter(x => !S.hide.ids.includes(x.id));
  for (const id of S.shop.extra) if (F[id] && !r.items.some(x => x.id === id)) { const p = L.priceOf(id, S.prices, today()), g = L.buyAmount(id, S.people); r.items.push({ id, g, must: false, why: [['menu', '自分で追加']], price: p, yen: p.y == null ? null : Math.round(p.y * g / 100) }); }
  const sum = r.items.reduce((a, x) => a + (x.yen || 0), 0), unk = r.items.filter(x => x.yen == null).length, b = +S.budget || 0;
  const li = x => `<li><label class="ck grow"><input type="checkbox" data-b="${x.id}" ${S.shop.ids.includes(x.id) ? 'checked' : ''}><span class="body">${esc(F[x.id].n)} <span class="sub">${x.g ? esc(L.qty(x.id, x.g)) : ''}</span><br><span class="why ${x.must ? 'must' : ''}">${esc(x.why[0][1])}</span></span></label><span class="num">${x.yen == null ? '' : `${x.yen}円`}</span><button class="x" data-h="${x.id}" aria-label="${esc(F[x.id].n)}を今日は買わない">×</button></li>`;
  const age = -L.daysTo(PRICE_DATE, today());
  m.innerHTML = `<div class="col"><section class="card"><div class="between"><h2>今日買うもの</h2><span class="num total">約${sum.toLocaleString()}円</span></div>
      ${S.menu ? `<p class="sub">${esc(S.menu.n)}の分を入れています <button class="link" id="nomenu">外す</button></p>` : ''}
      ${b && sum > b ? `<p class="note bad">予算を約${(sum - b).toLocaleString()}円こえています</p>` : ''}
      ${r.items.length ? `<ul class="list">${r.items.map(li).join('')}</ul>` : '<p class="sub">今日は買い足さなくてよさそうです</p>'}
      <div class="row"><button class="pri" id="bought" ${S.shop.ids.some(id => r.items.some(x => x.id === id)) ? '' : 'disabled'}>チェックしたものを買った</button><button id="more">追加</button>${S.hide.ids.length ? '<button class="link" id="unhide">外したものを戻す</button>' : ''}</div></section></div>
    <div class="col"><details class="card fold"><summary><span>予算と値段</span><span class="sub">${b ? `予算 ${b.toLocaleString()}円` : ''}</span></summary><div class="inner">
      <label>今日の予算（円）<input id="bud" type="number" inputmode="numeric" min="0" step="100" value="${esc(S.budget)}"></label>
      <button id="pin">お店の値段を入れる</button>
      <p class="sub">値段は、自分で入れた値段→農水省の全国平均（${md(PRICE_DATE)}の週${age > 35 ? `・${age}日前` : ''}）→一般的な目安の順に使います。</p></div></details></div>`;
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
  dialog(`<h2>値段を入れる</h2><label>食材<select id="id">${pickOpts(true)}</select></label><div class="edit"><div class="f"><label>値段（円）<input id="y" type="number" inputmode="numeric" min="1"></label><label>その量（g）<input id="g" type="number" inputmode="decimal" min="1"></label></div></div>
    ${S.prices.length ? `<h3>最近入れた値段</h3><ul class="list">${S.prices.slice(-8).reverse().map(p => `<li><span class="body">${esc(F[p.id]?.n)} <span class="sub">${md(p.d)}</span></span><span class="num">100gあたり ${p.per100.toFixed(0)}円</span><button class="link" data-pd="${p.k}">消す</button></li>`).join('')}</ul>` : ''}
    <div class="foot"><button data-x>閉じる</button><button class="pri" id="ok">入れる</button></div>`, el => {
    const q = s => el.querySelector(s), w = () => q('#g').value = F[q('#id').value].g > 1 ? F[q('#id').value].g : 100; w(); q('#id').onchange = w;
    el.querySelectorAll('[data-pd]').forEach(b => b.onclick = () => { S.prices = S.prices.filter(p => p.k !== b.dataset.pd); save(); draw(); priceDlg(); });
    q('#ok').onclick = () => { const y = +q('#y').value, g = +q('#g').value; if (!(y > 0 && g > 0)) return toast('値段と量を入れてください'); addPrice([{ id: q('#id').value, yen: y, grams: g }]); $('dlg').close(); draw(); toast('値段を入れました'); };
  });
}
function addPrice(a) { for (const x of a) { S.prices = S.prices.filter(p => !(p.id === x.id && p.d === today())); S.prices.push({ k: uid(), id: x.id, per100: x.yen / x.grams * 100, d: today() }); } S.prices = S.prices.slice(-600); save(); }
// ---------- 写真風の画像の設定 ----------
const WORKER_SRC = 'https://raw.githubusercontent.com/4mtngcmj55-source/gohan-kanri/main/worker/gohan-image.js';
function imgDlg() {
  dialog(`<h2>写真風の画像を使う</h2>
    <p class="sub">Cloudflare の無料の仕組み（Workers AI）で、料理の写真風の画像を作ります。最初に一度だけ準備が要ります。</p>
    <ol class="steps sub">
      <li>パソコンで <b>dash.cloudflare.com</b> を開き、無料で登録する</li>
      <li>左の「Workers &amp; Pages」→「作成」→「Hello World から始める」→ 名前を <b>gohan-image</b> にして「デプロイ」</li>
      <li>「コードを編集」を押し、中身を全部消して、<a href="${WORKER_SRC}" target="_blank" rel="noopener">このプログラム</a>の中身を貼り付けて「デプロイ」</li>
      <li>その Worker の「設定」→「バインディング」→「追加」→「Workers AI」→ 変数名を <b>AI</b> にして保存</li>
      <li>表示される <b>https://gohan-image.〇〇.workers.dev</b> の URL を下に貼る</li>
    </ol>
    <label>Worker の URL<input id="u" type="url" inputmode="url" placeholder="https://gohan-image.〇〇.workers.dev" value="${esc(purl())}"></label>
    <p class="sub">送るのは料理名と材料名（英語）だけです。無料の回数（1日に数十〜数百枚ほど）をこえると、次の日まで作れません。</p>
    <div class="foot"><button data-x>やめる</button><button class="pri" id="ok">保存して試す</button></div>`, el => {
    el.querySelector('#ok').onclick = async () => {
      const u = el.querySelector('#u').value.trim();
      if (!/^https:\/\/[^/\s]+\.workers\.dev\/?$/.test(u)) return toast('https://〇〇.workers.dev の形の URL を入れてください');
      const b = el.querySelector('#ok'); b.disabled = true; b.textContent = '確かめています…';
      try { const r = await fetch(u, { method: 'GET' }); if (!r.ok) throw 0; localStorage.setItem('imgurl', u); $('dlg').close(); toast('設定しました。作り方の画面で「写真風の画像を作る」を押してください'); draw(); }
      catch { b.disabled = false; b.textContent = '保存して試す'; toast('つながりませんでした。URL と、デプロイできているかを確かめてください'); }
    };
  });
}
// ---------- 設定 ----------
const ALL = [...new Set(FOODS.flatMap(f => f.ag))];
function settings() {
  const s = S.set;
  const chips = (cls, items, on) => `<div class="chips" data-g="${cls}">${items.map(([v, n]) => `<button type="button" data-v="${esc(v)}" aria-pressed="${on.includes(v)}">${esc(n)}</button>`).join('')}</div>`;
  const foods = FOODS.filter(f => f.c !== '調味料').map(f => [f.id, f.n]);
  dialog(`<h2>設定</h2>
    <section class="edit"><h3>写真の読み取り（Gemini API キー）</h3><p class="sub">${gkey() ? '入れてあります' : 'まだ入っていません'}</p><div class="row"><button id="gk">${gkey() ? 'キーを入れ直す' : 'キーを入れる'}</button>${gkey() ? '<button class="link danger" id="gd">キーを消す</button>' : ''}</div></section>
    <section class="edit"><h3>写真風の画像（Cloudflare）</h3><p class="sub">${purl() ? '設定してあります' : '使うときだけ設定します（無料）。'}</p><div class="row"><button id="iu">${purl() ? 'URL を入れ直す' : '設定する'}</button>${purl() ? '<button class="link danger" id="id0">やめる</button>' : ''}</div></section>
    <section class="edit"><h3>家にいつもある食材</h3><p class="sub">米など。献立に使えるものとして数え、買い物リストには出しません。</p>${chips('always', foods, S.always)}</section>
    <section class="edit"><h3>アレルギー</h3>${chips('allergy', ALL.map(a => [a, a]), s.allergy)}<p class="sub">加工品は原材料の表示を確かめてください。</p></section>
    <details class="edit"><summary>苦手・食べない食材（${s.ng.length}）</summary>${chips('ng', foods, s.ng)}</details>
    <section class="edit"><h3>記録の保存</h3><p class="sub">記録はこの端末の中だけにあります。機種変更のときに使ってください。</p><div class="row"><button id="exp">ファイルに書き出す</button><button id="cp">文字でコピー</button><button id="imp">戻す</button><button class="danger" id="wipe">記録を全部消す</button></div></section>
    <div class="foot"><button data-x>やめる</button><button class="pri" id="ok">保存する</button></div>`, el => {
    const q = x => el.querySelector(x), sel = g => [...el.querySelectorAll(`[data-g="${g}"] [aria-pressed=true]`)].map(b => b.dataset.v);
    el.querySelectorAll('[data-g] button').forEach(b => b.onclick = () => b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true'));
    q('#gk').onclick = () => keyDlg(settings);
    q('#iu').onclick = imgDlg;
    if (q('#id0')) q('#id0').onclick = () => { try { localStorage.removeItem('imgurl'); } catch { /* なし */ } settings(); toast('写真風の画像を使わない設定にしました'); };
    if (q('#gd')) q('#gd').onclick = () => { try { localStorage.removeItem('gkey'); localStorage.removeItem('gmodels'); } catch { /* なし */ } settings(); toast('キーを消しました'); };
    q('#exp').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(S)], { type: 'application/json' })); a.download = `ごはん管理_${today()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 9000); };
    q('#cp').onclick = () => navigator.clipboard.writeText(JSON.stringify(S)).then(() => toast('コピーしました。メモなどに貼って保管してください'), () => toast('コピーできませんでした'));
    q('#imp').onclick = () => dialog(`<h2>記録を戻す</h2><p class="sub">いまの記録は、戻した内容に置きかわります。</p><label class="btn">書き出したファイルをえらぶ<input type="file" accept="application/json,.json,.txt" hidden id="pf"></label><label>またはコピーした文字を貼る<textarea id="tx" rows="5" style="width:100%;font:inherit;border:1px solid #aebbb2;border-radius:10px;padding:8px"></textarea></label><div class="foot"><button data-x>やめる</button><button class="pri" id="tg">貼った文字から戻す</button></div>`, e => { e.querySelector('#pf').onchange = async ev => { const f = ev.target.files[0]; if (f) restore(await f.text()); }; e.querySelector('#tg').onclick = () => restore(e.querySelector('#tx').value); });
    q('#wipe').onclick = () => dialog('<h2>記録を全部消しますか？</h2><p>食材、値段、設定が消えます。</p><div class="foot"><button data-x>やめる</button><button class="danger" id="y">全部消す</button></div>', e => e.querySelector('#y').onclick = () => { $('dlg').close(); change('全部消しました', () => S = structuredClone(INIT)); });
    q('#ok').onclick = () => {
      S.set = { allergy: sel('allergy'), ng: sel('ng') }; S.always = sel('always');
      S.menu = null; skip = []; save(); $('dlg').close(); draw(); toast('保存しました');
    };
  });
}
$('restore').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (f) restore(await f.text()); };
function restore(text) {
  try {
    const v = JSON.parse(text); if (!v || !Array.isArray(v.pantry) || !v.set) throw 0;
    const str = a => Array.isArray(a) ? a.filter(x => typeof x === 'string') : [], day = d => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d);
    const safe = structuredClone(INIT);   // 知っている項目だけを、形を確かめてから取りこむ
    safe.pantry = v.pantry.filter(x => x && x.g > 0).map(x => ({ k: uid(), id: F[x.id] ? x.id : 'other', n: String(x.n || 'その他').slice(0, 30), g: +x.g, exp: day(x.exp) ? x.exp : null, by: ['label', 'user', 'est'].includes(x.by) ? x.by : null, frozen: !!x.frozen, d: day(x.d) ? x.d : today() }));
    safe.log = (Array.isArray(v.log) ? v.log : []).filter(l => l && day(l.d) && l.nut).map(l => ({ k: uid(), d: l.d, t: l.t === 'meal' ? 'meal' : 'extra', meal: ['asa', 'hiru', 'yoru'].includes(l.meal) ? l.meal : undefined, n: String(l.n).slice(0, 200), dishes: str(l.dishes), nut: Object.fromEntries([...L.NUT, 'veg'].map(k => [k, +l.nut[k] || 0])) }));
    safe.prices = (Array.isArray(v.prices) ? v.prices : []).filter(p => p && F[p.id] && p.per100 > 0 && day(p.d)).map(p => ({ k: uid(), id: p.id, per100: +p.per100, d: p.d }));
    safe.out = str(v.out).filter(i => F[i]); if (Array.isArray(v.staples)) safe.staples = str(v.staples).filter(i => F[i]); if (Array.isArray(v.always)) safe.always = str(v.always).filter(i => F[i]);
    for (const k of ['people', 'limit', 'effort']) if (+v[k] > 0) safe[k] = +v[k];
    safe.budget = +v.budget > 0 ? String(+v.budget) : '';
    safe.set = { allergy: str(v.set.allergy).filter(a => ALL.includes(a)), ng: str(v.set.ng).filter(i => F[i]) };
    $('dlg').close(); change('ファイルから戻しました', () => S = safe);
  } catch { toast('読みこめませんでした。書き出したファイルか、コピーした文字をそのまま使ってください。'); }
}

// ---------- 画面の切り替え ----------
function bindBulk() { document.querySelectorAll('[data-bulk]').forEach(b => b.onclick = () => bulk()); document.querySelectorAll('[data-photo]').forEach(b => b.onclick = () => photo(b.dataset.photo)); }
function draw() {
  const m = $('main'); $('date').textContent = new Date().toLocaleDateString('ja-JP', { month: 'long', day: 'numeric', weekday: 'short' });
  document.querySelectorAll('#tabs button').forEach(b => b.dataset.tab === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  ({ today: drawToday, stock: drawStock, shop: drawShop })[tab](m); bindBulk();
}
function go(t) { tab = t; draw(); scrollTo(0, 0); $('main').focus({ preventScroll: true }); }
document.querySelectorAll('#tabs button').forEach(b => b.onclick = () => go(b.dataset.tab));
$('gear').onclick = settings;
let shown = today();
document.addEventListener('visibilitychange', () => { if (!document.hidden && shown !== today()) { shown = today(); skip = []; if (!$('dlg').open) draw(); } });
draw();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
