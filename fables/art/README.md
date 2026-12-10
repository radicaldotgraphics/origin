# AIsop art

Every scene is painted in code as a placeholder. To swap in real art, drop an
image here and list it in `manifest.json` under the layer name it replaces:

```json
{
    "layers": { "stageBack": "stage-back.webp", "curtains": "curtains.png" },
    "baked": ["props"]
}
```

Layers, back to front (depth = how far it drifts with the pointer):

| scene    | layers                                         |
|----------|------------------------------------------------|
| title    | titleSky (0.3)                                 |
| theater  | stageBack (0.35), curtains (0.7), seats (1.25) |
| props    | propsBack (0.35), propsTable (0.7), propsFg (1.3) |
| ask      | askBack (0.4)                                  |
| behind   | behindBack (0.4)                               |
| moral    | same layers as theater                         |

- Paint at 16:9, about 2600×1500, with ~5% spare on every edge (it gets
  cropped by the parallax). Images are cover-fitted and anchored to the bottom.
- Layers above the back one need transparency (PNG or WebP with alpha).
- The fox and the mask are drawn live (they blink, bob and speak). If a scene's
  art already has them painted in, add the scene to `baked` to hide the live ones.

Other manifest keys:

- `hide`: painted layers to switch off because the art already contains them
  (e.g. the theater art has its own curtains and seats).
- `focus`: per layer, the x fraction (0–1) to keep centred when a narrow screen
  crops the art, so phones frame the subject rather than the middle.

Where the characters stand on real art is set in `ART_CHARS` in aislop.js. With
`art: true`, x/y are fractions of the image itself, so the fox stays on the
painted floor at any screen shape.

## Current art

- Backgrounds: Midjourney v7, prompts in `prompts.md`. They're Midjourney's
  1456×816 base size; upscale in Midjourney for sharper large screens.
- `mask.glb`: the mask, a CC0 Meshy model ("A single elongated white
  porcelain…"), texture cut to 1024px WebP with gltf-transform (3.8 MB → 0.5 MB).
  `mask3d.js` renders it with three.js (CDN, pinned 0.170.0 via the import map
  in index.html), tints it gold, leans it toward the pointer, opens a soft lit
  mouth slit while it speaks (`aislop.mouth(y, w)` nudges it) and swings it
  round for the back view. If it fails to load, the painted mask is drawn.
- `fox.glb`: the fox, a CC0 Meshy model ("Ember Fox"), cut from 596k to 27k
  triangles and 1K WebP textures with gltf-transform (34 MB → 1 MB):
  `weld`, `simplify --ratio 0.045 --error 0.002`, `resize 1024`, `webp -q 82`.
  It has no rig; `fox3d.js` bends the mesh in the vertex shader instead (soft
  weights by height: head above the neck turns and tilts, the tail curled round
  the base sways around the body) and paints a fur-coloured lid over the eyes
  for a blink every 5–7s (eye centres are hard-coded in the fragment shader). If it fails to load, the painted fox is drawn.


## Depth maps

`depth` in the manifest lists a depth map per back layer (in `art/depth/`, made
with Depth Anything V2: white is near). The layer is drawn through a small
WebGL pass that moves near pixels further than far ones with the pointer (and a
slow drift), so the set turns in depth. `ZERO` in aislop.js is the depth that
stays still per layer (where the characters stand); `DEPTH_PUSH` is the
strength. The `*-depth.webp` files are the 8-bit maps blurred slightly (soft
edges tear less); the PNGs, 8- and 16-bit, are the originals.

Chapter III's five backdrops have maps too (`art/depth/<name>-back-depth.webp`,
listed under `depth` in `art/ch3/manifest.json`, `ZERO` in jay.js). They're
saved at 1300 wide with a lighter blur, as the fox's. To make more: the Space's
anonymous quota runs out after a few images, so run it signed in to Hugging
Face; its API takes an `X-ZeroGPU-Token` header from
`/api/spaces/depth-anything/Depth-Anything-V2/jwt?encrypted=true`.

## Chapter IV models

