// Mods: optional rules the host can add to any map. A few fit in one game; the ones that make no sense together are refused.
import { MODES, TWISTS, type Cost } from './defs';
import { mapById, type MapInfo } from './maps';
import type { Settings } from './types';

export const MAX_MODS = 4;
export interface ModDef { name: string; text: string; group: string; modes?: Record<string, string>; needs?: (s: Settings) => string }
export const MOD_GROUPS: Record<string, string> = { start: 'The start', dice: 'Dice and numbers', power: 'Powers and glory', rule: 'Rules and trade', land: 'Restless land' };
const NO_TURNS = { blitz: 'Blitz has no turns' }, TOGETHER = { wrath: 'you all win or lose together', betrayer: 'you all win or lose together' };
const twist = (k: string, name = TWISTS[k].name): ModDef => ({ name, text: TWISTS[k].text, group: 'land' });
export const MODS: Record<string, ModDef> = {
  blind: { name: 'Blind Landing', group: 'start', text: 'Nobody sees the land until every starting camp and trail is down. Then the whole map flips over at once.', needs: (s) => (s.quickSetup ? 'Quick setup places the camps for you' : '') },
  fog: { name: 'Hidden Land', group: 'start', text: 'A third of the map stays hidden. Build beside a hidden tile to reveal it and take 1 card of what you find.' },
  head: { name: 'Head Start', group: 'start', text: "Everyone's second camp starts as a town." },
  fates: { name: 'Two Fates', group: 'dice', text: 'Roll two pairs of dice and choose which pair counts.', modes: NO_TURNS, needs: (s) => (s.fairDice ? 'Fair dice already decide how the numbers fall' : '') },
  again: { name: 'Roll Again', group: 'dice', text: 'Roll a double and you roll once more.', modes: NO_TURNS },
  long: { name: 'Long Shots', group: 'dice', text: '2 and 12 pay together, and both pay double.' },
  restless: { name: 'Restless Numbers', group: 'dice', text: 'Every round two numbers on the map trade places.' },
  tired: { ...twist('tired'), group: 'dice' },
  karma: { ...twist('karma'), group: 'dice', modes: NO_TURNS },
  callings: { name: 'Callings', group: 'power', text: 'Before the game everyone picks 1 of 3 small powers to keep.' },
  gifts: { name: 'Island Gifts', group: 'power', text: 'Every second round everyone picks 1 of 3 gifts. Whoever is last picks from 4.' },
  crown: { name: 'The Heavy Crown', group: 'power', text: 'The leader wears a crown: they need 1 more renown to win, and the bank charges them 1 more card.', modes: { ...TOGETHER, teams: 'teams share their renown' } },
  firsts: { name: 'Race for Firsts', group: 'power', text: 'The first town, stronghold, boat lane, hunt and Well offering are worth 1 renown each. Nobody can take more than two.', modes: TOGETHER },
  beacon: { name: 'Great Beacons', group: 'power', text: 'Raise a lighthouse beside a town in three stages, worth 1 renown each. The first to light theirs takes 2 more.', modes: TOGETHER },
  honours: { name: 'Hidden Honours', group: 'power', text: 'Three secret honours are revealed at the very end, worth 2 renown each.', modes: TOGETHER },
  days: { name: 'Strange Days', group: 'rule', text: 'Every round brings a new rule for everyone.' },
  council: { name: 'The Council', group: 'rule', text: 'Every second round everyone votes on a new law. It holds until the next vote.' },
  open: { name: 'Open Hands', group: 'rule', text: "Everyone can see everyone's cards." },
  closed: { name: 'Closed Borders', group: 'rule', text: 'No trading between players. The bank takes 3 for 1 instead.' },
  bids: { name: 'Sealed Bids', group: 'rule', text: 'Every round something washes ashore. Everyone bids cards in secret, and the highest bid that nobody matched wins it.', modes: NO_TURNS },
  market: { ...twist('market'), group: 'rule' },
  poach: { name: 'Poachers', group: 'rule', text: 'When you send a creature somewhere, you also take 1 card of what that tile makes.', needs: (s) => (s.creatures === 'off' || s.creatures === 'helpers' ? 'It needs creatures you can send' : '') },
  raid: { name: 'Raiders', group: 'land', text: 'A raiding fleet lands every third round. Post guards for 1 food and 1 material each: if there are too few, whoever posted the fewest loses half their cards. If you hold, the best defender earns 1 renown.' },
  doom: { name: 'Last Days', group: 'land', text: 'From round 5 a disaster strikes every round and the coast slips into the sea. With 7 or more players it starts in round 3.', needs: (s) => (s.acts === 'off' ? 'It needs Acts of God switched on' : '') },
  rift: twist('rift'),
  night: twist('night'), seasons: twist('seasons'), favour: twist('favour'), wind: twist('wind'), sink: twist('sink'), rise: twist('rise'),
};
/** Pairs that don't belong in one game, and why. */
export const CLASHES: [string, string, string][] = [
  ['blind', 'fog', 'both hide the land'], ['fates', 'again', 'both change how you roll'], ['callings', 'gifts', 'both hand out powers'], ['days', 'council', 'both set the rules'], ['open', 'bids', 'a secret bid needs hidden hands'],
  ['sink', 'rise', 'one drowns land and the other raises it'], ['sink', 'doom', 'Last Days already drowns the coast'], ['rise', 'doom', 'the coast is sinking'], ['seasons', 'favour', 'both decide which land pays extra'], ['long', 'tired', 'one rewards rare numbers and the other wears them out'],
];
/** Why a mod is pointless or confusing on this map, or ''. */
export function mapSays(m: MapInfo, k: string): string {
  if (m.twists.includes(k)) return `${m.name} already has this`; if (k === 'rift' && m.twists.includes('turtle')) return `The islands of ${m.name} already swim`;
  for (const [a, b, w] of CLASHES) { const o = a === k ? b : b === k ? a : ''; if (o && m.twists.includes(o) && !(k === 'blind' && o === 'fog')) return `Doesn't fit ${m.name}: ${w}`; } return '';
}
/** Why this mod can't be switched on right now, or '' if it can. */
export function modClash(s: Settings, k: string): string {
  const m = MODS[k]; if (!m) return 'Unknown mod'; const why = m.modes?.[s.mode]; if (why) return `Not in ${MODES[s.mode].name}: ${why}`; const n = m.needs?.(s); if (n) return n;
  for (const [a, b, w] of CLASHES) { const o = a === k ? b : b === k ? a : ''; if (o && s.mods.includes(o)) return `Doesn't fit with ${MODS[o].name}: ${w}`; }
  const map = mapById(s.map), on = map ? mapSays(map, k) : ''; if (on) return on;
  return !s.mods.includes(k) && s.mods.length >= MAX_MODS ? `A game holds up to ${MAX_MODS} mods` : '';
}
/** Keeps the mods that fit, in the order they were chosen. */
export function fitMods(s: Settings, want: readonly unknown[]): string[] { const out: string[] = []; for (const k of want) if (typeof k === 'string' && Object.hasOwn(MODS, k) && !out.includes(k) && !modClash({ ...s, mods: out }, k)) out.push(k); return out; }

