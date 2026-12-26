// All names, prices, odds and rule texts in one place. The client shows these texts, so rules and UI can't drift apart.
import type { Hand, Settings } from './types';

export const RN = ['Timber', 'Clay', 'Stone', 'Grain', 'Fish', 'Venison', 'Glimmer'];
export const MATS = [0, 1, 2], FOODS = [3, 4, 5], BASIC = [0, 1, 2, 3, 4, 5], GLIM = 6;
export const TRES: Record<string, number> = { W: 0, C: 1, S: 2, G: 3, F: 4, M: 5, U: 6 };
export const TNAME: Record<string, string> = {
  W: 'Wildwood', C: 'Clay Banks', S: 'Quarry', G: 'Grain Terraces', F: 'Fishing Shoal', M: 'Hunting Moor', U: 'Old Ruins',
  V: 'Volcano', L: 'Wishing Well', D: 'Barrens', O: 'Open sea', I: 'Sea ice', B: 'Wall', '?': 'Unexplored',
};
export const pips = (n: number) => (n ? 6 - Math.abs(7 - n) : 0);
export const none = (): Hand => [0, 0, 0, 0, 0, 0, 0];
export const sum = (h: Hand) => h.reduce((a, b) => a + b, 0);

/** fix = exact cards; cs = Clay or Stone; food = any food; foods = that many different foods; diff = that many different cards; any = anything basic */
export interface Cost { fix?: Partial<Record<number, number>>; cs?: number; food?: number; foods?: number; diff?: number; mat?: number }
export const COST: Record<string, Cost> = {
  trail: { fix: { 0: 1 }, cs: 1 },
  lane: { fix: { 0: 1 }, food: 1 },
  camp: { fix: { 0: 1, 1: 1 }, foods: 2 },
  town: { fix: { 2: 2, 1: 1 }, food: 2 },
  hold: { fix: { 2: 2, 1: 2, 0: 1, 6: 1 } },
};
export const BUILD_TEXT: Record<string, { name: string; cost: string; gives: string }> = {
  trail: { name: 'Trail', cost: '1 Timber, 1 Clay or Stone', gives: 'Extends your reach by land' },
  lane: { name: 'Boat lane', cost: '1 Timber, 1 food', gives: 'Extends your reach by water' },
  camp: { name: 'Camp', cost: '1 Timber, 1 Clay, 2 different foods', gives: '1 renown, collects 1 card per tile' },
  town: { name: 'Town', cost: '2 Stone, 1 Clay, 2 food', gives: '2 renown, collects 2 cards per tile' },
  hold: { name: 'Stronghold', cost: '2 Stone, 2 Clay, 1 Timber, 1 Glimmer', gives: '3 renown, disasters never shut it' },
};

export const COLORS = ['#ff5a46', '#3f9dff', '#ffd043', '#b06bff', '#f4f4ee', '#2ed39c', '#ff8fc4', '#ff9a2e', '#7be0ff', '#b9d84a'];
export const COLOR_NAMES = ['Coral', 'Azure', 'Saffron', 'Violet', 'Ivory', 'Jade', 'Rose', 'Amber', 'Frost', 'Lime'];

export const DEFAULTS: Settings = {
  mode: 'standard', acts: 'normal', signs: true, drift: true, creatures: 'few', fairDice: false, gentle: true, grit: true,
  ambitions: true, pacts: true, timer: 90, pace: 'normal', target: 10, handLimit: 9, starting: 'normal',
  quickSetup: false, teamSize: 2, map: 'random', realm: '', diff: '', reshuffle: false, mods: [],
};
export const PRESETS: Record<string, { name: string; text: string; set: Partial<Settings> }> = {
  first: { name: 'First Voyage', text: 'Gentle seas for new players: rare disasters, helpful creatures, no pacts.', set: { mode: 'standard', acts: 'rare', creatures: 'helpers', pacts: false, ambitions: false, fairDice: true, target: 8, timer: 120, pace: 'relaxed', diff: 'Medium', drift: false, quickSetup: false, mods: [] } },
  classic: { name: 'Classic Betrayal', text: 'The game as designed. Everything on, nothing silly.', set: { ...DEFAULTS } },
  unknown: { name: 'Into the Unknown', text: 'Land blind, then see what you got. Island gifts and secret honours keep everyone in it.', set: { ...DEFAULTS, mods: ['blind', 'gifts', 'honours'] } },
  siege: { name: 'Last Island Standing', text: 'Raiders at the coast, the sea rising, and a calling for everyone.', set: { ...DEFAULTS, acts: 'normal', mods: ['callings', 'raid', 'doom', 'firsts'] } },
  chaos: { name: 'Total Chaos', text: 'Cruel skies, many creatures, hidden land, and a new rule every round.', set: { ...DEFAULTS, acts: 'cruel', creatures: 'many', diff: 'Brutal', mods: ['fog', 'night', 'days', 'restless'] } },
};
export const MODES: Record<string, { name: string; text: string }> = {
  standard: { name: 'Standard', text: 'Take turns, trade, build. First to the renown target starts the final round.' },
  blitz: { name: 'Blitz', text: 'No turns. The dice roll themselves and everyone builds at once.' },
  long: { name: 'Long Reign', text: 'A bigger target and up to four strongholds each.' },
  teams: { name: 'Alliances', text: 'Teams of two or three share renown and can hand each other cards.' },
  betrayer: { name: 'The Betrayer', text: 'Work together to save the island. One of you secretly wants it to sink.' },
  wrath: { name: "Island's Wrath", text: 'Everyone against the island. Reach the shared goal before Ruin fills up.' },
};

