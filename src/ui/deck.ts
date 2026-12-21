// The battle "action deck": sorts the action menu into tabs, keeps only what the character can do right now, and
// finds the card that matches the coach's suggestion. Pure functions (tested in deck.test.ts).
import type { Action } from '../engine/combat';
import type { MenuEntry } from '../engine/preview';

export type DeckTab = 'attack' | 'move' | 'maneuver' | 'magic' | 'items' | 'other';
export const DECK_TABS: { id: DeckTab; label: string; icon: string }[] = [
  { id: 'attack', label: 'Attack', icon: '⚔️' },
  { id: 'move', label: 'Move', icon: '👣' },
  { id: 'maneuver', label: 'Maneuvers', icon: '🤼' },
  { id: 'magic', label: 'Magic & powers', icon: '✨' },
  { id: 'items', label: 'Items', icon: '🧪' },
  { id: 'other', label: 'Other', icon: '🛡️' },
];

const PREFIX: Record<string, DeckTab> = {
  attack: 'attack', full: 'attack', charge: 'attack', cdg: 'attack', twf: 'attack', flurry: 'attack', sc: 'attack', bomb: 'attack', draw: 'attack',
  move: 'move', withdraw: 'move', doubleMove: 'move', run: 'move', step: 'move', standUp: 'move', edge: 'move', pick: 'move',
  mnv: 'maneuver', trip: 'maneuver', feint: 'maneuver', grapple: 'maneuver', escape: 'maneuver',
  cast: 'magic', channel: 'magic', power: 'magic', moon: 'magic', hex: 'magic', rev: 'magic', sla: 'magic', recall: 'magic', arcane: 'magic',
  mutagen: 'magic', rage: 'magic', perf: 'magic', sug: 'magic', flicker: 'magic', ki: 'magic', stun: 'magic', ko: 'magic', swash: 'magic', flex: 'magic', bond: 'magic',
  item: 'items', school: 'magic',
  totalDefense: 'other', delay: 'other', hide: 'other', search: 'other', wake: 'other', shake: 'other',
};

export function deckTab(e: MenuEntry): DeckTab {
  if (e.group === 'spell') return 'magic';
  if (e.group === 'item') return 'items';
  if (e.group === 'maneuver') return 'maneuver';
  return PREFIX[e.id.split(':')[0]] ?? 'other';
}

export interface DeckView {
  tabs: { id: DeckTab; label: string; icon: string; lit: number; total: number }[];
  /** Entries for the open tab: available ones first (menu order), then unavailable ones if asked for. */
  shown: MenuEntry[];
  hidden: number;
}

export function deckView(menu: MenuEntry[], tab: DeckTab, showAll: boolean): DeckView {
  const tabs = DECK_TABS.map((t) => {
    const all = menu.filter((e) => deckTab(e) === t.id);
    return { ...t, lit: all.filter((e) => e.available).length, total: all.length };
  });
  const inTab = menu.filter((e) => deckTab(e) === tab);
  const lit = inTab.filter((e) => e.available);
  const dark = inTab.filter((e) => !e.available);
  const pinned = dark.filter((e) => e.pinned);
  return { tabs, shown: showAll ? [...lit, ...dark] : [...lit, ...pinned], hidden: showAll ? 0 : dark.length - pinned.length };
}

/** The tab to open on a new turn: the coach's pick, else the first with something to do (Attack first). */
export function defaultTab(menu: MenuEntry[], coachId?: string): DeckTab {
  const c = coachId ? menu.find((e) => e.id === coachId) : undefined;
  if (c) return deckTab(c);
  return DECK_TABS.find((t) => menu.some((e) => e.available && deckTab(e) === t.id))?.id ?? 'attack';
}

