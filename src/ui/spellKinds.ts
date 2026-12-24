// Feedback 2026-12-23: "their effect should be shown, we also need symbols, icons and images, to help categorize the
// spells". What kind of spell each one is (worked out from the spell data, so a new spell gets a kind by itself), its
// numbers for a hero, and which picture goes in which prepared slot. No React here: SpellPicker.tsx draws it.
import { DOMAINS, SPELLS, bonusSpells, parsePrepared, spellsPerDay, type SpellDef } from '../engine/data/spells';
import type { CharacterSheet, Modifier } from '../engine/types';

export type SpellKind = 'attack' | 'heal' | 'protect' | 'strengthen' | 'weaken' | 'control' | 'terrain' | 'utility';

/** Every kind in the order the pickers show them. */
export const SPELL_KINDS: { id: SpellKind; label: string; hint: string }[] = [
  { id: 'attack', label: 'Attack', hint: 'Deals damage' },
  { id: 'heal', label: 'Healing', hint: 'Gives back hit points or saves the dying' },
  { id: 'protect', label: 'Protection', hint: 'Makes you or an ally harder to hurt' },
  { id: 'strengthen', label: 'Strengthen', hint: 'Makes you or an ally better at something' },
  { id: 'weaken', label: 'Weaken', hint: 'Makes a foe worse at something' },
  { id: 'control', label: 'Control', hint: 'Stops a foe from acting freely' },
  { id: 'terrain', label: 'Terrain', hint: 'Changes the ground or the air: grease, webs, fog' },
  { id: 'utility', label: 'Utility', hint: 'Ends magic or bad conditions' },
];
export const kindLabel = (k: SpellKind) => SPELL_KINDS.find((x) => x.id === k)!.label;

const DEFENCE = new Set<Modifier['target']>(['ac', 'fort', 'ref', 'will', 'armorEnh', 'hp', 'cmd', 'cmdTrip', 'cmdBullRush']);

/** The kind of a spell, from what its effect does (a buff that only defends is Protection, any other is Strengthen). */
export function spellKind(s: SpellDef): SpellKind {
  const e = s.effect;
  switch (e.kind) {
    case 'damage': case 'missiles': case 'dot': case 'spiritualWeapon': return 'attack';
    case 'heal': case 'stabilize': return 'heal';
    case 'strPenalty': return 'weaken';
    case 'colorSpray': case 'sleep': return 'control';
    case 'condition': return s.tags.includes('debuff') ? 'weaken' : 'control';
    case 'zone': return 'terrain';
    case 'buff': return (e.mods?.(1) ?? []).every((m) => DEFENCE.has(m.target)) && !e.sizeStep && !e.flags?.trueStrike && !e.flags?.haste ? 'protect' : 'strengthen';
    case 'dispel': case 'remove': return 'utility';
  }
}

const TARGET_WORDS: Partial<Record<Modifier['target'], string>> = {
  ac: 'AC', attack: 'attack rolls', meleeAttack: 'melee attack rolls', rangedAttack: 'ranged attack rolls', damage: 'weapon damage', meleeDamage: 'melee damage',
  fort: 'Fortitude', ref: 'Reflex', will: 'Will', init: 'initiative', speed: 'ft speed', weaponEnh: 'weapon', armorEnh: 'armour',
  weaponSizeRanged: 'bow damage size', weaponSizeMelee: 'melee damage size',
  'ability:str': 'Strength', 'ability:dex': 'Dexterity', 'ability:con': 'Constitution', 'ability:int': 'Intelligence', 'ability:wis': 'Wisdom', 'ability:cha': 'Charisma',
  'skill:perception': 'Perception', 'skill:acrobatics': 'Acrobatics', 'skill:bluff': 'Bluff', 'skill:senseMotive': 'Sense Motive', 'skill:stealth': 'Stealth',
};

/** Bonuses in words: "+1 attack rolls, +1 all saves". */
function modWords(mods: Modifier[]): string {
  const saves = (['fort', 'ref', 'will'] as const).map((t) => mods.find((m) => m.target === t)?.value);
  const allSaves = saves[0] !== undefined && saves.every((v) => v === saves[0]);
  const sg = (n: number) => (n < 0 ? `−${-n}` : `+${n}`);
  const out = mods.filter((m) => !(allSaves && ['fort', 'ref', 'will'].includes(m.target))).map((m) => `${sg(m.value)} ${TARGET_WORDS[m.target] ?? m.target}`);
  if (allSaves) out.push(`${sg(saves[0]!)} all saves`);
  return out.join(', ');
}

