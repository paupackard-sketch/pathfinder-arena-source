import { describe, expect, it } from 'vitest';
import { cue, type BattleState, type Combatant } from './combat';

describe('animation cues (VISUAL_PLAN P2)', () => {
  it('records who attacked or cast, keeps the list short', () => {
    const st = {} as BattleState, c = { id: 'a' } as Combatant;
    cue(st, c, 'melee', 'b');
    cue(st, c, 'cast');
    expect(st.cues).toEqual([{ id: 1, by: 'a', kind: 'melee', target: 'b' }, { id: 2, by: 'a', kind: 'cast', target: undefined }]);
    for (let i = 0; i < 100; i++) cue(st, c, 'ranged');
    expect(st.cues!.length).toBeLessThanOrEqual(60);
    expect(st.cueSeq).toBe(102);
  });
});
