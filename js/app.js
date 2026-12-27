import * as curve from './curve.js';
import { Html, h, $, $$, icon, logo, num, sol, money, pct, ago, short, toast, copy, dialog, store as local } from './ui.js';
import { thumb, designFor, PATTERNS, CLOTH } from './art.js';
import { Sky } from './sky.js';
import { Practice } from './practice.js';
import { Live } from './live.js';
import { rules } from './rules.js';

const cfg = Object.assign({ network: 'mainnet', workerUrl: '', launchConfig: '', crewConfig: '', officialMint: '', officialName: 'Gasbag', officialTicker: 'GASBAG', crewMinimum: 1e6, hidden: [], reportUrl: '', xUrl: '' }, window.GASBAG);
const isLive = !!cfg.launchConfig;
const store = isLive ? new Live(cfg) : new Practice(cfg);
const calm = matchMedia('(prefers-reduced-motion: reduce)');
let paused = local.get('paused', calm.matches), usd = 0, leave = [], view = '', booted = !isLive, bootError = '';
let stars = new Set(local.get('stars', []));
const hidden = new Set(cfg.hidden);
const reportLink = id => /^https:\/\//.test(cfg.reportUrl) ? cfg.reportUrl : /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cfg.reportUrl) ? `mailto:${cfg.reportUrl}?subject=${encodeURIComponent('Report a Gasbag coin' + (id ? ': ' + id : ''))}` : '';
const images = new Map();
const scenes = new Set();
const $main = $('#main');

const usdOf = n => usd ? money(n * usd) : sol(n) + ' SOL';
const both = n => usd ? h`${sol(n)} SOL <small>${money(n * usd)}</small>` : h`${sol(n)} SOL`;
const scan = (kind, id) => `https://solscan.io/${kind}/${id}${cfg.network === 'devnet' ? '?cluster=devnet' : ''}`;

/* ---------- coins ---------- */
const squash = s => s.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]/gu, '').replace(/0/g, 'o').replace(/[1l]/g, 'i').replace(/\d+$/, '');
function withCopies(list) {
  const seen = new Map(), byAge = list.slice().sort((a, b) => a.createdAt - b.createdAt);
  for (const c of byAge) { if (c.hidden) continue; const k = squash(c.ticker) || c.ticker, k2 = squash(c.name) || c.name; const hit = seen.get('t' + k) || seen.get('n' + k2); if (hit) { hit.n++; c.copy = hit.n; c.first = hit.id; seen.set('t' + k, hit); seen.set('n' + k2, hit); } else { const s = { id: c.id, n: 1 }; seen.set('t' + k, s); seen.set('n' + k2, s); } }
  return list;
}
const market = new Map(); // market caps of coins that already trade on the open market
let cached = null; const coins = () => cached ||= withCopies(store.list().map(c => ({ ...c, hidden: hidden.has(c.id), alt: c.graduated ? 1 : curve.altitude(c.raised), cap: c.graduated && isLive ? market.get(c.id) || 0 : curve.capAt(c.raised), drop: curve.dropIfSold(c.raised, c.creatorCoins) })));
store.on(() => { cached = null; });
const nth = n => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
function picture(c) {
  if (!c.image || c.hidden) return null; const had = images.get(c.image); if (had) return had.ok ? had : null;
  const im = new Image(); im.crossOrigin = 'anonymous'; images.set(c.image, im); im.onload = () => { im.ok = true; repaint(); }; im.src = c.image; return null;
}
const face = (c, size = 96) => thumb(c.id, c.design, picture(c), size);
const bag = (c, cls = '') => h`<img class="bag ${cls}" src="${face(c, cls === 'big' ? 200 : 96)}" alt="" width="40" height="52">`;
const copyTag = c => c.copy ? h`<span class="tag warn" title="An older coin already uses this name or ticker">${nth(c.copy)} ${c.ticker}</span>` : '';
let repaintT; const repaint = () => { clearTimeout(repaintT); repaintT = setTimeout(() => onEvent({ type: 'all' }), 60); };

