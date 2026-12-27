// Live sky: real launches and trades on Solana through Meteora's Dynamic
// Bonding Curve program. Gasbag never holds keys or money; every transaction
// is signed in the visitor's own wallet.
import * as curve from './curve.js';
import { designFor, PATTERNS, CLOTH } from './art.js';
import { wallets } from './wallet.js';

const SDK = 'https://esm.sh/@meteora-ag/dynamic-bonding-curve-sdk@3.0.1?bundle';
const KIT = 'https://esm.sh/@solana/kit@8.6.0?bundle';
export const SOL = 'So11111111111111111111111111111111111111112';
const TOKEN = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', ATA = 'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL', META = 'metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s';
const LAM = 1e9, UNIT = 1e6;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const to64 = u => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); };
const lam = n => BigInt(Math.floor(n * LAM)), units = n => BigInt(Math.floor(n * UNIT));

export class Live {
  constructor(cfg) { this.mode = 'live'; this.cfg = cfg; this.subs = new Set(); this.coins = new Map(); this.wallet = null; this.metaCache = new Map(); this.txCache = new Map(); this.running = true; this.owned = new Map(); }
  get rpcUrl() { return this.cfg.network === 'devnet' ? 'https://api.devnet.solana.com' : this.cfg.workerUrl ? this.cfg.workerUrl.replace(/\/+$/, '') + '/rpc' : ''; } // the public test network blocks servers, so browsers ask it directly
  on(fn) { this.subs.add(fn); return () => this.subs.delete(fn); }
  emit(e) { this.subs.forEach(f => f(e)); }
  async load() {
    if (this.client) return; if (!this.rpcUrl) throw new Error('The server address is missing from config.js.');
    this.loading ||= Promise.all([import(SDK), import(KIT)]); let M, K;
    try { [M, K] = await this.loading; } catch { this.loading = null; throw new Error('Could not load the Solana library. Check your connection and reload.'); }
    this.M = M; this.K = K; this.rpc = K.createSolanaRpc(this.rpcUrl); this.client = new M.DynamicBondingCurveClient(this.rpc);
  }
  async call(method, params) {
    for (let i = 0; ; i++) {
      const r = await fetch(this.rpcUrl, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) });
      if (r.status === 429 && i < 4) { await sleep(500 * 2 ** i); continue; }
      const j = await r.json().catch(() => ({})); if (j.error?.code === 429 && i < 4) { await sleep(500 * 2 ** i); continue; }
      if (j.error || !r.ok) throw new Error(j.error?.message || 'The Solana connection returned an error.'); return j.result;
    }
  }
  configs() { return [this.cfg.launchConfig, this.cfg.crewConfig].filter(Boolean); }
  async ready() { await this.load(); await this.refresh(); this.timer = setInterval(() => this.running && !document.hidden && this.refresh().catch(() => {}), 15000); return this; }
  async refresh() {
    if (this.busy) return this.busy;
    this.busy = (async () => {
      const lists = await Promise.all(this.configs().map(async c => (await this.client.state.getPoolsByConfig(c)).map(p => [c, p])));
      const pools = lists.flat(), fresh = []; const moved = [];
      for (const [config, { publicKey, account }] of pools) {
        const s = account.poolState, old = this.coins.get(s.baseMint), raised = Number(s.quoteReserve) / LAM;
        const c = old || { id: s.baseMint, pool: publicKey, name: '…', ticker: '…', desc: '', links: {}, image: null, design: designFor(s.baseMint), creator: s.creator, creatorCoins: 0, createdAt: Number(s.activationPoint) * 1000 };
        if (old && Math.abs(old.raised - raised) > 1e-9) moved.push([c.id, raised - old.raised]);
        const graduated = s.isMigrated === 1 || raised >= curve.RAISE * .9999; 
        Object.assign(c, { raised: graduated ? curve.RAISE : raised, graduated, crew: config === this.cfg.crewConfig, owed: Number(s.creatorQuoteFee) / LAM, official: c.id === this.cfg.officialMint });
        if (!old) { this.coins.set(c.id, c); fresh.push(c); }
      }
      await this.names(fresh); await this.creatorBalances([...this.coins.values()]).catch(() => {});
      if (fresh.length) this.emit({ type: 'all' });
      moved.forEach(([id, d]) => this.emit({ type: 'trade', id, trade: { side: d > 0 ? 'buy' : 'sell', sol: Math.abs(d) } }));
    })().finally(() => { this.busy = null; });
    return this.busy;
  }
  async pda(program, seeds) { const [a] = await this.K.getProgramDerivedAddress({ programAddress: program, seeds }); return a; }
  enc(a) { return this.K.getAddressEncoder().encode(a); }
  ata(owner, mint) { return this.pda(ATA, [this.enc(owner), this.enc(TOKEN), this.enc(mint)]); }
  async many(keys) { const out = []; for (let i = 0; i < keys.length; i += 100) out.push(...(await this.call('getMultipleAccounts', [keys.slice(i, i + 100), { encoding: 'base64' }])).value); return out; }
  async names(list) {
    if (!list.length) return; const keys = await Promise.all(list.map(c => this.pda(META, [new TextEncoder().encode('metadata'), this.enc(META), this.enc(c.id)])));
    const accs = await this.many(keys);
    await Promise.all(list.map(async (c, i) => {
      if (!accs[i]) return; const m = readMetadata(b64(accs[i].data[0])); c.name = m.name || '(no name)'; c.ticker = m.symbol || '?';
      const base = (this.cfg.workerUrl || '').replace(/\/+$/, ''); if (!base || !m.uri.startsWith(base + '/m/')) return; // only show pictures from our own server
      try {
        const j = await (await fetch(m.uri)).json(); c.desc = String(j.description || '').slice(0, 280); if (typeof j.image === 'string' && j.image.startsWith(base + '/i/')) c.image = j.image;
        const g = j.gasbag || {}; if (PATTERNS.includes(g.pattern) && Array.isArray(g.colors) && g.colors.length === 3 && g.colors.every(k => k in CLOTH)) c.design = { pattern: g.pattern, colors: g.colors };
        for (const k of ['website', 'x', 'telegram']) if (/^https:\/\//.test(j.links?.[k] || '')) c.links[k] = j.links[k];
      } catch { /* picture server unreachable: the coin still shows with its on-chain name */ }
    }));
  }
  async creatorBalances(list) { const keys = await Promise.all(list.map(c => c.creatorAta || this.ata(c.creator, c.id).then(a => c.creatorAta = a))); const accs = await this.many(keys); list.forEach((c, i) => { c.creatorCoins = accs[i] ? amountOf(b64(accs[i].data[0])) : 0; }); }
  list() { return [...this.coins.values()].map(c => ({ ...c })); }
  coin(id) { const c = this.coins.get(id); return c ? { ...c } : null; }
  async trades(id) {
    const c = this.coins.get(id); const sigs = await this.call('getSignaturesForAddress', [c.pool, { limit: 40 }]); const out = []; const queue = sigs.filter(s => !s.err);
    const work = async () => { for (let s; (s = queue.shift());) { const t = await this.readTrade(c, s).catch(() => null); if (t) out.push(t); } };
    await Promise.all([work(), work(), work()]); return out.sort((a, b) => b.t - a.t);
  }
  async readTrade(c, s) {
    if (this.txCache.has(s.signature)) return this.txCache.get(s.signature);
    const t = await this.call('getTransaction', [s.signature, { encoding: 'jsonParsed', maxSupportedTransactionVersion: 0, commitment: 'confirmed' }]); if (!t) return null;
    const auth = await this.M.deriveDbcPoolAuthority(); const authority = Array.isArray(auth) ? auth[0] : auth;
    const diff = mint => { const f = l => l.filter(b => b.mint === mint && b.owner === authority).reduce((n, b) => n + Number(b.uiTokenAmount.amount), 0); return f(t.meta.postTokenBalances || []) - f(t.meta.preTokenBalances || []); };
    const sol = diff(SOL) / LAM, coins = diff(c.id) / UNIT; let rec = null;
    if (sol > 0 && coins !== 0 || sol < 0 && coins > 0) { const after = (t.meta.postTokenBalances || []).find(b => b.mint === c.id && b.owner === authority); const left = after ? Number(after.uiTokenAmount.amount) / UNIT : 0; const pool = curve.lastOut(curve.SUPPLY - left, 0); rec = { t: (t.blockTime || s.blockTime) * 1000, side: sol > 0 ? 'buy' : 'sell', sol: Math.abs(sol), coins: Math.abs(sol > 0 && coins > 0 ? curve.SUPPLY - left : coins), who: t.transaction.message.accountKeys[0].pubkey, cap: curve.capAt(pool), sig: s.signature }; }
    this.txCache.set(s.signature, rec); return rec;
  }
  async holders(id) {
    const c = this.coins.get(id), r = await this.call('getTokenLargestAccounts', [id]); const accs = await this.many(r.value.map(v => v.address)); const auth = await this.M.deriveDbcPoolAuthority(); const authority = Array.isArray(auth) ? auth[0] : auth;
    return r.value.map((v, i) => ({ who: accs[i] ? this.K.getAddressDecoder().decode(b64(accs[i].data[0]).subarray(32, 64)) : v.address, coins: Number(v.amount) / UNIT })).filter(h => h.who !== authority && h.coins > 0).map(h => ({ ...h, creator: h.who === c.creator, you: h.who === this.wallet?.address }));
  }
  /* ---------- wallet ---------- */
  options() { return wallets().map(w => ({ name: w.name, icon: w.icon })); }
  async connect(name) {
    const w = wallets().find(x => x.name === name); if (!w) throw new Error('No Solana wallet found in this browser.');
    const { accounts } = await w.features['standard:connect'].connect(); if (!accounts?.length) throw new Error('The wallet did not share an account.');
    this.w = w; this.account = accounts[0]; this.wallet = { address: accounts[0].address, sol: 0 };
    w.features['standard:events']?.on('change', e => { if (e.accounts && this.w === w) { if (!e.accounts.length) this.disconnect(); else { this.account = e.accounts[0]; this.wallet = { address: e.accounts[0].address, sol: 0 }; this.balances().then(() => this.emit({ type: 'wallet' })); } } });
    await this.balances(); this.emit({ type: 'wallet' }); return this.wallet;
  }
  async disconnect() { const w = this.w; this.w = null; this.wallet = null; this.owned.clear(); this.emit({ type: 'wallet' }); try { await w?.features['standard:disconnect']?.disconnect(); } catch { /* already gone */ } }
  async balances() {
    if (!this.wallet) return; const a = this.wallet.address;
    const [sol, tok] = await Promise.all([this.call('getBalance', [a]), this.call('getTokenAccountsByOwner', [a, { programId: TOKEN }, { encoding: 'jsonParsed' }])]);
    this.wallet.sol = sol.value / LAM; this.owned = new Map(tok.value.map(t => t.account.data.parsed.info).map(i => [i.mint, Number(i.tokenAmount.amount) / 10 ** i.tokenAmount.decimals]));
  }
  held(id) { return this.owned.get(id) || 0; }
  holdings() { return [...this.owned].filter(([m, n]) => n > 0 && this.coins.has(m)).map(([m, coins]) => ({ coin: this.coin(m), coins })); }
  crew() { return !!(this.cfg.crewConfig && this.cfg.officialMint && this.held(this.cfg.officialMint) >= this.cfg.crewMinimum); }
  signer() { if (!this.wallet) throw new Error('Connect a wallet first.'); return this.K.createNoopSigner(this.wallet.address); }
  // Build, dry-run, sign in the wallet, send, wait.
  async send(instructions, extra = []) {
    const K = this.K, me = this.signer(); const cu = (tag, n, bytes) => { const d = new Uint8Array(1 + bytes); d[0] = tag; new DataView(d.buffer)[bytes === 4 ? 'setUint32' : 'setBigUint64'](1, bytes === 4 ? n : BigInt(n), true); return { programAddress: 'ComputeBudget111111111111111111111111111111', accounts: [], data: d }; };
    const { value: life } = await this.rpc.getLatestBlockhash().send();
    const msg = K.pipe(K.createTransactionMessage({ version: 0 }), m => K.setTransactionMessageFeePayerSigner(me, m), m => K.setTransactionMessageLifetimeUsingBlockhash(life, m), m => K.appendTransactionMessageInstructions([cu(2, 400000, 4), cu(3, 200000, 8), ...instructions], m));
    const tx = K.compileTransaction(msg); const wire = K.getBase64EncodedWireTransaction(tx);
    const dry = await this.call('simulateTransaction', [wire, { encoding: 'base64', sigVerify: false, replaceRecentBlockhash: true }]);
    if (dry.value.err) throw new Error(explain(dry.value));
    let signed; try { [{ signedTransaction: signed }] = await this.w.features['solana:signTransaction'].signTransaction({ account: this.account, transaction: b64(wire), chain: 'solana:' + this.cfg.network }); } catch (e) { throw new Error(/reject|declin|cancel|denied/i.test(e?.message || '') ? 'You cancelled it in your wallet. Nothing was sent.' : 'The wallet could not sign: ' + (e?.message || 'unknown reason')); }
    let bytes = signed; if (extra.length) { const t = await K.partiallySignTransaction(extra.map(s => s.keyPair), K.getTransactionDecoder().decode(signed)); bytes = new Uint8Array(K.getTransactionEncoder().encode(t)); }
    const sig = await this.call('sendTransaction', [to64(bytes), { encoding: 'base64', maxRetries: 5 }]);
    for (let i = 0; i < 45; i++) {
      await sleep(1500); const s = (await this.call('getSignatureStatuses', [[sig]]).catch(() => null))?.value?.[0];
      if (s?.err) throw new Error('Solana rejected the transaction. Only the network fee was spent.'); if (s && s.confirmationStatus !== 'processed') { await sleep(600); await Promise.all([this.balances(), this.refresh()]).catch(() => {}); this.emit({ type: 'wallet' }); return sig; }
    }
    const e = new Error('Sent, but not confirmed yet. Check it on Solscan before trying again.'); e.sig = sig; throw e;
  }
  async poolState(id) { const c = this.coins.get(id); const [virtualPool, config] = await Promise.all([this.client.state.getPool(c.pool), this.cfgState?.[c.crew] || this.client.state.getPoolConfig(c.crew ? this.cfg.crewConfig : this.cfg.launchConfig)]); (this.cfgState ||= {})[c.crew] = config; return { c, virtualPool, config }; }
  async rawQuote(id, side, amount, slippageBps = 0) {
    const { c, virtualPool, config } = await this.poolState(id), M = this.M; const currentPoint = await M.getCurrentPoint(this.rpc, config.activationType);
    const amountIn = side === 'buy' ? lam(amount) : units(amount); return { c, amountIn, q: this.client.pool.swapQuote2({ virtualPool, config, swapBaseForQuote: side === 'sell', amountIn, slippageBps, currentPoint, swapMode: M.SwapMode.PartialFill }) };
  }
  async quote(id, side, amount) { const { q } = await this.rawQuote(id, side, amount); const out = Number(q.outputAmount), fee = Number(q.tradingFee + q.protocolFee + q.referralFee) / LAM; return side === 'buy' ? { coins: out / UNIT, used: Number(q.includedFeeInputAmount) / LAM, fee, pool: this.coins.get(id).raised + Number(q.excludedFeeInputAmount) / LAM } : { sol: out / LAM, fee, pool: Math.max(0, this.coins.get(id).raised - (out / LAM + fee)) }; }
  async trade(id, side, amount, slippageBps = 100) {
    const { c, amountIn, q } = await this.rawQuote(id, side, amount, slippageBps);
    const { instructions } = await this.client.pool.swap2({ owner: this.signer(), pool: c.pool, swapBaseForQuote: side === 'sell', referralTokenAccount: null, swapMode: this.M.SwapMode.PartialFill, amountIn, minimumAmountOut: q.minimumAmountOut });
    const sig = await this.send(instructions); return { sig, side, sol: side === 'buy' ? amount : Number(q.outputAmount) / LAM, coins: side === 'buy' ? Number(q.outputAmount) / UNIT : amount };
  }
  async launch(f) {
    if (!this.cfg.workerUrl) throw new Error('The picture server is not set up yet, so launches are off.');
    const me = this.signer(); const r = await fetch(this.cfg.workerUrl.replace(/\/+$/, '') + '/upload', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: f.name, symbol: f.ticker, description: f.desc, links: f.links, image: f.image, gasbag: f.design }) });
    const up = await r.json().catch(() => ({})); if (!r.ok || !up.uri) throw new Error(up.error || 'The picture server did not answer. Nothing was launched.');
    const mint = await this.K.generateKeyPairSigner(), buyAmount = lam(f.firstBuy || 0); const est = curve.buy(0, f.firstBuy || 0).coins;
    const p = { createPoolParam: { baseMint: mint, config: this.crew() ? this.cfg.crewConfig : this.cfg.launchConfig, name: f.name, symbol: f.ticker, uri: up.uri, payer: me, poolCreator: me } };
    if (buyAmount > 0n) p.firstBuyParam = { buyer: me, buyAmount, minimumAmountOut: units(est * .98), referralTokenAccount: null };
    const { instructions } = await this.client.creator.createPoolWithFirstBuy(p); await this.send(instructions, [mint]); await this.refresh(); return mint.address;
  }
  async earnings() { return this.list().filter(c => this.wallet && c.creator === this.wallet.address).map(c => ({ coin: c, owed: c.owed || 0 })); }
  async claim(id) { const c = this.coins.get(id), me = this.signer(), n = c.owed; const { instructions } = await this.client.creator.claimCreatorTradingFee({ creator: me, payer: me, pool: c.pool, maxBaseAmount: 0n, maxQuoteAmount: 18446744073709551615n }); await this.send(instructions); return n; }
  /* ---------- owner ---------- */
  configParams(creatorPercent) {
    const M = this.M; return M.buildCurveWithMarketCap({
      token: { tokenType: M.TokenType.SPLToken, tokenBaseDecimal: 6, tokenQuoteDecimal: 9, tokenAuthorityOption: M.TokenAuthorityOption.Immutable, totalTokenSupply: curve.SUPPLY, leftover: 0 },
      fee: { baseFeeParams: { baseFeeMode: M.BaseFeeMode.FeeSchedulerLinear, feeSchedulerParam: { startingFeeBps: curve.OPEN_FEE * 1e4, endingFeeBps: curve.FEE * 1e4, numberOfPeriod: curve.OPEN_SECONDS, totalDuration: curve.OPEN_SECONDS } }, dynamicFeeEnabled: false, collectFeeMode: M.CollectFeeMode.QuoteToken, creatorTradingFeePercentage: creatorPercent, poolCreationFee: 0, enableFirstSwapWithMinFee: true },
      migration: { migrationOption: M.MigrationOption.MET_DAMM_V2, migrationFeeOption: M.MigrationFeeOption.FixedBps100, migrationFee: { feePercentage: 0, creatorFeePercentage: 0 } },
      liquidityDistribution: { partnerLiquidityPercentage: 0, partnerPermanentLockedLiquidityPercentage: 100 - creatorPercent, creatorLiquidityPercentage: 0, creatorPermanentLockedLiquidityPercentage: creatorPercent },
      lockedVesting: { totalLockedVestingAmount: 0, numberOfVestingPeriod: 0, cliffUnlockAmount: 0, totalVestingDuration: 0, cliffDurationFromMigrationTime: 0 },
      activationType: M.ActivationType.Timestamp, initialMarketCap: curve.START_CAP, migrationMarketCap: curve.TOP_CAP,
    });
  }
  async makeConfig(crew) { await this.load(); const me = this.signer(), config = await this.K.generateKeyPairSigner(); const { instructions } = await this.client.partner.createConfig2({ payer: me, config, feeClaimer: me.address, leftoverReceiver: me.address, quoteMint: SOL, ...this.configParams((crew ? curve.CREW_CUT : curve.CREATOR_CUT) * 100) }); await this.send(instructions, [config]); return config.address; }
  async ownerFees() { const out = []; for (const c of this.configs()) for (const p of await this.client.state.getPoolsByConfig(c)) { const s = p.account.poolState, n = Number(s.partnerQuoteFee) / LAM; if (n > 0) out.push({ pool: p.publicKey, id: s.baseMint, owed: n }); } return out.sort((a, b) => b.owed - a.owed); }
  async claimOwner(pool) { const me = this.signer(); const { instructions } = await this.client.partner.claimPartnerTradingFee({ pool, feeClaimer: me, payer: me, maxBaseAmount: 0n, maxQuoteAmount: 18446744073709551615n }); return this.send(instructions); }
}

export function readMetadata(d) { let o = 65; const v = new DataView(d.buffer, d.byteOffset); const s = () => { const n = v.getUint32(o, true); o += 4; const t = new TextDecoder().decode(d.subarray(o, o + n)).replace(/\0+/g, '').trim(); o += n; return t; }; return { name: s(), symbol: s(), uri: s() }; }
export const amountOf = d => Number(new DataView(d.buffer, d.byteOffset).getBigUint64(64, true)) / UNIT;
export function explain(v) {
  const log = (v.logs || []).join('\n') + JSON.stringify(v.err);
  if (/insufficient lamports|InsufficientFunds|"Custom":1[}\]]|AccountNotFound/i.test(log)) return 'Not enough SOL in this wallet to cover the trade and network costs. Nothing was sent.';
  if (/slippage|ExceededSlippage/i.test(log)) return 'The price moved past your limit. Nothing was sent. Try again.';
  if (/PoolIsCompleted/i.test(log)) return 'This coin has just reached the top and is moving to the open market.';
  return 'Solana would reject this, so it was not sent. Try again in a moment.';
}
