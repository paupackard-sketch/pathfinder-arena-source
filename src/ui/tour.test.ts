import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { TOUR_STEPS } from './BattleTour';
import { DEFAULT_SETTINGS } from './settings';

describe('first-bout tour', () => {
  it('every tour step points at a part of the battle screen that exists', () => {
    const src = readFileSync(new URL('./Battle.tsx', import.meta.url), 'utf8');
    for (const s of TOUR_STEPS) expect(src, s.sel).toMatch(new RegExp(`className=\\{?["\`]${s.sel.slice(1)}[ "\`]`));
  });

  it('is on for new players', () => {
    expect(DEFAULT_SETTINGS.battleTour).toBe(true);
  });
});
