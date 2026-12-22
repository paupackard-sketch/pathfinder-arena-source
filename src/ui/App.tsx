import { useEffect, useMemo, useRef, useState } from 'react';
import { hasOldSaves } from './OldSaves';
import type { BattleState } from '../engine/combat';
import { Setup, type SetupResult } from './Setup';
import { Battle } from './Battle';
import { SettingsPanel } from './SettingsPanel';
import { loadSettings, saveSettings, type Settings } from './settings';
import { setVolumes } from './audio';
import { playMood, stopMusicAll, type Mood } from './music';
import { createBattle } from '../engine/combat';
import { canRestartBout } from './restart';
import { rewindCharges } from './rewind';
import { newSeed } from '../engine/rng';
import { Campaign } from './Campaign';
import { HERO_POINTS_PER_BOUT, aidsOn, applyBout, applyFamilyBout, npcSheet, offerParams, profileUnlockLines, type BoutOffer, type CampaignState } from '../engine/campaign';
import { allHeroes, loadBook, loadPlayers, newSlotId, readBookOf, savePlayers, saveBook, writeBookOf, type FamilyChallenge, type PlayerList, type SaveBook } from './saves';
import { Players } from './Players';
import { Codex } from './Codex';
import { leagueRound } from '../engine/league';
import { afterChange, boutRecord, campaignFingerprint, campaignResumable, clearBout, discardChoices, readBout, resumeLabel, writeBout, type BoutContext, type KeyValue, type SavedBout } from './boutSave';
import { BRAND_MARK, TITLE_LOGO } from './titleArt';
import { boutLogId, boutLogText } from '../engine/boutLog';
import { keepLog, sendLog } from './boutLog';

/** T-O1: localStorage, or nothing when the browser won't give it. */
const storage = (): KeyValue | null => { try { return localStorage; } catch { return null; } };

type Screen = 'players' | 'menu' | 'setup' | 'battle' | 'campaign' | 'codex';

/** On launch: one player goes straight in; none or several see "Who's playing?". */
function startPlayers(): PlayerList {
  const l = loadPlayers();
  if (l.players.length === 1 && l.active !== l.players[0].id) { const one = { ...l, active: l.players[0].id }; savePlayers(one); return one; }
  if (l.players.length > 1 && l.active) { const none = { ...l, active: null }; savePlayers(none); return none; }
  return l;
}

