// Finds browser wallets (Phantom, Solflare, Backpack and others) through the
// shared Wallet Standard, so no wallet library is needed.
const found = new Map();
const add = w => { if (w?.features?.['standard:connect'] && w.chains?.some(c => c.startsWith('solana:'))) found.set(w.name, w); };
const api = { register: (...ws) => { ws.forEach(add); return () => {}; } };
addEventListener('wallet-standard:register-wallet', e => { try { e.detail(api); } catch { /* ignore a broken wallet */ } });
dispatchEvent(new CustomEvent('wallet-standard:app-ready', { detail: api }));
export const wallets = () => [...found.values()].filter(w => w.features['solana:signTransaction']);
