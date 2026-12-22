import { parseDice, rollDice } from './dice';
import { activeDiscoveries, bombDC, bombDice, bombVariants, VARIANT_LABEL, type BombVariant } from './data/alchemy';
import { distanceFt, key, squaresOf, terrainAt } from './grid';
import { addEffect, areaSquares, rollSave, saveChance } from './magic';
import { condition } from './effects';
import { createZone } from './zones';
import { squareLabel } from './data/arenas';
import type { AttackProfile, Pos } from './types';
import type { Rng } from './rng';
import {
  applyDamage, arenaOf, attackContext, attackOdds, attackRoll, bodyOf, tagCue, hostile, insertLog, isDead, provoke,
  type BattleState, type Combatant,
} from './combat';

// Alchemist bombs (PF1 APG). Forum rulings: one bomb per round; bombs (and extracts) work while grappled;
// bombs can score critical hits (only the direct-hit dice are multiplied).

export const isAlchemist = (c: Combatant) => c.sheet?.classId === 'alchemist';
const alchLevel = (c: Combatant) => c.sheet?.level ?? 1;

/** Direct-hit profile: ranged touch, 20-ft range increments (5 max), Xd6 + Int. */
export function bombProfile(c: Combatant): AttackProfile {
  const n = bombDice(alchLevel(c));
  const int = c.sb.mod.int;
  return {
    key: 'bomb', name: 'Bomb', weaponId: 'bomb', bonus: c.sb.touch.ranged, dmg: parseDice(`${n}d6${int >= 0 ? '+' : ''}${int}`),
    critRange: 20, critMult: 2, kind: 'thrown', reach: 0, reachOnly: false, rangeInc: 20, twoHanded: false, light: true,
    trip: false, crossbow: true, paDamagePerStep: 0,
  };
}

export const bombSplash = (c: Combatant) => Math.max(1, bombDice(alchLevel(c)) + c.sb.mod.int);
export const bombSaveDC = (c: Combatant) => bombDC(alchLevel(c), c.sb.mod.int);

export function canBomb(st: BattleState, c: Combatant): { ok: boolean; reason?: string } {
  if (!isAlchemist(c)) return { ok: false, reason: 'Only alchemists make bombs.' };
  if ((c.bombsLeft ?? 0) <= 0) return { ok: false, reason: 'No bombs left today.' };
  if (st.turn.bombThrown) return { ok: false, reason: 'One bomb per round.' };
  if (!st.turn.standard) return { ok: false, reason: 'No standard action left.' };
  return { ok: true };
}

/** Creatures caught by the splash: within 5 ft of the centre squares (not the direct-hit target). Precise Bombs spares your side. */
export function splashVictims(st: BattleState, c: Combatant, centre: Pos[], direct?: Combatant): Combatant[] {
  const near = new Set<string>();
  for (const p of centre) for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) near.add(key({ x: p.x + dx, y: p.y + dy }));
  const precise = activeDiscoveries(c.sheet).includes('precise_bombs');
  return Object.values(st.combatants).filter((o) => o !== direct && !isDead(o) && !(o.dormantUntilRound && st.round < o.dormantUntilRound)
    && !(precise && !hostile(c, o)) && squaresOf(bodyOf(o)).some((s) => near.has(key(s))));
}

/** Expected value of a bomb at a target (for the AI and the menu): damage to foes minus damage to friends. */
export function bombValue(st: BattleState, c: Combatant, t: Combatant, variant: BombVariant = 'fire'): { ok: boolean; reason?: string; pHit: number; expected: number; provokes: boolean } {
  const p = bombProfile(c);
  const ctx = attackContext(st, c, t, p, { touch: true });
  if (!ctx.ok) return { ok: false, reason: ctx.reason, pHit: 0, expected: 0, provokes: false };
  const odds = attackOdds(ctx, p, 0);
  const dc = bombSaveDC(c);
  const splash = bombSplash(c);
  let v = odds.expected;
  if (variant === 'tanglefoot') v += odds.pHit * (1 - saveChance(t, 'ref', dc)) * 6;
  if (variant === 'stink' || variant === 'smoke') v += variant === 'stink' ? 5 : 1;
  for (const o of splashVictims(st, c, squaresOf(bodyOf(t)), t)) {
    const s = splash * (1 - 0.5 * saveChance(o, 'ref', dc));
    v += (hostile(c, o) ? 1 : -1.5) * s;
  }
  return { ok: true, pHit: odds.pHit, expected: v, provokes: ctx.provokes };
}

const DIRS = [{ x: 0, y: 1 }, { x: -1, y: 1 }, { x: -1, y: 0 }, { x: -1, y: -1 }, { x: 0, y: -1 }, { x: 1, y: -1 }, { x: 1, y: 0 }, { x: 1, y: 1 }];

