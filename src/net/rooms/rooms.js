// Shared tool: Shared Library/tools/online-rooms (version 1, 2026-12-24). Change it there, then copy it to the games.
//
// Rooms with a code, seats and an "Open rooms" list. The host's page runs the real game; the other players send their
// moves to the host and show what the host sends back. This file knows nothing about any game's rules or screens and
// has no DOM or network code (the transport is passed in), so it can be tested in node. See README.md for how to use it.
//
// Seats: { name, kind: 'human' (the host) | 'remote' | 'bot' | 'empty', clientId }. Seat 0 is the host.

export const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';   // no I and O
export const CODE_LENGTH = 4;

export const lobbyChannel = (game, suffix = '') => (suffix ? `${game}-lobby-${suffix}` : `${game}-lobby`);
export const roomChannel = (game, code, suffix = '') => (suffix ? `${game}-room-${suffix}-${code}` : `${game}-room-${code}`);
const inboxChannel = (game, inbox) => `${game}-to-${inbox}`;

export function makeCode(taken = [], rng = Math.random) {
  for (;;) {
    let c = '';
    for (let i = 0; i < CODE_LENGTH; i++) c += CODE_LETTERS[Math.floor(rng() * CODE_LETTERS.length)];
    if (!taken.includes(c)) return c;
  }
}

export const cleanCode = (s) => String(s || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, CODE_LENGTH);
export const cleanName = (s, max = 14) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, max);

/** A long random id. It keeps a player's seat, and names the channel for messages to one player. */
export function newClientId() {
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(12));
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** The id that keeps your seat when you reload the page (one per browser tab). */
export function tabClientId(storageKey) {
  try {
    let id = sessionStorage.getItem(storageKey);
    if (!id) { id = newClientId(); sessionStorage.setItem(storageKey, id); }
    return id;
  } catch { return newClientId(); }
}

const quietly = (p) => Promise.resolve(p).catch((err) => console.warn('Online call failed', err));
const timer = (fn, ms) => { const t = setTimeout(fn, ms); if (t && t.unref) t.unref(); return t; };

function firstPresence(channel, ms) {
  return new Promise((resolve) => {
    let done = false;
    const finish = (l) => { if (!done) { done = true; resolve(l); } };
    channel.onPresence(finish);
    timer(() => finish([]), ms);
  });
}

/** Live list of a game's open rooms. onList gets [{ code, host, seats, taken, started, createdAt, ...lobbyInfo }]. */
export async function watchLobby({ transport, game, lobbySuffix = '', onList }) {
  const ch = await transport.openChannel(lobbyChannel(game, lobbySuffix), { presenceKey: `watch-${newClientId()}` });
  ch.onPresence((metas) => {
    const seen = new Set();
    onList(metas.filter((m) => m && m.v === 1 && m.code && !seen.has(m.code) && seen.add(m.code))
      .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0)));
  });
  return { close: () => ch.close() };
}

// ---------------------------------------------------------------------------------------------- host

/**
 * Opens a room.
 *   game        short id used in the channel names, e.g. 'hydraquest'
 *   seats       number of seats, the host's included
 *   defaultName (i) => name for a player who typed none;  botName (i) => name for a computer player
 *   lobbyInfo   () => extra fields for the open-rooms list
 *   messages    { event: (seatIndex, payload) => {} } moves from players who have a seat; anything else is ignored
 * Hooks:
 *   onSync()               somebody joined, left or came back, or the game started: send them the game's state here
 *   onChanged()            the same moments, after everything was sent: redraw the screen
 *   onLeft(i, seat)        a player left a started game; their seat is now a 'bot'
 *   onBack(i, seat)        that player returned and has the seat again
 */
