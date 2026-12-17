import { FOODS, PRICE_DATE } from './data.js';
import * as L from './logic.js';
import * as G from './gemini.js';
import { dishArt } from './art.js';
import * as P from './photo.js';
const purl = () => get('imgurl') || '';
const { F } = L;

// ---------- 保存（この端末のブラウザの中だけ） ----------
const KEY = 'gohan.v1', $ = id => document.getElementById(id);
const INIT = { now: [], log: [], prices: [], out: [], shop: {}, hide: {}, menu: null, staples: L.STAPLES, always: ['rice'], people: 1, budget: '', set: { allergy: [], ng: [] } };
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
// 量や期限は記録しない。「今ある食材」と、入れた日だけを持つ
if (!Array.isArray(S.now) || (!S.now.length && S.pantry && S.pantry.length)) S.now = [...new Set((S.pantry || []).map(it => it.id).filter(id => F[id]))].map(id => ({ id, d: today() }));
delete S.pantry;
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
const FIRST = { kcal: 0, pro: 1, fat: 1, fib: 1, salt: 1, ca: 0, fe: 1, vc: 0 };
const fmt = (k, v) => `${v.toFixed(FIRST[k])}${L.NUT_U[k]}`;

// ---------- 今日の献立 ----------
const CAM = '<svg viewBox="0 0 24 24"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>';
const RCP = '<svg viewBox="0 0 24 24"><path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6M9 16h3"/></svg>';
// 今ある食材を、献立の計算用の形にする（量は足りるものとして、期限は入れた日からの目安）
function nowPantry() {
  const t = today();
  return S.now.filter(x => F[x.id]).map(x => { let exp = L.estExp(x.id, x.d); if (exp && exp < t) exp = t; return { k: x.id, id: x.id, n: F[x.id].n, g: 1e7, exp, by: 'est', d: x.d }; });
}
const left = x => { const e = L.estExp(x.id, x.d); return e == null ? 99 : L.daysTo(e, today()); };
function drawToday(m) {
  m.className = 'home';
  const sel = (id, o, v, label) => `<label class="pill"><span class="vh">${label}</span><select id="${id}">${opts(o, v)}</select></label>`;
  const now = S.now.filter(x => F[x.id]).sort((a, b) => left(a) - left(b));
  m.innerHTML = `<section class="hero">
      <div class="snap"><button class="cam" data-photo="fridge">${CAM}<span>冷蔵庫を撮る</span></button><button class="cam" data-photo="receipt">${RCP}<span>レシートを撮る</span></button></div>
      <div class="now"><div class="between"><span>今ある食材</span><button class="ghost" id="edn">${now.length ? '変える' : '選ぶ'}</button></div>
        ${now.length ? `<div class="tags">${now.map(x => `<span${left(x) <= 1 ? ' class="soon"' : ''}>${esc(F[x.id].n)}</span>`).join('')}</div>` : '<p class="sub">冷蔵庫を撮るか、「選ぶ」から入れてください。量はいりません。</p>'}
      </div>
    </section>
    <div class="opts">${sel('meal', { asa: '朝ごはん', hiru: '昼ごはん', yoru: '夜ごはん' }, meal, 'いつ')}${sel('people', Object.fromEntries([1, 2, 3, 4, 5, 6].map(i => [i, i + '人分'])), S.people, '人数')}</div>
    <div id="plans"></div>`;
  $('people').onchange = e => { S.people = +e.target.value; skip = []; S.menu = null; save(); drawPlans(); };
  $('meal').onchange = e => { meal = e.target.value; skip = []; drawPlans(); };
  $('edn').onclick = () => nowDlg();
  drawPlans();
}
// 手間がかからず安いものを選ぶ（調理時間は30分まで）
const EASY = { limit: 30, effort: 1 };
const meta = p => `${p.time}分・1人分 約${p.yen}円${p.effort > 1 ? '' : '・かんたん'}`;
function drawPlans() {
  const box = $('plans'); if (!box) return;
  const r = L.plan({ pantry: nowPantry(), today: today(), people: S.people, ...EASY, conds: S.conds, set: S.set, log: S.log, out: S.out, prices: S.prices, skip, meal, always: S.always, strict: true });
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
    : `<section class="card empty"><h3>今ある食材で作れる献立がありません</h3><p class="sub">${S.now.length ? '今ある食材だけでは作れる料理が見つかりませんでした。ほかにある食材を足してみてください。' : 'まず冷蔵庫かレシートを撮るか、今ある食材を選んでください。'}</p><div class="row"><button id="edn2">${S.now.length ? '食材を足す' : '食材を選ぶ'}</button></div></section>`;
  bindBulk();
  if ($('edn2')) $('edn2').onclick = () => nowDlg();
  if (best) P.load(P.keyOf(best.dishes)).then(u => { const a = box.querySelector('.art'); if (u && a) a.innerHTML = `<img src="${u}" alt="できあがりの画像">`; });
  box.querySelectorAll('[data-cook]').forEach(b => b.onclick = () => cook(plans[b.dataset.cook]));
  if ($('other')) $('other').onclick = () => { skip.push(...r.plans.map(p => p.base)); drawPlans(); if (!plans.length) { skip = []; drawPlans(); toast('最初の案に戻りました'); } };
}
// 分量は短く：「120g（約2/3個）」→「約2/3個」
const short = (id, g) => { const t = L.qty(id, g), m = t.match(/（(約[^）]+)）/); return m ? m[1] : t; };
const nm = x => F[x.id] ? F[x.id].n : x.n;
const isSeas = id => F[id] && F[id].c === '調味料';
function cook(p) {
  const title = p.dishes.filter(d => d.role !== 'rice').map(d => d.n).join('、');
  dialog(`<div class="art big" id="pic">${dishArt(p.dishes)}</div><p class="sub center" id="picnote">できあがりのイメージ（イラスト）${purl() ? ' <button class="link" id="mk">写真風の画像を作る</button>' : ''}</p>
    <h2>${esc(title)}</h2><p class="meta">${meta(p)}${S.people > 1 ? `（材料は${S.people}人分）` : ''}</p>
    ${p.dishes.filter(d => d.role !== 'rice').map(d => {
      // 調味料とごはんは量を書かない。材料は名前だけ、量は作り方の中に書く
      const r = L.stepsWithQty(d, S.people, (id, g) => isSeas(id) ? '' : short(id, g));
      const main = d.ing.filter(x => !isSeas(x.id)), seas = d.ing.filter(x => isSeas(x.id));
      const prep = r.rest.filter(x => !isSeas(x.id));
      return `<section class="rcp"><h3>${esc(d.n)}</h3>
      <p class="use2"><b>${esc(main.map(x => nm(x) + (L.optional(x) ? '（あれば）' : '')).join('・'))}</b>${seas.length ? `<br><span>味つけ：${esc(seas.map(nm).join('・'))}</span>` : ''}</p>
      <ol class="steps">${prep.length ? `<li class="prep">${esc(prep.map(x => `${nm(x)} ${short(x.id, x.g * S.people)}`).join('、'))}を用意</li>` : ''}${r.steps.map(t => `<li>${esc(t)}</li>`).join('')}</ol></section>`; }).join('')}
    ${p.dishes.some(d => d.role === 'rice') ? '<p class="aji">＋ ごはん</p>' : ''}
    <p class="sub">肉・魚・卵は中まで火を通してください。</p>
    <div class="foot"><button data-x>閉じる</button><button class="pri" id="ate">作った</button></div>`, el => {
    const pic = el.querySelector('#pic'), note = el.querySelector('#picnote');
    const show = (u, again) => { pic.innerHTML = `<img src="${u}" alt="できあがりの画像">`; note.innerHTML = 'AIが作ったイメージです。実際の見た目とはちがいます。' + (again ? ' <button class="link" id="mk">作り直す</button>' : ''); bindMk(); };
    const bindMk = () => { const b = el.querySelector('#mk'); if (b) b.onclick = async () => {
      note.innerHTML = '<span class="row" style="justify-content:center"><span class="spin"></span>画像を作っています（10〜30秒）</span>';
      try { show(await P.make(purl(), p.dishes), true); } catch (e) { note.innerHTML = `<span class="danger">${esc(e.message)}</span> <button class="link" id="mk">もう一度</button>`; bindMk(); }
    }; };
    bindMk();
    P.load(P.keyOf(p.dishes)).then(u => { if (u && $('dlg').open && el.contains(pic)) show(u, !!purl()); });
    el.querySelector('#ate').onclick = () => {
      const used = [...new Set(p.dishes.flatMap(d => d.ing.map(x => x.id)))].filter(id => S.now.some(x => x.id === id) && !S.always.includes(id));
      const done = gone => change('記録しました', () => {
        S.now = S.now.filter(x => !gone.includes(x.id));
        S.log.push({ k: uid(), d: today(), t: 'meal', dishes: p.dishes.filter(d => d.role !== 'rice').map(d => d.n), nut: {} });   // 同じ料理が続かないように名前だけ残す
        S.log = S.log.slice(-60); S.menu = null; skip = [];
      });
      if (!used.length) { $('dlg').close(); return done([]); }
      dialog(`<h2>使い切った食材は？</h2><p class="sub">押したものを「今ある食材」から外します。</p><div class="chips">${used.map(id => `<button type="button" data-u="${id}" aria-pressed="false">${esc(F[id].n)}</button>`).join('')}</div>
        <div class="foot"><button id="keep">外さない</button><button class="pri" id="rm">外す</button></div>`, e => {
        e.querySelectorAll('[data-u]').forEach(b => b.onclick = () => b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true'));
        e.querySelector('#keep').onclick = () => { $('dlg').close(); done([]); };
        e.querySelector('#rm').onclick = () => { const g = [...e.querySelectorAll('[data-u][aria-pressed=true]')].map(b => b.dataset.u); $('dlg').close(); done(g); };
      });
    };
  });
}

// ---------- まとめて入れる ----------
// ---------- 今ある食材をえらぶ ----------
function nowDlg(pre, note = '') {
  const sel = new Set(pre || S.now.map(x => x.id)), out = new Set(S.out);
  const cats = {}; FOODS.filter(f => f.c !== '調味料').forEach(f => (cats[f.c] ||= []).push(f));
  dialog(`<h2>今ある食材</h2>${note}<p class="sub">あるものを押してください。量はいりません。</p>
    <div id="picked"></div>
    <label>名前でさがす<input id="q" autocomplete="off" placeholder="例：にんじん"></label>
    <div id="cats">${Object.entries(cats).map(([c, a]) => `<section data-cat><h3>${esc(c)}</h3><div class="chips">${a.map(f => `<button type="button" data-p="${f.id}" aria-pressed="${sel.has(f.id)}">${esc(f.n)}</button>`).join('')}</div></section>`).join('')}</div>
    <p class="sub" id="none" hidden>見つかりません。</p>
    <details class="fold"><summary>調味料（切れているものだけ押す）</summary><div class="chips">${FOODS.filter(f => f.c === '調味料').map(f => `<button type="button" data-o="${f.id}" aria-pressed="${out.has(f.id)}">${esc(f.n)}</button>`).join('')}</div></details>
    <div class="foot"><button data-x>やめる</button><button class="pri" id="ok">この食材で献立を見る</button></div>`, el => {
    const q = s => el.querySelector(s);
    const list = () => { q('#picked').innerHTML = sel.size ? `<div class="tags">${[...sel].map(id => `<button type="button" data-r="${id}">${esc(F[id].n)} ×</button>`).join('')}</div>` : '';
      q('#picked').querySelectorAll('[data-r]').forEach(b => b.onclick = () => { sel.delete(b.dataset.r); el.querySelector(`[data-p="${b.dataset.r}"]`).setAttribute('aria-pressed', 'false'); list(); }); };
    el.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { const id = b.dataset.p; sel.has(id) ? sel.delete(id) : sel.add(id); b.setAttribute('aria-pressed', sel.has(id)); list(); });
    el.querySelectorAll('[data-o]').forEach(b => b.onclick = () => { const id = b.dataset.o; out.has(id) ? out.delete(id) : out.add(id); b.setAttribute('aria-pressed', out.has(id)); });
    q('#q').oninput = e => {
      const v = e.target.value.trim(), hit = new Set(L.find(v).map(f => f.id));
      el.querySelectorAll('[data-p]').forEach(b => b.hidden = !!v && !hit.has(b.dataset.p));
      el.querySelectorAll('[data-cat]').forEach(c => c.hidden = ![...c.querySelectorAll('[data-p]')].some(b => !b.hidden));
      q('#none').hidden = !v || hit.size > 0;
    };
    list();
    q('#ok').onclick = () => {
      $('dlg').close();
      const old = Object.fromEntries(S.now.map(x => [x.id, x.d]));
      change('今ある食材を変えました', () => { S.now = [...sel].map(id => ({ id, d: old[id] || today() })); S.out = [...out]; skip = []; S.menu = null; });
      if (tab !== 'today') go('today');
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
    const found = [], seas = [], other = [];
    for (const x of items) {
      const f = F[x.id]; if (!f) { other.push(x.name); continue; } if (f.c === '調味料') { seas.push(x.id); continue; }
      found.push(x.id);
      if (x.yen && x.grams) addPrice([{ id: x.id, yen: x.yen, grams: x.grams }]);   // レシートの値段は、これからの値段の計算に使う
    }
    const ids = [...new Set(found)];
    if (seas.length) S.out = S.out.filter(id => !seas.includes(id));
    const note = `<p class="${ids.length ? 'note' : 'note warn'}">${ids.length ? `見つかった食材：<b>${esc(ids.map(id => F[id].n).join('、'))}</b>` : '食材が見つかりませんでした。明るい場所で近くから撮ってみてください。'}</p>`
      + (other.length ? `<p class="sub">表にないもの：${esc(other.join('、'))}</p>` : '');
    nowDlg(new Set([...S.now.map(x => x.id), ...ids]), note);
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
    <div class="foot"><button class="link" id="hand">キーなしで、食材を選ぶ</button><button data-x>やめる</button><button class="pri" id="ks">保存</button></div>`, el => {
    el.querySelector('#hand').onclick = () => nowDlg();
    el.querySelector('#ks').onclick = () => { const v = el.querySelector('#k').value.trim(); if (!v) return toast('キーを貼り付けてください'); try { localStorage.setItem('gkey', v); localStorage.removeItem('gmodels'); } catch { return toast('保存できませんでした'); } $('dlg').close(); next && next(); };
  });
}

// ---------- 食材 ----------
// ---------- 買い物 ----------
function drawShop(m) {
  m.className = 'two';
  if (S.menu && S.menu.d !== today()) S.menu = null;
  if (S.hide.d !== today()) S.hide = { d: today(), ids: [] };
  if (S.shop.d !== today()) S.shop = { d: today(), ids: [], extra: [] };
  const r = L.shopping({ pantry: nowPantry(), today: today(), people: S.people, conds: S.conds, set: S.set, log: S.log, prices: S.prices, out: S.out, menu: S.menu, budget: +S.budget || null, staples: S.staples, always: S.always });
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
    change(`${got.length}点を「今ある食材」に入れました`, () => { for (const x of got) { if (F[x.id].c === '調味料') S.out = S.out.filter(i => i !== x.id); else { S.now = S.now.filter(n => n.id !== x.id); S.now.push({ id: x.id, d: today() }); } } S.shop.ids = []; S.shop.extra = S.shop.extra.filter(id => !got.some(x => x.id === id)); if (S.menu) { S.menu.missing = S.menu.missing.filter(q => !got.some(x => x.id === q.id)); if (!S.menu.missing.length) S.menu = null; } });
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
    const v = JSON.parse(text); if (!v || !(Array.isArray(v.now) || Array.isArray(v.pantry)) || !v.set) throw 0;
    const str = a => Array.isArray(a) ? a.filter(x => typeof x === 'string') : [], day = d => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d);
    const safe = structuredClone(INIT);   // 知っている項目だけを、形を確かめてから取りこむ
    safe.now = Array.isArray(v.now) ? v.now.filter(x => x && F[x.id]).map(x => ({ id: x.id, d: day(x.d) ? x.d : today() })) : [...new Set((v.pantry || []).map(x => x && x.id).filter(id => F[id]))].map(id => ({ id, d: today() }));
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
function bindBulk() { document.querySelectorAll('[data-photo]').forEach(b => b.onclick = () => photo(b.dataset.photo)); }
function draw() {
  const m = $('main'); $('date').textContent = new Date().toLocaleDateString('ja-JP', { month: 'long', day: 'numeric', weekday: 'short' });
  document.querySelectorAll('#tabs button').forEach(b => b.dataset.tab === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  ({ today: drawToday, shop: drawShop })[tab](m); bindBulk();
}
function go(t) { tab = t; draw(); scrollTo(0, 0); $('main').focus({ preventScroll: true }); }
document.querySelectorAll('#tabs button').forEach(b => b.onclick = () => go(b.dataset.tab));
$('gear').onclick = settings;
let shown = today();
document.addEventListener('visibilitychange', () => { if (!document.hidden && shown !== today()) { shown = today(); skip = []; if (!$('dlg').open) draw(); } });
draw();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
