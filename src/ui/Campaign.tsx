import { useEffect, useMemo, useState } from 'react';
import {
  DIFFICULTIES, traitChangeOffer, traitLockWarning, nextClassUnlock, nextRaceUnlock, unlockedClasses, retrainCost, eligibleFeats, featBudget, newCampaign, newGladiator, pendingAbility, pendingFeats,
  raiseAbility, rebuildAbilities, recheckFeats, reprepare, retrainFeat, takeFeat,
  type BoutOffer, type CampaignState, type DifficultyId,
} from '../engine/campaign';
import { scrollRoute, wandRoute } from '../engine/magic';
import { buildStatBlock, finalAbilities, pointBuyTotal, pointCost } from '../engine/character';
import { CLASSES, casterStatFor } from '../engine/data/classes';
import { DISCOVERIES, MUTAGEN_PENALTY, activeDiscoveries, bombDC, bombDice, bombsPerDay, hasMutagen, type MutagenStat } from '../engine/data/alchemy';
import { RACES } from '../engine/data/races';
import { featName } from '../engine/data/feats';
import { WEAPONS } from '../engine/data/items';
import { CONSUMABLES } from '../engine/data/consumables';
import { SPELLS, durationRounds } from '../engine/data/spells';
import { CURSES, MYSTERIES, activeRevelations, isSpontaneous, spellsKnownFor } from '../engine/data/oracle';
import { FAVORED_ENEMIES } from '../engine/data/ranger';
import { TRAINABLE_MANEUVERS, maneuverLabel } from '../engine/maneuvers';
import { ABILITIES, type Ability, type CharacterSheet } from '../engine/types';
import { newSeed } from '../engine/rng';
import { downloadSave, newSlotId, readSaveFile, type FamilyChallenge, type FamilyHero, type SaveBook } from './saves';
import { Portrait } from './Portrait';
import { DeckView } from './Codex';
import { HeroPage } from './HeroPage';
import { Market } from './Market';
import { StepCreator } from './StepCreator';
import { HeroCard, featGearNote } from './HeroCard';
import { PreBuffTiles, SpellLevels } from './SpellPicker';
import { ChoicesPanel } from './ChoicesPanel';
import { TraitLockDialog, TraitOfferDialog, TraitsLine } from './TraitDialogs';
import { abilityRebuild, featsLostBy, rebuildProblem, recommendedTraits, waitingChoices } from '../engine/creation';
import { TRAITS } from '../engine/data/traits';
import { GladiatorCard, Hub } from './ArenaHub';
import { ClassicGladiatorCard, ClassicHub } from './ClassicHub';
import { ClassicMarket } from './ClassicMarket';
import { Pix } from './hubIcons';
import { Grounds, type GroundsFriend } from './hub/Grounds';
import { championsOf } from './hub/touches';
import { hintState } from './hub/hints';
import { claimQuest, questFor, questLog, takeQuest } from './hub/quests';
import { PEOPLE } from './hub/people';
import type { PlaceOpen } from './hub/groundsMap';

type View = 'hub' | 'hero' | 'deck' | 'shop' | 'train' | 'grounds';
const TAB_ICON: Record<View, string> = { grounds: 'map', hub: 'swords', hero: 'helmet', deck: 'cards', shop: 'bag', train: 'book' };

