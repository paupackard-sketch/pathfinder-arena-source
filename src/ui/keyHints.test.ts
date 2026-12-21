import { describe, expect, it } from 'vitest';
import { keyHints } from './keyHints';

const base = { humanTurn: true, cmd: 'top' as const, mode: 'none' as const, aimed: false, canUndo: false };

const extra = ['Tab Look at figures', 'Space Back to you', 'F Show sides', 'V Flat view'];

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
    expect(keyHints({ ...base, cmd: 'move' })).toEqual(['1–9 Pick a card', 'Right-click / Esc Back', 'Tab Look at figures']);
    expect(keyHints({ ...base, cmd: 'act' })).toEqual(['1–9 Pick a card', 'Right-click / Esc Back', 'Tab Look at figures']);
  });

  it('a target card not yet aimed: aim, then confirm or un-aim', () => {
    expect(keyHints({ ...base, cmd: 'act', mode: 'target' })).toEqual(['Click a lit figure: aim', 'Right-click / Esc Back', '←↑→↓ Cursor · ⏎ on it', '[ ] Next target']);
    expect(keyHints({ ...base, cmd: 'act', mode: 'target', aimed: true })).toEqual(['Click again or ⏎: confirm', 'Right-click / Esc Un-aim', '←↑→↓ Cursor · ⏎ on it', '[ ] Next target']);
  });

  it('an area spell aimed at a square with allies in it: click again or Enter to cast (T-S4)', () => {
    expect(keyHints({ ...base, cmd: 'act', mode: 'square', aimed: true })).toEqual(['Click again or ⏎: cast', 'Right-click / Esc Un-aim', '←↑→↓ Cursor · ⏎ on it']);
  });

  it('a square card: click a lit square', () => {
    expect(keyHints({ ...base, cmd: 'move', mode: 'square' })).toEqual(['Click a lit square', 'Right-click / Esc Back', '←↑→↓ Cursor · ⏎ on it']);
  });
});

import { legendFor, promptText } from './keyHints';

describe('promptText (D8 phase 1)', () => {
  const p = { humanTurn: true, actor: 'Rook', cmd: 'top' as const, mode: 'none' as const };
  it('says whose turn it is and what to do at each step', () => {
    expect(promptText(p)).toBe("Rook's turn — choose what to do");
    expect(promptText({ ...p, humanTurn: false })).toBe('Rook is acting…');
    expect(promptText({ ...p, over: 'Rook wins.' })).toBe('Rook wins.');
    expect(promptText({ ...p, cmd: 'act' })).toBe('Rook: pick an action');
    expect(promptText({ ...p, cmd: 'act', mode: 'target', label: 'Longsword', targets: 2 })).toBe('Longsword: pick a target (2 lit)');
    expect(promptText({ ...p, cmd: 'act', mode: 'target', label: 'Longsword', aimed: 'Orc' })).toBe('Orc: click again or press Enter');
    expect(promptText({ ...p, cmd: 'move', mode: 'square', label: 'Move', ftLeft: 30 })).toBe('Move: pick a square · 30 ft of movement');
    expect(promptText({ ...p, cmd: 'move', mode: 'square', label: 'Move', provokePending: true })).toContain('Move anyway');
  });
  it('legend shows only the colours in use', () => {
    expect(legendFor({ humanTurn: true, mode: 'none', threat: false })).toEqual([]);
    expect(legendFor({ humanTurn: true, mode: 'square', squareKind: 'move', threat: true })).toEqual(['move', 'provoke', 'threat']);
    expect(legendFor({ humanTurn: true, mode: 'target', threat: false })).toEqual(['target', 'aimed']);
    expect(legendFor({ humanTurn: false, mode: 'target', threat: true })).toEqual(['threat']);
  });
});

describe('legend for phase 2', () => {
  it('adds greyed targets and range shading only when present', () => {
    expect(legendFor({ humanTurn: true, mode: 'target', threat: false, range: true, blocked: true })).toEqual(['target', 'aimed', 'blocked', 'range']);
  });
});

describe('confirm off (Settings → Confirm attacks: Never / harder difficulties)', () => {
  it('a target click acts at once', () => {
    expect(keyHints({ ...base, cmd: 'act', mode: 'target', confirm: false })).toEqual(['Click a lit figure: act', 'Right-click / Esc Back', '←↑→↓ Cursor · ⏎ on it', '[ ] Next target']);
  });
});
