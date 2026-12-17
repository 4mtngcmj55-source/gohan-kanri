// できあがりのイメージ（材料の色から描くイラスト。写真ではない）
import { F } from './logic.js';

const COL = {
  cabbage: '#a8d08d', negi: '#dfe9c8', lettuce: '#9ccc65', jagaimo: '#e9cf8f', tamanegi: '#efdcae', kyuri: '#5f9f45', tomato: '#e0442f', ninjin: '#f08a24',
  hakusai: '#e6efcf', daikon: '#f4efe0', horenso: '#2f7a3a', komatsuna: '#3b8a3e', broccoli: '#3e8e41', nasu: '#5b3a6b', piman: '#2e8b2e', moyashi: '#f3ecd6',
  kabocha: '#f0a02a', gobo: '#8a6a4a', renkon: '#e8dcc0', nira: '#3f7f3a', shungiku: '#4d8a3c', mizuna: '#79b85a', kabu: '#f6f2e6', satsumaimo: '#e8b24a',
  satoimo: '#e6dccb', nagaimo: '#f2ecdf', shiitake: '#8c6239', shimeji: '#c9b48f', enoki: '#f1ead6', maitake: '#7a5a3a', eringi: '#e2d3b3', kimchi: '#d9472f',
  pork_koma: '#d7a184', pork_loin: '#d7a184', pork_bara: '#e2b49a', pork_hiki: '#b9876a', beef_kiri: '#8a4a32', chicken_momo: '#dba76f', chicken_mune: '#e8c49a',
  sasami: '#efd3b0', chicken_hiki: '#d9b48c', bacon: '#c9604a', ham: '#f0a3a0', wiener: '#c46a46', sake_fish: '#f08a6a', saba: '#9aa0a8', buri: '#d9a58a',
  tara: '#f5efe6', aji: '#b7bcc2', maguro: '#b8323a', ebi: '#f07a52', asari: '#c8b89a', tuna: '#e0c9a0', sabakan: '#b9a58e', tomatokan: '#d0392a', corn: '#f6cf3a',
  wakame: '#2f5a3a', shirasu: '#f4ecdc', chikuwa: '#e3b25e', egg: '#f6cf3c', momen: '#fbf5e6', kinu: '#fdf9ef', aburaage: '#e2a54e', atsuage: '#d99a4a',
  natto: '#a8762e', cheese: '#f6d65a', udon: '#f6f0dd', yakisoba: '#e8c77a', pasta: '#f0d690', bread: '#e6b46a', rice: '#ffffff'
};
const CAT = { 野菜: '#7cb35a', いも: '#e3c38a', きのこ: '#b8956a', 肉: '#c98f6a', 魚: '#d9a07a', '缶詰・乾物': '#c9a77a', '卵・乳・大豆': '#f3e3b5', 果物: '#e8604a', 主食: '#f3ead2' };
const color = id => COL[id] || (F[id] && CAT[F[id].c]) || '#d8c8a0';
const GLAZE = { shoyu: '#8a4a1a55', miso: '#a0622a55', ketchup: '#c0392b55', mayo: '#fff6d855' };
const SOUP = { miso: '#c99556', bouillon: '#e9c46a', tomatokan: '#d0492f', shoyu: '#b07a45' };

// 名前から決まる乱数（同じ料理はいつも同じ絵になる）
function rnd(seed) { let h = 2166136261; for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)) >>> 0) / 4294967296; }