export function Campaign({ state, book, onChange, onBook, onFight, onExit, lastResult, family = [], onFamily, onGrounds, classic = false, online }: {
  /** Online team: `visit` goes up when the team gathers (the grounds open). */
  online?: { visit: number; friends: GroundsFriend[]; me: { name: string; emote: string | null }; onWalk: (at: GroundsFriend['at']) => void } | null;
  state: CampaignState | null; book: SaveBook; onChange: (s: CampaignState | null) => void; onBook: (b: SaveBook) => void;
  onFight: (o: BoutOffer) => void; onExit: () => void;
  /** Other heroes on this computer (every player's), for family bouts. */
  family?: FamilyHero[]; onFamily?: (c: FamilyChallenge) => void;
  lastResult?: { lines: string[]; levelUp: string[] } | null;
  /** Settings: the older Arena and Market tabs. */
  classic?: boolean;
  /** The walkable grounds are shown (or not): the grounds have their own music (HUB_PLAN H4). */
  onGrounds?: (on: boolean) => void;
}) {
  const [view, setView] = useState<View>('hub');
  const onGround = view === 'grounds' && !!state;
  useEffect(() => { if (online?.visit) setView('grounds'); }, [online?.visit]);
  useEffect(() => { onGrounds?.(onGround); }, [onGround]); // eslint-disable-line react-hooks/exhaustive-deps
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [lockFor, setLockFor] = useState<BoutOffer | null>(null);
  const heroes = Object.entries(book.slots);
  if (!state) {
    if (heroes.length && !creating) return <HeroPicker book={book} onBook={onBook} onNew={() => setCreating(true)} onExit={onExit} />;
    return (
      <Creator
        totalWins={book.profile.totalWins}
        onDone={(s) => { const id = newSlotId(); setCreating(false); window.scrollTo?.(0, 0); onBook({ ...book, active: id, slots: { ...book.slots, [id]: s } }); }}
        onExit={() => (heroes.length ? setCreating(false) : onExit())}
      />
    );
  }
  /** Runs a campaign mutation on a copy; errors (not enough gold…) show as a message. */
  const mutate = (f: (s: CampaignState) => void) => {
    try { const next = structuredClone(state); f(next); setError(null); onChange(next); } catch (e) { setError((e as Error).message); }
  };
  /** Fight, but warn first when this bout will lock the traits (A3). */
  const fight = (o: BoutOffer) => (traitLockWarning(state, o) ? setLockFor(o) : onFight(o));
  /** A place on the walkable grounds (HUB_PLAN H1) opens a screen, or scrolls the Arena tab to one of its sections. */
  const openPlace = (o: PlaceOpen) => {
    if (o.to === 'switch') { onBook({ ...book, active: null }); return; }
    if (o.to === 'download') { downloadSave(state); return; }
    if (o.to === 'exit') { onExit(); return; }
    setView(o.to);
    window.scrollTo?.(0, 0);
    if (o.heading) setTimeout(() => {
      const h = [...document.querySelectorAll('.campaign h3')].find((x) => x.textContent?.includes(o.heading!));
      h?.closest('details')?.setAttribute('open', ''); // the less used sections are folded up (ArenaHub.tsx)
      h?.scrollIntoView({ block: 'start' });
    }, 60);
  };
  const toTraits = () => { setLockFor(null); setView('train'); setTimeout(() => document.querySelector('.trait-picker')?.scrollIntoView({ block: 'center' }), 50); };
  const HubView = classic ? ClassicHub : Hub, Shop = classic ? ClassicMarket : Market;
  return (
    <main className="campaign">
      <div className="setup-head camp-head">
        <button className="ghost" onClick={onExit}>← Menu</button>
        <h1>Gladiator campaign</h1>
        <div className="spacer" />
        <button className="ghost small" onClick={() => onBook({ ...book, active: null })}><Pix name="people" />Switch hero</button>
        <button className="ghost small" onClick={() => downloadSave(state)} title="Save this hero to a file (a backup you can load later)"><Pix name="save" />Download save</button>
        <nav className="tabs-inline camp-tabs">
          {(['grounds', 'hub', 'hero', 'deck', 'shop', 'train'] as View[]).map((v) => (
            <button key={v} className={view === v ? 'on' : ''} aria-current={view === v ? 'page' : undefined} onClick={() => setView(v)}>
              <Pix name={TAB_ICON[v]} />
              {v === 'grounds' ? 'Grounds' : v === 'hub' ? 'Arena' :v === 'hero' ? 'Hero & inventory' : v === 'deck' ? 'Deck' : v === 'shop' ? 'Market' : `Training${waitingChoices(state.gladiator, pendingFeats(state.gladiator)).length ? ` (${waitingChoices(state.gladiator, pendingFeats(state.gladiator)).length})` : pendingFeats(state.gladiator) || pendingAbility(state.gladiator) ? ' •' : ''}`}
            </button>
          ))}
        </nav>
      </div>
      {error && <p className="warn">{error}</p>}
      {classic ? <ClassicGladiatorCard state={state} /> : view !== 'hub' && <GladiatorCard state={state} />}
      {lockFor && <TraitLockDialog state={state} offer={lockFor} onBack={() => setLockFor(null)} onChange={toTraits} onFight={(o) => { setLockFor(null); onFight(o); }} />}
      {!lockFor && traitChangeOffer(state) && <TraitOfferDialog state={state} mutate={mutate} onChange={toTraits} />}
      {view === 'hub' && <HubView state={state} mutate={mutate} onFight={fight} lastResult={lastResult} family={family} onFamily={onFamily} onAbandon={() => {
        const slots = { ...book.slots };
        if (book.active) delete slots[book.active];
        onBook({ ...book, active: null, slots });
      }} />}
      {view === 'grounds' && <Grounds friends={online?.friends} myTag={online?.me} onWalk={online?.onWalk} sheet={state.gladiator} bouts={state.bouts} onOpen={openPlace} champions={championsOf(state, family)} history={state.history} hall={state.hall} hints={hintState(state)}
        quests={{ byGiver: Object.fromEntries(PEOPLE.map((p) => [p.id, questFor(state, p.id)])), log: questLog(state), level: state.gladiator.level }}
        onTakeQuest={(id) => mutate((s) => takeQuest(s, id))} onClaimQuest={(id) => mutate((s) => { claimQuest(s, id); })} />}
      {view === 'hero' && <section className="panel"><TraitsLine state={state} onChange={toTraits} /></section>}
      {view === 'hero' && <HeroPage g={state.gladiator} onFigureBody={(b) => mutate((s) => { s.gladiator.figureBody = b; })} />}
      {view === 'deck' && <DeckView sheet={state.gladiator} />}
      {view === 'shop' && <Shop state={state} mutate={mutate} />}
      {view === 'train' && <Train state={state} mutate={mutate} />}
    </main>
  );
}

// ---------------- hero picker (save slots) ----------------

