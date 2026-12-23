import { parseDice, rollDice, diceAvg } from './dice';
import { intenseBonus } from './data/schools';
import { sneakSidesFor } from './data/archetypes';
import { METAMAGIC, canIntensify, capUp, parsePrepared, type Metamagic } from './data/spells';
import { SPELLS, DOMAINS, rangeFt, durationRounds, spellLevelFor, spellsPerDay, bonusSpells, type SpellDef, type DomainPower } from './data/spells';
import { hasRevelation, isSpontaneous, spellsKnownFor } from './data/oracle';
import { charmedLifeBonus } from './swash';
import { MUTAGEN_PENALTY, hasMutagen, mutagenRounds } from './data/alchemy';
import { WELL_VERSED, hasWellVersed } from './data/bard';
import { condition, hasFlag, maxFlag, type ActiveEffect } from './effects';
import { distanceFt, footprint, hasLineOfSight, inReach, inside, squaresOf, terrainAt, key } from './grid';
import { squareLabel } from './data/arenas';
import { createZone, fogMiss } from './zones';
import { CONSUMABLES, scrollDC, scrollMagicOf, wandDC, type ScrollDef, type WandDef } from './data/consumables';
import { casterStatFor } from './data/classes';
import { RACES, racialSaveBonus } from './data/races';
import { hasTrait, traitSaveBonus } from './data/traits';
import { HEXES, hasHex, hexDC } from './data/witch';
import type { AttackProfile, Pos, SaveVs } from './types';
import type { Rng } from './rng';
import {
  arenaOf, applyDamage, bondInHand, attackRoll, attackContext, attackOdds, bodyOf, hostile, isConscious, isDead, isHelpless, provoke,
  pushLog, refreshStats, threateners, insertLog, healHp, targetAC, pop, cue, rollAttack, hostileAct,
  type BattleState, type Combatant,
} from './combat';

// ---------------- slots ----------------

export interface Slot { spell: string; level: number; used: boolean; meta?: Metamagic }

/**
 * Prepared slots from the sheet (index = spell level). Level 0 spells are at-will.
 * Spontaneous casters (oracle) get open slots (`spell: '*'`) per spell level — spells per day plus bonus spells — and
 * cast any spell they know from a free slot of its level. Their spells known are stored on the combatant.
 */
export function buildSlots(c: Combatant): Slot[] {
  const sheet = c.sheet;
  if (sheet && isSpontaneous(sheet.classId)) {
    c.known = spellsKnownFor(sheet);
    const perDay = spellsPerDay(sheet.classId, sheet.level);
    const mod = c.sb.caster?.statMod ?? 0;
    const slots: Slot[] = [];
    // PF1: a caster needs a casting score of 10 + spell level to cast a spell of that level.
    const score = c.sb.abilities?.[c.sb.caster?.stat ?? 'cha'] ?? 99;
    if (c.known[0]?.length) slots.push({ spell: '*', level: 0, used: false });
    for (let L = 1; L < perDay.length; L++) { if (score < 10 + L) break; for (let i = 0; i < perDay[L] + bonusSpells(mod, L); i++) slots.push({ spell: '*', level: L, used: false }); }
    return slots;
  }
  const prepared = sheet?.spells ?? [];
  const feats = c.sb?.feats ?? sheet?.feats ?? [];
  return prepared.flatMap((ids, level) => ids.map((entry) => {
    const p = parsePrepared(entry);
    // A metamagic entry needs the feat, a spell it can apply to, and a slot exactly that many levels higher.
    const ok = p.meta && feats.includes(METAMAGIC[p.meta].feat) && canIntensify(SPELLS[p.spell])
      && spellLevelFor(SPELLS[p.spell], sheet?.classId ?? '') === level - METAMAGIC[p.meta].levelUp;
    return ok ? { spell: p.spell, level, used: false, meta: p.meta } : { spell: p.spell, level, used: false };
  }));
}

/** The metamagic on the prepared slots of this spell at this slot level (intensified shocking grasp in a 2nd-level slot). */
export const metaOf = (c: Combatant, spellId: string, level: number): Metamagic | undefined => c.slots.find((s) => s.spell === spellId && s.level === level && s.meta)?.meta;
/** The spell's own level for its save DC: a metamagic slot is higher than the spell. */
export const baseLevelOf = (c: Combatant, spellId: string, level: number) => { const m = metaOf(c, spellId, level); return m ? level - METAMAGIC[m].levelUp : level; };
/** "Intensified Shocking Grasp" for a metamagic slot. */
export const castName = (c: Combatant, spellId: string, level: number) => { const m = metaOf(c, spellId, level); return `${m ? `${METAMAGIC[m].name} ` : ''}${SPELLS[spellId]?.name ?? spellId}`; };

/** A slot that can cast this spell at this level now (prepared, or a free spontaneous slot for a known spell). */
export function findSlot(c: Combatant, spellId: string, level: number, opts: { used?: boolean } = {}): Slot | undefined {
  const knows = c.known?.[level]?.includes(spellId);
  return c.slots.find((s) => s.level === level && (s.spell === spellId || (s.spell === '*' && knows))
    && (opts.used ? s.used : !s.used || level === 0));
}
/** The level a caster casts a spell at (first slot level that can cast it), if any. */
export function slotLevelOf(c: Combatant, spellId: string): number | undefined {
  for (let L = 0; L < 10; L++) if (findSlot(c, spellId, L)) return L;
  return undefined;
}

export interface Castable { spell: SpellDef; level: number; left: number; atWill: boolean; meta?: Metamagic }

export function castableSpells(c: Combatant): Castable[] {
  if (c.known) {
    // Spontaneous: every known spell, with the free slots of its level.
    const out: Castable[] = [];
    c.known.forEach((ids, L) => {
      const free = c.slots.filter((s) => s.spell === '*' && s.level === L && (!s.used || L === 0)).length;
      for (const id of ids) if (SPELLS[id]) out.push({ spell: SPELLS[id], level: L, left: L === 0 ? (free ? 1 : 0) : free, atWill: L === 0 });
    });
    return out.sort((a, b) => a.level - b.level || a.spell.name.localeCompare(b.spell.name));
  }
  const byKey = new Map<string, Castable>();
  for (const s of c.slots) {
    const def = SPELLS[s.spell];
    if (!def) continue;
    const k = `${s.spell}:${s.level}`;
    const cur = byKey.get(k) ?? { spell: def, level: s.level, left: 0, atWill: s.level === 0, ...(s.meta ? { meta: s.meta } : {}) };
    if (!s.used || s.level === 0) cur.left += 1;
    byKey.set(k, cur);
  }
  return [...byKey.values()].sort((a, b) => a.level - b.level || a.spell.name.localeCompare(b.spell.name));
}

/** Spell save DC; Spell Focus adds +1 for its school. */
export const spellDC = (c: Combatant, level: number, school?: string) => 10 + level + (c.sb.caster?.statMod ?? 0) + (school && c.sb.feats.includes(`spell_focus:${school}`) ? 1 : 0)
  + raceDcBonus(c, school);
/** Gnome magic: +1 to the DC of the gnome's illusion spells. */
function raceDcBonus(c: Combatant, school?: string): number {
  const b = c.sheet ? RACES[c.sheet.raceId]?.spellDcBonus : undefined;
  return b && school === b.school ? b.value : 0;
}
/** What a save against this spell is against, for racial save bonuses. */
export const spellVs = (spell: { school: string; fear?: boolean; descriptors?: string[] }): SaveVs => {
  const d = spell.descriptors ?? [];
  return { spell: true, school: spell.school, fear: !!spell.fear, ...(d.includes('sonic') ? { sonic: true } : {}), ...(d.includes('language') ? { language: true } : {}),
    ...(d.includes('pattern') ? { pattern: true } : {}), ...(d.includes('figment') ? { figment: true } : {}) };
};
export const concentrationBonus = (c: Combatant) => (c.sb.caster?.cl ?? 0) + (c.sb.caster?.statMod ?? 0) + (hasTrait(c.sheet, 'focused_mind') ? 2 : 0);
export const defensiveDC = (level: number) => 15 + 2 * level;
export const casterLevel = (c: Combatant) => c.sb.caster?.cl ?? c.sb.hd;

/** Channel energy (cleric): uses/day, dice, DC. */
export function channelInfo(c: Combatant) {
  if (c.sheet?.classId !== 'cleric') return null;
  const lvl = c.sheet.level;
  return { kind: c.sheet.channel ?? 'positive', dice: `${Math.ceil(lvl / 2)}d6`, dc: 10 + Math.floor(lvl / 2) + c.sb.mod.cha + (c.sb.feats.includes('improved_channel') ? 2 : 0) + (hasTrait(c.sheet, 'sacred_conduit') ? 1 : 0), uses: 3 + c.sb.mod.cha, radius: 30 };
}

/** Domain granted powers (cleric): each has 3 + Wis modifier uses per day. */
export function domainPowers(c: Combatant): DomainPower[] {
  if (c.sheet?.classId !== 'cleric') return [];
  return (c.sheet.domains ?? []).map((d) => DOMAINS[d]?.power).filter((p): p is DomainPower => !!p);
}
export const domainPowerUses = (c: Combatant) => Math.max(1, 3 + c.sb.mod.wis);
/** Powers you choose on your turn (Adoration is a reaction and never appears in the menu). */
export const activeDomainPowers = (c: Combatant) => domainPowers(c).filter((p) => p.kind !== 'adoration' && p.kind !== 'liberation');

/** Liberation domain (APG): magic that impedes movement, which freedom of movement ignores (paralysis, web, slow,
 *  entangling spells). Only magical effects count, so tanglefoot bags, alchemist bombs and ordinary grapples don't. */
export const impedesMovement = (e: ActiveEffect) => !!e.harmful && e.spellLevel !== undefined
  && (e.id === 'paralyzed' || e.id === 'webbed' || e.id === 'entangled' || !!e.flags?.stuck || (e.id === 'staggered' && e.source === 'Slow'));

/** Liberation catches an impeding effect as it lands: the cleric moves freely (as freedom of movement) while rounds
 *  last. The first round is paid now; each later round at the start of the cleric's turn. Returns true if caught. */
function liberationCatch(st: BattleState, t: Combatant, e: ActiveEffect): boolean {
  if (!impedesMovement(e) || !domainPowers(t).some((p) => p.kind === 'liberation') || isDead(t)) return false;
  if (!t.liberationOn) {
    if ((t.powerUses?.liberation ?? 0) <= 0) return false;
    t.powerUses!.liberation -= 1;
    t.liberationOn = true;
  }
  t.liberated = [...(t.liberated ?? []).filter((x) => x.id !== e.id), e];
  pushLog(st, { kind: 'result', actor: t.id, sfx: 'shield', text: `${e.name} can't hold ${t.sb.name}: their god sets them free!`,
    mech: [`Liberation (domain power, Su): moves normally despite ${e.name}, as freedom of movement. ${t.powerUses?.liberation ?? 0} round(s) left today.`] });
  pop(st, t, 'Moves freely', 'heal');
  return true;
}

/** Start of the cleric's turn: pay another Liberation round while impeding magic is still held off, or let it land. */
export function liberationStartTurn(st: BattleState, c: Combatant) {
  if (!c.liberated?.length) { c.liberationOn = false; return; }
  if ((c.powerUses?.liberation ?? 0) > 0) {
    c.powerUses!.liberation -= 1;
    c.liberationOn = true;
    pushLog(st, { kind: 'result', actor: c.id, text: `${c.sb.name} still moves freely (Liberation).`,
      mech: [`Liberation: 1 more round against ${c.liberated.map((e) => e.name).join(', ')}. ${c.powerUses!.liberation} round(s) left today.`] });
    return;
  }
  const held = c.liberated;
  c.liberated = [];
  c.liberationOn = false;
  for (const e of held) { c.effects = c.effects.filter((x) => x.id !== e.id); c.effects.push(e); }
  refreshStats(st, c);
  pushLog(st, { kind: 'result', actor: c.id, text: `${c.sb.name}'s liberation runs out — ${held.map((e) => e.name.toLowerCase()).join(' and ')} takes hold!`,
    mech: ['Liberation: no rounds left today.'] });
  const word = effectWord(held[0]);
  if (word) pop(st, c, word, 'status');
}

