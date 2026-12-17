// 写真から食材を読み取る（Google の Gemini API。キーは設定でこの端末に保存する）
import { FOODS } from './data.js';
import { F, find } from './logic.js';

const BASE = 'https://generativelanguage.googleapis.com/v1beta';
const FALLBACK = ['models/gemini-flash-latest', 'models/gemini-2.5-flash', 'models/gemini-flash-lite-latest'];
const NG = /tts|image|live|audio|embed|vision|thinking|native|robotics|computer|learnlm|gemma/;

// 使えるモデルを調べ、Flash（速くて無料枠があるもの）を新しい順に並べる。結果は1日おぼえておく
async function models(key) {
  try { const c = JSON.parse(localStorage.getItem('gmodels') || 'null'); if (c && c.k === key.slice(-6) && Date.now() - c.t < 864e5 && c.m.length) return c.m; } catch { /* 読み直す */ }
  const r = await fetch(`${BASE}/models?pageSize=200`, { headers: { 'x-goog-api-key': key } });
  // 一覧を見せないキーもあるので、そのときはよく使われる名前を順に試す（キーの間違いは読み取りのときに分かる）
  if (!r.ok) { const e = await fail(r); if (e.busy) throw e; return FALLBACK; }
  const all = ((await r.json()).models || []).filter(m => (m.supportedGenerationMethods || []).includes('generateContent') && /flash/.test(m.name) && !NG.test(m.name));
  const ver = n => +((n.match(/gemini-(\d+(?:\.\d+)?)/) || [])[1] || 0);
  const rank = n => (/lite/.test(n) ? 2 : 0) + (/preview|exp/.test(n) ? 1 : 0);
  const m = all.map(x => x.name).sort((a, b) => rank(a) - rank(b) || ver(b) - ver(a)).slice(0, 4);
  if (!m.length) throw new Error('写真を読めるモデルが見つかりませんでした。キーを確かめてください。');
  try { localStorage.setItem('gmodels', JSON.stringify({ k: key.slice(-6), t: Date.now(), m })); } catch { /* なくてもよい */ }
  return m;
}
async function fail(r) {
  let msg = ''; try { msg = (await r.json()).error?.message || ''; } catch { /* 本文なし */ }
  if (r.status === 400 && /api key/i.test(msg) || r.status === 401 || r.status === 403) return Object.assign(new Error('APIキーが使えません。設定でキーを確かめてください。'), { key: true });
  if (r.status === 429) return Object.assign(new Error('今日の無料の回数を使い切ったようです。時間をおいてください。'), { busy: true });
  return Object.assign(new Error(`読み取れませんでした（${r.status}）${msg ? '：' + msg.slice(0, 120) : ''}`), { status: r.status });
}

// 写真を小さくして JPEG の base64 にする（送る量を減らす。撮影場所などの情報も消える）
export async function shrink(file, max = 1024) {
  const bmp = await createImageBitmap(file), k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); bmp.close && bmp.close();
  return c.toDataURL('image/jpeg', .75);
}

// 食材表は短く（送る文字が少ないほど速い）
const TABLE = FOODS.map(f => `${f.id}:${f.n}${f.g > 1 ? `(1${f.u}${f.g}g)` : ''}`).join(' ');
const SCHEMA = {
  type: 'OBJECT', required: ['items'],
  properties: { items: { type: 'ARRAY', items: { type: 'OBJECT', required: ['id', 'name', 'grams'], properties: {
    id: { type: 'STRING' }, name: { type: 'STRING' }, grams: { type: 'NUMBER' }, yen: { type: 'NUMBER' }
  } } } }
};
const ASK = {
  fridge: '写真は家の冷蔵庫・棚・台所にある食材です。写っている食べ物を1つずつ、下の食材表の id で答えてください。grams は見えている量のおおよそのグラム（1単位の目安を使ってよい）。調味料も表の id で入れてください。表にない食べ物は id を other にして name に名前を書く。中身が分からない容器や、食べ物でないものは入れないでください。yen は入れない。',
  receipt: '写真はスーパーなどのレシートです。食べ物の品目を1行ずつ、下の食材表の id で答えてください。grams は買った量のグラム（個数×1単位の目安。パックの重さが書いてあればそれ）。yen はその品目の支払った金額（値引き後、分かるときだけ）。表にない食べ物は id を other にして name に品名。袋・日用品・合計・税などの行は入れないでください。'
};

