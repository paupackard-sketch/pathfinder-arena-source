// Monk (PF1 Core Rulebook) to 6th level: flurry of blows, Stunning Fist, ki pool. Stat-block features are in character.ts.
import { isMonkWeapon } from './data/classes';
import { inReach } from './grid';
import { addEffect, rollSave } from './magic';
import { condition } from './effects';
import { narr } from './narrate';
import type { AttackProfile } from './types';
import type { Rng } from './rng';
import { insertLog, isConscious, pop, pushLog, rollAttack, type BattleState, type Combatant } from './combat';

export const isMonk = (c: Combatant) => c.sheet?.classId === 'monk';
const monkLevel = (c: Combatant) => (isMonk(c) ? c.sheet!.level : 0);

/** Stunning Fist uses per bout: monk level for monks, else 1 per 4 character levels (the feat). */
export function stunningFistUses(c: Combatant): number {
  if (isMonk(c)) return c.sheet!.level;
  return c.sb.feats.includes('stunning_fist') ? Math.floor(c.sb.hd / 4) : 0;
}
export const stunDC = (c: Combatant) => 10 + Math.floor(c.sb.hd / 2) + c.sb.mod.wis;

/**
 * Flurry attack bonuses relative to the weapon profile (which already includes BAB): a flurrying monk uses his monk
 * level as BAB, takes −2 on every attack, and gets one extra attack (1st–7th). At 6th the iterative at −5 is added.
 * Spending 1 ki point adds one more attack at the highest bonus.
 */
export function flurryOffsets(c: Combatant, useKi = false): number[] {
  if (isBrawler(c)) {
    // Brawler's flurry: the Two-Weapon Fighting feat with any mix of fists — every attack at −2, one extra attack.
    const its = c.sb.bab >= 6 ? [0, -5] : [0];
    return [...its.map((o) => o - 2), -2];
  }
  const lvl = monkLevel(c);
  const top = lvl - 2 - c.sb.bab;
  const out = [top, top];
  if (lvl >= 6) out.push(top - 5);
  if (useKi) out.push(top);
  return out;
}

export const isBrawler = (c: Combatant) => c.sheet?.classId === 'brawler';
const CLOSE = ['cestus', 'spiked_gauntlet', 'punching_dagger'];

export function canFlurry(c: Combatant, tgt: Combatant | undefined, p: AttackProfile | undefined): { ok: boolean; reason?: string } {
  const brawler = isBrawler(c) && (c.sheet?.level ?? 0) >= 2;
  if (!isMonk(c) && !brawler) return { ok: false, reason: isBrawler(c) ? "Brawler's flurry starts at 2nd level." : 'Only monks and brawlers flurry.' };
  if (!p || p.kind !== 'melee' || !(p.weaponId === 'unarmed' || isMonkWeapon(p.weaponId) || CLOSE.includes(p.weaponId))) return { ok: false, reason: 'Flurry needs unarmed strikes, a monk weapon or a close weapon.' };
  if (isMonk(c) && c.sheet?.armor && !c.sheet.armor.destroyed) return { ok: false, reason: "Monks can't flurry in armor." };
  if (!tgt || !isConscious(tgt)) return { ok: false, reason: 'Pick a conscious foe.' };
  if (!inReach(c.pos, c.sb.size, tgt.pos, tgt.sb.size, p.reach, p.reachOnly)) return { ok: false, reason: 'The foe must be within reach.' };
  return { ok: true };
}

/** Flurry of blows (full-round action). */
export function flurryOfBlows(st: BattleState, rng: Rng, c: Combatant, tgt: Combatant, p: AttackProfile, useKi: boolean) {
  if (useKi) c.ki = (c.ki ?? 0) - 1;
  const offsets = flurryOffsets(c, useKi);
  const mech: string[] = [];
  let anyHit = false, anyCrit = false, total = 0;
  const at = st.log.length;
  offsets.forEach((o, i) => {
    if (!isConscious(c) || !isConscious(tgt)) return;
    const r = rollAttack(st, rng, c, tgt, p, { offset: o }, `Flurry #${i + 1} ${p.name}${useKi && i === offsets.length - 1 ? ' (ki)' : ''}`);
    mech.push(...r.mech);
    anyHit ||= r.hit; anyCrit ||= r.crit; total += r.damage;
  });
  insertLog(st, at, {
    kind: 'narration', actor: c.id, text: narr.fullAttack(c.sb.name, tgt.sb.name, offsets.length, anyHit, total, st.log.length).replace(/attacks?/, 'flurry of blows'),
    mech: [isBrawler(c) ? `Brawler's flurry (${offsets.length} attacks, each at −2, full Str damage)` : `Flurry of blows (${offsets.length} attacks at monk level −2${useKi ? ', +1 with ki' : ''})`, ...mech], sfx: anyCrit ? 'crit' : anyHit ? 'hit' : 'miss',
  });
}

/** Declares Stunning Fist for the next unarmed attack (a miss wastes the use). */
export function readyStunningFist(st: BattleState, c: Combatant) {
  c.stunsLeft = (c.stunsLeft ?? 0) - 1;
  addEffect(st, c, { id: 'stunning_ready', name: 'Stunning Fist ready', source: c.sb.name, rounds: 1, total: 1, mods: [], untilTurnOf: c.id });
  pushLog(st, { kind: 'narration', actor: c.id, text: `${c.sb.name} gathers their ki into one fist…`, mech: [`Stunning Fist declared: the next unarmed attack, if it hits, forces Fort DC ${stunDC(c)} or stunned 1 round. ${c.stunsLeft} use${c.stunsLeft === 1 ? '' : 's'} left.`] });
}

