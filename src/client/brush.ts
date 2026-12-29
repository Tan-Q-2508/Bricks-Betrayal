// Panels for the painted look: patches of broad strokes with ragged ends and a little glow. Each is drawn once and then stretched to any size by the stylesheet.
let sd = 1; const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; }, rr = (a: number, b: number) => a + rnd() * (b - a);
/** `m` is the clear edge around the paint: the ragged ends and the glow live there. `lines` are thin strokes of light along the top and the bottom. */
function patch(name: string, seed: number, w: number, h: number, m: number, thick: number, cols: string[], lines: string[] = [], shine = '') {
  sd = seed * 7919 + 13; const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d')!, k = thick / 26;
  const stroke = (y: number, t: number, x0: number, x1: number, col: string, al: number) => { const sag = rr(-3, 3) * k, ph = rnd() * 9; g.fillStyle = col; for (let i = 0; i < t; i++) { const e = rr(-7, 7) * k + Math.sin(i * 0.55 / k + ph) * 6 * k, a = x0 + e, b = x1 + rr(-9, 9) * k - e * 0.6; g.globalAlpha = al * rr(0.84, 1); g.beginPath(); g.moveTo(a, y + i); g.quadraticCurveTo((a + b) / 2, y + i + sag, b, y + i + 0.4); g.lineTo(b, y + i + 1.8); g.quadraticCurveTo((a + b) / 2, y + i + 1.8 + sag, a, y + i + 1.8); g.fill(); } };
  g.fillStyle = cols[0]; g.fillRect(m * 1.6, m * 1.3, w - m * 3.2, h - m * 2.6);
  for (let l = 0; l < 2; l++) for (let y = m * 0.8; y < h - m * 0.8 - thick * 0.8; y += thick * rr(0.52, 0.76)) stroke(y, Math.min(thick * rr(0.8, 1.15), h - m * 0.75 - y), m + rr(-5, 5) * k, w - m + rr(-5, 5) * k, cols[Math.floor(rnd() * cols.length)], l ? 0.55 : 0.98);
  lines.forEach((x, i) => { const low = i % 2, t = 5.5 * k; stroke(low ? h - m * 0.86 - t : m * 0.8, t, low ? w * rr(0.36, 0.52) : m, low ? w - m : w * rr(0.5, 0.7), x, 0.96); });
  let out = c; if (shine) { out = document.createElement('canvas'); out.width = w; out.height = h; const o = out.getContext('2d')!; o.shadowColor = shine; o.shadowBlur = m * 0.8; o.drawImage(c, 0, 0); }
  return new Promise<void>((done) => out.toBlob((b) => { if (b) document.documentElement.style.setProperty(name, `url(${URL.createObjectURL(b)})`); done(); }));
}
let made: Promise<unknown> | null = null;
export const brushes = () => (made ??= Promise.all([
  patch('--b0', 3, 420, 200, 14, 26, ['#fff']),
  patch('--b1', 9, 420, 200, 20, 26, ['#1b0b42', '#210e50', '#160937', '#28115c'], ['#ff3f9e', '#2fd0ff'], 'rgba(255,63,158,.5)'),
  patch('--b2', 12, 420, 200, 20, 26, ['#ff9f6b', '#ff8a78', '#ffb067', '#ff7d86'], ['#ff3f9e', '#ffe0a0'], 'rgba(255,120,110,.55)'),
  patch('--b3', 21, 900, 680, 40, 52, ['#1b0b42', '#200d4c', '#170939', '#251055'], ['#ff3f9e', '#2fd0ff'], 'rgba(255,63,158,.42)'),
  patch('--b4', 15, 420, 200, 20, 26, ['#fff1de', '#ffe9d4', '#fff7ea'], [], 'rgba(20,4,50,.6)'),
  patch('--b5', 18, 420, 200, 20, 26, ['#4c0f34', '#5a1238', '#420c30'], ['#ff5a5a', '#ff9f6b'], 'rgba(255,80,90,.5)'),
]));
