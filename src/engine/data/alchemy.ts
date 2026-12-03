import type { Ability, CharacterSheet } from '../types';

// PF1 Advanced Player's Guide alchemist (OGL), capped at 6th level (E6).

/** Extracts per day by alchemist level (index = extract level; alchemists have no 0-level extracts). */
export const EXTRACTS_PER_DAY: Record<number, number[]> = { 1: [0, 1], 2: [0, 2], 3: [0, 3], 4: [0, 3, 1], 5: [0, 4, 2], 6: [0, 4, 3] };

/** Bombs per day: alchemist level + Int modifier. */
export const bombsPerDay = (level: number, intMod: number) => Math.max(0, level + intMod);
/** Bomb damage dice: 1d6 at 1st, +1d6 at every odd level. */
export const bombDice = (level: number) => Math.ceil(level / 2);
/** Splash Reflex DC: 10 + ½ alchemist level + Int modifier. */
export const bombDC = (level: number, intMod: number) => 10 + Math.floor(level / 2) + intMod;
/** Poison resistance (2nd: +2, 5th: +4) on saves against poison. */
export const poisonResistance = (sheet?: CharacterSheet) => (sheet?.classId !== 'alchemist' || sheet.archetype === 'grenadier' ? 0 : sheet.level >= 5 ? 4 : sheet.level >= 2 ? 2 : 0);

/**
 * Alchemist archetypes the forum used. Grenadier (PFS Field Guide): one martial weapon proficiency (replaces Brew
 * Potion); Alchemical Weapon at 2nd (replaces poison resistance); Precise Bombs as a bonus discovery at 2nd (replaces
 * poison use); Directed Blast at 6th.
 */
export const ALCHEMIST_ARCHETYPES: Record<string, { name: string; desc: string; bonusDiscoveries: { level: number; id: string }[] }> = {
  grenadier: { name: 'Grenadier', desc: 'One martial weapon; Precise Bombs free at 2nd; no poison resistance.', bonusDiscoveries: [{ level: 2, id: 'precise_bombs' }] },
};

export type MutagenStat = 'str' | 'dex' | 'con';
/** Who brews a mutagen: alchemists, and mutagenic mauler brawlers (brawler level as alchemist level). */
export const hasMutagen = (s?: CharacterSheet) => s?.classId === 'alchemist' || (s?.classId === 'brawler' && s.archetype === 'mutagenic_mauler');
/** Mutagen: +4 alchemical to the physical score, −2 to its mental partner, +2 natural armor; 10 minutes per level. */
export const MUTAGEN_PENALTY: Record<MutagenStat, Ability> = { str: 'int', dex: 'wis', con: 'cha' };
export const mutagenRounds = (level: number) => 100 * level;

export type BombVariant = 'fire' | 'acid' | 'smoke' | 'stink' | 'tanglefoot';

export interface DiscoveryDef {
  id: string;
  name: string;
  desc: string;
  /** Another discovery needed first. */
  requires?: string;
  /** Bomb discoveries marked * in the APG: only one may modify each bomb. */
  variant?: BombVariant;
}

/** Discoveries the forum's alchemists took (gained at 2nd, 4th and 6th level). */
export const DISCOVERIES: Record<string, DiscoveryDef> = {
  smoke_bomb: { id: 'smoke_bomb', name: 'Smoke Bomb', variant: 'smoke', desc: 'A bomb can also fill a 10-ft radius with thick smoke (as fog cloud) for 1 round per level.' },
  stink_bomb: { id: 'stink_bomb', name: 'Stink Bomb', variant: 'stink', requires: 'smoke_bomb', desc: 'The smoke is a stinking cloud (Fort vs the bomb DC or nauseated) filling a 10-ft radius for 1 round.' },
  tanglefoot_bomb: { id: 'tanglefoot_bomb', name: 'Tanglefoot Bomb', variant: 'tanglefoot', desc: 'A direct hit glues the target (Reflex vs the bomb DC or entangled and stuck, like a tanglefoot bag); splash entangles on a failed save.' },
  acid_bomb: { id: 'acid_bomb', name: 'Acid Bomb', variant: 'acid', desc: 'The bomb deals acid damage instead of fire; a direct hit deals another 1d6 acid the next round.' },
  precise_bombs: { id: 'precise_bombs', name: 'Precise Bombs', desc: 'Your bombs\' splash never hits you or your allies (you choose up to Int-modifier squares to spare).' },
};

/** Discoveries in effect: the first ½-level entries of the sheet's ordered list whose prerequisites come earlier. */
export function activeDiscoveries(sheet?: CharacterSheet): string[] {
  if (!sheet || sheet.classId !== 'alchemist') return [];
  const bonus = (ALCHEMIST_ARCHETYPES[sheet.archetype ?? '']?.bonusDiscoveries ?? []).filter((b) => b.level <= sheet.level).map((b) => b.id);
  const n = Math.floor(sheet.level / 2) + bonus.length;
  const out: string[] = [...bonus];
  for (const id of sheet.discoveries ?? []) {
    if (out.length >= n) break;
    const d = DISCOVERIES[id];
    if (!d || out.includes(id) || (d.requires && !out.includes(d.requires))) continue;
    out.push(id);
  }
  return out;
}

export function bombVariants(sheet?: CharacterSheet): BombVariant[] {
  return ['fire', ...activeDiscoveries(sheet).map((id) => DISCOVERIES[id].variant).filter((v): v is BombVariant => !!v)];
}

export const VARIANT_LABEL: Record<BombVariant, string> = { fire: 'Bomb', acid: 'Acid bomb', smoke: 'Smoke bomb', stink: 'Stink bomb', tanglefoot: 'Tanglefoot bomb' };
