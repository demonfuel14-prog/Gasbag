// Run with: node tests/unit.mjs
import assert from 'node:assert/strict';
import * as c from '../js/curve.js';
import worker from '../worker/worker.js';
const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) <= e * Math.max(1, Math.abs(b)), `${a} is not ${b}`);
// matches the on-chain threshold the Meteora SDK computed for the same settings
near(c.RAISE, 83.688228432, 1e-6); near(c.capAt(0), 28); near(c.capAt(c.RAISE), 400);
for (const p of [0, .5, 10, 40, 80]) for (const s of [.01, 1, 3]) { const b = c.buy(p, s, 0), back = c.sell(b.pool, b.coins, 0); near(back.sol, s, 1e-9); near(back.pool, p, 1e-9); }
{ const b = c.buy(80, 50); near(b.pool, c.RAISE); assert.ok(b.used < 50); }
near(c.sell(0, 1e6).sol, 0); near(c.feeAt(0), .2); near(c.feeAt(30), .105); near(c.feeAt(60), .01); near(c.feeAt(1e9), .01);
for (const crew of [false, true]) { const s = c.split(1, crew); near(s.meteora + s.creator + s.gasbag, 1); near(s.creator, crew ? .6 : .4); }
{ const b = c.buy(0, 1); near(c.lastOut(b.coins, 0), .99, 1e-9); assert.ok(c.lastOut(c.buy(40, 1).coins) < .4); }
assert.equal(c.dropIfSold(0, 5), 0); assert.ok(c.dropIfSold(10, 1e8) > 0 && c.dropIfSold(10, 1e8) < 1);
// server
const kv = new Map(), STORE = { put: async (k, v, o) => kv.set(k, { value: v, metadata: o?.metadata }), getWithMetadata: async k => kv.get(k) || { value: null, metadata: null } };
const cache = new Map(); globalThis.caches = { default: { match: async r => cache.get(r.url)?.clone(), put: async (r, v) => cache.set(r.url, v) } };
let calls = 0; globalThis.fetch = async () => { calls++; return new Response(JSON.stringify({ jsonrpc: '2.0', id: 1, result: { ok: 1 } })); };
const env = { STORE, RPC_URL: 'https://rpc.test', SITE: 'https://me.github.io' }, ctx = { waitUntil: p => p }; let n = 0;
const post = (path, body, o = 'https://me.github.io', ip = 'ip' + n++) => worker.fetch(new Request('https://w.test' + path, { method: 'POST', headers: { origin: o, 'cf-connecting-ip': ip }, body: typeof body === 'string' ? body : JSON.stringify(body) }), env, ctx);
const png = 'data:image/png;base64,' + Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]).toString('base64');
const up = await (await post('/upload', { name: 'Big \u202eToast', symbol: 'TOAST', description: 'x', image: png, links: { website: 'javascript:alert(1)', x: 'https://x.com/a' }, gasbag: { pattern: 'stripe', colors: ['tomato', 'ivory', 'plum'] } })).json();
assert.match(up.uri, /^https:\/\/w\.test\/m\/[a-f0-9]{32}\.json$/); assert.ok(up.uri.length <= 200);
const doc = await (await worker.fetch(new Request(up.uri), env, ctx)).json(); assert.equal(doc.links.website, undefined); assert.equal(doc.links.x, 'https://x.com/a'); assert.ok(!/\u202e/.test(doc.name));
const pic = await worker.fetch(new Request(doc.image), env, ctx); assert.equal(pic.headers.get('content-type'), 'image/png'); assert.equal(pic.headers.get('x-content-type-options'), 'nosniff');
assert.equal((await post('/upload', { name: 'a', symbol: 'b', image: 'data:image/svg+xml;base64,AAAA' })).status, 400);
assert.equal((await post('/upload', { name: 'a', symbol: 'b', image: 'data:image/png;base64,AAAA' })).status, 400);
assert.equal((await post('/upload', { name: '', symbol: 'b' })).status, 400); assert.equal((await post('/upload', '{')).status, 400); assert.equal((await post('/upload', 'x'.repeat(700000))).status, 413);
assert.equal((await post('/rpc', { method: 'getBalance', params: [] }, 'https://evil.test')).status, 403); assert.equal((await post('/rpc', { method: 'requestAirdrop' })).status, 403); assert.equal((await post('/rpc', [{ method: 'getBalance' }])).status, 403); assert.equal((await post('/rpc', { method: 'getProgramAccounts', params: ['other'] })).status, 403);
calls = 0; await post('/rpc', { id: 1, method: 'getTransaction', params: ['a'] }); await new Promise(r => setTimeout(r, 10)); const second = await (await post('/rpc', { id: 7, method: 'getTransaction', params: ['a'] })).json(); assert.equal(calls, 1); assert.equal(second.id, 7);
let last; for (let i = 0; i < 8; i++) last = await post('/upload', { name: 'a', symbol: 'b' }, undefined, 'same'); assert.equal(last.status, 429);
assert.equal((await worker.fetch(new Request('https://w.test/m/../../x'), env, ctx)).status, 404); assert.equal((await worker.fetch(new Request('https://w.test/rpc', { method: 'OPTIONS' }), env, ctx)).status, 204);
console.log('All unit checks passed.');
