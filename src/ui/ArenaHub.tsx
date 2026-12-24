// The campaign's Arena tab (feedback of 2026-12-23: "This screen needs an animation, or art, more visuals, symbols, icons"):
// the colosseum with your gladiator in it, the queue as fighter cards, the scoreboard with portraits and medals, and the
// less used parts folded up under icon headings. Also the small gladiator card the other tabs show.
import { useMemo, useState } from 'react';
import {
  AUTO_RUNGS, DIFFICULTIES, HERO_POINTS_PER_BOUT, TITLE_BOUT, aidsOn, autoCap, autoLevelUp, boutRewards, effective, isUnlocked, levelUpStatus, npcSheet, offerParams, pendingAbility, pendingFeats, practiceOffer, unlockText,
  type BoutOffer, type CampaignState, type DifficultyId, type LadderNpc,
} from '../engine/campaign';
import { buildStatBlock } from '../engine/character';
import { OPEN_LABEL, isOpen, waitingChoices } from '../engine/creation';
import { ARENAS } from '../engine/data/arenas';
import { CLASSES, XP_FOR_LEVEL } from '../engine/data/classes';
import { WEAPONS } from '../engine/data/items';
import { LEAGUE_BOUTS_PER_ROUND, leagueLevel, newsLine } from '../engine/league';
import { ArenaBackdrop, Colosseum, Fighter, MiniMap, StageLion, useMedia, weaponInHand } from './ArenaScene';
import { BoutLogs } from './BoutLogs';
import { Fold, Head, InfoDot, Pix } from './hubIcons';
import { itemArtFor } from './itemArt';
import { Portrait } from './Portrait';
import { StatSummary } from './Sheet';
import { loadPlayers, type FamilyChallenge, type FamilyHero } from './saves';
import './arenaHub.css';

type Mutate = (f: (s: CampaignState) => void) => void;

// ---------------- small pieces ----------------

const LevelBadge = ({ level }: { level: number }) => <span className="lv-badge" title={`Level ${level}`}><small>LV</small>{level}</span>;

function xpSpan(state: CampaignState) {
  const g = state.gladiator;
  const next = g.level < 6 ? XP_FOR_LEVEL[g.level + 1] : XP_FOR_LEVEL[6] + 5000 * (Math.floor((g.xp - XP_FOR_LEVEL[6]) / 5000) + 1);
  const prev = g.level < 6 ? XP_FOR_LEVEL[g.level] : next - 5000;
  return { next, part: Math.min(100, ((g.xp - prev) / (next - prev)) * 100) };
}
function XpBar({ state }: { state: CampaignState }) {
  const g = state.gladiator, { next, part } = xpSpan(state);
  return (<>
    <div className="xpbar" role="img" aria-label={`${g.xp} of ${next} XP`} title={`${g.xp} / ${next} XP`}><div style={{ width: `${part}%` }} /></div>
    <div className="ah-line small"><Pix name="star" size={12} />{g.xp.toLocaleString()} XP · next {g.level < 6 ? `level at ${next.toLocaleString()}` : `feat at ${next.toLocaleString()} (P6)`}</div>
  </>);
}
const difficultyText = (state: CampaignState) => state.difficulty === 'auto' ? `Auto difficulty: now facing ${effective(state).label.toLowerCase()}` : `${DIFFICULTIES[state.difficulty].label} difficulty`;

/** Won and lost bouts as small squares (up to six), with the numbers beside them. */
function Pips({ wins, losses, what }: { wins: number; losses: number; what: string }) {
  const all = wins + losses, show = Math.min(6, all), w = all <= 6 ? wins : Math.round((wins / all) * 6);
  return (
    <span className="wl" title={`${what}: ${wins} won, ${losses} lost`}>
      {show > 0 && <span className="wl-pips" aria-hidden>{Array.from({ length: show }, (_, i) => <i key={i} className={i < w ? 'w' : 'l'} />)}</span>}
      <b>{wins}–{losses}</b>
    </span>
  );
}

