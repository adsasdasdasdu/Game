# Meadowfall

A top-down survival arena for the browser: gather resources, build a camp,
hunt wildlife and outlast fourteen rivals. Pure HTML, CSS and JavaScript —
**no build step, no dependencies, no image files.** Every tree, animal, hat
and weapon is drawn at runtime with Canvas 2D paths.

## Play

Open `index.html` in any modern browser. That's it.

Or serve it locally:

```bash
python3 -m http.server 8000
# then visit http://localhost:8000
```

## Controls

| Input | Action |
| --- | --- |
| `W A S D` / arrows | Move |
| Mouse | Aim |
| Left click / `Space` | Swing weapon, or place the selected building |
| `1` – `9` | Select weapon or building |
| `Q` | Jump back to your primary weapon |
| Right click | Toggle between weapon and last building |
| `E` | Auto-attack on/off |
| `H` | Hat store · `M` map · `Esc` close panels |

On touch devices the left half of the screen is a virtual stick; the right
half aims and attacks.

## How it plays

Hit trees, rocks, gold veins and berry bushes to stock **wood, stone, gold
and food**. Spend them on walls, spikes, windmills and turrets. Windmills
quietly earn points for as long as they stand, so defending them matters.

Points raise your **age**. Each age offers a choice of upgrade — a better
weapon, a new building, or a passive perk like Iron Skin or Lifesteal.
There are 12 ages, 14 weapons, 15 buildings and 7 perks.

Gold is banked between runs and buys **hats**, which are real stat changes
rather than cosmetics: Bull Helm trades speed for damage, Soldier Helm does
the reverse, Bush Gear disguises you as shrubbery until you take a hit.

The map has four biomes. The snow band in the north chips away at your
health unless you wear a Winter Cap. A river cuts across the middle and
drags you east. The southern desert hides cacti that hurt to touch.
A day/night cycle closes your view down to a lantern-sized circle at night.

Wildlife ranges from harmless Woollies to Hogs, Wolves, Bears and the Great
Elk, which will kill an unprepared player outright.

## Project layout

```
index.html        markup, HUD and overlays
style.css         HUD, menu, store and responsive layout
js/util.js        math, colour and rounded-polygon helpers
js/defs.js        every balance number: weapons, buildings, hats, ages
js/world.js       biomes, resource scattering, spatial grid
js/entities.js    players, animals, structures, projectiles, combat
js/render.js      all procedural artwork
js/ai.js          bot behaviour
js/sound.js       synthesised sound effects (WebAudio, no files)
js/game.js        main loop, camera, input, world drawing
js/ui.js          menus, hotbar, leaderboard, upgrades, store
```

## Notes on the graphics

There are no sprites. `render.js` builds each shape from polygons, arcs and
gradients, seeded by a small PRNG so a given tree or rock keeps its exact
silhouette every frame. Ground textures are generated once into offscreen
canvases and repeated as patterns. The same drawing routines render the
world, the hotbar icons, the upgrade cards and the store previews, so
everything stays visually consistent for free.

Everything here — artwork, names, creatures and balance — is original.
