import { describe, expect, it } from 'vitest';
import { RACES, racialSaveBonus, raceProficient, traitNames } from './data/races';
import { WEAPONS } from './data/items';
import { newGladiator } from './campaign';
import { buildStatBlock } from './character';
import { attackContext, createBattle } from './combat';
import { rollSave, spellDC, spellVs } from './magic';
import { SPELLS } from './data/spells';
import { Rng } from './rng';
import { allCards, raceTraitCardId } from '../ui/cards';
import type { CharacterSheet } from './types';

// Racial traits (feedback plan 2026-11-30, part 1): full aonprd lists, Weapon Familiarity, racial save bonuses,
// Hatred and Gnome Magic in the engine, one Codex card per trait.

const wizard = (raceId: string, weapon: string): CharacterSheet => ({ ...newGladiator({ name: 'T', styleId: 'enchanter', raceId, seed: 1 }), weapons: [{ id: weapon }] });
const atk = (s: CharacterSheet) => buildStatBlock(s).weapons.find((w) => w.weaponId !== 'unarmed')!.bonus;

function duel(a: CharacterSheet, b: CharacterSheet) {
  return createBattle({ arenaId: 'medium_rare', seed: 3, settings: { lion: false, autoAoO: true }, fighters: [
    { sheet: { ...a, preBuffs: [] }, team: 'A', controller: 'human', ai: 'tactician', pos: { x: 3, y: 3 } },
    { sheet: { ...b, preBuffs: [] }, team: 'B', controller: 'human', ai: 'tactician', pos: { x: 4, y: 3 } },
  ] });
}

describe('racial traits: data', () => {
  it('every race lists its size, speed and languages, with a rule text and a status for each trait', () => {
    for (const r of Object.values(RACES)) {
      expect(r.traits.length, r.id).toBeGreaterThanOrEqual(5);
      expect(r.traits.some((t) => t.name === 'Languages'), r.id).toBe(true);
      expect(r.traits.some((t) => /speed|slow and steady|fast/i.test(t.name)), r.id).toBe(true);
      expect(r.traits.some((t) => /^(small|medium)$/i.test(t.name)), r.id).toBe(true);
      for (const t of r.traits) {
        expect(t.text.length, `${r.id} ${t.name}`).toBeGreaterThan(5);
        expect(['in', 'flavour', 'later'], `${r.id} ${t.name}`).toContain(t.status);
      }
    }
  });
  it('the elf has all nine standard traits from the Core Rulebook', () => {
    const names = RACES.elf.traits.map((t) => t.name);
    for (const n of ['Medium', 'Normal speed', 'Low-light vision', 'Elven immunities', 'Elven magic', 'Keen senses', 'Weapon familiarity', 'Languages']) expect(names).toContain(n);
    expect(names.some((n) => n.startsWith('+2 Dex'))).toBe(true);
  });
  it('a race with Weapon Familiarity names its weapons, and the trait is listed', () => {
    for (const r of Object.values(RACES).filter((x) => x.weaponFamiliarity)) {
      expect(r.traits.some((t) => t.name === 'Weapon familiarity'), r.id).toBe(true);
      expect(r.weaponFamiliarity!.some((w) => WEAPONS[w]), r.id).toBe(true);
    }
  });
  it('half-elves have Keen senses (+2 Perception), as on aonprd', () => {
    const human = buildStatBlock(newGladiator({ name: 'H', styleId: 'enchanter', raceId: 'human', seed: 1 }));
    const he = buildStatBlock({ ...newGladiator({ name: 'H', styleId: 'enchanter', raceId: 'half_elf', seed: 1 }), baseAbilities: newGladiator({ name: 'H', styleId: 'enchanter', raceId: 'human', seed: 1 }).baseAbilities });
    expect(he.skills.perception - human.skills.perception).toBeGreaterThanOrEqual(1); // +2 keen, minus the human's extra rank at most
  });
  it('the short trait summary leaves out languages and other flavour', () => {
    expect(traitNames('elf')).not.toContain('Languages');
    expect(traitNames('elf')).toContain('Weapon familiarity');
  });
});

