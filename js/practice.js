// Practice sky: made-up coins and pretend SOL, using the real price maths.
// Everything stays in this browser.
import * as curve from './curve.js';
import { designFor, hash } from './art.js';

const KEY = 'gasbag-practice-1';
const MIN = 60e3, HOUR = 60 * MIN;
const NAMES = [
  ['Gasbag', 'GASBAG', 'The house coin, practice copy.', .62], ['Big Toast', 'TOAST', 'Bread, but more of it.', .81], ['Gerald', 'GERALD', 'He knows what he did.', .47],
  ['Wet Sock', 'SOCK', 'Found one. Looking for the other.', .33], ['Goose Tax', 'GOOSE', 'Pay the goose.', .56], ['Nap Index', 'NAP', 'Goes sideways, like you should.', .22],
  ['Pickle Jar', 'JAR', 'Nobody can open it.', .13], ['Tiny Horse', 'HORSE', 'Regular horse, far away.', .71], ['Mild Salsa', 'MILD', 'For people who said medium was a lot.', .09],
  ['Pigeon Union', 'COO', 'Bread or strike.', 1], ['Gerald', 'GERALD', 'The other Gerald.', .06], ['Lost Umbrella', 'BROLLY', 'Last seen on the 38.', .17],
  ['Office Plant', 'FERN', 'Survives on neglect.', .27], ['Cold Pizza', 'SLICE', 'Breakfast.', .39], ['Bus Stop', 'WAIT', 'Any minute now.', .04],
  ['Slow Snail', 'SNAIL', 'Will get there. Will not say when.', .11], ['Left Shoe', 'SHOE', 'No right shoe planned.', .02], ['Beige', 'BEIGE', 'It is fine.', .19],
  ['Goose Tax 2', 'GOOSE', 'Not the same goose.', .03], ['Frog Court', 'FROG', 'All rise. Ribbit.', .44], ['Crumb', 'CRUMB', 'Under the toaster.', .01], ['Moth Lamp', 'LAMP', 'Lamp.', .30],
];
const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const rng = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const addr = r => Array.from({ length: 44 }, () => B58[Math.floor(r() * 58)]).join('');

function seedCoin([name, ticker, desc, alt], i, now) {
  const r = rng(hash(name + i)), id = addr(r), creator = addr(r);
  const age = i === 10 || i === 18 ? (4 + r() * 20) * MIN : alt >= 1 ? 30 * HOUR : (3 * MIN + Math.pow(r(), 1.6) * 20 * HOUR) * (.3 + alt);
  const c = { id, name, ticker, desc, links: {}, image: null, design: designFor(name + i), createdAt: now - age, creator, raised: 0, graduated: false, holders: {}, trades: [], made: false };
  const target = alt * curve.RAISE, crowd = Array.from({ length: 6 + Math.floor(alt * 40) }, () => addr(r));
  const steps = Math.floor(24 + alt * 90), span = age * .985;
  apply(c, creator, 'buy', .15 + r() * 1.6 * (.3 + alt), c.createdAt, curve.FEE);
  let mood = 0; // slow swings, so the history has runs and dips
  for (let k = 1; k <= steps; k++) {
    mood = mood * .9 + (r() - .5) * .16; const u = k / steps, t = c.createdAt + span * Math.min(1, Math.max(0, u + (r() - .5) / steps * 1.6));
    const want = Math.max(.05, target * (Math.pow(u, .75) + mood * 1.5 * Math.sqrt(u * (1 - u) + .01))), gap = Math.min(want, target * 1.12, curve.RAISE * .985) - c.raised, bit = gap * (.35 + r() * .5);
    if (gap > 0) apply(c, crowd[Math.floor(r() * crowd.length)], 'buy', Math.max(.02, bit / (1 - curve.FEE)), t);
    else { const hs = Object.entries(c.holders).filter(([w]) => w !== creator).sort((x, y) => y[1] - x[1]), h = hs[Math.floor(r() * Math.min(4, hs.length))]; if (h) { const out = -bit, coins = curve.soldAt(c.raised) - curve.soldAt(c.raised - out); apply(c, h[0], 'sell', Math.min(h[1], Math.max(coins, h[1] * .08)), t); } }
  }
  c.trades.sort((x, y) => x.t - y.t);
  if (alt >= 1 && !c.graduated) apply(c, crowd[0], 'buy', curve.RAISE * 2, now - 2 * HOUR);
  return c;
}
function apply(c, who, side, amount, t, fee = curve.FEE) {
  let rec;
  if (side === 'buy') {
    const q = curve.buy(c.raised, amount, fee); if (!(q.coins > 0)) return null;
    c.raised = q.pool; c.holders[who] = (c.holders[who] || 0) + q.coins; rec = { t, side, sol: q.used, coins: q.coins, who, fee: q.fee };
    if (c.raised >= curve.RAISE - 1e-6) { c.graduated = true; c.raised = curve.RAISE; }
  } else {
    const have = c.holders[who] || 0, coins = Math.min(have, amount); if (!(coins > 0)) return null;
    const q = curve.sell(c.raised, coins, fee); c.raised = q.pool; c.holders[who] = have - coins; if (c.holders[who] < 1e-6) delete c.holders[who];
    rec = { t, side, sol: q.sol, coins, who, fee: q.fee };
  }
  rec.cap = curve.capAt(c.raised); c.trades.push(rec); if (c.trades.length > 160) c.trades.splice(1, 1);
  if (c.made) c.owed = (c.owed || 0) + curve.split(rec.fee, c.crew).creator;
  return rec;
}

