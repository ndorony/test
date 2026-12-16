# Capture Point (מבצע כיבוש) — asset credits

Every runtime file below is loaded from this repository and precached by
`service-worker.js`. All are **CC0 1.0** (public domain); attribution is
optional and given anyway.

## Parked cars (`models/cars/`)

"Free Low Poly Vehicles Pack" by Raphael Gonçalves (Rgsdev),
https://opengameart.org/content/free-low-poly-vehicles-pack — CC0 1.0 (the
pack's own `License.txt` is copied unmodified beside the models).

| File | From the pack |
|---|---|
| `models/cars/sedan.glb` | `Sedan/Sedan.fbx` |
| `models/cars/hatchback.glb` | `Hatchback/Hatchback.fbx` |
| `models/cars/suv.glb` | `SUV/SUV.fbx` |
| `models/cars/pickup.glb` | `Pickup/Pickup.fbx` |
| `models/cars/van.glb` | `Van/Van.fbx` |

Converted from FBX to GLB with Blender 5.2 (import, apply rotation/scale,
glTF export +Y up); geometry and materials otherwise unchanged. At runtime
`games/capture-point/models.js` makes the paint matte and repaints the body
colour per `vehicle` block in a muted palette, fitting each car uniformly inside
its collision block; the procedural cart is drawn until the models load, and if
they cannot.

## Audio (`audio/`)

| File | Source | Licence |
|---|---|---|
| `audio/rifle-reload.wav` | "Gun reload sounds" by SpringySpringo, `assaultriflereload1.wav`, https://opengameart.org/content/gun-reload-sounds | CC0 1.0 |

## Reused from elsewhere in the repository

| File | What | Licence |
|---|---|---|
| `assets/models/shooter/shooter_models.js` (`assaultRifle`, `bullpup`, `sniperRifle`) | Quaternius, Ultimate Guns Pack — first-person rifles | CC0 1.0 |

## Harbor Lab 7 detail models (models/quay/)

Tevy, CC0 1.0. The original GLBs were decoded offline with Khronos libktx_read
4.4.2 and Blender 5.2, resized to at most 1024 pixels per texture and joined
into static meshes. The crane upper assembly sits on the existing game pillars.
The browser uses local GLBs and needs no extra decoder.

| File | Source |
|---|---|
| pickup.glb | https://tevy.dev/models/pickup-truck/v1/lod0.glb |
| sedan.glb | https://tevy.dev/models/family-sedan/v1/lod2.glb |
| van.glb | https://tevy.dev/models/delivery-van/v1/lod1.glb |
| container.glb | https://tevy.dev/models/shipping-container-20ft/v1/lod0.glb |
| crane.glb | https://tevy.dev/models/harbour-crane/v2/lod1.glb |

The three finish-*.glb variants are Blender adaptations of the Quaternius
CC0 game props credited above, with beveled edges and new material finishes.
