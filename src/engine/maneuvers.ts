// PF1 combat maneuvers beyond trip and grapple (Core: bull rush, disarm, overrun, sunder; APG: dirty trick, drag,
// reposition, steal). Forum council: only sunder, trip and disarm may replace a melee attack; the rest are standard
// actions. Items sundered, disarmed or stolen are returned after the match (arena rule) — the bout works on a copy.
import type { Rng } from './rng';
import type { AttackProfile, Pos, StatBlock } from './types';
import { WEAPONS, ARMORS } from './data/items';
import { CONSUMABLES } from './data/consumables';
import { condition } from './effects';
import { canStand, distanceFt, inReach, terrainAt } from './grid';
import { squareLabel } from './data/arenas';
import {
  addCond, aooProfile, applyDamage, arenaOf, cmbFor, cmdFor, hostile, isConscious, moveCtx, profileOf, provoke, pushLog, refreshStats,
  IllegalAction, type BattleState, type Combatant, type Part,
} from './combat';
import { addEffect, removeOne } from './magic';

export type ManeuverId = 'bullRush' | 'disarm' | 'sunder' | 'overrun' | 'dirtyTrick' | 'drag' | 'reposition' | 'steal';

export const MANEUVERS: Record<ManeuverId, { name: string; feat: string; desc: string }> = {
  bullRush: { name: 'Bull rush', feat: 'improved_bull_rush', desc: 'Push the foe straight back 5 ft, +5 ft per 5 points you beat its CMD by.' },
  disarm: { name: 'Disarm', feat: 'improved_disarm', desc: 'Knock the weapon from its hand (beat by 10: both hands). Fail by 10: you drop yours. Unarmed: −4, and you take it.' },
  sunder: { name: 'Sunder', feat: 'improved_sunder', desc: 'Hit the foe\'s weapon (or armor/shield) instead: damage minus hardness; at half HP it\'s broken, at 0 destroyed.' },
  overrun: { name: 'Overrun', feat: 'improved_overrun', desc: 'Barrel through the foe\'s square to the far side; beat its CMD by 5 to knock it prone.' },
  dirtyTrick: { name: 'Dirty trick', feat: 'improved_dirty_trick', desc: 'Sand in the eyes, a kick to the knee: blinded, dazzled, entangled, shaken or sickened for 1 round (+1 per 5 over). Removing it takes a move action.' },
  drag: { name: 'Drag', feat: 'improved_drag', desc: 'Step back 5 ft and pull the foe with you (+5 ft per 5 points over).' },
  reposition: { name: 'Reposition', feat: 'improved_reposition', desc: 'Move the foe 5 ft (+5 per 5 over) to a square you choose within your reach.' },
  steal: { name: 'Steal', feat: 'improved_steal', desc: 'Snatch an item the foe isn\'t holding — a potion, a tanglefoot bag…' },
};
/** Every combat maneuver a brawler can pick for maneuver training (3rd level). */
export const TRAINABLE_MANEUVERS = ['grapple', 'trip', ...(Object.keys(MANEUVERS) as ManeuverId[])];
/** Display name of a combat maneuver id ('grapple', 'trip' or one of MANEUVERS). */
export const maneuverLabel = (id: string) => (id === 'grapple' ? 'Grapple' : id === 'trip' ? 'Trip' : MANEUVERS[id as ManeuverId]?.name ?? id);
export const DIRTY_TRICKS = ['blinded', 'dazzled', 'entangled', 'shaken', 'sickened'] as const;
export type DirtyTrick = typeof DIRTY_TRICKS[number];

const sizeRank = (s: StatBlock['size']) => ({ tiny: -1, small: 0, medium: 1, large: 2 })[s];
const fmtB = (n: number) => (n >= 0 ? `+${n}` : `${n}`);
const need = (cond: boolean, msg: string) => { if (!cond) throw new IllegalAction(msg); };

export function maneuverOdds(c: Combatant, t: Combatant, id: ManeuverId, extra = 0) {
  const { cmb, parts } = cmbFor(c, id);
  const { cmd } = cmdFor(t, id);
  const needed = cmd - cmb - extra;
  return { cmb: cmb + extra, cmd, parts, chance: Math.min(0.95, Math.max(0.05, (21 - needed) / 20)) };
}