function toppings(d, cx, cy, rx, ry, R, n = 14) {
  const ing = d.ing.filter(x => F[x.id] && F[x.id].c !== '調味料' && x.id !== 'rice').sort((a, b) => b.g - a.g);
  if (!ing.length) return '';
  const total = ing.reduce((a, x) => a + x.g, 0); let out = '';
  for (const x of ing) {
    const k = Math.max(2, Math.round(n * x.g / total)), c = color(x.id);
    for (let i = 0; i < k; i++) {
      const a = R() * Math.PI * 2, r = Math.sqrt(R()) * .78, px = cx + Math.cos(a) * rx * r, py = cy + Math.sin(a) * ry * r;
      const w = 7 + R() * 9, h = 4 + R() * 6, rot = Math.round(R() * 180);
      const X = px.toFixed(1), Y = py.toFixed(1), W = w.toFixed(1), H = h.toFixed(1);
      out += `<g transform="rotate(${rot} ${X} ${Y})"><ellipse cx="${X}" cy="${(py + 1.6).toFixed(1)}" rx="${W}" ry="${H}" fill="#0000002a"/><ellipse cx="${X}" cy="${Y}" rx="${W}" ry="${H}" fill="${c}" stroke="#00000026" stroke-width=".6"/><ellipse cx="${(px - w * .25).toFixed(1)}" cy="${(py - h * .35).toFixed(1)}" rx="${(w * .45).toFixed(1)}" ry="${(h * .3).toFixed(1)}" fill="#ffffff55"/></g>`;
    }
  }
  return out;
}
function grains(R, cx, cy, rx, ry) {
  let o = '';
  for (let i = 0; i < 26; i++) { const a = R() * 6.283, r = Math.sqrt(R()), px = cx + Math.cos(a) * rx * r, py = cy + Math.sin(a) * ry * r; o += `<ellipse cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" rx="2.2" ry="1.1" fill="#ffffff" stroke="#00000014" stroke-width=".5" transform="rotate(${Math.round(R() * 180)} ${px.toFixed(1)} ${py.toFixed(1)})"/>`; }
  return o;
}
const steam = (x, y) => `<g fill="none" stroke="#ffffffaa" stroke-width="2.4" stroke-linecap="round" opacity=".75">${[-8, 6].map(d => `<path d="M${x + d} ${y}c-6-7 6-11 0-19"/>`).join('')}</g>`;
function vessel(d, x, y, s) {
  const R = rnd(d.n), role = d.role;
  if (role === 'rice') return `<g><path d="M${x - 30 * s} ${y}a${30 * s} ${24 * s} 0 0 0 ${60 * s} 0z" fill="#3b4a5a"/><ellipse cx="${x}" cy="${y}" rx="${30 * s}" ry="${8 * s}" fill="#2c3946"/><ellipse cx="${x}" cy="${y - 4 * s}" rx="${27 * s}" ry="${12 * s}" fill="url(#rc)"/>${grains(R, x, y - 5 * s, 22 * s, 8 * s)}</g>${steam(x, y - 18 * s)}`;
  if (role === 'soup') {
    const base = Object.keys(SOUP).find(id => d.ing.some(i => i.id === id)), broth = base ? SOUP[base] : '#efe2c0';
    return `<g><path d="M${x - 34 * s} ${y}a${34 * s} ${28 * s} 0 0 0 ${68 * s} 0z" fill="#7a2e22"/><ellipse cx="${x}" cy="${y}" rx="${34 * s}" ry="${9 * s}" fill="#5e2219"/><ellipse cx="${x}" cy="${y}" rx="${30 * s}" ry="${7 * s}" fill="${broth}"/><ellipse cx="${x - 8 * s}" cy="${y - 2 * s}" rx="${12 * s}" ry="${2 * s}" fill="#ffffff40"/>${toppings(d, x, y, 24 * s, 5 * s, R, 8)}</g>${steam(x, y - 14 * s)}`;
  }
  if (role === 'one') {
    const noodle = d.ing.find(i => ['udon', 'yakisoba', 'pasta'].includes(i.id)), base = noodle ? color(noodle.id) : '#ffffff';
    return `<g><path d="M${x - 52 * s} ${y}a${52 * s} ${40 * s} 0 0 0 ${104 * s} 0z" fill="#1f2b38"/><ellipse cx="${x}" cy="${y}" rx="${52 * s}" ry="${14 * s}" fill="#141d26"/><ellipse cx="${x}" cy="${y - 2 * s}" rx="${47 * s}" ry="${11 * s}" fill="${base}"/>${toppings(d, x, y - 3 * s, 38 * s, 8 * s, R, 16)}</g>`;
  }
  const big = role === 'main', rx = (big ? 62 : 36) * s, ry = rx * .38;
  const sauce = Object.keys(GLAZE).find(id => d.ing.some(i => i.id === id));
  return `<g filter="url(#sh)"><ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="url(#${big ? 'pl' : 'bl'})"/><ellipse cx="${x}" cy="${y + ry * .06}" rx="${rx * .78}" ry="${ry * .72}" fill="${big ? '#e9e3d6' : '#2c5a86'}"/><ellipse cx="${x - rx * .35}" cy="${y - ry * .62}" rx="${rx * .3}" ry="${ry * .1}" fill="#ffffff80"/></g>${sauce ? `<ellipse cx="${x}" cy="${y}" rx="${rx * .6}" ry="${ry * .5}" fill="${GLAZE[sauce]}"/>` : ''}${toppings(d, x, y - 2 * s, rx * .62, ry * .5, R, big ? 20 : 10)}`;
}

// 献立（料理の配列）を、お盆の上に並べた絵にする
export function dishArt(dishes) {
  const main = dishes.filter(d => d.role === 'main' || d.role === 'one'), side = dishes.filter(d => d.role === 'side'), soup = dishes.filter(d => d.role === 'soup'), rice = dishes.filter(d => d.role === 'rice');
  let g = '';
  // 主菜がないときは、副菜を主菜の場所に置く
  const top = main[0] ? [main[0]] : side.splice(0, 1);
  top.forEach(d => g += vessel(d, 135, 76, d.role === 'one' ? 1.05 : d.role === 'main' ? 1.15 : 1.5));
  side.forEach((d, i) => g += vessel(d, 262, 70 + i * 34, .95));
  rice.forEach(d => g += vessel(d, 112, 142, 1));
  soup.forEach(d => g += vessel(d, 236, 142, 1));
  const grain = [30, 58, 96, 128, 160].map(y => `<path d="M14 ${y}q80 -6 160 0t152 0" stroke="#a87548" stroke-opacity=".35" fill="none"/>`).join('');
  const defs = `<defs><linearGradient id="tr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c99a6b"/><stop offset="1" stop-color="#a9764a"/></linearGradient>
    <radialGradient id="pl" cx=".4" cy=".35" r=".8"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#ddd5c5"/></radialGradient>
    <radialGradient id="bl" cx=".4" cy=".35" r=".8"><stop offset="0" stop-color="#4a7fb0"/><stop offset="1" stop-color="#1f4468"/></radialGradient>
    <radialGradient id="rc" cx=".45" cy=".4" r=".7"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#ebe6dc"/></radialGradient>
    <filter id="sh" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="3" stdDeviation="2.5" flood-color="#3a2410" flood-opacity=".35"/></filter></defs>`;
  const hashi = `<g filter="url(#sh)"><rect x="300" y="40" width="8" height="12" rx="3" fill="#6b4a2e"/><path d="M296 18l6 150M306 18l4 150" stroke="#3a2a1c" stroke-width="3.2" stroke-linecap="round"/></g>`;
  return `<svg viewBox="0 0 340 186" role="img" aria-label="できあがりのイメージ">${defs}<rect width="340" height="186" rx="18" fill="#8a5a34"/><rect x="10" y="10" width="320" height="166" rx="12" fill="url(#tr)"/>${grain}${hashi}${g}</svg>`;
}
