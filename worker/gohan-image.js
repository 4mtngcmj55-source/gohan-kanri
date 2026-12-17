// ごはん管理：料理の写真風の画像を作る中継プログラム（Cloudflare Workers に置く）
// 使い方は README の「写真風の画像（Cloudflare）」を見てください。
// 設定で「Workers AI」をバインド名 AI で追加してから使います。
const ALLOW = ['https://4mtngcmj55-source.github.io', 'null'];   // このアプリ（と手元で開いた gohan.html）からだけ使える

export default {
  async fetch(req, env) {
    const origin = req.headers.get('Origin') || '';
    const ok = ALLOW.includes(origin);
    const cors = { 'Access-Control-Allow-Origin': ok ? origin : ALLOW[0], 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Vary': 'Origin' };
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (req.method === 'GET') return new Response('ok', { headers: cors });
    if (!ok) return new Response('forbidden', { status: 403, headers: cors });
    if (req.method !== 'POST') return new Response('method', { status: 405, headers: cors });
    let prompt;
    try { prompt = (await req.json()).prompt; } catch { /* 下で断る */ }
    if (typeof prompt !== 'string' || !prompt || prompt.length > 1500) return Response.json({ error: 'bad prompt' }, { status: 400, headers: cors });
    if (!env.AI) return Response.json({ error: 'Workers AI のバインド（名前 AI）がありません' }, { status: 500, headers: cors });
    try {
      const r = await env.AI.run('@cf/black-forest-labs/flux-1-schnell', { prompt, steps: 6 });
      return Response.json({ image: r.image }, { headers: cors });
    } catch (e) {
      return Response.json({ error: String(e && e.message || e) }, { status: 502, headers: cors });
    }
  }
};
