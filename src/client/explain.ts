// Plain words for everything a host can choose, shown by the small info icons.
import { ACTS, BEASTS, REALMS, TWISTS } from '../engine/defs';
import { MODS } from '../engine/mods';
import type { MapInfo } from '../engine/maps';
import type { Settings } from '../engine/types';

export const MODE_SAYS: Record<string, string> = {
  standard: 'You take turns. On your turn you roll the dice, everyone collects cards, then you trade and build. When someone reaches the renown target, everyone gets one last turn. The most renown wins.',
  blitz: 'No turns and no waiting. The dice roll by themselves and everybody trades and builds at the same time, until the next roll.',
  long: 'A longer game. You need 14 renown to win, and you can own four strongholds instead of two.',
  teams: 'You play in pairs or in threes. A team adds its renown together, and you can hand cards to your partner.',
  betrayer: 'Everyone works together to save the island before it sinks. But one of you, picked in secret, wins if it does sink. Watch each other, and vote when you suspect someone.',
  wrath: 'Nobody plays against each other. The island fights back every round. Build enough renown together before the Ruin track is full, or you all lose.',
};
export const PRESET_SAYS: Record<string, string> = {
  first: 'The easiest way to learn. Disasters are rare, only friendly creatures appear, nobody can break a deal, and events stay on screen longer. 8 renown wins.',
  classic: 'The full game with its normal rules: disasters, creatures, secret goals and deals you can break. No mods.',
  unknown: 'Everyone settles without seeing the land, then the whole map flips over. Small gifts help whoever is behind, and secret honours can turn the result at the very end.',
  siege: 'The coast sinks, disasters come every round later on, and raiders land every third round. Everyone starts with one small power.',
  chaos: 'As wild as it gets: disasters most rounds, many creatures, hidden land, a new rule every round and numbers that swap places. For people who know the game.',
};
export const DIFF_SAYS: Record<string, string> = {
  Medium: 'Plenty of good land and many harbours. A fair fight.',
  Hard: 'Some of the land pays nothing, one kind of card is scarce, and there are fewer harbours.',
  Brutal: 'A lot of the land pays nothing, two kinds of cards are scarce, and there are hardly any harbours.',
};
/** The mod texts the shelf shows, in the plainest words we could find. */
export const MOD_SAYS: Record<string, string> = {
  blind: 'You place your first camps without seeing any land. When everyone is done, the whole map flips over and you find out what you got.',
  fog: 'A third of the map is covered. Build next to a covered tile to turn it over, and take 1 card of what you find.',
  head: 'Your second camp starts as a town, so it pays double from the first roll. The game gets going faster.',
  fates: 'You roll twice and pick the result you like better.',
  again: 'If both dice show the same number, you get another roll straight away.',
  long: 'The two rarest numbers, 2 and 12, always pay together and pay double. Bad spots become worth a gamble.',
  restless: 'Each round, two numbers on the map swap places. A great spot may not stay great.',
  tired: 'A tile pays only once per round. After that it rests until the next round, so no single number can win the game.',
  karma: 'If you roll a double, you get 1 free card, and so does whoever has the fewest cards.',
  callings: 'Before the game you pick 1 of 3 small powers and keep it all game, such as cheaper towns or a better bank rate.',
  gifts: 'Every second round you pick 1 of 3 gifts, such as free cards or a lasting power. Whoever is last gets a wider choice.',
  crown: 'Whoever leads wears a crown. They need 1 more renown to win and pay the bank 1 card more, so the others can catch up.',
  firsts: 'Be the first to build a town, a stronghold or a boat lane, to hunt a creature or to visit the Well. Each first is worth 1 renown, and nobody can take more than two.',
  beacon: 'Build a lighthouse beside your town in three steps, 1 renown each. The first to finish gets 2 extra.',
  honours: 'At the very end three secret awards are revealed, worth 2 renown each. Nobody knows beforehand what they are for, so nobody has lost until the last second.',
  days: 'Every round a new rule applies to everyone, such as cheap trails or open cards. It changes again the next round.',
  council: 'Every second round everyone votes between two new laws. The winner applies until the next vote.',
  open: 'Everyone can see everyone\'s cards. No secrets, and very pointed trades.',
  closed: 'You can\'t trade with other players at all. The bank is cheaper instead: 3 cards for 1.',
  bids: 'Every round something valuable washes ashore. Everyone secretly bids cards for it. The highest bid wins and pays, but if two people bid the same number, neither of them can win.',
  market: 'Every round the bank wants one kind of card badly and gives you 1 card for just 2 of it.',
  poach: 'When you send a creature onto a tile, you also take 1 card of what that tile makes.',
  raid: 'Raiders attack every third round. Everyone posts guards for 1 food and 1 material each. Too few guards, and whoever posted the fewest loses half their cards. Enough guards, and the best defender gets 1 renown.',
  doom: 'After a few calm rounds a disaster strikes every round and the edges of the island sink. The game becomes a race.',
  rift: 'Up to three times a game a piece of the land cracks off and moves: it may drift away, crash into other land, turn around, rise or sink. The crack glows one round before. Trails that tear are given back to you for free.',
  night: 'Every third round is night. Creatures move by themselves, and Old Ruins pay 1 extra card.',
  seasons: 'Each round is a season. Spring gives more Venison, summer more Grain, autumn more Timber, and in winter Grain pays nothing.',
  favour: 'Each round one kind of land is lucky and pays 1 extra card.',
  wind: 'The wind turns every round. Boat lanes that go with the wind are cheap, and against the wind they cost more.',
  sink: 'Every third round one empty tile at the coast disappears under water.',
  rise: 'Every third round a new piece of land comes up out of the sea.',
};
/** Twists a map can bring by itself, in plain words. */
export const TWIST_SAYS: Record<string, string> = {
  volcano: 'When the volcano\'s number is rolled, it erupts. Two tiles beside it pay nothing for a round, then pay extra for two rounds.',
  tide: 'Tiles at the shore pay extra at low tide and nothing at high tide. The tide turns every two rounds.',
  ice: 'You can build trails over the frozen sea. When a double is rolled, one ice tile melts. You get the trails on it back.',
  stones: 'Rows of old stones cross the water, and you can build trails over them.',
  turtle: 'Some islands swim. Every third round they move one step, and everything built on them moves too.',
  river: 'Each round a river may flood. Its tiles pay nothing that round and 1 extra the next.',
  caravan: 'Some corners inland work like harbours, so you get better bank rates without the sea.',
  cavein: 'When 2 or 12 is rolled, a tile caves in. It pays nothing until someone beside it pays 1 Stone.',
  heart: 'When a 7 is rolled, everyone living beside Old Ruins gets 1 Glimmer.',
  oracle: 'Before every round you are told exactly which disaster is coming, or that nothing is.',
  treasure: 'The first to settle beside the landmark digs up 2 Glimmer and 2 other cards.',
  relic: 'Whoever has the biggest settlements beside the landmark holds a relic worth 2 renown.',
  capital: 'If your trails reach the landmark, you get 1 random card every round.',
  churn: 'Every third round the sea gives everyone at the coast 1 Glimmer, or poisons the fish for a round.',
  bloom: 'Every third round one desert tile turns green and starts to pay.',
};
export const twistSays = (k: string) => TWIST_SAYS[k] ?? MOD_SAYS[k] ?? TWISTS[k]?.text ?? '';
export const modSays = (k: string) => MOD_SAYS[k] ?? MODS[k]?.text ?? '';

