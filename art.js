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
      out += `<ellipse cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" rx="${w.toFixed(1)}" ry="${h.toFixed(1)}" fill="${c}" stroke="#0000001a" transform="rotate(${rot} ${px.toFixed(1)} ${py.toFixed(1)})"/>`;
    }
  }
  return out;
}
function vessel(d, x, y, s) {
  const R = rnd(d.n), role = d.role;
  if (role === 'rice') return `<g><path d="M${x - 30 * s} ${y}a${30 * s} ${24 * s} 0 0 0 ${60 * s} 0z" fill="#3b4a5a"/><ellipse cx="${x}" cy="${y}" rx="${30 * s}" ry="${8 * s}" fill="#2c3946"/><ellipse cx="${x}" cy="${y - 4 * s}" rx="${27 * s}" ry="${12 * s}" fill="#fff"/><ellipse cx="${x - 6 * s}" cy="${y - 8 * s}" rx="${8 * s}" ry="${3 * s}" fill="#f3f3f3"/></g>`;
  if (role === 'soup') {
    const base = Object.keys(SOUP).find(id => d.ing.some(i => i.id === id)), broth = base ? SOUP[base] : '#efe2c0';
    return `<g><path d="M${x - 34 * s} ${y}a${34 * s} ${28 * s} 0 0 0 ${68 * s} 0z" fill="#7a2e22"/><ellipse cx="${x}" cy="${y}" rx="${34 * s}" ry="${9 * s}" fill="#5e2219"/><ellipse cx="${x}" cy="${y}" rx="${30 * s}" ry="${7 * s}" fill="${broth}"/>${toppings(d, x, y, 24 * s, 5 * s, R, 8)}</g>`;
  }
  if (role === 'one') {
    const noodle = d.ing.find(i => ['udon', 'yakisoba', 'pasta'].includes(i.id)), base = noodle ? color(noodle.id) : '#ffffff';
    return `<g><path d="M${x - 52 * s} ${y}a${52 * s} ${40 * s} 0 0 0 ${104 * s} 0z" fill="#1f2b38"/><ellipse cx="${x}" cy="${y}" rx="${52 * s}" ry="${14 * s}" fill="#141d26"/><ellipse cx="${x}" cy="${y - 2 * s}" rx="${47 * s}" ry="${11 * s}" fill="${base}"/>${toppings(d, x, y - 3 * s, 38 * s, 8 * s, R, 16)}</g>`;
  }
  const big = role === 'main', rx = (big ? 62 : 36) * s, ry = rx * .38;
  return `<g><ellipse cx="${x}" cy="${y + 4 * s}" rx="${rx}" ry="${ry}" fill="#00000022"/><ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${big ? '#f7f4ee' : '#2f5d8a'}"/><ellipse cx="${x}" cy="${y}" rx="${rx * .78}" ry="${ry * .74}" fill="${big ? '#ece6da' : '#3d6f9e'}"/>${toppings(d, x, y - 2 * s, rx * .62, ry * .5, R, big ? 18 : 9)}</g>`;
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
  return `<svg viewBox="0 0 340 186" role="img" aria-label="できあがりのイメージ"><rect width="340" height="186" rx="18" fill="#b8865a"/><rect x="14" y="14" width="312" height="158" rx="12" fill="#c8976a"/>${g}</svg>`;
}
