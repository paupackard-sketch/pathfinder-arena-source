// All sound is synthesized with WebAudio: no external assets, no licensing questions.
// Real recorded SFX / music can replace these later behind the same API.
import type { Sfx } from '../engine/combat';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let sfxGain: GainNode | null = null;
let musicGain: GainNode | null = null;
let musicTimer: number | null = null;
let noiseBuf: AudioBuffer | null = null;

function ensure(): AudioContext | null {
  if (ctx) return ctx;
  try {
    ctx = new AudioContext();
    // Master → limiter → speakers, so loud moments compress instead of clipping (clipping sounds like static).
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -6; limiter.knee.value = 4; limiter.ratio.value = 12; limiter.attack.value = 0.002; limiter.release.value = 0.2;
    limiter.connect(ctx.destination);
    master = ctx.createGain(); master.gain.value = SILENT ? 0 : 0.85; master.connect(limiter);
    sfxGain = ctx.createGain(); sfxGain.gain.value = 0.7; sfxGain.connect(master);
    // The music bus gets its own gentle compressor (dense MIDI chords stack up many voices).
    const musicComp = ctx.createDynamicsCompressor();
    musicComp.threshold.value = -20; musicComp.knee.value = 10; musicComp.ratio.value = 4; musicComp.attack.value = 0.01; musicComp.release.value = 0.3;
    musicComp.connect(master);
    musicGain = ctx.createGain(); musicGain.gain.value = MUTE_MUSIC ? 0 : 0.25; musicGain.connect(musicComp);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  } catch { ctx = null; }
  return ctx;
}

/** Browsers keep sound paused until the player clicks, taps or presses a key: called on each of those until it runs. */
export function resumeAudio() {
  const c = ensure();
  if (c && c.state === 'suspended') void c.resume();
}

/** Shared nodes for the MIDI music player. */
export function audioNodes(): { ctx: AudioContext; music: GainNode; noise: AudioBuffer } | null {
  const c = ensure();
  if (!c || !musicGain || !noiseBuf) return null;
  if (c.state === 'suspended') void c.resume();
  return { ctx: c, music: musicGain, noise: noiseBuf };
}

/** Silent mode for agent testing (user's rule: no music or sound out loud while Claude tests). Everything is silent when
 *  - VITE_MUTE_MUSIC=1 is set (in .env.development.local, so the dev server is always silent), or
 *  - the page runs on port 4174 (the agents' production preview, `arena-preview` in .claude/launch.json), or
 *  - the URL has ?mute (remembered for the rest of the tab session).
 *  The user's own play (Play Pathfinder Arena.bat on port 4173, and the portal) is never affected. */
function silentMode(): boolean {
  if (import.meta.env?.VITE_MUTE_MUSIC === '1') return true;
  try {
    if (typeof location === 'undefined') return false;
    if (location.port === '4174') return true;
    if (new URLSearchParams(location.search).has('mute')) sessionStorage.setItem('pfarena.mute', '1');
    return sessionStorage.getItem('pfarena.mute') === '1';
  } catch { return false; }
}
export const SILENT = silentMode();
/** Kept for the music player's early returns: no music at all in silent mode. */
export const MUTE_MUSIC = SILENT;

export function setVolumes(sfx: number, music: number) {
  ensure();
  if (sfxGain) sfxGain.gain.value = sfx;
  if (musicGain) musicGain.gain.value = MUTE_MUSIC ? 0 : music * 0.35;
}

function noise(t: number, dur: number, f: number, q: number, gain: number, type: BiquadFilterType = 'bandpass', sweepTo?: number) {
  if (!ctx || !noiseBuf || !sfxGain) return;
  const src = ctx.createBufferSource(); src.buffer = noiseBuf;
  const filt = ctx.createBiquadFilter(); filt.type = type; filt.frequency.setValueAtTime(f, t); filt.Q.value = q;
  if (sweepTo) filt.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(filt).connect(g).connect(sfxGain);
  src.start(t, Math.random()); src.stop(t + dur + 0.05);
}

function tone(t: number, dur: number, freq: number, type: OscillatorType, gain: number, out?: AudioNode, slideTo?: number) {
  if (!ctx) return;
  const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(out ?? sfxGain!);
  o.start(t); o.stop(t + dur + 0.05);
}