export interface ActDef { name: string; text: string; sign: string; w: number; good?: boolean; needs?: string }
export const ACTS: Record<string, ActDef> = {
  quake: { name: 'Earthquake', text: 'Tiles shatter and pay nothing this round.', sign: 'Dogs bark at the ground.', w: 10 },
  wave: { name: 'Tidal wave', text: 'One coast floods. Its tiles pay nothing and its harbours shut this round.', sign: 'The birds have left the coast.', w: 9, needs: 'coast' },
  drought: { name: 'Drought', text: 'No Grain this round.', sign: 'The wind is hot and dry.', w: 8, needs: 'G' },
  flood: { name: 'Flood', text: 'Low tiles are waterlogged this round, then pay one extra next round.', sign: 'Heavy clouds gather inland.', w: 8 },
  fire: { name: 'Forest fire', text: 'It starts in one Wildwood and spreads. Burnt woods pay one extra next round.', sign: 'The wind is hot and dry.', w: 8, needs: 'W' },
  eruption: { name: 'Eruption', text: 'Ash buries the tiles around the volcano this round, then feeds the soil for two rounds.', sign: 'Dogs bark at the ground.', w: 7, needs: 'V' },
  blizzard: { name: 'Blizzard', text: 'Quarries are shut and every trail costs 1 more food this round.', sign: 'Heavy clouds gather inland.', w: 6, needs: 'S' },
  redtide: { name: 'Red tide', text: 'No Fish this round.', sign: 'The birds have left the coast.', w: 6, needs: 'F' },
  storm: { name: 'Great storm', text: 'No boat lanes can be built and harbours give no discount this round.', sign: 'The birds have left the coast.', w: 7, needs: 'coast' },
  sickness: { name: 'Sickness', text: 'Towns and strongholds collect like camps this round.', sign: 'The nights feel wrong.', w: 6 },
  locusts: { name: 'Locusts', text: 'Everyone loses 1 food for every 4 food they hold.', sign: 'The wind is hot and dry.', w: 5 },
  landslide: { name: 'Landslide', text: 'One Quarry is buried until someone beside it pays 1 Stone to clear it.', sign: 'Dogs bark at the ground.', w: 5, needs: 'S' },
  badblood: { name: 'Bad blood', text: 'No trading between players this round.', sign: 'The nights feel wrong.', w: 7 },
  sinkhole: { name: 'Sinkhole', text: 'One tile vanishes for two rounds and comes back as something else.', sign: 'Dogs bark at the ground.', w: 4 },
  moors: { name: 'Empty moors', text: 'The herds have left. No Venison this round.', sign: 'The nights feel wrong.', w: 5, needs: 'M' },
  harvest: { name: 'Bumper harvest', text: 'Every food tile pays one extra this round.', sign: 'The air smells sweet.', w: 5, good: true },
  calmseas: { name: 'Calm seas', text: 'Everyone trades with the bank at 2 for 1 this round.', sign: 'The air smells sweet.', w: 4, good: true },
  festival: { name: 'Festival', text: 'Everyone takes 1 basic card of a random kind.', sign: 'The air smells sweet.', w: 4, good: true },
  star: { name: 'Falling star', text: 'Everyone gains 1 Glimmer.', sign: 'The air smells sweet.', w: 3, good: true },
  migration: { name: 'Great migration', text: 'Hunting Moors pay one extra this round.', sign: 'The air smells sweet.', w: 4, good: true, needs: 'M' },
};
export const CALM_SIGN = 'The sky is quiet.';
export const ACT_ODDS = { off: 0, rare: 0.28, normal: 0.5, cruel: 0.8 } as const; // chance that something happens in a round

