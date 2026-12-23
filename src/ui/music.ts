// MIDI music from the user's "RPG music" folder, played through a small General MIDI
// synthesizer built on WebAudio (browsers can't play .mid files natively).
import { Midi } from '@tonejs/midi';
import { MUTE_MUSIC, audioNodes, startMusic as startGenerative, stopMusic as stopGenerative } from './audio';
import { repairMidi } from './midiRepair';

const urls = import.meta.glob('../../RPG music/*.mid', { query: '?url', import: 'default', eager: true }) as Record<string, string>;
export const TRACKS: Record<string, string> = Object.fromEntries(
  Object.entries(urls).map(([p, u]) => [p.split('/').pop()!.replace(/\.mid$/i, ''), u]),
);

// Recordings of the same MIDI files (tools/render-music.mjs: FluidSynth + GeneralUser GS). Same notes, real
// instrument samples, played as one buffer so the game's work can't make them crackle. The MIDI synth below is the
// fallback when a recording is missing or can't be decoded.
const oggUrls = import.meta.glob('../../assets/music/*.ogg', { query: '?url', import: 'default', eager: true }) as Record<string, string>;
const RECORDED: Record<string, string> = Object.fromEntries(
  Object.entries(oggUrls).map(([p, u]) => [p.split('/').pop()!.replace(/\.ogg$/i, ''), u]),
);
type RecInfo = { loop: number; length: number };
const RECINFO = (Object.values(import.meta.glob('../../assets/music/music.json', { import: 'default', eager: true }))[0] ?? {}) as Record<string, RecInfo>;
/** The recordings are levelled to about –21 dB RMS; this matches them to the music volume of the old synth. */
const RECORDED_GAIN = 1.6;
const recCache = new Map<string, Promise<AudioBuffer | null>>();

/** Fold the tail (reverb and releases after the end) back onto the start, so a looping buffer has no seam. */
export function foldLoop(channels: Float32Array[], loopSamples: number): Float32Array[] {
  return channels.map((src) => {
    const out = new Float32Array(Math.min(loopSamples, src.length));
    out.set(src.subarray(0, out.length));
    for (let i = loopSamples; i < src.length; i++) out[(i - loopSamples) % out.length] += src[i];
    return out;
  });
}

function recording(ctx: AudioContext, name: string, loop: boolean): Promise<AudioBuffer | null> {
  const key = `${name}:${loop}`;
  if (!recCache.has(key)) {
    recCache.set(key, (async () => {
      const url = RECORDED[name];
      if (!url) return null;
      try {
        const raw = await ctx.decodeAudioData(await (await fetch(url)).arrayBuffer());
        const info = RECINFO[name];
        if (!loop || !info) return raw;
        const chans = foldLoop(Array.from({ length: raw.numberOfChannels }, (_, c) => raw.getChannelData(c)), Math.round(info.loop * raw.sampleRate));
        const buf = ctx.createBuffer(chans.length, chans[0].length, raw.sampleRate);
        chans.forEach((d, c) => buf.copyToChannel(d, c));
        return buf;
      } catch (e) { console.warn(`recording ${name} failed, using the MIDI synth`, e); return null; }
    })());
  }
  return recCache.get(key)!;
}

export type Mood = 'menu' | 'setup' | 'hub' | 'battle' | 'victory' | 'defeat';

/** Which track plays where. Arenas from later phases are mapped already. */
export const ARENA_TRACK: Record<string, string> = {
  colosseum: 'battle',
  tiny: 'castle', // caged room at the bottom of a tower
  medium_rare: 'dungeon', // indoor worked-stone hall
  wide_enough: 'dungeon', // the same kind of hall, wider
  au_natural: 'prologue', // open-air ruins
  // planned arenas
  cavern: '1cave', deathly_hollows: 'eviltemple', water_hazards: 'underwaterpalace', treetops: 'elfland',
  castle: '1castle', pit_o_blades: 'volcano', campsite: 'cave', siberia: 'floatingcastle', edgeless: 'airship',
};
const MOOD_TRACK: Record<Exclude<Mood, 'battle'>, string> = { menu: 'menu', setup: 'shop', hub: 'town', victory: 'victory', defeat: 'gameover' };
// hub = the walkable colosseum grounds (HUB_PLAN H4). Reserved for the campaign: prologue/prelude (intro), epilogue (finale), ship.

