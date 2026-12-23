import { hasPerformance, isArchaeologist } from './data/bard';
import {
  aooProfile, attackContext, attackOdds, chargePlan, current, enemiesOf, has, isConscious, isHelpless, movementBudget,
  profileOf, cdgInReach, cdgWeaponOk, reachableSquares, runSquares, runSpeed, threateners, threatens, cmbFor, cmdFor, arenaOf, canBeWoken, isDead, fx, feintOdds, flankedBy, thrownProfile, twfPenalties,
  type Action, type BattleState, type Combatant,
} from './combat';
import { distanceFt, inReach, isFlanking, key, pathTo } from './grid';
import { fogMiss, zonesAt, zonesOn } from './zones';
import { hasRevelation } from './data/oracle';
import { canHide, hideChance } from './stealth';
import { droppedNearby, maneuverOdds, type ManeuverId } from './maneuvers';
import { iterativeOffsets as iterativeOffsetsAi } from './character';
import { planHex, castableSpells, scrollChance, type Castable, channelInfo, concentrationBonus, defensiveDC, activeDomainPowers, planSpell, removable, saveChance, selectiveExclusions, spellExpectation } from './magic';
import { SPELLS, rangeFt } from './data/spells';
import { fascinateBlock, hostile, luckOn, performanceOf, tripCheck, type AttackManeuver } from './combat';
import type { AttackProfile, Pos } from './types';
import { CONSUMABLES, type ScrollDef, type WandDef } from './data/consumables';
import { bombValue, canBomb, isAlchemist } from './alchemy';
import { canSpellCombat, isMagus } from './magus';
import { canFlurry, isBrawler, isMonk } from './monk';
import { creatureTypes, favoredBonus } from './data/ranger';
import { HEXES, activeHexes } from './data/witch';
import { RACES } from './data/races';
import { bombVariants } from './data/alchemy';

// Deterministic "dice" for AI choices that must not consume the battle RNG.
function hash(...xs: (number | string)[]): number {
  let h = 2166136261;
  for (const x of xs.map(String).join('|')) h = Math.imul(h ^ x.charCodeAt(0), 16777619);
  return (h >>> 0) / 4294967296;
}

function expected(st: BattleState, c: Combatant, t: Combatant, p: AttackProfile, charge = false): number {
  const ctx = attackContext(st, c, t, p, { charge });
  if (!ctx.ok) return 0;
  return attackOdds(ctx, p, c.sb.sneakDice).expected;
}

function meleeProfile(c: Combatant): AttackProfile | undefined {
  const w = profileOf(c, c.wielded);
  if (w?.kind === 'melee') return w;
  return c.sb.naturals[0] ?? c.sb.weapons.find((x) => x.kind === 'melee');
}
function rangedProfile(c: Combatant): AttackProfile | undefined {
  return c.sb.weapons.find((x) => x.kind !== 'melee');
}

function chooseTarget(st: BattleState, c: Combatant, foes: Combatant[]): Combatant {
  const dist = (o: Combatant) => distanceFt(c.pos, c.sb.size, o.pos, o.sb.size);
  if (c.ai === 'beast') {
    const grudge = c.lastAttackedBy ? foes.find((f) => f.id === c.lastAttackedBy) : undefined;
    if (grudge) return grudge;
    const sorted = [...foes].sort((a, b) => dist(a) - dist(b) || hash(st.seed, st.round, a.id) - hash(st.seed, st.round, b.id));
    return sorted[0];
  }
  // Gladiators win by dropping the other gladiators; leave the beast alone unless it's on you.
  if (c.team !== 'beast') {
    // familiars don't decide the bout either: only swat one that's in the way
    const real = foes.filter((f) => !f.companionOf);
    if (real.length) foes = real;
    // Leave fascinated or "stand down" foes alone (an attack would free them) while others can be fought.
    const calm = foes.filter((f) => f.effects.some((e) => e.flags?.breaksOnThreat));
    if (calm.length && calm.length < foes.length) foes = foes.filter((f) => !calm.includes(f));
    const rivals = foes.filter((f) => f.team !== 'beast');
    const beastOnMe = foes.find((f) => f.team === 'beast' && (f.lastAttackedBy === c.id || threatens(f, c)));
    if (rivals.length && !(beastOnMe && c.ai !== 'brute' && dist(beastOnMe) < Math.min(...rivals.map(dist)))) foes = rivals;
  }
  if (c.ai === 'brute') return [...foes].sort((a, b) => dist(a) - dist(b))[0];
  // a helpless foe is the priority (coup de grace ends the bout)
  const helpless = foes.filter((f) => isHelpless(f));
  if (helpless.length) return [...helpless].sort((a, b) => dist(a) - dist(b))[0];
  // tactician / mastermind: best expected damage per HP remaining, tie-break distance
  const p = meleeProfile(c);
  const score = (o: Combatant) => (p ? Math.max(0.1, expected(st, c, o, p)) : 1) / Math.max(1, o.hp) - dist(o) / 1000;
  return [...foes].sort((a, b) => score(b) - score(a))[0];
}

/** Returns the next action for the AI-controlled current combatant. Call repeatedly until it returns endTurn. */
export function nextAiAction(st: BattleState): Action {
  const c0 = current(st);
  const a = c0.ai === 'novice' ? noviceAction(st, c0) : decide(st);
  const c = current(st);
  // Grappled: no moving (PF1). A plan to move or charge becomes an escape attempt (or the end of the turn).
  if (c.grapple && ['move', 'step', 'withdraw', 'charge', 'run', 'doubleMove'].includes(a.type)) {
    return st.turn.standard && c.grapple.role !== 'grappler' ? { type: 'escape' } : { type: 'endTurn' };
  }
  // Stuck in a web: any plan to move becomes an attempt to break free.
  if (fx(c, 'stuck') && ['move', 'step', 'withdraw', 'charge', 'run', 'doubleMove'].includes(a.type)) {
    return st.turn.standard && !c.grapple ? { type: 'escape' } : { type: 'endTurn' };
  }
  // Stuck with nothing better to do this turn: try to break free rather than wait (bot playtest 2026-12-23: two casters
  // webbed each other across the arena and stood in their webs for 100 rounds).
  if (fx(c, 'stuck') && a.type === 'endTurn' && st.turn.standard && !c.grapple && c.ai !== 'novice') return { type: 'escape' };
  return a;
}

/** Bard (BARD_PLAN 6.4): Suggestion on a fascinated foe; Countersong / Distraction against a lasting effect on its side; Fascinate on a foe not yet in the fight; otherwise Inspire Courage. */
function bardAction(st: BattleState, c: Combatant, foes: Combatant[]): Action | undefined {
  const lvl = c.sheet?.level ?? 1, running = performanceOf(c), left = c.perfLeft ?? 0;
  const dist = (o: Combatant) => distanceFt(c.pos, c.sb.size, o.pos, o.sb.size);
  const fascinated = foes.filter((o) => o.effects.some((e) => e.id === `fasc_${c.id}`));
  if (running === 'fascinate') {
    if (lvl >= 6) {
      const t = fascinated.find((o) => o.sb.mod.int > -4 && !o.effects.some((e) => e.id === `sug_${c.id}`));
      if (t) return { type: 'suggest', target: t.id, suggestion: 'stand_down' };
    }
    if (fascinated.length && lvl < 6) return undefined; // keep them entranced (free); allies leave them alone
  }
  // Countersong / Distraction only when a lasting effect of that kind is on the bard or a friend in range.
  const needs = (kind: 'countersong' | 'distraction') => Object.values(st.combatants).some((o) => o.team === c.team && !o.companionOf && (o.id === c.id || dist(o) <= 30)
    && o.effects.some((e) => e.flags?.songSave && (kind === 'countersong' ? e.flags.saveVs?.sonic || e.flags.saveVs?.language : e.flags.saveVs?.pattern || e.flags.saveVs?.figment)));
  const want = needs('countersong') ? 'countersong' : needs('distraction') ? 'distraction' : undefined;
  if (want && running !== want && left >= 2) return { type: 'perform', id: want };
  if (want && running === want) return undefined;
  // Fascinate: a foe that has not been drawn into the fight (D3), while its friends can be fought without it.
  if (!running && left >= 3 && (c.ai === 'tactician' || c.ai === 'mastermind') && foes.length >= 2) {
    const pick = foes.filter((f) => !fascinateBlock(st, c, f) && dist(f) >= 20).sort((x, y) => y.sb.hpMax - x.sb.hpMax)[0];
    if (pick) return { type: 'perform', id: 'fascinate', target: pick.id };
  }
  if (running !== 'inspire_courage' && left >= 2) {
    const near = foes.some((f) => dist(f) <= c.sb.speed * 2 + 30);
    if (near) return { type: 'perform', id: 'inspire_courage' };
  }
  return undefined;
}

