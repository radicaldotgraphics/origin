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
