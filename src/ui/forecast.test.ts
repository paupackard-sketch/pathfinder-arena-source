import { describe, expect, it } from 'vitest';
import { forecastOf } from './Forecast';
import type { MenuEntry, TargetPreview } from '../engine/preview';

const entry = (id: string, group: string): MenuEntry => ({ id, label: 'Attack — Longsword', cost: 'standard', available: true, needs: 'target', group, hint: '' } as unknown as MenuEntry);
const tp = (o: Partial<TargetPreview>): TargetPreview => ({ targetId: 'x', targetName: 'Varro', ok: true, hit: 0.65, crit: 0.1, needed: 9, dmg: '1d8+5 (6–13, avg 9.5)', expected: 6.2, parts: [], acParts: [], ac: 14, bonus: 6, notes: [], aooRisk: [], ...o });

describe('battle forecast (BATTLE_UI_TACTICS_PLAN step 1)', () => {
  it('shows hit chance, average damage on a hit, the range and crit chance for a weapon attack', () => {
    const f = forecastOf(entry('attack:longsword', 'attack'), tp({}), true);
    expect(f).toMatchObject({ odds: '65%', oddsLabel: 'to hit', dmg: 10, range: '6–13', crit: '10%', harmful: true });
  });
  it('labels maneuvers as success, not to hit', () => {
    expect(forecastOf(entry('mnv:trip', 'maneuver'), tp({ dmg: 'trip: prone', crit: 0 }), true)).toMatchObject({ oddsLabel: 'success', dmg: undefined, crit: undefined });
  });
  it('a save spell shows the chance the target fails its save; a touch spell shows to hit', () => {
    expect(forecastOf(entry('cast:sleep:1', 'spell'), tp({ ac: 0, hit: 0.55, crit: 0, dmg: 'asleep 1 min' }), true)).toMatchObject({ odds: '55%', oddsLabel: 'fails the save' });
    expect(forecastOf(entry('cast:cure:1', 'spell'), tp({ ac: 0, hit: 1, crit: 0, dmg: '1d8+1 (2–9, avg 5.5)' }), false)).toMatchObject({ odds: 'auto', oddsLabel: 'no save', dmg: 6, harmful: false });
    expect(forecastOf(entry('cast:shocking:1', 'spell'), tp({ ac: 11, hit: 0.8 }), true)).toMatchObject({ odds: '80%', oddsLabel: 'to hit' });
  });
});