function decide(st: BattleState): Action {
  const c = current(st);
  const t = st.turn;
  const end: Action = { type: 'endTurn' };
  if (!isConscious(c)) return end;
  const foes = enemiesOf(st, c).filter(isConscious);

  // Forum lion: from round 2, a 3-in-4 chance to act each turn.
  if (c.ai === 'beast' && c.team === 'beast' && t.standard && t.move && t.movedFt === 0 && hash(st.seed, st.round, c.id, 'act') < 0.25) {
    const last = st.log[st.log.length - 1];
    if (last?.kind === 'say' && last.actor === c.id) return end;
    return { type: 'say', text: 'The lion paces and snarls, but holds back this round.' };
  }

  // Familiars stay back; animal companions (oracle Primal Companion) fight like any beast of the arena.
  if (c.companionOf && !c.monster?.id.startsWith('companion_')) return companionAction(st, c, foes);

  // Shake a magically sleeping ally awake (a standard action) — worth more than one swing.
  if (t.standard && !c.grapple) {
    const sleeper = Object.values(st.combatants).find((o) => o.id !== c.id && !hostile(c, o) && !o.companionOf && canBeWoken(o) && distanceFt(c.pos, c.sb.size, o.pos, o.sb.size) <= 5);
    if (sleeper) return { type: 'wake', target: sleeper.id };
  }

  if (!foes.length) {
    // 2v2: finish a helpless foe if allowed (mastermind only — the forum fights "until one falls")
    return end;
  }
  if (has(c, 'prone') && (t.move || (t.standard && !t.limited)) && !c.grapple) return { type: 'standUp' };

  // Barbarian: rage (free action) once a foe is close enough to reach this turn or next.
  if (c.sheet?.classId === 'barbarian' && !fx(c, 'raging') && (c.rageLeft ?? 0) > 0 && !c.effects.some((e) => e.id === 'fatigued')) {
    const near = foes.some((f) => distanceFt(c.pos, c.sb.size, f.pos, f.sb.size) <= c.sb.speed * 2 + 10);
    if (near) return { type: 'rage', on: true };
  }

  // Bard: start Inspire Courage (standard action) once the fight is close, if enough rounds are left to matter
  // (BARD_PLAN 6.4). Kept up for free afterwards; the engine ends it when the rounds run out.
  if (hasPerformance(c.sheet) && t.standard && !fx(c, 'stuck') && !c.grapple) {
    const b = bardAction(st, c, foes);
    if (b) return b;
  }

  // Archaeologist: luck (swift) once a foe is close, like rage; kept up until the rounds run out (BARD_PLAN 6.4 #8).
  if (isArchaeologist(c.sheet) && !luckOn(c) && (c.perfLeft ?? 0) > 0 && t.swift) {
    const near = foes.some((f) => distanceFt(c.pos, c.sb.size, f.pos, f.sb.size) <= c.sb.speed * 2 + 30);
    if (near) return { type: 'luck', on: true };
  }

  // Stuck in a web: break free unless a foe is already in reach (then fight from where you are).
  if (fx(c, 'stuck') && !c.grapple && t.standard) {
    const m = meleeProfile(c);
    const inReachFoe = m && foes.some((f) => inReach(c.pos, c.sb.size, f.pos, f.sb.size, m.reach, m.reachOnly));
    if (!inReachFoe && !c.slots.length) return { type: 'escape' };
    if (!inReachFoe && c.sb.caster && !c.slots.some((s) => !s.used && s.level > 0)) return { type: 'escape' };
  }
  // Standing in a stinking cloud or fog you didn't make on purpose: get out first.
  if (t.move && !fx(c, 'stuck') && !c.grapple) {
    const bad = zonesOn(st, c).filter((z) => z.kind === 'stinking' || (z.kind === 'grease' && !has(c, 'prone')));
    if (bad.length) {
      const map = reachableSquares(st, c, movementBudget(st, c), true);
      let best: { pos: Pos; d: number } | null = null;
      for (const [k, r] of map) {
        const [x, y] = k.split(',').map(Number);
        if (r.provokes || zonesAt(st, { x, y }).some((z) => z.kind !== 'fog')) continue;
        const d = foes.length ? Math.min(...foes.map((f) => distanceFt({ x, y }, c.sb.size, f.pos, f.sb.size))) : 0;
        const score = c.sb.caster && c.sheet?.classId === 'wizard' ? -d : d;
        if (!best || score < best.d) best = { pos: { x, y }, d: score };
      }
      if (best) { const path = pathTo(map, best.pos); if (path && path.length > 1) return { type: 'move', path }; }
    }
  }

  // Grapples
  if (c.grapple) {
    const other = st.combatants[c.grapple.with];
    if (c.grapple.role === 'grappler') {
      if (!t.standard) return end;
      const pinOdds = (21 - (cmdFor(other, 'grapple').cmd - cmbFor(c, 'grapple').cmb - 5)) / 20;
      const wantPin = c.ai !== 'beast' && c.ai !== 'brute' && !other.grapple?.pinned && pinOdds >= 0.55 && !!other.sb.caster;
      return { type: 'grappleAction', mode: wantPin ? 'pin' : 'damage' };
    }
    if (t.standard) {
      const p = (21 - (cmdFor(other, 'grapple').cmd - cmbFor(c, 'grapple').cmb)) / 20;
      if (c.grapple.pinned || p >= 0.35 || c.ai === 'beast' || !meleeProfile(c)) return { type: 'escape' };
    } else return end;
  }

  const target = chooseTarget(st, c, foes);
  const melee = meleeProfile(c);
  const ranged = rangedProfile(c);
  const smart = c.ai === 'tactician' || c.ai === 'mastermind';

  // Shake off a dirty trick that matters (blinded, entangled); pick a dropped weapon back up.
  const trick = c.effects.find((e) => e.flags?.removableByMove && (e.flags.blind || e.mods.some((m) => m.target === 'ability:dex')));
  if (trick && (t.move || (t.standard && !t.limited)) && c.ai !== 'beast') return { type: 'shakeOff', effect: trick.id };
  const lost = droppedNearby(c).find((d) => d.kind === 'weapon');
  if (lost && t.move && c.ai !== 'beast' && !c.sb.weapons.some((w) => w.kind === 'melee' && w.weaponId !== 'unarmed')) return { type: 'pickUp', kind: 'weapon', index: lost.index };

  // Drink a healing potion when badly hurt (not while a foe is ready to punish it, unless desperate).
  if (t.standard && c.ai !== 'beast' && (c.items ?? []).includes('potion_clw') && c.hp > 0 && c.hp < c.sb.hpMax * 0.35) {
    const threatenedNow = threateners(st, c, c.pos, false).length > 0;
    if (!threatenedNow || c.hp < c.sb.hpMax * 0.2) return { type: 'useItem', item: 'potion_clw' };
  }
  // Can't see the foe (hiding): look for them.
  if (fx(target, 'hidden') && t.move && c.ai !== 'beast' && distanceFt(c.pos, c.sb.size, target.pos, target.sb.size) <= 60
      && !foes.some((f) => !fx(f, 'invisible') && melee && inReach(c.pos, c.sb.size, f.pos, f.sb.size, melee.reach, melee.reachOnly))) {
    return { type: 'search' };
  }
  if (c.sb.sneakDice > 0 && c.ai !== 'beast' && c.ai !== 'brute') {
    const r = rogueAction(st, c, target, melee, ranged);
    if (r) return r;
  }

  // Finish a helpless foe (held, asleep, unconscious from color spray): coup de grace. An archer standing next to it
  // may use the bow or crossbow in hand (PF1 Core).
  const inHand = profileOf(c, c.wielded);
  if (isHelpless(target) && inHand && inHand.kind === 'ranged' && cdgWeaponOk(inHand) && cdgInReach(c, target, inHand)
    && t.standard && t.move && t.movedFt === 0 && !t.limited) return { type: 'coupDeGrace', target: target.id, weapon: inHand.key };
  if (isHelpless(target) && melee && inReach(c.pos, c.sb.size, target.pos, target.sb.size, melee.reach, melee.reachOnly)) {
    const wieldOk = profileOf(c, c.wielded)?.kind === 'melee' || !!melee.natural;
    if (wieldOk && t.standard && t.move && t.movedFt === 0 && !t.limited && !melee.natural) return { type: 'coupDeGrace', target: target.id, weapon: melee.key };
    if (!wieldOk && !melee.natural && (t.move || (t.standard && !t.limited))) return { type: 'draw', weapon: melee.key };
    // Hitting a magically sleeping foe only wakes it: wait for next turn's coup de grace instead.
    if (canBeWoken(target) && !melee.natural) return end;
    if (wieldOk && t.standard) return { type: 'attack', target: target.id, weapon: melee.key };
  }
  // Helpless but out of reach: walk up (and draw a melee weapon) for a coup de grace next turn — don't shoot a sleeper awake.
  if (isHelpless(target) && melee && !melee.natural && c.ai !== 'beast' && c.ai !== 'brute') {
    const budget = movementBudget(st, c);
    if (budget > 0 && (t.move || (t.standard && !t.limited))) {
      const map = reachableSquares(st, c, budget, true);
      let best: { pos: Pos; score: number } | null = null;
      for (const [k, r] of map) {
        const [x, y] = k.split(',').map(Number);
        const reachHere = inReach({ x, y }, c.sb.size, target.pos, target.sb.size, melee.reach, melee.reachOnly);
        // in reach beats closer; among equals prefer fewer AoOs, then less movement
        const score = (reachHere ? 10000 : -distanceFt({ x, y }, c.sb.size, target.pos, target.sb.size) * 10) - r.provokes * 100 - (reachHere ? r.cost : 0);
        if (!best || score > best.score) best = { pos: { x, y }, score };
      }
      if (best) { const path = pathTo(map, best.pos); if (path && path.length > 1) return { type: 'move', path }; }
    }
    if (canBeWoken(target)) {
      if (profileOf(c, c.wielded)?.kind !== 'melee' && (t.move || (t.standard && !t.limited))) return { type: 'draw', weapon: melee.key };
      return end;
    }
  }

  // Melee casters (clerics) advance with the move action and keep the standard action for a spell.
  if (c.sb.caster?.classId === 'cleric' && melee && t.move && t.standard && t.movedFt === 0 && !t.stepped &&
      !inReach(c.pos, c.sb.size, target.pos, target.sb.size, melee.reach, melee.reachOnly) &&
      !(profileOf(c, c.wielded)?.kind === 'melee' && chargePlan(st, c, target, melee).ok)) {
    const map = reachableSquares(st, c, c.sb.speed, smart);
    let best: { pos: Pos; score: number } | null = null;
    for (const [k, r] of map) {
      const [x, y] = k.split(',').map(Number);
      const d = distanceFt({ x, y }, c.sb.size, target.pos, target.sb.size);
      const score = -d - r.provokes * 100;
      if (!best || score > best.score) best = { pos: { x, y }, score };
    }
    if (best && key(best.pos) !== key(c.pos)) {
      const path = pathTo(map, best.pos);
      if (path && path.length > 1) return { type: 'move', path };
    }
  }

  // Monk: ki defense when hurt and threatened; Stunning Fist on an unstunned foe, then flurry of blows.
  // Ranger: after attacking (standard action used), spend the move action on hunter's bond in a team fight.
  if (c.sheet?.classId === 'ranger' && c.sheet.level >= 4 && c.ai !== 'beast' && t.move && !t.standard) {
    const allies = Object.values(st.combatants).filter((o) => o.id !== c.id && !hostile(c, o) && isConscious(o) && distanceFt(c.pos, c.sb.size, o.pos, o.sb.size) <= 30);
    const mark = foes.find((f) => favoredBonus(c.sheet, creatureTypes(f.sheet, f.monster)) > 0);
    if (allies.length && mark && !allies.some((o) => o.effects.some((e) => e.id === `hunters_bond_${c.id}`))) return { type: 'huntersBond', target: mark.id };
  }
  // Whimsy oracle: Flicker (swift) right before a swing at a foe in reach — +2 and the foe loses its Dex bonus.
  if ((c.revelationUses?.flicker ?? 0) > 0 && c.ai !== 'beast' && t.swift && t.standard && !fx(c, 'invisible')) {
    const w = c.sb.weapons.find((x) => x.key === c.wielded && x.kind === 'melee');
    if (w && foes.some((f) => inReach(c.pos, c.sb.size, f.pos, f.sb.size, w.reach, w.reachOnly) && !f.sb.flags.uncannyDodge && !fx(f, 'blind'))) return { type: 'flicker' };
  }
  // Swashbuckler: with panache to spare, double precise strike before a swing in reach (swift action).
  if (c.sheet?.classId === 'swashbuckler' && c.sheet.level >= 3 && c.ai !== 'beast' && t.swift && t.standard && (c.panache ?? 0) >= 3
      && !c.effects.some((e) => e.id === 'precise_double')) {
    const w = c.sb.weapons.find((x) => x.key === c.wielded && x.kind === 'melee');
    if (w && foes.some((f) => inReach(c.pos, c.sb.size, f.pos, f.sb.size, w.reach, w.reachOnly))) return { type: 'preciseDouble' };
  }
  // Brawler: borrow Power Attack with martial flexibility while closing in (a move action).
  if (isBrawler(c) && c.ai !== 'beast' && (c.flexLeft ?? 0) > 0 && t.move && t.standard && !c.sb.feats.includes('power_attack') && c.sb.abilities.str >= 13 && c.sb.bab >= 1
      && !c.effects.some((e) => e.id.startsWith('martial_flex')) && foes.some((f) => distanceFt(c.pos, c.sb.size, f.pos, f.sb.size) <= c.sb.speed * 2 + 10)) {
    return { type: 'martialFlex', feat: 'power_attack' };
  }
  if ((isMonk(c) || (isBrawler(c) && c.sheet!.level >= 2)) && c.ai !== 'beast') {
    const fist = c.sb.weapons.find((w) => w.key === c.wielded && w.kind === 'melee') ?? c.sb.weapons.find((w) => w.weaponId === 'unarmed');
    const reachFoe = fist && foes.find((f) => inReach(c.pos, c.sb.size, f.pos, f.sb.size, fist.reach, fist.reachOnly));
    if (reachFoe && (c.knockoutsLeft ?? 0) > 0 && !c.effects.some((e) => e.id === 'knockout_ready') && t.standard && !isHelpless(reachFoe)) return { type: 'knockout' };
    const threatenedNow = threateners(st, c, c.pos, false).length > 0;
    if (t.swift && (c.ki ?? 0) > 0 && threatenedNow && c.hp < c.sb.hpMax * 0.5 && !c.effects.some((e) => e.id === 'ki_dodge')) return { type: 'kiDodge' };
    if (fist && reachFoe && t.standard && t.move && t.movedFt === 0 && !t.limited && canFlurry(c, reachFoe, fist).ok) {
      if (fist.weaponId === 'unarmed' && (c.stunsLeft ?? 0) > 0 && !c.effects.some((e) => e.id === 'stunning_ready') && !reachFoe.effects.some((e) => e.flags?.noActions)) return { type: 'stunningFist' };
      const spareKi = (c.ki ?? 0) > (c.hp < c.sb.hpMax * 0.5 ? 1 : 0);
      return { type: 'flurry', target: reachFoe.id, weapon: fist.key, ki: spareKi };
    }
  }

  // Cleric with Channel Smite: load the next swing when a living foe is in reach (keep one use for a burst at low HP).
  const smiteCh = c.sb.feats.includes('channel_smite') ? channelInfo(c) : null;
  if (smiteCh && c.ai !== 'beast' && t.swift && t.standard && c.channelLeft > (smiteCh.kind === 'positive' && c.hp < c.sb.hpMax * 0.5 ? 1 : 0) && !c.effects.some((e) => e.id === 'channel_smite')) {
    const m = c.sb.weapons.find((w) => w.key === c.wielded && w.kind === 'melee') ?? c.sb.weapons.find((w) => w.kind === 'melee' && w.weaponId !== 'unarmed');
    if (m && foes.some((f) => inReach(c.pos, c.sb.size, f.pos, f.sb.size, m.reach, m.reachOnly) && !isHelpless(f) && (smiteCh.kind === 'negative') !== (f.sb.creatureType === 'undead'))) return { type: 'channelSmite' };
  }
  // Magus: arcane pool on the blade, then spell combat (a spellstruck touch spell, else a buff or cantrip) in reach.
  if (isMagus(c) && c.ai !== 'beast') {
    const blade = c.sb.weapons.find((w) => w.kind === 'melee' && w.weaponId !== 'unarmed' && w.key === c.wielded) ?? c.sb.weapons.find((w) => w.kind === 'melee' && w.weaponId !== 'unarmed');
    const near = foes.some((f) => distanceFt(c.pos, c.sb.size, f.pos, f.sb.size) <= c.sb.speed + 10);
    if (blade && t.swift && (c.arcanePool ?? 0) > 0 && near && !c.effects.some((e) => e.id === 'arcane_enhance')) return { type: 'arcaneEnhance' };
    const reachFoe = blade && foes.find((f) => inReach(c.pos, c.sb.size, f.pos, f.sb.size, blade.reach, blade.reachOnly));
    if (blade && reachFoe && t.standard) {
      if (blade.key !== c.wielded && t.move) return { type: 'draw', weapon: blade.key };
      const usable = castableSpells(c).filter((k) => k.left > 0 && k.spell.cast === 'standard');
      const pick = usable.find((k) => k.spell.attack === 'meleeTouch' && k.spell.effect.kind === 'damage')
        ?? usable.find((k) => k.spell.tags.includes('buff') && (k.spell.who === 'self' || k.spell.range === 'personal' || k.spell.who === 'ally') && !c.effects.some((e) => e.id === k.spell.id) && ['shield', 'mirror_image', 'blur', 'true_strike'].includes(k.spell.id))
        ?? usable.find((k) => k.level === 0 && k.spell.tags.includes('damage') && !k.spell.area);
      const canFullNow = t.move && t.movedFt === 0 && !t.stepped && !t.limited;
      if (pick && canFullNow && canSpellCombat(st, c, reachFoe, blade, pick.spell.id, pick.level).ok) {
        return { type: 'spellCombat', target: reachFoe.id, weapon: blade.key, spell: pick.spell.id, level: pick.level };
      }
      // Only a standard action left: spellstrike a touch spell if one is ready.
      const touch = usable.find((k) => k.spell.attack === 'meleeTouch' && k.spell.effect.kind === 'damage' && k.level > 0);
      if (!canFullNow && touch && c.sheet!.level >= 2) return { type: 'cast', spell: touch.spell.id, level: touch.level, target: reachFoe.id };
    }
  }

  // Mist-walker (Water Sight oracle) in its fog: step out of reach first (casting and shooting would provoke).
  const mistBefore = mistWalker(st, c, target, ranged, 'before');
  if (mistBefore) return mistBefore;

  // Spellcasters and channelers: compare the best spell against the weapon option.
  if (t.standard && (c.slots.length || c.channelLeft > 0 || (c.bombsLeft ?? 0) > 0 || (isAlchemist(c) && !c.mutagenUsed) || (c.items ?? []).some((i) => i.startsWith('scroll_') || i.startsWith('wand_'))) && c.ai !== 'beast') {
    const sp = bestSpellAction(st, c, foes, melee, ranged);
    if (sp) return sp;
  }

  const mistAfter = mistWalker(st, c, target, ranged, 'after');
  if (mistAfter) return mistAfter;

  // Toggles (free): Power Attack when it raises expected damage (brutes always use it).
  if (melee && c.sb.feats.includes('power_attack') && t.standard) {
    const want = c.ai === 'brute' || c.ai === 'beast' ? true : powerAttackHelps(st, c, target, melee);
    if (c.toggles.powerAttack !== want) return { type: 'toggle', key: 'powerAttack', value: want };
  }
  // Trained trippers (Improved Trip: no AoO back) make their attacks of opportunity trips.
  if (smart && c.sb.flags.improvedTrip && !c.toggles.aooTrip && aooProfile(c)) return { type: 'toggle', key: 'aooTrip', value: true };
  // without Improved Trip, a disarmer turns its AoOs into disarms (Improved Disarm: no AoO back), but only against a foe
  // holding a manufactured weapon
  if (smart && !c.sb.flags.improvedTrip && c.sb.feats.includes('improved_disarm') && aooProfile(c)) {
    const want = foes.some((f) => { const w = profileOf(f, f.wielded); return !!w && !w.natural && w.weaponId !== 'unarmed' && (f.disarmedTimes ?? 0) < 2; });
    if (want !== !!c.toggles.aooDisarm) return { type: 'toggle', key: 'aooDisarm', value: want };
  }

  const canFull = t.standard && t.move && t.movedFt === 0 && !t.limited;
  const wieldedIsMelee = profileOf(c, c.wielded)?.kind === 'melee' || !!c.sb.naturals.length;
  const inMelee = melee && wieldedIsMelee && inReach(c.pos, c.sb.size, target.pos, target.sb.size, melee.reach, melee.reachOnly);

  // Mastermind: trip when the odds are good and it's free of AoO risk
  if (c.ai === 'mastermind' && inMelee && t.standard && c.sb.flags.improvedTrip && !has(target, 'prone') && !canFull) {
    const { cmb } = cmbFor(c, 'trip');
    const { cmd } = cmdFor(target, 'trip');
    if ((21 - (cmd - cmb)) / 20 >= 0.6) return { type: 'trip', target: target.id };
  }

  // Grapplers grab when the odds are good (casters are favourite targets).
  if (c.sb.feats.includes('improved_grapple') && t.standard && !c.grapple && !target.grapple && isConscious(target) &&
      distanceFt(c.pos, c.sb.size, target.pos, target.sb.size) <= (c.sb.size === 'large' ? 10 : 5)) {
    const p = (21 - (cmdFor(target, 'grapple').cmd - cmbFor(c, 'grapple').cmb)) / 20;
    if (p >= 0.5) return { type: 'grapple', target: target.id };
  }

  // Maneuvers the character trained for (Improved feats: no AoO, +2), when the odds are decent.
  if (inMelee && t.standard && smart && c.sheet) {
    const tw = profileOf(target, target.wielded);
    // a foe disarmed twice that keeps picking its weapon up: hit it instead (bot playtest 2026-12-23: a tripper
    // disarmed a hidden rogue 98 times in a 100-round draw and never dealt damage)
    const armed = !!tw && !tw.natural && tw.weaponId !== 'unarmed' && (target.disarmedTimes ?? 0) < 2;
    const odds = (id: ManeuverId) => maneuverOdds(c, target, id).chance;
    // (with iterative attacks a disarm goes inside the full attack instead, below)
    if (c.sb.feats.includes('improved_disarm') && armed && odds('disarm') >= 0.55 && !(canFull && c.sb.bab >= 6)) return { type: 'maneuver', maneuver: 'disarm', target: target.id };
    if (c.sb.feats.includes('improved_dirty_trick') && !fx(target, 'blind') && odds('dirtyTrick') >= 0.55) return { type: 'maneuver', maneuver: 'dirtyTrick', target: target.id, trick: 'blinded' };
    if (c.sb.feats.includes('improved_steal') && (target.items ?? []).some((i) => i.startsWith('potion')) && odds('steal') >= 0.55
        && distanceFt(c.pos, c.sb.size, target.pos, target.sb.size) <= 5) return { type: 'maneuver', maneuver: 'steal', target: target.id };
  }

  if (inMelee && melee) {
    const multi = c.sb.naturals.length > 1 || c.sb.bab >= 6;
    // Two weapons when the extra off-hand swing outweighs the penalties.
    const pen = canFull ? twfPenalties(c) : null;
    if (pen && c.sb.offHand && profileOf(c, c.wielded)?.key === melee.key) {
      const ev = (p: AttackProfile, o: { twf?: number; offset?: number }) => { const ctx = attackContext(st, c, target, p, o); return ctx.ok ? attackOdds(ctx, p, c.sb.sneakDice).expected : 0; };
      const offsets = iterativeOffsetsAi(c.sb.bab);
      const plain = offsets.reduce((s, o) => s + ev(melee, { offset: o }), 0);
      const both = offsets.reduce((s, o) => s + ev(melee, { offset: o, twf: pen[0] }), 0) + ev(c.sb.offHand, { twf: pen[1] })
        + (c.sb.feats.includes('improved_two_weapon_fighting') ? ev(c.sb.offHand, { twf: pen[1], offset: -5 }) : 0);
      if (both > plain * 1.05) return { type: 'fullAttack', target: target.id, weapon: melee.key, twf: true };
    }
    if (canFull && multi) {
      // Trained trippers and disarmers open the full attack with the maneuver (it replaces the first attack).
      let swap: AttackManeuver | undefined;
      if (smart && c.sheet && !melee.natural && melee.key === c.wielded) {
        const tw = profileOf(target, target.wielded);
        let trippable = true;
        try { tripCheck(c, target); } catch { trippable = false; }
        if (c.sb.flags.improvedTrip && trippable && (21 - (cmdFor(target, 'trip').cmd - cmbFor(c, 'trip').cmb)) / 20 >= 0.6) swap = 'trip';
        else if (c.sb.feats.includes('improved_disarm') && !!tw && !tw.natural && tw.weaponId !== 'unarmed' && (target.disarmedTimes ?? 0) < 2 && maneuverOdds(c, target, 'disarm').chance >= 0.55) swap = 'disarm';
      }
      return { type: 'fullAttack', target: target.id, weapon: melee.key, ...(swap ? { maneuvers: [{ at: 0, maneuver: swap }] } : {}) };
    }
    if (c.ai === 'mastermind' && canFull && c.sb.flags.improvedTrip && !has(target, 'prone')) return { type: 'trip', target: target.id };
    if (t.standard) {
      // Smart fighters 5-ft step into a flank before swinging
      if (smart && !t.stepped && t.movedFt === 0) {
        const flankStep = findFlankStep(st, c, target, melee);
        if (flankStep) return { type: 'step', to: flankStep };
      }
      return { type: 'attack', target: target.id, weapon: melee.key };
    }
    return end;
  }

  // Not in reach. Wrong weapon in hand for melee?
  if (melee && !wieldedIsMelee && !melee.natural && (t.move || t.standard) && rangedProfile(c)?.key === c.wielded) {
    // ranged in hand: shoot if worthwhile, else draw melee
    if (ranged && t.standard && shouldShoot(st, c, target, ranged)) return { type: 'attack', target: target.id, weapon: ranged.key };
    // only swap back to melee when the foe is close enough to engage this turn or next
    const close = distanceFt(c.pos, c.sb.size, target.pos, target.sb.size) <= c.sb.speed + melee.reach + 5;
    // wizards keep the missile weapon unless a foe is already on them
    const wizard = c.sb.caster?.classId === 'wizard';
    if (t.move && close && (!wizard || threateners(st, c, c.pos, true).length > 0)) return { type: 'draw', weapon: melee.key };
  }

  // Charge (brutes and beasts love it; smart ones if it doesn't provoke much)
  if (melee && canFull && wieldedIsMelee && !c.grapple) {
    const plan = chargePlan(st, c, target, melee);
    if (plan.ok) {
      const risky = smart && plan.path!.some((_sq, i) => threateners(st, c, i === 0 ? c.pos : plan.path![i - 1], true).length > 0);
      if (!risky || c.ai === 'beast' || c.ai === 'brute') return { type: 'charge', target: target.id, weapon: melee.key };
    }
  }

  // Ranged option for smart/archer types when melee can't happen this turn
  if (ranged && (smart || melee === undefined) && ranged.key === c.wielded && t.standard && shouldShoot(st, c, target, ranged)) {
    return { type: 'attack', target: target.id, weapon: ranged.key };
  }

  // Wizards keep their distance while they still have magic or a missile weapon.
  const budget = movementBudget(st, c);
  const bomber = isAlchemist(c) && (c.bombsLeft ?? 0) > 0;
  const fragile = bomber || (c.sb.caster?.classId === 'wizard' && (castableSpells(c).some((k) => k.left > 0 && !k.spell.tags.includes('buff')) || !!ranged));
  if (fragile) {
    if (budget > 0 && threateners(st, c, c.pos, true).length > 0) {
      const away = retreat(st, c, foes, budget);
      if (away) return { type: 'move', path: away };
    }
    if (ranged && ranged.key !== c.wielded && t.move && threateners(st, c, c.pos, true).length === 0) return { type: 'draw', weapon: ranged.key };
    // Out of range: close to the best offensive spell's range with the move action only (keep the standard to cast).
    const cl = c.sb.caster?.cl ?? 1;
    const spellRange = bomber ? 30 : Math.max(0, ...castableSpells(c).filter((k) => k.left > 0 && k.spell.who === 'enemy' && k.spell.range !== 'touch' && k.spell.range !== 'personal').map((k) => rangeFt(k.spell.range, cl)));
    const dist = distanceFt(c.pos, c.sb.size, target.pos, target.sb.size);
    if (spellRange > 0 && dist > spellRange && t.move && t.standard && budget > 0) {
      const map = reachableSquares(st, c, c.sb.speed, true);
      let best: { pos: Pos; score: number } | null = null;
      for (const [k, r] of map) {
        if (r.provokes) continue;
        const [x, y] = k.split(',').map(Number);
        const d = distanceFt({ x, y }, c.sb.size, target.pos, target.sb.size);
        const score = d <= spellRange ? 1000 + d : -d; // in range and as far as possible, else as close as possible
        if (!best || score > best.score) best = { pos: { x, y }, score };
      }
      // only walk if it brings the foe into range this turn; otherwise let them come to you —
      // unless they won't (another wizard, an archer), or the stand-off has gone on too long
      if (best && best.score >= 1000) { const path = pathTo(map, best.pos); if (path && path.length > 1) return { type: 'move', path }; }
      const foeComes = target.sb.caster?.classId !== 'wizard' && profileOf(target, target.wielded)?.kind === 'melee';
      if (foeComes && st.round <= 4) return end;
    }
    const far = foes.every((f) => distanceFt(c.pos, c.sb.size, f.pos, f.sb.size) > 30);
    // keep your distance — but a long stand-off (no line of sight, no usable spell) means it's time to close in
    if ((!far && st.round <= 6) || budget === 0 || !t.standard) return end;
  }
  // Run (M3, Core p.188): a melee fighter far from its foe runs to close in, if that gains at least 10 ft over a double
  // move and nobody gets an attack of opportunity on the way. Never ends next to a foe that could then full-attack it
  // while it has no Dex to AC: it stops just outside reach.
  if (melee && budget > 0 && canFull && !t.stepped && !c.grapple && !fx(c, 'stuck') && !fx(c, 'blind') && !(smart && ranged)) {
    const dist = distanceFt(c.pos, c.sb.size, target.pos, target.sb.size);
    if (dist > c.sb.speed * 2 + melee.reach && runSpeed(c) > c.sb.speed * 2) {
      let best: { pos: Pos; d: number } | null = null;
      for (const [k, r] of runSquares(st, c)) {
        if (r.provokes) continue;
        const [x, y] = k.split(',').map(Number);
        const pos = { x, y };
        if (foes.some((f) => threatens(f, c, pos))) continue;
        const d = distanceFt(pos, c.sb.size, target.pos, target.sb.size);
        if (!best || d < best.d) best = { pos, d };
      }
      if (best && best.d <= dist - c.sb.speed * 2 - 10) return { type: 'run', to: best.pos };
    }
  }
  // Move into reach (prefer flanking squares, avoid AoOs if smart)
  if (melee && budget > 0) {
    const map = reachableSquares(st, c, budget, smart);
    let best: { pos: Pos; score: number } | null = null;
    for (const [k, r] of map) {
      const [x, y] = k.split(',').map(Number);
      const pos = { x, y };
      if (!inReach(pos, c.sb.size, target.pos, target.sb.size, melee.reach, melee.reachOnly)) continue;
      let score = -r.cost;
      if (smart) {
        score -= r.provokes * 200;
        if (flanksFrom(st, c, target, pos)) score += 30;
      }
      if (!best || score > best.score) best = { pos, score };
    }
    if (best) {
      const path = pathTo(map, best.pos)!;
      if (path.length > 1) return { type: 'move', path };
    }
    // Can't reach: if smart and has a ranged weapon, swap and shoot next turn; else advance.
    if (smart && ranged && ranged.key !== c.wielded && t.move && !c.sb.naturals.length && !c.sb.caster && distanceFt(c.pos, c.sb.size, target.pos, target.sb.size) > c.sb.speed * 2) {
      return { type: 'draw', weapon: ranged.key };
    }
    const toward = approach(st, c, target, map);
    if (toward && toward.length > 1) return { type: 'move', path: toward };
  }
  return end;
}