describe('racial traits: engine', () => {
  it('Weapon Familiarity: an elf wizard uses a longbow without the −4 penalty; a human wizard takes it', () => {
    expect(raceProficient('elf', 'longbow')).toBe(true);
    const elf = wizard('elf', 'longbow'), human = { ...wizard('human', 'longbow'), baseAbilities: elf.baseAbilities, flexibleAbility: undefined };
    // Same scores: the elf's +2 Dex is +1 to hit, the proficiency is +4.
    expect(atk(elf) - atk(human)).toBe(5);
  });
  it('Weapon Familiarity: dwarves with warhammers, half-orcs with falchions, halflings with slings, drow with rapiers', () => {
    expect(raceProficient('dwarf', 'warhammer')).toBe(true);
    expect(raceProficient('half_orc', 'falchion')).toBe(true);
    expect(raceProficient('halfling', 'sling')).toBe(true);
    expect(raceProficient('drow', 'rapier')).toBe(true);
    expect(raceProficient('human', 'longbow')).toBe(false);
  });
  it('racial save bonuses: elves +2 vs enchantment, gnomes +2 vs illusion, dwarves +2 vs spells and poison (once), halflings +2 vs fear', () => {
    expect(racialSaveBonus('elf', spellVs(SPELLS.hold_person))?.value).toBe(2);
    expect(racialSaveBonus('elf', spellVs(SPELLS.fireball))).toBeUndefined();
    expect(racialSaveBonus('half_elf', spellVs(SPELLS.sleep))?.value).toBe(2);
    expect(racialSaveBonus('drow', spellVs(SPELLS.command))?.value).toBe(2);
    expect(racialSaveBonus('gnome', spellVs(SPELLS.color_spray))?.value).toBe(2);
    expect(racialSaveBonus('dwarf', spellVs(SPELLS.fireball))?.value).toBe(2);
    expect(racialSaveBonus('dwarf', { spell: true, school: 'conjuration', poison: true })?.value).toBe(2);
    expect(racialSaveBonus('duergar', spellVs(SPELLS.web))?.value).toBe(2);
    expect(racialSaveBonus('halfling', spellVs(SPELLS.cause_fear))?.value).toBe(2);
    expect(racialSaveBonus('halfling', spellVs(SPELLS.fireball))).toBeUndefined();
    expect(racialSaveBonus('human', spellVs(SPELLS.hold_person))).toBeUndefined();
    expect(racialSaveBonus('elf', undefined)).toBeUndefined();
  });
  it('the save roll adds the racial bonus and says so in the log line', () => {
    const st = duel(wizard('human', 'dagger'), wizard('elf', 'dagger'));
    const elf = Object.values(st.combatants).find((c) => c.sheet?.raceId === 'elf')!;
    const a = rollSave(st, new Rng(9), elf, 'will', 15, spellVs(SPELLS.hold_person));
    const b = rollSave(st, new Rng(9), elf, 'will', 15);
    expect(a.line).toContain('Elven immunities');
    expect(b.line).not.toContain('Elven immunities');
  });
  it('Hatred: a dwarf gets +1 to hit a half-orc or a goblin, not a human', () => {
    const dwarf = newGladiator({ name: 'D', styleId: 'sword_board', raceId: 'dwarf', seed: 1 });
    for (const [foe, want] of [['half_orc', true], ['goblin', true], ['human', false]] as const) {
      const st = duel(dwarf, newGladiator({ name: 'F', styleId: 'sword_board', raceId: foe, seed: 2 }));
      const [d, f] = [st.combatants.g1, st.combatants.g2];
      const ctx = attackContext(st, d, f, d.sb.weapons[0]);
      expect(ctx.parts.some((p) => p.label === 'Hatred'), foe).toBe(want);
    }
  });
  it('Gnome magic: +1 DC on the gnome’s illusion spells only', () => {
    const st = duel(wizard('gnome', 'dagger'), wizard('human', 'dagger'));
    const [g, h] = [st.combatants.g1, st.combatants.g2];
    expect(spellDC(g, 1, 'illusion') - spellDC(g, 1, 'evocation')).toBe(1);
    expect(spellDC(h, 1, 'illusion') - spellDC(h, 1, 'evocation')).toBe(0);
  });
});

describe('racial traits: Codex', () => {
  it('every racial trait has a card, and shared traits share one', () => {
    const ids = new Set(allCards().map((c) => c.id));
    for (const r of Object.values(RACES)) for (const t of r.traits) if (!t.name.startsWith('+')) expect(ids.has(raceTraitCardId(r.id, t.name)), `${r.id} ${t.name}`).toBe(true);
    expect(raceTraitCardId('elf', 'Keen senses')).toBe(raceTraitCardId('half_elf', 'Keen senses'));
    expect(raceTraitCardId('dwarf', 'Hatred')).not.toBe(raceTraitCardId('gnome', 'Hatred'));
  });
});
