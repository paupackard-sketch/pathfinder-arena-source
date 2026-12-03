import { useMemo, useState } from 'react';
import type { AiIntel, FighterSetup } from '../engine/combat';
import { ARENAS } from '../engine/data/arenas';
import { CLASSES } from '../engine/data/classes';
import { RACES } from '../engine/data/races';
import { STYLE_LIST, generateGladiator } from '../engine/generator';
import { FORUM_ROSTER, forumSheet } from '../engine/data/roster';
import { buildStatBlock } from '../engine/character';
import type { CharacterSheet } from '../engine/types';
import { StatSummary } from './Sheet';
import { Portrait } from './Portrait';
import { loadBook } from './saves';
import { addBout, asAllAi, emptyResult, median, playBout, type SimResult, type SimSetup } from '../engine/simulate';

export interface SetupResult { arenaId: string; lion: boolean; fighters: FighterSetup[] }

interface Slot { sheet: CharacterSheet; team: 'A' | 'B'; controller: 'human' | 'ai'; ai: AiIntel; styleId: string }

const AI_LABEL: Record<AiIntel, string> = {
  novice: 'Novice — simple fighter, sometimes hesitates (beginners)',
  beast: 'Beast — nearest target, never retreats',
  brute: 'Brute — charges, Power Attack, ignores AoOs',
  tactician: 'Tactician — flanks, avoids AoOs, uses ranged',
  mastermind: 'Mastermind — weighs every option, trips',
};
const DIFFICULTY = [
  { id: 'easy', label: 'Easy (20-pt build, −1 level)', pb: 20, lvl: -1 },
  { id: 'normal', label: 'Normal (32-pt, same level)', pb: 32, lvl: 0 },
  { id: 'hard', label: 'Hard (32-pt, +1 level)', pb: 32, lvl: 1 },
];

function makeSlot(level: number, team: 'A' | 'B', controller: 'human' | 'ai', styleId?: string, pb = 32): Slot {
  const style = styleId ?? STYLE_LIST[Math.floor(Math.random() * STYLE_LIST.length)].id;
  return { sheet: generateGladiator({ level, styleId: style, pointBuy: pb }), team, controller, ai: 'tactician', styleId: style };
}