export interface BeastDef { name: string; from: string; helper?: boolean; on: string; fx: string; text: string; hunt?: string; need?: Cost; art: string; tint: string }
// Myths and folklore are shared by everyone; the designs here are our own.
const F2M1 = { hunt: '2 food and 1 material', need: { food: 2, mat: 1 } }, M2F1 = { hunt: '2 material and 1 food', need: { mat: 2, food: 1 } };
const LANDS = 'WCSGMUD';
export const BEASTS: Record<string, BeastDef> = {
  kraken: { name: 'Kraken', from: 'Norse sea lore', on: 'OF', fx: 'lanes', art: 'tentacles', tint: '#a9356a', text: 'Its water pays nothing. No boat lanes beside it, and harbours beside it are shut.', ...F2M1 },
  yeti: { name: 'Yeti', from: 'Himalayan folklore', on: 'S', fx: 'eat', art: 'ape', tint: '#eaf4f8', text: 'Its Quarry pays nothing. When it arrives, everyone beside it loses 1 food.', hunt: '3 food', need: { food: 3 } },
  leshy: { name: 'Leshy', from: 'Slavic folklore', on: 'W', fx: 'swap', art: 'tree', tint: '#5c4a34', text: 'Its Wildwood pays nothing. When it arrives, two tiles beside it swap numbers.', ...M2F1 },
  zmey: { name: 'Zmey', from: 'Slavic folklore', on: LANDS, fx: 'hoard', art: 'dragon', tint: '#c23b2a', text: 'Its tile pays nothing. Whoever drives it off takes 2 Glimmer from its hoard.', hunt: '2 material and 2 food', need: { mat: 2, food: 2 } },
  draugr: { name: 'Draugr', from: 'Norse sagas', on: LANDS, fx: 'toll', art: 'ghost', tint: '#7fb8c9', text: 'Its tile pays nothing. Building anything beside it costs 1 more food.', hunt: '3 material', need: { mat: 3 } },
  midday: { name: 'Lady Midday', from: 'Slavic folklore', on: 'G', fx: 'field', art: 'ghost', tint: '#ffe9a3', text: 'Her field and every field next to it pay nothing.', ...F2M1 },
  banshee: { name: 'Banshee', from: 'Irish folklore', on: LANDS, fx: 'mute', art: 'ghost', tint: '#c9d6ff', text: "Its tile pays nothing. Players beside it can't trade with other players.", ...F2M1 },
  basilisk: { name: 'Basilisk', from: 'Medieval bestiaries', on: 'WCGM', fx: 'stone', art: 'serpent', tint: '#6f9a4a', text: 'Its tile pays Stone instead of its own resource.', ...F2M1 },
  vetala: { name: 'Vetala', from: 'Indian folklore', on: LANDS, fx: 'peek', art: 'ghost', tint: '#9a6bd6', text: "Its tile pays nothing. Whoever sends it sees the victim's hand and picks the card.", ...M2F1 },
  umibozu: { name: 'Umibozu', from: 'Japanese sea lore', on: 'OF', fx: 'sinklane', art: 'shade', tint: '#20304a', text: 'Its water pays nothing. When it arrives it sinks one boat lane beside it. The owner gets the boat back.', hunt: '3 food', need: { food: 3 } },
  hydra: { name: 'Hydra', from: 'Greek myth', on: LANDS, fx: 'heads', art: 'hydra', tint: '#4f8a5c', text: 'Its tile pays nothing. Each time it is driven off it grows a head, so the next hunt costs 1 more food.', hunt: '1 material and 2 food', need: { mat: 1, food: 2 } },
  minotaur: { name: 'Minotaur', from: 'Greek myth', on: LANDS, fx: 'nobuild', art: 'bull', tint: '#7a4a35', text: 'Its tile pays nothing, and nobody can build beside it.', ...M2F1 },
  charybdis: { name: 'Charybdis', from: 'Greek myth', on: 'OF', fx: 'sinklane lanes', art: 'whirl', tint: '#1d6f8a', text: 'She swallows one boat lane on arrival, and no lanes can be built beside her. The owner gets the boat back.', hunt: '3 food', need: { food: 3 } },
  cacus: { name: 'Cacus', from: 'Roman myth', on: 'SMDC', fx: 'eat', art: 'ape', tint: '#d1592c', text: 'A fire giant and cattle thief. Its tile pays nothing, and everyone beside it loses 1 food when it arrives.', ...M2F1 },
  strix: { name: 'Strix', from: 'Roman folklore', on: LANDS, fx: 'bite', art: 'bird', tint: '#5b4a6e', text: 'Its tile pays nothing. When it arrives, everyone beside it loses 1 random card.', ...F2M1 },
  lemures: { name: 'Lemures', from: 'Roman folklore', on: LANDS, fx: 'mute', art: 'ghost', tint: '#a8b8a0', text: "Restless dead. Their tile pays nothing and players beside it can't trade with other players.", hunt: '3 food', need: { food: 3 } },
  rakshasa: { name: 'Rakshasa', from: 'Indian epics', on: LANDS, fx: 'restless', art: 'ape', tint: '#8c2f4f', text: 'A shape-shifter. Its tile pays nothing, and it moves by itself every round.', ...M2F1 },
  wolves: { name: 'Wolf pack', from: 'The wild', on: 'MWS', fx: 'eat', art: 'wolf', tint: '#6e7680', text: 'Their tile pays nothing. When they arrive, everyone beside them loses 1 food.', hunt: '2 material and 1 food', need: { mat: 2, food: 1 } },
  bandits: { name: 'Bandits', from: 'The roads', on: LANDS, fx: 'rate', art: 'camp', tint: '#5a4636', text: 'Their tile pays nothing. The bank charges players beside them 1 more card.', ...F2M1 },
  pirates: { name: 'Pirates', from: 'The sea', on: 'OF', fx: 'lanes', art: 'ship', tint: '#2a2a33', text: 'Their water pays nothing. No boat lanes beside them, and harbours beside them are shut.', hunt: '2 material and 1 food', need: { mat: 2, food: 1 } },

  selkie: { name: 'Selkie', from: 'Scottish folklore', helper: true, on: 'F', fx: 'fish', art: 'seal', tint: '#8fa7b8', text: 'Its shoal pays 1 extra Fish. Settlements beside it trade with the bank at 3 for 1.' },
  domovoi: { name: 'Domovoi', from: 'Slavic folklore', helper: true, on: 'WCSGM', fx: 'ward', art: 'sprite', tint: '#c98a4b', text: 'Settlements beside it are safe from disasters.' },
  kitsune: { name: 'Kitsune', from: 'Japanese folklore', helper: true, on: 'WCSGMU', fx: 'swapcard', art: 'fox', tint: '#f08a3c', text: 'Once a round, anyone beside it can swap 1 card for any basic card.' },
  makara: { name: 'Makara', from: 'Hindu tradition', helper: true, on: 'OF', fx: 'shield', art: 'serpent', tint: '#35b7a4', text: 'Disasters never touch tiles within two steps of it.' },
  phoenix: { name: 'Phoenix', from: 'Greek myth', helper: true, on: 'WCSGM', fx: 'plus', art: 'bird', tint: '#ff9a2e', text: 'Its tile pays one extra, whatever the weather.' },
  turtle: { name: 'Island turtle', from: 'Medieval bestiaries', helper: true, on: 'OF', fx: 'gift', art: 'turtle', tint: '#5d7d4a', text: 'Each round it brings 1 random basic card to everyone beside it.' },
  pegasus: { name: 'Pegasus', from: 'Greek myth', helper: true, on: 'WCSGM', fx: 'road', art: 'horse', tint: '#ffffff', text: 'Trails and boat lanes beside it cost only 1 Timber.' },
  lares: { name: 'Lares', from: 'Roman tradition', helper: true, on: 'WCSGM', fx: 'ward', art: 'sprite', tint: '#e8d9b0', text: 'Household guardians. Settlements beside them are safe from disasters.' },
  lupa: { name: 'The She-wolf', from: 'Roman legend', helper: true, on: 'WCSGM', fx: 'giftfood', art: 'wolf', tint: '#b8a48c', text: 'Each round she brings 1 random food to everyone beside her.' },
  garuda: { name: 'Garuda', from: 'Hindu tradition', helper: true, on: 'WCSGM', fx: 'shield', art: 'bird', tint: '#f2c14e', text: 'Disasters never touch tiles within two steps of it.' },
  airavata: { name: 'Airavata', from: 'Hindu tradition', helper: true, on: 'WCSGM', fx: 'plus', art: 'elephant', tint: '#f4f4f0', text: 'The white elephant brings rain. Its tile pays one extra, whatever the weather.' },
  dolphins: { name: 'Dolphins', from: 'The sea', helper: true, on: 'F', fx: 'fish', art: 'seal', tint: '#6fa3c4', text: 'Their shoal pays 1 extra Fish. Settlements beside them trade with the bank at 3 for 1.' },
  pedlar: { name: 'Travelling pedlar', from: 'The roads', helper: true, on: 'WCSGMU', fx: 'swapcard', art: 'camp', tint: '#d9743c', text: 'Once a round, anyone beside the pedlar can swap 1 card for any basic card.' },
};

