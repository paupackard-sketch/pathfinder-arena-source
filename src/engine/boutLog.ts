// Bout logs as plain text (2026-12-17, user: "add some kind of background log to the game you check while we test
// things and iterate… it will be useful for running tests and simulations too"). Pure: the game keeps the last bouts'
// logs in the browser (ui/boutLog.ts), a local server writes them to logs/ (tools/log-plugin.ts), and the
// simulator writes its own (tools/sim.ts). Everything a reviewer needs is in the text: who fought, every line with its
// dice, and how it ended.
import { ARENAS, squareLabel } from './data/arenas';
import type { BattleState, Combatant } from './combat';

export interface BoutLogMeta {
  /** What kind of bout: campaign, sandbox, family, practice, simulation… */
  kind?: string;
  /** A short title ("Bram the Mighty vs Kessa Ironbrand"); made from the fighters when left out. */
  title?: string;
  /** When it was played (ISO); now when left out. */
  when?: string;
  /** Extra lines for the header (difficulty, offer, simulation settings). */
  notes?: string[];
}

const effectsOf = (c: Combatant) =>
  c.effects.map((e) => `${e.name}${Number.isFinite(e.rounds) ? ` (${e.rounds} rd)` : ''}`).join(', ');

function fighterLine(st: BattleState, c: Combatant): string {
  const arena = ARENAS[st.arenaId];
  const weapons = c.sb.weapons.map((w) => w.name).join(', ') || c.sb.naturals.map((w) => w.name).join(', ') || '—';
  const fx = effectsOf(c);
  return [
    `- **${c.sb.name}** (team ${c.team}, ${c.controller === 'human' ? 'player' : `AI ${c.ai}`}): ${c.sb.summary}, ${c.sb.size}, speed ${c.sb.speed} ft`,
    `  HP ${c.hp}/${c.sb.hpMax} · base AC ${c.sb.ac.base} · weapons: ${weapons} · at ${arena ? squareLabel(arena, c.pos) : `${c.pos.x},${c.pos.y}`}`,
    fx ? `  effects: ${fx}` : '',
  ].filter(Boolean).join('\n');
}

/** A default title: the two sides' names. */
export function boutTitle(st: BattleState): string {
  const side = (t: string) => Object.values(st.combatants).filter((c) => c.team === t && !c.companionOf).map((c) => c.sb.name).join(' & ');
  return `${side('A') || '?'} vs ${side('B') || '?'}`;
}

/** The whole bout as Markdown-ish text: header, fighters at the start of the log's state, every log line, the end. */
export function boutLogText(st: BattleState, meta: BoutLogMeta = {}): string {
  const arena = ARENAS[st.arenaId];
  const out: string[] = [];
  out.push(`# ${meta.title ?? boutTitle(st)}`);
  out.push('');
  out.push(`- When: ${meta.when ?? new Date().toISOString()}`);
  out.push(`- Kind: ${meta.kind ?? 'bout'} · Arena: ${arena ? `${arena.number}: ${arena.name}` : st.arenaId} · Seed: ${st.seed}`);
  out.push(`- Status: ${st.over ? `over after round ${st.round}: ${st.over.reason}` : `in progress, round ${st.round}`}`);
  for (const n of meta.notes ?? []) out.push(`- ${n}`);
  out.push('');
  out.push(`## Fighters (now)`);
  for (const c of Object.values(st.combatants)) out.push(fighterLine(st, c));
  out.push('');
  out.push('## Log');
  for (const e of st.log) {
    const tag = e.kind === 'round' ? '' : `[${e.kind}] `;
    out.push(e.kind === 'round' ? `\n### ${e.text}` : `R${e.round} ${tag}${e.text}`);
    for (const m of e.mech ?? []) out.push(`    ${m}`);
  }
  out.push('');
  return out.join('\n');
}

/** A file-name-safe id for a bout: date, title and seed. */
export function boutLogId(st: BattleState, when = new Date()): string {
  const d = when.toISOString().slice(0, 16).replace(/[:T]/g, '-');
  const name = boutTitle(st).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50);
  return `${d}_${name}_${st.seed}`;
}

/** B3 (playtest 2026-12-17): the blow that decided the bout, and the few lines before it, for the result screen.
 *  "You won through an attack of opportunity, but it was unclear." */
export function decidingBlow(st: BattleState): { line: string; aoo?: string; after: string[]; before: string[] } | null {
  if (!st.over) return null;
  const idx = st.log.map((e, i) => (e.kind === 'narration' && e.actor ? i : -1)).filter((i) => i >= 0);
  const li = idx[idx.length - 1];
  if (li === undefined) return null;
  const last = st.log[li];
  const aoo = last.mech?.[0]?.startsWith('⚡') ? last.mech[0].replace(/^⚡\s*/, '') : undefined;
  // what followed it ("The effort tears X's wounds open.", "X crumples to the sand!"), without the closing victory line
  const tail = st.log.slice(li + 1).filter((e) => e.kind === 'result');
  const after = tail.slice(0, tail.length && tail[tail.length - 1].sfx === 'victory' ? -1 : undefined).map((e) => e.text);
  return { line: last.text, aoo, after, before: idx.slice(-4, -1).map((i) => st.log[i].text) };
}
