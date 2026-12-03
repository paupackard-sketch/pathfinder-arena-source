import { it } from 'vitest';
import { act, createBattle, current, type BattleState } from './combat';
import { nextAiAction } from './ai';
import { generateGladiator } from './generator';

// Balance telemetry (the automated "Unbeatables" check). Prints a summary; never fails.
function run(st: BattleState) {
  let steps = 0, perTurn = 0, last = '';
  while (!st.over && steps++ < 5000) {
    const c = current(st);
    if (c.id !== last) { perTurn = 0; last = c.id; }
    let a = nextAiAction(st);
    if (++perTurn > 15) a = { type: 'endTurn' };
    try { st = act(st, a); } catch { st = act(st, { type: 'endTurn' }); }
  }
  return st;
}

it('balance summary by level', () => {
  const rows: string[] = [];
  for (const level of [1, 3, 6]) {
    const rounds: number[] = [];
    const wins: Record<string, number> = {};
    let ties = 0;
    for (let s = 0; s < 60; s++) {
      const a = generateGladiator({ level, seed: 1000 + s * 7 });
      const b = generateGladiator({ level, seed: 5000 + s * 13 });
      const st = run(createBattle({
        arenaId: 'colosseum', seed: s + level * 100, settings: { lion: false, autoAoO: true },
        fighters: [{ sheet: a, team: 'A', controller: 'ai', ai: 'tactician' }, { sheet: b, team: 'B', controller: 'ai', ai: 'tactician' }],
      }));
      rounds.push(st.round);
      const w = st.over?.winner === 'A' ? a : st.over?.winner === 'B' ? b : null;
      if (!w) ties++;
      else { const k = `${w.classId}`; wins[k] = (wins[k] ?? 0) + 1; }
    }
    rounds.sort((x, y) => x - y);
    rows.push(`L${level}: median ${rounds[rounds.length >> 1]} rounds (max ${rounds[rounds.length - 1]}), wins ${JSON.stringify(wins)}, ties ${ties}`);
  }
  console.log('\n' + rows.join('\n'));
});
