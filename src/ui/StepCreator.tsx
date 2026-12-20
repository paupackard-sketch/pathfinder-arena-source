// The step-by-step creator (planning/FEEDBACK_2026-11-30_PLAN.md part 2). Every step can be filled from the
// recommended build ("Recommended"), and the optional ones can be left for later ("Choose later") and made for free in
// Training. "Quick build" fills every step and jumps to the summary. The rules live in engine/creation.ts and
// engine/draft.ts; this file only shows them.
import { useEffect, useMemo, useRef, useState } from 'react';
import { DIFFICULTIES, DIFFICULTY_UNLOCKS, eligibleFeats, featBudget, unlockText, unlockedRaces, type CampaignState, type DifficultyId } from '../engine/campaign';
import { buildStatBlock, pointBuyTotal, pointCost } from '../engine/character';
import { ALIGNMENTS, OPEN_LABEL, STEPS, alignmentProblem, favoredSkillUseful, recommendedSkills, skillChoices, type OpenChoice, type StepId } from '../engine/creation';
import { FavoredPick } from './FavoredPick';
import { SchoolPick } from './SchoolPick';
import { SCHOOLS, schoolOf } from '../engine/data/schools';
import { buildDraft, classChoiceKinds, draftTemplate, finishDraft, type ClassChoice, type Draft } from '../engine/draft';
import { CLASSES, casterStatFor } from '../engine/data/classes';
import { CLASS_SKILLS, SKILLS, SKILL_IDS, type SkillId } from '../engine/data/skills';
import { ARENA_TRAITS, TRAITS, TRAIT_TYPES, traitProblem, type TraitDef } from '../engine/data/traits';
import { DOMAINS, SPELLS, spellLevelFor, spellsPerDay } from '../engine/data/spells';
import { FAVORED_ENEMIES } from '../engine/data/ranger';
import { CURSES, isSpontaneous } from '../engine/data/oracle';
import { FAMILIARS } from '../engine/data/familiars';
import { RACES } from '../engine/data/races';
import { featName } from '../engine/data/feats';
import { ARMORS, WEAPONS } from '../engine/data/items';
import { CONSUMABLES } from '../engine/data/consumables';
import { STYLE_LIST } from '../engine/generator';
import { ABILITIES, type Ability } from '../engine/types';
import { newSeed } from '../engine/rng';
import { RaceCards, RaceDetail } from './RaceCards';
import { TraitGuide } from './TraitDialogs';
import { StatSummary } from './Sheet';

const STATUS_NOTE: Record<TraitDef['status'], string> = { in: '', flavour: ' (no effect in the arena)', later: ' (not in the game yet)' };
const SAVE_NAME = { fort: 'Fort', ref: 'Ref', will: 'Will' } as const;
const BAB_NAME = { full: 'full (+1 per level)', threeQuarter: '¾ (medium)', half: '½ (low)' } as const;

