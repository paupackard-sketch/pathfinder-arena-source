// Lingering spell areas on the map: Grease, Web, Obscuring Mist (fog), Stinking Cloud.
// A zone is a set of squares with a remaining duration that counts down at the start of its caster's turn.
import type { ArenaDef } from './data/arenas';
import type { Rng } from './rng';
import type { Pos } from './types';
import { condition, type ActiveEffect } from './effects';
import { distanceFt, key, squaresOf } from './grid';
import { arenaOf, bodyOf, isDead, pushLog, refreshStats, type BattleState, type Combatant } from './combat';
import { addEffect, removeEffect, rollSave } from './magic';
import { poisonResistance } from './data/alchemy';
import { hasRevelation } from './data/oracle';
import { RACES } from './data/races';

/** Grease, web and stinking cloud are all conjuration spells (racial bonuses against spells apply). */
const ZONE_VS = { spell: true, school: 'conjuration' } as const;

export type ZoneKind = 'grease' | 'web' | 'fog' | 'stinking';
export interface Zone {
  id: string;
  spell: string;
  name: string;
  kind: ZoneKind;
  casterId: string;
  squares: string[];
  rounds: number;
  dc: number;
  cl: number;
  spellLevel: number;
}

export const ZONE_STYLE: Record<ZoneKind, { fill: string; label: string }> = {
  grease: { fill: 'rgba(214, 180, 60, 0.30)', label: 'grease' },
  web: { fill: 'rgba(230, 230, 230, 0.28)', label: 'web' },
  fog: { fill: 'rgba(190, 200, 215, 0.40)', label: 'fog' },
  stinking: { fill: 'rgba(150, 190, 70, 0.38)', label: 'stinking cloud' },
};

const squaresKey = (c: Combatant) => squaresOf(bodyOf(c)).map(key);
export const zonesAt = (st: BattleState, p: Pos) => (st.zones ?? []).filter((z) => z.squares.includes(key(p)));
export const zonesOn = (st: BattleState, c: Combatant) => {
  const sq = squaresKey(c);
  return (st.zones ?? []).filter((z) => z.squares.some((s) => sq.includes(s)));
};
const inKind = (st: BattleState, c: Combatant, kinds: ZoneKind[]) => zonesOn(st, c).filter((z) => kinds.includes(z.kind));

/** Arena with grease and web squares turned into difficult terrain (for movement only). */
export function terrainArena(st: BattleState): ArenaDef {
  const a = arenaOf(st);
  const slow = (st.zones ?? []).filter((z) => z.kind === 'grease' || z.kind === 'web');
  if (!slow.length) return a;
  const cells = a.cells.map((r) => [...r]);
  for (const z of slow) for (const k of z.squares) {
    const [x, y] = k.split(',').map(Number);
    if (cells[y]?.[x] === 'floor' || cells[y]?.[x] === 'stairs') cells[y][x] = 'difficult';
  }
  return { ...a, cells };
}

/** Fog / stinking cloud: 20% miss chance within 5 ft, 50% (total concealment) beyond. */
export function fogMiss(st: BattleState, att: Combatant, tgt: Combatant): number {
  if (!st.zones?.length) return 0;
  // Water Sight (oracle, Waves): sees through fog and mist — but not smoke or a stinking cloud.
  const seesMist = hasRevelation(att.sheet, 'water_sight');
  const obscured = (c: Combatant) => inKind(st, c, ['fog', 'stinking']).some((z) => !(seesMist && z.kind === 'fog' && !/smoke/i.test(z.spell)));
  if (!obscured(att) && !obscured(tgt)) return 0;
  return distanceFt(att.pos, att.sb.size, tgt.pos, tgt.sb.size) <= 5 ? 20 : 50;
}

const living = (c: Combatant) => c.sb.creatureType !== 'undead';

function webbed(z: Zone): ActiveEffect {
  return {
    id: 'webbed', name: 'Stuck in a web', source: z.name, rounds: Infinity, total: Infinity, harmful: true, spellLevel: z.spellLevel, cl: z.cl,
    mods: [{ target: 'attack', value: -2, type: 'untyped', source: 'web' }, { target: 'ability:dex', value: -4, type: 'untyped', source: 'web' }],
    flags: { stuck: true },
  };
}

