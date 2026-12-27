// Small helpers shared by every page.
export class Html { constructor(s) { this.s = s; } toString() { return this.s; } }
const esc = v => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const put = v => v == null ? '' : v instanceof Html ? v.s : Array.isArray(v) ? v.map(put).join('') : esc(v);
export const h = (t, ...v) => new Html(t.reduce((a, s, i) => a + s + (i < v.length ? put(v[i]) : ''), ''));
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];

const P = {
  balloon: 'M12 2.500c-4.400 0-7.500 3-7.500 7 0 3.300 2.200 5.800 4.300 7.500h6.400c2.100-1.700 4.300-4.200 4.300-7.500 0-4-3.100-7-7.500-7ZM9.800 19.500h4.400v2H9.800z',
  up: 'M12 20V5M5.500 11.500 12 5l6.500 6.500', pocket: 'M4 7.500h14.500a1.500 1.500 0 0 1 1.500 1.500v9a1.500 1.500 0 0 1-1.500 1.500h-13A1.500 1.500 0 0 1 4 18V6.500A1.500 1.500 0 0 1 5.500 5H17M16 13.500h.01',
  book: 'M5 4.500h10.500A3.500 3.500 0 0 1 19 8v11.500H8A3 3 0 0 1 5 16.500zM5 16.500a3 3 0 0 1 3-3h11', star: 'm12 3.500 2.600 5.400 5.900.8-4.300 4.100 1 5.900-5.200-2.800-5.200 2.800 1-5.900L3.500 9.700l5.900-.8z',
  copy: 'M9 9h10v10H9zM5 15V5h10', check: 'm5 12.500 4.500 4.500L19 7.500', pause: 'M9 6v12M15 6v12', play: 'M8 5.500v13l10.500-6.500z', search: 'M10.500 17a6.500 6.500 0 1 0 0-13 6.500 6.500 0 0 0 0 13ZM15.500 15.500 20 20',
  x: 'M6 6l12 12M18 6 6 18', out: 'M8 16 17 7M9.500 7H17v7.500', warn: 'M12 4 2.800 20h18.400zM12 10v4.500M12 17.300v.01', swap: 'M8 4v15M4.500 15.500 8 19l3.500-3.500M16 20V5M12.500 8.500 16 5l3.500 3.500', picture: 'M4 5h16v14H4zM4 16l4.500-4.500L13 16l2.500-2.500L20 18M15 9h.01',
};
export const icon = n => new Html(`<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${P[n]}"/></svg>`);
export const logo = new Html('<svg viewBox="0 0 64 64" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="M32 2C17.600 2 7 12.400 7 25.600c0 8.200 4.300 14.700 9.700 19.700C19.300 47.700 21.500 49 24 49h16c2.500 0 4.700-1.300 7.300-3.700C52.700 40.300 57 33.800 57 25.600 57 12.400 46.400 2 32 2ZM17.500 23.500h29c1.400 0 2.500 1.200 2.300 2.600C47.600 34.300 40.700 40 32 40s-15.600-5.700-16.800-13.900c-.2-1.400.9-2.600 2.300-2.600Z"/><path fill="currentColor" d="M23.500 53h17l-1.500 7.200A2.300 2.300 0 0 1 36.700 62h-9.400a2.300 2.300 0 0 1-2.300-1.800L23.500 53Z"/></svg>');

const f0 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
export const num = n => n >= 1e9 ? (n / 1e9).toFixed(2).replace(/\.?0+$/, '') + 'B' : n >= 1e6 ? (n / 1e6).toFixed(n >= 1e8 ? 0 : 1).replace(/\.0$/, '') + 'M' : n >= 1e4 ? (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'K' : n >= 100 ? f0.format(n) : n >= 1 ? String(+n.toFixed(2)) : String(+n.toPrecision(2));
export const sol = n => n === 0 ? '0' : n < .0001 ? '<0.0001' : n >= 100 ? f0.format(n) : n >= 10 ? n.toFixed(1).replace(/\.0$/, '') : n >= 1 ? n.toFixed(2).replace(/\.00$/, '') : n.toFixed(4).replace(/0+$/, '').replace(/\.$/, '');
export const money = n => '$' + (n >= 1e6 ? (n / 1e6).toFixed(2) + 'M' : n >= 1e4 ? (n / 1e3).toFixed(1) + 'K' : n >= 1e3 ? f0.format(n) : n.toFixed(2));
export const pct = (n, d = 0) => (n > 0 && n * 100 < 10 ** -d ? '<' + 10 ** -d : (n * 100).toFixed(d)) + '%';
export const ago = t => { const s = Math.max(0, (Date.now() - t) / 1000); return s < 60 ? Math.floor(s) + ' s' : s < 3600 ? Math.floor(s / 60) + ' min' : s < 86400 ? Math.floor(s / 3600) + ' h' : Math.floor(s / 86400) + ' d'; };
export const short = a => a.slice(0, 4) + '…' + a.slice(-4);

export function toast(msg, kind = '') { const t = document.createElement('div'); t.className = 'toast ' + kind; t.textContent = msg; $('#toasts').append(t); setTimeout(() => t.classList.add('bye'), kind === 'bad' ? 6000 : 3600); setTimeout(() => t.remove(), kind === 'bad' ? 6400 : 4000); }
export async function copy(text, btn) { try { await navigator.clipboard.writeText(text); } catch { const a = document.createElement('textarea'); a.value = text; document.body.append(a); a.select(); try { document.execCommand('copy'); } catch { /* shown below */ } a.remove(); } if (btn) { const o = btn.innerHTML; btn.innerHTML = icon('check').s + '<span>Copied</span>'; setTimeout(() => { btn.innerHTML = o; }, 1400); } else toast('Copied'); }
export function dialog(content) { const d = $('#dialog'); d.innerHTML = h`<button class="round close" aria-label="Close">${icon('x')}</button>${content}`.s; $('.close', d).onclick = () => d.close(); d.onclick = e => { if (e.target === d) d.close(); }; if (!d.open) d.showModal(); return d; }
export const store = { get(k, d) { try { const v = localStorage.getItem('gasbag-' + k); return v == null ? d : JSON.parse(v); } catch { return d; } }, set(k, v) { try { localStorage.setItem('gasbag-' + k, JSON.stringify(v)); } catch { /* not saved */ } } };