/** Rolls CMB vs CMD (provoking first unless the Improved feat says otherwise). */
function check(st: BattleState, rng: Rng, c: Combatant, t: Combatant, id: ManeuverId, extra: Part[] = []): { fell: boolean; ok: boolean; margin: number; mech: string[] } {
  const knockback = id === 'bullRush' && c.effects.some((e) => e.flags?.knockback);
  if (!c.sb.feats.includes(MANEUVERS[id].feat) && !knockback) {
    const r = provoke(st, rng, c, c.pos, `attempting a ${MANEUVERS[id].name.toLowerCase()}`, false);
    if (r.fell) return { fell: true, ok: false, margin: 0, mech: [] };
  }
  const { cmb, parts } = cmbFor(c, id);
  const { cmd } = cmdFor(t, id);
  const ex = extra.reduce((s, x) => s + x.value, 0);
  const r = rng.die(20);
  const total = r + cmb + ex;
  const ok = r === 20 || (r !== 1 && total >= cmd);
  const mech = [`${MANEUVERS[id].name}: d20${fmtB(cmb + ex)} → (${r}) = ${total} vs CMD ${cmd} ${ok ? '✔' : '✘'}`,
    `  CMB: ${[...parts, ...extra].map((x) => `${x.label} ${fmtB(x.value)}`).join(', ')}`];
  return { fell: false, ok, margin: total - cmd, mech };
}

/** Forced movement one square at a time; stops at walls and creatures; a bottomless pit takes the creature out. */
function shove(st: BattleState, t: Combatant, dir: Pos, squares: number, mech: string[]): number {
  const a = arenaOf(st);
  let moved = 0;
  for (let i = 0; i < squares; i++) {
    const next = { x: t.pos.x + dir.x, y: t.pos.y + dir.y };
    if (terrainAt(a, next) === 'pit') {
      t.pos = next;
      t.conditions.push({ id: 'dead' });
      mech.push(`  ↳ ${t.sb.name} plunges into the bottomless pit!`);
      return moved + 1;
    }
    if (!canStand(moveCtx(st, t), next, true)) { mech.push(`  ↳ stopped at ${squareLabel(a, t.pos)} (blocked)`); break; }
    t.pos = next;
    moved++;
  }
  return moved;
}

const unit = (from: Pos, to: Pos): Pos => ({ x: Math.sign(to.x - from.x), y: Math.sign(to.y - from.y) });

function sundered(w: { enh?: number; id: string }) {
  const def = WEAPONS[w.id];
  const wood = ['quarterstaff', 'spear', 'longspear', 'javelin', 'shortbow', 'longbow', 'composite_longbow', 'light_crossbow', 'sling'].includes(w.id);
  const hafted = ['heavy_mace', 'morningstar', 'warhammer'].includes(w.id);
  const hardness = (wood ? 5 : 10) + 2 * (w.enh ?? 0);
  const hp = (def.kind !== 'melee' ? 5 : hafted ? (def.hands === 'light' ? 10 : 20) : def.hands === 'light' ? 2 : def.hands === 'one' ? 5 : 10) + 10 * (w.enh ?? 0);
  return { hardness, hp };
}
function armorDurability(id: string, enh = 0) {
  const a = ARMORS[id];
  const leather = ['padded', 'leather', 'studded_leather', 'hide'].includes(id);
  const wood = ['light_shield', 'heavy_shield'].includes(id);
  const hardness = (leather ? 2 : wood ? 5 : 10) + 2 * enh;
  const hp = (a.weight === 'shield' ? (id === 'buckler' ? 5 : id === 'light_shield' ? 7 : 15) : a.bonus * 5) + 10 * enh;
  return { hardness, hp };
}

/** `iter`: the iterative-attack penalty when a disarm or sunder replaces a later attack of a full attack. */
export interface ManeuverAction { type: 'maneuver'; maneuver: ManeuverId; target: string; to?: Pos; trick?: DirtyTrick; item?: 'weapon' | 'armor' | 'shield'; iter?: number }

