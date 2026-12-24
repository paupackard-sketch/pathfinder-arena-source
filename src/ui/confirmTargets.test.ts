import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, needsConfirm } from './settings';

describe('confirm click on targets (one click attacks, feedback 2026-12-23)', () => {
  it('auto: one click acts; a second click only when the attack provokes, with beginner help or outside the campaign', () => {
    expect(DEFAULT_SETTINGS.confirmTargets).toBe('auto');
    expect(needsConfirm({ confirmTargets: 'auto' }, true, false)).toBe(false);
    expect(needsConfirm({ confirmTargets: 'auto' }, undefined, false)).toBe(false);
    expect(needsConfirm({ confirmTargets: 'auto' }, true, true)).toBe(true);
    expect(needsConfirm({ confirmTargets: 'auto' }, undefined, true)).toBe(true);
    expect(needsConfirm({ confirmTargets: 'auto' }, false, true)).toBe(false);
  });
  it('always and never override the difficulty', () => {
    expect(needsConfirm({ confirmTargets: 'always' }, false, false)).toBe(true);
    expect(needsConfirm({ confirmTargets: 'never' }, true, true)).toBe(false);
  });
});