/** True when a cloud of this kind already covers the caster (fog) or most of the squares a new one would fill. */
export function cloudCovers(st: BattleState, c: Combatant, spellId: string, squares?: string[]): boolean {
  const kind = SPELLS[spellId]?.effect;
  if (!kind || kind.kind !== 'zone') return false;
  const same = (st.zones ?? []).filter((z) => z.kind === kind.zone);
  if (!same.length) return false;
  if (!squares) return kind.zone === 'fog' && zonesOn(st, c).some((z) => z.kind === 'fog');
  const covered = squares.filter((q) => same.some((z) => z.squares.includes(q))).length;
  return squares.length > 0 && covered * 2 >= squares.length;
}

/** Scores every castable spell × target and returns the action to take (may be a prelude: step or toggle). */
function bestSpellAction(st: BattleState, c: Combatant, foes: Combatant[], melee?: AttackProfile, ranged?: AttackProfile): Action | null {
  const t = st.turn;
  const canFull = t.standard && t.move && t.movedFt === 0 && !t.limited;
  const allies = Object.values(st.combatants).filter((o) => !hostile(c, o) && isConscious(o));
  const threatened = threateners(st, c, c.pos, false).length > 0;

  // Baseline: what a weapon attack would do right now.
  let weapon = 0;
  for (const f of foes) {
    for (const p of [melee, ranged].filter(Boolean) as AttackProfile[]) {
      if (p.key !== c.wielded && !p.natural) continue;
      const ctx = attackContext(st, c, f, p);
      if (ctx.ok) weapon = Math.max(weapon, attackOdds(ctx, p, c.sb.sneakDice).expected * (canFull && c.sb.bab >= 6 ? 1.6 : 1));
    }
  }

  type Opt = { score: number; action: Action; provokes: boolean; level: number };
  const opts: Opt[] = [];
  // Scrolls v2 (2026-12-23): scrolls the fighter can read (own list or Use Magic Device) count like spells, weighed by
  // the chance the reading works and a little less than a prepared spell (a scroll is gone once used).
  type Pick = Castable & { scroll?: ScrollDef | WandDef; p?: number };
  const scrolls: Pick[] = [];
  if (!c.effects.some((e) => e.id === 'raging')) for (const id of new Set(c.items ?? [])) {
    const it = CONSUMABLES[id];
    if ((it?.kind !== 'scroll' && it?.kind !== 'wand') || !SPELLS[it.spell]) continue;
    const p = scrollChance(c, it);
    if (p >= 0.3) scrolls.push({ spell: SPELLS[it.spell], level: it.level, left: 1, atWill: false, scroll: it, p });
  }
  for (const k of [...castableSpells(c), ...scrolls] as Pick[]) {
    if (k.left <= 0) continue;
    const s = k.spell;
    if (s.cast === 'full' && !canFull) continue;
    // Fog / cloud spells: never stack another of the same kind on top of one we stand in.
    if (s.effect.kind === 'zone' && cloudCovers(st, c, s.id)) continue;
    // Stalemate brake: deep into a bout, a cantrip that only costs the foe a turn (Daze) is worth little; hit instead
    // (bot playtest 2026-12-23: two spent casters dazed each other for 90 rounds at 7 HP each).
    const late = st.round > 25 && k.level === 0 && !s.tags.includes('damage') ? 0.25 : 1;
    // a wand charge is cheap (one of fifty); a scroll is gone once read
    const weight = late * (k.scroll ? (k.p ?? 1) * (k.scroll.kind === 'wand' ? 0.97 : 0.9) : 1);
    const add = (score: number, action: Action) => { if (score * weight > 0.5) opts.push({ score: score * weight, action, provokes: true, level: k.level }); };
    const act = (to: { target?: string; point?: Pos }): Action => (k.scroll ? { type: 'useItem', item: k.scroll.id, ...to } : { type: 'cast', spell: s.id, level: k.level, ...to });
    const base = act({});
    // Remove fear / remove paralysis: free an ally (or yourself) from what the spell ends; a held ally is the big one.
    if (s.effect.kind === 'remove') {
      const ends = s.effect.ends;
      for (const a of allies) {
        const gone = removable(a, ends).filter((e) => a.effects.includes(e));
        if (!gone.length || !planSpell(st, c, s.id, a.id).ok) continue;
        add(Math.max(...gone.map((e) => ({ paralyzed: 12, frightened: 5, staggered: 4, shaken: 1.5 } as Record<string, number>)[e.id] ?? 1)), act({ target: a.id }));
      }
      continue;
    }
    if (s.tags.includes('buff')) {
      // an alchemist's extracts are for himself alone; a scroll he reads works as the spell does
      const selfOnly = s.who === 'self' || s.range === 'personal' || (isAlchemist(c) && !k.scroll);
      const who = selfOnly ? [c] : allies;
      for (const a of who) {
        if (a.effects.some((e) => e.id === s.id)) continue;
        if (s.humanoidOnly && a.sb.creatureType !== 'humanoid') continue;
        if (a.id !== c.id && !planSpell(st, c, s.id, a.id).ok) continue; // out of touch range etc.
        const near = foes.some((f) => distanceFt(a.pos, a.sb.size, f.pos, f.sb.size) <= f.sb.speed + 5);
        let v = ({ barkskin: 4, cats_grace: 2.5, reduce_person: 0, bears_endurance: 2, haste: 9, mirror_image: 9, displacement: 9, blur: 6, enlarge_person: a.sb.weapons.some((w) => w.kind === 'melee' && w.bonus > 2) ? 7 : 0, shield: 4, mage_armor: 4, divine_favor: near ? 5 : 3, bless: 2 * allies.length, prayer: 3 * allies.length, heroism: 5, shield_of_faith: 3, bulls_strength: a.sb.weapons.some((w) => w.kind === 'melee') ? 4 : 0, false_life: 3, aid: 3, magic_vestment: 3, magic_weapon: 2, true_strike: 0, invisibility: 2, guidance: 0.6, resistance: 0.4, virtue: 0.3 } as Record<string, number>)[s.id] ?? 2;
        if (s.id === 'true_strike' && melee && foes.some((f) => threatens(c, f))) v = 6; // set up a big swing next turn
        // Vanish / invisibility end on the next attack: worth a whole turn only for sneak attackers, or to get away.
        // (bot playtest 2026-12-23: an L6 bard cast Vanish every other round in melee, halving its damage)
        if ((s.id === 'vanish' || s.id === 'invisibility') && !a.sb.sneakDice) v = foes.some((f) => threatens(f, a)) && a.hp < a.sb.hpMax * 0.35 ? 2 : 0.3;
        if (near) v *= 0.8;
        add(v, selfOnly ? base : act({ target: a.id }));
      }
      continue;
    }
    if (s.tags.includes('heal')) {
      if (s.effect.kind === 'stabilize') continue;
      for (const a of allies) {
        if (a.hp >= a.sb.hpMax * 0.5) continue;
        const plan = planSpell(st, c, s.id, a.id);
        if (plan.ok) add(spellExpectation(st, c, s.id, k.level, plan).control, act({ target: a.id }));
      }
      continue;
    }
    if (s.area?.origin === 'point' || (s.area && s.area.shape !== 'burst')) {
      for (const f of foes) {
        const plan = planSpell(st, c, s.id, undefined, f.pos);
        if (!plan.ok) continue;
        const e = spellExpectation(st, c, s.id, k.level, plan);
        add(e.dmg + e.control, act({ point: f.pos }));
      }
      continue;
    }
    for (const f of foes) {
      const plan = planSpell(st, c, s.id, f.id);
      if (!plan.ok) continue;
      const e = spellExpectation(st, c, s.id, k.level, plan);
      add(e.dmg + e.control, act({ target: f.id }));
    }
  }
  // Alchemist: bombs (one per round) and the day's mutagen.
  if (isAlchemist(c)) {
    if (canBomb(st, c).ok) {
      for (const f of foes) for (const v of bombVariants(c.sheet)) {
        const bv = bombValue(st, c, f, v);
        if (!bv.ok) continue;
        // Clouds are worth more early (and never on a foe already in one); tanglefoot is best on mobile foes not yet stuck.
        let score = bv.expected;
        if ((v === 'stink' || v === 'smoke') && (zonesOn(st, f).length || st.round > 6)) score -= 6;
        if (v === 'tanglefoot' && f.effects.some((e) => e.id === 'webbed' || e.id === 'entangled')) score -= 6;
        if (score > 0.5) opts.push({ score, action: { type: 'bomb', target: f.id, variant: v }, provokes: bv.provokes, level: 0 });
      }
    }
    if (!c.mutagenUsed) {
      const stat = c.sheet?.mutagen ?? 'str';
      const near = foes.some((f) => distanceFt(c.pos, c.sb.size, f.pos, f.sb.size) <= f.sb.speed + 5);
      opts.push({ score: (stat === 'str' && melee ? 6 : 4) * (near ? 0.8 : 1), action: { type: 'mutagen' }, provokes: true, level: 0 });
    }
  }
  const ch = channelInfo(c);
  if (ch && c.channelLeft > 0) {
    const all = Object.values(st.combatants).filter((o) => isConscious(o) && (o.id === c.id || distanceFt(c.pos, c.sb.size, o.pos, o.sb.size) <= 30));
    const skip = selectiveExclusions(c, all, ch.kind);
    const inBurst = all.filter((o) => !skip.includes(o));
    const avg = Math.ceil(c.sheet!.level / 2) * 3.5;
    let v = 0;
    for (const o of inBurst) {
      if (ch.kind === 'negative') { if (o.id !== c.id) v += (hostile(c, o) ? 1 : -1) * avg * (0.5 + 0.5 * (1 - saveChance(o, 'will', ch.dc))); }
      else v += (hostile(c, o) ? -1 : 1) * Math.min(avg, o.sb.hpMax - o.hp) * (o.hp < o.sb.hpMax / 2 ? 1.2 : 0.3);
    }
    if (v > 0.5) opts.push({ score: v, action: { type: 'channel' }, provokes: false, level: 0 });
  }
  // Domain powers: touch an adjacent ally who is fighting (wasted on yourself — it ends before your next turn).
  for (const pw of activeDomainPowers(c)) {
    if ((c.powerUses?.[pw.id] ?? 0) <= 0) continue;
    if (pw.kind === 'copycat') {
      // Worth a move action when a foe could attack you soon and you have no image up.
      if (!c.effects.some((e) => (e.images ?? 0) > 0) && foes.some((f) => distanceFt(c.pos, c.sb.size, f.pos, f.sb.size) <= 40 || f.sb.weapons.some((w) => w.kind !== 'melee')))
        opts.push({ score: 3, action: { type: 'domainPower', power: pw.id, target: c.id }, provokes: false, level: 0 });
      continue;
    }
    const b = pw.mods(c.sheet?.level ?? 1)[0].value;
    for (const a of Object.values(st.combatants)) {
      if (a.id === c.id || hostile(c, a) || !isConscious(a) || a.effects.some((e) => e.id === pw.id)) continue;
      if (distanceFt(c.pos, c.sb.size, a.pos, a.sb.size) > 5 || !foes.some((f) => threatens(a, f))) continue;
      const v = pw.id === 'battle_rage' ? b * 1.2 : b * 0.4;
      opts.push({ score: v, action: { type: 'domainPower', power: pw.id, target: a.id }, provokes: false, level: 0 });
    }
  }
  // Witch hexes (no AoO, unlimited uses): Slumber like a Sleep spell, Agony a strong debuff, Evil Eye a small one.
  for (const hex of activeHexes(c.sheet)) {
    const def = HEXES[hex];
    if (def.passive) continue;
    for (const f of foes) {
      const p = planHex(st, c, hex, f);
      if (!p.ok) continue;
      if (f.effects.some((e) => e.flags?.helpless || e.flags?.noActions || e.flags?.moveOnly)) continue;
      const pFail = 1 - saveChance(f, def.save!, p.dc);
      if (hex === 'slumber') { if (!RACES[f.sheet?.raceId ?? '']?.immune?.includes('asleep')) opts.push({ score: pFail * 40, action: { type: 'hex', hex, target: f.id }, provokes: false, level: 0 }); }
      else if (hex === 'agony') { if (!RACES[f.sheet?.raceId ?? '']?.immune?.includes('nauseated')) opts.push({ score: pFail * 25, action: { type: 'hex', hex, target: f.id }, provokes: false, level: 0 }); }
      else if (!f.effects.some((e) => e.id === 'evil_eye')) {
        const melee = profileOf(f, f.wielded)?.kind === 'melee';
        const option = melee || foes.length === 1 ? 'attack' : 'saves';
        opts.push({ score: 2.5 + pFail * 1.5, action: { type: 'hex', hex, target: f.id, option }, provokes: false, level: 0 });
      }
    }
  }
  // Lunar oracle: Moonbeam (no AoO, so it beats a provoking spell when threatened).
  if ((c.revelationUses?.moonbeam ?? 0) > 0) {
    const lvl = c.sheet?.level ?? 1;
    for (const f of foes) {
      const plan = planSpell(st, c, 'moonbeam', f.id);
      if (!plan.ok) continue;
      const e = spellExpectation(st, c, 'moonbeam', Math.floor(lvl / 2), plan);
      opts.push({ score: e.dmg + e.control, action: { type: 'moonbeam', target: f.id }, provokes: false, level: 0 });
    }
  }
  if (!opts.length) return null;
  opts.sort((a, b) => b.score - a.score);
  const best = opts[0];
  // Casting in melee provokes: cast defensively if likely to succeed, else step away first if smart.
  let score = best.score;
  if (best.provokes && threatened && isAlchemist(c) && !c.grapple) {
    // Bombs and drinks can't be done defensively: step out first if smart, else accept the AoO risk.
    if ((c.ai === 'tactician' || c.ai === 'mastermind') && !t.stepped && t.movedFt === 0) {
      const step = safeStep(st, c);
      if (step) return { type: 'step', to: step };
    }
    score *= 0.7;
  } else if (best.provokes && threatened) {
    const pDef = Math.min(1, Math.max(0, (21 - (defensiveDC(best.level) - concentrationBonus(c))) / 20));
    if (c.ai !== 'brute' && !t.stepped && t.movedFt === 0 && (c.ai === 'tactician' || c.ai === 'mastermind')) {
      const step = safeStep(st, c);
      if (step && (best.action.type !== 'cast' || !SPELLS[best.action.spell].attack || SPELLS[best.action.spell].attack !== 'meleeTouch')) return { type: 'step', to: step };
    }
    score *= pDef >= 0.5 ? pDef : 0.5;
    const wantDef = pDef >= 0.5;
    if (c.toggles.castDefensively !== wantDef) return { type: 'toggle', key: 'castDefensively', value: wantDef };
  }
  return score > weapon * 1.05 ? best.action : null;
}