export interface CardDef { name: string; fam: 'hearth' | 'craft' | 'hex'; text: string; w: number; need?: string; secret?: boolean }
export const CARDS: Record<string, CardDef> = {
  harvest2: { name: 'Second Harvest', fam: 'hearth', text: 'Take any 2 foods.', w: 4, need: 'foods2' },
  shelter: { name: 'Shelter', fam: 'hearth', text: 'All your settlements are braced until the end of next round.', w: 3 },
  feast: { name: 'Shared Feast', fam: 'hearth', text: 'Take 3 of one food. Everyone else takes 1 of it.', w: 3, need: 'food1' },
  rain: { name: 'Healing Rain', fam: 'hearth', text: 'One shut tile opens again and pays one extra this round.', w: 2, need: 'offtile' },
  stores: { name: 'Open Stores', fam: 'hearth', text: 'Collect from every tile around one of your settlements.', w: 4, need: 'mine' },
  recipe: { name: 'Old Recipe', fam: 'hearth', text: 'Keep this secret. Worth 1 renown.', w: 2, secret: true },
  trails2: { name: 'Pathfinders', fam: 'craft', text: 'Build 2 free trails or boat lanes.', w: 4 },
  ironbark: { name: 'Ironbark', fam: 'craft', text: 'Your next town needs no Stone.', w: 3 },
  moon: { name: "Builder's Moon", fam: 'craft', text: 'Trade with the bank at 2 for 1 for the rest of this turn.', w: 3 },
  salvage2: { name: 'Driftwood', fam: 'craft', text: 'Take any 2 materials.', w: 4, need: 'mats2' },
  toll: { name: 'Toll Gate', fam: 'craft', text: 'Take 1 random card from everyone holding more cards than you.', w: 2 },
  plan: { name: 'Master Plan', fam: 'craft', text: 'Keep this secret. Worth 1 renown.', w: 2, secret: true },
  whistle: { name: 'Beast Whistle', fam: 'hex', text: 'Send any creature wherever you like and take 1 card from someone beside it.', w: 4 },
  bones: { name: 'Loaded Bones', fam: 'hex', text: 'Before you roll: choose what the dice show. Not 7.', w: 3, need: 'number' },
  twist: { name: 'Twist of the Land', fam: 'hex', text: 'Two tiles swap numbers.', w: 3, need: 'twotiles' },
  sight: { name: 'Second Sight', fam: 'hex', text: "Look at someone's hand and take the card you want.", w: 3, need: 'player' },
  fogbank: { name: 'Fog Bank', fam: 'hex', text: 'Until the end of next round nobody can send creatures at you or steal from you.', w: 2 },
  dirt: { name: 'Grave Dirt', fam: 'hex', text: 'Shut one tile until the end of this round.', w: 3, need: 'tile' },
  fallstar: { name: 'Bottled Star', fam: 'hex', text: 'Take 2 Glimmer.', w: 2 },
  oath: { name: 'Moonlit Oath', fam: 'hex', text: 'Keep this secret. Worth 1 renown.', w: 2, secret: true },
  flag: { name: 'False Flag', fam: 'hex', text: 'Steal 1 random card. They never learn it was you.', w: 3, need: 'player' },
  tongue: { name: 'Silver Tongue', fam: 'craft', text: 'Give someone 1 card and take 2 of theirs at random.', w: 2, need: 'player' },
  turncoat: { name: 'Turncoat', fam: 'hex', text: 'Break one of your pacts without giving a grudge.', w: 1, need: 'pact' },
};
export const FAM = { hearth: 'Hearth', craft: 'Craft', hex: 'Hex' };

