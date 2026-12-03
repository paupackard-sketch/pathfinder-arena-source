// T-S5: when "Restart bout" is offered. Pure; no DOM.
import { DIFFICULTIES, type DifficultyParams } from '../engine/campaign';

/** Normal or easier: nothing above the Normal mode's levers (build points, level offset, wealth) and a novice AI. */
export function normalOrEasier(p: DifficultyParams): boolean {
  const n = DIFFICULTIES.beginner;
  return p.ai === 'novice' && p.pointBuy <= n.pointBuy && p.levelOffset <= n.levelOffset && p.wealth <= n.wealth;
}

/**
 * Restart is for one human playing alone: never in family PvP or any bout with two humans; in the campaign only at
 * Normal difficulty or easier (`params` are the levers of this bout); in the Sandbox always.
 */
export function canRestartBout(o: { humans: number; family: boolean; campaign: boolean; params?: DifficultyParams }): boolean {
  if (o.family || o.humans !== 1) return false;
  if (!o.campaign) return true;
  return !!o.params && normalOrEasier(o.params);
}
