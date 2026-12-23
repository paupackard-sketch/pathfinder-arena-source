import { useEffect, useMemo, useState } from 'react';
import {
  AUTO_RUNGS, DIFFICULTIES, TITLE_BOUT, traitChangeOffer, traitLockWarning, nextClassUnlock, nextRaceUnlock, unlockedClasses, HERO_POINTS_PER_BOUT, retrainCost, aidsOn, autoCap, autoLevelUp, effective, isUnlocked, practiceOffer, unlockText, eligibleFeats, featBudget, newCampaign, newGladiator, npcSheet, pendingAbility, pendingFeats,
  levelUpStatus, raiseAbility, rebuildAbilities, recheckFeats, reprepare, retrainFeat, takeFeat,
  type BoutOffer, type CampaignState, type DifficultyId,
} from '../engine/campaign';
import { scrollRoute, wandRoute } from '../engine/magic';
import { buildStatBlock, finalAbilities, pointBuyTotal, pointCost } from '../engine/character';
import { CLASSES, XP_FOR_LEVEL, casterStatFor } from '../engine/data/classes';
import { DISCOVERIES, MUTAGEN_PENALTY, activeDiscoveries, bombDC, bombDice, bombsPerDay, hasMutagen, type MutagenStat } from '../engine/data/alchemy';
import { RACES } from '../engine/data/races';
import { ARENAS } from '../engine/data/arenas';
import { featName } from '../engine/data/feats';
import { WEAPONS } from '../engine/data/items';
import { CONSUMABLES } from '../engine/data/consumables';
import { SPELLS, canIntensify, durationRounds, spellLevelFor, spellsPerDay } from '../engine/data/spells';
import { CURSES, MYSTERIES, activeRevelations, isSpontaneous, knownCountsFor, spellsKnownFor } from '../engine/data/oracle';
import { FAVORED_ENEMIES } from '../engine/data/ranger';
import { TRAINABLE_MANEUVERS, maneuverLabel } from '../engine/maneuvers';
import { ABILITIES, type Ability, type CharacterSheet } from '../engine/types';
import { newSeed } from '../engine/rng';
import { downloadSave, loadPlayers, newSlotId, readSaveFile, type FamilyChallenge, type FamilyHero, type SaveBook } from './saves';
import { Portrait } from './Portrait';
import { StatSummary } from './Sheet';
import { DeckView } from './Codex';
import { HeroPage } from './HeroPage';
import { Market } from './Market';
import { StepCreator } from './StepCreator';
import { HeroCard, SpellCardPop, featGearNote, heroSpellCard } from './HeroCard';
import type { CardData } from './cards';
import { ChoicesPanel } from './ChoicesPanel';
import { TraitLockDialog, TraitOfferDialog, TraitsLine } from './TraitDialogs';
import { OPEN_LABEL, abilityRebuild, featsLostBy, isOpen, rebuildProblem, recommendedTraits, waitingChoices } from '../engine/creation';
import { TRAITS } from '../engine/data/traits';
import { LEAGUE_BOUTS_PER_ROUND, leagueLevel, newsLine } from '../engine/league';
import { BoutLogs } from './BoutLogs';
import { Grounds } from './hub/Grounds';
import { championsOf } from './hub/touches';
import { hintState } from './hub/hints';
import { claimQuest, questFor, questLog, takeQuest } from './hub/quests';
import { PEOPLE } from './hub/people';
import type { PlaceOpen } from './hub/groundsMap';

type View = 'hub' | 'hero' | 'deck' | 'shop' | 'train' | 'grounds';

