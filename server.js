// このパソコンの中だけでアプリを開くための小さなサーバー（外からは見えません）
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { exec } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const DIR = path.dirname(fileURLToPath(import.meta.url)), PORT = 8793, HOME = `http://localhost:${PORT}/`;
const OK = new Set(['index.html', 'style.css', 'app.js', 'ai.js', 'logic.js', 'recipes.js', 'data.js', 'sw.js', 'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png']);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const open = () => { if (!process.argv.includes('--no-open')) exec(`start "" "${HOME}"`); };
http.createServer((req, res) => {
  const f = req.url.split('?')[0].slice(1) || 'index.html';
  if (!OK.has(f)) { res.writeHead(404); return res.end(); }
  fs.readFile(path.join(DIR, f), (e, data) => { if (e) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)], 'Cache-Control': 'no-cache' }); res.end(data); });
}).on('error', e => { if (e.code === 'EADDRINUSE') open(); else throw e; })
  .listen(PORT, '127.0.0.1', () => { console.log('ごはん管理: ' + HOME + '  （この窓を閉じると終わります）'); open(); });
