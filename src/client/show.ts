// Which island turns behind the home screen and the lobby.
import { MAPS } from '../engine/maps';
import { S } from './store';

const FINE = ['olympus-1', 'meru-3', 'ember-3', 'turtle-1', 'roma-2', 'known-1', 'sky-2', 'frost-3', 'monsoon-2', 'hollow-1', 'bones-2', 'salt-1', 'whisper-1', 'drowned-2', 'rift-3', 'barrow-1'].filter((id) => MAPS.some((m) => m.id === id));
let i = Math.floor(Math.random() * FINE.length);
/** The map to show now: the chosen one in the lobby, otherwise a favourite. */
export const showcase = () => { const s = S.room?.set; return S.screen === 'lobby' && s && s.map !== 'random' ? s.map : FINE[i % FINE.length]; };
export const nextShow = () => { i++; };
