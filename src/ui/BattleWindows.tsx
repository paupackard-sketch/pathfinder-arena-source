// Retro message windows (white-bordered blue panels) and the pixel victory scene.
// Everything here is drawn in code: no image assets.
import { useEffect, useRef, useState } from 'react';
import { hpBarForViewer, hpForViewer, isConscious, isDead, type BattleState, type Combatant, type LogEntry, type Pop } from '../engine/combat';
import { SPRITES, palette } from './sprites';
import { attackRowY } from './lpcCompose';
import { summarizeTarget, type PopTone } from './popups';

// ---------------- frames: one per action, shown in sequence ----------------

export interface FrameLine { who: string; text: string; kind: PopTone | 'head' }
export interface Frame { key: string; who: string; team: string; what: string; lines: FrameLine[] }

const short = (s: string, n = 46) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/** A short name for the action an entry describes ("Longsword", "Bomb (ranged touch)", "Casts Sleep"). */
function actionLabel(e: LogEntry, c?: Combatant): string {
  const m0 = e.mech?.[0] ?? '';
  const head = m0.split(':')[0].trim();
  if (head && head.length <= 34 && !/^\s*↳/.test(head) && !/^Move/.test(head)) return head.replace(/^Pre-buff round -?\d+$/, 'Pre-buff');
  let t = e.text;
  if (c && t.startsWith(c.sb.name)) t = t.slice(c.sb.name.length).trim();
  t = t.replace(/^[—,\s]+/, '');
  return short(t.charAt(0).toUpperCase() + t.slice(1).split(/[.!—]/)[0], 40);
}

/** Groups pops by the action (log entry) that caused them, and summarizes hits per target ("2 Hits! 17 DMG"). */
export function buildFrames(st: BattleState, fromLog: number, afterPopId: number): Frame[] {
  const owners: number[] = [];
  st.log.forEach((e, i) => { if (e.kind === 'narration' && e.actor) owners.push(i); });
  const ownerOf = (at: number) => { let o = -1; for (const i of owners) { if (i <= at) o = i; else break; } return o; };
  const pops = (st.pops ?? []).filter((p) => p.id > afterPopId);
  const byOwner = new Map<number, Pop[]>();
  for (const p of pops) { const o = ownerOf(p.at); byOwner.set(o, [...(byOwner.get(o) ?? []), p]); }
  const frames: Frame[] = [];
  const name = (id: string) => st.combatants[id]?.sb.name ?? id;
  const summarize = (list: Pop[]): FrameLine[] => {
    const out: FrameLine[] = [];
    for (const t of [...new Set(list.map((p) => p.target))]) {
      // the action's own name is the frame's title already; an AoO gets its reason line instead (B2)
      for (const l of summarizeTarget(list.filter((p) => p.target === t && p.kind !== 'action' && p.kind !== 'aoo'))) out.push({ who: name(t), text: l.text, kind: l.tone });
    }
    return out;
  };
  for (let i = Math.max(0, fromLog); i < st.log.length; i++) {
    const e = st.log[i];
    if (!(e.kind === 'narration' && e.actor)) continue;
    const c = st.combatants[e.actor];
    const why = e.mech?.[0]?.startsWith('⚡') ? e.mech[0].replace(/^⚡ Attack of opportunity:\s*/, '') : '';
    frames.push({ key: `e${e.id}`, who: c?.sb.name ?? '', team: c?.team ?? '', what: actionLabel(e, c), lines: [...(why ? [{ who: '', text: why, kind: 'aoo' as const }] : []), ...summarize(byOwner.get(i) ?? [])] });
    byOwner.delete(i);
  }
  // Results without a new action (damage over time, an earlier action's late effects).
  for (const [o, list] of byOwner) {
    if (!list.length) continue;
    const t = st.combatants[list[0].target];
    frames.push({ key: `p${o}-${list[0].id}`, who: t?.sb.name ?? '', team: t?.team ?? '', what: '', lines: summarize(list) });
  }
  return frames;
}

