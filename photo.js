// 写真風の画像（Cloudflare Workers AI で作り、この端末に保存する）
import { F } from './logic.js';

const EN = {
  cabbage: 'cabbage', negi: 'green onion', lettuce: 'lettuce', jagaimo: 'potato', tamanegi: 'onion', kyuri: 'cucumber', tomato: 'tomato', ninjin: 'carrot',
  hakusai: 'napa cabbage', daikon: 'daikon radish', horenso: 'spinach', komatsuna: 'komatsuna greens', broccoli: 'broccoli', nasu: 'eggplant', piman: 'green pepper',
  moyashi: 'bean sprouts', kabocha: 'kabocha squash', gobo: 'burdock root', renkon: 'lotus root', nira: 'garlic chives', shungiku: 'chrysanthemum greens', mizuna: 'mizuna',
  kabu: 'turnip', satsumaimo: 'sweet potato', satoimo: 'taro', nagaimo: 'nagaimo yam', shiitake: 'shiitake mushroom', shimeji: 'shimeji mushroom', enoki: 'enoki mushroom',
  maitake: 'maitake mushroom', eringi: 'king oyster mushroom', shoga: 'ginger', ninniku: 'garlic', pork_koma: 'sliced pork', pork_loin: 'pork loin', pork_bara: 'pork belly',
  pork_hiki: 'ground pork', beef_kiri: 'sliced beef', chicken_momo: 'chicken thigh', chicken_mune: 'chicken breast', sasami: 'chicken tenderloin', chicken_hiki: 'ground chicken',
  bacon: 'bacon', ham: 'ham', wiener: 'sausage', sake_fish: 'salmon', saba: 'mackerel', buri: 'yellowtail', tara: 'cod', aji: 'horse mackerel', maguro: 'tuna sashimi',
  ebi: 'shrimp', asari: 'clams', tuna: 'canned tuna', sabakan: 'canned mackerel', tomatokan: 'tomato sauce', corn: 'sweet corn', wakame: 'wakame seaweed', shirasu: 'whitebait',
  chikuwa: 'chikuwa fish cake', egg: 'egg', momen: 'firm tofu', kinu: 'silken tofu', aburaage: 'fried tofu pouch', atsuage: 'thick fried tofu', natto: 'natto', milk: 'milk',
  cheese: 'cheese', kimchi: 'kimchi', rice: 'steamed white rice', bread: 'toast', udon: 'udon noodles', yakisoba: 'yakisoba noodles', pasta: 'spaghetti',
  shoyu: 'soy sauce', miso: 'miso', curry: 'Japanese curry', ketchup: 'ketchup', mayo: 'mayonnaise', butter: 'butter', gomaoil: 'sesame oil'
};
const en = x => EN[x.id] || (F[x.id] ? x.id.replace(/_/g, ' ') : '');
const ROLE = { main: 'main dish on a white plate', side: 'small side dish in a small ceramic bowl', soup: 'soup in a lacquer soup bowl', one: 'one-bowl meal in a large donburi bowl' };

export function prompt(dishes) {
  const parts = dishes.map(d => {
    if (d.role === 'rice') return 'a bowl of steamed white rice';
    const ing = d.ing.filter(x => F[x.id] && (F[x.id].c !== '調味料' || ['miso', 'curry', 'ketchup', 'mayo'].includes(x.id))).sort((a, b) => b.g - a.g).map(en).filter(Boolean).slice(0, 5);
    return `${ROLE[d.role] || 'dish'}: ${ing.join(', ')} (Japanese home cooking "${d.n}")`;
  });
  return `Realistic food photograph of a simple Japanese home-cooked meal served on a wooden tray, seen from slightly above, soft natural window light, appetizing, sharp focus, no text. The meal: ${parts.join('; ')}. Chopsticks on the side.`;
}
export const keyOf = dishes => dishes.map(d => d.n).sort().join('+');

// ---- この端末の中の保存（IndexedDB） ----
const db = () => new Promise((ok, ng) => { const r = indexedDB.open('gohan-img', 1); r.onupgradeneeded = () => r.result.createObjectStore('img'); r.onsuccess = () => ok(r.result); r.onerror = () => ng(r.error); });
async function tx(mode, fn) { const d = await db(); return new Promise((ok, ng) => { const t = d.transaction('img', mode), s = t.objectStore('img'), r = fn(s); t.oncomplete = () => ok(r && r.result); t.onerror = () => ng(t.error); }); }
export async function load(key) { try { const v = await tx('readonly', s => s.get(key)); return v ? v.url : null; } catch { return null; } }
async function keep(key, url) {
  await tx('readwrite', s => s.put({ url, t: Date.now() }, key));
  // 古いものから消して、80枚までにする
  const all = await tx('readonly', s => s.getAllKeys()); if (all.length <= 80) return;
  const items = await Promise.all(all.map(async k => [k, (await tx('readonly', s => s.get(k))).t]));
  items.sort((a, b) => a[1] - b[1]);
  await tx('readwrite', s => items.slice(0, items.length - 80).forEach(([k]) => s.delete(k)));
}

export async function make(base, dishes, timeout = 60000) {
  const ac = new AbortController(), tm = setTimeout(() => ac.abort(), timeout);
  try {
    const res = await fetch(base.replace(/\/+$/, ''), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt: prompt(dishes) }), signal: ac.signal });
    let j = {}; try { j = await res.json(); } catch { /* 下で扱う */ }
    if (!res.ok || !j.image) throw new Error(j.error || (res.status === 403 ? 'このアプリからの利用が許可されていません（中継プログラムの ALLOW を確かめてください）' : `うまく作れませんでした（${res.status}）`));
    const url = 'data:image/jpeg;base64,' + j.image;
    try { await keep(keyOf(dishes), url); } catch { /* 保存できなくても表示はする */ }
    return url;
  } catch (e) {
    if (e.name === 'AbortError') throw new Error('時間がかかりすぎたので止めました。もう一度試してください。');
    if (e instanceof TypeError) throw new Error('つながりませんでした。URL が正しいか、中継プログラムが公開されているか確かめてください。');
    throw e;
  } finally { clearTimeout(tm); }
}