/** Validates and resolves a maneuver (the action economy is charged by the caller). */
export function resolveManeuver(st: BattleState, rng: Rng, c: Combatant, a: ManeuverAction) {
  const t = st.combatants[a.target];
  need(!!t && hostile(c, t) && isConscious(t), 'Pick a conscious foe.');
  const reachP = aooProfile(c) ?? profileOf(c, c.wielded);
  const adjacent = distanceFt(c.pos, c.sb.size, t.pos, t.sb.size) <= 5;
  const inR = !!reachP && reachP.kind === 'melee' && inReach(c.pos, c.sb.size, t.pos, t.sb.size, reachP.reach, reachP.reachOnly);
  const name = MANEUVERS[a.maneuver].name;
  const big = sizeRank(t.sb.size) - sizeRank(c.sb.size);
  const arena = arenaOf(st);
  let text = '';
  let mech: string[] = [];
  const iterPart: Part[] = a.iter ? [{ label: 'iterative attack', value: a.iter }] : [];

  switch (a.maneuver) {
    case 'bullRush': case 'drag': case 'overrun': {
      need(big <= 1, `The foe is too large to ${name.toLowerCase()}.`);
      need(adjacent, 'You must be adjacent.');
      if (a.maneuver === 'overrun') {
        const far = { x: t.pos.x + unit(c.pos, t.pos).x * (t.sb.size === 'large' ? 2 : 1), y: t.pos.y + unit(c.pos, t.pos).y * (t.sb.size === 'large' ? 2 : 1) };
        need(canStand(moveCtx(st, c), far, true), 'No room on the far side of the foe.');
        const r = check(st, rng, c, t, 'overrun');
        if (r.fell) return;
        mech = r.mech;
        if (r.ok) {
          c.pos = far;
          mech.push(`  ↳ through to ${squareLabel(arena, far)}`);
          if (r.margin >= 5) addCond(t, 'prone');
          text = `${c.sb.name} barrels straight through ${t.sb.name}${r.margin >= 5 ? ', knocking them flat!' : '!'}`;
        } else text = `${c.sb.name} slams into ${t.sb.name} but can't get past.`;
        break;
      }
      const r = check(st, rng, c, t, a.maneuver);
      if (r.fell) return;
      mech = r.mech;
      if (!r.ok) { text = `${c.sb.name} tries to ${a.maneuver === 'drag' ? 'haul' : 'shove'} ${t.sb.name} — they hold their ground.`; break; }
      const squares = 1 + Math.floor(Math.max(0, r.margin) / 5);
      if (a.maneuver === 'bullRush') {
        const moved = shove(st, t, unit(c.pos, t.pos), squares, mech);
        text = `${c.sb.name} slams into ${t.sb.name}, driving them back ${moved * 5} ft!`;
        // Knockback (rage power): a successful bull rush also deals Str-bonus damage.
        if (c.effects.some((e) => e.flags?.knockback) && c.sb.mod.str > 0) {
          mech.push(`  ↳ Knockback: ${c.sb.mod.str} damage`);
          applyDamage(st, t, c.sb.mod.str, c);
        }
      } else {
        // drag: you step back and the foe follows into the square you left
        const away = unit(t.pos, c.pos);
        let moved = 0;
        for (let i = 0; i < squares; i++) {
          const next = { x: c.pos.x + away.x, y: c.pos.y + away.y };
          if (!canStand(moveCtx(st, c), next, true)) break;
          const left = c.pos;
          c.pos = next;
          t.pos = { x: left.x - (t.sb.size === 'large' ? away.x : 0), y: left.y - (t.sb.size === 'large' ? away.y : 0) };
          moved++;
        }
        text = `${c.sb.name} hauls ${t.sb.name} ${moved * 5} ft across the sand!`;
      }
      break;
    }
    case 'reposition': {
      need(big <= 1, 'The foe is too large to reposition.');
      need(inR, 'The foe must be within your reach.');
      need(!!a.to, 'Pick the square to move the foe to.');
      const to = a.to!;
      const d = distanceFt(t.pos, t.sb.size, to, t.sb.size);
      need(d > 0, 'Pick a different square.');
      need(canStand(moveCtx(st, t), to, true), 'The foe cannot stand there.');
      need(!!reachP && inReach(c.pos, c.sb.size, to, t.sb.size, reachP.reach, false), 'The new square must be within your reach.');
      const r = check(st, rng, c, t, 'reposition');
      if (r.fell) return;
      mech = r.mech;
      const allowed = 5 * (1 + Math.floor(Math.max(0, r.margin) / 5));
      if (r.ok && d <= allowed) { t.pos = to; text = `${c.sb.name} spins ${t.sb.name} around and shoves them to ${squareLabel(arena, to)}.`; mech.push(`  ↳ moved ${d} ft (allowed ${allowed})`); }
      else if (r.ok) { mech.push(`  ↳ only ${allowed} ft allowed — ${d} ft needed`); text = `${c.sb.name} moves ${t.sb.name} a little, but not far enough.`; }
      else text = `${c.sb.name} can't budge ${t.sb.name}.`;
      break;
    }
    case 'disarm': {
      need(inR, 'The foe must be within your reach.');
      const w = profileOf(t, t.wielded);
      const what = a.item === 'shield' ? 'shield' : 'weapon';
      need(what === 'shield' ? !!t.sheet?.shield && !t.sheet.shield.dropped : !!w && !w.natural && w.weaponId !== 'unarmed', what === 'shield' ? 'No shield to disarm.' : 'The foe holds no weapon to disarm.');
      const myW = profileOf(c, c.wielded);
      const unarmed = !myW || myW.weaponId === 'unarmed';
      const extra: Part[] = [];
      if (unarmed) extra.push({ label: 'unarmed', value: -4 });
      if (what === 'shield') extra.push({ label: 'strapped shield (council ruling: +5 DC)', value: -5 });
      const r = check(st, rng, c, t, 'disarm', [...extra, ...iterPart]);
      if (r.fell) return;
      mech = r.mech;
      if (r.ok) {
        if (what === 'shield') { t.sheet!.shield!.dropped = { ...t.pos }; text = `${c.sb.name} rips the shield from ${t.sb.name}'s arm!`; }
        else {
          const idx = +w!.key.replace(/\D/g, '');
          const owned = t.sheet!.weapons[idx];
          owned.dropped = unarmed ? undefined : { ...t.pos };
          if (unarmed) owned.destroyed = true; // taken: out of this bout (restored afterwards, arena rule)
          t.wielded = '';
          t.disarmedTimes = (t.disarmedTimes ?? 0) + 1;
          text = unarmed ? `${c.sb.name} wrenches the ${w!.name.toLowerCase()} out of ${t.sb.name}'s hands and keeps it!` : `${c.sb.name}'s blow sends ${t.sb.name}'s ${w!.name.toLowerCase()} flying!`;
          if (r.margin >= 10 && t.sheet?.shield && !t.sheet.shield.dropped) { t.sheet.shield.dropped = { ...t.pos }; text += ' Their shield goes too!'; }
        }
        refreshStats(st, t);
        t.wielded = t.sb.weapons.find((x) => x.weaponId === 'unarmed')?.key ?? t.wielded;
      } else {
        text = `${c.sb.name} goes for ${t.sb.name}'s ${what} and misses.`;
        if (r.margin <= -10 && myW && !unarmed && c.sheet) {
          const idx = +myW.key.replace(/\D/g, '');
          c.sheet.weapons[idx].dropped = { ...c.pos };
          refreshStats(st, c);
          c.wielded = c.sb.weapons.find((x) => x.weaponId === 'unarmed')?.key ?? '';
          text += ` Failed by 10 or more — ${c.sb.name} drops their own ${myW.name.toLowerCase()}!`;
        }
      }
      break;
    }
    case 'sunder': {
      need(inR, 'The foe must be within your reach.');
      const myW = profileOf(c, c.wielded);
      need(!!myW && myW.kind === 'melee', 'Sunder needs a melee weapon in hand.');
      const tw = profileOf(t, t.wielded);
      const item = a.item ?? 'weapon';
      need(!!t.sheet, 'Natural attacks cannot be sundered.');
      if (item === 'weapon') need(!!tw && !tw.natural && tw.weaponId !== 'unarmed', 'The foe holds no weapon.');
      if (item === 'armor') need(!!t.sheet!.armor && !t.sheet!.armor.destroyed, 'The foe wears no armor.');
      if (item === 'shield') need(!!t.sheet!.shield && !t.sheet!.shield.destroyed && !t.sheet!.shield.dropped, 'The foe has no shield.');
      const r = check(st, rng, c, t, 'sunder', iterPart);
      if (r.fell) return;
      mech = r.mech;
      if (!r.ok) { text = `${c.sb.name}'s swing at ${t.sb.name}'s ${item} goes wide.`; break; }
      const roll = rollDamage(rng, myW!);
      mech.push(`  ↳ damage: ${roll.text}`);
      const owned = item === 'weapon' ? t.sheet!.weapons[+tw!.key.replace(/\D/g, '')] : item === 'armor' ? t.sheet!.armor! : t.sheet!.shield!;
      const dur = item === 'weapon' ? sundered(owned as { id: string; enh?: number }) : armorDurability(owned.id, owned.enh);
      const dealt = Math.max(0, roll.total - dur.hardness);
      owned.damage = (owned.damage ?? 0) + dealt;
      const left = dur.hp - owned.damage;
      mech.push(`  ↳ hardness ${dur.hardness}: ${dealt} damage → ${Math.max(0, left)}/${dur.hp} HP`);
      const itemName = item === 'weapon' ? tw!.name.toLowerCase() : item === 'armor' ? ARMORS[owned.id].name.toLowerCase() : ARMORS[owned.id].name.toLowerCase();
      if (left <= 0) { owned.destroyed = true; text = `${c.sb.name} smashes ${t.sb.name}'s ${itemName} to pieces!`; }
      else if (left <= dur.hp / 2) { owned.broken = true; text = `${c.sb.name} cracks ${t.sb.name}'s ${itemName} — it's broken!`; }
      else text = `${c.sb.name} hacks at ${t.sb.name}'s ${itemName}; it holds.`;
      refreshStats(st, t);
      if (item === 'weapon' && owned.destroyed) t.wielded = t.sb.weapons.find((x) => x.weaponId === 'unarmed')?.key ?? '';
      break;
    }
    case 'dirtyTrick': {
      need(inR, 'The foe must be within your reach.');
      need(big <= 1, 'The foe is too large for that trick.');
      const trick = a.trick ?? 'blinded';
      const r = check(st, rng, c, t, 'dirtyTrick');
      if (r.fell) return;
      mech = r.mech;
      if (r.ok) {
        const rounds = 1 + Math.floor(Math.max(0, r.margin) / 5);
        const fx = condition(trick, rounds, `Dirty trick (${c.sb.name})`);
        fx.id = `trick_${trick}`;
        fx.flags = { ...fx.flags, removableByMove: true };
        addEffect(st, t, fx);
        mech.push(`  ↳ ${trick} for ${rounds} round${rounds > 1 ? 's' : ''} (a move action removes it)`);
        text = `${c.sb.name} pulls a dirty trick — ${t.sb.name} is ${trick}!`;
      } else text = `${c.sb.name}'s dirty trick fails.`;
      break;
    }
    case 'steal': {
      need(adjacent, 'You must be adjacent.');
      const items = t.items ?? [];
      need(items.length > 0, `${t.sb.name} carries nothing you can grab.`);
      const r = check(st, rng, c, t, 'steal');
      if (r.fell) return;
      mech = r.mech;
      if (r.ok) {
        // take the most valuable loose item
        const best = [...items].sort((x, y) => (CONSUMABLES[y]?.cost ?? 0) - (CONSUMABLES[x]?.cost ?? 0))[0];
        t.items = removeOne(items, best);
        c.items = [...(c.items ?? []), best];
        text = `${c.sb.name} lifts a ${CONSUMABLES[best]?.name.toLowerCase() ?? best} off ${t.sb.name}'s belt!`;
      } else text = `${c.sb.name} grabs for ${t.sb.name}'s belt and comes away empty.`;
      break;
    }
  }
  pushLog(st, { kind: 'narration', actor: c.id, text, mech, sfx: /fails|misses|wide|holds|can't|empty|tries/.test(text) ? 'miss' : 'trip' });
}

function rollDamage(rng: Rng, p: AttackProfile) {
  let total = p.dmg.bonus;
  const rolls: number[] = [];
  for (const term of p.dmg.terms) for (let i = 0; i < term.count; i++) { const d = rng.die(term.sides); rolls.push(d); total += d; }
  total = Math.max(1, total);
  return { total, text: `(${rolls.join(', ')})${fmtB(p.dmg.bonus)} = ${total}` };
}

/** Pick up a dropped weapon or shield in or next to your square (move action, provokes). */
export function droppedNearby(c: Combatant): { kind: 'weapon' | 'shield'; index: number; name: string }[] {
  const out: { kind: 'weapon' | 'shield'; index: number; name: string }[] = [];
  const near = (p?: Pos) => !!p && Math.max(Math.abs(p.x - c.pos.x), Math.abs(p.y - c.pos.y)) <= 1;
  c.sheet?.weapons.forEach((w, i) => { if (w.dropped && !w.destroyed && near(w.dropped)) out.push({ kind: 'weapon', index: i, name: WEAPONS[w.id].name }); });
  if (c.sheet?.shield?.dropped && near(c.sheet.shield.dropped)) out.push({ kind: 'shield', index: 0, name: ARMORS[c.sheet.shield.id].name });
  return out;
}