/** One creature meets a zone (on casting, or on entering a square of it). Returns true if its movement must stop. */
export function zoneTouch(st: BattleState, rng: Rng, c: Combatant, z: Zone, how: 'cast' | 'enter' | 'turn'): boolean {
  if (isDead(c)) return false;
  if (z.kind === 'grease') {
    if (c.conditions.some((k) => k.id === 'prone')) return false;
    const s = rollSave(st, rng, c, 'ref', z.dc, ZONE_VS);
    pushLog(st, { kind: 'result', actor: c.id, text: s.ok ? `${c.sb.name} keeps their footing on the grease.` : `${c.sb.name} slips and falls on the grease!`, mech: [s.line], sfx: s.ok ? undefined : 'trip' });
    if (!s.ok) c.conditions.push({ id: 'prone' });
    return !s.ok;
  }
  if (z.kind === 'web') {
    if (c.effects.some((e) => e.id === 'webbed')) return true;
    if (c.liberationOn) return false; // Liberation: moving through webs as if under freedom of movement
    const s = rollSave(st, rng, c, 'ref', z.dc, ZONE_VS);
    pushLog(st, { kind: 'result', actor: c.id, text: s.ok ? `${c.sb.name} avoids the sticky strands.` : `${c.sb.name} is caught fast in the web!`, mech: [s.line] });
    if (!s.ok) addEffect(st, c, webbed(z));
    return c.effects.some((e) => e.id === 'webbed'); // false when Liberation caught it
  }
  if (z.kind === 'stinking') {
    if (!living(c) || (how === 'enter' && c.effects.some((e) => e.id === 'nauseated'))) return false;
    // Stinking cloud is a poison effect: alchemists' poison resistance applies.
    if (c.sheet && RACES[c.sheet.raceId]?.immune?.includes('poison')) {
      if (how === 'cast') pushLog(st, { kind: 'result', actor: c.id, text: `${c.sb.name} is immune to poison and ignores the stench.`, mech: [`Racial immunity: poison (${RACES[c.sheet.raceId].name})`] });
      return false;
    }
    const pr = poisonResistance(c.sheet);
    const s = rollSave(st, rng, c, 'fort', z.dc - pr, { ...ZONE_VS, poison: true });
    if (pr) s.line += ` (incl. +${pr} poison resistance)`;
    if (!s.ok) {
      const r = rng.die(4) + 1;
      addEffect(st, c, condition('nauseated', r, z.name, { spellLevel: z.spellLevel, cl: z.cl }));
      pushLog(st, { kind: 'result', actor: c.id, text: `${c.sb.name} retches in the foul cloud (nauseated ${r} rounds).`, mech: [s.line] });
    } else pushLog(st, { kind: 'result', actor: c.id, text: `${c.sb.name} holds their breath against the stench.`, mech: [s.line] });
    return false;
  }
  return false;
}

export function createZone(st: BattleState, rng: Rng, caster: Combatant, spell: { id: string; name: string }, kind: ZoneKind, squares: Pos[], rounds: number, dc: number, cl: number, level: number): Zone {
  const z: Zone = { id: `z${(st.zones?.length ?? 0) + st.log.length}`, spell: spell.id, name: spell.name, kind, casterId: caster.id, squares: squares.map(key), rounds, dc, cl, spellLevel: level };
  st.zones = [...(st.zones ?? []), z];
  const set = new Set(z.squares);
  for (const c of Object.values(st.combatants)) {
    if (isDead(c) || (c.dormantUntilRound && st.round < c.dormantUntilRound)) continue;
    if (!squaresKey(c).some((s) => set.has(s))) continue;
    zoneTouch(st, rng, c, z, 'cast');
  }
  return z;
}

/** Start of a creature's turn: its own zones tick down; a stinking cloud it stands in makes it save again. */
export function zonesStartTurn(st: BattleState, rng: Rng, c: Combatant) {
  if (!st.zones?.length) return;
  for (const z of st.zones.filter((x) => x.casterId === c.id)) {
    z.rounds -= 1;
    if (z.rounds <= 0) endZone(st, z);
  }
  for (const z of inKind(st, c, ['stinking'])) zoneTouch(st, rng, c, z, 'turn');
}

export function endZone(st: BattleState, z: Zone) {
  st.zones = (st.zones ?? []).filter((x) => x !== z);
  pushLog(st, { kind: 'system', text: `The ${z.name.toLowerCase()} ${z.kind === 'fog' || z.kind === 'stinking' ? 'disperses' : 'fades away'}.` });
  if (z.kind === 'web') {
    for (const c of Object.values(st.combatants)) {
      const w = c.effects.find((e) => e.id === 'webbed' && e.source === z.name);
      if (w && !zonesOn(st, c).some((o) => o.kind === 'web')) removeEffect(st, c, w);
      c.liberated = c.liberated?.filter((e) => !(e.id === 'webbed' && e.source === z.name));
    }
  }
}

/** Break free of a web: CMB (or Escape Artist, approximated by Dex) vs the spell DC. */
export function escapeWeb(st: BattleState, rng: Rng, c: Combatant): boolean {
  const w = c.effects.find((e) => e.id === 'webbed');
  if (!w) return false;
  const z = (st.zones ?? []).find((x) => x.kind === 'web' && x.name === w.source) ?? { dc: 10 + (w.spellLevel ?? 2) + 3 };
  const bonus = Math.max(c.sb.cmb, c.sb.mod.dex);
  const r = rng.die(20);
  const ok = r + bonus >= z.dc;
  pushLog(st, { kind: 'narration', actor: c.id, text: ok ? `${c.sb.name} tears free of the web!` : `${c.sb.name} struggles in the strands.`, mech: [`Break free: d20${bonus >= 0 ? '+' : ''}${bonus} → (${r}) = ${r + bonus} vs DC ${z.dc} ${ok ? '✔' : '✘'}`] });
  if (ok) { removeEffect(st, c, w); refreshStats(st, c); }
  return ok;
}
