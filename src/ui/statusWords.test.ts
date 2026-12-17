import { describe, expect, it } from 'vitest';
import { createBattle } from '../engine/combat';
import { condition } from '../engine/effects';
import { generateGladiator } from '../engine/generator';
import { plateText, statusWords } from './statusWords';

// B4 (playtest 2026-12-17): after Hold Person the foe must say HELD with its rounds, before anything milder.
describe('status words', () => {
  const st = createBattle({ arenaId: 'tiny', seed: 1, settings: { lion: false, autoAoO: true }, fighters: [
    { sheet: generateGladiator({ level: 3, styleId: 'battle_priest', seed: 1 }), team: 'A', controller: 'human', ai: 'tactician' },
    { sheet: generateGladiator({ level: 3, styleId: 'brute', seed: 2 }), team: 'B', controller: 'ai', ai: 'tactician' }] });
  const foe = Object.values(st.combatants).find((c) => c.team === 'B')!;
  it('a held foe shows HELD and its rounds first, then milder conditions', () => {
    foe.effects.push(condition('shaken', 2, 'Cause Fear'));
    foe.effects.push(condition('paralyzed', 3, 'Hold Person', { flags: { saveEachRound: 'will', saveDC: 16 } }));
    const w = statusWords(foe);
    expect(w[0].word).toBe('HELD');
    expect(w[0].tone).toBe('stop');
    expect(w[0].rounds).toBe(3);
    expect(w.map((x) => x.word)).toContain('SHAKEN');
    expect(plateText(w, 0)).toEqual({ text: 'HELD 3 +1', tone: 'stop' });
    expect(plateText(w, 1)?.text).toBe('SHAKEN 2 +1');
  });
  it('nothing to show: no plate', () => {
    expect(plateText([], 0)).toBeNull();
  });
});
