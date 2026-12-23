// The hero page: a pixel portrait, full stats, equipment, consumables and class features in one place.
import { buildStatBlock } from '../engine/character';
import { CLASSES, RAGE_POWERS, XP_FOR_LEVEL, arcaneEnhBonus, arcanePoolSize, kiPoolSize, martialFlexUses, monkAcBonus, monkUnarmedDice, rageRounds } from '../engine/data/classes';
import { maneuverLabel } from '../engine/maneuvers';
import { RACES, traitNames } from '../engine/data/races';
import { ARMORS, WEAPONS, weaponPrice, armorPrice } from '../engine/data/items';
import { CONSUMABLES, countLabel } from '../engine/data/consumables';
import { DISCOVERIES, MUTAGEN_PENALTY, activeDiscoveries, bombDC, bombDice, bombsPerDay } from '../engine/data/alchemy';
import { fmtDice } from '../engine/dice';
import type { CharacterSheet } from '../engine/types';
import { PixelSprite, spriteFor } from './sprites';
import { StatSummary } from './Sheet';
import { portraitArtFor } from './portraitArt';
import { CURSES, MYSTERIES, activeRevelations } from '../engine/data/oracle';
import { COMBAT_STYLES, FAVORED_ENEMIES } from '../engine/data/ranger';

const sgn = (n: number) => (n >= 0 ? `+${n}` : `${n}`);

