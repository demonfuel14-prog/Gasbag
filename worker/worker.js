// Gasbag server. Runs on Cloudflare's free plan. It does two jobs:
//   1. keeps coin pictures and details (needs a KV binding called STORE)
//   2. passes chain requests to your private Solana address (secret RPC_URL)
// Optional variable SITE: your site's address, for example
// https://yourname.github.io  (then no other website can use this server).
const METHODS = new Set(['getLatestBlockhash', 'getProgramAccounts', 'getMultipleAccounts', 'getAccountInfo', 'getBalance', 'getTokenAccountsByOwner', 'getTokenLargestAccounts', 'getSignaturesForAddress', 'getTransaction', 'getSignatureStatuses', 'simulateTransaction', 'sendTransaction', 'getSlot', 'getBlockTime', 'getEpochInfo', 'getMinimumBalanceForRentExemption']);
const PROGRAM = 'dbcij3LWUppWqq96dh6gJWwBifmcGfLSB5D4DuSMaqN';
const KEEP = { getProgramAccounts: 10, getTransaction: 86400, getMultipleAccounts: 5, getSignaturesForAddress: 5, getTokenLargestAccounts: 15 };
const MAX_IMAGE = 400 * 1024;
const hits = new Map();

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url), origin = req.headers.get('origin') || '';
    const site = (env.SITE || '').replace(/\/+$/, '');
    const cors = { 'access-control-allow-origin': site || '*', 'access-control-allow-methods': 'GET,POST,OPTIONS', 'access-control-allow-headers': 'content-type,solana-client', 'access-control-max-age': '86400', vary: 'origin' };
    const say = (o, status = 200, more = {}) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', ...cors, ...more } });
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    try {
      if (req.method === 'GET') {
        const m = url.pathname.match(/^\/(m|i)\/([a-f0-9]{32})(?:\.json|\.(?:png|jpg|webp))?$/);
        if (m) {
          const open = { 'access-control-allow-origin': '*', 'cache-control': 'public, max-age=31536000, immutable', 'x-content-type-options': 'nosniff' };
          const { value, metadata } = await env.STORE.getWithMetadata(m[1] + ':' + m[2], m[1] === 'i' ? 'arrayBuffer' : 'text');
          if (value === null) return say({ error: 'Not found' }, 404);
          return new Response(value, { headers: { 'content-type': m[1] === 'i' ? metadata.type : 'application/json', ...open } });
        }
        if (url.pathname === '/health') return say({ ok: true, pictures: !!env.STORE, chain: !!env.RPC_URL });
        return say({ error: 'Not found' }, 404);
      }
      if (req.method !== 'POST') return say({ error: 'Not allowed' }, 405);
      if (site && origin !== site) return say({ error: 'This server only answers its own site.' }, 403);
      const ip = req.headers.get('cf-connecting-ip') || 'x';
      if (url.pathname === '/rpc') return await rpc(req, env, ctx, say, cors, ip);
      if (url.pathname === '/upload') return await upload(req, env, url, say, ip);
      return say({ error: 'Not found' }, 404);
    } catch (e) { return say({ error: 'Server error. Try again.' }, 500); }
  },
};

function tooMany(key, limit) {
  const now = Date.now(); if (hits.size > 5000) hits.clear();
  const h = hits.get(key); if (!h || now - h.t > 60000) { hits.set(key, { t: now, n: 1 }); return false; }
  return ++h.n > limit;
}

