// The Workbench item registry: sections of items, each rendered from the real game code or assets.
// Item ids are stable (feedback is stored by id): never rename one once feedback exists.
import type { ReactNode } from 'react';
import { CLASSES } from '../engine/data/classes';
import { PixelSprite, SPRITES } from '../ui/sprites';
import { TERRAIN_TILE, Tile, charTile } from '../ui/tiles';
import { Portrait } from '../ui/Portrait';
import { VictoryScene } from '../ui/BattleWindows';
import { GameCard, PixelIcon } from '../ui/Codex';
import { allCards, KIND_LABEL, type CardKind } from '../ui/cards';
import { artFor } from '../ui/art';
import { ArenaTile, ARENA_TILE_NAMES, ARENA_TILE_URL, sandFloorFor, type ArenaTileName } from '../ui/arenaTiles';
import { ImageView, Strip } from './views';
import { BRAND_MARK, BRAND_MARK_16, TITLE_BG, TITLE_LOGO, TITLE_LOGO_SMALL } from '../ui/titleArt';
import { LPC_FIGURES, LpcFrame } from '../ui/lpcFigures';
import { referenceItems } from './references';
import { PORTRAIT_KEYS, portraitUrl } from '../ui/portraitArt';
import { ITEM_ART_IDS, SPELL_ART_IDS, itemArtFor, spellArtFor, spellSchoolOf } from '../ui/itemArt';

export interface Item {
  id: string;
  section: string;
  title: string;
  /** One line under the title (where it is used, source file). */
  note?: string;
  render: (bg: string) => ReactNode;
  /** Art candidates only. */
  candidate?: { service: string; forWhat: string; prompt: string; rating: string; opinion: string; file: string };
}
export interface Section { id: string; title: string; blurb: string; items: Item[] }