export const trackLabel = (name: string) => name.replace(/^1/, '').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^\w/, (c) => c.toUpperCase());

interface NoteEv { t: number; d: number; midi: number; v: number; prog: number; drum: boolean }
const cache = new Map<string, { events: NoteEv[]; duration: number }>();

let timer: number | null = null;
let playing: string | null = null;
let liveNodes: AudioScheduledSourceNode[] = [];

async function load(name: string) {
  if (cache.has(name)) return cache.get(name)!;
  const url = TRACKS[name];
  if (!url) throw new Error(`No track ${name}`);
  const buf = new Uint8Array(await (await fetch(url)).arrayBuffer());
  const midi = new Midi(repairMidi(buf));
  const events: NoteEv[] = [];
  for (const tr of midi.tracks) {
    const drum = tr.channel === 9 || tr.instrument.percussion;
    for (const n of tr.notes) events.push({ t: n.time, d: Math.min(n.duration, 4), midi: n.midi, v: n.velocity, prog: tr.instrument.number, drum });
  }
  events.sort((a, b) => a.t - b.t);
  const data = { events, duration: midi.duration };
  cache.set(name, data);
  return data;
}

export async function playTrack(name: string, loop = true) {
  if (MUTE_MUSIC) return; // dev server (VITE_MUTE_MUSIC=1): no music at all
  if (playing === name) return;
  stopMusicAll();
  playing = name;
  // 1) the recording, looped sample-accurately with no pause
  const nodes = audioNodes();
  if (nodes && RECORDED[name]) {
    const buf = await recording(nodes.ctx, name, loop);
    if (playing !== name) return; // changed while loading
    if (buf) {
      trackBus = nodes.ctx.createGain();
      trackBus.gain.value = RECORDED_GAIN;
      trackBus.connect(nodes.music);
      const src = nodes.ctx.createBufferSource();
      src.buffer = buf; src.loop = loop;
      src.connect(trackBus);
      src.start(nodes.ctx.currentTime + 0.05);
      (src as unknown as { _end: number })._end = Infinity;
      liveNodes.push(src);
      return;
    }
  }
  // 2) fallback: the live MIDI synth
  let data;
  try { data = await load(name); } catch (e) { console.warn('music load failed, using generative music', e); startGenerative(); return; }
  if (playing !== name) return; // changed while loading
  const a = audioNodes();
  if (!a) return;
  const { ctx } = a;
  trackBus = ctx.createGain();
  trackBus.connect(a.music);
  let base = ctx.currentTime + 0.2;
  let i = 0;
  // The scheduler shares the main thread with the game and AI. Look well ahead (the AI can block it for a moment) and
  // drop notes that are already late instead of firing a burst of them at once (that burst is the "static").
  const LOOKAHEAD = 1.5;
  const tick = () => {
    const now = ctx.currentTime;
    while (i < data.events.length && base + data.events[i].t < now + LOOKAHEAD) {
      const e = data.events[i++];
      const at = base + e.t;
      if (at < now - 0.03) continue; // too late: skip it
      const t = Math.max(now + 0.01, at);
      const active = liveNodes.filter((n) => (n as unknown as { _end: number })._end > t).length;
      if (active > MAX_VOICES && (e.drum || e.v < 0.6)) continue; // polyphony cap: keep the loud melodic notes
      if (e.drum) drum(t, e.midi, e.v); else voice(t, e.d, e.midi, e.v, e.prog);
    }
    if (i >= data.events.length) {
      if (!loop) { stopTimer(); return; }
      base += data.duration; // no pause between loops (the user asked for seamless loops)
      i = 0;
      // Far behind (the tab was in the background): restart the loop from now rather than racing through it.
      if (base + data.duration < now) base = now + 0.2;
    }
    liveNodes = liveNodes.filter((n) => (n as unknown as { _end: number })._end > now);
  };
  tick();
  timer = window.setInterval(tick, 100);
}

