import { describe, expect, it } from 'vitest';
import {
  RETRAIN_FEAT_COST, aidsOn, beginnerTraitHelp, changeTraits, declineTraitOffer, freeTraitChange, newCampaign, newGladiator,
  traitChangeBlocked, traitChangeCost, traitChangeOffer, traitLockWarning,
} from './campaign';
import type { BoutOffer, CampaignState, DifficultyId } from './campaign';
import { chooseLater, freeChanges, isOpen } from './creation';
import { ARENA_TRAITS, traitProblem } from './data/traits';

const A = ['reactionary', 'indomitable_faith']; // combat + faith
const B = ['resilient', 'focused_mind']; // combat + magic

function camp(difficulty: DifficultyId = 'beginner', opts: { later?: boolean; aids?: boolean } = {}): CampaignState {
  let g = newGladiator({ name: 'T', styleId: 'sword_board', raceId: 'human', seed: 1 });
  g.traits = [...A];
  if (opts.later) g = chooseLater(g, 'traits');
  const st = newCampaign(g, difficulty, 7);
  if (opts.aids !== undefined) st.aids = opts.aids;
  return st;
}
/** Simulates "the first bout has been fought". */
function afterFirstBout(st: CampaignState) {
  st.history.push({ round: 1, npcs: [], arenaId: 'colosseum', won: true, xp: 0, gold: 0 });
  st.gladiator.record.wins = 1;
  return st;
}
const offer = (o: Partial<BoutOffer> = {}): BoutOffer => ({ npcIds: [], arenaId: 'colosseum', lion: false, level: 1, ...o });

describe('traits lock: before the first bout', () => {
  for (const d of ['beginner', 'auto', 'gladiator'] as DifficultyId[]) {
    it(`changes are free and cost nothing in ${d}`, () => {
      const st = camp(d);
      st.gladiator.gold = 0;
      expect(freeChanges(st)).toBe(true);
      expect(traitChangeCost(st)).toBe(0);
      expect(traitChangeBlocked(st)).toBeNull();
      changeTraits(st, B);
      expect(st.gladiator.traits).toEqual(B);
      expect(st.gladiator.gold).toBe(0);
      expect(st.traitChange).toBeUndefined();
    });
  }
  it('the free beginner change is not offered yet', () => {
    const st = camp();
    expect(freeTraitChange(st)).toBe(false);
    expect(traitChangeOffer(st)).toBe(false);
  });
  it('lock warning: true for a normal offer, false for practice, false after the first bout', () => {
    const st = camp();
    expect(traitLockWarning(st, offer())).toBe(true);
    expect(traitLockWarning(st, offer({ practice: true }))).toBe(false);
    afterFirstBout(st);
    expect(traitLockWarning(st, offer())).toBe(false);
    expect(traitLockWarning(st, offer({ practice: true }))).toBe(false);
  });
  it('a bout in history or a recorded result ends the free period', () => {
    const a = camp();
    a.gladiator.record.losses = 1;
    expect(freeChanges(a)).toBe(false);
    const b = camp();
    b.history.push({ round: 1, npcs: [], arenaId: 'colosseum', won: null, xp: 0, gold: 0 });
    expect(freeChanges(b)).toBe(false);
  });
});