export async function createRoomHost({
  transport, game, lobbySuffix = '', name, seats: seatCount, clientId = newClientId(),
  defaultName = (i) => `Player ${i + 1}`, botName = (i) => `${defaultName(i)} (bot)`, lobbyInfo = () => ({}), messages = {},
  onSync = () => {}, onChanged = () => {}, onLeft = () => {}, onBack = () => {}, graceMs = 20000, rng = Math.random,
}) {
  const emptySeat = () => ({ name: '', kind: 'empty', style: 'smart' });
  const botSeat = (i) => ({ name: botName(i), kind: 'bot', style: 'smart' });
  const seats = Array.from({ length: seatCount }, (_, i) => (i === 0
    ? { name: cleanName(name) || defaultName(0), kind: 'human', style: 'smart', clientId }
    : emptySeat()));
  const away = new Map();      // clientId -> timer that gives the seat away
  const inboxes = new Map();   // clientId -> { id, channel: Promise } for messages to that player only
  const createdAt = Date.now();
  let started = false, closed = false, lobby = null, room = null, code = '';

  const isPerson = (s) => s.kind === 'human' || s.kind === 'remote';
  const seatOf = (id) => seats.findIndex((s) => s.clientId === id);
  const send = (event, payload) => (room ? room.send(event, payload) : Promise.resolve(false));
  const view = () => seats.map((s) => ({ name: s.name, kind: s.kind === 'human' ? 'host' : s.kind, clientId: isPerson(s) ? s.clientId : undefined }));
  const lobbyMeta = () => ({ v: 1, code, host: seats[0].name, seats: seats.length, taken: seats.filter(isPerson).length, started, createdAt, ...lobbyInfo() });
  const updateLobby = () => (lobby && !closed ? quietly(lobby.track(lobbyMeta())) : null);
  const sendRoom = () => send('room', { code, seats: view(), started });
  const everyone = () => { sendRoom(); onSync(); updateLobby(); };

  function closeInbox(id) {
    const box = inboxes.get(id);
    inboxes.delete(id);
    box?.channel.then((ch) => ch?.close()).catch(() => {});
  }
  function openInbox(id, inbox) {
    if (typeof inbox !== 'string' || !/^[a-z0-9]{12,64}$/.test(inbox) || inboxes.get(id)?.id === inbox) return;
    closeInbox(id);
    inboxes.set(id, { id: inbox, channel: transport.openChannel(inboxChannel(game, inbox)).catch((err) => { console.warn('Could not reach a player', err); return null; }) });
  }

  function drop(i) {
    const s = seats[i];
    if (!s || s.kind !== 'remote') return;
    clearTimeout(away.get(s.clientId)); away.delete(s.clientId);
    closeInbox(s.clientId);
    if (!started) seats[i] = emptySeat();
    else { s.kind = 'bot'; onLeft(i, s); }
    everyone();
    onChanged();
  }

  const onHello = ({ clientId: id, name: nm, inbox } = {}) => {
    if (closed || !id || id === clientId) return;
    let i = seatOf(id);
    if (i >= 0) {
      const s = seats[i];
      clearTimeout(away.get(id)); away.delete(id);
      openInbox(id, inbox);
      if (s.kind === 'bot') { s.kind = 'remote'; onBack(i, s); }
    } else if (started) { send('full', { clientId: id, started: true }); return; }
    else {
      i = seats.findIndex((s) => s.kind === 'empty');
      if (i < 0) { send('full', { clientId: id }); return; }
      seats[i] = { name: cleanName(nm) || defaultName(i), kind: 'remote', style: 'smart', clientId: id };
      openInbox(id, inbox);
    }
    everyone();
    onChanged();
  };

  const onRoomPresence = (metas) => {
    if (closed) return;
    const here = new Set(metas.filter((m) => m && m.role === 'client').map((m) => m.clientId));
    seats.forEach((s) => {
      if (s.kind !== 'remote') return;
      if (here.has(s.clientId)) { clearTimeout(away.get(s.clientId)); away.delete(s.clientId); }
      else if (!away.has(s.clientId)) away.set(s.clientId, timer(() => drop(seatOf(s.clientId)), graceMs));
    });
  };

  const host = {
    role: 'host', clientId, seats, mySeat: 0,
    get code() { return code; },
    get started() { return started; },
    people: () => seats.filter(isPerson).length,
    isPerson: (i) => !!seats[i] && isPerson(seats[i]),
    view,

    /** The room's code while somebody can still join, otherwise null (for the portal's Join button). */
    openCode: () => (!closed && !started && seats.some((s) => s.kind === 'empty') ? code : null),

    /** To every player. Resolves to false when it couldn't be sent, for example because it is too big. */
    send,

    /** To one player only (they must have joined with inbox: true). Resolves to false when it couldn't be sent. */
    async sendTo(i, event, payload) {
      const box = inboxes.get(seats[i]?.clientId);
      const ch = box && await box.channel;
      return ch ? ch.send(event, payload) : false;
    },

    /** Refuses a player's move: that player's onError gets the text. */
    refuse: (i, error) => send('err', { clientId: seats[i]?.clientId, error }),

    /** Before the game starts: turn an empty seat into a computer player ('bot'), or back ('empty'). */
    setSeat(i, kind) {
      const s = seats[i];
      if (started || !s || i === 0 || (kind !== 'bot' && kind !== 'empty') || isPerson(s)) return;
      seats[i] = kind === 'bot' ? botSeat(i) : emptySeat();
      sendRoom(); updateLobby();
    },

    /** Starts the game: empty seats become computer players, then prepare() makes the game, then everyone gets it.
     *  Returns false (and does nothing) when fewer than two people are in the room. */
    start(prepare = () => {}) {
      if (started || closed || host.people() < 2) return false;
      seats.forEach((s, i) => { if (s.kind === 'empty') seats[i] = botSeat(i); });
      prepare();
      started = true;
      everyone();
      return true;
    },

    async close() {
      if (closed) return;
      closed = true;
      away.forEach((t) => clearTimeout(t)); away.clear();
      [...inboxes.keys()].forEach(closeInbox);
      try { await send('closed', {}); } catch { /* ignore */ }
      for (const ch of [lobby, room]) {
        try { await ch?.untrack(); } catch { /* ignore */ }
        try { await ch?.close(); } catch { /* ignore */ }
      }
    },
  };

  // open the channels (if a later step fails, close what is already open)
  try {
    lobby = await transport.openChannel(lobbyChannel(game, lobbySuffix), { presenceKey: clientId });
    const existing = (await firstPresence(lobby, 1500)).filter((m) => m && m.code).map((m) => m.code);
    code = makeCode(existing, rng);
    room = await transport.openChannel(roomChannel(game, code, lobbySuffix), { presenceKey: clientId });
    room.on('hello', onHello);
    room.on('bye', ({ clientId: id } = {}) => { const i = seatOf(id); if (i >= 0) drop(i); });
    for (const [event, fn] of Object.entries(messages)) {
      room.on(event, (payload) => {
        const i = seatOf(payload?.clientId);
        if (closed || i < 0 || seats[i].kind !== 'remote') { console.warn(`Ignored "${event}" from someone without a seat`); return; }
        fn(i, payload);
      });
    }
    room.onPresence(onRoomPresence);
    await room.track({ role: 'host', clientId });
    await lobby.track(lobbyMeta());
  } catch (err) {
    closed = true;
    try { await room?.close(); } catch { /* ignore */ }
    try { await lobby?.close(); } catch { /* ignore */ }
    throw err;
  }
  return host;
}

