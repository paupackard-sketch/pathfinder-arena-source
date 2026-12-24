// First-bout tour: a few short tips that light up each part of the battle screen in turn.
// Shown once (Settings → "Show the battle tour"); Skip or finishing it turns it off.
import { useEffect, useState } from 'react';

export interface TourStep { sel: string; title: string; text: string }

export const TOUR_STEPS: TourStep[] = [
  { sel: '.map-wrap', title: 'The arena', text: 'Your gladiator and the foe on the map. When you pick a card, lit squares show where you can go, and white corners mark the foes you can hit. On your turn a menu opens beside your gladiator: click Attack, then a marked foe. Click a figure to read its sheet.' },
  { sel: '.hud-rail', title: 'More information', text: 'Click an icon to open a panel, and again to close it: the fighters and your odds, all your actions, the coach, the battle log, options, and the character sheet.' },
  { sel: '.initiative', title: 'Turn order', text: 'Who acts when, highest initiative first. Click a portrait for that gladiator’s sheet.' },
  { sel: '.economy', title: 'Your actions this turn', text: 'Each turn you get a standard action, a move action, a 5-foot step and a swift action. Green chips are actions you can still take this turn; used ones are crossed out. Hover a chip to see what it does. Press End turn (or Enter) when you are done.' },
  { sel: '.cmd-menu', title: 'Your turn menu', text: 'Move opens your movement cards; Act opens attacks, maneuvers, magic and items. End turn when you are done; Status shows your sheet. After a move, Undo move takes it back if nothing was rolled. Keys: 1–4, U to undo, Esc or Backspace to go back. Inside, 1–9 pick a card; right-click a card for its full rule card.' },
  { sel: '.coach', title: 'The coach', text: 'Suggests a good move and explains the rule behind it. “Do it” plays the move for you. You can turn the coach off in Settings.' },
  { sel: '.log', title: 'What happened', text: 'Every roll, forum-style. You can also type what you want to do in plain words, or /help for the commands.' },
];

export function BattleTour({ onDone }: { onDone: () => void }) {
  // The battle screen is drawn after this component's first render, so look for its parts once mounted.
  const [steps, setSteps] = useState<TourStep[]>([]);
  useEffect(() => { setSteps(TOUR_STEPS.filter((s) => document.querySelector(s.sel))); }, []);
  const [i, setI] = useState(0);
  const step = steps[Math.min(i, steps.length - 1)];

  useEffect(() => {
    if (!step) return;
    const el = document.querySelector(step.sel);
    el?.classList.add('tour-spot');
    el?.scrollIntoView?.({ block: 'nearest' });
    return () => el?.classList.remove('tour-spot');
  }, [step]);

  if (!step) return null;
  const last = i >= steps.length - 1;
  return (
    <div className="tour-box panel" role="dialog" aria-label="Battle tour">
      <div className="small muted">Tour {i + 1} / {steps.length}</div>
      <b>{step.title}</b>
      <p className="small">{step.text}</p>
      <div className="row">
        <button className="ghost small" onClick={onDone}>Skip tour</button>
        <span className="spacer" />
        {i > 0 && <button className="small" onClick={() => setI(i - 1)}>Back</button>}
        <button className="primary small" onClick={() => (last ? onDone() : setI(i + 1))}>{last ? 'Let’s fight ⚔' : 'Next'}</button>
      </div>
    </div>
  );
}