/** The way to the Title Bout: a star for each win needed, a shield for each level, and the crown at the end. */
function GoalTrack({ state, compact }: { state: CampaignState; compact?: boolean }) {
  const g = state.gladiator, wins = Math.min(g.record.wins, TITLE_BOUT.wins), level = Math.min(g.level, TITLE_BOUT.level);
  if (state.champion) return <div className="goal won"><Pix name="trophy" size={compact ? 24 : 36} /><span><b>Champion of the Colosseum</b> <span className="small">(campaign beaten on {state.champion.difficulty}). After the campaign: Nightmare is open.</span></span></div>;
  const say = `Goal: become Champion. The Title Bout opens at level ${TITLE_BOUT.level} with ${TITLE_BOUT.wins} wins. You have ${wins} wins and are level ${g.level}.`;
  if (compact) return <div className="goal compact small" title={say}><Pix name="crown" size={24} /><span>Title Bout: <b>{wins}/{TITLE_BOUT.wins}</b> wins, level <b>{level}/{TITLE_BOUT.level}</b></span></div>;
  return (
    <div className="goal" title={say}>
      <b className="goal-name">Road to the Title Bout</b>
      <span className="goal-stars" role="img" aria-label={say}>
        {Array.from({ length: TITLE_BOUT.wins }, (_, i) => <Pix key={i} name="star" size={24} className={i < wins ? '' : 'off'} />)}
      </span>
      <span className="goal-num"><b>{wins}</b>/{TITLE_BOUT.wins} wins</span>
      <span className="goal-levels" aria-hidden>{Array.from({ length: TITLE_BOUT.level }, (_, i) => <i key={i} className={i < level ? 'on' : ''} />)}</span>
      <span className="goal-num">level <b>{level}</b>/{TITLE_BOUT.level}</span>
      <Pix name="crown" size={36} className={wins >= TITLE_BOUT.wins && level >= TITLE_BOUT.level ? 'goal-crown ready' : 'goal-crown'} />
    </div>
  );
}

/** The small card on the other tabs. */
export function GladiatorCard({ state }: { state: CampaignState }) {
  const g = state.gladiator, sb = buildStatBlock(g);
  return (
    <section className="panel glad-mini">
      <Portrait hue={g.portrait.hue} glyph={g.portrait.glyph} who={g} size={72} />
      <div className="gm-who">
        <h2>{g.name}</h2>
        <div className="small muted">{sb.summary} · {difficultyText(state)}</div>
        <XpBar state={state} />
      </div>
      <div className="gm-facts">
        <span className="ah-line"><Pix name="coin" /><b>{g.gold.toLocaleString()}</b> gp</span>
        <span className="ah-line"><Pix name="swords" /><Pips wins={g.record.wins} losses={g.record.losses} what="Your record" /></span>
        <GoalTrack state={state} compact />
      </div>
    </section>
  );
}

// ---------------- the banner ----------------

function Banner({ state }: { state: CampaignState }) {
  const g = state.gladiator, sb = buildStatBlock(g);
  const wide = useMedia('(min-width: 1600px)');
  return (
    <section className="ah-banner">
      <div className="ah-scene">
        <Colosseum top={wide ? 112 : 125} />
        <div className="ah-hero"><Fighter sheet={g} weaponId={weaponInHand(g, sb)} scale={wide ? 4 : 3} facing="right" perform /></div>
      </div>
      <div className="ah-plate ah-who">
        <div className="ah-line"><LevelBadge level={g.level} /><h2>{g.name}</h2></div>
        <div className="small">{sb.summary} · {difficultyText(state)}</div>
        <XpBar state={state} />
      </div>
      <div className="ah-plate ah-facts">
        <span className="ah-line" title="Your gold"><Pix name="coin" size={36} /><span><b className="ah-num">{g.gold.toLocaleString()}</b> gp</span></span>
        <span className="ah-line" title="Bouts won and lost"><Pix name="swords" size={36} /><span><b className="ah-num">{g.record.wins}–{g.record.losses}</b> won–lost</span></span>
      </div>
      <GoalTrack state={state} />
    </section>
  );
}

// ---------------- the queue ----------------

const Reward = ({ won, level }: { won: boolean; level: number }) => {
  const r = boutRewards(won, level);
  return (
    <span className={`fc-reward ${won ? 'win' : 'loss'}`}>
      <b>{won ? 'Win' : 'Loss'}</b>
      <span className="ah-line"><Pix name="star" label="XP" />+{r.xp.toLocaleString()}</span>
      <span className="ah-line"><Pix name="coin" label="Gold" />+{r.gold.toLocaleString()}</span>
    </span>
  );
};

