// Battle forecast strip (BATTLE_UI_TACTICS_PLAN.md, build step 1): your panel, the odds box, the target's panel.
// Interface idea from the tactics genre (attacker | forecast | defender); our own layout and art.
import { hostile, hpBarForViewer, hpForViewer, isConscious, targetAC, cmdFor, type BattleState, type Combatant } from '../engine/combat';
import { statusWords } from './statusWords';
import type { MenuEntry, TargetPreview } from '../engine/preview';
import { Portrait } from './Portrait';

const pct = (x: number) => `${Math.round(x * 100)}%`;
const sgn = (n: number) => (n >= 0 ? `+${n}` : `${n}`);

export interface ForecastView {
  odds: string; // "65%" or "auto"
  oddsLabel: string; // "to hit", "success", "fails save"
  dmg?: number; // average damage if it lands (rounded)
  range?: string; // "6–13"
  crit?: string; // "10%"
  harmful: boolean;
}

/** What the odds box shows for one target of one action (pure; tested in forecast.test.ts). */
export function forecastOf(entry: MenuEntry, t: TargetPreview, targetIsFoe: boolean): ForecastView {
  const maneuver = entry.id === 'trip' || entry.group === 'maneuver' || entry.id === 'feint';
  const spell = entry.group === 'spell';
  const odds = spell && !t.ac ? (t.hit < 1 ? pct(t.hit) : 'auto') : pct(t.hit);
  const oddsLabel = maneuver ? 'success' : spell && !t.ac ? (t.hit < 1 ? 'fails the save' : 'no save') : 'to hit';
  const avg = /avg\s*([\d.]+)/.exec(t.dmg);
  const rng = /\((\d+)\s*[–-]\s*(\d+)/.exec(t.dmg);
  return {
    odds, oddsLabel,
    dmg: avg ? Math.round(+avg[1]) : undefined,
    range: rng ? `${rng[1]}–${rng[2]}` : undefined,
    crit: t.crit > 0 ? pct(t.crit) : undefined,
    harmful: targetIsFoe,
  };
}

/** HP after an average hit, for the "12 → about 3" line; undefined when exact HP is hidden. */
export function hpAfter(st: BattleState, c: Combatant, dmg: number | undefined): number | undefined {
  if (dmg === undefined || (st.settings.hideEnemyHp && c.controller !== 'human')) return undefined;
  return c.hp - dmg;
}

export function UnitCard({ st, c, viewer, loss, role }: { st: BattleState; c: Combatant; viewer: Combatant; loss?: number; role?: string }) {
  const sb = c.sb;
  const tag = c.id === viewer.id ? 'You' : hostile(viewer, c) ? 'Foe' : 'Ally';
  const frac = hpBarForViewer(st, c);
  const hidden = !!st.settings.hideEnemyHp && c.controller !== 'human';
  const lossFrac = loss !== undefined && !hidden ? Math.min(Math.max(0, c.hp), loss) / sb.hpMax : 0;
  const after = loss !== undefined && !hidden ? c.hp - loss : undefined;
  const ac = targetAC(st, null, c, null).ac;
  const touch = targetAC(st, null, c, null, {}, true).ac;
  const conds = statusWords(c).slice(0, 5); // B4: the same words as over the figure, with rounds left
  return (
    <div className={`unit-card ${tag === 'Foe' ? 'foe' : 'ally'}`} aria-label={`${sb.name} (${tag})`}>
      <div className="uc-head">
        <Portrait hue={sb.portrait.hue} glyph={sb.portrait.glyph} who={c.sheet} size={44} down={!isConscious(c)} />
        <div className="grow">
          <div className="uc-name">{sb.name} <span className={`uc-tag ${tag.toLowerCase()}`}>{tag}</span></div>
          <div className="small muted">{sb.summary}{role ? ` · ${role}` : ''}</div>
        </div>
      </div>
      <div className="uc-bar" aria-hidden>
        <i style={{ width: `${Math.max(0, frac - lossFrac) * 100}%` }} className={tag === 'Foe' ? 'foe' : ''} />
        {lossFrac > 0 && <b style={{ width: `${lossFrac * 100}%` }} />}
      </div>
      <div className="small">HP <b>{hpForViewer(st, c)}</b>{after !== undefined && <span className="muted"> → about {after} if it hits</span>}</div>
      <div className="uc-stats small">
        <span>AC {ac}</span><span>touch {touch}</span><span>CMD {cmdFor(c, 'trip').cmd - sb.cmdTripBonus}</span>
        <span>Fort {sgn(sb.saves.fort)}</span><span>Ref {sgn(sb.saves.ref)}</span><span>Will {sgn(sb.saves.will)}</span>
      </div>
      {conds.length > 0 && <div className="uc-conds">{conds.map((w) => <span key={w.word} className={`uc-cond plate-${w.tone}`} title={w.what}>{w.word}{w.rounds !== undefined ? ` · ${w.rounds} rd` : ''}</span>)}</div>}
    </div>
  );
}

/** An area spell being aimed at a square (T-S4). */
export interface AreaAim { spell: string; at: string; foes: string; allies: string; aimed: boolean; reason?: string }

export function Forecast({ st, actor, other, entry, tp, aimed, area, onBack, onConfirm }: {
  st: BattleState; actor: Combatant; other?: Combatant; entry?: MenuEntry; tp?: TargetPreview; aimed: boolean; area?: AreaAim;
  onBack: () => void; onConfirm: () => void;
}) {
  const fv = entry && tp && tp.ok ? forecastOf(entry, tp, !!other && hostile(actor, other)) : undefined;
  const loss = fv?.harmful ? fv.dmg : undefined;
  return (
    <div className="forecast" aria-label="Battle forecast">
      <UnitCard st={st} c={actor} viewer={actor} />
      <div className="fc-box" aria-live="polite">
        {entry && tp && tp.ok && fv ? (
          <>
            <div className="small muted">{entry.label.split(' — ')[0]} → {tp.targetName}</div>
            <div className="fc-pair">
              <div><div className="fc-big">{fv.odds}</div><div className="small">{fv.oddsLabel}</div></div>
              {fv.dmg !== undefined && <div><div className={`fc-big ${fv.harmful ? 'dmg' : 'heal'}`}>{fv.dmg}</div><div className="small">{fv.harmful ? 'damage' : 'points'}{fv.range ? <span className="muted"> ({fv.range})</span> : null}</div></div>}
            </div>
            {fv.dmg === undefined && tp.dmg && <div className="small">{tp.dmg}</div>}
            {fv.crit && <div className="small muted">crit {fv.crit}</div>}
            {tp.notes.length > 0 && <div className="small muted">{tp.notes.join(' · ')}</div>}
            <div className={`small ${tp.aooRisk.length ? 'warn' : 'muted'}`}>{tp.aooRisk.length ? `⚠ Provokes: ${tp.aooRisk.join('; ')}` : 'No attack of opportunity'}</div>
            <div className="fc-buttons">
              <button className="ghost" onClick={onBack}>◂ Back</button>
              <button className="primary" onClick={onConfirm}>{aimed ? 'Confirm ⏎' : 'Choose'}</button>
            </div>
            {aimed && <div className="small muted">Click {tp.targetName} again, or Confirm.</div>}
          </>
        ) : entry && area ? (
          <>
            <div className="small muted">{area.spell} at {area.at} → {area.reason ? <span className="warn">{area.reason}</span> : area.foes ? `catches ${area.foes}` : 'catches no foe'}</div>
            {area.allies && <div className="warn small">⚠ Also hits {area.allies}</div>}
            <div className="fc-buttons">
              <button className="ghost" onClick={onBack}>◂ Back</button>
              {area.aimed && <button className="primary" onClick={onConfirm}>Confirm ⏎</button>}
            </div>
<div className="small muted">{area.aimed ? `Click ${area.at} again, or Confirm, to cast${area.allies ? ' anyway' : ''}. Esc cancels.` : `Click ${area.at} to aim, then again to cast.`}</div>
          </>
        ) : entry && tp && !tp.ok ? (
          <><div className="small muted">{entry.label.split(' — ')[0]} → {tp.targetName}</div><div className="warn small">{tp.reason ?? 'Not a valid target.'}</div></>
        ) : entry && entry.needs === 'square' ? (
          <div className="small muted">{entry.label.split(' — ')[0]}: point at the map to see who the area catches, click to aim.</div>
        ) : entry ? (
          <div className="small muted">{entry.label.split(' — ')[0]}: point at a lit figure to see your odds, click it to choose.</div>
        ) : (
          <div className="small muted">Pick an action below. Point at any figure to see it here.</div>
        )}
      </div>
      {other ? <UnitCard st={st} c={other} viewer={actor} loss={loss} role={tp ? 'target' : undefined} /> : <div className="unit-card empty small muted">No target yet</div>}
    </div>
  );
}
