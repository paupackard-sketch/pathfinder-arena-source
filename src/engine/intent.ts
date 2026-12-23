// Plain-language actions → engine actions, offline. "I swing my greatsword at Brakka" → Attack Brakka with Greatsword.
// The UI always asks "Did you mean …?" before acting; anything not understood is spoken in character instead.
import {
  arenaOf, chargePlan, current, enemiesOf, isConscious, movementBudget, profileOf, reachableSquares, twfPenalties,
  type Action, type BattleState, type Combatant,
} from './combat';
import { parseSquare, squareLabel } from './data/arenas';
import { distanceFt, inReach, pathTo } from './grid';
import { activeDomainPowers, castableSpells, channelInfo } from './magic';
import { HEXES, activeHexes } from './data/witch';
import { CONSUMABLES } from './data/consumables';
import { DIRTY_TRICKS, MANEUVERS, type DirtyTrick, type ManeuverId } from './maneuvers';
import type { AttackProfile, Pos } from './types';
import { VARIANT_LABEL, type BombVariant } from './data/alchemy';

export type Intent =
  | { kind: 'action'; action: Action; summary: string }
  | { kind: 'speech'; text: string }
  | { kind: 'unclear'; reason: string };

const has = (t: string, ...words: string[]) => words.some((w) => new RegExp(`\\b${w}\\b`).test(t));