function HeroPicker({ book, onBook, onNew, onExit }: { book: SaveBook; onBook: (b: SaveBook) => void; onNew: () => void; onExit: () => void }) {
  const [msg, setMsg] = useState<string | null>(null);
  const next = nextRaceUnlock(book.profile.totalWins);
  const nextCls = nextClassUnlock(book.profile.totalWins);
  return (
    <main className="campaign">
      <div className="setup-head">
        <button className="ghost" onClick={onExit}>← Menu</button>
        <h1>Choose your gladiator</h1>
      </div>
      <section className="panel">
        {Object.entries(book.slots).map(([id, s]) => {
          const sb = buildStatBlock(s.gladiator);
          return (
            <div key={id} className="kv">
              <span className="row-inline">
                <Portrait hue={s.gladiator.portrait.hue} glyph={s.gladiator.portrait.glyph} who={s.gladiator} size={36} />
                <span><b>{s.gladiator.name}</b> <span className="small muted">{sb.summary} · {s.gladiator.record.wins}–{s.gladiator.record.losses} · {s.gladiator.gold.toLocaleString()} gp</span></span>
              </span>
              <span className="row-inline">
                <button className="primary small" onClick={() => onBook({ ...book, active: id })}>Continue</button>
                <button className="ghost small" onClick={() => downloadSave(s)}>💾 Download</button>
                <button className="ghost small" onClick={() => {
                  if (!window.confirm(`Delete ${s.gladiator.name}? This can't be undone (download a save first if you want a backup).`)) return;
                  const slots = { ...book.slots }; delete slots[id];
                  onBook({ ...book, slots, active: null });
                }}>Delete</button>
              </span>
            </div>
          );
        })}
        <div className="row-inline" style={{ marginTop: 10 }}>
          <button className="primary" onClick={onNew}>＋ New gladiator</button>
          <label className="ghost small file-btn">📂 Load save file
            <input type="file" accept=".json,application/json" style={{ display: 'none' }} onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              try { const s = await readSaveFile(f); const id = newSlotId(); onBook({ ...book, active: id, slots: { ...book.slots, [id]: s } }); }
              catch (err) { setMsg((err as Error).message); }
            }} />
          </label>
        </div>
        {msg && <p className="warn">{msg}</p>}
        <p className="small muted">All your heroes' wins count toward unlocks: {book.profile.totalWins} total win{book.profile.totalWins === 1 ? '' : 's'}.{next ? ` Next new race: ${RACES[next.raceId].name} at ${next.wins} wins.` : ''}{nextCls ? ` Next new class: ${CLASSES[nextCls.classId].name} at ${nextCls.wins} wins.` : ''}</p>
      </section>
    </main>
  );
}

// The gladiator card and the Arena tab (Hub, family bouts) are in ArenaHub.tsx.

// ---------------- market ----------------

// ---------------- training ----------------

/** T1 (playtest 2026-12-17): redo the ability scores with the 32-point buy, free before the first bout and once for a Quick-start hero. */
function AbilityPanel({ state, mutate }: { state: CampaignState; mutate: (f: (s: CampaignState) => void) => void }) {
  const g = state.gladiator;
  const kind = abilityRebuild(state);
  const [draft, setDraft] = useState<CharacterSheet['baseAbilities'] | null>(null);
  const [open, setOpen] = useState(false);
  if (!kind) return null;
  const base = draft ?? g.baseAbilities;
  const sb = buildStatBlock({ ...g, baseAbilities: base });
  const pb = pointBuyTotal(base);
  const why = rebuildProblem(base);
  const lost = draft ? featsLostBy(state, draft, recheckFeats) : [];
  const changed = !!draft && ABILITIES.some((a) => draft[a] !== g.baseAbilities[a]);
  return (
    <section className="panel ability-panel">
      <h3>Ability scores {kind === 'free' ? <span className="small muted">— free to change before your first bout</span> : <span className="small muted">— one free rebuild</span>}</h3>
      {!open ? (
        <p className="small">{kind === 'free' ? 'Your scores were set when you made your hero; you can redo them with the 32-point buy until your first bout.' : 'Quick start chose your scores for you. You can redo them once, with the arena\'s 32-point buy, at any time.'}{' '}
          <button className="small" onClick={() => setOpen(true)}>Change ability scores</button></p>
      ) : (
        <>
          <p className="small">Point buy: <b className={pb > 32 ? 'warn' : ''}>{pb}/32</b>. Nothing below 7 or above 18 before racial modifiers. Level-up increases stay as they are.</p>
          <div className="pointbuy">
            {ABILITIES.map((a) => {
              const bump = (dv: number) => { const v = base[a] + dv; if (v < 7 || v > 18) return; setDraft({ ...base, [a]: v }); };
              return (
                <div key={a} className="pb-row">
                  <b>{a.toUpperCase()}</b>
                  <button className="ghost" aria-label={`Lower ${a}`} onClick={() => bump(-1)}>−</button>
                  <span>{base[a]}</span>
                  <button className="ghost" aria-label={`Raise ${a}`} onClick={() => bump(1)}>+</button>
                  <span className="small muted">final {sb.abilities[a]} ({sb.mod[a] >= 0 ? '+' : ''}{sb.mod[a]}) · cost {pointCost(base[a])}</span>
                </div>
              );
            })}
          </div>
          <p className="small">HP {sb.hpMax} · Fort {sb.saves.fort >= 0 ? '+' : ''}{sb.saves.fort} · Ref {sb.saves.ref >= 0 ? '+' : ''}{sb.saves.ref} · Will {sb.saves.will >= 0 ? '+' : ''}{sb.saves.will}</p>
          {lost.length > 0 && <p className="small warn">These feats would be lost (their requirements fail): {lost.map((f) => featName(f, (w) => WEAPONS[w]?.name ?? w)).join(', ')}. You can pick new ones after.</p>}
          {why && <p className="small warn">{why}</p>}
          <div className="row-inline">
            <button className="primary" disabled={!changed || !!why} onClick={() => { mutate((s) => { rebuildAbilities(s, base); }); setDraft(null); setOpen(false); }}>
              {kind === 'quick' ? 'Use my one rebuild' : 'Save scores'}</button>
            <button className="ghost" onClick={() => { setDraft(null); setOpen(false); }}>Cancel</button>
          </div>
        </>
      )}
    </section>
  );
}

