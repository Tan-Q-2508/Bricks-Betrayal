import '@fontsource/grenze/latin-600.css'; import '@fontsource/grenze/latin-700.css'; import '@fontsource/grenze/latin-800.css';
import '@fontsource/alegreya-sans/latin-500.css'; import '@fontsource/alegreya-sans/latin-700.css'; import '@fontsource/alegreya-sans/latin-800.css';
import './style.css'; import './skins.css';
import { render } from 'preact';
import { useEffect, useLayoutEffect } from 'preact/hooks';
import { auto, build, cancelSpot, spotNow } from './act';
import { board, onState, skip } from './director';
import { nextLook, tone, wearLook } from './look';
import { doing, onRoom } from './net';
import { play } from './sound';
import { READ, S, isHost, keep, open, set, shutSheet, useStore } from './store';
import { Sprite } from './icons';
import { TipHost } from './ui/bits';
import { Game, press } from './ui/game';
import { Home } from './ui/home';
import { Lobby } from './ui/lobby';
import { MapPicker } from './ui/maps';
import { Options } from './ui/sheets';
import { Rules } from './ui/rules';

let scene: typeof import('./scene') | null = null, lock: any = null; tone();
onRoom((full, s, me) => { onState(full, s, me); auto(); });
const TELL: Record<string, string> = { trade: 'trade', well: 'well', pacts: 'pacts', build: 'build' };
/** Tells the stylesheet how tall the moving parts are, so panels never cover each other. */
function sizes() { const R = document.documentElement.style, h = innerHeight, box = (q: string) => document.querySelector(q)?.getBoundingClientRect(), put = (k: string, v: number) => { const x = `${Math.round(v)}px`; if (R.getPropertyValue(k) !== x) R.setProperty(k, x); }; const d = box('.dock'), t = box('.head'); put('--dockh', d ? h - d.top : 0); put('--headh', t ? t.bottom + 8 : 64); const p = box('.players'); put('--plh', p ? p.bottom : 160); }
function App() {
  useStore(); const game = S.screen === 'game';
  useLayoutEffect(sizes); useEffect(() => { void wearLook(); scene?.refresh(); auto(); });
  useEffect(() => { if (game && S.g && S.me >= 0 && !S.mode) doing(TELL[S.sheet] ?? ''); }, [S.sheet, game, S.mode]);
  useEffect(() => { document.documentElement.dataset.screen = S.screen; if (game) { (navigator as any).wakeLock?.request('screen').then((l: any) => { lock = l; }, () => {}); } else { lock?.release?.().catch?.(() => {}); lock = null; } }, [game, S.screen]);
  const mine = game && !!S.live && !S.room?.paused && S.live.phase !== 'over' && S.live.turn === S.me && S.live.phase !== 'setup'; useEffect(() => { document.title = mine && document.hidden ? 'Your turn! Bricks & Betrayal' : 'Bricks & Betrayal'; }, [mine]);
  return <><Sprite />{S.gone && S.screen !== 'home' && <Gone />}{S.screen === 'home' ? <Home /> : S.screen === 'lobby' ? <Lobby /> : <Game />}{!game && S.sheet === 'maps' && S.room && <MapPicker />}{!game && S.sheet === 'rules' && <Rules close={shutSheet} />}{!game && S.sheet === 'options' && <Options />}
    <div class="toasts" role="status" aria-live="polite">{S.toasts.map((t) => <div class={`toast${t.bad ? ' bad' : ''}`} key={t.id}>{t.text}</div>)}</div><TipHost /></>;
}
const Gone = () => <section class="away box" role="alertdialog"><h2>{S.gone}</h2><button type="button" class="btn main big" onClick={() => { location.hash = S.code ? `#${S.code}` : ''; set({ screen: 'home', room: null, g: null, live: null, sheet: '' }); }}>Back to the start</button></section>;

addEventListener('keydown', (e) => {
  const el = e.target as HTMLElement; if (e.metaKey || e.ctrlKey || e.altKey || /INPUT|TEXTAREA/.test(el.tagName)) return; const k = e.key.toLowerCase();
  if (k === 'escape') { if (S.sheet) shutSheet(); else if (S.mode) cancelSpot(); else if (S.tile >= 0) set({ tile: -1 }); return; } if (k === 'v' && !e.repeat) { play('tap'); nextLook(); return; } if (S.screen !== 'game') return;
  const b = board(), way = ({ arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] } as Record<string, [number, number]>)[k]; if (b && (way || '+=-_0'.includes(k))) { if (el.closest('.scroll,[role=radiogroup]') && way) return; e.preventDefault(); if (way) b.ctl.push(...way); else if (k === '0') void b.home(); else b.nearer('+='.includes(k) ? 0.75 : 1.34); return; }
  const s = ({ b: 'build', t: 'trade', w: 'well', p: 'pacts', l: 'log', m: 'about', h: 'rules', o: 'options' } as Record<string, string>)[k]; if (s && (READ.has(s) || (S.me >= 0 && !S.mode && !spotNow()))) { play('tap'); if (S.sheet === s) shutSheet(); else open(s); return; } if (S.me < 0) return;
  if (k === ' ' || k === 'enter') { if (el.closest('button') && !el.closest('.hand')) return; e.preventDefault(); if (e.repeat) return; if (S.playing) { skip(); return; } press(e); return; }
  if (S.mode || spotNow()) return; const n = '12345'.indexOf(k); if (n >= 0) { const w = (['trail', 'lane', 'camp', 'town', 'hold'] as const)[n]; build(w); }
});
addEventListener('resize', () => { sizes(); scene?.refresh(); }); addEventListener('hashchange', () => { if (S.screen === 'home') set({}); });
document.addEventListener('visibilitychange', () => { if (document.hidden && S.screen !== 'home') keep('bb.at', String(Date.now())); if (!document.hidden) { document.title = 'Bricks & Betrayal'; if (S.screen === 'game') (navigator as any).wakeLock?.request('screen').then((l: any) => { lock = l; }, () => {}); } });
/* The first picture already wears the look, unless fetching it takes too long. The island starts after it: that keeps a slow device busy for a while. */
const up = Promise.race([wearLook(), new Promise((r) => setTimeout(r, 900))]).then(() => { const app = document.getElementById('app')!; app.textContent = ''; render(<App />, app); return new Promise((r) => { requestAnimationFrame(r); setTimeout(r, 100); }); }); void isHost;
if (import.meta.env.MODE === 'test') void import('./testing').then((m) => m.expose());
/** The island comes as a file of its own. When that doesn't arrive (a weak line, or a new version going online this very moment), the page asks again, then starts afresh, and only then gives up. The seat is kept. */
const island = () => import('./scene'), wait = (ms: number) => new Promise((r) => setTimeout(r, ms)), tries = (n?: number) => { try { if (n !== undefined) sessionStorage.setItem('bb.again', String(n)); return Number(sessionStorage.getItem('bb.again') ?? 0); } catch { return 9; } };
void island().catch(() => wait(1500).then(island)).then(async (m) => { await up; scene = m; await m.mount(); tries(0); set({}); }, async () => {
  const n = tries(); if (n < 3) { tries(n + 1); await wait(2000 * n); if (S.screen !== 'home') keep('bb.at', String(Date.now())); location.reload(); return; }
  tries(0); await up; set({ gone: 'The island didn\'t arrive. Check your connection, then open the page again.' });
});
