// Shared tool: Shared Library/tools/online-rooms (version 1, 2026-12-24). Change it there, then copy it to the games.
//
// Talks to the Packard Fun Games page around the game: the player's nickname comes in, and the code of an open room
// goes out so friends get a Join button. The game must also work without it (opened in its own tab, or no answer).
//
//   page address  ?room=ABCD                                 the portal's Join button opened this room
//   game → portal { type: 'portal:hello' }                   once, when the game loads
//   portal → game { type: 'portal:player', nickname, avatar } nickname is null for guests
//   game → portal { type: 'portal:room', room: 'ABCD' }      a room friends can join; room: null when there is none

/** The room the portal's Join button asked for, or ''. */
export function roomFromAddress(search = globalThis.location?.search ?? '') {
  const code = (new URLSearchParams(search).get('room') || '').toUpperCase();
  return /^[A-Z0-9]{3,8}$/.test(code) ? code : '';
}

export function connectPortal({ onPlayer = () => {}, win = globalThis } = {}) {
  const inPortal = !!win.parent && win.parent !== win;
  const post = (message) => { if (inPortal) win.parent.postMessage(message, win.location.origin); };
  let reported = null, answered = false, waiting = [];
  const link = { nickname: null };
  const answer = () => { answered = true; waiting.forEach((f) => f(link.nickname)); waiting = []; };

  /** The nickname, once the portal has answered or after ms at the latest (null when there is none). */
  link.whenNickname = (ms = 2500) => new Promise((resolve) => {
    if (answered || !inPortal) { resolve(link.nickname); return; }
    waiting.push(resolve);
    setTimeout(() => resolve(link.nickname), ms);
  });

  /** Call as often as you like, for example on every redraw: only changes are sent. */
  link.setRoom = (code) => {
    const next = code || null;
    if (next === reported) return;
    reported = next;
    post({ type: 'portal:room', room: next });
  };

  if (inPortal) {
    win.addEventListener('message', (e) => {
      if (e.origin !== win.location.origin || e.source !== win.parent || e.data?.type !== 'portal:player') return;
      link.nickname = typeof e.data.nickname === 'string' ? e.data.nickname.trim().slice(0, 24) || null : null;
      answer();
      onPlayer({ nickname: link.nickname, avatar: typeof e.data.avatar === 'string' ? e.data.avatar : null });
    });
    post({ type: 'portal:hello' });
  }
  return link;
}