// ---------------- Map tiles ----------------
const TILE_ROLES = new Map<number, string[]>();
const role = (i: number, r: string) => TILE_ROLES.set(i, [...(TILE_ROLES.get(i) ?? []), r]);
for (const [style, tt] of Object.entries(TERRAIN_TILE)) {
  tt.floor.forEach((i) => role(i, `${style} floor`)); role(tt.wall, `${style} wall`); role(tt.stairs, `${style} stairs`); role(tt.rubble, `${style} rubble (difficult terrain)`);
}
const tileItems: Item[] = [...TILE_ROLES.keys()].sort((a, b) => a - b).map((i) => ({
  id: `tile:${i}`, section: 'tiles', title: `Tile ${i}: ${[...new Set(TILE_ROLES.get(i))].join(', ')}`, note: 'Kenney Tiny Dungeon (CC0), src/ui/tiles.tsx TERRAIN_TILE',
  render: () => <Strip sizes={[16, 32, 64, 128]} draw={(s) => <PixelIcon tile={i} size={s} />} />,
}));
const arenaPreview = (style: 'sand' | 'stone'): Item => ({
  id: `tiles:arena-${style}`, section: 'tiles', title: `Arena floor, ${style} style`, note: 'Real Tile component and TERRAIN_TILE, as MapView lays them out (walls round the edge, stairs, rubble)',
  render: () => {
    const tt = TERRAIN_TILE[style], W = 12, H = 8, S = 40, cells: ReactNode[] = [];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const edge = x === 0 || y === 0 || x === W - 1 || y === H - 1;
      const h = ((x * 7 + y * 13) % 10) / 10;
      cells.push(<Tile key={`${x},${y}`} index={edge ? tt.wall : tt.floor[Math.floor(h * tt.floor.length)]} x={x * S} y={y * S} size={S} />);
      if (x === 2 && y === 3) cells.push(<Tile key="st" index={tt.stairs} x={x * S} y={y * S} size={S} />);
      if ((x === 6 && y === 3) || (x === 7 && y === 4)) cells.push(<Tile key={`r${x}`} index={tt.rubble} x={x * S} y={y * S} size={S} />);
    }
    return <svg width={W * S} height={H * S} style={{ maxWidth: '100%', height: 'auto' }} viewBox={`0 0 ${W * S} ${H * S}`}>{cells}</svg>;
  },
});
// the new arena tileset (A2): AI-made by Ideogram, 32x32, quantized to the style-guide palette
const NEW_NOTE: Record<ArenaTileName, string> = {
  sand_a: 'Plain sand floor. Seamless (checked in a 4x4 repeat). Suggest: keep.', sand_b: 'Plain sand floor, shifted and flipped copy of sand A. Suggest: keep.',
  sand_pebbles: 'Sand with pebbles. Redrawn by hand (tools/polish-arena-tiles.cjs): 3 round pebbles with dark outline and highlight, used only in clustered patches. Suggest: keep.', sand_cracked: 'Cracked sand. Cracks are faint at 32 px. Suggest: keep.',
  stone_paving: 'Cobbled stone floor for the stone-style arenas. Suggest: keep.', water: 'Shallow water. Not used by any arena yet.', mud: 'Mud / difficult terrain. Not used by any arena yet (difficult squares use rubble).',
  wall_top: 'Sandstone wall, top view (wall with another wall south of it).', wall_front: 'Wall front face (wall with floor south of it): light sandstone cap and sandstone bricks (redrawn by hand, same family as wall_top).',
  pillar: 'Stone pillar object (transparent corners). Not used by any arena yet.', barricade: 'Wooden spiked barricade, full tile width (redrawn by hand). Not used yet.', brazier: 'Lit brazier with a 2-step warm glow on its tile. Not used yet.',
  rubble: 'Rubble, used for difficult terrain. Suggest: keep.', stairs: 'Stairs, drawn over a floor tile. Suggest: keep.', bush: 'Thorny bush. Not used yet.', caltrops: 'Caltrops on transparent ground. Not used yet.', pit: 'Pit hole, drawn over a floor tile.',
};
const newTileItems: Item[] = ARENA_TILE_NAMES.map((n) => ({
  id: `arenatile:${n}`, section: 'tiles', title: `New arena tile: ${n}`, note: NEW_NOTE[n] + ' (assets/generated/tiles, Ideogram, AI-generated)',
  render: () => <Strip sizes={[32, 64, 128]} draw={(s) => <img src={ARENA_TILE_URL[n]} width={s} height={s} alt={n} style={{ imageRendering: 'pixelated' }} />} />,
}));
const newArenaPreview = (style: 'sand' | 'stone'): Item => ({
  id: `tiles:newarena-${style}`, section: 'tiles', title: `New arena tileset, ${style} style`, note: 'The ArenaTile component laid out as MapView does (walls, stairs, rubble, pit, water and mud samples)',
  render: () => {
    const W = 14, H = 9, S = 40, cells: ReactNode[] = [];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const edge = x === 0 || y === 0 || x === W - 1 || y === H - 1;
      const h = ((x * 7 + y * 13) % 10) / 10, patch = (((x >> 1) * 3 + (y >> 1) * 7 + x % 2 * 0) % 9) / 9;
      if (edge) { cells.push(<ArenaTile key={`${x},${y}`} name={y === H - 1 || x === 0 || x === W - 1 ? 'wall_top' : 'wall_front'} x={x * S} y={y * S} size={S} />); continue; }
      cells.push(<ArenaTile key={`${x},${y}`} name={style === 'sand' ? sandFloorFor(h, patch) : 'stone_paving'} x={x * S} y={y * S} size={S} />);
      const o: Record<string, ArenaTileName> = { '2,3': 'stairs', '6,3': 'rubble', '7,4': 'rubble', '9,5': 'pit', '10,2': 'water', '11,2': 'water', '10,3': 'water', '11,3': 'water', '4,6': 'mud', '5,6': 'mud', '8,6': 'pillar', '3,5': 'brazier', '12,6': 'bush', '6,6': 'barricade' };
      if (o[`${x},${y}`]) cells.push(<ArenaTile key={`o${x},${y}`} name={o[`${x},${y}`]} x={x * S} y={y * S} size={S} />);
    }
    return <svg width={W * S} height={H * S} style={{ maxWidth: '100%', height: 'auto' }} viewBox={`0 0 ${W * S} ${H * S}`}>{cells}</svg>;
  },
});
const tilesSection: Section = { id: 'tiles', title: 'Map tiles', blurb: 'The new arena tileset (default Map art "Arena", AI-made, 32 px), its sample arenas, then the Kenney tiles still behind the "Pixel tiles" option.', items: [newArenaPreview('sand'), newArenaPreview('stone'), ...newTileItems, ...tileItems, arenaPreview('sand'), arenaPreview('stone')] };

