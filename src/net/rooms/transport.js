// Shared tool: Shared Library/tools/online-rooms (version 1, 2026-12-24). Change it there, then copy it to the games.
//
// Transports for online rooms. Both have the same small interface, so game logic can be tested without a network:
//   openChannel(name, { presenceKey }) -> Promise<{ send(event, payload), on(event, fn), track(meta), untrack(),
//                                                    onPresence(fn /* (list of metas) */), close() }>
//   send() resolves to true when the message went out and false when it didn't (it never throws).

/** Supabase's free plan refuses larger broadcast messages; this leaves room for the envelope around the payload. */
export const MAX_MESSAGE_BYTES = 250_000;

/** code: 'offline' (this device has no internet), 'unavailable' (Supabase can't be reached or is paused) or 'too-big'. */
export class OnlineError extends Error {
  constructor(code, message, details = {}) {
    super(message);
    this.name = 'OnlineError';
    this.code = code;
    Object.assign(this, details);
  }
}

/** A short text for players. Games in other languages can switch on error.code instead. */
export function onlineErrorText(err) {
  if (err?.code === 'offline') return 'You are not connected to the internet';
  if (err?.code === 'too-big') return 'This game has become too big to play online';
  return 'Online play is not available right now. Try again later';
}

export const messageBytes = (event, payload) =>
  new TextEncoder().encode(JSON.stringify({ event, payload: payload === undefined ? null : payload })).length;

const safe = (fn, arg) => { try { fn(arg); } catch (err) { console.error('Online handler failed', err); } };

/** Reports a message that is too big (console, plus onProblem when given). Returns true when it may be sent. */
function fits(event, payload, maxBytes, onProblem) {
  const bytes = messageBytes(event, payload);
  if (bytes <= maxBytes) return true;
  const err = new OnlineError('too-big', `Online message "${event}" is ${bytes} bytes; the limit is ${maxBytes}`, { event, bytes, maxBytes });
  console.error(err.message);
  if (onProblem) safe(onProblem, err);
  return false;
}

/** Realtime broadcast + presence through the supabase-js global (vendor/supabase.js).
 *  supabase-js keeps one channel per topic, so several openChannel() calls for the same name (the title screen's
 *  lobby list and a host's lobby entry) share one underlying channel; each call gets its own handlers. */
export function supabaseTransport(url, key, { maxBytes = MAX_MESSAGE_BYTES, onProblem } = {}) {
  let client = null;
  const shared = new Map();   // name -> { ch, handlers:Set<{event,fn}>, presFns:Set<fn>, refs, ready:Promise, subscribed }
  const getClient = () => {
    if (!client) {
      const lib = globalThis.supabase;
      if (!lib || !lib.createClient) throw new OnlineError('unavailable', 'The online library (vendor/supabase.js) is not loaded');
      client = lib.createClient(url, key, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
        realtime: { params: { eventsPerSecond: 20 } },
      });
    }
    return client;
  };
  const presenceList = (ch) => Object.values(ch.presenceState()).flat().map(({ phx_ref, phx_ref_prev, presence_ref, ...meta }) => meta);

  function connect(c, name, presenceKey, attempt) {
    const s = { ch: null, handlers: new Set(), presFns: new Set(), refs: 0, subscribed: false };
    const ch = c.channel(name, { config: { broadcast: { self: false }, presence: presenceKey ? { key: presenceKey } : {} } });
    s.ch = ch;
    ch.on('broadcast', { event: '*' }, (m) => { for (const h of s.handlers) if (h.event === m.event) safe(h.fn, m.payload); });
    ch.on('presence', { event: 'sync' }, () => { const l = presenceList(ch); for (const f of s.presFns) safe(f, l); });
    s.ready = new Promise((resolve, reject) => {
      ch.subscribe((status) => {
        if (status === 'SUBSCRIBED') { s.subscribed = true; resolve(); }
        else if (!s.subscribed && (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED')) {
          reject(globalThis.navigator?.onLine === false
            ? new OnlineError('offline', 'No internet connection')
            : new OnlineError('unavailable', `Could not connect to online play (${status})`));
        }
      });
    });
    shared.set(name, s);
    return s.ready.then(() => s, async (err) => {
      shared.delete(name);
      try { await c.removeChannel(ch); } catch { /* ignore */ }
      if (attempt >= 1) throw err;
      await new Promise((r) => setTimeout(r, 1000));   // the first connection after page load sometimes fails once
      return connect(c, name, presenceKey, attempt + 1);
    });
  }

  return {
    async openChannel(name, { presenceKey } = {}) {
      const c = getClient();
      const s = shared.has(name) ? await shared.get(name).ready.then(() => shared.get(name)) : await connect(c, name, presenceKey, 0);
      s.refs++;
      const mine = new Set(), myPres = new Set();
      let closed = false;
      return {
        async send(event, payload) {
          if (closed || !fits(event, payload, maxBytes, onProblem)) return false;
          try { return (await s.ch.send({ type: 'broadcast', event, payload })) === 'ok'; }
          catch (e) { console.warn('send failed', e); return false; }
        },
        on(event, fn) { const h = { event, fn }; mine.add(h); s.handlers.add(h); },
        track: (meta) => Promise.resolve(s.ch.track(meta)).catch((e) => console.warn('track failed', e)),
        untrack: () => Promise.resolve(s.ch.untrack()).catch((e) => console.warn('untrack failed', e)),
        onPresence(fn) { myPres.add(fn); s.presFns.add(fn); safe(fn, presenceList(s.ch)); },
        async close() {
          if (closed) return;
          closed = true;
          for (const h of mine) s.handlers.delete(h);
          for (const f of myPres) s.presFns.delete(f);
          if (--s.refs <= 0) { shared.delete(name); await c.removeChannel(s.ch); }
        },
      };
    },
  };
}

/** An in-memory bus with the same interface (for tests). Delivery is asynchronous, like a real network. */
export function memoryTransport({ maxBytes = MAX_MESSAGE_BYTES, onProblem } = {}) {
  const rooms = new Map();
  const defer = (fn) => queueMicrotask(fn);
  return {
    async openChannel(name) {
      if (!rooms.has(name)) rooms.set(name, new Set());
      const set = rooms.get(name);
      const me = { handlers: new Map(), presFns: [], meta: null, closed: false };
      set.add(me);
      const list = () => [...set].filter((c) => c.meta).map((c) => structuredClone(c.meta));
      const notify = () => defer(() => { for (const c of set) if (!c.closed) c.presFns.forEach((f) => safe(f, list())); });
      return {
        send(event, payload) {
          if (me.closed || !fits(event, payload, maxBytes, onProblem)) return Promise.resolve(false);
          const copy = JSON.parse(JSON.stringify(payload === undefined ? null : payload));
          defer(() => { for (const c of set) if (c !== me && !c.closed) (c.handlers.get(event) || []).forEach((f) => safe(f, structuredClone(copy))); });
          return Promise.resolve(true);
        },
        on(event, fn) { if (!me.handlers.has(event)) me.handlers.set(event, []); me.handlers.get(event).push(fn); },
        async track(meta) { me.meta = structuredClone(meta); notify(); },
        async untrack() { me.meta = null; notify(); },
        onPresence(fn) { me.presFns.push(fn); defer(() => { if (!me.closed) safe(fn, list()); }); },
        async close() { me.closed = true; me.meta = null; set.delete(me); notify(); },
      };
    },
  };
}
