import { describe, expect, it } from 'vitest';
import { newCampaign, newGladiator } from '../../engine/campaign';
import { PEOPLE } from './people';
import { WALKERS } from './life';
import { greeting } from './groundsMap';
import { HINT, TIPS, hintState, linesFor, situationHints, type HintState } from './hints';

const base: HintState = { bouts: 3, level: 2, gold: 20, wins: 2, lastWon: true, waiting: 0, potions: 1, titleOpen: false, champion: false, arenas: 1, lion: false };

describe('people give hints (HUB_PLAN H7)', () => {
  it('gives everyone on the grounds tips of their own', () => {
    for (const p of [...PEOPLE, ...WALKERS]) expect(TIPS[p.id]?.length, p.id).toBeGreaterThan(0);
  });

  it('mixes the tips in between a person\'s own lines, marked as hints', () => {
    const lines = linesFor('goblin', ['a', 'b'], null);
    expect(lines.slice(0, 3)).toEqual(['a', HINT + TIPS.goblin[0], 'b']);
    expect(lines.length).toBe(2 + TIPS.goblin.length);
  });

  it('puts the hints about your hero first', () => {
    const lines = linesFor('drill', ['hello'], { ...base, waiting: 2 });
    expect(lines[0].startsWith(HINT)).toBe(true);
    expect(lines[0]).toContain('2 choices waiting in Training');
    const g = greeting('yard', 0, PEOPLE.map((p) => ({ ...p, lines: linesFor(p.id, p.lines, { ...base, waiting: 1 }) })));
    expect(g?.line).toContain('a choice waiting');
  });

  it('reacts to your hero', () => {
    expect(situationHints('fonjo', { ...base, bouts: 0, lastWon: undefined })[0]).toContain('First bout');
    expect(situationHints('fonjo', { ...base, lastWon: false }).join()).toContain('practice bout');
    expect(situationHints('fonjo', { ...base, titleOpen: true })[0]).toContain('Title Bout is open');
    expect(situationHints('fonjo', { ...base, champion: true })[0]).toContain('Champion');
    expect(situationHints('goblin', { ...base, gold: 120, potions: 0 })[0]).toContain('potion');
    expect(situationHints('goblin', { ...base, gold: 500 })[0]).toContain('500 gold');
    expect(situationHints('goblin', base)).toEqual([]);
    expect(situationHints('priestess', { ...base, lastWon: false })[0]).toContain('raised you');
    expect(situationHints('priestess', { ...base, lion: true }).join()).toContain('lion');
    expect(situationHints('priestess', { ...base, arenas: 3 }).join()).toContain('3 arenas');
    expect(situationHints('drill', base)).toEqual([]);
  });

  it('reads a real campaign', () => {
    const st = newCampaign(newGladiator({ name: 'Bram', styleId: 'battle_priest', raceId: 'human', seed: 4 }), 'beginner', 4);
    const h = hintState(st);
    expect(h.bouts).toBe(0);
    expect(h.lastWon).toBeUndefined();
    expect(h.arenas).toBe(st.unlocked.arenas.length);
    expect(h.gold).toBe(st.gladiator.gold);
    expect(situationHints('fonjo', h)[0]).toContain('First bout');
  });
});
