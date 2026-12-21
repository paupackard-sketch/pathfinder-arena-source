import { describe, expect, it } from 'vitest';
import { CREATURE_ART, creatureFor } from './creatureFigures';

describe('creature figures (VISUAL_PLAN P5)', () => {
  it('maps monster ids to creature art, and keeps the round token for the rest', () => {
    expect(creatureFor('lion')).toBe('lion');
    expect(creatureFor('companion_bear')).toBe('bear');
    expect(creatureFor('familiar_rat')).toBe('rat');
    expect(creatureFor('familiar_cat')).toBe('cat');
    expect(creatureFor('familiar_viper')).toBe('viper');
    expect(creatureFor('familiar_toad')).toBeNull();
    expect(creatureFor(undefined)).toBeNull();
  });
  it('every sheet has four walk directions', () => {
    for (const a of Object.values(CREATURE_ART)) expect(a.groups[0]).toHaveLength(4);
  });
});
