import { describe, expect, it } from 'vitest';
import type { MenuEntry } from '../engine/preview';
import { actTab, commandTop } from './deck';

const e = (id: string, available: boolean, reason?: string, group = ''): MenuEntry =>
  ({ id, label: id, cost: 'move', available, reason, needs: 'none', group, hint: '' } as unknown as MenuEntry);

describe('command menu: Move · Act ▸ · End turn · Status (BATTLE_UI_TACTICS_PLAN step 2)', () => {
  it('counts what Move and Act can do now and marks where the coach pick is', () => {
    const menu = [e('move', true), e('step', true), e('attack:sword', true), e('totalDefense', false, 'used')];
    expect(commandTop(menu, 'attack:sword')).toMatchObject({ move: { lit: 2, suggested: false }, act: { lit: 1, suggested: true } });
    expect(commandTop(menu, 'step').move.suggested).toBe(true);
  });
  it('a greyed Move says why', () => {
    const menu = [e('move', false, 'No move action left.'), e('step', false, 'You already moved.'), e('attack:sword', true)];
    expect(commandTop(menu).move).toMatchObject({ lit: 0, reason: 'No move action left.' });
  });
  it('Act never opens on the Move tab', () => {
    const menu = [e('move', true), e('cast:sleep:1', true, undefined, 'spell')];
    expect(actTab(menu, 'move')).toBe('magic');
    expect(actTab(menu, 'move', 'cast:sleep:1')).toBe('magic');
    expect(actTab(menu, 'items')).toBe('items');
  });
});
