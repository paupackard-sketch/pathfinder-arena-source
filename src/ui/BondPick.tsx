// Wizard arcane bond (Core p.78): a familiar or a bonded object. In the arena a bonded object is one of your weapons
// (a staff counts), made masterwork and paid for: the arena bans free items. Rings, amulets and wands have no price in
// the rules, so they aren't offered (RULES_REVIEW.md).
import { FAMILIARS } from '../engine/data/familiars';
import { WEAPONS } from '../engine/data/items';
import type { OwnedWeapon } from '../engine/types';

export function BondPick({ familiar, bonded, weapons, costOf, onPick }: {
  familiar?: string; bonded?: number; weapons: OwnedWeapon[]; costOf: (index?: number) => number;
  onPick: (v: { bonded?: number; familiar?: string }) => void;
}) {
  const value = bonded !== undefined ? `w${bonded}` : `f:${familiar ?? ''}`;
  return (
    <label>Arcane bond
      <select value={value} onChange={(e) => { const v = e.target.value; onPick(v.startsWith('w') ? { bonded: +v.slice(1) } : { familiar: v.slice(2) }); }}>
        <optgroup label="Familiar">
          {Object.values(FAMILIARS).map((f) => <option key={f.id} value={`f:${f.id}`}>{f.name} ({f.masterBonus})</option>)}
        </optgroup>
        <optgroup label="Bonded object (a weapon or staff)">
          {weapons.map((w, i) => {
            const cost = bonded === i ? 0 : costOf(i);
            return <option key={i} value={`w${i}`}>{w.mw || w.enh ? '' : 'Masterwork '}{WEAPONS[w.id]?.name ?? w.id}{cost ? ` (${cost} gp)` : ''}</option>;
          })}
        </optgroup>
      </select>
      <span className="small muted">{bonded !== undefined
        ? 'Bonded object: once a bout, cast any spell from your spell lists without a prepared slot (not from an opposition school). Casting without it in hand: concentration DC 20 + spell level or the spell is lost. No familiar.'
        : 'Arena rule: familiars have half hit points. A bonded object must be bought: your weapon or staff made masterwork.'}</span>
    </label>
  );
}
