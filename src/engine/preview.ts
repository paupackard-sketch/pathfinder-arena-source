import { COMPETENCE_SKILLS, fascinateTargets, hasPerformance, inspireCompetenceBonus, inspireCourageBonus, isArchaeologist, luckBonus, performanceDC, PERFORMANCES, STARTABLE, SUGGESTIONS } from './data/bard';
import { SCHOOLS, intenseBonus, schoolOf } from './data/schools';
import {
  attackContext, attackOdds, chargePlan, cmbFor, cmdFor, current, enemiesOf, has, isConscious, isHelpless, movementBudget,
  profileOf, threateners, aooProfile, arenaOf,
  type BattleState, type Combatant, type Part,
} from './combat';
import { inReach, distanceFt } from './grid';
import { fmtDice } from './dice';
import { baseLevelOf, metaOf, scrollChance, spellItemRoute } from './magic';
import { capUp, METAMAGIC } from './data/spells';
import { planHex, activeDomainPowers, castableSpells, casterLevel, channelInfo, concentrationBonus, defensiveDC, planSpell, saveChance, spellDC, spellVs, spellExpectation, spellProfile } from './magic';
import { SPELLS, durationRounds } from './data/spells';
import { HEXES, activeHexes } from './data/witch';
import { apprenticeProfile, bondInHand, bondSpells, chargeDrawProblem, delayName, delayTarget, schoolPowerSpell, drawCost, runSpeed } from './combat';
import { ATTACK_MANEUVERS, tripCheck, IllegalAction as Illegal } from './combat';
import { canBeWoken, cdgInReach, cdgWeaponOk, feintOdds, fx, hostile, isDead, thrownProfile } from './combat';
import { cageSquares } from './data/arenas';
import { canHide, hideChance } from './stealth';
import { MANEUVERS, droppedNearby, maneuverOdds, type ManeuverId } from './maneuvers';
import { fascinateBlock, luckOn, performanceOf, twfPenalties } from './combat';
import { CONSUMABLES } from './data/consumables';
import type { AttackProfile, Pos } from './types';
import { bombProfile, bombSaveDC, bombSplash, bombValue, canBomb, splashVictims } from './alchemy';
import { MUTAGEN_PENALTY, VARIANT_LABEL, bombVariants } from './data/alchemy';
import { canSpellCombat } from './magus';
import { canFlurry, flurryOffsets, knockoutDC, stunDC } from './monk';
import { FLEX_FEATS } from './data/classes';
import { FEATS, meetsPrereq } from './data/feats';
import { hasMutagen } from './data/alchemy';
import { hasRevelation } from './data/oracle';
import { creatureTypes, favoredBonus } from './data/ranger';
const sgnP = (n: number) => (n >= 0 ? `+${n}` : `${n}`);

export interface TargetPreview {
  targetId: string;
  targetName: string;
  ok: boolean;
  reason?: string;
  hit: number; // 0..1
  crit: number;
  needed: number;
  dmg: string; // "1d8+4 (5–12, avg 8.5)"
  expected: number;
  parts: Part[];
  acParts: Part[];
  ac: number;
  bonus: number;
  notes: string[];
  aooRisk: string[]; // who gets an AoO on you and their odds
  path?: Pos[]; // charge: the squares walked (start square not included)
  dest?: Pos;   // charge: the square the attack is made from
}

export interface MenuEntry {
  id: string;
  label: string;
  cost: 'standard' | 'move' | 'full' | 'free' | 'swift' | '5-ft';
  available: boolean;
  reason?: string;
  needs?: 'target' | 'square' | 'none';
  weapon?: string;
  hint: string;
  targets?: TargetPreview[];
  group?: 'spell' | 'item' | 'maneuver';
  /** Show this card even while it's unavailable (its reason teaches a rule, e.g. coup de grace after moving). */
  pinned?: boolean;
}

/** Preview of a single-target spell on one creature. */
export function spellTargetPreview(st: BattleState, c: Combatant, spellId: string, level: number, o: Combatant, notes: string[] = []): TargetPreview {
  const s = SPELLS[spellId];
  const plan = planSpell(st, c, spellId, o.id);
  const base: TargetPreview = { targetId: o.id, targetName: o.id === c.id ? `${o.sb.name} (you)` : o.sb.name, ok: plan.ok, reason: plan.reason, hit: 1, crit: 0, needed: 0, dmg: '', expected: 0, parts: [], acParts: [], ac: 0, bonus: 0, notes: [...notes], aooRisk: [] };
  if (!plan.ok) return base;
  const e = spellExpectation(st, c, spellId, level, plan);
  const cl = casterLevel(c);
  const meta = metaOf(c, spellId, level);
  let hit = 1, needed = 0, bonus = 0, ac = 0, parts: Part[] = [], acParts: Part[] = [];
  if (s.attack) {
    const p = spellProfile(c, s, o, meta);
    const ctx = attackContext(st, c, o, p, { touch: true });
    if (ctx.ok) { const odds = attackOdds(ctx, p, c.sb.sneakDice); hit = odds.pHit; needed = odds.needed; bonus = ctx.bonus; ac = ctx.ac; parts = ctx.parts; acParts = ctx.acParts; }
  } else if (s.save && s.effect.kind !== 'heal') {
    hit = 1 - saveChance(o, s.save.type, spellDC(c, baseLevelOf(c, spellId, level), s.school), spellVs(s));
  }
  const eff = s.effect;
  const intense = intenseBonus(c.sheet, s.school);
  const plus = intense ? ` +${intense} Intense Spells` : '';
  const dmg = eff.kind === 'damage' ? `${eff.dice(cl, capUp(meta))} ${eff.energy}${plus}` : eff.kind === 'missiles' ? `${Math.min(5, 1 + Math.floor((cl - 1) / 2))}× (1d4+1) force${plus}` : eff.kind === 'heal' ? `heals ${eff.dice(cl)}` : eff.kind === 'dot' ? `${eff.first} ${eff.energy} + ${eff.extraRounds(cl)} more round(s)` : eff.kind === 'condition' ? `${eff.cond}` : s.desc.split('.')[0];
  return { ...base, hit, needed, bonus, ac, parts, acParts, dmg, expected: Math.max(0, e.dmg), notes: [...e.lines, ...notes] };
}

const pct = (x: number) => `${Math.round(x * 100)}%`;

export function previewAttack(st: BattleState, c: Combatant, tgt: Combatant, p: AttackProfile, opts: { charge?: boolean; full?: boolean } = {}): TargetPreview {
  const ctx = attackContext(st, c, tgt, p, { charge: opts.charge, ignoreRange: false });
  const base: TargetPreview = {
    targetId: tgt.id, targetName: tgt.sb.name, ok: ctx.ok, reason: ctx.reason, hit: 0, crit: 0, needed: 21, dmg: '', expected: 0,
    parts: ctx.parts, acParts: ctx.acParts, ac: ctx.ac, bonus: ctx.bonus, notes: [], aooRisk: [],
  };
  if (!ctx.ok) return base;
  const o = attackOdds(ctx, p, c.sb.sneakDice);
  const notes: string[] = [];
  if (ctx.flanked) notes.push('Flanking +2' + (c.sb.sneakDice ? ` → sneak attack +${c.sb.sneakDice}d${p.sneakSides ?? 6}` : ''));
  else if (ctx.sneak) notes.push(`Sneak attack +${c.sb.sneakDice}d${p.sneakSides ?? 6}`);
  if (p.critRange < 20) notes.push(`Threat ${p.critRange}–20 ×${p.critMult}`); else notes.push(`Crit ×${p.critMult}`);
  let expectedTotal = o.expected;
  if (opts.full) {
    const seq = p.natural ? c.sb.naturals.map((n) => ({ prof: n, off: 0 })) : iter(c.sb.bab).map((off) => ({ prof: p, off }));
    const offsets = seq.map((s) => s.off);
    expectedTotal = 0;
    for (const s of seq) {
      const cx = attackContext(st, c, tgt, s.prof, { offset: s.off, charge: opts.charge });
      if (cx.ok) expectedTotal += attackOdds(cx, s.prof, c.sb.sneakDice).expected;
    }
    notes.unshift(`${offsets.length} attack${offsets.length > 1 ? 's' : ''}: ${offsets.map((x) => (ctx.bonus + x >= 0 ? '+' : '') + (ctx.bonus + x)).join('/')}`);
  }
  if (ctx.provokes) notes.push('⚠ Provokes AoO (ranged attack while threatened)');
  const risk = ctx.provokes ? threateners(st, c, c.pos, false).map((e) => aooLine(st, e, c)) : [];
  return {
    ...base, hit: o.pHit, crit: o.pCrit, needed: o.needed,
    dmg: `${fmtDice({ terms: p.dmg.terms, bonus: p.dmg.bonus + ctx.dmgBonus })}${ctx.sneak ? `+${c.sb.sneakDice}d${p.sneakSides ?? 6}` : ''} (${o.minDmg}–${o.maxDmg}, avg ${o.avgHit.toFixed(1)})`,
    expected: expectedTotal, notes, aooRisk: risk,
  };
}

function iter(bab: number) {
  const out = [0];
  for (let b = bab - 5; b > 0; b -= 5) out.push(b - bab);
  return out;
}

export function aooLine(st: BattleState, e: Combatant, mover: Combatant, vsMovement = false): string {
  const p = aooProfile(e);
  if (!p) return e.sb.name;
  const ctx = attackContext(st, e, mover, p, { vsMovement, aoo: true });
  if (!ctx.ok) return `${e.sb.name}`;
  const o = attackOdds(ctx, p, e.sb.sneakDice);
  return `${e.sb.name}: ${pct(o.pHit)} to hit, avg ${o.avgHit.toFixed(0)} dmg`;
}

