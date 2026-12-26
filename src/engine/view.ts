// What each player is allowed to know. Everything that leaves the server goes through here.
import { isWater } from './hex';
import { none, sum } from './defs';
import { shown, signText, tw } from './game';
import type { Game, GEvent, Tile } from './types';

/** The part everyone sees, built field by field so new secrets stay secret by default. */
export function publicGame(g: Game) {
  const over = g.phase === 'over', open = over || tw(g, 'open') || g.law === 'glass';
  return {
    id: g.id, map: g.map, realm: g.realm, set: g.set, layoutV: g.layoutV, harbours: g.blind ? [] : g.harbours, builds: g.builds, roads: g.roads, creatures: g.creatures, witch: g.witch,
    tiles: g.tiles.map((t) => (g.blind ? veiled(t) : shown(t))),
    players: g.players.map((P) => ({ name: P.name, color: P.color, bot: P.bot, conn: P.conn, team: P.team, hand: open ? P.hand : none(), n: sum(P.hand), cards: over ? P.cards : [], nc: P.cards.length, grit: P.grit, free: P.free, hunts: P.hunts, ambition: over ? P.ambition : null, grudges: P.grudges, muted: P.muted, fogged: P.fogged, cheapTown: P.cheapTown, kitsune: P.kitsune, allBrace: P.allBrace, perks: P.perks, bonus: P.bonus, deal: P.deal, st: P.st })),
    round: g.round, turn: g.turn, turnNo: g.turnNo, phase: g.phase, setup: g.setup, pend: g.pend.map((x) => (x.k === 'wellpick' || x.k === 'perk' ? { k: x.k, p: x.p, opts: [] } : x)), offers: g.offers, pacts: g.pacts.filter((x) => x.on),
    dice: g.dice, usedCard: g.usedCard, doubled: g.doubled, acted: g.acted, oneToTwo: g.oneToTwo, sky: g.sky, skyTiles: g.skyTiles, omen: signText(g), sign: g.sign, warn: g.warn ? { tiles: g.warn.tiles } : null, tide: g.tide, isNight: g.isNight, wind: g.wind,
    titles: g.titles, cairn: g.cairn, final: g.final, winner: g.winner, reason: g.reason, ruin: g.ruin, ruinMax: g.ruinMax, calms: g.calms, goal: g.goal, traitor: over || g.exposed ? g.traitor : -1, exposed: g.exposed, accuse: g.accuse ? { by: g.accuse.by, who: g.accuse.who, votes: {} } : null, accused: g.accused,
    blind: g.blind, again: g.again, law: g.law, lot: g.lot, crown: g.crown, firsts: g.firsts, raid: g.raid, secrets: g.honours.length,
  };
}
/** Before a blind landing people see the coast, the walls and the volcanoes, and nothing else. */
const veiled = (t: Tile): Tile => ({ id: t.id, q: t.q, r: t.r, t: isWater(t.t) ? 'O' : 'BVI'.includes(t.t) ? t.t : '?', n: 0, plate: 0, ...('OFBVI'.includes(t.t) ? {} : { fog: true }) });
export const publicEvents = (g: Game, since = 0): GEvent[] => g.ev.filter((e) => e.id > since && !e.only);
/** The part only one player sees. */
export function privateGame(g: Game, p: number, since = 0) {
  if (p < 0) return { i: -1, ev: [] as GEvent[] }; const P = g.players[p], w = g.pend.find((x) => x.k === 'wellpick' && x.p === p) as any, pk = g.pend.find((x) => x.k === 'peek' && x.p === p) as any, pw = g.pend.find((x) => x.k === 'perk' && x.p === p) as any;
  return { i: p, hand: P.hand, cards: P.cards, ambition: P.ambition, traitor: g.traitor === p, whisper: g.traitor === p ? g.whisper : 0, opts: w?.opts ?? null, perk: pw?.opts ?? null, peek: pk ? g.players[pk.from].hand : null, asked: g.pacts.filter((x) => !x.on && (x.a === p || x.b === p)), ev: g.ev.filter((e) => e.id > since && e.only?.includes(p)) };
}
export type PublicGame = ReturnType<typeof publicGame>; export type PrivateGame = ReturnType<typeof privateGame> & { hand?: number[]; /** only for someone coming back: the last event they saw */ from?: number };
