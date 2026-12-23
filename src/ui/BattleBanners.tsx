// Banners over the battle map (BATTLE_VISUALS_PLAN B6.1, B6.2): the ability bar (FFT names the spell or ability as it is
// used), the round sweep and the bout intro. Drawn over the map in screen space, so they keep their size at any zoom.
// Battle effects Off: none of them; Reduced: they fade in place instead of sliding.
import { useEffect, useRef, useState } from 'react';
import type { BattleState } from '../engine/combat';
import type { FxMode } from './BattleFx';
import { introLine, type AbilityBanner } from './bannerPick';
import { spellArtFor, spellSchoolOf } from './itemArt';

export function BattleBanners({ st, banner, fx }: { st: BattleState; banner: AbilityBanner | null; fx: FxMode }) {
  // the round sweep: each new round (not on opening a bout already under way)
  const [sweep, setSweep] = useState<{ n: number; key: number } | null>(null);
  const lastRound = useRef(st.round);
  useEffect(() => {
    if (st.round === lastRound.current) return;
    const grew = st.round > lastRound.current; lastRound.current = st.round;
    if (!grew || st.over) return;
    setSweep({ n: st.round, key: Date.now() });
    const t = setTimeout(() => setSweep(null), 1300);
    return () => clearTimeout(t);
  }, [st.round]); // eslint-disable-line react-hooks/exhaustive-deps
  // the bout intro: only on a fresh bout (round 1, nobody has acted yet)
  const fresh = st.round <= 1 && !st.over && !st.log.some((e) => e.kind === 'narration' && e.round >= 1 && !!e.mech?.length);
  const [intro, setIntro] = useState(() => fresh ? introLine(st) : null);
  useEffect(() => { if (!intro) return; const t = setTimeout(() => setIntro(null), 2200); return () => clearTimeout(t); }, [intro]);
  // the ability bar: shown for a moment after each new banner
  const [bar, setBar] = useState<AbilityBanner | null>(null);
  useEffect(() => {
    if (!banner) return;
    setBar(banner);
    const t = setTimeout(() => setBar(null), 1700);
    return () => clearTimeout(t);
  }, [banner?.key]); // eslint-disable-line react-hooks/exhaustive-deps

  if (fx === 'off') return null;
  const motion = fx === 'full' ? ' bb-move' : '';
  const art = bar?.spell ? spellArtFor(bar.spell) : undefined;
  return (
    <div className="battle-banners" aria-live="polite">
      {bar && (
        <div key={bar.key} className={`bb-ability team-${bar.team}${motion}`}>
          {art ? <img className={`bb-icon spell-icon school-${spellSchoolOf(bar.spell!)}`} src={art} alt="" width={24} height={24} /> : <span className="bb-mark" aria-hidden>✦</span>}
          <span className="bb-name">{bar.text}</span>
          <span className="bb-by">{bar.by}</span>
        </div>
      )}
      {sweep && !intro && <div key={sweep.key} className={`bb-round${motion}`}><span>ROUND {sweep.n}</span></div>}
      {intro && (
        <div className={`bb-intro${motion}`} onClick={() => setIntro(null)} role="button" tabIndex={0} title="Click to skip">
          <span className="bb-side team-A">{intro.a}</span>
          <span className="bb-vs">VS</span>
          <span className="bb-side team-B">{intro.b}</span>
          <span className="bb-fight">FIGHT!</span>
        </div>
      )}
    </div>
  );
}