const HESITATE = [
  '*hesitates, glancing at the roaring crowd*', '*circles warily, not ready to strike*', '*fumbles with a strap and curses*',
  '*takes a deep breath and steadies their nerves*', '*shouts a boast to the stands instead of attacking*',
];

/**
 * Novice (Beginner difficulty): a simple, honest fighter. Same rules as everyone — it just makes plain choices:
 * no Power Attack, no charges, no coup de grace, and about one turn in five it hesitates.
 */
function noviceAction(st: BattleState, c: Combatant): Action {
  const t = st.turn;
  const last = st.log[st.log.length - 1];
  if (last?.kind === 'say' && last.actor === c.id && last.round === st.round && t.standard && t.move) return { type: 'endTurn' };
  if (t.standard && t.move && t.movedFt === 0 && !t.stepped && !c.grapple && hash(st.seed, st.round, c.id, 'hesitate') < (c.aiHesitate ?? 0.2)) {
    return { type: 'say', text: HESITATE[Math.floor(hash(st.seed, st.round, c.id, 'line') * HESITATE.length)] };
  }
  // Think like a brute, but with Power Attack off and no charging.
  const saved = { ai: c.ai, pa: c.toggles.powerAttack };
  c.ai = 'brute';
  c.toggles.powerAttack = true; // pretend it's already on so the brute logic doesn't ask to toggle it
  let a: Action;
  try { a = decide(st); } finally { c.ai = saved.ai; c.toggles.powerAttack = saved.pa; }
  if (a.type === 'toggle' && a.key === 'powerAttack') return { type: 'endTurn' };
  if (a.type === 'charge') {
    const target = st.combatants[a.target];
    const budget = movementBudget(st, c);
    const map = reachableSquares(st, c, budget, true);
    const melee = profileOf(c, a.weapon);
    let best: { pos: Pos; score: number } | null = null;
    for (const [k] of map) {
      const [x, y] = k.split(',').map(Number);
      const inR = !!melee && inReach({ x, y }, c.sb.size, target.pos, target.sb.size, melee.reach, melee.reachOnly);
      const score = inR ? 1000 : -distanceFt({ x, y }, c.sb.size, target.pos, target.sb.size);
      if (!best || score > best.score) best = { pos: { x, y }, score };
    }
    if (best && key(best.pos) !== key(c.pos)) { const path = pathTo(map, best.pos); if (path && path.length > 1) return { type: 'move', path }; }
    return { type: 'endTurn' };
  }
  if (a.type === 'coupDeGrace') return { type: 'attack', target: a.target, weapon: a.weapon };
  return a;
}