/** Builds the action menu shown to the player for the current actor. */
export function actionMenu(st: BattleState): MenuEntry[] {
  const c = current(st);
  const t = st.turn;
  const foes = enemiesOf(st, c).filter((f) => isConscious(f));
  const out: MenuEntry[] = [];
  const canStd = t.standard;
  const canMove = t.move || (t.standard && !t.limited);
  const canFull = t.standard && t.move && t.movedFt === 0 && !t.limited;
  const prone = has(c, 'prone');
  const wield = profileOf(c, c.wielded);

  const attacks = [...(wield ? [wield] : []), ...c.sb.naturals.slice(0, 1)].filter((p, i, xs) => xs.findIndex((q) => q.key === p.key) === i);
  /** A Charge card for a melee weapon: the one in hand, or another one drawn while charging (BAB +1). */
  const chargeEntry = (p: AttackProfile) => {
    // PF1: a restricted charge (only a standard action this turn) moves up to your speed, and can't draw.
    const restricted = t.limited && t.standard && t.move && t.movedFt === 0;
    const canCharge = (canFull || restricted) && !prone && !t.stepped;
    const drawing = p.key !== c.wielded && !p.natural && p.weaponId !== 'unarmed'; // an unarmed strike is never drawn
    out.push({
      id: `charge:${p.key}`, label: `${restricted ? 'Restricted charge' : 'Charge'} — ${p.name}${drawing ? ' (draw while charging)' : ''}`, cost: restricted ? 'standard' : 'full', available: canCharge,
      reason: prone ? 'Prone' : t.stepped ? "You took a 5-foot step: no charge in the same round" : !(canFull || restricted) ? 'Needs your whole turn' : undefined,
      pinned: drawing ? undefined : true,
      needs: 'target', weapon: p.key,
      hint: `Move up to ${c.sb.speed * (restricted ? 1 : 2)} ft (${c.sb.speed * (restricted ? 1 : 2) / 5} squares) in a straight line, at least 10 ft, then attack at +2. You take −2 AC until your next turn.${drawing ? ` Draws your ${p.name.toLowerCase()} on the way: needs BAB +1 and a charge no longer than your speed (${c.sb.speed} ft).` : ''}${c.sb.flags.pounce ? ' Pounce: full attack!' : ''}`,
      targets: foes.map((f) => {
        const plan = chargePlan(st, c, f, p);
        if (!plan.ok) return { ...previewAttack(st, c, f, p), ok: false, reason: plan.reason };
        if (restricted && plan.dist! > c.sb.speed) return { ...previewAttack(st, c, f, p), ok: false, reason: `Too far for a restricted charge (${plan.dist} ft; max ${c.sb.speed}).` };
        const drawWhy = drawing ? chargeDrawProblem(c, plan.dist!, restricted) : null;
        if (drawWhy) return { ...previewAttack(st, c, f, p), ok: false, reason: drawWhy };
        // preview from the destination square
        const ghost: BattleState = { ...st, combatants: { ...st.combatants, [c.id]: { ...c, pos: plan.dest! } } };
        const pv = previewAttack(ghost, ghost.combatants[c.id], f, p, { charge: true, full: !!c.sb.flags.pounce });
        const risk = plan.path!.flatMap((_sq, i) => threateners(st, c, i === 0 ? c.pos : plan.path![i - 1], true).map((e) => e.id));
        const uniq = [...new Set(risk)].map((id) => aooLine(st, st.combatants[id], c, true));
        return { ...pv, notes: [`${plan.dist} ft charge`, ...pv.notes], aooRisk: uniq, path: plan.path, dest: plan.dest };
      }),
    });
  };
  for (const p of attacks) {
    out.push({
      id: `attack:${p.key}`, label: `Attack — ${p.name}`, cost: 'standard', available: canStd, reason: canStd ? undefined : 'No standard action left',
      needs: 'target', weapon: p.key, hint: `One ${p.kind} attack at your best bonus. You can still move.`,
      targets: foes.map((f) => previewAttack(st, c, f, p)),
    });
    const fullCount = p.natural ? c.sb.naturals.length : iter(c.sb.bab).length + (p.kind === 'ranged' && c.sb.flags.rapidShot ? 1 : 0);
    if (fullCount > 1) {
      out.push({
        id: `full:${p.key}`, label: `Full attack — ${p.name}`, cost: 'full', available: canFull, reason: canFull ? undefined : 'Needs your whole turn (only a 5-ft step allowed)',
        needs: 'target', weapon: p.key, hint: `All your attacks (${fullCount}). No movement except a 5-ft step.`,
        targets: foes.map((f) => previewAttack(st, c, f, p, { full: true })),
      });
      // A trip, disarm or sunder in place of the first attack (PF1 Core; forum council: these three only).
      if (p.kind === 'melee' && !p.natural && p.key === c.wielded) {
        for (const m of ATTACK_MANEUVERS) {
          const name = m === 'trip' ? 'trip' : MANEUVERS[m].name.toLowerCase();
          const improved = m === 'trip' ? !!c.sb.flags.improvedTrip : c.sb.feats.includes(MANEUVERS[m].feat);
          out.push({
            id: `full:${p.key}:${m}`, label: `Full: ${name} first`, cost: 'full', group: 'maneuver',
            available: canFull, reason: canFull ? undefined : 'Needs your whole turn (only a 5-ft step allowed)', needs: 'target', weapon: p.key,
            hint: `Your first attack (best bonus) is a ${name} instead, then the other ${fullCount - 1} attack${fullCount > 2 ? 's' : ''} with your ${p.name.toLowerCase()}.${m === 'trip' ? ' Attacks on a prone foe get +4.' : ''}${improved ? ' Improved: +2, no AoO.' : ' The maneuver provokes an AoO from the target.'}`,
            targets: foes.map((f) => {
              const base = previewAttack(st, c, f, p, { full: true });
              let why: string | undefined;
              if (m === 'trip') { try { tripCheck(c, f); } catch (e) { if (!(e instanceof Illegal)) throw e; why = e.message.replace(/\.$/, ''); } }
              else {
                const tw = profileOf(f, f.wielded);
                if (!inReach(c.pos, c.sb.size, f.pos, f.sb.size, p.reach, p.reachOnly)) why = 'Out of reach';
                else if (!f.sheet || !tw || tw.natural || tw.weaponId === 'unarmed') why = 'No weapon to target';
              }
              const o = m === 'trip' ? (() => { const a = cmbFor(c, 'trip'), d = cmdFor(f, 'trip'); return { cmb: a.cmb, cmd: d.cmd, parts: a.parts, chance: Math.min(0.95, Math.max(0.05, (21 - (d.cmd - a.cmb)) / 20)) }; })() : maneuverOdds(c, f, m);
              return {
                ...base, ok: base.ok && !why, reason: base.ok ? why : base.reason,
                hit: o.chance, crit: 0, needed: Math.max(2, Math.min(20, o.cmd - o.cmb)), parts: o.parts, acParts: [], ac: o.cmd, bonus: o.cmb,
                dmg: `${name}, then ${fullCount - 1} attack${fullCount > 2 ? 's' : ''} (${base.dmg})`, expected: base.expected * (fullCount - 1) / fullCount,
                notes: [`${name[0].toUpperCase() + name.slice(1)}: CMB ${o.cmb >= 0 ? '+' : ''}${o.cmb} vs CMD ${o.cmd}`, ...base.notes],
                aooRisk: improved ? base.aooRisk : [...base.aooRisk, aooLine(st, f, c)],
              };
            }),
          });
        }
      }
    }
    const pen = p.kind === 'melee' && !p.natural ? twfPenalties(c) : null;
    if (pen && c.sb.offHand) {
      const n = iter(c.sb.bab).length + 1 + (c.sb.feats.includes('improved_two_weapon_fighting') ? 1 : 0);
      out.push({
        id: `twf:${p.key}`, label: `Full attack — two weapons`, cost: 'full', available: canFull, reason: canFull ? undefined : 'Needs your whole turn (only a 5-ft step allowed)',
        needs: 'target', weapon: p.key,
        hint: `${n} attacks: ${p.name} at ${pen[0]} and ${c.sb.offHand.name} at ${pen[1]} (half Str damage)${c.sb.feats.includes('two_weapon_fighting') ? '' : ' — Two-Weapon Fighting would ease the penalties'}.`,
        targets: foes.map((f) => ({ ...previewAttack(st, c, f, p, { full: true }), notes: [`Two-weapon penalties ${pen[0]} / ${pen[1]}`] })),
      });
    }
    if (p.kind === 'melee') chargeEntry(p);
  }

  // Trip
  const tripProf = aooProfile(c);
  if (tripProf) {
    out.push({
      id: 'trip', label: 'Trip', cost: 'standard', available: canStd, reason: canStd ? undefined : 'No standard action left', needs: 'target',
      hint: c.sb.flags.improvedTrip ? 'CMB vs CMD; Improved Trip: +2 and no AoO.' : 'CMB vs CMD. Provokes an AoO from the target. Fail by 10 and you fall prone.',
      targets: foes.map((f) => {
        const okReach = inReach(c.pos, c.sb.size, f.pos, f.sb.size, tripProf.reach, tripProf.reachOnly);
        const { cmb, parts } = cmbFor(c, 'trip');
        const { cmd } = cmdFor(f, 'trip');
        const chance = Math.min(0.95, Math.max(0.05, (21 - (cmd - cmb)) / 20));
        const notes = [`CMB ${cmb >= 0 ? '+' : ''}${cmb} vs CMD ${cmd}`];
        if (f.sb.cmdTripBonus) notes.push(`+${f.sb.cmdTripBonus} CMD vs trip`);
        return {
          targetId: f.id, targetName: f.sb.name, ok: okReach && !has(f, 'prone'), reason: !okReach ? 'Out of reach' : has(f, 'prone') ? 'Already prone' : undefined,
          hit: chance, crit: 0, needed: Math.max(2, Math.min(20, cmd - cmb)), dmg: 'Target falls prone', expected: 0, parts, acParts: [], ac: cmd, bonus: cmb,
          notes, aooRisk: c.sb.flags.improvedTrip ? [] : [aooLine(st, f, c)],
        };
      }),
    });
  }

  // Other combat maneuvers (bull rush, disarm, sunder, overrun, dirty trick, drag, reposition, steal)
  if (tripProf) {
    for (const id of Object.keys(MANEUVERS) as ManeuverId[]) {
      const m = MANEUVERS[id];
      const improved = c.sb.feats.includes(m.feat);
      const square = id === 'reposition';
      out.push({
        id: `mnv:${id}`, label: m.name, cost: 'standard', available: canStd, reason: canStd ? undefined : 'No standard action left', needs: square ? 'square' : 'target', group: 'maneuver',
        hint: `${m.desc} CMB vs CMD.${improved ? ' Improved: +2, no AoO.' : ' Provokes an AoO from the target.'}${square ? ' Pick the square to move the foe to (within your reach).' : ''}`,
        targets: square ? undefined : foes.map((f) => {
          const o = maneuverOdds(c, f, id, id === 'disarm' && (!wield || wield.weaponId === 'unarmed') ? -4 : 0);
          const adj = distanceFt(c.pos, c.sb.size, f.pos, f.sb.size) <= 5;
          const inR = inReach(c.pos, c.sb.size, f.pos, f.sb.size, tripProf.reach, tripProf.reachOnly);
          const ok = ['bullRush', 'overrun', 'drag', 'steal'].includes(id) ? adj : inR;
          const tw = profileOf(f, f.wielded);
          const why = !ok ? (['bullRush', 'overrun', 'drag', 'steal'].includes(id) ? 'Must be adjacent' : 'Out of reach')
            : (id === 'disarm' || id === 'sunder') && (!tw || tw.natural || tw.weaponId === 'unarmed') ? 'No weapon to target'
            : id === 'steal' && !(f.items ?? []).length ? 'Carries nothing loose' : undefined;
          return { targetId: f.id, targetName: f.sb.name, ok: !why, reason: why, hit: o.chance, crit: 0, needed: Math.max(2, Math.min(20, o.cmd - o.cmb)), dmg: m.desc, expected: 0, parts: o.parts, acParts: [], ac: o.cmd, bonus: o.cmb, notes: [`CMB ${o.cmb >= 0 ? '+' : ''}${o.cmb} vs CMD ${o.cmd}`], aooRisk: improved ? [] : [aooLine(st, f, c)] };
        }),
      });
    }
  }
  for (const e of c.effects.filter((x) => x.flags?.removableByMove)) {
    out.push({ id: `shake:${e.id}`, label: `Shake off: ${e.name}`, cost: 'move', available: canMove, reason: canMove ? undefined : 'No move action left', needs: 'none', hint: 'A move action ends a dirty trick.' });
  }
  for (const d of droppedNearby(c)) {
    out.push({ id: `pick:${d.kind}:${d.index}`, label: `Pick up ${d.name}`, cost: 'move', available: canMove, reason: canMove ? undefined : 'No move action left', needs: 'none', hint: 'Move action; provokes attacks of opportunity.' });
  }

  out.push({ id: 'move', label: 'Move', cost: 'move', available: canMove && !prone && !t.stepped && movementBudget(st, c) > 0, reason: prone ? 'Prone — stand up first' : t.stepped ? 'Already took a 5-ft step' : !canMove ? 'No move action left' : undefined, needs: 'square', hint: `Up to ${c.sb.speed} ft. Leaving a threatened square provokes. Pick a square on the map (⚠ marks provoking paths).` });
  out.push({ id: 'step', label: '5-foot step', cost: '5-ft', available: !t.stepped && t.movedFt === 0 && !prone, reason: t.movedFt ? 'You already moved' : t.stepped ? 'Already stepped' : prone ? 'Prone' : undefined, needs: 'square', hint: 'Move one square without provoking. Not allowed if you otherwise move this turn.' });
  // M2 / M3 (playtest 2026-12-17): two moves as one path, and Run (Core p.188)
  const twoMoves = t.move && t.standard && !t.limited && t.movedFt === 0;
  out.push({ id: 'doubleMove', label: 'Double move', cost: 'full', available: twoMoves && !prone && !t.stepped, reason: prone ? 'Prone — stand up first' : !twoMoves ? 'Needs your move and standard actions' : t.stepped ? 'Already took a 5-ft step' : undefined, needs: 'square', hint: `Move up to ${c.sb.speed * 2} ft, using your move and standard actions. Leaving a threatened square provokes (each foe gets at most one attack of opportunity for your movement this round).` });
  out.push({ id: 'run', label: 'Run', cost: 'full', available: canFull && !prone && !t.stepped && !fx(c, 'blind'), reason: !canFull ? 'Needs your whole turn' : prone ? 'Prone' : t.stepped ? 'Already took a 5-ft step' : fx(c, 'blind') ? "You can't see where you're going" : undefined, needs: 'square', hint: `Run up to ${runSpeed(c)} ft in a straight line (×${runSpeed(c) / c.sb.speed} speed; ×3 in heavy armour). No difficult terrain. You lose your Dex bonus to AC until your next turn. Leaving threatened squares provokes.` });
  out.push({ id: 'withdraw', label: 'Withdraw', cost: 'full', available: canFull && !prone, reason: !canFull ? 'Needs your whole turn' : prone ? 'Prone' : undefined, needs: 'square', hint: `Move up to ${c.sb.speed * 2} ft; leaving your starting square doesn't provoke.` });
  // Delay (Core p.203), like FFT's Wait: act after the next fighter, from now on
  const behind = delayTarget(st);
  const fresh = t.standard && t.move && t.swift && t.movedFt === 0 && !t.stepped;
  out.push({ id: `delay:${behind?.id ?? ''}`, label: behind ? `Delay: act after ${delayName(c, behind)}` : 'Delay', cost: 'free', available: !!behind && fresh, reason: !behind ? 'You already act last this round' : !fresh ? 'Only before you do anything this turn' : undefined, needs: 'none', hint: 'Take no action now and act right after them. Your place in the order stays there for the rest of the bout. Pick it again to wait longer.' });
  // Ready (Core p.203; forum council: it goes off before the foe's move goes on, and only movement can set it off)
  const readyW = wield ?? aooProfile(c);
  out.push({ id: 'ready:attack', label: c.readied ? 'Ready an attack (already readied)' : 'Ready an attack', cost: 'standard', available: canStd && !!readyW, reason: !canStd ? 'No standard action left' : !readyW ? 'No weapon in hand' : undefined, needs: 'none',
    hint: readyW ? `Hold an attack with your ${readyW.name.toLowerCase()} for the first foe who moves ${readyW.kind === 'melee' ? 'within your reach' : `within ${readyW.rangeInc} ft`}. It goes off before their move goes on; then they may finish moving. Lasts until your next turn. You can still move this turn.` : 'Needs a weapon in hand.' });
  if (c.sb.caster?.classId !== 'alchemist' && !fx(c, 'raging')) {
    const seen = new Set<string>();
    for (const k of castableSpells(c)) {
      const s = k.spell;
      if (s.who !== 'enemy' || s.area || s.cast === 'full' || seen.has(`${s.id}:${k.level}`) || k.left <= 0) continue;
      seen.add(`${s.id}:${k.level}`);
      out.push({ id: `ready:spell:${s.id}:${k.level}`, label: `Ready ${s.name}`, cost: 'standard', available: canStd, reason: canStd ? undefined : 'No standard action left', needs: 'none', group: 'spell',
        hint: `Hold ${s.name} for the first foe who moves within its range. It goes off before their move goes on. The slot is only spent if it goes off; it lapses at your next turn.` });
    }
  }
  out.push({ id: 'totalDefense', label: 'Total defense', cost: 'standard', available: canStd, reason: canStd ? undefined : 'No standard action left', needs: 'none', hint: '+4 dodge AC until your next turn. You make no attacks of opportunity.' });
  // ---- rogue tools: feint, hide, search ----
  const meleeInHand = wield?.kind === 'melee';
  const improvedFeint = c.sb.feats.includes('improved_feint');
  if (meleeInHand && wield) {
    const canFeint = improvedFeint ? canMove : canStd;
    out.push({
      id: 'feint', label: `Feint (Bluff ${c.sb.skills.bluff >= 0 ? '+' : ''}${c.sb.skills.bluff})`, cost: improvedFeint ? 'move' : 'standard', available: canFeint,
      reason: canFeint ? undefined : `No ${improvedFeint ? 'move' : 'standard'} action left`, needs: 'target',
      hint: `Bluff vs 10 + the foe's BAB + Wis (or Sense Motive). Success: they're denied Dex against your next melee attack before the end of your next turn${c.sb.sneakDice ? ' — sneak attack!' : ''}.${improvedFeint ? ' Improved Feint: a move action.' : ''}`,
      targets: foes.map((f) => {
        const ok = inReach(c.pos, c.sb.size, f.pos, f.sb.size, wield.reach, wield.reachOnly);
        const o = feintOdds(c, f);
        return { targetId: f.id, targetName: f.sb.name, ok, reason: 'Must be within your reach', hit: o.chance, crit: 0, needed: Math.max(2, Math.min(20, o.dc - c.sb.skills.bluff - o.penalty)), dmg: 'Denied Dex vs your next melee attack', expected: 0, parts: [{ label: 'Bluff', value: c.sb.skills.bluff }, ...(o.penalty ? [{ label: 'not humanoid', value: o.penalty }] : [])], acParts: [{ label: o.why, value: o.dc }], ac: o.dc, bonus: c.sb.skills.bluff + o.penalty, notes: [`DC ${o.dc}`], aooRisk: [] };
      }),
    });
  }
  if (!fx(c, 'hidden')) {
    const can = canHide(st, c);
    const sniping = !!t.attackedRanged;
    const needMove = t.movedFt === 0 && !t.stepped;
    out.push({
      id: 'hide', label: `Hide (Stealth ${c.sb.skills.stealth >= 0 ? '+' : ''}${c.sb.skills.stealth}${can.ok ? `, ${pct(hideChance(st, c, sniping ? -20 : 0))}` : ''})`, cost: needMove ? 'move' : 'free',
      available: can.ok && (!needMove || canMove) && !t.hideTried, reason: t.hideTried ? 'One attempt per turn' : can.ok ? 'No move action left' : can.reason, needs: 'none',
      hint: `Needs cover or concealment from every foe (pillars, stairs, walls, fog, smoke). Hidden: 50% miss chance against you, no AoOs, spells can't target you, and your next attack denies Dex. Leaving cover reveals you.${sniping ? ' Sniping after a ranged attack: −20.' : ''}`,
    });
  }
  if (foes.some((f) => fx(f, 'hidden'))) {
    out.push({ id: 'search', label: `Search (Perception ${c.sb.skills.perception >= 0 ? '+' : ''}${c.sb.skills.perception})`, cost: 'move', available: canMove, reason: canMove ? undefined : 'No move action left', needs: 'none', hint: 'Perception vs each hidden foe\'s Stealth result (−1 per 10 ft). Found foes are revealed.' });
  }
  // ---- the arena edge (forum rule) ----
  const cage = cageSquares(arenaOf(st));
  const edgeNext = [-1, 0, 1].flatMap((dx) => [-1, 0, 1].map((dy) => ({ x: c.pos.x + dx, y: c.pos.y + dy }))).find((p) => cage.has(`${p.x},${p.y}`));
  if (edgeNext && !cage.has(`${c.pos.x},${c.pos.y}`)) {
    out.push({ id: `edge:${edgeNext.x},${edgeNext.y}`, label: '⚠ Cross the arena edge (death-ward cage)', cost: 'move', available: canMove, needs: 'none', reason: canMove ? undefined : 'No move action left',
      hint: '☠ Forum rule: crossing the cage dispels all your magic and deals 100 damage — and 100 more every round you stay. Almost certainly fatal. Being pushed into it just stops you like a wall.' });
  }
  // ---- barbarian rage ----
  if (c.sheet?.classId === 'barbarian') {
    const myTurn = st.order[st.turnIdx] === c.id;
    if (fx(c, 'raging')) {
      out.push({ id: 'rage:off', label: `End rage (${c.rageLeft ?? 0} rounds left)`, cost: 'free', available: myTurn, needs: 'none', hint: 'Stop raging (free action). You will be fatigued for twice the rounds you raged.' });
    } else {
      const fatigued = c.effects.some((e) => e.id === 'fatigued');
      const left = c.rageLeft ?? 0;
      out.push({ id: 'rage:on', label: `🪓 Rage (${left} rounds left)`, cost: 'free', available: myTurn && left > 0 && !fatigued, needs: 'none',
        reason: fatigued ? 'Fatigued — rest first' : left <= 0 ? 'No rage left today' : myTurn ? undefined : 'Only on your turn',
        hint: '+4 Str, +4 Con, +2 Will, −2 AC. No spells while raging. Afterwards you are fatigued (−2 Str/Dex, no charging).' });
    }
  }
  // ---- bardic performance ----
  if (hasPerformance(c.sheet)) {
    const myTurn = st.order[st.turnIdx] === c.id;
    const left = c.perfLeft ?? 0, running = performanceOf(c);
    const lvl = c.sheet!.level, dc = performanceDC(lvl, c.sb.mod.cha);
    const base = (p: (typeof PERFORMANCES)[keyof typeof PERFORMANCES], n = 0) => p.desc.replace('+1 competence', `+${n} competence`).replace('+1 morale', `+${n} morale`) + ` Costs 1 round of bardic performance per round, including this one; keeping it going is free.${running ? ' Starting it ends your current performance.' : ''}`;
    const noRounds = left <= 0 ? 'No performance left today' : canStd ? undefined : 'No standard action left';
    const tp = (o: Combatant, ok: boolean, reason: string | undefined, hit: number, notes: string[]): TargetPreview => ({ targetId: o.id, targetName: o.sb.name, ok, reason, hit, crit: 0, needed: 0, dmg: '', expected: 0, parts: [], acParts: [], ac: 0, bonus: 0, notes, aooRisk: [] });
    for (const p of STARTABLE(lvl)) {
      if (p.id === running) continue;
      const n = p.id === 'inspire_courage' ? inspireCourageBonus(lvl) : 0;
      if (p.id === 'fascinate') {
        const foes = Object.values(st.combatants).filter((o) => hostile(c, o) && !isDead(o));
        out.push({ id: 'perf:fascinate', label: `🎵 Fascinate (${left} rounds left)`, cost: 'standard', available: canStd && left > 0, needs: 'target', group: 'spell', reason: noRounds,
          hint: `${base(p)} Will DC ${dc}, up to ${fascinateTargets(lvl)} target${fascinateTargets(lvl) === 1 ? '' : 's'} (the others are the nearest foes that qualify).`,
          targets: foes.map((o) => { const why = fascinateBlock(st, c, o); return tp(o, !why, why, why ? 0 : 1 - saveChance(o, 'will', dc, { school: 'enchantment', performance: true }), [`Will DC ${dc}`]); }) });
        continue;
      }
      if (p.id === 'inspire_competence') {
        const allies = Object.values(st.combatants).filter((o) => o.id !== c.id && !hostile(c, o) && !isDead(o) && !o.companionOf);
        // No ally standing within 30 ft: leave the four cards out instead of showing them greyed.
        if (!allies.some((o) => isConscious(o) && distanceFt(c.pos, c.sb.size, o.pos, o.sb.size) <= p.range)) continue;
        for (const sk of COMPETENCE_SKILLS) {
          out.push({ id: `perf:inspire_competence:${sk}`, label: `🎵 Inspire Competence: ${sk === 'senseMotive' ? 'Sense Motive' : sk[0].toUpperCase() + sk.slice(1)} (${left} rounds left)`, cost: 'standard', available: canStd && left > 0, needs: 'target', reason: noRounds,
            hint: `${base(p)} +${inspireCompetenceBonus(lvl)} competence on this skill for one ally within 30 ft.`,
            targets: allies.map((o) => { const far = distanceFt(c.pos, c.sb.size, o.pos, o.sb.size) > p.range; return tp(o, !far && isConscious(o), far ? 'Beyond 30 ft' : isConscious(o) ? undefined : 'Not standing', 1, [`+${inspireCompetenceBonus(lvl)} ${sk}`]); }) });
        }
        continue;
      }
      out.push({ id: `perf:${p.id}`, label: `🎵 ${p.name} (${left} rounds left)`, cost: 'standard', available: canStd && left > 0, needs: 'none', reason: noRounds, hint: base(p, n) });
    }
    if (lvl >= PERFORMANCES.suggestion.minLevel) {
      const fasc = Object.values(st.combatants).filter((o) => o.effects.some((e) => e.id === `fasc_${c.id}`));
      const ok = running === 'fascinate' && fasc.length > 0 && canStd;
      for (const sg of Object.values(SUGGESTIONS)) out.push({ id: `sug:${sg.id}`, label: `🎵 Suggestion: ${sg.name}`, cost: 'standard', available: ok, group: 'spell', needs: 'target',
        reason: running !== 'fascinate' ? 'Needs Fascinate running' : !fasc.length ? 'Nobody is fascinated' : canStd ? undefined : 'No standard action left',
        hint: `${PERFORMANCES.suggestion.desc} ${sg.desc} Will DC ${dc}. Costs no performance round.`,
        targets: fasc.map((o) => { const dumb = o.sb.mod.int <= -4; return tp(o, !dumb, dumb ? "Can't understand you (Int 2 or less)" : undefined, dumb ? 0 : 1 - saveChance(o, 'will', dc, { spell: true, school: 'enchantment', language: true, performance: true }), [sg.desc]); }) });
    }
    if (running) out.push({ id: 'perf:end', label: `End ${PERFORMANCES[running].name} (${left} rounds left)`, cost: 'free', available: myTurn, needs: 'none', hint: 'Stop performing (free action) to save rounds for later.' });
  }
  // ---- Archaeologist's luck ----
  if (isArchaeologist(c.sheet)) {
    const myTurn = st.order[st.turnIdx] === c.id;
    const left = c.perfLeft ?? 0, n = luckBonus(c.sheet!);
    if (luckOn(c)) out.push({ id: 'luck:off', label: `End Archaeologist's luck (${left} rounds left)`, cost: 'free', available: myTurn, needs: 'none', hint: 'Stop the luck (free action) to save rounds for later.' });
    else out.push({ id: 'luck:on', label: `🍀 Archaeologist's luck (${left} rounds left)`, cost: 'swift', available: myTurn && t.swift && left > 0, needs: 'none',
      reason: left <= 0 ? 'No luck left today' : !t.swift ? 'No swift action left' : myTurn ? undefined : 'Only on your turn',
      hint: `+${n} luck on attack rolls, saves, skill checks and weapon damage. One round a day per round, including this one; keeping it going is free.` });
  }
  // ---- racial spell-like abilities ----
  for (const [id, left] of Object.entries(c.sla ?? {})) {
    const s = SPELLS[id];
    if (!s) continue;
    out.push({ id: `sla:${id}`, label: `${s.name} (racial, ${left}/day)`, cost: 'standard', available: canStd && left > 0, reason: left <= 0 ? 'Used today' : canStd ? undefined : 'No standard action left', needs: 'none', group: 'spell', hint: `Spell-like ability on yourself: ${s.desc} Provokes like casting.` });
  }
  // ---- ranger: hunter's bond (companions) ----
  if (c.sheet?.classId === 'ranger' && c.sheet.level >= 4) {
    const allies = Object.values(st.combatants).filter((o) => o.id !== c.id && !hostile(c, o) && isConscious(o) && distanceFt(c.pos, c.sb.size, o.pos, o.sb.size) <= 30);
    if (allies.length) {
      out.push({ id: 'bond', label: "Hunter's bond (mark a favored enemy)", cost: 'move', available: canMove, reason: canMove ? undefined : 'No move action left', needs: 'target',
        hint: `Allies within 30 ft get half your favored enemy bonus to attack and damage against the marked foe for ${Math.max(1, c.sb.mod.wis)} rounds.`,
        targets: foes.map((f) => {
          const fb = favoredBonus(c.sheet, creatureTypes(f.sheet, f.monster));
          return { targetId: f.id, targetName: f.sb.name, ok: fb > 0, reason: fb > 0 ? undefined : 'Not one of your favored enemies', hit: 1, crit: 0, needed: 0, dmg: '', expected: 0, parts: [], acParts: [], ac: 0, bonus: 0, notes: fb > 0 ? [`Allies: +${Math.max(1, Math.floor(fb / 2))} vs this foe`] : [], aooRisk: [] };
        }),
      });
    }
  }
  // ---- swashbuckler deeds ----
  if (c.sheet?.classId === 'swashbuckler' && c.sheet.level >= 3 && !c.effects.some((e) => e.id === 'precise_double')) {
    const ok = (c.panache ?? 0) >= 2 && st.turn.swift;
    out.push({ id: 'swash:double', label: `Precise strike ×2 (1 panache; ${c.panache ?? 0} left)`, cost: 'swift', available: ok, needs: 'none',
      reason: (c.panache ?? 0) < 2 ? 'Needs 2 panache (keep 1 for precise strike)' : st.turn.swift ? undefined : 'No swift action left',
      hint: `Your next hit this turn adds +${c.sheet.level * 2} precision damage instead of +${c.sheet.level}.` });
  }
  // ---- oracle revelations used in battle ----
  if (hasRevelation(c.sheet, 'ice_armor') && !c.effects.some((e) => e.id === 'ice_armor')) {
    out.push({ id: 'rev:ice_armor', label: 'Ice Armor (revelation)', cost: 'standard', available: canStd, reason: canStd ? undefined : 'No standard action left', needs: 'none', group: 'spell',
      hint: 'Conjure armor of ice: +4 armor bonus to AC for hours (the better of it and your worn armor counts).' });
  }
  // ---- monk: flurry of blows, Stunning Fist, ki ----
  const brawler = c.sheet?.classId === 'brawler';
  if (c.sheet?.classId === 'monk' || (brawler && c.sheet!.level >= 2)) {
    const fist = c.sb.weapons.find((w) => w.key === c.wielded && w.kind === 'melee') ?? c.sb.weapons.find((w) => w.weaponId === 'unarmed');
    const ki = c.ki ?? 0;
    for (const withKi of ki > 0 ? [false, true] : [false]) {
      const offs = flurryOffsets(c, withKi);
      out.push({
        id: `flurry:${withKi ? 'ki' : 'plain'}`, label: `${brawler ? "Brawler's flurry" : 'Flurry of blows'}${withKi ? ' + ki attack' : ''} (${offs.length} attacks)`, cost: 'full', available: canFull, reason: canFull ? undefined : 'Needs your full round', needs: 'target',
        hint: brawler ? `${offs.length} attacks with ${fist?.name.toLowerCase()} — like Two-Weapon Fighting with your fists: every attack at −2, full Strength damage on each.` : `${offs.length} attacks with ${fist?.name.toLowerCase()} at your monk level −2${withKi ? ' (1 ki point buys the extra attack)' : ''}, full Strength damage on each. You may 5-ft step first.`,
        targets: foes.map((f) => {
          const ok = canFlurry(c, f, fist);
          const ctx = fist ? attackContext(st, c, f, fist, { offset: offs[0] }) : null;
          const odds = ctx?.ok ? attackOdds(ctx, fist!, c.sb.sneakDice) : null;
          return { targetId: f.id, targetName: f.sb.name, ok: ok.ok, reason: ok.reason, hit: odds?.pHit ?? 0, crit: odds?.pCrit ?? 0, needed: odds?.needed ?? 0, dmg: fist ? `${fmtDice(fist.dmg)} ×${offs.length}` : '',
            expected: (odds?.expected ?? 0) * offs.length, parts: ctx?.parts ?? [], acParts: ctx?.acParts ?? [], ac: ctx?.ac ?? 0, bonus: ctx?.bonus ?? 0,
            notes: [`Attacks: ${offs.map((o) => sgnP((ctx?.bonus ?? 0) - offs[0] + o)).join(' / ')}`], aooRisk: [] };
        }),
      });
    }
    if ((c.stunsLeft ?? 0) > 0 && !c.effects.some((e) => e.id === 'stunning_ready')) {
      out.push({ id: 'stun:ready', label: `Stunning Fist (${c.stunsLeft} left)`, cost: 'free', available: true, needs: 'none',
        hint: `Declare before your next unarmed attack: if it hits, the foe must make a Fort save (DC ${stunDC(c)}) or be stunned for 1 round (can't act, drops its guard). A miss wastes the use.` });
    }
    if ((c.knockoutsLeft ?? 0) > 0 && !c.effects.some((e) => e.id === 'knockout_ready')) {
      out.push({ id: 'ko:ready', label: 'Knockout punch (1/day)', cost: 'free', available: true, needs: 'none',
        hint: `Declare before your next attack: if it hits and deals damage, the foe makes a Fort save (DC ${knockoutDC(c)}) or falls unconscious for 1d6 rounds (it can try to wake each turn). A miss wastes it.` });
    }
    if (ki > 0 && !c.effects.some((e) => e.id === 'ki_dodge')) {
      out.push({ id: 'ki:dodge', label: `Ki: +4 dodge AC (${ki} ki)`, cost: 'swift', available: st.turn.swift, reason: st.turn.swift ? undefined : 'No swift action left', needs: 'none', hint: 'Spend 1 ki point: +4 dodge bonus to AC until your next turn.' });
    }
  }
  // ---- brawler: martial flexibility; mutagenic mauler: mutagen ----
  if (brawler && (c.flexLeft ?? 0) > 0) {
    const sheet = c.sheet!;
    for (const id of FLEX_FEATS) {
      const def = FEATS[id];
      if (!def || c.sb.feats.includes(id)) continue;
      const ok = meetsPrereq(def, { abilities: c.sb.abilities, bab: c.sb.bab, feats: c.sb.feats, fighterLevel: 0, level: sheet.level, classId: sheet.classId });
      if (!ok) continue;
      const swift = sheet.level >= 6 && st.turn.swift;
      out.push({ id: `flex:${id}`, label: `Martial flexibility: ${def.name} (${c.flexLeft} left)`, cost: swift ? 'swift' : 'move', available: swift || canMove, reason: swift || canMove ? undefined : 'No move action left', needs: 'none', group: 'maneuver',
        hint: `Borrow ${def.name} for 1 minute${swift ? ' (a swift action from 6th level)' : ''}: ${def.desc}` });
    }
  }
  if (brawler && hasMutagen(c.sheet) && !c.mutagenUsed) {
    const stat = c.sheet!.mutagen ?? 'str';
    out.push({ id: 'mutagen', label: `Drink mutagen (+4 ${stat.toUpperCase()})`, cost: 'standard', available: canStd, reason: canStd ? undefined : 'No standard action left', needs: 'none', group: 'item',
      hint: `+4 ${stat.toUpperCase()}, −2 ${MUTAGEN_PENALTY[stat].toUpperCase()}, +2 natural armor${c.sheet!.level >= 4 ? ', +10 ft speed (beastmorph)' : ''}${c.sheet!.level >= 6 ? ', +2 melee damage' : ''}. Once per day.` });
  }
  // ---- magus: arcane pool, spell combat, spell recall ----
  if (c.sheet?.classId === 'magus') {
    const pool = c.arcanePool ?? 0;
    const lvl = c.sheet.level;
    const enhanced = c.effects.some((e) => e.id === 'arcane_enhance');
    if (!enhanced) out.push({ id: 'arcane:enhance', label: `Arcane pool: +${lvl >= 5 ? 2 : 1} weapon (${pool} left)`, cost: 'swift', available: pool > 0 && st.turn.swift, reason: pool <= 0 ? 'Arcane pool empty' : st.turn.swift ? undefined : 'No swift action left', needs: 'none', group: 'spell',
      hint: `Spend 1 pool point: your melee weapon gains +${lvl >= 5 ? 2 : 1} enhancement (attack and damage) for 1 minute, stacking with its own bonus up to +5.` });
    const melee = c.sb.weapons.find((w) => w.key === c.wielded && w.kind === 'melee' && w.weaponId !== 'unarmed') ?? c.sb.weapons.find((w) => w.kind === 'melee' && w.weaponId !== 'unarmed');
    for (const k of castableSpells(c)) {
      if (k.left <= 0 || k.spell.cast !== 'standard' || (k.spell.area && k.spell.area.origin === 'point')) continue;
      const s = k.spell;
      const strike = s.attack === 'meleeTouch' && lvl >= 2;
      out.push({
        id: `sc:${s.id}:${k.level}`, label: `Spell combat: ${k.meta ? `${METAMAGIC[k.meta].name} ` : ''}${s.name}${k.level ? ` · L${k.level}` : ''}`, cost: 'full', available: canFull && !!melee, reason: !melee ? 'Needs a melee weapon' : canFull ? undefined : 'Needs your full round', needs: 'target', group: 'spell',
        hint: `Cast ${s.name}${strike ? ' and deliver it through your blade (spellstrike: a free weapon attack; the spell rides the hit)' : ''}, then make all your attacks — every attack at −2. Needs a one-handed weapon and a free hand.${threateners(st, c, c.pos, false).length && c.toggles.castDefensively ? ' Casting is done defensively (concentration).' : ''}`,
        targets: foes.map((f) => {
          const ok = melee ? canSpellCombat(st, c, f, melee, s.id, k.level) : { ok: false, reason: 'Needs a melee weapon' };
          const ctx = melee ? attackContext(st, c, f, melee, { offset: -2 }) : null;
          const odds = ctx?.ok ? attackOdds(ctx, melee!, c.sb.sneakDice) : null;
          return { targetId: f.id, targetName: f.sb.name, ok: ok.ok, reason: ok.reason, hit: odds?.pHit ?? 0, crit: odds?.pCrit ?? 0, needed: odds?.needed ?? 0,
            dmg: melee ? `${fmtDice(melee.dmg)}${strike && s.effect.kind === 'damage' ? ` + ${s.effect.dice(casterLevel(c), capUp(k.meta))} ${s.effect.energy}` : ''}` : '', expected: odds?.expected ?? 0,
            parts: ctx?.parts ?? [], acParts: ctx?.acParts ?? [], ac: ctx?.ac ?? 0, bonus: ctx?.bonus ?? 0, notes: [`${melee?.name} at −2${strike ? `, plus ${s.name} by spellstrike` : `, plus ${s.name}`}`], aooRisk: [] };
        }),
      });
    }
    if (lvl >= 4) {
      const usedSlots = [...new Map(c.slots.filter((x) => x.used && x.level > 0).map((x) => [`${x.spell}:${x.level}`, x])).values()];
      for (const sl of usedSlots) {
        out.push({ id: `recall:${sl.spell}:${sl.level}`, label: `Spell recall: ${SPELLS[sl.spell]?.name} (${sl.level} pool)`, cost: 'swift', available: pool >= sl.level && st.turn.swift, reason: pool < sl.level ? 'Not enough pool points' : st.turn.swift ? undefined : 'No swift action left', needs: 'none', group: 'spell',
          hint: `Spend ${sl.level} arcane pool point${sl.level > 1 ? 's' : ''} to prepare ${SPELLS[sl.spell]?.name} again.` });
      }
    }
  }
  // ---- alchemist: bombs and mutagen ----
  if (c.sheet?.classId === 'alchemist') {
    const can = canBomb(st, c);
    const p = bombProfile(c);
    const dc = bombSaveDC(c), splash = bombSplash(c);
    for (const v of bombVariants(c.sheet)) {
      const extra = v === 'acid' ? ' acid, +1d6 acid next round' : v === 'smoke' ? ' fire, plus a 10-ft smoke cloud' : v === 'stink' ? ' fire, plus a 10-ft stinking cloud' : v === 'tanglefoot' ? ` fire; Reflex DC ${dc} or glued` : ' fire';
      out.push({
        id: `bomb:${v}`, label: `${VARIANT_LABEL[v]} (${c.bombsLeft ?? 0} left)`, cost: 'standard', available: can.ok, reason: can.reason, needs: 'target', group: 'item',
        hint: `Ranged touch, 20-ft increments. ${fmtDice(p.dmg)}${extra}; splash ${splash} to everyone within 5 ft (Reflex DC ${dc} half). A miss still lands nearby. Provokes if threatened.`,
        targets: foes.map((f) => {
          const ctx = attackContext(st, c, f, p, { touch: true });
          const odds = ctx.ok ? attackOdds(ctx, p, 0) : null;
          const bv = bombValue(st, c, f, v);
          const friends = ctx.ok ? splashVictims(st, c, [f.pos], f).filter((o) => !hostile(c, o)).map((o) => o.sb.name) : [];
          return { targetId: f.id, targetName: f.sb.name, ok: ctx.ok, reason: ctx.reason, hit: odds?.pHit ?? 0, crit: odds?.pCrit ?? 0, needed: odds?.needed ?? 0,
            dmg: `${fmtDice(p.dmg)}${extra}`, expected: bv.expected, parts: ctx.parts, acParts: ctx.acParts, ac: ctx.ac, bonus: ctx.bonus,
            notes: friends.length ? [`⚠ Splash would also hit ${friends.join(', ')}.`] : [], aooRisk: ctx.provokes ? threateners(st, c, c.pos, false).map((e) => aooLine(st, e, c)) : [] };
        }),
      });
    }
    if (!c.mutagenUsed) {
      const stat = c.sheet.mutagen ?? 'str';
      out.push({ id: 'mutagen', label: `Drink mutagen (+4 ${stat.toUpperCase()})`, cost: 'standard', available: canStd, reason: canStd ? undefined : 'No standard action left', needs: 'none', group: 'item',
        hint: `+4 ${stat.toUpperCase()}, −2 ${MUTAGEN_PENALTY[stat].toUpperCase()}, +2 natural armor for 10 minutes per level. Once per day.${threateners(st, c, c.pos, false).length ? ' ⚠ Drinking provokes.' : ''}` });
    }
  }
  // ---- consumables ----
  for (const id of [...new Set(c.items ?? [])]) {
    const it = CONSUMABLES[id];
    if (!it) continue;
    const n = (c.items ?? []).filter((x) => x === id).length;
    const label = it.kind === 'wand' ? `${it.name} (${n} charge${n === 1 ? '' : 's'})` : `${it.name}${n > 1 ? ` ×${n}` : ''}`;
    if (it.kind === 'thrown') {
      const p = thrownProfile(c, it);
      out.push({
        id: `item:${id}`, label, cost: 'standard', available: canStd, reason: canStd ? undefined : 'No standard action left', needs: 'target', group: 'item', hint: it.desc,
        targets: foes.map((f) => {
          const ctx = attackContext(st, c, f, p, { touch: true });
          const odds = ctx.ok ? attackOdds(ctx, p, 0) : null;
          return { targetId: f.id, targetName: f.sb.name, ok: ctx.ok, reason: ctx.reason, hit: odds?.pHit ?? 0, crit: 0, needed: odds?.needed ?? 0, dmg: it.effect === 'fire' ? '1d6 fire + 1d6 next round' : 'Entangled 2d4 rounds; Ref 15 or stuck', expected: 0, parts: ctx.parts, acParts: ctx.acParts, ac: ctx.ac, bonus: ctx.bonus, notes: [it.desc], aooRisk: ctx.provokes ? threateners(st, c, c.pos, false).map((e) => aooLine(st, e, c)) : [] };
        }),
      });
    } else if (it.kind === 'scroll' || it.kind === 'wand') {
      const s = SPELLS[it.spell];
      const read = spellItemRoute(c, it);
      const self = !s || s.who === 'self' || s.range === 'personal';
      const notes = [read.umd ? `Use Magic Device +${read.umd.bonus} vs DC ${read.umd.dc}${read.umd.abilityDc ? `, then DC ${read.umd.abilityDc} for the casting ability` : ''} (${Math.round(scrollChance(c, it) * 100)}%); a failure uses nothing up` : it.kind === 'wand' ? `Caster level ${it.cl}` : `Caster level ${it.cl}${casterLevel(c) < it.cl ? ` (above yours: caster level check DC ${it.cl + 1})` : ''}`,
        threateners(st, c, c.pos, false).length ? (c.toggles.castDefensively ? `read defensively (DC ${defensiveDC(it.level)})` : '⚠ reading provokes an AoO') : ''].filter(Boolean);
      const entry: MenuEntry = { id: `item:${id}`, label: it.kind === 'wand' ? `Use ${label.replace(/^Wand/, 'wand')}` : `Read ${label.replace(/^Scroll/, 'scroll')}`, cost: s?.cast === 'full' ? 'full' : 'standard',
        available: canStd && read.ok, reason: !read.ok ? read.reason : canStd ? undefined : 'No standard action left', needs: self ? 'none' : 'target', group: 'item',
        hint: `${it.desc} — ${notes.join(' · ')}` };
      if (!self && s) {
        const cands = Object.values(st.combatants).filter((o) => !isDead(o) && !(o.dormantUntilRound && st.round < o.dormantUntilRound) && (s.who === 'enemy' ? hostile(c, o) : s.who === 'ally' ? !hostile(c, o) : true));
        entry.targets = cands.map((o) => { const plan = planSpell(st, c, s.id, o.id); return { targetId: o.id, targetName: o.id === c.id ? `${o.sb.name} (you)` : o.sb.name, ok: plan.ok, reason: plan.reason, hit: 1, crit: 0, needed: 0, dmg: '', expected: 0, parts: [], acParts: [], ac: 0, bonus: 0, notes, aooRisk: [] }; });
      }
      out.push(entry);
    } else {
      out.push({ id: `item:${id}`, label, cost: 'standard', available: canStd, reason: canStd ? undefined : 'No standard action left', needs: 'none', group: 'item', hint: `${it.desc}${it.kind === 'potion' && threateners(st, c, c.pos, false).length ? ' ⚠ Drinking provokes.' : ''}` });
    }
  }
  const sleepers = Object.values(st.combatants).filter((o) => o.id !== c.id && !hostile(c, o) && canBeWoken(o) && distanceFt(c.pos, c.sb.size, o.pos, o.sb.size) <= 5);
  if (sleepers.length) {
    out.push({
      id: 'wake', label: 'Wake ally', cost: 'standard', available: canStd, reason: canStd ? undefined : 'No standard action left', needs: 'target',
      hint: 'Shake or slap a magically sleeping ally awake (standard action).',
      targets: sleepers.map((o) => ({ targetId: o.id, targetName: o.sb.name, ok: true, hit: 1, crit: 0, needed: 0, dmg: '', expected: 0, parts: [], acParts: [], ac: 0, bonus: 0, notes: ['Ends the sleep effect.'], aooRisk: [] })),
    });
  }
  if (prone) out.push({ id: 'standUp', label: 'Stand up', cost: 'move', available: canMove, needs: 'none', hint: 'Move action. Provokes attacks of opportunity.', reason: canMove ? undefined : 'No move action left' });
  for (const w of c.sb.weapons) if (w.kind === 'melee' && w.key !== c.wielded && !w.natural) chargeEntry(w);
  const how = drawCost(c, t);
  for (const w of c.sb.weapons) {
    if (w.key === c.wielded) continue;
    const free = how === 'withMove';
    const ok = free || canMove;
    out.push({
      id: `draw:${w.key}`, label: `Draw ${w.name}${free ? ' (free with your move)' : ''}`, cost: free ? 'free' : 'move', available: ok, reason: ok ? undefined : 'No move action left', needs: 'none',
      hint: free ? `You moved with your move action, so with base attack bonus +1 the draw goes with it: free.`
        : how === 'moveThenWalk' ? `Switch to your ${w.name.toLowerCase()} (${w.kind}). Move action, but with base attack bonus +1 you can still move with that same move action afterwards.`
        : `Switch to your ${w.name.toLowerCase()} (${w.kind}). Move action.${c.sb.bab < 1 ? ' (With base attack bonus +1 you could draw while moving.)' : ''}`,
    });
  }
  // Drop what's in your hands: free action, no AoO (PF1 Actions in Combat). Handy before charging with another weapon.
  const held = c.sb.weapons.find((w) => w.key === c.wielded && /^w\d+$/.test(w.key));
  if (held && c.sheet) out.push({ id: `drop:${held.key}`, label: `Drop ${held.name}`, cost: 'free', available: true, needs: 'none', hint: `Free action, no attack of opportunity. It falls in your square; picking it up later is a move action that provokes. Then draw another weapon, or charge and draw it on the way (BAB +1, charge ≤ your speed).` });
  const web = c.effects.find((e) => e.id === 'webbed');
  if (web && !c.grapple) {
    const z = (st.zones ?? []).find((x) => x.kind === 'web' && x.name === web.source);
    const bonus = Math.max(c.sb.cmb, c.sb.mod.dex), dc = z?.dc ?? 15;
    out.push({ id: 'escape', label: `Break free of the web (${pct(Math.min(0.95, Math.max(0.05, (21 - (dc - bonus)) / 20)))})`, cost: 'standard', available: canStd, needs: 'none', hint: `CMB (or Dex for Escape Artist) +${bonus} vs DC ${dc}. Until then you can't move; −2 attack, −4 Dex.` });
  }
  // ---- grapple ----
  if (c.grapple) {
    const other = st.combatants[c.grapple.with];
    const { cmb } = cmbFor(c, 'grapple');
    const { cmd } = cmdFor(other, 'grapple');
    const chance = (bonus: number) => Math.min(0.95, Math.max(0.05, (21 - (cmd - cmb - bonus)) / 20));
    if (c.grapple.role === 'grappler') {
      out.push({ id: 'grapple:damage', label: `Grapple: damage (${pct(chance(5))})`, cost: 'standard', available: canStd, needs: 'none', hint: `Maintain the grapple (CMB ${cmb}+5 vs CMD ${cmd}) and deal unarmed/natural/light-weapon damage${c.monster?.flags?.rake ? ', then rake' : ''}. Failure ends the grapple.` });
      out.push({ id: 'grapple:pin', label: `Grapple: pin (${pct(chance(5))})`, cost: 'standard', available: canStd && !other.grapple?.pinned, needs: 'none', hint: 'Maintain and pin: the target loses its Dex bonus, takes −4 AC and can only try to escape.' });
      out.push({ id: 'grapple:release', label: 'Release grapple', cost: 'free', available: true, needs: 'none', hint: 'Let go (free action).' });
    } else {
      out.push({ id: 'escape', label: `Escape grapple (${pct(chance(0))})`, cost: 'standard', available: canStd, needs: 'none', hint: `CMB ${cmb} vs ${other.sb.name}'s CMD ${cmd}. One success frees you, even from a pin (FAQ ruling the arena used).` });
    }
  } else {
    const reach = c.sb.size === 'large' ? 10 : 5;
    out.push({
      id: 'grapple', label: 'Grapple', cost: 'standard', available: canStd, needs: 'target', reason: canStd ? undefined : 'No standard action left',
      hint: c.sb.feats.includes('improved_grapple') ? 'CMB vs CMD; Improved Grapple: +2 and no AoO.' : 'CMB vs CMD. Provokes an AoO from the target; −4 without two free hands.',
      targets: foes.map((f) => {
        const ok = distanceFt(c.pos, c.sb.size, f.pos, f.sb.size) <= reach && !f.grapple;
        const { cmb, parts } = cmbFor(c, 'grapple');
        const { cmd } = cmdFor(f, 'grapple');
        const ch = Math.min(0.95, Math.max(0.05, (21 - (cmd - cmb)) / 20));
        return { targetId: f.id, targetName: f.sb.name, ok, reason: f.grapple ? 'Already in a grapple' : 'Must be adjacent', hit: ch, crit: 0, needed: Math.max(2, Math.min(20, cmd - cmb)), dmg: 'Both become grappled', expected: 0, parts, acParts: [], ac: cmd, bonus: cmb, notes: [`CMB ${cmb >= 0 ? '+' : ''}${cmb} vs CMD ${cmd}`], aooRisk: c.sb.feats.includes('improved_grapple') ? [] : [aooLine(st, f, c)] };
      }),
    });
  }

  // ---- spells ----
  const threatened = threateners(st, c, c.pos, false).length > 0;
  const spellEntry = (k: ReturnType<typeof castableSpells>[number], bonded = false): MenuEntry => {
    const s = k.spell;
    const full = s.cast === 'full';
    const avail = (full ? canFull : canStd) && k.left > 0;
    const isArea = !!s.area && (s.area.origin === 'point' || s.area.shape !== 'burst');
    const extract = c.sb.caster?.classId === 'alchemist';
    const selfOnly = s.who === 'self' || s.range === 'personal' || extract;
    const conc = concentrationBonus(c);
    const defChance = Math.min(1, Math.max(0, (21 - (defensiveDC(k.level) - conc)) / 20));
    const notes: string[] = [];
    if (s.save) notes.push(`${s.save.type === 'ref' ? 'Reflex' : s.save.type === 'fort' ? 'Fort' : 'Will'} DC ${spellDC(c, baseLevelOf(c, s.id, k.level), s.school)} ${s.save.on}`);
    if (k.meta) notes.push(`${METAMAGIC[k.meta].name} (Intensified Spell): damage dice for up to 5 more caster levels, in a level-${k.level} slot`);
    if (s.duration) notes.push(`${durationRounds(s, casterLevel(c))} rounds`);
    if (extract) notes.push(threatened && !c.grapple ? '⚠ drinking provokes an AoO' : 'extract: affects only you, no concentration');
    else if (threatened) notes.push(c.toggles.castDefensively ? `cast defensively: ${pct(defChance)} (DC ${defensiveDC(k.level)})` : '⚠ provokes AoO (cast defensively is off)');
    if (bonded) notes.unshift('Arcane bond: once a bout, from your spellbook, no prepared slot');
    else if (c.bondKey && !bondInHand(c) && k.level > 0) notes.push(`⚠ bonded object not in hand: concentration DC ${20 + k.level} or the spell is lost`);
    const entry: MenuEntry = {
      id: `cast:${s.id}:${k.level}${bonded ? ':bonded' : ''}`,
      label: bonded ? `${s.name} · L${k.level} (bonded object)` : `${k.meta ? `${METAMAGIC[k.meta].name} ` : ''}${s.name}${extract ? ' extract' : ''}${k.level === 0 ? '' : ` · L${k.level}`}${k.atWill ? '' : ` (${k.left})`}`,
      cost: full ? 'full' : 'standard',
      available: avail,
      reason: k.left <= 0 ? 'No slots left' : full && !canFull ? 'Full-round to cast' : !canStd ? 'No standard action left' : undefined,
      needs: isArea ? 'square' : selfOnly || (s.area && s.area.origin === 'caster' && s.area.shape === 'burst') ? 'none' : 'target',
      hint: `${s.desc}${notes.length ? ` — ${notes.join(' · ')}` : ''}`,
      group: 'spell',
    };
    if (entry.needs === 'target') {
      const cands = Object.values(st.combatants).filter((o) => !isDead(o) && !(o.dormantUntilRound && st.round < o.dormantUntilRound) &&
        (s.who === 'enemy' ? hostile(c, o) : s.who === 'ally' ? !hostile(c, o) : true));
      entry.targets = cands.map((o) => spellTargetPreview(st, c, s.id, k.level, o, notes));
    }
    return entry;
  };
  for (const k of castableSpells(c)) out.push(spellEntry(k));
  for (const k of bondSpells(c)) out.push(spellEntry(k, true));
  const ch = channelInfo(c);
  if (ch) {
    out.push({
      id: 'channel', label: `Channel ${ch.kind} energy (${c.channelLeft})`, cost: 'standard', available: canStd && c.channelLeft > 0,
      reason: c.channelLeft <= 0 ? 'No uses left' : !canStd ? 'No standard action left' : undefined, needs: 'none', group: 'spell',
      hint: (ch.kind === 'positive'
        ? `Heals ${ch.dice} to every living creature within 30 ft — enemies included`
        : `${ch.dice} negative energy to every other living creature within 30 ft — allies too. Will DC ${ch.dc} half`)
        + (c.sb.feats.includes('selective_channeling') ? `; Selective Channeling leaves out up to ${Math.max(0, c.sb.mod.cha)} ${ch.kind === 'positive' ? 'enemies' : 'allies'}.` : '.'),
    });
  }
  if (ch && c.sb.feats.includes('channel_smite') && !c.effects.some((e) => e.id === 'channel_smite')) {
    out.push({
      id: 'smite:ready', label: `Channel Smite (${c.channelLeft})`, cost: 'swift', available: t.swift && c.channelLeft > 0, needs: 'none',
      reason: c.channelLeft <= 0 ? 'No channel uses left' : !t.swift ? 'No swift action left' : undefined,
      hint: `Swift action before a melee attack: spend a channel use. If the attack hits, the foe also takes ${ch.dice} ${ch.kind} energy (Will DC ${ch.dc} half). A miss wastes it.`,
    });
  }
  for (const pw of activeDomainPowers(c)) {
    const left = c.powerUses?.[pw.id] ?? 0;
    if (pw.kind === 'copycat') {
      const has = c.effects.some((e) => (e.images ?? 0) > 0);
      out.push({
        id: `power:${pw.id}`, label: `${pw.name} (${left})`, cost: 'move', available: canMove && left > 0 && !has,
        reason: left <= 0 ? 'No uses left' : has ? 'You already have an image (doesn’t stack with Mirror Image)' : !canMove ? 'No move action left' : undefined, needs: 'target', group: 'spell',
        hint: pw.desc, targets: [{ targetId: c.id, targetName: `${c.sb.name} (you)`, ok: true, hit: 1, crit: 0, needed: 0, dmg: '', expected: 0, parts: [], acParts: [], ac: 0, bonus: 0, notes: [pw.desc], aooRisk: [] }],
      });
      continue;
    }
    const reach = c.sb.size === 'large' ? 10 : 5;
    const allies = Object.values(st.combatants).filter((o) => !hostile(c, o) && isConscious(o) && (o.id === c.id || distanceFt(c.pos, c.sb.size, o.pos, o.sb.size) <= reach));
    out.push({
      id: `power:${pw.id}`, label: `${pw.name} (${left})`, cost: 'standard', available: canStd && left > 0,
      reason: left <= 0 ? 'No uses left' : !canStd ? 'No standard action left' : undefined, needs: 'target', group: 'spell',
      hint: `${pw.desc} Domain power: no AoO. Lasts until the start of your next turn.`,
      targets: allies.map((o) => ({ targetId: o.id, targetName: o.id === c.id ? `${o.sb.name} (you)` : o.sb.name, ok: true, hit: 1, crit: 0, needed: 0, dmg: '', expected: 0, parts: [], acParts: [], ac: 0, bonus: 0, notes: [pw.desc], aooRisk: [] })),
    });
  }

  // Witch hexes (Su): standard action, no AoO. Evil Eye gets one entry per penalty.
  for (const hex of activeHexes(c.sheet)) {
    const def = HEXES[hex];
    if (def.passive) continue;
    const variants: (['ac' | 'attack' | 'saves' | undefined, string])[] = hex === 'evil_eye' ? [['attack', ' (−2 attack)'], ['ac', ' (−2 AC)'], ['saves', ' (−2 saves)']] : [[undefined, '']];
    for (const [opt, suffix] of variants) {
      out.push({
        id: `hex:${hex}${opt ? ':' + opt : ''}`, label: `${def.name}${suffix}`, cost: 'standard', available: canStd,
        reason: !canStd ? 'No standard action left' : undefined, needs: 'target', group: 'spell',
        hint: `${def.desc}${def.major ? ' (Major hex: 10th level by RAW; allowed for a forum sheet.)' : ''}`,
        targets: Object.values(st.combatants).filter((o) => !isDead(o) && hostile(c, o)).map((o) => {
          const p = planHex(st, c, hex, o);
          const pFail = p.ok && def.save ? 1 - saveChance(o, def.save, p.dc) : 0;
          const notes = p.ok ? [`${def.save === 'fort' ? 'Fort' : 'Will'} DC ${p.dc}: ${Math.round(pFail * 100)}% it fails`, 'supernatural: no AoO'] : [];
          return { targetId: o.id, targetName: o.sb.name, ok: p.ok, reason: p.ok ? undefined : p.reason, hit: pFail, crit: 0, needed: 0, dmg: '', expected: 0, parts: [], acParts: [], ac: 0, bonus: 0, notes, aooRisk: [] };
        }),
      });
    }
  }
  // Whimsy oracle: Flicker (swift action, invisibility for 1 round per level).
  if (c.revelationUses && 'flicker' in c.revelationUses) {
    const left = c.revelationUses.flicker;
    const already = fx(c, 'invisible');
    out.push({
      id: 'flicker', label: `Flicker (${left})`, cost: 'swift', available: !!st.turn.swift && left > 0 && !already,
      reason: left <= 0 ? 'No uses left today' : already ? 'You are already invisible' : !st.turn.swift ? 'No swift action left' : undefined, needs: 'none', group: 'spell',
      hint: `Turn invisible for ${c.sheet?.level ?? 1} round(s): +2 on your next attack and the target loses its Dex bonus to AC; foes can’t target you with spells or make AoOs against you. Ends when you attack.`,
    });
  }
  // Lunar oracle: Moonbeam (Su) — a ray through the spell machinery, no AoO.
  // Wizard arcane school power (Core pp. 79-82)
  const school = schoolOf(c.sheet);
  if (school && c.schoolUses !== undefined) {
    const def = SCHOOLS[school];
    const left = c.schoolUses;
    const pw = def.powers.find((p) => !/^(Resistance|Forewarned|Intense|Enchanting|Physical|Summoner|Extended|Power over|Energy Absorption)/.test(p.name)) ?? def.powers[0];
    const label = `${pw.name.replace(/ \((Su|Sp)\)/, '')} (${left})`;
    const base = { id: `school:${def.power}`, label, cost: 'standard' as const, available: canStd && left > 0, group: 'spell' as const,
      reason: left <= 0 ? 'No uses left today' : !canStd ? 'No standard action left' : undefined, hint: `${def.name} school. ${pw.desc}` };
    const foes = Object.values(st.combatants).filter((o) => !isDead(o) && hostile(c, o) && !(o.dormantUntilRound && st.round < o.dormantUntilRound));
    if (def.power === 'protective_ward') out.push({ ...base, needs: 'none' });
    else if (def.power === 'diviners_fortune') {
      const reach = c.sb.size === 'large' ? 10 : 5;
      const allies = Object.values(st.combatants).filter((o) => !hostile(c, o) && isConscious(o) && (o.id === c.id || distanceFt(c.pos, c.sb.size, o.pos, o.sb.size) <= reach));
      out.push({ ...base, needs: 'target', targets: allies.map((o) => ({ targetId: o.id, targetName: o.id === c.id ? `${o.sb.name} (you)` : o.sb.name, ok: true, hit: 1, crit: 0, needed: 0, dmg: '', expected: 0, parts: [], acParts: [], ac: 0, bonus: 0, notes: [pw.desc], aooRisk: [] })) });
    } else if (def.power === 'hand_of_the_apprentice') {
      const p = apprenticeProfile(c);
      out.push({ ...base, available: base.available && !!p, reason: base.reason ?? (p ? undefined : 'Wield a melee weapon first'), needs: 'target',
        targets: p ? foes.map((o) => distanceFt(c.pos, c.sb.size, o.pos, o.sb.size) > 30 ? { ...previewAttack(st, c, o, p), ok: false, reason: 'Out of range (30 ft)' } : previewAttack(st, c, o, p)) : [] });
    } else {
      out.push({ ...base, needs: 'target', targets: foes.map((o) => {
        const sp = schoolPowerSpell(c, def.power, o);
        if (!sp) return { targetId: o.id, targetName: o.sb.name, ok: false, reason: 'More Hit Dice than your wizard level: no effect', hit: 0, crit: 0, needed: 0, dmg: '', expected: 0, parts: [], acParts: [], ac: 0, bonus: 0, notes: [], aooRisk: [] };
        return spellTargetPreview(st, c, sp, 1, o, [SPELLS[sp].desc, 'spell-like: provokes like casting']);
      }) });
    }
  }

  if (c.revelationUses && 'moonbeam' in c.revelationUses) {
    const left = c.revelationUses.moonbeam;
    const lvl = c.sheet?.level ?? 1;
    const notes = [`Fort DC ${spellDC(c, Math.floor(lvl / 2))} or blinded 1 round`, 'supernatural: no AoO'];
    out.push({
      id: 'moon:moonbeam', label: `Moonbeam (${left})`, cost: 'standard', available: canStd && left > 0,
      reason: left <= 0 ? 'No uses left today' : !canStd ? 'No standard action left' : undefined, needs: 'target', group: 'spell',
      hint: `${SPELLS.moonbeam.desc} — ${notes.join(' · ')}`,
      targets: Object.values(st.combatants).filter((o) => !isDead(o) && hostile(c, o) && !(o.dormantUntilRound && st.round < o.dormantUntilRound))
        .map((o) => spellTargetPreview(st, c, 'moonbeam', Math.floor(lvl / 2), o, notes)),
    });
  }

  const helpless = Object.values(st.combatants).filter((o) => isHelpless(o) && o.id !== c.id && o.team !== c.team);
  if (helpless.length && wield && cdgWeaponOk(wield)) {
    // A full-round action: no move action this turn. Explain why it's dark instead of hiding it (playtest 2026-11-30).
    const reason = canFull ? undefined
      : t.movedFt > 0 || !t.move ? 'Coup de grace is a full-round action, and you already used your move this turn. End your turn next to them (a 5-ft step is fine) and do it next turn.'
      : t.limited ? 'You can only take a standard or move action this round.'
      : 'Needs your whole turn (a full-round action).';
    out.push({
      id: `cdg:${wield.key}`, label: 'Coup de grace', cost: 'full', available: canFull, reason, needs: 'target', weapon: wield.key, pinned: true,
      hint: `Automatic critical hit on a helpless foe; Fort save DC 10 + damage or die. Provokes.${wield.kind === 'melee' ? '' : ' With a bow or crossbow you must stand next to them.'}`,
      targets: helpless.map((h) => ({ targetId: h.id, targetName: h.sb.name, ok: cdgInReach(c, h, wield), reason: wield.kind === 'melee' ? 'Out of reach' : 'Stand next to them to use a bow or crossbow', hit: 1, crit: 1, needed: 0, dmg: `${fmtDice(wield.dmg)} ×${wield.critMult}`, expected: 0, parts: [], acParts: [], ac: 0, bonus: 0, notes: [], aooRisk: [] })),
    });
  } else if (helpless.length) {
    // No melee weapon in hand: show the card anyway and say how to get one.
    const melee = c.sb.weapons.find((w) => cdgWeaponOk(w) && w.key !== c.wielded);
    out.push({
      id: 'cdg:none', label: 'Coup de grace', cost: 'full', available: false, needs: 'target', pinned: true,
      reason: melee ? `Needs a melee weapon (or a bow or crossbow) in hand: draw your ${melee.name.toLowerCase()} (move action), then do it next turn.` : 'Needs a melee weapon, bow or crossbow in hand, and you have none.',
      hint: 'Automatic critical hit on a helpless foe; Fort save DC 10 + damage or die. Provokes.',
    });
  }
  void arenaOf;
  return out;
}