describe('traits lock: after the first bout with beginner help', () => {
  it('aids follow the difficulty and the override', () => {
    expect(aidsOn(camp('beginner'))).toBe(true);
    expect(aidsOn(camp('auto'))).toBe(true);
    expect(aidsOn(camp('gladiator'))).toBe(false);
    expect(aidsOn(camp('gladiator', { aids: true }))).toBe(true);
    expect(aidsOn(camp('beginner', { aids: false }))).toBe(false);
    expect(beginnerTraitHelp(camp('beginner'))).toBe(true);
  });
  it('the offer is shown until declined; declining keeps the free change', () => {
    const st = afterFirstBout(camp());
    expect(traitChangeOffer(st)).toBe(true);
    expect(freeTraitChange(st)).toBe(true);
    declineTraitOffer(st);
    expect(st.traitChange).toBe('offered');
    expect(traitChangeOffer(st)).toBe(false);
    expect(freeTraitChange(st)).toBe(true);
    expect(traitChangeCost(st)).toBe(0);
    declineTraitOffer(st);
    expect(st.traitChange).toBe('offered');
  });
  it('declining after the free change is used does not undo it', () => {
    const st = afterFirstBout(camp());
    changeTraits(st, B);
    declineTraitOffer(st);
    expect(st.traitChange).toBe('used');
  });
  it('the one free change is free, then the next costs 50 gp x level', () => {
    const st = afterFirstBout(camp());
    st.gladiator.level = 3;
    st.gladiator.gold = 500;
    changeTraits(st, B);
    expect(st.traitChange).toBe('used');
    expect(st.gladiator.gold).toBe(500);
    expect(st.gladiator.traits).toEqual(B);
    expect(traitChangeOffer(st)).toBe(false);
    expect(freeTraitChange(st)).toBe(false);
    expect(traitChangeCost(st)).toBe(RETRAIN_FEAT_COST(3));
    expect(RETRAIN_FEAT_COST(3)).toBe(150);
    changeTraits(st, A);
    expect(st.gladiator.gold).toBe(350);
    expect(st.gladiator.traits).toEqual(A);
    expect(st.traitChange).toBe('used');
  });
  it('the free change also works after declining the offer', () => {
    const st = afterFirstBout(camp());
    st.gladiator.gold = 10;
    declineTraitOffer(st);
    changeTraits(st, B);
    expect(st.traitChange).toBe('used');
    expect(st.gladiator.gold).toBe(10);
  });
  it('works in Auto too', () => {
    const st = afterFirstBout(camp('auto'));
    expect(traitChangeOffer(st)).toBe(true);
  });
});

describe('traits lock: after the first bout without beginner help', () => {
  for (const [label, mk] of [
    ['gladiator difficulty', () => camp('gladiator')],
    ['aids: false on Normal', () => camp('beginner', { aids: false })],
  ] as [string, () => CampaignState][]) {
    it(`${label}: no free change, no offer, first change costs 50 gp x level`, () => {
      const st = afterFirstBout(mk());
      st.gladiator.level = 2;
      st.gladiator.gold = 300;
      expect(traitChangeOffer(st)).toBe(false);
      expect(freeTraitChange(st)).toBe(false);
      expect(traitChangeCost(st)).toBe(100);
      changeTraits(st, B);
      expect(st.gladiator.gold).toBe(200);
      expect(st.gladiator.traits).toEqual(B);
      expect(st.traitChange).toBeUndefined();
    });
  }
  it('aids: true on a hard difficulty gives the free change', () => {
    const st = afterFirstBout(camp('gladiator', { aids: true }));
    expect(traitChangeOffer(st)).toBe(true);
  });
});

describe('traits lock: not enough gold', () => {
  it('throws, changes nothing, and the reason mentions the cost', () => {
    const st = afterFirstBout(camp('gladiator'));
    st.gladiator.level = 2;
    st.gladiator.gold = 99;
    expect(traitChangeBlocked(st)).toMatch(/100 gp/);
    expect(() => changeTraits(st, B)).toThrow(/100 gp/);
    expect(st.gladiator.gold).toBe(99);
    expect(st.gladiator.traits).toEqual(A);
  });
  it('exactly enough gold works', () => {
    const st = afterFirstBout(camp('gladiator'));
    st.gladiator.gold = 50;
    expect(traitChangeBlocked(st)).toBeNull();
    changeTraits(st, B);
    expect(st.gladiator.gold).toBe(0);
  });
  it('after the free change is used, a poor hero is blocked and the state stays', () => {
    const st = afterFirstBout(camp());
    st.gladiator.gold = 0;
    changeTraits(st, B);
    expect(() => changeTraits(st, A)).toThrow(/50 gp/);
    expect(st.gladiator.traits).toEqual(B);
    expect(st.traitChange).toBe('used');
  });
});