/**
 * Water Sight oracles see through fog and mist; their foes don't (50% miss chance beyond 5 ft, 20% next to them). So once
 * standing in a fog (not smoke) the oracle stays in it: a 5-ft step away from a foe in reach (to another fog square), the
 * missile weapon in hand, and shots from inside. (Bot playtest 2026-12-23: the mist oracle cast Obscuring Mist and then
 * walked out of it to melee a greatsword fighter, winning 15% of its bouts.) Null when it doesn't apply.
 */
function mistWalker(st: BattleState, c: Combatant, target: Combatant, ranged: AttackProfile | undefined, phase: 'before' | 'after'): Action | null {
  if (!hasRevelation(c.sheet, 'water_sight') || c.ai === 'beast') return null;
  const fogAt = (p: Pos) => zonesAt(st, p).some((z) => z.kind === 'fog' && !/smoke/i.test(z.spell));
  if (!fogAt(c.pos)) return null;
  const t = st.turn;
  const threatened = threateners(st, c, c.pos, false).length > 0;
  if (phase === 'before') {
    if (!threatened || t.stepped || t.movedFt > 0 || !t.move && !t.standard) return null;
    const map = reachableSquares(st, c, 5, true);
    for (const [k, r] of map) {
      if (r.cost !== 5) continue;
      const [x, y] = k.split(',').map(Number);
      if (fogAt({ x, y }) && threateners(st, c, { x, y }, false).length === 0) return { type: 'step', to: { x, y } };
    }
    return null;
  }
  if (threatened || !ranged) return null;
  if (c.wielded !== ranged.key && (t.move || (t.standard && !t.limited))) return { type: 'draw', weapon: ranged.key };
  if (t.standard && c.wielded === ranged.key && attackContext(st, c, target, ranged).ok) return { type: 'attack', target: target.id, weapon: ranged.key };
  return { type: 'endTurn' }; // wait in the fog rather than walk out of it
}

