import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { casterStatFor } from '../engine/data/classes';
import { isSpontaneous, spellsKnownFor } from '../engine/data/oracle';
import { SPELLS } from '../engine/data/spells';
import { STYLE_LIST, generateGladiator, prepareFromPriority } from '../engine/generator';
import type { CharacterSheet } from '../engine/types';
import { PreBuffTiles, SpellLevels } from './SpellPicker';
import { SPELL_KINDS, slotRow, spellKind, spellNumbers } from './spellKinds';

describe('spell kinds (feedback 2026-12-23: categorize the spells)', () => {
  it('every spell gets a kind that the pickers show', () => {
    const ids = SPELL_KINDS.map((k) => k.id);
    for (const s of Object.values(SPELLS)) expect(ids, s.id).toContain(spellKind(s));
  });
  it('known spells land in the right kind', () => {
    const want: Record<string, string> = {
      cure_light_wounds: 'heal', stabilize: 'heal', shield_of_faith: 'protect', resistance: 'protect', mirror_image: 'protect', false_life: 'protect', invisibility: 'protect',
      bulls_strength: 'strengthen', guidance: 'strengthen', aid: 'strengthen', true_strike: 'strengthen', haste: 'strengthen', enlarge_person: 'strengthen',
      hold_person: 'control', sleep: 'control', command: 'control', inflict_light_wounds: 'attack', fireball: 'attack', magic_missile: 'attack', spiritual_weapon: 'attack',
      doom: 'weaken', ray_of_enfeeblement: 'weaken', grease: 'terrain', obscuring_mist: 'terrain', dispel_magic: 'utility', remove_fear: 'utility',
    };
    for (const [id, k] of Object.entries(want)) expect(spellKind(SPELLS[id]), id).toBe(k);
  });
  it('numbers at a caster level', () => {
    expect(spellNumbers(SPELLS.cure_light_wounds, 3)).toEqual([['Heals', '1d8+3 HP']]);
    expect(spellNumbers(SPELLS.magic_missile, 3)).toEqual([['Damage', '2 × (1d4+1) force']]);
    expect(spellNumbers(SPELLS.burning_hands, 7)[0][1]).toBe('5d4 fire');
    expect(spellNumbers(SPELLS.burning_hands, 7, { capUp: 5 })[0][1]).toBe('7d4 fire');
    expect(spellNumbers(SPELLS.resistance, 1)).toEqual([['Gives', '+1 all saves']]);
    for (const s of Object.values(SPELLS)) for (const [k, v] of spellNumbers(s, 5)) expect(`${s.id} ${k} ${v}`).not.toMatch(/undefined|NaN|Infinity/);
  });
});

describe('the picker draws for every casting class at every level', () => {
  it('slots, tiles and pre-buffs render, and the hero\'s spells are all shown', () => {
    for (const st of STYLE_LIST.filter((s) => casterStatFor(s.classId))) for (const level of [1, 4, 6]) {
      const g = generateGladiator({ level, styleId: st.id, raceId: 'gnome', pointBuy: 32, seed: 5, name: 'Test' });
      const html = renderToStaticMarkup(createElement(SpellLevels, { g, picks: g.spells ?? g.spellsKnown ?? [], onToggle: () => {} }));
      const spells = isSpontaneous(g.classId) ? spellsKnownFor(g) : g.spells ?? [];
      expect((html.match(/<li class="sp-slot"/g) ?? []).length, `${st.id} ${level}`).toBe(spells.slice(g.classId === 'alchemist' ? 1 : 0).flat().length);
      const pre = renderToStaticMarkup(createElement(PreBuffTiles, { g: { ...g, preBuffs: ['mutagen', 'ice_armor', 'item:potion_mage_armor'] }, options: [{ id: 'mutagen', name: 'Mutagen' }, { id: 'sla:enlarge_person', name: 'Enlarge Person (racial)' }], unprepared: ['shield'], onToggle: () => {} }));
      expect(pre).toContain('Round 0: 3. Potion of mage armor');
    }
  });
});

describe('prepared slots as pictures', () => {
  const sheet = (p: Partial<CharacterSheet>, pri: string[][], mod: number) => {
    const g = { level: 3, ...p } as CharacterSheet;
    g.spells = prepareFromPriority(g.classId, g.level, mod, pri, g.domains, g.archetype, { id: g.school, opposition: g.opposition });
    return g;
  };
  it('shows repeats in order and the domain slot last', () => {
    const g = sheet({ classId: 'cleric', domains: ['war'] }, [[], ['bless', 'doom']], 3);
    expect(slotRow(g, 1, 3)).toEqual([{ id: 'bless' }, { id: 'doom' }, { id: 'bless' }, { id: 'magic_weapon', extra: 'domain' }]);
    // nothing picked: empty outlines, the domain slot is still filled
    expect(slotRow(g, 0, 3)).toEqual([{}, {}, {}, {}]);
    expect(slotRow(g, 2, 3)).toEqual([{}, {}, { id: 'spiritual_weapon', extra: 'domain' }]);
  });
  it('specialist wizards: a school slot, and opposition spells fill two slots', () => {
    const g = sheet({ classId: 'wizard', school: 'evocation', opposition: ['illusion', 'necromancy'] }, [[], ['magic_missile', 'color_spray']], 3);
    const row = slotRow(g, 1, 3);
    expect(row[row.length - 1]).toEqual({ id: 'magic_missile', extra: 'school' });
    expect(row.find((s) => s.id === 'color_spray')?.double).toBe(true);
    expect(row.reduce((n, s) => n + (s.double ? 2 : 1), 0)).toBe(4);
    const none = sheet({ classId: 'wizard', school: 'evocation', opposition: ['illusion', 'necromancy'] }, [[], ['mage_armor']], 3);
    expect(slotRow(none, 1, 3)).toEqual([{ id: 'mage_armor' }, { id: 'mage_armor' }, { id: 'mage_armor' }, { extra: 'school' }]);
  });
});
