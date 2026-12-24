// The market: a shop scene on top, then your gear and stats, the stock as a picture grid, and the chosen item's card with a
// colour-coded "what changes" box. Numbers come from buildStatBlock, the same ones the battle uses. Look: market.css.
import { memo, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent } from 'react';
import { buy, sellArmor, sellItem, sellWeapon, sellWorn, shopCatalog, upgrade, upgradeCost, MAX_ENHANCEMENT, type CampaignState, type ShopLine } from '../engine/campaign';
import { ARMORS, WEAPONS, armorPrice, weaponPrice } from '../engine/data/items';
import { CONSUMABLES, countLabel, wandSale } from '../engine/data/consumables';
import { SLOT_LABEL, WORN } from '../engine/data/worn';
import { ACP_TEXT, gearRows, previewPurchase, weaponMath, typicalAC } from '../engine/gearPreview';
import { buildStatBlock } from '../engine/character';
import { allCards } from './cards';
import { CardIcon, GameCard } from './Codex';
import { itemArtFor, itemArtForCard } from './itemArt';
import { LpcFrame, type Facing } from './lpcFigures';
import { useRecipeFigure } from './lpcCompose';
import { PEOPLE } from './hub/people';
import bgUrl from '../../assets/generated/hub/grounds.png?url';
import frontUrl from '../../assets/generated/hub/grounds-front.png?url';
import './market.css';

type Tab = ShopLine['kind'];
/** The kinds of goods, each with the card whose picture is its sign. */
const TABS: [Tab, string, string][] = [['weapon', 'Weapons', 'weapon:longsword'], ['armor', 'Armor', 'armor:breastplate'], ['shield', 'Shields', 'armor:heavy_shield'], ['worn', 'Magic items', 'item:worn_ring_of_protection_1'], ['item', 'Potions & alchemy', 'item:potion_clw']];

const cardId = (l: Pick<ShopLine, 'kind' | 'id'>) =>
  l.kind === 'weapon' ? `weapon:${l.id}` : l.kind === 'armor' || l.kind === 'shield' ? `armor:${l.id}` : l.kind === 'worn' ? `item:worn_${l.id}` : `item:${l.id}`;

/** One very short stat line for a stock tile; the card in the detail panel says the rest. */
function tileStat(l: ShopLine): string {
  if (l.kind === 'weapon') {
    const w = WEAPONS[l.id];
    return `${w.dmg} · ${w.critRange < 20 ? `${w.critRange}–20/` : ''}×${w.critMult}`;
  }
  if (l.kind === 'armor' || l.kind === 'shield') return `+${ARMORS[l.id].bonus} AC${l.note?.includes('not proficient') ? ' · not trained' : ''}`;
  if (l.kind === 'worn') return `${SLOT_LABEL[WORN[l.id].slot]} slot`;
  const c = CONSUMABLES[l.id];
  return c?.kind === 'wand' ? `${c.charges} charges` : c?.kind === 'thrown' ? `Thrown · ${c.rangeInc} ft` : c && 'cl' in c ? `Caster level ${c.cl}` : 'One use';
}

