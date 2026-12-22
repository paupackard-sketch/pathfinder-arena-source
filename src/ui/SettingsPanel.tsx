import { useEffect } from 'react';
import type { Settings } from './settings';
import { playSfx } from './audio';
import { TRACKS, trackLabel } from './music';

export function SettingsPanel({ settings, onChange, onClose }: { settings: Settings; onChange: (s: Settings) => void; onClose: () => void }) {
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => onChange({ ...settings, [k]: v });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal settings-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Settings">
        <h2>Settings</h2>
        <div className="settings-body">
        <label className="row">Sound effects
          <input type="range" min={0} max={1} step={0.05} value={settings.sfx} onChange={(e) => set('sfx', +e.target.value)} onMouseUp={() => playSfx('hit')} />
        </label>
        <label className="row">Arena music
          <input type="range" min={0} max={1} step={0.05} value={settings.music} onChange={(e) => set('music', +e.target.value)} />
        </label>
        <label className="row">Battle track
          <select value={settings.musicTrack} onChange={(e) => set('musicTrack', e.target.value)}>
            <option value="auto">Auto (matches the arena)</option>
            {Object.keys(TRACKS).sort().map((t) => <option key={t} value={t}>{trackLabel(t)}</option>)}
          </select>
        </label>
        <label className="row">AI speed
          <select value={settings.aiSpeed} onChange={(e) => set('aiSpeed', e.target.value as Settings['aiSpeed'])}>
            <option value="slow">Slow</option><option value="normal">Normal</option><option value="fast">Fast</option><option value="instant">Instant</option>
          </select>
        </label>
        <label className="row"><span>Message windows (foes · what just happened · your party)</span>
          <input type="checkbox" checked={settings.messageWindows} onChange={(e) => set('messageWindows', e.target.checked)} />
        </label>
        <label className="row"><span>Full battle log (scrolling; off = message windows only, the log opens from a button)</span>
          <input type="checkbox" checked={settings.fullLog} onChange={(e) => set('fullLog', e.target.checked)} />
        </label>
        <label className="row"><span>Map labels: names, status icons, damage pop-ups</span>
          <input type="checkbox" checked={settings.mapLabels} onChange={(e) => set('mapLabels', e.target.checked)} />
        </label>
        <label className="row">Confirm attacks (click the target twice)
          <select value={settings.confirmTargets} onChange={(e) => set('confirmTargets', e.target.value as Settings['confirmTargets'])}>
            <option value="auto">Auto: with beginner help (Normal) and in Sandbox</option>
            <option value="always">Always</option>
            <option value="never">Never: one click acts</option>
          </select>
        </label>
        <label className="row"><span>Gamepad in battle (D-pad/stick move, A act, B back, X Move, Y Act, LB/RB zoom)</span>
          <input type="checkbox" checked={settings.gamepad} onChange={(e) => set('gamepad', e.target.checked)} />
        </label>
        <label className="row"><span>Rewind: go back to one of your recent turns (Sandbox and easier campaign modes; a few times per bout)</span>
          <input type="checkbox" checked={settings.rewind} onChange={(e) => set('rewind', e.target.checked)} />
        </label>
        <label className="row"><span>Status words over figures (HELD 3, PRONE…); off: small emoji icons</span>
          <input type="checkbox" checked={settings.statusWords} onChange={(e) => set('statusWords', e.target.checked)} />
        </label>
        <label className="row"><span>Command menu opens further windows beside your figure (Act ▸ group ▸ action); off: Act opens the action deck on the right</span>
          <input type="checkbox" checked={settings.cascadeMenu} onChange={(e) => set('cascadeMenu', e.target.checked)} />
        </label>
        <label className="row"><span>Command menu beside your figure on the map (the menu in the action deck stays)</span>
          <input type="checkbox" checked={settings.floatMenu} onChange={(e) => set('floatMenu', e.target.checked)} />
        </label>
        <label className="row">Map highlight colours
          <select value={settings.mapColours} onChange={(e) => set('mapColours', e.target.value as Settings['mapColours'])}>
            <option value="tactics">Tactics: blue moves, red provokes, yellow-green targets, orange aimed</option>
            <option value="colourblind">Colour-blind friendly: sky-blue moves, vermilion provokes, green targets, yellow aimed</option>
            <option value="classic">Classic: green moves, orange provokes, red target rings</option>
          </select>
        </label>
        <label className="row"><span>"What to do now" prompt over the map (off: the older status sentence)</span>
          <input type="checkbox" checked={settings.promptPill} onChange={(e) => set('promptPill', e.target.checked)} />
        </label>
        <label className="row">Map art
          <select value={settings.artStyle} onChange={(e) => set('artStyle', e.target.value as Settings['artStyle'])}>
            <option value="arena">Arena tileset (new)</option>
            <option value="tiles">Pixel tiles (Kenney Tiny Dungeon)</option>
            <option value="drawn">Simple drawn map</option>
          </select>
        </label>
        <label className="row"><span>Figures on the Arena tileset</span>
          <select value={settings.figures} onChange={(e) => set('figures', e.target.value as Settings['figures'])}>
            <option value="lpc">LPC figures that follow race and gear (pixel gladiators)</option>
            <option value="lpcClass">LPC figures, one per class (older)</option>
            <option value="kenney">Kenney tokens</option>
          </select>
        </label>
        <label className="row"><span>Battle effects (arrows, spells, potions)</span>
          <select value={settings.battleFx} onChange={(e) => set('battleFx', e.target.value as Settings['battleFx'])}>
            <option value="full">Full: things fly, spells burst</option>
            <option value="reduced">Reduced: short flashes, nothing flies</option>
            <option value="off">Off (older look)</option>
          </select>
        </label>
        <label className="row"><span>Menu look</span>
          <select value={settings.menuSkin} onChange={(e) => set('menuSkin', e.target.value as Settings['menuSkin'])}>
            <option value="16bit">16-bit: blue windows, silver frames</option>
            <option value="brass">Slate and brass (older)</option>
          </select>
        </label>
        <label className="row"><span>Portraits</span>
          <select value={settings.portraits} onChange={(e) => set('portraits', e.target.value as Settings['portraits'])}>
            <option value="figure">Same as the map figure</option>
            <option value="art">Painted pixel portraits (older)</option>
          </select>
        </label>
        <label className="row"><span>Pixel victory scene at the end of a bout</span>
          <input type="checkbox" checked={settings.victoryScene} onChange={(e) => set('victoryScene', e.target.checked)} />
        </label>
        <label className="row"><span>Show dice & mechanics in the log</span>
          <input type="checkbox" checked={settings.showDice} onChange={(e) => set('showDice', e.target.checked)} />
        </label>
        <label className="row"><span>Show threatened squares</span>
          <input type="checkbox" checked={settings.showThreat} onChange={(e) => set('showThreat', e.target.checked)} />
        </label>
        <label className="row"><span>Coach: suggest a move and explain the rules (great for new players)</span>
          <input type="checkbox" checked={settings.coach} onChange={(e) => set('coach', e.target.checked)} />
        </label>
        <label className="row"><span>Show the battle-screen tour on the next bout</span>
          <input type="checkbox" checked={settings.battleTour} onChange={(e) => set('battleTour', e.target.checked)} />
        </label>
        <label className="row"><span>Hero points in Sandbox bouts (Pathfinder optional rule; off = forum rules)</span>
          <input type="checkbox" checked={settings.heroPointsSandbox} onChange={(e) => set('heroPointsSandbox', e.target.checked)} />
        </label>
        <label className="row"><span>Ask before an action that provokes</span>
          <input type="checkbox" checked={settings.confirmProvoke} onChange={(e) => set('confirmProvoke', e.target.checked)} />
        </label>
        <label className="row">Round limit with a human player
          <select value={settings.humanRoundCap} onChange={(e) => set('humanRoundCap', +e.target.value)}>
            <option value={0}>None</option><option value={30}>30 rounds</option><option value={50}>50 rounds</option><option value={100}>100 rounds</option>
          </select>
        </label>
        <label className="row"><span>House rule: coup de grace crits at full damage (next bout)</span>
          <input type="checkbox" checked={settings.cdgMaxDamage} onChange={(e) => set('cdgMaxDamage', e.target.checked)} />
        </label>
        <p className="muted small">Art: “Tiny Dungeon” by Kenney (kenney.nl, CC0); map figures made with the Liberated Pixel Cup character generator (LPC artists, GPL 3.0 / CC-BY-SA 3.0, recoloured); creature figures from “LPC animals 2022” by tapatilorenzo and Sevarihk (CC-BY 4.0), “Rat, Cat and Dog” by Reemax (CC-BY 3.0) and “LPC Monsters” by bluecarrot16 after Charles Sanchez (CC-BY-SA 3.0); colosseum grounds from “LPC Tile Atlas” 1 and 2 compiled by adrix89 (Liberated Pixel Cup artists: Sharm, Casper Nilsson, Daniel Eddeland and others, CC-BY-SA 3.0 / GPL 3.0) and “LPC compatible Ancient Greek Architecture” by TheraHedwig (CC-BY-SA 3.0 / GPL 3.0); other art AI-generated for this game. Menu font: “Pixelify Sans” by Stefie Justprince (SIL Open Font License 1.1). Music: “RPG music” MIDI files. Full credits and the game's source code (GPL 3.0): <a href="https://github.com/paupackard-sketch/pathfinder-arena-source" target="_blank" rel="noopener noreferrer">github.com/paupackard-sketch/pathfinder-arena-source</a>.</p>
        <p className="muted small">Rules preset: <strong>Arena Classic</strong> (E6, 32-point buy, max HP, no surprise round, council rulings). More toggles arrive with the campaign.</p>
        </div>
        <div className="modal-actions"><button className="primary" onClick={onClose}>Done</button></div>
      </div>
    </div>
  );
}
