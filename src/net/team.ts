// The team (online play, 2026-12-24): up to four players in one room. They see each other on the grounds, start team
// bouts or friendly duels, and can each go off to a solo bout at any time while the team stays together.
// The bout's rules are in teamBout.ts; rooms come from the shared tool in rooms/ (Shared Library/tools/online-rooms).
//
// Everyone tells everyone:   me { card, at }     walk { at }     emote { e }
// Player → host:             start { mode }      act { key, n, entry }      pass { key, to }      sync {}
// Host → everyone:           bout { setup, log, check }     entry { key, n, entry, check }     beat { key, n }
//
// The host's list of entries is the real one. The player whose turn it is acts at once on their own screen; the host then
// confirms it. If the room ends, everybody still in the bout can finish it alone, with the computer playing the others.
import { createRoomHost, joinRoom, type RoomClient, type RoomHost } from './rooms/rooms';
import type { Transport } from './rooms/transport';
import {
  BUILD, MAX_ENTRIES, TEAM_SEATS, advance, boutCheck, cleanCard, cleanEntry, cleanSetup, deciding, makeSetup, startRun,
  type Entry, type Run, type TeamCard, type TeamMode, type TeamSetup,
} from './teamBout';

export const TEAM_GAME = 'pfarena';
export type Where = { x: number; y: number; f: 'up' | 'down' | 'left' | 'right' };
export const EMOTES = ['👋', '😄', '⚔️', '👍', '❤️'];
export interface Member { id: string; name: string; card: TeamCard | null; at: Where | null; emote: string | null }
export interface TeamBout {
  setup: TeamSetup; log: Entry[]; run: Run; /** My index in setup.players, or -1 when I only pass it on (the host may be elsewhere). */ me: number;
  alone: boolean; /** Goes up when the bout had to be put right: the battle screen then starts again from `run`. */ epoch: number;
}
export interface SavedTeamBout { setup: TeamSetup; log: Entry[]; me: number }

export interface TeamOptions {
  transport: Transport | null; clientId: string; lobbySuffix?: string;
  myCard: () => TeamCard; place?: () => Where | null; rules?: () => TeamSetup['rules']; newSeed: () => number;
  onChange?: () => void; onBout?: (b: TeamBout) => void; onNote?: (text: string) => void; onEnd?: (why: string) => void;
  beatMs?: number; emoteMs?: number; room?: Record<string, number>;
}
export type Team = ReturnType<typeof createTeam>;

const sorted = (_k: string, v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v);
const same = (a: Entry, b: Entry) => JSON.stringify(a, sorted) === JSON.stringify(b, sorted);
const cleanAt = (raw: any): Where | null =>
  raw && [raw.x, raw.y].every((n) => Number.isInteger(n) && n >= 0 && n < 200) && ['up', 'down', 'left', 'right'].includes(raw.f) ? { x: raw.x, y: raw.y, f: raw.f } : null;