/** Called for every attack roll with a declared Stunning Fist: used up hit or miss; a hit forces the save. */
export function resolveStunningFist(st: BattleState, rng: Rng, c: Combatant, t: Combatant, hit: boolean, mech: string[]) {
  const ready = c.effects.find((e) => e.id === 'stunning_ready');
  if (!ready) return;
  c.effects = c.effects.filter((e) => e !== ready);
  if (!hit) { mech.push('  ↳ Stunning Fist wasted on the miss'); return; }
  if (!isConscious(t)) return;
  const s = rollSave(st, rng, t, 'fort', stunDC(c));
  mech.push(`  ↳ Stunning Fist: ${s.line}${s.ok ? '' : ' — STUNNED'}`);
  if (!s.ok) addEffect(st, t, condition('stunned', 1, 'Stunning Fist'));
  else pop(st, t, 'Resisted', 'info');
}

// ---------------- brawler ----------------

/** Knockout (4th, 1/day): declared before the attack; a damaging hit forces Fort or unconscious 1d6 rounds. */
export const knockoutDC = (c: Combatant) => 10 + Math.floor((c.sheet?.level ?? 1) / 2) + Math.max(c.sb.mod.str, c.sb.mod.dex);
export function readyKnockout(st: BattleState, c: Combatant) {
  c.knockoutsLeft = (c.knockoutsLeft ?? 0) - 1;
  addEffect(st, c, { id: 'knockout_ready', name: 'Knockout ready', source: c.sb.name, rounds: 1, total: 1, mods: [], untilTurnOf: c.id });
  pushLog(st, { kind: 'narration', actor: c.id, text: `${c.sb.name} winds up a haymaker…`, mech: [`Knockout declared: the next attack, if it hits and deals damage, forces Fort DC ${knockoutDC(c)} or unconscious 1d6 rounds.`] });
}
export function resolveKnockout(st: BattleState, rng: Rng, c: Combatant, t: Combatant, hit: boolean, mech: string[]) {
  const ready = c.effects.find((e) => e.id === 'knockout_ready');
  if (!ready) return;
  c.effects = c.effects.filter((e) => e !== ready);
  if (!hit) { mech.push('  ↳ Knockout wasted on the miss'); return; }
  if (!isConscious(t) || t.sb.creatureType === 'undead') return;
  const s = rollSave(st, rng, t, 'fort', knockoutDC(c));
  const rounds = rng.die(6);
  mech.push(`  ↳ Knockout: ${s.line}${s.ok ? '' : ` — KNOCKED OUT (${rounds} rounds; a new save each turn)`}`);
  if (s.ok) { pop(st, t, 'Resisted', 'info'); return; }
  const fx = condition('unconsciousFx', rounds, 'Knockout');
  addEffect(st, t, { ...fx, name: 'Knocked out', flags: { ...fx.flags, saveEachRound: 'fort', saveDC: knockoutDC(c) } });
}

/** Martial flexibility (move action; swift from 6th): borrow a combat feat for 1 minute (two at once from 6th). */
export function martialFlex(st: BattleState, c: Combatant, feat: string, featName: string, swift = false) {
  c.flexLeft = (c.flexLeft ?? 0) - 1;
  const two = (c.sheet?.level ?? 1) >= 6;
  const current = c.effects.filter((e) => e.id.startsWith('martial_flex'));
  // From 6th you keep two borrowed feats; a new one replaces the oldest beyond that.
  if (!two || current.length >= 2) for (const e of current.slice(0, two ? current.length - 1 : current.length)) c.effects = c.effects.filter((x) => x !== e);
  addEffect(st, c, { id: `martial_flex_${feat}`, name: `Martial flexibility: ${featName}`, source: c.sb.name, rounds: 10, total: 10, mods: [], grantFeats: [feat] });
  pushLog(st, { kind: 'narration', actor: c.id, text: `${c.sb.name} shifts stance — ${featName.toLowerCase()} technique!`, mech: [`Martial flexibility (${swift ? 'swift' : 'move'} action): ${featName} for 1 minute. ${c.flexLeft} use${c.flexLeft === 1 ? '' : 's'} left.`] });
}

/** Ki (4th): swift action, 1 point: +4 dodge AC until your next turn. */
export function kiDodge(st: BattleState, c: Combatant) {
  c.ki = (c.ki ?? 0) - 1;
  addEffect(st, c, { id: 'ki_dodge', name: 'Ki defense (+4 dodge AC)', source: c.sb.name, rounds: Infinity, total: 1, untilTurnOf: c.id, mods: [{ target: 'ac', value: 4, type: 'dodge', source: 'ki' }] });
  pushLog(st, { kind: 'narration', actor: c.id, sfx: 'shield', text: `${c.sb.name} breathes slowly — every blow seems to slide past.`, mech: [`Ki (swift): +4 dodge AC until your next turn. ${c.ki} ki left.`] });
}
