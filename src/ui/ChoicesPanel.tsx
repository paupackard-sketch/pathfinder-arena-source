// Training: the creator's choices that were left for later ("Choose later"), and, until the first bout, every
// creation choice, free to change. Same rules as the creator (engine/creation.ts).
import { pendingFeats, reprepare, type CampaignState } from '../engine/campaign';
import { buildStatBlock } from '../engine/character';
import { ALIGNMENTS, OPEN_LABEL, alignmentProblem, closeChoice, freeChanges, isOpen, setAlignment, setSkills, setTraits, skillChoices, waitingChoices } from '../engine/creation';
import { classChoiceKinds } from '../engine/draft';
import { CLASS_SKILLS, SKILLS, SKILL_IDS, type SkillId } from '../engine/data/skills';
import { ARENA_TRAITS, TRAITS, TRAIT_TYPES, type TraitDef } from '../engine/data/traits';
import { DOMAINS } from '../engine/data/spells';
import { FAVORED_ENEMIES } from '../engine/data/ranger';
import { CURSES } from '../engine/data/oracle';
import { FAMILIARS } from '../engine/data/familiars';

type Mutate = (f: (s: CampaignState) => void) => void;

export function ChoicesPanel({ state, mutate }: { state: CampaignState; mutate: Mutate }) {
  const g = state.gladiator;
  const waiting = waitingChoices(g, pendingFeats(g));
  const free = freeChanges(state);
  if (!waiting.length && !free) return null;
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

      {show('traits') && (
        <div>
          <b>Traits</b> <span className="small muted">up to 2, of different types</span>{isOpen(g, 'traits') && <span className="badge-later">later</span>}
          {(Object.keys(TRAIT_TYPES) as TraitDef['type'][]).map((ty) => (
            <div key={ty} className="small">
              {TRAIT_TYPES[ty]}:
              <div className="pick-list">
                {ARENA_TRAITS.filter((t) => t.type === ty).map((t) => {
                  const cur = g.traits ?? [];
                  const on = cur.includes(t.id);
                  const next = on ? cur.filter((x) => x !== t.id) : [...cur.filter((x) => TRAITS[x].type !== ty), t.id].slice(-2);
                  return <button key={t.id} className={`pick ${on ? 'on' : ''} ${t.status !== 'in' ? 'dim' : ''}`} onClick={() => mutate((s) => setTraits(s.gladiator, next))}><b>{t.name}</b><span className="small">{t.rule}</span></button>;
                })}
              </div>
            </div>
          ))}
        </div>
      )}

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

      {free && kinds.length > 0 && (
        <div className="slot-grid">
          {kinds.includes('domains') && [0, 1].map((i) => (
            <label key={i}>Domain {i + 1}
              <select value={g.domains?.[i] ?? ''} onChange={(e) => mutate((s) => { const d = [...(s.gladiator.domains ?? [])]; d[i] = e.target.value; if (d[0] !== d[1]) { s.gladiator.domains = d; reprepare(s); } })}>
                {Object.entries(DOMAINS).map(([id, dm]) => <option key={id} value={id} disabled={g.domains?.[1 - i] === id}>{dm.name}</option>)}
              </select>
            </label>
          ))}
          {kinds.includes('favoredEnemies') && (
            <label>Favored enemy
              <select value={g.favoredEnemies?.[0] ?? ''} onChange={(e) => mutate((s) => { s.gladiator.favoredEnemies = [e.target.value, ...(s.gladiator.favoredEnemies ?? []).slice(1)]; })}>
                {Object.entries(FAVORED_ENEMIES).map(([id, n]) => <option key={id} value={id}>{n}</option>)}
              </select>
            </label>
          )}
          {kinds.includes('curse') && (
            <label>Oracle curse
              <select value={g.curse ?? ''} onChange={(e) => mutate((s) => { s.gladiator.curse = e.target.value; })}>
                {Object.values(CURSES).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
          )}
          {kinds.includes('familiar') && (
            <label>Familiar
              <select value={g.familiar ?? ''} onChange={(e) => mutate((s) => { s.gladiator.familiar = e.target.value; })}>
                {Object.values(FAMILIARS).map((f) => <option key={f.id} value={f.id}>{f.name} ({f.masterBonus})</option>)}
              </select>
            </label>
          )}
          {kinds.includes('mutagen') && (
            <label>Mutagen
              <select value={g.mutagen ?? 'str'} onChange={(e) => mutate((s) => { s.gladiator.mutagen = e.target.value as 'str' | 'dex' | 'con'; })}>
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
