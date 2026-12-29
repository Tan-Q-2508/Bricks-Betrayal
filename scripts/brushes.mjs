// Paints the panels of the painted look: patches of broad strokes with ragged ends and a little glow, saved as src/client/brush/*.webp.
// The stylesheet stretches them to any size. Only needed again when their colours or shapes should change.
//   node scripts/brushes.mjs        (needs Playwright with Chromium on this computer)
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
const { chromium } = createRequire(`${process.env.PLAYWRIGHT ?? execSync('npm root -g').toString().trim()}/x.js`)('playwright');

/** Runs in the page. `m` is the clear edge around the paint: the ragged ends and the glow live there. `lines` are thin strokes of light along the top and the bottom. */
async function patch([seed, w, h, m, thick, cols, lines, shine, steps = 32]) {
  let sd = seed * 7919 + 13; const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; }, rr = (a, b) => a + rnd() * (b - a);
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), k = thick / 26;
  const stroke = (y, t, x0, x1, col, al) => { const sag = rr(-3, 3) * k, ph = rnd() * 9; g.fillStyle = col; for (let i = 0; i < t; i++) { const e = rr(-7, 7) * k + Math.sin(i * 0.55 / k + ph) * 6 * k, a = x0 + e, b = x1 + rr(-9, 9) * k - e * 0.6; g.globalAlpha = al * rr(0.84, 1); g.beginPath(); g.moveTo(a, y + i); g.quadraticCurveTo((a + b) / 2, y + i + sag, b, y + i + 0.4); g.lineTo(b, y + i + 1.8); g.quadraticCurveTo((a + b) / 2, y + i + 1.8 + sag, a, y + i + 1.6); g.fill(); } g.globalAlpha = 1; };
  g.fillStyle = cols[0]; g.fillRect(m * 1.6, m * 1.3, w - m * 3.2, h - m * 2.6);
  for (let l = 0; l < 2; l++) for (let y = m * 0.8; y < h - m * 0.8 - thick * 0.8; y += thick * rr(0.52, 0.76)) stroke(y, Math.min(thick * rr(0.8, 1.15), h - m * 0.75 - y), m + rr(-5, 5) * k, w - m + rr(-5, 5) * k, cols[Math.floor(rnd() * cols.length)], l ? 0.55 : 0.98);
  lines.forEach((x, i) => { const low = i % 2, t = 5.5 * k; stroke(low ? h - m * 0.86 - t : m * 0.8, t, low ? w * rr(0.36, 0.52) : m, low ? w - m : w * rr(0.5, 0.7), x, 0.96); });
  let out = c, o = g; if (shine) { out = document.createElement('canvas'); out.width = w; out.height = h; o = out.getContext('2d'); o.shadowColor = shine; o.shadowBlur = m * 0.8; o.drawImage(c, 0, 0); }
  const d = o.getImageData(0, 0, w, h); for (let i = 3; i < d.data.length; i += 4) d.data[i] = Math.round((d.data[i] / 255) * steps) / steps * 255; o.putImageData(d, 0, 0); // so few steps of see-through are plenty, and halve the file
  const blob = await new Promise((r) => out.toBlob(r, 'image/webp', 0.76)); return btoa(Array.from(new Uint8Array(await blob.arrayBuffer()), (x) => String.fromCharCode(x)).join(''));
}
const PINK = '#ff3f9e', CYAN = '#2fd0ff', ALL = {
  b0: [3, 420, 200, 14, 26, ['#fff'], [], '', 12], // the shape alone, for the resource cards; small enough to travel inside the stylesheet
  b1: [9, 420, 200, 20, 26, ['#1b0b42', '#210e50', '#160937', '#28115c'], [PINK, CYAN], 'rgba(255,63,158,.5)'],
  b2: [12, 420, 200, 20, 26, ['#ff9f6b', '#ff8a78', '#ffb067', '#ff7d86'], [PINK, '#ffe0a0'], 'rgba(255,120,110,.55)'],
  b3: [21, 900, 680, 40, 52, ['#1b0b42', '#200d4c', '#170939', '#251055'], [PINK, CYAN], 'rgba(255,63,158,.42)'],
  b4: [15, 420, 200, 20, 26, ['#fff1de', '#ffe9d4', '#fff7ea'], [], 'rgba(20,4,50,.6)'],
  b5: [18, 420, 200, 20, 26, ['#4c0f34', '#5a1238', '#420c30'], ['#ff5a5a', '#ff9f6b'], 'rgba(255,80,90,.5)'],
};
const dir = new URL('../src/client/brush/', import.meta.url), b = await chromium.launch(), p = await b.newPage(); mkdirSync(dir, { recursive: true }); let sum = 0;
for (const [name, how] of Object.entries(ALL)) { const file = Buffer.from(await p.evaluate(patch, how), 'base64'); writeFileSync(new URL(`${name}.webp`, dir), file); sum += file.length; console.log(name, file.length); }
console.log('together', sum); await b.close();