/** Finds a creature named in the text (any word of its name), or "him/her/it/them/the enemy" → the nearest foe. */
function findCreature(st: BattleState, c: Combatant, t: string, wantFoe = true): Combatant | undefined {
  const all = Object.values(st.combatants).filter((o) => o.id !== c.id && isConscious(o));
  const named = all
    .map((o) => {
      const words = o.sb.name.toLowerCase().split(/[\s']+/).filter((w) => w.length > 2 && !['the', 'of'].includes(w));
      const hits = words.filter((w) => new RegExp(`\\b${w}`).test(t)).length;
      return { o, hits };
    })
    .filter((x) => x.hits > 0)
    .sort((a, b) => b.hits - a.hits)[0]?.o;
  if (named) return named;
  if (has(t, 'lion', 'beast', 'cat')) return all.find((o) => o.team === 'beast');
  if (!wantFoe) return undefined;
  // "him", "the enemy", or no name at all: the nearest conscious foe
  const foes = enemiesOf(st, c).filter(isConscious);
  return foes.sort((a, b) => distanceFt(c.pos, c.sb.size, a.pos, a.sb.size) - distanceFt(c.pos, c.sb.size, b.pos, b.sb.size))[0];
}

const WEAPON_WORDS: Record<string, string[]> = {
  composite_longbow: ['bow', 'longbow'], longbow: ['bow', 'longbow'], shortbow: ['bow', 'shortbow'], light_crossbow: ['crossbow', 'bolt'],
  sling: ['sling'], javelin: ['javelin', 'spear'], dagger: ['dagger', 'knife'], unarmed: ['fist', 'fists', 'punch', 'kick', 'unarmed'],
};
function findWeapon(c: Combatant, t: string): AttackProfile | undefined {
  const profs = [...c.sb.weapons, ...c.sb.naturals];
  for (const p of profs) {
    const words = [p.name.toLowerCase().replace(/^\+\d |masterwork /, ''), p.weaponId.replace(/_/g, ' '), ...(WEAPON_WORDS[p.weaponId] ?? [])];
    if (words.some((w) => w && t.includes(w))) return p;
  }
  if (has(t, 'shoot', 'fire', 'loose')) return profs.find((p) => p.kind === 'ranged');
  return undefined;
}

const findSquare = (st: BattleState, t: string): Pos | null => {
  const m = t.toUpperCase().match(/\b([A-Z]{1,2})\s?(\d{1,2})\b/g);
  for (const s of m ?? []) { const p = parseSquare(arenaOf(st), s); if (p) return p; }
  return null;
};

/** Closest reachable square in reach of `target` (approach), using only this turn's movement. */
function approach(st: BattleState, c: Combatant, target: Combatant): Pos[] | null {
  const budget = movementBudget(st, c);
  if (!budget) return null;
  const melee = profileOf(c, c.wielded);
  const reach = melee?.kind === 'melee' ? melee : undefined;
  const map = reachableSquares(st, c, budget, true);
  let best: { p: Pos; score: number } | null = null;
  for (const [k, r] of map) {
    const [x, y] = k.split(',').map(Number);
    const p = { x, y };
    const ok = reach ? inReach(p, c.sb.size, target.pos, target.sb.size, reach.reach, reach.reachOnly) : distanceFt(p, c.sb.size, target.pos, target.sb.size) <= 5;
    const score = (ok ? 10000 : -distanceFt(p, c.sb.size, target.pos, target.sb.size) * 10) - r.provokes * 100 - r.cost;
    if (!best || score > best.score) best = { p, score };
  }
  return best ? pathTo(map, best.p) : null;
}

/** Interprets free text for the creature whose turn it is. */
export function interpret(st: BattleState, input: string): Intent {
  const c = current(st);
  const raw = input.trim();
  if (!raw) return { kind: 'unclear', reason: 'Type something.' };
  // Quoted text or text that starts like dialogue is speech.
  if (/^["“']/.test(raw) || /^(say|shout|yell|taunt|tell|whisper)\b/i.test(raw)) return { kind: 'speech', text: raw.replace(/^(say|shout|yell|taunt|tell|whisper)\s+/i, '').replace(/^["“']|["”']$/g, '') };
  const t = ` ${raw.toLowerCase().replace(/[.!?,;]/g, ' ').replace(/\s+/g, ' ')} `;
  const foe = () => findCreature(st, c, t);
  const wield = profileOf(c, c.wielded) ?? c.sb.naturals[0];
  const sq = findSquare(st, t);
  const name = (o?: Combatant) => o?.sb.name ?? 'the foe';

  // --- turn management ---
  if (has(t, 'concede', 'surrender', 'yield', 'give up')) return { kind: 'action', action: { type: 'concede' }, summary: 'Concede the bout' };
  if (/\b(end( my)? turn|i'?m done|that'?s all|pass|nothing else)\b/.test(t)) return { kind: 'action', action: { type: 'endTurn' }, summary: 'End your turn' };
  if (/\b(stand up|get up|rise|on my feet)\b/.test(t)) return { kind: 'action', action: { type: 'standUp' }, summary: 'Stand up (move action, provokes)' };
  if (/\b(ready|readies|hold (an? )?(attack|blow|shot)|wait for (them|him|her|it) to come)\b/.test(t) && !/\bget ready\b|spell|cast/.test(t)) return { kind: 'action', action: { type: 'ready', what: 'attack' }, summary: 'Ready an attack for the first foe who comes within reach' };
  if (has(t, 'total defense', 'full defense', 'turtle') || /\bdefend\b/.test(t)) return { kind: 'action', action: { type: 'totalDefense' }, summary: 'Total defense (+4 dodge AC, no AoOs)' };

  // --- toggles ---
  if (/power ?attack/.test(t)) { const on = !/\b(off|stop|no|without|disable)\b/.test(t); return { kind: 'action', action: { type: 'toggle', key: 'powerAttack', value: on }, summary: `Power Attack ${on ? 'on' : 'off'}` }; }
  if (/combat expertise/.test(t)) { const on = !/\b(off|stop|no|without)\b/.test(t); return { kind: 'action', action: { type: 'toggle', key: 'combatExpertise', value: on }, summary: `Combat Expertise ${on ? 'on' : 'off'}` }; }
  if (/fight(ing)? defensively/.test(t)) { const on = !/\b(off|stop|no)\b/.test(t); return { kind: 'action', action: { type: 'toggle', key: 'fightingDefensively', value: on }, summary: `Fight defensively ${on ? 'on' : 'off'}` }; }

  // --- items ---
  for (const id of [...new Set(c.items ?? [])]) {
    const it = CONSUMABLES[id];
    const words = it.name.toLowerCase().replace(/^(potion|scroll) of /, '').split(' ').filter((w) => w.length > 3);
    const mentioned = words.some((w) => t.includes(w)) || (it.kind === 'potion' && has(t, 'potion', 'drink', 'quaff') && words.some((w) => t.includes(w.slice(0, 5))))
      || (id === 'smokestick' && has(t, 'smoke')) || (id === 'tanglefoot_bag' && has(t, 'tanglefoot', 'glue')) || (id === 'alchemists_fire' && /alchemist|fire bomb|firebomb/.test(t));
    if (!mentioned) continue;
    if (it.kind === 'thrown') { const f = foe(); return { kind: 'action', action: { type: 'useItem', item: id, target: f?.id }, summary: `Throw a ${it.name.toLowerCase()} at ${name(f)}` }; }
    return { kind: 'action', action: { type: 'useItem', item: id }, summary: it.kind === 'potion' ? `Drink a ${it.name.toLowerCase()}` : it.kind === 'scroll' ? `Read a ${it.name.toLowerCase()}` : it.kind === 'wand' ? `Use a ${it.name.toLowerCase()}` : `Light a ${it.name.toLowerCase()}` };
  }
  if (has(t, 'drink', 'quaff') && (c.items ?? []).some((x) => x.startsWith('potion'))) {
    const id = (c.items ?? []).find((x) => x === 'potion_clw') ?? (c.items ?? []).find((x) => x.startsWith('potion'))!;
    return { kind: 'action', action: { type: 'useItem', item: id }, summary: `Drink a ${CONSUMABLES[id].name.toLowerCase()}` };
  }

  // --- spells, channel, domain powers ---
  if (has(t, 'channel')) return channelInfo(c) ? { kind: 'action', action: { type: 'channel' }, summary: `Channel ${channelInfo(c)!.kind} energy (30-ft burst)` } : { kind: 'unclear', reason: 'Only clerics channel energy.' };
  for (const hex of activeHexes(c.sheet)) {
    const def = HEXES[hex];
    if (def.passive || !t.includes(def.name.toLowerCase())) continue;
    const f = findCreature(st, c, t, true);
    if (!f) return { kind: 'unclear', reason: `${def.name} on whom?` };
    const option = /ac|armou?r|defen/.test(t) ? 'ac' : /save/.test(t) ? 'saves' : 'attack';
    return { kind: 'action', action: { type: 'hex', hex, target: f.id, option }, summary: `${def.name}${hex === 'evil_eye' ? ` (−2 ${option})` : ''} on ${f.sb.name}` };
  }
  if (/flicker|vanish|disappear/.test(t) && c.revelationUses && 'flicker' in c.revelationUses) return { kind: 'action', action: { type: 'flicker' }, summary: 'Flicker: turn invisible (swift action)' };
  if (/moon ?beam/.test(t)) {
    if (!c.revelationUses || !('moonbeam' in c.revelationUses)) return { kind: 'unclear', reason: 'Only a Lunar oracle with the Moonbeam revelation can do that.' };
    const f = findCreature(st, c, t, true);
    if (!f) return { kind: 'unclear', reason: 'Moonbeam at whom?' };
    return { kind: 'action', action: { type: 'moonbeam', target: f.id }, summary: `Moonbeam at ${f.sb.name}` };
  }
  for (const p of activeDomainPowers(c)) {
    if (t.includes(p.name.toLowerCase()) || t.includes(p.name.toLowerCase().split(' ')[1])) {
      const ally = findCreature(st, c, t, false) ?? c;
      return { kind: 'action', action: { type: 'domainPower', power: p.id, target: ally.id }, summary: `${p.name} on ${ally.id === c.id ? 'yourself' : ally.sb.name}` };
    }
  }
  const spells = castableSpells(c).filter((k) => k.left > 0).sort((a, b) => b.spell.name.length - a.spell.name.length);
  const spell = spells.find((k) => t.includes(k.spell.name.toLowerCase()) || t.includes(k.spell.name.toLowerCase().replace(/'/g, '')))
    ?? spells.find((k) => k.spell.name.split(' ').filter((w) => w.length > 4).some((w) => t.includes(w.toLowerCase())));
  if (spell && /\b(cast|spell|use|throw|hurl|fire|send|call|summon|invoke|conjure)\b/.test(t) || (spell && t.includes(spell.spell.name.toLowerCase()))) {
    const s = spell!.spell;
    const pointArea = !!s.area && (s.area.origin === 'point' || s.area.shape !== 'burst');
    if (pointArea) {
      const target = sq ?? foe()?.pos;
      if (!target) return { kind: 'unclear', reason: `Where should ${s.name} go? Name a square (e.g. "at K7") or a foe.` };
      return { kind: 'action', action: { type: 'cast', spell: s.id, level: spell!.level, point: target }, summary: `Cast ${s.name} at ${squareLabel(arenaOf(st), target)}` };
    }
    if (s.who === 'self' || s.range === 'personal') return { kind: 'action', action: { type: 'cast', spell: s.id, level: spell!.level }, summary: `Cast ${s.name}` };
    const who = s.who === 'enemy' ? foe() : (has(t, 'me', 'myself', 'self') ? c : findCreature(st, c, t, false) ?? c);
    return { kind: 'action', action: { type: 'cast', spell: s.id, level: spell!.level, target: who?.id }, summary: `Cast ${s.name} on ${who?.id === c.id ? 'yourself' : name(who)}` };
  }

  // --- maneuvers ---
  const mvWords: [ManeuverId, RegExp][] = [
    ['bullRush', /bull ?rush|shove|push|ram/], ['overrun', /overrun|run (them )?over|trample|barrel through/], ['disarm', /disarm|knock (the|his|her|their) (weapon|sword|axe)/],
    ['sunder', /sunder|break (his|her|their|the)|smash (his|her|their|the)/], ['dirtyTrick', /dirty trick|sand in|throw sand|kick (him|her|them) in|blind (him|her|them)/],
    ['drag', /\bdrag\b|pull (him|her|them)/], ['reposition', /reposition|move (him|her|them)|spin (him|her|them)/], ['steal', /\bsteal|pickpocket|snatch|swipe/],
  ];
  for (const [id, re] of mvWords) {
    if (!re.test(t)) continue;
    const f = foe();
    const trick = (DIRTY_TRICKS as readonly string[]).find((x) => t.includes(x.slice(0, 5))) as DirtyTrick | undefined ?? (/sand|blind|eyes/.test(t) ? 'blinded' : undefined);
    const item = /shield/.test(t) ? 'shield' as const : /armou?r/.test(t) ? 'armor' as const : undefined;
    if (id === 'reposition' && !sq) return { kind: 'unclear', reason: 'Where to? Say e.g. "reposition Brakka to K7".' };
    return { kind: 'action', action: { type: 'maneuver', maneuver: id, target: f?.id ?? '', trick, item, to: id === 'reposition' ? sq! : undefined }, summary: `${MANEUVERS[id].name} ${name(f)}${trick ? ` (${trick})` : ''}${item ? ` — their ${item}` : ''}${id === 'reposition' && sq ? ` to ${squareLabel(arenaOf(st), sq)}` : ''}` };
  }
  if (/\btrip|sweep (his|her|their) legs|knock (him|her|them) down/.test(t)) { const f = foe(); return { kind: 'action', action: { type: 'trip', target: f?.id ?? '' }, summary: `Trip ${name(f)}` }; }
  if (/grapple|wrestle|grab|seize|tackle/.test(t)) { const f = foe(); return { kind: 'action', action: { type: 'grapple', target: f?.id ?? '' }, summary: `Grapple ${name(f)}` }; }
  if (/\bfeint|fake (out|left|right)|trick (him|her|them)/.test(t)) { const f = foe(); return { kind: 'action', action: { type: 'feint', target: f?.id ?? '' }, summary: `Feint against ${name(f)}` }; }
  if (/\bmutagen\b/.test(t)) return { kind: 'action', action: { type: 'mutagen' }, summary: 'Drink your mutagen' };
  if (/\bbomb\b/.test(t) && c.sheet?.classId === 'alchemist') {
    const f = foe();
    const variant: BombVariant = /stink/.test(t) ? 'stink' : /smoke/.test(t) ? 'smoke' : /tangle|glue|sticky/.test(t) ? 'tanglefoot' : /acid/.test(t) ? 'acid' : 'fire';
    return { kind: 'action', action: { type: 'bomb', target: f?.id ?? '', variant }, summary: `Throw a ${VARIANT_LABEL[variant].toLowerCase()} at ${name(f)}` };
  }
  if (/\b(stop|end|calm)\b.*\brag/.test(t)) return { kind: 'action', action: { type: 'rage', on: false }, summary: 'End your rage' };
  if (/\b(rage|berserk|frenzy|fly into)/.test(t)) return { kind: 'action', action: { type: 'rage', on: true }, summary: 'Fly into a rage' };
  if (/\b(hide|sneak|vanish|melt into)/.test(t)) return { kind: 'action', action: { type: 'hide' }, summary: 'Hide (Stealth)' };
  if (/\b(search|look for|scan|listen)/.test(t)) return { kind: 'action', action: { type: 'search' }, summary: 'Search for hidden foes (Perception)' };
  if (/\bwake\b/.test(t)) { const a = findCreature(st, c, t, false); return { kind: 'action', action: { type: 'wake', target: a?.id ?? '' }, summary: `Wake ${a?.sb.name ?? 'your ally'}` }; }
  if (/coup de grace|finish (him|her|them|it) off|execute|slit/.test(t)) { const f = foe(); return { kind: 'action', action: { type: 'coupDeGrace', target: f?.id ?? '', weapon: (findWeapon(c, t) ?? wield)?.key ?? '' }, summary: `Coup de grace on ${name(f)}` }; }

  // --- weapons ---
  if (/\b(draw|ready|wield|switch to|pull out|unsheathe|sheathe and draw|grab my)\b/.test(t)) {
    const w = findWeapon(c, t);
    if (w) return { kind: 'action', action: { type: 'draw', weapon: w.key }, summary: `Draw your ${w.name.toLowerCase()} (move action)` };
  }
  const attackVerb = /\b(attack|hit|strike|swing|stab|slash|cut|shoot|fire|punch|kick|smash|bash|chop|cleave|lunge|thrust|skewer|hack|bite|claw|loose)\b/.test(t);
  if (/\bcharge\b/.test(t)) {
    const f = foe(); const w = findWeapon(c, t) ?? wield;
    const plan = f && w ? chargePlan(st, c, f, w) : null;
    return plan?.ok === false ? { kind: 'unclear', reason: `Can't charge ${name(f)}: ${plan.reason}` } : { kind: 'action', action: { type: 'charge', target: f?.id ?? '', weapon: w?.key ?? '' }, summary: `Charge ${name(f)} with your ${w?.name.toLowerCase()}` };
  }
  if (attackVerb || /full attack|everything i('ve)? got|flurry|all (my )?attacks/.test(t)) {
    const f = foe();
    const w = findWeapon(c, t) ?? wield;
    if (!f || !w) return { kind: 'unclear', reason: 'No foe or weapon to attack with.' };
    if (w.key !== c.wielded && !w.natural) return { kind: 'action', action: { type: 'draw', weapon: w.key }, summary: `Draw your ${w.name.toLowerCase()} first (move action) — then attack` };
    const both = /both (blades|weapons|swords|hands)|two weapons|off ?hand|dual/.test(t) && !!twfPenalties(c);
    const full = both || /full attack|everything|flurry|all (my )?attacks|again and again|twice/.test(t);
    if (full) return { kind: 'action', action: { type: 'fullAttack', target: f.id, weapon: w.key, twf: both || undefined }, summary: `Full attack ${f.sb.name} with your ${w.name.toLowerCase()}${both ? ' and off-hand weapon' : ''}` };
    return { kind: 'action', action: { type: 'attack', target: f.id, weapon: w.key }, summary: `Attack ${f.sb.name} with your ${w.name.toLowerCase()}` };
  }

  // --- movement ---
  if (/\b(5|five)[- ]?(foot|ft) step|\bstep\b/.test(t) && sq) return { kind: 'action', action: { type: 'step', to: sq }, summary: `5-foot step to ${squareLabel(arenaOf(st), sq)}` };
  if (/\b(move|go|walk|run|head|advance|approach|close in|rush|retreat|back off|withdraw|fall back|step)\b/.test(t)) {
    const withdraw = /withdraw/.test(t);
    if (sq) {
      const budget = withdraw ? c.sb.speed * 2 : movementBudget(st, c);
      const path = pathTo(reachableSquares(st, c, budget, true, withdraw), sq);
      if (!path) return { kind: 'unclear', reason: `Can't reach ${squareLabel(arenaOf(st), sq)} this turn.` };
      return { kind: 'action', action: withdraw ? { type: 'withdraw', path } : { type: 'move', path }, summary: `${withdraw ? 'Withdraw' : 'Move'} to ${squareLabel(arenaOf(st), sq)}` };
    }
    if (/retreat|back off|fall back|away/.test(t)) return { kind: 'unclear', reason: 'Where to? Name a square, e.g. "retreat to C4".' };
    const f = findCreature(st, c, t);
    if (f) {
      const path = approach(st, c, f);
      if (!path || path.length < 2) return { kind: 'unclear', reason: `You can't get closer to ${f.sb.name} this turn.` };
      return { kind: 'action', action: { type: 'move', path }, summary: `Move toward ${f.sb.name} (to ${squareLabel(arenaOf(st), path[path.length - 1])})` };
    }
  }

  // Not an action we recognize: speak it.
  return { kind: 'speech', text: raw };
}
