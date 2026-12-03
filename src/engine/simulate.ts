// Simulation mode: run a Sandbox setup many times, AI against AI, and gather statistics. Pure engine code (no DOM).
import { act, createBattle, isDead, type AiIntel, type BattleState, type FighterSetup } from './combat';
import { nextAiAction } from './ai';

export interface SimSetup { arenaId: string; lion: boolean; fighters: FighterSetup[] }
export interface SimFighterStats { name: string; team: string; summary: string; wins: number; dealt: number; taken: number; downs: number; deaths: number; hpLeft: number }
export interface SimResult {
  bouts: number; teamWins: Record<string, number>; draws: number; rounds: number[];
  fighters: SimFighterStats[];
}

/** Every fighter plays itself (humans become the given AI level). */
export function asAllAi(s: SimSetup, humanAi: AiIntel = 'tactician'): SimSetup {
  return { ...s, fighters: s.fighters.map((f) => (f.controller === 'human' ? { ...f, controller: 'ai', ai: humanAi } : f)) };
}

export function emptyResult(s: SimSetup): SimResult {
  return {
    bouts: 0, teamWins: {}, draws: 0, rounds: [],
    fighters: s.fighters.map((f) => ({ name: f.sheet.name, team: f.team, summary: '', wins: 0, dealt: 0, taken: 0, downs: 0, deaths: 0, hpLeft: 0 })),
  };
}

/** Plays one bout to the end (capped by the engine's AI-only round limit). */
export function playBout(s: SimSetup, seed: number): BattleState {
  let b = createBattle({ arenaId: s.arenaId, seed, settings: { lion: s.lion, autoAoO: true }, fighters: s.fighters });
  for (let k = 0; k < 20000 && !b.over; k++) {
    let next: BattleState;
    try { next = act(b, nextAiAction(b)); } catch { next = act(b, { type: 'endTurn' }); }
    b = next;
  }
  return b;
}

/** Adds one finished bout to the running totals (fighters are matched by order: g1, g2…). */
export function addBout(r: SimResult, b: BattleState): SimResult {
  r.bouts++;
  r.rounds.push(b.round);
  const winner = b.over?.winner;
  if (winner) r.teamWins[winner] = (r.teamWins[winner] ?? 0) + 1; else r.draws++;
  const pops = b.pops ?? [];
  r.fighters.forEach((f, i) => {
    const c = b.combatants[`g${i + 1}`];
    if (!c) return;
    f.summary = c.sb.summary;
    if (winner === c.team) f.wins++;
    const sum = (xs: typeof pops) => xs.filter((p) => p.kind === 'dmg').reduce((s, p) => s + (parseInt(p.text, 10) || 0), 0);
    f.dealt += sum(pops.filter((p) => p.by === c.id));
    f.taken += sum(pops.filter((p) => p.target === c.id));
    if (c.hp < 0 || c.effects.some((e) => e.flags?.helpless)) f.downs++;
    if (isDead(c)) f.deaths++;
    f.hpLeft += Math.max(0, c.hp) / c.sb.hpMax;
  });
  return r;
}

/** Runs n bouts in one go (tests and small batches; the UI runs them in chunks to stay responsive). */
export function simulate(s: SimSetup, n: number, seed = 1): SimResult {
  const all = asAllAi(s);
  const r = emptyResult(all);
  for (let i = 0; i < n; i++) addBout(r, playBout(all, seed + i * 7919));
  return r;
}

export const median = (xs: number[]) => { if (!xs.length) return 0; const a = [...xs].sort((x, y) => x - y); return a[Math.floor(a.length / 2)]; };
