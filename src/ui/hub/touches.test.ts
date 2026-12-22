import { describe, expect, it } from 'vitest';
import { newCampaign, newGladiator, type CampaignState } from '../../engine/campaign';
import { GROUNDS, isFree, pathTo, solidGrid } from './groundsMap';
import { PLINTHS, championsOf, hallText, plaqueText, screenResult, signText, tavernText } from './touches';

const hero = (name: string, champ?: number): CampaignState => {
  const st = newCampaign(newGladiator({ name, styleId: 'battle_priest', raceId: 'human', seed: 4 }), 'beginner', 4);
  if (champ) { st.champion = { difficulty: 'normal', bout: champ }; st.gladiator.record = { wins: 20, losses: 3 }; }
  return st;
};
const other = (st: CampaignState) => ({ playerName: 'Sam', playerIcon: '🦊', state: st });

describe('touches on the grounds (HUB_PLAN H5)', () => {
  it('puts your champion first, then other heroes\' by the earliest title, and skips the rest', () => {
    const c = championsOf(hero('Me', 40), [other(hero('Late', 50)), other(hero('Early', 30)), other(hero('Plain'))]);
    expect(c.map((x) => x.name)).toEqual(['Me', 'Early', 'Late']);
    expect(c[0].player).toBeUndefined();
    expect(c[1].player).toBe('🦊 Sam');
    expect(championsOf(hero('Plain'), [])).toEqual([]);
  });

  it('writes the plaques, and the empty plinth invites you', () => {
    const [c] = championsOf(hero('Tilda', 34), []);
    expect(plaqueText(c)).toContain('Tilda');
    expect(plaqueText(c)).toContain('crowned in bout 34');
    expect(plaqueText(c)).toContain('20–3');
    expect(plaqueText(undefined)).toContain('Title Bout');
  });

  it('names the champions and the retired greats at the Hall of Honor', () => {
    const t = hallText(championsOf(hero('Tilda', 34), []), [{ name: 'Varro', level: 8, wins: 9, losses: 2, round: 12 }]);
    expect(t).toContain('Tilda');
    expect(t).toContain('Varro (level 8)');
    expect(hallText([], undefined)).toContain('empty');
  });

  it('shows your last bout on the tavern screen', () => {
    const arena = () => 'Colosseum';
    expect(tavernText([], arena)).toContain('None of them are yours');
    expect(screenResult([])).toBeNull();
    const h = [{ round: 3, npcs: ['Varro'], arenaId: 'colosseum', won: true, xp: 1000, gold: 500 }, { round: 2, npcs: ['Gorth'], arenaId: 'colosseum', won: false, xp: 500, gold: 200 }];
    expect(tavernText(h, arena)).toContain('your win in bout 3 against Varro in the Colosseum (+1,000 XP, +500 gp)');
    expect(tavernText(h, () => 'The Colosseum')).toContain('in the Colosseum');
    expect(screenResult(h)).toBe('won');
    expect(screenResult(h.slice(1))).toBe('lost');
    expect(screenResult([{ ...h[0], won: null }])).toBe('draw');
  });

  it('signs every door with what it opens', () => {
    const cell = GROUNDS.places.find((p) => p.id === 'cell')!;
    expect(signText(cell)).toBe('Hero & inventory · Deck');
    expect(signText(GROUNDS.places.find((p) => p.id === 'pens')!)).toBe('');
  });

  it('makes the plinths solid, each readable from the square below, and keeps the Hall of Honor door open', () => {
    const solid = solidGrid();
    for (const [x, y] of PLINTHS) {
      expect(solid[y][x]).toBe(true);
      expect(isFree(solid, x, y + 1)).toBe(true);
      expect(pathTo(solid, GROUNDS.start, (gx, gy) => gx === x && gy === y + 1).length).toBeGreaterThan(0);
    }
    const hall = GROUNDS.places.find((p) => p.id === 'hall')!;
    expect(pathTo(solid, GROUNDS.start, (x, y) => x === hall.zone[0] && y === hall.zone[1]).length).toBeGreaterThan(0);
  });
});
