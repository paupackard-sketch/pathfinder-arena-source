import { describe, expect, it } from 'vitest';
import { keyHints } from './keyHints';

const base = { humanTurn: true, cmd: 'top' as const, mode: 'none' as const, aimed: false, canUndo: false };

const extra = ['Tab Look at figures', 'Space Back to you', 'F Show sides'];

describe('keyHints (T-H3)', () => {
  it('nothing when it is not your turn', () => {
    expect(keyHints({ ...base, humanTurn: false })).toEqual([]);
    expect(keyHints({ ...base, humanTurn: false, canUndo: true })).toEqual([]);
  });

  it('the top menu lists the four keys, and U only after a move', () => {
    expect(keyHints(base)).toEqual(['1 Move', '2 Act', '3 / ⏎ End turn', '4 Status', ...extra]);
    expect(keyHints({ ...base, canUndo: true })).toEqual(['1 Move', '2 Act', '3 / ⏎ End turn', '4 Status', ...extra, 'U Undo move']);
  });

  it('inside Move or Act with no card chosen, the card keys', () => {
    expect(keyHints({ ...base, cmd: 'move' })).toEqual(['1–9 Pick a card', 'Esc Back', 'Tab Look at figures']);
    expect(keyHints({ ...base, cmd: 'act' })).toEqual(['1–9 Pick a card', 'Esc Back', 'Tab Look at figures']);
  });

  it('a target card not yet aimed: aim, then confirm or un-aim', () => {
    expect(keyHints({ ...base, cmd: 'act', mode: 'target' })).toEqual(['Click a lit figure: aim', 'Esc Back']);
    expect(keyHints({ ...base, cmd: 'act', mode: 'target', aimed: true })).toEqual(['Click again or ⏎: confirm', 'Esc Un-aim']);
  });

  it('an area spell aimed at a square with allies in it: click again or Enter to cast (T-S4)', () => {
    expect(keyHints({ ...base, cmd: 'act', mode: 'square', aimed: true })).toEqual(['Click again or ⏎: cast', 'Esc Un-aim']);
  });

  it('a square card: click a lit square', () => {
    expect(keyHints({ ...base, cmd: 'move', mode: 'square' })).toEqual(['Click a lit square', 'Esc Back']);
  });
});
