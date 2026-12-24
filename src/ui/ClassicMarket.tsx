// The market as it was before 2026-12-23, kept behind Settings > Map & looks > Campaign screens.
// The market: your gear and stats on the left, the stock in the middle, and the chosen item's card with a
// colour-coded "what changes" box on the right. Numbers come from buildStatBlock, the same ones the battle uses.
import { useMemo, useState } from 'react';
import { buy, sellArmor, sellItem, sellWeapon, sellWorn, shopCatalog, upgrade, upgradeCost, MAX_ENHANCEMENT, type CampaignState, type ShopLine } from '../engine/campaign';
import { ARMORS, WEAPONS, armorPrice, weaponPrice } from '../engine/data/items';
import { CONSUMABLES, countLabel, wandSale } from '../engine/data/consumables';
import { SLOT_LABEL, WORN } from '../engine/data/worn';
import { ACP_TEXT, gearRows, previewPurchase, weaponMath, typicalAC } from '../engine/gearPreview';
import { buildStatBlock } from '../engine/character';
import { allCards } from './cards';
import { CardIcon, GameCard } from './Codex';

type Tab = ShopLine['kind'];
const TABS: [Tab, string][] = [['weapon', 'Weapons'], ['armor', 'Armor'], ['shield', 'Shields'], ['worn', 'Magic items'], ['item', 'Potions & alchemy']];

const cardId = (l: Pick<ShopLine, 'kind' | 'id'>) =>
  l.kind === 'weapon' ? `weapon:${l.id}` : l.kind === 'armor' || l.kind === 'shield' ? `armor:${l.id}` : l.kind === 'worn' ? `item:worn_${l.id}` : `item:${l.id}`;

/** A short plain-words line for the stock list (no abbreviations). */
function plainNote(l: ShopLine): string {
  if (l.kind === 'weapon') {
    const w = WEAPONS[l.id];
    const crit = w.critRange < 20 ? `crits on ${w.critRange}–20 for ×${w.critMult}` : `crits on 20 for ×${w.critMult}`;
    const hands = w.hands === 'light' ? 'light' : w.hands === 'one' ? 'one hand' : 'two hands';
    return `${w.dmg} damage · ${crit} · ${hands}${w.reach ? ' · reach' : ''}${w.kind !== 'melee' || w.rangeInc ? ` · range ${w.rangeInc} ft` : ''}`;
  }
  if (l.kind === 'armor' || l.kind === 'shield') {
    const a = ARMORS[l.id];
    return `+${a.bonus} AC${a.maxDex < 99 ? ` · Dex counts up to +${a.maxDex}` : ''}${a.acp ? ` · ${a.acp} on Acrobatics/Stealth` : ''}${l.note?.includes('not proficient') ? ' · not trained' : ''}`;
  }
  if (l.kind === 'worn') return `${SLOT_LABEL[WORN[l.id].slot]} slot`;
  return l.note ?? '';
}