/** Throws a bomb (standard action already paid). Returns false if the throw never happened (AoO dropped the thrower). */
export function throwBomb(st: BattleState, rng: Rng, c: Combatant, tgt: Combatant, variant: BombVariant = 'fire'): boolean {
  if (!bombVariants(c.sheet).includes(variant)) throw new Error("You don't know that kind of bomb.");
  const p = bombProfile(c);
  const ctx = attackContext(st, c, tgt, p, { touch: true });
  if (!ctx.ok) throw new Error(ctx.reason ?? 'Illegal throw.');
  st.turn.bombThrown = true;
  c.bombsLeft = (c.bombsLeft ?? 0) - 1;
  if (ctx.provokes) { const r = provoke(st, rng, c, c.pos, 'throwing a bomb while threatened', false); if (r.fell) return false; }
  const at = st.log.length;
  const label = VARIANT_LABEL[variant];
  const res = attackRoll(st, rng, c, tgt, p, { touch: true }, `${label} (ranged touch)`);
  tagCue(st, c, { use: 'bomb:' + variant });
  const mech = [...res.mech];
  const energy = variant === 'acid' ? 'acid' : 'fire';
  const dc = bombSaveDC(c);
  const lvl = alchLevel(c);
  let text = `${c.sb.name} hurls a ${label.toLowerCase()} at ${tgt.sb.name}`;
  let centre: Pos[];
  let direct: Combatant | undefined;
  const after: (() => void)[] = [];

  if (res.hit) {
    direct = tgt;
    centre = squaresOf(bodyOf(tgt));
    const dice = parseDice(`${bombDice(lvl)}d6`);
    let total = 0;
    const rolls: string[] = [];
    for (let i = 0; i < (res.crit ? 2 : 1); i++) { const d = rollDice(dice, rng); total += d.total; rolls.push(d.text); }
    total += c.sb.mod.int * (res.crit ? 2 : 1) + ctx.dmgBonus;
    total = Math.max(1, total);
    mech.push(`  ↳ ${energy} damage: ${rolls.join(' + ')} ${c.sb.mod.int >= 0 ? '+' : ''}${c.sb.mod.int}${res.crit ? '×2' : ''}${ctx.dmgBonus ? ` +${ctx.dmgBonus} (Point-Blank Shot)` : ''} = ${total}${res.crit ? ' (critical: direct-hit damage doubled)' : ''}`);
    text += ` — a direct hit! (${total})`;
    after.push(() => applyDamage(st, tgt, total, c, { energy }));
    if (variant === 'acid') after.push(() => addEffect(st, tgt, { id: 'acid_bomb', name: 'Acid burn', source: c.sb.name, mods: [], rounds: 1, total: 1, dot: { dice: '1d6', energy: 'acid' }, harmful: true }));
    if (variant === 'tanglefoot') {
      const s = rollSave(st, rng, tgt, 'ref', dc);
      const rounds = rng.die(4) + rng.die(4);
      mech.push(`  ↳ tanglefoot: ${s.line}${s.ok ? '' : ` — entangled and glued to the floor (${rounds} rounds)`}`);
      if (!s.ok) after.push(() => {
        if (isDead(tgt)) return;
        addEffect(st, tgt, condition('entangled', rounds, label));
        addEffect(st, tgt, { id: 'webbed', name: 'Glued to the floor', source: label, mods: [], rounds, total: rounds, harmful: true, flags: { stuck: true } });
      });
    }
  } else {
    // A missed splash weapon still lands: 1d8 for direction, one square per range increment.
    const inc = Math.max(1, Math.ceil(distanceFt(c.pos, c.sb.size, tgt.pos, tgt.sb.size) / p.rangeInc));
    const d = rng.die(8);
    const dir = DIRS[d - 1];
    const arena = arenaOf(st);
    let land = { ...tgt.pos };
    for (let i = 0; i < inc; i++) {
      const nx = { x: land.x + dir.x, y: land.y + dir.y };
      if (nx.x < 0 || nx.y < 0 || nx.x >= arena.width || nx.y >= arena.height || terrainAt(arena, nx) === 'wall') break;
      land = nx;
    }
    centre = [land];
    mech.push(`  ↳ miss: it lands ${inc} square${inc > 1 ? 's' : ''} off (d8 = ${d}) at ${squareLabel(arena, land)}`);
    text += ' — it misses and bursts nearby.';
  }

  // Splash: minimum damage (dice + Int), Reflex half; tanglefoot splash entangles on a failed save.
  const splash = bombSplash(c);
  for (const o of splashVictims(st, c, centre, direct)) {
    const s = rollSave(st, rng, o, 'ref', dc);
    const evade = s.ok && !!o.sb.flags.evasion;
    const dmg = evade ? 0 : s.ok ? Math.max(1, Math.floor(splash / 2)) : splash;
    mech.push(`  ↳ splash on ${o.sb.name}: ${splash} ${energy}; ${s.line} → ${evade ? '0 (evasion)' : dmg}${variant === 'tanglefoot' && !s.ok ? ', entangled' : ''}`);
    if (dmg > 0) after.push(() => applyDamage(st, o, dmg, c, { energy }));
    if (variant === 'tanglefoot' && !s.ok) { const r = rng.die(4) + rng.die(4); after.push(() => addEffect(st, o, condition('entangled', r, label))); }
  }
  insertLog(st, at, { kind: 'narration', actor: c.id, text, mech, sfx: res.hit ? (res.crit ? 'crit' : 'hit') : 'miss' });
  for (const f of after) f();

  // Smoke / stink bombs: a cloud twice the splash radius (10 ft) around the burst.
  if (variant === 'smoke' || variant === 'stink') {
    const point = centre[0];
    const sq = areaSquares(st, c, { area: { shape: 'burst', ft: 10, origin: 'point' } } as never, point);
    const rounds = variant === 'smoke' ? lvl : 1;
    insertLog(st, st.log.length, { kind: 'narration', actor: c.id, text: variant === 'smoke' ? 'Thick grey smoke billows out of the burst.' : 'A choking green cloud boils out of the burst!',
      mech: [`${label}: 10-ft radius, ${rounds} round${rounds > 1 ? 's' : ''}${variant === 'stink' ? `, Fort DC ${dc} or nauseated` : ''}`], sfx: 'shield' });
    createZone(st, rng, c, { id: variant === 'smoke' ? 'smoke_bomb' : 'stink_bomb', name: label }, variant === 'smoke' ? 'fog' : 'stinking', sq, rounds, dc, lvl, 0);
  }
  return true;
}
