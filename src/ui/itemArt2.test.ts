import { describe, expect, it } from 'vitest';
import { itemArtFor } from './itemArt';
import { WORN } from '../engine/data/worn';

describe('item pictures, sheet 2 (E9)', () => {
  it('every worn magic item has its own picture, the same for every +N', () => {
    for (const id of Object.keys(WORN)) expect(itemArtFor(`worn_${id}`), id).toBeTruthy();
    expect(itemArtFor('worn_ring_of_protection_1')).toBe(itemArtFor('worn_ring_of_protection_3'));
    expect(itemArtFor('worn_ring_of_protection_1')).not.toBe(itemArtFor('worn_amulet_of_natural_armor_1'));
    expect(itemArtFor('worn_belt_of_giant_strength_2')).not.toBe(itemArtFor('worn_headband_of_vast_intelligence_2'));
  });
  it('the potions that borrowed a wrong picture now have their own', () => {
    expect(itemArtFor('potion_invisibility')).not.toBe(itemArtFor('potion_mage_armor'));
    expect(itemArtFor('potion_vanish')).not.toBe(itemArtFor('potion_invisibility')); // B3: its own
    expect(itemArtFor('potion_blur')).not.toBe(itemArtFor('potion_mage_armor'));
    expect(itemArtFor('potion_enlarge')).not.toBe(itemArtFor('potion_bulls_strength'));
  });
  it('axes, polearms, flails and the rest have pictures', () => {
    for (const id of ['battleaxe', 'greataxe', 'handaxe', 'throwing_axe', 'falchion', 'scythe', 'glaive', 'halberd', 'guisarme', 'ranseur', 'spear', 'longspear', 'flail', 'heavy_flail', 'sickle', 'kukri', 'spiked_gauntlet', 'dart'])
      expect(itemArtFor(id), id).toBeTruthy();
    expect(itemArtFor('spear')).not.toBe(itemArtFor('javelin'));
  });
});