export const TITLES: Record<string, { name: string; text: string; min: number }> = {
  trail: { name: 'Trailblazer', text: 'Longest unbroken route', min: 5 },
  harbour: { name: 'Harbourmaster', text: 'Most settlements on harbours', min: 2 },
  beast: { name: 'Beastwarden', text: 'Most creatures driven off', min: 2 },
  oath: { name: 'Oathkeeper', text: 'Most pacts kept', min: 2 },
  coat: { name: 'Snake in the Grass', text: 'Most pacts betrayed', min: 2 },
  well: { name: 'Wellkeeper', text: 'Most offerings at the Well', min: 3 },
  land: { name: 'Wayfarer', text: 'Most kinds of land settled', min: 6 },
  trade: { name: 'Merchant', text: 'Most trades with other players', min: 4 },
};
export const AMBITIONS: Record<string, { name: string; text: string }> = {
  fisher: { name: 'Fisherfolk', text: 'Have 3 settlements beside water that holds fish.' },
  high: { name: 'High Country', text: 'Have 3 settlements beside Quarries.' },
  wood: { name: 'Green Hands', text: 'Have 4 settlements beside Wildwoods.' },
  hoard: { name: 'Shining Hoard', text: 'Hold 3 Glimmer at once.' },
  tower: { name: 'Tower Lord', text: 'Own a stronghold and 2 towns.' },
  road: { name: 'Restless Feet', text: 'Have 10 trails and boat lanes on the map.' },
  friend: { name: 'Friend of All', text: 'Trade with 3 different players.' },
  hunter: { name: 'Monster Hunter', text: 'Help drive off 2 creatures.' },
  survive: { name: 'Survivor', text: 'Have disasters hit your land 5 times.' },
  wisher: { name: 'Well-wisher', text: 'Make 4 offerings at the Well.' },
  farmer: { name: 'Full Table', text: 'Have settlements beside all three kinds of food.' },
  towns: { name: 'Three Towns', text: 'Own 3 towns or strongholds.' },
};
export const PACTS: Record<string, { name: string; text: string; rounds: number }> = {
  safe: { name: 'Safe passage', text: 'No creatures sent at each other and no stealing, for 2 rounds.', rounds: 2 },
  clear: { name: 'Keep clear', text: "Neither builds a camp beside the other's trails, for 2 rounds.", rounds: 2 },
  loan: { name: 'Loan', text: 'Cards now, one more card back in 2 rounds.', rounds: 2 },
  harbour: { name: 'Shared harbour', text: "Use each other's harbour rates, for 2 rounds.", rounds: 2 },
};

