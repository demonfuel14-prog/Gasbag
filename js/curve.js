// Price curve. Same numbers as the on-chain settings made by the owner page:
// one constant-product segment from START_CAP to TOP_CAP (both in SOL).
export const SUPPLY = 1e9;
export const START_CAP = 28;
export const TOP_CAP = 400;
export const FEE = 0.01;
export const OPEN_FEE = 0.20;      // fee in the first second
export const OPEN_SECONDS = 60;    // falls in a straight line to FEE
export const METEORA_CUT = 0.20;   // Meteora keeps a fifth of every fee
export const CREATOR_CUT = 0.50;   // creator's part of what is left
export const CREW_CUT = 0.75;      // the same, for launches at the crew rate

const a = Math.sqrt(START_CAP / SUPPLY);
const b = Math.sqrt(TOP_CAP / SUPPLY);
export const L = SUPPLY / ((1 / a - 1 / b) + (b - a) / (b * b));
export const RAISE = L * (b - a);           // SOL in the curve when a coin reaches the top
export const ON_CURVE = L * (1 / a - 1 / b); // coins sold by then

const rootAt = sol => a + Math.max(0, Math.min(sol, RAISE)) / L;
export const priceAt = sol => rootAt(sol) ** 2;
export const capAt = sol => priceAt(sol) * SUPPLY;
export const soldAt = sol => L * (1 / a - 1 / rootAt(sol));
export const solForCap = cap => (Math.sqrt(cap / SUPPLY) - a) * L;
export const altitude = sol => Math.max(0, Math.min(1, sol / RAISE));

export function feeAt(ageSeconds) {
  if (ageSeconds >= OPEN_SECONDS) return FEE;
  return OPEN_FEE - (OPEN_FEE - FEE) * Math.max(0, ageSeconds) / OPEN_SECONDS;
}

// Buy with `sol`. If it would go past the top, only what fits is used.
export function buy(pool, sol, fee = FEE) {
  const room = RAISE - pool;
  let net = sol * (1 - fee), used = sol;
  if (net > room) { net = room; used = room / (1 - fee); }
  const coins = soldAt(pool + net) - soldAt(pool);
  return { coins, used, fee: used - net, pool: pool + net };
}

// Sell `coins`. Fees come out of the SOL received.
export function sell(pool, coins, fee = FEE) {
  const root = rootAt(pool);
  const next = Math.max(a, 1 / (1 / root + Math.max(0, coins) / L));
  const gross = L * (root - next);
  return { sol: gross * (1 - fee), fee: gross * fee, pool: Math.max(0, pool - gross) };
}

export function split(fee, crew = false) {
  const meteora = fee * METEORA_CUT, rest = fee - meteora;
  const creator = rest * (crew ? CREW_CUT : CREATOR_CUT);
  return { meteora, creator, gasbag: rest - creator };
}

// What happens to the price if one wallet sells everything it holds.
export function dropIfSold(pool, coins) {
  if (!(coins > 0) || !(pool > 0)) return 0;
  return 1 - priceAt(sell(pool, coins, 0).pool) / priceAt(pool);
}

// The most a holder gets if every other buyer sells first: only their own
// coins are left on the curve.
export function lastOut(coins, fee = FEE) {
  if (!(coins > 0)) return 0;
  const root = 1 / (1 / a - Math.min(coins, ON_CURVE) / L);
  return L * (root - a) * (1 - fee);
}
