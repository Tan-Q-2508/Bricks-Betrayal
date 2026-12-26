export type Hand = number[]; // [timber, clay, stone, grain, fish, venison, glimmer]
export type Mode = 'standard' | 'blitz' | 'long' | 'teams' | 'betrayer' | 'wrath';

export interface Settings {
  mode: Mode;
  acts: 'off' | 'rare' | 'normal' | 'cruel';
  signs: boolean; drift: boolean;
  creatures: 'off' | 'helpers' | 'few' | 'many';
  fairDice: boolean; gentle: boolean; grit: boolean;
  ambitions: boolean;
  pacts: boolean;
  timer: 0 | 45 | 60 | 90 | 120;
  pace: 'relaxed' | 'normal' | 'quick';
  target: number; handLimit: number; starting: 'normal' | 'rich'; quickSetup: boolean; teamSize: 2 | 3;
  map: string; // map id, or 'random'
  realm: string; diff: string; // filters used by random ('' = any)
  reshuffle: boolean;
  mods: string[]; // see mods.ts
}

export interface Tile {
  id: number; q: number; r: number; t: string; n: number; plate: number;
  off?: { until: number; why: string }; rich?: { from: number; to: number };
  fog?: boolean; mark?: boolean; paid?: number; tidal?: boolean; river?: number; slide?: boolean; hole?: number; peak?: boolean;
}
export interface Build { p: number; tile: number; c: number; lv: 1 | 2 | 3; brace?: number; beacon?: number }
export interface Road { p: number; tile: number; e: number; boat: boolean }
export interface Harbour { tile: number; e: number; res: number; inland?: boolean } // res -1 = any resource at 3:1; inland = a caravan stop, not a port
export interface Creature { k: string; tile: number; helper: boolean; sleep: number; paid: { p: number; n: number }[] }
export interface Card { id: number; k: string; turn: number }
export interface Player {
  name: string; color: number; bot: boolean; conn: boolean; team: number;
  hand: Hand; cards: Card[]; grit: number; free: number; hunts: number;
  ambition: { k: string; done: boolean } | null;
  grudges: number[]; muted: number; fogged: number; cheapTown: boolean; kitsune: number; allBrace: number; perks: string[]; bonus: Record<string, number>; deal: number;
  st: { trades: number; partners: number[]; well: number; hits: number; kept: number; betrayed: number; drove: number; gained: number; robbed: number };
}
export interface Offer { id: number; from: number; to: number | null; give: Hand; want: Hand; ans: Record<number, 'yes' | 'no'>; counter: Record<number, { give: Hand; want: Hand }> }
export interface Pact { id: number; k: string; a: number; b: number; give: Hand; want: Hand; until: number; on: boolean }
export type Pending =
  | { k: 'tithe'; p: number; n: number }
  | { k: 'stir'; p: number; free?: boolean }
  | { k: 'wellpick'; p: number; opts: string[] }
  | { k: 'vote'; p: number }
  | { k: 'peek'; p: number; from: number }
  | { k: 'perk'; p: number; opts: string[] }
  | { k: 'fate'; p: number; opts: [number, number][] }
  | { k: 'law'; p: number; opts: string[] }
  | { k: 'bid'; p: number };
/** A movement of the land, planned a round ahead. Players only learn where it will happen, not what. */
export interface Shift { kind: 'drift' | 'crash' | 'spin' | 'rise' | 'sink'; tiles: number[]; dir: number; n: number; at: [number, number] }
export interface GEvent { id: number; k: string; only?: number[]; [x: string]: any }

export interface Game {
  id: string; v: number; rng: number; map: string; realm: string; set: Settings;
  tiles: Tile[]; layoutV: number; harbours: Harbour[]; builds: Build[]; roads: Road[]; creatures: Creature[]; witch: number;
  players: Player[]; round: number; turn: number; turnNo: number;
  phase: 'setup' | 'roll' | 'main' | 'over';
  setup: { order: number[]; i: number; step: 'camp' | 'road'; last: string } | null;
  pend: Pending[]; offers: Offer[]; pacts: Pact[]; nextId: number;
  dice: [number, number]; deck: number[]; usedCard: boolean; doubled: number; acted: boolean; oneToTwo: number[];
  sky: string; skyTiles: number[]; nextSky: string; lastSky: string; sign: string; drifts: number; warn: Shift | null; shiftAt: number; lastShift: string;
  tide: 'low' | 'high' | ''; isNight: boolean; wind: number; turtle: Record<number, { q: number; r: number }>;
  titles: { k: string; p: number; n: number }[]; cairn: Hand;
  final: number; winner: number[]; reason: string;
  ruin: number; ruinMax: number; goal: number; traitor: number; exposed: boolean; whisper: number; calms: number; accuse: { by: number; who: number; votes: Record<number, boolean> } | null; accused: number[];
  blind: boolean; again: boolean; law: string; votes: Record<number, number>; lot: string; bids: Record<number, Hand>; crown: number; firsts: Record<string, number>; honours: string[]; raid: { at: number; guards: Record<number, number> } | null;
  ev: GEvent[]; deadline: number; cine: number;
}
export type Intent = { a: string; [x: string]: any };
export class RuleError extends Error {}