describe('traits lock: no-op and invalid changes', () => {
  it('the same traits in any order cost nothing and keep the free change', () => {
    const st = afterFirstBout(camp());
    st.gladiator.gold = 77;
    changeTraits(st, [...A].reverse());
    changeTraits(st, A);
    expect(st.gladiator.gold).toBe(77);
    expect(st.traitChange).toBeUndefined();
    expect(traitChangeOffer(st)).toBe(true);
    const hard = afterFirstBout(camp('gladiator'));
    hard.gladiator.gold = 77;
    changeTraits(hard, [...A].reverse());
    expect(hard.gladiator.gold).toBe(77);
  });
  it('a no-op even when the hero could not pay', () => {
    const st = afterFirstBout(camp('gladiator'));
    st.gladiator.gold = 0;
    expect(() => changeTraits(st, A)).not.toThrow();
  });
  it('two traits of the same type throw and change nothing', () => {
    const st = camp();
    const combat = ARENA_TRAITS.filter((t) => t.type === 'combat').map((t) => t.id);
    const bad = combat.slice(0, 2);
    expect(traitProblem(bad)).toBeTruthy();
    expect(() => changeTraits(st, bad)).toThrow();
    expect(st.gladiator.traits).toEqual(A);
  });
  it('more than two traits throw', () => {
    const st = camp();
    const one = (type: string) => ARENA_TRAITS.find((t) => t.type === type)!.id;
    const three = [one('combat'), one('faith'), one('magic')];
    expect(traitProblem(three)).toBeTruthy();
    expect(() => changeTraits(st, three)).toThrow();
    expect(st.gladiator.traits).toEqual(A);
  });
  it('an invalid set does not use the free change or gold after the first bout', () => {
    const st = afterFirstBout(camp());
    st.gladiator.gold = 100;
    const combat = ARENA_TRAITS.filter((t) => t.type === 'combat').map((t) => t.id).slice(0, 2);
    expect(() => changeTraits(st, combat)).toThrow();
    expect(st.traitChange).toBeUndefined();
    expect(st.gladiator.gold).toBe(100);
  });
  it('an unknown trait id throws', () => {
    expect(() => changeTraits(camp(), ['nonsense'])).toThrow();
  });
});

describe('traits lock: a choice left for later', () => {
  it('is open and free after the first bout without using the beginner change', () => {
    const st = afterFirstBout(camp('beginner', { later: true }));
    st.gladiator.gold = 0;
    expect(isOpen(st.gladiator, 'traits')).toBe(true);
    expect(st.gladiator.traits).toEqual([]);
    expect(traitChangeCost(st)).toBe(0);
    changeTraits(st, A);
    expect(st.gladiator.traits).toEqual(A);
    expect(st.gladiator.gold).toBe(0);
    expect(isOpen(st.gladiator, 'traits')).toBe(false);
    expect(st.traitChange).not.toBe('used');
    expect(freeTraitChange(st)).toBe(true);
    expect(traitChangeOffer(st)).toBe(true);
    changeTraits(st, B); // the beginner's free change is still there
    expect(st.traitChange).toBe('used');
    expect(st.gladiator.gold).toBe(0);
  });
  it('is free with aids off too', () => {
    const st = afterFirstBout(camp('gladiator', { later: true }));
    st.gladiator.gold = 0;
    expect(traitChangeCost(st)).toBe(0);
    expect(traitChangeBlocked(st)).toBeNull();
    changeTraits(st, B);
    expect(st.gladiator.traits).toEqual(B);
    expect(st.gladiator.gold).toBe(0);
    expect(traitChangeCost(st)).toBe(RETRAIN_FEAT_COST(st.gladiator.level));
  });
});

describe('traits lock: old saves', () => {
  it('a save without traitChange that already has bouts and aids on gets the offer', () => {
    const st = afterFirstBout(camp());
    delete (st as { traitChange?: unknown }).traitChange;
    expect(st.traitChange).toBeUndefined();
    expect(traitChangeOffer(st)).toBe(true);
  });
  it('an old save with aids off gets no offer', () => {
    const st = afterFirstBout(camp('gladiator'));
    expect(traitChangeOffer(st)).toBe(false);
  });
});