export function Campaign({ state, book, onChange, onBook, onFight, onExit, lastResult, family = [], onFamily, onGrounds }: {
  state: CampaignState | null; book: SaveBook; onChange: (s: CampaignState | null) => void; onBook: (b: SaveBook) => void;
  onFight: (o: BoutOffer) => void; onExit: () => void;
  /** Other heroes on this computer (every player's), for family bouts. */
  family?: FamilyHero[]; onFamily?: (c: FamilyChallenge) => void;
  lastResult?: { lines: string[]; levelUp: string[] } | null;
  /** The walkable grounds are shown (or not): the grounds have their own music (HUB_PLAN H4). */
  onGrounds?: (on: boolean) => void;
}) {
  const [view, setView] = useState<View>('hub');
  const onGround = view === 'grounds' && !!state;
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
    if (o.heading) setTimeout(() => [...document.querySelectorAll('.campaign h3')].find((h) => h.textContent?.includes(o.heading!))?.scrollIntoView({ block: 'start' }), 60);
  };
  const toTraits = () => { setLockFor(null); setView('train'); setTimeout(() => document.querySelector('.trait-picker')?.scrollIntoView({ block: 'center' }), 50); };
  return (
    <main className="campaign">
      <div className="setup-head">
        <button className="ghost" onClick={onExit}>← Menu</button>
        <h1>Gladiator campaign</h1>
        <div className="spacer" />
        <button className="ghost small" onClick={() => onBook({ ...book, active: null })}>👥 Switch hero</button>
        <button className="ghost small" onClick={() => downloadSave(state)} title="Save this hero to a file (a backup you can load later)">💾 Download save</button>
        <nav className="tabs-inline">
          {(['grounds', 'hub', 'hero', 'deck', 'shop', 'train'] as View[]).map((v) => (
            <button key={v} className={view === v ? 'on' : ''} onClick={() => setView(v)}>
              {v === 'grounds' ? '🗺 Grounds' : v === 'hub' ? 'Arena' : v === 'hero' ? 'Hero & inventory' : v === 'deck' ? 'Deck' : v === 'shop' ? 'Market' : `Training${waitingChoices(state.gladiator, pendingFeats(state.gladiator)).length ? ` (${waitingChoices(state.gladiator, pendingFeats(state.gladiator)).length})` : pendingFeats(state.gladiator) || pendingAbility(state.gladiator) ? ' •' : ''}`}
            </button>
          ))}
        </nav>
      </div>
      {error && <p className="warn">{error}</p>}
      <GladiatorCard state={state} />
      {lockFor && <TraitLockDialog state={state} offer={lockFor} onBack={() => setLockFor(null)} onChange={toTraits} onFight={(o) => { setLockFor(null); onFight(o); }} />}
      {!lockFor && traitChangeOffer(state) && <TraitOfferDialog state={state} mutate={mutate} onChange={toTraits} />}
      {view === 'hub' && <Hub state={state} mutate={mutate} onFight={fight} lastResult={lastResult} family={family} onFamily={onFamily} onAbandon={() => {
        const slots = { ...book.slots };
        if (book.active) delete slots[book.active];
        onBook({ ...book, active: null, slots });
      }} />}
      {view === 'grounds' && <Grounds sheet={state.gladiator} bouts={state.bouts} onOpen={openPlace} champions={championsOf(state, family)} history={state.history} hall={state.hall} hints={hintState(state)}
        quests={{ byGiver: Object.fromEntries(PEOPLE.map((p) => [p.id, questFor(state, p.id)])), log: questLog(state), level: state.gladiator.level }}
        onTakeQuest={(id) => mutate((s) => takeQuest(s, id))} onClaimQuest={(id) => mutate((s) => { claimQuest(s, id); })} />}
      {view === 'hero' && <section className="panel"><TraitsLine state={state} onChange={toTraits} /></section>}
      {view === 'hero' && <HeroPage g={state.gladiator} onFigureBody={(b) => mutate((s) => { s.gladiator.figureBody = b; })} />}
      {view === 'deck' && <DeckView sheet={state.gladiator} />}
      {view === 'shop' && <Market state={state} mutate={mutate} />}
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

// ---------------- gladiator card ----------------

function GladiatorCard({ state }: { state: CampaignState }) {
  const g = state.gladiator;
  const sb = buildStatBlock(g);
  const next = g.level < 6 ? XP_FOR_LEVEL[g.level + 1] : XP_FOR_LEVEL[6] + 5000 * (Math.floor((g.xp - XP_FOR_LEVEL[6]) / 5000) + 1);
  const prev = g.level < 6 ? XP_FOR_LEVEL[g.level] : next - 5000;
  return (
    <section className="panel glad-card">
      <Portrait hue={g.portrait.hue} glyph={g.portrait.glyph} who={g} size={64} />
      <div className="grow">
        <h2>{g.name}</h2>
        <div className="small muted">{sb.summary} · {state.difficulty === 'auto' ? `Auto difficulty — now facing ${effective(state).label.toLowerCase()}` : `${DIFFICULTIES[state.difficulty].label} difficulty`}</div>
        <div className="xpbar" title={`${g.xp} / ${next} XP`}><div style={{ width: `${Math.min(100, ((g.xp - prev) / (next - prev)) * 100)}%` }} /></div>
        <div className="small">{g.xp.toLocaleString()} XP · next {g.level < 6 ? `level at ${next.toLocaleString()}` : `feat at ${next.toLocaleString()} (P6)`} · <b>{g.gold.toLocaleString()} gp</b> · record <b>{g.record.wins}–{g.record.losses}</b></div>
        <div className="small">{state.champion
          ? <>🏆 <b>Champion of the Colosseum</b> (campaign beaten on {state.champion.difficulty}) — post-game: Nightmare is open.</>
          : <>👑 Goal: become Champion — the Title Bout opens at level {TITLE_BOUT.level} with {TITLE_BOUT.wins} wins ({Math.min(g.record.wins, TITLE_BOUT.wins)}/{TITLE_BOUT.wins}).</>}</div>
      </div>
    </section>
  );
}

// ---------------- hub ----------------

function FamilyPanel({ state, heroes, onFamily }: { state: CampaignState; heroes: FamilyHero[]; onFamily: (c: FamilyChallenge) => void }) {
  const [pick, setPick] = useState(0);
  const [arenaId, setArenaId] = useState(state.unlocked.arenas[0] ?? 'colosseum');
  const [ranked, setRanked] = useState(true);
  const [opponentHuman, setOpponentHuman] = useState(true);
  const g = state.gladiator;
  const o = heroes[Math.min(pick, heroes.length - 1)];
  return (
    <section className="panel family">
      <h3>👪 Family bout — challenge another gladiator</h3>
      {!heroes.length ? (
        <p className="small muted">No other gladiators on this computer yet. Add a player from "Who's playing?" (the name chip at the top), make a hero, and you can fight each other here.</p>
      ) : (<>
        <div className="family-list">
          {heroes.map((h, i) => {
            const og = h.state.gladiator;
            return (
              <button key={`${h.playerId}:${h.slotId}`} className={`family-hero ${i === pick ? 'on' : ''}`} onClick={() => setPick(i)}>
                <Portrait hue={og.portrait.hue} glyph={og.portrait.glyph} who={og} size={40} />
                <span><b>{og.name}</b><span className="small muted"> · {h.playerIcon} {h.playerName}</span><br />
                  <span className="small">Level {og.level} {CLASSES[og.classId]?.name ?? og.classId} · {og.record.wins}–{og.record.losses}</span></span>
              </button>
            );
          })}
        </div>
        {o && o.state.gladiator.level !== g.level && (
          <p className="small warn">Levels differ: {g.name} is level {g.level}, {o.state.gladiator.name} is level {o.state.gladiator.level}. Each fights at their own level.</p>
        )}
        <div className="row-inline">
          <label className="small">Arena{' '}
            <select value={arenaId} onChange={(e) => setArenaId(e.target.value)}>
              {state.unlocked.arenas.map((a) => <option key={a} value={a}>{ARENAS[a].number}: {ARENAS[a].name}</option>)}
            </select>
          </label>
          <label className="check small"><input type="checkbox" checked={ranked} onChange={(e) => setRanked(e.target.checked)} /> Ranked: both gladiators get bout XP and gold, and the record counts</label>
        </div>
        <div className="row-inline">
          <label className="check small"><input type="radio" checked={opponentHuman} onChange={() => setOpponentHuman(true)} /> {o?.playerName ?? 'They'} play{o ? 's' : ''} their turns (pass the device)</label>
          <label className="check small"><input type="radio" checked={!opponentHuman} onChange={() => setOpponentHuman(false)} /> The computer plays {o?.state.gladiator.name ?? 'them'}</label>
        </div>
        <p className="small muted">{ranked ? 'Win: 1,000 XP + 500 gp × level. Loss: 500 XP + 200 gp × level — for each side. Potions and scrolls used are gone.' : 'Friendly: nothing changes for either gladiator, used items come back.'}</p>
        <button className="primary small" disabled={!o} onClick={() => o && onFamily({ opponent: o, arenaId, ranked, opponentHuman })}>Fight {o?.state.gladiator.name} ⚔</button>
      </>)}
    </section>
  );
}

function Hub({ state, mutate, onFight, lastResult, onAbandon, family, onFamily }: {
  state: CampaignState; mutate: (f: (s: CampaignState) => void) => void; onFight: (o: BoutOffer) => void;
  lastResult?: { lines: string[]; levelUp: string[] } | null; onAbandon: () => void;
  family: FamilyHero[]; onFamily?: (c: FamilyChallenge) => void;
}) {
  const g = state.gladiator;
  const blocked = (pendingFeats(g) > 0 && !isOpen(g, 'feats')) || pendingAbility(g);
  const waiting = waitingChoices(g, pendingFeats(g));
  return (
    <div className="hub">
      {lastResult && (
        <section className="panel">
          <h3>Last bout</h3>
          {lastResult.lines.map((l) => <p key={l} className="small">{l}</p>)}
          {levelUpStatus(lastResult.levelUp, state).map((l) => <p key={l.text} className={`small${l.done ? ' muted' : ''}`}>{l.done ? <>✔ <s>{l.text}</s> done</> : l.text}</p>)}
        </section>
      )}
      <BoutLogs playerId={loadPlayers().active} />
      {blocked && (
        <p className="warn">
          You levelled up! New choices are waiting in Training (feats{pendingAbility(g) ? ', ability increase' : ''}).{' '}
          <button className="primary small" onClick={() => mutate((s) => autoLevelUp(s))}>Choose for me</button>
        </p>
      )}
      {waiting.length > 0 && (
        <p className="small">⏳ <b>{waiting.length} choice{waiting.length > 1 ? 's' : ''} waiting</b> ({waiting.map((c) => OPEN_LABEL[c]).join(', ')}): make them in Training whenever you like — free. You can fight now too.</p>
      )}
      {(lastResult || state.bouts === 0) && <p className="small cheer">{g.record.wins === 0 ? 'Welcome to the arena! Pick an opponent below and press Fight.' : `${g.record.wins} win${g.record.wins === 1 ? '' : 's'} so far — keep going!`}</p>}
      <section className="panel">
        <h3>The queue — choose your next bout</h3>
        <p className="small muted">Opponents are matched to your level and difficulty. Win: 1,000 XP + 500 gp × level. Loss: 500 XP + 200 gp × level. Consumables used are gone; gear is restored.</p>
        <div className="offers">
          {state.offers.map((o, i) => {
            const npcs = o.npcIds.map((id) => state.ladder.find((n) => n.id === id)!).filter(Boolean);
            return (
              <div key={i} className="offer">
                <b>{o.title ? '👑 TITLE BOUT: ' : o.rematch ? '🔁 Rematch: ' : ''}{npcs.map((n) => n.name).join(' & ')}</b>
                {npcs.map((n) => {
                  const s = npcSheet(n, o.level, state.difficulty); const sb = buildStatBlock(s);
                  return (
                    <div key={n.id}>
                      <div className="small muted">Fights at level {o.level}{o.pick === 'up' ? ' · ⬆ a level above you (the forum allowed duels within one level; normal rewards)' : o.pick === 'same' ? ' · your level' : ''}{!o.pick && n.league && leagueLevel(n) !== o.level ? ` (league level ${leagueLevel(n)}; the difficulty keeps bouts within one level)` : ''} · {sb.summary} · record vs you {n.losses}–{n.wins}{n.league ? ` · league ${n.league.wins}–${n.league.losses}` : ''}</div>
                      {effective(state).showSheets && <details className="small"><summary>Their sheet</summary><StatSummary sb={sb} sheet={s} compact /></details>}
                    </div>
                  );
                })}
                <div className="small">Arena {ARENAS[o.arenaId].number}: {ARENAS[o.arenaId].name}{o.lion ? ' · 🦁 lion released' : ''}{npcs.length > 1 ? ' · 2-on-1!' : ''}</div>
                <button className="primary small" onClick={() => onFight(o)}>Fight ⚔</button>
              </div>
            );
          })}
        </div>
        <div className="row-inline" style={{ marginTop: 8 }}>
          <button className="ghost small" onClick={() => onFight(practiceOffer(state))}>🎯 Practice bout</button>
          <span className="small muted">Spar with a gentle trainee to try things out — no XP, gold or record change, nothing to lose.</span>
        </div>
      </section>
      {onFamily && <FamilyPanel state={state} heroes={family} onFamily={onFamily} />}
      <section className="panel">
        <h3>Scoreboard</h3>
        <p className="small muted">The other gladiators fight each other too: after each of your bouts, {LEAGUE_BOUTS_PER_ROUND} league bouts are played, and winners and losers earn XP and level up like you.</p>
        <table className="ladder">
          <thead><tr><th>Gladiator</th><th>Level</th><th>League record</th><th>Tier</th><th>Their record vs you</th></tr></thead>
          <tbody>
            <tr className="me"><td>{g.name} (you)</td><td>{g.level}</td><td>—</td><td>—</td><td>{g.record.wins}–{g.record.losses}</td></tr>
            {[...state.ladder].sort((a, b) => leagueLevel(b) - leagueLevel(a) || (b.league?.wins ?? 0) - (a.league?.wins ?? 0) || a.tier - b.tier).map((n) => (
              <tr key={n.id} className={n.wins + n.losses + (n.league?.wins ?? 0) + (n.league?.losses ?? 0) ? '' : 'muted'}>
                <td>{n.name}</td><td>{leagueLevel(n)}</td><td>{n.league ? `${n.league.wins}–${n.league.losses}` : '0–0'}</td><td>{n.tier}</td><td>{n.wins}–{n.losses}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      {(state.news?.length ?? 0) > 0 && (
        <section className="panel">
          <h3>📰 League news</h3>
          {state.news!.map((r, i) => <p key={i} className="small">Bout {r.round}: {newsLine(r)}</p>)}
        </section>
      )}
      {(state.hall?.length ?? 0) > 0 && (
        <section className="panel">
          <h3>🏛 Hall of Honor</h3>
          {state.hall!.map((h, i) => <p key={i} className="small">{h.name}: retired at level {h.level} after bout {h.round}, {h.wins}–{h.losses} in the league.</p>)}
        </section>
      )}
      <section className="panel">
        <h3>Settings</h3>
        <label>Difficulty (PvE)
          <select value={state.difficulty} onChange={(e) => mutate((s) => { s.difficulty = e.target.value as DifficultyId; })}>
            {(Object.keys(DIFFICULTIES) as DifficultyId[]).map((d) => (
              <option key={d} value={d} disabled={!isUnlocked(state, d)}>
                {isUnlocked(state, d) ? `${DIFFICULTIES[d].label} — ${DIFFICULTIES[d].desc}` : `🔒 ${DIFFICULTIES[d].label} — ${unlockText(d)} to unlock`}
              </option>
            ))}
          </select>
        </label>
        {state.difficulty === 'auto' && !state.allDifficulties && autoCap(state) < AUTO_RUNGS.length - 1 && (
          <p className="small muted">Auto goes up to <b>{AUTO_RUNGS[autoCap(state)].label}</b> for now; tougher opponents open as you level up and win.</p>
        )}
        <label className="check small">
          <input type="checkbox" checked={aidsOn(state)} onChange={(e) => mutate((s) => { s.aids = e.target.checked; })} />
          Hero aids: {HERO_POINTS_PER_BOUT} hero points every bout (+8 to a roll, or an extra action — a Pathfinder optional rule) and a rematch after each loss
        </label>
        <p className="small muted">Arenas unlocked: {state.unlocked.arenas.map((a) => ARENAS[a].name).join(', ')}{state.unlocked.lion ? ' · lion' : ''}. New arenas open at 1 and 3 wins; the lion at 5.</p>
        <button className="ghost small" onClick={() => { if (window.confirm('Abandon this gladiator and start over? This cannot be undone.')) onAbandon(); }}>Retire gladiator…</button>
      </section>
      {state.history.length > 0 && (
        <section className="panel">
          <h3>Bout history</h3>
          {state.history.slice(0, 12).map((h) => <div key={h.round} className="small">#{h.round} {h.won ? 'W' : h.won === null ? 'D' : 'L'} vs {h.npcs.join(' & ')} — {ARENAS[h.arenaId].name} (+{h.xp} XP, +{h.gold} gp)</div>)}
        </section>
      )}
      <section className="panel"><h3>Your gladiator</h3><StatSummary sb={buildStatBlock(g)} sheet={g} /></section>
    </div>
  );
}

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
  const knownNow = spont ? spellsKnownFor(g) : [];
  const perDay = spellsPerDay(g.classId, g.level, g.archetype);
  const [card, setCard] = useState<CardData | null>(null);
  const showSpell = (id: string, L: number) => (ev: { preventDefault: () => void }) => { ev.preventDefault(); setCard(heroSpellCard(g, id, L)); };
  return (
    <div className="train">
      <HeroCard g={g} />
      {card && <SpellCardPop card={card} onClose={() => setCard(null)} />}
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
          <p className="small muted">{spont ? 'Pick the spells you know at each level (in order; extra picks wait for the next level). In a fight you cast any known spell from any free slot of its level. Your cure spells are known for free.' : `Pick the ${alch ? 'formulae' : 'spells'} to prepare at each level; slots are filled from your picks in order (repeats fill extra slots).`}{g.classId === 'cleric' ? ' Domain slots are added automatically.' : ''}{alch ? ' Extracts only affect you, need no concentration, and drinking one provokes like a potion.' : ''}</p>
          {perDay.map((_, L) => {
            if (alch && L === 0) return null;
            const pri = state.spellPriority?.[L] ?? [];
            // Intensified Spell: damage spells of the level below can be prepared here, intensified.
            const intensified = !spont && !alch && L > 1 && g.feats.includes('intensify_spell')
              ? Object.values(SPELLS).filter((s) => spellLevelFor(s, g.classId) === L - 1 && canIntensify(s))
                .map((s) => ({ id: `${s.id}+intensify`, name: `Intensified ${s.name}`, desc: `${s.desc} Intensified: dice for up to 5 more caster levels; same save DC.` }))
              : [];
            const list = [...Object.values(SPELLS).filter((s) => spellLevelFor(s, g.classId) === L), ...intensified];
            return (
              <div key={L} className="spell-level">
                <b>{L === 0 ? 'Cantrips / orisons' : `Level ${L}`}</b> <span className="small muted">{spont ? `known (${knownNow[L]?.length ?? 0}/${knownCountsFor(g.classId, g.level)[L] ?? 0}${L > 0 && g.classId === 'oracle' ? ' + cure' : ''}): ${(knownNow[L] ?? []).map((id) => SPELLS[id]?.name).join(', ') || '—'}` : `slots ${(g.spells?.[L] ?? []).length} · prepared: ${(g.spells?.[L] ?? []).map((id) => SPELLS[id]?.name).join(', ') || '—'}${pri.some((id) => !(g.spells?.[L] ?? []).includes(id)) ? ` · ${pri.filter((id) => !(g.spells?.[L] ?? []).includes(id)).length} pick(s) don't fit` : ''}`}</span>
                <div className="chips">
                  {list.map((s) => (
                    <button key={s.id} className={`chip ${pri.includes(s.id) ? 'on' : ''}${!spont && pri.includes(s.id) && !(g.spells?.[L] ?? []).includes(s.id) ? ' over' : ''}`}
                      title={`${s.desc}${!spont && pri.includes(s.id) && !(g.spells?.[L] ?? []).includes(s.id) ? ` — NOT prepared: no free level-${L} slot (picks fill slots in the order you chose them)` : ''} (double-click: full card)`}
                      onDoubleClick={showSpell(s.id, L)} onContextMenu={showSpell(s.id, L)}
                      onClick={() => mutate((st) => { const p = (st.spellPriority ??= []); p[L] = p[L]?.includes(s.id) ? p[L].filter((x) => x !== s.id) : [...(p[L] ?? []), s.id]; reprepare(st); })}>{s.name}</button>
                  ))}
                </div>
              </div>
            );
          })}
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
      <div className="chips">
        {options.map((o) => (
          <button key={o.id} className={`chip ${list.includes(o.id) ? 'on' : ''}`}
            onClick={() => mutate((s) => { const p = s.gladiator.preBuffs ?? []; s.gladiator.preBuffs = p.includes(o.id) ? p.filter((x) => x !== o.id) : p.length < 5 ? [...p, o.id] : p; })}>{o.name}</button>
        ))}
        {unprepared.map((id) => <button key={id} className="chip" disabled title="Not prepared: it got no free slot. In Spells above, unpick something of the same level (or pick this one earlier).">{SPELLS[id].name} (not prepared)</button>)}
      </div>
      <p className="small">Order: {list.map((id) => options.find((o) => o.id === id)?.name ?? (id.startsWith('item:') ? CONSUMABLES[id.slice(5)]?.name : SPELLS[id]?.name)).join(' → ') || '—'}</p>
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

