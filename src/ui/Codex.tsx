// Card Codex screen: browse every rule, class, spell, feat, item and creature as a board-game card.
import { useMemo, useState } from 'react';
import { SHEET } from './tiles';
import { KIND_LABEL, KIND_TILE, allCards, gladiatorDeck, searchCards, type CardData, type CardKind } from './cards';
import type { CharacterSheet } from '../engine/types';
import { artFor } from './art';
import { itemArtForCard, spellSchoolOf } from './itemArt';

const KINDS: CardKind[] = ['lore', 'rule', 'class', 'race', 'spell', 'feat', 'weapon', 'armor', 'item', 'creature', 'arena'];

/** One Kenney tile as a crisp pixel icon (CSS sprite). */
export function PixelIcon({ tile, size = 32, title }: { tile: number; size?: number; title?: string }) {
  const scale = size / SHEET.tile;
  return (
    <span
      className="pixel-icon" title={title} aria-hidden={!title}
      style={{
        width: size, height: size,
        backgroundImage: `url(${SHEET.url})`,
        backgroundSize: `${SHEET.cols * SHEET.tile * scale}px ${SHEET.rows * SHEET.tile * scale}px`,
        backgroundPosition: `-${(tile % SHEET.cols) * SHEET.tile * scale}px -${Math.floor(tile / SHEET.cols) * SHEET.tile * scale}px`,
      }}
    />
  );
}

/** A card's icon: the item picture when there is one (weapon, armor, item cards), else its Kenney tile. */
export function CardIcon({ cardId, tile, size = 32 }: { cardId: string; tile: number; size?: number }) {
  const url = itemArtForCard(cardId);
  const school = cardId.startsWith('spell:') ? spellSchoolOf(cardId.slice(6)) : undefined;
  return url ? <img className={`pixel-icon item-icon${school ? ` spell-icon school-${school}` : ''}`} src={url} width={size} height={size} alt="" aria-hidden style={{ imageRendering: 'pixelated' }} /> : <PixelIcon tile={tile} size={size} />;
}

export function GameCard({ card, big, onClick }: { card: CardData; big?: boolean; onClick?: () => void }) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag className={`game-card kind-${card.kind}${big ? ' big' : ''}`} onClick={onClick} type={onClick ? 'button' : undefined}>
      <div className="gc-head">
        <CardIcon cardId={card.id} tile={card.tile ?? KIND_TILE[card.kind]} size={big ? 64 : 32} />
        <div className="gc-titles">
          <div className="gc-title">{card.title}</div>
          <div className="gc-type">{card.typeLine}</div>
        </div>
        <span className="gc-kind">{KIND_LABEL[card.kind].replace(/s$/, '')}</span>
      </div>
      {artFor(card.id) && <img className="gc-art" src={artFor(card.id)} alt="" loading="lazy" />}
      {card.stats.length > 0 && (
        <dl className="gc-stats">
          {card.stats.map(([k, v]) => (
            <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
          ))}
        </dl>
      )}
      <p className="gc-text">{card.text}</p>
      {card.note && <p className="gc-note">{card.note}</p>}
    </Tag>
  );
}

export function Codex({ onBack }: { onBack: () => void }) {
  const cards = useMemo(allCards, []);
  const [kind, setKind] = useState<CardKind | 'all'>('lore');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<CardData | null>(null);
  const shown = useMemo(() => searchCards(cards, q ? 'all' : kind, q), [cards, kind, q]);
  const count = (k: CardKind) => cards.filter((c) => c.kind === k).length;

  return (
    <main className="codex">
      <div className="codex-top">
        <button className="ghost" onClick={onBack}>← Back</button>
        <h1>Card Codex</h1>
        <input type="search" placeholder="Search every card…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search cards" />
      </div>
      <nav className="codex-tabs" aria-label="Card types">
        {KINDS.map((k) => (
          <button key={k} className={`codex-tab kind-${k}${!q && kind === k ? ' on' : ''}`} onClick={() => { setKind(k); setQ(''); }}>
            <PixelIcon tile={KIND_TILE[k]} size={20} /> {KIND_LABEL[k]} <span className="muted small">{count(k)}</span>
          </button>
        ))}
      </nav>
      {q && <p className="muted small">{shown.length} card{shown.length === 1 ? '' : 's'} match “{q}”.</p>}
      <div className="card-grid">
        {shown.map((c) => <GameCard key={c.id} card={c} onClick={() => setOpen(c)} />)}
        {shown.length === 0 && <p className="muted">No cards match.</p>}
      </div>
      {open && (
        <div className="card-modal" role="dialog" aria-label={open.title} onClick={() => setOpen(null)}>
          <div onClick={(e) => e.stopPropagation()}>
            <GameCard card={open} big />
            <button className="primary" onClick={() => setOpen(null)}>Close</button>
          </div>
        </div>
      )}
    </main>
  );
}

/** A gladiator's deck: the cards their build uses, grouped by kind; click one to read it big. */
export function DeckView({ sheet }: { sheet: CharacterSheet }) {
  const cards = useMemo(() => gladiatorDeck(sheet), [sheet]);
  const [open, setOpen] = useState<CardData | null>(null);
  const groups = KINDS.map((k) => ({ k, list: cards.filter((c) => c.kind === k) })).filter((g) => g.list.length);
  return (
    <section className="deck-view">
      <p className="muted small">{sheet.name}’s deck: {cards.length} cards — class, race, powers, feats, spells and gear. Click a card to read it.</p>
      {groups.map((g) => (
        <div key={g.k}>
          <h3 className="small">{KIND_LABEL[g.k]} <span className="muted">{g.list.length}</span></h3>
          <div className="card-grid">{g.list.map((c) => <GameCard key={c.id} card={c} onClick={() => setOpen(c)} />)}</div>
        </div>
      ))}
      {open && (
        <div className="card-modal" role="dialog" aria-label={open.title} onClick={() => setOpen(null)}>
          <div onClick={(e) => e.stopPropagation()}>
            <GameCard card={open} big />
            <button className="primary" onClick={() => setOpen(null)}>Close</button>
          </div>
        </div>
      )}
    </section>
  );
}