export function HeroPage({ g, onFigureBody }: { g: CharacterSheet; onFigureBody?: (b: CharacterSheet['figureBody']) => void }) {
  const sb = buildStatBlock(g);
  const cls = CLASSES[g.classId];
  const race = RACES[g.raceId];
  const next = g.level < 6 ? XP_FOR_LEVEL[g.level + 1] : null;
  const items = [...new Set(g.items ?? [])];
  const features: string[] = [];
  if (g.classId === 'barbarian') {
    features.push(`Rage: ${rageRounds(g.level, sb.mod.con)} rounds per bout (+4 Str/Con, +2 Will, −2 AC)`);
    features.push('Fast movement (+10 ft)');
    if (g.level >= 2) features.push(`Uncanny dodge${g.level >= 5 ? ', improved uncanny dodge' : ''}`);
    for (const p of RAGE_POWERS.filter((x) => x.level <= g.level)) features.push(`Rage power: ${p.name} — ${p.desc}`);
  }
  if (g.classId === 'alchemist') {
    features.push(`Bombs: ${bombsPerDay(g.level, sb.mod.int)} per bout, ${bombDice(g.level)}d6${sgn(sb.mod.int)} fire, splash ${Math.max(1, bombDice(g.level) + sb.mod.int)}, Reflex DC ${bombDC(g.level, sb.mod.int)}`);
    const m = g.mutagen ?? 'str';
    features.push(`Mutagen: +4 ${m.toUpperCase()}, −2 ${MUTAGEN_PENALTY[m].toUpperCase()}, +2 natural armor`);
    features.push('Throw Anything (Int to splash weapon damage)');
    if (g.level >= 2) features.push(`Poison resistance +${g.level >= 5 ? 4 : 2}`);
    for (const id of activeDiscoveries(g)) features.push(`Discovery: ${DISCOVERIES[id].name} — ${DISCOVERIES[id].desc}`);
  }
  if (g.classId === 'monk') {
    features.push(`Flurry of blows: ${g.level >= 6 ? 3 : 2} attacks at monk level −2, full Strength damage`);
    features.push(`Unarmed strike ${monkUnarmedDice(g.level)}; AC bonus +${monkAcBonus(g.level, sb.mod.wis)} (Wis${g.level >= 4 ? ' + level' : ''}; no armor or shield)`);
    features.push(`Stunning Fist: ${g.level} per bout, Fort DC ${10 + Math.floor(g.level / 2) + sb.mod.wis} or stunned 1 round`);
    if (g.level >= 2) features.push('Evasion: a successful Reflex save against an area means no damage');
    if (g.level >= 3) features.push(`Fast movement +${g.level >= 6 ? 20 : 10} ft; maneuver training (monk level for CMB)`);
    if (g.level >= 4) features.push(`Ki pool: ${kiPoolSize(g.level, sb.mod.wis)} points — an extra flurry attack, or +4 dodge AC as a swift action`);
  }
  if (g.classId === 'magus') {
    features.push(`Arcane pool: ${arcanePoolSize(g.level, sb.mod.int)} points; a swift action gives your weapon +${arcaneEnhBonus(g.level)} for 1 minute`);
    features.push('Spell combat: cast a spell and make a full attack (at −2) in the same round, with a one-handed weapon and a free hand');
    if (g.level >= 2) features.push('Spellstrike: touch spells go off through your weapon on a hit');
    if (g.level >= 4) features.push('Spell recall: spend arcane pool points to cast a spell again');
  }
  if (g.classId === 'brawler') {
    const mauler = g.archetype === 'mutagenic_mauler';
    if (mauler) {
      const m = g.mutagen ?? 'str';
      features.push(`Mutagenic mauler — mutagen: +4 ${m.toUpperCase()}, −2 ${MUTAGEN_PENALTY[m].toUpperCase()}, +2 natural armor${g.level >= 4 ? ', +10 ft speed (beastmorph)' : ''}${g.level >= 6 ? ', +2 melee damage' : ''}`);
    } else features.push(`Martial flexibility: ${martialFlexUses(g.level)} per bout — borrow a combat feat for 1 minute (move action${g.level >= 6 ? '; swift for one feat, two at once' : ''})`);
    features.push(`Unarmed strike ${monkUnarmedDice(g.level)} (Improved Unarmed Strike); Brawler's Cunning (Int counts as 13 for combat feats)`);
    if (g.level >= 2) features.push("Brawler's flurry: two-weapon fighting with fists and close weapons, every attack at −2, full Strength damage");
    if (g.level >= 3) features.push(`Maneuver training: +1 CMB and CMD to ${maneuverLabel(g.maneuverTraining ?? 'grapple')}`);
    if (g.level >= 4 && !mauler) features.push('AC bonus: +1 dodge in light or no armor');
    if (g.level >= 4) features.push(`Knockout: once per bout, Fort DC ${10 + Math.floor(g.level / 2) + Math.max(sb.mod.str, sb.mod.dex)} or unconscious 1d6 rounds`);
  }
  if (g.classId === 'rogue') features.push(g.archetype === 'knife_master' ? `Sneak attack +${sb.sneakDice}d8 with knives (Knife Master)` : `Sneak attack +${sb.sneakDice}d6`);
  if (g.classId === 'ranger') {
    const fe = (g.favoredEnemies ?? []).slice(0, g.level >= 5 ? 2 : 1);
    features.push(`Favored enemy: ${fe.map((t) => `${FAVORED_ENEMIES[t] ?? t} +${g.level >= 5 && (g.favoredBoost ?? fe[0]) === t ? 4 : 2}`).join(', ')} (attack and damage)`);
    if (g.level >= 2) features.push(`Combat style: ${COMBAT_STYLES[g.combatStyle ?? 'archery'].name} (bonus feats at 2nd and 6th, no prerequisites needed)`);
    if (g.level >= 4) features.push("Hunter's bond (companions): share half your favored enemy bonus with nearby allies · Spells from 4th (Wis)");
  }
  if (g.classId === 'swashbuckler') {
    features.push(`Panache ${Math.max(1, sb.mod.cha)} per bout (regain 1 on a crit or a killing blow with a light/one-handed piercing weapon)`);
    features.push('Swashbuckler finesse: Dex to hit with light/one-handed piercing weapons; Cha counts for combat-feat Int prerequisites');
    features.push('Opportune parry and riposte: spend 1 panache and an AoO to parry a melee attack (decided before the roll), then riposte');
    if (g.level >= 2) features.push(`Charmed life: + Cha to a save, ${3 + Math.floor((g.level - 2) / 4)} times per bout`);
    if (g.level >= 3) features.push(`Precise strike +${g.level} damage while you have panache; nimble +1 dodge AC; kip-up; swashbuckler initiative +2`);
    if (g.level >= 5) features.push('Swashbuckler weapon training: +1 attack and damage, doubled critical range');
  }
  if (g.classId === 'oracle') {
    const m = MYSTERIES[g.mystery ?? 'waves'];
    features.push(`Spontaneous divine casting (Cha): any known spell from any free slot of its level; ${g.channel === 'negative' ? 'inflict' : 'cure'} spells known for free`);
    features.push(`Mystery: ${m?.name ?? '—'} · Curse: ${CURSES[g.curse ?? 'tongues']?.name ?? '—'} — ${CURSES[g.curse ?? 'tongues']?.desc ?? ''}`);
    for (const id of activeRevelations(g)) features.push(`Revelation: ${m?.revelations[id]?.name} — ${m?.revelations[id]?.desc}`);
  }
  if (g.classId === 'cleric') features.push(`Channel ${g.channel ?? 'positive'} energy ${Math.ceil(g.level / 2)}d6, ${3 + sb.mod.cha} per bout`);
  return (
    <section className="hero-page">
      <div className="panel hero-portrait">
        {portraitArtFor(g) ? <img src={portraitArtFor(g)} width={192} height={192} className="hero-sprite" role="img" alt={`${g.name} portrait`} /> : <svg viewBox="0 0 128 128" width={160} height={160} className="hero-sprite" role="img" aria-label={`${g.name} portrait`}>
          <rect width={128} height={128} fill="#10208a" />
          <rect y={96} width={128} height={32} fill="#c84c0c" />
          <PixelSprite kind={spriteFor(g.classId)} hue={g.portrait.hue} team="A" x={16} y={8} size={96} />
        </svg>}
        <h2>{g.name}</h2>
        <div>{race.name} {cls.name} {g.level}</div>
        <div className="small muted">Record {g.record.wins}–{g.record.losses} · {g.xp.toLocaleString()} XP{next ? ` (next level at ${next.toLocaleString()})` : ' (E6: feats every 5,000 XP)'} · {g.gold.toLocaleString()} gp</div>
        <div className="small muted">{traitNames(race.id).join(' · ')}</div>
        {onFigureBody && (
          <label className="small figure-body" title="How your hero looks on the map and the grounds (looks only)">
            Figure{' '}
            <select value={g.figureBody ?? ''} onChange={(e) => onFigureBody((e.target.value || undefined) as CharacterSheet['figureBody'])}>
              <option value="">Class default</option>
              <option value="male">Male</option>
              <option value="female">Female</option>
            </select>
          </label>
        )}
      </div>
      <div className="panel">
        <h3>Stats</h3>
        <StatSummary sb={sb} sheet={g} />
      </div>
      <div className="panel">
        <h3>Equipment</h3>
        <table className="gear-table">
          <tbody>
            {g.weapons.map((w, i) => {
              const p = sb.weapons.find((x) => x.key === `w${i}`);
              return (
                <tr key={i}>
                  <td>⚔ {WEAPONS[w.id]?.name}{w.enh ? ` +${w.enh}` : w.mw ? ' (mw)' : ''}{g.offHand === i ? ' (off hand)' : ''}</td>
                  <td>{p ? `${sgn(p.bonus)} · ${fmtDice(p.dmg)}` : ''}</td>
                  <td className="small muted">{weaponPrice(w).toLocaleString()} gp</td>
                </tr>
              );
            })}
            {g.armor && <tr><td>🛡 {ARMORS[g.armor.id]?.name}{g.armor.enh ? ` +${g.armor.enh}` : ''}</td><td>+{ARMORS[g.armor.id].bonus + (g.armor.enh ?? 0)} AC</td><td className="small muted">{armorPrice(g.armor).toLocaleString()} gp</td></tr>}
            {g.shield && <tr><td>🛡 {ARMORS[g.shield.id]?.name}{g.shield.enh ? ` +${g.shield.enh}` : ''}</td><td>+{ARMORS[g.shield.id].bonus + (g.shield.enh ?? 0)} AC</td><td className="small muted">{armorPrice(g.shield).toLocaleString()} gp</td></tr>}
          </tbody>
        </table>
        <h3>Consumables</h3>
        {items.length ? (
          <ul className="item-list">
            {items.map((id) => <li key={id}>🧪 <b>{CONSUMABLES[id]?.name ?? id}</b> {countLabel(id, (g.items ?? []).filter((x) => x === id).length)} <span className="small muted">— {CONSUMABLES[id]?.desc}</span></li>)}
          </ul>
        ) : <p className="small muted">None — buy potions and alchemical items in the Market.</p>}
      </div>
      {features.length > 0 && (
        <div className="panel">
          <h3>Class features</h3>
          <ul className="item-list">{features.map((f, i) => <li key={i}>{f}</li>)}</ul>
        </div>
      )}
    </section>
  );
}