// ---------------- Character sprites / tokens ----------------
const classIds = Object.keys(CLASSES);
const drawn: Item[] = Object.keys(SPRITES).map((k) => ({
  id: `sprite:${k}`, section: 'sprites', title: `Drawn sprite: ${k}`, note: 'Code-drawn 16x16 pixel sprite (src/ui/sprites.tsx), shown for team A (blue) and team B (red)',
  render: () => <Strip sizes={[32, 64, 128]} draw={(s) => (
    <span className="wb-pair">{(['A', 'B'] as const).map((t) => <svg key={t} width={s} height={s}><PixelSprite kind={k} hue={20} team={t} x={0} y={0} size={s} /></svg>)}</span>
  )} />,
}));
const tokenFor = (id: string, label: string, cls?: string, mon?: string): Item => ({
  id: `token:${id}`, section: 'sprites', title: `Map token: ${label}`, note: `Kenney character tile ${charTile(cls, mon)} (src/ui/tiles.tsx CHAR_TILE); right-hand picture is the team B flip`,
  render: () => <Strip sizes={[32, 64, 128]} draw={(s) => <span className="wb-pair"><svg width={s} height={s}><Tile index={charTile(cls, mon)} x={0} y={0} size={s} /></svg><svg width={s} height={s}><Tile index={charTile(cls, mon)} x={0} y={0} size={s} flip /></svg></span>} />,
});
const tokens: Item[] = [
  ...classIds.map((c) => tokenFor(c, CLASSES[c].name, c)),
  ...['lion', 'toad', 'rat', 'viper', 'cat', 'beast'].map((m) => tokenFor(`mon-${m}`, `creature ${m}`, undefined, m)),
];
const lpcItems: Item[] = LPC_FIGURES.map((f) => ({
  id: `lpc:${f}`, section: 'sprites', title: `LPC trial figure: ${f}`, note: 'LPC trial — keep? Universal LPC generator figure, recoloured, 64 px frames (src/ui/lpcFigures.tsx, assets/generated/sprites/lpc). Shown: idle left / right / down / up, three walk frames, hurt (lying). CC-BY-SA 3.0 / GPL 3.0: the game source must be shared if these stay (CREDITS.md).',
  render: () => <Strip sizes={[64, 128, 192]} draw={(s) => (
    <span className="wb-pair">{([['left', 0, false], ['right', 0, false], ['down', 0, false], ['up', 0, false], ['right', 2, false], ['right', 4, false], ['right', 6, false], ['down', 0, true]] as const).map(([fc, fr, h], i) => <svg key={i} width={s} height={s}><LpcFrame fig={f} facing={fc} frame={fr} hurt={h} x={0} y={0} scale={s / 64} /></svg>)}</span>
  )} />,
}));
const spritesSection: Section = { id: 'sprites', title: 'Character sprites and tokens', blurb: 'Code-drawn sprites (art style "drawn") and Kenney character tiles (art style "tiles"), per class and creature.', items: [...lpcItems, ...tokens, ...drawn] };

// ---------------- Portraits ----------------
const GLYPHS = ['sword', 'dagger', 'bow', 'sun', 'staff', 'flask', 'axe', '🐻', '🐸', '🐀', '🦦', '🐈'];
const portraits: Item[] = GLYPHS.map((g) => ({
  id: `portrait:${g}`, section: 'portraits', title: `Portrait glyph: ${g}`, note: 'src/ui/Portrait.tsx (procedural placeholder portrait); hues shown: 20, 110, 210, 300; last is the downed look',
  render: () => <Strip sizes={[48, 96, 160]} draw={(s) => <span className="wb-pair">{[20, 110, 210, 300].map((h, i) => <Portrait key={h} hue={h} glyph={g} size={s} down={i === 3} />)}</span>} />,
}));
const pixelPortraits: Item[] = PORTRAIT_KEYS.map((k) => ({
  id: `portrait-art:${k}`, section: 'portraits', title: `Pixel portrait: ${k}`, note: 'A4, Gemini (AI), assets/generated/portraits/ via src/ui/portraitArt.ts: roster id or class_race. 96 px bust (detail panel, hero page) and 24 px face (turn order). Source: art-drafts/portraits/gemini/.',
  render: () => <span className="wb-pair"><img src={portraitUrl(k)} width={192} height={192} style={{ imageRendering: 'pixelated' }} alt={k} /><img src={portraitUrl(k)} width={96} height={96} style={{ imageRendering: 'pixelated' }} alt={k} /><img src={portraitUrl(k, true)} width={48} height={48} style={{ imageRendering: 'pixelated' }} alt={k} /><img src={portraitUrl(k, true)} width={24} height={24} style={{ imageRendering: 'pixelated' }} alt={k} /></span>,
}));
const portraitsSection: Section = { id: 'portraits', title: 'Portraits', blurb: 'Pixel portraits (AI-made busts, A4) first, then the procedural glyph portraits used when a character has no picture.', items: [...pixelPortraits, ...portraits] };