export function ClassicMarket({ state, mutate }: { state: CampaignState; mutate: (f: (s: CampaignState) => void) => void }) {
  const g = state.gladiator;
  const [tab, setTab] = useState<Tab>('weapon');
  const [sel, setSel] = useState<ShopLine | null>(null);
  const catalog = useMemo(() => shopCatalog(g), [g]);
  const sb = useMemo(() => buildStatBlock(g), [g]);
  const rows = useMemo(() => gearRows(g, sb), [g, sb]);
  const cards = useMemo(() => new Map(allCards().map((c) => [c.id, c])), []);
  const preview = useMemo(() => (sel ? previewPurchase(g, sel) : null), [g, sel]);
  const selCard = sel ? cards.get(cardId(sel)) : undefined;
  const mainMath = sb.weapons[0] ? weaponMath(sb.weapons[0], typicalAC(g.level)) : null;

  return (
    <div className="market">
      <section className="panel market-gear">
        <h3>Your gear</h3>
        {g.weapons.map((w, i) => {
          const u = upgradeCost(w, 'weapon');
          return (
            <div key={i} className="gear-row">
              <span className="gear-name">
                <CardIcon cardId={`weapon:${w.id}`} tile={cards.get(`weapon:${w.id}`)?.tile ?? 104} size={32} />
                {i === 0 ? <b>⚔ </b> : ''}{w.enh ? `+${w.enh} ` : w.mw ? 'Masterwork ' : ''}{WEAPONS[w.id].name}{g.offHand === i ? ' (off hand)' : ''}
              </span>
              <span className="row-inline">
                {i > 0 && <button className="ghost small" onClick={() => mutate((s) => { const [x] = s.gladiator.weapons.splice(i, 1); s.gladiator.weapons.unshift(x); const oh = s.gladiator.offHand; if (oh !== undefined) s.gladiator.offHand = oh === i ? 0 : oh < i ? oh + 1 : oh; })}>In hand at start</button>}
                {i > 0 && WEAPONS[w.id].kind === 'melee' && WEAPONS[w.id].hands !== 'two' && <button className="ghost small" onClick={() => mutate((s) => { s.gladiator.offHand = s.gladiator.offHand === i ? undefined : i; })}>{g.offHand === i ? 'Not off hand' : 'Off hand'}</button>}
                {u && <button className="small" disabled={g.gold < u.cost} onClick={() => mutate((s) => upgrade(s, { kind: 'weapon', index: i }))}>{u.label} ({u.cost.toLocaleString()} gp)</button>}
                <button className="ghost small" onClick={() => mutate((s) => sellWeapon(s, i))}>Sell ({Math.floor(weaponPrice(w) / 2)} gp)</button>
              </span>
            </div>
          );
        })}
        {(['armor', 'shield'] as const).map((slot) => {
          const a = g[slot];
          if (!a) return <div key={slot} className="gear-row muted"><span>No {slot}</span></div>;
          const u = upgradeCost(a, 'armor');
          return (
            <div key={slot} className="gear-row">
              <span className="gear-name"><CardIcon cardId={`armor:${a.id}`} tile={cards.get(`armor:${a.id}`)?.tile ?? 102} size={32} />{a.enh ? `+${a.enh} ` : ''}{ARMORS[a.id].name}</span>
              <span className="row-inline">
                {u && <button className="small" disabled={g.gold < u.cost} onClick={() => mutate((s) => upgrade(s, { kind: slot }))}>{u.label} ({u.cost.toLocaleString()} gp)</button>}
                <button className="ghost small" onClick={() => mutate((s) => sellArmor(s, slot))}>Sell ({Math.floor(armorPrice(a) / 2)} gp)</button>
              </span>
            </div>
          );
        })}
        {(g.worn ?? []).filter((id) => WORN[id]).map((id) => (
          <div key={id} className="gear-row">
            <span className="gear-name"><CardIcon cardId={`item:worn_${id}`} tile={WORN[id].tile} size={24} />{WORN[id].name}</span>
            <button className="ghost small" onClick={() => mutate((s) => sellWorn(s, id))}>Sell ({Math.floor(WORN[id].cost / 2)} gp)</button>
          </div>
        ))}
        {[...new Set(g.items ?? [])].map((id) => (
          <div key={id} className="gear-row">
            <span className="gear-name"><CardIcon cardId={`item:${id}`} tile={cards.get(`item:${id}`)?.tile ?? 115} size={32} />{CONSUMABLES[id]?.name} {countLabel(id, (g.items ?? []).filter((x) => x === id).length)}</span>
            <button className="ghost small" onClick={() => mutate((s) => sellItem(s, id))}>{wandSale(id, (g.items ?? []).filter((x) => x === id).length) ?? `Sell one (${Math.floor((CONSUMABLES[id]?.cost ?? 0) / 2)} gp)`}</button>
          </div>
        ))}
        <p className="small muted">Magic weapons and armor: buy the item, then use its upgrade button here (masterwork, then +1 up to +{MAX_ENHANCEMENT}, the arena limit). You pay only the price difference. Everything sells back at half price.</p>

        <h3>Your stats</h3>
        <div className="stat-grid">
          {rows.map((r) => (
            <div key={r.key} className="stat-cell" title={r.explain}>
              <span className="stat-icon" aria-hidden>{r.icon}</span>
              <span className="stat-label">{r.label}</span>
              <b className="stat-value">{r.text}</b>
            </div>
          ))}
        </div>
        {mainMath && <p className="small">{mainMath.critText}</p>}
        <p className="small explain"><b>ACP</b> — {ACP_TEXT}</p>
        <p className="small muted">Hover a stat for what it means. Averages are against AC {typicalAC(g.level)}, a typical foe at your level.</p>
      </section>

      <section className="panel market-stock">
        <h3>Market — {g.gold.toLocaleString()} gp</h3>
        <nav className="tabs-inline">
          {TABS.map(([k, label]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => { setTab(k); setSel(null); }}>{label}</button>)}
        </nav>
        <div className="stock-list" role="listbox" aria-label="Items for sale">
          {catalog.filter((l) => l.kind === tab).map((l) => {
            const owned = l.kind === 'worn' && (g.worn ?? []).includes(l.id);
            return (
              <button key={l.id} role="option" aria-selected={sel?.id === l.id && sel.kind === l.kind}
                className={`stock-row${sel?.id === l.id && sel.kind === l.kind ? ' on' : ''}${g.gold < l.price ? ' dear' : ''}`} onClick={() => setSel(l)}>
                <CardIcon cardId={cardId(l)} tile={cards.get(cardId(l))?.tile ?? 115} size={32} />
                <span className="stock-text"><span className="stock-name">{l.name}{owned ? ' ✓' : ''}</span><span className="small muted">{plainNote(l)}</span></span>
                <span className="stock-price">{l.price.toLocaleString()} gp</span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="panel market-detail">
        {!sel ? <p className="muted">Choose an item to see its card and how it would change your gladiator.</p> : (
          <>
            {selCard && <GameCard card={selCard} big />}
            {preview && (preview.rows.length > 0 || preview.warnings.length > 0 || preview.notes.length > 0) && (
              <div className="preview-box" aria-label="What changes">
                <h4>What changes</h4>
                {preview.rows.map((r) => (
                  <div key={r.key} className={`pv-row ${r.good === true ? 'up' : r.good === false ? 'down' : 'same'}`} title={r.explain}>
                    <span aria-hidden>{r.icon}</span>
                    <span className="pv-label">{r.label}</span>
                    <span className="pv-vals">{r.beforeText} → <b>{r.text}</b></span>
                    <span className="pv-delta">{r.delta > 0 ? `▲ +${r.delta}` : r.delta < 0 ? `▼ ${r.delta}` : '='}</span>
                  </div>
                ))}
                {preview.warnings.map((w) => <p key={w} className="pv-warn">⚠ {w}</p>)}
                {preview.notes.map((n) => <p key={n} className="small muted">{n}</p>)}
              </div>
            )}
            {sel.kind === 'item' && <p className="small muted">One use. Carried into your next bouts until used; set it as a pre-buff under Training if it lasts long enough.</p>}
            <button className="primary" disabled={g.gold < sel.price || (sel.kind === 'worn' && (g.worn ?? []).includes(sel.id))}
              onClick={() => mutate((s) => buy(s, sel))}>
              Buy for {sel.price.toLocaleString()} gp{g.gold < sel.price ? ` (you have ${g.gold.toLocaleString()})` : ''}
            </button>
          </>
        )}
      </section>
    </div>
  );
}
