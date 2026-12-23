import { describe, expect, it } from 'vitest';
import { itemArtFor, itemArtForCard, itemArtForMenu, menuSpell, spellArtFor, spellSchoolOf } from './itemArt';
import { ARMORS, WEAPONS } from '../engine/data/items';
import { CONSUMABLES } from '../engine/data/consumables';
import { SPELLS } from '../engine/data/spells';

describe('icons for every item and spell (BATTLE_VISUALS_PLAN B3)', () => {
  it('every weapon, armor and consumable has a picture, and none borrows another item\'s', () => {
    const ids = [...Object.keys(WEAPONS), ...Object.keys(ARMORS), ...Object.keys(CONSUMABLES).filter((k) => !k.startsWith('scroll_') && !k.startsWith('wand_'))];
    for (const id of ids) expect(itemArtFor(id), id).toBeTruthy();
    expect(new Set(ids.map((id) => itemArtFor(id))).size).toBe(ids.length);
  });
  it('wands share the wand picture', () => {
    expect(itemArtFor('wand_cure_light_wounds')).toBeTruthy();
    expect(itemArtFor('wand_magic_missile')).toBe(itemArtFor('wand_cure_light_wounds'));
  });
  it('scrolls show an arcane or a divine scroll', () => {
    expect(itemArtFor('scroll_mage_armor')).toBe(itemArtFor('scroll_blur'));
    expect(itemArtFor('scroll_cure_light_wounds')).toBe(itemArtFor('scroll_shield_of_faith'));
    expect(itemArtFor('scroll_mage_armor')).not.toBe(itemArtFor('scroll_cure_light_wounds'));
  });
  it('every spell has its own icon and a school; variants share their spell\'s', () => {
    const own = Object.keys(SPELLS).filter((k) => !/_(fear|dazzle)$/.test(k));
    for (const id of Object.keys(SPELLS)) { expect(spellArtFor(id), id).toBeTruthy(); expect(spellSchoolOf(id), id).toBe(SPELLS[id].school); }
    expect(new Set(own.map((id) => spellArtFor(id))).size).toBe(own.length);
    expect(spellArtFor('school_grave_touch_fear')).toBe(spellArtFor('school_grave_touch'));
  });
  it('menus and cards pick the spell, weapon or item they are about', () => {
    expect(menuSpell('cast:fireball:3')).toBe('fireball');
    expect(menuSpell('school:acid_dart')).toBe('school_acid_dart');
    expect(itemArtForMenu('cast:fireball:3')).toBe(spellArtFor('fireball'));
    expect(itemArtForMenu('sla:daze')).toBe(spellArtFor('daze'));
    expect(itemArtForMenu('attack:longsword')).toBe(itemArtFor('longsword'));
    expect(itemArtForMenu('item:potion_clw')).toBe(itemArtFor('potion_clw'));
    expect(itemArtForCard('spell:haste')).toBe(spellArtFor('haste'));
    expect(itemArtForMenu('move')).toBeUndefined();
  });
});