export function createTeam(o: TeamOptions) {
  const { onChange = () => {}, onBout = () => {}, onNote = () => {}, onEnd = () => {}, place = () => null, beatMs = 5000, emoteMs = 3000 } = o;
  let host: RoomHost | null = null, seat: RoomClient | null = null;
  let closed = false, sent = '', beat: ReturnType<typeof setInterval> | undefined, lastSync = 0, warned = false;
  const members = new Map<string, Member>(); // everyone but me
  const absent = new Set<string>(); // players of the bout whose gladiator went to the computer because they dropped out
  const team = {
    role: null as 'host' | 'friend' | null, code: '', bout: null as TeamBout | null, emote: null as string | null,
    get open() { return !closed && !!(host || seat); },
    get members() { return [...members.values()]; },
    openCode: () => (closed ? null : (host ?? seat)?.openCode() ?? null),
    host: openRoom, join, leave, refresh, walk, wave, start, act, pass, restore, canStart, finished,
  };
  const quietly = (p: Promise<unknown> | undefined) => { p?.catch((e) => console.warn('Team message failed', e)); };
  const tell = (event: string, payload: object = {}) => { if (!closed) quietly(host ? host.send(event, { ...payload, clientId: o.clientId }) : seat?.send(event, payload)); };
  const seats = () => (host ? host.view() : seat?.roomSeats ?? []);
  const present = (id: string) => id === o.clientId || seats().some((s) => s.clientId === id && s.kind !== 'bot' && s.kind !== 'empty');
  const going = () => !!team.bout && !team.bout.run.st.over;

  // ---------------------------------------------------------------- who is here

  function sayMe() { const card = o.myCard(); sent = JSON.stringify(card); tell('me', { card, at: place() }); }
  /** Call when anything about me may have changed; only real changes are sent. */
  function refresh() { if (team.open && JSON.stringify(o.myCard()) !== sent) sayMe(); }
  function walk() { tell('walk', { at: place() }); }
  function wave(e: string) {
    if (!EMOTES.includes(e)) return;
    team.emote = e; tell('emote', { e }); onChange();
    setTimeout(() => { team.emote = null; onChange(); }, emoteMs);
  }
  const heard = {
    me(id: string, m: any) {
      const card = cleanCard(m.card), who = members.get(id);
      if (!who || !card || card.id !== id) return;
      if (card.build !== BUILD) {
        if (!warned) onNote(`${card.name} has another version of the game. Everybody reload the page, then team up again.`);
        warned = true;
        return;
      }
      who.card = card; who.name = card.name; who.at = cleanAt(m.at) ?? who.at;
      onChange();
    },
    walk(id: string, m: any) { const who = members.get(id), at = cleanAt(m.at); if (who && at) { who.at = at; onChange(); } },
    emote(id: string, m: any) {
      const who = members.get(id);
      if (!who || !EMOTES.includes(m.e)) return;
      who.emote = m.e; onChange();
      setTimeout(() => { who.emote = null; onChange(); }, emoteMs);
    },
  };
  function seatsChanged() {
    let fresh = false;
    for (const s of seats()) if (s.clientId && s.clientId !== o.clientId && !members.has(s.clientId)) {
      members.set(s.clientId, { id: s.clientId, name: s.name, card: null, at: null, emote: null }); fresh = true;
    }
    for (const [id, m] of members) if (!present(id)) { members.delete(id); onNote(`${m.name} left the team.`); }
    if (fresh) sayMe(); // the newcomer doesn't know me yet
    if (host) followSeats();
    onChange();
  }

  // ---------------------------------------------------------------- the bout, everyone

  function show(setup: TeamSetup, log: Entry[], alone = false): TeamBout {
    let run = startRun(setup);
    for (const e of log) run = advance(run, e);
    const old = team.bout?.setup.key === setup.key ? team.bout : null;
    const b: TeamBout = { setup, log: [...log], run, me: setup.players.findIndex((p) => p.id === o.clientId), alone, epoch: old ? old.epoch + 1 : 0 };
    team.bout = b;
    if (b.me >= 0) onBout(b);
    onChange();
    return b;
  }
  /** Does an entry here. False when the rules don't allow it. */
  function perform(b: TeamBout, e: Entry): boolean {
    if (b.run.st.over || b.log.length >= MAX_ENTRIES) return false;
    try { b.run = advance(b.run, e); } catch { return false; }
    b.log.push(e);
    return true;
  }
  const lastPass = (b: TeamBout, p: number) => [...b.log].reverse().find((e): e is { p: number; to: 'ai' | 'human' } => 'to' in e && e.p === p)?.to ?? 'human';

  /** My own move in the battle (already allowed by the rules on my screen). */
  function act(e: Entry): boolean {
    const b = team.bout;
    if (!b || b.me < 0 || deciding(b.run) !== b.me) return false;
    const n = b.log.length;
    if (!perform(b, e)) return false;
    if (!b.alone) {
      if (host) shareEntry(b); else tell('act', { key: b.setup.key, n, entry: e });
    }
    onChange();
    return true;
  }
  /** Hands my gladiator to the computer, or takes it back. The host may also hand over somebody who is not answering. */
  function pass(to: 'ai' | 'human', p = team.bout?.me ?? -1) {
    const b = team.bout;
    if (!b || p < 0 || b.run.st.over || lastPass(b, p) === to) return;
    if (host || b.alone) { if (perform(b, { p, to }) && !b.alone) shareEntry(b); onChange(); }
    else if (p === b.me) tell('pass', { key: b.setup.key, to });
  }
  function goAlone(text?: string) {
    const b = team.bout;
    if (!b || b.alone) return;
    b.alone = true;
    if (b.me < 0 || b.run.st.over) return;
    b.setup.players.forEach((_, p) => { if (p !== b.me && lastPass(b, p) === 'human') perform(b, { p, to: 'ai' }); });
    if (text) onNote(text);
    onChange();
  }
  /** The bout's result has been collected (or it is given up). */
  function finished() { if (team.bout?.run.st.over || team.bout?.alone) team.bout = null; onChange(); }

  // ---------------------------------------------------------------- starting

  const ready = (mode: TeamMode) => [o.myCard(), ...team.members.flatMap((m) => (m.card ? [m.card] : []))].filter((c) => c.ready === mode);
  /** Why a bout can't start now, or ''. */
  function canStart(mode: TeamMode): string {
    if (!team.open) return 'You are not in a team.';
    if (going()) return 'Your team is already in a bout.';
    if (ready(mode).length < 2) return 'At least two players must be ready.';
    return '';
  }
  function start(mode: TeamMode) {
    const problem = canStart(mode);
    if (problem) return onNote(problem);
    if (host) begin(mode, o.myCard().arenaId); else tell('start', { mode });
  }
  function begin(mode: TeamMode, arenaId: string) {
    if (canStart(mode)) return;
    // in seat order, so a duel's sides are predictable
    const cards = ready(mode), order = seats().map((s) => s.clientId);
    cards.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
    absent.clear();
    try {
      const b = show(makeSetup({ cards, mode, arenaId, seed: o.newSeed(), rules: o.rules?.() ?? { cdgMaxDamage: false, humanRoundCap: 0 } }), []);
      shareBout(b);
    } catch (err) { console.error(err); team.bout = null; onNote('This bout could not start.'); }
  }

  // ---------------------------------------------------------------- host

  const shareBout = (b: TeamBout) => tell('bout', { setup: b.setup, log: b.log, check: boutCheck(b.run.st) });
  const shareEntry = (b: TeamBout) => tell('entry', { key: b.setup.key, n: b.log.length - 1, entry: b.log[b.log.length - 1], check: boutCheck(b.run.st) });

  /** The computer plays for whoever dropped out of the room, until they are back. */
  function followSeats() {
    const b = team.bout;
    if (!b || b.alone || b.run.st.over) return;
    b.setup.players.forEach((pl, p) => {
      const here = present(pl.id);
      if (!here && lastPass(b, p) === 'human') { absent.add(pl.id); pass('ai', p); onNote(`${pl.name} dropped out. The computer plays for ${pl.name} until they are back.`); }
      else if (here && absent.delete(pl.id)) pass('human', p);
    });
  }
  async function openRoom(name: string) {
    if (!o.transport) throw new Error('No connection');
    team.role = 'host';
    const idAt = (i: number) => host?.view()[i]?.clientId ?? '';
    const from = (f: (id: string, m: any) => void) => (i: number, m: any) => f(idAt(i), m);
    const room = await createRoomHost({
      transport: o.transport, game: TEAM_GAME, lobbySuffix: o.lobbySuffix, name, seats: TEAM_SEATS, clientId: o.clientId, ...o.room,
      onChanged: seatsChanged,
      onSync: () => { if (host && team.bout && !team.bout.alone) shareBout(team.bout); },
      messages: {
        me: from(heard.me), walk: from(heard.walk), emote: from(heard.emote),
        start: from((id, m) => { if (m.mode === 'team' || m.mode === 'duel') begin(m.mode, members.get(id)?.card?.arenaId ?? 'colosseum'); }),
        sync: () => { if (team.bout && !team.bout.alone) shareBout(team.bout); },
        pass: from((id, m) => {
          const b = team.bout, p = b?.setup.players.findIndex((x) => x.id === id) ?? -1;
          if (b?.setup.key === m.key && p >= 0 && (m.to === 'ai' || m.to === 'human')) pass(m.to, p);
        }),
        act: from((id, m) => {
          const b = team.bout, e = cleanEntry(m.entry);
          if (!b || b.alone || b.setup.key !== m.key) return;
          if (e && m.n < b.log.length && b.log[m.n] && same(b.log[m.n], e)) return; // sent twice
          const p = deciding(b.run);
          if (e && !('to' in e) && m.n === b.log.length && p >= 0 && b.setup.players[p].id === id && perform(b, e)) { shareEntry(b); onChange(); }
          else shareBout(b); // puts that player's screen right
        }),
      },
    });
    if (closed) { void room.close(); return; }
    host = room; team.code = room.code;
    beat = setInterval(() => { sayMe(); if (team.bout && !team.bout.alone) tell('beat', { key: team.bout.setup.key, n: team.bout.log.length }); }, beatMs);
    seatsChanged();
  }

  // ---------------------------------------------------------------- the others

  function sync() { if (Date.now() - lastSync > 700) { lastSync = Date.now(); tell('sync'); } }
  function broken() {
    tell('pass', { key: team.bout?.setup.key, to: 'ai' });
    goAlone("The games don't match any more, so you finish this bout with the computer's help. Reload the page before the next one.");
  }
  const fromHost = {
    bout(m: any) {
      const setup = cleanSetup(m.setup);
      if (!setup || !Array.isArray(m.log) || m.log.length > MAX_ENTRIES) return;
      const log: (Entry | null)[] = m.log.map(cleanEntry);
      if (log.includes(null)) return;
      const news = log as Entry[], b = team.bout?.setup.key === setup.key ? team.bout : null;
      if (b?.alone) return;
      if (!b && !setup.players.some((p) => p.id === o.clientId)) { if (!team.bout || team.bout.run.st.over) team.bout = null; onChange(); return; } // somebody else's bout
      const k = b ? Math.min(b.log.length, news.length) : 0;
      if (b && b.log.slice(0, k).every((e, i) => same(e, news[i]))) {
        if (news.length < b.log.length) return resend(b, news.length);
        for (const e of news.slice(k)) if (!perform(b, e)) return broken();
        if (m.check !== boutCheck(b.run.st)) return broken();
        onChange();
        return;
      }
      try { if (boutCheck(show(setup, news).run.st) !== m.check) broken(); } catch (err) { console.error(err); team.bout = null; onNote('Your team started a bout that this page could not open. Reload the page.'); }
    },
    entry(m: any) {
      const b = team.bout, e = cleanEntry(m.entry);
      if (b?.alone) return;
      if (!b || b.setup.key !== m.key) return;
      if (!e || !Number.isInteger(m.n)) return;
      if (m.n < b.log.length) { if (!same(b.log[m.n], e)) sync(); return; }
      if (m.n > b.log.length || !perform(b, e)) return sync();
      if (m.check !== boutCheck(b.run.st)) return broken();
      onChange();
    },
    beat(m: any) {
      const b = team.bout;
      if (b?.alone && b.setup.key === m.key) return;
      if (!b || b.setup.key !== m.key) { if (!knownOther(m.key)) sync(); return; }
      if (m.n > b.log.length) sync(); else if (m.n < b.log.length) resend(b, m.n);
    },
  };
  // a bout I'm not in is asked for once, so the beats don't make me ask again and again
  const others = new Set<string>();
  const knownOther = (key: unknown) => { const k = String(key).slice(0, 80); if (others.has(k)) return true; others.add(k); return false; };
  function resend(b: TeamBout, n: number) { if (Number.isInteger(n) && n >= 0) b.log.slice(n).forEach((entry, i) => tell('act', { key: b.setup.key, n: n + i, entry })); }

  async function join(code: string, name: string) {
    if (!o.transport) throw new Error('No connection');
    team.role = 'friend'; team.code = code;
    const early: (() => void)[] = [];
    const when = (f: (m: any) => void) => (m: any) => { if (closed) return; if (seat) f(m); else early.push(() => f(m)); };
    const from = (f: (id: string, m: any) => void) => when((m) => f(String(m.clientId ?? ''), m));
    const room = await joinRoom({
      transport: o.transport, game: TEAM_GAME, code, clientId: o.clientId, name, lobbySuffix: o.lobbySuffix, ...o.room,
      messages: { me: from(heard.me), walk: from(heard.walk), emote: from(heard.emote), bout: when(fromHost.bout), entry: when(fromHost.entry), beat: when(fromHost.beat) },
      onRoom: when(seatsChanged),
      onError: (text) => onNote(String(text).slice(0, 160)),
      onFull: () => ended('full'), onClosed: ended,
    });
    if (closed) { void room.close(); return; }
    seat = room;
    early.forEach((f) => f());
    seatsChanged(); sayMe();
    beat = setInterval(sayMe, beatMs * 2);
  }
  function stop() { closed = true; clearInterval(beat); members.clear(); }
  function ended(why: string) {
    if (closed) return;
    stop();
    goAlone('The team has ended. You can finish this bout: the computer plays for the others.');
    onEnd(why); onChange();
  }
  function leave() {
    if (closed) return;
    const room = host ?? seat;
    stop(); goAlone();
    quietly(room?.close());
    onChange();
  }
  /** After a reload, when the team is gone: back into my bout, with the computer playing for the others. */
  function restore(saved: SavedTeamBout) {
    const b = show(saved.setup, saved.log);
    goAlone();
    return b;
  }
  return team;
}