// ---------------- Action / rule card art ----------------
const artFiles = import.meta.glob('../../assets/generated/**/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const artPrompts = import.meta.glob('../../assets/generated/**/*.prompt.txt', { eager: true, query: '?raw', import: 'default' }) as Record<string, string>;
const cardArt: Item[] = Object.entries(artFiles).sort(([a], [b]) => a.localeCompare(b)).map(([path, url]) => {
  const key = path.split('/').pop()!.replace('.webp', '');
  const folder = path.split('/').slice(-2, -1)[0];
  const prompt = artPrompts[path.replace('.webp', '.prompt.txt')];
  return {
    id: `cardart:${key}`, section: 'cardart', title: `Card art: ${key}`, note: `assets/generated/${folder}/ (src/ui/art.ts artFor)${prompt ? ` · prompt: ${prompt.trim().slice(0, 220)}` : ''}`,
    render: (bg: string) => <div><ImageView src={artFor(key) ?? url} bg={bg} />
      {allCards().some((c) => c.id.replace(/:/g, '-') === key) && <div className="wb-card-row">{allCards().filter((c) => c.id.replace(/:/g, '-') === key).slice(0, 1).map((c) => <GameCard key={c.id} card={c} />)}</div>}</div>,
  };
});
const cardArtSection: Section = { id: 'cardart', title: 'Action and rule card art', blurb: 'The generated pictures on action-deck and Codex cards (assets/generated/**), with the real card when one uses it.', items: cardArt };

// ---------------- Item / market icons ----------------
const iconCards = allCards().filter((c) => c.kind === 'weapon' || c.kind === 'armor' || c.kind === 'item');
const iconItems: Item[] = iconCards.map((c) => ({
  id: `icon:${c.id}`, section: 'icons', title: `${KIND_LABEL[c.kind as CardKind].replace(/s$/, '')}: ${c.title}`, note: `Kenney tile ${c.tile ?? '?'} (src/ui/cards.ts); the real card is shown beside the icon`,
  render: () => <div className="wb-icon-row"><Strip sizes={[20, 32, 64, 96]} draw={(s) => <PixelIcon tile={c.tile ?? 115} size={s} />} /><GameCard card={c} /></div>,
}));
const itemArtItems: Item[] = ITEM_ART_IDS.map((k) => ({
  id: `icon-art:${k}`, section: 'icons', title: `Item icon: ${k}`, note: `A6, Gemini (AI), assets/generated/items/${k}.png via src/ui/itemArt.ts (by item id; scrolls and some similar items share a picture). 32 px, 1 px outline, palette-quantized (tools/make-item-icons.cjs). Source: art-drafts/icons/gemini/.`,
  render: () => <span className="wb-pair">{[32, 64, 128].map((s) => <img key={s} src={itemArtFor(k)} width={s} height={s} style={{ imageRendering: 'pixelated' }} alt={k} />)}</span>,
}));
// B3: spell icons (by spell id), with the school-coloured frame they get in the battle menus and on Codex cards
const spellArtItems: Item[] = SPELL_ART_IDS.map((k) => ({
  id: `icon-spell:${k}`, section: 'icons', title: `Spell icon: ${k}${spellSchoolOf(k) ? ` (${spellSchoolOf(k)})` : ' (fallback sign for spells with no picture)'}`, note: `B3, Gemini (AI), assets/generated/spells/${k}.png via src/ui/itemArt.ts spellArtFor. Cut with tools/make-item-icons.cjs --set 4/5/6 from art-drafts/icons/gemini/spells1-3.png (prompts beside them).`,
  render: () => <span className="wb-pair">{[32, 64, 128].map((s) => <img key={s} className={`spell-icon school-${spellSchoolOf(k)}`} src={spellArtFor(k)} width={s} height={s} style={{ imageRendering: 'pixelated', margin: 6 }} alt={k} />)}</span>,
}));
const iconsSection: Section = { id: 'icons', title: 'Item, market and spell icons', blurb: 'AI pixel icons (A6 and B3, by item id) first, then the spell icons (B3), then weapons, armor and items as the market and Codex draw them with a Kenney tile where there is no picture yet.', items: [...itemArtItems, ...spellArtItems, ...iconItems] };

// ---------------- UI panels / message windows ----------------
interface Sample { who: string; team: 'A' | 'B'; what: string; lines: [string, string, string][] }
const SAMPLES: Sample[] = [
  { who: 'Aldric', team: 'A', what: 'Longsword attack', lines: [['Mira', 'Hit for 9 damage', 'mw-dmg']] },
  { who: 'Aldric', team: 'A', what: 'Longsword attack', lines: [['Mira', 'CRITICAL! 21 damage', 'mw-crit']] },
  { who: 'Mira', team: 'B', what: 'Dagger attack', lines: [['Aldric', 'Miss', 'mw-miss']] },
  { who: 'Aldric', team: 'A', what: 'Full attack', lines: [['Mira', 'Hit for 7 damage', 'mw-dmg'], ['Mira', 'Hit for 6 damage', 'mw-dmg'], ['Mira', '2 Hits!', 'mw-status']] },
  { who: 'Sera', team: 'A', what: 'Cure Light Wounds', lines: [['Aldric', 'Recovers 8 HP', 'mw-heal']] },
  { who: 'Mira', team: 'B', what: 'Sleep', lines: [['Aldric', 'Will save failed: falls asleep', 'mw-status']] },
  { who: 'Aldric', team: 'A', what: 'Coup de grace', lines: [['Mira', 'Terminated', 'mw-down']] },
];
const windows: Item[] = SAMPLES.map((s, i) => ({
  id: `ui:message-${i}`, section: 'ui', title: `Message window: ${s.what} (${s.lines[0][1]})`, note: 'Same classes and markup as MessageBar in src/ui/BattleWindows.tsx (styles.css and skin.css .mw-*), with sample text',
  render: () => (
    <div className="mw-bar" style={{ maxWidth: 900 }}>
      <div className="mw-window mw-foes"><div className="mw-name">Mira<span className="mw-hp">HP ?</span></div></div>
      <div className="mw-window mw-msg"><div className="mw-frame">
        <div className="mw-head"><span className={`mw-actor team-${s.team}`}>{s.who}</span><span className="mw-what">{s.what}</span></div>
        {s.lines.map(([who, text, cls], k) => <div key={k} className="mw-line"><span className="mw-target">{who}</span> <span className={cls}>{text}</span></div>)}
      </div></div>
      <div className="mw-window mw-party"><div className="mw-name">Aldric<span className="mw-hp">HP 31/38</span></div></div>
    </div>
  ),
}));
const cardKinds = [...new Set(allCards().map((c) => c.kind))] as CardKind[];
const cardPanels: Item[] = cardKinds.map((k) => ({
  id: `ui:card-${k}`, section: 'ui', title: `Game card: ${KIND_LABEL[k]}`, note: 'Real GameCard component (src/ui/Codex.tsx), first card of this kind, normal and big',
  render: () => { const c = allCards().find((x) => x.kind === k)!; return <div className="wb-card-row"><GameCard card={c} /><GameCard card={c} big /></div>; },
}));
const topbar: Item = {
  id: 'ui:topbar', section: 'ui', title: 'Top bar and buttons', note: 'Brand, ghost, primary and danger buttons from styles.css',
  render: () => <div className="wb-topbar"><div className="topbar" style={{ position: 'static' }}><span className="brand"><span className="brand-mark">⚔</span> Pathfinder Arena</span><span className="topbar-sub">E6 · Arena Classic rules</span><div className="spacer" /><button className="ghost">⚙ Settings</button></div>
    <p><button>Plain</button> <button className="primary">Primary</button> <button className="danger">Danger</button> <button className="ghost">Ghost</button> <button className="primary big">Big</button></p></div>,
};
const skinPieces: Item[] = [
  { id: 'ui:skin-panel', section: 'ui', title: 'Skin: panel frame and title ribbon', note: 'A5 skin (src/ui/skin.css, pieces drawn by tools/make-ui-skin.cjs into src/ui/skin/panel.png): slate fill, iron + brass border, brass corner studs, ember ribbon',
    render: () => <div style={{ display: 'grid', gap: 12, maxWidth: 520 }}>
      <div className="panel"><h3>Panel with a ribbon</h3><p style={{ margin: 0 }}>Slate fill at 94 %, 2 px iron border, 1 px brass line and 5 px brass corners, shown at 2x.</p></div>
      <div className="unit-card"><b>Inner card (well)</b><div className="muted small">Used for cards inside panels.</div></div>
    </div> },
  { id: 'ui:skin-buttons', section: 'ui', title: 'Skin: buttons (normal, hover, pressed, disabled, selected, primary, danger)', note: 'Pixel frame pieces btn*.png; hover and pressed use :hover and :active, so point at and press them here',
    render: () => <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
      <button>Normal</button><button style={{ borderImageSource: "url('" + new URL('../ui/skin/btn-hover.png', import.meta.url).href + "')" }}>Hover</button>
      <button style={{ borderImageSource: "url('" + new URL('../ui/skin/btn-down.png', import.meta.url).href + "')" }}>Pressed</button><button disabled>Disabled</button>
      <button className="menu-item active" style={{ width: 'auto' }}>Selected</button><button className="primary">Primary</button><button className="danger">Danger</button><button className="ghost">Ghost</button><button className="primary big">Big</button>
    </div> },
  { id: 'ui:skin-bars', section: 'ui', title: 'Skin: HP bars (ember to green), resource bar (teal), XP bar', note: 'Slim square bars with a segmented sheen: .hpbar (width and colour set per value), .bar.mp teal resource, .xpbar gold',
    render: () => <div style={{ display: 'grid', gap: 10, maxWidth: 360 }}>
      {[[1, '#9fd36b'], [0.6, '#9fd36b'], [0.4, '#f2c14e'], [0.15, '#ff7a59']].map(([p, c], i) => <div key={i}><div className="small muted">HP {Math.round((p as number) * 40)}/40</div><div className="hpbar"><div style={{ width: (p as number) * 100 + '%', background: c as string }} /></div></div>)}
      <div><div className="small muted">Spell points 6/9 (teal)</div><div className="bar mp"><i style={{ display: 'block', height: '100%', width: '66%' }} /></div></div>
      <div><div className="small muted">XP 600/1000</div><div className="xpbar"><div style={{ width: '60%' }} /></div></div>
    </div> },
  { id: 'ui:skin-menu', section: 'ui', title: 'Skin: command menu and list menu (cursor, costs on the right)', note: 'Hover a row for the brass cursor; the active row is gold. Costs are right-aligned',
    render: () => <div style={{ display: 'grid', gap: 12, maxWidth: 360 }}>
      <div className="cmd-menu"><button className="cmd">Move</button><button className="cmd">Act</button><button className="cmd primary">End turn</button><button className="cmd">Status</button></div>
      <ul className="menu-list" style={{ maxHeight: 'none' }}>
        <li><button className="menu-item active"><span>Greatsword attack</span><span className="cost cost-standard">standard</span></button></li>
        <li><button className="menu-item"><span>Charge</span><span className="cost cost-full">full</span></button></li>
        <li><button className="menu-item spell"><span>Cure Light Wounds</span><span className="cost cost-standard">standard</span></button></li>
        <li><button className="menu-item" disabled><span>Draw bow</span><span className="cost cost-move">move</span></button></li>
      </ul></div> },
];
const uiSection: Section = { id: 'ui', title: 'UI panels and message windows', blurb: 'The UI skin (panel, ribbon, buttons, bars, menus), the message windows, cards, top bar and buttons.', items: [...skinPieces, ...windows, ...cardPanels, topbar] };

// ---------------- Victory / defeat ----------------
const scenes: Item[] = (['victory', 'defeat', 'draw'] as const).flatMap((o) => ['fighter', 'wizard', 'cleric'].map((k) => ({
  id: `scene:${o}:${k}`, section: 'scenes', title: `${o[0].toUpperCase() + o.slice(1)} scene: ${k}`, note: 'Real VictoryScene canvas (src/ui/BattleWindows.tsx), animated; the hero is the drawn sprite',
  render: () => <div className="wb-scene"><VictoryScene outcome={o} hue={30} kind={k} /></div>,
})));
const scenesSection: Section = { id: 'scenes', title: 'Victory and defeat scenes', blurb: 'The end-of-bout pixel scene, drawn in code.', items: scenes };

// ---------------- Title / logo ----------------
const titleItems: Item[] = [
  { id: 'title:menu', section: 'title', title: 'Main menu title: background and logo',
    note: 'A7: Gemini sunset arena (assets/generated/title/title-bg.png, 688x384, 64 colours) behind the main menu with a dark vignette (.title-bg in skin.css), Ideogram logo keyed to transparent (logo.png). Built by tools/make-title-art.cjs.',
    render: () => <div className="wb-titlepreview" style={{ background: `url(${TITLE_BG}) center / cover`, imageRendering: 'pixelated' }}><div style={{ background: 'linear-gradient(#14121fa6,#14121fcc)', padding: 24, textAlign: 'center' }}><img src={TITLE_LOGO} width={504} style={{ maxWidth: '100%', imageRendering: 'pixelated' }} alt="Pathfinder Arena" /><h2 style={{ margin: 0, color: '#fbf1d4' }}>The Colosseum of Sparn</h2></div></div> },
  { id: 'title:bg', section: 'title', title: 'Title background, raw (no dimming)', note: 'assets/generated/title/title-bg.png: half-size, 64-colour version of art-samples/gemini/scene.png',
    render: (bg: string) => <ImageView src={TITLE_BG} bg={bg} /> },
  { id: 'title:logo', section: 'title', title: 'Logo (large and phone size)', note: 'logo.png (252x124) and logo-small.png (151x75): transparent, 24 colours, from art-samples/ideogram/logo.webp; shown at 2x on the main menu',
    render: (bg: string) => <span className="wb-pair"><ImageView src={TITLE_LOGO} bg={bg} /><ImageView src={TITLE_LOGO_SMALL} bg={bg} /></span> },
  { id: 'title:brand', section: 'title', title: 'Brand mark in the top bar', note: 'Crossed swords and laurel, drawn in code (tools/make-title-art.cjs), 24 px in the top bar next to the Cinzel title.',
    render: () => <div className="wb-brand"><span className="brand"><img className="brand-mark" src={BRAND_MARK} width={48} height={48} alt="" style={{ width: 48, height: 48 }} /> <span style={{ fontSize: 48 }}>Pathfinder Arena</span></span></div> },
  { id: 'title:favicon', section: 'title', title: 'Browser tab icon (32 and 16 px)', note: 'index.html: mark-32.png and mark-16.png, shown here at 1x, 2x and 4x',
    render: () => <Strip sizes={[16, 32, 64]} draw={(s) => <img src={s <= 16 ? BRAND_MARK_16 : BRAND_MARK} width={s} height={s} alt="" style={{ imageRendering: 'pixelated' }} />} /> },
];
const titleSection: Section = { id: 'title', title: 'Title and logo', blurb: 'The main menu title art (A7): background, logo and crossed-swords mark.', items: titleItems };

// ---------------- Art candidates ----------------
const imgs = import.meta.glob('../../art-samples/*/*.{png,webp,jpg,jpeg}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const txts = import.meta.glob('../../art-samples/*/*.txt', { eager: true, query: '?raw', import: 'default' }) as Record<string, string>;
const indexMd = (Object.values(import.meta.glob('../../art-samples/INDEX.md', { eager: true, query: '?raw', import: 'default' }))[0] ?? '') as string;
const draftImgs = import.meta.glob('../../art-drafts/tiles/*/*.{png,webp,jpg,jpeg}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const portraitDraftImgs = import.meta.glob('../../art-drafts/portraits/{gemini,ideogram,leonardo,firefly}/*.{png,webp,jpg,jpeg}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const portraitDraftTxts = import.meta.glob('../../art-drafts/portraits/{gemini,ideogram,leonardo,firefly}/*.txt', { eager: true, query: '?raw', import: 'default' }) as Record<string, string>;
const iconDraftImgs = import.meta.glob('../../art-drafts/icons/{gemini,ideogram,leonardo,firefly}/*.{png,webp,jpg,jpeg}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const iconDraftTxts = import.meta.glob('../../art-drafts/icons/{gemini,ideogram,leonardo,firefly}/*.txt', { eager: true, query: '?raw', import: 'default' }) as Record<string, string>;
const titleDraftImgs = import.meta.glob('../../art-drafts/title/{gemini,ideogram,leonardo,firefly,chatgpt}/*.{png,webp,jpg,jpeg}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const titleDraftTxts = import.meta.glob('../../art-drafts/title/{gemini,ideogram,leonardo,firefly,chatgpt}/*.txt', { eager: true, query: '?raw', import: 'default' }) as Record<string, string>;
const draftTxts = import.meta.glob('../../art-drafts/tiles/*/*.txt', { eager: true, query: '?raw', import: 'default' }) as Record<string, string>;
const RATINGS = new Map<string, { rating: string; opinion: string; forWhat: string }>();
for (const line of indexMd.split('\n')) {
  const m = line.match(/^\| \[([^\]]+)\]\([^)]*\) \| [^|]+\| [^|]+\| ([^|]+)\| (★+) (.*?) \|\s*$/);
  if (m) RATINGS.set(m[1], { rating: m[3], opinion: m[4], forWhat: m[2].trim() });
}
export const USE_FOR = ['Gladiator portraits', 'Map tokens', 'Big character picture', 'Action cards', 'Market icons', 'Arena tiles', 'UI panels / frames', 'Title background', 'Game logo', 'Victory scene', 'Nothing'];
const candidates: Item[] = (Object.entries(imgs).map(([path, url]): Item => {
  const rel = path.replace('../../art-samples/', '');
  const [service, file] = rel.split('/');
  const base = rel.replace(/\.[a-z]+$/, '');
  const txt = txts[`../../art-samples/${base}.txt`] ?? '';
  const prompt = txt.split(/Exact prompt:\s*/)[1]?.trim() ?? txt.trim();
  const r = RATINGS.get(rel);
  return {
    id: `cand:${rel}`, section: 'candidates', title: `${service} / ${file}`, note: r ? `For: ${r.forWhat}` : undefined,
    render: (bg: string) => <ImageView src={url} bg={bg} />,
    candidate: { service, forWhat: r?.forWhat ?? '', prompt, rating: r?.rating ?? '', opinion: r?.opinion ?? '', file: `art-samples/${rel}` },
  };
}) as Item[]).concat(Object.entries(draftImgs).map(([path, url]) => {
  const rel = path.replace('../../art-drafts/tiles/', '');
  const [service, file] = rel.split('/');
  const txt = draftTxts[`../../art-drafts/tiles/${rel.replace(/.[a-z]+$/, '')}.txt`] ?? '';
  const prompt = txt.split(/Prompt:s*/)[1]?.trim() ?? txt.trim();
  return {
    id: `cand:tiles/${rel}`, section: 'candidates', title: `${service} / tiles / ${file}`, note: 'For: Arena tiles (A2 source sheet; the game tiles were cut from it by tools/make-arena-tiles.cjs). Suggest: Style reference.',
    render: (bg: string) => <ImageView src={url} bg={bg} />,
    candidate: { service, forWhat: 'Arena tiles', prompt, rating: '', opinion: '', file: `art-drafts/tiles/${rel}` },
  } as Item;
})).concat(Object.entries(portraitDraftImgs).map(([path, url]) => {
  const rel = path.replace('../../art-drafts/portraits/', '');
  const [service, file] = rel.split('/');
  const txt = portraitDraftTxts[path.replace(/.[a-z]+$/, '.txt')] ?? '';
  return {
    id: `cand:portraits/${rel}`, section: 'candidates', title: `${service} / portraits / ${file}`, note: 'For: Gladiator portraits (A4 source grid; cut and quantized by tools/make-portraits.cjs). Suggest: Style reference.',
    render: (bg: string) => <ImageView src={url} bg={bg} />,
    candidate: { service, forWhat: 'Gladiator portraits', prompt: txt.trim(), rating: '', opinion: '', file: `art-drafts/portraits/${rel}` },
  } as Item;
})).concat(Object.entries(iconDraftImgs).filter(([p]) => !p.endsWith('.png') || !Object.keys(iconDraftImgs).includes(p.replace('.png', '.jpg'))).map(([path, url]) => {
  const rel = path.replace('../../art-drafts/icons/', '');
  const [service, file] = rel.split('/');
  const txt = iconDraftTxts[path.replace(/.[a-z]+$/, '.txt')] ?? '';
  return {
    id: `cand:icons/${rel}`, section: 'candidates', title: `${service} / icons / ${file}`, note: 'For: Market icons (A6 source sheet, 6x5; cut and quantized by tools/make-item-icons.cjs). Suggest: Style reference.',
    render: (bg: string) => <ImageView src={url} bg={bg} />,
    candidate: { service, forWhat: 'Market icons', prompt: txt.trim(), rating: '', opinion: '', file: `art-drafts/icons/${rel}` },
  } as Item;
})).concat(Object.entries(titleDraftImgs).map(([path, url]) => {
  const rel = path.replace('../../art-drafts/title/', '');
  const [service, file] = rel.split('/');
  const txt = titleDraftTxts[path.replace(/.[a-z]+$/, '.txt')] ?? '';
  const prompt = txt.split(/Exact prompt:s*/)[1]?.trim() ?? txt.trim();
  return {
    id: `cand:title/${rel}`, section: 'candidates', title: `${service} / title / ${file}`, note: 'For: Title background / Game logo (A7 source; built into assets/generated/title by tools/make-title-art.cjs)',
    render: (bg: string) => <ImageView src={url} bg={bg} />,
    candidate: { service, forWhat: file.startsWith('logo') ? 'Game logo' : 'Title background', prompt, rating: '', opinion: '', file: `art-drafts/title/${rel}` },
  } as Item;
})).sort((a, b) => a.candidate!.forWhat.localeCompare(b.candidate!.forWhat) || a.id.localeCompare(b.id));
const candidatesSection: Section = { id: 'candidates', title: 'Art candidates', blurb: 'Every image in art-samples/<service>/, sorted by what it is for, with its prompt and rating from art-samples/INDEX.md.', items: candidates };

// ---------------- References (hook) ----------------
const refItems = referenceItems();

export const SECTIONS: Section[] = [
  tilesSection, spritesSection, portraitsSection, cardArtSection, iconsSection, uiSection, scenesSection, titleSection, candidatesSection,
  ...(refItems.length ? [{ id: 'references', title: 'References', blurb: 'Reference screenshots (pixel art references/sorted/CATALOG.md): style only.', items: refItems }] : []),
];