/** The menu card that performs the coach's suggested action (or undefined). */
export function entryForAction(menu: MenuEntry[], a: Action): string | undefined {
  const find = (pred: (id: string) => boolean) => menu.find((e) => e.available && pred(e.id))?.id;
  const x = a as unknown as Record<string, string | number | boolean | undefined>;
  switch (a.type) {
    case 'attack': return find((id) => id === `attack:${x.weapon}`) ?? find((id) => id.startsWith('attack:'));
    case 'fullAttack': return x.twf ? find((id) => id.startsWith('twf:')) : find((id) => id === (a.maneuvers?.length ? `full:${x.weapon}:${a.maneuvers[0].maneuver}` : `full:${x.weapon}`)) ?? find((id) => id.startsWith('full:'));
    case 'charge': return find((id) => id === `charge:${x.weapon}`) ?? find((id) => id.startsWith('charge:'));
    case 'coupDeGrace': return find((id) => id.startsWith('cdg:'));
    case 'move': return find((id) => id === 'move');
    case 'withdraw': return find((id) => id === 'withdraw');
    case 'doubleMove': return find((id) => id === 'doubleMove');
    case 'run': return find((id) => id === 'run');
    case 'step': return find((id) => id === 'step');
    case 'standUp': return find((id) => id === 'standUp');
    case 'cast': return find((id) => id === `cast:${x.spell}:${x.level}`) ?? find((id) => id.startsWith(`cast:${x.spell}:`));
    case 'spellCombat': return find((id) => id.startsWith(`sc:${x.spell}`));
    case 'maneuver': return find((id) => id === `mnv:${x.maneuver}`);
    case 'trip': return find((id) => id === 'trip' || id === 'mnv:trip');
    case 'feint': return find((id) => id === 'feint');
    case 'grapple': return find((id) => id === 'grapple');
    case 'hex': return find((id) => id.startsWith(`hex:${x.hex}`));
    case 'moonbeam': return find((id) => id === 'moon:moonbeam');
    case 'flicker': return find((id) => id === 'flicker');
    case 'channel': return find((id) => id === 'channel');
    case 'domainPower': return find((id) => id.startsWith(`power:${x.power}`));
    case 'useItem': return find((id) => id === `item:${x.item}`);
    case 'bomb': return find((id) => id.startsWith('bomb:'));
    case 'flurry': return find((id) => id.startsWith('flurry:'));
    case 'totalDefense': return find((id) => id === 'totalDefense');
    case 'rage': return find((id) => id === (x.on ? 'rage:on' : 'rage:off'));
    case 'perform': return find((id) => id === `perf:${x.id}` || id.startsWith(`perf:${x.id}:`));
    case 'suggest': return find((id) => id.startsWith('sug:'));
    case 'endPerformance': return find((id) => id === 'perf:end');
    case 'luck': return find((id) => id === (x.on ? 'luck:on' : 'luck:off'));
    case 'draw': return find((id) => id === `draw:${x.weapon}`);
    default: return undefined;
  }
}

/** The four-button command menu (BATTLE_UI_TACTICS_PLAN step 2): Move · Act ▸ · End turn · Status.
 *  Move opens the Move tab's cards; Act opens every other tab. Counts what is possible now, says why Move is greyed,
 *  and marks the button that holds the coach's pick. */
export interface CommandTop {
  move: { lit: number; reason?: string; suggested: boolean };
  act: { lit: number; reason?: string; suggested: boolean };
}
export function commandTop(menu: MenuEntry[], coachId?: string): CommandTop {
  const moves = menu.filter((e) => deckTab(e) === 'move');
  const acts = menu.filter((e) => deckTab(e) !== 'move');
  const coachTab = coachId ? menu.find((e) => e.id === coachId) : undefined;
  const moveLit = moves.filter((e) => e.available).length;
  const actLit = acts.filter((e) => e.available).length;
  return {
    move: { lit: moveLit, suggested: !!coachTab && deckTab(coachTab) === 'move',
      reason: moveLit ? undefined : (moves.find((e) => e.id === 'move')?.reason ?? moves[0]?.reason ?? 'No movement left this turn.') },
    act: { lit: actLit, suggested: !!coachTab && deckTab(coachTab) !== 'move', reason: actLit ? undefined : 'Nothing else is possible this turn.' },
  };
}

/** The tab Act opens on: the coach's pick if it isn't a move, else the first act tab with something to do. */
export function actTab(menu: MenuEntry[], current: DeckTab, coachId?: string): DeckTab {
  if (current !== 'move') return current;
  const c = coachId ? menu.find((e) => e.id === coachId) : undefined;
  if (c && deckTab(c) !== 'move') return deckTab(c);
  return DECK_TABS.find((t) => t.id !== 'move' && menu.some((e) => e.available && deckTab(e) === t.id))?.id ?? 'attack';
}
