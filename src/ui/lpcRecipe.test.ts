import { describe, expect, it } from 'vitest';
import { allRecipes, lpcRecipe, partKey, RECIPE_CLASSES, RECIPE_RACES } from './lpcRecipe';
import { recipeDrawable, recipeLayers, recipeWeaponFrontLayers } from './lpcCompose';
import manifest from '../../assets/generated/sprites/lpc-parts/manifest.json';

const PARTS = manifest as Record<string, { f: string; z: number }[]>;

describe('LPC figure recipes (VISUAL_PLAN P1)', () => {
  it('covers the first six races and six classes, and nothing else yet', () => {
    expect(RECIPE_RACES).toEqual(['human', 'elf', 'dwarf', 'half_orc', 'halfling', 'gnome']);
    for (const raceId of RECIPE_RACES) for (const classId of RECIPE_CLASSES) expect(lpcRecipe({ raceId, classId })).not.toBeNull();
    expect(lpcRecipe({ raceId: 'tiefling', classId: 'fighter' })).toBeNull();
    expect(lpcRecipe({ raceId: 'human', classId: 'monk' })).toBeNull();
  });

  it('follows race and gear', () => {
    const elf = lpcRecipe({ raceId: 'elf', classId: 'wizard', seed: 'a' })!;
    expect(elf.items.some((i) => i.item === 'ears:Elven ears')).toBe(true);
    const dwarf = lpcRecipe({ raceId: 'dwarf', classId: 'fighter', armorId: 'full_plate', shieldId: 'heavy_shield', weaponId: 'battleaxe' })!;
    const names = dwarf.items.map((i) => i.item);
    expect(names).toEqual(expect.arrayContaining(['beard:Winter Beard', 'armour:Plate', 'hat:Nasal helm', 'shield:Kite', 'weapon:Waraxe']));
    expect(lpcRecipe({ raceId: 'halfling', classId: 'rogue' })!.small).toBe(true);
    // armoured barbarians use the male body (LPC armour has no muscular drawing)
    expect(lpcRecipe({ raceId: 'human', classId: 'barbarian' })!.body).toBe('muscular');
    expect(lpcRecipe({ raceId: 'human', classId: 'barbarian', armorId: 'hide' })!.body).toBe('male');
    // the same sheet id always gives the same look
    expect(lpcRecipe({ raceId: 'human', classId: 'cleric', seed: 'x1' })).toEqual(lpcRecipe({ raceId: 'human', classId: 'cleric', seed: 'x1' }));
  });

  it('every part a recipe asks for was baked (body and head always)', () => {
    const missing = new Set<string>();
    for (const r of allRecipes()) {
      expect(recipeDrawable(r)).toBe(true);
      for (const it of r.items) if (!(PARTS[partKey(r, it)] ?? []).length) missing.add(partKey(r, it));
    }
    expect([...missing]).toEqual([]);
  });

  it('draws parts in z order (body first, weapon over the head)', () => {
    const r = lpcRecipe({ raceId: 'human', classId: 'fighter', weaponId: 'longsword' })!;
    const urls = new Proxy({}, { get: (_t, k) => String(k) }) as Record<string, string>;
    const order = recipeLayers(r, urls);
    expect(order.findIndex((u) => u.includes('body_body_color'))).toBeLessThan(order.findIndex((u) => u.includes('head_human_male')));
    expect(order.map((u) => u.includes('weapon_longsword')).lastIndexOf(true)).toBeGreaterThan(order.findIndex((u) => u.includes('head_human_male')));
  });
});

describe('helmets and shields (user, 2026-12-21)', () => {
  it('drops the hair under a helm and draws the shield over the helm when facing right', async () => {
    const { recipeFrontLayers } = await import('./lpcCompose');
    const r = lpcRecipe({ raceId: 'human', classId: 'fighter', armorId: 'full_plate', shieldId: 'tower_shield', weaponId: 'longsword' })!;
    expect(r.items.some((i) => i.item.startsWith('hair:'))).toBe(false);
    expect(r.items.some((i) => i.item.startsWith('hat:'))).toBe(true);
    const urls = new Proxy({}, { get: (_t, k) => String(k) }) as Record<string, string>;
    expect(recipeFrontLayers(r, urls).every((u) => u.includes('shield'))).toBe(true);
    expect(recipeFrontLayers(r, urls).length).toBeGreaterThan(0);
    expect(lpcRecipe({ raceId: 'human', classId: 'fighter' })!.items.some((i) => i.item.startsWith('hair:'))).toBe(true);
  });
});

describe('attack animations (VISUAL_PLAN P2)', () => {
  it('picks the attack by weapon', async () => {
    const { attackAnimFor } = await import('./lpcRecipe');
    expect(attackAnimFor('longsword')).toBe('slash');
    expect(attackAnimFor('longspear')).toBe('thrust');
    expect(attackAnimFor('light_crossbow')).toBe('thrust');
    expect(attackAnimFor('longbow')).toBe('shoot');
    expect(attackAnimFor(undefined)).toBe('slash');
  });
  it('lays the attack rows below the walk block', async () => {
    const { attackRowY, ATTACK, SHEET } = await import('./lpcCompose');
    expect(attackRowY('slash', false)).toBe(320);
    expect(attackRowY('spellcast', true)).toBe(320 + 7 * 128);
    expect(attackRowY('spellcast', true) + ATTACK.size).toBe(SHEET.h);
  });
});

describe('weapons kept in hand through a cast (BATTLE_VISUALS_PLAN B5)', () => {
  const URLS = Object.fromEntries((Object.values(manifest) as { f: string }[][]).flat().map((p) => [p.f, p.f]));
  it('a wizard with a quarterstaff has front staff layers to hold during casts; no weapon, none', () => {
    const withStaff = [...Array(12).keys()].map((n) => lpcRecipe({ raceId: 'human', classId: 'wizard', weaponId: 'quarterstaff', seed: `s${n}` })!).find((r) => r.items.some((i) => i.item === 'weapon:Gnarled staff') && recipeWeaponFrontLayers(r, URLS).length);
    expect(withStaff, 'some wizard figure holds the gnarled staff').toBeTruthy();
    expect(recipeWeaponFrontLayers(lpcRecipe({ raceId: 'human', classId: 'wizard', seed: 'x' })!, URLS)).toEqual([]);
  });
});