export function App() {
  const [players, setPlayers] = useState<PlayerList>(startPlayers);
  const [screen, setScreen] = useState<Screen>(() => (players.players.length === 1 ? 'menu' : 'players'));
  const me = players.players.find((p) => p.id === players.active);
  // Several heroes (save slots) + a profile whose total wins unlock races for new heroes. Autosaved in this browser.
  const [book, setBookRaw] = useState<SaveBook>(loadBook);
  const setBook = (b: SaveBook) => { setBookRaw(b); saveBook(b); };
  const campaign = book.active ? book.slots[book.active] ?? null : null;
  const [bout, setBout] = useState<BoutOffer | null>(null);
  const [lastResult, setLastResult] = useState<{ lines: string[]; levelUp: string[] } | null>(null);
  const setCampaign = (s: CampaignState | null) => {
    if (!s) { setBook({ ...book, active: null }); return; }
    const id = book.active ?? newSlotId();
    setBook({ ...book, active: id, slots: { ...book.slots, [id]: s } });
  };
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const [showSettings, setShowSettings] = useState(false);
  const [setup, setSetup] = useState<SetupResult | null>(null);
  const [battle, setBattle] = useState<BattleState | null>(null);
  // T-S5: a copy of the bout as it began, so "Restart bout" can put everything back (same seed, same foes).
  const [startCopy, setStartCopy] = useState<BattleState | null>(null);
  const [restarts, setRestarts] = useState(0);
  // T-O1: what the App needs around the battle to resume it after a reload (null: not saved, e.g. family bouts).
  const [boutCtx, setBoutCtx] = useState<BoutContext | null>(null);
  const [saveTick, setSaveTick] = useState(0);
  const forgetBout = () => { const ls = storage(); if (ls && players.active) clearBout(players.active, ls); };
  const begin = (st: BattleState, ctx: BoutContext | null) => {
    setStartCopy(structuredClone(st)); setRestarts(0); setBattle(st); setBoutCtx(ctx);
    if (!ctx) forgetBout(); // the Battle's first save writes the new bout; a family bout leaves none behind
  };
  const saveBout = (st: BattleState) => {
    const ls = storage();
    if (!ls || !players.active || !boutCtx) return;
    if (afterChange(boutCtx, st) === 'clear') clearBout(players.active, ls);
    else writeBout(boutRecord(players.active, boutCtx, st, startCopy), ls);
  };
  // Bout log (2026-12-17): every bout's text log goes to the local log server while it runs (logs/bouts/ on this
  // computer) and into the browser's log book (last 10 bouts) at the end, and every few seconds before that.
  const logRef = useRef<{ key: string; id: string; started: string; timer?: ReturnType<typeof setTimeout>; kept: number } | null>(null);
  const logBout = (st: BattleState) => {
    const key = `${st.seed}-${restarts}`;
    if (logRef.current?.key !== key) { if (logRef.current?.timer) clearTimeout(logRef.current.timer); logRef.current = { key, id: boutLogId(st), started: new Date().toISOString(), kept: 0 }; }
    const L = logRef.current;
    const kind = bout ? (bout.practice ? 'practice' : 'campaign') : family ? 'family' : 'sandbox';
    const flush = () => {
      L.timer = undefined;
      const text = boutLogText(st, { kind, when: L.started, notes: [`Player: ${me?.name ?? '?'}${campaign ? ` · hero ${campaign.gladiator.name}, level ${campaign.gladiator.level}, difficulty ${campaign.difficulty}` : ''}`, restarts ? `Restarted ${restarts}×` : ''].filter(Boolean) });
      sendLog(L.id, text);
      const ls = storage();
      if (ls && (st.over || Date.now() - L.kept > 5000)) { keepLog(ls, { id: L.id, playerId: players.active ?? '', at: Date.now(), title: text.split('\n')[0].replace(/^# /, ''), text, over: !!st.over }); L.kept = Date.now(); }
    };
    if (L.timer) clearTimeout(L.timer);
    if (st.over) flush(); else L.timer = setTimeout(flush, 600);
  };
  const [mood, setMood] = useState<Mood>('menu');
  const unlocked = useRef(false);

  useEffect(() => { saveSettings(settings); setVolumes(settings.sfx, settings.music); }, [settings]);

  // Music follows the screen. Browsers only allow audio after a user gesture.
  const applyMusic = () => {
    if (!unlocked.current) return;
    if (settings.music <= 0) return stopMusicAll();
    playMood(mood, battle?.arenaId, mood === 'battle' ? settings.musicTrack : undefined);
  };
  // A new screen (or a battle ending) starts at the top of the page, not where the last button was.
  useEffect(() => { window.scrollTo?.(0, 0); }, [screen, !!battle]);
  useEffect(applyMusic, [mood, battle?.arenaId, settings.musicTrack, settings.music > 0]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const unlock = () => { if (!unlocked.current) { unlocked.current = true; applyMusic(); } };
    window.addEventListener('pointerdown', unlock);
    return () => window.removeEventListener('pointerdown', unlock);
  });

  const go = (s: Screen) => { setScreen(s); setMood(s === 'battle' ? 'battle' : s === 'setup' || s === 'campaign' ? 'setup' : 'menu'); };

  const startBout = (o: BoutOffer) => {
    if (!campaign) return;
    const diff = offerParams(campaign, o);
    const foes = o.npcIds.map((id) => campaign.ladder.find((n) => n.id === id)!).filter(Boolean);
    setBout(o);
    const slotId = book.active!;
    begin(createBattle({
      arenaId: o.arenaId, seed: newSeed(),
      settings: { lion: o.lion, autoAoO: settings.autoAoO, cdgMaxDamage: settings.cdgMaxDamage, humanRoundCap: settings.humanRoundCap, hideEnemyHp: !diff.showSheets },
      fighters: [
        { sheet: structuredClone(campaign.gladiator), team: 'A', controller: 'human', ai: 'tactician', heroPoints: aidsOn(campaign) || o.practice ? HERO_POINTS_PER_BOUT : 0 },
        ...foes.map((n) => ({ sheet: npcSheet(n, o.level, diff), team: 'B' as const, controller: 'ai' as const, ai: diff.ai, hesitate: diff.hesitate })),
      ],
    }), { kind: 'campaign', slotId, offer: o, fingerprint: campaignFingerprint(campaign) });
    setScreen('battle');
    setMood('battle');
  };

  const finishBout = (st: BattleState) => {
    if (!campaign || !bout || !book.active) return;
    bankBout(book.active, campaign, bout, st, false);
  };
  /** Banks a campaign bout into a hero's slot. `giveUp`: an unfinished bout counts as a loss (QUESTIONS 0d). */
  const bankBout = (slotId: string, hero: CampaignState, offer: BoutOffer, st: BattleState, giveUp: boolean) => {
    forgetBout(); // T-O1: first forget the saved bout, then bank it, so it can never be banked twice
    const next = structuredClone(hero);
    const bout = offer;
    const won = giveUp && !st.over ? false : st.over?.winner === 'A' ? true : st.over?.winner == null ? null : false;
    const me = Object.values(st.combatants).find((c) => c.team === 'A' && c.controller === 'human' && !c.companionOf);
    const res = applyBout(next, bout, won, me?.items ?? []);
    // The living league: a few other gladiators fight each other after every real bout (not practice).
    if (!bout.practice) leagueRound(next, bout.npcIds);
    const before = book.profile.totalWins;
    const after = before + (won && !bout.practice ? 1 : 0);
    res.lines.push(...profileUnlockLines(before, after));
    setLastResult(res);
    const id = slotId;
    setBook({ ...book, active: id, slots: { ...book.slots, [id]: next }, profile: { ...book.profile, totalWins: after } });
    setBout(null);
    go('campaign');
  };

  // Family bouts: my gladiator against another hero on this computer; both books are rewarded.
  const [family, setFamily] = useState<FamilyChallenge | null>(null);
  const familyHeroes = screen === 'campaign' ? allHeroes().filter((h) => !(h.playerId === players.active && h.slotId === book.active)) : [];
  const startFamily = (c: FamilyChallenge) => {
    if (!campaign) return;
    setFamily(c);
    setBout(null);
    begin(createBattle({
      arenaId: c.arenaId, seed: newSeed(),
      settings: { lion: false, autoAoO: settings.autoAoO, cdgMaxDamage: settings.cdgMaxDamage, humanRoundCap: settings.humanRoundCap },
      fighters: [
        { sheet: structuredClone(campaign.gladiator), team: 'A', controller: 'human', ai: 'tactician' },
        { sheet: structuredClone(c.opponent.state.gladiator), team: 'B', controller: c.opponentHuman ? 'human' : 'ai', ai: 'tactician' },
      ],
    }), null);
    setScreen('battle');
    setMood('battle');
  };
  const finishFamily = (st: BattleState) => {
    if (!campaign || !family) return;
    const won = st.over?.winner === 'A' ? true : st.over?.winner == null ? null : false;
    const side = (t: 'A' | 'B') => Object.values(st.combatants).find((c) => c.team === t && !c.companionOf);
    const o = family.opponent;
    const opp = o.state.gladiator;
    const keep = (t: 'A' | 'B', before: string[] = []): string[] => (family.ranked ? side(t)?.items ?? before : before) ?? [];
    // my side
    const mine = structuredClone(campaign);
    const res = applyFamilyBout(mine, won, `${opp.name} (${o.playerName})`, family.arenaId, family.ranked, keep('A', mine.gladiator.items));
    const myId = book.active ?? newSlotId();
    let myBook: SaveBook = { ...book, active: myId, slots: { ...book.slots, [myId]: mine }, profile: { ...book.profile, totalWins: book.profile.totalWins + (family.ranked && won ? 1 : 0) } };
    // their side, from their point of view (read fresh from storage so nothing they did meanwhile is lost)
    const sameBook = o.playerId === players.active;
    const theirBook = sameBook ? myBook : readBookOf(o.playerId);
    const theirs = theirBook?.slots[o.slotId] ? structuredClone(theirBook.slots[o.slotId]) : null;
    if (theirBook && theirs) {
      const theyWon = won === null ? null : !won;
      const r2 = applyFamilyBout(theirs, theyWon, `${campaign.gladiator.name} (${me?.name ?? 'family'})`, family.arenaId, family.ranked, keep('B', theirs.gladiator.items));
      const nb: SaveBook = { ...theirBook, slots: { ...theirBook.slots, [o.slotId]: theirs }, profile: { ...theirBook.profile, totalWins: theirBook.profile.totalWins + (family.ranked && theyWon ? 1 : 0) } };
      if (sameBook) myBook = nb; else writeBookOf(o.playerId, nb);
      res.lines.push(`${opp.name}: ${r2.lines[0]}${r2.levelUp.length ? ` ${opp.name} levelled up — ${o.playerName} picks the new choices in Training.` : ''}`);
    }
    setLastResult(res);
    setBook(myBook);
    setFamily(null);
    go('campaign');
  };

  const start = (s: SetupResult) => {
    setSetup(s);
    // Sandbox: hero points only if the player turned them on (PF1 APG optional rule; off = forum rules).
    const fighters = s.fighters.map((f) => (f.controller === 'human' && settings.heroPointsSandbox ? { ...f, heroPoints: HERO_POINTS_PER_BOUT } : f));
    begin(createBattle({ arenaId: s.arenaId, fighters, seed: newSeed(), settings: { lion: s.lion, autoAoO: settings.autoAoO, cdgMaxDamage: settings.cdgMaxDamage, humanRoundCap: settings.humanRoundCap } }), { kind: 'sandbox', setup: s });
    go('battle');
    setMood('battle');
  };

  // T-O1: the saved bout of the player at the menu, and whether it can be resumed.
  const ls = screen === 'menu' && me ? storage() : null;
  const oldFound = useMemo(() => screen === 'menu' && hasOldSaves(players), [screen, players]);
  const saved = ls && me ? readBout(me.id, ls) : null;
  const resumable = !!saved && (saved.context.kind === 'sandbox' || campaignResumable(saved.context, book.slots));
  void saveTick;
  const resume = (b: SavedBout) => {
    const ctx = b.context;
    setFamily(null); setLastResult(null);
    if (ctx.kind === 'campaign') {
      if (book.active !== ctx.slotId) setBook({ ...book, active: ctx.slotId });
      setBout(ctx.offer);
    } else {
      setSetup(ctx.setup);
      setBout(null);
    }
    setStartCopy(b.start); setRestarts(0); setBoutCtx(ctx); setBattle(b.state);
    go('battle');
  };
  const discard = () => {
    if (!window.confirm("Throw away this bout? It won't count, and it can't be resumed afterwards.")) return;
    forgetBout(); setSaveTick((n) => n + 1);
  };
  // QUESTIONS 0d (user, 2026-12-01): at Normal or easier both choices; at harder levels giving up counts as a loss.
  const choices = saved ? discardChoices(saved, book.slots) : { free: true, giveUp: false };
  const giveUp = () => {
    if (!saved || saved.context.kind !== 'campaign') return;
    const ctx = saved.context;
    const hero = book.slots[ctx.slotId];
    if (!hero) return;
    const msg = saved.state.over
      ? "Bank this bout's result now?"
      : 'Give up this bout? It counts as a loss, but you still get experience and gold.';
    if (!window.confirm(msg)) return;
    setFamily(null);
    bankBout(ctx.slotId, hero, ctx.offer, saved.state, true);
  };

  return (
    <div className="app">
      <header className="topbar">
        <button className="brand" onClick={() => go(me ? 'menu' : 'players')}>
          <img className="brand-mark" src={BRAND_MARK} width={24} height={24} alt="" /> Pathfinder Arena
        </button>
        <span className="topbar-sub">E6 · Arena Classic rules</span>
        <div className="spacer" />
        {me && <button className="ghost player-chip" onClick={() => go('players')} title="Switch player">{me.icon} {me.name}</button>}
        {import.meta.env.DEV && <a className="ghost" href="./workbench.html" title="Dev only: review the game art and assets" style={{ color: 'var(--gold)', textDecoration: 'none' }}>🔧 Workbench</a>}
        <button className="ghost" onClick={() => setShowSettings(true)}>⚙ Settings</button>
      </header>

      {screen === 'players' && (
        <Players list={players} onChange={setPlayers}
          onPick={(l) => { setPlayers(l); setBookRaw(loadBook()); setSetup(null); setLastResult(null); setBout(null); go('menu'); }} />
      )}
      {screen === 'menu' && <Menu oldSaves={oldFound ? () => go('players') : undefined} onSandbox={() => go('setup')} onCampaign={() => go('campaign')} onCodex={() => go('codex')} hasSave={Object.keys(book.slots).length > 0}
        saved={saved ? { label: resumeLabel(saved), rewards: saved.context.kind === 'campaign' && !!saved.state.over, ok: resumable, onResume: () => resume(saved), onDiscard: choices.free ? discard : undefined, onGiveUp: choices.giveUp ? giveUp : undefined, over: !!saved.state.over } : null} />}
      {screen === 'codex' && <Codex onBack={() => go('menu')} />}
      {screen === 'setup' && <Setup initial={setup} onStart={start} onBack={() => go('menu')} />}
      {screen === 'campaign' && (
        <Campaign
          state={campaign} book={book}
          onChange={(s) => { setCampaign(s); if (!s) setLastResult(null); }}
          onBook={(b) => { setBook(b); setLastResult(null); }}
          onFight={(o) => { setFamily(null); startBout(o); }} onExit={() => go('menu')} lastResult={lastResult}
          family={familyHeroes} onFamily={startFamily}
          onGrounds={(on) => setMood(on ? 'hub' : 'setup')}
        />
      )}
      {screen === 'battle' && battle && (
        <Battle
          key={`${battle.seed}-${restarts}`}
          initial={battle}
          settings={settings}
          onSettings={setSettings}
          onRematch={() => setup && start(setup)}
          onRestart={startCopy && canRestartBout({ humans: Object.values(battle.combatants).filter((c) => c.controller === 'human' && !c.companionOf).length, family: !!family, campaign: !!bout, params: campaign && bout ? offerParams(campaign, bout) : undefined })
            ? () => { setBattle(structuredClone(startCopy)); setRestarts((n) => n + 1); } : undefined}
          onExit={() => { forgetBout(); go(family ? 'campaign' : 'setup'); }}
          onOver={(humanWon) => setMood(humanWon ? 'victory' : 'defeat')}
          onFinish={bout ? finishBout : family ? finishFamily : undefined}
          onSave={(st) => { saveBout(st); logBout(st); }}
          aids={campaign && bout ? aidsOn(campaign) : undefined}
          rewinds={rewindCharges({ humans: Object.values(battle.combatants).filter((c) => c.controller === 'human' && !c.companionOf).length, family: !!family, campaign: !!bout, practice: bout?.practice, aids: campaign && bout ? aidsOn(campaign) : undefined, params: campaign && bout ? offerParams(campaign, bout) : undefined })}
          onRewind={() => setMood('battle')}
          teamNames={family ? { A: me?.name ?? 'Player 1', B: family.opponent.playerName } : undefined}
        />
      )}
      {showSettings && <SettingsPanel settings={settings} onChange={setSettings} onClose={() => setShowSettings(false)} />}
    </div>
  );
}

interface SavedOffer { label: string; rewards: boolean; ok: boolean; over: boolean; onResume: () => void; onDiscard?: () => void; onGiveUp?: () => void }

function Menu({ onSandbox, onCampaign, onCodex, hasSave, saved, oldSaves }: { onSandbox: () => void; onCampaign: () => void; onCodex: () => void; hasSave: boolean; saved: SavedOffer | null; oldSaves?: () => void }) {
  return (
    <main className="menu">
      <div className="title-bg" aria-hidden="true" />
      <section className="hero">
        <img className="title-logo" src={TITLE_LOGO} alt="Pathfinder Arena" />
        <h1>The Colosseum of Sparn</h1>
        <p className="lede">
          Under Athena's pact, the fallen rise to fight again. Build a gladiator, pick your arena, and fight by the
          Pathfinder rules — every roll shown, every risk previewed.
        </p>
      </section>
      {saved && (
        <section className="resume-bout panel" aria-label="Saved bout">
          <div className="resume-text">
            <h2>{saved.rewards ? "Collect your bout's rewards" : 'Resume your bout'}</h2>
            <p>{saved.label}</p>
            {!saved.ok && <p className="resume-why">This campaign bout can't be resumed: your gladiator changed since it began.</p>}
          </div>
          <div className="resume-actions">
            {saved.ok && <button className="primary" onClick={saved.onResume}>Resume ⚔</button>}
            {saved.onGiveUp && <button className="ghost" onClick={saved.onGiveUp} title="Counts as a loss; you still get experience and gold">{saved.over ? 'Bank the result' : 'Give up (counts as a loss)'}</button>}
            {saved.onDiscard && <button className="ghost" onClick={saved.onDiscard} title="Doesn't count at all">Throw it away</button>}
          </div>
        </section>
      )}
      {oldSaves && (
        <p className="panel old-saves-note">🔎 Old gladiators were found in this browser that no player can reach. <button className="small" onClick={oldSaves}>See them</button></p>
      )}
      <div className="modes">
        <button className="mode primary" onClick={onSandbox}>
          <h2>Sandbox skirmish</h2>
          <p>Any gladiators, levels 1–6, any arena. Human vs AI, AI vs AI, or hot-seat PvP. Optional arena lion.</p>
        </button>
        <button className="mode primary" onClick={onCampaign}>
          <h2>Gladiator campaign</h2>
          <p>{hasSave ? 'Continue your gladiator: the queue, the market and training await.' : 'Build a level-1 rookie from four classes, climb the NPC ladder, earn XP and gold by the forum rules.'}</p>
        </button>
        <button className="mode primary" onClick={onCodex}>
          <h2>Card Codex</h2>
          <p>Every rule, class, spell, feat, weapon, item and creature in the game as a card. Search, read, learn.</p>
        </button>
        <div className="mode locked">
          <h2>Gauntlet</h2>
          <p>Survive waves of beasts. <em>Coming soon.</em></p>
        </div>
        <div className="mode locked">
          <h2>Online arena</h2>
          <p>Real-time or play-by-post duels with spectators in the Gallery. <em>Planned.</em></p>
        </div>
      </div>
      <footer className="legal">
        Rules content from the Pathfinder Roleplaying Game Core Rulebook, used under the Open Game License 1.0a. Inspired by
        the E6 Pathfinder Arena Games on RPG Crossing. Not affiliated with Paizo Inc.
      </footer>
    </main>
  );
}
