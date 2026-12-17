// Command-line bout simulator (2026-12-17). Runs AI-vs-AI bouts with the real engine and writes every bout's full log
// to logs/sims/, plus a summary. For testing rules and balance while we iterate.
//
//   npm run sim -- --a brute --b archer --level 3 --arena tiny --n 10
//   npm run sim -- --a roster:hals --b style:tripper --race human --seed 42
//   npm run sim -- --a file:path/to/hero.json --b roster:grimbold
//
// Fighters: a style id (`brute`, `archer`, … or `style:<id>`), a forum gladiator (`roster:<id>`), or a JSON file
// (`file:<path>`) holding a character sheet, a campaign state (its gladiator) or a downloaded save.
// Options: --level N (default 1), --arena id (colosseum), --n bouts (5), --seed S (1), --ai level (tactician),
// --race id (for styles), --pb points (32), --logs N (how many bout logs to write; default all, up to 50), --list.
import fs from 'node:fs';
import path from 'node:path';
import { generateGladiator, STYLE_LIST } from '../src/engine/generator';
import { FORUM_ROSTER, forumSheet } from '../src/engine/data/roster';
import { ARENAS } from '../src/engine/data/arenas';
import { addBout, emptyResult, median, playBout, type SimSetup } from '../src/engine/simulate';
import { boutLogText } from '../src/engine/boutLog';
import type { AiIntel } from '../src/engine/combat';
import type { CharacterSheet } from '../src/engine/types';

const args = process.argv.slice(2);
const opt = (k: string, d?: string) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : d; };

if (args.includes('--list')) {
  console.log('Styles:', STYLE_LIST.map((s) => s.id).join(', '));
  console.log('Forum roster:', FORUM_ROSTER.map((g) => `roster:${g.id}`).join(', '));
  console.log('Arenas:', Object.keys(ARENAS).join(', '));
  process.exit(0);
}

const level = +(opt('level', '1')!);
const pb = +(opt('pb', '32')!);
const race = opt('race');
function fighter(spec: string, seed: number): CharacterSheet {
  if (spec.startsWith('roster:')) return forumSheet(spec.slice(7), pb, level);
  if (spec.startsWith('file:')) {
    const j = JSON.parse(fs.readFileSync(spec.slice(5), 'utf8'));
    const sheet = j.classId ? j : j.gladiator ?? Object.values(j.slots ?? {})[0] as { gladiator?: CharacterSheet } | undefined;
    const s = (sheet as { gladiator?: CharacterSheet })?.gladiator ?? sheet;
    if (!s?.classId) throw new Error(`No character sheet found in ${spec.slice(5)}`);
    return s as CharacterSheet;
  }
  const styleId = spec.replace(/^style:/, '');
  if (!STYLE_LIST.some((s) => s.id === styleId)) throw new Error(`Unknown fighter "${spec}" (try --list)`);
  return generateGladiator({ level, styleId, raceId: race, pointBuy: pb, seed });
}

const arenaId = opt('arena', 'colosseum')!;
if (!ARENAS[arenaId]) throw new Error(`Unknown arena ${arenaId} (try --list)`);
const n = +(opt('n', '5')!);
const seed = +(opt('seed', '1')!);
const ai = (opt('ai', 'tactician') as AiIntel);
const aSpec = opt('a', 'brute')!, bSpec = opt('b', 'archer')!;
const logsWanted = Math.min(+(opt('logs', String(n))!), 50);

const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
const dir = path.resolve('logs', 'sims', `${stamp}_${aSpec}-vs-${bSpec}`.replace(/[^a-zA-Z0-9_.-]+/g, '-'));
fs.mkdirSync(dir, { recursive: true });

const setup: SimSetup = {
  arenaId, lion: false,
  fighters: [
    { sheet: fighter(aSpec, seed * 31 + 1), team: 'A', controller: 'ai', ai },
    { sheet: fighter(bSpec, seed * 31 + 2), team: 'B', controller: 'ai', ai },
  ],
};
let r = emptyResult(setup);
const lines: string[] = [];
for (let i = 0; i < n; i++) {
  const s = seed + i * 7919;
  const b = playBout(setup, s);
  r = addBout(r, b);
  const outcome = b.over ? b.over.reason : 'no result (round cap)';
  lines.push(`- bout ${i + 1} (seed ${s}): ${outcome}, ${b.round} rounds`);
  if (i < logsWanted) {
    fs.writeFileSync(path.join(dir, `bout-${String(i + 1).padStart(3, '0')}.md`),
      boutLogText(b, { kind: 'simulation', notes: [`Simulation ${i + 1} of ${n}: ${aSpec} vs ${bSpec}, level ${level}, AI ${ai}`] }));
  }
}
const summary = [
  `# Simulation: ${setup.fighters[0].sheet.name} (${aSpec}) vs ${setup.fighters[1].sheet.name} (${bSpec})`,
  '',
  `- ${new Date().toISOString()} · arena ${ARENAS[arenaId].name} · level ${level} · ${pb}-point buy · AI ${ai} · ${n} bouts from seed ${seed}`,
  `- Wins: A ${r.teamWins.A ?? 0}, B ${r.teamWins.B ?? 0}, draws ${r.draws} · median rounds ${median(r.rounds)}`,
  ...r.fighters.map((f) => `- ${f.name} (team ${f.team}): dealt ${f.dealt}, taken ${f.taken}, downs ${f.downs}, deaths ${f.deaths}`),
  '',
  '## Bouts',
  ...lines,
  '',
].join('\n');
fs.writeFileSync(path.join(dir, 'summary.md'), summary);
console.log(summary);
console.log(`Logs written to ${path.relative(process.cwd(), dir)}`);