const MAX_VOICES = 40;

function stopTimer() {
  if (timer !== null) { clearInterval(timer); timer = null; }
}

export function stopMusicAll() {
  stopTimer();
  stopGenerative();
  playing = null;
  const a = audioNodes();
  const now = a ? a.ctx.currentTime : 0;
  // Fade the old track out over ~0.15 s, then stop its notes (an instant cut clicks).
  if (trackBus && a) { trackBus.gain.setTargetAtTime(0, now, 0.04); const old = trackBus; setTimeout(() => { try { old.disconnect(); } catch { /* gone */ } }, 600); }
  trackBus = null;
  for (const n of liveNodes) { try { n.stop(now + 0.3); } catch { /* already stopped */ } }
  liveNodes = [];
}

let trackBus: GainNode | null = null;

export function playMood(mood: Mood, arenaId?: string, override?: string) {
  if (MUTE_MUSIC) return;
  const name = override && override !== 'auto' && TRACKS[override] ? override
    : mood === 'battle' ? ARENA_TRACK[arenaId ?? ''] ?? 'battle'
    : MOOD_TRACK[mood];
  void playTrack(name, mood !== 'victory' && mood !== 'defeat');
}

export const nowPlaying = () => playing;

// ---------------- synth ----------------

const freq = (m: number) => 440 * 2 ** ((m - 69) / 12);

interface Patch { type: OscillatorType; a: number; dec: number; sus: number; rel: number; cutoff: number; gain: number; detune?: number }
function patch(prog: number): Patch {
  const fam = Math.floor(prog / 8);
  switch (fam) {
    case 0: return { type: 'triangle', a: 0.005, dec: 0.6, sus: 0.25, rel: 0.3, cutoff: 4000, gain: 0.5 }; // piano
    case 1: return { type: 'sine', a: 0.002, dec: 0.9, sus: 0.05, rel: 0.6, cutoff: 6000, gain: 0.45 }; // chromatic perc / bells
    case 2: return { type: 'square', a: 0.02, dec: 0.1, sus: 0.8, rel: 0.15, cutoff: 1800, gain: 0.22 }; // organ
    case 3: return { type: 'sawtooth', a: 0.004, dec: 0.35, sus: 0.15, rel: 0.2, cutoff: 2200, gain: 0.3 }; // guitar
    case 4: return { type: 'triangle', a: 0.005, dec: 0.3, sus: 0.6, rel: 0.12, cutoff: 900, gain: 0.7 }; // bass
    case 5: return { type: 'sawtooth', a: 0.09, dec: 0.2, sus: 0.75, rel: 0.4, cutoff: 1600, gain: 0.2, detune: 6 }; // strings
    case 6: return { type: 'sawtooth', a: 0.12, dec: 0.2, sus: 0.8, rel: 0.5, cutoff: 1400, gain: 0.2, detune: 8 }; // ensemble/choir
    case 7: return { type: 'sawtooth', a: 0.03, dec: 0.2, sus: 0.7, rel: 0.15, cutoff: 2000, gain: 0.25 }; // brass
    case 8: return { type: 'square', a: 0.03, dec: 0.2, sus: 0.7, rel: 0.15, cutoff: 2400, gain: 0.18 }; // reed
    case 9: return { type: 'sine', a: 0.04, dec: 0.2, sus: 0.8, rel: 0.2, cutoff: 5000, gain: 0.4 }; // pipe/flute
    case 10: return { type: 'square', a: 0.01, dec: 0.2, sus: 0.7, rel: 0.15, cutoff: 3000, gain: 0.18 }; // synth lead
    case 11: return { type: 'sawtooth', a: 0.3, dec: 0.3, sus: 0.8, rel: 0.8, cutoff: 1200, gain: 0.15, detune: 10 }; // pad
    case 13: return { type: 'triangle', a: 0.003, dec: 0.4, sus: 0.1, rel: 0.3, cutoff: 3000, gain: 0.4 }; // ethnic plucks
    default: return { type: 'triangle', a: 0.01, dec: 0.3, sus: 0.5, rel: 0.2, cutoff: 3000, gain: 0.3 };
  }
}