function FighterCard({ state, offer: o, seat, onFight }: { state: CampaignState; offer: BoutOffer; seat: number; onFight: (o: BoutOffer) => void }) {
  const [cue, setCue] = useState(0);
  // the same sheets the bout is made with (App.tsx), so the figure, armour and weapon are the ones you will meet
  const foes = useMemo(() => o.npcIds.map((id) => state.ladder.find((n) => n.id === id)).filter((n): n is LadderNpc => !!n).map((n) => {
    const sheet = npcSheet(n, o.level, offerParams(state, o)), sb = buildStatBlock(sheet);
    return { n, sheet, sb, weaponId: weaponInHand(sheet, sb) };
  }), [state, o]);
  const above = o.level > state.gladiator.level, arena = ARENAS[o.arenaId];
  const leagueNote = !o.pick ? foes.filter(({ n }) => n.league && leagueLevel(n) !== o.level) : [];
  return (
    <article className={`fcard${o.title ? ' title' : ''}`} onMouseEnter={() => setCue((c) => c + 1)}>
      <div className="fc-stage">
        <ArenaBackdrop arenaId={o.arenaId} seat={seat} />
        {o.lion && <StageLion />}
        <div className="fc-foes">{foes.map((f, i) => <Fighter key={f.n.id} sheet={f.sheet} weaponId={f.weaponId} scale={3} facing="left" cue={cue} delay={seat * 0.5 + i * 0.8} />)}</div>
        <LevelBadge level={o.level} />
        <div className="fc-tags">
          {o.title && <span className="fc-tag gold"><Pix name="crown" />Title Bout</span>}
          {o.rematch && <span className="fc-tag"><Pix name="swords" />Rematch</span>}
          {above && <span className="fc-tag red"><Pix name="up" />A level above you</span>}
          {foes.length > 1 && <span className="fc-tag red"><Pix name="people" />{foes.length}-on-1!</span>}
          {o.lion && <span className="fc-tag gold"><Pix name="lion" />Lion released</span>}
        </div>
      </div>
      <div className="fc-body">
        {foes.map(({ n, sheet, sb, weaponId }) => (
          <div key={n.id} className="fc-foe">
            {itemArtFor(weaponId) && <img className="fc-weapon" src={itemArtFor(weaponId)} width={32} height={32} alt={WEAPONS[weaponId!]?.name ?? ''} title={WEAPONS[weaponId!]?.name} />}
            <div className="fc-name"><b>{n.name}</b><span className="small muted">{sb.summary}</span></div>
            <div className="fc-records small">
              <span>You vs them</span><Pips wins={n.losses} losses={n.wins} what={`Your bouts against ${n.name}`} />
              {n.league && <><span>League</span><Pips wins={n.league.wins} losses={n.league.losses} what={`${n.name} in the league`} /></>}
            </div>
            {effective(state).showSheets && <details className="small fc-sheet"><summary>Their sheet</summary><StatSummary sb={sb} sheet={sheet} compact /></details>}
          </div>
        ))}
        <div className="fc-arena"><MiniMap arenaId={o.arenaId} /><span className="small">Arena {arena.number}<br /><b>{arena.name}</b></span>
          {(above || leagueNote.length > 0) && <InfoDot about="this bout">
            {above && <p>This opponent is a level above you. The forum allowed duels within one level. The rewards are the normal ones.</p>}
            {leagueNote.map(({ n }) => <p key={n.id}>{n.name} is level {leagueLevel(n)} in the league but fights you at level {o.level}: the difficulty keeps bouts within one level.</p>)}
          </InfoDot>}
        </div>
        <div className="fc-rewards"><Reward won level={state.gladiator.level} /><Reward won={false} level={state.gladiator.level} /></div>
        <button className="primary big fc-fight" onClick={() => onFight(o)}><Pix name="swords" />Fight</button>
      </div>
    </article>
  );
}

function Queue({ state, onFight }: { state: CampaignState; onFight: (o: BoutOffer) => void }) {
  return (
    <section className="panel">
      <Head icon="swords" title="The queue: choose your next bout" info={<>Opponents are matched to your level and difficulty. A win gives 1,000 XP and 500 gp × your level; a loss gives 500 XP and 200 gp × your level. Potions and scrolls you use are gone; your gear is restored.</>} />
      <div className="fcards">{state.offers.map((o, i) => <FighterCard key={`${i}:${o.npcIds.join()}`} state={state} offer={o} seat={i} onFight={onFight} />)}</div>
      <div className="ah-practice">
        <button className="ah-iconbtn" onClick={() => onFight(practiceOffer(state))}><Pix name="target" />Practice bout</button>
        <span className="small muted">Spar with a gentle trainee to try things out. No XP, gold or record change, nothing to lose.</span>
      </div>
    </section>
  );
}