/* ------------------------------------------------------------------ what the mods hand out */
/** Powers. `once` = happens straight away, otherwise it lasts all game. */
export const PERKS: Record<string, { name: string; text: string; once?: boolean }> = {
  mason: { name: 'Mason', text: 'Towns cost you 1 less Stone.' },
  shipwright: { name: 'Shipwright', text: 'Boat lanes cost you only 1 Timber.' },
  outrider: { name: 'Outrider', text: 'Trails cost you only 1 material of any kind.' },
  haggler: { name: 'Haggler', text: 'The bank always takes 3 for 1 from you.' },
  tamer: { name: 'Beast-tamer', text: 'Driving off a creature costs you 1 less card.' },
  seer: { name: 'Seer', text: 'The Well takes 1 less card from you.' },
  warden: { name: 'Stormwarden', text: 'Disasters never stop your settlements from collecting.' },
  gleaner: { name: 'Gleaner', text: 'When your own roll pays you nothing, take 1 random basic card.' },
  quarter: { name: 'Quartermaster', text: 'You can hold 4 more cards before the tithe.' },
  honey: { name: 'Honeytongue', text: 'Your first trade with a player each round also brings you 1 random basic card.' },
  green: { name: 'Green Thumb', text: 'Camps need only 1 food from you.' },
  architect: { name: 'Architect', text: 'Strongholds need no Glimmer from you.' },
  cellar: { name: 'Full Cellar', text: 'Take 4 random basic cards.', once: true },
  shards: { name: 'Star Shards', text: 'Take 2 Glimmer.', once: true },
  roads: { name: 'Old Roads', text: 'Build 3 free trails or boat lanes.', once: true },
  stone: { name: 'Cut Stone', text: 'Your next town needs no Stone.', once: true },
  scroll: { name: 'Found Scroll', text: 'Take 1 Well card and 1 Glimmer.', once: true },
  walls: { name: 'Thick Walls', text: 'Take 2 materials. Your settlements are braced until the end of next round.', once: true },
  mist: { name: 'Sea Mist', text: 'Take 2 foods. Nobody can steal from you or send creatures at you until the end of next round.', once: true },
};
export const LAWS: Record<string, { name: string; text: string }> = {
  roads: { name: 'Open Roads', text: 'Trails cost only 1 Timber.' },
  bank: { name: 'Generous Bank', text: 'The bank takes 3 for 1.' },
  silence: { name: 'Vow of Silence', text: 'No trading between players.' },
  glass: { name: 'Glass Walls', text: 'Everyone plays with open hands.' },
  feast: { name: 'Feast Days', text: 'Every food tile pays one extra.' },
  stone: { name: "Builders' Week", text: 'Quarries and Clay Banks pay one extra.' },
  quiet: { name: 'Beasts at Rest', text: 'Creatures lie still and their tiles pay as usual.' },
  well: { name: 'High Water', text: 'The Well takes 1 card less.' },
  lean: { name: 'Lean Purses', text: 'The tithe starts 3 cards sooner.' },
  upside: { name: 'Upside Down', text: '2, 3, 11 and 12 pay double.' },
  settle: { name: "Settlers' Right", text: 'Camps need only 1 food.' },
  share: { name: 'Share Alike', text: 'After every roll, whoever holds the fewest cards takes 1 random card.' },
};
export const HONOURS: Record<string, { name: string; text: string }> = {
  storm: { name: 'Storm-beaten', text: 'Hit by the most disasters' }, dealer: { name: 'Best Dealer', text: 'Most trades with other players' }, reach: { name: 'Long Reach', text: 'Most trails and boat lanes' },
  lean: { name: 'Lean Years', text: 'Collected the fewest cards' }, robbed: { name: 'Much Wronged', text: 'Lost the most cards to others' }, pockets: { name: 'Deep Pockets', text: 'Most cards in hand at the end' },
  plain: { name: 'Plain Living', text: 'Most camps that never grew' }, bane: { name: 'Beast Hunter', text: 'Most creatures driven off' }, thirst: { name: 'Well Known', text: 'Most offerings at the Well' },
};
export const FIRSTS: Record<string, string> = { town: 'First town', hold: 'First stronghold', lane: 'First boat lane', hunt: 'First hunt', well: 'First Well offering' };
export const LOTS: Record<string, { name: string; text: string }> = {
  wreck: { name: 'A storm wreck', text: '4 random basic cards' }, chest: { name: 'A sea chest', text: '2 Glimmer' }, bottle: { name: 'A message in a bottle', text: '1 Well card' },
  timbers: { name: 'Drifting timbers', text: '2 free trails or boat lanes' }, blocks: { name: 'Cut stone blocks', text: 'Your next town needs no Stone' }, statue: { name: 'An old statue', text: '1 renown' },
};
export const BEACON: { cost: Cost; text: string; name: string }[] = [
  { name: 'Lay the footing', cost: { mat: 2, food: 2 }, text: '2 materials, 2 food' }, { name: 'Raise the tower', cost: { mat: 3, food: 2 }, text: '3 materials, 2 food' }, { name: 'Light the flame', cost: { fix: { 6: 1 }, mat: 2, food: 2 }, text: '1 Glimmer, 2 materials, 2 food' },
];