/** Twists: small rule modules. Every map carries its own mix, so no two maps play alike. */
export const TWISTS: Record<string, { name: string; text: string }> = {
  volcano: { name: 'Living Volcano', text: "When a volcano's number is rolled it erupts: two tiles beside it are buried for a round, then pay one extra for two rounds." },
  tide: { name: 'Turning Tides', text: 'Tidal tiles pay one extra at low tide and nothing at high tide. The tide turns every two rounds.' },
  ice: { name: 'Thin Ice', text: 'Trails can cross sea ice. When a double is rolled one ice tile melts for good, and trails on it go back to their owners.' },
  stones: { name: 'Stepping Stones', text: 'Rows of standing stones cross the water. Trails can use them.' },
  fog: { name: 'Hidden Land', text: 'Some tiles are hidden. Build beside one to reveal it and take 1 card of what you find.' },
  turtle: { name: 'Swimming Islands', text: 'Every third round some islands swim one step, and nobody knows which way. Everything on them goes too.' },
  river: { name: 'Restless Rivers', text: 'Each round a river may burst. Its tiles pay nothing that round and one extra the next.' },
  caravan: { name: 'Caravan Stops', text: 'Some inland corners trade like harbours.' },
  rift: { name: 'Moving Continents', text: 'Up to three times a game the land cracks along a new line and moves: it may break away, collide, turn, rise or sink. The crack glows a round before, but nobody knows what will happen.' },
  wind: { name: 'Turning Winds', text: 'Boat lanes cost only Timber in a tailwind, and 1 more food in a headwind. It turns every round.' },
  cavein: { name: 'Cave-ins', text: 'When 2 or 12 is rolled a tile caves in until someone beside it pays 1 Stone.' },
  night: { name: 'Long Nights', text: 'Every third round is night: creatures move on their own and Old Ruins pay one extra.' },
  heart: { name: 'The Beating Heart', text: 'On a 7, everyone beside Old Ruins takes 1 Glimmer.' },
  oracle: { name: 'The Oracle', text: 'Before each round the oracle names exactly what is coming.' },
  treasure: { name: 'Buried Treasure', text: 'The first settlement beside the landmark takes 2 Glimmer and 2 random cards.' },
  relic: { name: 'The Relic', text: 'Whoever has the most settlement beside the landmark holds the relic, worth 2 renown.' },
  favour: { name: "Heaven's Favour", text: 'Each round one kind of land is favoured and pays one extra.' },
  capital: { name: 'All Roads Lead Here', text: 'Each round, everyone whose route touches the landmark takes 1 random basic card.' },
  market: { name: 'Market Day', text: 'Each round one resource is in demand: the bank takes it at 2 for 1.' },
  churn: { name: 'The Churning Sea', text: 'Every third round the sea gives up a gift or a poison: Glimmer for everyone on the coast, or no Fish that round.' },
  seasons: { name: 'Four Seasons', text: 'Spring: Venison pays one extra. Summer: Grain. Autumn: Timber. Winter: Grain pays nothing.' },
  karma: { name: 'What Goes Around', text: 'Rolling a double gives 1 random basic card to you and to whoever holds the fewest.' },
  tired: { name: 'Tired Soil', text: 'A tile that has paid rests until the next round.' },
  bloom: { name: 'Desert Bloom', text: 'Every third round one Barrens tile turns green and starts to pay.' },
  sink: { name: 'Sinking Land', text: 'Every third round one empty coastal tile slips under the sea.' },
  rise: { name: 'Newborn Land', text: 'Every third round new land rises from the sea.' },
};

