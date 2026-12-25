// A test bench: renders any map without a server. Open /lab.html?map=ember-1
import '@fontsource/grenze/800.css';
import { DEFAULTS } from '../engine/defs';
import * as G from '../engine/game';
import { autoMove, botMove } from '../engine/bot';
import { mapById } from '../engine/maps';
import { publicGame } from '../engine/view';
import { Board } from './board/board';
const q = new URLSearchParams(location.search), m = mapById(q.get('map') ?? 'olympus-1')!, n = Number(q.get('n') ?? m.max);
await document.fonts.load('800 80px Grenze').catch(() => 0);
const g = G.newGame('lab', Number(q.get('seed') ?? 4), { ...DEFAULTS, map: m.id, creatures: 'many', acts: 'cruel', mods: (q.get('mods') ?? '').split(',').filter(Boolean) }, Array.from({ length: n }, (_, k) => ({ name: 'P' + k, color: k, bot: true, team: k })));
const steps = Number(q.get('steps') ?? 260); for (let i = 0; i < steps && g.phase !== 'over'; i++) for (let p = 0; p < n; p++) { const a = botMove(g, p) ?? autoMove(g, p); if (a) { G.act(g, p, a); break; } }
const b = new Board(document.getElementById('app')!); if (q.has('hq')) b.setQuality('high'); b.sync(publicGame(g) as any); Object.assign(window, { b, g, G, ready: true, resync: () => b.sync(publicGame(g) as any) });
