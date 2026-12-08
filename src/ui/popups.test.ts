import { describe, it, expect } from 'vitest';
import type { Pop } from '../engine/combat';
import { popWord, popViews, popHold, summarizeTarget } from './popups';

let n = 0;
const mk = (text: string, kind: Pop['kind'], target = 't', by = 'a'): Pop => ({ id: ++n, at: 0, round: 1, target, by, text, kind });

describe('popWord', () => {
  it('maps the engine words to the approved wording', () => {
    expect(popWord(mk('7 DMG', 'dmg'))).toEqual({ text: '7 DMG', tone: 'dmg' });
    expect(popWord(mk('Missed!', 'miss'))).toEqual({ text: 'Missed!', tone: 'miss' });
    expect(popWord(mk('Critical hit!!', 'crit')).tone).toBe('crit');
    expect(popWord(mk('+5 HP up!', 'heal'))).toEqual({ text: 'HP up! +5', tone: 'heal' });
    expect(popWord(mk('Resisted', 'info'))).toEqual({ text: 'Saved!', tone: 'save' });
    expect(popWord(mk('Failed', 'status'))).toEqual({ text: 'Failed', tone: 'fail' });
    expect(popWord(mk('Ineffective', 'info')).tone).toBe('ineffective');
    expect(popWord(mk('Terminated', 'down')).tone).toBe('down');
    expect(popWord(mk('Asleep', 'status')).tone).toBe('status');
    expect(popWord(mk('Woke up', 'status')).text).toBe('Woke up');
  });
});

describe('popViews', () => {
  it('keeps a single hit as "N DMG"', () => {
    expect(popViews([mk('7 DMG', 'dmg')]).map((v) => v.text)).toEqual(['7 DMG']);
  });
  it('folds several hits on one target into "Hits! ×N" and the total', () => {
    const v = popViews([mk('5 DMG', 'dmg'), mk('4 DMG', 'dmg'), mk('3 DMG', 'dmg')]);
    expect(v.map((x) => x.text)).toEqual(['Hits! ×3', '12 DMG']);
  });
  it('does not mix targets', () => {
    const v = popViews([mk('5 DMG', 'dmg', 'x'), mk('4 DMG', 'dmg', 'y')]);
    expect(v.map((x) => x.text)).toEqual(['5 DMG', '4 DMG']);
  });
  it('keeps a crit and a kill separate from damage', () => {
    const v = popViews([mk('Critical hit!!', 'crit'), mk('14 DMG', 'dmg'), mk('Terminated', 'down')]);
    expect(v.map((x) => x.tone)).toEqual(['crit', 'dmg', 'down']);
  });
});

describe('popHold / summarizeTarget', () => {
  it('is shorter while speeding up', () => { expect(popHold(true)).toBeLessThan(popHold(false)); });
  it('writes hits and total as one line', () => {
    const s = summarizeTarget([mk('5 DMG', 'dmg'), mk('4 DMG', 'dmg'), mk('Terminated', 'down')]);
    expect(s[0].text).toBe('Hits! ×2 · 9 DMG');
    expect(s[1].text).toBe('Terminated');
  });
});