export interface RealmDef { name: string; text: string; beasts: string[]; helpers: string[]; acts: Record<string, number>; plain?: boolean; landmark: string }
export const REALMS: Record<string, RealmDef> = {
  ember: { name: 'Emberfall', text: 'Black sand, red skies and mountains that breathe.', landmark: 'The Forge', beasts: ['zmey', 'draugr', 'basilisk'], helpers: ['phoenix', 'domovoi'], acts: { eruption: 4, quake: 2, blizzard: 0 } },
  drowned: { name: 'The Drowned Kingdom', text: 'Bell towers under the water. At low tide you can hear them.', landmark: 'The Drowned Bell', beasts: ['kraken', 'umibozu', 'banshee'], helpers: ['selkie', 'makara'], acts: { wave: 2, storm: 2, blizzard: 0 } },
  frost: { name: 'Frostmaw', text: 'White silence, blue ice, and something large on the ridge.', landmark: 'The Frozen Ship', beasts: ['yeti', 'draugr', 'kraken'], helpers: ['domovoi', 'selkie'], acts: { blizzard: 4, drought: 0, fire: 0.4 } },
  whisper: { name: 'Whisperwood', text: 'A forest that decides what you get to see.', landmark: 'The Elder Oak', beasts: ['leshy', 'midday', 'banshee'], helpers: ['kitsune', 'domovoi'], acts: { fire: 2.5, wave: 0.5 } },
  turtle: { name: 'Turtleback', text: 'Islands with a heartbeat, going somewhere slowly.', landmark: 'The First Shell', beasts: ['umibozu', 'kraken', 'leshy'], helpers: ['turtle', 'makara'], acts: { storm: 2, wave: 1.5, drift: 0 } },
  monsoon: { name: 'Monsoon Delta', text: 'A thousand channels, silver mud and houses on stilts.', landmark: 'The Lotus Shrine', beasts: ['vetala', 'basilisk', 'umibozu'], helpers: ['makara', 'kitsune'], acts: { flood: 4, drought: 0.5, blizzard: 0 } },
  salt: { name: 'Saltglass', text: 'Dunes that sing, towers of glass, water worth more than gold.', landmark: 'The Last Oasis', beasts: ['basilisk', 'midday', 'zmey'], helpers: ['phoenix', 'kitsune'], acts: { drought: 3, locusts: 3, blizzard: 0, flood: 0.3 } },
  rift: { name: 'The Rift', text: 'The continents never agreed to stay together.', landmark: 'The Hinge', beasts: ['zmey', 'yeti', 'draugr'], helpers: ['domovoi', 'phoenix'], acts: { quake: 3, landslide: 2, sinkhole: 2 } },
  sky: { name: 'Skyshard', text: 'Broken pieces of a mountain, still falling, very slowly.', landmark: 'The Anchor', beasts: ['zmey', 'banshee', 'basilisk'], helpers: ['phoenix', 'pegasus'], acts: { storm: 3, wave: 0, redtide: 0.5 } },
  hollow: { name: 'The Hollow', text: 'A country under the ground, lit by mushrooms.', landmark: 'The Crystal Heart', beasts: ['basilisk', 'vetala', 'draugr'], helpers: ['domovoi', 'kitsune'], acts: { quake: 2, landslide: 2, wave: 0, storm: 0, blizzard: 0, drought: 0.3 } },
  barrow: { name: 'Barrowlands', text: 'Green hills full of kings who sleep badly.', landmark: 'The High Barrow', beasts: ['draugr', 'banshee', 'midday', 'vetala'], helpers: ['domovoi', 'kitsune'], acts: { sickness: 2.5, badblood: 1.5 } },
  bones: { name: "Leviathan's Grave", text: 'Something enormous died here. The land grew over it.', landmark: 'The Heart', beasts: ['draugr', 'zmey', 'kraken'], helpers: ['selkie', 'phoenix'], acts: { sinkhole: 2, redtide: 1.5 } },
  olympus: { name: 'The Olympian Isles', text: 'Marble, olive trees, and gods with opinions. From Greek myth.', landmark: 'The Temple', beasts: ['hydra', 'minotaur', 'charybdis'], helpers: ['pegasus', 'phoenix'], acts: { quake: 1.5, storm: 1.5, blizzard: 0.3 } },
  roma: { name: 'The Seven Hills', text: 'Red roofs, straight roads and very old ghosts. From Roman legend.', landmark: 'The Forum', beasts: ['cacus', 'strix', 'lemures'], helpers: ['lares', 'lupa'], acts: { eruption: 2, sickness: 1.5, fire: 1.5, badblood: 1.5 } },
  meru: { name: 'Meru and the Milky Sea', text: 'A golden mountain at the centre of ringed oceans. From Indian myth.', landmark: 'Mount Meru', beasts: ['vetala', 'rakshasa', 'umibozu'], helpers: ['garuda', 'makara', 'airavata'], acts: { flood: 2, drought: 1.5, blizzard: 0.3 } },
  known: { name: 'The Known World', text: 'No magic at all. Just weather, wolves, pirates and neighbours.', landmark: 'The Old Capital', plain: true, beasts: ['wolves', 'bandits', 'pirates'], helpers: ['dolphins', 'pedlar'], acts: { star: 0, eruption: 0.5 } },
};