// ---------------------------------------------------------------------------------------------- the other players

/**
 * Joins a room by its code.
 *   messages   { event: (payload, client) => {} } what the host sends (to everyone or only to this player)
 *   inbox      true: this player can get messages of their own (the host's sendTo)
 *   onRoom(client)      the seats changed: client.roomSeats, client.mySeat, client.started
 *   onFull(started)     no free seat, or the game has already started
 *   onClosed(why)       'nohost' (no such room), 'closed' (the host ended it) or 'lost' (the host disappeared)
 *   onError(text)       the host refused this player's move
 */
export async function joinRoom({
  transport, game, code, clientId = newClientId(), name, lobbySuffix = '', messages = {}, inbox = false,
  onRoom = () => {}, onClosed = () => {}, onFull = () => {}, onError = () => {},
  helloRetryMs = 1500, helloGiveUpMs = 6000, hostGraceMs = 15000,
}) {
  let room = null, box = null, closed = false, joined = false, hostTimer = null, retry = null, giveUp = null, lastHello = 0;
  const inboxId = inbox ? newClientId() : undefined;

  const stopJoinTimers = () => { clearInterval(retry); clearTimeout(giveUp); retry = giveUp = null; };
  const shut = async (why) => {
    if (closed) return;
    closed = true; stopJoinTimers(); clearTimeout(hostTimer);
    try { await room?.untrack(); } catch { /* ignore */ }
    try { await room?.close(); } catch { /* ignore */ }
    try { await box?.close(); } catch { /* ignore */ }
    if (why) onClosed(why);
  };
  const hello = () => quietly(room.send('hello', { clientId, name, inbox: inboxId }));
  // Ask for our seat again (throttled): after a long dropout the host may have given it to a computer player.
  const rehello = () => {
    const now = Date.now();
    if (closed || now - lastHello < 1000) return;
    lastHello = now;
    quietly(room.track({ role: 'client', clientId, name }));
    hello();
  };
  const takeSeats = (seats) => {
    client.roomSeats = seats || [];
    client.mySeat = client.roomSeats.findIndex((s) => s.clientId === clientId);
    return client.mySeat >= 0;
  };

  const client = {
    role: 'client', code, clientId, mySeat: -1, roomSeats: [], started: false,
    get closed() { return closed; },
    openCode: () => (!closed && joined && !client.started && client.roomSeats.some((s) => s.kind === 'empty') ? code : null),
    /** Sends a move to the host. */
    send: (event, payload = {}) => room.send(event, { ...payload, clientId }),
    /** For a host message that carries the seats (host.view()): returns false, and asks for the seat back, when we lost it. */
    checkSeats(seats) {
      if (!takeSeats(seats)) { rehello(); return false; }
      joined = true; client.started = true; stopJoinTimers();
      return true;
    },
    async close() {
      if (!closed) { try { await room.send('bye', { clientId }); } catch { /* ignore */ } }
      await shut(null);
    },
  };

  try {
    const listen = (ch) => {
      for (const [event, fn] of Object.entries(messages)) ch.on(event, (payload) => { if (!closed && payload) fn(payload, client); });
    };
    if (inboxId) { box = await transport.openChannel(inboxChannel(game, inboxId)); listen(box); }
    room = await transport.openChannel(roomChannel(game, code, lobbySuffix), { presenceKey: clientId });
    listen(room);
    room.on('room', (m) => {
      if (closed || !m) return;
      if (!takeSeats(m.seats)) { if (joined) rehello(); return; }
      client.started = !!m.started; joined = true; stopJoinTimers();
      onRoom(client);
    });
    room.on('full', (m) => { if (m && m.clientId === clientId && !closed) { shut(null); onFull(!!m.started); } });
    room.on('err', (m) => { if (m && m.clientId === clientId && !closed) onError(m.error); });
    room.on('closed', () => { if (!closed) shut('closed'); });
    room.onPresence((metas) => {
      if (closed) return;
      if (metas.some((m) => m && m.role === 'host')) {
        if (hostTimer || (joined && client.mySeat < 0)) rehello();
        clearTimeout(hostTimer); hostTimer = null;
      } else if (!hostTimer) hostTimer = timer(() => shut('lost'), hostGraceMs);
    });
    await room.track({ role: 'client', clientId, name });
    hello();
  } catch (err) {
    closed = true;
    try { await room?.close(); } catch { /* ignore */ }
    try { await box?.close(); } catch { /* ignore */ }
    throw err;
  }
  if (!joined && !closed) {
    retry = setInterval(() => { if (!joined && !closed) hello(); }, helloRetryMs);
    if (retry.unref) retry.unref();
    giveUp = timer(() => { if (!joined) shut('nohost'); }, helloGiveUpMs);
  }
  return client;
}
