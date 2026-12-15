import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, needsConfirm } from './settings';

describe('confirm click on targets (Q3 decision, D8 phase 3)', () => {
  it('auto: on with beginner help and when there is no campaign difficulty, off on harder difficulties', () => {
    expect(DEFAULT_SETTINGS.confirmTargets).toBe('auto');
    expect(needsConfirm({ confirmTargets: 'auto' }, true)).toBe(true);
    expect(needsConfirm({ confirmTargets: 'auto' }, undefined)).toBe(true);
    expect(needsConfirm({ confirmTargets: 'auto' }, false)).toBe(false);
  });
  it('always and never override the difficulty', () => {
    expect(needsConfirm({ confirmTargets: 'always' }, false)).toBe(true);
    expect(needsConfirm({ confirmTargets: 'never' }, true)).toBe(false);
  });
});