/** How long each event is shown, in ms at normal pace. The server adds this to turn timers; the client uses it to play them. */
export const SHOW: Record<string, number> = {
  start: 3200, round: 1500, half: 1200, roll: 3000, act: 6200, sign: 1800, erupt: 4200, tide: 3000, crack: 3400, river: 3000, night: 3000, turtle: 4200, cavein: 3400, wind: 1800,
  sink: 3600, rise: 3600, favour: 1900, market: 1600, churn: 3000, season: 2000, karma: 2000, capital: 2000, treasure: 3200, bloom: 3000, ice: 3200, driftwarn: 4600, drift: 7000, stir: 4200, took: 0, stirauto: 3400, wake: 4000, helper: 1600, hunt: 1500, drove: 3600, tithe: 1900, build: 1300, reveal: 2400, trade: 2500, bank: 2000,
  well: 1500, card: 3400, pact: 2600, pactend: 1600, betray: 4600, grudge: 3000, title: 3000, ambition: 0, clear: 1800, brace: 1800, gift: 1500, spread: 2200, restore: 1200,
  heart: 2400, final: 4200, over: 3000, ruin: 1500, calm: 2000, accuse: 2600, verdict: 4200, grit: 1300, whisper: 0, peeked: 0, skip: 900, turn: 700, quiet: 2200, notice: 1800,
  flip: 6200, landed: 2400, fates: 700, again: 1500, perk: 1700, bonus: 1100, law: 3200, bids: 4600, crown: 2600, first: 2400, honour: 3600, swapn: 2400, doom: 3800, guard: 1600, raid: 5600, beacon: 3000, collide: 7000, spin: 9000, uplift: 4600, inlet: 4200,
};
/** Some events take longer when cards change hands as well. */
export const showFor = (e: { k: string; stolen?: boolean }) => (SHOW[e.k] ?? 0) + (e.k === 'stir' && e.stolen ? 1900 : e.k === 'peeked' ? 1900 : 0);
export const PACE = { relaxed: 1.45, normal: 1, quick: 0.6 } as const;
