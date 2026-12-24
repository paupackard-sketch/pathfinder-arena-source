// The Arena tab as it was before 2026-12-23, kept behind Settings > Map & looks > Campaign screens (old looks stay as options).
import { useState } from 'react';
import { AUTO_RUNGS, DIFFICULTIES, TITLE_BOUT, HERO_POINTS_PER_BOUT, aidsOn, autoCap, autoLevelUp, effective, isUnlocked, practiceOffer, unlockText, npcSheet, offerParams, pendingAbility, pendingFeats, levelUpStatus, type BoutOffer, type CampaignState, type DifficultyId } from '../engine/campaign';
import { buildStatBlock } from '../engine/character';
import { CLASSES, XP_FOR_LEVEL } from '../engine/data/classes';
import { ARENAS } from '../engine/data/arenas';
import { loadPlayers, type FamilyChallenge, type FamilyHero } from './saves';
import { Portrait } from './Portrait';
import { StatSummary } from './Sheet';
import { OPEN_LABEL, isOpen, waitingChoices } from '../engine/creation';
import { LEAGUE_BOUTS_PER_ROUND, leagueLevel, newsLine } from '../engine/league';
import { BoutLogs } from './BoutLogs';

export function ClassicGladiatorCard({ state }: { state: CampaignState }) {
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

export function ClassicHub({ state, mutate, onFight, lastResult, onAbandon, family, onFamily }: {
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
                  const s = npcSheet(n, o.level, offerParams(state, o)); const sb = buildStatBlock(s);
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
