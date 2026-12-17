// T2 / T3 (playtest 2026-12-17): the hero beside Training's pickers, and spell cards worked out for this hero.
// "The feat picker should make it easy to see whether the weapon is two-handed. Hero stats and equipment should be
// nearby." / "In Training, double-clicking a spell should open its full card, updated for the hero's level and stats."
import { buildStatBlock } from '../engine/character';
import { ARMORS, WEAPONS } from '../engine/data/items';
import { SPELLS, durationRounds, rangeFt } from '../engine/data/spells';
import { ABILITIES, type CharacterSheet } from '../engine/types';
import type { CardData } from './cards';
import { GameCard } from './Codex';

const HANDS: Record<string, string> = { light: 'light (one hand)', one: 'one-handed', two: 'two-handed' };
const sgn = (n: number) => `${n >= 0 ? '+' : ''}${n}`;

/** How a weapon is held, in words ("Heavy mace: one-handed, melee"). */
export function handedness(id: string, twoHand?: boolean): string {
  const w = WEAPONS[id];
  if (!w) return id;
  const hands = w.kind === 'melee' || w.kind === 'thrown' ? HANDS[w.hands] ?? w.hands : w.hands === 'two' ? 'two hands' : 'ranged';
  return `${w.name}: ${hands}${twoHand && w.hands === 'one' ? ', held in both hands' : ''}${w.kind === 'melee' ? '' : w.kind === 'thrown' ? ', thrown' : ', ranged'}`;
}

/** What a feat needs from the hero's gear, and whether the hero has it now (undefined: no gear needs). */
export function featGearNote(featId: string, g: CharacterSheet): { text: string; ok: boolean } | undefined {
  const ws = g.weapons.map((w) => WEAPONS[w.id]).filter(Boolean);
  const melee = ws.filter((w) => w.kind === 'melee');
  const shield = !!g.shield;
  switch (featId.split(':')[0]) {
    case 'power_attack': return { text: 'Any melee weapon; a two-handed one gets 1½× the damage bonus', ok: melee.length > 0 };
    case 'weapon_finesse': return { text: 'Light weapons (plus rapier, whip, spiked chain) use Dex to hit', ok: melee.some((w) => w.hands === 'light' || ['rapier', 'whip', 'spiked_chain'].includes(w.id)) };
    case 'slashing_grace': return { text: 'A one-handed slashing weapon, other hand free', ok: melee.some((w) => w.hands === 'one') && !shield };
    case 'shield_focus': case 'improved_shield_bash': case 'shield_slam': return { text: 'Needs a shield', ok: shield };
    case 'two_weapon_fighting': case 'improved_two_weapon_fighting': case 'double_slice': return { text: 'A weapon in each hand (the off-hand one light is best)', ok: melee.length >= 2 };
    case 'point_blank_shot': case 'precise_shot': case 'rapid_shot': case 'deadly_aim': return { text: 'A ranged or thrown weapon', ok: ws.some((w) => w.kind !== 'melee') };
    default: return undefined;
  }
}

/** A short hero card for Training: scores, defences, and the gear with how each weapon is held. */
export function HeroCard({ g }: { g: CharacterSheet }) {
  const sb = buildStatBlock(g);
  const armor = g.armor ? ARMORS[g.armor.id] : undefined;
  const shield = g.shield ? ARMORS[g.shield.id] : undefined;
  return (
    <aside className="panel hero-card" aria-label="Your hero">
      <b>{g.name}</b> <span className="small muted">{sb.summary}</span>
      <div className="hc-scores small">{ABILITIES.map((a) => <span key={a}>{a.toUpperCase()} {sb.abilities[a]} <span className="muted">({sgn(sb.mod[a])})</span></span>)}</div>
      <div className="small">HP {sb.hpMax} · BAB {sgn(sb.bab)} · Fort {sgn(sb.saves.fort)} · Ref {sgn(sb.saves.ref)} · Will {sgn(sb.saves.will)}</div>
      <ul className="hc-gear small">
        {g.weapons.map((w, i) => <li key={i}>⚔ {handedness(w.id, w.twoHand)}</li>)}
        {armor && <li>🛡 {armor.name} ({armor.weight} armour)</li>}
        {shield && <li>🛡 {shield.name} (shield: one hand busy)</li>}
      </ul>
    </aside>
  );
}

/** A spell's card worked out for this hero: caster level, save DC, range in feet, duration, area. */
export function heroSpellCard(g: CharacterSheet, spellId: string, level: number): CardData | null {
  const s = SPELLS[spellId.split('+')[0]];
  if (!s) return null;
  const sb = buildStatBlock(g);
  const cl = sb.caster?.cl ?? g.level;
  const stats: [string, string][] = [['Spell level', String(level)], ['Caster level', String(cl)], ['Cast', s.cast === 'full' ? 'Full round' : 'Standard action']];
  const ft = rangeFt(s.range, cl);
  stats.push(['Range', s.range === 'personal' ? 'You' : s.range === 'touch' ? 'Touch' : `${ft} ft (${s.range})`]);
  if (s.attack) stats.push(['Attack', s.attack === 'meleeTouch' ? 'Melee touch' : 'Ranged touch']);
  if (s.save) {
    const dc = 10 + level + (sb.caster?.statMod ?? 0) + (sb.feats.includes(`spell_focus:${s.school}`) ? 1 : 0);
    stats.push(['Save', `${s.save.type === 'fort' ? 'Fortitude' : s.save.type === 'ref' ? 'Reflex' : 'Will'} DC ${dc} (${s.save.on})`]);
  }
  if (s.area) stats.push(['Area', `${s.area.ft}-ft ${s.area.shape}`]);
  if (s.duration) {
    const r = durationRounds(s, cl);
    stats.push(['Duration', !Number.isFinite(r) ? 'Until used up' : r >= 10 ? `${r} rounds (${Math.round(r / 10)} min)` : `${r} round${r === 1 ? '' : 's'}`]);
    if (s.tags.includes('buff')) stats.push(['Pre-buff', r >= 10 ? 'Yes (lasts 1 minute or more)' : 'No (shorter than 1 minute)']);
  }
  return { id: `spell:${s.id}`, kind: 'spell', title: s.name, tile: s.tags.includes('heal') ? 115 : s.tags.includes('damage') ? 129 : s.tags.includes('buff') ? 116 : 130, typeLine: `${s.school} · for ${g.name}, caster level ${cl}`, stats, text: s.desc, tags: [] };
}

/** The spell card as a pop-up (Training: double-click or right-click a spell). */
export function SpellCardPop({ card, onClose }: { card: CardData; onClose: () => void }) {
  return (
    <div className="rule-card-pop" role="dialog" aria-label={card.title} onClick={onClose}>
      <div onClick={(ev) => ev.stopPropagation()}>
        <GameCard card={card} big />
        <button className="small" onClick={onClose}>Close</button>
      </div>
    </div>
  );
}
