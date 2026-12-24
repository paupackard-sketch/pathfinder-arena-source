// Spell pickers (feedback 2026-12-23: "when I hover over spells, their effect should be shown, we also need symbols, icons
// and images, to help categorize the spells"). Picture tiles grouped by kind, a card with the effect and this hero's
// numbers on mouse-over or keyboard focus, and the prepared slots as pictures. Training and the hero creator share it.
// Display only: what a click stores is decided by the caller (onToggle), as before.
import { useEffect, useId, useState, type ReactNode } from 'react';
import { buildStatBlock } from '../engine/character';
import { CONSUMABLES } from '../engine/data/consumables';
import { MUTAGEN_PENALTY, mutagenRounds, type MutagenStat } from '../engine/data/alchemy';
import { MYSTERIES, isSpontaneous, knownCountsFor, spellsKnownFor } from '../engine/data/oracle';
import { RACES } from '../engine/data/races';
import { intenseBonus } from '../engine/data/schools';
import { SPELLS, canIntensify, capUp, durationRounds, parsePrepared, preparedName, spellLevelFor, spellsPerDay } from '../engine/data/spells';
import type { CharacterSheet } from '../engine/types';
import type { CardData } from './cards';
import { SpellCardPop, heroSpellCard } from './HeroCard';
import { itemArtFor, spellArtFor, spellSchoolOf } from './itemArt';
import { SPELL_KINDS, kindLabel, slotRow, spellKind, spellNumbers, type SlotView, type SpellKind } from './spellKinds';
import './spellPicker.css';

// ---------- symbols: our own 10x10 pixel glyphs, one per kind ----------
const GLYPHS: Record<SpellKind, string[]> = {
  attack: ['........##', '.......###', '......###.', '.....###..', '#...###...', '##.###....', '.####.....', '..###.....', '.##.##....', '##...#....'],
  heal: ['...####...', '...####...', '...####...', '##########', '##########', '##########', '##########', '...####...', '...####...', '...####...'],
  protect: ['##########', '#........#', '#.######.#', '#.######.#', '#.######.#', '#..####..#', '.#.####.#.', '.#..##..#.', '..#....#..', '...####...'],
  strengthen: ['....##....', '...####...', '..######..', '.########.', '##########', '...####...', '...####...', '...####...', '...####...', '...####...'],
  weaken: ['...####...', '...####...', '...####...', '...####...', '...####...', '##########', '.########.', '..######..', '...####...', '....##....'],
  control: ['...####...', '..##..##..', '..#....#..', '..#....#..', '##########', '##########', '####..####', '####..####', '##########', '##########'],
  terrain: ['..........', '...###....', '..#####...', '.########.', '##########', '##########', '.########.', '..........', '.##.##.##.', '..........'],
  utility: ['....##....', '....##....', '...####...', '..######..', '##########', '##########', '..######..', '...####...', '....##....', '....##....'],
};

/** The small symbol of a spell kind, in the kind's colour. */
export function KindIcon({ kind, size = 20 }: { kind: SpellKind; size?: number }) {
  const d = GLYPHS[kind].flatMap((row, y) => [...row].map((c, x) => (c === '#' ? `M${x} ${y}h1v1h-1z` : ''))).join('');
  return <svg className={`sp-kind-icon kind-c-${kind}`} width={size} height={size} viewBox="0 0 10 10" shapeRendering="crispEdges" aria-hidden><path d={d} fill="currentColor" /></svg>;
}

// ---------- what a tile and its card show ----------
interface Info { id: string; name: string; kind: SpellKind; school?: string; art?: string; card: () => CardData | null }

/** A spell of this hero, on the spell level it is prepared at (an Intensified spell sits one level higher, same save DC). */
function spellInfo(g: CharacterSheet, id: string, L: number): Info {
  const p = parsePrepared(id);
  const s = SPELLS[p.spell];
  return {
    id, name: preparedName(id), kind: s ? spellKind(s) : 'utility', school: spellSchoolOf(p.spell), art: spellArtFor(p.spell),
    card: () => {
      const c = heroSpellCard(g, p.spell, p.meta ? L - 1 : L);
      if (!c || !s) return c;
      const sb = buildStatBlock(g);
      const nums = spellNumbers(s, sb.caster?.cl ?? g.level, { capUp: capUp(p.meta), damageBonus: intenseBonus(g, s.school), toHit: sb.bab + sb.mod.wis });
      // racial save DC bonus (gnomes and illusions), which heroSpellCard leaves out
      const race = RACES[g.raceId]?.spellDcBonus;
      const stats = race?.school === s.school ? c.stats.map(([k, v]): [string, string] => [k, k === 'Save' ? v.replace(/DC (\d+)/, (_, n) => `DC ${+n + race.value}`) : v]) : c.stats;
      return { ...c, title: preparedName(id), stats: [...nums, ...stats], text: p.meta ? `${s.desc} Intensified: dice for up to 5 more caster levels; takes a level ${L} slot.` : s.desc };
    },
  };
}