// ---------------- item pictures without their little frame ----------------
// Every item icon is 32 px with a 2 px frame and a flat slate ground (#1e2433). In the shop the goods lie on the counter and
// on lit shelves, so the frame and the ground are made see-through here, once per picture.
const cutouts = new Map<string, Promise<string>>();
function cutout(url: string): Promise<string> {
  let p = cutouts.get(url);
  if (!p) {
    p = new Promise((done) => {
      const im = new Image();
      im.onerror = () => done(url);
      im.onload = () => {
        try {
          const cv = document.createElement('canvas'); cv.width = im.width; cv.height = im.height;
          const c = cv.getContext('2d')!;
          c.drawImage(im, 0, 0);
          const px = c.getImageData(0, 0, cv.width, cv.height), d = px.data;
          for (let i = 0; i < d.length; i += 4) {
            const x = (i / 4) % cv.width, y = Math.floor(i / 4 / cv.width);
            if (x < 2 || y < 2 || x >= cv.width - 2 || y >= cv.height - 2 || (d[i] === 0x1e && d[i + 1] === 0x24 && d[i + 2] === 0x33)) d[i + 3] = 0;
          }
          c.putImageData(px, 0, 0);
          done(cv.toDataURL());
        } catch { done(url); }
      };
      im.src = url;
    });
    cutouts.set(url, p);
  }
  return p;
}
function useCutout(url: string | undefined): string | undefined {
  const [out, setOut] = useState<{ of: string; url: string }>();
  useEffect(() => {
    if (!url) return;
    let live = true;
    void cutout(url).then((u) => { if (live) setOut({ of: url, url: u }); });
    return () => { live = false; };
  }, [url]);
  return out && out.of === url ? out.url : undefined;
}
/** An item's picture at a whole multiple of 32 px, on a lit shelf; its Kenney tile when it has no picture. */
function ItemPic({ cardId: id, tile, size }: { cardId: string; tile: number; size: number }) {
  const url = itemArtForCard(id), cut = useCutout(url);
  return <span className="mk-pic">{url ? <img src={cut} width={size} height={size} alt="" aria-hidden style={{ visibility: cut ? undefined : 'hidden' }} /> : <CardIcon cardId={id} tile={tile} size={size} />}</span>;
}
/** One of the goods on the counter. */
function CounterItem({ id, x }: { id: string; x: number }) {
  const cut = useCutout(itemArtFor(id || undefined));
  return cut ? <image href={cut} x={x} y={52} width={32} height={32} style={{ imageRendering: 'pixelated' }} /> : null;
}

// ---------------- the shop scene ----------------
// Drawn at 1x in a 960x104 box and shown at 2x, centred, so a narrow screen sees the shopkeeper and a wide one more stalls.
// The arcade, awnings and counters are cut from the picture of the grounds; the shopkeeper is its goblin vendor.
const SCENE_W = 960, SCENE_H = 104, STALL = 64;
const KEEPER = PEOPLE.find((p) => p.id === 'goblin')!;
/** Two goods on each of the 15 counters, except the shopkeeper's (the middle one). */
const GOODS = [
  'halberd', 'tower_shield', 'scroll_arcane', 'wand', 'greataxe', 'chainmail', 'potion_blur', 'potion_vanish', 'longbow', 'studded_leather', 'warhammer', 'heavy_shield',
  'longsword', 'potion_clw', '', '', 'breastplate', 'dagger', 'ring_of_protection', 'amulet_of_natural_armor', 'battleaxe', 'light_shield', 'alchemists_fire', 'potion_mage_armor',
  'full_plate', 'scimitar', 'spellbook', 'scroll_divine', 'rapier', 'buckler',
];
const LANTERNS = [96, 224, 352, 416, 544, 608, 736, 864];

/** A cut-out of one of the grounds pictures, at 1x. */
const Cut = ({ href, sx, sy, w, h, x, y }: { href: string; sx: number; sy: number; w: number; h: number; x: number; y: number }) => (
  <svg x={x} y={y} width={w} height={h} viewBox={`${sx} ${sy} ${w} ${h}`} overflow="hidden"><image href={href} width={1280} height={896} style={{ imageRendering: 'pixelated' }} /></svg>
);
const Coin = ({ x, y }: { x: number; y: number }) => (
  <g transform={`translate(${x} ${y})`} shapeRendering="crispEdges">
    <path d="M2 0h4v1h1v1h1v4h-1v1h-1v1h-4v-1h-1v-1h-1v-4h1v-1h1z" fill="#6a4310" /><path d="M2 1h4v1h1v4h-1v1h-4v-1h-1v-4h1z" fill="#f2c14e" /><path d="M2 2h1v3h-1zM3 1h2v1h-2z" fill="#fff3b8" /><path d="M4 3h1v3h-1z" fill="#b8862f" />
  </g>
);
const SceneBack = memo(function SceneBack() {
  return (
    <>
      {Array.from({ length: 8 }, (_, i) => <Cut key={i} href={bgUrl} sx={384} sy={56} w={128} h={SCENE_H} x={i * 128 - 32} y={0} />)}
      <rect width={SCENE_W} height={SCENE_H} fill="#1a1030" opacity={0.35} />
    </>
  );
});
const SceneFront = memo(function SceneFront() {
  return (
    <>
      <defs><radialGradient id="mk-lamp"><stop offset="0" stopColor="#ffd98a" stopOpacity="0.75" /><stop offset="1" stopColor="#ff9a3a" stopOpacity="0" /></radialGradient></defs>
      {Array.from({ length: SCENE_W / STALL }, (_, i) => (
        <g key={i}>
          <Cut href={bgUrl} sx={704} sy={320} w={STALL} h={54} x={i * STALL} y={50} />
          <Cut href={frontUrl} sx={704} sy={302} w={STALL} h={18} x={i * STALL} y={34} />
          <Cut href={frontUrl} sx={704} sy={280} w={STALL} h={40} x={i * STALL} y={0} />
          {[0, 1].map((k) => <CounterItem key={k} id={GOODS[i * 2 + k]} x={i * STALL + 32 * k} />)}
        </g>
      ))}
      <Coin x={458} y={70} /><Coin x={464} y={72} /><Coin x={461} y={66} /><Coin x={492} y={71} />
      {LANTERNS.map((x, i) => (
        <g key={x} shapeRendering="crispEdges">
          <circle className={`mk-glow${i % 2 ? ' odd' : ''}`} cx={x} cy={33} r={30} fill="url(#mk-lamp)" />
          <path d={`M${x - 1} 16h2v8h-2zM${x - 3} 24h6v2h-6zM${x - 5} 26h10v13h-10zM${x - 3} 39h6v2h-6z`} fill="#2a1a12" />
          <path d={`M${x - 4} 28h8v9h-8z`} fill="#ffb347" /><path d={`M${x - 2} 30h4v6h-4z`} fill="#fff0b0" />
        </g>
      ))}
    </>
  );
});

