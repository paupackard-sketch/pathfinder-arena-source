// Small touches on the colosseum grounds (HUB_PLAN H5): marble statues of the real champions from the saves on this
// computer beside the Hall of Honor door, the tavern's scrying screen showing your last bout, and signs that say what
// each door opens. Pure logic: no DOM, so tests can use it.
import type { BoutRecord, CampaignState } from '../../engine/campaign';
import type { CharacterSheet } from '../../engine/types';
import type { Cell, Place } from './groundsMap';

/** The two plinths flanking the Hall of Honor door (solid, with or without a statue). */
export const PLINTHS: Cell[] = [[20, 5], [23, 5]];

export interface Champion {
  name: string;
  sheet: CharacterSheet;
  /** The player whose hero it is (with their icon), when it is not yours. */
  player?: string;
  difficulty: string;
  bout: number;
  wins: number;
  losses: number;
}

/** Every champion (a hero who won the Title Bout) among the heroes on this computer, yours first, earliest title first. */
export function championsOf(mine: CampaignState | null, others: { playerName: string; playerIcon: string; state: CampaignState }[]): Champion[] {
  const one = (st: CampaignState, player?: string): Champion[] => (st.champion ? [{
    name: st.gladiator.name, sheet: st.gladiator, player, difficulty: st.champion.difficulty, bout: st.champion.bout,
    wins: st.gladiator.record.wins, losses: st.gladiator.record.losses,
  }] : []);
  const theirs = others.flatMap((h) => one(h.state, `${h.playerIcon} ${h.playerName}`)).sort((a, b) => a.bout - b.bout);
  return [...(mine ? one(mine) : []), ...theirs];
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const article = (s: string) => (/^[aeiou]/i.test(s) ? 'an' : 'a');

/** What the plaque on a plinth says. */
export function plaqueText(c: Champion | undefined): string {
  if (!c) return 'An empty plinth of white marble. The plaque reads: "For the next Champion of the Colosseum." Win the Title Bout and your statue stands here.';
  const who = `${c.sheet.raceId} ${c.sheet.classId}`.replace(/_/g, ' ');
  return `A marble statue of ${c.name}, ${article(who)} ${who}. The plaque reads: "Champion of the Colosseum (${cap(c.difficulty)}), `
    + `crowned in bout ${c.bout}. Record ${c.wins}–${c.losses}."${c.player ? ` A hero of ${c.player}.` : ''}`;
}

/** What you see when you walk up to the Hall of Honor door. */
export function hallText(champs: Champion[], hall: CampaignState['hall']): string {
  const parts: string[] = [];
  parts.push(champs.length
    ? `Statues of the champions line the hall: ${champs.map((c) => c.name).join(', ')}.`
    : 'The champions\' plinths are still empty.');
  if (hall?.length) parts.push(`Busts of the league's retired greats stand inside: ${hall.slice(-4).map((h) => `${h.name} (level ${h.level})`).join(', ')}.`);
  return parts.join(' ');
}

const theArena = (name: string) => (/^the /i.test(name) ? 'the' + name.slice(3) : 'the ' + name);
/** The tavern's scrying screen: your last bout, or the day's bouts when you have none yet. */
export function tavernText(history: BoutRecord[], arenaName: (id: string) => string): string {
  const b = history[0];
  if (!b) return 'Scrying screens over the bar replay the day\'s bouts. None of them are yours yet.';
  const how = b.won ? 'your win' : b.won === null ? 'your draw' : 'your defeat';
  const gain = b.xp || b.gold ? ` (+${b.xp.toLocaleString()} XP, +${b.gold.toLocaleString()} gp)` : '';
  const cheer = b.won ? 'The regulars raise their mugs to you.' : b.won === null ? 'The regulars argue about who really won.' : 'The regulars wince, then buy you a drink.';
  return `The scrying screen over the bar replays ${how} in bout ${b.round} against ${b.npcs.join(' & ')} in ${theArena(arenaName(b.arenaId))}${gain}${b.family ? ', a family bout' : ''}. ${cheer}`;
}

/** The result shown on the screen by the tent on the map: 'won', 'lost', 'draw', or null before your first bout. */
export const screenResult = (history: BoutRecord[]): 'won' | 'lost' | 'draw' | null =>
  !history[0] ? null : history[0].won ? 'won' : history[0].won === null ? 'draw' : 'lost';

/** A door's sign: what it opens ("Market", "Hero & inventory · Deck"), or nothing for places you only look at. */
export const signText = (p: Place): string => (p.opens ?? []).map((o) => o.label).join(' · ');
