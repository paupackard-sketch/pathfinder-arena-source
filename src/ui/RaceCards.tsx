// Race cards for the creator: ability modifiers in colour, size, speed, vision, weapon familiarity, and every racial
// trait (from aonprd.com) with whether it works in the arena. The selected race gets a full panel.
import { useState } from 'react';
import { RACES } from '../engine/data/races';
import { allCards, raceTraitCardId, type CardData } from './cards';
import { GameCard } from './Codex';
import { WEAPONS } from '../engine/data/items';
import type { RaceDef, TraitStatus } from '../engine/types';

const STATUS_LABEL: Record<TraitStatus, string> = { in: 'in the game', flavour: 'no effect in the arena', later: 'not in the game yet' };
const STATUS_ICON: Record<TraitStatus, string> = { in: '✔', flavour: '·', later: '…' };

const weaponName = (id: string) => WEAPONS[id]?.name.toLowerCase() ?? id.replace(/_/g, ' ');

export function AbilityMods({ race }: { race: RaceDef }) {
  const mods = Object.entries(race.abilityMods);
  if (!mods.length) return <span className="race-mod good">{race.flexibleBonus ? '+2 to one ability' : 'no changes'}</span>;
  return (
    <>
      {mods.map(([a, v]) => (
        <span key={a} className={`race-mod ${v! > 0 ? 'good' : 'bad'}`}>{v! > 0 ? '+' : '−'}{Math.abs(v!)} {a.toUpperCase()}</span>
      ))}
    </>
  );
}

/** Vision in one word or two ("Darkvision 60 ft", "Low-light vision", "Normal"). */
export function visionOf(race: RaceDef): string {
  const t = race.traits.find((x) => /vision/i.test(x.name) && !/photosynthetic/i.test(x.name));
  return t ? t.name.replace(/ \(alternate\)/, '') : 'Normal vision';
}

export function RaceCards({ races, value, onPick }: { races: string[]; value: string; onPick: (id: string) => void }) {
  return (
    <div className="race-cards" role="listbox" aria-label="Races">
      {races.map((id) => RACES[id]).map((r) => (
        <button key={r.id} role="option" aria-selected={value === r.id} className={`class-card race-card ${value === r.id ? 'on' : ''}`} onClick={() => onPick(r.id)}>
          <b>{r.name}</b>
          <div className="race-mods"><AbilityMods race={r} /></div>
          <div className="small muted">{r.size === 'small' ? 'Small' : 'Medium'} · {r.speed} ft · {visionOf(r)}</div>
          {r.weaponFamiliarity && <div className="small muted">Weapons: {r.weaponFamiliarity.filter((w) => WEAPONS[w]).map(weaponName).join(', ')}</div>}
        </button>
      ))}
    </div>
  );
}

/** Every trait of one race, with its status. */
export function RaceDetail({ raceId }: { raceId: string }) {
  const r = RACES[raceId];
  const [card, setCard] = useState<CardData | null>(null);
  const open = (name: string) => setCard(allCards().find((c) => c.id === raceTraitCardId(raceId, name)) ?? null);
  return (
    <div className="panel race-detail" aria-live="polite">
      <h3 style={{ marginBottom: 4 }}>{r.name}</h3>
      <div className="race-mods"><AbilityMods race={r} /></div>
      <div className="small">
        <b>Size</b> {r.size === 'small' ? 'Small (+1 AC and attack, −1 CMB/CMD, +4 Stealth)' : 'Medium'} · <b>Speed</b> {r.speed} ft · <b>Vision</b> {visionOf(r)}
        {r.creatureType ? <> · <b>Type</b> {r.creatureType === 'outsider' ? 'native outsider' : r.creatureType}</> : null}
      </div>
      {r.weaponFamiliarity && <div className="small"><b>Weapon familiarity</b> {r.weaponFamiliarity.map(weaponName).join(', ')}</div>}
      <ul className="trait-list">
        {r.traits.map((t) => (
          <li key={t.name} className={`trait-${t.status}`} title={STATUS_LABEL[t.status]} onContextMenu={(ev) => { ev.preventDefault(); open(t.name); }}>
            <span className="trait-icon" aria-label={STATUS_LABEL[t.status]}>{STATUS_ICON[t.status]}</span>
            <button className="linkish" onClick={() => open(t.name)} title="Show the card"><b>{t.name}.</b></button> {t.text}
            {t.note && <span className="small muted"> ({t.note})</span>}
          </li>
        ))}
      </ul>
      <p className="small muted">✔ works in the game · … not in the game yet · plain: no effect in an arena bout. Click a trait for its card.</p>
      {card && (
        <div className="rule-card-pop" role="dialog" aria-label={card.title} onClick={() => setCard(null)}>
          <div onClick={(e) => e.stopPropagation()}>
            <GameCard card={card} big />
            <button className="small" onClick={() => setCard(null)}>Close</button>
          </div>
        </div>
      )}
    </div>
  );
}
