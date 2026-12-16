# Asset Licenses

## Knowledge Defense (games/knowledge-defense.js, games/knowledge-defense.css)

- **Files:** `assets/knowledge-defense/*.png` (battlefield board, towers, enemies,
  build pads, projectiles, scenery).
- **Source:** Rendered from **Kenney** GLB asset kits (https://kenney.nl) — Hexagon,
  Castle, Mini Forest, Survival, Platformer, Mini Arena, Mini Dungeon, Graveyard,
  Nature, and Tower Defense (top-down). The kits are **not** committed; they are
  offline generation inputs (see `.gitignore`) rendered to PNGs by
  `tools/kenney-hexmap-render.html` and `tools/kenney-iso-render.html`.
- **License:** Creative Commons Zero (CC0) — free for commercial use, no attribution
  required. Per-asset provenance is recorded in
  `assets/knowledge-defense/LICENSE-KENNEY.txt` (bundled beside the art).
- **Runtime:** The app loads only the flattened PNGs; three.js/GLTFLoader are used at
  build time by the render tools, never at runtime.

## Factory Tycoon (games/factory-tycoon.js, games/factory-tycoon.css)

- **Files:** `assets/factory/*.svg` (44 illustrations: machines, moving machine parts,
  conveyor belt/rail/roller/leg pieces, chute, delivery truck and wheels, worker body
  parts for skeletal animation in three color variants, products, pallets, crates,
  barrels, cones, storage rack, windows, lamps, wall fan, pipes, marquee sign, dock
  door, coin, smoke puff, spark glint, hazard-stripe tile).
- **Source URL:** Not applicable; every asset was created directly for this repository.
- **Author:** Original layered SVG artwork drawn for this project (Claude, for the
  factory-game redesign).
- **License:** Same license as this repository. No third-party art was imported.
- **Notes:** All artwork is hand-authored vector art in a single coherent style
  (consistent `#2b3145` outlines, shared palette, top-left key light). No external
  raster or vector game-art assets were downloaded or hotlinked; no emoji, icon fonts,
  or copyrighted game art are used in the scene. External asset marketplaces (Kenney,
  OpenGameArt, itch.io) were unreachable from the build environment, so the equivalent
  quality was produced as custom SVG, which also keeps the download small.
- **Runtime:** The scene renders these SVGs as textures in Phaser (already vendored via
  CDN in `index.html` for other games). UI icons in the HUD are inline SVG strokes.

## Scribble Dungeon (games/scribble-dungeon.js, games/scribble-dungeon.css)

- **Files:** `assets/scribble-dungeons/*.png` — the full 136-sprite 64px set (walls,
  corners, doors, floors, props, weapons and the four character tokens), plus
  `LICENSE-KENNEY.txt` bundled beside the art.
- **Source:** **Kenney "Scribble Dungeons"** — https://kenney.nl/assets/scribble-dungeons
  (v1.0, 16-02-2022). The `Default (64px)` PNG set is committed as-is, flattened into
  one folder; the pack's tilesheet, Tiled files and SVGs are not used.
- **License:** Creative Commons Zero (CC0 1.0 Universal) — free for personal,
  educational and commercial use. Attribution to Kenney is explicitly **not** required.
- **Notes:** The art is black line work on transparency over an opaque white fill. The
  game never ships recoloured copies: `inked()` re-maps each sprite to the active
  theme's pencil/paper colours at runtime by luminance, which is why one greyscale
  pack works on both the paper themes and the dark ones.
- **Runtime:** Plain `<img>` loads drawn to a 2D canvas. No loader, atlas or 3D
  library is involved.

## Scribble Platformer (games/scribble-platformer.js, games/scribble-platformer.css)

- **Files:** `assets/scribble-platformer/*.png` — the 104-sprite 64px `Default` set
  (side-view terrain and blocks, ladders/grab holds, doors, crates, bridge, flag,
  coin, gem, key, heart, spikes, shield/bow/sword/spear items, the four character
  tokens with matching hands, clouds, trees and bushes), plus `LICENSE-KENNEY.txt`
  bundled beside the art.
- **Source:** **Kenney "Scribble Platformer"** — https://kenney.nl/assets/scribble-platformer
  (v1.0, 2020). The `Default (64px)` PNG set is committed as-is, flattened into one
  folder; the pack's Retina set, tilesheet, vector and Construct files are not used.
- **License:** Creative Commons Zero (CC0 1.0 Universal) — free for personal,
  educational and commercial use. Attribution to Kenney is explicitly **not** required.
- **Notes:** Same hand-drawn black-line-on-transparency style as Scribble Dungeons, so
  the same `inked()` runtime re-inking maps every tile to the active theme's
  pencil/paper colours; the coloured character tokens are drawn as-is (`raw()`), like
  the dungeon pawns. The two scribble packs are intentionally cross-used — identical
  style — so side-view rooms reuse dungeon sprites (doors, shield, bridge, bow/arrow,
  crate, rails) where the platformer pack has no equivalent. Concretely, `cart.png`
  is copied verbatim from the Scribble Dungeons pack (also Kenney CC0) into this folder
  for the rail room; the rails themselves are drawn at runtime, not a sprite.
- **Runtime:** Plain `<img>` loads drawn to a 2D canvas. No loader, atlas or 3D
  library is involved.

## Hexkeep water regions (games/hexkeep.js, games/hexkeep-map.js)

- **Files:** `assets/hexkeep/river.png`, `assets/hexkeep/coast.png`,
  `assets/hexkeep/harbour.png`, `assets/hexkeep/enemy-skiff-walk.png`,
  `assets/hexkeep/enemy-warship-walk.png`, `assets/hexkeep/enemy-manowar-walk.png`,
  `assets/hexkeep/patrol-sail.png`, `assets/hexkeep/shipyard*.png`, and the
  vendored inputs in `assets/hexkeep/source/pirate/`.
- **Source:** **Kenney "Pirate Kit"** — https://kenney.nl/assets/pirate-kit. The
  twelve GLB models the boards actually place (four hulls, palms, shore rocks, a
  dock, a wreck, a barrel and a sand patch) plus the pack's shared
  `Textures/colormap.png` are vendored by `tools/vendor-hexkeep-pirate.py`, which
  pins the download URL and records per-model provenance in
  `assets/hexkeep/source/pirate/provenance.json`. The pack's licence ships beside
  them as `LICENSE.txt`.
- **License:** Creative Commons Zero (CC0 1.0 Universal) — free for personal,
  educational and commercial use; attribution to Kenney is not required.
- **Notes:** The hexes, roads, water tiles and buildings on both boards are still
  the KayKit Medieval Hexagon Pack already vendored for the other five regions,
  rendered with the same camera, lights and tone mapping, so a shore reads as the
  same world as a road. Only the boats and the shore decorations come from the
  Pirate Kit, and they keep their own colormap rather than the per-region palette
  atlas.
  The harbour's patrol boat is the same Pirate Kit hull with the shared colormap
  repainted blue on a canvas at bake time, and the shipyard tower is a KayKit
  lumber workshop standing on a Pirate Kit dock.
- **Runtime:** The app loads only the baked PNGs. three.js and GLTFLoader are used
  at bake time by `tools/hexkeep-board-render.html`,
  `tools/hexkeep-boat-render.html` and `tools/hexkeep-tower-render.html`, never
  by the game.

## Strike Ops (games/strike-ops.js, games/strike-ops.css)

- **Characters:** `assets/strike-ops/characters/enemy-hazmat.glb` and its 70% LOD
  `enemy-hazmat-lod.glb` — Quaternius, "Character Hazmat" (Toon Shooter Game Kit,
  https://poly.pizza/m/z3TSQYx1Kn); extra weapons removed, head merged, materials
  collapsed to `Team`/`Trim`, clip prefix stripped.
- **Environment:** `assets/strike-ops/env/` — Kenney City Kit (Industrial) 2.0,
  Survival Kit and Fantasy Town Kit 2.0 GLBs with their `Textures/colormap.png`
  palettes and unmodified `License.txt` files; `colormap-shed.png` is a recolour of
  the Fantasy Town palette; `kaykit-barricade.glb` is Kay Lousberg's KayKit
  Medieval Hexagon Pack `fence_stone_straight` (the repo's
  `assets/hexkeep/source/barricade.gltf`, packed to GLB); `ground/*.png` are
  generated in-house.
- **Also used in place:** the embedded assault rifle and crate in
  `assets/models/shooter/shooter_models.js` (Quaternius Ultimate Guns Pack and
  "Crate", CC0).
- **Credits:** per-file titles, sources, sizes and modifications are in
  `assets/strike-ops/CREDITS.md`.
- **License:** Creative Commons Zero (CC0) for every file — free for commercial
  use, no attribution required.
- **Runtime:** three.js r128 and GLTFLoader load the GLBs at runtime; all of them
  are precached by `service-worker.js` (`STRIKE_OPS_ASSETS`). Sounds are
  synthesized with WebAudio; no audio files are added.

## Capture Point (games/capture-point.js, games/capture-point/*.js, games/capture-point.css)

- **Viewmodel weapons:** the embedded `assaultRifle`, `bullpup` and `sniperRifle`
  models in `assets/models/shooter/shooter_models.js` (Quaternius Ultimate Guns
  Pack, CC0 1.0; see `assets/models/shooter/ASSET_CREDITS.md`), reused in place as
  the first-person rifle for each cosmetic loadout. Paint is desaturated at runtime;
  no files are copied or added.
- **Reload sound:** `assets/capture-point/audio/rifle-reload.wav` is
  `assaultriflereload1.wav` from "Gun reload sounds" by SpringySpringo
  (https://opengameart.org/content/gun-reload-sounds), CC0 1.0, unmodified.
  Played by `games/capture-point/audio.js`; the synthesized reload is the fallback.
- **Parked cars:** `assets/capture-point/models/cars/{sedan,hatchback,suv,pickup,van}.glb`
  from "Free Low Poly Vehicles Pack" by Rgsdev
  (https://opengameart.org/content/free-low-poly-vehicles-pack), CC0 1.0, converted
  FBX→GLB with Blender, the pack's `License.txt` copied beside them. Loaded by
  `games/capture-point/models.js`; the procedural cart is the fallback. Details in
  `assets/capture-point/CREDITS.md`.
- **Everything else:** procedural geometry, canvas sprites and WebAudio-synthesized
  sound; no other audio, texture or model files are added.
