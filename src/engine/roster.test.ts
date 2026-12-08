import { describe, expect, it } from 'vitest';
import { act, createBattle } from './combat';
import { nextAiAction } from './ai';
import { validateSheet } from './character';
import { FORUM_ROSTER, forumSheet } from './data/roster';

describe('forum roster', () => {
  it('every forum gladiator builds a legal sheet (E6, 32-point buy)', () => {
    for (const g of FORUM_ROSTER) {
      const s = forumSheet(g.id);
      expect(validateSheet(s), g.name).toEqual([]);
      expect(s.classId).toBe(g.classId);
      expect(s.level).toBe(g.level);
    }
  });

  it('Aldric is proficient with Iomedae\'s longsword; Galdor brings a familiar; only the DM\'s own characters keep forum names', () => {
    expect(forumSheet('aldric').favoredWeapon).toBe('longsword');
    expect(forumSheet('galdor').familiar).toBe('toad');
    expect(FORUM_ROSTER.filter((g) => g.origin === 'Alex1983').map((g) => g.name)).toEqual(['Ate', 'Xaphan', 'Nyx', 'Clymene', 'Artemisa', 'Corleth', 'Ganon', 'Baba Yaga']);
  });

  it('playtest: round-robin at a common level (prints a forum-style ladder)', () => {
    const arenas = ['colosseum', 'medium_rare', 'tiny'];
    for (const level of [1, 3, 5]) {
      const rec: Record<string, { w: number; l: number; d: number }> = {};
      const byClass: Record<string, { w: number; n: number }> = {};
      let rounds = 0, bouts = 0;
      FORUM_ROSTER.forEach((a, i) => FORUM_ROSTER.forEach((b, j) => {
        if (j <= i) return;
        for (let k = 0; k < 2; k++) {
          const [x, y] = k ? [b, a] : [a, b];
          let st = createBattle({
            arenaId: arenas[(i + j + k) % 3], seed: 1000 * level + 37 * i + 101 * j + k, settings: { lion: false, autoAoO: true },
            fighters: [
              { sheet: forumSheet(x.id, 32, level), team: 'A', controller: 'ai', ai: x.ai },
              { sheet: forumSheet(y.id, 32, level), team: 'B', controller: 'ai', ai: y.ai },
            ],
          });
          for (let n = 0; n < 6000 && !st.over; n++) st = act(st, nextAiAction(st));
          expect(st.over, `${x.name} vs ${y.name}`).toBeDefined();
          rounds += st.round; bouts++;
          for (const [g, team] of [[x, 'A'], [y, 'B']] as const) {
            const r = (rec[g.name] ??= { w: 0, l: 0, d: 0 });
            const c = (byClass[g.classId] ??= { w: 0, n: 0 });
            c.n++;
            if (st.over!.winner === null) r.d++;
            else if (st.over!.winner === team) { r.w++; c.w++; } else r.l++;
          }
        }
      }));
      const ladder = Object.entries(rec).sort((p, q) => q[1].w - p[1].w).map(([n, r]) => `${n} ${r.w}-${r.l}${r.d ? `-${r.d}` : ''}`).join(' · ');
      const cls = Object.entries(byClass).map(([c, v]) => `${c} ${Math.round((100 * v.w) / v.n)}%`).join(', ');
      console.log(`L${level}: ${bouts} bouts, avg ${(rounds / bouts).toFixed(1)} rounds | win rate by class: ${cls}\n  ${ladder}`);
    }
  }, 120000);
});
