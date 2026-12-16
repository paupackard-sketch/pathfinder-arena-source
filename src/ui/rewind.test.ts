import { describe, expect, it } from 'vitest';
import { DIFFICULTIES } from '../engine/campaign';
import type { BattleState } from '../engine/combat';
import { REWIND_KEEP, actionsSince, addMark, rewindCharges, rewindTo, rewindsLeft } from './rewind';

const fake = (round: number, turnIdx: number, logLen = 0, used?: number) =>
  ({ round, turnIdx, order: ['a', 'b'], log: Array.from({ length: logLen }, (_, i) => ({ id: i, kind: 'narration', actor: 'a', text: '' })), rewindsUsed: used, rng: round * 10 + turnIdx }) as unknown as BattleState;

describe('rewindCharges', () => {
  it('one human alone only', () => {
    expect(rewindCharges({ humans: 1, family: false, campaign: false })).toBe(3);
    expect(rewindCharges({ humans: 2, family: false, campaign: false })).toBe(0);
    expect(rewindCharges({ humans: 1, family: true, campaign: false })).toBe(0);
  });
  it('by campaign difficulty', () => {
    const c = (id: keyof typeof DIFFICULTIES, aids?: boolean) => rewindCharges({ humans: 1, family: false, campaign: true, aids, params: DIFFICULTIES[id] });
    expect(c('beginner', true)).toBe(3);
    expect(c('rookie')).toBe(1);
    expect(c('gladiator')).toBe(0);
    expect(c('legend')).toBe(0);
    expect(c('gladiator', true)).toBe(3); // beginner help switched on
    expect(rewindCharges({ humans: 1, family: false, campaign: true, practice: true, params: DIFFICULTIES.legend })).toBe(3);
  });
});

describe('rewind marks', () => {
  it('keeps the latest turn starts, once each', () => {
    let m = addMark([], fake(1, 0));
    m = addMark(m, fake(1, 0));
    expect(m).toHaveLength(1);
    for (let r = 2; r < 12; r++) m = addMark(m, fake(r, 0));
    expect(m).toHaveLength(REWIND_KEEP);
    expect(m[m.length - 1].round).toBe(11);
  });
  it('goes back with the dice of that moment and spends a charge that a reload keeps', () => {
    const m = [fake(1, 0, 0), fake(2, 0, 3), fake(3, 0, 6)].reduce(addMark, []);
    const now = fake(3, 1, 8, 1);
    expect(actionsSince(now, m[1])).toBe(5);
    const r = rewindTo(now, m, '2:0', 3)!;
    expect(r.st.round).toBe(2);
    expect(r.st.rng).toBe(20); // same dice as then
    expect(r.st.rewindsUsed).toBe(2);
    expect(rewindsLeft(r.st, 3)).toBe(1);
    expect(r.marks.map((x) => x.key)).toEqual(['1:0', '2:0']);
    expect(m[1].snap.rewindsUsed).toBeUndefined(); // the kept copy is not changed
  });
  it('refuses with no charge left or an unknown turn', () => {
    const m = addMark([], fake(1, 0));
    expect(rewindTo(fake(2, 0, 0, 3), m, '1:0', 3)).toBeNull();
    expect(rewindTo(fake(2, 0), m, '9:9', 3)).toBeNull();
  });
});