/** Plays new frames one after another (about a second each), keeping the last one on screen. */
export function useFrameQueue(st: BattleState, msPerFrame: number, side?: string): Frame | null {
  const seen = useRef({ log: st.log.length, pop: st.popSeq ?? 0 });
  const [queue, setQueue] = useState<Frame[]>([]);
  const [shown, setShown] = useState<Frame | null>(() => {
    const first = st.combatants[st.order[0]];
    const humans = Object.values(st.combatants).filter((c) => c.controller === 'human');
    const mine = side ? first?.team === side : humans.length ? humans.some((h) => h.team === first?.team) : first?.team === 'A';
    return { key: 'open', who: '', team: first?.team ?? '', what: mine ? 'Chance to strike first' : 'Foes strike first', lines: first ? [{ who: first.sb.name, text: `acts first (initiative ${first.initiative})`, kind: 'info' }] : [] };
  });
  useEffect(() => {
    const fr = buildFrames(st, seen.current.log, seen.current.pop).filter((f) => f.lines.length || f.what);
    seen.current = { log: st.log.length, pop: st.popSeq ?? 0 };
    if (fr.length) setQueue((q) => [...q, ...fr].slice(-12));
  }, [st]);
  useEffect(() => {
    if (!queue.length) return;
    const [next, ...rest] = queue;
    setShown(next);
    const t = setTimeout(() => setQueue(rest), rest.length > 4 ? msPerFrame / 2 : msPerFrame);
    return () => clearTimeout(t);
  }, [queue, msPerFrame]);
  return shown;
}

const KIND_CLASS: Record<string, string> = { hits: 'mw-dmg', save: 'mw-heal', fail: 'mw-down', ineffective: 'mw-info', dmg: 'mw-dmg', crit: 'mw-crit', miss: 'mw-miss', heal: 'mw-heal', down: 'mw-down', status: 'mw-status', info: 'mw-info', aoo: 'mw-aoo', action: 'mw-info', head: '' };

/** B4: a segmented HP bar under a name in the message windows (green, then yellow, then red). */
function HpBar({ f }: { f: number }) {
  return <span className="mw-hpbar" aria-hidden><i className={f > 0.5 ? 'ok' : f > 0.25 ? 'mid' : 'low'} style={{ width: `${Math.max(0, Math.min(1, f)) * 100}%` }} /></span>;
}