/**
 * Rogue tricks from the forum: hide behind cover or smoke and strike from hiding (sneak attack), snipe and re-hide,
 * slow approaching foes with tanglefoot bags, and feint (Improved Feint) to deny Dex in melee.
 */
function rogueAction(st: BattleState, c: Combatant, target: Combatant, melee?: AttackProfile, ranged?: AttackProfile): Action | null {
  const t = st.turn;
  const dist = distanceFt(c.pos, c.sb.size, target.pos, target.sb.size);
  const wielded = profileOf(c, c.wielded);
  const inMeleeReach = !!melee && wielded?.kind === 'melee' && inReach(c.pos, c.sb.size, target.pos, target.sb.size, melee.reach, melee.reachOnly);
  const threatened = threateners(st, c, c.pos, false).length > 0;
  const hidden = fx(c, 'hidden'), unseen = fx(c, 'invisible');

  // Feint in melee when the foe still has its Dex (Improved Feint: move action, then attack with sneak attack).
  if (inMeleeReach && !unseen && t.move && t.standard && c.sb.feats.includes('improved_feint') && !target.feint && !isHelpless(target) && !flankedBy(st, c, target)
      && !fx(target, 'deniedDex') && feintOdds(c, target).chance >= 0.4) {
    return { type: 'feint', target: target.id };
  }
  if (threatened || inMeleeReach) return null;

  // Sniper: shoot from hiding (within 30 ft the target is denied Dex → sneak attack), then try to vanish again.
  const shooter = !!ranged && wielded?.key === ranged.key;
  if (t.hideTried) { /* one try per turn */ } else if (!hidden && !unseen && t.move && t.attackedRanged) {
    if (canHide(st, c).ok && hideChance(st, c, -20) >= 0.25) return { type: 'hide' };
  }
  // Hide when there's cover/concealment and good odds (move action; free right after moving).
  if (!t.hideTried && !hidden && !unseen && (t.move || (t.movedFt > 0 && !t.stepped)) && canHide(st, c).ok && hideChance(st, c) >= 0.45 && !t.attackedRanged) {
    return { type: 'hide' };
  }
  // No cover: light a smokestick to make some (only with time to hide right after).
  if (!hidden && !unseen && t.standard && t.move && (c.items ?? []).includes('smokestick') && !canHide(st, c).ok && dist >= 15
      && !(st.zones ?? []).some((z) => z.kind === 'fog' && z.squares.includes(key(c.pos)))) {
    return { type: 'useItem', item: 'smokestick' };
  }
  // Slow a foe that's closing in.
  if (t.standard && (c.items ?? []).includes('tanglefoot_bag') && dist > 5 && dist <= 30 && !target.effects.some((e) => e.id === 'entangled') && !hidden && !unseen) {
    const p = thrownProfile(c, { name: 'Tanglefoot bag', rangeInc: 10 });
    const ctx = attackContext(st, c, target, p, { touch: true });
    if (ctx.ok && attackOdds(ctx, p, 0).pHit >= 0.5) return { type: 'useItem', item: 'tanglefoot_bag', target: target.id };
  }
  // Hidden: shoot (within 30 ft the foe is denied Dex: sneak attack). From inside smoke the shot has a 50% miss chance,
  // but waiting for the foe to walk in lost nearly every bout (bot playtest 2026-12-23: the sniper drew a short sword in
  // its smoke and never fired). Only a melee-only foe already closing in (10 ft) is met with the melee weapon instead.
  if (hidden) {
    const shotOk = shooter && t.standard && attackContext(st, c, target, ranged!).ok;
    const foeRanged = !!rangedProfile(target);
    if (shotOk && (dist <= 30 || fogMiss(st, c, target) < 50)) return { type: 'attack', target: target.id, weapon: ranged!.key };
    if (melee && wielded?.kind !== 'melee' && !foeRanged && dist <= 10 && (t.move || (t.standard && !t.limited))) return { type: 'draw', weapon: melee.key };
    if (shooter && st.round <= 3 && !foeRanged && dist <= 30) return { type: 'endTurn' };
    return null;
  }
  // Invisible (potion): close in for a melee sneak attack instead of plinking from range.
  if (unseen && melee && !melee.natural) {
    if (wielded?.kind !== 'melee' && (t.move || (t.standard && !t.limited))) return { type: 'draw', weapon: melee.key };
    if (t.standard && t.move && t.movedFt === 0 && !t.limited) {
      const plan = chargePlan(st, c, target, melee);
      if (plan.ok) return { type: 'charge', target: target.id, weapon: melee.key };
    }
    const budget = movementBudget(st, c);
    if (t.move && budget > 0) {
      const map = reachableSquares(st, c, budget, false);
      let best: { pos: Pos; score: number } | null = null;
      for (const [k] of map) {
        const [x, y] = k.split(',').map(Number);
        const reachHere = inReach({ x, y }, c.sb.size, target.pos, target.sb.size, melee.reach, melee.reachOnly);
        const score = reachHere ? 1000 : -distanceFt({ x, y }, c.sb.size, target.pos, target.sb.size);
        if (!best || score > best.score) best = { pos: { x, y }, score };
      }
      if (best && key(best.pos) !== key(c.pos)) { const path = pathTo(map, best.pos); if (path && path.length > 1) return { type: 'move', path }; }
    }
    return t.standard ? null : { type: 'endTurn' };
  }
  return null;
}

