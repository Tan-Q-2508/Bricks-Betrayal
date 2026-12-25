// A test bench: renders any map without a server. Open /lab.html?map=ember-1
import '@fontsource/grenze/800.css';
import { DEFAULTS } from '../engine/defs';
import * as G from '../engine/game';
import { autoMove, botMove } from '../engine/bot';
import { mapById } from '../engine/maps';
import { publicGame } from '../engine/view';
import { Board } from './board/board';
import * as L from './board/land';
const q = new URLSearchParams(location.search), m = mapById(q.get('map') ?? 'olympus-1')!, n = Number(q.get('n') ?? m.max);
await document.fonts.load('800 80px Grenze').catch(() => 0);
const g = G.newGame('lab', Number(q.get('seed') ?? 4), { ...DEFAULTS, map: m.id, creatures: 'many', acts: 'cruel', mods: (q.get('mods') ?? '').split(',').filter(Boolean) }, Array.from({ length: n }, (_, k) => ({ name: 'P' + k, color: k, bot: true, team: k })));
/** Plays bot moves until `stop` says so. */
const play = (steps: number, stop: () => boolean = () => false) => { for (let i = 0; i < steps && g.phase !== 'over' && !stop(); i++) for (let p = 0; p < n; p++) { const a = botMove(g, p) ?? autoMove(g, p); if (a) { G.act(g, p, a); break; } } };
play(Number(q.get('steps') ?? 260));
const b = new Board(document.getElementById('app')!); if (q.has('hq')) b.setQuality('high'); b.sync(publicGame(g) as any); Object.assign(window, { b, g, G, L, play, pub: () => JSON.parse(JSON.stringify(publicGame(g))), ready: true, resync: () => b.sync(publicGame(g) as any) });