/** Held-off effects keep counting down at the end of the cleric's turn. */
export function tickLiberated(c: Combatant) {
  if (!c.liberated?.length) return;
  for (const e of c.liberated) if (Number.isFinite(e.rounds)) e.rounds -= 1;
  c.liberated = c.liberated.filter((e) => e.rounds > 0);
}

/** What a remove spell (remove fear, remove paralysis) would end on this creature, held-off effects included. */
export function removable(t: Combatant, ends: { id: string; source?: string; magic?: boolean }[]): ActiveEffect[] {
  const hit = (e: ActiveEffect) => ends.some((x) => x.id === e.id && (!x.source || x.source === e.source) && (!x.magic || e.spellLevel !== undefined));
  return [...t.effects, ...(t.liberated ?? [])].filter(hit);
}

/** Love domain, Adoration: before a foe's attack roll against the cleric, an immediate action (one per round, used
 *  automatically while uses last). The attacker saves (Will, mind-affecting) or loses that attack. Returns true if the
 *  attack is thwarted. */
export function adorationReaction(st: BattleState, rng: Rng, att: Combatant, tgt: Combatant, mech: string[]): boolean {
  if (!domainPowers(tgt).some((p) => p.id === 'adoration') || (tgt.powerUses?.adoration ?? 0) <= 0) return false;
  if (tgt.immediateRound === st.round || !isConscious(tgt) || tgt.team === att.team) return false;
  if (att.sb.creatureType === 'undead') return false; // mind-affecting: undead are immune
  tgt.immediateRound = st.round;
  tgt.powerUses!.adoration -= 1;
  const dc = 10 + Math.floor((tgt.sheet?.level ?? 1) / 2) + tgt.sb.mod.wis;
  const s = rollSave(st, rng, att, 'will', dc);
  mech.push(`  ↳ Adoration (${tgt.sb.name}, immediate action, ${tgt.powerUses!.adoration} left): ${s.line}`);
  return !s.ok;
}

/** Touch an ally (or yourself): standard action, supernatural (no AoO, no concentration), 1 round. */
export function useDomainPower(st: BattleState, c: Combatant, power: DomainPower, t: Combatant) {
  const lvl = c.sheet?.level ?? 1;
  if (power.kind === 'copycat') {
    c.effects = c.effects.filter((e) => e.id !== 'copycat');
    addEffect(st, c, { id: 'copycat', name: 'Copycat (1 image)', source: c.sb.name, mods: [], images: 1, rounds: lvl, total: lvl });
    pushLog(st, { kind: 'narration', actor: c.id, sfx: 'shield', text: `A second ${c.sb.name} shimmers into being beside the first. Which one is real?`,
      mech: [`Copycat (Trickery domain, Sp): one mirror image for ${lvl} round${lvl === 1 ? '' : 's'}. ${c.powerUses?.[power.id] ?? 0} use(s) left.`] });
    pop(st, c, 'Easy to dodge', 'status');
    return;
  }
  addEffect(st, t, { id: power.id, name: power.name, source: c.sb.name, mods: power.mods(lvl), rounds: Infinity, total: 1, untilTurnOf: c.id });
  const b = power.mods(lvl)[0].value;
  pushLog(st, {
    kind: 'narration', actor: c.id, sfx: 'shield',
    text: t.id === c.id ? `${c.sb.name} calls on ${power.name.toLowerCase()} — divine strength floods their limbs.` : `${c.sb.name} touches ${t.sb.name}, granting ${power.name.toLowerCase()}.`,
    mech: [`${power.name} (domain power, Su): +${b} for 1 round. ${c.powerUses?.[power.id] ?? 0} use(s) left.`],
  });
}

// ---------------- saves ----------------

