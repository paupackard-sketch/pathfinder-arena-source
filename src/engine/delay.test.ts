import { describe, expect, it } from 'vitest';
import { act, createBattle, current, delayTarget, type BattleState } from './combat';
import { actionMenu } from './preview';
import { newGladiator } from './campaign';

// Delay (Core p.203): take no action, act right after the next fighter, and keep that place in the order.
function setup(): BattleState {
  const mk = (name: string, seed: number) => newGladiator({ name, styleId: 'brute', raceId: 'human', seed });
  const st = createBattle({ arenaId: 'tiny', seed: 5, settings: { lion: false, autoAoO: true }, fighters: [
    { sheet: mk('Ana', 1), team: 'A', controller: 'human', ai: 'brute', pos: { x: 1, y: 1 } },
    { sheet: mk('Bo', 2), team: 'B', controller: 'human', ai: 'brute', pos: { x: 5, y: 5 } },
  ] });
  // put whoever acts first at the start of the round
  st.turnIdx = 0;
  st.turn = { actorId: st.order[0], standard: true, move: true, swift: true, movedFt: 0, stepped: false, diagParity: 0, limited: false };
  return st;
}

describe('delay', () => {
  it('moves the delayer behind the next fighter for this round and the next ones', () => {
    const st = setup();
    const [first, second] = st.order;
    expect(delayTarget(st)?.id).toBe(second);
    const menu = actionMenu(st).find((e) => e.id.startsWith('delay:'))!;
    expect(menu.available).toBe(true);
    const round = st.round;
    let s = act(st, { type: 'delay', after: second });
    expect(current(s).id).toBe(second);
    expect(s.order).toEqual([second, first]);
    s = act(s, { type: 'endTurn' });
    expect(current(s).id).toBe(first); // the delayer acts now, same round
    expect(s.round).toBe(round);
    expect(s.turn.standard && s.turn.move).toBe(true);
    // the last in the order can't delay further this round
    expect(delayTarget(s)).toBeUndefined();
    s = act(s, { type: 'endTurn' });
    expect(s.round).toBe(round + 1);
    expect(current(s).id).toBe(second); // new order holds
  });
  it('only before doing anything this turn', () => {
    const st = setup();
    st.turn.move = false;
    expect(actionMenu(st).find((e) => e.id.startsWith('delay:'))!.available).toBe(false);
    expect(() => act(st, { type: 'delay', after: st.order[1] })).toThrow();
  });
});