/* ---------- shell ---------- */
const NAV = [['#/', 'Sky', 'balloon'], ['#/launch', 'Launch', 'up'], ['#/pocket', 'Pocket', 'pocket'], ['#/rules', 'Rules', 'book']];
function shell() {
  const here = location.hash.split(/[/?]/)[1] || ''; const on = u => (u.split('/')[1] || '') === here ? h` aria-current="page"` : '';
  $('#top').innerHTML = h`<a class="brand" href="#/" aria-label="Gasbag, home">${logo}<b>Gasbag</b></a><nav aria-label="Main">${NAV.map(([u, t]) => h`<a href="${u}"${on(u)}>${t}</a>`)}</nav><button class="round" id="pause" aria-pressed="${paused}" aria-label="${paused ? 'Play' : 'Pause'} animations" title="${paused ? 'Play' : 'Pause'} animations">${icon(paused ? 'play' : 'pause')}</button><button class="pill ink" id="wallet">${store.wallet ? h`<span class="num">${sol(store.wallet.sol)} SOL</span>` : (isLive ? h`<span>Connect<span class="wide-only"> wallet</span></span>` : h`<span>Get a<span class="wide-only"> practice</span> wallet</span>`)}</button>`.s;
  $('#tabs').innerHTML = h`${NAV.map(([u, t, i]) => h`<a href="${u}"${on(u)}>${icon(i)}<span>${t}</span></a>`)}`.s;
  $('#pause').onclick = () => { paused = !paused; local.set('paused', paused); document.documentElement.classList.toggle('still', paused); scenes.forEach(s => s.pause(paused)); shell(); $('#pause').focus(); };
  $('#wallet').onclick = walletMenu;
  $('#notice').innerHTML = isLive ? (cfg.network === 'devnet' ? h`<p><b>Test network.</b> This is real Solana code with free test SOL that has no value.</p>`.s : '') : h`<p><b>Practice mode.</b> Made-up coins, pretend money.</p>`.s;
  $('#foot').innerHTML = h`<div class="wrap"><a class="brand" href="#/">${logo}<b>Gasbag</b></a><p>Most coins go to nothing. Never put in money you need. Names and pictures belong to whoever typed them, and nobody checks them.</p><nav aria-label="Footer"><a href="#/rules/fees">Fees</a><a href="#/rules/risks">Risks</a>${reportLink() ? h`<a href="${reportLink()}" target="_blank" rel="noopener">Report a coin</a>` : ''}${cfg.xUrl && /^https:/.test(cfg.xUrl) ? h`<a href="${cfg.xUrl}" rel="noopener" target="_blank">X</a>` : ''}${isLive && cfg.officialMint ? h`<a href="${scan('token', cfg.officialMint)}" rel="noopener" target="_blank">$${cfg.officialTicker}</a>` : ''}</nav></div>`.s;
}
async function walletMenu() {
  if (store.wallet) {
    const d = dialog(h`<h2>Your wallet</h2><p class="addr num">${store.wallet.address}</p><p class="huge num">${sol(store.wallet.sol)} SOL</p>${store.mode === 'practice' ? h`<p class="muted">Pretend SOL, kept in this browser.</p>` : ''}<div class="btns"><button class="pill line" id="cp">${icon('copy')}<span>Copy address</span></button><a class="pill line" href="#/pocket">Open pocket</a><button class="pill line" id="dc">Disconnect</button></div>`);
    $('#cp').onclick = e => copy(store.wallet.address, e.currentTarget); $('a.pill', d).onclick = () => d.close(); $('#dc').onclick = async () => { d.close(); await store.disconnect(); toast('Wallet disconnected'); }; return false;
  }
  if (!isLive) { await store.connect(); toast('Here is 10 pretend SOL. Go on, spend it.'); return true; }
  const list = store.options();
  if (!list.length) { dialog(h`<h2>No wallet found</h2><p>You need a Solana wallet in this browser. On a phone, open this page inside your wallet app’s own browser.</p><div class="btns"><a class="pill ink" href="https://phantom.com/download" target="_blank" rel="noopener">Get Phantom ${icon('out')}</a><a class="pill line" href="https://solflare.com/download" target="_blank" rel="noopener">Get Solflare ${icon('out')}</a></div>`); return false; }
  const d = dialog(h`<h2>Connect a wallet</h2><p class="muted">Gasbag can see your address and balance. It can only move money when you approve it in the wallet.</p><div class="stack">${list.map(w => h`<button class="wallet" data-w="${w.name}">${/^data:image\//.test(w.icon) ? h`<img src="${w.icon}" alt="" width="32" height="32">` : ''}${w.name}</button>`)}</div>`);
  return new Promise(res => { $$('[data-w]', d).forEach(b => b.onclick = async () => { b.disabled = true; try { await store.connect(b.dataset.w); d.close(); res(true); } catch (e) { toast(e.message, 'bad'); b.disabled = false; } }); d.addEventListener('close', () => res(!!store.wallet), { once: true }); });
}

/* ---------- scenes ---------- */
function scene(canvas, opts) {
  try { const s = new Sky(canvas, { ...opts, paused }); scenes.add(s); leave.push(() => { scenes.delete(s); s.destroy(); }); return s; }
  catch (e) { canvas.closest('[data-scene]').classList.add('flat'); return null; }
}
function spinnable(cv, s) {
  if (!s) return; let x = 0;
  cv.onpointerdown = e => { s.held = true; x = e.clientX; cv.setPointerCapture(e.pointerId); };
  cv.onpointermove = e => { if (!s.held) return; const d = e.clientX - x; x = e.clientX; s.spin -= d * .011; s.spinV = -d * .004; s.kick(); };
  cv.onpointerup = cv.onpointercancel = () => { s.held = false; s.kick(); };
}

/* ---------- pages ---------- */
const FILTERS = [['all', 'All'], ['low', 'Taking off'], ['mid', 'Climbing'], ['top', 'At the top'], ['star', 'Watching']];
const SORTS = [['raised', 'Highest'], ['createdAt', 'Newest'], ['lastTrade', 'Last traded'], ['drop', 'Safest creator']];
const board = { f: 'all', s: 'raised', q: '', clean: false, n: 12 };
function pickCoins() {
  let l = coins().filter(c => !c.hidden).filter(c => board.f === 'low' ? c.alt < 1 / 3 : board.f === 'mid' ? c.alt >= 1 / 3 && !c.graduated : board.f === 'top' ? c.graduated : board.f === 'star' ? stars.has(c.id) : true);
  if (board.clean) l = l.filter(c => !c.copy); const q = board.q.trim().toLowerCase(); if (q) l = l.filter(c => c.name.toLowerCase().includes(q) || c.ticker.toLowerCase().includes(q) || c.id.toLowerCase() === q);
  return l.sort((a, b) => board.s === 'drop' ? a.drop - b.drop || b.raised - a.raised : (b[board.s] || b.createdAt) - (a[board.s] || a.createdAt));
}
const dropText = c => c.graduated ? 'Locked pool' : c.raised < .001 ? 'No trades yet' : c.creatorCoins / curve.SUPPLY < .0005 ? 'Creator holds none' : h`<b class="${c.drop > .35 ? 'red' : ''}">−${pct(c.drop)}</b> if creator sells`;
const row = c => h`<li data-id="${c.id}"><a href="#/coin/${c.id}">${bag(c)}<span class="who"><b>${c.name}</b><small>${c.ticker}</small>${c.official ? h`<span class="tag house">House coin</span>` : ''}${copyTag(c)}</span><span class="lift"><i style="--a:${(c.alt * 100).toFixed(1)}%"></i><small class="num">${c.graduated ? 'At the top' : h`${sol(c.raised)} of ${sol(curve.RAISE)} SOL`}</small></span><span class="cap num">${c.cap ? usdOf(c.cap) : '–'}<small>market cap</small></span><span class="risk">${dropText(c)}</span><span class="age num">${ago(c.createdAt)}<small>old</small></span></a><button class="star" aria-pressed="${stars.has(c.id)}" aria-label="Watch ${c.name}">${icon('star')}</button></li>`;
function drawBoard() {
  const ol = $('#board'); if (!ol) return; const l = pickCoins(), show = l.slice(0, board.n);
  const old = new Map($$('li[data-id]', ol).map(x => [x.dataset.id, x]));
  if (!show.length) { ol.innerHTML = h`<li class="none"><p>${board.f === 'star' ? 'Nothing here yet. Tap the star on a coin to watch it.' : board.q ? h`No coin matches “${board.q}”.` : board.f === 'top' ? 'No coin has reached the top yet.' : isLive ? 'The sky is empty. Yours could be the first balloon up.' : 'No coins here.'}</p></li>`.s; }
  else {
    $$('li:not([data-id])', ol).forEach(x => x.remove()); const keep = new Set(show.map(c => c.id)); old.forEach((x, id) => { if (!keep.has(id)) x.remove(); });
    show.forEach((c, i) => { const s = row(c).s; let li = old.get(c.id); if (!li) { li = document.createElement('li'); li.dataset.id = c.id; } if (li._s !== s) { const f = li.contains(document.activeElement) ? document.activeElement.className : null; li.innerHTML = s.replace(/^<li[^>]*>|<\/li>$/g, ''); li._s = s; if (f !== null) (f === 'star' ? $('.star', li) : $('a', li)).focus({ preventScroll: true }); } if (ol.children[i] !== li) ol.insertBefore(li, ol.children[i] || null); });
  }
  $('#more').hidden = l.length <= board.n; $('#count').textContent = l.length + (l.length === 1 ? ' coin' : ' coins');
}
const seg = (name, opts, val, label) => h`<div class="seg" role="group" aria-label="${label}" data-seg="${name}">${opts.map(([v, t]) => h`<button data-v="${v}" aria-pressed="${String(v) === String(val)}">${t}</button>`)}</div>`;
function onSeg(root, name, fn) { $$(`[data-seg="${name}"] button`, root).forEach(b => b.onclick = () => { $$(`[data-seg="${name}"] button`, root).forEach(x => x.setAttribute('aria-pressed', x === b)); fn(b.dataset.v); }); }

function home() {
  const official = coins().find(c => c.official);
  $main.innerHTML = h`<section class="hero" data-scene><canvas id="sky" aria-hidden="true"></canvas>
  <div class="wrap"><h1>Launch a coin.<br>Watch it <span class="nb"><em>float<svg viewBox="0 0 200 18" preserveAspectRatio="none" aria-hidden="true"><path d="M3 12C40 4 92 3 197 7M22 15.500C70 9 120 9 168 12.500"/></svg></em>.</span></h1><p>Every balloon is a coin. Buying heats the air and it climbs. Selling lets it sink.</p>
  <div class="btns"><a class="pill ink big" href="#/launch">${icon('up')}Launch a coin</a><a class="pill soft big" href="#/rules">How it works</a></div></div>
  <a id="flag" class="flag" hidden></a></section>
  <section class="wrap" aria-labelledby="bh"><div class="boardtop"><h2 id="bh">Up right now</h2><span id="count" class="muted num"></span></div>
  <div class="tools">${seg('f', FILTERS, board.f, 'Show')}<label class="search">${icon('search')}<span class="sr">Find a coin by name, ticker or address</span><input id="q" type="search" placeholder="Find a coin" value="${board.q}" autocomplete="off"></label><label class="sel"><span class="sr">Order</span><select id="s">${SORTS.map(([v, t]) => h`<option value="${v}"${v === board.s ? h` selected` : ''}>${t}</option>`)}</select></label><label class="tick"><input type="checkbox" id="clean"${board.clean ? h` checked` : ''}>Hide copycats</label></div>
  <ol id="board" class="board"></ol><button id="more" class="pill line" hidden>Show more</button></section>
  <section class="climb"><div class="wrap"><div><h2>Drag to see the climb</h2><p>One price path for every coin, set in the launch contract. Nobody can change it, us included.</p><label for="pool">SOL in the balloon</label><input id="pool" type="range" min="0" max="1000" value="300"></div><dl id="climb"></dl></div></section>
  ${official || (isLive && cfg.officialMint) ? h`<section class="wrap perk"><div>${official ? bag(official, 'big') : ''}</div><div><h2>Hold $${cfg.officialTicker}, keep more of your fees</h2><p>Anyone holding ${num(cfg.crewMinimum)} $${cfg.officialTicker} launches at the crew rate: <b>${pct(curve.split(curve.FEE, true).creator, 1)}</b> of every trade in your coin is yours, not ${pct(curve.split(curve.FEE).creator, 1)}. That is half again as much, for as long as the coin trades.</p>${isLive ? h`<button class="addr num" id="ca">${icon('copy')}<span>${cfg.officialMint}</span></button><p class="muted">Any other coin with this name is not ours.</p>` : h`<p class="muted">Try it here with practice money: buy the house coin, then launch.</p>`}${official ? h`<a class="pill line" href="#/coin/${official.id}">See $${cfg.officialTicker}</a>` : ''}</div></section>` : ''}`.s;
  drawBoard();
  onSeg($main, 'f', v => { board.f = v; board.n = 12; drawBoard(); });
  $('#q').oninput = e => { board.q = e.target.value; board.n = 12; drawBoard(); }; $('#s').onchange = e => { board.s = e.target.value; drawBoard(); }; $('#clean').onchange = e => { board.clean = e.target.checked; drawBoard(); };
  $('#more').onclick = () => { const at = board.n; board.n += 12; drawBoard(); $$('#board li')[at]?.querySelector('a').focus({ preventScroll: true }); };
  $('#board').onclick = e => { const b = e.target.closest('.star'); if (!b) return; toggleStar(b.closest('li').dataset.id); drawBoard(); };
  $('#ca')?.addEventListener('click', e => copy(cfg.officialMint, e.currentTarget));
  const climb = () => { const p = $('#pool').value / 1000 * curve.RAISE, got = curve.buy(p, 1), mine = got.coins; $('#pool').style.setProperty('--p', $('#pool').value / 10 + '%'); $('#pool').setAttribute('aria-valuetext', sol(p) + ' SOL'); $('#climb').innerHTML = h`<div><dt>In the balloon</dt><dd class="num">${sol(p)} SOL</dd></div><div><dt>Market cap</dt><dd class="num">${usdOf(curve.capAt(p))}</dd></div><div><dt>Price since launch</dt><dd class="num">${(curve.capAt(p) / curve.START_CAP).toFixed(1)}×</dd></div><div class="ouch"><dt>Put 1 SOL in here, then everyone else sells first</dt><dd class="num">${sol(curve.lastOut(mine))} SOL back</dd></div>`.s; };
  $('#pool').oninput = climb; climb();
  // the sky
  const cv = $('#sky'), s = scene(cv, {}), flag = $('#flag'); if (!s) return;
  const load = () => { const open = coins().filter(c => !c.hidden), l = open.slice().sort((a, b) => b.raised - a.raised), max = innerWidth < 700 ? 13 : 22; const newest = open.slice().sort((a, b) => b.createdAt - a.createdAt).slice(0, 5); const pick = [...new Map([...newest, ...l].map(c => [c.id, c])).values()].slice(0, max); s.set(pick.map(c => ({ id: c.id, altitude: c.alt, design: c.design, image: picture(c), top: c.official }))); };
  load(); leave.push(listen(e => { if (e.type === 'all') { load(); drawBoard(); } if (e.type === 'trade') { load(); s.puff(e.id, e.trade.side === 'buy', e.trade.sol); drawBoard(); } }));
  let shown = null, lock = 0;
  const show = id => { if (id === shown) return; shown = id; s.hover = id; cv.style.cursor = id ? 'pointer' : ''; if (!id) { flag.hidden = true; return; } const c = coins().find(x => x.id === id); if (!c) return; flag.hidden = false; flag.href = '#/coin/' + id; flag.innerHTML = h`<b>${c.name}</b><span class="num">${c.cap ? usdOf(c.cap) : 'At the top'}</span>${copyTag(c)}`.s; s.kick(); };
  s.onframe = () => { if (!shown) return; const p = s.where(shown); if (!p) return show(null); const w = flag.offsetWidth, W = cv.clientWidth; flag.style.transform = `translate(${Math.round(Math.max(8, Math.min(W - w - 8, p.x - w / 2)))}px,${Math.round(Math.max(76, p.y - p.r * 1.35 - 44))}px)`; };
  const at = e => { const r = cv.getBoundingClientRect(); return s.pick(e.clientX - r.left, e.clientY - r.top); };
  const hero = cv.parentElement;
  hero.onpointermove = e => { if (e.pointerType === 'touch') return; const r = cv.getBoundingClientRect(); if (!paused) s.mouse = [(e.clientX - r.left) / r.width * 2 - 1, (e.clientY - r.top) / r.height * 2 - 1]; if (e.target === cv) show(at(e)); else if (!flag.contains(e.target)) show(null); };
  hero.onpointerleave = e => { if (e.pointerType !== 'touch') { show(null); s.mouse = [0, 0]; } };
  cv.onclick = e => { const id = at(e); if (!id) return show(null); if (matchMedia('(hover: none)').matches && shown !== id) return show(id); location.hash = '#/coin/' + id; };
}
function toggleStar(id) { stars.has(id) ? stars.delete(id) : stars.add(id); local.set('stars', [...stars]); }

/* ---------- one coin ---------- */
async function coinPage(id) {
  let c = coins().find(x => x.id === id);
  if (!c) { $main.innerHTML = h`<section class="wrap page"><h1>Nothing at this address</h1><p>There is no Gasbag coin here. It may have been typed wrong${isLive ? '' : ', or the practice sky was reset'}.</p><a class="pill ink" href="#/">Back to the sky</a></section>`.s; return; }
  document.title = `${c.name} (${c.ticker}) · Gasbag`;
  const st = { side: 'buy', amount: '', slip: local.get('slip', 100), range: 0, tab: 'trades', trades: null, holders: null, quote: null, busy: false };
  const link = (u, t) => u ? h`<a href="${u}" target="_blank" rel="noopener nofollow ugc">${t} ${icon('out')}</a>` : '';
  $main.innerHTML = h`<section class="wrap coin page"><header class="chead">${bag(c)}<div><h1>${c.name} <small>${c.ticker}</small></h1><p id="cmeta"></p></div><div class="btns"><button class="pill line" id="cp">${icon('copy')}<span class="num">${short(c.id)}</span></button><button class="round star" id="st" aria-pressed="${stars.has(id)}" aria-label="Watch ${c.name}">${icon('star')}</button></div></header>
  ${c.hidden ? h`<p class="alert">${icon('warn')}<span><b>Gasbag has taken this coin off the site.</b> If you hold it, you can still sell it here.</span></p>` : ''}${c.copy ? h`<p class="alert">${icon('warn')}<span>This is the ${nth(c.copy)} coin using this name or ticker. <a href="#/coin/${c.first}">See the first one</a>.</span></p>` : ''}
  <div class="cgrid"><div class="shaft" data-scene><canvas id="one" aria-label="${c.name} balloon. Drag to turn it."></canvas><img class="still" src="${face(c, 200)}" alt=""><div class="tape" aria-hidden="true"><i></i></div><p class="shaftcap num" id="alt"></p></div>
  <div class="mid"><dl class="stats" id="stats"></dl><div class="chart"><div class="charthead"><h2>Market cap</h2>${seg('range', [[0, 'All'], [21600, '6 h'], [3600, '1 h'], [900, '15 min']], 0, 'Chart range')}</div><canvas id="chart" role="img" aria-label="Market cap chart"></canvas><p id="tip" class="num"></p></div></div>
  <aside class="trade" id="trade"></aside></div>
  <div class="under"><section>${seg('tab', [['trades', 'Trades'], ['holders', 'Biggest holders']], 'trades', 'List')}<div id="list" class="list"></div></section><section class="about"><h2>About</h2><p>${c.hidden ? 'Description and links removed.' : c.desc || 'The creator did not write anything.'}</p>${!c.hidden && Object.values(c.links || {}).some(Boolean) ? h`<p class="links">${link(c.links.website, 'Website')}${link(c.links.x, 'X')}${link(c.links.telegram, 'Telegram')}</p><p class="muted">These links were typed by the creator. Never enter your secret phrase on any site.</p>` : ''}<dl class="facts"><div><dt>Created by</dt><dd class="num">${isLive ? h`<a href="${scan('account', c.creator)}" target="_blank" rel="noopener">${short(c.creator)}</a>` : short(c.creator)}</dd></div><div><dt>Supply</dt><dd>1 billion, fixed</dd></div><div><dt>Can more be made?</dt><dd>No</dd></div><div><dt>Can it be frozen?</dt><dd>No</dd></div><div><dt>Creator’s cut</dt><dd>${pct(curve.split(curve.FEE, c.crew).creator, 1)} of each trade</dd></div></dl>${reportLink(id) ? h`<p class="report"><a href="${reportLink(id)}" target="_blank" rel="noopener">Report this coin</a></p>` : ''}</section></div></section>`.s;
  const s = scene($('#one'), { single: true, gauge: true }); spinnable($('#one'), s);
  const feed = () => { s?.set([{ id, altitude: c.alt, design: c.design, image: picture(c) }]); }; feed();
  $('#cp').onclick = e => copy(c.id, e.currentTarget); $('#st').onclick = e => { toggleStar(id); e.currentTarget.setAttribute('aria-pressed', stars.has(id)); };

  function top() {
    $('#cmeta').innerHTML = h`${c.graduated ? 'At the top' : pct(c.alt) + ' of the way up'}, launched ${ago(c.createdAt)} ago`.s; $('#alt').innerHTML = c.graduated ? 'At the top. Liquidity locked.' : h`${sol(curve.RAISE - c.raised)} SOL to the top`.s;
    $('.shaft').style.setProperty('--a', c.alt);
    $('#stats').innerHTML = h`<div><dt>Market cap</dt><dd class="num">${c.cap ? both(c.cap) : 'See Jupiter'}</dd></div><div><dt>${c.graduated ? 'SOL raised on the way' : 'SOL in the balloon'}</dt><dd class="num">${both(c.raised)}</dd></div><div><dt>Creator holds</dt><dd class="num">${pct(c.creatorCoins / curve.SUPPLY, 1)}</dd></div><div><dt>If the creator sells it all</dt><dd class="num ${c.drop > .35 ? 'red' : ''}">${c.graduated ? '–' : '−' + pct(c.drop)}</dd></div>`.s;
  }
  function panel() {
    const el = $('#trade'); const held = store.held(id), buy = st.side === 'buy', age = (Date.now() - c.createdAt) / 1000;
    if (c.graduated && isLive && c.hidden) { el.innerHTML = h`<h2>Taken off the site</h2><p>This coin already trades on the open market. If you hold it, you can sell it from your wallet app.</p>`.s; return; }
    if (c.graduated && isLive) { el.innerHTML = h`<h2>On the open market</h2><p>This coin reached the top. Its liquidity moved to a permanent, locked pool, so it now trades on any Solana exchange.</p><a class="pill ink big wide" href="https://jup.ag/swap/SOL-${id}" target="_blank" rel="noopener">Trade on Jupiter ${icon('out')}</a>`.s; return; }
    if ((c.graduated || c.hidden) && st.side === 'buy') st.side = 'sell';
    el.innerHTML = h`${seg('side', [['buy', 'Buy'], ['sell', 'Sell']], st.side, 'Buy or sell')}
    <label class="amount" for="amt"><span>${st.side === 'buy' ? 'You pay' : 'You sell'}</span><span class="line"><input id="amt" class="num" inputmode="decimal" placeholder="0" value="${st.amount}" autocomplete="off"><b>${st.side === 'buy' ? 'SOL' : c.ticker}</b></span></label>
    <div class="quick">${(st.side === 'buy' ? [.1, .5, 1, 2] : [.25, .5, 1]).map(v => h`<button data-q="${v}">${st.side === 'buy' ? v : v === 1 ? 'All' : v * 100 + '%'}</button>`)}</div>
    <p class="have muted">${store.wallet ? h`You have <span class="num">${st.side === 'buy' ? sol(store.wallet.sol) + ' SOL' : num(held) + ' ' + c.ticker}</span>` : ''}</p>
    <div id="out" aria-live="polite"></div>
    ${isLive ? h`<div class="slip"><span>Cancel if the price moves more than</span>${seg('slip', [[50, '0.5%'], [100, '1%'], [300, '3%'], [1000, '10%']], st.slip, 'Price limit')}</div>` : ''}
    <button class="pill big wide ${st.side}" id="go">${store.wallet ? (st.side === 'buy' ? 'Buy ' : 'Sell ') + c.ticker : isLive ? 'Connect wallet' : 'Get a practice wallet'}</button>`.s;
    if (c.graduated || c.hidden) $('[data-seg="side"] [data-v="buy"]', el).disabled = true;
    onSeg(el, 'side', v => { st.side = v; st.amount = ''; panel(); }); onSeg(el, 'slip', v => { st.slip = +v; local.set('slip', st.slip); });
    const inp = $('#amt'); inp.oninput = () => { const v = inp.value.replace(',', '.').replace(/[^\d.]/g, '').replace(/(\..*)\./g, '$1'); if (v !== inp.value) inp.value = v; st.amount = v; quote(); };
    inp.onkeydown = e => { if (e.key === 'Enter') $('#go').click(); };
    $$('[data-q]', el).forEach(b => b.onclick = () => { st.amount = st.side === 'buy' ? b.dataset.q : b.dataset.q === '1' ? String(held) : String(+(held * b.dataset.q).toFixed(6)); inp.value = st.amount; quote(); });
    $('#go').onclick = go; quote();
    if (age < curve.OPEN_SECONDS && !c.graduated) { clearTimeout(st.fee); st.fee = setTimeout(() => $('#out') && quote(), 1000); }
  }
  let qn = 0, qt;
  function quote() {
    clearTimeout(qt); const out = $('#out'); if (!out) return; const n = parseFloat(st.amount), age = (Date.now() - c.createdAt) / 1000, opening = st.side === 'buy' && age < curve.OPEN_SECONDS && !c.graduated;
    if (!(n > 0)) { out.innerHTML = opening ? h`<p class="alert">${icon('warn')}<span>Opening minute: the buy fee is ${pct(curve.feeAt(age))} and falling to 1%.</span></p>`.s : ''; if (opening) qt = setTimeout(quote, 1000); return; }
    const my = ++qn; qt = setTimeout(async () => {
      let q; try { q = await store.quote(id, st.side, n); } catch (e) { if (my === qn) out.innerHTML = h`<p class="alert">${icon('warn')}<span>Could not get a price. ${isLive ? 'Try again in a moment.' : e.message}</span></p>`.s; return; }
      if (my !== qn || !$('#out')) return; st.quote = q; const line = (a, b, k = '') => h`<div class="${k}"><dt>${a}</dt><dd class="num">${b}</dd></div>`;
      if (st.side === 'sell') { out.innerHTML = h`<dl class="receipt">${line('You get', sol(q.sol) + ' SOL', 'main')}${line('Fee, already taken out', sol(q.fee) + ' SOL')}${line('Price after your sale', '−' + pct(1 - curve.priceAt(q.pool) / curve.priceAt(c.raised), 1))}</dl>`.s; return; }
      const now = curve.sell(q.pool, q.coins).sol, held = store.held(id) || 0, poolAfter = c.creatorCoins && c.creator !== store.wallet?.address ? curve.sell(q.pool, c.creatorCoins).pool : null;
      out.innerHTML = h`<dl class="receipt">${line('You get', num(q.coins) + ' ' + c.ticker, 'main')}${line('Fee, already taken out', sol(q.fee) + ' SOL')}${q.used < n * .999 ? line('Only this much fits before the top', sol(q.used) + ' SOL') : ''}</dl><h3>If you change your mind</h3><dl class="receipt">${line('Sell right away', sol(now) + ' SOL')}${poolAfter != null ? line('Creator sells first', sol(curve.sell(poolAfter, q.coins).sol) + ' SOL') : ''}${line('Everyone sells first', sol(curve.lastOut(q.coins)) + ' SOL', 'red')}</dl>${opening ? h`<p class="alert">${icon('warn')}<span>Opening minute: the buy fee is ${pct(curve.feeAt(age))}. Wait and it falls to 1%.</span></p>` : ''}`.s;
      if (opening) qt = setTimeout(quote, 1500);
    }, isLive ? 350 : 0);
  }
  async function go() {
    if (st.busy) return; if (!store.wallet) { if (await walletMenu()) panel(); return; }
    const n = parseFloat(st.amount); if (!(n > 0)) { toast('Type an amount first.', 'bad'); $('#amt').focus(); return; }
    if (st.side === 'buy' && n > store.wallet.sol) return toast('That is more SOL than you have.', 'bad'); if (st.side === 'sell' && n > store.held(id) * 1.0000001) return toast('That is more than you hold.', 'bad');
    const b = $('#go'); st.busy = true; b.disabled = true; b.textContent = isLive ? 'Check your wallet…' : 'Working…';
    try { const r = await store.trade(id, st.side, Math.min(n, st.side === 'sell' ? store.held(id) : n), st.slip); toast(r.side === 'buy' ? `Bought ${num(r.coins)} ${c.ticker}` : `Sold for ${sol(r.sol)} SOL`); st.amount = ''; } catch (e) { toast(e.message, 'bad'); }
    st.busy = false; if ($('#trade') && alive) { panel(); lists(); }
  }
  function list() {
    const el = $('#list'); if (!el) return; const l = st[st.tab]; if (!l) { el.innerHTML = h`<p class="muted">Loading…</p>`.s; return; } if (l.error) { el.innerHTML = h`<p class="muted">Could not load this. ${l.error}</p>`.s; return; } if (!l.length) { el.innerHTML = h`<p class="muted">Nothing yet.</p>`.s; return; }
    const who = w => isLive ? h`<a href="${scan('account', w)}" target="_blank" rel="noopener">${short(w)}</a>` : short(w);
    el.innerHTML = st.tab === 'trades' ? h`<table><thead><tr><th>Side</th><th>SOL</th><th>${c.ticker}</th><th class="hide">Wallet</th><th>When</th></tr></thead><tbody class="num">${l.slice(0, 14).map(t => h`<tr><td class="${t.side}">${t.side === 'buy' ? 'Buy' : 'Sell'}</td><td>${sol(t.sol)}</td><td>${num(t.coins)}</td><td class="hide">${who(t.who)}${t.who === c.creator ? h` <span class="tag">creator</span>` : t.who === store.wallet?.address ? h` <span class="tag house">you</span>` : ''}</td><td>${ago(t.t)}</td></tr>`)}</tbody></table>`.s
      : h`<table><thead><tr><th>Wallet</th><th>Share</th><th>Coins</th><th>Price if they sell</th></tr></thead><tbody class="num">${l.map(x => h`<tr><td>${who(x.who)}${x.creator ? h` <span class="tag">creator</span>` : ''}${x.you ? h` <span class="tag house">you</span>` : ''}</td><td>${pct(x.coins / curve.SUPPLY, 1)}</td><td>${num(x.coins)}</td><td>${c.graduated ? '–' : '−' + pct(curve.dropIfSold(c.raised, x.coins))}</td></tr>`)}</tbody></table>`.s;
  }
  async function lists() { const [t, o] = await Promise.all([store.trades(id).catch(e => ({ error: e.message })), store.holders(id).catch(e => ({ error: e.message }))]); if (!alive) return; st.trades = t; st.holders = o; list(); draw(); }
  function draw() {
    const cv = $('#chart'); if (!cv) return; const d = Math.min(2, devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight; if (!W) return; cv.width = W * d; cv.height = H * d; const x = cv.getContext('2d'); x.scale(d, d);
    let p = Array.isArray(st.trades) ? st.trades.slice().reverse().map(t => [t.t, t.cap]) : []; const now = Date.now(), from = st.range ? now - st.range * 1000 : Math.min(c.createdAt, p[0]?.[0] ?? now);
    if (!isLive || p.length < 40) p.unshift([c.createdAt, curve.START_CAP]); const before = p.filter(a => a[0] < from).pop(); p = p.filter(a => a[0] >= from); if (before) p.unshift([from, before[1]]); if (c.cap) p.push([now, c.cap]);
    let lo = Math.min(...p.map(a => a[1])), last = p[p.length - 1][1], hi = Math.max(...p.map(a => a[1])); if (hi - lo < hi * .04) { lo *= .97; hi *= 1.03; } const pad = (hi - lo) * .1; lo = Math.max(0, lo - pad); hi += pad;
    const L = 4, R = W - 62, X = t => L + (t - from) / Math.max(1, now - from) * (R - L), Y = v => H - 22 - (v - lo) / (hi - lo) * (H - 34); st.map = { p, X, Y, from, now, R };
    x.font = '13px "National Park",sans-serif'; x.textBaseline = 'middle'; x.fillStyle = '#6a5c6e'; x.strokeStyle = '#e3e4da'; x.lineWidth = 1;
    for (let i = 0; i < 4; i++) { const v = lo + (hi - lo) * (i + .5) / 4, y = Math.round(Y(v)) + .5; x.beginPath(); x.moveTo(L, y); x.lineTo(R, y); x.stroke(); x.fillText(usd ? money(v * usd) : sol(v), R + 8, y); }
    if (curve.TOP_CAP < hi) { x.strokeStyle = '#d8412a'; x.setLineDash([4, 4]); x.beginPath(); x.moveTo(L, Y(curve.TOP_CAP)); x.lineTo(R, Y(curve.TOP_CAP)); x.stroke(); x.setLineDash([]); }
    x.fillText(st.range ? (st.range >= 3600 ? st.range / 3600 + ' h' : st.range / 60 + ' min') + ' ago' : 'Launch', L, H - 8); x.textAlign = 'right'; x.fillText('Now', R, H - 8); x.textAlign = 'left';
    x.beginPath(); p.forEach(([t, v], i) => { if (i) x.lineTo(X(t), Y(p[i - 1][1])); x.lineTo(X(t), Y(v)); }); x.strokeStyle = '#1f5a4c'; x.lineWidth = 2.25; x.lineJoin = 'round'; x.stroke(); x.lineTo(R, H - 22); x.lineTo(X(p[0][0]), H - 22); x.fillStyle = 'rgba(31,90,76,.10)'; x.fill(); x.beginPath(); x.arc(R, Y(last), 4.5, 0, 7); x.fillStyle = '#1f5a4c'; x.fill();
    if (st.hx != null) { const t = from + (Math.min(R, Math.max(L, st.hx)) - L) / (R - L) * (now - from); const k = p.filter(a => a[0] <= t).pop() || p[0]; x.strokeStyle = '#24122b'; x.lineWidth = 1; x.beginPath(); x.moveTo(st.hx, 6); x.lineTo(st.hx, H - 22); x.stroke(); x.beginPath(); x.arc(st.hx, Y(k[1]), 4, 0, 7); x.fillStyle = '#24122b'; x.fill(); $('#tip').textContent = `${sol(k[1])} SOL${usd ? ', ' + money(k[1] * usd) : ''}, ${new Date(t).toLocaleString([], { hour: 'numeric', minute: '2-digit', month: 'short', day: 'numeric' })}`; }
    else $('#tip').textContent = matchMedia('(hover: none)').matches ? 'Touch the chart to read a price.' : 'Point at the chart to read a price.';
  }
  const ch = $('#chart'); ch.onpointermove = e => { st.hx = Math.min(st.map?.R ?? 1e9, e.offsetX); draw(); }; ch.onpointerleave = () => { st.hx = null; draw(); }; const ro = new ResizeObserver(() => draw()); ro.observe(ch); leave.push(() => ro.disconnect());
  onSeg($main, 'range', v => { st.range = +v; draw(); }); onSeg($main, 'tab', v => { st.tab = v; list(); });
  let alive = true; leave.push(() => { alive = false; clearTimeout(qt); clearTimeout(st.fee); clearInterval(clock); }); const clock = setInterval(top, 15000);
  leave.push(listen(e => { const n = coins().find(x => x.id === id); if (!n) return; const was = c.graduated; c = n; if (e.id && e.id !== id) return; top(); if (e.type === 'all') feed(); if (e.type === 'trade') { feed(); s?.puff(id, e.trade.side === 'buy', e.trade.sol); if (was !== c.graduated) panel(); else quote(); lists(); } if (e.type === 'wallet' && !st.busy) panel(); if (e.type === 'price') { draw(); } }));
  top(); panel(); list(); lists();
}

/* ---------- launch ---------- */
const blank = () => ({ name: '', ticker: '', desc: '', website: '', x: '', telegram: '', image: null, design: { pattern: 'stripe', colors: ['tomato', 'ivory', 'plum'] }, firstBuy: '' });
function launchPage() {
  let d = Object.assign(blank(), local.get('draft', {})), step = 1, busy = false; if (!PATTERNS.includes(d.design?.pattern)) d.design = blank().design;
  const save = () => { local.set('draft', d); };
  $main.innerHTML = h`<section class="wrap page launch"><div class="form"><h1>Launch a coin</h1><ol class="steps" aria-label="Steps">${['Look', 'Details', 'Check'].map((t, i) => h`<li><button data-step="${i + 1}">${t}</button></li>`)}</ol><form id="f" novalidate></form></div>
  <div class="shaft preview" data-scene><canvas id="one" aria-label="Your balloon. Drag to turn it."></canvas><img class="still" alt=""><p class="shaftcap"><b id="pn"></b> <span id="pt"></span></p></div></section>`.s;
  const s = scene($('#one'), { single: true }); spinnable($('#one'), s);
  let pic = null; const show = () => { $('#pn').textContent = d.name || 'Your coin'; $('#pt').textContent = d.ticker || 'TICKER'; s?.set([{ id: 'draft', altitude: 0, design: d.design, image: pic }]); if (!s) $('.preview .still').src = thumb('draft', d.design, pic, 200); };
  const loadPic = () => { if (!d.image) { pic = null; return show(); } const im = new Image(); im.onload = () => { pic = im; show(); }; im.src = d.image; };
  const twin = () => { const t = squash(d.ticker) || d.ticker, n = squash(d.name) || d.name; return coins().filter(c => !c.hidden).sort((a, b) => a.createdAt - b.createdAt).find(c => (t && (squash(c.ticker) || c.ticker) === t) || (n && (squash(c.name) || c.name) === n)); };
  const problems = () => { const p = {}; if (!d.name.trim()) p.name = 'Give it a name.'; if (!d.ticker) p.ticker = 'Give it a ticker.'; for (const k of ['website', 'x', 'telegram']) if (d[k]) { try { const u = new URL(d[k]); if (u.protocol !== 'https:') throw 0; if (k === 'x' && !/(^|\.)(x|twitter)\.com$/.test(u.hostname)) p.x = 'This should be an x.com link.'; if (k === 'telegram' && !/(^|\.)(t\.me|telegram\.me)$/.test(u.hostname)) p.telegram = 'This should be a t.me link.'; } catch { p[k] = 'Use a full link that starts with https://'; } } const b = parseFloat(d.firstBuy); if (d.firstBuy && !(b >= 0)) p.firstBuy = 'Type a number, or leave it empty.'; else if (b > curve.RAISE * .5) p.firstBuy = `Keep it under ${Math.floor(curve.RAISE * .5)} SOL.`; return p; };
  const field = (k, label, more, note = '') => h`<div class="field" data-k="${k}"><label for="f-${k}">${label}</label>${more}<p class="err" id="e-${k}" role="alert"></p>${note ? h`<p class="note">${note}</p>` : ''}</div>`;
  const input = (k, a) => h`<input id="f-${k}" name="${k}" value="${d[k]}" autocomplete="off" aria-describedby="e-${k}" ${new Html(a)}>`;
  function draw(focus) {
    $$('[data-step]').forEach(b => { b.setAttribute('aria-current', +b.dataset.step === step ? 'step' : 'false'); }); const f = $('#f');
    if (step === 1) f.innerHTML = h`<div class="two">${field('name', 'Name', input('name', 'maxlength="32" placeholder="Big Toast"'))}${field('ticker', 'Ticker', input('ticker', 'maxlength="10" placeholder="TOAST" autocapitalize="characters" spellcheck="false"'))}</div><p id="twin"></p>
      <fieldset><legend>Pattern</legend><div class="swatches">${PATTERNS.map(p => h`<button type="button" data-p="${p}" aria-pressed="${d.design.pattern === p}" aria-label="${p}"><img src="${thumb('p', { pattern: p, colors: d.design.colors }, null, 96)}" alt=""></button>`)}</div></fieldset>
      ${['Cloth', 'Pattern colour', 'Trim'].map((t, i) => h`<fieldset class="paint"><legend>${t}</legend><div>${Object.entries(CLOTH).map(([k, v]) => h`<button type="button" data-c="${i}" data-v="${k}" style="--c:${v}" aria-pressed="${d.design.colors[i] === k}" aria-label="${k}"></button>`)}</div></fieldset>`)}
      <div class="field"><span class="lab">Picture <small>optional</small></span><label class="drop" id="drop"><input type="file" id="file" accept="image/png,image/jpeg,image/webp,image/gif">${icon('picture')}<span>${d.image ? 'Change the picture' : 'Choose a picture or drop one here'}<small>It gets printed on both sides of the balloon.</small></span></label>${d.image ? h`<button type="button" class="text" id="nopic">Remove picture</button>` : ''}<p class="err" id="e-image" role="alert"></p></div><div class="btns"><button type="submit" class="pill ink big">Next: details</button></div>`.s;
    if (step === 2) f.innerHTML = h`${field('desc', h`What is it? <small>optional</small>`, h`<textarea id="f-desc" name="desc" rows="3" maxlength="280" aria-describedby="e-desc">${d.desc}</textarea>`)}${field('website', h`Website <small>optional</small>`, input('website', 'inputmode="url" placeholder="https://"'))}<div class="two">${field('x', h`X <small>optional</small>`, input('x', 'inputmode="url" placeholder="https://x.com/"'))}${field('telegram', h`Telegram <small>optional</small>`, input('telegram', 'inputmode="url" placeholder="https://t.me/"'))}</div>${field('firstBuy', h`Your first buy, in SOL <small>optional</small>`, input('firstBuy', 'inputmode="decimal" placeholder="0"'), h`<span id="fb"></span>`)}<div class="btns"><button type="button" class="pill line big" data-back>Back</button><button type="submit" class="pill ink big">Next: check</button></div>`.s;
    if (step === 3) { const t = twin(), b = parseFloat(d.firstBuy) || 0, q = curve.buy(0, b), crew = store.crew(), cut = curve.split(curve.FEE, crew); f.innerHTML = h`${t ? h`<p class="alert">${icon('warn')}<span><b>${t.name} (${t.ticker})</b> got here first. Yours will carry a copycat mark that everyone can see. <button type="button" class="text" data-to="1">Change the name</button></span></p>` : ''}
      <dl class="receipt check"><div><dt>Coin</dt><dd>${d.name} (${d.ticker})</dd></div><div><dt>Supply</dt><dd>1 billion, fixed for good</dd></div><div><dt>Starting market cap</dt><dd class="num">${both(curve.START_CAP)}</dd></div><div><dt>Your first buy</dt><dd class="num">${b ? h`${sol(b)} SOL for ${pct(q.coins / curve.SUPPLY, 1)} of supply` : 'None'}</dd></div><div><dt>Launch fee to Gasbag</dt><dd>None</dd></div><div><dt>Network cost</dt><dd>${isLive ? 'About 0.02 SOL, shown in your wallet' : 'None in practice'}</dd></div><div><dt>You earn</dt><dd>${pct(cut.creator, 1)} of every trade${crew ? h` <span class="tag house">Crew rate</span>` : ''}</dd></div></dl>
      ${!crew && (cfg.crewConfig || !isLive) ? h`<p class="note">Hold ${num(cfg.crewMinimum)} $${cfg.officialTicker} and this becomes ${pct(curve.split(curve.FEE, true).creator, 1)}.</p>` : ''}
      <ul class="plain"><li>The name, picture and links can never be edited.</li><li>For the first minute, buyers other than you pay a higher fee that falls from 20% to 1%. It slows down bots.</li><li>Your share of supply is shown to everyone, with what happens to the price if you sell.</li></ul>
      <label class="tick"><input type="checkbox" id="ok">I made this, or have the right to use it, and I will not promise anyone a profit.</label><div class="btns"><button type="button" class="pill line big" data-back>Back</button><button type="submit" class="pill ink big" id="fly" disabled>${icon('up')}${store.wallet ? 'Launch ' + d.ticker : isLive ? 'Connect wallet' : 'Get a practice wallet'}</button></div>`.s; $('#ok').onchange = e => { $('#fly').disabled = !e.target.checked; }; }
    f.oninput = e => { const k = e.target.name; if (!k) return; let v = e.target.value; if (k === 'ticker') { v = v.replace(/^\$/, '').replace(/\s/g, '').toUpperCase(); const at = e.target.selectionStart; e.target.value = v; try { e.target.setSelectionRange(at, at); } catch { /* fine */ } } if (k === 'firstBuy') { v = v.replace(',', '.').replace(/[^\d.]/g, ''); e.target.value = v; } d[k] = v; err(k, ''); save(); show(); notes(); };
    f.onsubmit = e => { e.preventDefault(); step < 3 ? go(step + 1) : fly(); };
    $$('[data-back]', f).forEach(b => b.onclick = () => go(step - 1)); $$('[data-to]', f).forEach(b => b.onclick = () => go(+b.dataset.to));
    $$('[data-p]', f).forEach(b => b.onclick = () => { d.design.pattern = b.dataset.p; $$('[data-p]', f).forEach(x => x.setAttribute('aria-pressed', x === b)); save(); show(); });
    $$('[data-c]', f).forEach(b => b.onclick = () => { d.design.colors[b.dataset.c] = b.dataset.v; $$(`[data-c="${b.dataset.c}"]`, f).forEach(x => x.setAttribute('aria-pressed', x === b)); $$('[data-p]', f).forEach(x => { $('img', x).src = thumb('p', { pattern: x.dataset.p, colors: d.design.colors }, null, 96); }); save(); show(); });
    if ($('#file')) { $('#file').onchange = e => take(e.target.files[0]); const dz = $('#drop'); dz.ondragover = e => { e.preventDefault(); dz.classList.add('over'); }; dz.ondragleave = () => dz.classList.remove('over'); dz.ondrop = e => { e.preventDefault(); dz.classList.remove('over'); take(e.dataTransfer.files[0]); }; }
    if ($('#nopic')) $('#nopic').onclick = () => { d.image = null; save(); loadPic(); draw(); $('#file').focus(); };
    notes(); if (focus) ($('input:not([type=file]),textarea', f) || f).focus({ preventScroll: true });
  }
  function notes() { const t = twin(), el = $('#twin'); if (el) { el.className = t ? 'alert' : ''; el.innerHTML = t ? h`${icon('warn')}<span>${t.name} (${t.ticker}) already exists. Copies are marked.</span>`.s : ''; } const fb = $('#fb'); if (fb) { const b = parseFloat(d.firstBuy) || 0; fb.textContent = b ? `Gets you ${pct(curve.buy(0, b).coins / curve.SUPPLY, 1)} of the supply at the normal 1% fee, before anyone else can buy.` : 'You buy before anyone else, at the normal fee. Leave it empty to buy nothing.'; } }
  function err(k, m) { const e = $('#e-' + k); if (e) e.textContent = m; $('#f-' + k)?.setAttribute('aria-invalid', !!m); }
  function go(n) { if (busy) return; const p = problems(), one = ['name', 'ticker'].find(k => p[k]), two = ['website', 'x', 'telegram', 'firstBuy'].find(k => p[k]); let bad = null; if (n > 1 && one) { n = 1; bad = ['name', 'ticker']; } else if (n > 2 && two) { n = 2; bad = ['website', 'x', 'telegram', 'firstBuy']; } if (n !== step || !bad) { step = n; draw(true); scrollTo({ top: 0, behavior: 'instant' }); } if (bad) { bad.forEach(k => err(k, p[k] || '')); $('#f-' + bad.find(k => p[k])).focus(); } }
  async function take(file) {
    if (!file) return; if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) return err('image', 'Use a PNG, JPEG, WebP or GIF picture.'); if (file.size > 12e6) return err('image', 'Keep it under 12 MB.');
    try { const bmp = await createImageBitmap(file), c = document.createElement('canvas'); c.width = c.height = 400; const k = Math.max(400 / bmp.width, 400 / bmp.height); const x = c.getContext('2d'); x.fillStyle = CLOTH.ivory; x.fillRect(0, 0, 400, 400); x.drawImage(bmp, 200 - bmp.width * k / 2, 200 - bmp.height * k / 2, bmp.width * k, bmp.height * k); d.image = c.toDataURL('image/jpeg', .86); save(); loadPic(); draw(); } catch { err('image', 'That picture could not be opened. Try another one.'); }
  }
  async function fly() {
    if (busy || !$('#ok').checked) return; if (!store.wallet) { if (await walletMenu()) draw(); return; } const b = parseFloat(d.firstBuy) || 0; if (b > store.wallet.sol) return toast('Your first buy is more SOL than you have.', 'bad');
    busy = true; const btn = $('#fly'); btn.disabled = true; btn.textContent = isLive ? 'Check your wallet…' : 'Filling the balloon…';
    try { const id = await store.launch({ name: d.name.trim(), ticker: d.ticker, desc: d.desc.trim(), links: { website: d.website, x: d.x, telegram: d.telegram }, image: d.image, design: { pattern: d.design.pattern, colors: d.design.colors.slice() }, firstBuy: b }); local.set('draft', {}); toast(d.name + ' is up'); location.hash = '#/coin/' + id; }
    catch (e) { toast(e.message, 'bad'); busy = false; if ($('#fly')) draw(); }
  }
  $$('[data-step]').forEach(b => b.onclick = () => go(+b.dataset.step)); draw(); loadPic();
  leave.push(listen(e => { if (e.type === 'wallet' && step === 3 && !busy) { const on = $('#ok')?.checked; draw(); if (on) { $('#ok').checked = true; $('#fly').disabled = false; } } }));
}

/* ---------- pocket ---------- */
async function pocketPage() {
  let turn = 0; async function draw() {
    const my = ++turn; if (!store.wallet) { const eg = coins().find(c => !c.hidden); $main.innerHTML = h`<section class="wrap page empty"><div><h1>Your pocket</h1><p>Coins you hold, coins you launched and the fees they owe you. ${isLive ? 'Connect a wallet to look inside.' : 'Take a practice wallet with 10 pretend SOL to fill it.'}</p><button class="pill ink big" id="w">${isLive ? 'Connect wallet' : 'Get a practice wallet'}</button></div>${eg ? bag(eg, 'big') : ''}</section>`.s; $('#w').onclick = walletMenu; return; }
    const hold = store.holdings().map(x => ({ ...x, worth: curve.sell(x.coin.raised, x.coins).sol })).sort((a, b) => b.worth - a.worth), earn = await store.earnings(); if (my !== turn || !alive) return; const total = hold.reduce((n, x) => n + x.worth, 0);
    $main.innerHTML = h`<section class="wrap page"><h1>Your pocket</h1><dl class="stats"><div><dt>SOL</dt><dd class="num">${both(store.wallet.sol)}</dd></div><div><dt>Coins, if sold now</dt><dd class="num">${both(total)}</dd></div><div><dt>Fees waiting for you</dt><dd class="num">${both(earn.reduce((n, x) => n + x.owed, 0))}</dd></div><div><dt>Launch rate</dt><dd>${store.crew() ? 'Crew' : 'Standard'}</dd></div></dl>
    <h2>Coins you hold</h2>${hold.length ? h`<ul class="mine">${hold.map(x => h`<li><a href="#/coin/${x.coin.id}">${bag(x.coin)}<span><b>${x.coin.name}</b><small class="num">${num(x.coins)} ${x.coin.ticker}</small></span><span class="num">${both(x.worth)}</span></a></li>`)}</ul>` : h`<p class="muted">None yet. <a href="#/">Look at the sky</a>.</p>`}
    <h2>Coins you launched</h2>${earn.length ? h`<ul class="mine">${earn.map(x => h`<li><a href="#/coin/${x.coin.id}">${bag(x.coin)}<span><b>${x.coin.name}</b><small>${x.coin.ticker}</small></span><span class="num">${sol(x.owed)} SOL</span></a><button class="pill line" data-claim="${x.coin.id}"${x.owed > 0 ? '' : h` disabled`}>Collect</button></li>`)}</ul>` : h`<p class="muted">None yet. <a href="#/launch">Launch one</a>.</p>`}
    ${isLive ? '' : h`<p class="reset"><button class="text" id="reset">Reset the practice sky</button></p>`}</section>`.s;
    $$('[data-claim]').forEach(b => b.onclick = async () => { b.disabled = true; b.textContent = 'Working…'; try { const n = await store.claim(b.dataset.claim); toast(`Collected ${sol(n)} SOL`); } catch (e) { toast(e.message, 'bad'); } if (alive) draw(); });
    if ($('#reset')) $('#reset').onclick = () => { const d = dialog(h`<h2>Start the practice sky over?</h2><p>Your practice wallet, trades and launches will be erased. This cannot be undone.</p><div class="btns"><button class="pill ink" id="yes">Start over</button><button class="pill line" id="no">Keep it</button></div>`); $('#yes').onclick = () => { store.reset(); d.close(); shell(); draw(); toast('Fresh sky'); }; $('#no').onclick = () => d.close(); };
  }
  let alive = true; leave.push(() => { alive = false; }); leave.push(listen(e => { if (e.type === 'wallet' || e.type === 'all') draw(); })); await draw();
}

/* ---------- owner ---------- */
async function ownerPage() {
  document.title = 'Owner · Gasbag'; const live = isLive ? store : new Live({ ...cfg }); let alive = true; leave.push(() => { alive = false; }); let made = { launchConfig: cfg.launchConfig, crewConfig: cfg.crewConfig };
  const text = () => `launchConfig: '${made.launchConfig}',\n  crewConfig: '${made.crewConfig}',`;
  async function draw() {
    const w = live.wallet; $main.innerHTML = h`<section class="wrap page owner"><h1>Owner page</h1><p>For whoever runs this site. It makes the two launch settings on ${cfg.network === 'devnet' ? 'the test network' : 'Solana'} that send your share of fees to your wallet.</p>
    <ol><li><h2>Connect the wallet that should earn the fees</h2>${w ? h`<p class="num addr">${w.address}</p><p>${sol(w.sol)} SOL</p>` : h`<div class="btns" id="ws"></div>`}</li>
    <li><h2>Make the launch settings</h2><p>Two transactions, about 0.003 SOL each. Standard launches give creators ${pct(curve.split(1).creator)} of the fee and you ${pct(curve.split(1).gasbag)}. Crew launches give them ${pct(curve.split(1, true).creator)} and you ${pct(curve.split(1, true).gasbag)}. Meteora keeps ${pct(curve.METEORA_CUT)}. These cannot be changed afterwards.</p><div class="btns"><button class="pill ink" data-make="launchConfig"${w && !made.launchConfig ? '' : h` disabled`}>${made.launchConfig ? 'Standard is ready' : 'Make standard'}</button><button class="pill ink" data-make="crewConfig"${w && !made.crewConfig ? '' : h` disabled`}>${made.crewConfig ? 'Crew is ready' : 'Make crew'}</button></div></li>
    <li><h2>Paste these into config.js</h2><pre class="num">${text()}</pre><button class="pill line" id="cp"${made.launchConfig || made.crewConfig ? '' : h` disabled`}>${icon('copy')}<span>Copy</span></button></li>
    <li><h2>Collect your fees</h2><div id="fees"><p class="muted">${isLive ? w ? 'Loading…' : 'Connect the wallet first.' : 'This starts working once the site is live.'}</p></div></li></ol></section>`.s;
    if (!w) { const l = live.options(); $('#ws').innerHTML = l.length ? h`${l.map(x => h`<button class="pill ink" data-w="${x.name}">${x.name}</button>`)}`.s : h`<p class="alert">${icon('warn')}<span>No Solana wallet found in this browser. Install Phantom, then reload.</span></p>`.s; $$('[data-w]').forEach(b => b.onclick = async () => { b.disabled = true; try { await live.load(); await live.connect(b.dataset.w); draw(); } catch (e) { toast(e.message, 'bad'); b.disabled = false; } }); }
    $$('[data-make]').forEach(b => b.onclick = async () => { b.disabled = true; b.textContent = 'Check your wallet…'; try { made[b.dataset.make] = await live.makeConfig(b.dataset.make === 'crewConfig'); toast('Made. Copy it before you leave this page.'); } catch (e) { toast(e.message, 'bad'); } if (alive) draw(); });
    $('#cp').onclick = e => copy(text(), e.currentTarget);
    if (isLive && w) { try { const l = await live.ownerFees(); if (!alive) return; $('#fees').innerHTML = l.length ? h`<ul class="mine">${l.map(x => { const c = coins().find(k => k.id === x.id); return h`<li><span class="grow"><b>${c?.name || short(x.id)}</b></span><span class="num">${sol(x.owed)} SOL</span><button class="pill line" data-pool="${x.pool}">Collect</button></li>`; })}</ul>`.s : h`<p class="muted">Nothing to collect yet.</p>`.s; $$('[data-pool]').forEach(b => b.onclick = async () => { b.disabled = true; try { await live.claimOwner(b.dataset.pool); toast('Collected'); } catch (e) { toast(e.message, 'bad'); } if (alive) draw(); }); } catch (e) { $('#fees').innerHTML = h`<p class="muted">Could not load fees. ${e.message}</p>`.s; } }
  }
  await draw(); setTimeout(() => { if (alive && !live.wallet && live.options().length !== $$('[data-w]').length) draw(); }, 600);
}

/* ---------- routing ---------- */
const subs = new Set(); function listen(fn) { subs.add(fn); return () => subs.delete(fn); }
function onEvent(e) { cached = null; if (e.type === 'wallet' || e.type === 'all') { const f = document.activeElement?.id; shell(); if (f === 'wallet' || f === 'pause') $('#' + f)?.focus(); } [...subs].forEach(f => { try { f(e); } catch (x) { console.error(x); } }); }
store.on(onEvent);
function route() {
  leave.splice(0).forEach(f => f()); $('#dialog').open && $('#dialog').close(); const [, page = '', arg = ''] = location.hash.split('/'); view = page; document.title = { '': 'Gasbag: launch a coin, watch it float', launch: 'Launch a coin · Gasbag', pocket: 'Your pocket · Gasbag', rules: 'Rules · Gasbag' }[page] || 'Gasbag'; document.body.dataset.page = page || 'home'; shell();
  if (page === 'rules') { rules($main, { arg, isLive, cfg, both, usdOf, seg, onSeg }); if (!arg) scrollTo({ top: 0, behavior: 'instant' }); return; } scrollTo({ top: 0, behavior: 'instant' });
  if (page === 'owner') return ownerPage();
  if (!booted) { $main.innerHTML = h`<section class="wrap page wait">${logo}<h1>${bootError ? 'The sky will not load' : 'Reading the sky'}</h1><p>${bootError || 'Fetching coins from Solana.'}</p>${bootError ? h`<button class="pill ink" id="again">Try again</button>` : ''}</section>`.s; $('#again')?.addEventListener('click', boot); return; }
  if (page === '') return home(); if (page === 'coin') return coinPage(arg); if (page === 'launch') return launchPage(); if (page === 'pocket') return pocketPage();
  $main.innerHTML = h`<section class="wrap page"><h1>Nothing here</h1><p>That page does not exist.</p><a class="pill ink" href="#/">Back to the sky</a></section>`.s;
}
async function boot() { bootError = ''; route(); try { await store.ready(); booted = true; topPrices().then(() => { if (view === '') drawBoard(); onEvent({ type: 'price' }); }); } catch (e) { bootError = e.message; } route(); }
document.documentElement.classList.toggle('still', paused);
$('.skip').onclick = e => { e.preventDefault(); $main.focus(); };
addEventListener('hashchange', () => { route(); $main.focus({ preventScroll: true }); });
isLive ? boot() : route();
const solid = () => $('#top').classList.toggle('solid', scrollY > (($('.hero')?.offsetHeight || 0) - 90)); addEventListener('scroll', solid, { passive: true });
async function topPrices() {
  const ids = coins().filter(c => c.graduated).map(c => c.id); if (!isLive || !ids.length || !usd || cfg.network !== 'mainnet') return;
  for (let i = 0; i < ids.length; i += 50) { try { const j = await (await fetch('https://lite-api.jup.ag/price/v3?ids=' + ids.slice(i, i + 50).join(','))).json(); for (const id in j) if (j[id]?.usdPrice > 0) market.set(id, j[id].usdPrice * curve.SUPPLY / usd); } catch { /* shows a dash until the next try */ } } cached = null;
}
async function price() { for (const [u, f] of [['https://lite-api.jup.ag/price/v3?ids=So11111111111111111111111111111111111111112', j => Object.values(j)[0].usdPrice], ['https://api.coingecko.com/api/v3/simple/price?ids=solana&vs_currencies=usd', j => j.solana.usd]]) { try { const n = f(await (await fetch(u, { signal: AbortSignal.timeout(6000) })).json()); if (n > 0) { const first = !usd; usd = n; await topPrices(); if (first && view === '' && booted) { drawBoard(); $('#pool')?.dispatchEvent(new Event('input')); } onEvent({ type: 'price' }); return; } } catch { /* next source; without a price everything shows in SOL */ } } }
price(); setInterval(() => !document.hidden && price(), 90000);
