# Credits

| Item | Author / source | Licence |
|---|---|---|
| Kenney "Tiny Dungeon" tiles (`assets/kenney/`, Map art "Pixel tiles" and the Kenney figures) | Kenney, https://kenney.nl | CC0 |
| Arena tileset (`assets/generated/tiles/*.png`, Map art "Arena") | AI-generated on Ideogram (the owner's signed-in account), 2026-12-03, one 4x4 tile sheet; cut to 32x32, made seamless and palette-quantized by `tools/make-arena-tiles.cjs`. Source sheet and prompt: `art-drafts/tiles/ideogram/` (local, not committed) | Output of the owner's own account, used under Ideogram's terms for generated images |
| Pixel portraits (`assets/generated/portraits/*.png`, 12 busts and faces: fighter/cleric/wizard/rogue by race, Hals, Artemisa, Lysandra, Grubling) | AI-generated on Google Gemini (the owner's signed-in free account), 2026-12-03: two images (`classes1`, `roster1`), cut, downscaled and palette-quantized by `tools/make-portraits.cjs`. Sources and prompts: `art-drafts/portraits/gemini/` (local, not committed) | Output of the owner's own account, used under Google's terms for generated images |
| Pixel item icons (`assets/generated/items/*.png`, 60 icons: starter weapons, armour, shields, potions, alchemy, scroll; worn magic items, more potions, axes, polearms, flails and others) | AI-generated on Google Gemini (the owner's signed-in free account): 2026-12-03 one 6x5 sheet (`items1`), 2026-12-14 a second sheet (`items2`, made with `items1` uploaded as the style reference), cut, fitted to 24 px, outlined and palette-quantized by `tools/make-item-icons.cjs`. Source and prompt: `art-drafts/icons/gemini/` (local, not committed) | Output of the owner's own account, used under Google's terms for generated images |
| Pixel item icons, sheet 3, and spell icons (`assets/generated/items/`, 30 more: the items that borrowed a picture, natural attacks, arcane and divine scrolls, wand, spellbook and others; `assets/generated/spells/*.png`, 90: one per spell plus five tradition signs) | AI-generated on Google Gemini (the owner's signed-in free account), 2026-12-22: four 6x5 sheets (`items3`, `spells1`-`spells3`, made with `items2` uploaded as the style reference), cut, outlined and palette-quantized by `tools/make-item-icons.cjs` (--set 3 to 6). Sources and prompts: `art-drafts/icons/gemini/` (local, not committed) | Output of the owner's own account, used under Google's terms for generated images |
| Title screen art (`assets/generated/title/`: `title-bg.png` sunset arena, `logo.png` / `logo-small.png` wordmark) | AI-generated, 2026-11-27, on the owner's signed-in free accounts: background on Google Gemini, logo on Ideogram (original wordmark, no Paizo logo or trade dress); halved, keyed to transparent and palette-quantized by `tools/make-title-art.cjs`. The crossed-swords mark (`mark-32.png`, `mark-16.png`, favicon) is drawn in code by the same tool. Sources and prompts: `art-drafts/title/` (local, not committed) | Output of the owner's own accounts, used under Google's and Ideogram's terms for generated images |

## Colosseum grounds tiles (`assets/generated/hub/grounds*.png`, HUB_PLAN H1, added 2026-12-22)

The walkable grounds between campaign bouts are cut and arranged from "LPC Tile Atlas" and "LPC Tile Atlas 2",
compiled by adrix89 from Liberated Pixel Cup art by Lanea Zimmerman (Sharm), Casper Nilsson, Daniel Eddeland, Johann
Charlot, Skyler Robert Colladay, Barbara Rivera, Chris Phillips, Emilio J Sanchez, Jonas Klinger, Joshua Taylor, Leo
Villeveygoux, Mark Weyer, Matthew Nash and the other LPC artists. CC-BY-SA 3.0 / GPL 3.0.
https://opengameart.org/content/lpc-tile-atlas and https://opengameart.org/content/lpc-tile-atlas2. Changed: pieces
cut out and composed into one map by `tools/make-hub-map.cjs` (layout in `src/ui/hub/grounds.json`). The full
per-artist lists ship next to the pictures: `assets/generated/hub/LPC-Tile-Atlas-Attribution.txt` and
`LPC-Tile-Atlas2-Attribution.txt`. Originals in the Shared Library (`art/lpc-tile-atlas/`).

Added 2026-12-22 (HUB_PLAN H3): the Temple of Athena, the south gate, the pottery, tables and stools are cut from
"LPC compatible Ancient Greek Architecture" by TheraHedwig, CC-BY-SA 3.0 / GPL 3.0 / OGA-BY 3.0,
https://opengameart.org/content/lpc-compatible-ancient-greek-architecture. Changed: pieces cut out (the roof cut
along its slope) and composed into the same map picture. Attribution next to the pictures:
`assets/generated/hub/LPC-Ancient-Greek-Architecture-Attribution.txt`. Original in the Shared Library
(`art/lpc-ancient-architecture/`).

## Menu font (`src/ui/fonts/PixelifySans.ttf`, VISUAL_PLAN P7, added 2026-12-22)

"Pixelify Sans" by Stefie Justprince (The Pixelify Sans Project Authors), from Google Fonts
(https://fonts.google.com/specimen/Pixelify+Sans). SIL Open Font License 1.1; the licence text is kept next to it as
`src/ui/fonts/OFL.txt`. Unchanged. Used by the 16-bit menu look for headings, buttons and the command menu.

The digits 0-9 are our own (`PixelDigits.ttf`, `PixelDigitsBold.ttf`, drawn by `tools/make-pixel-digits.cjs`, 2026-12-24),
because 3, 5 and 8 look alike in Pixelify Sans. The Pixelify Sans file itself is unchanged.

## Creature figures (`assets/generated/sprites/creatures/*.png`, VISUAL_PLAN P5, added 2026-12-21)

Map figures for the arena lion, the bear companion and the rat, cat and viper familiars. Each sheet was cut and
rearranged from the packs below (rows reordered, empty magenta frames made transparent) by
art-samples/lpc-trial/bake-creatures.cjs. Originals are kept in the Shared Library.

- `lion.png`, `bear.png`: "LPC animals 2022 (bears, deer, lions and more)" by tapatilorenzo, with parts by Sevarihk.
  CC-BY 4.0. https://opengameart.org/content/lpc-bears-deer-lions-and-more (lion and grizzly bear sheets, changed:
  cropped and rearranged)
- `rat.png`, `cat.png`: "[LPC] Rat, Cat and Dog" by Reemax (Tuomo Untinen). CC-BY 3.0 (also offered as CC-BY-SA 3.0,
  GPL 2.0/3.0). https://opengameart.org/content/lpc-rat-cat-and-dog (rat and black cat, changed: cropped and rearranged)
- `viper.png`: "LPC Monsters" by bluecarrot16, based on Liberated Pixel Cup art by Charles Sanchez (CharlesGabriel),
  commissioned by Pierre Vigier (pvigier). CC-BY-SA 3.0 / GPL 3.0. https://opengameart.org/content/lpc-monsters
  (snake sheet, changed: rearranged into walk and strike rows)

## LPC figures (trial, `assets/generated/sprites/lpc/*.png`, Settings → Figures "LPC")

Fighter, Wizard, Cleric, Rogue, Barbarian, Alchemist, Magus, Monk, Brawler, Oracle, Swashbuckler, Ranger, Witch and Bard map
figures (fourteen classes). The first four were made with the Universal LPC Spritesheet Character Generator
(https://liberatedpixelcup.github.io/Universal-LPC-Spritesheet-Character-Generator/, repo
LiberatedPixelCup/Universal-LPC-Spritesheet-Character-Generator); the other ten (added 2026-12-09) were composed from the same
repo's layer PNGs with the same layer order and palette swaps by `art-samples/lpc-trial/compose.cjs` (local). All fourteen were then recoloured toward the style guide with a palette
map (`art-samples/lpc-trial/recolour/`, local) and cropped to the walk rows and the hurt row (the game's files are modified
versions of the generator output).

**Licence consequence:** these layers are CC-BY-SA 3.0 / GPL 3.0 (some OGA-BY 3.0; a few of the newer ten are also GPL 2.0, CC-BY 3.0/4.0 or CC0, each listed below). While they stay in the game, the game's
source must be shared under those terms (keep the licence texts in the repo, mark changed files as changed). Decided
2026-12-03: the game is shared under **GPL 3.0**, and its source is published at
https://github.com/paupackard-sketch/pathfinder-arena-source (a clean copy made by `npm run publish-source`, with the
GPL text as `LICENSE`; the development repo stays private because it holds forum and reference material). The LPC
files in `assets/generated/sprites/lpc/` are changed versions (recoloured, cropped) of the generator output. Credits
of every layer used, as produced by the generator (the paths are the generator's own sheet layers):

### LPC fighter

```
body/bodies/male/walk.png
	- Note: see details at https://opengameart.org/content/lpc-character-bases; 'Thick' Male Revised Run/Climb by JaidynReiman (based on ElizaWy's LPC Revised)
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- bluecarrot16
		- JaidynReiman
		- Benjamin K. Smith (BenCreating)
		- Evert
		- Eliza Wyatt (ElizaWy)
		- TheraHedwig
		- MuffinElZangano
		- Durrani
		- Johannes Sjölund (wulax)
		- Stephen Challener (Redshrike)
	- Links:
		- https://opengameart.org/content/liberated-pixel-cup-lpc-base-assets-sprites-map-tiles
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites
		- https://opengameart.org/content/lpc-male-jumping-animation-by-durrani
		- https://opengameart.org/content/lpc-runcycle-and-diagonal-walkcycle
		- https://opengameart.org/content/lpc-revised-character-basics
		- https://opengameart.org/content/lpc-be-seated
		- https://opengameart.org/content/lpc-runcycle-for-male-muscular-and-pregnant-character-bases-with-modular-heads
		- https://opengameart.org/content/lpc-jump-expanded
		- https://opengameart.org/content/lpc-character-bases

head/heads/human/male/walk.png
	- Note: original head by Redshrike, tweaks by BenCreating, modular version by bluecarrot16
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- bluecarrot16
		- Benjamin K. Smith (BenCreating)
		- Stephen Challener (Redshrike)
	- Links:
		- https://opengameart.org/content/liberated-pixel-cup-lpc-base-assets-sprites-map-tiles
		- https://opengameart.org/content/lpc-character-bases

head/faces/male/neutral/walk.png
	- Note: Original by Redshrike, Expressions by ElizaWy, mapped to all frames by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
	- Authors:
		- JaidynReiman
		- ElizaWy
		- Stephen Challener (Redshrike)
	- Links:
		- https://github.com/ElizaWy/LPC/tree/main/Characters/Head
		- https://opengameart.org/content/ulpc-expanded-expressions

torso/armour/plate/male/walk.png
	- Note: original by wulax, recolor by bigbeargames, color reduced to 7 colors and adapted to v3 bases by bluecarrot16, run/jump/sit/climb/revised combat by JaidynReiman, reduced colors to 6 (based on Napsio's Vitruvian)
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- Napsio (Vitruvian Studio)
		- JaidynReiman
		- bluecarrot16
		- Michael Whitlock (bigbeargames)
		- Johannes Sjölund (wulax)
	- Links:
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites
		- https://opengameart.org/content/lpc-combat-armor-for-women

legs/armour/plate/male/walk.png
	- Note: reduced to 7 colors an adapted to v3 bases by bluecarrot16, climb/jump/sit/emote/run by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- bluecarrot16
		- JaidynReiman
		- Michael Whitlock (bigbeargames)
		- Matthew Krohn (makrohn)
		- Johannes Sjölund (wulax)
	- Links:
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites

weapon/sword/longsword/walk/longsword.png
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
	- Authors:
		- Johannes Sjölund (wulax)
		- bluecarrot16
	- Links:
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites
		- https://opengameart.org/content/lpc-extended-weapon-animations

shield/kite/male/walk/kite_gray_gray.png
	- Licenses:
		- CC-BY-SA 3.0
		- GPL 2.0
		- GPL 3.0
	- Authors:
		- DarkwallLKE
		- Tuomo Untinen (reemax)
		- Michael Whitlock (bigbeargames)
	- Links:
		- https://opengameart.org/content/lpc-kite-shield
		- https://opengameart.org/content/lpc-shields-pack

hat/helmet/barbuta/male/walk.png
	- Licenses:
		- OGA-BY 3.0
		- CC-BY 3.0
		- CC-BY 4.0
		- GPL 2.0
		- GPL 3.0
	- Authors:
		- bluecarrot16
	- Links:
		- https://opengameart.org/content/lpc-helmets
		- https://opengameart.org/content/lpc-expanded-hats-facial-helmets

feet/armour/plate/male/walk.png
	- Note: original by wulax, recolors by bigbeargames, edits for v3 base and recolors by bluecarrot16
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- Matthew Krohn (makrohn)
		- Johannes Sjölund (wulax)
	- Links:
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites

```

### LPC wizard

```
body/bodies/female/walk.png
	- Note: see details at https://opengameart.org/content/lpc-character-bases
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- Benjamin K. Smith (BenCreating)
		- bluecarrot16
		- TheraHedwig
		- Evert
		- MuffinElZangano
		- Durrani
		- Pierre Vigier (pvigier)
		- ElizaWy
		- Matthew Krohn (makrohn)
		- Johannes Sjölund (wulax)
		- Stephen Challener (Redshrike)
	- Links:
		- https://opengameart.org/content/liberated-pixel-cup-lpc-base-assets-sprites-map-tiles
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites
		- https://opengameart.org/content/lpc-ladies
		- https://opengameart.org/content/lpc-7-womens-shirts
		- https://opengameart.org/content/lpc-jump-expanded
		- https://opengameart.org/content/lpc-be-seated
		- https://opengameart.org/content/lpc-revised-character-basics
		- https://gitlab.com/vagabondgame/lpc-characters
		- https://opengameart.org/content/lpc-male-jumping-animation-by-durrani
		- https://opengameart.org/content/lpc-runcycle-and-diagonal-walkcycle

head/heads/human/female/walk.png
	- Note: original head by Redshrike, tweaks by BenCreating, modular version by bluecarrot16
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- bluecarrot16
		- Benjamin K. Smith (BenCreating)
		- Stephen Challener (Redshrike)
	- Links:
		- https://opengameart.org/content/
		- https://opengameart.org/content/lpc-character-bases

head/faces/female/neutral/walk.png
	- Note: Original by Redshrike, Expressions by ElizaWy, mapped to all frames by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
	- Authors:
		- JaidynReiman
		- ElizaWy
		- Stephen Challener (Redshrike)
	- Links:
		- https://github.com/ElizaWy/LPC/tree/main/Characters/Head
		- https://opengameart.org/content/ulpc-expanded-expressions

torso/clothes/robe/female/walk/blue.png
	- Licenses:
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- Luke Mehl
	- Links:
		- https://opengameart.org/content/female-mage-clothing-set

hat/magic/wizard/base/adult/walk/blue.png
	- Note: Original Wizard Hat and Recolors by bigbeargames and reemax; split into separate layers with new recolors by JaidynReiman
	- Licenses:
		- CC-BY-SA 3.0
		- GPL 2.0
		- GPL 3.0
	- Authors:
		- Michael Whitlock (bigbeargames)
		- Tuomo Untinen (reemax)
		- JaidynReiman
	- Links:
		- https://opengameart.org/content/lpc-items-and-game-effects
		- https://opengameart.org/content/lpc-pointed-hats
		- https://opengameart.org/content/lpc-expanded-hats-facial-helmets

weapon/magic/gnarled/universal/foreground/walk/medium.png
	- Licenses:
		- OGA-BY 3.0+
		- GPL 3.0
		- CC-BY 4.0
	- Authors:
		- bluecarrot16
	- Links:
		- https://opengameart.org/content/lpc-more-weapons

hair/long/adult/walk.png
	- Licenses:
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- JaidynReiman
		- Manuel Riecke (MrBeast)
	- Links:
		- https://opengameart.org/content/liberated-pixel-cup-lpc-base-assets-sprites-map-tiles
		- https://opengameart.org/content/lpc-expanded-hair

feet/boots/basic/thin/walk.png
	- Note: original by Nila122, edited for male and v3 bases by bluecarrot16, Jump/Sit/Emote/Run/Revised Combat by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 2.0
		- GPL 3.0
	- Authors:
		- JaidynReiman
		- bluecarrot16
		- Nila122
	- Links:
		- https://opengameart.org/content/lpc-clothes-and-hair
		- https://opengameart.org/content/lpc-expanded-socks-shoes

```

### LPC cleric

```
body/bodies/male/walk.png
	- Note: see details at https://opengameart.org/content/lpc-character-bases; 'Thick' Male Revised Run/Climb by JaidynReiman (based on ElizaWy's LPC Revised)
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- bluecarrot16
		- JaidynReiman
		- Benjamin K. Smith (BenCreating)
		- Evert
		- Eliza Wyatt (ElizaWy)
		- TheraHedwig
		- MuffinElZangano
		- Durrani
		- Johannes Sjölund (wulax)
		- Stephen Challener (Redshrike)
	- Links:
		- https://opengameart.org/content/liberated-pixel-cup-lpc-base-assets-sprites-map-tiles
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites
		- https://opengameart.org/content/lpc-male-jumping-animation-by-durrani
		- https://opengameart.org/content/lpc-runcycle-and-diagonal-walkcycle
		- https://opengameart.org/content/lpc-revised-character-basics
		- https://opengameart.org/content/lpc-be-seated
		- https://opengameart.org/content/lpc-runcycle-for-male-muscular-and-pregnant-character-bases-with-modular-heads
		- https://opengameart.org/content/lpc-jump-expanded
		- https://opengameart.org/content/lpc-character-bases

head/heads/human/male/walk.png
	- Note: original head by Redshrike, tweaks by BenCreating, modular version by bluecarrot16
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- bluecarrot16
		- Benjamin K. Smith (BenCreating)
		- Stephen Challener (Redshrike)
	- Links:
		- https://opengameart.org/content/liberated-pixel-cup-lpc-base-assets-sprites-map-tiles
		- https://opengameart.org/content/lpc-character-bases

head/faces/male/neutral/walk.png
	- Note: Original by Redshrike, Expressions by ElizaWy, mapped to all frames by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
	- Authors:
		- JaidynReiman
		- ElizaWy
		- Stephen Challener (Redshrike)
	- Links:
		- https://github.com/ElizaWy/LPC/tree/main/Characters/Head
		- https://opengameart.org/content/ulpc-expanded-expressions

torso/armour/plate/male/walk.png
	- Note: original by wulax, recolor by bigbeargames, color reduced to 7 colors and adapted to v3 bases by bluecarrot16, run/jump/sit/climb/revised combat by JaidynReiman, reduced colors to 6 (based on Napsio's Vitruvian)
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- Napsio (Vitruvian Studio)
		- JaidynReiman
		- bluecarrot16
		- Michael Whitlock (bigbeargames)
		- Johannes Sjölund (wulax)
	- Links:
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites
		- https://opengameart.org/content/lpc-combat-armor-for-women

legs/pants/male/walk.png
	- Note: original male pants by wulax, recolors and edits to v3 base by bluecarrot16, climb/jump/run/sit/emotes/revised combat by JaidynReiman based on ElizaWy's LPC Revised
	- Licenses:
		- OGA-BY 3.0
		- GPL 3.0
		- CC-BY-SA 3.0
	- Authors:
		- bluecarrot16
		- JaidynReiman
		- ElizaWy
		- Matthew Krohn (makrohn)
		- Johannes Sjölund (wulax)
		- Stephen Challener (Redshrike)
	- Links:
		- https://opengameart.org/content/liberated-pixel-cup-lpc-base-assets-sprites-map-tiles
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites
		- https://opengameart.org/content/lpc-expanded-pants

feet/boots/basic/male/walk.png
	- Note: original by Nila122, edited for male and v3 bases by bluecarrot16, Jump/Sit/Emote/Run/Revised Combat by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 2.0
		- GPL 3.0
	- Authors:
		- JaidynReiman
		- bluecarrot16
		- Nila122
	- Links:
		- https://opengameart.org/content/lpc-clothes-and-hair
		- https://opengameart.org/content/lpc-expanded-socks-shoes

weapon/blunt/mace/walk/mace.png
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
	- Authors:
		- Johannes Sjölund (wulax)
		- bluecarrot16
	- Links:
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites
		- https://opengameart.org/content/lpc-extended-weapon-animations

shield/kite/male/walk/kite_orange.png
	- Licenses:
		- CC-BY-SA 3.0
		- GPL 2.0
		- GPL 3.0
	- Authors:
		- DarkwallLKE
		- Tuomo Untinen (reemax)
		- Michael Whitlock (bigbeargames)
	- Links:
		- https://opengameart.org/content/lpc-kite-shield
		- https://opengameart.org/content/lpc-shields-pack

cape/solid/fg/walk.png
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- bluecarrot16
		- JaidynReiman
	- Links:
		- https://opengameart.org/content/lpc-curly-hair-elven-ears-white-cape-with-blue-trim-and-more
		- https://opengameart.org/content/lpc-roman-armor
		- http://opengameart.org/content/lpc-clothing-updates

cape/solid/bg/walk.png
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- Nila122
		- JaidynReiman
	- Links:
		- https://opengameart.org/content/lpc-curly-hair-elven-ears-white-cape-with-blue-trim-and-more
		- https://opengameart.org/content/lpc-roman-armor

```

### LPC rogue

```
body/bodies/female/walk.png
	- Note: see details at https://opengameart.org/content/lpc-character-bases
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- Benjamin K. Smith (BenCreating)
		- bluecarrot16
		- TheraHedwig
		- Evert
		- MuffinElZangano
		- Durrani
		- Pierre Vigier (pvigier)
		- ElizaWy
		- Matthew Krohn (makrohn)
		- Johannes Sjölund (wulax)
		- Stephen Challener (Redshrike)
	- Links:
		- https://opengameart.org/content/liberated-pixel-cup-lpc-base-assets-sprites-map-tiles
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites
		- https://opengameart.org/content/lpc-ladies
		- https://opengameart.org/content/lpc-7-womens-shirts
		- https://opengameart.org/content/lpc-jump-expanded
		- https://opengameart.org/content/lpc-be-seated
		- https://opengameart.org/content/lpc-revised-character-basics
		- https://gitlab.com/vagabondgame/lpc-characters
		- https://opengameart.org/content/lpc-male-jumping-animation-by-durrani
		- https://opengameart.org/content/lpc-runcycle-and-diagonal-walkcycle

head/heads/human/female/walk.png
	- Note: original head by Redshrike, tweaks by BenCreating, modular version by bluecarrot16
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- bluecarrot16
		- Benjamin K. Smith (BenCreating)
		- Stephen Challener (Redshrike)
	- Links:
		- https://opengameart.org/content/
		- https://opengameart.org/content/lpc-character-bases

head/faces/female/neutral/walk.png
	- Note: Original by Redshrike, Expressions by ElizaWy, mapped to all frames by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
	- Authors:
		- JaidynReiman
		- ElizaWy
		- Stephen Challener (Redshrike)
	- Links:
		- https://github.com/ElizaWy/LPC/tree/main/Characters/Head
		- https://opengameart.org/content/ulpc-expanded-expressions

torso/armour/leather/female/walk.png
	- Note: adapted to v3 bases by bluecarrot16, reduced colors and climb/emote/jump by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- Johannes Sjölund (wulax)
		- bluecarrot16
		- JaidynReiman
	- Links:
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites
		- https://opengameart.org/content/lpc-clothing-updates
		- https://opengameart.org/content/lpc-expanded-armor

legs/pants/thin/walk.png
	- Note: original male pants by wulax, edited for female by Joe White, recolors and edits to v3 base by bluecarrot16, teen legs by ElizaWy derived from base, climb/jump/run/sit/emotes/revised combat by JaidynReiman based on ElizaWy's LPC Revised
	- Licenses:
		- OGA-BY 3.0
		- GPL 3.0
		- CC-BY-SA 3.0
	- Authors:
		- bluecarrot16
		- JaidynReiman
		- ElizaWy
		- Joe White
		- Matthew Krohn (makrohn)
		- Johannes Sjölund (wulax)
		- Stephen Challener (Redshrike)
	- Links:
		- https://opengameart.org/content/liberated-pixel-cup-lpc-base-assets-sprites-map-tiles
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites
		- http://opengameart.org/content/lpc-clothing-updates
		- https://opengameart.org/content/lpc-expanded-pants

feet/boots/basic/thin/walk.png
	- Note: original by Nila122, edited for male and v3 bases by bluecarrot16, Jump/Sit/Emote/Run/Revised Combat by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 2.0
		- GPL 3.0
	- Authors:
		- JaidynReiman
		- bluecarrot16
		- Nila122
	- Links:
		- https://opengameart.org/content/lpc-clothes-and-hair
		- https://opengameart.org/content/lpc-expanded-socks-shoes

weapon/sword/dagger/walk/dagger.png
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- bluecarrot16
		- Johannes Sjölund (wulax)
		- Matthew Krohn (makrohn)
	- Links:
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites
		- https://opengameart.org/content/lpc-extended-weapon-animations

cape/solid/fg/walk.png
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- bluecarrot16
		- JaidynReiman
	- Links:
		- https://opengameart.org/content/lpc-curly-hair-elven-ears-white-cape-with-blue-trim-and-more
		- https://opengameart.org/content/lpc-roman-armor
		- http://opengameart.org/content/lpc-clothing-updates

cape/solid/bg/walk.png
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- Nila122
		- JaidynReiman
	- Links:
		- https://opengameart.org/content/lpc-curly-hair-elven-ears-white-cape-with-blue-trim-and-more
		- https://opengameart.org/content/lpc-roman-armor

hair/long/adult/walk.png
	- Licenses:
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- JaidynReiman
		- Manuel Riecke (MrBeast)
	- Links:
		- https://opengameart.org/content/liberated-pixel-cup-lpc-base-assets-sprites-map-tiles
		- https://opengameart.org/content/lpc-expanded-hair

```


### LPC barbarian

```
body/bodies/muscular/walk.png
	- Note: see details at https://opengameart.org/content/lpc-character-bases
	- Licenses:
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- bluecarrot16
		- JaidynReiman
		- Evert
		- TheraHedwig
		- MuffinElZangano
		- Durrani
		- Sander Frenken (castelonia)
		- Benjamin K. Smith (BenCreating)
		- Eliza Wyatt (ElizaWy)
		- dalonedrau
		- Stephen Challener (Redshrike)
	- Links:
		- https://opengameart.org/content/liberated-pixel-cup-lpc-base-assets-sprites-map-tiles
		- https://opengameart.org/content/lpc-barbarian-sprite-base
		- https://opengameart.org/content/lpc-muscular-swing-animation
		- https://opengameart.org/content/lpc-muscular-hurt-animation
		- https://opengameart.org/content/lpc-jump-expanded
		- https://opengameart.org/content/lpc-revised-character-basics
		- https://opengameart.org/content/lpc-be-seated
		- https://opengameart.org/content/lpc-jump-expanded
		- https://opengameart.org/content/lpc-character-bases
		- https://opengameart.org/content/lpc-male-jumping-animation-by-durrani

head/heads/human/male/walk.png
	- Note: original head by Redshrike, tweaks by BenCreating, modular version by bluecarrot16
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- bluecarrot16
		- Benjamin K. Smith (BenCreating)
		- Stephen Challener (Redshrike)
	- Links:
		- https://opengameart.org/content/liberated-pixel-cup-lpc-base-assets-sprites-map-tiles
		- https://opengameart.org/content/lpc-character-bases

head/faces/male/neutral/walk.png
	- Note: Original by Redshrike, Expressions by ElizaWy, mapped to all frames by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
	- Authors:
		- JaidynReiman
		- ElizaWy
		- Stephen Challener (Redshrike)
	- Links:
		- https://github.com/ElizaWy/LPC/tree/main/Characters/Head
		- https://opengameart.org/content/ulpc-expanded-expressions

legs/pants/male/walk.png
	- Note: original male pants by wulax, recolors and edits to v3 base by bluecarrot16, climb/jump/run/sit/emotes/revised combat by JaidynReiman based on ElizaWy's LPC Revised
	- Licenses:
		- OGA-BY 3.0
		- GPL 3.0
		- CC-BY-SA 3.0
	- Authors:
		- bluecarrot16
		- JaidynReiman
		- ElizaWy
		- Matthew Krohn (makrohn)
		- Johannes Sjölund (wulax)
		- Stephen Challener (Redshrike)
	- Links:
		- https://opengameart.org/content/liberated-pixel-cup-lpc-base-assets-sprites-map-tiles
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites
		- https://opengameart.org/content/lpc-expanded-pants

feet/boots/basic/male/walk.png
	- Note: original by Nila122, edited for male and v3 bases by bluecarrot16, Jump/Sit/Emote/Run/Revised Combat by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 2.0
		- GPL 3.0
	- Authors:
		- JaidynReiman
		- bluecarrot16
		- Nila122
	- Links:
		- https://opengameart.org/content/lpc-clothes-and-hair
		- https://opengameart.org/content/lpc-expanded-socks-shoes

shoulders/mantal/male/walk.png
	- Note: Original by bluecarrot16, climb/jump/sit/emote/run by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
		- GPL 3.0
	- Authors:
		- bluecarrot16
		- JaidynReiman
	- Links:
		- https://opengameart.org/content/lpc-pirates

arms/bracers/male/walk.png
	- Note: original by wulax, adjustments by Makrohn, climb/emote/jump/sit/run by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- Matthew Krohn (makrohn)
		- Johannes Sjölund (wulax)
		- JaidynReiman
	- Links:
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites

hair/long_messy/adult/walk.png
	- Note: (puck)
	- Licenses:
		- GPL 2.0
		- GPL 3.0
		- CC-BY 3.0
	- Authors:
		- Mandi Paugh
		- bluecarrot16
	- Links:
		- https://opengameart.org/content/puck-overland
		- https://opengameart.org/content/lpc-hair

beards/beard/medium/walk.png
	- Licenses:
		- OGA-BY 3.0
	- Authors:
		- ElizaWy
	- Links:
		- https://github.com/ElizaWy/LPC/tree/main/Characters/Hair
		- https://opengameart.org/content/lpc-expanded-sit-run-jump-more

weapon/blunt/waraxe/behind/walk/waraxe.png
	- Licenses:
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- Benjamin K. Smith (BenCreating)
		- bluecarrot16
		- Sander Frenken (castelonia)
	- Links:
		- https://opengameart.org/content/lpc-medieval-weapons

```

### LPC alchemist

```
body/bodies/female/walk.png
	- Note: see details at https://opengameart.org/content/lpc-character-bases
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- Benjamin K. Smith (BenCreating)
		- bluecarrot16
		- TheraHedwig
		- Evert
		- MuffinElZangano
		- Durrani
		- Pierre Vigier (pvigier)
		- ElizaWy
		- Matthew Krohn (makrohn)
		- Johannes Sjölund (wulax)
		- Stephen Challener (Redshrike)
	- Links:
		- https://opengameart.org/content/liberated-pixel-cup-lpc-base-assets-sprites-map-tiles
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites
		- https://opengameart.org/content/lpc-ladies
		- https://opengameart.org/content/lpc-7-womens-shirts
		- https://opengameart.org/content/lpc-jump-expanded
		- https://opengameart.org/content/lpc-be-seated
		- https://opengameart.org/content/lpc-revised-character-basics
		- https://gitlab.com/vagabondgame/lpc-characters
		- https://opengameart.org/content/lpc-male-jumping-animation-by-durrani
		- https://opengameart.org/content/lpc-runcycle-and-diagonal-walkcycle

head/heads/human/female/walk.png
	- Note: original head by Redshrike, tweaks by BenCreating, modular version by bluecarrot16
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- bluecarrot16
		- Benjamin K. Smith (BenCreating)
		- Stephen Challener (Redshrike)
	- Links:
		- https://opengameart.org/content/
		- https://opengameart.org/content/lpc-character-bases

head/faces/female/neutral/walk.png
	- Note: Original by Redshrike, Expressions by ElizaWy, mapped to all frames by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
	- Authors:
		- JaidynReiman
		- ElizaWy
		- Stephen Challener (Redshrike)
	- Links:
		- https://github.com/ElizaWy/LPC/tree/main/Characters/Head
		- https://opengameart.org/content/ulpc-expanded-expressions

torso/clothes/longsleeve/longsleeve/female/walk.png
	- Note: original by ElizaWy, edited to v3 bases by bluecarrot16; cleanup and climb/jump/run/sit/emote/revised combat adapted from LPC Revised by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- bluecarrot16
		- ElizaWy
		- JaidynReiman
		- Stephen Challener (Redshrike)
	- Links:
		- https://opengameart.org/content/liberated-pixel-cup-lpc-base-assets-sprites-map-tiles
		- https://opengameart.org/content/lpc-7-womens-shirts
		- http://opengameart.org/content/lpc-clothing-updates
		- https://opengameart.org/content/lpc-revised-character-basics
		- https://github.com/ElizaWy/LPC/tree/main/Characters/Clothing
		- https://opengameart.org/content/lpc-expanded-sit-run-jump-more
		- https://opengameart.org/content/lpc-expanded-simple-shirts

legs/pants/thin/walk.png
	- Note: original male pants by wulax, edited for female by Joe White, recolors and edits to v3 base by bluecarrot16, teen legs by ElizaWy derived from base, climb/jump/run/sit/emotes/revised combat by JaidynReiman based on ElizaWy's LPC Revised
	- Licenses:
		- OGA-BY 3.0
		- GPL 3.0
		- CC-BY-SA 3.0
	- Authors:
		- bluecarrot16
		- JaidynReiman
		- ElizaWy
		- Joe White
		- Matthew Krohn (makrohn)
		- Johannes Sjölund (wulax)
		- Stephen Challener (Redshrike)
	- Links:
		- https://opengameart.org/content/liberated-pixel-cup-lpc-base-assets-sprites-map-tiles
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites
		- http://opengameart.org/content/lpc-clothing-updates
		- https://opengameart.org/content/lpc-expanded-pants

feet/boots/basic/thin/walk.png
	- Note: original by Nila122, edited for male and v3 bases by bluecarrot16, Jump/Sit/Emote/Run/Revised Combat by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 2.0
		- GPL 3.0
	- Authors:
		- JaidynReiman
		- bluecarrot16
		- Nila122
	- Links:
		- https://opengameart.org/content/lpc-clothes-and-hair
		- https://opengameart.org/content/lpc-expanded-socks-shoes

torso/aprons/apron/female/walk/orange.png
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 2.0
		- GPL 3.0
	- Authors:
		- Nila122
	- Links:
		- https://opengameart.org/content/lpc-aprons

torso/waist/belt_leather/female/walk/leather.png
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- bluecarrot16
		- Johannes Sjölund (wulax)
		- Matthew Krohn (makrohn)
	- Links:
		- https://opengameart.org/content/lpc-combat-armor-for-women
		- https://opengameart.org/content/lpc-pirates

backpack/backpack/female/walk/leather.png
	- Note: trivial adjustments by bluecarrot16 to be compatible with v3 bases
	- Licenses:
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- Benjamin K. Smith (BenCreating)
		- macmanmatty
	- Links:
		- https://opengameart.org/content/lpc-backpacks

hair/pixie/adult/walk.png
	- Licenses:
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- JaidynReiman
		- Manuel Riecke (MrBeast)
	- Links:
		- https://opengameart.org/content/liberated-pixel-cup-lpc-base-assets-sprites-map-tiles
		- https://opengameart.org/content/lpc-expanded-hair

facial/glasses/round/adult/walk/gold.png
	- Licenses:
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- bluecarrot16
		- Thane Brimhall (pennomi)
		- laetissima
	- Links:
		- https://opengameart.org/content/clothing-facial-features-and-ui-elements
		- https://opengameart.org/content/lpc-gentleman

weapon/sword/dagger/walk/dagger.png
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- bluecarrot16
		- Johannes Sjölund (wulax)
		- Matthew Krohn (makrohn)
	- Links:
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites
		- https://opengameart.org/content/lpc-extended-weapon-animations

```

### LPC magus

```
body/bodies/male/walk.png
	- Note: see details at https://opengameart.org/content/lpc-character-bases; 'Thick' Male Revised Run/Climb by JaidynReiman (based on ElizaWy's LPC Revised)
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- bluecarrot16
		- JaidynReiman
		- Benjamin K. Smith (BenCreating)
		- Evert
		- Eliza Wyatt (ElizaWy)
		- TheraHedwig
		- MuffinElZangano
		- Durrani
		- Johannes Sjölund (wulax)
		- Stephen Challener (Redshrike)
	- Links:
		- https://opengameart.org/content/liberated-pixel-cup-lpc-base-assets-sprites-map-tiles
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites
		- https://opengameart.org/content/lpc-male-jumping-animation-by-durrani
		- https://opengameart.org/content/lpc-runcycle-and-diagonal-walkcycle
		- https://opengameart.org/content/lpc-revised-character-basics
		- https://opengameart.org/content/lpc-be-seated
		- https://opengameart.org/content/lpc-runcycle-for-male-muscular-and-pregnant-character-bases-with-modular-heads
		- https://opengameart.org/content/lpc-jump-expanded
		- https://opengameart.org/content/lpc-character-bases

head/heads/human/male/walk.png
	- Note: original head by Redshrike, tweaks by BenCreating, modular version by bluecarrot16
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- bluecarrot16
		- Benjamin K. Smith (BenCreating)
		- Stephen Challener (Redshrike)
	- Links:
		- https://opengameart.org/content/liberated-pixel-cup-lpc-base-assets-sprites-map-tiles
		- https://opengameart.org/content/lpc-character-bases

head/faces/male/neutral/walk.png
	- Note: Original by Redshrike, Expressions by ElizaWy, mapped to all frames by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
	- Authors:
		- JaidynReiman
		- ElizaWy
		- Stephen Challener (Redshrike)
	- Links:
		- https://github.com/ElizaWy/LPC/tree/main/Characters/Head
		- https://opengameart.org/content/ulpc-expanded-expressions

torso/chainmail/male/walk.png
	- Note: minor edits by bluecarrot16, reduced colors by Napsio, adjusted Male colors and Idle/Sit/Emote/Climb/Run by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- Johannes Sjölund (wulax)
		- Napsio (Vitruvian Studio)
		- JaidynReiman
	- Links:
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites

torso/jacket/tabard/male/walk/purple.png
	- Note: original by wulax, edited to v3 base by bluecarrot16
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- bluecarrot16
		- Johannes Sjölund (wulax)
	- Links:
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites
		- http://opengameart.org/content/lpc-clothing-updates

legs/pants/male/walk.png
	- Note: original male pants by wulax, recolors and edits to v3 base by bluecarrot16, climb/jump/run/sit/emotes/revised combat by JaidynReiman based on ElizaWy's LPC Revised
	- Licenses:
		- OGA-BY 3.0
		- GPL 3.0
		- CC-BY-SA 3.0
	- Authors:
		- bluecarrot16
		- JaidynReiman
		- ElizaWy
		- Matthew Krohn (makrohn)
		- Johannes Sjölund (wulax)
		- Stephen Challener (Redshrike)
	- Links:
		- https://opengameart.org/content/liberated-pixel-cup-lpc-base-assets-sprites-map-tiles
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites
		- https://opengameart.org/content/lpc-expanded-pants

feet/boots/basic/male/walk.png
	- Note: original by Nila122, edited for male and v3 bases by bluecarrot16, Jump/Sit/Emote/Run/Revised Combat by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 2.0
		- GPL 3.0
	- Authors:
		- JaidynReiman
		- bluecarrot16
		- Nila122
	- Links:
		- https://opengameart.org/content/lpc-clothes-and-hair
		- https://opengameart.org/content/lpc-expanded-socks-shoes

cape/solid/fg/walk.png
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- bluecarrot16
		- JaidynReiman
	- Links:
		- https://opengameart.org/content/lpc-curly-hair-elven-ears-white-cape-with-blue-trim-and-more
		- https://opengameart.org/content/lpc-roman-armor
		- http://opengameart.org/content/lpc-clothing-updates

cape/solid/bg/walk.png
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- Nila122
		- JaidynReiman
	- Links:
		- https://opengameart.org/content/lpc-curly-hair-elven-ears-white-cape-with-blue-trim-and-more
		- https://opengameart.org/content/lpc-roman-armor

hair/parted/adult/walk.png
	- Note: down 4 and 5 added by JaidynReiman; recolors by Joe White; original by Manuel Riecke (MrBeast)
	- Licenses:
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- JaidynReiman
		- Joe White
		- Manuel Riecke (MrBeast)
	- Links:
		- https://opengameart.org/content/liberated-pixel-cup-lpc-base-assets-sprites-map-tiles
		- https://github.com/jrconway3/Universal-LPC-spritesheet/commit/46ddcf05a0e43e7aa6ffd47d350eef0eb529ac24
		- https://opengameart.org/content/lpc-expanded-hair

weapon/sword/longsword/walk/longsword.png
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
	- Authors:
		- Johannes Sjölund (wulax)
		- bluecarrot16
	- Links:
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites
		- https://opengameart.org/content/lpc-extended-weapon-animations

```

### LPC monk

```
body/bodies/male/walk.png
	- Note: see details at https://opengameart.org/content/lpc-character-bases; 'Thick' Male Revised Run/Climb by JaidynReiman (based on ElizaWy's LPC Revised)
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- bluecarrot16
		- JaidynReiman
		- Benjamin K. Smith (BenCreating)
		- Evert
		- Eliza Wyatt (ElizaWy)
		- TheraHedwig
		- MuffinElZangano
		- Durrani
		- Johannes Sjölund (wulax)
		- Stephen Challener (Redshrike)
	- Links:
		- https://opengameart.org/content/liberated-pixel-cup-lpc-base-assets-sprites-map-tiles
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites
		- https://opengameart.org/content/lpc-male-jumping-animation-by-durrani
		- https://opengameart.org/content/lpc-runcycle-and-diagonal-walkcycle
		- https://opengameart.org/content/lpc-revised-character-basics
		- https://opengameart.org/content/lpc-be-seated
		- https://opengameart.org/content/lpc-runcycle-for-male-muscular-and-pregnant-character-bases-with-modular-heads
		- https://opengameart.org/content/lpc-jump-expanded
		- https://opengameart.org/content/lpc-character-bases

head/heads/human/male/walk.png
	- Note: original head by Redshrike, tweaks by BenCreating, modular version by bluecarrot16
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- bluecarrot16
		- Benjamin K. Smith (BenCreating)
		- Stephen Challener (Redshrike)
	- Links:
		- https://opengameart.org/content/liberated-pixel-cup-lpc-base-assets-sprites-map-tiles
		- https://opengameart.org/content/lpc-character-bases

head/faces/male/neutral/walk.png
	- Note: Original by Redshrike, Expressions by ElizaWy, mapped to all frames by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
	- Authors:
		- JaidynReiman
		- ElizaWy
		- Stephen Challener (Redshrike)
	- Links:
		- https://github.com/ElizaWy/LPC/tree/main/Characters/Head
		- https://opengameart.org/content/ulpc-expanded-expressions

torso/clothes/longsleeve/longsleeve2/male/walk.png
	- Note: original by ElizaWy; spellcast/thrust/shoot/hurt/male adapted from original by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
	- Authors:
		- ElizaWy
		- JaidynReiman
		- Stephen Challener (Redshrike)
		- Johannes Sjölund (wulax)
	- Links:
		- https://opengameart.org/content/lpc-revised-character-basics
		- https://github.com/ElizaWy/LPC/tree/main/Characters/Clothing
		- https://opengameart.org/content/lpc-expanded-sit-run-jump-more
		- https://opengameart.org/content/lpc-expanded-simple-shirts

legs/pants/male/walk.png
	- Note: original male pants by wulax, recolors and edits to v3 base by bluecarrot16, climb/jump/run/sit/emotes/revised combat by JaidynReiman based on ElizaWy's LPC Revised
	- Licenses:
		- OGA-BY 3.0
		- GPL 3.0
		- CC-BY-SA 3.0
	- Authors:
		- bluecarrot16
		- JaidynReiman
		- ElizaWy
		- Matthew Krohn (makrohn)
		- Johannes Sjölund (wulax)
		- Stephen Challener (Redshrike)
	- Links:
		- https://opengameart.org/content/liberated-pixel-cup-lpc-base-assets-sprites-map-tiles
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites
		- https://opengameart.org/content/lpc-expanded-pants

feet/sandals/male/walk.png
	- Note: edited for v3 bases by bluecarrot16, Jump/Sit/Emote/Run/Revised Combat by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 2.0
		- GPL 3.0
	- Authors:
		- Nila122
		- JaidynReiman
		- Matthew Krohn (makrohn)
		- Johannes Sjölund (wulax)
	- Links:
		- https://opengameart.org/content/lpc-roman-armor
		- http://opengameart.org/content/lpc-clothing-updates
		- https://opengameart.org/content/lpc-expanded-socks-shoes

torso/waist/obi/male/walk/red.png
	- Licenses:
		- OGA-BY 3.0+
		- CC-BY 3.0+
		- GPL 3.0
	- Authors:
		- JaidynReiman
	- Links:
		- https://opengameart.org/content/lpc-kimono-relm

hair/buzzcut/adult/walk.png
	- Licenses:
		- OGA-BY 3.0
	- Authors:
		- ElizaWy
	- Links:
		- https://opengameart.org/content/lpc-hair

```

### LPC brawler

```
body/bodies/female/walk.png
	- Note: see details at https://opengameart.org/content/lpc-character-bases
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- Benjamin K. Smith (BenCreating)
		- bluecarrot16
		- TheraHedwig
		- Evert
		- MuffinElZangano
		- Durrani
		- Pierre Vigier (pvigier)
		- ElizaWy
		- Matthew Krohn (makrohn)
		- Johannes Sjölund (wulax)
		- Stephen Challener (Redshrike)
	- Links:
		- https://opengameart.org/content/liberated-pixel-cup-lpc-base-assets-sprites-map-tiles
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites
		- https://opengameart.org/content/lpc-ladies
		- https://opengameart.org/content/lpc-7-womens-shirts
		- https://opengameart.org/content/lpc-jump-expanded
		- https://opengameart.org/content/lpc-be-seated
		- https://opengameart.org/content/lpc-revised-character-basics
		- https://gitlab.com/vagabondgame/lpc-characters
		- https://opengameart.org/content/lpc-male-jumping-animation-by-durrani
		- https://opengameart.org/content/lpc-runcycle-and-diagonal-walkcycle

head/heads/human/female/walk.png
	- Note: original head by Redshrike, tweaks by BenCreating, modular version by bluecarrot16
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- bluecarrot16
		- Benjamin K. Smith (BenCreating)
		- Stephen Challener (Redshrike)
	- Links:
		- https://opengameart.org/content/
		- https://opengameart.org/content/lpc-character-bases

head/faces/female/neutral/walk.png
	- Note: Original by Redshrike, Expressions by ElizaWy, mapped to all frames by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
	- Authors:
		- JaidynReiman
		- ElizaWy
		- Stephen Challener (Redshrike)
	- Links:
		- https://github.com/ElizaWy/LPC/tree/main/Characters/Head
		- https://opengameart.org/content/ulpc-expanded-expressions

torso/clothes/sleeveless/sleeveless/female/walk/red.png
	- Note: "pirate shirt" by MadMarcel, edited to all poses by makrohn, edited from tube-top/tanktop to sleeveless by JaidynReiman, cleanup and re-drawing by ElizaWy, edits for v3 bases and further cleanup by bluecarrot16
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- ElizaWy
		- JaidynReiman
		- Matthew Krohn (makrohn)
		- Marcel van de Steeg (MadMarcel)
		- Stephen Challener (Redshrike)
		- Johannes Sjölund (wulax)
	- Links:
		- https://opengameart.org/content/lpc-female-orcogregoblintroll-base-walkcycle
		- https://opengameart.org/content/lpc-curly-hair-elven-ears-white-cape-with-blue-trim-and-more
		- https://opengameart.org/content/lpc-7-womens-shirts
		- http://opengameart.org/content/lpc-clothing-updates

legs/pants/thin/walk.png
	- Note: original male pants by wulax, edited for female by Joe White, recolors and edits to v3 base by bluecarrot16, teen legs by ElizaWy derived from base, climb/jump/run/sit/emotes/revised combat by JaidynReiman based on ElizaWy's LPC Revised
	- Licenses:
		- OGA-BY 3.0
		- GPL 3.0
		- CC-BY-SA 3.0
	- Authors:
		- bluecarrot16
		- JaidynReiman
		- ElizaWy
		- Joe White
		- Matthew Krohn (makrohn)
		- Johannes Sjölund (wulax)
		- Stephen Challener (Redshrike)
	- Links:
		- https://opengameart.org/content/liberated-pixel-cup-lpc-base-assets-sprites-map-tiles
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites
		- http://opengameart.org/content/lpc-clothing-updates
		- https://opengameart.org/content/lpc-expanded-pants

feet/boots/basic/thin/walk.png
	- Note: original by Nila122, edited for male and v3 bases by bluecarrot16, Jump/Sit/Emote/Run/Revised Combat by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 2.0
		- GPL 3.0
	- Authors:
		- JaidynReiman
		- bluecarrot16
		- Nila122
	- Links:
		- https://opengameart.org/content/lpc-clothes-and-hair
		- https://opengameart.org/content/lpc-expanded-socks-shoes

arms/wrists/cuffs/thin/walk.png
	- Note: Original by bluecarrot16, climb/jump/sit/emote/run by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
	- Authors:
		- bluecarrot16
		- JaidynReiman
	- Links:
		- https://opengameart.org/content/lpc-pirates

hair/high_ponytail/adult/fg/walk.png
	- Licenses:
		- OGA-BY 3.0
	- Authors:
		- JaidynReiman
		- ElizaWy
		- bluecarrot16
	- Links:
		- https://opengameart.org/content/lpc-hair
		- https://opengameart.org/content/lpc-expanded-hair

```

### LPC oracle

```
body/bodies/female/walk.png
	- Note: see details at https://opengameart.org/content/lpc-character-bases
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- Benjamin K. Smith (BenCreating)
		- bluecarrot16
		- TheraHedwig
		- Evert
		- MuffinElZangano
		- Durrani
		- Pierre Vigier (pvigier)
		- ElizaWy
		- Matthew Krohn (makrohn)
		- Johannes Sjölund (wulax)
		- Stephen Challener (Redshrike)
	- Links:
		- https://opengameart.org/content/liberated-pixel-cup-lpc-base-assets-sprites-map-tiles
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites
		- https://opengameart.org/content/lpc-ladies
		- https://opengameart.org/content/lpc-7-womens-shirts
		- https://opengameart.org/content/lpc-jump-expanded
		- https://opengameart.org/content/lpc-be-seated
		- https://opengameart.org/content/lpc-revised-character-basics
		- https://gitlab.com/vagabondgame/lpc-characters
		- https://opengameart.org/content/lpc-male-jumping-animation-by-durrani
		- https://opengameart.org/content/lpc-runcycle-and-diagonal-walkcycle

head/heads/human/female/walk.png
	- Note: original head by Redshrike, tweaks by BenCreating, modular version by bluecarrot16
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- bluecarrot16
		- Benjamin K. Smith (BenCreating)
		- Stephen Challener (Redshrike)
	- Links:
		- https://opengameart.org/content/
		- https://opengameart.org/content/lpc-character-bases

head/faces/female/neutral/walk.png
	- Note: Original by Redshrike, Expressions by ElizaWy, mapped to all frames by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
	- Authors:
		- JaidynReiman
		- ElizaWy
		- Stephen Challener (Redshrike)
	- Links:
		- https://github.com/ElizaWy/LPC/tree/main/Characters/Head
		- https://opengameart.org/content/ulpc-expanded-expressions

torso/clothes/robe/female/walk/white.png
	- Licenses:
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- Luke Mehl
	- Links:
		- https://opengameart.org/content/female-mage-clothing-set

torso/waist/belt_robe/female/walk/teal.png
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- Johannes Sjölund (wulax)
		- Matthew Krohn (makrohn)
	- Links:
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites

feet/shoes/basic/thin/walk.png
	- Note: original by wulax, edited for v3 base by bluecarrot16, Jump/Sit/Emote/Run/Revised Combat by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- JaidynReiman
		- bluecarrot16
		- Johannes Sjölund (wulax)
	- Links:
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites
		- http://opengameart.org/content/lpc-clothing-updates
		- https://opengameart.org/content/lpc-expanded-socks-shoes

hat/cloth/hood/adult/walk.png
	- Note: Brown hood by Wulax, original black/white recolors by ??, mapped to idle/run/jump/revised combat by JaidynReiman, along with additional recolors.
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- Johannes Sjölund (wulax)
		- JaidynReiman
	- Links:
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites
		- https://opengameart.org/content/lpc-expanded-hats-facial-helmets

weapon/magic/diamond/universal/foreground/walk/silver.png
	- Licenses:
		- OGA-BY 3.0+
		- GPL 3.0
		- CC-BY 4.0
	- Authors:
		- bluecarrot16
	- Links:
		- https://opengameart.org/content/lpc-more-weapons

```

### LPC swashbuckler

```
body/bodies/male/walk.png
	- Note: see details at https://opengameart.org/content/lpc-character-bases; 'Thick' Male Revised Run/Climb by JaidynReiman (based on ElizaWy's LPC Revised)
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- bluecarrot16
		- JaidynReiman
		- Benjamin K. Smith (BenCreating)
		- Evert
		- Eliza Wyatt (ElizaWy)
		- TheraHedwig
		- MuffinElZangano
		- Durrani
		- Johannes Sjölund (wulax)
		- Stephen Challener (Redshrike)
	- Links:
		- https://opengameart.org/content/liberated-pixel-cup-lpc-base-assets-sprites-map-tiles
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites
		- https://opengameart.org/content/lpc-male-jumping-animation-by-durrani
		- https://opengameart.org/content/lpc-runcycle-and-diagonal-walkcycle
		- https://opengameart.org/content/lpc-revised-character-basics
		- https://opengameart.org/content/lpc-be-seated
		- https://opengameart.org/content/lpc-runcycle-for-male-muscular-and-pregnant-character-bases-with-modular-heads
		- https://opengameart.org/content/lpc-jump-expanded
		- https://opengameart.org/content/lpc-character-bases

head/heads/human/male/walk.png
	- Note: original head by Redshrike, tweaks by BenCreating, modular version by bluecarrot16
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- bluecarrot16
		- Benjamin K. Smith (BenCreating)
		- Stephen Challener (Redshrike)
	- Links:
		- https://opengameart.org/content/liberated-pixel-cup-lpc-base-assets-sprites-map-tiles
		- https://opengameart.org/content/lpc-character-bases

head/faces/male/neutral/walk.png
	- Note: Original by Redshrike, Expressions by ElizaWy, mapped to all frames by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
	- Authors:
		- JaidynReiman
		- ElizaWy
		- Stephen Challener (Redshrike)
	- Links:
		- https://github.com/ElizaWy/LPC/tree/main/Characters/Head
		- https://opengameart.org/content/ulpc-expanded-expressions

torso/clothes/longsleeve/longsleeve/male/walk.png
	- Note: original by wulax; tweaks and further recolors by bluecarrot16; cleanup and climb/jump/run/sit/emote/revised combat adapted from LPC Revised by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- JaidynReiman
		- Johannes Sjölund (wulax)
	- Links:
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites
		- http://opengameart.org/content/lpc-clothing-updates
		- https://opengameart.org/content/lpc-revised-character-basics
		- https://github.com/ElizaWy/LPC/tree/main/Characters/Clothing
		- https://opengameart.org/content/lpc-expanded-sit-run-jump-more
		- https://opengameart.org/content/lpc-expanded-simple-shirts

torso/clothes/vest/male/walk/red.png
	- Licenses:
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- bluecarrot16
		- Thane Brimhall (pennomi)
		- laetissima
		- Stephen Challener (Redshrike)
		- Johannes Sjölund (wulax)
	- Links:
		- https://opengameart.org/content/lpc-2-characters
		- https://opengameart.org/content/lpc-gentleman
		- https://opengameart.org/content/lpc-pirates

legs/pants/male/walk.png
	- Note: original male pants by wulax, recolors and edits to v3 base by bluecarrot16, climb/jump/run/sit/emotes/revised combat by JaidynReiman based on ElizaWy's LPC Revised
	- Licenses:
		- OGA-BY 3.0
		- GPL 3.0
		- CC-BY-SA 3.0
	- Authors:
		- bluecarrot16
		- JaidynReiman
		- ElizaWy
		- Matthew Krohn (makrohn)
		- Johannes Sjölund (wulax)
		- Stephen Challener (Redshrike)
	- Links:
		- https://opengameart.org/content/liberated-pixel-cup-lpc-base-assets-sprites-map-tiles
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites
		- https://opengameart.org/content/lpc-expanded-pants

feet/boots/revised/male/walk.png
	- Note: original overalls and boots by ElizaWy, base animations adapted from v3 overalls by bluecarrot16, boots by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
		- GPL 3.0
	- Authors:
		- JaidynReiman
		- ElizaWy
		- Bluecarrot16
		- Stephen Challener (Redshrike)
		- Johannes Sjölund (wulax)
	- Links:
		- https://github.com/ElizaWy/LPC/tree/main/Characters/Clothing
		- https://opengameart.org/content/lpc-expanded-socks-shoes

hair/long_straight/adult/walk.png
	- Licenses:
		- CC0
	- Authors:
		- JaidynReiman
		- thecilekli
		- bluecarrot16
	- Links:
		- https://opengameart.org/content/lpc-long-straight-hair-with-12-colors
		- https://opengameart.org/content/lpc-hair
		- https://opengameart.org/content/lpc-expanded-hair

beards/mustache/basic/walk.png
	- Note: Original by Nemisys, repositioning by JaidynReiman.
	- Licenses:
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- JaidynReiman
		- Carlo Enrico Victoria (Nemisys)
	- Links:
		- https://opengameart.org/content/lpc-brunet-mustache

hat/pirate/cavalier/adult/walk/red.png
	- Note: Cavalier Hat by Bluecarrot16, layers and added animations by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
	- Authors:
		- bluecarrot16
		- JaidynReiman
	- Links:
		- https://opengameart.org/content/lpc-pirates
		- https://opengameart.org/content/lpc-expanded-hats-facial-helmets

hat/pirate/cavalier/feather/adult/walk/white.png
	- Note: Cavalier Hat by Bluecarrot16, layers and added animations by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
	- Authors:
		- bluecarrot16
		- JaidynReiman
	- Links:
		- https://opengameart.org/content/lpc-pirates
		- https://opengameart.org/content/lpc-expanded-hats-facial-helmets

weapon/sword/rapier/walk/rapier.png
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
	- Authors:
		- Johannes Sjölund (wulax)
		- bluecarrot16
	- Links:
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites
		- https://opengameart.org/content/lpc-extended-weapon-animations

```

### LPC ranger

```
body/bodies/female/walk.png
	- Note: see details at https://opengameart.org/content/lpc-character-bases
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- Benjamin K. Smith (BenCreating)
		- bluecarrot16
		- TheraHedwig
		- Evert
		- MuffinElZangano
		- Durrani
		- Pierre Vigier (pvigier)
		- ElizaWy
		- Matthew Krohn (makrohn)
		- Johannes Sjölund (wulax)
		- Stephen Challener (Redshrike)
	- Links:
		- https://opengameart.org/content/liberated-pixel-cup-lpc-base-assets-sprites-map-tiles
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites
		- https://opengameart.org/content/lpc-ladies
		- https://opengameart.org/content/lpc-7-womens-shirts
		- https://opengameart.org/content/lpc-jump-expanded
		- https://opengameart.org/content/lpc-be-seated
		- https://opengameart.org/content/lpc-revised-character-basics
		- https://gitlab.com/vagabondgame/lpc-characters
		- https://opengameart.org/content/lpc-male-jumping-animation-by-durrani
		- https://opengameart.org/content/lpc-runcycle-and-diagonal-walkcycle

head/heads/human/female/walk.png
	- Note: original head by Redshrike, tweaks by BenCreating, modular version by bluecarrot16
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- bluecarrot16
		- Benjamin K. Smith (BenCreating)
		- Stephen Challener (Redshrike)
	- Links:
		- https://opengameart.org/content/
		- https://opengameart.org/content/lpc-character-bases

head/faces/female/neutral/walk.png
	- Note: Original by Redshrike, Expressions by ElizaWy, mapped to all frames by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
	- Authors:
		- JaidynReiman
		- ElizaWy
		- Stephen Challener (Redshrike)
	- Links:
		- https://github.com/ElizaWy/LPC/tree/main/Characters/Head
		- https://opengameart.org/content/ulpc-expanded-expressions

torso/clothes/longsleeve/longsleeve/female/walk.png
	- Note: original by ElizaWy, edited to v3 bases by bluecarrot16; cleanup and climb/jump/run/sit/emote/revised combat adapted from LPC Revised by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- bluecarrot16
		- ElizaWy
		- JaidynReiman
		- Stephen Challener (Redshrike)
	- Links:
		- https://opengameart.org/content/liberated-pixel-cup-lpc-base-assets-sprites-map-tiles
		- https://opengameart.org/content/lpc-7-womens-shirts
		- http://opengameart.org/content/lpc-clothing-updates
		- https://opengameart.org/content/lpc-revised-character-basics
		- https://github.com/ElizaWy/LPC/tree/main/Characters/Clothing
		- https://opengameart.org/content/lpc-expanded-sit-run-jump-more
		- https://opengameart.org/content/lpc-expanded-simple-shirts

torso/armour/leather/female/walk.png
	- Note: adapted to v3 bases by bluecarrot16, reduced colors and climb/emote/jump by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- Johannes Sjölund (wulax)
		- bluecarrot16
		- JaidynReiman
	- Links:
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites
		- https://opengameart.org/content/lpc-clothing-updates
		- https://opengameart.org/content/lpc-expanded-armor

legs/pants/thin/walk.png
	- Note: original male pants by wulax, edited for female by Joe White, recolors and edits to v3 base by bluecarrot16, teen legs by ElizaWy derived from base, climb/jump/run/sit/emotes/revised combat by JaidynReiman based on ElizaWy's LPC Revised
	- Licenses:
		- OGA-BY 3.0
		- GPL 3.0
		- CC-BY-SA 3.0
	- Authors:
		- bluecarrot16
		- JaidynReiman
		- ElizaWy
		- Joe White
		- Matthew Krohn (makrohn)
		- Johannes Sjölund (wulax)
		- Stephen Challener (Redshrike)
	- Links:
		- https://opengameart.org/content/liberated-pixel-cup-lpc-base-assets-sprites-map-tiles
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites
		- http://opengameart.org/content/lpc-clothing-updates
		- https://opengameart.org/content/lpc-expanded-pants

feet/boots/basic/thin/walk.png
	- Note: original by Nila122, edited for male and v3 bases by bluecarrot16, Jump/Sit/Emote/Run/Revised Combat by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 2.0
		- GPL 3.0
	- Authors:
		- JaidynReiman
		- bluecarrot16
		- Nila122
	- Links:
		- https://opengameart.org/content/lpc-clothes-and-hair
		- https://opengameart.org/content/lpc-expanded-socks-shoes

cape/solid/fg/walk.png
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- bluecarrot16
		- JaidynReiman
	- Links:
		- https://opengameart.org/content/lpc-curly-hair-elven-ears-white-cape-with-blue-trim-and-more
		- https://opengameart.org/content/lpc-roman-armor
		- http://opengameart.org/content/lpc-clothing-updates

cape/solid/bg/walk.png
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- Nila122
		- JaidynReiman
	- Links:
		- https://opengameart.org/content/lpc-curly-hair-elven-ears-white-cape-with-blue-trim-and-more
		- https://opengameart.org/content/lpc-roman-armor

hat/cloth/hood/adult/walk.png
	- Note: Brown hood by Wulax, original black/white recolors by ??, mapped to idle/run/jump/revised combat by JaidynReiman, along with additional recolors.
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- Johannes Sjölund (wulax)
		- JaidynReiman
	- Links:
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites
		- https://opengameart.org/content/lpc-expanded-hats-facial-helmets

quiver/walk/quiver.png
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- Johannes Sjölund (wulax)
	- Links:
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites

weapon/ranged/bow/recurve/universal/background/walk/medium.png
	- Note: modified by daneeklu, from "normal" bow by wulax; walk animations by pvigier; split into layers and tweaked for v3 character bases by bluecarrot16
	- Licenses:
		- CC-BY-SA 3.0
	- Authors:
		- Daniel Eddeland (daneeklu)
		- gr3yh47
		- Johannes Sjölund (wulax)
		- Pierre Vigier (pvigier)
	- Links:
		- https://opengameart.org/content/lpc-weapons-two-bows-a-spear-and-a-trident
		- https://opengameart.org/content/lpc-walk-animations-for-bows

```

### LPC witch

```
body/bodies/female/walk.png
	- Note: see details at https://opengameart.org/content/lpc-character-bases
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- Benjamin K. Smith (BenCreating)
		- bluecarrot16
		- TheraHedwig
		- Evert
		- MuffinElZangano
		- Durrani
		- Pierre Vigier (pvigier)
		- ElizaWy
		- Matthew Krohn (makrohn)
		- Johannes Sjölund (wulax)
		- Stephen Challener (Redshrike)
	- Links:
		- https://opengameart.org/content/liberated-pixel-cup-lpc-base-assets-sprites-map-tiles
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites
		- https://opengameart.org/content/lpc-ladies
		- https://opengameart.org/content/lpc-7-womens-shirts
		- https://opengameart.org/content/lpc-jump-expanded
		- https://opengameart.org/content/lpc-be-seated
		- https://opengameart.org/content/lpc-revised-character-basics
		- https://gitlab.com/vagabondgame/lpc-characters
		- https://opengameart.org/content/lpc-male-jumping-animation-by-durrani
		- https://opengameart.org/content/lpc-runcycle-and-diagonal-walkcycle

head/heads/human/female/walk.png
	- Note: original head by Redshrike, tweaks by BenCreating, modular version by bluecarrot16
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- bluecarrot16
		- Benjamin K. Smith (BenCreating)
		- Stephen Challener (Redshrike)
	- Links:
		- https://opengameart.org/content/
		- https://opengameart.org/content/lpc-character-bases

head/faces/female/neutral/walk.png
	- Note: Original by Redshrike, Expressions by ElizaWy, mapped to all frames by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
	- Authors:
		- JaidynReiman
		- ElizaWy
		- Stephen Challener (Redshrike)
	- Links:
		- https://github.com/ElizaWy/LPC/tree/main/Characters/Head
		- https://opengameart.org/content/ulpc-expanded-expressions

dress/slit/female/walk/purple.png
	- Note: original "TightDress" by Nila122, by ElizaWy, extended to all animation frames and edited for v3 bases by bluecarrot16
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 2.0
		- GPL 3.0
	- Authors:
		- Nila122
		- ElizaWy
		- bluecarrot16
	- Links:
		- https://opengameart.org/content/lpc-clothes-and-hair
		- http://opengameart.org/content/lpc-clothing-updates

feet/boots/basic/thin/walk.png
	- Note: original by Nila122, edited for male and v3 bases by bluecarrot16, Jump/Sit/Emote/Run/Revised Combat by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 2.0
		- GPL 3.0
	- Authors:
		- JaidynReiman
		- bluecarrot16
		- Nila122
	- Links:
		- https://opengameart.org/content/lpc-clothes-and-hair
		- https://opengameart.org/content/lpc-expanded-socks-shoes

hair/long/adult/walk.png
	- Licenses:
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- JaidynReiman
		- Manuel Riecke (MrBeast)
	- Links:
		- https://opengameart.org/content/liberated-pixel-cup-lpc-base-assets-sprites-map-tiles
		- https://opengameart.org/content/lpc-expanded-hair

weapon/magic/gnarled/universal/foreground/walk/dark.png
	- Licenses:
		- OGA-BY 3.0+
		- GPL 3.0
		- CC-BY 4.0
	- Authors:
		- bluecarrot16
	- Links:
		- https://opengameart.org/content/lpc-more-weapons

hat/magic/wizard/base/adult/walk/base_black.png
	- Note: Original Wizard Hat and Recolors by bigbeargames and reemax; split into separate layers with new recolors by JaidynReiman
	- Licenses:
		- CC-BY-SA 3.0
		- GPL 2.0
		- GPL 3.0
	- Authors:
		- Michael Whitlock (bigbeargames)
		- Tuomo Untinen (reemax)
		- JaidynReiman
	- Links:
		- https://opengameart.org/content/lpc-items-and-game-effects
		- https://opengameart.org/content/lpc-pointed-hats
		- https://opengameart.org/content/lpc-expanded-hats-facial-helmets

hat/magic/wizard/belt/adult/walk/purple.png
	- Note: Original Wizard Hat and Recolors by bigbeargames and reemax; split into separate layers with new recolors by JaidynReiman
	- Licenses:
		- CC-BY-SA 3.0
		- GPL 2.0
		- GPL 3.0
	- Authors:
		- Michael Whitlock (bigbeargames)
		- Tuomo Untinen (reemax)
		- JaidynReiman
	- Links:
		- https://opengameart.org/content/lpc-items-and-game-effects
		- https://opengameart.org/content/lpc-pointed-hats
		- https://opengameart.org/content/lpc-expanded-hats-facial-helmets

```

### LPC bard

```
body/bodies/male/walk.png
	- Note: see details at https://opengameart.org/content/lpc-character-bases; 'Thick' Male Revised Run/Climb by JaidynReiman (based on ElizaWy's LPC Revised)
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- bluecarrot16
		- JaidynReiman
		- Benjamin K. Smith (BenCreating)
		- Evert
		- Eliza Wyatt (ElizaWy)
		- TheraHedwig
		- MuffinElZangano
		- Durrani
		- Johannes Sjölund (wulax)
		- Stephen Challener (Redshrike)
	- Links:
		- https://opengameart.org/content/liberated-pixel-cup-lpc-base-assets-sprites-map-tiles
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites
		- https://opengameart.org/content/lpc-male-jumping-animation-by-durrani
		- https://opengameart.org/content/lpc-runcycle-and-diagonal-walkcycle
		- https://opengameart.org/content/lpc-revised-character-basics
		- https://opengameart.org/content/lpc-be-seated
		- https://opengameart.org/content/lpc-runcycle-for-male-muscular-and-pregnant-character-bases-with-modular-heads
		- https://opengameart.org/content/lpc-jump-expanded
		- https://opengameart.org/content/lpc-character-bases

head/heads/human/male/walk.png
	- Note: original head by Redshrike, tweaks by BenCreating, modular version by bluecarrot16
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- bluecarrot16
		- Benjamin K. Smith (BenCreating)
		- Stephen Challener (Redshrike)
	- Links:
		- https://opengameart.org/content/liberated-pixel-cup-lpc-base-assets-sprites-map-tiles
		- https://opengameart.org/content/lpc-character-bases

head/faces/male/neutral/walk.png
	- Note: Original by Redshrike, Expressions by ElizaWy, mapped to all frames by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
	- Authors:
		- JaidynReiman
		- ElizaWy
		- Stephen Challener (Redshrike)
	- Links:
		- https://github.com/ElizaWy/LPC/tree/main/Characters/Head
		- https://opengameart.org/content/ulpc-expanded-expressions

torso/clothes/longsleeve/longsleeve/male/walk.png
	- Note: original by wulax; tweaks and further recolors by bluecarrot16; cleanup and climb/jump/run/sit/emote/revised combat adapted from LPC Revised by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- JaidynReiman
		- Johannes Sjölund (wulax)
	- Links:
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites
		- http://opengameart.org/content/lpc-clothing-updates
		- https://opengameart.org/content/lpc-revised-character-basics
		- https://github.com/ElizaWy/LPC/tree/main/Characters/Clothing
		- https://opengameart.org/content/lpc-expanded-sit-run-jump-more
		- https://opengameart.org/content/lpc-expanded-simple-shirts

torso/clothes/vest/male/walk/yellow.png
	- Licenses:
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- bluecarrot16
		- Thane Brimhall (pennomi)
		- laetissima
		- Stephen Challener (Redshrike)
		- Johannes Sjölund (wulax)
	- Links:
		- https://opengameart.org/content/lpc-2-characters
		- https://opengameart.org/content/lpc-gentleman
		- https://opengameart.org/content/lpc-pirates

legs/pants/male/walk.png
	- Note: original male pants by wulax, recolors and edits to v3 base by bluecarrot16, climb/jump/run/sit/emotes/revised combat by JaidynReiman based on ElizaWy's LPC Revised
	- Licenses:
		- OGA-BY 3.0
		- GPL 3.0
		- CC-BY-SA 3.0
	- Authors:
		- bluecarrot16
		- JaidynReiman
		- ElizaWy
		- Matthew Krohn (makrohn)
		- Johannes Sjölund (wulax)
		- Stephen Challener (Redshrike)
	- Links:
		- https://opengameart.org/content/liberated-pixel-cup-lpc-base-assets-sprites-map-tiles
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites
		- https://opengameart.org/content/lpc-expanded-pants

feet/boots/basic/male/walk.png
	- Note: original by Nila122, edited for male and v3 bases by bluecarrot16, Jump/Sit/Emote/Run/Revised Combat by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 2.0
		- GPL 3.0
	- Authors:
		- JaidynReiman
		- bluecarrot16
		- Nila122
	- Links:
		- https://opengameart.org/content/lpc-clothes-and-hair
		- https://opengameart.org/content/lpc-expanded-socks-shoes

hair/curly_short/adult/walk.png
	- Licenses:
		- OGA-BY 3.0
	- Authors:
		- ElizaWy
	- Links:
		- https://opengameart.org/content/lpc-hair
		- https://opengameart.org/content/lpc-expanded-sit-run-jump-more

hat/pirate/bonnie/adult/walk/blue.png
	- Note: Bonnie Hat by Bluecarrot16, layers and added animations by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
	- Authors:
		- bluecarrot16
		- JaidynReiman
	- Links:
		- https://opengameart.org/content/lpc-pirates
		- https://opengameart.org/content/lpc-expanded-hats-facial-helmets

hat/pirate/bonnie/feather/adult/walk/white.png
	- Note: Bonnie Hat by Bluecarrot16, layers and added animations by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
	- Authors:
		- bluecarrot16
		- JaidynReiman
	- Links:
		- https://opengameart.org/content/lpc-pirates
		- https://opengameart.org/content/lpc-expanded-hats-facial-helmets

weapon/sword/rapier/walk/rapier.png
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
	- Authors:
		- Johannes Sjölund (wulax)
		- bluecarrot16
	- Links:
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites
		- https://opengameart.org/content/lpc-extended-weapon-animations

```

<!-- lpc-parts credits: generated by art-samples/lpc-trial/bake-parts.cjs, do not edit by hand -->
## LPC figure parts (`assets/generated/sprites/lpc-parts/`, Settings → Figures "LPC figures that follow race and gear")

Added 2026-12-21 (VISUAL_PLAN P1). Each fighter's map figure is put together in the browser from these part images: single layers of the
Universal LPC Spritesheet Character Generator (https://github.com/LiberatedPixelCup/Universal-LPC-Spritesheet-Character-Generator), each drawn
alone in one colour, recoloured toward the game's palette and cropped to the walk and hurt rows (**changed versions** of the originals).
The people of the colosseum grounds (HUB_PLAN H2, 2026-12-22: Fonjo, Socket and Gearing, the goblin vendor, the drill master, the priestess) are built from the same parts; Fonjo's red skin is our own colour ramp.
Same licences as the figures above (CC-BY-SA 3.0 / GPL 3.0 / OGA-BY 3.0, some CC-BY or CC0, per entry below); the game is shared under GPL 3.0.
Two parts are our own changes of LPC parts (B5 part two, 2026-12-23, tools/lpc-extra-parts.cjs): the **war hammer** is the LPC mace (credits below, under weapon:Mace) with its spiked ball redrawn as a square hammer head, and the **tower shield** is the LPC scutum (bluecarrot16 and Sander Frenken, OGA-BY 3.0, https://opengameart.org/content/lpc-shields), its white paint blank coloured red.

Credits of every layer used (also in `assets/generated/sprites/lpc-parts/credits.txt`):

```
body/bodies/male/walk.png
	- Note: see details at https://opengameart.org/content/lpc-character-bases; 'Thick' Male Revised Run/Climb by JaidynReiman (based on ElizaWy's LPC Revised)
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- bluecarrot16
		- JaidynReiman
		- Benjamin K. Smith (BenCreating)
		- Evert
		- Eliza Wyatt (ElizaWy)
		- TheraHedwig
		- MuffinElZangano
		- Durrani
		- Johannes Sjölund (wulax)
		- Stephen Challener (Redshrike)
	- Links:
		- https://opengameart.org/content/liberated-pixel-cup-lpc-base-assets-sprites-map-tiles
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites
		- https://opengameart.org/content/lpc-male-jumping-animation-by-durrani
		- https://opengameart.org/content/lpc-runcycle-and-diagonal-walkcycle
		- https://opengameart.org/content/lpc-revised-character-basics
		- https://opengameart.org/content/lpc-be-seated
		- https://opengameart.org/content/lpc-runcycle-for-male-muscular-and-pregnant-character-bases-with-modular-heads
		- https://opengameart.org/content/lpc-jump-expanded
		- https://opengameart.org/content/lpc-character-bases

head/heads/human/male/walk.png
	- Note: original head by Redshrike, tweaks by BenCreating, modular version by bluecarrot16
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- bluecarrot16
		- Benjamin K. Smith (BenCreating)
		- Stephen Challener (Redshrike)
	- Links:
		- https://opengameart.org/content/liberated-pixel-cup-lpc-base-assets-sprites-map-tiles
		- https://opengameart.org/content/lpc-character-bases

head/faces/male/neutral/walk.png
	- Note: Original by Redshrike, Expressions by ElizaWy, mapped to all frames by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
	- Authors:
		- JaidynReiman
		- ElizaWy
		- Stephen Challener (Redshrike)
	- Links:
		- https://github.com/ElizaWy/LPC/tree/main/Characters/Head
		- https://opengameart.org/content/ulpc-expanded-expressions

torso/clothes/longsleeve/longsleeve/male/walk.png
	- Note: original by wulax; tweaks and further recolors by bluecarrot16; cleanup and climb/jump/run/sit/emote/revised combat adapted from LPC Revised by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- JaidynReiman
		- Johannes Sjölund (wulax)
	- Links:
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites
		- http://opengameart.org/content/lpc-clothing-updates
		- https://opengameart.org/content/lpc-revised-character-basics
		- https://github.com/ElizaWy/LPC/tree/main/Characters/Clothing
		- https://opengameart.org/content/lpc-expanded-sit-run-jump-more
		- https://opengameart.org/content/lpc-expanded-simple-shirts

legs/pants/male/walk.png
	- Note: original male pants by wulax, recolors and edits to v3 base by bluecarrot16, climb/jump/run/sit/emotes/revised combat by JaidynReiman based on ElizaWy's LPC Revised
	- Licenses:
		- OGA-BY 3.0
		- GPL 3.0
		- CC-BY-SA 3.0
	- Authors:
		- bluecarrot16
		- JaidynReiman
		- ElizaWy
		- Matthew Krohn (makrohn)
		- Johannes Sjölund (wulax)
		- Stephen Challener (Redshrike)
	- Links:
		- https://opengameart.org/content/liberated-pixel-cup-lpc-base-assets-sprites-map-tiles
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites
		- https://opengameart.org/content/lpc-expanded-pants

feet/boots/basic/male/walk.png
	- Note: original by Nila122, edited for male and v3 bases by bluecarrot16, Jump/Sit/Emote/Run/Revised Combat by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 2.0
		- GPL 3.0
	- Authors:
		- JaidynReiman
		- bluecarrot16
		- Nila122
	- Links:
		- https://opengameart.org/content/lpc-clothes-and-hair
		- https://opengameart.org/content/lpc-expanded-socks-shoes

hair/parted/adult/walk.png
	- Note: down 4 and 5 added by JaidynReiman; recolors by Joe White; original by Manuel Riecke (MrBeast)
	- Licenses:
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- JaidynReiman
		- Joe White
		- Manuel Riecke (MrBeast)
	- Links:
		- https://opengameart.org/content/liberated-pixel-cup-lpc-base-assets-sprites-map-tiles
		- https://github.com/jrconway3/Universal-LPC-spritesheet/commit/46ddcf05a0e43e7aa6ffd47d350eef0eb529ac24
		- https://opengameart.org/content/lpc-expanded-hair

torso/armour/leather/male/walk.png
	- Note: adapted to v3 bases by bluecarrot16, reduced colors and climb/emote/jump by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- Johannes Sjölund (wulax)
		- bluecarrot16
		- JaidynReiman
	- Links:
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites
		- https://opengameart.org/content/lpc-clothing-updates
		- https://opengameart.org/content/lpc-expanded-armor

torso/chainmail/male/walk.png
	- Note: minor edits by bluecarrot16, reduced colors by Napsio, adjusted Male colors and Idle/Sit/Emote/Climb/Run by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- Johannes Sjölund (wulax)
		- Napsio (Vitruvian Studio)
		- JaidynReiman
	- Links:
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites

shoulders/mantal/male/walk.png
	- Note: Original by bluecarrot16, climb/jump/sit/emote/run by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
		- GPL 3.0
	- Authors:
		- bluecarrot16
		- JaidynReiman
	- Links:
		- https://opengameart.org/content/lpc-pirates

torso/armour/legion/male/walk.png
	- Note: adapted to v3 bases by bluecarrot16, jump/run/sit/combat and teen by JaidynReiman, color reduction to 6 colors inspired by Napsio (Vitruvian Studio)
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 2.0
		- GPL 3.0
	- Authors:
		- Napsio (Vitruvian Studio)
		- JaidynReiman
		- bluecarrot16
		- Nila122
	- Links:
		- https://opengameart.org/content/lpc-roman-armor

shoulders/legion/male/walk.png
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 2.0
		- GPL 3.0
	- Authors:
		- Nila122
	- Links:
		- https://opengameart.org/content/lpc-roman-armor

torso/armour/plate/male/walk.png
	- Note: original by wulax, recolor by bigbeargames, color reduced to 7 colors and adapted to v3 bases by bluecarrot16, run/jump/sit/climb/revised combat by JaidynReiman, reduced colors to 6 (based on Napsio's Vitruvian)
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- Napsio (Vitruvian Studio)
		- JaidynReiman
		- bluecarrot16
		- Michael Whitlock (bigbeargames)
		- Johannes Sjölund (wulax)
	- Links:
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites
		- https://opengameart.org/content/lpc-combat-armor-for-women

legs/armour/plate/male/walk.png
	- Note: reduced to 7 colors an adapted to v3 bases by bluecarrot16, climb/jump/sit/emote/run by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- bluecarrot16
		- JaidynReiman
		- Michael Whitlock (bigbeargames)
		- Matthew Krohn (makrohn)
		- Johannes Sjölund (wulax)
	- Links:
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites

feet/armour/plate/male/walk.png
	- Note: original by wulax, recolors by bigbeargames, edits for v3 base and recolors by bluecarrot16
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- Matthew Krohn (makrohn)
		- Johannes Sjölund (wulax)
	- Links:
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites

arms/armour/plate/male/walk.png
	- Note: original by wulax, recolors by bigbeargames; adapted to v3 bases and further recolors by bluecarrot16, climb/emote/jump by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- Michael Whitlock (bigbeargames)
		- Matthew Krohn (makrohn)
		- Johannes Sjölund (wulax)
		- bluecarrot16
		- JaidynReiman
	- Links:
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites
		- http://opengameart.org/content/lpc-clothing-updates

hat/helmet/barbuta/male/walk.png
	- Licenses:
		- OGA-BY 3.0
		- CC-BY 3.0
		- CC-BY 4.0
		- GPL 2.0
		- GPL 3.0
	- Authors:
		- bluecarrot16
	- Links:
		- https://opengameart.org/content/lpc-helmets
		- https://opengameart.org/content/lpc-expanded-hats-facial-helmets

shield/round/walk/brown.png
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- Johannes Sjölund (wulax)
		- Michael Whitlock (bigbeargames)
		- DarkwallLKE
		- Tuomo Untinen (reemax)
	- Links:
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites
		- https://opengameart.org/content/lpc-shields-pack

shield/round/walk/gold.png
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- Johannes Sjölund (wulax)
		- Michael Whitlock (bigbeargames)
		- DarkwallLKE
		- Tuomo Untinen (reemax)
	- Links:
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites
		- https://opengameart.org/content/lpc-shields-pack

shield/kite/male/walk/kite_gray_gray.png
	- Licenses:
		- CC-BY-SA 3.0
		- GPL 2.0
		- GPL 3.0
	- Authors:
		- DarkwallLKE
		- Tuomo Untinen (reemax)
		- Michael Whitlock (bigbeargames)
	- Links:
		- https://opengameart.org/content/lpc-kite-shield
		- https://opengameart.org/content/lpc-shields-pack

shield/scutum/paint/bg/walk/scutum.png
	- Licenses:
		- OGA-BY 3.0
	- Authors:
		- bluecarrot16
		- Sander Frenken (castelonia)
	- Links:
		- https://opengameart.org/content/lpc-shields

shield/scutum_trim/bg/walk/scutum_trim.png
	- Licenses:
		- OGA-BY 3.0
	- Authors:
		- bluecarrot16
		- Sander Frenken (castelonia)
	- Links:
		- https://opengameart.org/content/lpc-shields

weapon/sword/dagger/walk/dagger.png
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- bluecarrot16
		- Johannes Sjölund (wulax)
		- Matthew Krohn (makrohn)
	- Links:
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites
		- https://opengameart.org/content/lpc-extended-weapon-animations

weapon/sword/arming/universal/fg/walk/steel.png
	- Licenses:
		- OGA-BY 3.0
	- Authors:
		- ElizaWy; walk and down by JaidynReiman
	- Links:
		- https://github.com/ElizaWy/LPC/tree/main/Characters/Props/Sword%2001%20-%20Arming%20Sword
		- https://opengameart.org/content/lpc-expanded-sit-run-jump-more

weapon/sword/rapier/walk/rapier.png
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
	- Authors:
		- Johannes Sjölund (wulax)
		- bluecarrot16
	- Links:
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites
		- https://opengameart.org/content/lpc-extended-weapon-animations

weapon/sword/saber/walk/saber.png
	- Licenses:
		- CC-BY-SA 3.0
	- Authors:
		- Daniel Eddeland (daneeklu)
		- Johannes Sjölund (wulax)
		- gr3yh47
		- bluecarrot16
	- Links:
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites
		- https://opengameart.org/content/lpc-extended-weapon-animations

weapon/sword/longsword/walk/longsword.png
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
	- Authors:
		- Johannes Sjölund (wulax)
		- bluecarrot16
	- Links:
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites
		- https://opengameart.org/content/lpc-extended-weapon-animations

weapon/blunt/waraxe/behind/walk/waraxe.png
	- Licenses:
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- Benjamin K. Smith (BenCreating)
		- bluecarrot16
		- Sander Frenken (castelonia)
	- Links:
		- https://opengameart.org/content/lpc-medieval-weapons

weapon/blunt/mace/walk/mace.png
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
	- Authors:
		- Johannes Sjölund (wulax)
		- bluecarrot16
	- Links:
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites
		- https://opengameart.org/content/lpc-extended-weapon-animations

weapon/blunt/flail/behind/walk/flail.png
	- Licenses:
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- Benjamin K. Smith (BenCreating)
		- bluecarrot16
		- Sander Frenken (castelonia)
	- Links:
		- https://opengameart.org/content/lpc-medieval-weapons

weapon/magic/simple/foreground/walk/simple.png
	- Note: original by DrJamgo, hands switched and split into to layers by bluecarrot16
	- Licenses:
		- CC0
	- Authors:
		- bluecarrot16
		- Dr. Jamgo
	- Links:
		- https://opengameart.org/content/lpc-simple-staff

weapon/polearm/spear/foreground/walk/medium.png
	- Note: original by wulax, walk animations redone by pvigier, split into layers and tweaked for v3 character bases by bluecarrot16
	- Licenses:
		- CC-BY-SA 3.0
	- Authors:
		- Pierre Vigier (pvigier)
		- Johannes Sjölund (wulax)
		- Inboxninja
	- Links:
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites
		- https://opengameart.org/content/lpc-spear-and-shovel-reworked

weapon/polearm/halberd/behind/walk/halberd.png
	- Licenses:
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- Benjamin K. Smith (BenCreating)
		- bluecarrot16
		- Sander Frenken (castelonia)
	- Links:
		- https://opengameart.org/content/lpc-medieval-weapons

weapon/polearm/scythe/walk/scythe.png
	- Licenses:
		- CC-BY-SA 3.0
	- Authors:
		- bluecarrot16
	- Links:
		- https://opengameart.org/content/lpc-extended-weapon-animations

weapon/ranged/bow/recurve/universal/background/walk/medium.png
	- Note: modified by daneeklu, from "normal" bow by wulax; walk animations by pvigier; split into layers and tweaked for v3 character bases by bluecarrot16
	- Licenses:
		- CC-BY-SA 3.0
	- Authors:
		- Daniel Eddeland (daneeklu)
		- gr3yh47
		- Johannes Sjölund (wulax)
		- Pierre Vigier (pvigier)
	- Links:
		- https://opengameart.org/content/lpc-weapons-two-bows-a-spear-and-a-trident
		- https://opengameart.org/content/lpc-walk-animations-for-bows

weapon/ranged/bow/great/universal/background/walk/medium.png
	- Note: modified by daneeklu, from "normal" bow by wulax; walk animations by pvigier; split into layers and tweaked for v3 character bases by bluecarrot16
	- Licenses:
		- CC-BY-SA 3.0
	- Authors:
		- Daniel Eddeland (daneeklu)
		- gr3yh47
		- Johannes Sjölund (wulax)
		- Pierre Vigier (pvigier)
	- Links:
		- https://opengameart.org/content/lpc-weapons-two-bows-a-spear-and-a-trident
		- https://opengameart.org/content/lpc-walk-animations-for-bows

weapon/ranged/crossbow/background/walk/crossbow.png
	- Note: original by drjamgo, modified for v3 character bases and split into layers by bluecarrot16
	- Licenses:
		- CC0
	- Authors:
		- bluecarrot16
		- drjamgo@hotmail.com
	- Links:
		- https://opengameart.org/content/lpc-crossbow-final

weapon/ranged/slingshot/foreground/walk/slingshot.png
	- Licenses:
		- OGA-BY 3.0+
		- GPL 3.0
		- CC-BY 4.0
	- Authors:
		- bluecarrot16
	- Links:
		- https://opengameart.org/content/lpc-more-weapons

body/bodies/female/walk.png
	- Note: see details at https://opengameart.org/content/lpc-character-bases
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- Benjamin K. Smith (BenCreating)
		- bluecarrot16
		- TheraHedwig
		- Evert
		- MuffinElZangano
		- Durrani
		- Pierre Vigier (pvigier)
		- ElizaWy
		- Matthew Krohn (makrohn)
		- Johannes Sjölund (wulax)
		- Stephen Challener (Redshrike)
	- Links:
		- https://opengameart.org/content/liberated-pixel-cup-lpc-base-assets-sprites-map-tiles
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites
		- https://opengameart.org/content/lpc-ladies
		- https://opengameart.org/content/lpc-7-womens-shirts
		- https://opengameart.org/content/lpc-jump-expanded
		- https://opengameart.org/content/lpc-be-seated
		- https://opengameart.org/content/lpc-revised-character-basics
		- https://gitlab.com/vagabondgame/lpc-characters
		- https://opengameart.org/content/lpc-male-jumping-animation-by-durrani
		- https://opengameart.org/content/lpc-runcycle-and-diagonal-walkcycle

head/heads/human/female/walk.png
	- Note: original head by Redshrike, tweaks by BenCreating, modular version by bluecarrot16
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- bluecarrot16
		- Benjamin K. Smith (BenCreating)
		- Stephen Challener (Redshrike)
	- Links:
		- https://opengameart.org/content/
		- https://opengameart.org/content/lpc-character-bases

head/faces/female/neutral/walk.png
	- Note: Original by Redshrike, Expressions by ElizaWy, mapped to all frames by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
	- Authors:
		- JaidynReiman
		- ElizaWy
		- Stephen Challener (Redshrike)
	- Links:
		- https://github.com/ElizaWy/LPC/tree/main/Characters/Head
		- https://opengameart.org/content/ulpc-expanded-expressions

torso/clothes/longsleeve/longsleeve/female/walk.png
	- Note: original by ElizaWy, edited to v3 bases by bluecarrot16; cleanup and climb/jump/run/sit/emote/revised combat adapted from LPC Revised by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- bluecarrot16
		- ElizaWy
		- JaidynReiman
		- Stephen Challener (Redshrike)
	- Links:
		- https://opengameart.org/content/liberated-pixel-cup-lpc-base-assets-sprites-map-tiles
		- https://opengameart.org/content/lpc-7-womens-shirts
		- http://opengameart.org/content/lpc-clothing-updates
		- https://opengameart.org/content/lpc-revised-character-basics
		- https://github.com/ElizaWy/LPC/tree/main/Characters/Clothing
		- https://opengameart.org/content/lpc-expanded-sit-run-jump-more
		- https://opengameart.org/content/lpc-expanded-simple-shirts

legs/pants/thin/walk.png
	- Note: original male pants by wulax, edited for female by Joe White, recolors and edits to v3 base by bluecarrot16, teen legs by ElizaWy derived from base, climb/jump/run/sit/emotes/revised combat by JaidynReiman based on ElizaWy's LPC Revised
	- Licenses:
		- OGA-BY 3.0
		- GPL 3.0
		- CC-BY-SA 3.0
	- Authors:
		- bluecarrot16
		- JaidynReiman
		- ElizaWy
		- Joe White
		- Matthew Krohn (makrohn)
		- Johannes Sjölund (wulax)
		- Stephen Challener (Redshrike)
	- Links:
		- https://opengameart.org/content/liberated-pixel-cup-lpc-base-assets-sprites-map-tiles
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites
		- http://opengameart.org/content/lpc-clothing-updates
		- https://opengameart.org/content/lpc-expanded-pants

feet/boots/basic/thin/walk.png
	- Note: original by Nila122, edited for male and v3 bases by bluecarrot16, Jump/Sit/Emote/Run/Revised Combat by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 2.0
		- GPL 3.0
	- Authors:
		- JaidynReiman
		- bluecarrot16
		- Nila122
	- Links:
		- https://opengameart.org/content/lpc-clothes-and-hair
		- https://opengameart.org/content/lpc-expanded-socks-shoes

hair/ponytail/adult/fg/walk.png
	- Licenses:
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- JaidynReiman
		- Manuel Riecke (MrBeast)
	- Links:
		- https://opengameart.org/content/liberated-pixel-cup-lpc-base-assets-sprites-map-tiles
		- https://opengameart.org/content/lpc-expanded-hair

torso/armour/leather/female/walk.png
	- Note: adapted to v3 bases by bluecarrot16, reduced colors and climb/emote/jump by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- Johannes Sjölund (wulax)
		- bluecarrot16
		- JaidynReiman
	- Links:
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites
		- https://opengameart.org/content/lpc-clothing-updates
		- https://opengameart.org/content/lpc-expanded-armor

torso/chainmail/female/walk.png
	- Note: minor edits by bluecarrot16, reduced colors by Napsio, adjusted Male colors and Idle/Sit/Emote/Climb/Run by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- Johannes Sjölund (wulax)
		- Napsio (Vitruvian Studio)
		- JaidynReiman
	- Links:
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites

shoulders/mantal/thin/walk.png
	- Note: Original by bluecarrot16, climb/jump/sit/emote/run by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
		- GPL 3.0
	- Authors:
		- bluecarrot16
		- JaidynReiman
	- Links:
		- https://opengameart.org/content/lpc-pirates

torso/armour/legion/female/walk.png
	- Note: adapted to v3 bases by bluecarrot16, jump/run/sit/combat and teen by JaidynReiman, color reduction to 6 colors inspired by Napsio (Vitruvian Studio)
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 2.0
		- GPL 3.0
	- Authors:
		- Napsio (Vitruvian Studio)
		- JaidynReiman
		- bluecarrot16
		- Nila122
	- Links:
		- https://opengameart.org/content/lpc-roman-armor

shoulders/legion/female/walk.png
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 2.0
		- GPL 3.0
	- Authors:
		- Nila122
	- Links:
		- https://opengameart.org/content/lpc-roman-armor

torso/armour/plate/female/walk.png
	- Note: original by wulax, adapted to female base by makrohn, recolor by bigbeargames, color reduced to 7 colors and adapted to v3 bases by bluecarrot16, run/jump/sit/climb/revised combat by JaidynReiman, reduced colors to 6 (based on Napsio's Vitruvian)
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- JaidynReiman
		- bluecarrot16
		- Michael Whitlock (bigbeargames)
		- Matthew Krohn (makrohn)
		- Johannes Sjölund (wulax)
	- Links:
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites
		- https://opengameart.org/content/lpc-combat-armor-for-women
		- http://opengameart.org/content/lpc-clothing-updates

legs/armour/plate/thin/walk.png
	- Note: reduced to 7 colors an adapted to v3 bases by bluecarrot16, climb/jump/sit/emote/run by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- bluecarrot16
		- JaidynReiman
		- Michael Whitlock (bigbeargames)
		- Matthew Krohn (makrohn)
		- Johannes Sjölund (wulax)
	- Links:
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites

feet/armour/plate/thin/walk.png
	- Note: original by wulax, recolors by bigbeargames, edits for v3 base and recolors by bluecarrot16
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- Matthew Krohn (makrohn)
		- Johannes Sjölund (wulax)
	- Links:
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites

arms/armour/plate/thin/walk.png
	- Note: original by wulax, adapted to female by makrohn, recolors by bigbeargames; adapted to v3 bases and further recolors by bluecarrot16, climb/emote by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- Michael Whitlock (bigbeargames)
		- Matthew Krohn (makrohn)
		- Johannes Sjölund (wulax)
		- bluecarrot16
		- JaidynReiman
	- Links:
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites
		- https://opengameart.org/content/lpc-combat-armor-for-women
		- http://opengameart.org/content/lpc-clothing-updates

hat/helmet/barbuta/female/walk.png
	- Licenses:
		- OGA-BY 3.0
		- CC-BY 3.0
		- CC-BY 4.0
		- GPL 2.0
		- GPL 3.0
	- Authors:
		- bluecarrot16
	- Links:
		- https://opengameart.org/content/lpc-helmets
		- https://opengameart.org/content/lpc-expanded-hats-facial-helmets

shield/kite/female/walk/kite_gray_gray.png
	- Licenses:
		- CC-BY-SA 3.0
		- GPL 2.0
		- GPL 3.0
	- Authors:
		- DarkwallLKE
		- Tuomo Untinen (reemax)
		- Michael Whitlock (bigbeargames)
	- Links:
		- https://opengameart.org/content/lpc-kite-shield
		- https://opengameart.org/content/lpc-shields-pack

torso/clothes/robe/female/walk/blue.png
	- Licenses:
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- Luke Mehl
	- Links:
		- https://opengameart.org/content/female-mage-clothing-set

hair/long/adult/walk.png
	- Licenses:
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- JaidynReiman
		- Manuel Riecke (MrBeast)
	- Links:
		- https://opengameart.org/content/liberated-pixel-cup-lpc-base-assets-sprites-map-tiles
		- https://opengameart.org/content/lpc-expanded-hair

hat/magic/wizard/base/adult/walk/blue.png
	- Note: Original Wizard Hat and Recolors by bigbeargames and reemax; split into separate layers with new recolors by JaidynReiman
	- Licenses:
		- CC-BY-SA 3.0
		- GPL 2.0
		- GPL 3.0
	- Authors:
		- Michael Whitlock (bigbeargames)
		- Tuomo Untinen (reemax)
		- JaidynReiman
	- Links:
		- https://opengameart.org/content/lpc-items-and-game-effects
		- https://opengameart.org/content/lpc-pointed-hats
		- https://opengameart.org/content/lpc-expanded-hats-facial-helmets

weapon/magic/gnarled/universal/foreground/walk/medium.png
	- Licenses:
		- OGA-BY 3.0+
		- GPL 3.0
		- CC-BY 4.0
	- Authors:
		- bluecarrot16
	- Links:
		- https://opengameart.org/content/lpc-more-weapons

torso/jacket/tabard/male/walk/blue.png
	- Note: original by wulax, edited to v3 base by bluecarrot16
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- bluecarrot16
		- Johannes Sjölund (wulax)
	- Links:
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites
		- http://opengameart.org/content/lpc-clothing-updates

cape/solid/fg/walk.png
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- bluecarrot16
		- JaidynReiman
	- Links:
		- https://opengameart.org/content/lpc-curly-hair-elven-ears-white-cape-with-blue-trim-and-more
		- https://opengameart.org/content/lpc-roman-armor
		- http://opengameart.org/content/lpc-clothing-updates

cape/solid/bg/walk.png
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- Nila122
		- JaidynReiman
	- Links:
		- https://opengameart.org/content/lpc-curly-hair-elven-ears-white-cape-with-blue-trim-and-more
		- https://opengameart.org/content/lpc-roman-armor

hair/buzzcut/adult/walk.png
	- Licenses:
		- OGA-BY 3.0
	- Authors:
		- ElizaWy
	- Links:
		- https://opengameart.org/content/lpc-hair

hat/helmet/norman/adult/walk.png
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 4.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- ElizaWy
		- Sander Frenken (castelonia)
	- Links:
		- https://opengameart.org/content/lpc-realistic-helmet-pack
		- https://opengameart.org/content/lpc-expanded-hats-facial-helmets

hair/bob/adult/walk.png
	- Note: Original by bluecarrot16. Edited and animated by ElizaWy.
	- Licenses:
		- CC0
	- Authors:
		- ElizaWy
		- bluecarrot16
	- Links:
		- https://opengameart.org/content/lpc-hair
		- https://github.com/ElizaWy/LPC/blob/main/Characters/Hair
		- https://opengameart.org/content/lpc-expanded-sit-run-jump-more

hat/helmet/barbuta_simple/adult/walk.png
	- Licenses:
		- OGA-BY 3.0
		- CC-BY 3.0
		- CC-BY 4.0
		- GPL 2.0
		- GPL 3.0
	- Authors:
		- bluecarrot16
	- Links:
		- https://opengameart.org/content/lpc-helmets
		- https://opengameart.org/content/lpc-expanded-hats-facial-helmets

hair/messy1/adult/walk.png
	- Licenses:
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- JaidynReiman
		- Manuel Riecke (MrBeast)
	- Links:
		- https://opengameart.org/content/liberated-pixel-cup-lpc-base-assets-sprites-map-tiles
		- https://opengameart.org/content/lpc-expanded-hair

body/bodies/muscular/walk.png
	- Note: see details at https://opengameart.org/content/lpc-character-bases
	- Licenses:
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- bluecarrot16
		- JaidynReiman
		- Evert
		- TheraHedwig
		- MuffinElZangano
		- Durrani
		- Sander Frenken (castelonia)
		- Benjamin K. Smith (BenCreating)
		- Eliza Wyatt (ElizaWy)
		- dalonedrau
		- Stephen Challener (Redshrike)
	- Links:
		- https://opengameart.org/content/liberated-pixel-cup-lpc-base-assets-sprites-map-tiles
		- https://opengameart.org/content/lpc-barbarian-sprite-base
		- https://opengameart.org/content/lpc-muscular-swing-animation
		- https://opengameart.org/content/lpc-muscular-hurt-animation
		- https://opengameart.org/content/lpc-jump-expanded
		- https://opengameart.org/content/lpc-revised-character-basics
		- https://opengameart.org/content/lpc-be-seated
		- https://opengameart.org/content/lpc-jump-expanded
		- https://opengameart.org/content/lpc-character-bases
		- https://opengameart.org/content/lpc-male-jumping-animation-by-durrani

arms/bracers/male/walk.png
	- Note: original by wulax, adjustments by Makrohn, climb/emote/jump/sit/run by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- Matthew Krohn (makrohn)
		- Johannes Sjölund (wulax)
		- JaidynReiman
	- Links:
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites

hair/long_messy/adult/walk.png
	- Note: (puck)
	- Licenses:
		- GPL 2.0
		- GPL 3.0
		- CC-BY 3.0
	- Authors:
		- Mandi Paugh
		- bluecarrot16
	- Links:
		- https://opengameart.org/content/puck-overland
		- https://opengameart.org/content/lpc-hair

hat/helmet/barbarian/adult/walk.png
	- Note: original version by bluecarrot16, color reduction by Napsio (Vitruvian Studio)
	- Licenses:
		- CC-BY 3.0
		- CC-BY 4.0
		- OGA-BY 3.0
		- GPL 2.0
		- GPL 3.0
	- Authors:
		- bluecarrot16
		- JaidynReiman
		- Napsio (Vitruvian Studio)
	- Links:
		- https://opengameart.org/content/lpc-helmets
		- https://opengameart.org/content/lpc-expanded-hats-facial-helmets

arms/bracers/thin/walk.png
	- Note: original by wulax, adjustments by Makrohn, climb/emote/jump/sit/run by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- Matthew Krohn (makrohn)
		- Johannes Sjölund (wulax)
		- JaidynReiman
	- Links:
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites

hat/cloth/hood/adult/walk.png
	- Note: Brown hood by Wulax, original black/white recolors by ??, mapped to idle/run/jump/revised combat by JaidynReiman, along with additional recolors.
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- Johannes Sjölund (wulax)
		- JaidynReiman
	- Links:
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites
		- https://opengameart.org/content/lpc-expanded-hats-facial-helmets

torso/aprons/apron/female/walk/orange.png
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 2.0
		- GPL 3.0
	- Authors:
		- Nila122
	- Links:
		- https://opengameart.org/content/lpc-aprons

torso/waist/belt_leather/female/walk/leather.png
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- bluecarrot16
		- Johannes Sjölund (wulax)
		- Matthew Krohn (makrohn)
	- Links:
		- https://opengameart.org/content/lpc-combat-armor-for-women
		- https://opengameart.org/content/lpc-pirates

hair/pixie/adult/walk.png
	- Licenses:
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- JaidynReiman
		- Manuel Riecke (MrBeast)
	- Links:
		- https://opengameart.org/content/liberated-pixel-cup-lpc-base-assets-sprites-map-tiles
		- https://opengameart.org/content/lpc-expanded-hair

torso/aprons/apron/male/walk/orange.png
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 2.0
		- GPL 3.0
	- Authors:
		- Nila122
	- Links:
		- https://opengameart.org/content/lpc-aprons

torso/waist/belt_leather/male/walk/leather.png
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- bluecarrot16
		- Johannes Sjölund (wulax)
		- Matthew Krohn (makrohn)
	- Links:
		- https://opengameart.org/content/lpc-combat-armor-for-women
		- https://opengameart.org/content/lpc-pirates

torso/jacket/tabard/male/walk/purple.png
	- Note: original by wulax, edited to v3 base by bluecarrot16
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- bluecarrot16
		- Johannes Sjölund (wulax)
	- Links:
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites
		- http://opengameart.org/content/lpc-clothing-updates

hat/helmet/armet_simple/adult/walk.png
	- Note: original version by Johannes Sjölund (wulax), adjustments by bluecarrot16, color reduction by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- bluecarrot16
		- Johannes Sjölund (wulax)
		- JaidynReiman
	- Links:
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites
		- https://opengameart.org/content/lpc-expanded-hats-facial-helmets

torso/jacket/tabard/female/walk/purple.png
	- Note: original by wulax, edited to v3 base by bluecarrot16
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- bluecarrot16
		- Johannes Sjölund (wulax)
	- Links:
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites
		- http://opengameart.org/content/lpc-clothing-updates

torso/clothes/longsleeve/longsleeve2/male/walk.png
	- Note: original by ElizaWy; spellcast/thrust/shoot/hurt/male adapted from original by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
	- Authors:
		- ElizaWy
		- JaidynReiman
		- Stephen Challener (Redshrike)
		- Johannes Sjölund (wulax)
	- Links:
		- https://opengameart.org/content/lpc-revised-character-basics
		- https://github.com/ElizaWy/LPC/tree/main/Characters/Clothing
		- https://opengameart.org/content/lpc-expanded-sit-run-jump-more
		- https://opengameart.org/content/lpc-expanded-simple-shirts

feet/sandals/male/walk.png
	- Note: edited for v3 bases by bluecarrot16, Jump/Sit/Emote/Run/Revised Combat by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 2.0
		- GPL 3.0
	- Authors:
		- Nila122
		- JaidynReiman
		- Matthew Krohn (makrohn)
		- Johannes Sjölund (wulax)
	- Links:
		- https://opengameart.org/content/lpc-roman-armor
		- http://opengameart.org/content/lpc-clothing-updates
		- https://opengameart.org/content/lpc-expanded-socks-shoes

torso/waist/obi/male/walk/red.png
	- Licenses:
		- OGA-BY 3.0+
		- CC-BY 3.0+
		- GPL 3.0
	- Authors:
		- JaidynReiman
	- Links:
		- https://opengameart.org/content/lpc-kimono-relm

torso/clothes/longsleeve/longsleeve2/female/walk.png
	- Note: original by ElizaWy; spellcast/thrust/shoot/hurt/male adapted from original by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
	- Authors:
		- ElizaWy
		- JaidynReiman
		- Stephen Challener (Redshrike)
		- Johannes Sjölund (wulax)
	- Links:
		- https://opengameart.org/content/lpc-revised-character-basics
		- https://github.com/ElizaWy/LPC/tree/main/Characters/Clothing
		- https://opengameart.org/content/lpc-expanded-sit-run-jump-more
		- https://opengameart.org/content/lpc-expanded-simple-shirts

feet/sandals/thin/walk.png
	- Note: edited for v3 bases by bluecarrot16, Jump/Sit/Emote/Run/Revised Combat by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 2.0
		- GPL 3.0
	- Authors:
		- Nila122
		- JaidynReiman
		- Matthew Krohn (makrohn)
		- Johannes Sjölund (wulax)
	- Links:
		- https://opengameart.org/content/lpc-roman-armor
		- http://opengameart.org/content/lpc-clothing-updates
		- https://opengameart.org/content/lpc-expanded-socks-shoes

torso/waist/obi/thin/walk/red.png
	- Licenses:
		- OGA-BY 3.0+
		- CC-BY 3.0+
		- GPL 3.0
	- Authors:
		- JaidynReiman
	- Links:
		- https://opengameart.org/content/lpc-kimono-relm

hair/bunches/adult/fg/walk.png
	- Licenses:
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- JaidynReiman
		- Barbara Riviera
		- Manuel Riecke (MrBeast)
	- Links:
		- https://opengameart.org/content/liberated-pixel-cup-lpc-base-assets-sprites-map-tiles
		- https://opengameart.org/content/concept-art-for-lpc-entry
		- https://opengameart.org/content/lpc-expanded-hair

torso/clothes/sleeveless/sleeveless/female/walk/red.png
	- Note: "pirate shirt" by MadMarcel, edited to all poses by makrohn, edited from tube-top/tanktop to sleeveless by JaidynReiman, cleanup and re-drawing by ElizaWy, edits for v3 bases and further cleanup by bluecarrot16
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- ElizaWy
		- JaidynReiman
		- Matthew Krohn (makrohn)
		- Marcel van de Steeg (MadMarcel)
		- Stephen Challener (Redshrike)
		- Johannes Sjölund (wulax)
	- Links:
		- https://opengameart.org/content/lpc-female-orcogregoblintroll-base-walkcycle
		- https://opengameart.org/content/lpc-curly-hair-elven-ears-white-cape-with-blue-trim-and-more
		- https://opengameart.org/content/lpc-7-womens-shirts
		- http://opengameart.org/content/lpc-clothing-updates

arms/wrists/cuffs/thin/walk.png
	- Note: Original by bluecarrot16, climb/jump/sit/emote/run by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
	- Authors:
		- bluecarrot16
		- JaidynReiman
	- Links:
		- https://opengameart.org/content/lpc-pirates

hair/high_ponytail/adult/fg/walk.png
	- Licenses:
		- OGA-BY 3.0
	- Authors:
		- JaidynReiman
		- ElizaWy
		- bluecarrot16
	- Links:
		- https://opengameart.org/content/lpc-hair
		- https://opengameart.org/content/lpc-expanded-hair

torso/clothes/sleeveless/sleeveless/male/walk/red.png
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- bluecarrot16
		- Matthew Krohn (makrohn)
		- JaidynReiman
		- Marcel van de Steeg (MadMarcel)
		- Nila122
		- Johannes Sjölund (wulax)
		- Stephen Challener (Redshrike)
	- Links:
		- https://opengameart.org/content/lpc-female-orcogregoblintroll-base-walkcycle
		- https://opengameart.org/content/lpc-curly-hair-elven-ears-white-cape-with-blue-trim-and-more
		- https://opengameart.org/content/more-lpc-clothes-and-hair
		- https://opengameart.org/content/lpc-pirates

arms/wrists/cuffs/male/walk.png
	- Note: Original by bluecarrot16, climb/jump/sit/emote/run by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
	- Authors:
		- bluecarrot16
		- JaidynReiman
	- Links:
		- https://opengameart.org/content/lpc-pirates

torso/clothes/robe/female/walk/white.png
	- Licenses:
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- Luke Mehl
	- Links:
		- https://opengameart.org/content/female-mage-clothing-set

torso/waist/belt_robe/female/walk/teal.png
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- Johannes Sjölund (wulax)
		- Matthew Krohn (makrohn)
	- Links:
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites

feet/shoes/basic/thin/walk.png
	- Note: original by wulax, edited for v3 base by bluecarrot16, Jump/Sit/Emote/Run/Revised Combat by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- JaidynReiman
		- bluecarrot16
		- Johannes Sjölund (wulax)
	- Links:
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites
		- http://opengameart.org/content/lpc-clothing-updates
		- https://opengameart.org/content/lpc-expanded-socks-shoes

feet/shoes/basic/male/walk.png
	- Note: original by wulax, edited for v3 base by bluecarrot16, Jump/Sit/Emote/Run/Revised Combat by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- JaidynReiman
		- bluecarrot16
		- Johannes Sjölund (wulax)
	- Links:
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites
		- http://opengameart.org/content/lpc-clothing-updates
		- https://opengameart.org/content/lpc-expanded-socks-shoes

torso/jacket/tabard/male/walk/teal.png
	- Note: original by wulax, edited to v3 base by bluecarrot16
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- bluecarrot16
		- Johannes Sjölund (wulax)
	- Links:
		- https://opengameart.org/content/lpc-medieval-fantasy-character-sprites
		- http://opengameart.org/content/lpc-clothing-updates

feet/boots/revised/male/walk.png
	- Note: original overalls and boots by ElizaWy, base animations adapted from v3 overalls by bluecarrot16, boots by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
		- GPL 3.0
	- Authors:
		- JaidynReiman
		- ElizaWy
		- Bluecarrot16
		- Stephen Challener (Redshrike)
		- Johannes Sjölund (wulax)
	- Links:
		- https://github.com/ElizaWy/LPC/tree/main/Characters/Clothing
		- https://opengameart.org/content/lpc-expanded-socks-shoes

torso/clothes/vest/male/walk/red.png
	- Licenses:
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- bluecarrot16
		- Thane Brimhall (pennomi)
		- laetissima
		- Stephen Challener (Redshrike)
		- Johannes Sjölund (wulax)
	- Links:
		- https://opengameart.org/content/lpc-2-characters
		- https://opengameart.org/content/lpc-gentleman
		- https://opengameart.org/content/lpc-pirates

hair/long_straight/adult/walk.png
	- Licenses:
		- CC0
	- Authors:
		- JaidynReiman
		- thecilekli
		- bluecarrot16
	- Links:
		- https://opengameart.org/content/lpc-long-straight-hair-with-12-colors
		- https://opengameart.org/content/lpc-hair
		- https://opengameart.org/content/lpc-expanded-hair

hat/pirate/cavalier/adult/walk/red.png
	- Note: Cavalier Hat by Bluecarrot16, layers and added animations by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
	- Authors:
		- bluecarrot16
		- JaidynReiman
	- Links:
		- https://opengameart.org/content/lpc-pirates
		- https://opengameart.org/content/lpc-expanded-hats-facial-helmets

hat/pirate/cavalier/feather/adult/walk/white.png
	- Note: Cavalier Hat by Bluecarrot16, layers and added animations by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
	- Authors:
		- bluecarrot16
		- JaidynReiman
	- Links:
		- https://opengameart.org/content/lpc-pirates
		- https://opengameart.org/content/lpc-expanded-hats-facial-helmets

feet/boots/revised/thin/walk.png
	- Note: original by ElizaWy, remaining frames by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
	- Authors:
		- ElizaWy
		- JaidynReiman
		- Stephen Challener (Redshrike)
		- Johannes Sjölund (wulax)
	- Links:
		- https://github.com/ElizaWy/LPC/tree/main/Characters/Clothing
		- https://opengameart.org/content/lpc-expanded-sit-run-jump-more
		- https://opengameart.org/content/lpc-expanded-socks-shoes

dress/bodice/female/walk/red.png
	- Note: original princess.xcf by Sharm, extended to all poses by makrohn, edited to v3 bases and animation cleanup by bluecarrot16
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- bluecarrot16
		- Matthew Krohn (makrohn)
		- Lanea Zimmerman (Sharm)
	- Links:
		- https://opengameart.org/content/liberated-pixel-cup-lpc-base-assets-sprites-map-tiles
		- https://opengameart.org/content/lpc-dress-in-combat-poses
		- http://opengameart.org/content/lpc-clothing-updates

dress/slit/female/walk/purple.png
	- Note: original "TightDress" by Nila122, by ElizaWy, extended to all animation frames and edited for v3 bases by bluecarrot16
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 2.0
		- GPL 3.0
	- Authors:
		- Nila122
		- ElizaWy
		- bluecarrot16
	- Links:
		- https://opengameart.org/content/lpc-clothes-and-hair
		- http://opengameart.org/content/lpc-clothing-updates

hat/magic/wizard/base/adult/walk/base_black.png
	- Note: Original Wizard Hat and Recolors by bigbeargames and reemax; split into separate layers with new recolors by JaidynReiman
	- Licenses:
		- CC-BY-SA 3.0
		- GPL 2.0
		- GPL 3.0
	- Authors:
		- Michael Whitlock (bigbeargames)
		- Tuomo Untinen (reemax)
		- JaidynReiman
	- Links:
		- https://opengameart.org/content/lpc-items-and-game-effects
		- https://opengameart.org/content/lpc-pointed-hats
		- https://opengameart.org/content/lpc-expanded-hats-facial-helmets

hat/magic/wizard/belt/adult/walk/purple.png
	- Note: Original Wizard Hat and Recolors by bigbeargames and reemax; split into separate layers with new recolors by JaidynReiman
	- Licenses:
		- CC-BY-SA 3.0
		- GPL 2.0
		- GPL 3.0
	- Authors:
		- Michael Whitlock (bigbeargames)
		- Tuomo Untinen (reemax)
		- JaidynReiman
	- Links:
		- https://opengameart.org/content/lpc-items-and-game-effects
		- https://opengameart.org/content/lpc-pointed-hats
		- https://opengameart.org/content/lpc-expanded-hats-facial-helmets

torso/clothes/vest/male/walk/yellow.png
	- Licenses:
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- bluecarrot16
		- Thane Brimhall (pennomi)
		- laetissima
		- Stephen Challener (Redshrike)
		- Johannes Sjölund (wulax)
	- Links:
		- https://opengameart.org/content/lpc-2-characters
		- https://opengameart.org/content/lpc-gentleman
		- https://opengameart.org/content/lpc-pirates

hair/curly_short/adult/walk.png
	- Licenses:
		- OGA-BY 3.0
	- Authors:
		- ElizaWy
	- Links:
		- https://opengameart.org/content/lpc-hair
		- https://opengameart.org/content/lpc-expanded-sit-run-jump-more

hat/pirate/bonnie/adult/walk/blue.png
	- Note: Bonnie Hat by Bluecarrot16, layers and added animations by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
	- Authors:
		- bluecarrot16
		- JaidynReiman
	- Links:
		- https://opengameart.org/content/lpc-pirates
		- https://opengameart.org/content/lpc-expanded-hats-facial-helmets

hat/pirate/bonnie/feather/adult/walk/white.png
	- Note: Bonnie Hat by Bluecarrot16, layers and added animations by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
	- Authors:
		- bluecarrot16
		- JaidynReiman
	- Links:
		- https://opengameart.org/content/lpc-pirates
		- https://opengameart.org/content/lpc-expanded-hats-facial-helmets

dress/bodice/female/walk/yellow.png
	- Note: original princess.xcf by Sharm, extended to all poses by makrohn, edited to v3 bases and animation cleanup by bluecarrot16
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- bluecarrot16
		- Matthew Krohn (makrohn)
		- Lanea Zimmerman (Sharm)
	- Links:
		- https://opengameart.org/content/liberated-pixel-cup-lpc-base-assets-sprites-map-tiles
		- https://opengameart.org/content/lpc-dress-in-combat-poses
		- http://opengameart.org/content/lpc-clothing-updates

head/ears/elven/adult/walk.png
	- Note: adapted to v3 base by bluecarrot16; expanded to other animations and child by JaidynReiman
	- Licenses:
		- GPL 3.0
		- CC-BY-SA 3.0
	- Authors:
		- JaidynReiman
		- bluecarrot16
		- Thane Brimhall (pennomi)
		- laetissima
		- Matthew Krohn (makrohn)
		- JaidynReiman
	- Links:
		- https://opengameart.org/content/lpc-base-character-expressions
		- http://opengameart.org/content/lpc-clothing-updates

head/heads/human/male_plump/walk.png
	- Note: original head by Redshrike, plump version by ??
	- Licenses:
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- Stephen Challener (Redshrike)
		- ??
	- Links:
		- https://opengameart.org/content/liberated-pixel-cup-lpc-base-assets-sprites-map-tiles
		- https://opengameart.org/content/lpc-folk

beards/beard/winter/male/walk.png
	- Licenses:
		- CC0
	- Authors:
		- bluecarrot16
	- Links:
		- https://opengameart.org/content/lpc-santa

hat/helmet/nasal/adult/walk.png
	- Licenses:
		- CC-BY 3.0
		- CC-BY 4.0
		- OGA-BY 3.0
		- GPL 2.0
		- GPL 3.0
	- Authors:
		- bluecarrot16
	- Links:
		- https://opengameart.org/content/lpc-helmets
		- https://opengameart.org/content/lpc-expanded-hats-facial-helmets

head/heads/orc/male/walk.png
	- Note: Sinbad the ogre design by Zi Ye, original 4-direction sprite by Redshrike, additional hurt/cast animations by makrohn, headless version by bluecarrot16
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- bluecarrot16
		- Matthew Krohn (makrohn)
		- Stephen Challener (Redshrike)
		- Zi Ye
	- Links:
		- https://opengameart.org/content/four-characters-my-lpc-entries
		- https://opengameart.org/content/sinbad-the-ogre
		- https://opengameart.org/content/lpc-male-sheets
		- https://opengameart.org/content/lpc-character-bases

head/heads/orc/female/walk.png
	- Note: human head adapted to orc by madmarcel, hurt/cast animations made by makrohn, headless version and tweaks by bluecarrot16
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- bluecarrot16
		- Matthew Krohn (makrohn)
		- Marcel van de Steeg (MadMarcel)
		- Stephen Challener (Redshrike)
	- Links:
		- https://opengameart.org/content/liberated-pixel-cup-lpc-base-assets-sprites-map-tiles
		- https://opengameart.org/content/lpc-female-orcogregoblintroll-base-walkcycle
		- https://opengameart.org/content/lpc-ladies
		- https://opengameart.org/content/lpc-character-bases

head/nose/big/adult/walk.png
	- Licenses:
		- GPL 3.0
		- CC-BY-SA 3.0
	- Authors:
		- Thane Brimhall (pennomi)
		- laetissima
		- Matthew Krohn (makrohn)
	- Links:
		- https://opengameart.org/content/lpc-base-character-expressions

head/ears/big/adult/walk.png
	- Note: adapted to v3 base by bluecarrot16; expanded to other animations and child by JaidynReiman
	- Licenses:
		- GPL 3.0
		- CC-BY-SA 3.0
	- Authors:
		- JaidynReiman
		- bluecarrot16
		- Thane Brimhall (pennomi)
		- laetissima
		- Matthew Krohn (makrohn)
	- Links:
		- https://opengameart.org/content/lpc-base-character-expressions
		- http://opengameart.org/content/lpc-clothing-updates

head/ears/down/adult/walk.png
	- Licenses:
		- OGA-BY 3.0+
		- CC-BY 3.0+
		- GPL 3.0
	- Authors:
		- JaidynReiman
	- Links:
		- https://opengameart.org/content/lpc-new-elven-ear-variants

head/horns/curled/adult/walk.png
	- Licenses:
		- OGA-BY 3.0
		- GPL 3.0
		- CC-BY-SA 3.0
	- Authors:
		- Nila122
	- Links:
		- https://opengameart.org/content/lpc-lizard-headgear

body/tail/lizard/adult/fg/walk.png
	- Note: edited for v3 bases and recolored by bluecarrot16, additional animations added by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- Nila122
		- bluecarrot16
		- JaidynReiman
	- Links:
		- https://opengameart.org/content/drakes-and-lizardfolk

head/heads/goblin/adult/walk.png
	- Note: original goblin by Redshrike, commisioned by William.Thomsponj; modular head extracted and enlarged by bluecarrot16
	- Licenses:
		- OGA-BY 3.0
		- CC-BY 4.0
		- GPL 2.0
		- GPL 3.0
	- Authors:
		- bluecarrot16
		- Stephen Challener (Redshrike)
		- William.Thomsponj
	- Links:
		- https://opengameart.org/content/lpc-goblin
		- https://opengameart.org/content/lpc-folk

head/ears/long/adult/walk.png
	- Note: adapted to v3 base by bluecarrot16; expanded to other animations and child by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
		- GPL 3.0
		- CC-BY-SA 3.0
	- Authors:
		- JaidynReiman
		- bluecarrot16
		- Nila122
	- Links:
		- https://opengameart.org/content/lpc-long-ears
		- http://opengameart.org/content/lpc-clothing-updates

head/heads/human/male_gaunt/walk.png
	- Note: original head by Redshrike, gaunt version by bluecarrot16
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- Stephen Challener (Redshrike)
		- bluecarrot16
	- Links:
		- https://opengameart.org/content/liberated-pixel-cup-lpc-base-assets-sprites-map-tiles
		- https://opengameart.org/content/lpc-folk

body/wings/dragonfly/solid/fg/walk/dragonfly.png
	- Note: In dedication to my grandmother, Sharon Rowe
	- Licenses:
		- OGA-BY 4.0
		- CC-BY-SA 4.0
	- Authors:
		- The Foreman
	- Links:
		- https://opengameart.org/content/lpc-fairy-wings-pack-2

body/wings/pixie/transparent/fg/walk/pixie.png
	- Note: In dedication to my grandmother, Sharon Rowe
	- Licenses:
		- OGA-BY 4.0
		- CC-BY-SA 4.0
	- Authors:
		- The Foreman
	- Links:
		- https://opengameart.org/content/lpc-fairy-wings

torso/clothes/vest/male/walk/green_striped.png
	- Licenses:
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- bluecarrot16
		- Thane Brimhall (pennomi)
		- laetissima
		- Stephen Challener (Redshrike)
		- Johannes Sjölund (wulax)
	- Links:
		- https://opengameart.org/content/lpc-2-characters
		- https://opengameart.org/content/lpc-gentleman
		- https://opengameart.org/content/lpc-pirates

hat/formal/bowler/adult/walk/base_brown.png
	- Licenses:
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- bluecarrot16
	- Links:
		- https://opengameart.org/content/lpc-gentleman
		- https://opengameart.org/content/lpc-expanded-hats-facial-helmets

torso/clothes/longsleeve/longsleeve2_buttoned/male/walk.png
	- Note: original by ElizaWy; spellcast/thrust/shoot/hurt/male adapted from original by JaidynReiman
	- Licenses:
		- OGA-BY 3.0
	- Authors:
		- ElizaWy
		- JaidynReiman
		- Stephen Challener (Redshrike)
		- Johannes Sjölund (wulax)
	- Links:
		- http://opengameart.org/content/lpc-revised-character-basics
		- https://github.com/ElizaWy/LPC/tree/main/Characters/Clothing
		- https://opengameart.org/content/lpc-expanded-sit-run-jump-more
		- https://opengameart.org/content/lpc-expanded-simple-shirts

beards/beard/basic/walk.png
	- Note: Original by Nemisys, repositioning by JaidynReiman.
	- Licenses:
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- JaidynReiman
		- Carlo Enrico Victoria (Nemisys)
	- Links:
		- https://opengameart.org/content/lpc-white-beard

torso/aprons/apron/male/walk/leather.png
	- Licenses:
		- OGA-BY 3.0
		- CC-BY-SA 3.0
		- GPL 2.0
		- GPL 3.0
	- Authors:
		- Nila122
	- Links:
		- https://opengameart.org/content/lpc-aprons

hat/formal/tiara/adult/walk/tiara_gold.png
	- Licenses:
		- CC-BY-SA 3.0
		- GPL 3.0
	- Authors:
		- Luke Mehl
	- Links:
		- https://opengameart.org/content/female-mage-clothing-set
		- https://opengameart.org/content/lpc-expanded-hats-facial-helmets
```
<!-- end lpc-parts credits -->

## Online play library (`src/net/rooms/vendor/supabase.js`, added 2026-12-24)

supabase-js 2.119.2 by Supabase, https://github.com/supabase/supabase-js. MIT licence; the licence text is next to it as
`supabase-js.LICENSE`. Unchanged. Loaded only when somebody plays online.