async function rpc(req, env, ctx, say, cors, ip) {
  if (!env.RPC_URL) return say({ error: { message: 'RPC_URL is not set on the server.' } }, 503);
  if (tooMany('r' + ip, 240)) return say({ jsonrpc: '2.0', id: 1, error: { code: 429, message: 'Too many requests' } }, 429);
  const text = await req.text(); if (text.length > 20000) return say({ error: { message: 'Request too large' } }, 413);
  let b; try { b = JSON.parse(text); } catch { return say({ error: { message: 'Bad request' } }, 400); }
  if (!b || Array.isArray(b) || !METHODS.has(b.method)) return say({ jsonrpc: '2.0', id: b?.id ?? null, error: { code: -32601, message: 'Method not allowed' } }, 403);
  if (b.method === 'getProgramAccounts' && b.params?.[0] !== PROGRAM) return say({ error: { message: 'Not allowed' } }, 403);
  const keep = KEEP[b.method]; let key;
  if (keep) {
    key = new Request('https://cache.gasbag/' + await digest(JSON.stringify([b.method, b.params])));
    const hit = await caches.default.match(key); if (hit) return say({ jsonrpc: '2.0', id: b.id, result: await hit.json() });
  }
  const r = await fetch(env.RPC_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: b.id ?? 1, method: b.method, params: b.params }) });
  const out = await r.text();
  if (keep && r.ok) { const j = JSON.parse(out); if (j.result) ctx.waitUntil(caches.default.put(key, new Response(JSON.stringify(j.result), { headers: { 'cache-control': 'max-age=' + keep } }))); }
  return new Response(out, { status: r.status, headers: { 'content-type': 'application/json', ...cors } });
}

async function upload(req, env, url, say, ip) {
  if (!env.STORE) return say({ error: 'The picture store is not connected yet.' }, 503);
  if (tooMany('u' + ip, 6)) return say({ error: 'Too many launches from here. Wait a minute.' }, 429);
  const text = await req.text(); if (text.length > MAX_IMAGE * 1.4 + 6000) return say({ error: 'That picture is too large.' }, 413);
  let b; try { b = JSON.parse(text); } catch { return say({ error: 'Bad request' }, 400); }
  const clean = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').trim().slice(0, n);
  const name = clean(b.name, 32), symbol = clean(b.symbol, 10); if (!name || !symbol) return say({ error: 'A name and a ticker are needed.' }, 400);
  const links = {}; for (const k of ['website', 'x', 'telegram']) { const v = clean(b.links?.[k], 200); if (v) { try { const u = new URL(v); if (u.protocol === 'https:') links[k] = u.href; } catch { /* dropped */ } } }
  let image;
  if (b.image) {
    const m = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(b.image); if (!m) return say({ error: 'Pictures must be PNG, JPEG or WebP.' }, 400);
    const bytes = Uint8Array.from(atob(m[2]), c => c.charCodeAt(0)); if (bytes.length > MAX_IMAGE) return say({ error: 'That picture is too large.' }, 413);
    const ok = m[1] === 'png' ? bytes[0] === 0x89 && bytes[1] === 0x50 : m[1] === 'jpeg' ? bytes[0] === 0xff && bytes[1] === 0xd8 : bytes[0] === 0x52 && bytes[8] === 0x57; if (!ok) return say({ error: 'That file is not a real picture.' }, 400);
    const id = await digest(bytes); await env.STORE.put('i:' + id, bytes, { metadata: { type: 'image/' + m[1] } }); image = `${url.origin}/i/${id}.${m[1] === 'jpeg' ? 'jpg' : m[1]}`;
  }
  const g = b.gasbag || {}; const design = { pattern: clean(g.pattern, 12), colors: (Array.isArray(g.colors) ? g.colors : []).slice(0, 3).map(c => clean(c, 12)) };
  const doc = JSON.stringify({ name, symbol, description: clean(b.description, 280), image, external_url: links.website, links, gasbag: design });
  const id = await digest(doc); await env.STORE.put('m:' + id, doc); return say({ uri: `${url.origin}/m/${id}.json` });
}
async function digest(v) { const h = await crypto.subtle.digest('SHA-256', typeof v === 'string' ? new TextEncoder().encode(v) : v); return [...new Uint8Array(h)].slice(0, 16).map(x => x.toString(16).padStart(2, '0')).join(''); }