const lasts = (r: number) => (r >= 600 ? `${r / 600} hour${r === 600 ? '' : 's'}` : r >= 10 ? `${r / 10} min (${r} rounds)` : `${r} rounds`);

/** Anything that can fill a pre-buff round: a spell, a racial spell ("sla:"), an item ("item:"), the mutagen, Ice Armor. */
function buffInfo(g: CharacterSheet, id: string, name: string): Info {
  if (id === 'mutagen') {
    const m = (g.mutagen ?? 'str') as MutagenStat;
    const text = `Drink it for +4 ${m.toUpperCase()}, −2 ${MUTAGEN_PENALTY[m].toUpperCase()} and +2 natural armour.`;
    return { id, name, kind: 'strengthen', card: () => ({ id, kind: 'item', title: name, typeLine: 'Alchemy', stats: [['Duration', lasts(mutagenRounds(g.level))]], text, tags: [] }) };
  }
  if (id === 'ice_armor') {
    return { id, name, kind: 'protect', card: () => ({ id, kind: 'spell', title: name, typeLine: 'Oracle revelation', stats: [['Gives', '+4 AC']], text: MYSTERIES.waves.revelations.ice_armor.desc, tags: [] }) };
  }
  const item = id.startsWith('item:') ? CONSUMABLES[id.slice(5)] : undefined;
  const spellId = item && 'spell' in item ? item.spell : id.replace(/^sla:/, '');
  const s = SPELLS[spellId];
  if (!s) return { id, name, kind: 'utility', card: () => null };
  if (!item && !id.startsWith('sla:')) return spellInfo(g, id, spellLevelFor(s, g.classId) ?? (g.spells ?? []).findIndex((l) => l.includes(id)));
  // items and racial spells work at their own caster level, not the hero's
  const cl = item && 'cl' in item ? item.cl : g.level;
  return {
    id, name, kind: spellKind(s), school: s.school, art: item ? itemArtFor(item.id) ?? spellArtFor(spellId) : spellArtFor(spellId),
    card: () => ({
      id: item ? `item:${item.id}` : `spell:${spellId}`, kind: item ? 'item' : 'spell', title: name, typeLine: `${s.school} · ${item ? 'item' : 'racial spell'}, caster level ${cl}`,
      stats: [...spellNumbers(s, cl), ['Caster level', String(cl)], ['Duration', lasts(durationRounds(s, cl))]], text: item ? item.desc : s.desc, tags: [],
    }),
  };
}

function Picture({ info, size }: { info: Info; size: number }) {
  const frame = `sp-pic spell-icon${info.school ? ` school-${info.school}` : ''}`;
  return info.art ? <img className={frame} src={info.art} width={size} height={size} alt="" draggable={false} />
    : <span className={frame} style={{ width: size, height: size }}><KindIcon kind={info.kind} size={size >= 64 ? 40 : 20} /></span>;
}

// ---------- the effect card ----------
interface Shown { key: string; info: Info; note?: string; top: boolean; pinned: boolean }

