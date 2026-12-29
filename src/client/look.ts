// The three looks of the game. Everyone picks their own on their own device; the room never hears about it.
import b1 from './brush/b1.webp'; import b2 from './brush/b2.webp'; import b3 from './brush/b3.webp'; import b4 from './brush/b4.webp'; import b5 from './brush/b5.webp';
import { S, bump, keep, setOpt, toast } from './store';
export const LOOKS = [
  { id: 'model', n: 'Model', x: 'A small model island in daylight.', sea: '#0b3f49' },
  { id: 'comic', n: 'Comic', x: 'A printed comic: ink lines, dots, bold colours and big sound words.', sea: '#0f0a3a' },
  { id: 'paint', n: 'Painted', x: 'A painting at dusk: broad brush strokes, neon edges and light on the water.', sea: '#150836' },
] as const;
export type LookId = (typeof LOOKS)[number]['id'];
/** As the switch lists them: the one everybody starts with comes first. */
export const SHOWN = [LOOKS[2], LOOKS[1], LOOKS[0]];
const TYPE = ['', '80px SevenC, Bangers', '80px SevenP, Knewave'], now = () => Math.max(0, LOOKS.findIndex((l) => l.id === S.opts.look));
let wanted = -1;
/** The page's own colour, before anything is drawn. */
export function tone(n = now()) { document.documentElement.dataset.look = LOOKS[n].id; document.querySelector('meta[name=theme-color]')?.setAttribute('content', LOOKS[n].sea); }
let patches: Promise<unknown> | null = null;
/** The painted panels. Until they are here the stylesheet shows plain ones, so a slow line holds nothing up for long. */
const brushes = () => (patches ??= Promise.all([b1, b2, b3, b4, b5].map((u) => { const i = new Image(); i.src = u; return i.decode(); })).then(() => { document.documentElement.dataset.brush = ''; }, () => { patches = null; }));
/** Puts the look on. Its lettering and brushes come first, so nothing is drawn half dressed. */
export async function wearLook() {
  const n = now(); if (n === wanted) return; wanted = n;
  await Promise.all([n === 2 && Promise.race([brushes(), new Promise((r) => setTimeout(r, 1200))]), TYPE[n] && document.fonts.load(TYPE[n], 'A7').catch(() => 0)]); if (n !== wanted) return; tone(n); S.look = n; bump();
}
/** This player's own choice, remembered on this device. */
export function pickLook(look: LookId) { S.picked = true; keep('bb.look', look); setOpt({ look }); }
/** The next look, for the V key. */
export function nextLook() { const l = SHOWN[(SHOWN.indexOf(LOOKS[now()]) + 1) % SHOWN.length]; pickLook(l.id); toast(`Look: ${l.n}`, false, 1400); }
/** For a device that can't draw the first look smoothly, not even at its softest. Whoever picked a look keeps it. */
export function tooHeavy() { if (S.picked || S.opts.look === 'model') return; pickLook('model'); toast('Switched to the Model look, which runs smoother on this device. You can change it in Options.', false, 8000); }