const andList = (a: string[]) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);
/** What can happen in a realm. */
export function realmSays(k: string): { t: string; lines: string[] } {
  const r = REALMS[k], more = Object.entries(r.acts).filter(([, w]) => w >= 2).map(([a]) => ACTS[a]?.name.toLowerCase()).filter(Boolean);
  return { t: r.text, lines: [`You may meet: ${andList(r.beasts.map((b) => BEASTS[b].name))}.`, `Helpers: ${andList(r.helpers.map((b) => BEASTS[b].name))}.`, more.length ? `Expect more of these: ${andList(more)}.` : '', r.plain ? 'Nothing magical happens here.' : ''].filter(Boolean) };
}
export const mapSaysPlain = (m: MapInfo) => m.twists.map((k) => ({ k, name: TWISTS[k].name, text: twistSays(k) }));

export interface Setting { k: keyof Settings; name: string; text: string; opts?: [any, string][]; group: string; when?: (s: Settings) => boolean }
const acts = (s: Settings) => s.acts !== 'off';
export const SETTINGS: Setting[] = [
  { k: 'acts', group: 'Nature', name: 'Acts of God', text: 'From round 2 nature can strike: earthquakes, tidal waves, droughts, floods, forest fires and more. Rare is about one round in four, Normal every second round, Cruel four rounds out of five. Now and then it is something good.', opts: [['off', 'Off'], ['rare', 'Rare'], ['normal', 'Normal'], ['cruel', 'Cruel']] },
  { k: 'signs', group: 'Nature', name: 'Warning signs', text: 'One round before, you get a hint of what is coming, such as "The birds have left the coast". Then you still have time to brace your settlements.', when: acts },
  { k: 'drift', group: 'Nature', name: 'Moving land', text: 'In some games a piece of the land cracks off and moves, once. The crack glows a round before, so you can prepare. Trails that tear are given back to you for free.', when: acts },
  { k: 'creatures', group: 'Nature', name: 'Creatures', text: 'A creature blocks the tile it sits on and has one bad habit. You can pay to drive it off. When a 7 is rolled, you send one somewhere else. Helpers bring something good to everyone living beside them.', opts: [['off', 'None'], ['helpers', 'Helpers'], ['few', 'A few'], ['many', 'Many']] },
  { k: 'gentle', group: 'Fairness', name: 'Protect the weak', text: 'Nobody can send a creature at a player who has 3 renown or less.' },
  { k: 'grit', group: 'Fairness', name: 'Grit', text: 'When a roll pays you nothing, you get 1 Grit. 3 Grit buy any basic card. 5 Grit buy an extra roll. Bad luck slowly turns into a second chance.' },
  { k: 'fairDice', group: 'Fairness', name: 'Fair dice', text: 'Every number comes up about as often as it should, so nobody sits through a long streak of bad luck.' },
  { k: 'starting', group: 'Fairness', name: 'Starting cards', text: 'Normal: 1 card from each tile around your second camp. Rich: the same, plus 1 Timber, 1 Clay and 1 food.', opts: [['normal', 'Normal'], ['rich', 'Rich']] },
  { k: 'ambitions', group: 'Secrets and deals', name: 'Secret goals', text: 'Everyone gets one secret goal worth 2 renown, such as owning three settlements beside Quarries. The others see it only at the end.' },
  { k: 'pacts', group: 'Secrets and deals', name: 'Pacts', text: 'Deals the game remembers: loans, safe passage, shared harbours. You can break one, but then the other player holds a grudge and gets to take revenge once.', when: (s) => s.mode !== 'teams' },
  { k: 'teamSize', group: 'Length and pace', name: 'Team size', text: 'Pairs need 4, 6, 8 or 10 players. Threes need 6 or 9.', opts: [[2, 'Pairs'], [3, 'Threes']], when: (s) => s.mode === 'teams' },
  { k: 'target', group: 'Length and pace', name: 'Renown to win', text: 'How much renown you need. 8 is a short game, 10 is normal, 14 takes a whole evening.', opts: [[6, '6'], [8, '8'], [10, '10'], [12, '12'], [14, '14'], [16, '16']], when: (s) => s.mode !== 'wrath' && s.mode !== 'betrayer' },
  { k: 'timer', group: 'Length and pace', name: 'Turn clock', text: 'How long a turn may last. When the clock runs out, the game finishes your turn for you.', opts: [[0, 'Off'], [45, '45 s'], [60, '1 min'], [90, '1½ min'], [120, '2 min']] },
  { k: 'pace', group: 'Length and pace', name: 'Event speed', text: 'How long everything that happens stays on screen. Relaxed gives everyone more time to follow.', opts: [['relaxed', 'Relaxed'], ['normal', 'Normal'], ['quick', 'Quick']] },
  { k: 'handLimit', group: 'Length and pace', name: 'Card limit', text: 'If you hold more cards than this when a 7 is rolled, you must give away a third of them. Strongholds raise your limit.', opts: [[7, '7'], [9, '9'], [12, '12'], [15, '15']] },
  { k: 'quickSetup', group: 'Length and pace', name: 'Quick start', text: 'The game places everyone\'s first camps, so you can start playing right away.' },
  { k: 'reshuffle', group: 'Length and pace', name: 'Shuffle the land', text: 'The map keeps its shape, but what the tiles make and which numbers they have is dealt anew. Good for a map you already know by heart.' },
];
