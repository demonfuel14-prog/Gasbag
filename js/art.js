// Balloon artwork: every coin gets a printed envelope. The same picture is used
// as the 3D texture and for the flat thumbnails.
export const CLOTH = {
  tomato: '#d8412a', marigold: '#f2a81d', ivory: '#fbf1dc', plum: '#4a1f4f', pine: '#1f5a4c',
  sky: '#7fb6c4', rose: '#e88b8b', ink: '#24122b', moss: '#7d9440', rust: '#a34a1f',
};
export const PATTERNS = ['stripe', 'chevron', 'check', 'swirl', 'bands', 'scallop', 'spots', 'star'];
export const W = 512, H = 256, GORES = 16;

export function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13;
  return h >>> 0;
}
const SETS = [
  ['tomato', 'ivory', 'plum'], ['plum', 'marigold', 'ivory'], ['pine', 'ivory', 'tomato'], ['sky', 'ivory', 'plum'],
  ['ivory', 'tomato', 'ink'], ['rose', 'plum', 'ivory'], ['moss', 'ivory', 'rust'], ['ink', 'rose', 'ivory'],
  ['rust', 'sky', 'ivory'], ['ivory', 'pine', 'marigold'], ['tomato', 'sky', 'ivory'], ['pine', 'rose', 'ivory'],
];
export function designFor(seed) {
  const h = hash(seed);
  return { pattern: PATTERNS[h % PATTERNS.length], colors: SETS[(h >>> 5) % SETS.length].slice() };
}

export function paint(canvas, design, image) {
  canvas.width = W; canvas.height = H;
  const c = canvas.getContext('2d');
  const [A, B, C] = design.colors.map(k => CLOTH[k] || k);
  const g = W / GORES;
  c.fillStyle = A; c.fillRect(0, 0, W, H);
  c.fillStyle = B;
  const p = design.pattern;
  if (p === 'stripe') for (let i = 0; i < GORES; i += 2) c.fillRect(i * g, 0, g, H);
  if (p === 'check') for (let i = 0; i < GORES; i++) for (let j = 0; j < 7; j++) if ((i + j) % 2) c.fillRect(i * g, 26 + j * 28, g, 28);
  if (p === 'chevron') for (let j = 0; j < 4; j++) { const y = 40 + j * 48; c.beginPath(); for (let i = 0; i <= GORES; i++) c.lineTo(i * g, y + (i % 2 ? 26 : 0)); for (let i = GORES; i >= 0; i--) c.lineTo(i * g, y + 24 + (i % 2 ? 26 : 0)); c.fill(); }
  if (p === 'swirl') for (let i = -8; i < GORES; i += 4) { c.beginPath(); c.moveTo(i * g, 0); c.lineTo((i + 2) * g, 0); c.lineTo((i + 10) * g, H); c.lineTo((i + 8) * g, H); c.fill(); }
  if (p === 'bands') { c.fillRect(0, 62, W, 34); c.fillRect(0, 132, W, 34); c.fillStyle = C; c.fillRect(0, 96, W, 36); }
  if (p === 'scallop') for (let j = 0; j < 3; j++) { c.fillStyle = j % 2 ? A : B; c.fillRect(0, 0, W, 170 - j * 56); for (let i = 0; i < GORES / 2; i++) { c.beginPath(); c.arc((i * 2 + 1) * g, 170 - j * 56, g, 0, Math.PI); c.fill(); } }
  if (p === 'spots') for (let j = 0; j < 5; j++) for (let i = 0; i < GORES / 2; i++) { c.beginPath(); c.arc((i * 2 + (j % 2 ? 2 : 1)) * g, 36 + j * 38, 15, 0, 7); c.fill(); }
  if (p === 'star') { for (let k = 0; k < 4; k++) { const x = (k + .5) * W / 4; c.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 22 : 54, t = i * Math.PI / 5 - Math.PI / 2; c.lineTo(x + Math.cos(t) * r, 112 + Math.sin(t) * r); } c.fill(); } }
  c.fillStyle = C; c.fillRect(0, 0, W, 16); c.fillRect(0, 226, W, 30);
  if (image) for (const x of [W * .25, W * .75]) {
    c.save(); c.beginPath(); c.arc(x, 112, 72, 0, 7); c.fillStyle = CLOTH.ivory; c.fill();
    c.beginPath(); c.arc(x, 112, 65, 0, 7); c.clip();
    const s = Math.max(130 / image.width, 130 / image.height);
    c.drawImage(image, x - image.width * s / 2, 112 - image.height * s / 2, image.width * s, image.height * s);
    c.restore();
  }
  return canvas;
}

const thumbs = new Map();
// Flat little balloon, drawn from the same artwork.
export function thumb(key, design, image, size = 96) {
  const id = key + '|' + design.pattern + design.colors + (image ? image.src : '') + size;
  if (thumbs.has(id)) return thumbs.get(id);
  const src = paint(document.createElement('canvas'), design, image);
  const out = document.createElement('canvas'); out.width = size; out.height = Math.round(size * 1.3);
  const c = out.getContext('2d'); c.scale(size / 100, size / 100);
  for (let y = 4; y < 100; y++) {
    const v = (y - 4) / 96, w = width(v) * 46;
    // columns bunch up at the edges, like cloth on a round balloon
    for (let i = 0; i < 24; i++) {
      const s0 = i / 24, s1 = (i + 1) / 24, x0 = -Math.cos(s0 * Math.PI) * w, x1 = -Math.cos(s1 * Math.PI) * w;
      c.drawImage(src, (s0 * .5) * W, v * H, W / 48, 2, 50 + x0, y, x1 - x0 + .4, 1.3);
    }
  }
  const sh = c.createLinearGradient(0, 0, 100, 0); sh.addColorStop(0, 'rgba(36,18,43,.34)'); sh.addColorStop(.35, 'rgba(36,18,43,0)'); sh.addColorStop(.62, 'rgba(255,250,235,.16)'); sh.addColorStop(1, 'rgba(36,18,43,.12)');
  c.globalCompositeOperation = 'source-atop'; c.fillStyle = sh; c.fillRect(0, 0, 100, 130);
  c.globalCompositeOperation = 'source-over'; c.strokeStyle = CLOTH.ink; c.lineWidth = 1.6;
  c.beginPath(); c.moveTo(42, 99); c.lineTo(43, 113); c.moveTo(58, 99); c.lineTo(57, 113); c.stroke();
  c.fillStyle = '#8a4f24'; c.beginPath(); c.roundRect(40, 112, 20, 14, 3); c.fill();
  const url = out.toDataURL();
  if (thumbs.size > 400) thumbs.clear();
  thumbs.set(id, url); return url;
}
// half-width of the envelope from top (0) to mouth (1)
export function width(v) {
  const y = 1 - v * 2.35;
  if (y >= 0) return Math.sqrt(Math.max(0, 1 - y * y));
  return .17 + .83 * (1 - Math.pow(Math.min(1, -y / 1.35), 1.9));
}