function voice(t: number, dur: number, midi: number, vel: number, prog: number) {
  const a = audioNodes();
  if (!a) return;
  const { ctx } = a;
  const music = trackBus ?? a.music;
  const p = patch(prog);
  const peak = p.gain * (0.25 + vel * 0.75) * 0.3;
  const end = t + Math.max(0.05, dur) + p.rel;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + Math.max(0.006, p.a)); // ≥ 6 ms attack: no click at note start
  g.gain.exponentialRampToValueAtTime(Math.max(0.0001, peak * p.sus), t + p.a + p.dec);
  g.gain.setValueAtTime(Math.max(0.0001, peak * p.sus), t + Math.max(p.a + p.dec, dur));
  g.gain.exponentialRampToValueAtTime(0.0001, end);
  const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = p.cutoff;
  g.connect(f).connect(music);
  const oscs = p.detune ? [-p.detune, p.detune] : [0];
  for (const d of oscs) {
    const o = ctx.createOscillator();
    o.type = p.type; o.frequency.value = freq(midi); o.detune.value = d;
    o.connect(g); o.start(t); o.stop(end + 0.05);
    (o as unknown as { _end: number })._end = end;
    liveNodes.push(o);
  }
}

function drum(t: number, note: number, vel: number) {
  const a = audioNodes();
  if (!a) return;
  const { ctx, noise } = a;
  const music = trackBus ?? a.music;
  const v = (0.3 + vel * 0.7) * 0.3;
  const env = (dur: number, peak: number) => {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(music); return g;
  };
  const noiseHit = (dur: number, type: BiquadFilterType, f: number, peak: number) => {
    const s = ctx.createBufferSource(); s.buffer = noise;
    const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f;
    s.connect(fl).connect(env(dur, peak)); s.start(t, Math.random()); s.stop(t + dur + 0.02);
    (s as unknown as { _end: number })._end = t + dur; liveNodes.push(s);
  };
  const thump = (dur: number, f0: number, f1: number, peak: number) => {
    const o = ctx.createOscillator(); o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    o.connect(env(dur, peak)); o.start(t); o.stop(t + dur + 0.02);
    (o as unknown as { _end: number })._end = t + dur; liveNodes.push(o);
  };
  if (note === 35 || note === 36) thump(0.25, 140, 45, v * 1.6);
  else if (note === 38 || note === 40 || note === 37) { noiseHit(0.16, 'bandpass', 1800, v); thump(0.08, 220, 160, v * 0.6); }
  else if (note === 42 || note === 44 || note === 46) noiseHit(note === 46 ? 0.25 : 0.05, 'highpass', 7000, v * 0.5);
  else if (note === 49 || note === 57 || note === 52 || note === 55) noiseHit(1.0, 'highpass', 5000, v * 0.45);
  else if (note === 51 || note === 59 || note === 53) noiseHit(0.3, 'highpass', 8000, v * 0.3);
  else if (note >= 41 && note <= 50) thump(0.3, 60 + (note - 41) * 18, 50 + (note - 41) * 12, v);
  else noiseHit(0.08, 'bandpass', 3000, v * 0.4);
}