export function MessageBar({ st, frame, side }: { st: BattleState; frame: Frame | null; /** Online: my side. */ side?: string }) {
  const humans = Object.values(st.combatants).filter((c) => c.controller === 'human' && !c.companionOf);
  const myTeam = side ?? humans[0]?.team ?? 'A';
  const all = Object.values(st.combatants).filter((c) => !(c.dormantUntilRound && st.round < c.dormantUntilRound));
  const foes = all.filter((c) => c.team !== myTeam);
  const party = all.filter((c) => c.team === myTeam);
  return (
    <div className="mw-bar" aria-live="polite">
      <div className="mw-window mw-foes">
        {foes.map((c) => <div key={c.id} className={`mw-name ${isConscious(c) ? '' : 'mw-out'}`}>{c.sb.name}{isDead(c) ? ' ☠' : !isConscious(c) ? ' ✕' : ''}<span className="mw-hp">{hpForViewer(st, c)}</span><HpBar f={hpBarForViewer(st, c)} /></div>)}
      </div>
      <div className="mw-window mw-msg">
        {frame && (
          <div key={frame.key} className="mw-frame">
            <div className="mw-head">
              {frame.who && <span className={`mw-actor team-${frame.team}`}>{frame.who}</span>}
              {frame.what && <span className="mw-what">{frame.what}</span>}
            </div>
            {frame.lines.slice(0, 4).map((l, i) => (
              <div key={i} className="mw-line" style={{ animationDelay: `${i * 0.18}s` }}>
                <span className="mw-target">{l.who}</span> <span className={KIND_CLASS[l.kind]}>{l.text}</span>
              </div>
            ))}
          </div>
        )}
      </div>
      <div className="mw-window mw-party">
        {party.map((c) => (
          <div key={c.id} className={`mw-name ${isConscious(c) ? '' : 'mw-out'}`}>
            {c.sb.name}<span className="mw-hp">HP {Math.max(c.hp, -99)}/{c.sb.hpMax}</span><HpBar f={hpBarForViewer(st, c)} />
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------------- end-of-bout summary for the log ----------------

export function boutSummary(st: BattleState): string[] {
  if (!st.over) return [];
  const pops = st.pops ?? [];
  const gl = Object.values(st.combatants).filter((c) => c.team !== 'beast' && c.sheet && !c.companionOf);
  const lines = [`🏁 ${st.over.reason} — ${st.round} round${st.round === 1 ? '' : 's'}.`];
  for (const c of gl) {
    const dealt = pops.filter((p) => p.by === c.id && p.kind === 'dmg').reduce((s, p) => s + (parseInt(p.text, 10) || 0), 0);
    const taken = pops.filter((p) => p.target === c.id && p.kind === 'dmg').reduce((s, p) => s + (parseInt(p.text, 10) || 0), 0);
    const hits = pops.filter((p) => p.by === c.id && p.kind === 'dmg').length;
    const crits = pops.filter((p) => p.by === c.id && p.kind === 'crit').length;
    const won = st.over.winner === c.team;
    const lvl = c.sheet!.level;
    const gold = lvl >= 6 ? (won ? 3000 : 1200) : (won ? 500 : 200) * lvl;
    lines.push(`${won ? '🏆' : st.over.winner ? '💀' : '🤝'} ${c.sb.name}: ${won ? 'Victory' : st.over.winner ? 'Defeat' : 'Draw'} · ${dealt} DMG dealt (${hits} hit${hits === 1 ? '' : 's'}${crits ? `, ${crits} critical` : ''}) · ${taken} DMG taken · reward +${won ? 1000 : 500} XP, +${gold.toLocaleString()} gp`);
  }
  return lines;
}

// ---------------- pixel victory scene (original 16×16 sprites, NES-style palette) ----------------

const KNIGHT = [
  '................',
  '......HHHH....W.',
  '.....HHHHHH...W.',
  '.....HSSSSH...W.',
  '.....SKSSKS...W.',
  '.....SSSSSS..GGG',
  '......SSSS....S.',
  '....BBBBBBBBBBS.',
  '...BBBBBBBBBB...',
  '...SBBBBBBBB....',
  '...S.BBYYBB.....',
  '.....BBBBBB.....',
  '.....LL..LL.....',
  '.....LL..LL.....',
  '....DDD..DDD....',
  '................',
];
const FONT: Record<string, string[]> = {
  V: ['10001', '10001', '10001', '10001', '01010', '01010', '00100'],
  I: ['11111', '00100', '00100', '00100', '00100', '00100', '11111'],
  C: ['01111', '10000', '10000', '10000', '10000', '10000', '01111'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  '!': ['00100', '00100', '00100', '00100', '00100', '00000', '00100'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
};
const NES = ['#fcfcfc', '#f8b800', '#f83800', '#00b800', '#3cbcfc', '#d800cc', '#fca044', '#58f898'];

/** The winner's LPC figure for the scene (user, 2026-12-21: "can the victory animation show the character too?"):
 *  `built` = a figure built from race and gear (has the cast pose), else a class sheet (walk + hurt only). */
export interface SceneFigure { url: string; built: boolean }

export function VictoryScene({ outcome, hue, kind = 'fighter', team = 'A', figure }: { outcome: 'victory' | 'defeat' | 'draw'; hue: number; kind?: string; team?: string; figure?: SceneFigure | null }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  useEffect(() => {
    setImg(null);
    if (!figure) return;
    const im = new Image();
    im.onload = () => setImg(im);
    im.src = figure.url;
  }, [figure?.url]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    const g = cv.getContext('2d'); if (!g) return;
    const W = 160, H = 90;
    let raf = 0, f = 0;
    const sparks: { x: number; y: number; vx: number; vy: number; life: number; c: string }[] = [];
    const pal = palette(hue, team);
    const rows = SPRITES[kind] ?? KNIGHT;
    const text = outcome === 'victory' ? 'VICTORY!' : outcome === 'defeat' ? 'DEFEAT' : 'DRAW';
    const px = (x: number, y: number, c: string, s = 1) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), s, s); };
    const draw = () => {
      f++;
      // sky + stars
      g.fillStyle = outcome === 'defeat' ? '#1c1c1c' : '#000c3c'; g.fillRect(0, 0, W, H);
      for (let i = 0; i < 26; i++) { const sx = (i * 53) % W, sy = (i * 29) % 52; if ((f + i * 7) % 40 > 6) px(sx, sy, '#fcfcfc'); }
      // arena sand + stands
      g.fillStyle = '#503000'; g.fillRect(0, 62, W, 2);
      g.fillStyle = outcome === 'defeat' ? '#505050' : '#c84c0c'; g.fillRect(0, 64, W, 26);
      for (let x = 0; x < W; x += 4) px(x + ((x / 4) % 2) * 2, 68 + ((x * 7) % 5) * 4, '#a83800');
      // hero: jumps for joy (victory), slumps (defeat)
      const jump = outcome === 'victory' ? Math.abs(Math.sin(f / 9)) * 10 : 0;
      const ox = W / 2 - 24, oy = 17 - jump + (outcome === 'defeat' ? 8 : 0);
      if (img) {
        // the LPC figure, feet on the sand (frame feet at about y 60): front-facing; at the top of each jump of a victory a
        // built figure throws up its arms (the cast pose); a defeat lies on the sand (last hurt frame)
        g.imageSmoothingEnabled = false;
        // a smaller jump than the old knight: the LPC figure is taller and would cover the title
        const hop = jump * 0.5, fx = Math.round(W / 2 - 32), fy = Math.round(64 - 58 - hop);
        const cheer = outcome === 'victory' && figure?.built && hop > 3;
        if (outcome === 'defeat') g.drawImage(img, 5 * 64, 4 * 64, 64, 64, fx, 64 - 60, 64, 64);
        else if (cheer) g.drawImage(img, 4 * 128, attackRowY('spellcast', true), 128, 128, fx - 32, fy - 32, 128, 128);
        else g.drawImage(img, 0, 2 * 64, 64, 64, fx, fy, 64, 64);
      } else rows.forEach((row, y) => [...row].forEach((ch, x) => {
        if (ch === '.') return;
        if (outcome === 'defeat' && ch === 'W') return;
        px(ox + x * 3, oy + y * 3, pal[ch] ?? '#fff', 3);
      }));
      // shadow
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(ox + 10, 63, 28 - jump, 2);
      // title (drawn over the hero, so the jumping hero never hides the word)
      const cw = 6, sc = 2, tw = text.length * cw * sc;
      [...text].forEach((ch, i) => {
        const gl = FONT[ch] ?? FONT[' '];
        const bob = outcome === 'victory' ? Math.round(Math.sin((f + i * 6) / 6) * 2) : 0;
        gl.forEach((row, y) => [...row].forEach((b, x) => { if (b === '1') { px((W - tw) / 2 + i * cw * sc + x * sc + 1, 9 + y * sc + bob + 1, '#000', sc); px((W - tw) / 2 + i * cw * sc + x * sc, 9 + y * sc + bob, outcome === 'defeat' ? '#bcbcbc' : NES[(i + Math.floor(f / 8)) % 3 === 0 ? 1 : 0], sc); } }));
      });
      // fireworks
      if (outcome === 'victory' && f % 24 === 1) {
        const cx = 20 + ((f * 37) % (W - 40)), cy = 14 + ((f * 13) % 26), c = NES[1 + ((f / 24) | 0) % (NES.length - 1)];
        for (let k = 0; k < 18; k++) { const a = (k / 18) * Math.PI * 2; sparks.push({ x: cx, y: cy, vx: Math.cos(a) * 0.9, vy: Math.sin(a) * 0.9, life: 26, c }); }
      }
      for (const s of sparks) { s.x += s.vx; s.y += s.vy; s.vy += 0.03; s.life--; if (s.life > 0 && s.life % 3 !== 0) px(s.x, s.y, s.c); }
      for (let i = sparks.length - 1; i >= 0; i--) if (sparks[i].life <= 0) sparks.splice(i, 1);
      raf = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [outcome, hue, kind, team, img, figure?.built]); // eslint-disable-line react-hooks/exhaustive-deps
  return <canvas ref={ref} width={160} height={90} className="pixel-scene" aria-label={`${outcome} scene`} />;
}