/** What the shopkeeper does, one step per tick: look ahead, look at the goods on each side, hold up a hand. */
type Pose = { facing: Facing; cast?: number };
const hold = (n: number, facing: Facing): Pose[] => Array.from({ length: n }, () => ({ facing }));
const WAVE: Pose[] = [0, 1, 2, 3, 4, 5, 4, 5, 4, 3, 2, 1, 0].map((cast) => ({ facing: 'right', cast }));
const IDLE: Pose[] = [...hold(20, 'down'), ...hold(9, 'left'), ...hold(14, 'down'), ...hold(9, 'right'), ...hold(10, 'down'), ...WAVE];
const TICK_MS = 130;
const calm = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

function Shopkeeper({ deals }: { deals: number }) {
  const fig = useRecipeFigure(KEEPER.recipe);
  const [t, setT] = useState(0);
  useEffect(() => {
    if (calm()) return;
    const id = setInterval(() => { if (!document.hidden) setT((n) => (n + 1) % IDLE.length); }, TICK_MS);
    return () => clearInterval(id);
  }, []);
  // a deal: wave straight away
  useEffect(() => { if (deals && !calm()) setT(IDLE.length - WAVE.length); }, [deals]);
  if (!fig) return null;
  const p = IDLE[t];
  // breathing: one pixel up and down while standing
  const y = 6 + (p.cast === undefined && t % 8 >= 4 ? 1 : 0);
  return <LpcFrame fig="fighter" href={fig.href} facing={p.facing} attack={p.cast === undefined ? undefined : { kind: 'spellcast', right: true, frame: p.cast }} x={SCENE_W / 2 - 32} y={y} scale={1} />;
}

function ShopScene({ gold }: { gold: number }) {
  // every change of gold is a deal: the shopkeeper waves and coins jump (to them when you buy, to you when you sell)
  const prev = useRef(gold);
  const [deal, setDeal] = useState({ n: 0, sold: false });
  useEffect(() => {
    if (prev.current === gold) return;
    const sold = gold > prev.current;
    prev.current = gold;
    setDeal((d) => ({ n: d.n + 1, sold }));
  }, [gold]);
  return (
    <section className="market-scene" aria-label="The market stall">
      <svg viewBox={`0 0 ${SCENE_W} ${SCENE_H}`} aria-hidden>
        <SceneBack />
        <Shopkeeper deals={deal.n} />
        <SceneFront />
        {deal.n > 0 && [0, 1, 2, 3, 4].map((k) => (
          <g key={`${deal.n}-${k}`} className="mk-toss" style={{ '--n': k, '--dx': `${(deal.sold ? 1 : -1) * (18 + k * 7)}px` } as CSSProperties}><Coin x={deal.sold ? 476 : 500} y={62} /></g>
        ))}
      </svg>
      <h3>Market</h3>
      <div className="market-gold">
        <svg viewBox="0 0 8 8" width={48} height={48} aria-hidden><g className="mk-coin"><Coin x={0} y={0} /></g></svg>
        <span><small>Your gold</small>{gold.toLocaleString()} gp</span>
      </div>
    </section>
  );
}