export function Setup({ initial, onStart, onBack }: { initial: SetupResult | null; onStart: (s: SetupResult) => void; onBack: () => void }) {
  const [arenaId, setArenaId] = useState(initial?.arenaId ?? 'colosseum');
  const [lion, setLion] = useState(initial?.lion ?? false);
  const [level, setLevel] = useState(initial?.fighters[0]?.sheet.level ?? 1);
  const [difficulty, setDifficulty] = useState('normal');
  const [slots, setSlots] = useState<Slot[]>(() =>
    initial
      ? initial.fighters.map((f) => ({ sheet: f.sheet, team: f.team, controller: f.controller, ai: f.ai, styleId: '' }))
      : [makeSlot(1, 'A', 'human', 'brute'), makeSlot(1, 'B', 'ai', 'duelist')],
  );
  const arena = ARENAS[arenaId];
  const diff = DIFFICULTY.find((d) => d.id === difficulty)!;
  // Your campaign gladiators (save slots) can fight here too, as they are (no rewards are banked from Sandbox).
  const savedHeroes = useMemo(() => Object.entries(loadBook().slots).map(([id, s]) => ({ id, sheet: s.gladiator })), []);

  const update = (i: number, s: Partial<Slot>) => setSlots((xs) => xs.map((x, j) => (j === i ? { ...x, ...s } : x)));
  const reroll = (i: number, styleId?: string, raceId?: string) => {
    const s = slots[i];
    const isAi = s.controller === 'ai';
    const lvl = Math.max(1, Math.min(6, level + (isAi ? diff.lvl : 0)));
    const sid = styleId ?? s.styleId ?? undefined;
    if (sid?.startsWith('save:')) {
      const saved = savedHeroes.find((h) => h.id === sid.slice(5));
      if (saved) update(i, { sheet: structuredClone(saved.sheet), styleId: sid });
      return;
    }
    if (sid?.startsWith('forum:')) {
      const g = FORUM_ROSTER.find((x) => x.id === sid.slice(6))!;
      update(i, { sheet: forumSheet(g.id, isAi ? diff.pb : 32, lvl), styleId: sid, ai: g.ai });
      return;
    }
    update(i, { sheet: generateGladiator({ level: lvl, styleId: sid || undefined, raceId, pointBuy: isAi ? diff.pb : 32, name: undefined }), styleId: sid || s.styleId });
  };
  const rerollAll = (lvl: number) => {
    setSlots((xs) => xs.map((s) => {
      const isAi = s.controller === 'ai';
      const l = Math.max(1, Math.min(6, lvl + (isAi ? diff.lvl : 0)));
      if (s.styleId.startsWith('save:')) return s; // saved heroes keep their own level
      if (s.styleId.startsWith('forum:')) return { ...s, sheet: forumSheet(s.styleId.slice(6), isAi ? diff.pb : 32, l) };
      return { ...s, sheet: generateGladiator({ level: l, styleId: s.styleId || undefined, raceId: s.sheet.raceId, pointBuy: isAi ? diff.pb : 32, name: s.sheet.name }) };
    }));
  };

  const teamsOk = slots.some((s) => s.team === 'A') && slots.some((s) => s.team === 'B');

  return (
    <main className="setup">
      <div className="setup-head">
        <button className="ghost" onClick={onBack}>← Menu</button>
        <h1>Sandbox skirmish</h1>
      </div>

      <section className="panel setup-arena">
        <h2>Arena</h2>
        <div className="arena-pick">
          {Object.values(ARENAS).map((a) => (
            <button key={a.id} className={`arena-card ${a.id === arenaId ? 'selected' : ''}`} onClick={() => setArenaId(a.id)}>
              <strong>Arena {a.number}: {a.name}</strong>
              <span className="small muted">{a.width}×{a.height} squares · {a.lighting}</span>
            </button>
          ))}
        </div>
        <p className="small">{arena.description}</p>
        <ul className="rules small">{arena.rules.map((r) => <li key={r}>{r}</li>)}</ul>
        {arena.approximate && <p className="small muted">Map rebuilt from the forum's description (the original image is lost).</p>}
        {arena.beast === 'lion' && (
          <label className="check"><input type="checkbox" checked={lion} onChange={(e) => setLion(e.target.checked)} /> Release the lion (enters round 2)</label>
        )}
        <div className="row-inline">
          <label>Level (E6: 1–6)
            <select value={level} onChange={(e) => { const l = +e.target.value; setLevel(l); rerollAll(l); }}>
              {[1, 2, 3, 4, 5, 6].map((l) => <option key={l} value={l}>{l}</option>)}
            </select>
          </label>
          <label>AI opponents
            <select value={difficulty} onChange={(e) => setDifficulty(e.target.value)}>
              {DIFFICULTY.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
            </select>
          </label>
        </div>
      </section>

      <section className="slots">
        {slots.map((s, i) => {
          const sb = buildStatBlock(s.sheet);
          return (
            <div key={i} className={`panel slot team-${s.team}`}>
              <div className="slot-head">
                <Portrait hue={s.sheet.portrait.hue} glyph={s.sheet.portrait.glyph} who={s.sheet} size={56} />
                <div className="grow">
                  <input className="name-input" value={s.sheet.name} aria-label="Gladiator name" onChange={(e) => update(i, { sheet: { ...s.sheet, name: e.target.value } })} />
                  <div className="small muted">{sb.summary}</div>
                </div>
                {slots.length > 2 && <button className="ghost small" onClick={() => setSlots((xs) => xs.filter((_, j) => j !== i))} aria-label="Remove">✕</button>}
              </div>
              <div className="slot-grid">
                <label>Team
                  <select value={s.team} onChange={(e) => update(i, { team: e.target.value as 'A' | 'B' })}>
                    <option value="A">Blue (A)</option><option value="B">Red (B)</option>
                  </select>
                </label>
                <label>Played by
                  <select value={s.controller} onChange={(e) => update(i, { controller: e.target.value as 'human' | 'ai' })}>
                    <option value="human">You (human)</option><option value="ai">AI</option>
                  </select>
                </label>
                {s.controller === 'ai' && (
                  <label className="span2">AI intelligence
                    <select value={s.ai} onChange={(e) => update(i, { ai: e.target.value as AiIntel })}>
                      {(Object.keys(AI_LABEL) as AiIntel[]).map((k) => <option key={k} value={k}>{AI_LABEL[k]}</option>)}
                    </select>
                  </label>
                )}
                <label>Build
                  <select value={s.styleId} onChange={(e) => reroll(i, e.target.value, undefined)}>
                    {!s.styleId && <option value="">(custom)</option>}
                    <optgroup label="Random build">
                      {STYLE_LIST.map((st) => <option key={st.id} value={st.id}>{st.label} ({CLASSES[st.classId].name})</option>)}
                    </optgroup>
                    <optgroup label="Forum gladiators">
                      {FORUM_ROSTER.map((g) => <option key={g.id} value={`forum:${g.id}`}>{g.name} ({CLASSES[g.classId].name} {g.level})</option>)}
                    </optgroup>
                    {savedHeroes.length > 0 && (
                      <optgroup label="Your campaign gladiators">
                        {savedHeroes.map((h) => <option key={h.id} value={`save:${h.id}`}>{h.sheet.name} ({CLASSES[h.sheet.classId]?.name} {h.sheet.level})</option>)}
                      </optgroup>
                    )}
                  </select>
                </label>
                <label>Race
                  <select value={s.sheet.raceId} onChange={(e) => reroll(i, undefined, e.target.value)}>
                    {Object.values(RACES).filter((r) => r.playable).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                  </select>
                </label>
              </div>
              {s.styleId.startsWith('forum:') && <p className="small muted">{FORUM_ROSTER.find((g) => `forum:${g.id}` === s.styleId)?.notes}</p>}
              <StatSummary sb={sb} sheet={s.sheet} compact />
              <div className="slot-actions">
                <button onClick={() => reroll(i)}>🎲 Reroll gladiator</button>
              </div>
            </div>
          );
        })}
        {slots.length < 6 && (
          <button className="panel add-slot" onClick={() => setSlots((xs) => [...xs, makeSlot(level, xs.length % 2 ? 'B' : 'A', 'ai')])}>
            + Add gladiator (team fights: 2v2, 3v3, 2v1…)
          </button>
        )}
      </section>

      <div className="locked-note small muted">
        Classes: Fighter, Rogue, Cleric, Wizard, Barbarian, Alchemist, Magus, Monk, Brawler (all open in Sandbox; the campaign unlocks them with wins). Casters and alchemists arrive pre-buffed (up to 5 rounds, ≥ 1-minute effects, per arena rules). Your campaign gladiators are listed under Build.
      </div>

      <div className="start-bar">
        {!teamsOk && <span className="warn">Each team needs at least one gladiator.</span>}
        <button className="ghost big" disabled={!teamsOk} title="Every gladiator is played by the AI; you watch."
          onClick={() => onStart(asAllAi({ arenaId, lion, fighters: slots.map((s) => ({ sheet: s.sheet, team: s.team, controller: s.controller, ai: s.ai })) }))}>
          👀 Watch AI vs AI
        </button>
        <button className="primary big" disabled={!teamsOk} onClick={() => onStart({ arenaId, lion, fighters: slots.map((s) => ({ sheet: s.sheet, team: s.team, controller: s.controller, ai: s.ai })) })}>
          Enter the arena ⚔
        </button>
      </div>

      {teamsOk && <SimPanel setup={{ arenaId, lion, fighters: slots.map((s) => ({ sheet: s.sheet, team: s.team, controller: s.controller, ai: s.ai })) }} />}
    </main>
  );
}

/** Simulation mode: run this exact setup many times, AI vs AI, and show who wins and how. */
function SimPanel({ setup }: { setup: SimSetup }) {
  const [n, setN] = useState(50);
  const [res, setRes] = useState<SimResult | null>(null);
  const [running, setRunning] = useState(0);
  const run = () => {
    const all = asAllAi(setup);
    const r = emptyResult(all);
    let i = 0;
    const seed = Math.floor(Math.random() * 1e6);
    setRunning(n);
    const step = () => {
      const until = Math.min(n, i + 5);
      for (; i < until; i++) addBout(r, playBout(all, seed + i * 7919));
      setRes({ ...r, fighters: r.fighters.map((f) => ({ ...f })), rounds: [...r.rounds] });
      if (i < n) { setRunning(n - i); setTimeout(step, 0); } else setRunning(0);
    };
    setTimeout(step, 0);
  };
  const pct = (x: number) => `${Math.round((100 * x) / Math.max(1, res?.bouts ?? 1))}%`;
  const per = (x: number) => (res?.bouts ? Math.round(x / res.bouts) : 0);
  return (
    <section className="panel sim-panel">
      <h2>Simulation mode</h2>
      <p className="small muted">Plays this exact setup many times with the AI on every side (your gladiators use the Tactician AI) and shows the results. Great for testing builds and team line-ups.</p>
      <div className="row-inline">
        <label>Bouts
          <select value={n} onChange={(e) => setN(+e.target.value)} disabled={!!running}>
            {[10, 50, 100, 250].map((x) => <option key={x} value={x}>{x}</option>)}
          </select>
        </label>
        <button className="primary" onClick={run} disabled={!!running}>{running ? `Running… ${running} left` : '▶ Run simulation'}</button>
      </div>
      {res && res.bouts > 0 && (
        <>
          <p>
            <b>{res.bouts}</b> bouts · 🔵 Blue wins <b>{pct(res.teamWins.A ?? 0)}</b> · 🔴 Red wins <b>{pct(res.teamWins.B ?? 0)}</b>
            {res.draws ? <> · draws {pct(res.draws)}</> : null} · median <b>{median(res.rounds)}</b> rounds (longest {Math.max(...res.rounds)})
          </p>
          <div className="sim-bar"><div className="sim-a" style={{ width: pct(res.teamWins.A ?? 0) }} /><div className="sim-b" style={{ width: pct(res.teamWins.B ?? 0) }} /></div>
          <table className="rewards">
            <thead><tr><th>Gladiator</th><th>Team</th><th>Won</th><th>DMG dealt / bout</th><th>DMG taken / bout</th><th>Went down</th><th>Died</th><th>HP left</th></tr></thead>
            <tbody>
              {res.fighters.map((f, i) => (
                <tr key={i}><td>{f.name} <span className="small muted">{f.summary}</span></td><td>{f.team === 'A' ? '🔵' : '🔴'}</td><td>{pct(f.wins)}</td>
                  <td>{per(f.dealt)}</td><td>{per(f.taken)}</td><td>{pct(f.downs)}</td><td>{pct(f.deaths)}</td><td>{Math.round((100 * f.hpLeft) / res.bouts)}%</td></tr>
              ))}
            </tbody>
          </table>
          <p className="small muted">Rules first: these numbers are information, not a balance target.</p>
        </>
      )}
    </section>
  );
}

export function useSb(sheet: CharacterSheet) {
  return useMemo(() => buildStatBlock(sheet), [sheet]);
}
