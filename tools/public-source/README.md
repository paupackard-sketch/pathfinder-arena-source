# Pathfinder Arena — source code

A browser tactics game of gladiator bouts under the Pathfinder Roleplaying Game (1st edition) rules, inspired by the
E6 Pathfinder Arena games on RPG Crossing. Play it on the Packard Fun Games portal:
https://packard-fun-games.lovable.app/play/pathfinder-arena

This repository is a **published copy of the game's source**, refreshed each time the game is updated on the portal.
It is generated automatically from the private development repository (which also holds planning notes and reference
material that are not ours to publish), so pull requests here can't be merged directly — open an issue instead.

## Build and run

```
npm install
npm run dev      # http://localhost:5173
npm run build    # production build in dist/
```

Requires Node 18+. The MIDI sources of the music are not included; the rendered tracks are in `assets/music/`.

## Licences

- **Game code:** GNU General Public License v3.0 (see `LICENSE`).
- **Art and other outside material:** see `CREDITS.md`. Some map figures are made from Liberated Pixel Cup (LPC) art
  under GPL 3.0 / CC-BY-SA 3.0 (modified: recoloured and cropped), which is why this source is public.
- **Rules content** from the Pathfinder Roleplaying Game Core Rulebook is used under the Open Game License 1.0a. Not
  affiliated with Paizo Inc.
