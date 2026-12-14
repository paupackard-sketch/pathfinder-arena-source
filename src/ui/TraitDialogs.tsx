// Traits (A3, 2026-12-14): the lock warning before the first bout, the beginner's free change after it, the trait
// picker with its price, and the current traits with a "Change traits" button. Rules in engine/campaign.ts.
import { useState } from 'react';
import {
  RETRAIN_FEAT_COST, beginnerTraitHelp, changeTraits, declineTraitOffer, freeTraitChange, traitChangeBlocked, traitChangeCost,
  type BoutOffer, type CampaignState,
} from '../engine/campaign';
import { freeChanges, isOpen, recommendedTraits } from '../engine/creation';
import { CLASSES, casterStatFor } from '../engine/data/classes';
import { ARENA_TRAITS, TRAITS, TRAIT_TYPES, traitProblem, type TraitDef } from '../engine/data/traits';

type Mutate = (f: (s: CampaignState) => void) => void;

const traitNames = (ids?: string[]) => (ids ?? []).map((t) => TRAITS[t]?.name ?? t).join(', ') || 'none';

/** What changing traits costs, in words. */
export function traitPriceText(st: CampaignState): string {
  if (freeChanges(st)) return 'free until your first fight';
  if (isOpen(st.gladiator, 'traits')) return 'free (you left this for later)';
  if (freeTraitChange(st)) return 'free once (beginner help)';
  return `${traitChangeCost(st)} gp (retraining)`;
}

/** The hero's traits, with a Change traits button (greyed out, with the reason, when it can't be used). */
export function TraitsLine({ state, onChange }: { state: CampaignState; onChange: () => void }) {
  const why = traitChangeBlocked(state);
  return (
    <div className="traits-line">
      <b>Traits:</b> {traitNames(state.gladiator.traits)}{' '}
      <button className="ghost small" disabled={!!why} title={why ?? `Change your traits: ${traitPriceText(state)}`} onClick={onChange}>Change traits ({traitPriceText(state)})</button>
      {why && <span className="small muted"> {why}</span>}
    </div>
  );
}

/** Pick up to 2 traits of different types; nothing is spent until Save. */
export function TraitPicker({ state, mutate }: { state: CampaignState; mutate: Mutate }) {
  const g = state.gladiator;
  const [draft, setDraft] = useState<string[] | null>(null);
  const cur = draft ?? g.traits ?? [];
  const changed = !!draft && [...draft].sort().join() !== [...(g.traits ?? [])].sort().join();
  const problem = traitProblem(cur);
  const blocked = traitChangeBlocked(state);
  return (
    <div className="trait-picker">
      <p className="small muted">Traits are small bonuses from your hero's past: up to 2, of different types. Changing them now: <b>{traitPriceText(state)}</b>.</p>
      {(Object.keys(TRAIT_TYPES) as TraitDef['type'][]).map((ty) => (
        <div key={ty} className="small">
          {TRAIT_TYPES[ty]}:
          <div className="pick-list">
            {ARENA_TRAITS.filter((t) => t.type === ty).map((t) => {
              const on = cur.includes(t.id);
              const next = on ? cur.filter((x) => x !== t.id) : [...cur.filter((x) => TRAITS[x].type !== ty), t.id].slice(-2);
              return <button key={t.id} className={`pick ${on ? 'on' : ''} ${t.status !== 'in' ? 'dim' : ''}`} onClick={() => setDraft(next)}><b>{t.name}</b><span className="small">{t.rule}</span></button>;
            })}
          </div>
        </div>
      ))}
      {problem && <p className="warn small">{problem}</p>}
      <div className="row-inline">
        <button className="primary small" disabled={!changed || !!problem || !!blocked} title={blocked ?? undefined}
          onClick={() => { mutate((s) => changeTraits(s, cur)); setDraft(null); }}>Save traits ({traitPriceText(state)})</button>
        {changed && <button className="ghost small" onClick={() => setDraft(null)}>Undo</button>}
        {blocked && changed && <span className="small muted">{blocked}</span>}
      </div>
    </div>
  );
}

