// The team in the game's screens: opening and joining, what the others may know of me, and coming back after a reload.
import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { createTeam, type Team, type TeamBout, type Where } from '../../net/team';
import { BUILD, heroPointsFor, rivalFrom, teamOffers, type Doing, type TeamCard, type TeamMode } from '../../net/teamBout';
import { onlineErrorText } from '../../net/rooms/transport';
import { newSeed } from '../../engine/rng';
import type { CampaignState } from '../../engine/campaign';
import type { Settings } from '../settings';
import { clientId, invitedTo, lobbySuffix, online, portal } from './connection';
import { readTeam, writeTeam, type MyStake } from './teamSave';

const WHY: Record<string, string> = {
  full: 'That team is full.', nohost: 'That team isn’t there any more.', closed: 'The host has ended the team.', lost: 'The connection to the host was lost, so the team has ended.',
};

export function useTeam(o: {
  campaign: CampaignState | null; playerId: string | null; slotId: string | null; doing: Doing; settings: Settings;
  /** A bout with me in it: show it. */ onBout: () => void; /** The team has gathered: to the grounds. */ onGather: () => void;
}) {
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const [team, setTeam] = useState<Team | null>(null);
  const [busy, setBusy] = useState(false);
  const [notes, setNotes] = useState<{ id: number; text: string }[]>([]);
  const [wantReady, setReady] = useState<TeamMode | null>(null);
  const [pick, setPick] = useState(0);
  const [invite, setInvite] = useState(invitedTo);
  const at = useRef<Where | null>(null);
  const stake = useRef<MyStake | null>(null);
  const shown = useRef(new Set<string>()); // bouts whose opening has been played on this screen

  const note = (text: string) => {
    const id = Date.now() + Math.random();
    setNotes((l) => [...l.slice(-3), { id, text }]);
    setTimeout(() => setNotes((l) => l.filter((x) => x.id !== id)), 7000);
  };

  const offers = useMemo(() => (o.campaign ? teamOffers(o.campaign) : []), [o.campaign]);
  const offer = offers[Math.min(pick, offers.length - 1)] ?? null;
  const rival = useMemo(() => (o.campaign && offer ? rivalFrom(o.campaign, offer) : null), [o.campaign, offer]);
  const bout = team?.bout && team.bout.me >= 0 ? team.bout : null;
  const ready = wantReady && o.campaign && !bout && o.doing !== 'solo' ? wantReady : null;
  const name = portal.nickname ?? o.campaign?.gladiator.name ?? '';
  const card = useRef<TeamCard | null>(null);
  if (o.campaign) card.current = {
    id: clientId, build: BUILD, name: name.slice(0, 14), sheet: o.campaign.gladiator, heroPoints: heroPointsFor(o.campaign),
    ready, rival, arenaId: offer?.arenaId ?? 'colosseum', doing: bout && !bout.run.st.over ? 'team' : o.doing,
  };
  else if (card.current) card.current = { ...card.current, ready: null, doing: 'busy' };
  const now = useRef(o); now.current = o;
  const offerNow = useRef(offer); offerNow.current = offer;

  const save = (t: Team | null) => {
    const { playerId, slotId } = now.current, b = t?.bout;
    if (!t || !playerId || !slotId) return writeTeam(null);
    // a bout from before a reload stays saved until it is back or collected
    const bout = b && b.me >= 0 && stake.current ? { setup: b.setup, log: b.log, me: b.me, stake: stake.current } : readTeam()?.bout ?? null;
    writeTeam(t.open || bout ? { code: t.code, host: t.role === 'host', playerId, slotId, bout } : null);
  };

  const make = (transport: Awaited<ReturnType<typeof online>> | null): Team => {
    const t = createTeam({
      transport, clientId, lobbySuffix, newSeed,
      myCard: () => JSON.parse(JSON.stringify(card.current)) as TeamCard, place: () => at.current,
      rules: () => ({ cdgMaxDamage: now.current.settings.cdgMaxDamage, humanRoundCap: now.current.settings.humanRoundCap }),
      onChange: () => { if (current.current === t) save(t); redraw(); },
      onBout: (b) => {
        const c = now.current;
        // back in the bout after a reload: keep what was at stake then
        const old = readTeam()?.bout;
        stake.current = old?.setup.key === b.setup.key ? old.stake : { playerId: c.playerId ?? '', slotId: c.slotId ?? '', offer: offerNow.current };
        setReady(null);
        c.onBout();
      },
      onNote: note, onEnd: (why) => note(WHY[why] ?? 'The team has ended.'),
    });
    return t;
  };
  const current = useRef<Team | null>(null);
  const use = (t: Team | null) => { current.current = t; setTeam(t); };

  /** Opens a team, or joins one by its code. */
  const gather = async (code?: string): Promise<boolean> => {
    if (busy || !card.current) return false;
    setBusy(true);
    let ended = '';
    try {
      const t = make(await online());
      const nick = await portal.whenNickname(1500);
      const who = (nick ?? card.current.name).slice(0, 14);
      card.current = { ...card.current, name: who };
      if (code) await t.join(code, who); else await t.host(who);
      current.current?.leave();
      use(t); save(t);
      if (!t.open) ended = 'closed';
      else if (!t.bout || t.bout.me < 0) now.current.onGather();
    } catch (err) { console.warn(err); note(onlineErrorText(err)); ended = 'error'; }
    setBusy(false); setInvite('');
    return !ended;
  };
  const leave = () => {
    const t = current.current;
    if (!t) return;
    t.leave();
    if (!t.bout) { use(null); writeTeam(null); } else save(t);
    setReady(null); redraw();
  };
  /** My bout is collected. */
  const done = () => { const t = current.current; if (!t) return; t.finished(); if (!t.open) use(null); stake.current = null; writeTeam(null); save(t); };

  // after a reload: back to the team and the bout; or an invitation from the portal's Join button
  const tried = useRef(false);
  useEffect(() => {
    if (tried.current || !o.campaign || !o.playerId || !o.slotId) return;
    const old = readTeam(), mine = old && old.playerId === o.playerId && old.slotId === o.slotId ? old : null;
    if (!mine && !invite) return;
    tried.current = true;
    void (async () => {
      if (mine && !mine.host && (!invite || invite === mine.code)) {
        if (await gather(mine.code)) return;
      } else if (invite && !mine?.bout) { await gather(invite); return; }
      if (mine?.bout) {
        const t = make(null);
        use(t);
        try { t.restore(mine.bout); note('Your team is gone, but you can finish your bout: the computer plays for the others.'); } catch { use(null); writeTeam(null); }
      } else writeTeam(null);
    })();
  }, [o.campaign, o.playerId, o.slotId, invite]); // eslint-disable-line react-hooks/exhaustive-deps
  // a joined team that turned out not to exist, after a reload in the middle of a bout
  useEffect(() => {
    if (!team || team.open || team.bout) return;
    const mine = readTeam();
    if (mine?.bout && mine.playerId === o.playerId) { const t = make(null); use(t); try { t.restore(mine.bout); } catch { use(null); writeTeam(null); } }
    else use(null);
  }); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { team?.refresh(); portal.setRoom(team?.openCode() ?? null); });
  useEffect(() => {
    const bye = () => { if (current.current?.role === 'host') current.current.leave(); };
    window.addEventListener('pagehide', bye);
    return () => window.removeEventListener('pagehide', bye);
  }, []);

  return {
    team, bout, busy, notes, note, ready, setReady, offers, pick: Math.min(pick, Math.max(0, offers.length - 1)), setPick, name: card.current?.name ?? '',
    gather, leave, done, invite, dropInvite: () => setInvite(''), stake,
    onWalk: (w: Where) => { at.current = w; team?.walk(); },
    /** Should this bout be shown from its opening? (Only the first time; otherwise from where it stands.) */
    firstShow: (b: TeamBout) => { const first = !shown.current.has(b.setup.key) && !b.log.length; shown.current.add(b.setup.key); return first; },
  };
}
export type TeamHook = ReturnType<typeof useTeam>;
