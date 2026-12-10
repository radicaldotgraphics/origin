# Chapter III art — The Jay in Borrowed Feathers

Midjourney v7, `--style raw`, run 8 Dec 2026. All variants in `mj/` as `ch3-<name>-<n>.png`.
Contact sheets: `backs-sheet.jpg`, `feathers-sheet.jpg`.

Background suffix (same as Chapters I and II):
`painted storybook illustration, soft gouache and oil, warm amber lamplight against deep teal shadows, cinematic depth, gentle atmospheric haze, hand-painted texture, children's picture book, quiet and mysterious --ar 16:9 --style raw --v 7 --no birds, people`

Feather suffix:
`centred, on a plain dark background, painted storybook illustration, soft gouache and oil, warm amber light, hand-painted texture, children's picture book --ar 1:1 --style raw --v 7 --no bird`

| Layer | Pages | Prompt | Suggested pick |
| --- | --- | --- | --- |
| gladeBack | 1 | a sunlit glade in an old wood in early spring, mossy branches all around at different heights, empty perches | 1 |
| mossBack | 2 | the mossy floor of a wood beside a slow river, a few bright feathers lying in the moss and on the water, soft morning light | 2 |
| hollowBack | 3 | inside a hollow in an old tree at night, a nest of twigs, a soft glow coming from a heap in the centre | 1 |
| oakBack | 4, 5 | a great old oak at golden hour seen from below, wide branches like a gallery, an empty branch in the centre front | 3 |
| duskBack | 6, moral | a single bare branch against a deep teal dusk sky over the wood, first stars | 1 |

| Feather | Suggested pick | Note |
| --- | --- | --- |
| f1 peacock | 0 | |
| f2 kingfisher | 3 | |
| f3 goldfinch | 2 | light background; cut out with a mask, not a dark key |
| f4 pheasant | 2 | |
| f5 oriole | 0 | |
| f6 woodpecker | 0 | 1 and 3 came out as whole birds despite --no bird |
| f7 bullfinch | 3 | |
| f8 nightingale | 2 | all four too orange; desaturate toward plain brown in the grade |

## Final picks (8 Dec)

Backgrounds: the suggested picks, upscaled (Subtle) to 2912 × 1632 (`<name>Back.png`) and saved at 2600 wide, WebP q80 (`<name>-back.webp`, 450–590 KB).

Feathers: cut out with a brightness mask (dark backgrounds) or a difference-from-background mask (grey), trimmed, 512 px tall, in `feathers/<name>.webp` (22–93 KB).
- Goldfinch was rerun twice: the first run's cream background matched the gold bar, the second's near-black matched the feather. The third run, on flat mid-grey, uses `mj/ch3-f3_goldfinch-v3-2.png`.
- Nightingale: `-modulate 92,45,100` to mute it toward plain brown.

`picks.jpg` shows all of them.

## Bird portraits for the lens (8 Dec)

`portrait of <bird>, head and breast, centred, painted storybook illustration, soft gouache and oil, warm amber light against a deep teal background, hand-painted texture, children's picture book --ar 1:1 --style raw --v 7`
(peacock "a male peacock … its fanned tail of eyes behind it"; kingfisher "on a reed above a river"; goldfinch "on a thistle"; pheasant "copper and russet plumage, red face"; oriole "bright yellow with black wings, perched on a branch"; woodpecker "clinging to oak bark, green body and red crown"; bullfinch "rosy pink breast and black cap, on a blossoming twig"; nightingale "singing on a branch at night, plain brown bird, beak open in song").
All variants in `mj/ch3-bird-<name>-<n>.png`. Picks: peacock 1, kingfisher 1, goldfinch 1, pheasant 3, oriole 3, woodpecker 1, bullfinch 1, nightingale 3 → `birds/<name>.webp`, 560 px, q82.
