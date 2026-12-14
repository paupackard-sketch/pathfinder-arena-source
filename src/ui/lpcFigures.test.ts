import { describe, expect, it } from 'vitest';
import { CLASSES } from '../engine/data/classes';
import { LPC_FIGURES, lpcFigureFor } from './lpcFigures';

describe('LPC figures', () => {
  it('maps a class to its own sheet, the warrior to the fighter, and creatures to none', () => {
    expect(lpcFigureFor('fighter')).toBe('fighter');
    expect(lpcFigureFor('warrior')).toBe('fighter');
    expect(lpcFigureFor('fighter', 'lion')).toBeNull();
    expect(lpcFigureFor(undefined)).toBeNull();
    expect(lpcFigureFor('no_such_class')).toBeNull();
  });

  it('every playable class except the commoner has a figure', () => {
    const missing = Object.values(CLASSES).filter((c) => c.playable && c.id !== 'commoner' && !lpcFigureFor(c.id)).map((c) => c.id);
    expect(missing).toEqual([]);
    expect(LPC_FIGURES.length).toBeGreaterThanOrEqual(14);
  });
});
