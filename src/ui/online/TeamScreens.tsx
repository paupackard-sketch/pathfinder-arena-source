// Online play: the window to open or join a team, the team bar, and the battle of a team bout.
import { useEffect, useMemo, useState } from 'react';
import { EMOTES, type TeamBout } from '../../net/team';
import { fighterOf, openingState, sideOf, type TeamMode } from '../../net/teamBout';
import { cleanCode, watchLobby, type OpenRoom } from '../../net/rooms/rooms';
import { onlineErrorText } from '../../net/rooms/transport';
import type { BattleState } from '../../engine/combat';
import { traitLockWarning, type CampaignState } from '../../engine/campaign';
import { ARENAS } from '../../engine/data/arenas';
import { Battle } from '../Battle';
import type { Settings } from '../settings';
import { lobbySuffix, online } from './connection';
import type { TeamHook } from './useTeam';
import './team.css';

const DOING = { grounds: '🚶 on the grounds', solo: '⚔ in a solo bout', team: '🛡 in the team bout', busy: '📜 in the menus' } as const;

export function OnlineWindow({ hook, hero, onHero, onClose }: { hook: TeamHook; hero: string | null; onHero: () => void; onClose: () => void }) {
  const [rooms, setRooms] = useState<OpenRoom[] | null>(null);
  const [problem, setProblem] = useState('');
  const [code, setCode] = useState('');
  useEffect(() => {
    let gone = false, lobby: { close(): void } | null = null;
    online().then((transport) => watchLobby({ transport, game: 'pfarena', lobbySuffix, onList: (l) => { if (!gone) setRooms(l); } }))
      .then((l) => { if (gone) l.close(); else lobby = l; }).catch((e) => { if (!gone) setProblem(onlineErrorText(e)); });
    return () => { gone = true; lobby?.close(); };
  }, []);
  const go = async (c?: string) => { if (await hook.gather(c)) onClose(); };
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal online-window" role="dialog" aria-label="Play together" onClick={(e) => e.stopPropagation()}>
        <h2>👥 Play together</h2>
        <p className="small">Up to four players, each with their own gladiator on their own screen. Walk the grounds together, fight as a team, or duel each other. Everybody can still fight solo bouts at any time, and keeps their own rewards.</p>
        {!hero ? (
          <><p>You need a gladiator first.</p><div className="modal-actions"><button className="ghost" onClick={onClose}>Close</button><button className="primary" onClick={onHero}>Choose or create one</button></div></>
        ) : (
          <>
            <p className="small muted">You play as <b>{hero}</b>.</p>
            <button className="primary" disabled={hook.busy} onClick={() => go()}>Open a team</button>
            <form className="row" onSubmit={(e) => { e.preventDefault(); if (code.length === 4) void go(code); }}>
              <label>Join with a code <input className="online-code" value={code} onChange={(e) => setCode(cleanCode(e.target.value))} placeholder="ABCD" aria-label="Team code" /></label>
              <button disabled={hook.busy || code.length !== 4}>Join</button>
            </form>
            <h3>Open teams</h3>
            {problem ? <p className="warn small">{problem}</p> : !rooms ? <p className="small muted">Looking…</p> : !rooms.length ? <p className="small muted">None right now.</p> : (
              <ul className="online-rooms">{rooms.map((r) => (
                <li key={r.code}><b>{String(r.host).slice(0, 24)}</b> <span className="small muted">{r.code} · {r.taken}/{r.seats}</span>
                  <button className="small" disabled={hook.busy || r.taken >= r.seats} onClick={() => go(r.code)}>{r.taken >= r.seats ? 'Full' : 'Join'}</button></li>
              ))}</ul>
            )}
            {hook.busy && <p className="small muted">Connecting…</p>}
            <div className="modal-actions"><button className="ghost" onClick={onClose}>Close</button></div>
          </>
        )}
      </div>
    </div>
  );
}

export function TeamNotes({ hook }: { hook: TeamHook }) {
  return <div className="team-notes" role="status" aria-live="polite">{hook.notes.map((n) => <div key={n.id} className="panel">{n.text}</div>)}</div>;
}

/** Over a solo bout: who is in the team and what they are doing, out of the way. */
export function TeamChip({ hook }: { hook: TeamHook }) {
  if (!hook.team?.open) return null;
  return <div className="team-chip" title="Your team. They can start a team bout without you, and you can join the next one.">👥 {hook.team.members.map((m) => `${m.name}${m.card?.ready ? ' ✓' : ''}`).join(', ') || hook.team.code}</div>;
}

