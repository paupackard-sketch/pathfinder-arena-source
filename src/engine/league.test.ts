import { describe, expect, it } from 'vitest';
import { act, createBattle } from './combat';
import { nextAiAction } from './ai';
import { applyBout, autoLevelUp, effective, loadCampaign, makeOffers, newCampaign, newGladiator, npcSheet, offerParams } from './campaign';
import { XP_FOR_LEVEL } from './data/classes';
import { LEAGUE_BOUTS_PER_ROUND, RETIRE_XP, leagueLevel, leagueOf, leagueRound, newsLine } from './league';

const camp = () => newCampaign(newGladiator({ name: 'Hero', styleId: 'sword_board', raceId: 'human', seed: 1 }), 'gladiator', 42);

describe('living league', () => {
  it('plays NPC bouts with the forum rewards and the same results from the same save', () => {
    const a = camp(), b = camp();
    const t0 = Date.now();
    const ra = leagueRound(a), rb = leagueRound(b);
    expect(Date.now() - t0).toBeLessThan(20000);
    expect(ra.length).toBe(LEAGUE_BOUTS_PER_ROUND);
    expect(ra).toEqual(rb);
    for (const r of ra) {
      const [na, nb] = [a.ladder.find((n) => n.name === r.a)!, a.ladder.find((n) => n.name === r.b)!];
      const gained = (n: typeof na, lvl: number) => leagueOf(n).xp - XP_FOR_LEVEL[Math.max(1, lvl)];
      if (r.winner === null) { expect(gained(na, r.levels[0])).toBeGreaterThanOrEqual(500); }
      else {
        const [w, l] = r.winner === 'a' ? [na, nb] : [nb, na];
        expect(leagueOf(w).wins).toBe(1);
        expect(leagueOf(l).losses).toBe(1);
      }
      expect(newsLine(r)).toMatch(/beat|draw/);
    }
    expect(a.news?.length).toBe(LEAGUE_BOUTS_PER_ROUND);
  });

  it('NPCs who just fought the player rest; old saves get league records on first use', () => {
    const st = camp();
    for (const n of st.ladder) delete n.league;
    const old = loadCampaign(JSON.stringify(st))!;
    const resting = old.ladder.slice(0, old.ladder.length - 3).map((n) => n.id);
    const res = leagueRound(old, resting, 1);
    const names = old.ladder.filter((n) => !resting.includes(n.id)).map((n) => n.name);
    for (const r of res) { expect(names).toContain(r.a); expect(names).toContain(r.b); }
    expect(old.ladder.every((n) => n.league)).toBe(true);
  });

  it('a veteran past the P6 mark retires to the Hall of Honor and a rookie takes the place', () => {
    const st = camp();
    const vet = st.ladder[0];
    leagueOf(vet).xp = RETIRE_XP;
    leagueRound(st, [], 0);
    expect(st.hall?.[0].name).toBe(vet.name);
    expect(st.ladder.find((n) => n.id === vet.id)).toBeUndefined();
    const rookie = st.ladder.find((n) => n.id === 'rookie1')!;
    expect(leagueLevel(rookie)).toBe(1);
    expect(st.news?.[0].note).toMatch(/Hall of Honor/);
  });
});

describe('opponents at their own league level', () => {
  it('bout levels stay in the difficulty window (Normal never above today, Very hard within ±1)', () => {
    for (const d of ['beginner', 'gladiator'] as const) {
      const st = newCampaign(newGladiator({ name: 'Hero', styleId: 'sword_board', raceId: 'human', seed: 1 }), d, 9);
      for (let lvl = 1; lvl <= 6; lvl++) {
        st.gladiator.level = lvl;
        for (const n of st.ladder) leagueOf(n).xp = XP_FOR_LEVEL[1 + ((n.seed + n.name.length) % 6)];
        const base = Math.max(1, Math.min(6, lvl + effective(st).levelOffset));
        for (const o of makeOffers(st)) {
          // the fixed-level slots: your level and one above (user, 2026-12-20)
          if (o.pick) { expect(o.level).toBe(o.pick === 'up' ? Math.min(6, lvl + 1) : lvl); continue; }
          if (d === 'beginner') { expect(o.level).toBeLessThanOrEqual(base); expect(o.level).toBeGreaterThanOrEqual(Math.max(1, base - 1)); }
          else { expect(Math.abs(o.level - lvl)).toBeLessThanOrEqual(1); }
        }
      }
    }
  });

  it('Normal stays winnable with the league running: a simulated new player wins ≥ 75% overall (printed)', () => {
    // Measured 2026-11-27 (3 seeds × 16 bouts × 5 styles): 200/240 with the league, 199/240 without it.
    // Duelist and evoker run lower in a whole-campaign sim with or without it (logged in ISSUES for balance).
    const rows: string[] = [];
    let total = 0;
    for (const style of ['brute', 'sword_board', 'duelist', 'battle_priest', 'evoker']) {
      const st = newCampaign(newGladiator({ name: 'Kid', styleId: style, raceId: 'human', seed: 5 }), 'beginner', 21);
      let wins = 0; const levels: number[] = [];
      const N = 16;
      for (let i = 0; i < N; i++) {
        const o = st.offers.find((x) => !x.rematch) ?? st.offers[0];
        const diff = offerParams(st, o);
        levels.push(o.level - st.gladiator.level);
        let b = createBattle({ arenaId: o.arenaId, seed: 700 + i, settings: { lion: o.lion, autoAoO: true }, fighters: [
          { sheet: structuredClone(st.gladiator), team: 'A', controller: 'ai', ai: 'brute', heroPoints: 0 },
          ...o.npcIds.map((id) => ({ sheet: npcSheet(st.ladder.find((n) => n.id === id)!, o.level, diff), team: 'B' as const, controller: 'ai' as const, ai: diff.ai, hesitate: diff.hesitate })),
        ] });
        for (let k = 0; k < 4000 && !b.over; k++) b = act(b, nextAiAction(b));
        const won = b.over?.winner === 'A';
        if (won) wins++;
        applyBout(st, o, won, b.combatants.g1.items ?? []);
        leagueRound(st, o.npcIds);
        autoLevelUp(st);
      }
      rows.push(`${style.padEnd(14)} won ${wins}/${N}, level ${st.gladiator.level}, opponent level vs yours: ${[...new Set(levels)].sort().join(' / ')}`);
      total += wins;
      if (['brute', 'sword_board'].includes(style)) expect(wins / N, style).toBeGreaterThanOrEqual(0.8);
    }
    expect(total / (5 * 16)).toBeGreaterThanOrEqual(0.75);
    console.log(`Normal with the living league (simulated new player, brute AI):\n${rows.join('\n')}`);
  }, 240000);
});