/** Which spell the card shows. On wide screens the last one stays; on narrow ones the card floats while `open`. */
function useEffectCard() {
  const cardId = useId();
  const [shown, setShown] = useState<Shown | null>(null);
  const [open, setOpen] = useState(false);
  const [full, setFull] = useState<CardData | null>(null);
  const hide = () => { setOpen(false); setShown((s) => (s?.pinned ? { ...s, pinned: false } : s)); };
  useEffect(() => {
    if (!open) return;
    const esc = (ev: KeyboardEvent) => { if (ev.key === 'Escape') hide(); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [open]);
  const show = (el: Element, key: string, info: Info, note?: string, pinned = false) => {
    // the floating card goes to the half of the screen the tile is not in
    setShown({ key, info, note, pinned, top: el.getBoundingClientRect().top > window.innerHeight / 2 });
    setOpen(true);
  };
  /** Handlers for anything that shows a spell: mouse-over and keyboard focus (a finger uses the ⓘ instead). */
  const bind = (key: string, info: Info, note?: string) => ({
    onPointerEnter: (ev: React.PointerEvent) => { if (ev.pointerType !== 'touch') show(ev.currentTarget, key, info, note); },
    onPointerLeave: (ev: React.PointerEvent) => { if (ev.pointerType !== 'touch' && !(shown?.key === key && shown.pinned)) setOpen(false); },
    onFocus: (ev: React.FocusEvent) => { if ((ev.target as Element).matches(':focus-visible')) show(ev.currentTarget, key, info, note); },
    onBlur: (ev: React.FocusEvent) => { if (!ev.currentTarget.contains(ev.relatedTarget as Node | null)) hide(); },
  });
  const toggle = (el: Element, key: string, info: Info, note?: string) => {
    if (open && shown?.key === key && shown.pinned) hide(); else show(el, key, info, note, true);
  };
  return { cardId, shown, open, bind, toggle, hide, full, setFull };
}
type CardApi = ReturnType<typeof useEffectCard>;

function EffectCard({ api }: { api: CardApi }) {
  const { shown, open, cardId, hide } = api;
  const c = shown?.info.card();
  return (
    <aside className={`sp-side${open ? ' open' : ''}${shown?.top ? ' at-top' : ''}`}>
      <div className="sp-card" id={cardId}>
        {!shown || !c ? <p className="small muted">Point at a spell to see what it does.</p> : (
          <>
            <div className="sp-card-head">
              <Picture info={shown.info} size={64} />
              <div>
                <b className="sp-card-name">{c.title}</b>
                <div className="sp-card-kind"><KindIcon kind={shown.info.kind} /> {kindLabel(shown.info.kind)}</div>
                {shown.info.school && <div className={`small sp-school school-${shown.info.school}`}>{shown.info.school}</div>}
              </div>
              <button type="button" className="ghost small sp-close" aria-label="Close" onClick={hide}>✕</button>
            </div>
            <p className="sp-card-text">{c.text}</p>
            {shown.note && <p className="small warn">{shown.note}</p>}
            <dl className="sp-stats">{c.stats.map(([k, v], i) => <div key={i}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
          </>
        )}
      </div>
    </aside>
  );
}

// ---------- tiles ----------
interface TileState { on: boolean; badge?: string; count?: number; tag?: string; warn?: boolean; off?: boolean; note?: string }

function Tile({ info, st, api, k, onPick }: { info: Info; st: TileState; api: CardApi; k: string; onPick: () => void }) {
  const openFull = (ev: { preventDefault: () => void }) => { ev.preventDefault(); api.setFull(info.card()); };
  return (
    <li className={`sp-tile${st.on ? ' on' : ''}${st.warn ? ' warn-tile' : ''}${st.off ? ' off' : ''}`} {...api.bind(k, info, st.note)} onContextMenu={openFull}>
      <button type="button" className="sp-main" aria-pressed={st.on} aria-disabled={st.off || undefined} aria-describedby={api.shown?.key === k ? api.cardId : undefined}
        aria-label={`${info.name}, ${kindLabel(info.kind)}${st.badge ? `, choice ${st.badge}` : ''}${st.count && st.count > 1 ? `, ${st.count} slots` : ''}${st.tag ? `, ${st.tag}` : ''}`}
        onClick={() => { if (!st.off) onPick(); }} onDoubleClick={openFull}>
        <span className="sp-art">
          <Picture info={info} size={64} />
          <span className="sp-corner"><KindIcon kind={info.kind} /></span>
          {st.badge && <span className="sp-badge">{st.badge}</span>}
          {!!st.count && st.count > 1 && <span className="sp-count">×{st.count}</span>}
          {st.tag && <span className="sp-tag">{st.tag}</span>}
        </span>
        <span className="sp-name">{info.name}</span>
      </button>
      <button type="button" className="sp-info" aria-label={`What ${info.name} does`} onClick={(ev) => api.toggle(ev.currentTarget, k, info, st.note)}>i</button>
    </li>
  );
}

/** Tiles in groups by kind, each with its symbol and word. */
function Groups({ infos, only, tile }: { infos: Info[]; only?: SpellKind; tile: (i: Info) => ReactNode }) {
  const groups = SPELL_KINDS.filter((k) => !only || k.id === only).map((k) => ({ ...k, list: infos.filter((i) => i.kind === k.id) })).filter((x) => x.list.length);
  if (!groups.length) return <p className="small muted">None of this kind at this level.</p>;
  return (
    <div className="sp-groups">
      {groups.map((x) => (
        <div key={x.id} className="sp-group" role="group" aria-label={x.label}>
          <div className={`sp-group-head kind-c-${x.id}`} title={x.hint}><KindIcon kind={x.id} /> <span>{x.label}</span></div>
          <ul className="sp-tiles">{x.list.map(tile)}</ul>
        </div>
      ))}
    </div>
  );
}

const EXTRA_WORD: Record<NonNullable<SlotView['extra']>, string> = { domain: 'domain', school: 'school', free: 'free' };

// ---------- the spells of each level ----------
/** Every spell level of the hero's class: slots as pictures, then the spells to pick. `picks` is the order chosen per level. */
export function SpellLevels({ g, picks, onToggle }: { g: CharacterSheet; picks: string[][]; onToggle: (L: number, id: string) => void }) {
  const api = useEffectCard();
  const [only, setOnly] = useState<SpellKind | undefined>();
  const spont = isSpontaneous(g.classId);
  const alch = g.classId === 'alchemist';
  const known = spont ? spellsKnownFor(g) : [];
  const statMod = buildStatBlock(g).caster?.statMod ?? 0;
  const levels = spellsPerDay(g.classId, g.level, g.archetype).map((_, L) => {
    if (alch && L === 0) return null;
    // Intensified Spell: damage spells of the level below can be prepared here, intensified.
    const intensified = !spont && !alch && L > 1 && g.feats.includes('intensify_spell')
      ? Object.values(SPELLS).filter((s) => spellLevelFor(s, g.classId) === L - 1 && canIntensify(s)).map((s) => `${s.id}+intensify`) : [];
    const infos = [...Object.values(SPELLS).filter((s) => spellLevelFor(s, g.classId) === L).map((s) => s.id), ...intensified].map((id) => spellInfo(g, id, L));
    const pri = picks[L] ?? [];
    let row: SlotView[];
    if (spont) {
      const have = known[L] ?? [];
      const chosen = have.filter((id) => pri.includes(id));
      const empty = Math.max(0, (knownCountsFor(g.classId, g.level)[L] ?? 0) - chosen.length);
      row = [...chosen.map((id) => ({ id })), ...Array.from({ length: empty }, () => ({})), ...have.filter((id) => !pri.includes(id)).map((id) => ({ id, extra: 'free' as const }))];
    } else row = slotRow(g, L, statMod);
    return infos.length || row.length ? { L, infos, pri, row } : null;
  }).filter((x) => !!x);
  const present = new Set(levels.flatMap((l) => l.infos.map((i) => i.kind)));
  if (!levels.length) return null;

  return (
    <div className="sp-pick">
      <div className="sp-filter" role="group" aria-label="Show one kind of spell">
        <button type="button" className={only ? '' : 'on'} aria-pressed={!only} onClick={() => setOnly(undefined)}>All</button>
        {SPELL_KINDS.filter((k) => present.has(k.id)).map((k) => (
          <button type="button" key={k.id} className={only === k.id ? 'on' : ''} aria-pressed={only === k.id} title={k.hint} onClick={() => setOnly(only === k.id ? undefined : k.id)}><KindIcon kind={k.id} /> {k.label}</button>
        ))}
      </div>
      <div className="sp-layout">
        <div className="sp-list">
          {levels.map(({ L, infos, pri, row }) => {
            const slots = row.filter((s) => s.id).map((s) => s.id!);
            const missed = pri.filter((id) => !slots.includes(id)).length;
            const total = row.reduce((n, s) => n + (s.double ? 2 : 1), 0);
            const word = spont ? 'known' : `slot${total === 1 ? '' : 's'}`;
            return (
              <section key={L} className="sp-level">
                <h4>{L === 0 ? 'Cantrips / orisons' : `Level ${L}`} <span className="small muted">{total} {word}{missed ? ` · ${missed} pick${missed === 1 ? '' : 's'} ${missed === 1 ? "doesn't" : "don't"} fit` : ''}</span></h4>
                <ol className="sp-slots" aria-label={spont ? 'Spells known' : 'Prepared slots'}>
                  {row.map((s, i) => {
                    const info = s.id ? spellInfo(g, s.id, L) : undefined;
                    return (
                      <li key={i} className={`sp-slot${info ? '' : ' empty'}`} aria-label={`${info?.name ?? 'Empty'}${s.extra ? ` (${EXTRA_WORD[s.extra]})` : ''}${s.double ? ' (takes 2 slots)' : ''}`}
                        {...(info ? api.bind(`slot${L}:${i}`, info) : {})} onContextMenu={info ? (ev) => { ev.preventDefault(); api.setFull(info.card()); } : undefined}>
                        {info ? <Picture info={info} size={32} /> : <span className="sp-hole" />}
                        {(s.extra || s.double) && <span className="sp-slot-tag">{s.extra ? EXTRA_WORD[s.extra] : '2 slots'}</span>}
                      </li>
                    );
                  })}
                </ol>
                <Groups infos={infos} only={only} tile={(info) => {
                  const n = pri.indexOf(info.id);
                  const count = slots.filter((id) => id === info.id).length;
                  const lost = n >= 0 && !count;
                  const free = n < 0 && count > 0;
                  return <Tile key={info.id} k={`${L}:${info.id}`} info={info} api={api} onPick={() => onToggle(L, info.id)} st={{
                    on: n >= 0, badge: n >= 0 ? String(n + 1) : undefined, count, warn: lost,
                    tag: lost ? (spont ? 'not yet' : 'no slot') : free ? (spont ? 'free' : g.classId === 'cleric' ? 'domain' : undefined) : undefined,
                    note: lost ? (spont ? 'Not known yet: you have no room for more spells of this level. It waits for a later level.' : `Not prepared: no free level-${L} slot. Picks fill the slots in the order you chose them.`) : undefined,
                  }} />;
                }} />
              </section>
            );
          })}
        </div>
        <EffectCard api={api} />
      </div>
      {api.full && <SpellCardPop card={api.full} onClose={() => api.setFull(null)} />}
    </div>
  );
}

// ---------- pre-buff rounds ----------
/** The five rounds before the fight as numbered picture slots, and the buffs to put in them. */
export function PreBuffTiles({ g, options, unprepared, onToggle }: { g: CharacterSheet; options: { id: string; name: string }[]; unprepared: string[]; onToggle: (id: string) => void }) {
  const api = useEffectCard();
  const list = (g.preBuffs ?? []).slice(0, 5);
  const nameOf = (id: string) => options.find((o) => o.id === id)?.name ?? (id.startsWith('item:') ? CONSUMABLES[id.slice(5)]?.name : SPELLS[id.replace(/^sla:/, '')]?.name) ?? id;
  const infos = [...options.map((o) => buffInfo(g, o.id, o.name)), ...unprepared.map((id) => buffInfo(g, id, SPELLS[id].name))];
  const full = list.length >= 5;
  return (
    <div className="sp-pick">
      <div className="sp-layout">
        <div className="sp-list">
          <ol className="sp-rounds" aria-label="Order of the pre-buff rounds">
            {Array.from({ length: 5 }, (_, i) => {
              // the engine counts back from the fight: the last buff is always cast in round 0
              const n = i - (5 - list.length);
              const id = n >= 0 ? list[n] : undefined;
              const info = id ? buffInfo(g, id, nameOf(id)) : undefined;
              const round = i === 4 ? '0' : `−${4 - i}`;
              return (
                <li key={i} className="sp-round">
                  {info ? (
                    <button type="button" className="sp-round-btn" {...api.bind(`round${i}`, info)} aria-label={`Round ${round}: ${n + 1}. ${info.name}. Press to take it out`} onClick={() => onToggle(info.id)}>
                      <Picture info={info} size={32} /><span className="sp-badge">{n + 1}</span>
                    </button>
                  ) : <span className="sp-hole" role="img" aria-label={`Round ${round}: empty`} />}
                  <span className="small sp-round-no">Round {round}</span>
                  <span className="small sp-round-name">{info?.name ?? '—'}</span>
                </li>
              );
            })}
          </ol>
          <Groups infos={infos} tile={(info) => {
            const n = list.indexOf(info.id);
            const off = unprepared.includes(info.id);
            return <Tile key={info.id} k={info.id} info={info} api={api} onPick={() => onToggle(info.id)} st={{
              on: n >= 0, badge: n >= 0 ? String(n + 1) : undefined, off: off || (full && n < 0), tag: off ? 'not prepared' : undefined,
              note: off ? 'Not prepared: it got no free slot. In Spells above, unpick something of the same level (or pick this one earlier).' : full && n < 0 ? 'All five rounds are used. Take one out first.' : undefined,
            }} />;
          }} />
        </div>
        <EffectCard api={api} />
      </div>
      {api.full && <SpellCardPop card={api.full} onClose={() => api.setFull(null)} />}
    </div>
  );
}
