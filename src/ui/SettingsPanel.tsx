// The Settings window (feedback 2026-12-23): five tabs, short labels with a small description, and plain on/off buttons
// for the sound. Every setting is one row; its look is in settingsPanel.css.
import { useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { DEFAULT_SETTINGS, type Settings } from './settings';
import { playSfx } from './audio';
import { TRACKS, trackLabel } from './music';
import './settingsPanel.css';

type TabId = 'sound' | 'battle' | 'looks' | 'help' | 'credits';
const TABS: { id: TabId; icon: string; label: string }[] = [
  { id: 'sound', icon: '🎵', label: 'Sound' },
  { id: 'battle', icon: '⚔️', label: 'Battle' },
  { id: 'looks', icon: '🗺️', label: 'Map & looks' },
  { id: 'help', icon: '📖', label: 'Help & rules' },
  { id: 'credits', icon: '📜', label: 'Credits' },
];

type KeysOf<T> = { [K in keyof Settings]: Settings[K] extends T ? K : never }[keyof Settings];
type BoolKey = KeysOf<boolean>;
type VolumeKey = 'sfx' | 'music';

/** The last level that was not silent, so "on" brings it back (kept while the page is open). */
const lastLevel: Record<VolumeKey, number> = { sfx: DEFAULT_SETTINGS.sfx, music: DEFAULT_SETTINGS.music };

const MAP_COLOURS: Record<Settings['mapColours'], string> = {
  tactics: 'Blue moves, red provokes, yellow-green targets, orange aimed.',
  colourblind: 'Sky-blue moves, vermilion provokes, green targets, yellow aimed.',
  classic: 'Green moves, orange provokes, red target rings.',
};

export function SettingsPanel({ settings, onChange, onClose }: { settings: Settings; onChange: (s: Settings) => void; onClose: () => void }) {
  const [tab, setTab] = useState<TabId>('sound');
  const uid = useId();
  const box = useRef<HTMLDivElement>(null);
  const downOutside = useRef(false);
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => onChange({ ...settings, [k]: v });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  useEffect(() => { box.current?.focus({ preventScroll: true }); }, []);
  for (const k of ['sfx', 'music'] as const) if (settings[k] > 0) lastLevel[k] = settings[k];

  const onTabKey = (e: ReactKeyboardEvent) => {
    const i = TABS.findIndex((t) => t.id === tab);
    const n = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? TABS.length - 1 : null;
    if (n === null) return;
    e.preventDefault();
    const next = TABS[(n + TABS.length) % TABS.length].id;
    setTab(next);
    document.getElementById(`${uid}-tab-${next}`)?.focus();
  };

  const check = (k: BoolKey, name: string, desc: string) => (
    <label className="set-row" key={k}>
      <span className="set-text"><span className="set-name" id={`${uid}-${k}`}>{name}</span><span className="set-desc" id={`${uid}-${k}-d`}>{desc}</span></span>
      <input type="checkbox" aria-labelledby={`${uid}-${k}`} aria-describedby={`${uid}-${k}-d`} checked={settings[k]} onChange={(e) => set(k, e.target.checked)} />
    </label>
  );
  const pick = (k: keyof Settings, name: string, desc: string, options: [string | number, string][], stack = false) => (
    <label className={`set-row${stack ? ' stack' : ''}`} key={k}>
      <span className="set-text"><span className="set-name" id={`${uid}-${k}`}>{name}</span><span className="set-desc" id={`${uid}-${k}-d`}>{desc}</span></span>
      <select aria-labelledby={`${uid}-${k}`} aria-describedby={`${uid}-${k}-d`} value={settings[k] as string | number}
        onChange={(e) => onChange({ ...settings, [k]: typeof settings[k] === 'number' ? +e.target.value : e.target.value })}>
        {options.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
      </select>
    </label>
  );
  const volume = (k: VolumeKey, name: string, sample?: () => void) => {
    const on = settings[k] > 0, pct = Math.round(settings[k] * 100);
    return (
      <div className="set-volume" role="group" aria-label={name}>
        <div className="set-volume-head">
          <button type="button" className="set-mute" aria-pressed={on} aria-label={`${name}: ${on ? 'on' : 'off'}`} onClick={() => { set(k, on ? 0 : lastLevel[k]); if (!on) sample?.(); }}>{on ? '🔊 On' : '🔇 Off'}</button>
          <output>{name}: {on ? `on, ${pct}%` : 'off'}</output>
        </div>
        <input type="range" min={0} max={1} step={0.05} value={settings[k]} aria-label={`${name} volume`} aria-valuetext={`${pct}%`}
          onChange={(e) => set(k, +e.target.value)} onPointerUp={sample} onKeyUp={(e) => { if (e.key.startsWith('Arrow')) sample?.(); }} />
      </div>
    );
  };

  return (
    // closes on a click outside, but not when a slider drag that began inside ends out here
    <div className="modal-backdrop" onMouseDown={(e) => { downOutside.current = e.target === e.currentTarget; }} onClick={(e) => { if (e.target === e.currentTarget && downOutside.current) onClose(); }}>
      <div className="modal settings-modal" ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Settings">
        <h2>Settings</h2>
        <div className="set-tabs" role="tablist" aria-label="Kinds of settings" onKeyDown={onTabKey}>
          {TABS.map((t) => (
            <button key={t.id} type="button" role="tab" id={`${uid}-tab-${t.id}`} aria-selected={tab === t.id} aria-controls={`${uid}-panel`} tabIndex={tab === t.id ? 0 : -1} onClick={() => setTab(t.id)}>
              <span aria-hidden>{t.icon}</span>{t.label}
            </button>
          ))}
        </div>
        <div className="settings-body" key={tab} role="tabpanel" id={`${uid}-panel`} aria-labelledby={`${uid}-tab-${tab}`} tabIndex={0}>
          {tab === 'sound' && <>
            <div className="set-sound">
              {volume('music', 'Music')}
              {volume('sfx', 'Sound effects', () => playSfx('hit'))}
            </div>
            <div className="set-grid">
              {pick('musicTrack', 'Battle track', 'The music played during a bout.', [['auto', 'Auto (matches the arena)'], ...Object.keys(TRACKS).sort().map((t): [string, string] => [t, trackLabel(t)])])}
            </div>
          </>}
          {tab === 'battle' && <div className="set-grid">
            {pick('battleLayout', 'Battle screen', 'How the map and the information share the screen.', [['full', 'Full-screen map, info behind icons'], ['panels', 'Windows around the map (older)']], true)}
            {pick('confirmTargets', 'Confirm attacks', 'When a target needs a second click.', [['auto', 'Auto: one click attacks; a second click only if it provokes'], ['always', 'Always: click the target twice'], ['never', 'Never: one click acts']], true)}
            {pick('aiSpeed', 'AI speed', 'The pause between the computer’s actions.', [['slow', 'Slow'], ['normal', 'Normal'], ['fast', 'Fast'], ['instant', 'Instant']])}
            {pick('animSpeed', 'Animation speed', 'How fast attacks, hits and effects play.', [['slow', 'Slow'], ['normal', 'Normal'], ['fast', 'Fast (older speed)']])}
            {check('confirmProvoke', 'Warn before provoking', 'Ask before an action that provokes.')}
            {check('hoverMenus', 'Menus open on hover', 'Menus also open when the mouse passes over them.')}
            {check('floatMenu', 'Menu beside your figure', 'Shows the command menu on the map. The menu in the action deck stays.')}
            {check('cascadeMenu', 'Step-by-step menu', 'Act ▸ group ▸ action, in windows beside your figure. Off: Act opens the action deck.')}
            {check('messageWindows', 'Message windows', 'Foes, what just happened, and your party.')}
            {check('fullLog', 'Full battle log', 'A scrolling log. Off: message windows only, and a button opens the log.')}
            {check('showDice', 'Dice in the log', 'Show the dice rolls and mechanics in the log.')}
            {check('gamepad', 'Gamepad', 'D-pad or stick moves, A acts, B back, X Move, Y Act, LB/RB zoom.')}
          </div>}
          {tab === 'looks' && <div className="set-grid">
            {pick('artStyle', 'Map art', 'The tiles the arena is drawn with.', [['arena', 'Arena tileset (new)'], ['tiles', 'Pixel tiles (Kenney Tiny Dungeon)'], ['drawn', 'Simple drawn map']])}
            {pick('figures', 'Figures', 'The fighters on the Arena tileset.', [['lpc', 'LPC: follow race and gear'], ['lpcClass', 'LPC: one per class (older)'], ['kenney', 'Kenney tokens']])}
            {pick('portraits', 'Portraits', 'The faces in menus and lists.', [['figure', 'Same as the map figure'], ['art', 'Painted pixel portraits (older)']])}
            {pick('menuSkin', 'Menu look', 'Windows, frames and buttons.', [['16bit', '16-bit: blue windows'], ['brass', 'Slate and brass (older)']])}
            {pick('campaignLook', 'Campaign screens', 'The Arena and Market tabs.', [['scenes', 'Pictures and animation'], ['classic', 'Text panels (older)']])}
            {pick('mapColours', 'Map highlight colours', MAP_COLOURS[settings.mapColours], [['tactics', 'Tactics'], ['colourblind', 'Colour-blind friendly'], ['classic', 'Classic']])}
            {pick('battleFx', 'Battle effects', 'Arrows, spells and potions on the map.', [['full', 'Full: things fly, spells burst'], ['reduced', 'Reduced: short flashes'], ['off', 'Off (older look)']])}
            {check('mapLabels', 'Map labels', 'Names, status icons and damage pop-ups.')}
            {check('statusWords', 'Status words', 'HELD 3, PRONE… over figures. Off: small emoji icons.')}
            {check('promptPill', '“What to do now” prompt', 'Shown over the map. Off: the older status sentence.')}
            {check('showThreat', 'Threatened squares', 'Mark the squares each fighter threatens.')}
            {check('victoryScene', 'Separate victory scene (older)', 'Off: your gladiator celebrates on the map.')}
          </div>}
          {tab === 'help' && <>
            <div className="set-grid">
              {check('coach', 'Coach', 'Suggests a move and explains the rules. Great for new players.')}
              {check('battleTour', 'Battle-screen tour', 'Show the tour on the next bout.')}
              {check('rewind', 'Rewind', 'Go back to one of your recent turns, a few times per bout. Sandbox and easier campaign modes.')}
              {pick('humanRoundCap', 'Round limit', 'For bouts with a human player.', [[0, 'None'], [30, '30 rounds'], [50, '50 rounds'], [100, '100 rounds']])}
              {check('heroPointsSandbox', 'Hero points in Sandbox', 'An optional Pathfinder rule. Off: forum rules.')}
              {check('cdgMaxDamage', 'House rule: coup de grace', 'Its critical hit does full damage. Starts with the next bout.')}
            </div>
            <p className="set-rules">Rules preset: <strong>Arena Classic</strong> (E6, 32-point buy, max HP, no surprise round, council rulings). More toggles arrive with the campaign.</p>
          </>}
          {tab === 'credits' && <p className="set-credits">Art: “Tiny Dungeon” by Kenney (kenney.nl, CC0); map figures made with the Liberated Pixel Cup character generator (LPC artists, GPL 3.0 / CC-BY-SA 3.0, recoloured); creature figures from “LPC animals 2022” by tapatilorenzo and Sevarihk (CC-BY 4.0), “Rat, Cat and Dog” by Reemax (CC-BY 3.0) and “LPC Monsters” by bluecarrot16 after Charles Sanchez (CC-BY-SA 3.0); colosseum grounds from “LPC Tile Atlas” 1 and 2 compiled by adrix89 (Liberated Pixel Cup artists: Sharm, Casper Nilsson, Daniel Eddeland and others, CC-BY-SA 3.0 / GPL 3.0) and “LPC compatible Ancient Greek Architecture” by TheraHedwig (CC-BY-SA 3.0 / GPL 3.0); other art AI-generated for this game. Menu font: “Pixelify Sans” by Stefie Justprince (SIL Open Font License 1.1). Music: “RPG music” MIDI files. Full credits and the game's source code (GPL 3.0): <a href="https://github.com/paupackard-sketch/pathfinder-arena-source" target="_blank" rel="noopener noreferrer">github.com/paupackard-sketch/pathfinder-arena-source</a>.</p>}
        </div>
        <div className="modal-actions"><button className="primary" onClick={onClose}>Done</button></div>
      </div>
    </div>
  );
}
