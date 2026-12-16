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
  in index.html), tints it gold, leans it toward the pointer and swings it
  round for the back view (no mouth glow: removed 12 Dec). If it fails to load, the painted mask is drawn.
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

## Chapter V (The Goose That Laid the Golden Eggs) — draft, 10 Dec

Page `goose/` (goose.js, made from ant.js; reuses ant.css), art in `art/ch5/`,
prompts in `art/ch5/prompts.md`, script doc https://claude.ai/artifact/GfvPFs6tEtTNFxtn8Wb3mW.
Seven Midjourney v7 plates (nest, table, workshop, yard, heap, market, field),
upscaled Subtle to 2912×1632 (`<name>Back.png`, not committed), saved as
`<name>-back.webp` at 2600 wide. Depth maps in `art/depth/<name>-back-depth*`:
made locally with Depth Anything V2 Large (transformers, MPS) because the
Space's ZeroGPU quota was spent; same white-is-near output. Cut with
`ch5/src/layers.py name t1 t2` (the Chapter IV cutter pointed at ch5). Used:
nest 0.45 0.82, table 0.3 0.75, workshop 0.3 0.75, yard 0.2 0.7, heap 0.45 0.8,
market 0.35 0.8, field 0.2 0.65. The manifest lists `<name>Back|Mid|Front` →
`-back-l|-mid|-front.webp`. The goose and the farmer are Meshy community models (CC0: Snowy White Goose,
Farmer), in `ch5/src/` as downloaded, slimmed with gltf-transform (`weld`,
`simplify --ratio 0.045|0.1 --error 0.002`, `resize 1024`, `webp -q 82`,
`meshopt`): 60 MB → 0.55 MB and 26 MB → 0.74 MB. Crest: `ch5-goose.svg`, `ch5-egg.svg`.

## Chapters VI–VIII — draft, 10 Dec

The Tortoise & the Hare (`hare/`, `ch6/`), The North Wind & the Sun (`wind/`,
`ch7/`), The Wolf in Sheep's Clothing (`fleece/`, `ch8/`). Pages generated from
Chapter V (goose.js); each chapter's `prompts.md` lists its plates, script doc
and models. Same pipeline as Chapter V: seven Midjourney plates per chapter,
upscaled Subtle, depth by local Depth Anything V2 Large, cut by `chN/src/layers.py`.
Models: tortoise and hare (Meshy CC0; the hare is rigged, no clips), the
traveller (Meshy CC0 "The Lantern Hermit"); Chapter VIII reuses `ch2/wolf.glb`
and `ch2/ram.glb`. Crest icons: `ch6-tortoise|hare.svg`, `ch7-wind|sun.svg`,
`ch8-wolf|fleece.svg` (stroked silhouettes on the brown disc, as I–IV).
All 21 plates cut at depth thresholds 0.3 / 0.72 (ch8 night and hearth at
0.35 / 0.78); layers ~13 MB in all. Ship only `*-back-l|mid|front.webp`; the
upscale PNGs, `*-back.webp` sources, `mj/` grids and `src/` stay uncommitted.

## Chapters V–VIII on phones, eggs, lantern

On a portrait screen each chapter's `PH` sets every character's height as a share
of the screen (30–50%; a wide tortoise or sheep less, so it still fits across);
a character's `tall: { ph }` overrides, and `tall: { off: true }` drops extras
(the flock) where the narrow crop has no room. Chapter V's golden egg is made in
Blender (`ch5/src/egg-src.glb`, procedural hammered-gold textures), `lead.glb`
the same egg in rough grey; the farmer always faces away (face ≈ 2.6, follow 0).
The nest plate's painted egg is patched out the same way (`src/nest-back-with-egg.webp`)
and the 3D egg sits in the nest instead. The field plate's painted goose is patched out (the grass and nest to its left
copied over, feathered; originals kept in `ch5/src/*-with-goose.*`) so only the
3D goose sits on the nest. Chapter VII's traveller has the lantern globe repainted amber with an emission
map (`ch7/traveller.glb?v=2`), so the model's bloom pass makes it glow; wind.js also renders it at glow 1.7 and paints a
flickering halo on the globe. A scene's `wind` (0–1.3) blows big leaves and pale
streaks across, left to right, strongest in the gale and the storm.