// ---------------- family bouts ----------------

function FamilyPanel({ state, heroes, onFamily }: { state: CampaignState; heroes: FamilyHero[]; onFamily: (c: FamilyChallenge) => void }) {
  const [pick, setPick] = useState(0);
  const [arenaId, setArenaId] = useState(state.unlocked.arenas[0] ?? 'colosseum');
  const [ranked, setRanked] = useState(true);
  const [opponentHuman, setOpponentHuman] = useState(true);
  const g = state.gladiator;
  const o = heroes[Math.min(pick, heroes.length - 1)];
  return (
    <section className="panel family">
      <Head icon="people" title="Family bout: challenge another gladiator" info={<>Heroes made on this computer can fight each other. In a ranked bout a win gives 1,000 XP and 500 gp × level, a loss 500 XP and 200 gp × level, for each side, and used potions and scrolls are gone. A friendly bout changes nothing.</>} />
      {!heroes.length ? (
        <p className="small muted">No other gladiators on this computer yet. Add a player from "Who's playing?" (the name chip at the top), make a hero, and you can fight each other here.</p>
      ) : (<>
        <div className="family-list">
          {heroes.map((h, i) => {
            const og = h.state.gladiator;
            return (
              <button key={`${h.playerId}:${h.slotId}`} className={`family-hero ${i === pick ? 'on' : ''}`} aria-pressed={i === pick} onClick={() => setPick(i)}>
                <Portrait hue={og.portrait.hue} glyph={og.portrait.glyph} who={og} size={36} />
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
          <MiniMap arenaId={arenaId} />
          <label className="check small"><input type="checkbox" checked={ranked} onChange={(e) => setRanked(e.target.checked)} /> Ranked: both gladiators get bout XP and gold, and the record counts</label>
        </div>
        <div className="row-inline">
          <label className="check small"><input type="radio" checked={opponentHuman} onChange={() => setOpponentHuman(true)} /> {o?.playerName ?? 'They'} play{o ? 's' : ''} their turns (pass the device)</label>
          <label className="check small"><input type="radio" checked={!opponentHuman} onChange={() => setOpponentHuman(false)} /> The computer plays {o?.state.gladiator.name ?? 'them'}</label>
        </div>
        <p className="small muted">{ranked ? 'Ranked: XP and gold for both sides. Potions and scrolls used are gone.' : 'Friendly: nothing changes for either gladiator, used items come back.'}</p>
        <button className="primary ah-iconbtn" disabled={!o} onClick={() => o && onFamily({ opponent: o, arenaId, ranked, opponentHuman })}><Pix name="swords" />Fight {o?.state.gladiator.name}</button>
      </>)}
    </section>
  );
}

// ---------------- scoreboard ----------------

const MEDAL = ['gold', 'silver', 'bronze'];

function Scoreboard({ state }: { state: CampaignState }) {
  const [all, setAll] = useState(false);
  const TOP = useMedia('(min-width: 1600px)') ? 16 : 10; // beside the queue there is room for more rows
  const g = state.gladiator;
  const ranked = useMemo(() => [...state.ladder].sort((a, b) => leagueLevel(b) - leagueLevel(a) || (b.league?.wins ?? 0) - (a.league?.wins ?? 0) || a.tier - b.tier), [state.ladder]);
  const shown = all ? ranked : ranked.slice(0, TOP);
  // someone in the queue looks the same here as on their card; the rest as they are at their league level
  const sheets = useMemo(() => new Map(shown.map((n) => {
    const o = state.offers.find((x) => x.npcIds.includes(n.id));
    return [n.id, npcSheet(n, o?.level ?? leagueLevel(n), o ? offerParams(state, o) : effective(state))];
  })), [state, all, TOP]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <section className="panel ah-board">
      <Head icon="trophy" title="Scoreboard" info={<>The other gladiators fight each other too. After each of your bouts, {LEAGUE_BOUTS_PER_ROUND} league bouts are played, and winners and losers earn XP and level up like you. The dots show their tier: 1 for opening bouts, 4 for champions.</>} />
      <table className="ladder board">
        <thead><tr><th aria-label="Place" /><th colSpan={2}>Gladiator</th><th title="League level">Lv</th><th title="Bouts won and lost in the league">League</th><th title="Your bouts against them, won and lost">You vs them</th></tr></thead>
        <tbody>
          <tr className="me"><td><Pix name="helmet" /></td><td className="bd-face"><Portrait hue={g.portrait.hue} glyph={g.portrait.glyph} who={g} size={36} /></td><td><b>{g.name}</b> (you)</td><td>{g.level}</td><td>—</td><td>{g.record.wins}–{g.record.losses} in all</td></tr>
          {shown.map((n, i) => {
            const s = sheets.get(n.id)!, w = n.league?.wins ?? 0, l = n.league?.losses ?? 0;
            return (
              <tr key={n.id} className={n.wins + n.losses + w + l ? '' : 'muted'}>
                <td>{i < 3 ? <span className={`medal ${MEDAL[i]}`} title={`${MEDAL[i]} medal`}>{i + 1}</span> : <span className="bd-place">{i + 1}</span>}</td>
                <td className="bd-face"><Portrait hue={s.portrait.hue} glyph={s.portrait.glyph} who={s} size={36} /></td>
                <td>{n.name}<span className="tier" role="img" aria-label={`Tier ${n.tier}`} title={`Tier ${n.tier}`}>{Array.from({ length: 4 }, (_, k) => <i key={k} className={k < n.tier ? 'on' : ''} />)}</span></td>
                <td>{leagueLevel(n)}</td>
                <td><span className="bd-num">{w}–{l}</span><span className="bd-bar" aria-hidden>{w + l > 0 && <><i className="w" style={{ flexGrow: w }} /><i className="l" style={{ flexGrow: l }} /></>}</span></td>
                <td>{n.wins + n.losses ? <Pips wins={n.losses} losses={n.wins} what={`Your bouts against ${n.name}`} /> : '0–0'}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {ranked.length > TOP && <button className="ghost small" aria-expanded={all} onClick={() => setAll(!all)}>{all ? `Show the top ${TOP}` : `Show all ${ranked.length} gladiators`}</button>}
    </section>
  );
}

// ---------------- the tab ----------------

function SettingsFold({ state, mutate, onAbandon }: { state: CampaignState; mutate: Mutate; onAbandon: () => void }) {
  return (
    <Fold icon="gear" title="Settings" hint={`${DIFFICULTIES[state.difficulty].label} · hero aids ${aidsOn(state) ? 'on' : 'off'}`} className="ah-settings">
      <label>Difficulty (PvE)
        <select value={state.difficulty} onChange={(e) => mutate((s) => { s.difficulty = e.target.value as DifficultyId; })}>
          {(Object.keys(DIFFICULTIES) as DifficultyId[]).map((d) => (
            <option key={d} value={d} disabled={!isUnlocked(state, d)}>
              {isUnlocked(state, d) ? `${DIFFICULTIES[d].label} — ${DIFFICULTIES[d].desc}` : `🔒 ${DIFFICULTIES[d].label} — ${unlockText(d)} to unlock`}
            </option>
          ))}
        </select>
      </label>
      <p className="small muted">{DIFFICULTIES[state.difficulty].desc}</p>
      {state.difficulty === 'auto' && !state.allDifficulties && autoCap(state) < AUTO_RUNGS.length - 1 && (
        <p className="small muted">Auto goes up to <b>{AUTO_RUNGS[autoCap(state)].label}</b> for now; tougher opponents open as you level up and win.</p>
      )}
      <label className="check small">
        <input type="checkbox" checked={aidsOn(state)} onChange={(e) => mutate((s) => { s.aids = e.target.checked; })} />
        Hero aids: {HERO_POINTS_PER_BOUT} hero points every bout (+8 to a roll, or an extra action; a Pathfinder optional rule) and a rematch after each loss
      </label>
      <div className="ah-arenas">
        {state.unlocked.arenas.map((a) => <span key={a} className="small"><MiniMap arenaId={a} />{ARENAS[a].name}</span>)}
        {state.unlocked.lion && <span className="small"><Pix name="lion" size={36} />Lion</span>}
      </div>
      <p className="small muted">These arenas are open. New ones open as you win (at 1, 3, 5 and 7 wins); the lion at 5.</p>
      <button className="ghost small" onClick={() => { if (window.confirm('Abandon this gladiator and start over? This cannot be undone.')) onAbandon(); }}>Retire gladiator…</button>
    </Fold>
  );
}

export function Hub({ state, mutate, onFight, lastResult, onAbandon, family, onFamily }: {
  state: CampaignState; mutate: Mutate; onFight: (o: BoutOffer) => void;
  lastResult?: { lines: string[]; levelUp: string[] } | null; onAbandon: () => void;
  family: FamilyHero[]; onFamily?: (c: FamilyChallenge) => void;
}) {
  const g = state.gladiator;
  const blocked = (pendingFeats(g) > 0 && !isOpen(g, 'feats')) || pendingAbility(g);
  const waiting = waitingChoices(g, pendingFeats(g));
  const won = state.history[0]?.won;
  return (
    <div className="hub arena-hub">
      <div className="ah-main">
        <Banner state={state} />
        {lastResult && (
          <section className="panel ah-last">
            <Head icon={won ? 'trophy' : won === false ? 'skull' : 'swords'} title="Last bout" />
            {lastResult.lines.map((l) => <p key={l} className="small">{l}</p>)}
            {levelUpStatus(lastResult.levelUp, state).map((l) => <p key={l.text} className={`small${l.done ? ' muted' : ''}`}>{l.done ? <>✔ <s>{l.text}</s> done</> : l.text}</p>)}
          </section>
        )}
        {blocked && (
          <p className="warn ah-note"><Pix name="up" />
            <span>You levelled up! New choices are waiting in Training (feats{pendingAbility(g) ? ', ability increase' : ''}).</span>
            <button className="primary small" onClick={() => mutate((s) => autoLevelUp(s))}>Choose for me</button>
          </p>
        )}
        {waiting.length > 0 && (
          <p className="small ah-note"><Pix name="hourglass" /><span><b>{waiting.length} choice{waiting.length > 1 ? 's' : ''} waiting</b> ({waiting.map((c) => OPEN_LABEL[c]).join(', ')}): make them in Training whenever you like, for free. You can fight now too.</span></p>
        )}
        {(lastResult || state.bouts === 0) && <p className="small cheer">{g.record.wins === 0 ? 'Welcome to the arena! Pick an opponent below and press Fight.' : `${g.record.wins} win${g.record.wins === 1 ? '' : 's'} so far. Keep going!`}</p>}
        <Queue state={state} onFight={onFight} />
      </div>
      <div className="ah-side">
        <Scoreboard state={state} />
        {onFamily && <FamilyPanel state={state} heroes={family} onFamily={onFamily} />}
      </div>
      <div className="ah-more">
        {(state.news?.length ?? 0) > 0 && (
          <Fold icon="news" title="League news" hint={newsLine(state.news![0])}>
            {state.news!.map((r, i) => <p key={i} className="small">Bout {r.round}: {newsLine(r)}</p>)}
          </Fold>
        )}
        {(state.hall?.length ?? 0) > 0 && (
          <Fold icon="temple" title="Hall of Honor" hint={`${state.hall!.length} retired`}>
            {state.hall!.map((h, i) => <p key={i} className="small ah-line"><Pix name="trophy" />{h.name}: retired at level {h.level} after bout {h.round}, {h.wins}–{h.losses} in the league.</p>)}
          </Fold>
        )}
        {state.history.length > 0 && (
          <Fold icon="hourglass" title="Bout history" hint={<span className="wl-pips">{state.history.slice(0, 12).map((h) => <i key={h.round} className={h.won ? 'w' : h.won === null ? 'd' : 'l'} />)}</span>}>
            {state.history.slice(0, 12).map((h) => (
              <div key={h.round} className="small ah-line"><Pix name={h.won ? 'trophy' : h.won === null ? 'swords' : 'skull'} label={h.won ? 'Won' : h.won === null ? 'Draw' : 'Lost'} />
                <span>#{h.round} vs {h.npcs.join(' & ')}, {ARENAS[h.arenaId].name} (+{h.xp} XP, +{h.gold} gp)</span></div>
            ))}
          </Fold>
        )}
        <BoutLogs playerId={loadPlayers().active} />
        <Fold icon="helmet" title="Your gladiator" hint="all the numbers"><StatSummary sb={buildStatBlock(g)} sheet={g} /></Fold>
        <SettingsFold state={state} mutate={mutate} onAbandon={onAbandon} />
      </div>
    </div>
  );
}
