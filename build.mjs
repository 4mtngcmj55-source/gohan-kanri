// 1つのファイルにまとめる（node build.mjs → gohan.html）
// gohan.html はダブルクリックで開けて、ネットにもサーバーにもつながずに動く。
import fs from 'node:fs';
import { createHash } from 'node:crypto';
const read = f => fs.readFileSync(new URL(f, import.meta.url), 'utf8');
const ORDER = ['data.js', 'recipes.js', 'logic.js', 'gemini.js', 'art.js', 'photo.js', 'app.js'];
const name = f => 'M_' + f.replace('.js', '');

function wrap(f) {
  let src = read(f);
  const exp = [];
  src = src.replace(/^export (?:async )?(?:const|function) (\w+)/gm, (m, n) => { exp.push(n); return m.replace('export ', ''); });
  src = src.replace(/^import \* as (\w+) from '\.\/(\w+\.js)';$/gm, (_, n, m) => `const ${n} = ${name(m)};`);
  src = src.replace(/^import \{([^}]+)\} from '\.\/(\w+\.js)';$/gm, (_, n, m) => `const {${n}} = ${name(m)};`);
  if (/^\s*(import|export)\b/m.test(src)) throw new Error(f + ' にまとめられない import/export があります');
  return `const ${name(f)} = (() => {\n${src}\nreturn { ${exp.join(', ')} };\n})();`;
}

const js = `\n{\n${ORDER.map(wrap).join('\n').replace(/<\/script/gi, '<\\/script')}\n}\n`;
// 中に書いたスクリプトだけを動かせるように、その指紋をセキュリティ設定に入れる
const hash = createHash('sha256').update(js).digest('base64');
let html = read('index.html')
  .replace("script-src 'self'", `script-src 'sha256-${hash}'`).replace(/ manifest-src 'self'; worker-src 'self';/, '')
  .replace(/<link rel="manifest"[^>]*>\n?/, '')
  .replace(/<link rel="icon" href="[^"]*">/, () => `<link rel="icon" href="data:image/png;base64,${fs.readFileSync(new URL('icons/icon-192.png', import.meta.url)).toString('base64')}">`)
  .replace(/<link rel="apple-touch-icon"[^>]*>\n?/, '')
  .replace(/<link rel="stylesheet" href="style\.css[^"]*">/, () => `<style>\n${read('style.css')}</style>`)
  .replace(/<script type="module" src="app\.js[^"]*"><\/script>/, () => `<script>${js}</script>`);
if (/src="app\.js|href="style\.css/.test(html)) throw new Error('index.html の形が変わっています');
fs.writeFileSync(new URL('gohan.html', import.meta.url), html);
console.log('gohan.html を作りました（' + Math.round(html.length / 1024) + 'KB）');
