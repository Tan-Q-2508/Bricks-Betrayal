// The three looks of the game. Everyone picks their own on their own device; the room never hears about it.
import { S, bump, setOpt, toast } from './store';
export const LOOKS = [
  { id: 'model', n: 'Model', x: 'A small model island in daylight.', sea: '#0b3f49' },
  { id: 'comic', n: 'Comic', x: 'A printed comic: ink lines, dots, bold colours and big sound words.', sea: '#0f0a3a' },
  { id: 'paint', n: 'Painted', x: 'A painting at dusk: broad brush strokes, neon edges and light on the water.', sea: '#150836' },
] as const;
export type LookId = (typeof LOOKS)[number]['id'];
const TYPE = ['', '80px SevenC, Bangers', '80px SevenP, Knewave'], now = () => Math.max(0, LOOKS.findIndex((l) => l.id === S.opts.look));
let wanted = -1;
/** The page's own colour, before anything is drawn. */
export function tone(n = now()) { document.documentElement.dataset.look = LOOKS[n].id; document.querySelector('meta[name=theme-color]')?.setAttribute('content', LOOKS[n].sea); }
/** Puts the picked look on. Its lettering and brushes are fetched first (only by those who pick it), so nothing is ever drawn half dressed. */
export async function wearLook() {
  const n = now(); if (n === wanted) return; wanted = n;
  try { if (n === 2) await (await import('./brush')).brushes(); } catch { if (n !== wanted) return; wanted = -1; toast('That look did not load. Check your connection and try again.', true); setOpt({ look: LOOKS[S.look].id }); return; }
  if (n !== wanted) return; if (TYPE[n]) await document.fonts.load(TYPE[n], 'A7').catch(() => 0); if (n !== wanted) return; tone(n); S.look = n; bump();
}
/** The next look, for the V key. */
export function nextLook() { const l = LOOKS[(now() + 1) % LOOKS.length]; setOpt({ look: l.id }); toast(`Look: ${l.n}`, false, 1400); }