const tidy = (dice: string) => dice.replace(/\+0$/, '');
const rounds = (n: number | string) => (n === Infinity ? 'The whole bout' : `${n} round${n === 1 ? '' : 's'}`);

/** What the spell does in numbers at a caster level: damage or healing dice, bonuses, how long a condition lasts. */
export function spellNumbers(s: SpellDef, cl: number, o: { capUp?: number; damageBonus?: number; toHit?: number } = {}): [string, string][] {
  const e = s.effect;
  const extra = o.damageBonus ? ` +${o.damageBonus}` : '';
  switch (e.kind) {
    case 'damage': {
      const out: [string, string][] = [['Damage', `${tidy(e.dice(cl, o.capUp ?? 0))}${extra} ${e.energy}`]];
      if (e.rider) out.push(['Also', `${e.rider.cond}, ${rounds(e.rider.rounds).toLowerCase()}`]);
      return out;
    }
    case 'missiles': return [['Damage', `${Math.min(5, 1 + Math.floor((cl - 1) / 2))} × (1d4+1)${extra} force`]];
    case 'dot': { const n = e.extraRounds(cl); return [['Damage', `${e.first} ${e.energy}${n ? `, then ${e.then} for ${rounds(n)}` : ''}`]]; }
    case 'spiritualWeapon': return [['Damage', `${tidy(`1d8+${Math.min(5, Math.floor(cl / 3))}`)} force a turn`], ...(o.toHit === undefined ? [] : [['To hit', `${o.toHit < 0 ? '−' : '+'}${Math.abs(o.toHit)}`] as [string, string]])];
    case 'heal': return [['Heals', `${tidy(e.dice(cl))} HP`]];
    case 'strPenalty': return [['Strength', `−(${tidy(e.dice(cl))})`]];
    case 'condition': return [['Foe is', e.cond], ['Lasts', rounds(e.rounds(cl))]];
    case 'sleep': return [['Affects', `${e.hdTotal} Hit Dice of foes`]];
    case 'buff': {
      const out: [string, string][] = [];
      const mods = e.mods?.(cl) ?? [];
      if (mods.length) out.push(['Gives', modWords(mods)]);
      if (e.tempHp) out.push(['Temporary HP', tidy(e.tempHp(cl))]);
      if (e.images) out.push(['Images', tidy(e.images(cl))]);
      if (e.flags?.concealment) out.push(['Foes miss', `${e.flags.concealment}%`]);
      if (e.flags?.invisible) out.push(['Foes miss', '50%']);
      return out;
    }
    default: return [];
  }
}

/** One prepared slot as shown: a spell (or empty), which extra slot it is, and whether it takes two slots. */
export interface SlotView { id?: string; extra?: 'domain' | 'school' | 'free'; double?: boolean }

/** The prepared slots of a level as the engine filled them (generator.ts prepareSpells): the normal slots in pick order,
 *  empty ones, then the specialist wizard's school slot and the cleric's domain slot. */
export function slotRow(g: CharacterSheet, L: number, statMod: number): SlotView[] {
  const have = [...(g.spells?.[L] ?? [])];
  const base = spellsPerDay(g.classId, g.level, g.archetype)[L] ?? 0;
  const count = base + bonusSpells(statMod, L);
  const schoolOf = (id: string) => SPELLS[parsePrepared(id).spell]?.school;
  const tail: SlotView[] = [];
  if (g.classId === 'cleric' && L > 0) {
    const dom = g.domains?.map((d) => DOMAINS[d]?.spells[L - 1]).find((id) => !!id && !!SPELLS[id]);
    if (dom && have[have.length - 1] === dom) { have.pop(); tail.unshift({ id: dom, extra: 'domain' }); }
  }
  const specialist = g.classId === 'wizard' && g.archetype !== 'exploiter' && !!g.school && g.school !== 'universalist' && L > 0 && base > 0;
  if (specialist) {
    // the engine puts the school spell last, and only when a pick is of the school
    const own = have.length > 0 && have.some((id) => schoolOf(id) === g.school) && schoolOf(have[have.length - 1]) === g.school ? have.pop() : undefined;
    tail.unshift({ id: own, extra: 'school' });
  }
  const opp = specialist ? g.opposition ?? [] : [];
  const out: SlotView[] = have.map((id) => (L > 0 && opp.includes(schoolOf(id) ?? '') ? { id, double: true } : { id }));
  const used = out.reduce((n, s) => n + (s.double ? 2 : 1), 0);
  for (let i = used; i < count; i++) out.push({});
  return [...out, ...tail];
}