export function playSfx(s: Sfx) {
  if (SILENT) return;
  const c = ensure();
  if (!c) return;
  if (c.state === 'suspended') void c.resume();
  const t = c.currentTime + 0.01;
  switch (s) {
    case 'swing': noise(t, 0.25, 900, 1.2, 0.5, 'bandpass', 2400); break;
    case 'miss': noise(t, 0.3, 1500, 2, 0.35, 'bandpass', 500); break;
    case 'hit': noise(t, 0.12, 900, 0.8, 0.6, 'bandpass', 2000); tone(t, 0.18, 120, 'sine', 0.7, undefined, 50); noise(t + 0.02, 0.15, 300, 1, 0.5, 'lowpass'); break;
    case 'crit': noise(t, 0.12, 1200, 0.8, 0.7, 'bandpass', 3000); tone(t, 0.3, 140, 'sine', 0.9, undefined, 40); tone(t + 0.05, 0.4, 1760, 'triangle', 0.15); noise(t + 0.1, 0.9, 700, 0.6, 0.25, 'bandpass', 400); break;
    case 'down': tone(t, 0.6, 90, 'sine', 0.8, undefined, 35); noise(t, 0.5, 250, 0.7, 0.5, 'lowpass'); noise(t + 0.15, 1.6, 600, 0.5, 0.3, 'bandpass', 900); break;
    case 'crowd': noise(t, 2.2, 700, 0.4, 0.28, 'bandpass', 1100); noise(t + 0.2, 1.8, 1300, 0.6, 0.15, 'bandpass', 900); break;
    case 'step': noise(t, 0.08, 400, 1, 0.25, 'lowpass'); noise(t + 0.16, 0.08, 380, 1, 0.2, 'lowpass'); break;
    case 'trip': tone(t, 0.25, 160, 'sine', 0.6, undefined, 60); noise(t, 0.3, 300, 0.8, 0.45, 'lowpass'); break;
    case 'shield': tone(t, 0.5, 520, 'triangle', 0.2); tone(t, 0.5, 780, 'triangle', 0.12); break;
    case 'roar': noise(t, 1.4, 220, 3, 0.8, 'bandpass', 120); tone(t, 1.2, 95, 'sawtooth', 0.15, undefined, 70); break;
    case 'gate': tone(t, 1.0, 55, 'sawtooth', 0.12, undefined, 45); noise(t, 1.2, 180, 2, 0.35, 'bandpass', 120); break;
    case 'victory': {
      const notes = [293.66, 349.23, 440, 587.33];
      notes.forEach((f, i) => tone(t + i * 0.16, 0.6, f, 'triangle', 0.25));
      tone(t + 0.7, 1.4, 587.33, 'triangle', 0.25); tone(t + 0.7, 1.4, 440, 'triangle', 0.18);
      noise(t, 2.5, 800, 0.4, 0.3, 'bandpass', 1200);
      break;
    }
  }
}

/** Generative "dungeon arena" music: low drone, war-drum heartbeat, sparse D-minor plucks. */
export function startMusic() {
  if (MUTE_MUSIC) return; // dev server: never start the generative music
  const c = ensure();
  if (!c || !musicGain || musicTimer !== null) return;
  if (c.state === 'suspended') void c.resume();
  const drone = (f: number) => {
    const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f;
    const filt = c.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = 180;
    const g = c.createGain(); g.gain.value = 0.18;
    o.connect(filt).connect(g).connect(musicGain!); o.start();
    return o;
  };
  const drones = [drone(73.42), drone(73.9), drone(110)];
  const scale = [293.66, 349.23, 392, 440, 523.25, 587.33, 220, 261.63];
  let beat = 0;
  musicTimer = window.setInterval(() => {
    const t = c.currentTime + 0.05;
    if (beat % 4 === 0 || beat % 8 === 3) {
      tone(t, 0.35, 70, 'sine', 0.5, musicGain!, 38);
      noise(t, 0.2, 140, 1, 0.25, 'lowpass');
    }
    if (Math.random() < 0.45) {
      const f = scale[Math.floor(Math.random() * scale.length)];
      tone(t, 1.6, f, 'triangle', 0.08, musicGain!);
      if (Math.random() < 0.3) tone(t + 0.3, 1.4, f * 1.5, 'triangle', 0.05, musicGain!);
    }
    beat++;
  }, 520);
  (startMusic as any)._drones = drones;
}

export function stopMusic() {
  if (musicTimer !== null) { clearInterval(musicTimer); musicTimer = null; }
  const d: OscillatorNode[] | undefined = (startMusic as any)._drones;
  d?.forEach((o) => { try { o.stop(); } catch { /* already stopped */ } });
  (startMusic as any)._drones = undefined;
}
