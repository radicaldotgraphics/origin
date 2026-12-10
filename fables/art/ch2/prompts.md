# Chapter II: The Boy Who Cried Wolf — Midjourney prompts

Draft, 2026-12-08. The script and the reasons behind these live in the
Chapter II script doc: https://claude.ai/artifact/UauzsSVvam3Y6bM91b86rT

Same style suffix as Chapter I (../prompts.md), so both chapters read as one book:

    painted storybook illustration, soft gouache and oil, warm amber lamplight
    against deep teal shadows, cinematic depth, gentle atmospheric haze,
    hand-painted texture, children's picture book, quiet and mysterious
    --ar 16:9 --style raw --v 7

## Backgrounds (16:9, about 2600×1500, ~5% spare on every edge)

| layer       | pages      | prompt (before the suffix) |
|-------------|------------|----------------------------|
| hillBack    | 1          | a grassy hillside pasture at dawn above a small old village of tiled roofs, a dark forest along the far ridge, wide empty slope in the foreground, no people, no animals |
| stumpBack   | 2          | a grassy hilltop at night, an old gnarled tree stump among sleeping sheep, lantern light, open space around the stump, no people |
| cryBack     | 3          | the top of a grassy hill under a wide evening sky, the village far below with smoke from its chimneys, empty space in the centre, no people |
| villageBack | 4          | a small village square at dusk, cobbles, a well, lamplit windows, a path leading up a hill, no people |
| forestBack  | 5          | the edge of a dark pine forest at dusk, mist between the trunks, a meadow in front, empty space in the centre, no animals |
| nightBack   | 6, moral   | a small old village at night seen from a grassy hill, warm lit windows, a cold blue moon, scattered empty pasture, no people |

## Spyglass views (1:1, swap `--ar 16:9` for `--ar 1:1`; shown in a round lens)

| alarm | prompt (before the suffix) |
|-------|----------------------------|
| 1     | an old gnarled tree stump at the edge of a pasture at dusk, shaped a little like a crouching wolf |
| 2     | a shaggy grey sheepdog lying among lambs on a hillside |
| 3     | cloud shadows sweeping across a grassy ridge, dark shapes like running animals |
| 4     | a grey wolf drinking from a stream at the foot of a hill |
| 5     | a sheep covered in dark mud standing by an old wooden village gate |

## Models (Meshy, like the fox)

- The boy: a brass boy with glass eyes, a mechanical shepherd watchman; storybook style to match the fox.
- The watchtower: a wooden hilltop tower with a bell (Meshy or a painted layer).
- The wolf: a lean grey wolf, standing, storybook style.
- A sheep: one model, reused for the flock.

## First run (8 Dec), in mj/

hillBack, cryBack, villageBack, forestBack and nightBack are made (4 variants each, 1456×816, need upscaling).
roadBack and the six glass1–6 wolf paintings belong to an earlier draft and aren't used.

## Picks (8 Dec), copied up from mj/ under their layer names

hillBack ← hillBack-1 · stumpBack ← stumpBack-1 · cryBack ← cryBack-2 · villageBack ← villageBack-0 ·
forestBack ← forestBack-2 · nightBack ← nightBack-2 · spy1-stump ← spy1_stump-v2-2 · spy2-dog ← spy2_dog-2 ·
spy3-clouds ← spy3_clouds-v2-0 · spy4-wolf ← spy4_wolf-3 · spy5-mud ← spy5_mud-0

spy1 and spy3 were rerun with `--no animal, wolf, dog`: the first prompts painted a real wolf beside the stump and real animals on the ridge.
Backgrounds are 1456×816 and still need upscaling toward 2600×1500.

## Models (8 Dec)

| file | source (Meshy) | size | triangles |
|------|----------------|------|-----------|
| boy.glb | VillagerBoy3D, 63 MB | 0.62 MB | 30k |
| wolf.glb | Majestic Wolf, 47 MB | 0.54 MB | 29k |
| sheep.glb | Pasture Bell Sheep, 131 MB | 0.74 MB | 20k (UV seams stop it going lower) |

Same gltf-transform steps as the fox: weld → simplify (boy --ratio 0.023, wolf 0.03 at --error 0.002;
sheep 0.002 at --error 0.04) → resize 1024 → webp -q 82 → meshopt medium.

Colour: the base texture is gradient-mapped (gray → `-clut`) through the backdrops' palette and blended in.
Build the map strips with `-rotate -90` so dark sits on the left; `-rotate 90` inverts the tones.
- boy: teal #0b2730 → #28474b → grey #79807a → cream #ead3a4, blended 32%, sigmoidal contrast 3x45%
- wolf: desaturated to 22% first (the source is brown), same map at 28%, contrast 3.5x45%
- sheep: the source wool is brown; gray → `-level 0%,50%` → wool map #151d1f → #3d4340 → #b3aa92 → #f1e8d2, fully applied

Neither model is rigged. The boy stays a plain village boy (decided 8 Dec).
Backgrounds above are Midjourney Subtle upscales, 2912×1632.
