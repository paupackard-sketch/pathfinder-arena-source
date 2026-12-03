import { describe, expect, it } from 'vitest';
import {
  applyBout, boutRewards, buy, eligibleFeats, featBudget, levelForXp, newCampaign, newGladiator, npcSheet, pendingAbility, pendingFeats,
  postSixFeats, raiseAbility, sellWeapon, shopCatalog, takeFeat, upgrade, upgradeCost, DIFFICULTIES, type DifficultyId,
} from './campaign';
import { buildStatBlock, pointBuyTotal, validateSheet } from './character';
import { act, createBattle } from './combat';
import { nextAiAction } from './ai';

const rookie = (styleId = 'brute', raceId = 'human') => newGladiator({ name: 'Rook', styleId, raceId, seed: 11 });

describe('campaign progression (forum rules)', () => {
  it('XP table and rewards: win 1,000 XP + 500 gp × level, loss 500 XP + 200 gp × level', () => {
    expect(levelForXp(0)).toBe(1);
    expect(levelForXp(2999)).toBe(2);
    expect(levelForXp(15000)).toBe(6);
    expect(boutRewards(true, 3)).toEqual({ xp: 1000, gold: 1500 });
    expect(boutRewards(false, 6)).toEqual({ xp: 500, gold: 1200 });
    expect(postSixFeats(24999)).toBe(1);
    expect(postSixFeats(25000)).toBe(2);
  });

  it('a new rookie is legal: level 1, 32-point buy, at most 500 gp of kit', () => {
    for (const s of ['brute', 'duelist', 'battle_priest', 'evoker']) {
      const g = rookie(s);
      expect(validateSheet(g)).toEqual([]);
      expect(pointBuyTotal(g.baseAbilities)).toBeLessThanOrEqual(32);
      expect(g.level).toBe(1);
    }
  });

  it('banking a win: XP, gold, record, used consumables gone, new offers; level-up asks for feats', () => {
    const st = newCampaign(rookie(), 'gladiator', 5);
    expect(st.offers.length).toBe(3);
    const offer = st.offers[0];
    const gold = st.gladiator.gold;
    const r = applyBout(st, offer, true, []);
    expect(st.gladiator.xp).toBe(1000);
    expect(st.gladiator.level).toBe(2);
    expect(st.gladiator.gold).toBe(gold + 500);
    expect(st.gladiator.record).toEqual({ wins: 1, losses: 0 });
    expect(st.gladiator.items).toEqual([]);
    expect(st.unlocked.arenas).toContain('medium_rare');
    expect(r.levelUp.some((l) => l.includes('Level 2'))).toBe(true);
    // fighter 2 gets a bonus combat feat
    expect(pendingFeats(st.gladiator)).toBeGreaterThan(0);
    const f = eligibleFeats(st.gladiator).find((x) => !x.param)!;
    takeFeat(st, f.id);
    expect(st.gladiator.feats).toContain(f.id);
  });

  it('level 4 ability increase is the player\'s choice; wizards get the arena bonus feat at 1', () => {
    const st = newCampaign(rookie(), 'veteran', 7);
    st.gladiator.xp = 6000; st.gladiator.level = 4;
    expect(pendingAbility(st.gladiator)).toBe(true);
    raiseAbility(st, 'con');
    expect(buildStatBlock(st.gladiator).abilities.con).toBe(buildStatBlock({ ...st.gladiator, levelUps: [] }).abilities.con + 1);
    expect(featBudget(rookie('evoker', 'elf')).bonus).toBe(1);
  });

  it('market: buy at list, sell at half, upgrades capped at +3', () => {
    const st = newCampaign(rookie(), 'gladiator', 9);
    st.gladiator.gold = 50000;
    const line = shopCatalog(st.gladiator).find((l) => l.id === 'longsword')!;
    buy(st, line);
    const i = st.gladiator.weapons.length - 1;
    for (let k = 0; k < 4; k++) upgrade(st, { kind: 'weapon', index: i });
    expect(st.gladiator.weapons[i].enh).toBe(3);
    expect(upgradeCost(st.gladiator.weapons[i], 'weapon')).toBeNull();
    const before = st.gladiator.gold;
    sellWeapon(st, i);
    expect(st.gladiator.gold).toBe(before + Math.floor((15 + 300 + 9 * 2000) / 2));
  });

  it('difficulty only changes legal levers: point buy, level (±1), wealth, AI', () => {
    const st = newCampaign(rookie(), 'gladiator', 3);
    const n = st.ladder.find((x) => !x.styleId.startsWith('forum:'))!;
    const pts = (d: DifficultyId) => pointBuyTotal(npcSheet(n, 3, d).baseAbilities);
    expect(pts('rookie')).toBeLessThanOrEqual(15);
    expect(pts('champion')).toBeLessThanOrEqual(32);
    expect(pts('champion')).toBeGreaterThan(pts('rookie'));
    for (const d of Object.keys(DIFFICULTIES) as DifficultyId[]) expect(Math.abs(DIFFICULTIES[d].levelOffset)).toBeLessThanOrEqual(1);
  });

  it('a whole campaign bout runs: player (AI-driven here) vs the offered NPC, then banks', () => {
    const st = newCampaign(rookie(), 'champion', 21);
    const o = st.offers[0];
    let b = createBattle({ arenaId: o.arenaId, seed: 4, settings: { lion: o.lion, autoAoO: true }, fighters: [
      { sheet: structuredClone(st.gladiator), team: 'A', controller: 'ai', ai: 'tactician' },
      ...o.npcIds.map((id) => ({ sheet: npcSheet(st.ladder.find((n) => n.id === id)!, o.level, st.difficulty), team: 'B' as const, controller: 'ai' as const, ai: DIFFICULTIES.champion.ai })),
    ] });
    for (let i = 0; i < 4000 && !b.over; i++) b = act(b, nextAiAction(b));
    expect(b.over).toBeDefined();
    applyBout(st, o, b.over!.winner === 'A', b.combatants.g1.items ?? []);
    expect(st.bouts).toBe(1);
    expect(st.history.length).toBe(1);
  });
});