export function rollSave(st: BattleState, rng: Rng, c: Combatant, type: 'fort' | 'ref' | 'will', dc: number, vs?: SaveVs): { ok: boolean; line: string; said?: string } {
  const r = rng.die(20);
  // Racial bonuses against some effects (Hardy, Elven immunities, Illusion resistance, Fearless).
  const race = specialSaveBonus(c, vs);
  // Swashbuckler charmed life: + Cha as an immediate action when the save looks likely to fail.
  const charm = charmedLifeBonus(st, c, c.sb.saves[type] + (race?.value ?? 0), dc);
  const bonus = c.sb.saves[type] + charm + (race?.value ?? 0);
  const total = r + bonus;
  // Bard: Countersong / Distraction in range: the bard's Perform check replaces the save if it is higher.
  const song = songCheck(st, c, vs);
  const viaSong = !!song && song.check > total && song.check >= dc;
  const ok = viaSong || r === 20 || (r !== 1 && total >= dc);
  const used = c.effects.filter((e) => e.flags?.dischargeOnSave);
  if (used.length) { c.effects = c.effects.filter((e) => !e.flags?.dischargeOnSave); refreshStats(st, c); }
  // B4 (playtest 2026-12-17): every save shows its result over the figure, and a sentence says the numbers.
  pop(st, c, ok ? 'Saved!' : 'Failed save', 'info');
  const said = `${type === 'fort' ? 'Fortitude' : type === 'ref' ? 'Reflex' : 'Will'} save ${viaSong ? `${song!.check} (${song!.name}'s song)` : total} vs DC ${dc}${r === 20 ? ', natural 20' : r === 1 ? ', natural 1' : ''}`;
  return { ok, said, line: `${c.sb.name} ${type === 'fort' ? 'Fort' : type === 'ref' ? 'Reflex' : 'Will'} DC ${dc}: (${r})${bonus >= 0 ? '+' : ''}${bonus}${race ? ` (incl. +${race.value} ${race.source})` : ''}${charm ? ` (incl. +${charm} charmed life)` : ''} = ${total}${song && song.check > total ? ` — ${song.name}'s Perform check ${song.check} replaces it` : ''} ${ok ? '✔' : '✘'}` };
}

/** The best Perform check of a Countersong (sonic / language-dependent effects) or Distraction (pattern / figment) running within 30 ft of `c`. */
export function songCheck(st: BattleState, c: Combatant, vs?: SaveVs): { check: number; name: string } | undefined {
  if (!vs) return undefined;
  const want = (vs.sonic || vs.language) ? 'countersong' : (vs.pattern || vs.figment) ? 'distraction' : undefined;
  if (!want || isDead(c) || !isConscious(c)) return undefined;
  if (want === 'distraction' && hasFlag(c.effects, 'blind')) return undefined; // visual: blind creatures can't see it
  let best: { check: number; name: string } | undefined;
  for (const o of Object.values(st.combatants)) {
    const e = o.effects.find((x) => x.id === 'performance' && x.flags?.performing && x.source === want);
    if (!e || e.perf?.check === undefined || isDead(o) || !isConscious(o)) continue;
    if (o.id !== c.id && distanceFt(o.pos, o.sb.size, c.pos, c.sb.size) > 30) continue;
    if (!best || e.perf.check > best.check) best = { check: e.perf.check, name: o.sb.name };
  }
  return best;
}

export const saveChance = (c: Combatant, type: 'fort' | 'ref' | 'will', dc: number, vs?: SaveVs) =>
  Math.min(0.95, Math.max(0.05, (21 - (dc - c.sb.saves[type] - (specialSaveBonus(c, vs)?.value ?? 0))) / 20));

/** Racial and trait bonuses on saves against some effects (different bonus types, so they stack). */
function specialSaveBonus(c: Combatant, vs?: SaveVs): { value: number; source: string } | undefined {
  const r = racialSaveBonus(c.sheet?.raceId, vs), t = traitSaveBonus(c.sheet?.traits, vs);
  // Effects such as Inspire Courage (morale vs fear and charm): bonuses of one type don't stack, so take the best.
  let e: { value: number; source: string } | undefined;
  for (const x of c.effects) {
    const b = x.saveBonusVs;
    if (b && vs && ((b.fear && vs.fear) || (b.charm && vs.charm)) && b.value > (e?.value ?? 0)) e = { value: b.value, source: b.source };
  }
  // Well-versed (bard, 2nd; not archaeologists): +4 against bardic performance, sonic and language-dependent effects.
  const wv = vs && (vs.performance || vs.sonic || vs.language) && hasWellVersed(c.sheet) ? { value: WELL_VERSED, source: 'Well-versed' } : undefined;
  const parts = [r, t, e, wv].filter((x): x is { value: number; source: string } => !!x);
  if (!parts.length) return undefined;
  if (parts.length === 1) return parts[0];
  return { value: parts.reduce((s, x) => s + x.value, 0), source: parts.map((x) => x.source).join(', ') };
}

// ---------------- areas ----------------

const center = (c: { pos: Pos; size: Combatant['sb']['size'] }) => ({ x: c.pos.x + footprint(c.size) / 2, y: c.pos.y + footprint(c.size) / 2 });

/** Squares covered by an area spell (burst from a point or the caster, 15-ft cone, line). */
export function areaSquares(st: BattleState, c: Combatant, spell: SpellDef, point?: Pos): Pos[] {
  const a = arenaOf(st);
  const ar = spell.area!;
  const out: Pos[] = [];
  const passable = (p: Pos) => terrainAt(a, p) !== 'wall';
  if (ar.shape === 'square') {
    const n = ar.ft / 5;
    for (let dy = 0; dy < n; dy++) for (let dx = 0; dx < n; dx++) {
      const p = { x: point!.x + dx, y: point!.y + dy };
      if (passable(p) && p.x < a.width && p.y < a.height) out.push(p);
    }
    return out;
  }
  if (ar.shape === 'burst') {
    const originBody = ar.origin === 'caster' ? { pos: c.pos, size: c.sb.size } : { pos: point!, size: 'medium' as const };
    for (let y = 0; y < a.height; y++) for (let x = 0; x < a.width; x++) {
      const p = { x, y };
      if (!passable(p)) continue;
      const inOrigin = inside(originBody, p);
      const d = inOrigin ? 0 : distanceFt(originBody.pos, originBody.size, p, 'medium');
      if (d > ar.ft) continue;
      if (!inOrigin && !hasLineOfSight(a, { id: 'o', pos: originBody.pos, size: originBody.size, team: '' }, { id: 'p', pos: p, size: 'medium', team: '' })) continue;
      out.push(p);
    }
    return out;
  }
  const c0 = center({ pos: c.pos, size: c.sb.size });
  const dir = point ? { x: point.x + 0.5 - c0.x, y: point.y + 0.5 - c0.y } : { x: 1, y: 0 };
  const len = Math.hypot(dir.x, dir.y) || 1;
  const ux = dir.x / len, uy = dir.y / len;
  if (ar.shape === 'cone') {
    for (let y = 0; y < a.height; y++) for (let x = 0; x < a.width; x++) {
      const p = { x, y };
      if (!passable(p) || inside({ pos: c.pos, size: c.sb.size }, p)) continue;
      const d = distanceFt(c.pos, c.sb.size, p, 'medium');
      if (d > ar.ft) continue;
      const vx = x + 0.5 - c0.x, vy = y + 0.5 - c0.y;
      const cos = (vx * ux + vy * uy) / (Math.hypot(vx, vy) || 1);
      if (cos < Math.cos(Math.PI / 4) - 0.02) continue;
      if (!hasLineOfSight(a, bodyOf(c), { id: 'p', pos: p, size: 'medium', team: '' })) continue;
      out.push(p);
    }
    return out;
  }
  // line
  const seen = new Set<string>();
  const steps = (ar.ft / 5) * 4;
  for (let i = 1; i <= steps; i++) {
    const p = { x: Math.floor(c0.x + (ux * i) / 4), y: Math.floor(c0.y + (uy * i) / 4) };
    if (!passable(p)) break;
    if (inside({ pos: c.pos, size: c.sb.size }, p) || seen.has(key(p))) continue;
    seen.add(key(p));
    out.push(p);
  }
  return out;
}

export function creaturesIn(st: BattleState, squares: Pos[]): Combatant[] {
  const set = new Set(squares.map(key));
  return Object.values(st.combatants).filter((o) => !isDead(o) && !(o.dormantUntilRound && st.round < o.dormantUntilRound) && squaresOf(bodyOf(o)).some((s) => set.has(key(s))));
}

// ---------------- validation / targeting ----------------

export interface SpellPlan { ok: boolean; reason?: string; targets: Combatant[]; squares?: Pos[] }

export function planSpell(st: BattleState, c: Combatant, spellId: string, target?: string, point?: Pos): SpellPlan {
  const spell = SPELLS[spellId];
  const fail = (reason: string): SpellPlan => ({ ok: false, reason, targets: [] });
  if (!spell) return fail('Unknown spell.');
  const cl = casterLevel(c);
  if (spell.area) {
    if (spell.area.origin === 'point') {
      if (!point) return fail('Pick a square.');
      const d = distanceFt(c.pos, c.sb.size, point, 'medium');
      if (d > rangeFt(spell.range, cl)) return fail(`Out of range (${d} ft; max ${rangeFt(spell.range, cl)}).`);
      if (!hasLineOfSight(arenaOf(st), bodyOf(c), { id: 'p', pos: point, size: 'medium', team: '' })) return fail('No line of effect.');
    } else if (spell.area.shape !== 'burst' && !point) return fail('Pick a direction (a square).');
    const squares = areaSquares(st, c, spell, point);
    let targets = creaturesIn(st, squares);
    if (spell.area.origin === 'caster' && spell.area.shape === 'burst' && !targets.includes(c)) targets = [c, ...targets];
    if (spell.area.affects === 'allies') targets = targets.filter((t) => !hostile(c, t));
    return { ok: true, targets, squares };
  }
  if (spell.who === 'self' || spell.range === 'personal') return { ok: true, targets: [c] };
  // Extracts only work on the alchemist who made them (the Infusion discovery would lift this).
  if (c.sb.caster?.classId === 'alchemist' && spellLevelFor(spell, 'alchemist') !== undefined && target && target !== c.id && spell.who !== 'enemy') return fail('Extracts only affect you.');
  const t = target ? st.combatants[target] : undefined;
  if (!t) return fail('Pick a target.');
  if (spell.who === 'enemy' && !hostile(c, t)) return fail('Target an enemy.');
  if (spell.who === 'ally' && hostile(c, t)) return fail('Target yourself or an ally.');
  if (spell.humanoidOnly && t.sb.creatureType !== 'humanoid') return fail(`${spell.name} only affects humanoids.`);
  if (spell.maxHd && t.sb.hd > spell.maxHd) return fail(`Target has more than ${spell.maxHd} HD.`);
  if (spell.immunityRounds && t.effects.some((e) => e.id === `${spell.id}_immune`)) return fail(`${t.sb.name} is immune to ${spell.name} for now.`);
  if (spell.effect.kind === 'stabilize' && !(t.hp < 0 && !isDead(t))) return fail('Only a dying creature can be stabilized.');
  if (spell.effect.kind === 'remove' && !removable(t, spell.effect.ends).length) return fail(`${t.id === c.id ? 'You have' : `${t.sb.name} has`} nothing for ${spell.name} to end.`);
  if (t.id !== c.id && hostile(c, t) && !spell.attack) {
    // You can't target what you can't see: invisible foes, or foes hidden in fog beyond 5 ft.
    if (hasFlag(t.effects, 'invisible')) return fail(`You can't see ${t.sb.name} to target them.`);
    if (fogMiss(st, c, t) >= 50) return fail(`${t.sb.name} is hidden in the fog.`);
  }
  const range = spell.range === 'touch' ? (c.sb.size === 'large' ? 10 : 5) : rangeFt(spell.range, cl);
  if (t.id !== c.id && !(spell.attack === 'meleeTouch' && spellstrikeWeapon(c, t))) { // spellstrike reaches as far as the weapon
    const d = distanceFt(c.pos, c.sb.size, t.pos, t.sb.size);
    if (d > range) return fail(`Out of range (${d} ft; max ${range}).`);
    if (!hasLineOfSight(arenaOf(st), bodyOf(c), bodyOf(t))) return fail('No line of sight.');
  }
  return { ok: true, targets: [t] };
}

export function spellProfile(c: Combatant, spell: SpellDef, target?: Combatant, meta?: Metamagic, clOverride?: number): AttackProfile {
  const cl = clOverride ?? casterLevel(c);
  const melee = spell.attack === 'meleeTouch';
  const dice = spell.effect.kind === 'damage' ? spell.effect.dice(cl, capUp(meta)) : spell.effect.kind === 'dot' ? spell.effect.first : '0';
  const metal = spell.id === 'shocking_grasp' && target?.sb.metalArmor ? 3 : 0;
  return {
    key: `spell:${spell.id}`, name: spell.name, weaponId: 'spell', bonus: (melee ? c.sb.touch.melee : c.sb.touch.ranged) + metal,
    dmg: parseDice(dice), critRange: 20, critMult: 2, kind: melee ? 'melee' : 'ranged',
    reach: melee ? (c.sb.size === 'large' ? 10 : 5) : 0, reachOnly: false, rangeInc: melee ? 0 : rangeFt(spell.range, cl), twoHanded: false,
    light: true, trip: false, crossbow: true, paDamagePerStep: 0,
  };
}

// ---------------- casting ----------------

/** Casts a spell (state is already a working copy). Returns false if the spell was lost before taking effect. */
/** Exploiter wizard: is a reservoir point worth spending on this cast, and on what? DC for a spell foes save against;
 *  caster level for a damage spell whose dice still grow. Nothing for anything else (the point would be wasted). */
export function reservoirBoost(c: Combatant, spell: SpellDef, cl: number, targets: Combatant[]): { kind: 'dc' | 'cl'; by: number } | undefined {
  if (c.sheet?.classId !== 'wizard' || c.sheet.archetype !== 'exploiter' || (c.reservoir ?? 0) <= 0 || c.toggles.reservoir === false) return undefined;
  if (spellLevelFor(spell, 'wizard') === undefined) return undefined;
  const by = c.sheet.exploits?.includes('potent_magic') ? 2 : 1;
  const foes = targets.filter((t) => hostile(c, t));
  if (spell.save && spell.save.on !== 'half' && foes.length) return { kind: 'dc', by };
  const eff = spell.effect;
  if (eff.kind === 'damage' && eff.dice(cl) !== eff.dice(cl + by) && foes.length) return { kind: 'cl', by };
  if (spell.save && foes.length) return { kind: 'dc', by };
  return undefined;
}

/** Can this creature read the scroll? (PF1 Core: the spell on your class list, same kind of magic, casting score 10 + level.) */
export function scrollReadable(sheet: { classId: string; level: number } | undefined, abilities: Record<string, number> | undefined, s: ScrollDef): { ok: boolean; reason?: string } {
  const magic = sheet ? scrollMagicOf(sheet.classId, sheet.level) : undefined;
  if (!sheet || !magic) return { ok: false, reason: 'Only spellcasters can read scrolls, or a fighter trained in Use Magic Device.' };
  if (magic !== s.magic) return { ok: false, reason: `That's ${s.magic} magic; you cast ${magic} spells.` };
  const spell = SPELLS[s.spell];
  const lvl = spell ? spellLevelFor(spell, sheet.classId) : undefined;
  if (lvl === undefined) return { ok: false, reason: `${spell?.name ?? s.spell} isn't on your class's spell list.` };
  const stat = casterStatFor(sheet.classId);
  if (stat && (abilities?.[stat] ?? 0) < 10 + lvl) return { ok: false, reason: `You need ${stat.toUpperCase()} ${10 + lvl} to read a level-${lvl} spell.` };
  return { ok: true };
}

/** Use Magic Device bonus (scrolls v2), or undefined when the skill has no ranks (it is trained only). */
export const umdBonus = (sb: { skills: Partial<Record<string, number>>; trainedSkills?: string[] }): number | undefined =>
  sb.trainedSkills?.includes('useMagicDevice') ? sb.skills.useMagicDevice ?? 0 : undefined;

/** How a fighter can read a scroll (scrolls v2, Core p.108 Use Magic Device): from their own spell list, or with Use
 *  Magic Device (DC 20 + the scroll's caster level; a second check, DC 25 + spell level, when their score in the
 *  emulated class's casting ability is below 10 + the spell level). A natural 1 that fails locks that scroll for the
 *  bout (the rule's 24 hours). */
export interface ScrollRoute { ok: boolean; reason?: string; umd?: { bonus: number; dc: number; abilityDc?: number } }
export function scrollRoute(sheet: { classId: string; level: number } | undefined, sb: { abilities: Record<string, number>; skills: Partial<Record<string, number>>; trainedSkills?: string[] } | undefined, s: ScrollDef, locked?: string[]): ScrollRoute {
  const own = scrollReadable(sheet, sb?.abilities, s);
  if (own.ok) return own;
  const umd = sb ? umdBonus(sb) : undefined;
  if (umd === undefined) return own;
  if (locked?.includes(s.id)) return { ok: false, reason: 'You rolled a 1 on this scroll: it won\'t answer you again this bout.' };
  // the emulated class: the reader picks the casting ability that suits them best (arcane: Int or Cha; divine: Wis or Cha)
  const a = sb!.abilities, score = s.magic === 'arcane' ? Math.max(a.int ?? 0, a.cha ?? 0) : Math.max(a.wis ?? 0, a.cha ?? 0);
  return { ok: true, umd: { bonus: umd, dc: 20 + s.cl, abilityDc: score < 10 + s.level ? 25 + s.level : undefined } };
}
/** Who can use a wand (spell trigger, Core): anyone with its spell on their class list, at any level and with no
 *  ability score needed (alchemists' extracts aren't spells), or Use Magic Device, DC 20. A failure keeps the charge. */
export function wandRoute(sheet: { classId: string; level: number } | undefined, sb: { skills: Partial<Record<string, number>>; trainedSkills?: string[] } | undefined, w: WandDef, locked?: string[]): ScrollRoute {
  const spell = SPELLS[w.spell];
  if (sheet && spell && sheet.classId !== 'alchemist' && spellLevelFor(spell, sheet.classId) !== undefined) return { ok: true };
  const umd = sb ? umdBonus(sb) : undefined;
  if (umd === undefined) return { ok: false, reason: `${spell?.name ?? w.spell} isn't on your class's spell list (Use Magic Device would let you try).` };
  if (locked?.includes(w.id)) return { ok: false, reason: 'You rolled a 1 on this wand: it won\'t answer you again this bout.' };
  return { ok: true, umd: { bonus: umd, dc: 20 } };
}
/** A scroll or a wand: how this fighter can use it. */
export const spellItemRoute = (c: Combatant, it: ScrollDef | WandDef): ScrollRoute =>
  it.kind === 'wand' ? wandRoute(c.sheet, c.sb, it, c.umdLocked) : scrollRoute(c.sheet, c.sb, it, c.umdLocked);

/** Use a wand charge: the UMD check if needed (a failure keeps the charge), then the spell at the wand's CL and DC. */
export function useWand(st: BattleState, rng: Rng, c: Combatant, w: WandDef, target?: string, point?: Pos, prebuffRound?: number): boolean {
  const route = wandRoute(c.sheet, c.sb, w, c.umdLocked);
  if (route.umd && !umdCheck(st, rng, c, w, route.umd.bonus, route.umd.dc, 'use a wand')) return false;
  c.items = removeOne(c.items ?? [], w.id);
  castSpell(st, rng, c, w.spell, w.level, target, point, prebuffRound, { name: w.name, cl: w.cl, dc: wandDC(w), wand: true });
  return true;
}

/** One Use Magic Device check against an item (a natural 1 that fails locks the item for the bout). */
function umdCheck(st: BattleState, rng: Rng, c: Combatant, it: { id: string; name: string }, bonus: number, dc: number, what: string): boolean {
  const r = rng.die(20), ok = r + bonus >= dc;
  pushLog(st, { kind: 'result', actor: c.id, text: ok ? `${c.sb.name} coaxes the ${it.name.toLowerCase()} into answering.` : `The ${it.name.toLowerCase()} stays silent for ${c.sb.name}.`,
    mech: [`Use Magic Device (${what}): d20+${bonus} → (${r}) = ${r + bonus} vs DC ${dc} ${ok ? '✔' : r === 1 ? '✘ natural 1: it won\'t work for them again this bout' : '✘ nothing happens; nothing is used up'}`] });
  if (!ok && r === 1) c.umdLocked = [...(c.umdLocked ?? []), it.id];
  return ok;
}

/** The chance a scroll read or a wand charge goes off (UMD check(s), or the caster level check), for the AI and the menu. */
export function scrollChance(c: Combatant, s: ScrollDef | WandDef): number {
  if (s.kind === 'wand') {
    const w = wandRoute(c.sheet, c.sb, s, c.umdLocked);
    return !w.ok ? 0 : w.umd ? Math.min(1, Math.max(0, (21 - (w.umd.dc - w.umd.bonus)) / 20)) : 1;
  }
  const r = scrollRoute(c.sheet, c.sb, s, c.umdLocked);
  if (!r.ok) return 0;
  const p = (dc: number, bonus: number) => Math.min(1, Math.max(0, (21 - (dc - bonus)) / 20));
  if (r.umd) return p(r.umd.dc, r.umd.bonus) * (r.umd.abilityDc ? p(r.umd.abilityDc, r.umd.bonus) : 1);
  const own = casterLevel(c);
  return own >= s.cl ? 1 : Math.min(0.95, p(s.cl + 1, own));
}

/** Read a scroll: caster level check if the scroll's CL is above yours (failure: nothing happens, the scroll is kept),
 *  then the spell at the scroll's CL and DC through the normal casting checks. Returns whether the scroll was used.
 *  A reader without the spell on their list uses Use Magic Device instead (scrolls v2); the scroll's caster level is
 *  then used as it is, with no caster level check (RULES_REVIEW: UMD and the scroll caster level check). */
export function readScroll(st: BattleState, rng: Rng, c: Combatant, s: ScrollDef, target?: string, point?: Pos, prebuffRound?: number): boolean {
  const route = scrollRoute(c.sheet, c.sb, s, c.umdLocked);
  if (route.umd) {
    const u = route.umd;
    const check = (dc: number, what: string) => umdCheck(st, rng, c, s, u.bonus, dc, what);
    if (!check(u.dc, 'use a scroll')) return false;
    if (u.abilityDc !== undefined && !check(u.abilityDc, 'emulate the casting ability')) return false;
  }
  const own = casterLevel(c);
  if (!route.umd && own < s.cl) {
    const r = rng.die(20), ok = r !== 1 && r + own >= s.cl + 1;
    pushLog(st, { kind: 'result', actor: c.id, text: ok ? `${c.sb.name} works through the hard words of the ${s.name.toLowerCase()}.` : `The ${s.name.toLowerCase()} is beyond ${c.sb.name} — the words won't come.`,
      mech: [`Scroll caster level check: d20+${own} → (${r}) = ${r + own} vs DC ${s.cl + 1} ${ok ? '✔' : '✘ nothing happens; the scroll is kept'}`] });
    if (!ok) return false;
  }
  c.items = removeOne(c.items ?? [], s.id);
  castSpell(st, rng, c, s.spell, s.level, target, point, prebuffRound, { name: s.name, cl: s.cl, dc: scrollDC(s), scroll: true });
  return true;
}

export function castSpell(st: BattleState, rng: Rng, c: Combatant, spellId: string, level: number, target?: string, point?: Pos, prebuffRound?: number, item?: { name: string; cl: number; sla?: boolean; dc?: number; scroll?: boolean; wand?: boolean }): boolean {
  const spell = SPELLS[spellId];
  const slot = item ? undefined : findSlot(c, spellId, level);
  if (!slot && !item) throw new Error('No prepared slot.');
  const plan = planSpell(st, c, spellId, target, point);
  if (!plan.ok) throw new Error(plan.reason);
  if (slot && level > 0) slot.used = true;
  if (prebuffRound === undefined) cue(st, c, 'cast', target, { spell: spellId, point, squares: 'squares' in plan ? plan.squares : undefined });
  // Metamagic: concentration uses the slot's level; the save DC and everything else use the spell's own level.
  const meta = slot?.meta;
  const slotLevel = level;
  if (meta) level -= METAMAGIC[meta].levelUp;
  const up = capUp(meta);
  const mech: string[] = [];
  const name = c.sb.name;
  const head = prebuffRound !== undefined ? `Pre-buff round ${prebuffRound}: ` : '';
  const at = st.log.length;

  const extract = !item && c.sb.caster?.classId === 'alchemist';
  // Arcane bond (Core p.78): casting without the bonded object worn or in hand needs concentration DC 20 + spell level.
  if (!item && prebuffRound === undefined && c.bondKey && !bondInHand(c)) {
    const r = rng.die(20), cb = concentrationBonus(c), bdc = 20 + slotLevel;
    const ok = r + cb >= bdc;
    mech.push(`Bonded object not in hand: concentration d20+${cb} → (${r}) = ${r + cb} vs DC ${bdc} ${ok ? '✔' : '✘ spell lost'}`);
    if (!ok) { pushLog(st, { kind: 'narration', actor: c.id, text: `Without their bonded object, ${name}'s ${spell.name} slips away.`, mech, sfx: 'miss' }); return false; }
  }
  if ((item && !item.scroll && !item.wand) || extract) {
    // drinking a potion or an extract: the action already handled its AoO (no concentration — council: works while grappled)
  } else if (prebuffRound === undefined && c.grapple) {
    // Casting while grappled: concentration DC 10 + grappler's CMB + spell level (no AoO — grapplers can't make them).
    const holder = st.combatants[c.grapple.with];
    const r = rng.die(20), cb = concentrationBonus(c), dc = 10 + (holder?.sb.cmb ?? 0) + slotLevel;
    const ok = r + cb >= dc;
    mech.push(`Casting while grappled: concentration d20+${cb} → (${r}) = ${r + cb} vs DC ${dc} ${ok ? '✔' : '✘ spell lost'}`);
    if (!ok) { pushLog(st, { kind: 'narration', actor: c.id, text: `${name} can't finish the gestures of ${spell.name} in the grapple.`, mech, sfx: 'miss' }); return false; }
  } else if (prebuffRound === undefined) {
    // Casting provokes; casting defensively avoids that with a concentration check.
    const threatened = threateners(st, c, c.pos, false).length > 0;
    if (threatened && c.toggles.castDefensively) {
      const r = rng.die(20), cb = concentrationBonus(c), dc = defensiveDC(slotLevel);
      const ok = r + cb >= dc;
      mech.push(`Cast defensively: concentration d20+${cb} → (${r}) = ${r + cb} vs DC ${dc} ${ok ? '✔' : '✘ spell lost'}`);
      if (!ok) { pushLog(st, { kind: 'narration', actor: c.id, text: `${name}'s ${spell.name} fizzles as they try to cast it carefully.`, mech, sfx: 'miss' }); return false; }
    } else if (threatened) {
      const r = provoke(st, rng, c, c.pos, `casting ${spell.name}`, false);
      if (r.fell) return false;
      if (r.damage > 0) {
        const roll = rng.die(20), cb = concentrationBonus(c), dc = 10 + r.damage + slotLevel;
        const ok = roll + cb >= dc;
        mech.push(`Concentration after taking ${r.damage} damage: d20+${cb} → (${roll}) = ${roll + cb} vs DC ${dc} ${ok ? '✔' : '✘ spell lost'}`);
        if (!ok) { pushLog(st, { kind: 'narration', actor: c.id, text: `${name} loses the spell under the blow.`, mech, sfx: 'miss' }); return false; }
      }
    }
  }

  let cl = item ? item.cl : casterLevel(c);
  let dc = item?.dc ?? spellDC(c, level, spell.school);
  // Exploiter wizard: 1 reservoir point (free action, once per spell) for +1 CL or +1 DC (+2 with Potent Magic).
  if (!item && level > 0 && prebuffRound === undefined) {
    const boost = reservoirBoost(c, spell, cl, plan.targets);
    if (boost) {
      c.reservoir! -= 1;
      if (boost.kind === 'dc') dc += boost.by; else cl += boost.by;
      mech.push(`Arcane reservoir: +${boost.by} ${boost.kind === 'dc' ? 'save DC' : 'caster level'}${boost.by === 2 ? ' (Potent Magic)' : ''}. ${c.reservoir} point${c.reservoir === 1 ? '' : 's'} left.`);
    }
  }
  const eff = spell.effect;
  const targets = plan.targets;
  const where = point ? ` at ${squareLabel(arenaOf(st), point)}` : targets.length === 1 && targets[0].id !== c.id ? ` on ${targets[0].sb.name}` : '';
  let text = item?.sla ? `${head}${name} calls on an innate power: ${spell.name}.` : item?.scroll ? `${head}${name} reads a ${item.name.toLowerCase()}${where}.` : item?.wand ? `${head}${name} points a ${item.name.toLowerCase()}${where}.` : item ? `${head}${name} drinks a ${item.name.toLowerCase()}.` : extract ? `${head}${name} gulps down a ${spell.name.toLowerCase()} extract.` : `${head}${name} casts ${meta ? `${METAMAGIC[meta].name.toLowerCase()} ` : ''}${spell.name}${where}.`;
  let sfx: 'crit' | 'hit' | 'miss' | 'shield' | 'down' = 'shield';

  const saveFor = (t: Combatant) => (spell.save ? rollSave(st, rng, t, spell.save.type, dc, spellVs(spell)) : { ok: false, line: '' });

  // A hostile spell is an obvious threat: it breaks fascination and puts its targets "in the fight" (bard D3).
  if (prebuffRound === undefined) for (const t of targets) if (t.id !== c.id && hostile(c, t)) hostileAct(st, t);
  // An offensive spell ends the caster's invisibility (attack-roll spells end it in attackRoll, after the bonus).
  if (!spell.attack && hasFlag(c.effects, 'invisible') && (spell.who === 'enemy' || targets.some((t) => hostile(c, t)))) {
    c.effects = c.effects.filter((e) => !e.flags?.invisible);
    refreshStats(st, c);
    mech.push(`${name} becomes visible.`);
  }
  // Glitterdust outlines invisible creatures in the area (no save for that part).
  if (spell.id === 'glitterdust') {
    for (const t of targets) if (hasFlag(t.effects, 'invisible')) { t.effects = t.effects.filter((e) => !e.flags?.invisible); refreshStats(st, t); mech.push(`  ↳ ${t.sb.name} is outlined in glittering dust — no longer invisible.`); }
  }

  switch (eff.kind) {
    case 'zone': {
      const rounds = durationRounds(spell, cl);
      const squares = plan.squares ?? [];
      insertLog(st, at, { kind: 'narration', actor: c.id, text: `${text} ${ZONE_TEXT[eff.zone]}`, mech: [...mech, `${spell.name}: ${squares.length} squares, ${rounds} rounds${spell.save ? `, ${spell.save.type === 'ref' ? 'Reflex' : 'Fort'} DC ${dc}` : ''}`], sfx: 'shield' });
      createZone(st, rng, c, spell, eff.zone, squares, rounds, dc, cl, level);
      return true;
    }
    case 'spiritualWeapon': {
      const t = targets[0];
      const rounds = durationRounds(spell, cl);
      addEffect(st, c, { id: 'spiritual_weapon', name: 'Spiritual Weapon', source: name, mods: [], rounds, total: rounds, weaponTarget: t.id, spellLevel: level, cl });
      insertLog(st, at, { kind: 'narration', actor: c.id, text: `${text} A shimmering weapon of force appears beside ${t.sb.name}.`, mech: [...mech, `Spiritual Weapon: ${rounds} rounds`], sfx: 'shield' });
      spiritualWeaponAttack(st, rng, c);
      return true;
    }
    case 'damage': case 'dot': {
      // Magus spellstrike (2nd level): the touch is delivered by a free melee weapon attack instead.
      const t0 = targets[0];
      const blade = spell.attack === 'meleeTouch' && eff.kind === 'damage' ? spellstrikeWeapon(c, t0) : undefined;
      if (blade && t0) {
        addEffect(st, c, { id: 'held_charge', name: `Held charge: ${spell.name}`, source: name, mods: [], rounds: Infinity, total: Infinity, heldSpell: { id: spell.id, level, cl, dc, ...(meta ? { meta } : {}) } });
        insertLog(st, at, { kind: 'narration', actor: c.id, text: `${text} Lightning crawls along ${name}'s ${blade.name.toLowerCase()} — spellstrike!`, mech: [...mech, `Spellstrike: a free melee attack with ${blade.name} delivers ${spell.name} (weapon crit range; the spell deals ×2 on a crit). On a miss the charge is held.`], sfx: 'shield' });
        const r = rollAttack(st, rng, c, t0, blade, {}, `${blade.name} (spellstrike)`);
        pushLog(st, { kind: 'narration', actor: c.id, text: r.hit ? `${name}'s ${blade.name.toLowerCase()} strikes ${t0.sb.name}${r.crit ? ' — a critical hit!' : ''}` : `${name} swings at ${t0.sb.name} but misses — the spell stays charged in the blade.`, mech: r.mech, sfx: r.crit ? 'crit' : r.hit ? 'hit' : 'miss' });
        return true;
      }
      if (spell.attack) {
        const t = targets[0];
        const p = spellProfile(c, spell, t, meta, cl);
        const res = attackRoll(st, rng, c, t, p, { touch: true }, `${spell.name} (${spell.attack === 'meleeTouch' ? 'melee' : 'ranged'} touch)`);
        mech.push(...res.mech);
        // A miss still gets its message (it used to be dropped: no log line at all for a missed ray or touch).
        if (!res.hit) { insertLog(st, at, { kind: 'narration', actor: c.id, text: `${text} It misses ${t.sb.name}.`, mech, sfx: 'miss' }); return true; }
        let dmg = 0;
        for (let i = 0; i < (res.crit ? 2 : 1); i++) { const d = rollDice({ terms: p.dmg.terms, bonus: p.dmg.bonus + res.ctx.dmgBonus }, rng); dmg += d.total; mech.push(`  ↳ ${eff.kind === 'damage' ? eff.energy : eff.energy} damage${res.crit ? ` ×${i + 1}` : ''}: ${d.text}`); }
        if (res.ctx.sneak) { const d = rollDice({ terms: [{ count: c.sb.sneakDice, sides: (c.sheet?.classId === 'rogue' ? sneakSidesFor(c.sheet.archetype, 'spell') : undefined) ?? 6 }], bonus: 0 }, rng); dmg += d.total; mech.push(`  ↳ sneak attack: ${d.text}`); }
        const intense = eff.kind === 'damage' ? intenseBonus(c.sheet, spell.school) : 0;
        if (intense) { dmg += intense; mech.push(`  ↳ Intense Spells: +${intense}`); }
        if (spell.save?.on === 'half') { const s = saveFor(t); mech.push(`  ${s.line}`); if (s.ok) dmg = Math.floor(dmg / 2); }
        dmg = Math.max(1, dmg);
        text += ` ${res.crit ? 'A critical hit! ' : ''}${t.sb.name} takes ${dmg} damage.`;
        sfx = res.crit ? 'crit' : 'hit';
        insertLog(st, at, { kind: 'narration', actor: c.id, text, mech, sfx });
        applyDamage(st, t, dmg, c, { energy: eff.energy });
        if (eff.kind === 'damage' && eff.rider && isConscious(t)) {
          const s = rollSave(st, rng, t, eff.rider.save, dc, spellVs(spell));
          pushLog(st, { kind: 'result', actor: t.id, text: s.ok ? `${t.sb.name} shrugs off ${eff.energy === 'cold' ? 'the chill' : 'the effect'}.` : `${t.sb.name} is ${eff.rider.cond}!`, mech: [s.line] });
          if (!s.ok) addEffect(st, t, condition(eff.rider.cond, eff.rider.rounds, spell.name));
        }
        if (eff.kind === 'dot' && eff.extraRounds(cl) > 0) {
          addEffect(st, t, { id: spell.id, name: spell.name, source: name, mods: [], rounds: eff.extraRounds(cl), total: eff.extraRounds(cl), dot: { dice: eff.then, energy: eff.energy }, harmful: true, spellLevel: level, cl });
        }
        return true;
      }
      // area / save damage
      const dice = eff.kind === 'damage' ? eff.dice(cl, up) : eff.first;
      const roll = rollDice(parseDice(dice), rng);
      const intenseA = eff.kind === 'damage' ? intenseBonus(c.sheet, spell.school) : 0;
      if (intenseA) roll.total += intenseA;
      mech.push(`${spell.name}: ${roll.text}${intenseA ? ` +${intenseA} Intense Spells = ${roll.total}` : ''}${spell.save ? ` (${spell.save.type === 'ref' ? 'Reflex' : spell.save.type} DC ${dc} half)` : ''}`);
      const hits: [Combatant, number][] = [];
      for (const t of targets) {
        let dmg = roll.total;
        if (spell.save) {
          const s = saveFor(t);
          const evade = s.ok && spell.save.type === 'ref' && t.sb.flags.evasion && !isHelpless(t);
          mech.push(`  ${s.line}${evade ? ' — evasion: no damage' : ''}`);
          if (s.ok) dmg = evade ? 0 : Math.floor(dmg / 2);
          if (evade) pop(st, t, 'Evaded!', 'miss');
        }
        hits.push([t, dmg]);
      }
      text += targets.length ? ` ${hits.map(([t, d]) => `${t.sb.name} ${d}`).join(', ')}.` : ' It catches no one.';
      sfx = hits.length ? 'hit' : 'miss';
      insertLog(st, at, { kind: 'narration', actor: c.id, text, mech, sfx });
      st.batchSeq = (st.fallSeq = (st.fallSeq ?? 0) + 1); // one simultaneous effect (council: a tie if both fall)
      for (const [t, d] of hits) if (d > 0) applyDamage(st, t, d, c, { energy: eff.energy });
      st.batchSeq = undefined;
      return true;
    }
    case 'missiles': {
      const t = targets[0];
      const n = Math.min(5, 1 + Math.floor((cl - 1) / 2));
      let dmg = 0;
      for (let i = 0; i < n; i++) { const d = rollDice(parseDice('1d4+1'), rng); dmg += d.total; mech.push(`  ↳ missile ${i + 1}: ${d.text}`); }
      const intenseM = intenseBonus(c.sheet, spell.school);
      if (intenseM) { dmg += intenseM; mech.push(`  ↳ Intense Spells: +${intenseM} (once per spell)`); }
      text += ` ${n} glowing dart${n > 1 ? 's' : ''} strike${n > 1 ? '' : 's'} unerringly for ${dmg}.`;
      insertLog(st, at, { kind: 'narration', actor: c.id, text, mech, sfx: 'hit' });
      applyDamage(st, t, dmg, c);
      return true;
    }
    case 'heal': {
      const t = targets[0];
      const r = rollDice(parseDice(eff.dice(cl)), rng);
      const before = t.hp;
      const got = healHp(t, r.total, st);
      if (t.hp >= 0) t.conditions = t.conditions.filter((k) => k.id !== 'stable');
      mech.push(`Healing: ${r.text} (${before} → ${t.hp} HP${t.nonlethal ? `, ${t.nonlethal} nonlethal left` : ''})`);
      text += ` ${t.sb.name} recovers ${got} HP.`;
      insertLog(st, at, { kind: 'narration', actor: c.id, text, mech, sfx: 'shield' });
      return true;
    }
    case 'remove': {
      const t = targets[0];
      const gone = removable(t, eff.ends);
      for (const e of gone) {
        if (t.effects.includes(e)) removeEffect(st, t, e);
        else t.liberated = (t.liberated ?? []).filter((x) => x !== e);
      }
      mech.push(`${spell.name}: ends ${gone.map((e) => e.name).join(', ') || 'nothing'} on ${t.sb.name}.`);
      text += gone.length ? ` ${t.sb.name} is freed from ${gone.map((e) => e.name.toLowerCase()).join(' and ')}!` : ' Nothing happens.';
      insertLog(st, at, { kind: 'narration', actor: c.id, text, mech, sfx: 'shield' });
      return true;
    }
    case 'stabilize': {
      const t = targets[0];
      if (!t.conditions.some((k) => k.id === 'stable')) t.conditions.push({ id: 'stable' });
      insertLog(st, at, { kind: 'narration', actor: c.id, text: `${text} ${t.sb.name} stops bleeding.`, mech });
      return true;
    }
    case 'buff': {
      const rounds = durationRounds(spell, cl);
      const elapsed = prebuffRound !== undefined ? -prebuffRound : 0;
      for (const t of targets) {
        const imgs = eff.images ? rollDice(parseDice(eff.images(cl)), rng).total : undefined;
        const temp = eff.tempHp ? rollDice(parseDice(eff.tempHp(cl)), rng).total : undefined;
        addEffect(st, t, {
          id: spell.id, name: spell.name, source: name, mods: eff.mods?.(cl) ?? [], rounds: rounds - elapsed, total: rounds,
          flags: eff.flags, sizeStep: eff.sizeStep, images: imgs, tempHp: temp, spellLevel: level, cl,
        });
        if (imgs) mech.push(`  ↳ ${t.sb.name}: ${imgs} images`);
        if (temp) mech.push(`  ↳ ${t.sb.name}: +${temp} temporary HP`);
      }
      // Prayer: enemies in the burst take the mirror penalty
      if (spell.id === 'prayer' && plan.squares) {
        for (const e of creaturesIn(st, plan.squares).filter((o) => hostile(c, o))) {
          addEffect(st, e, { id: 'prayer_foe', name: 'Prayer (foe)', source: name, mods: (eff.mods?.(cl) ?? []).map((x) => ({ ...x, value: -1 })), rounds, total: rounds, harmful: true, spellLevel: level, cl });
        }
      }
      mech.unshift(`${spell.name}: ${rounds - elapsed}/${rounds} rounds${targets.length > 1 ? ` on ${targets.map((t) => t.sb.name).join(', ')}` : ''}`);
      insertLog(st, at, { kind: 'narration', actor: c.id, text, mech, sfx: 'shield' });
      return true;
    }
    case 'condition': case 'colorSpray': case 'sleep': case 'strPenalty': {
      let hdLeft = eff.kind === 'sleep' ? eff.hdTotal : 0;
      const ordered = eff.kind === 'sleep' ? [...targets].sort((a, b) => a.sb.hd - b.sb.hd) : targets;
      const lines: string[] = [];
      let strTarget: Combatant | undefined;
      let strRes: ReturnType<typeof attackRoll> | undefined;
      // Rays and touches with a condition (Ray of Enfeeblement; school powers such as Dazing Touch) need the touch attack to hit.
      if (eff.kind === 'strPenalty' || (eff.kind === 'condition' && spell.attack)) {
        strTarget = targets[0];
        const melee = spell.attack === 'meleeTouch';
        strRes = attackRoll(st, rng, c, strTarget, spellProfile(c, spell, strTarget), { touch: true }, `${spell.name} (${melee ? 'melee' : 'ranged'} touch)`);
        mech.push(...strRes.mech);
        if (!strRes.hit) { insertLog(st, at, { kind: 'narration', actor: c.id, text: `${text} ${melee ? 'The touch' : 'The ray'} misses.`, mech, sfx: 'miss' }); return true; }
      }
      for (const t of ordered) {
        if (t.id === c.id && spell.area) continue;
        if (spell.humanoidOnly && t.sb.creatureType !== 'humanoid') { lines.push(`${t.sb.name} is unaffected (not humanoid).`); continue; }
        if (eff.kind === 'sleep') {
          if (t.sb.hd > 4 || t.sb.hd > hdLeft || !isConscious(t)) { lines.push(`${t.sb.name} is unaffected (HD).`); continue; }
          hdLeft -= t.sb.hd;
        }
        if (eff.kind === 'colorSpray' && hasFlag(t.effects, 'blind')) { lines.push(`${t.sb.name} can't see the colors — immune.`); continue; }
        const s = spell.save ? rollSave(st, rng, t, spell.save.type, dc, spellVs(spell)) : { ok: false, line: '' };
        if (s.line) mech.push(`  ${s.line}`);
        if (eff.kind === 'strPenalty') {
          const r = rollDice(parseDice(eff.dice(cl)), rng);
          const pen = s.ok ? Math.floor(r.total / 2) : r.total;
          mech.push(`  ↳ Strength penalty: ${r.text}${s.ok ? ' (halved)' : ''}`);
          addEffect(st, t, { id: spell.id, name: `${spell.name} (−${pen} Str)`, source: name, mods: [{ target: 'ability:str', value: -pen, type: 'untyped', source: spell.name }], rounds: durationRounds(spell, cl), total: durationRounds(spell, cl), harmful: true, spellLevel: level, cl });
          lines.push(`${t.sb.name} weakens (−${pen} Str).`);
          continue;
        }
        if (s.ok && !(eff.kind === 'condition' && eff.onSave)) { lines.push(`${t.sb.name} resists (${s.said ?? 'saved'}).`); continue; }
        if (eff.kind === 'colorSpray') {
          if (t.sb.hd <= 2) { const r = rng.die(4) + rng.die(4); addSongFx(st, t, spell, dc, condition('unconsciousFx', r, spell.name, { spellLevel: level, cl })); lines.push(`${t.sb.name} collapses, unconscious for ${r} rounds!`); }
          else if (t.sb.hd <= 4) { const r = rng.die(4); addSongFx(st, t, spell, dc, condition('blinded', r, spell.name, { spellLevel: level, cl })); addSongFx(st, t, spell, dc, condition('stunned', r, spell.name, { spellLevel: level, cl })); lines.push(`${t.sb.name} is blinded and stunned for ${r} round${r === 1 ? '' : 's'}!`); }
          else { addSongFx(st, t, spell, dc, condition('stunned', 1, spell.name, { spellLevel: level, cl })); lines.push(`${t.sb.name} is stunned for 1 round.`); }
          continue;
        }
        if (eff.kind === 'sleep') { addSongFx(st, t, spell, dc, condition('asleep', durationRounds({ ...spell, duration: { perLevel: 1, unit: 'minute' } }, cl), spell.name, { spellLevel: level, cl })); lines.push(`${t.sb.name} slumps to the sand, asleep!`); continue; }
        // generic condition
        if (s.ok && eff.onSave) { addSongFx(st, t, spell, dc, condition(eff.onSave.cond, eff.onSave.rounds, spell.name, { spellLevel: level, cl })); lines.push(`${t.sb.name} is ${eff.onSave.cond} for ${eff.onSave.rounds} round.`); continue; }
        const rr = eff.rounds(cl);
        const rounds = typeof rr === 'string' ? rollDice(parseDice(rr), rng).total : rr;
        const extra: Partial<ActiveEffect> = { spellLevel: level, cl };
        if (eff.eachRound && spell.save) extra.flags = { saveEachRound: spell.save.type, saveDC: dc, saveVs: spellVs(spell) };
        const fx = condition(eff.cond, rounds, spell.name, extra);
        if (eff.eachRound && spell.save) fx.flags = { ...fx.flags, saveEachRound: spell.save.type, saveDC: dc, saveVs: spellVs(spell) };
        if (spell.id === 'slow') fx.mods = [...fx.mods, { target: 'attack', value: -1, type: 'untyped', source: 'Slow' }, { target: 'ac', value: -1, type: 'untyped', source: 'Slow' }, { target: 'ref', value: -1, type: 'untyped', source: 'Slow' }];
        addSongFx(st, t, spell, dc, fx);
        if (spell.immunityRounds) addEffect(st, t, { id: `${spell.id}_immune`, name: `Immune to ${spell.name}`, source: spell.name, mods: [], rounds: spell.immunityRounds, total: spell.immunityRounds });
        lines.push(`${t.sb.name} is ${fx.name.toLowerCase()}${Number.isFinite(rounds) ? ` for ${rounds} round${rounds === 1 ? '' : 's'}` : ''}${s.said ? ` (failed: ${s.said})` : ''}!`);
      }
      text += ` ${lines.join(' ') || 'Nothing happens.'}`;
      insertLog(st, at, { kind: 'narration', actor: c.id, text, mech, sfx: lines.some((l) => /!$/.test(l)) ? 'crit' : 'miss' });
      return true;
    }
    case 'dispel': {
      const t = targets[0];
      const spells = t.effects.filter((e) => e.spellLevel !== undefined).sort((a, b) => (b.spellLevel ?? 0) - (a.spellLevel ?? 0));
      const friendly = !hostile(c, t);
      const candidates = friendly ? spells.filter((e) => e.harmful) : spells.filter((e) => !e.harmful);
      let done = false;
      for (const e of candidates) {
        const r = rng.die(20), total = r + Math.min(10, cl), need = 11 + (e.cl ?? 1);
        mech.push(`Dispel ${e.name}: d20+${Math.min(10, cl)} → (${r}) = ${total} vs DC ${need} ${total >= need ? '✔' : '✘'}`);
        if (total >= need) { removeEffect(st, t, e); text += ` ${e.name} unravels!`; done = true; break; }
      }
      if (!done) text += candidates.length ? ' The magic holds.' : ' There is nothing to dispel.';
      insertLog(st, at, { kind: 'narration', actor: c.id, text, mech, sfx: done ? 'crit' : 'miss' });
      return true;
    }
  }
  return true;
}

const ZONE_TEXT: Record<'grease' | 'web' | 'fog' | 'stinking', string> = {
  grease: 'A slick of grease spreads across the sand.',
  web: 'Thick, sticky strands burst outward and cling to everything.',
  fog: 'A bank of grey fog rolls out, swallowing the arena around them.',
  stinking: 'A yellow, nauseating cloud billows up.',
};

/** Spiritual Weapon: BAB + Wis vs AC, 1d8 + 1 per 3 levels (max +5) force; finds a new foe if its target is down. */
export function spiritualWeaponAttack(st: BattleState, rng: Rng, c: Combatant) {
  const e = c.effects.find((x) => x.id === 'spiritual_weapon');
  if (!e) return;
  const cl = e.cl ?? casterLevel(c);
  const range = rangeFt('medium', cl);
  const valid = (o?: Combatant): o is Combatant => !!o && isConscious(o) && hostile(c, o) && !o.companionOf && distanceFt(c.pos, c.sb.size, o.pos, o.sb.size) <= range;
  const current = e.weaponTarget ? st.combatants[e.weaponTarget] : undefined;
  const t = valid(current) ? current
    : Object.values(st.combatants).filter(valid).sort((a, b) => distanceFt(c.pos, c.sb.size, a.pos, a.sb.size) - distanceFt(c.pos, c.sb.size, b.pos, b.sb.size))[0];
  if (!t) return;
  e.weaponTarget = t.id;
  const wis = c.sb.mod.wis;
  const bonus = c.sb.bab + wis;
  const p: AttackProfile = {
    key: 'spiritual_weapon', name: 'Spiritual weapon', weaponId: 'spell', bonus, dmg: parseDice(`1d8+${Math.min(5, Math.floor(cl / 3))}`),
    critRange: 20, critMult: 2, kind: 'melee', reach: 5, reachOnly: false, rangeInc: 0, twoHanded: false, light: true, trip: false, crossbow: false, paDamagePerStep: 0,
  };
  const { ac } = targetAC(st, null, t, p);
  const r = rng.die(20);
  let hit = r === 20 || (r !== 1 && r + bonus >= ac);
  const mech = [`Spiritual weapon: d20+${bonus} (BAB + Wis) → (${r}) = ${r + bonus} vs AC ${ac} ${hit ? '✔' : '✘'}`];
  const miss = Math.max(maxFlag(t.effects, 'concealment'), hasFlag(t.effects, 'invisible') ? 50 : 0);
  if (hit && miss) { const d = rng.die(100); mech.push(`  ↳ ${miss}% miss chance: d100 → ${d} ${d <= miss ? '✘ miss' : '✔'}`); if (d <= miss) hit = false; }
  let crit = false;
  if (hit && r === 20) { const cr = rng.die(20); crit = cr === 20 || (cr !== 1 && cr + bonus >= ac); mech.push(`  ↳ crit confirm: (${cr})+${bonus} = ${cr + bonus} ${crit ? '✔ CRITICAL' : '✘'}`); }
  if (!hit) { pushLog(st, { kind: 'narration', actor: c.id, text: `${c.sb.name}'s spiritual weapon swings at ${t.sb.name} and misses.`, mech, sfx: 'miss' }); return; }
  let dmg = 0;
  for (let i = 0; i < (crit ? 2 : 1); i++) { const d = rollDice(p.dmg, rng); dmg += d.total; mech.push(`  ↳ force damage${crit ? ` ×${i + 1}` : ''}: ${d.text}`); }
  pushLog(st, { kind: 'narration', actor: c.id, text: `${c.sb.name}'s spiritual weapon strikes ${t.sb.name} for ${dmg}.`, mech, sfx: crit ? 'crit' : 'hit' });
  applyDamage(st, t, dmg, c);
}

/** addEffect for a save-based spell effect: sonic / language-dependent / pattern / figment effects remember their save, so a Countersong or Distraction can give a new one each round. */
export function addSongFx(st: BattleState, t: Combatant, spell: SpellDef, dc: number, e: ActiveEffect) {
  if (spell.save && spell.descriptors?.length && !e.flags?.saveEachRound) e.flags = { ...e.flags, songSave: spell.save.type, saveDC: dc, saveVs: spellVs(spell) };
  addEffect(st, t, e);
}

export function addEffect(st: BattleState, t: Combatant, e: ActiveEffect) {
  if (e.rounds <= 0) return;
  if (liberationCatch(st, t, e)) return;
  // Racial immunities (duergar: paralysis).
  if (e.harmful && t.sheet && RACES[t.sheet.raceId]?.immune?.includes(e.id)) {
    pushLog(st, { kind: 'result', actor: t.id, text: `${t.sb.name} is immune to that (${RACES[t.sheet.raceId].name}).`, mech: [`Racial immunity: ${e.name}`] });
    pop(st, t, 'Ineffective', 'info');
    return;
  }
  t.effects = t.effects.filter((x) => x.id !== e.id); // same spell doesn't stack: refresh
  t.effects.push(e);
  if (e.tempHp) t.tempHp = Math.max(t.tempHp, e.tempHp);
  refreshStats(st, t);
  const word = effectWord(e);
  if (word) pop(st, t, word, e.harmful ? 'status' : 'heal');
}

/** One or two words for the message window: what an effect does to its target. */
export function effectWord(e: ActiveEffect): string | undefined {
  const byId: Record<string, string> = {
    asleep: 'Asleep', paralyzed: 'Paralyzed', blinded: 'Darkness', dazzled: 'Dazzled', stunned: 'Stunned', dazed: 'Dazed', halted: 'Halted',
    staggered: 'Staggered', nauseated: 'Nauseated', sickened: 'Sickened', shaken: 'Shaken', frightened: 'Frightened', entangled: 'Entangled',
    unconsciousFx: 'Knocked out', webbed: 'Stuck fast', fatigued: 'Fatigued', rage: 'Rage!', mutagen: 'Mutated!', invisibility: 'Vanished',
    hero_bonus: 'Heroic!', haste: 'Hasted', slow: 'Slowed', enlarge_person: 'Grew larger', reduce_person: 'Shrank',
  };
  if (byId[e.id]) return byId[e.id];
  if (e.flags?.noActions) return 'Can\'t act';
  if (e.flags?.invisible) return 'Vanished';
  if (e.dot) return 'Burning';
  if (e.images) return 'Mirror images';
  if (e.tempHp) return 'Extra HP';
  const ac = e.mods.filter((m) => m.target === 'ac');
  if (ac.some((m) => m.value > 0 && ['dodge'].includes(m.type)) || (e.flags?.concealment ?? 0) > 0) return 'Easy to dodge';
  if (ac.some((m) => m.value > 0)) return 'Armor up';
  if (ac.some((m) => m.value < 0)) return 'Easy to hit';
  if (e.mods.some((m) => m.value > 0 && (m.target === 'attack' || m.target === 'damage' || m.target.startsWith('ability:')))) return e.mods.some((m) => m.target === 'ability:str' && m.value > 0) ? 'Strength up' : 'Power up';
  if (e.mods.some((m) => m.value > 0 && ['fort', 'ref', 'will'].includes(m.target))) return 'Resist up';
  if (e.mods.some((m) => m.value < 0)) return e.harmful ? 'Weakened' : undefined;
  return undefined;
}

export function removeEffect(st: BattleState, t: Combatant, e: ActiveEffect) {
  const back: Record<string, string> = { blinded: 'Sight recovered', asleep: 'Woke up', paralyzed: 'Can move again', webbed: 'Broke free', entangled: 'Free to move', invisibility: 'Visible' };
  if (back[e.id] && !isDead(t)) pop(st, t, back[e.id], 'info');
  t.effects = t.effects.filter((x) => x !== e);
  if (e.tempHp) t.tempHp = Math.min(t.tempHp, Math.max(0, ...t.effects.map((x) => x.tempHp ?? 0)));
  refreshStats(st, t);
}

/** Who a cleric with Selective Channeling leaves out (max Cha modifier creatures, nearest first). */
export function selectiveExclusions(c: Combatant, inBurst: Combatant[], kind: 'positive' | 'negative'): Combatant[] {
  if (!c.sb.feats.includes('selective_channeling')) return [];
  const n = Math.max(0, c.sb.mod.cha);
  const unwanted = inBurst.filter((t) => t.id !== c.id && (kind === 'positive' ? hostile(c, t) : !hostile(c, t)));
  return unwanted
    .sort((a, b) => distanceFt(c.pos, c.sb.size, a.pos, a.sb.size) - distanceFt(c.pos, c.sb.size, b.pos, b.sb.size))
    .slice(0, n);
}

export function channelEnergy(st: BattleState, rng: Rng, c: Combatant) {
  const info = channelInfo(c)!;
  let targets = Object.values(st.combatants).filter((o) => !isDead(o) && !(o.dormantUntilRound && st.round < o.dormantUntilRound) && (o.id === c.id || distanceFt(c.pos, c.sb.size, o.pos, o.sb.size) <= info.radius));
  const r = rollDice(parseDice(info.dice), rng);
  const mech = [`Channel ${info.kind} energy (30-ft burst): ${r.text}${info.kind === 'negative' ? `, Will DC ${info.dc} half` : ''}`];
  // Selective Channeling: exclude up to Cha-modifier targets (enemies from healing, allies from harm).
  const excluded = selectiveExclusions(c, targets, info.kind);
  if (excluded.length) {
    targets = targets.filter((t) => !excluded.includes(t));
    mech.push(`  Selective Channeling excludes: ${excluded.map((t) => t.sb.name).join(', ')}`);
  }
  const at = st.log.length;
  if (info.kind === 'positive') {
    const healed: string[] = [];
    for (const t of targets) {
      if (t.sb.creatureType === 'undead') continue;
      const got = healHp(t, r.total, st);
      if (got > 0) healed.push(`${t.sb.name} +${got}`);
    }
    insertLog(st, at, { kind: 'narration', actor: c.id, text: `${c.sb.name} calls down a wave of healing light: ${healed.join(', ') || 'no one is hurt'}.`, mech, sfx: 'shield' });
  } else {
    const hits: [Combatant, number][] = [];
    for (const t of targets) {
      if (t.sb.creatureType === 'undead' || t.id === c.id) continue;
      const s = rollSave(st, rng, t, 'will', info.dc);
      mech.push(`  ${s.line}`);
      hits.push([t, s.ok ? Math.floor(r.total / 2) : r.total]);
    }
    insertLog(st, at, { kind: 'narration', actor: c.id, text: `${c.sb.name} unleashes a wave of negative energy: ${hits.map(([t, d]) => `${t.sb.name} ${d}`).join(', ') || 'it touches no one'}.`, mech, sfx: 'hit' });
    st.batchSeq = (st.fallSeq = (st.fallSeq ?? 0) + 1);
    for (const [t, d] of hits) if (d > 0) applyDamage(st, t, d, c);
    st.batchSeq = undefined;
  }
}

/** Pre-buff rounds (−4 … 0): self-buffs lasting ≥ 1 minute, one per round, durations reduced by elapsed rounds. */
export const removeOne = (xs: string[], id: string) => { const i = xs.indexOf(id); return i < 0 ? xs : [...xs.slice(0, i), ...xs.slice(i + 1)]; };

export function castPreBuffs(st: BattleState, rng: Rng, c: Combatant) {
  const list = (c.sheet?.preBuffs ?? []).slice(0, 5);
  const potion = (id: string) => { const it = CONSUMABLES[id.slice(5)]; return id.startsWith('item:') && it?.kind === 'potion' ? it : undefined; };
  const scrollOf = (id: string) => { const it = CONSUMABLES[id.slice(5)]; return id.startsWith('item:') && (it?.kind === 'scroll' || it?.kind === 'wand') && spellItemRoute(c, it).ok ? it : undefined; };
  const sla = (id: string) => (id.startsWith('sla:') && (c.sla?.[id.slice(4)] ?? 0) > 0 ? id.slice(4) : undefined);
  const valid = list.filter((id) => {
    if (id === 'mutagen') return hasMutagen(c.sheet) && !c.mutagenUsed;
    if (id === 'ice_armor') return hasRevelation(c.sheet, 'ice_armor');
    const s0 = sla(id);
    if (s0) return !!SPELLS[s0] && durationRounds(SPELLS[s0], c.sb.hd) >= 10;
    const p = potion(id);
    if (p) { const s = SPELLS[p.spell]; return !!s && durationRounds(s, p.cl) >= 10 && (c.items ?? []).includes(p.id); }
    const sc = scrollOf(id);
    if (sc) { const s = SPELLS[sc.spell]; return !!s && s.tags.includes('buff') && durationRounds(s, sc.cl) >= 10 && (c.items ?? []).includes(sc.id); }
    const s = SPELLS[id];
    return s && s.tags.includes('buff') && durationRounds(s, casterLevel(c)) >= 10 && slotLevelOf(c, id) !== undefined;
  });
  valid.forEach((id, i) => {
    const round = i - (valid.length - 1);
    if (id === 'mutagen') { drinkMutagen(st, c, round); return; }
    if (id === 'ice_armor') { conjureIceArmor(st, c, round); return; }
    const s0 = sla(id);
    if (s0) {
      c.sla![s0] -= 1;
      try { castSpell(st, rng, c, s0, 0, c.id, undefined, round, { name: `${SPELLS[s0].name} (spell-like ability)`, cl: c.sb.hd, sla: true }); } catch { /* skip invalid */ }
      return;
    }
    const sc = scrollOf(id);
    if (sc) { try { if (sc.kind === 'wand') useWand(st, rng, c, sc, c.id, undefined, round); else readScroll(st, rng, c, sc, c.id, undefined, round); } catch { /* skip invalid */ } return; }
    const p = potion(id);
    if (p) {
      c.items = removeOne(c.items ?? [], p.id);
      try { castSpell(st, rng, c, p.spell, 0, c.id, undefined, round, { name: p.name, cl: p.cl }); } catch { /* skip invalid */ }
      return;
    }
    const lvl = slotLevelOf(c, id);
    if (lvl === undefined) return; // an earlier pre-buff used the last free slot
    try { castSpell(st, rng, c, id, lvl, c.id, undefined, round); } catch { /* skip invalid */ }
  });
}

/**
 * Alchemist mutagen (APG): +4 alchemical to Str, Dex or Con, −2 to Int, Wis or Cha, +2 natural armor; 10 min/level.
 * One per day here (brewing another takes an hour). The caller handles the action and its AoO.
 */
export function drinkMutagen(st: BattleState, c: Combatant, prebuffRound?: number) {
  const stat = c.sheet?.mutagen ?? 'str';
  const pen = MUTAGEN_PENALTY[stat];
  const lvl = c.sheet?.level ?? 1;
  const rounds = mutagenRounds(lvl) + (prebuffRound ?? 0);
  c.mutagenUsed = true;
  addEffect(st, c, {
    id: 'mutagen', name: `Mutagen (${stat.toUpperCase()})`, source: c.sb.name, rounds, total: rounds,
    mods: [
      { target: `ability:${stat}`, value: 4, type: 'alchemical', source: 'mutagen' },
      { target: `ability:${pen}`, value: -2, type: 'alchemical', source: 'mutagen' },
      { target: 'ac', value: 2, type: 'natural', source: 'mutagen' },
      // Mutagenic mauler: beastmorph (4th) +10 ft enhancement to speed; +2 melee damage in mutagenic form (6th).
      ...(c.sheet?.archetype === 'mutagenic_mauler' && lvl >= 4 ? [{ target: 'speed' as const, value: 10, type: 'enhancement' as const, source: 'beastmorph' }] : []),
      ...(c.sheet?.archetype === 'mutagenic_mauler' && lvl >= 6 ? [{ target: 'meleeDamage' as const, value: 2, type: 'untyped' as const, source: 'mutagenic mauler' }] : []),
    ],
  });
  const head = prebuffRound !== undefined ? `Pre-buff round ${prebuffRound}: ` : '';
  pushLog(st, { kind: 'narration', actor: c.id, sfx: 'shield', text: `${head}${c.sb.name} downs a bubbling mutagen — muscles twist and skin hardens.`,
    mech: [`Mutagen: +4 ${stat.toUpperCase()}, −2 ${pen.toUpperCase()}, +2 natural armor${c.sheet?.archetype === 'mutagenic_mauler' && lvl >= 4 ? ', +10 ft speed (beastmorph)' : ''}${c.sheet?.archetype === 'mutagenic_mauler' && lvl >= 6 ? ', +2 melee damage' : ''} for ${rounds} rounds.`] });
}

/** Ice Armor (oracle, Waves): +4 armor bonus (no check penalty, no spell failure), 1 hour per oracle level. */
export function conjureIceArmor(st: BattleState, c: Combatant, prebuffRound?: number) {
  const rounds = 600 * (c.sheet?.level ?? 1) + (prebuffRound ?? 0);
  addEffect(st, c, { id: 'ice_armor', name: 'Ice Armor (+4 armor)', source: c.sb.name, rounds, total: rounds, mods: [{ target: 'ac', value: 4, type: 'armor', source: 'ice armor' }] });
  pushLog(st, { kind: 'narration', actor: c.id, sfx: 'shield', text: `${prebuffRound !== undefined ? `Pre-buff round ${prebuffRound}: ` : ''}${c.sb.name} draws water from the air — it freezes into gleaming armor.`,
    mech: ['Ice Armor (revelation): +4 armor bonus to AC (doesn\'t stack with worn armor; the better one counts).'] });
}

/** The melee weapon a magus (2nd+) spellstrikes with against this target, if any (in hand and in reach). */
export function spellstrikeWeapon(c: Combatant, t?: Combatant): AttackProfile | undefined {
  if (!t || c.sheet?.classId !== 'magus' || c.sheet.level < 2 || c.toggles.spellstrike === false) return undefined;
  const p = c.sb.weapons.find((w) => w.key === c.wielded);
  if (!p || p.kind !== 'melee' || p.weaponId === 'unarmed') return undefined;
  return inReach(c.pos, c.sb.size, t.pos, t.sb.size, p.reach, p.reachOnly) ? p : undefined;
}

/** A held touch spell goes off through a weapon hit: spell damage (×2 on a crit), energy type, riders. */
export function dischargeHeld(st: BattleState, rng: Rng, c: Combatant, t: Combatant, held: ActiveEffect, crit: boolean, mech: string[]): boolean {
  const h = held.heldSpell!;
  const spell = SPELLS[h.id];
  c.effects = c.effects.filter((e) => e !== held);
  refreshStats(st, c);
  if (!spell || spell.effect.kind !== 'damage') return false;
  const eff = spell.effect;
  let dmg = 0;
  for (let i = 0; i < (crit ? 2 : 1); i++) { const d = rollDice(parseDice(eff.dice(h.cl, capUp(h.meta))), rng); dmg += d.total; mech.push(`  ↳ ${spell.name} (spellstrike) ${eff.energy}${crit ? ` ×${i + 1}` : ''}: ${d.text}`); }
  // Shocking grasp: +3 to hit vs metal armor applies to touch attacks only — a spellstrike uses the weapon's roll.
  return applyDamage(st, t, Math.max(1, dmg), c, { energy: eff.energy });
}

/** Expected value helpers for previews and the AI. */
export function spellExpectation(st: BattleState, c: Combatant, spellId: string, level: number, plan: SpellPlan): { dmg: number; control: number; lines: string[] } {
  const spell = SPELLS[spellId];
  const cl = casterLevel(c);
  const meta = metaOf(c, spellId, level);
  const dc = spellDC(c, baseLevelOf(c, spellId, level), spell.school);
  const eff = spell.effect;
  const lines: string[] = [];
  let dmg = 0, control = 0;
  const sign = (t: Combatant) => (hostile(c, t) ? 1 : -1);
  for (const t of plan.targets) {
    const pFail = spell.save ? 1 - saveChance(t, spell.save.type, dc, spellVs(spell)) : 1;
    if (eff.kind === 'damage' || eff.kind === 'dot') {
      const avg = diceAvg(parseDice(eff.kind === 'damage' ? eff.dice(cl, capUp(meta)) : eff.first)) + (eff.kind === 'damage' ? intenseBonus(c.sheet, spell.school) : 0);
      let pHit = 1;
      if (spell.attack) {
        const ctx = attackContext(st, c, t, spellProfile(c, spell, t, meta), { touch: true });
        if (!ctx.ok) { lines.push(`${t.sb.name}: ${ctx.reason}`); continue; }
        pHit = attackOdds(ctx, spellProfile(c, spell, t, meta), c.sb.sneakDice).pHit;
        lines.push(`${t.sb.name}: ${Math.round(pHit * 100)}% to hit (touch AC ${ctx.ac})`);
      }
      const half = spell.save?.on === 'half';
      const e = pHit * avg * (half ? pFail + (1 - pFail) / 2 : 1) * (eff.kind === 'dot' ? 1 + eff.extraRounds(cl) : 1);
      if (spell.save) lines.push(`${t.sb.name}: fails ${spell.save.type === 'ref' ? 'Reflex' : spell.save.type === 'fort' ? 'Fort' : 'Will'} DC ${dc} ${Math.round(pFail * 100)}%`);
      dmg += sign(t) * e;
    } else if (eff.kind === 'missiles') {
      dmg += Math.min(5, 1 + Math.floor((cl - 1) / 2)) * 3.5 + intenseBonus(c.sheet, spell.school);
    } else if (eff.kind === 'condition' || eff.kind === 'colorSpray' || eff.kind === 'sleep') {
      if (t.id === c.id && spell.area) continue;
      if (spell.humanoidOnly && t.sb.creatureType !== 'humanoid') { lines.push(`${t.sb.name}: immune (not humanoid)`); continue; }
      if (eff.kind === 'colorSpray' && hasFlag(t.effects, 'blind')) { lines.push(`${t.sb.name}: immune (blind)`); continue; }
      if (eff.kind === 'sleep' && t.sb.hd > 4) { lines.push(`${t.sb.name}: immune (more than 4 HD)`); continue; }
      if ((eff.kind === 'sleep' || (eff.kind === 'condition' && eff.cond === 'asleep')) && t.sheet && RACES[t.sheet.raceId]?.immune?.includes('asleep')) { lines.push(`${t.sb.name}: immune (racial)`); continue; }
      const already = (eff.kind === 'condition' && t.effects.some((x) => x.id === eff.cond)) || isHelpless(t) || hasFlag(t.effects, 'noActions');
      const weight = eff.kind === 'sleep' ? 40 : eff.kind === 'colorSpray' ? (t.sb.hd <= 2 ? 40 : t.sb.hd <= 4 ? 25 : 8)
        : eff.kind === 'condition' ? ({ paralyzed: 45, blinded: 22, frightened: 14, halted: 10, dazed: 10, staggered: 14, shaken: 5, dazzled: 2 } as Record<string, number>)[eff.cond] ?? 6 : 6;
      control += already ? 0 : sign(t) * pFail * weight;
      lines.push(`${t.sb.name}: fails ${spell.save?.type ?? ''} DC ${dc} ${Math.round(pFail * 100)}%`);
    } else if (eff.kind === 'heal') {
      const missing = t.sb.hpMax - t.hp;
      const avg = diceAvg(parseDice(eff.dice(cl)));
      control += (hostile(c, t) ? -1 : 1) * Math.min(missing, avg) * (t.hp < t.sb.hpMax / 2 ? 1.2 : 0.4);
      lines.push(`Heals ~${avg.toFixed(0)} (missing ${missing})`);
    } else if (eff.kind === 'strPenalty') {
      control += pFail * 6;
    } else if (eff.kind === 'zone') {
      if (eff.zone === 'fog') continue;
      if (eff.zone === 'stinking' && t.sb.creatureType === 'undead') continue;
      if (eff.zone === 'grease' && t.conditions.some((k) => k.id === 'prone')) continue;
      if (eff.zone === 'web' && hasFlag(t.effects, 'stuck')) continue;
      const weight = eff.zone === 'stinking' ? 24 : eff.zone === 'web' ? 20 : 7;
      control += sign(t) * pFail * weight;
      lines.push(`${t.sb.name}: fails ${spell.save?.type === 'fort' ? 'Fort' : 'Reflex'} DC ${dc} ${Math.round(pFail * 100)}%`);
    } else if (eff.kind === 'spiritualWeapon') {
      const p = { bonus: c.sb.bab + c.sb.mod.wis };
      const ac = targetAC(st, null, t, null).ac;
      const pHit = Math.min(0.95, Math.max(0.05, (21 - (ac - p.bonus)) / 20));
      const per = 4.5 + Math.min(5, Math.floor(cl / 3));
      dmg += pHit * per * Math.min(3, durationRounds(spell, cl));
      lines.push(`${t.sb.name}: ${Math.round(pHit * 100)}% to hit (AC ${ac}) each round for ${durationRounds(spell, cl)} rounds`);
    }
  }
  if (eff.kind === 'zone' && eff.zone === 'fog') control += 2;
  return { dmg, control, lines };
}

export { isHelpless };

// ---------------- witch hexes ----------------

export type EvilEyeTarget = 'ac' | 'attack' | 'saves';

/** Can the witch use this hex on this target now? (Supernatural: standard action, no AoO, no concentration.) */
export function planHex(st: BattleState, c: Combatant, hex: string, t?: Combatant): { ok: true; dc: number } | { ok: false; reason: string } {
  const def = HEXES[hex];
  if (!def || !hasHex(c.sheet, hex) || def.passive) return { ok: false, reason: 'You can’t use that hex in battle.' };
  if (!t) return { ok: false, reason: 'Choose a target.' };
  if (!isConscious(t) && hex !== 'agony') return { ok: false, reason: `${t.sb.name} is already down.` };
  if (distanceFt(c.pos, c.sb.size, t.pos, t.sb.size) > def.range) return { ok: false, reason: `Out of range (max ${def.range} ft).` };
  if (hasFlag(t.effects, 'invisible')) return { ok: false, reason: `You can't see ${t.sb.name}.` };
  if (def.mindAffecting && t.sb.creatureType === 'undead') return { ok: false, reason: `${t.sb.name} is mindless (immune).` };
  const mark = t.hexMarks?.[`${c.id}:${hex}`];
  if (def.oncePerDay && mark && mark.retryRound !== st.round) return { ok: false, reason: `${t.sb.name} can't be targeted by ${def.name} again today.` };
  if (hex === 'slumber' && t.effects.some((e) => e.id === 'asleep')) return { ok: false, reason: `${t.sb.name} is already asleep.` };
  return { ok: true, dc: hexDC(c.sheet!, c.sb.mod.int, hex) };
}

export function useHex(st: BattleState, rng: Rng, c: Combatant, hex: string, t: Combatant, option: EvilEyeTarget = 'attack') {
  const def = HEXES[hex];
  const plan = planHex(st, c, hex, t);
  if (!plan.ok) throw new Error(plan.reason);
  const lvl = c.sheet!.level;
  const key = `${c.id}:${hex}`;
  const retry = t.hexMarks?.[key]?.retryRound === st.round;
  const s = rollSave(st, rng, t, def.save!, plan.dc);
  const mech = [`${def.name} (hex, Su, standard action, no AoO): ${s.line}${retry ? ' (Accursed Hex: second try)' : ''}`];
  let text: string;
  if (hex === 'slumber') {
    text = s.ok ? `${t.sb.name} blinks and shakes off ${c.sb.name}'s lullaby.` : `${c.sb.name} croons a lullaby — ${t.sb.name}'s eyes roll back and they topple into sleep!`;
    if (!s.ok) addEffect(st, t, condition('asleep', lvl, 'Slumber'));
  } else if (hex === 'agony') {
    text = s.ok ? `${t.sb.name} grits their teeth against ${c.sb.name}'s curse.` : `${c.sb.name} twists a knot of hair — ${t.sb.name} doubles over in agony!`;
    // "If the saving throw is failed, the target can attempt a new save each round to end the effect."
    if (!s.ok) { const n = condition('nauseated', lvl, 'Agony'); addEffect(st, t, { ...n, flags: { ...n.flags, saveEachRound: 'fort', saveDC: plan.dc } }); }
  } else {
    const rounds = s.ok ? 1 : 3 + Math.max(0, c.sb.mod.int);
    const targets = option === 'saves' ? (['fort', 'ref', 'will'] as const) : ([option] as const);
    t.effects = t.effects.filter((e) => e.id !== 'evil_eye');
    addEffect(st, t, { id: 'evil_eye', name: `Evil Eye (−2 ${option === 'ac' ? 'AC' : option === 'attack' ? 'attack' : 'saves'})`, source: c.sb.name, harmful: true,
      mods: targets.map((target) => ({ target, value: -2, type: 'untyped' as const, source: 'Evil Eye' })), rounds, total: rounds });
    text = `${c.sb.name} fixes ${t.sb.name} with the evil eye${s.ok ? ' — it only stings for a moment' : ''}.`;
    mech.push(`  ↳ −2 on ${option === 'ac' ? 'AC' : option === 'attack' ? 'attack rolls' : 'saving throws'} for ${rounds} round${rounds === 1 ? '' : 's'}`);
  }
  if (def.oncePerDay) {
    t.hexMarks = { ...t.hexMarks };
    t.hexMarks[key] = s.ok && !retry && c.sb.feats.includes('accursed_hex') ? { retryRound: st.round + 1 } : { day: true };
    if (t.hexMarks[key].retryRound) mech.push(`  ↳ Accursed Hex: ${c.sb.name} may try ${def.name} on ${t.sb.name} once more next round`);
  }
  pushLog(st, { kind: 'narration', actor: c.id, text, mech, sfx: s.ok ? 'miss' : 'hit' });
}