function Train({ state, mutate }: { state: CampaignState; mutate: (f: (s: CampaignState) => void) => void }) {
  const g = state.gladiator;
  const budget = featBudget(g);
  const elig = eligibleFeats(g);
  const [weaponFor, setWeaponFor] = useState(g.weapons[0]?.id ?? 'longsword');
  // Spell Focus: the schools of the spells this gladiator can cast, most common first.
  const schools = (() => {
    const n: Record<string, number> = {};
    for (const id of [...(g.spells ?? []).flat(), ...(g.spellsKnown ?? []).flat()]) { const sc = SPELLS[id]?.school; if (sc) n[sc] = (n[sc] ?? 0) + 1; }
    return Object.keys(n).sort((a, b) => n[b] - n[a]);
  })();
  const [schoolFor, setSchoolFor] = useState('');
  const school = schools.includes(schoolFor) ? schoolFor : schools[0] ?? 'evocation';
  const isCaster = !!casterStatFor(g.classId);
  const alch = g.classId === 'alchemist';
  const spont = isSpontaneous(g.classId);
  return (
    <div className="train">
      <HeroCard g={g} />
      <ChoicesPanel state={state} mutate={mutate} />
      <AbilityPanel state={state} mutate={mutate} />
      <section className="panel">
        <h3>Feats ({g.feats.length}/{budget.total})</h3>
        <p className="small muted">{budget.general} general (1st, 3rd, 5th level{g.raceId === 'human' ? ', +1 human' : ''}{g.level >= 6 ? ', +1 per 5,000 XP after 15,000 (P6)' : ''}){budget.bonus ? ` + ${budget.bonus} bonus (${budget.bonusKind})` : ''}.</p>
        {g.feats.map((f, i) => (
          <div key={`${f}${i}`} className="kv"><span>{featName(f, (w) => WEAPONS[w]?.name ?? w)}</span>
            <button className="ghost small" onClick={() => mutate((s) => retrainFeat(s, i))}>Retrain ({retrainCost(state) ? `${retrainCost(state)} gp` : 'free before your first bout'})</button></div>
        ))}
        {pendingFeats(g) > 0 && (
          <>
            <h4>Choose {pendingFeats(g)} feat{pendingFeats(g) > 1 ? 's' : ''}</h4>
            <label className="small">Weapon for Weapon Focus / Specialization
              <select value={weaponFor} onChange={(e) => setWeaponFor(e.target.value)}>
                {g.weapons.map((w, i) => <option key={i} value={w.id}>{WEAPONS[w.id].name}</option>)}
              </select>
            </label>
            {elig.some((f) => f.param === 'school') && (
              <label className="small">School for Spell Focus
                <select value={school} onChange={(e) => setSchoolFor(e.target.value)}>
                  {(schools.length ? schools : ['evocation']).map((sc) => <option key={sc} value={sc}>{sc}</option>)}
                </select>
              </label>
            )}
            {elig.map((f) => (
              <div key={f.id} className="kv"><span><b>{f.name}</b> <span className="small muted">{f.desc}</span>{(() => { const n = featGearNote(f.id, g); return n && <span className={`small gear-note ${n.ok ? 'ok' : 'no'}`}> {n.ok ? '✔' : '✖'} {n.text}{n.ok ? '' : ' — not with your gear now'}</span>; })()}</span>
                <button className="small" onClick={() => mutate((s) => { takeFeat(s, f.param === 'weapon' ? `${f.id}:${weaponFor}` : f.param === 'school' ? `${f.id}:${school}` : f.id); reprepare(s); })}>Take</button></div>
            ))}
          </>
        )}
      </section>
      {pendingAbility(g) && (
        <section className="panel">
          <h3>Ability increase (level 4)</h3>
          <div className="row-inline">{ABILITIES.map((a) => <button key={a} onClick={() => mutate((s) => { raiseAbility(s, a); reprepare(s); })}>+1 {a.toUpperCase()}</button>)}</div>
        </section>
      )}
      {alch && <AlchemyPanel state={state} mutate={mutate} />}
      {g.classId === 'brawler' && <BrawlerPanel state={state} mutate={mutate} />}
      {g.classId === 'oracle' && <OraclePanel state={state} mutate={mutate} />}
      {g.classId === 'ranger' && <RangerPanel state={state} mutate={mutate} />}
      {isCaster && (
        <section className="panel">
          <h3>{alch ? 'Extracts' : spont ? 'Spells known' : 'Spells'}</h3>
          <p className="small muted">{spont ? 'Pick the spells you know at each level (in order; extra picks wait for the next level). In a fight you cast any known spell from any free slot of its level.' : `Pick the ${alch ? 'formulae' : 'spells'} to prepare at each level; slots are filled from your picks in order (repeats fill extra slots).`}{g.classId === 'oracle' ? ' Your cure spells are known for free.' : ''}{g.classId === 'cleric' ? ' Domain slots are added automatically.' : ''}{alch ? ' Extracts only affect you, need no concentration, and drinking one provokes like a potion.' : ''}</p>
          <SpellLevels g={g} picks={state.spellPriority ?? []}
            onToggle={(L, id) => mutate((st) => { const p = (st.spellPriority ??= []); p[L] = p[L]?.includes(id) ? p[L].filter((x) => x !== id) : [...(p[L] ?? []), id]; reprepare(st); })} />
        </section>
      )}
      <PreBuffs state={state} mutate={mutate} />
    </div>
  );
}