## Warming the chapters (landing and contents)

`warm.js` on /fables and /fables/contents: once the page is loaded and idle it
fetches each chapter's first screen in turn, at low priority, into the HTTP
cache: its page, CSS, scripts, every module it imports (three.js from the CDN
included, by the import map), its manifest and its title scene's layers. On a
desktop or a fast connection the chapters' audio and images come too, never
the models. Inside a chapter, preload.js holds every .glb back until the painted
layers are in (or Begin is clicked): window.__fablesModels gates model3d.js and
ch. I's mask/fox. Title scenes carry no characters.
Hovering, touching or focusing a chapter link warms that whole chapter first.
Skipped on Save-Data or 2g; `?warm` forces it for testing.

## Preloading (all chapters)

`fables/preload.js`, loaded by each chapter page before its module with the
chapter's manifest and other assets on the script tag, fetches every layer,
depth map, model and sound in the background as soon as the page loads. A click
on Begin before they're all in is held: Begin reads Loading and its line fills
with the share loaded (by bytes), then the click goes through. The URLs in
`data-assets` must match the chapter's own (with their `?v=`), or they load twice.

## Ch. V egg heap (workshop)

`drawPile` in goose.js runs on Rapier 2D (`vendor/rapier2d.mjs`, the same 0.14.0
file as /letterfall, ~580 KB gzipped). It's loaded once the title is up (with the
models), never by warm.js or the title screen. Each egg is a rigid body whose
hull is traced from its sprite, so it rolls lopsided; sprites are the `copy`
model rendered once at three turns. Eggs slide down a chute (a placeholder
plank drawn in drawChute; `chute.draw: false` hides it once there's art) and heap
on the floor; `drift` (a sideways pull in the world's gravity) creeps the heap
off the right of the screen, and an egg past either edge waits, switched off,
until the chute's top is clear, then drops in again. `n` is the pool (72; 48 on a
phone); how many show at once settles where the outflow meets the release
(~35 desktop, ~14 phone). Tune in SCENES.workshop.pile: `n`, `every`, `drift`, `chute.top`/`chute.lip`,
`y` (floor), `s` / `tall.ph`; `tall` holds the phone's own values.

The heap scene uses the same pile with `model: 'lead', feel: 'lead'` (FEELS in
goose.js): it tips and rolls but heavy (strong gravity, sluggish roll, no
bounce), one about every 1.5s, and no drift, so they stay. Its background is the
workshop's, drained (`grey: 0.92`, greyLayer); the lead sprites and chute are
drained to match. `start: n` on either pile drops and settles that many before
the scene shows.

## Chapters V–VIII rebuilt from the new scripts — 11 Dec

Jared's scripts for every chapter are now one doc: https://claude.ai/artifact/C48Sip5KAx62QKQdaJYpii.
(14 Dec: superseded. The per-chapter script docs are the only set now; this doc and "Scripts with Codas",
SyBAEr2s7bmtL8yK56saxY, are renamed ARCHIVED and kept for reference.)
V–VIII were rewritten to it. Midjourney had no Fast hours left (they refresh 8 Jan), so no new plates
were made: each page uses an existing plate or an unused MJ variant, cut the usual way (depth_local.py,
layers.py, mkman.py). The interactive pages in the script are skipped, as in I–IV.

- V goose: nest, stall, barn, market (Rapier egg heap, no chute drawn), yard, dusk (coda). The lead eggs are gone.
- VI hare: start, road, oak (the old ch7 hay plate), finish. Coda brings in ch4's machine.glb.
- VII wind: moor, storm, gale, clearing, river; codas on the moor in snow, with ch2's lantern.
- VIII fleece: pasture, flock, dawn, night, fold. Shepherd is ch5's farmer.glb (from behind); the
  wolf in the fleece is a second ram model that never breathes or turns ("still").

Plates no longer used (ch5 table/workshop/heap/field, lead.glb; ch6 bridge/hill/lane/path; ch7 town/hay;
ch8 hearth/village) were moved to the Trash, not deleted. Art still missing (stand-ins in brackets):
the hen-wife and the finely dressed queue (farmers), neighbours at the fence, the hare asleep, faces in the
clouds, the trail of belongings, the sheepskin on the fence, a real shepherd.

## New Midjourney art for V–VIII — 11 Dec (later)

Jared upgraded Midjourney; nine new plates fill the gaps above (picked variants' PNGs in art/chN/mj/):
- V: cloth (the bare stall: egg model on it), fence (neighbours peering over, painted), block (the barn at night,
  hatchet in the block), henwife (the hen-wife and the queue of fine coats, painted, both codas). Old stall/barn/yard/dusk
  and the brown-egg model are gone.
- VI: shade (hare painted asleep under the oak; the hare model left the scene). Named shade, not oak: ch. III owns
  depth/oak-back-depth.webp.
- VII: sky (the Wind's and the Sun's faces in the clouds, the wager), sunset and cold (the trail of belongings, codas).
  Old storm retired.
- VIII: fleece (the sheepskin over the fence at the wood's edge). Old flock retired.
Phone crops: manifest focus moved for henwife 0.3, fleece 0.35, shade 0.68, sky 0.78.
Still stand-ins: the shepherd (ch. V farmer model) and the traveller still wears his coat in the codas.
Depth-map names are global (art/depth/<name>-back-depth.*): check for a clash before naming a plate.

## Chapter palettes (script doc "Look" table) — 11 Dec

The doc: each chapter's colours go into its Midjourney prompts, with a colour grade on top.
- Plates far off palette were redrawn with palette prompts: ch6 dew (meadow) and ribbon (finish), now a bright
  dewy morning; ch8 cottage (fold + cottage), graze (hillside), starlit (night gate), gatepost (dusk gate), all
  bruised violet. Old ch6 start/finish and ch8 pasture/dawn/night/fold are in the Trash.
- Grade: each of goose/hare/wind/fleece.js has `GRADE = { c, a, op? }`, a soft-light wash drawn over the whole
  stage (painting and cast) after `dim`; a scene can set `grade` (or null). V gold #e6b24a, VI pale green #d4ecc8,
  VII slate #76889a by default, warming to coral on clearing/river/moral and the sundown coda, night blue #2c4486
  on the last coda; VIII violet #8c5fac. Chapters I–IV untouched.

## Chapter VIII models swapped — 11 Dec

All three are Meshy community CC0 downloads. The sources are in `ch8/src/`, which stays uncommitted.
- `ch8/shepherd.glb`: "Loyal Swineherd Eumaeus". His pig was cut away in Blender with a vertex box
  (`ch8/src/view.py`, giving `shepherd-cut.glb`). Then gltf-transform weld, simplify 0.03,
  resize 1024, webp 82 and meshopt: 140 MB → 1.0 MB, 93k tris.
- `ch8/ewe.glb`: "Lanolin The Sheep", slimmed the same way with simplify 0.06: 30 MB → 0.47 MB.
  It's used for both the flock and the too-still sheep.
- `ch8/lamb.glb`: "CORDEIRO" (quad remesh). gltf-transform's simplify stalls on its UV seams, so it was
  decimated in Blender first (`ch8/src/decim.py`, ratio 0.1): 32 MB → 0.99 MB, 19k tris. It's the
  lamb that looks up at the shepherd in both codas.
fleece.js no longer uses `ch2/ram.glb` or `ch5/farmer.glb`.

## Motion and continuity pass — 11 Dec (chapters V–VIII)

- model3d.js takes `o.key` (the scene): each scene keeps its own turn and light, so a
  character arrives already facing its way instead of swinging round. V–VIII pass it;
  I–IV don't, and behave as before.
- Page turns (goose/hare/wind/fleece.js): the old scene leaves from its own clock (no zoom
  snap); two pages on the same painting crossfade instead of turning; the push-in clock
  stands still while a page is read, so it starts as the veil lifts.
- Ch. VII: `traveller-bare.glb` is the traveller with his lantern cut away (Blender, a box
  round the lantern and the bail ends; script was scratch cut4.py). Used at the river (the
  lantern set down beside him on the far bank) and both night scenes. The gale leans him
  into the wind (`lean`, rocking with the gusts); leaves are smaller and leaf-shaped; the
  clearing is calm.
- The second, painted traveller is patched out of `sunset-back*` and `cold-back*`
  (originals in ch7/src/with-figures/).
- Ch. V: the hen-wife's eggs recoloured orange → plain brown in all henwife layers
  (originals in ch5/src/eggs-orange/); the gold cart stays gold.

## Trimmed layers and fade-ins — 11 Dec

- Cut-out layers (mid, front and the like) in ch2, ch4–ch8 are trimmed to the box of
  their visible pixels (alpha above about 1%). Each manifest's `crop` holds
  `name: [x, y, full width, full height]`; `drawArt()` in each chapter draws the trimmed
  image back at its place in the full frame, and `artFit()` measures the full frame.
  The untrimmed originals are in `chN/src/full-layers/`. Back plates aren't trimmed (opaque).
  Re-trim after re-cutting a layer: scratch `trim.py` (PIL) reads from src/full-layers.
- Savings are modest: about 8.5 → 7.6 MB downloaded, and those layers decode to 46%
  of their former pixels. Most mid layers are opaque down to the bottom edge.
- Every painting fades in over 0.9 s from when it arrives, over the placeholder (`artIn`,
  `ghost`); every model fades in over 0.7 s from when it's ready (model3d's `shown`). In
  ch. I the fox and the mask crossfade from their drawn stand-ins.
- /fables and /fables/contents: the page fades in, and the sky (now `body.contents::after`)
  fades in once warm.js has it decoded.
- The codas' music: `audio/little-warning-dark.mp3` (a local stand-in, made with ffmpeg from
  the original: a semitone-down and a tritone-down copy under it, a slow wobble, an echo)
  plays in step with the bed at zero volume in every chapter; `sound.dark()` crossfades to
  it as a coda page opens and back on leaving. To swap in a real minor version, replace the
  file (same 80 s length so it stays in step) and bump its `?v=` in each chapter script and page.
- 11 Dec, later: the bed is now `audio/fables-bed.mp3`: 40 s, ElevenLabs Music v2.5,
  C major, 84 BPM, a 5 s opening, 30 s main theme and 5 s closing. The engine's 5 s
  overlap lays each pass's opening over the last one's closing. `audio/fables-bed-dark.mp3`
  is the coda version: C minor, the same length and tempo, generated with the bed wired in
  as its reference audio, then raised 2 dB to match. Every take is in `audio/src/elevenlabs/`
  (bed1–4, dark3–4; dark1–2 failed); the ElevenLabs flow is
  "Fables — The Little Warning (loop bed + coda)". The old little-warning files are no
  longer loaded.
- 11 Dec, afternoon: hand-painted back plates from Jared's PSDs replace the depth-cut fills
  for ch5 block and cloth, ch6 shade and ch8 cottage (`*-back-l.webp`, layers flattened,
  WebP q82). Ch. IV: new poppy `stalk-front` (full frame, no crop entry), `stalk-mid`
  rebuilt from two cut-outs without the faint ghost strip, `hum-sky` from hum-cut-bg.png.
  PSDs and their layer exports are in `chN/src/psd/`; what they replaced is in `chN/src/replaced/`.
- Ch. VIII cottage is now four layers from Jared's PSD (`src/psd/cottage-back-l.psd`):
  `cottage-sky` (far fell, opaque), `cottage-hill`, `cottage-mid` (house, gate and side walls),
  `cottage-front` (front walls); drift 0.2 / 0.4 / 0.6 / 1.1 (`PLANES.cottage` in fleece.js).
  The pasture's shepherd and sheep stand on the house layer (`on: 2`), under the front walls.
  The old three-layer cut is in `ch8/src/replaced/cottage-3-layer/`.
- Ch. V nest is now five layers from Jared's exports (`ch5/src/exports/nest-back_000N_*.png`):
  `nest-outside` (the yard through the door and window), `nest-barn`, `nest-lantern`,
  `nest-ladder`, and the old `nest-front` grass; drift 0.2 / 0.4 / 0.4 / 0.8 / 1.1
  (`PLANES.nest` in goose.js). The lantern swings about its hook (`HANG` in goose.js:
  ±0.05 rad over 5.5 s; still under reduced motion). The cast stands on the lantern's
  plane (`on: 2`). The old back and mid are in `ch5/src/replaced/nest-3-layer/`.
- Ch. V market stall (`stall` page) is now `cloth-city` / `cloth-street` / `cloth-stall` from Jared's
  masked exports, plus the old `cloth-front` cobbles; drift 0.2 / 0.45 / 0.7 / 1.1
  (`PLANES.cloth`). The egg sits on the stall's plane (`on: 2`). Old back+mid in
  `ch5/src/replaced/cloth-3-layer/`.
- Sweep of Jared's 11 Dec exports, all now placed:
  - ch4 door: `door-sky` from door-cut_0001 (milky way), `door-hill` from door-cut_0000 (src/door-layers/).
  - ch4 hum: `hum-hill` from hum-cut_0000 (the painted clock removed); hum-cut_0001 / hum-cut-bg is `hum-sky`.
  - ch5 yard (the block): `block-barn`, `block-lantern` (swings, `HANG`), `block-ground`, old `block-front`.
  - ch6 oak: `shade-field`, `shade-oak`, `shade-hare` (the sleeping hare cut from the old mid, since
    the new oak has him painted out and the model can't lie down), old `shade-front`.
  - Desktop/townsquare.png is the stall scene without the stall (already in as cloth-city + cloth-street);
    Downloads/tmpwrvd9wzq.png is its depth map; Downloads/block-back-l.png = block _0000. None needed.
  Replaced files in each chapter's `src/replaced/`.
- `ch6/hover.glb`: the hare's engine in the coda (replaces ch4's walker there). Generated in Meshy on
  11 Dec: a Nano Banana Pro image ("hovercraft racer… subtle retro-futurist… 1960s space-age concept…
  body rising and swelling into a rounded rear haunch… two long slender tapered antenna fins… sweep far
  back… no face"), 4th of 4, then Image to 3D (Meshy 7.5). gltf-transform weld, simplify 0.06, resize
  1024, webp 82, meshopt: 42 MB → 0.42 MB, 37k tris. Source in `ch6/src/hover/` (uncommitted). It floats
  with model3d.js's new `hover` option (lift in heights; rises, falls and rocks). A first, wheeled take
  is in `ch6/src/replaced/racer-wheels.glb`.

## The shepherd boy (Chapter II, 12 Dec)

`ch2/boy.glb` is now Meshy's "The Young Shepherd": remeshed in Meshy to 30K
quads, rigged there (Mixamo skeleton), then posed and baked to a static mesh in
Blender (`ch2/src/shepherd/bake.py`): standing straight, both arms hanging. His
crook is cut out. Simplified 54k → 36k triangles, 2K WebP, meshopt: 1.39 MB.
He stands with his back to us, turned toward the flock (`BACK` in wolf.js), so
he has no eye rig.

Since 12 Dec he is rigged on the page: `ch2/boy.glb` keeps Meshy's Mixamo
skeleton and plays its Idle clip (`anim: 'Idle'` in wolf.js), built by
`ch2/src/shepherd/rig.py`. That script cuts out the crook in the T-pose and damps
the turns in the hips, spine, neck and head to a fifth, because Meshy's Idle is a
look-around that swings his head ~140° until he faces us. He now glances about
±30°. Same pipeline otherwise: 36k triangles, 2K WebP, 1.44 MB (the static baked
boy was 1.39 MB and is `ch2/src/replaced/boy-v3-static.glb`). The rigged GLB (with Meshy's Idle, Walking and Running clips)
and the 55 MB source are in `ch2/src/shepherd/`; the old boy is
`ch2/src/replaced/boy-v2.glb` (none of these committed).

## The shepherd boy, again (Chapter II, 12 Dec, night)

`ch2/boy.glb` is now Meshy's "Ragged Wanderer": the low-poly version (11k
triangles), rigged in Meshy (humanoid, Mixamo skeleton) with two of its preset
motions, `LookAround` ("Look Around Dumbfounded", played on the page) and `Shout`
("Shouting Angrily", angry gesturing, not a hand to the mouth: there is no such
preset). On the page he stands in a rest pose and plays one movement at a time
after a random wait (model3d.js `moves`): Look Around cut in three (a glance, a second
glance, a turn of the body: 0.3–1.9 s, 1.9–3.5 s, 3.5–5.7 s) on the hill and moral;
where he cries wolf (`shout: true`, the stump and the cry close-up) only the middle of
Shouting Angrily, 2.4–4.1 s, hands flung up to his head then wide. Each cry on the
close-up starts one. A third clip, `Panic`, was made with Meshy's Text to Motion
("Panicked Shout", 5 s, Motion Swift model, 3 credits; Motion Prime was avoided: its
output may not be displayed in the EU, UK or South Korea): hands cupped to his mouth,
doubled over, calling down the hill. It alternates with the arms-wide shout.

Later the same night both were replaced by two more Text to Motion clips (Motion Swift,
7.5 s, 3 credits each): `Scan` ("Scan Horizon": a hand shading his eyes, peering and
turning along the horizon) for the watch, cut in two parts, and `Urgent` ("Urgent
Shout") where he cries wolf. Urgent's useful stretch is 1.6–4.1 s (beckoning, then both
arms swept overhead and wide); the prompt's jumping did not come out, so model3d.js adds
a hop to that part. boy.glb now carries LookAround, Scan and Urgent; Shouting Angrily and
Panicked Shout are still in src/wanderer/rigged.glb. `reach` widens his render box so the arms aren't cut off. The low-poly came untextured, so its colour was baked in
Blender from the textured 1.6M-face version onto its UVs
(`ch2/src/wanderer/bake.py`), then `build.mjs` (keeps the two clips) and
gltf-transform: colour 2K, normal 1K, WebP, meshopt: 1.06 MB. Sources in
`ch2/src/wanderer/`; the Young Shepherd it replaces is
`ch2/src/replaced/boy-v4-young-shepherd-rigged.glb`.

## The mask, replaced (Chapter I, 12 Dec)

`mask.glb` is now Meshy's "Gilded Verdigris Masquerade": three sockets (two eyes
and one in the brow) and two small nostrils. Welded, simplified 774k → 54k
triangles, 1K WebP textures (colour and metal/roughness; the surface-detail map was dropped for performance, kept in `src/mask2/mask-with-normal.glb`), meshopt: 61 MB → 0.90 MB (a 2K-texture version,
1.9 MB, and the source are in `src/mask2/`; the old porcelain mask is
`src/replaced/mask-v2.glb`). mask3d.js still tints it gold. The coda's black
eye cloud now finds each opening on its own and fills the three largest,
sharing the same 9,600 dots among them by size (the nostrils stay open).

Since 12 Dec (evening) the mask has no inner layer. Meshy built it as a thin shell, the
filigree in front and a finer dark skin about 3% of its height behind; the 17k triangles
facing into the hollow (normal against the direction from a point behind the mask) were cut,
and the texture areas only they used, plus the atlas's unused gaps, were filled flat so the
WebPs shrink: 0.90 MB → 0.72 MB, 54k → 37k triangles. The back is now the front's own faces
seen from behind, whose UVs point at the front's paint, so mask3d.js shades back faces
(`!gl_FrontFacing`) as plain dark lacquer with no jewel glow. Before: `src/mask2/mask-with-inner.glb`;
scripts in the session scratch (cut.mjs, setimg.mjs).

The six side stones glow in the shader, so the GLB is untouched (`GEMS` and
`jewels()` in mask3d.js). A spot counts as stone when it lies near one of six
centres measured in Blender and is dark in the texture. Stones are lit purple at
the base (deep wine), through burgundy, to a dark ruby glint at the top. Each is cut into jittered
facets that reflect, and those reflections take the stone's colour. Each stone
also has a faint additive halo. The gold is now fully metal, polished, and
reflects a `RoomEnvironment` map, so the hemisphere light is turned down to
0.5 to balance it.

## Chapter II rewired to the new script (12 Dec, late)

wolf.js and wolf/index.html now follow "Scripts with Codas": all six pages, the moral,
the AI moral and both coda pages. What stands in for missing art is marked PLACEHOLDER
in wolf.js and wolf.css:
- page 2 `dusk`: the day hill dimmed, the boy shouting; no villagers, no dusk painting.
- page 3: the spyglass and its four "what it really was" views are gone. Each cry now
  shows how many villagers came (12, 7, 3, 0) as marks on the card, slower each time;
  the four result lines are stand-in copy, not from the script.
- coda `friends` / `crowds`: the hill with the one boy model four times over.
Retired, files kept: the `stump` scene and its three layers (still in manifest.json),
`lantern.glb` in this chapter, and spy1–spy5 (no longer preloaded).

## Chapter II: villagers, friends and three new plates (12 Dec, overnight)

Nothing here is committed. All of it is for review.

- **Plates** (Midjourney, scene only; every sheet is in `ch2/mj/`): `climb` (steps up from the
  village to the hilltop, page 3), `supper` (a laid table in the square, page 4), `spring` (the
  hillside in flower, both coda pages). Depth by Depth Anything V2 run locally, cut with
  `ch2/src/layers.py` (the ch8 script pointed at ch2): climb 0.25/0.78, supper 0.35/0.8, spring
  0.3/0.78. Page 4's old `village*` plates are still in the manifest, one line in `SCENES` to go back.
  Page 2 keeps the day hill dimmed: the two dusk sheets (`ch2-dusk-*`, `ch2-duskB-*`) came out
  photographic, not painted, so none was used.
- **Villagers**: `farmer.glb`, `woman.glb`, `miller.glb`; **friends**: `red.glb`, `hood.glb`. T-pose
  sheets from Midjourney (`ch2/mj/chars/`) → Meshy image-to-3D with low-poly (45 credits each, six
  made) → rigged in Meshy (free) with Running, Walking, Idle → colour baked in Blender from the
  textured high-poly (`ch2/src/wanderer/bake.py`) → `ch2/src/villagers/all.sh` (WebP, 1024, resample,
  meshopt): 0.36–0.61 MB each. Sources in `ch2/src/villagers/` (about 350 MB, not for committing).
- The friends also carry the boy's Urgent Shout, copied bone by bone (`villagers/retarget.mjs`):
  the same turn in world space from each rig's own T-pose, the hips' travel scaled to height.
- **The tall boy** (`villagers/tall-textured.glb`) has no rigged version: Meshy's rig for him came
  back twice without toe bones and every clip failed ("the skeletons do not both carry toe.L"). The
  coda has the boy and two friends, where the script names four cries.
- **wolf.js**: a figure with `from` and `go: [wait, seconds]` is nowhere until he sets out, runs
  from `from` to his place, then stands (Running and Idle are both playing; `drawScene` turns one
  up and the other down before each figure is rendered). On page 3 (`cry: true`) the clock is the
  last cry and `ALARMS` says how many come (9, 6, 3, 0), how far apart and how slowly. The card
  moved to the sky on the left, clear of the steps; the gold marks in it are gone.

## Chapter II coda: one boy in four colours, and the mounds plate (13 Dec)

Nothing here is committed.

- **The friends are the boy.** `red.glb` and `hood.glb` are no longer loaded (files kept). The boy's
  model is drawn four times a frame, each draw with its own colour texture (`skin`), its own turn and
  its own shout clock. `model3d.js` (v56) takes `skins: { name: url }` and `o.skin` per draw, and its
  `moves` now keep a clock per instance, so the four don't shout in step. One mesh, one rig, every
  clip; each skin is a 1024 WebP of 150–190 KB (`ch2/boy-red|fair|dark.webp`).
- **The skins** are his colour bake repainted by body region, not by hand: his texture atlas is
  hundreds of scattered islands, so Blender bakes each texel's rest-pose position
  (`ch2/src/skins/posbake.py` → `boy-pos.npy`) and `recolor.py` repaints hair (head height, not skin),
  cloak (upper body, grey-brown cloth) and trousers, keeping the painted light and dark. `view.py`
  splats a texture onto his front and back for a quick look. The coda is shown at 18% saturation
  (`body.coda #aiCanvas`), so the three differ in light and dark as well as hue: red hair and a dark
  green cloak, fair hair and a pale blue cloak, black hair and a rust cloak (he is also 12% taller).
  The silhouette is the same boy every time: no hood.
- **Plate** `mounds` (Midjourney, scene only; sheets `ch2/mj/ch2-mounds-*` and `ch2-hillocks-*`, the
  pick is mounds-3): a hillside of stone mounds stepping up to the right, open meadow along the
  bottom. Depth cut at 0.1 / 0.6. It replaces `spring` on both coda pages; the spring layers are out
  of the manifest (files kept: put the three `spring*` lines back and change `layers` to go back).
- **Layout** (`BOYS`, `ROW`, `FAR` above `SCENES` in wolf.js): the four boys each stand on a mound in
  the upper half, facing us; the villagers stand in a row along the bottom edge with their backs to
  us: a crowd three rows deep (`CROWD`), 18 running in from the far plain on the first coda page and
  27 standing on the second. A phone shows only the right of the painting: three boys and six or
  nine villagers.
- **Cost of the crowd** (measured in the app's browser, 1280×720 at 2× on this Mac): each villager is
  one more WebGL draw of a shared model. Frame time was the same at 9, 27 and the final 31 model draws
  a frame (about 30 ms, 95th percentile 34 ms); it began to slip only past roughly 50 villagers. Not
  measured on a real phone, which draws at most 12 figures here.
- **The boys' beat**: each of the four has his own `delay` (first cry at 0.4, 1.7, 3.1, 4.3 s), `pace`
  (0.86–1.14×), `gap` between cries and `rest` pose, passed per draw to model3d.js (v57).
- The villagers' shading is darker everywhere they appear (`unlit` 0.5 → 0.3, a lower grade), which
  fixes the washed-out look on pages 2–4 as well.

## The tortoise, rigged (Chapter VI, 16 Dec)

`ch6/tortoise.glb` is now Jared's Meshy tortoise in a red headband ("Headband Hero", 1.25M triangles,
67 MB): decimated in Blender to 32k, colour and roughness maps at 1K WebP (Meshy's normal map was flat,
dropped), meshopt: 558 KB. Rigged by `source/ch6/src/tortoise/tortoise-rig.py` (skin weights from region
plus the texture's colour, so the shell stays rigid): body, a leg and a foot bone per leg, neck0/1/2,
head, tail. Every bone stands straight up, so bone axes are the model's. Two clips, trimmed to the bones
each moves (`trim.mjs`) so they play together: `walk` (2 s, on the spot, diagonal pairs) and `neck`
(12 s: out, hold, drawn in, back). On the page (`hare.js`): `plod: { dist }` walks him to his place at
the clip's own pace (`PACE`), then the walk eases off; his head turns on bones (`rig.headBones`, the new
`tortoise` habit in model3d.js: slow, follows the pointer) and the shader shuts his eyes slowly.
The old static tortoise is `source/ch6/src/replaced/tortoise-v2-static.glb`.
