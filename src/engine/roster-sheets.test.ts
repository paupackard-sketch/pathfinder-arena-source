import { describe, expect, it } from 'vitest';
import { readdirSync } from 'node:fs';
import { FORUM_ROSTER, forumSheet } from './data/roster';
import { pointBuyTotal, validateSheet } from './character';

describe('forum roster ↔ harvested profiler sheets', () => {
  const files = readdirSync('reference/sheets');
  it('every sheet id points at a saved sheet in reference/sheets/', () => {
    for (const g of FORUM_ROSTER.filter((x) => x.sheet)) {
      expect(files.some((f) => f.startsWith(`${g.sheet}-`)), `${g.name} → ${g.sheet}`).toBe(true);
    }
  });
  it('only builds without a matching sheet say so in their notes', () => {
    for (const g of FORUM_ROSTER.filter((x) => !x.sheet)) expect(g.notes, g.name).toMatch(/No matching sheet/);
  });
  it('sheet-driven details survive the generator', () => {
    expect(forumSheet('marcus').raceId).toBe('human');
    expect(forumSheet('kesra').domains).toEqual(['trickery', 'love']);
    expect(forumSheet('kesra').channel).toBe('negative');
    expect(forumSheet('mira').raceId).toBe('drow');
    expect(forumSheet('torvik').maneuverTraining).toBe('trip');
    expect(forumSheet('ganon').feats).toEqual(['weapon_focus:scimitar', 'intensify_spell']); // sheet: Weapon Focus (L1), Intensified Spell (L3)
    expect(forumSheet('xaphan').discoveries).toContain('acid_bomb');
  });
  it('a score lowered below 10 for flavor is legal but refunds no points (arena rule, thread 155802)', () => {
    const ganon = forumSheet('ganon');
    expect(ganon.baseAbilities.cha).toBe(8);
    expect(ganon.baseAbilities.str).toBe(17);
    expect(validateSheet(ganon)).toEqual([]);
    expect(pointBuyTotal({ str: 17, dex: 12, con: 16, int: 14, wis: 12, cha: 8 })).toBe(32);
    expect(pointBuyTotal({ str: 18, dex: 12, con: 16, int: 14, wis: 12, cha: 8 })).toBe(36); // the 8 can't pay for an 18
  });
});
