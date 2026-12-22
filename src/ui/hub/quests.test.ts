import { describe, expect, it } from 'vitest';
import { applyBout, newCampaign, newGladiator, type BoutRecord, type CampaignState } from '../../engine/campaign';
import { CONSUMABLES } from '../../engine/data/consumables';
import { PEOPLE } from './people';
import { personPlace, placeClicked, solidGrid } from './groundsMap';
import { QUESTS, boutTime, claimQuest, questFor, questLog, questState, rewardText, takeQuest, type WithQuests } from './quests';

const hero = (): CampaignState => {
  const st = newCampaign(newGladiator({ name: 'Tilda', styleId: 'battle_priest', raceId: 'human', seed: 7 }), 'beginner', 7);
  st.gladiator.items = [];
  return st;
};
const bout = (st: CampaignState, b: Partial<BoutRecord>) => {
  st.history.unshift({ round: st.bouts + 1, npcs: ['X'], arenaId: 'colosseum', won: true, xp: 1000, gold: 500, ...b });
  st.bouts++;
};

describe('sidequests on the grounds (HUB_PLAN H8)', () => {
  it('gives each task to someone on the grounds, with rewards that are real consumables', () => {
    for (const q of QUESTS) {
      expect(PEOPLE.some((p) => p.id === q.giver), q.id).toBe(true);
      for (const id of q.reward.items ?? []) expect(CONSUMABLES[id], id).toBeTruthy();
      if (q.bring) expect(CONSUMABLES[q.bring]).toBeTruthy();
      expect(!!q.won !== !!q.bring, q.id).toBe(true);
    }
  });

  it('offers a giver\'s tasks one after another, and only when they are ready', () => {
    const st = hero();
    expect(questFor(st, 'fonjo')?.q.id).toBe('fonjo_papers');
    expect(questState(st, QUESTS.find((q) => q.id === 'fonjo_lion')!)).toBe('locked');
    expect(questFor(st, 'goblin')?.q.id).toBe('goblin_bag');
    expect(questFor(st, 'socket')).toBeNull();
  });

  it('counts only the wins after you took the task, and pays gold by level', () => {
    const st = hero();
    bout(st, {});
    takeQuest(st, 'fonjo_papers');
    expect(questFor(st, 'fonjo')?.state).toBe('active');
    bout(st, { won: false });
    expect(questFor(st, 'fonjo')?.state).toBe('active');
    bout(st, { family: true });
    expect(questFor(st, 'fonjo')?.state).toBe('active');
    bout(st, {});
    expect(questFor(st, 'fonjo')?.state).toBe('complete');
    const gold = st.gladiator.gold;
    expect(claimQuest(st, 'fonjo_papers')).toBe(`${50 * st.gladiator.level} gp`);
    expect(st.gladiator.gold).toBe(gold + 50 * st.gladiator.level);
    expect(() => claimQuest(st, 'fonjo_papers')).toThrow();
    expect(questFor(st, 'fonjo')).toBeNull(); // the lion task waits for the lion
    st.unlocked.lion = true;
    expect(questFor(st, 'fonjo')?.q.id).toBe('fonjo_lion');
    expect(questLog(st).map((e) => e.state)).toEqual(['claimed']);
  });

  it('takes the item you bring and gives the reward', () => {
    const st = hero();
    takeQuest(st, 'priestess_offering');
    expect(questFor(st, 'priestess')?.state).toBe('active');
    st.gladiator.items = ['potion_clw', 'tanglefoot_bag'];
    expect(questFor(st, 'priestess')?.state).toBe('complete');
    claimQuest(st, 'priestess_offering');
    expect(st.gladiator.items).toEqual(['tanglefoot_bag', 'potion_shield_of_faith', 'potion_shield_of_faith']);
    expect((st as WithQuests).quests?.priestess_offering.claimed).toBe(true);
  });

  it('knows the time of day a bout was fought at, and three wins in a row', () => {
    expect(boutTime({ round: 4 } as BoutRecord)).toBe('night');
    const st = hero();
    takeQuest(st, 'nettle_night');
    bout(st, {}); bout(st, {}); bout(st, {});
    expect(questFor(st, 'nettle')?.state).toBe('active');
    bout(st, {}); // round 4: fought at night
    expect(questFor(st, 'nettle')?.state).toBe('complete');
    const s2 = hero();
    (s2 as WithQuests).quests = { drill_up: { taken: 0, claimed: true } };
    takeQuest(s2, 'drill_streak');
    bout(s2, {}); bout(s2, {}); bout(s2, { won: false }); bout(s2, {}); bout(s2, {});
    expect(questFor(s2, 'drill')?.state).toBe('active');
    bout(s2, {});
    expect(questFor(s2, 'drill')?.state).toBe('complete');
  });

  it('records the lion and a stronger opponent on the bout', () => {
    const st = hero();
    applyBout(st, { npcIds: [st.ladder[0].id], arenaId: 'colosseum', lion: true, level: st.gladiator.level + 1 }, true, []);
    expect(st.history[0]).toMatchObject({ lion: true, up: true });
    applyBout(st, { npcIds: [st.ladder[0].id], arenaId: 'tiny', lion: false, level: 1 }, true, []);
    expect(st.history[0].lion).toBeUndefined();
    expect(st.history[0].up).toBeUndefined();
  });

  it('says rewards in words', () => {
    expect(rewardText({ items: ['smokestick', 'smokestick', 'alchemists_fire'] }, 3)).toBe("2 × Smokestick, Alchemist's fire");
    expect(rewardText({ gold: 100 }, 3)).toBe('100 gp');
  });

  it('puts the new people (forum lore) on free squares you can walk up to', () => {
    const solid = solidGrid(undefined, []);
    for (const id of ['nettle', 'cleaner', 'aeogan']) {
      const p = PEOPLE.find((x) => x.id === id)!;
      expect(solid[p.at[1]][p.at[0]], id).toBe(false);
      expect(placeClicked(p.at[0], p.at[1])?.id).toBe('self:' + id);
      expect(personPlace(p).name).toBe(p.name);
    }
  });
});