/** Familiars: wake a sleeping master, otherwise stay at the master's side, away from foes, on total defense. */
function companionAction(st: BattleState, c: Combatant, foes: Combatant[]): Action {
  const t = st.turn;
  const end: Action = { type: 'endTurn' };
  const master = st.combatants[c.companionOf!];
  if (has(c, 'prone') && t.move) return { type: 'standUp' };
  const adjacent = master && distanceFt(c.pos, c.sb.size, master.pos, master.sb.size) <= 5;
  if (master && canBeWoken(master) && adjacent && t.standard) return { type: 'wake', target: master.id };
  const budget = movementBudget(st, c);
  if (master && !isDead(master) && budget > 0 && (t.move || canBeWoken(master)) && (!adjacent || foes.some((f) => distanceFt(c.pos, c.sb.size, f.pos, f.sb.size) <= 5))) {
    const map = reachableSquares(st, c, budget, true);
    let best: { pos: Pos; score: number } | null = null;
    for (const [k, r] of map) {
      const [x, y] = k.split(',').map(Number);
      const pos = { x, y };
      if (distanceFt(pos, c.sb.size, master.pos, master.sb.size) > 5) continue;
      const away = foes.length ? Math.min(...foes.map((f) => distanceFt(pos, c.sb.size, f.pos, f.sb.size))) : 0;
      const score = away - r.provokes * 100;
      if (!best || score > best.score) best = { pos, score };
    }
    if (best && key(best.pos) !== key(c.pos)) {
      const path = pathTo(map, best.pos);
      if (path && path.length > 1) return { type: 'move', path };
    }
  }
  if (t.standard && !has(c, 'totalDefense')) return { type: 'totalDefense' };
  return end;
}