export function TeamBar({ hook, state, onBout, blocked }: { hook: TeamHook; state: CampaignState | null; onBout: () => void; /** Why I can't get ready now, or ''. */ blocked: () => string }) {
  const { team, bout } = hook;
  if (!team) return null;
  const cards = team.members;
  const count = (m: TeamMode) => cards.filter((x) => x.card?.ready === m).length + (hook.ready === m ? 1 : 0);
  const going = !!team.bout && !team.bout.run.st.over;
  const toggle = (m: TeamMode) => {
    if (hook.ready === m) return hook.setReady(null);
    const why = blocked();
    if (why) return hook.note(why);
    const offer = hook.offers[hook.pick];
    if (m === 'team' && state && offer && traitLockWarning(state, offer) && !window.confirm('This is your first fight: afterwards your traits can’t be changed for free any more (Training). Get ready anyway?')) return;
    hook.setReady(m);
  };
  return (
    <section className="team-bar panel" aria-label="Your team">
      <div className="team-row">
        {team.open && <span className="team-code" title="Your friends type this code to join, or press Join on the games page">Team <b>{team.code}</b></span>}
        <ul className="team-people">
          <li className="me"><b>{hook.name}</b>{hook.ready && <span className="team-ready">✓ {hook.ready === 'duel' ? 'duel' : 'ready'}</span>}</li>
          {cards.map((m) => (
            <li key={m.id}><b>{m.name}</b> {m.card ? <span className="small muted">{m.card.sheet.name}, level {m.card.sheet.level} · {DOING[m.card.doing]}</span> : <span className="small muted">coming in…</span>}
              {m.card?.ready && <span className="team-ready">✓ {m.card.ready === 'duel' ? 'duel' : 'ready'}</span>}</li>
          ))}
          {team.open && !cards.length && <li className="small muted">Waiting for friends…</li>}
        </ul>
        <span className="spacer" />
        {team.open && cards.length > 0 && <span className="team-emotes">{EMOTES.map((e) => <button key={e} className="ghost small" aria-label={`Show ${e}`} onClick={() => team.wave(e)}>{e}</button>)}</span>}
        {team.open && <button className="ghost small" onClick={() => { if (!cards.length || window.confirm(team.role === 'host' ? 'Leave? You opened this team, so it ends for everybody.' : 'Leave the team?')) hook.leave(); }}>Leave team</button>}
      </div>
      {bout ? (
        <div className="team-row"><button className="primary" onClick={onBout}>{bout.run.st.over ? '🏆 See how your team bout ended' : '🛡 Back to the team bout'}</button></div>
      ) : state && cards.length > 0 && (
        <div className="team-row">
          <label className="small">My rival <select value={hook.pick} onChange={(e) => hook.setPick(+e.target.value)}>
            {hook.offers.map((f, i) => <option key={i} value={i}>{f.title ? '👑 Title Bout: ' : ''}{state.ladder.find((n) => n.id === f.npcIds[0])?.name}, level {f.level} ({ARENAS[f.arenaId]?.name})</option>)}
          </select></label>
          <button className={hook.ready === 'team' ? 'primary' : ''} aria-pressed={hook.ready === 'team'} onClick={() => toggle('team')}>{hook.ready === 'team' ? '✓ Ready for a team bout' : 'Ready for a team bout'}</button>
          <button className={hook.ready === 'duel' ? 'primary' : ''} aria-pressed={hook.ready === 'duel'} onClick={() => toggle('duel')}>{hook.ready === 'duel' ? '✓ Ready for a friendly duel' : 'Friendly duel'}</button>
          {hook.ready && !going && count(hook.ready) >= 2 && <button className="primary team-start" onClick={() => team.start(hook.ready!)}>⚔ Start with {count(hook.ready)} players</button>}
          <span className="small muted">{going ? 'A team bout is going on. You can fight solo meanwhile.' : hook.ready && count(hook.ready) < 2 ? 'Waiting for others to be ready…' : 'Everybody brings a rival from their own queue. Solo bouts stay open to all.'}</span>
        </div>
      )}
    </section>
  );
}

export function TeamBattle({ hook, bout, settings, onSettings, onExit, onFinish, onOver, onSave, onOpenSettings }: {
  hook: TeamHook; bout: TeamBout; settings: Settings; onSettings: (s: Settings) => void; onExit: () => void; onFinish: () => void;
  onOver: (won: boolean) => void; onSave: (st: BattleState) => void; onOpenSettings: () => void;
}) {
  const start = useMemo(() => (hook.firstShow(bout) ? { st: openingState(bout.setup), from: 0 } : { st: structuredClone(bout.run.st), from: bout.log.length }), []); // eslint-disable-line react-hooks/exhaustive-deps
  const team = hook.team!, index = (id?: string) => (id ? +id.slice(1) - 1 : bout.me);
  return (
    <Battle initial={start.st} settings={settings} onSettings={onSettings} onRematch={() => {}} onExit={onExit} onFinish={onFinish} onOver={onOver} onSave={onSave} onOpenSettings={onOpenSettings}
      online={{
        log: bout.log, from: start.from, me: fighterOf(bout.me), side: sideOf(bout.setup, bout.me), duel: bout.setup.mode === 'duel',
        act: team.act, pass: (to, id) => team.pass(to, index(id)), canPassOthers: team.role === 'host' && !bout.alone,
        nameOf: (id) => bout.setup.players.find((_, p) => fighterOf(p) === id)?.name,
      }} />
  );
}
