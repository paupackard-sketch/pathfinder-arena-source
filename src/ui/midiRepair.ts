/**
 * Repairs the damaged MIDI files in "RPG music/", which strict parsers reject ("Expected 'MTrk'").
 *
 * - Each track chunk keeps its **declared** length when that length ends on an End-of-Track event (victory.mid has
 *   junk bytes after one track: they're dropped). Otherwise the chunk runs to the next "MTrk" marker.
 * - battle.mid lost a 0x0D byte before a 0x0A in four places (a CR/LF conversion), two in the trumpet track and two
 *   in the trombone track. Without them those two parts play garbled notes and a 12-minute phantom note. The
 *   offsets were found by trying every place a 0x0D could go back. Only one choice per track parses cleanly, puts
 *   every note on the beat grid and gives exactly the length the track header declares (4257 and 5175 bytes).
 *   See planning/HANDOFF.md, music.
 */
const isTag = (b: Uint8Array, i: number, tag: string) => tag.split('').every((ch, k) => b[i + k] === ch.charCodeAt(0));
const u32 = (b: Uint8Array, i: number) => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;

/** Known byte losses: per track index (0 = first MTrk), the body offsets where a 0x0D goes back in. */
const PATCHES: { signature: (b: Uint8Array) => boolean; tracks: Record<number, number[]> }[] = [
  { // battle.mid: 13 tracks, 480 ppq, 24 614 bytes; tracks 1 and 2 each 2 bytes short of their declared length
    signature: (b) => b.length === 24614 && b[11] === 13 && u32(b, 51) === 4257 && u32(b, 4314) === 5175,
    tracks: { 1: [880, 2829], 2: [1430, 3804] },
  },
];

export function repairMidi(input: Uint8Array): Uint8Array {
  if (!isTag(input, 0, 'MThd')) return input; // not a MIDI file
  const headerLen = u32(input, 4);
  const starts: number[] = [];
  for (let i = 8 + headerLen; i < input.length - 3; i++) if (isTag(input, i, 'MTrk')) starts.push(i);
  if (!starts.length) return input;
  const patch = PATCHES.find((p) => p.signature(input));
  const bodies = starts.map((s, k) => {
    const next = k + 1 < starts.length ? starts[k + 1] : input.length;
    let body = input.slice(s + 8, next);
    const fix = patch?.tracks[k];
    if (fix) {
      // put the lost 0x0D bytes back (offsets refer to the damaged body, applied from the end)
      for (const at of [...fix].sort((a, b) => b - a)) { const nb = new Uint8Array(body.length + 1); nb.set(body.slice(0, at)); nb[at] = 0x0d; nb.set(body.slice(at), at + 1); body = nb; }
      return body;
    }
    const declared = u32(input, s + 4);
    // trust the declared length when it ends exactly on End-of-Track (FF 2F 00)
    if (declared >= 3 && declared <= body.length && body[declared - 3] === 0xff && body[declared - 2] === 0x2f && body[declared - 1] === 0x00) return body.slice(0, declared);
    return body;
  });
  const out = new Uint8Array(8 + headerLen + bodies.reduce((n, b) => n + 8 + b.length, 0));
  out.set(input.slice(0, 8 + headerLen));
  let o = 8 + headerLen;
  for (const body of bodies) {
    out.set([0x4d, 0x54, 0x72, 0x6b, (body.length >>> 24) & 255, (body.length >>> 16) & 255, (body.length >>> 8) & 255, body.length & 255], o);
    out.set(body, o + 8);
    o += 8 + body.length;
  }
  out[10] = (bodies.length >> 8) & 255; out[11] = bodies.length & 255; // fix the declared track count
  return out;
}
