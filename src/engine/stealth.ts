// Stealth, hiding and searching (PF1 Core, simplified for the grid).
// You can hide only with cover or concealment from every foe that could see you (pillars, walls, stairs, fog, smoke).
// Hidden = unseen: attacks against you have 50% miss chance, no AoOs, spells can't target you, and your next attack
// denies the target its Dex (sneak attack!) — then you're revealed. Moving into the open reveals you too.
import type { Rng } from './rng';
import { hasLineOfSight, rangedCover, distanceFt } from './grid';
import { arenaOf, bodyOf, fx, hostile, isActive, pushLog, refreshStats, type BattleState, type Combatant } from './combat';
import { addEffect } from './magic';
import { fogMiss } from './zones';

const watchers = (st: BattleState, c: Combatant) =>
  Object.values(st.combatants).filter((o) => hostile(o, c) && isActive(st, o) && !fx(o, 'blind') && !fx(o, 'helpless'));

/** Does `c` have cover or concealment from `foe` (so it could hide from it)? */
export function screenedFrom(st: BattleState, c: Combatant, foe: Combatant): boolean {
  const a = arenaOf(st);
  if (!hasLineOfSight(a, bodyOf(foe), bodyOf(c))) return true;
  const cov = rangedCover(a, bodyOf(foe), bodyOf(c), []);
  if (cov.total || cov.cover > 0) return true;
  return fogMiss(st, foe, c) >= 20;
}

export function canHide(st: BattleState, c: Combatant): { ok: boolean; reason?: string } {
  const exposed = watchers(st, c).filter((o) => !screenedFrom(st, c, o));
  return exposed.length ? { ok: false, reason: `No cover or concealment from ${exposed.map((o) => o.sb.name).join(', ')}.` } : { ok: true };
}

/** Odds that a Stealth check beats every watcher's Perception (for the action menu). */
export function hideChance(st: BattleState, c: Combatant, penalty = 0): number {
  let p = 1;
  for (const o of watchers(st, c)) {
    const diff = c.sb.skills.stealth + penalty - (o.sb.skills.perception - Math.floor(distanceFt(c.pos, c.sb.size, o.pos, o.sb.size) / 10));
    // P(d20 + diff > d20') with ties going to the hider (opposed check)
    let wins = 0;
    for (let a = 1; a <= 20; a++) for (let b = 1; b <= 20; b++) if (a + diff >= b) wins++;
    p *= wins / 400;
  }
  return p;
}

/** Stealth vs each watcher's Perception (−1 per 10 ft). Sniping after an attack: −20. */
export function tryHide(st: BattleState, rng: Rng, c: Combatant, sniping: boolean): boolean {
  const r = rng.die(20);
  const total = r + c.sb.skills.stealth - (sniping ? 20 : 0);
  const mech = [`Stealth: d20${c.sb.skills.stealth >= 0 ? '+' : ''}${c.sb.skills.stealth}${sniping ? '−20 (sniping)' : ''} → (${r}) = ${total}`];
  let ok = true;
  for (const o of watchers(st, c)) {
    const d = rng.die(20), dist = Math.floor(distanceFt(c.pos, c.sb.size, o.pos, o.sb.size) / 10);
    const per = d + o.sb.skills.perception - dist;
    const seen = per > total;
    if (seen) ok = false;
    mech.push(`  ${o.sb.name} Perception d20${o.sb.skills.perception >= 0 ? '+' : ''}${o.sb.skills.perception}${dist ? `−${dist} (distance)` : ''} → (${d}) = ${per} ${seen ? '✘ spots them' : '✔'}`);
  }
  pushLog(st, { kind: 'narration', actor: c.id, text: ok ? `${c.sb.name} melts into the shadows.` : `${c.sb.name} tries to hide, but eyes follow them.`, mech, sfx: ok ? 'step' : 'miss' });
  if (ok) addEffect(st, c, { id: 'hidden', name: 'Hidden', source: 'Stealth', mods: [], rounds: Infinity, total: Infinity, flags: { hidden: true, invisible: true }, check: total });
  return ok;
}

export function reveal(st: BattleState, c: Combatant, why: string) {
  if (!c.effects.some((e) => e.flags?.hidden)) return;
  c.effects = c.effects.filter((e) => !e.flags?.hidden);
  refreshStats(st, c);
  pushLog(st, { kind: 'result', actor: c.id, text: `${c.sb.name} is spotted ${why}.` });
}

/** A hidden creature standing in the open (no cover/concealment from some foe) is seen. */
export function revealExposed(st: BattleState) {
  for (const c of Object.values(st.combatants)) {
    if (!c.effects.some((e) => e.flags?.hidden)) continue;
    const exposed = watchers(st, c).find((o) => !screenedFrom(st, c, o));
    if (exposed) reveal(st, c, `— ${exposed.sb.name} has a clear view`);
  }
}

/** Search (move action): Perception against each hidden foe's Stealth result. */
export function search(st: BattleState, rng: Rng, c: Combatant): number {
  const hidden = Object.values(st.combatants).filter((o) => hostile(c, o) && o.effects.some((e) => e.flags?.hidden));
  const mech: string[] = [];
  let found = 0;
  for (const h of hidden) {
    const dc = h.effects.find((e) => e.flags?.hidden)!.check ?? 10;
    const d = rng.die(20), dist = Math.floor(distanceFt(c.pos, c.sb.size, h.pos, h.sb.size) / 10);
    const per = d + c.sb.skills.perception - dist;
    mech.push(`Perception vs ${h.sb.name}'s Stealth ${dc}: (${d})${c.sb.skills.perception >= 0 ? '+' : ''}${c.sb.skills.perception}${dist ? `−${dist}` : ''} = ${per} ${per > dc ? '✔' : '✘'}`);
    if (per > dc) { found++; reveal(st, h, `by ${c.sb.name}`); }
  }
  pushLog(st, { kind: 'narration', actor: c.id, text: found ? `${c.sb.name} scans the arena — there!` : `${c.sb.name} scans the arena but sees no one.`, mech: mech.length ? mech : ['Nobody is hiding.'] });
  return found;
}
