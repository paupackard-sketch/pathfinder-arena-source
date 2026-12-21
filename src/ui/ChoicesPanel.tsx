import { useState } from 'react';
// Training: the creator's choices that were left for later ("Choose later"), and, until the first bout, every
// creation choice, free to change. Same rules as the creator (engine/creation.ts).
import { bondCost, setBond, classChoiceRetrainCost, favoredRetrainCost, pendingFeats, retrainClassChoice, retrainFavored, retrainSkill, setSchool, skillRetrainCost, type CampaignState } from '../engine/campaign';
import { buildStatBlock } from '../engine/character';
import { ALIGNMENTS, OPEN_LABEL, alignmentProblem, closeChoice, freeChanges, isOpen, setAlignment, setFavoredBonus, setSkills, skillChoices, waitingChoices, favoredSkillUseful } from '../engine/creation';
import { FavoredPick } from './FavoredPick';
import { SchoolPick } from './SchoolPick';
import { BondPick } from './BondPick';
import { schoolOf } from '../engine/data/schools';
import { classChoiceKinds } from '../engine/draft';
import { CLASS_SKILLS, SKILLS, SKILL_IDS, type SkillId } from '../engine/data/skills';
import { DOMAINS } from '../engine/data/spells';
import { FAVORED_ENEMIES } from '../engine/data/ranger';
import { CURSES } from '../engine/data/oracle';
import { TraitPicker } from './TraitDialogs';

type Mutate = (f: (s: CampaignState) => void) => void;

