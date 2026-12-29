// How to play, in the order you need it.
import { BUILD_TEXT, COST, RN, TITLES, TNAME } from '../../engine/defs';
import { RCOL } from '../colors';
import { Icon } from '../icons';
import { Panel, Price } from './bits';

const LAND: [string, number][] = [['W', 0], ['C', 1], ['S', 2], ['G', 3], ['F', 4], ['M', 5], ['U', 6]];
const MOVES = matchMedia('(pointer: coarse)').matches ? [['Move', 'Drag with one finger'], ['Closer or further', 'Pinch with two fingers'], ['Turn', 'Twist two fingers'], ['Tilt', 'Slide two fingers up or down']] : [['Move', 'Drag, or use the arrow keys'], ['Closer or further', 'Scroll, pinch the trackpad, or press + and \u2212'], ['Turn and tilt', 'Hold the right button and drag, or Shift and drag'], ['Whole island', 'Press 0'], ['Another look', 'Press V']];
export function Rules({ close }: { close: () => void }) {
  return <Panel title="How to play" k="rules" close={close}>
    <p class="lead2">Settle the island, trade with your friends, and be the first to 10 renown. The island will try to stop you, and so will they.</p>
    <h3>Your turn</h3><ol class="steps"><li><b>Roll the dice.</b> Every tile with that number pays, to everyone who lives beside it. A camp collects 1 card, a town 2, a stronghold 2 and nothing ever shuts it.</li><li><b>Trade and build</b> as much as you like. Trade with players, or with the bank.</li><li><b>End your turn.</b> With 6 or more players, the player across the table may build during your turn too.</li></ol>
    <h3>Moving around the map</h3><ul class="moves">{MOVES.map(([a, b]) => <li><b>{a}</b><span>{b}</span></li>)}</ul><p>The buttons at the bottom left do the same, and one of them brings back the whole island. Tap any tile, number or creature to read about it.</p>
    <h3>What the land gives</h3><ul class="lands">{LAND.map(([t, r]) => <li><i style={{ background: RCOL[r] }}><Icon n={`r${r}`} s={20} /></i><span><b>{RN[r]}</b><small>{TNAME[t]}</small></span></li>)}</ul><p>Timber, Clay and Stone are materials. Grain, Fish and Venison are food. Glimmer is rare and magical.</p>
    <h3>What things cost</h3><ul class="prices">{(['trail', 'lane', 'camp', 'town', 'hold'] as const).map((k) => <li><Icon n={k} s={28} /><span><b>{BUILD_TEXT[k].name}</b><Price c={COST[k]} /><small>{BUILD_TEXT[k].gives}</small></span></li>)}</ul><p>A new camp must be two corners away from any other settlement. A split colour means any of those cards will do.</p>
    <h3>When a 7 is rolled</h3><p>Nobody collects. Whoever holds too many cards gives away a third of them. Then the player who rolled sends a creature somewhere and takes 1 card from someone living there.</p>
    <h3>Creatures and helpers</h3><p>Creatures wake when round 2 begins. One stops its tile from paying and has one bad habit. Tap it to read about it. On your turn you can pay to drive it off for a round: your first two hunts are worth 1 renown each.</p><p>Helpers do good, all by themselves. Live beside one and you get its help for free. When a new round begins, they usually wander to another tile close by. The Beast Whistle card can call one to you.</p>
    <h3>Acts of God</h3><p>From round 2 the sky may strike: earthquakes, tidal waves, fires, floods and more. Watch the sign at the top left. It hints at the next round. Bracing a settlement costs 1 material and keeps it safe until the end of the next round.</p>
    <h3>The Wishing Well</h3><p>Throw in 3 different cards and pick 1 of 2 Well cards. Mostly food brings Hearth cards, mostly materials Craft cards, any Glimmer a Hex card. The wandering witch makes it 1 card cheaper for whoever lives beside her.</p>
    <h3>Falling behind?</h3><p>Every roll that pays you nothing gives you 1 Grit. 3 Grit buy any basic card and 5 buy an extra roll. Creatures can't be sent at players with 3 renown or less.</p>
    <h3>Pacts and betrayal</h3><p>You can lend cards, promise safe passage or share a harbour. The game keeps the promise for you. Break it, and the other player gets a grudge: they may take a card from you or stop your trades.</p>
    <h3>Renown</h3><p>A camp is worth 1, a town 2, a stronghold 3. Two or three of these titles are in play each game, worth 2 each:</p><ul class="renown">{Object.values(TITLES).map((t) => <li><span><b>{t.name}</b> {t.text}</span><small>from {t.min}</small></li>)}</ul><p>When someone reaches the target, everyone still to play gets one more turn. Then the most renown wins.</p>
    <h3>Playing against the island</h3><p>In Island's Wrath and The Betrayer you add your renown together and win or lose as one group. Every disaster and every 7 adds 1 Ruin, and every creature still awake when a round begins adds 1 more. Reach the shared goal before Ruin is full.</p></Panel>;
}