- `ch4/ant.glb`: Meshy "Green Ant Illustration", its textured quad remesh
  (59k triangles), textures cut to 1K WebP and meshopt-compressed with
  gltf-transform (`resize 1024`, `webp -q 82`, `meshopt`): 11.5 MB → 0.76 MB.
- `ch4/grasshopper.glb`: Meshy "Desert Locust Close Up". Its quad remesh
  (58k triangles, clean topology for rigging) came untextured, so the 2M-triangle
  textured model's colour, roughness and normals were baked onto it in Blender
  (Cycles, selected-to-active, cage 0.006, ray 0.015; `ch4/src/bake.py`), then
  compressed as the ant: 0.77 MB. The 2K bakes and the uncompressed GLB are in
  `ch4/src/` (not committed). `ch4/preview.html` shows both (not committed).
- Neither is rigged yet.

## Rigs (Chapter IV insects, Chapter II ram)

None of them has a skeleton; model3d.js moves their vertices in the shader, as
for the fox, wolf, boy and jay. The ant and grasshopper use two additions:
`feelers` (each antenna bends round its root, more toward its tip, idles on its
own beat, flicks now and then and leans toward the pointer) and the `insect`
habit (small quick twitches of the head; cartoon blinks, a third of them
double). Their rig points are in `ch4/rigs.json`, measured with `pick()` on
`ch4/preview.html`. The rig now keeps a pose per instance, so each of a
flock blinks and turns on its own.

`ch2/ram.glb` is now Meshy's "Curly Horned Ram" (quad remesh, 195k → 59k
triangles, 1K WebP: 109 MB → 1.2 MB), turned 22° in its file so it faces +z.
It has no clip any more: its head drifts on its neck and it blinks (`RAM_RIG`
in wolf.js, the 'mammal' habit), graded down a little for the night.

Fixes (10 Dec): the grasshopper's right antenna (+x) broke partway, with a loose
bit floating past it; above y 0.83 it is now a mirror of the left one, lined up
on the stub (`ch4/src/fix.py`). The ant's jaws had melted into a beak: the beak
is pulled back into a small mouthplate and the jaws are the ones from Meshy's
"Titan Ant Sculpture" (untextured), cut out, tilted up 35°, scaled to its head and
coloured with the legs' tan (`ch4/src/ant2.py`).

- `ch4/machine.glb`: Meshy "Forest Harvester Robot" quad remesh (69k triangles),
  textures cut from 4K to 1K WebP: 42 MB → 1 MB, the log in its grapple cut
  away (`ch4/src/nolog.py`). Rigged in Blender (`ch4/src/machine-rig.py`): 17 bones
  (body, a thigh and shin per leg, the arm's post, two booms and the grapple), every
  part bound wholly to one bone so nothing stretches. Two clips play together:
  `walk` (1.2 s tripod gait, on the spot; the scene slides it along) and `arm`
  (8 s slew, reach and grapple sway). Pass `anim: ['walk', 'arm']`;
  `setClip('walk', false)` stops the legs. Exported turned to face +z.

The ant's rig keeps its front legs out of the head's turn (`notHead` boxes) and
its jaws are two `jaw` feelers: shut, then at random they open and snap
(sometimes twice). In the preview, `pose.hold[4]` holds them open, and
`?zoom=4&at=0.5,0.4` blows the render up round a point for close checks.

### Chapter IV layers

Each Chapter IV painting is cut by its depth map into `*-back-l.webp` (the sky and
far field, with the nearer areas filled from round about so a slide shows no hole),
`*-mid.webp` (the ground the characters stand on) and `*-front.webp` (the nearest
grass and flowers, drawn over the characters). `ch4/src/layers.py name t1 t2`
cuts one: depth below t1 is back, t1 to t2 middle, above t2 front. Used:
meadow 0.15 0.62, stalk 0.12 0.7, frost 0.2 0.8, door 0.3 0.75, hum 0.15 0.7.
The layers slide apart with the pointer as in Chapter II; the depth-map warp is
no longer used here.