export function ChoicesPanel({ state, mutate }: { state: CampaignState; mutate: Mutate }) {
  const g = state.gladiator;
  const waiting = waitingChoices(g, pendingFeats(g));
  const free = freeChanges(state);
  const show = (c: 'alignment' | 'traits' | 'skills') => isOpen(g, c) || free;
  const sb = buildStatBlock(g);
  const { usable } = skillChoices(g);
  const skillsOpen = isOpen(g, 'skills');
  const trained: SkillId[] = skillsOpen ? [] : g.trainedSkills ?? (CLASS_SKILLS[g.classId]?.priority ?? []).slice(0, usable);
  const kinds = classChoiceKinds(g.classId);
  return (
    <section className="panel choices-panel">
      <h3>{waiting.length ? `⏳ ${waiting.length} choice${waiting.length > 1 ? 's' : ''} waiting` : 'Your creation choices'}</h3>
      {!!waiting.length && <p className="small">Left for later: {waiting.map((c) => OPEN_LABEL[c]).join(', ')}. Choose them here any time, for free. Until then they give no bonus.</p>}
      {free && <p className="small muted">Free to change until your first bout (after that, normal retraining costs apply).</p>}

      {show('alignment') && (
        <div>
          <b>Alignment</b>{isOpen(g, 'alignment') && <span className="badge-later">later</span>}
          <div className="align-grid">
            {ALIGNMENTS.map((a) => {
              const why = alignmentProblem(g.classId, a.id);
              return <button key={a.id} className={`pick ${g.alignment === a.id ? 'on' : ''}`} disabled={!!why} title={why} onClick={() => mutate((s) => setAlignment(s.gladiator, a.id))}>{a.name}</button>;
            })}
          </div>
        </div>
      )}

      <div>
        <b>Traits</b>{isOpen(g, 'traits') && <span className="badge-later">later</span>}
        <TraitPicker state={state} mutate={mutate} />
      </div>

      <FavoredPick value={g.favoredBonus ?? 'hp'} useful={favoredSkillUseful(g)} onPick={(v) => mutate((st) => (free ? setFavoredBonus(st.gladiator, v) : retrainFavored(st, v)))} />
      {!free && <p className="small muted">Changing it is retraining: {favoredRetrainCost(g)} gp (25 gp per level).</p>}

      {!free && !skillsOpen && <SkillRetrain state={state} mutate={mutate} />}

      {show('skills') && (
        <div>
          <b>Skills</b> <span className="small muted">train {usable}; ★ class skill (+3)</span>{skillsOpen && <span className="badge-later">later</span>}
          <div className="pick-list">
            {SKILL_IDS.map((s) => {
              const on = trained.includes(s);
              const next = on ? trained.filter((x) => x !== s) : trained.length < usable ? [...trained, s] : trained;
              return <button key={s} className={`pick ${on ? 'on' : ''}`} onClick={() => mutate((st) => setSkills(st.gladiator, next))}><b>{(CLASS_SKILLS[g.classId]?.classSkills ?? []).includes(s) ? '★ ' : ''}{SKILLS[s].name}</b><span className="small">total {sb.skills[s] >= 0 ? '+' : ''}{sb.skills[s]}</span></button>;
            })}
          </div>
        </div>
      )}

      {isOpen(g, 'feats') && pendingFeats(g) > 0 && <p className="small"><b>Feats</b> <span className="badge-later">later</span> Pick them in the Feats panel below.</p>}

      {isOpen(g, 'gear') && (
        <p className="small"><b>Gear</b> <span className="badge-later">later</span> You kept your weapon and {g.gold} gp: buy armor and items in the Market.{' '}
          <button className="ghost small" onClick={() => mutate((s) => closeChoice(s.gladiator, 'gear'))}>Done shopping</button></p>
      )}

      {kinds.length > 0 && (
        <div className="slot-grid">
          {!free && <p className="small muted" style={{ gridColumn: '1 / -1' }}><b>Class choices</b>: each change is retraining, {classChoiceRetrainCost(g)} gp (50 gp per level). You have {g.gold} gp.</p>}
          {kinds.includes('domains') && [0, 1].map((i) => (
            <label key={i}>Domain {i + 1}
              <select value={g.domains?.[i] ?? ''} onChange={(e) => mutate((s) => { const d = [...(s.gladiator.domains ?? [])]; d[i] = e.target.value; if (d[0] !== d[1]) retrainClassChoice(s, (x) => { x.domains = d; }); })}>
                {Object.entries(DOMAINS).map(([id, dm]) => <option key={id} value={id} disabled={g.domains?.[1 - i] === id}>{dm.name}</option>)}
              </select>
            </label>
          ))}
          {kinds.includes('favoredEnemies') && (
            <label>Favored enemy
              <select value={g.favoredEnemies?.[0] ?? ''} onChange={(e) => mutate((s) => retrainClassChoice(s, (x) => { x.favoredEnemies = [e.target.value, ...(x.favoredEnemies ?? []).slice(1)]; }))}>
                {Object.entries(FAVORED_ENEMIES).map(([id, n]) => <option key={id} value={id}>{n}</option>)}
              </select>
            </label>
          )}
          {kinds.includes('curse') && (
            <label>Oracle curse
              <select value={g.curse ?? ''} onChange={(e) => mutate((s) => retrainClassChoice(s, (x) => { x.curse = e.target.value; }))}>
                {Object.values(CURSES).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
          )}
          {kinds.includes('familiar') && g.archetype !== 'exploiter' && (
            <BondPick familiar={g.familiar} bonded={g.bondedWeapon} weapons={g.weapons} costOf={(i) => bondCost(state, i)}
              onPick={(v) => mutate((s) => setBond(s, v.bonded, v.familiar))} />
          )}
          {schoolOf(g) && (
            <SchoolPick value={{ school: g.school, opposition: g.opposition, schoolOption: g.schoolOption }}
              onChange={(v) => mutate((s) => setSchool(s, v))} />
          )}
          {kinds.includes('mutagen') && (
            <label>Mutagen
              <select value={g.mutagen ?? 'str'} onChange={(e) => mutate((s) => retrainClassChoice(s, (x) => { x.mutagen = e.target.value as 'str' | 'dex' | 'con'; }))}>
                <option value="str">Strength</option><option value="dex">Dexterity</option><option value="con">Constitution</option>
              </select>
            </label>
          )}
          {g.recommended?.includes('classChoices') && <p className="small muted"><span className="badge-rec">recommended</span> Filled in for you.</p>}
        </div>
      )}
    </section>
  );
}

/** After the first bout: move a trained skill's ranks to another skill (rules thread: 50 gp per level per move of Int-bonus ranks). */
function SkillRetrain({ state, mutate }: { state: CampaignState; mutate: Mutate }) {
  const g = state.gladiator;
  const trained = g.trainedSkills ?? (CLASS_SKILLS[g.classId]?.priority ?? []).slice(0, skillChoices(g).usable);
  const untrained = SKILL_IDS.filter((s) => !trained.includes(s));
  const [from, setFrom] = useState<SkillId | ''>('');
  const [to, setTo] = useState<SkillId | ''>('');
  if (!trained.length || !untrained.length) return null;
  const cost = skillRetrainCost(g);
  const f = (from || trained[0]) as SkillId, t2 = (to || untrained[0]) as SkillId;
  return (
    <div className="skill-retrain">
      <b>Retrain a skill</b> <span className="small muted">{cost} gp: 50 gp × level for each move of Int-bonus ranks, as many moves as it takes to move all {g.level} ranks</span>
      <div className="row">
        <select value={f} onChange={(e) => setFrom(e.target.value as SkillId)}>{trained.map((s) => <option key={s} value={s}>{SKILLS[s].name}</option>)}</select>
        <span> → </span>
        <select value={t2} onChange={(e) => setTo(e.target.value as SkillId)}>{untrained.map((s) => <option key={s} value={s}>{SKILLS[s].name}</option>)}</select>
        <button className="ghost small" disabled={g.gold < cost} title={g.gold < cost ? `You have ${g.gold} gp` : undefined} onClick={() => mutate((st) => retrainSkill(st, f, t2))}>Retrain ({cost} gp)</button>
      </div>
    </div>
  );
}