/** What each number means, for reading without a mouse. */
function Meanings({ rows }: { rows: { key: string; label: string; explain: string }[] }) {
  return (
    <details className="mk-explain">
      <summary>What do these numbers mean?</summary>
      <dl>{rows.map((r) => <div key={r.key}><dt>{r.label}</dt><dd>{r.explain}</dd></div>)}</dl>
    </details>
  );
}

export function Market({ state, mutate }: { state: CampaignState; mutate: (f: (s: CampaignState) => void) => void }) {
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

  const detail = useRef<HTMLElement>(null);
  const pic = (id: string, size: number, fallback = 115) => <ItemPic cardId={id} tile={cards.get(id)?.tile ?? fallback} size={size} />;
  const choose = (l: ShopLine, e: MouseEvent) => {
    setSel(l);
    // on a phone the card is under the stock: a tap brings it into view (a key press has detail 0 and stays in the list)
    if (e.detail > 0 && window.matchMedia?.('(max-width: 799px)').matches) setTimeout(() => detail.current?.scrollIntoView({ block: 'start' }), 30);
  };
  /** Arrow keys move through the grid (Tab, Enter and Space work as on any button). */
  const onGridKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const tiles = [...e.currentTarget.querySelectorAll<HTMLElement>('.stock-row')], i = tiles.indexOf(document.activeElement as HTMLElement);
    if (i < 0) return;
    const row = tiles.findIndex((x) => x.offsetTop !== tiles[0].offsetTop), cols = row < 0 ? tiles.length : row;
    const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols }[e.key];
    if (!step) return;
    e.preventDefault();
    tiles[i + step]?.focus();
  };

  return (
    <div className="market shop">
      <ShopScene gold={g.gold} />
      <section className="panel market-gear">
        <h3>Your gear</h3>
        <div className="mk-gear">
        {g.weapons.map((w, i) => {
          const u = upgradeCost(w, 'weapon');
          return (
            <div key={i} className="gear-row">
              {pic(`weapon:${w.id}`, 64, 104)}
              <div className="mk-gear-text">
              <b>{w.enh ? `+${w.enh} ` : w.mw ? 'Masterwork ' : ''}{WEAPONS[w.id].name} {i === 0 && <span className="mk-tag">⚔ in hand</span>}{g.offHand === i && <span className="mk-tag">off hand</span>}</b>
              <span className="row-inline">
                {i > 0 && <button className="ghost small" onClick={() => mutate((s) => { const [x] = s.gladiator.weapons.splice(i, 1); s.gladiator.weapons.unshift(x); const oh = s.gladiator.offHand; if (oh !== undefined) s.gladiator.offHand = oh === i ? 0 : oh < i ? oh + 1 : oh; })}>In hand at start</button>}
                {i > 0 && WEAPONS[w.id].kind === 'melee' && WEAPONS[w.id].hands !== 'two' && <button className="ghost small" onClick={() => mutate((s) => { s.gladiator.offHand = s.gladiator.offHand === i ? undefined : i; })}>{g.offHand === i ? 'Not off hand' : 'Off hand'}</button>}
                {u && <button className="small" disabled={g.gold < u.cost} onClick={() => mutate((s) => upgrade(s, { kind: 'weapon', index: i }))}>{u.label} ({u.cost.toLocaleString()} gp)</button>}
                <button className="ghost small" onClick={() => mutate((s) => sellWeapon(s, i))}>Sell ({Math.floor(weaponPrice(w) / 2)} gp)</button>
              </span>
              </div>
            </div>
          );
        })}
        {(['armor', 'shield'] as const).map((slot) => {
          const a = g[slot];
          if (!a) return <div key={slot} className="gear-row muted"><span className="mk-pic" aria-hidden>–</span><span>No {slot}</span></div>;
          const u = upgradeCost(a, 'armor');
          return (
            <div key={slot} className="gear-row">
              {pic(`armor:${a.id}`, 64, 102)}
              <div className="mk-gear-text">
              <b>{a.enh ? `+${a.enh} ` : ''}{ARMORS[a.id].name}</b>
              <span className="row-inline">
                {u && <button className="small" disabled={g.gold < u.cost} onClick={() => mutate((s) => upgrade(s, { kind: slot }))}>{u.label} ({u.cost.toLocaleString()} gp)</button>}
                <button className="ghost small" onClick={() => mutate((s) => sellArmor(s, slot))}>Sell ({Math.floor(armorPrice(a) / 2)} gp)</button>
              </span>
              </div>
            </div>
          );
        })}
        {(g.worn ?? []).filter((id) => WORN[id]).map((id) => (
          <div key={id} className="gear-row">
            {pic(`item:worn_${id}`, 64, WORN[id].tile)}
            <div className="mk-gear-text"><b>{WORN[id].name}</b><span className="row-inline"><button className="ghost small" onClick={() => mutate((s) => sellWorn(s, id))}>Sell ({Math.floor(WORN[id].cost / 2)} gp)</button></span></div>
          </div>
        ))}
        {[...new Set(g.items ?? [])].map((id) => (
          <div key={id} className="gear-row">
            {pic(`item:${id}`, 64)}
            <div className="mk-gear-text"><b>{CONSUMABLES[id]?.name} {countLabel(id, (g.items ?? []).filter((x) => x === id).length)}</b><span className="row-inline"><button className="ghost small" onClick={() => mutate((s) => sellItem(s, id))}>{wandSale(id, (g.items ?? []).filter((x) => x === id).length) ?? `Sell one (${Math.floor((CONSUMABLES[id]?.cost ?? 0) / 2)} gp)`}</button></span></div>
          </div>
        ))}
        </div>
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
        <Meanings rows={rows} />
        <p className="small muted">Averages are against AC {typicalAC(g.level)}, a typical foe at your level.</p>
      </section>

      <section className="panel market-stock">
        <h3>For sale</h3>
        <nav className="tabs-inline" aria-label="Kinds of goods">
          {TABS.map(([k, label, icon]) => <button key={k} className={tab === k ? 'on' : ''} aria-pressed={tab === k} onClick={() => { setTab(k); setSel(null); }}><CardIcon cardId={icon} tile={115} size={32} />{label}</button>)}
        </nav>
        <div className="stock-list" role="listbox" aria-label="Items for sale" key={tab} onKeyDown={onGridKey}>
          {catalog.filter((l) => l.kind === tab).map((l) => {
            const owned = l.kind === 'worn' && (g.worn ?? []).includes(l.id);
            return (
              <button key={l.id} role="option" aria-selected={sel?.id === l.id && sel.kind === l.kind}
                className={`stock-row${sel?.id === l.id && sel.kind === l.kind ? ' on' : ''}${g.gold < l.price ? ' dear' : ''}`} onClick={(e) => choose(l, e)}>
                {pic(cardId(l), 96)}
                <span className="stock-name">{l.name.replace(' (50 charges)', '')}{owned ? ' ✓' : ''}</span>
                <span className="stock-stat">{tileStat(l)}</span>
                <span className="stock-price">{g.gold < l.price && <span role="img" aria-label="Too dear:">🔒 </span>}{l.price.toLocaleString()} gp</span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="panel market-detail" ref={detail} aria-label="The chosen item">
        {!sel ? <div className="mk-empty muted">{pic(TABS.find(([k]) => k === tab)![2], 128)}<p>Choose an item to see its card and how it would change your gladiator.</p></div> : (
          <>
            {pic(cardId(sel), 128)}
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
                {preview.rows.length > 0 && <Meanings rows={preview.rows} />}
                {preview.warnings.map((w) => <p key={w} className="pv-warn">⚠ {w}</p>)}
                {preview.notes.map((n) => <p key={n} className="small muted">{n}</p>)}
              </div>
            )}
            {sel.kind === 'item' && <p className="small muted">One use. Carried into your next bouts until used; set it as a pre-buff under Training if it lasts long enough.</p>}
            <button className="primary mk-buy" disabled={g.gold < sel.price || (sel.kind === 'worn' && (g.worn ?? []).includes(sel.id))}
              onClick={() => mutate((s) => buy(s, sel))}>
              Buy for {sel.price.toLocaleString()} gp{g.gold < sel.price ? ` (you have ${g.gold.toLocaleString()})` : ''}
            </button>
          </>
        )}
      </section>
    </div>
  );
}