export function StepCreator({ classes, totalWins, name, onName, onDone }: {
  classes: string[]; totalWins: number; name: string; onName: (n: string) => void; onDone: (s: CampaignState) => void;
}) {
  const [seed] = useState(newSeed);
  const [d, setD] = useState<Draft>({ classId: 'fighter', styleId: 'sword_board', raceId: 'human', seed, name });
  const [step, setStep] = useState<StepId>('class');
  // After a long step (races), bring the step tabs back into view so the new step starts at its top.
  const navRef = useRef<HTMLElement>(null);
  useEffect(() => { const n = navRef.current; if (n && n.getBoundingClientRect().top < 0) n.scrollIntoView({ block: 'start' }); }, [step]);
  const [difficulty, setDifficulty] = useState<DifficultyId>('beginner');
  const draft = { ...d, name };
  const template = useMemo(() => draftTemplate(draft), [d.classId, d.styleId, d.raceId, seed]); // eslint-disable-line react-hooks/exhaustive-deps
  const built = buildDraft(draft);
  const sheet = built.sheet;
  const sb = buildStatBlock(sheet);
  const set = (p: Partial<Draft>) => setD((x) => ({ ...x, ...p }));
  const idx = STEPS.findIndex((s) => s.id === step);
  const caster = !!casterStatFor(d.classId);
  const go = (i: number) => setStep(STEPS[Math.max(0, Math.min(STEPS.length - 1, i))].id);

  // which steps are untouched (recommended), chosen, or left for later
  const stateOf = (id: StepId): 'later' | 'chosen' | 'rec' | '' => {
    const v = ({ alignment: d.alignment, classChoice: d.classChoice, skills: d.skills, feats: d.feats, traits: d.traits, spells: d.spells, gear: d.gear } as Record<string, unknown>)[id === 'classChoices' ? 'classChoice' : id];
    if (id === 'class' || id === 'race' || id === 'abilities' || id === 'summary') return '';
    if (id === 'spells' && !caster) return '';
    if (id === 'classChoices' && !classChoiceKinds(d.classId).length) return '';
    return v === 'later' ? 'later' : v === undefined ? 'rec' : 'chosen';
  };
  const recommend = (id: StepId) => set(({ alignment: { alignment: undefined }, classChoices: { classChoice: undefined }, skills: { skills: undefined }, feats: { feats: undefined }, traits: { traits: undefined }, spells: { spells: undefined }, gear: { gear: undefined }, abilities: { abilities: undefined, flex: undefined } } as Record<string, Partial<Draft>>)[id] ?? {});
  const later = (id: StepId) => set(({ alignment: { alignment: 'later' }, skills: { skills: 'later' }, feats: { feats: 'later' }, traits: { traits: 'later' }, gear: { gear: 'later' }, classChoices: { classChoice: 'later' }, spells: { spells: 'later' } } as Record<string, Partial<Draft>>)[id] ?? {});
  const quickBuild = () => { setD({ classId: d.classId, styleId: d.styleId, raceId: d.raceId, seed, name }); setStep('summary'); };
  const pickClass = (c: string) => setD({ classId: c, styleId: STYLE_LIST.find((s) => s.classId === c)!.id, raceId: d.raceId, seed, name });

  const pb = pointBuyTotal(sheet.baseAbilities);
  const canStart = pb <= 32 && !!name.trim();
  const meta = STEPS[idx];

  return (
    <div className="step-creator">
      <div className="row-inline">
        <button className="primary" onClick={quickBuild} title="Fill in every step with the recommended build for this class and race, then show the summary">⚡ Quick build</button>
        <span className="small muted">fills every step for a {RACES[d.raceId].name.toLowerCase()} {CLASSES[d.classId].name.toLowerCase()} — you can still change any step.</span>
      </div>
      <nav className="stepper" aria-label="Creation steps" ref={navRef}>
        {STEPS.map((s, i) => {
          const st = stateOf(s.id);
          return (
            <button key={s.id} className={`step-tab ${s.id === step ? 'on' : ''}`} onClick={() => setStep(s.id)} aria-current={s.id === step ? 'step' : undefined}>
              <span className="step-num">{i + 1}</span> {s.title}
              {st === 'later' && <span className="badge-later" title="Left for later: choose it in Training">later</span>}
              {st === 'chosen' && <span className="badge-chosen" title="Your choice">✔</span>}
            </button>
          );
        })}
      </nav>

      <section className="panel step-body">
        <h3>{idx + 1}. {meta.title}</h3>

        {step === 'class' && (
          <>
            <div className="class-cards">
              {classes.map((c) => {
                const k = CLASSES[c];
                return (
                  <button key={c} className={`class-card ${d.classId === c ? 'on' : ''}`} onClick={() => pickClass(c)}>
                    <b>{k.name}</b> <span className="small muted">{k.role}</span>
                    <div className="small">Hit Die d{k.hd} · BAB {BAB_NAME[k.bab]}</div>
                    <div className="small">Good saves: {k.goodSaves.map((x) => SAVE_NAME[x]).join(', ') || 'none'} · {CLASS_SKILLS[c]?.points ?? 2} skills + Int</div>
                    <div className="small muted">{k.blurb}</div>
                  </button>
                );
              })}
            </div>
            <label className="small">Recommended build (fills the other steps; change any of them after)
              <select value={d.styleId} onChange={(e) => setD({ classId: d.classId, styleId: e.target.value, raceId: d.raceId, seed, name })}>
                {STYLE_LIST.filter((s) => s.classId === d.classId).map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
              </select>
            </label>
          </>
        )}

        {step === 'race' && (
          <>
            <RaceCards races={unlockedRaces(totalWins)} value={d.raceId} onPick={(r) => set({ raceId: r, flex: undefined })} />
            {RACES[d.raceId].flexibleBonus && (
              <label className="small">Racial +2 to
                <select value={d.flex ?? template.flexibleAbility} onChange={(e) => set({ flex: e.target.value as Ability })}>
                  {ABILITIES.map((a) => <option key={a} value={a}>{a.toUpperCase()}</option>)}
                </select>
              </label>
            )}
            <RaceDetail raceId={d.raceId} />
          </>
        )}

        {step === 'abilities' && (
          <>
            <p className="small">Point buy: <b className={pb > 32 ? 'warn' : ''}>{pb}/32</b>{pb > 32 ? ' — over budget, lower a score' : ''}. Arena rules: nothing above 18 before racial modifiers.</p>
            <div className="pointbuy">
              {ABILITIES.map((a) => {
                const base = sheet.baseAbilities;
                const bump = (dv: number) => { const v = base[a] + dv; if (v < 7 || v > 18) return; set({ abilities: { ...base, [a]: v } }); };
                return (
                  <div key={a} className="pb-row">
                    <b>{a.toUpperCase()}</b>
                    <button className="ghost" aria-label={`Lower ${a}`} onClick={() => bump(-1)}>−</button>
                    <span>{base[a]}</span>
                    <button className="ghost" aria-label={`Raise ${a}`} onClick={() => bump(1)}>+</button>
                    <span className="small muted">final {sb.abilities[a]} ({sb.mod[a] >= 0 ? '+' : ''}{sb.mod[a]}) · cost {pointCost(base[a])}</span>
                  </div>
                );
              })}
            </div>
          </>
        )}

        {step === 'alignment' && (
          <>
            <p className="small muted">Alignment has no effect on the arena's rules yet; it's part of who your gladiator is.{d.classId === 'cleric' ? ' A cleric channels positive energy if good, negative if evil.' : ''}</p>
            <div className="align-grid">
              {ALIGNMENTS.map((a) => {
                const why = alignmentProblem(d.classId, a.id);
                return <button key={a.id} className={`pick ${sheet.alignment === a.id ? 'on' : ''}`} disabled={!!why} title={why} onClick={() => set({ alignment: a.id })}>{a.name}</button>;
              })}
            </div>
          </>
        )}

        {step === 'classChoices' && <ClassChoices d={d} sheet={sheet} set={set} />}

        {step === 'skills' && <SkillsStep d={d} sheet={sheet} set={set} skills={sb.skills} />}

        {step === 'feats' && <FeatsStep d={d} sheet={sheet} template={template} set={set} />}

        {step === 'traits' && (
          <>
            <TraitGuide classId={d.classId} onUse={(ids) => set({ traits: ids })} />
            <p className="small muted">Up to 2 traits, of different types. Arena rules: no drawbacks, no Adopted, nothing that gives gold or items.</p>
            {(Object.keys(TRAIT_TYPES) as TraitDef['type'][]).map((ty) => (
              <div key={ty}>
                <b>{TRAIT_TYPES[ty]}</b>
                <div className="pick-list">
                  {ARENA_TRAITS.filter((t) => t.type === ty).map((t) => {
                    const cur = sheet.traits ?? [];
                    const on = cur.includes(t.id);
                    const next = on ? cur.filter((x) => x !== t.id) : [...cur.filter((x) => TRAITS[x].type !== ty), t.id].slice(-2);
                    return (
                      <button key={t.id} className={`pick ${on ? 'on' : ''} ${t.status !== 'in' ? 'dim' : ''}`} onClick={() => set({ traits: next })} title={t.note}>
                        <b>{t.name}</b><span className="small">{t.rule}{STATUS_NOTE[t.status]}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
            {traitProblem(sheet.traits ?? []) && <p className="warn small">{traitProblem(sheet.traits ?? [])}</p>}
          </>
        )}

        {step === 'spells' && <SpellsStep d={d} sheet={sheet} priority={built.spellPriority} set={set} />}

        {step === 'gear' && (
          <>
            <p className="small muted">Everyone starts with 500 gp and buys at list price (arena rule). The recommended kit is bought for you; or keep just a weapon and shop in the Market yourself.</p>
            <div className="kv"><span>Weapons</span><span>{sheet.weapons.map((w) => WEAPONS[w.id]?.name).join(', ')}</span></div>
            <div className="kv"><span>Armor</span><span>{sheet.armor ? ARMORS[sheet.armor.id]?.name : '—'}{sheet.shield ? `, ${ARMORS[sheet.shield.id]?.name}` : ''}</span></div>
            <div className="kv"><span>Items</span><span>{(sheet.items ?? []).map((i) => CONSUMABLES[i]?.name ?? i).join(', ') || '—'}</span></div>
            <div className="kv"><span>Gold left</span><span>{sheet.gold} gp</span></div>
          </>
        )}

        {step === 'summary' && (
          <>
            <div className="row-inline">
              <label>Name <input value={name} onChange={(e) => onName(e.target.value)} placeholder="Your gladiator's name" /></label>
              <label>Difficulty
                <select value={difficulty} onChange={(e) => setDifficulty(e.target.value as DifficultyId)}>
                  {(Object.keys(DIFFICULTIES) as DifficultyId[]).map((k) => {
                    const open = DIFFICULTY_UNLOCKS[k].level <= 1;
                    return <option key={k} value={k} disabled={!open}>{open ? DIFFICULTIES[k].label : `🔒 ${DIFFICULTIES[k].label} (${unlockText(k)})`}</option>;
                  })}
                </select>
              </label>
            </div>
            <p className="small">{RACES[d.raceId].name} {CLASSES[d.classId].name}{schoolOf(sheet) ? ` (${SCHOOLS[schoolOf(sheet)!].name.toLowerCase()})` : ''} · {sheet.alignment ? ALIGNMENTS.find((a) => a.id === sheet.alignment)?.name : 'alignment later'} · traits: {(sheet.traits ?? []).map((t) => TRAITS[t]?.name).join(', ') || '—'}</p>
            {!!sheet.open?.length && <p className="small"><span className="badge-later">later</span> Waiting for you in Training: {sheet.open.map((o) => OPEN_LABEL[o as OpenChoice] ?? o).join(', ')}. Until then they give no bonus.</p>}
            {!!built.recommended.length && <p className="small"><span className="badge-rec">recommended</span> Filled in for you: {built.recommended.map((r) => (r === 'spells' ? 'spells' : 'class choices')).join(' and ')}. Free to change in Training until your first bout.</p>}
            <StatSummary sb={sb} sheet={sheet} />
          </>
        )}

        <div className="step-foot">
          <button className="ghost" disabled={idx === 0} onClick={() => go(idx - 1)}>← Back</button>
          {stateOf(step) !== '' && <button className="ghost" onClick={() => recommend(step)} title="Fill this step from the recommended build">★ Recommended</button>}
          {step === 'abilities' && <button className="ghost" onClick={() => recommend(step)}>★ Recommended</button>}
          {(meta.optional || meta.required) && stateOf(step) !== '' && (
            <button className="ghost" onClick={() => later(step)} title={meta.optional ? 'Leave it open: choose it in Training (no bonus until then)' : 'Use the recommended picks for now: free to change until your first bout'}>⏳ Choose later</button>
          )}
          {step !== 'summary'
            ? <button className="primary" onClick={() => go(idx + 1)}>Next: {STEPS[idx + 1].title} →</button>
            : <button className="primary" disabled={!canStart} onClick={() => onDone(finishDraft(draft, difficulty))}>Enter the Colosseum ⚔</button>}
          {step === 'summary' && !name.trim() && <span className="small warn">Name your gladiator first.</span>}
          {step === 'summary' && pb > 32 && <span className="small warn">Point buy over 32: fix it in step 3.</span>}
        </div>
      </section>
    </div>
  );
}

function ClassChoices({ d, sheet, set }: { d: Draft; sheet: ReturnType<typeof buildDraft>['sheet']; set: (p: Partial<Draft>) => void }) {
  const kinds = classChoiceKinds(d.classId);
  const cur: ClassChoice = d.classChoice && d.classChoice !== 'later' ? d.classChoice : {};
  const put = (p: ClassChoice) => set({ classChoice: { ...cur, ...p } });
  if (!kinds.length) return <p className="small">A {CLASSES[d.classId].name.toLowerCase()} has no extra choices at 1st level{d.classId === 'fighter' ? ' (the bonus combat feat is in the Feats step)' : ''}. Press Next.</p>;
  return (
    <div className="slot-grid">
      {kinds.includes('domains') && [0, 1].map((i) => (
        <label key={i}>Domain {i + 1}
          <select value={sheet.domains?.[i] ?? ''} onChange={(e) => { const doms = [...(sheet.domains ?? ['', ''])]; doms[i] = e.target.value; put({ domains: doms }); }}>
            {Object.entries(DOMAINS).map(([id, dm]) => <option key={id} value={id} disabled={sheet.domains?.[1 - i] === id}>{dm.name}</option>)}
          </select>
          <span className="small muted">{DOMAINS[sheet.domains?.[i] ?? '']?.blurb}</span>
        </label>
      ))}
      {kinds.includes('favoredEnemies') && (
        <label>Favored enemy
          <select value={sheet.favoredEnemies?.[0] ?? ''} onChange={(e) => put({ favoredEnemies: [e.target.value, ...(sheet.favoredEnemies ?? []).slice(1)] })}>
            {Object.entries(FAVORED_ENEMIES).map(([id, n]) => <option key={id} value={id}>{n}</option>)}
          </select>
          <span className="small muted">+2 on attack and damage against that kind of foe. Your combat style comes with the recommended build.</span>
        </label>
      )}
      {kinds.includes('curse') && (
        <label>Oracle's curse
          <select value={sheet.curse ?? ''} onChange={(e) => put({ curse: e.target.value })}>
            {Object.values(CURSES).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <span className="small muted">{CURSES[sheet.curse ?? '']?.desc} Mystery: the recommended build's.</span>
        </label>
      )}
      {kinds.includes('familiar') && (
        <label>Arcane bond: familiar
          <select value={sheet.familiar ?? ''} onChange={(e) => put({ familiar: e.target.value })}>
            {Object.values(FAMILIARS).map((f) => <option key={f.id} value={f.id}>{f.name} ({f.masterBonus})</option>)}
          </select>
          <span className="small muted">Arena rule: familiars have half hit points. A bonded object (bought, not free) isn't in the game yet.</span>
        </label>
      )}
      {kinds.includes('familiar') && schoolOf(sheet) && (
        <SchoolPick value={{ school: cur.school, opposition: cur.opposition, schoolOption: cur.schoolOption }} onChange={(v) => put({ school: v.school, opposition: v.opposition, schoolOption: v.schoolOption })} />
      )}
      {kinds.includes('mutagen') && (
        <label>Mutagen boosts
          <select value={sheet.mutagen ?? 'str'} onChange={(e) => put({ mutagen: e.target.value as 'str' | 'dex' | 'con' })}>
            <option value="str">Strength</option><option value="dex">Dexterity</option><option value="con">Constitution</option>
          </select>
        </label>
      )}
    </div>
  );
}

function SkillsStep({ d, sheet, set, skills }: { d: Draft; sheet: ReturnType<typeof buildDraft>['sheet']; set: (p: Partial<Draft>) => void; skills: Record<SkillId, number> }) {
  const { usable, extra, budget } = skillChoices(sheet);
  const chosen: SkillId[] = d.skills && d.skills !== 'later' ? d.skills : d.skills === 'later' ? [] : recommendedSkills(sheet);
  const cs = CLASS_SKILLS[d.classId]?.classSkills ?? [];
  const toggle = (s: SkillId) => set({ skills: chosen.includes(s) ? chosen.filter((x) => x !== s) : chosen.length < usable ? [...chosen, s] : chosen });
  return (
    <>
      <p className="small">You train <b>{budget}</b> skill{budget > 1 ? 's' : ''} ({CLASS_SKILLS[d.classId]?.points ?? 2} for your class + Int{d.raceId === 'human' ? ' + 1 human' : ''}). A trained skill gets 1 rank per level; a class skill (★) also gets +3. {extra ? `The game uses only these five skills: your other ${extra} go to skills with no effect in the arena.` : ''}</p>
      <div className="pick-list">
        {SKILL_IDS.map((s) => (
          <button key={s} className={`pick ${chosen.includes(s) ? 'on' : ''}`} onClick={() => toggle(s)}>
            <b>{cs.includes(s) ? '★ ' : ''}{SKILLS[s].name}</b><span className="small">total {skills[s] >= 0 ? '+' : ''}{skills[s]}</span>
          </button>
        ))}
      </div>
      <p className="small muted">{chosen.length}/{usable} chosen.</p>
      <FavoredPick value={d.favored ?? 'hp'} useful={favoredSkillUseful(sheet)} onPick={(v) => set({ favored: v, ...(v === 'hp' && d.skills && d.skills !== 'later' ? { skills: d.skills.slice(0, skillChoices({ ...sheet, favoredBonus: undefined }).usable) } : {}) })} />
    </>
  );
}

function FeatsStep({ d, sheet, template, set }: { d: Draft; sheet: ReturnType<typeof buildDraft>['sheet']; template: ReturnType<typeof draftTemplate>; set: (p: Partial<Draft>) => void }) {
  const budget = featBudget(sheet);
  const chosen = d.feats === 'later' ? [] : sheet.feats;
  const elig = eligibleFeats({ ...sheet, feats: chosen });
  const weapon = sheet.weapons[0]?.id ?? 'longsword';
  const add = (f: { id: string; param?: string }) => { if (chosen.length >= budget.total) return; set({ feats: [...chosen, f.param === 'weapon' ? `${f.id}:${weapon}` : f.param === 'school' ? `${f.id}:enchantment` : f.id] }); };
  return (
    <>
      <p className="small">{budget.total} feat{budget.total > 1 ? 's' : ''} at 1st level: {budget.general} general{sheet.raceId === 'human' ? ' (incl. the human bonus feat)' : ''}{budget.bonus ? ` + ${budget.bonus} bonus (${budget.bonusKind})` : ''}. Only feats you qualify for are shown. Crafting feats are banned in the arena.</p>
      <div className="chips">
        {chosen.map((f, i) => <button key={`${f}${i}`} className="pick on" onClick={() => set({ feats: chosen.filter((_, j) => j !== i) })} title="Remove">{featName(f, (w) => WEAPONS[w]?.name ?? w)} ✕</button>)}
        {!chosen.length && <span className="small muted">No feats chosen yet.</span>}
      </div>
      {chosen.length < budget.total && (
        <>
          <b className="small">Choose {budget.total - chosen.length} more</b>
          <div className="pick-list">
            {elig.map((f) => <button key={f.id} className="pick" onClick={() => add(f)}><b>{f.name}{f.param === 'weapon' ? ` (${WEAPONS[weapon]?.name})` : ''}</b><span className="small">{f.desc}</span></button>)}
          </div>
        </>
      )}
      <p className="small muted">Recommended: {template.feats.map((f) => featName(f, (w) => WEAPONS[w]?.name ?? w)).join(', ') || '—'}</p>
    </>
  );
}

function SpellsStep({ d, sheet, priority, set }: { d: Draft; sheet: ReturnType<typeof buildDraft>['sheet']; priority?: string[][]; set: (p: Partial<Draft>) => void }) {
  if (!casterStatFor(d.classId)) return <p className="small">A {CLASSES[d.classId].name.toLowerCase()} casts no spells. Press Next.</p>;
  const spont = isSpontaneous(d.classId);
  const alch = d.classId === 'alchemist';
  const perDay = spellsPerDay(d.classId, 1, sheet.archetype);
  const pri = priority ?? [];
  const toggle = (L: number, id: string) => {
    const next = perDay.map((_, i) => [...(pri[i] ?? [])]);
    next[L] = next[L].includes(id) ? next[L].filter((x) => x !== id) : [...next[L], id];
    set({ spells: next });
  };
  return (
    <>
      <p className="small muted">{spont ? 'Pick the spells you know; in a fight you cast any of them from a free slot.' : `Pick the ${alch ? 'formulae' : 'spells'} to prepare; slots are filled from your picks in order.`} You can change them in Training before every bout.</p>
      {perDay.map((_, L) => {
        if (alch && L === 0) return null;
        const list = Object.values(SPELLS).filter((s) => spellLevelFor(s, d.classId) === L);
        if (!list.length) return null;
        return (
          <div key={L} className="spell-level">
            <b>{L === 0 ? 'Cantrips / orisons' : `Level ${L}`}</b> <span className="small muted">{spont ? 'known' : 'prepared'}: {((spont ? sheet.spellsKnown : sheet.spells)?.[L] ?? []).map((id) => SPELLS[id]?.name).join(', ') || '—'}</span>
            <div className="pick-list">
              {list.map((s) => {
                const n = pri[L]?.indexOf(s.id) ?? -1;
                // a pick that got no slot (earlier picks filled them) says so, so it isn't mistaken for prepared
                const noSlot = n >= 0 && !spont && !(sheet.spells?.[L] ?? []).includes(s.id);
                return (
                  <button key={s.id} className={`pick ${n >= 0 ? 'on' : ''} ${noSlot ? 'noslot' : ''}`} onClick={() => toggle(L, s.id)}>
                    <b>{n >= 0 ? `#${n + 1} ` : ''}{s.name}</b>
                    {noSlot && <span className="small warn">No free slot: remove an earlier pick to prepare it.</span>}
                    <span className="small">{s.desc}</span>
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </>
  );
}