// 回数切れのモデルは、その日は後回しにする
function later(m) { try { const c = JSON.parse(localStorage.getItem('gmodels')); c.m = [...c.m.filter(x => x !== m), m]; localStorage.setItem('gmodels', JSON.stringify(c)); } catch { /* なくてもよい */ } }

// 考える時間を短くする設定（モデルの世代で書き方がちがう。断られたら設定なしで送り直す）
const think = m => /gemini-2\.5/.test(m) ? { thinkingBudget: 0 } : /gemini-[3-9]/.test(m) ? { thinkingLevel: 'low' } : null;
let noThink = {};
try { noThink = JSON.parse(localStorage.getItem('gnothink') || '{}'); } catch { /* なし */ }

// kind: 'fridge' | 'receipt'、images: data URL の配列。返す: [{id, name, grams, yen}]
export async function read(key, kind, images) {
  const make = tc => JSON.stringify({
    contents: [{ parts: [...images.map(u => ({ inline_data: { mime_type: 'image/jpeg', data: u.split(',')[1] } })), { text: `${ASK[kind]}\n食材表 ${TABLE}` }] }],
    generationConfig: { temperature: .1, maxOutputTokens: 4096, responseMimeType: 'application/json', responseSchema: SCHEMA, ...(tc ? { thinkingConfig: tc } : {}) }
  });
  const tried = [];
  let list = await models(key);
  // レシートは文字を読むだけなので、速い Lite を先に使う
  if (kind === 'receipt') list = [...list.filter(m => /lite/.test(m)), ...list.filter(m => !/lite/.test(m))];
  for (const m of list) {
    const name = m.replace('models/', '');
    const post = tc => fetch(`${BASE}/${m}:generateContent`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': key }, body: make(tc), signal: AbortSignal.timeout(45000) });
    let r, tc = noThink[m] ? null : think(m);
    try {
      r = await post(tc);
      if (r.status === 400 && tc) { noThink[m] = 1; try { localStorage.setItem('gnothink', JSON.stringify(noThink)); } catch { /* なし */ } r = await post(null); }
    } catch (e) { tried.push(`${name}：${e.name === 'TimeoutError' ? '45秒で返事なし' : '通信できない'}`); continue; }
    if (!r.ok) { const e = await fail(r); if (e.key) throw e; tried.push(`${name}：${e.busy ? '回数切れ' : e.message.replace('読み取れませんでした', '')}`); if (r.status === 404) localStorage.removeItem('gmodels'); else if (e.busy) later(m); continue; }
    const j = await r.json(), text = (j.candidates?.[0]?.content?.parts || []).filter(p => !p.thought).map(p => p.text || '').join('');
    let out; try { out = JSON.parse(text.replace(/^```(?:json)?|```$/g, '').trim()); } catch { tried.push(`${name}：返事の形がちがう（${j.candidates?.[0]?.finishReason || j.promptFeedback?.blockReason || '?'}）`); continue; }
    // 表にない id は、名前から食材をさがし直す
    return (out.items || []).filter(x => x && x.grams > 0).map(x => {
      const nm = String(x.name || '').slice(0, 30), id = F[x.id] ? x.id : (find(nm)[0] || {}).id;
      return { id: id || 'other', name: nm, grams: Math.min(+x.grams, 20000), yen: +x.yen > 0 ? +x.yen : null };
    });
  }
  throw Object.assign(new Error('読み取れませんでした。'), { detail: tried });
}