export class Practice {
  constructor(cfg) {
    this.mode = 'practice'; this.cfg = cfg; this.subs = new Set(); this.r = Math.random; this.running = true;
    this.state = this.load() || this.fresh(); this.wallet = this.state.wallet;
    this.timer = setInterval(() => this.running && !document.hidden && this.tick(), 2600);
  }
  fresh() { const now = Date.now(); return { v: 1, coins: NAMES.map((n, i) => seedCoin(n, i, now)), wallet: null }; }
  load() { try { const s = JSON.parse(localStorage.getItem(KEY)); return s && s.v === 1 && Array.isArray(s.coins) && s.coins.length ? s : null; } catch { return null; } }
  save() { try { this.state.wallet = this.wallet; localStorage.setItem(KEY, JSON.stringify(this.state)); } catch { /* private window: keep going in memory */ } }
  reset() { this.state = this.fresh(); this.wallet = null; this.save(); this.emit({ type: 'all' }); }
  async ready() { return this; }
  on(fn) { this.subs.add(fn); return () => this.subs.delete(fn); }
  emit(e) { this.subs.forEach(f => f(e)); }
  view(c) {
    return { ...c, holders: undefined, trades: undefined, creatorCoins: c.holders[c.creator] || 0, holderCount: Object.keys(c.holders).length, lastTrade: c.trades.length ? c.trades[c.trades.length - 1].t : c.createdAt, official: c === this.state.coins.find(x => x.ticker === 'GASBAG' && !x.made) };
  }
  list() { return this.state.coins.map(c => this.view(c)); }
  raw(id) { return this.state.coins.find(c => c.id === id); }
  coin(id) { const c = this.raw(id); return c ? this.view(c) : null; }
  async trades(id) { return (this.raw(id)?.trades || []).slice().reverse(); }
  async holders(id) { const c = this.raw(id); return Object.entries(c?.holders || {}).map(([who, coins]) => ({ who, coins, creator: who === c.creator, you: who === this.wallet?.address })).sort((a, b) => b.coins - a.coins).filter((x, i) => i < 15 || x.you || x.creator); }
  fee(c) { return curve.feeAt((Date.now() - c.createdAt) / 1000); }
  tick() {
    const open = this.state.coins.filter(c => !c.graduated); if (!open.length) return;
    const c = open[Math.floor(Math.pow(this.r(), 1.4) * open.length)], hs = Object.entries(c.holders).filter(([w]) => w !== this.wallet?.address);
    const sell = this.r() < (c.raised / curve.RAISE > .93 ? .85 : .46) && hs.length > 2; let rec;
    if (sell) { const h = hs[Math.floor(this.r() * hs.length)]; rec = apply(c, h[0], 'sell', h[1] * (this.r() < .4 ? 1 : .5), Date.now()); }
    else rec = apply(c, this.r() < .5 && hs.length ? hs[Math.floor(this.r() * hs.length)][0] : addr(this.r), 'buy', .04 + Math.pow(this.r(), 3) * 2.4, Date.now(), this.fee(c));
    if (!rec) return; this.save(); this.emit({ type: 'trade', id: c.id, trade: rec });
  }
  async connect() { if (!this.wallet) this.wallet = { address: addr(this.r), sol: 10 }; this.save(); this.emit({ type: 'wallet' }); return this.wallet; }
  async disconnect() { this.wallet = null; this.save(); this.emit({ type: 'wallet' }); }
  held(id) { return this.wallet && this.raw(id)?.holders[this.wallet.address] || 0; }
  holdings() { return this.wallet ? this.state.coins.filter(c => c.holders[this.wallet.address] > 0).map(c => ({ coin: this.view(c), coins: c.holders[this.wallet.address] })) : []; }
  crew() { const g = this.state.coins.find(c => c.ticker === 'GASBAG' && !c.made); return !!g && this.held(g.id) >= this.cfg.crewMinimum; }
  async quote(id, side, amount) { const c = this.raw(id); return side === 'buy' ? curve.buy(c.raised, amount, this.fee(c)) : curve.sell(c.raised, amount, curve.FEE); }
  async trade(id, side, amount) {
    const c = this.raw(id); if (!this.wallet) throw new Error('Connect a wallet first.');
    if (side === 'buy') { if (c.graduated) throw new Error('This coin has reached the top. In practice mode there is no open market to buy it on.'); if (amount > this.wallet.sol + 1e-9) throw new Error('That is more SOL than you have.'); }
    const rec = apply(c, this.wallet.address, side, amount, Date.now(), side === 'buy' ? this.fee(c) : curve.FEE); if (!rec) throw new Error('Nothing to trade.');
    this.wallet.sol += side === 'buy' ? -rec.sol : rec.sol; this.save(); this.emit({ type: 'trade', id, trade: rec, mine: true }); this.emit({ type: 'wallet' }); return rec;
  }
  async launch(f) {
    if (!this.wallet) throw new Error('Connect a wallet first.'); const first = f.firstBuy || 0; if (first > this.wallet.sol) throw new Error('Your first buy is more SOL than you have.');
    const c = { id: addr(this.r), name: f.name, ticker: f.ticker, desc: f.desc, links: f.links, image: f.image || null, design: f.design, createdAt: Date.now(), creator: this.wallet.address, raised: 0, graduated: false, holders: {}, trades: [], made: true, owed: 0, crew: this.crew() };
    this.state.coins.unshift(c);
    if (first) { const rec = apply(c, this.wallet.address, 'buy', first, Date.now()); this.wallet.sol -= rec.sol; c.owed = 0; }
    this.save(); this.emit({ type: 'all' }); this.emit({ type: 'wallet' }); return c.id;
  }
  async earnings() { return this.state.coins.filter(c => c.made && this.wallet && c.creator === this.wallet.address).map(c => ({ coin: this.view(c), owed: c.owed || 0 })); }
  async claim(id) { const c = this.raw(id), n = c.owed || 0; this.wallet.sol += n; c.owed = 0; this.save(); this.emit({ type: 'wallet' }); return n; }
}
