// One answer to "can this game start?", used by the server and by the lobby screen.
import { mapById } from './maps';
import type { Settings } from './types';

/** Why this many players can't start with these settings, or '' when they can. */
export function blocked(set: Settings, n: number): string {
  if (n < 2) return 'You need at least 2 players. You can add practice players.';
  if (set.mode === 'betrayer' && n < 4) return 'The Betrayer needs at least 4 players.';
  if (set.mode === 'teams' && (n % set.teamSize || n / set.teamSize < 2)) return `Alliances of ${set.teamSize} need ${set.teamSize * 2}${set.teamSize === 2 ? ', 6, 8 or 10' : ' or 9'} players. You are ${n}.`;
  const m = set.map === 'random' ? undefined : mapById(set.map);
  return m && (n > m.max || n < m.min) ? `${m.name} is for ${m.min} to ${m.max} players. You are ${n}.` : '';
}