/** Furthest reachable square from all foes (safest path). */
function retreat(st: BattleState, c: Combatant, foes: Combatant[], budget: number): Pos[] | null {
  const map = reachableSquares(st, c, budget, true);
  let best: { pos: Pos; score: number } | null = null;
  for (const [k, r] of map) {
    const [x, y] = k.split(',').map(Number);
    const d = Math.min(...foes.map((f) => distanceFt({ x, y }, c.sb.size, f.pos, f.sb.size)));
    const score = d - r.provokes * 100;
    if (!best || score > best.score) best = { pos: { x, y }, score };
  }
  if (!best || key(best.pos) === key(c.pos)) return null;
  return pathTo(map, best.pos);
}

function safeStep(st: BattleState, c: Combatant): Pos | null {
  const map = reachableSquares(st, c, 5, true);
  for (const [k, r] of map) {
    if (r.cost !== 5) continue;
    const [x, y] = k.split(',').map(Number);
    if (threateners(st, c, { x, y }, false).length === 0) return { x, y };
  }
  return null;
}

function powerAttackHelps(st: BattleState, c: Combatant, t: Combatant, p: AttackProfile): boolean {
  const on = { ...c, toggles: { ...c.toggles, powerAttack: true } };
  const off = { ...c, toggles: { ...c.toggles, powerAttack: false } };
  return expected(st, on, t, p) >= expected(st, off, t, p);
}

function shouldShoot(st: BattleState, c: Combatant, t: Combatant, p: AttackProfile): boolean {
  const ctx = attackContext(st, c, t, p);
  if (!ctx.ok) return false;
  if (ctx.provokes && c.ai !== 'brute') return false;
  return attackOdds(ctx, p, c.sb.sneakDice).pHit >= 0.25;
}

function flanksFrom(st: BattleState, c: Combatant, t: Combatant, pos: Pos): boolean {
  const me = { id: c.id, pos, size: c.sb.size, team: c.team };
  return Object.values(st.combatants).some((a) => a.id !== c.id && a.team === c.team && a.team !== 'beast' && isConscious(a) &&
    (() => { const ap = aooProfile(a); return ap ? inReach(a.pos, a.sb.size, t.pos, t.sb.size, ap.reach, ap.reachOnly) : false; })() &&
    isFlanking(me, { id: a.id, pos: a.pos, size: a.sb.size, team: a.team }, { id: t.id, pos: t.pos, size: t.sb.size, team: t.team }));
}

function findFlankStep(st: BattleState, c: Combatant, t: Combatant, p: AttackProfile): Pos | null {
  if (flanksFrom(st, c, t, c.pos)) return null;
  const map = reachableSquares(st, c, 5, true);
  for (const [k, r] of map) {
    if (r.cost !== 5 || r.provokes > 0) continue;
    const [x, y] = k.split(',').map(Number);
    const pos = { x, y };
    if (inReach(pos, c.sb.size, t.pos, t.sb.size, p.reach, p.reachOnly) && flanksFrom(st, c, t, pos)) return pos;
  }
  return null;
}

function approach(_st: BattleState, c: Combatant, t: Combatant, map: Map<string, { cost: number; prev: string | null; provokes: number }>): Pos[] | null {
  let best: { pos: Pos; d: number } | null = null;
  for (const [k] of map) {
    const [x, y] = k.split(',').map(Number);
    const d = distanceFt({ x, y }, c.sb.size, t.pos, t.sb.size);
    if (!best || d < best.d) best = { pos: { x, y }, d };
  }
  if (!best || key(best.pos) === key(c.pos)) return null;
  return pathTo(map, best.pos);
}

export { isHelpless, arenaOf };