function AlchemyPanel({ state, mutate }: { state: CampaignState; mutate: (f: (s: CampaignState) => void) => void }) {
  const g = state.gladiator;
  const sb = buildStatBlock(g);
  const order = g.discoveries ?? [];
  const active = activeDiscoveries(g);
  const slots = Math.floor(g.level / 2);
  return (
    <section className="panel">
      <h3>Alchemy</h3>
      <p className="small">Bombs: {bombsPerDay(g.level, sb.mod.int)} per day, {bombDice(g.level)}d6{sb.mod.int >= 0 ? '+' : ''}{sb.mod.int} fire, splash {Math.max(1, bombDice(g.level) + sb.mod.int)}, Reflex DC {bombDC(g.level, sb.mod.int)}. One per round. Throw Anything: +{Math.max(0, sb.mod.int)} damage with alchemist's fire.</p>
      <label className="small">Mutagen
        <select value={g.mutagen ?? 'str'} onChange={(e) => mutate((s) => { s.gladiator.mutagen = e.target.value as MutagenStat; })}>
          {(['str', 'dex', 'con'] as MutagenStat[]).map((a) => <option key={a} value={a}>+4 {a.toUpperCase()} / −2 {MUTAGEN_PENALTY[a].toUpperCase()} (+2 natural armor)</option>)}
        </select>
      </label>
      <h4>Discoveries ({active.length}/{slots} known — one at 2nd, 4th and 6th level)</h4>
      <p className="small muted">Click to add or remove; you know the first ones in this order (a discovery's prerequisite must come before it).</p>
      <div className="chips">
        {Object.values(DISCOVERIES).map((d) => (
          <button key={d.id} className={`chip ${order.includes(d.id) ? 'on' : ''}`} title={d.desc}
            onClick={() => mutate((s) => { const p = s.gladiator.discoveries ?? []; s.gladiator.discoveries = p.includes(d.id) ? p.filter((x) => x !== d.id) : [...p, d.id]; })}>
            {d.name}{d.requires ? ` (needs ${DISCOVERIES[d.requires].name})` : ''}
          </button>
        ))}
      </div>
      <p className="small">Order: {order.map((id, i) => `${i + 1}. ${DISCOVERIES[id]?.name}${active.includes(id) ? ' ✔' : ''}`).join('  ') || '—'}</p>
    </section>
  );
}

function RangerPanel({ state, mutate }: { state: CampaignState; mutate: (f: (s: CampaignState) => void) => void }) {
  const g = state.gladiator;
  const fe = g.favoredEnemies ?? ['humanoid:human'];
  const setFe = (i: number, v: string) => mutate((s) => { const list = [...(s.gladiator.favoredEnemies ?? ['humanoid:human'])]; list[i] = v; s.gladiator.favoredEnemies = list; });
  return (
    <section className="panel">
      <h3>Ranger</h3>
      <div className="row-inline">
        <label>Favored enemy (1st)
          <select value={fe[0]} onChange={(e) => setFe(0, e.target.value)}>{Object.entries(FAVORED_ENEMIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        </label>
        {g.level >= 5 && (
          <>
            <label>Second favored enemy (5th)
              <select value={fe[1] ?? ''} onChange={(e) => setFe(1, e.target.value)}>{Object.entries(FAVORED_ENEMIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
            </label>
            <label>+2 more against
              <select value={g.favoredBoost ?? fe[0]} onChange={(e) => mutate((s) => { s.gladiator.favoredBoost = e.target.value; })}>{fe.slice(0, 2).map((k) => <option key={k} value={k}>{FAVORED_ENEMIES[k]}</option>)}</select>
            </label>
          </>
        )}
        <label>Combat style
          <select value={g.combatStyle ?? 'archery'} onChange={(e) => mutate((s) => { s.gladiator.combatStyle = e.target.value as 'archery' | 'twf'; })}>
            <option value="archery">Archery</option><option value="twf">Two-weapon combat</option>
          </select>
        </label>
      </div>
      <p className="small muted">Most arena foes are humanoids: humans (and half-elves/half-orcs), elves, dwarves, orcs, goblinoids… Tieflings, aasimar and oreads are outsiders (native); the lion is an animal.</p>
    </section>
  );
}

function OraclePanel({ state, mutate }: { state: CampaignState; mutate: (f: (s: CampaignState) => void) => void }) {
  const g = state.gladiator;
  const m = MYSTERIES[g.mystery ?? 'waves'];
  const order = g.revelations ?? [];
  const active = activeRevelations(g);
  return (
    <section className="panel">
      <h3>Oracle</h3>
      <p className="small">Mystery: <b>{m?.name}</b> — {m?.desc} · Curse: <b>{CURSES[g.curse ?? 'tongues']?.name}</b> — {CURSES[g.curse ?? 'tongues']?.desc}</p>
      <h4>Revelations ({active.length}/{g.level >= 3 ? 2 : 1} — one at 1st, another at 3rd)</h4>
      <div className="chips">
        {Object.values(m?.revelations ?? {}).map((r) => (
          <button key={r.id} className={`chip ${order.includes(r.id) ? 'on' : ''}`} title={r.desc}
            onClick={() => mutate((s) => { const p = s.gladiator.revelations ?? []; s.gladiator.revelations = p.includes(r.id) ? p.filter((x) => x !== r.id) : [...p, r.id]; })}>{r.name}</button>
        ))}
      </div>
      <p className="small">Order: {order.map((id, i) => `${i + 1}. ${m?.revelations[id]?.name}${active.includes(id) ? ' ✔' : ''}`).join('  ') || '—'}</p>
    </section>
  );
}

function BrawlerPanel({ state, mutate }: { state: CampaignState; mutate: (f: (s: CampaignState) => void) => void }) {
  const g = state.gladiator;
  const mauler = g.archetype === 'mutagenic_mauler';
  return (
    <section className="panel">
      <h3>Brawler</h3>
      <label className="small">Maneuver training {g.level < 3 ? '(starts at 3rd level)' : ''}
        <select value={g.maneuverTraining ?? 'grapple'} onChange={(e) => mutate((s) => { s.gladiator.maneuverTraining = e.target.value; })}>
          {TRAINABLE_MANEUVERS.map((m) => <option key={m} value={m}>{maneuverLabel(m)}</option>)}
        </select>
      </label>
      <p className="small muted">+1 to your combat maneuver bonus and defense with this maneuver. Pick the one you use most.</p>
      {mauler && (
        <label className="small">Mutagen
          <select value={g.mutagen ?? 'str'} onChange={(e) => mutate((s) => { s.gladiator.mutagen = e.target.value as MutagenStat; })}>
            {(['str', 'dex', 'con'] as MutagenStat[]).map((a) => <option key={a} value={a}>+4 {a.toUpperCase()} / −2 {MUTAGEN_PENALTY[a].toUpperCase()} (+2 natural armor)</option>)}
          </select>
        </label>
      )}
    </section>
  );
}

function PreBuffs({ state, mutate }: { state: CampaignState; mutate: (f: (s: CampaignState) => void) => void }) {
  const g = state.gladiator;
  const sb = buildStatBlock(g);
  const cl = sb.caster?.cl ?? 1;
  const options = [
    ...(hasMutagen(g) ? [{ id: 'mutagen', name: 'Mutagen' }] : []),
    ...(activeRevelations(g).includes('ice_armor') ? [{ id: 'ice_armor', name: 'Ice Armor (revelation)' }] : []),
    // Spontaneous casters: known spells that are buffs lasting at least 1 minute.
    ...(isSpontaneous(g.classId) ? [...new Set(spellsKnownFor(g).flat())].filter((id) => SPELLS[id]?.tags.includes('buff') && durationRounds(SPELLS[id], g.level) >= 10).map((id) => ({ id, name: SPELLS[id].name })) : []),
    ...(RACES[g.raceId]?.spellLike ?? []).filter((id) => SPELLS[id] && durationRounds(SPELLS[id], g.level) >= 10).map((id) => ({ id: `sla:${id}`, name: `${SPELLS[id].name} (racial)` })),
    ...[...new Set((g.spells ?? []).flat())].filter((id) => SPELLS[id]?.tags.includes('buff') && durationRounds(SPELLS[id], cl) >= 10).map((id) => ({ id, name: SPELLS[id].name })),
    ...[...new Set(g.items ?? [])].filter((id) => {
      const it = CONSUMABLES[id];
      if (it?.kind === 'scroll') return scrollRoute(g, buildStatBlock(g), it).ok && SPELLS[it.spell]?.tags.includes('buff') && durationRounds(SPELLS[it.spell], it.cl) >= 10;
      if (it?.kind === 'wand') return wandRoute(g, buildStatBlock(g), it).ok && SPELLS[it.spell]?.tags.includes('buff') && durationRounds(SPELLS[it.spell], it.cl) >= 10;
      return it?.kind === 'potion' && SPELLS[it.spell]?.tags.includes('buff') && durationRounds(SPELLS[it.spell], it.cl) >= 10;
    }).map((id) => ({ id: `item:${id}`, name: CONSUMABLES[id].name })),
  ];
  // T4: buffs you picked that got no slot can't be pre-buffed; say so instead of leaving them out
  const unprepared = isSpontaneous(g.classId) ? [] : [...new Set((state.spellPriority ?? []).flat())].filter((id) => SPELLS[id]?.tags.includes('buff') && durationRounds(SPELLS[id], cl) >= 10 && !options.some((o) => o.id === id));
  if (!options.length && !unprepared.length) return null;
  const list = g.preBuffs ?? [];
  return (
    <section className="panel">
      <h3>Pre-buff rounds ({list.length}/5)</h3>
      <p className="small muted">Arena rule: up to 5 rounds (−4…0) before initiative, only effects lasting at least 1 minute; durations tick from the round used.</p>
      <PreBuffTiles g={g} options={options} unprepared={unprepared}
        onToggle={(id) => mutate((s) => { const p = s.gladiator.preBuffs ?? []; s.gladiator.preBuffs = p.includes(id) ? p.filter((x) => x !== id) : p.length < 5 ? [...p, id] : p; })} />
    </section>
  );
}

// ---------------- creator ----------------

/** Quick start: one friendly choice per class, picked from the builds that do best for new players. */
const QUICK = [
  { classId: 'fighter', styleId: 'sword_board', icon: '⚔️', title: 'Fighter', text: 'Sword, shield and heavy armor. Walk up and hit! A great first hero.', tag: 'Recommended' },
  { classId: 'cleric', styleId: 'battle_priest', icon: '☀️', title: 'Cleric', text: 'A holy warrior with a mace, armor and healing magic.', tag: 'Tough' },
  { classId: 'rogue', styleId: 'duelist', icon: '🗡️', title: 'Rogue', text: 'Quick and sneaky. Trick foes, then strike where it hurts.', tag: 'Tricky' },
  { classId: 'wizard', styleId: 'enchanter', icon: '🔮', title: 'Wizard', text: 'Spells like Sleep and Magic Missile — powerful but fragile.', tag: 'Clever' },
  { classId: 'barbarian', styleId: 'berserker', icon: '🪓', title: 'Barbarian', text: 'A huge axe and a mighty rage. Press Rage, then charge in!', tag: 'Unlocked' },
  { classId: 'alchemist', styleId: 'bomber', icon: '⚗️', title: 'Alchemist', text: 'Throw exploding bombs from a distance, then drink potions that make you tougher.', tag: 'Unlocked' },
  { classId: 'monk', styleId: 'open_hand', icon: '👊', title: 'Monk', text: 'No armor, no sword — fast fists, a flurry of blows and a stunning punch!', tag: 'Unlocked' },
  { classId: 'magus', styleId: 'spellblade', icon: '⚡', title: 'Magus', text: 'Sword in one hand, lightning in the other: hit and cast in the same turn!', tag: 'Unlocked' },
  { classId: 'ranger', styleId: 'ranger_archer', icon: '🏹', title: 'Ranger', text: 'A hunter with a bow: extra damage against the kind of foe you know best.', tag: 'Unlocked' },
  { classId: 'swashbuckler', styleId: 'fencer', icon: '🤺', title: 'Swashbuckler', text: 'A quick rapier and a lot of style: block attacks and strike right back!', tag: 'Unlocked' },
  { classId: 'oracle', styleId: 'tide_oracle', icon: '🌊', title: 'Oracle', text: 'Gifted by the sea: armor of ice, healing magic, and any spell you know whenever you need it.', tag: 'Unlocked' },
  { classId: 'brawler', styleId: 'pit_fighter', icon: '🥊', title: 'Brawler', text: 'Big fists and quick tricks: punch twice in a row, borrow a fighting move when you need it, and land a knockout punch!', tag: 'Unlocked' },
];
const FUN_NAMES = ['Brave Pip', 'Rowan Stormheart', 'Tilda the Bold', 'Max Ironfist', 'Luna Swiftblade', 'Finn Oakshield', 'Ada Sunspear', 'Bram the Mighty', 'Nell Quickstep', 'Theo Brightsword', 'Ivy Thornwood', 'Otto Hammerhand'];

function Creator({ onDone, onExit, totalWins }: { onDone: (s: CampaignState) => void; onExit: () => void; totalWins: number }) {
  const [classId, setClassId] = useState('fighter');
  const [styleId, setStyleId] = useState('sword_board');
  const [raceId, setRaceId] = useState('human');
  const [name, setName] = useState(() => FUN_NAMES[Math.floor(Math.random() * FUN_NAMES.length)]);
  const [seed] = useState(newSeed);
  const difficulty: DifficultyId = 'beginner'; // "Normal": the standard start (the step-by-step creator offers the others)
  const expert = false; // every hero starts at the beginning; harder modes, classes and races unlock by playing
  const classes = unlockedClasses(totalWins, expert);
  const template = useMemo(() => newGladiator({ name: name || 'Rookie', styleId, raceId, seed }), [styleId, raceId, seed, name]);
  const [abil, setAbil] = useState<Record<Ability, number> | null>(null);
  const [path, setPath] = useState<'quick' | 'custom' | null>(null);
  const base = abil ?? template.baseAbilities;
  // Quick start heroes get the same recommended traits as the step-by-step creator (changeable in Training)
  const traits = template.traits ?? recommendedTraits(!!casterStatFor(classId) && classId !== 'alchemist');
  const sheet: CharacterSheet = recheckFeats({ ...template, traits, baseAbilities: base, flexibleAbility: RACES[raceId].flexibleBonus ? template.flexibleAbility : undefined });
  const pb = pointBuyTotal(base);
  const scores = finalAbilities(sheet);
  return (
    <main className="campaign creator">
      <div className="setup-head">
        <button className="ghost" onClick={path ? () => setPath(null) : onExit}>{path ? '← Back' : '← Menu'}</button>
        <h1>A new gladiator</h1>
      </div>
      <nav className="breadcrumbs small" aria-label="Where you are">Menu › New gladiator{path ? ` › ${path === 'quick' ? 'Quick start' : 'Build my own'}` : ''}</nav>
      {!path && (
        <section className="creator-paths">
          <h2>How do you want to make your gladiator?</h2>
          <div className="modes">
            <button className="mode primary" onClick={() => setPath('quick')}>
              <div className="big">⚡</div>
              <h2>Quick start</h2>
              <p>Pick a hero and a name. We choose the ability scores, traits, skills and gear for you, and the Coach helps you every turn. Best if you're new to Pathfinder.</p>
            </button>
            <button className="mode primary" onClick={() => setPath('custom')}>
              <div className="big">🛠</div>
              <h2>Build my own</h2>
              <p>Choose everything step by step: class, race, ability scores, alignment, skills, feats, traits, spells and gear.</p>
            </button>
          </div>
        </section>
      )}
      {path === 'quick' && (
      <section className="panel quickstart">
        <h3>Quick start — new to Pathfinder? Start here!</h3>
        <p className="small">Pick a hero, give them a name, and press Start. The Coach will show you a good move every turn and explain the rules as you go. Losing is fine — you still earn experience and gold!</p>
        <div className="class-cards">
          {QUICK.filter((q) => classes.includes(q.classId)).map((q) => (
            <button key={q.classId} className={`class-card ${classId === q.classId && styleId === q.styleId ? 'on' : ''}`}
              onClick={() => { setClassId(q.classId); setStyleId(q.styleId); setRaceId('human'); setAbil(null); }}>
              <div className="big">{q.icon}</div>
              <b>{q.title}</b> <span className="small muted">({q.tag})</span>
              <div className="small">{q.text}</div>
            </button>
          ))}
        </div>
        <div className="row-inline" style={{ marginTop: 8 }}>
          <label>Name <input value={name} onChange={(e) => setName(e.target.value)} /></label>
          <button className="ghost small" onClick={() => setName(FUN_NAMES[Math.floor(Math.random() * FUN_NAMES.length)])}>🎲 Random name</button>
        </div>
        <div className="setup-foot" style={{ marginTop: 8 }}>
          <button className="primary" disabled={pb > 32 || !name.trim()} onClick={() => onDone({ ...newCampaign({ ...sheet, name: name.trim() }, difficulty, seed, expert), createdWith: 'quick' })}>Start! ⚔</button>
          <span className="small muted">Difficulty: {DIFFICULTIES[difficulty].label} (you can change it any time)</span>
        </div>
        <div className="quick-summary small" aria-label="What Quick start picks for you">
          <b>Picked for you:</b> {ABILITIES.map((a) => `${a.toUpperCase()} ${scores[a]}`).join(' · ')} · Traits: {traits.map((t) => TRAITS[t]?.name ?? t).join(', ') || 'none'}
          <div className="muted">You can change the traits, skills and alignment in Training before your first fight. Quick start chose the ability scores for you; you can redo them once in Training, at any time. Want to pick them yourself now? <button type="button" className="ghost small" onClick={() => setPath('custom')}>Build my own</button></div>
        </div>
      </section>
      )}
      {path === 'custom' && (
      <section className="panel">
        <h3>Build my own</h3>
        <p className="lede small">You wake on the sand of the Colosseum of Sparn, bound by Athena's pact: fight, fall, rise again. Level 1, 32-point buy, 500 gp — the forum's starting rules. Four classes to begin with; more unlock as you climb.</p>
        <StepCreator classes={classes} totalWins={totalWins} name={name} onName={setName} onDone={(s) => onDone({ ...s, createdWith: 'custom' })} />
      </section>
      )}
    </main>
  );
}

