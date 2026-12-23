// Status words over figures (B4, playtest 2026-12-17: "the status of the enemy should be indicated clearly"). FFT puts a
// balloon over a unit ("ZZZ", "DA") and lists statuses on its panel; we show one short word with its rounds left, cycling
// when there are several, coloured by kind. Pure, so it is unit-tested.
import { effectWord } from '../engine/magic';
import { has, type Combatant } from '../engine/combat';
import { spellArtFor } from './itemArt';

export type StatusTone = 'stop' | 'bad' | 'good';
export interface StatusWord { word: string; tone: StatusTone; rounds?: number; what: string }

const WORDS: Record<string, string> = {
  paralyzed: 'PARALYZED', asleep: 'ASLEEP', stunned: 'STUNNED', dazed: 'DAZED', halted: 'HALTED', unconsciousFx: 'OUT COLD',
  staggered: 'STAGGERED', nauseated: 'NAUSEATED', sickened: 'SICKENED', shaken: 'SHAKEN', frightened: 'FRIGHTENED',
  entangled: 'ENTANGLED', webbed: 'STUCK', blinded: 'BLINDED', dazzled: 'DAZZLED', fatigued: 'FATIGUED', rage: 'RAGING',
  mutagen: 'MUTAGEN', invisibility: 'INVISIBLE', haste: 'HASTED', slow: 'SLOWED', enlarge_person: 'ENLARGED',
  reduce_person: 'REDUCED', totalDefense: 'DEFENDING',
};
/** What a word means, in one line (tooltips and the tile box). */
const MEANS: Record<string, string> = {
  HELD: "can't move or act; a new Will save each round", PARALYZED: "helpless: can't move or act", ASLEEP: 'helpless; a slap wakes them',
  STUNNED: "can't act, drops what it holds, −2 AC", DAZED: "can't act", STAGGERED: 'one move or standard action a turn',
  NAUSEATED: 'only a move action', SICKENED: '−2 attacks, damage, saves, checks', SHAKEN: '−2 attacks, saves, checks',
  FRIGHTENED: 'must flee', ENTANGLED: '−2 attack, −4 Dex, half speed', STUCK: "can't move until it breaks free",
  BLINDED: '50% miss chance, −2 AC, loses Dex to AC', PRONE: '−4 melee attacks; +4 AC vs ranged, −4 AC vs melee',
  GRAPPLED: "−2 attacks, −4 Dex, can't move", ENLARGED: 'Large: +2 Str, −2 Dex, −1 attack and AC, 10-ft reach',
};

/** The words for one figure, most important first: can't act, then other harm, then help. */
export function statusWords(c: Combatant): StatusWord[] {
  const out: StatusWord[] = [];
  if (has(c, 'prone')) out.push({ word: 'PRONE', tone: 'bad', what: MEANS.PRONE });
  if (c.grapple) out.push({ word: 'GRAPPLED', tone: 'bad', what: MEANS.GRAPPLED });
  for (const e of c.effects) {
    if (e.id.endsWith('_immune') || e.flags?.hidden) continue;
    // FFT names the status itself (Protect, Haste): use the effect's own name when it is short, else a generic word
    let word = WORDS[e.id] ?? (e.name.length <= 14 && !/[(:]/.test(e.name) ? e.name.toUpperCase() : effectWord(e)?.toUpperCase());
    if (!word) continue;
    if (e.id === 'paralyzed' && e.flags?.saveEachRound) word = 'HELD';
    word = word.replace(/!$/, '');
    const stop = !!(e.flags?.noActions || e.flags?.helpless);
    const rounds = Number.isFinite(e.rounds) && e.rounds < 100 ? e.rounds : undefined; // hours-long buffs: no count
    out.push({ word, tone: e.harmful ? (stop ? 'stop' : 'bad') : 'good', rounds, what: MEANS[word] ?? `${e.name} (${e.source})` });
  }
  const rank = { stop: 0, bad: 1, good: 2 } as const;
  return out.sort((a, b) => rank[a.tone] - rank[b.tone]);
}

/** The label drawn over the figure at this tick: one word (cycling), its rounds, and how many more there are.
 *  Only harmful words go on the map (buffs would crowd it); the unit card and the tooltip list them all. */
export function plateText(all: StatusWord[], tick: number): { text: string; tone: StatusTone } | null {
  const words = all.filter((w) => w.tone !== 'good');
  if (!words.length) return null;
  const w = words[tick % words.length];
  return { text: `${w.word}${w.rounds !== undefined ? ` ${w.rounds}` : ''}${words.length > 1 ? ` +${words.length - 1}` : ''}`, tone: w.tone };
}

/** B6.5: what is helping a fighter, as spell icons at its shoulder (the words above the head show only what is wrong).
 *  An effect counts when it isn't harmful and has a spell picture of its own (a potion's effect uses its spell's); the
 *  rest are counted in `more`. Longest-lasting last, so a short buff about to end stays on top. */
export function buffIcons(c: Combatant, max = 3): { icons: { id: string; src: string; name: string; rounds?: number }[]; more: number } {
  const good = c.effects.filter((e) => !e.harmful && !e.id.endsWith('_immune') && !e.flags?.hidden);
  const withArt = good.map((e) => ({ e, src: spellArtFor(e.id) })).filter((x): x is { e: typeof good[number]; src: string } => !!x.src);
  withArt.sort((a, b) => (a.e.rounds ?? 0) - (b.e.rounds ?? 0));
  const icons = withArt.slice(0, max).map(({ e, src }) => ({ id: e.id, src, name: e.name, rounds: Number.isFinite(e.rounds) && e.rounds < 100 ? e.rounds : undefined }));
  return { icons, more: good.length - icons.length };
}