/** Before the bout that locks the traits: "Do you want to change your traits?" */
export function TraitLockDialog({ state, offer, onFight, onChange, onBack }: {
  state: CampaignState; offer: BoutOffer; onFight: (o: BoutOffer) => void; onChange: () => void; onBack: () => void;
}) {
  const beginner = beginnerTraitHelp(state);
  return (
    <div className="modal-backdrop" onClick={onBack}>
      <div className="modal trait-lock" role="dialog" aria-label="Traits lock after your first fight" onClick={(e) => e.stopPropagation()}>
        <h3>Do you want to change your traits?</h3>
        <p>Your traits: <b>{traitNames(state.gladiator.traits)}</b>.</p>
        <p>Traits can't be changed for free after your first fight.{' '}
          {beginner
            ? <>With beginner help you'll get <b>one free change</b> after it; after that, changing them is retraining: 50 gp × your level ({RETRAIN_FEAT_COST(state.gladiator.level)} gp now).</>
            : <>After it, changing them is retraining: 50 gp × your level ({RETRAIN_FEAT_COST(state.gladiator.level)} gp now).</>}
        </p>
        <div className="modal-actions">
          <button className="ghost" onClick={onBack}>Go back</button>
          <button className="ghost" onClick={onChange}>Change traits</button>
          <button className="primary" autoFocus onClick={() => onFight(offer)}>Keep them and fight ⚔</button>
        </div>
      </div>
    </div>
  );
}

/** After the first bout, with beginner help: one free change, offered once. */
export function TraitOfferDialog({ state, mutate, onChange }: { state: CampaignState; mutate: Mutate; onChange: () => void }) {
  return (
    <div className="modal-backdrop">
      <div className="modal trait-offer" role="dialog" aria-label="Change your traits?">
        <h3>Do you want to change your traits?</h3>
        <p>Your traits: <b>{traitNames(state.gladiator.traits)}</b>.</p>
        <p>Now that you've had a fight, beginner help gives you <b>one free change</b>. After that, changing traits is retraining: 50 gp × your level ({RETRAIN_FEAT_COST(state.gladiator.level)} gp now). You can also use the free change later, in Training.</p>
        <div className="modal-actions">
          <button className="ghost" onClick={() => mutate((s) => declineTraitOffer(s))}>No, keep them</button>
          <button className="primary" autoFocus onClick={() => { mutate((s) => declineTraitOffer(s)); onChange(); }}>Change traits</button>
        </div>
      </div>
    </div>
  );
}

const WHY: Record<string, string> = {
  reactionary: 'you act earlier in each fight (+2 initiative)',
  focused_mind: 'your spells are less likely to fail when you cast next to a foe (+2 concentration)',
  indomitable_faith: 'you resist mind spells such as Sleep a little better (+1 Will saves)',
};

/** Creator's Traits step: what traits are, a beginner pick for this class, and the lock rule. Can be hidden. */
export function TraitGuide({ classId, onUse }: { classId: string; onUse: (ids: string[]) => void }) {
  const [hidden, setHidden] = useState(false);
  if (hidden) return <p className="small"><button className="ghost small" onClick={() => setHidden(false)}>ⓘ What are traits?</button></p>;
  const rec = recommendedTraits(!!casterStatFor(classId) && classId !== 'alchemist');
  return (
    <div className="trait-guide panel">
      <b>ⓘ What are traits?</b>
      <p className="small">Traits are two small bonuses from your hero's past, like "grew up in a busy city" or "trained in a temple". Each gives a little edge, such as +2 initiative.</p>
      <p className="small">Good picks for a beginner {CLASSES[classId]?.name ?? ''}: {rec.map((t, i) => <span key={t}>{i ? ' and ' : ''}<b>{TRAITS[t]?.name}</b> ({WHY[t] ?? TRAITS[t]?.rule})</span>)}.</p>
      <p className="small"><b>Heads up:</b> traits are free to change until your first fight. After it, Normal difficulty gives you one free change; then changing them costs gold (retraining).</p>
      <div className="row-inline">
        <button className="small" onClick={() => onUse(rec)}>Use these picks</button>
        <button className="ghost small" onClick={() => setHidden(true)}>Hide guide</button>
      </div>
    </div>
  );
}
