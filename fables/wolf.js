/* AI-Slop's Fables — radical.graphics/fables/wolf
   Chapter two: The Boy Who Cried Wolf.

   Aesop, told straight: a shepherd boy cries wolf for sport until the village
   stops coming, and when a wolf really comes, no one does. The boy is the outrage
   machine and the villagers its audience. On page 3 the reader cries wolf four
   times; each Continue is a cry, and fewer villagers come, more slowly, until none.

   The same stage as Chapter I (aislop.js): full-bleed painted layers that
   drift with the pointer, a slow push-in, each page read first and then
   watched. The boy and the wolf are 3D models (model3d.js). Art is listed in
   art/ch2/manifest.json; prompts and picks are in art/ch2/prompts.md. */

import { createModel } from './model3d.js?v=61';

// ── Story ───────────────────────────────────────────────────────────────────

const BEATS = [
    { card: 'title', scene: 'title' },
    {
        scene: 'hill',
        line: 'On a hill above a village, a shepherd boy kept watch over the flock.',
        sub: 'Long were the days upon that hill, and the boy grew weary.',
    },
    {
        scene: 'dusk',
        line: 'One evening, for want of sport, he cried out, “Wolf! Wolf!”',
        sub: 'Up came the whole village with alarm. They found naught but sheep and a laughing boy.',
    },
    {
        scene: 'cry', alarm: true,
        line: 'The game was much to the boy’s liking, and he cried wolf again and again.',
    },
    {
        scene: 'village',
        line: 'In time the villagers grew weary of the boy’s tricks.',
        sub: '“Let him cry as he will,” said the villagers, and went on with their supper.',
    },
    {
        scene: 'forest',
        line: 'Then one evening a wolf came forth from the trees.',
        sub: 'Now the boy cried out “Wolf!!” in earnest, and this time he spoke the truth.',
    },
    {
        scene: 'night',
        line: 'Nobody came.',
        sub: 'And the wolf made a fine meal of the flock.',
    },
    { card: 'moral', scene: 'moral' },
    // the coda: past the moral, a darker page or two (the Coda button on the moral card)
    { coda: true, scene: 'friends', line: 'Next spring, the boy brought his friends.<br>One cried “Wolf!!”<br>Another cried “Storm!!”<br>And one cried “Fire!!” “Thieves!!” cried the last.', sub: 'The villagers saw no threats but angrily came running each time.' },
    { coda: true, scene: 'crowds', line: 'The boys learned which cries drew the biggest crowds, and the flocks wandered off one by one.', sub: 'The villagers had come to love the outrage more than they loved their flock.' },
];

// Characters per scene. With real art, x/y are fractions of the image (feet on
// the painted ground); s is height as a fraction of the layer's height; face is
// the model's turn (0 faces us, + turns to its left). depth is the parallax
// plane: the same as the backdrop, so they stay on its ground.
// The boy stands with his back to us, turned toward the flock on his right
const BACK = 2.3;

// The coda's cast. The four boys, each on his own mound (places measured on the painting; a phone
// sees only the right-hand mounds: one boy moves there and one is left out, tall), nearer ones
// larger; `skin` picks the repainted colours, and the dark-haired one is a head taller. They are
// one model, so each is given his own beat: when he first cries (delay), how fast (pace), how long
// between cries (gap) and how he stands meanwhile (rest). (The boy, on the near plane, and the red one, the first on the
// far plane, would both be instance 0 and so share one clock, crying in step: inst keeps them apart.)
const BOYS = [
    { x: 0.858, y: 0.615, s: 0.23, face: -0.35, on: 2, shout: true, delay: 0.4, pace: 1, gap: 1.5 },
    { x: 0.462, y: 0.36, s: 0.15, face: 0.2, on: 1, shout: true, skin: 'red', inst: 4, delay: 1.7, pace: 0.86, gap: 2.2, rest: 1.4, tall: { hide: true } },
    { x: 0.279, y: 0.545, s: 0.115, face: 0.45, on: 1, shout: true, skin: 'fair', delay: 3.1, pace: 1.14, gap: 1.2, rest: 2.6, tall: { x: 0.705, y: 0.5, s: 0.12 } },
    { x: 0.82, y: 0.335, s: 0.168, face: -0.15, on: 1, shout: true, skin: 'dark', delay: 4.3, pace: 0.94, gap: 2.8, rest: 0.7 },
];
// the villagers: a crowd three rows deep along the bottom, backs to us (27 of them: nine a row,
// the rows behind smaller, higher and set between the heads in front; farmer, woman, miller in
// turn). A phone shows only the right of the painting, so three a row stand there instead.
const wob = (i, k) => Math.sin(i * 12.9898 + k * 78.233) * 0.5;      // a fixed scatter, -0.5..0.5
const CROWD = Array.from({ length: 27 }, (_, i) => {
    const row = Math.floor(i / 9), j = i % 9;
    const tx = [, 0.7, , , 0.8, , , 0.9][j];
    // (each of the three models comes in three colourings, its own and skins b and c: the three of a
    // kind in a row each wear a different one, so no two alike stand together)
    return { who: ['farmer', 'woman', 'miller'][(j + row) % 3], j, skin: [undefined, 'b', 'c'][(Math.floor(j / 3) + row) % 3],
        x: 0.05 + j * 0.106 + row * 0.035 + wob(i, 1) * 0.02, y: 1.03 - row * 0.065 + wob(i, 2) * 0.012,
        s: (0.31 - row * 0.035) * (1 + wob(i, 3) * 0.12), face: 2.95 + wob(i, 4) * 0.7, on: 2, phase: i * 0.7, dim: 0.35 + row * 0.08,
        tall: tx ? { x: tx + row * 0.012 - 0.012 } : { hide: true } };
});
// (they run in level along the bottom at full size, from whichever side of the view is nearer;
// a phone shows only the right of the painting, so its sides are closer in)
const side = (x, tall) => ({ x: x < (tall ? 0.8 : 0.5) ? (tall ? 0.58 : -0.14) : (tall ? 1.02 : 1.14) });
// (who of the crowd is which model; on the first coda page two in three of them, running in)
// only every other one of the 27 is shown (14 standing, 9 running in): half the models to pose and draw each frame
const crowd = (who, running) => CROWD.filter((c, i) => i % 2 === 0).filter((c) => c.who === who && (!running || c.j % 3 !== 2))
    .map((c, n) => (running ? { ...c, from: side(c.x), tall: c.tall.hide ? c.tall : { ...c.tall, from: side(c.tall.x, true) }, go: [0.5 + ((c.j * 5 + n * 3) % 11) * 0.38, 3 + wob(c.j, n) * 0.8] } : c));

// Page 3's villagers: the front row of that crowd, running in from the sides on each cry. k is
// the order they come in (a cry brings the first n), spread so that fewer still span the view
const CRIERS = [4, 1, 7, 0, 8, 3, 5, 2, 6].map((j, k) => {
    const c = CROWD[j], tall = { x: 0.63 + j * 0.036 };
    return { ...c, k, from: side(c.x), tall: { ...tall, from: side(tall.x, true) } };
});
const criers = (who) => CRIERS.filter((c) => c.who === who);

const SCENES = {
    title:   { layers: ['nightBack', 'nightMid', 'nightFront'], dust: 0.5, swing: 2.2 },
    // layered like the night: the far hills, the village and its slope, the near grass
    hill:    { layers: ['hillBack', 'hillMid', 'hillFront'], dust: 0.6, swing: 1.7,
               boy: { x: 0.25, y: 0.97, s: 0.5, face: BACK, on: 2 },
               // grazing the sunlit slope below the houses, the near grass at their feet
               sheep: [{ x: 0.43, y: 0.86, s: 0.06, face: 0.9, on: 2, tall: { x: 0.62, y: 0.85, s: 0.05 } },
                       { x: 0.58, y: 0.83, s: 0.055, face: -0.4, on: 2, flip: true, phase: 1.1, tall: { hide: true } },
                       { x: 0.34, y: 0.9, s: 0.065, face: 0.2, on: 2, phase: 0.4, tall: { hide: true } },
                       { x: 0.5, y: 0.885, s: 0.062, face: -0.8, on: 2, flip: true, phase: 1.9, tall: { x: 0.9, y: 0.91, s: 0.048 } },
                       { x: 0.66, y: 0.865, s: 0.057, face: 0.5, on: 2, phase: 2.7, tall: { hide: true } }] },
    // page 2: the day hill at dusk, the boy shouting to an empty hill (the village first shows on page 3)
    dusk:    { layers: ['hillBack', 'hillMid', 'hillFront'], dust: 0.6, swing: 1.7, dim: 0.3,
               boy: { x: 0.25, y: 0.97, s: 0.5, face: BACK, on: 2, shout: true },
               sheep: [{ x: 0.43, y: 0.86, s: 0.06, face: 0.9, on: 2, tall: { x: 0.62, y: 0.85, s: 0.05 } },
                       { x: 0.58, y: 0.83, s: 0.055, face: -0.4, on: 2, flip: true, phase: 1.1, tall: { hide: true } },
                       { x: 0.34, y: 0.9, s: 0.065, face: 0.2, on: 2, phase: 0.4, tall: { hide: true } },
                       { x: 0.5, y: 0.885, s: 0.062, face: -0.8, on: 2, flip: true, phase: 1.9, tall: { x: 0.9, y: 0.91, s: 0.048 } },
                       { x: 0.66, y: 0.865, s: 0.057, face: 0.5, on: 2, phase: 2.7, tall: { hide: true } }] },
    // page 3: the coda's hillside of mounds, the boy up on the near one. Each cry brings villagers
    // running in from the sides (cry: timed from the cry, as many as that cry brings, at its pace)
    cry:     { layers: ['moundsBack', 'moundsMid', 'moundsFront'], dust: 0.5, swing: 1.4, cry: true,
               boy: { ...BOYS[0] },
               farmer: criers('farmer'), woman: criers('woman'), miller: criers('miller') },
    // the hills behind, the square and its houses, the well and the near cobbles
    // page 4: supper in the square (the old plates, villageBack/Mid/Front, are still in the manifest)
    village: { layers: ['supperBack', 'supperMid', 'supperFront'], dust: 0.7, swing: 2.2,
               // standing about the empty square (a phone shows the middle of it: two of them)
               woman:  [{ x: 0.2, y: 0.83, s: 0.3, face: 0.8, on: 2, phase: 1.7, skin: 'b', tall: { hide: true } },
                        { x: 0.43, y: 0.86, s: 0.33, face: -0.3, on: 2, phase: 0.4, tall: { x: 0.45 } }],
               farmer: [{ x: 0.31, y: 0.94, s: 0.4, face: 0.5, on: 2, skin: 'b', tall: { hide: true } },
                        { x: 0.68, y: 0.84, s: 0.32, face: -0.9, on: 2, phase: 1.3, skin: 'c', tall: { x: 0.67 } }],
               miller: [{ x: 0.55, y: 0.96, s: 0.42, face: -0.6, on: 2, phase: 0.9, skin: 'c', tall: { hide: true } },
                        { x: 0.82, y: 0.98, s: 0.44, face: -1.0, on: 2, phase: 2.1, skin: 'b', tall: { hide: true } }] },
    // the storm sky, the mountain, then the trees and the meadow they stand on in one layer;
    // the wolf stands in the clearing between the trunks, so he's drawn over that last layer
    forest:  { layers: ['forestBack', 'forestMid', 'forestFront'], dust: 0.5, swing: 2.2,
               wolf: { x: 0.5, y: 0.8, s: 0.28, face: 0.15, on: 2 } },
    // layered: the painting cut into depths (sky, the plain, the near grass) that slide apart
    // as the view swings; on: the layer a character stands on, drawn before the nearer ones
    night:   { layers: ['nightBack', 'nightMid', 'nightFront'], dust: 0.4, swing: 2.6,
               // (turned less than a profile, his head held nearly still: seen from the side with the
               // head turned on round, his muzzle flattens and the brow hides the eye)
               // (swing: how much of the view's turn he takes up, so the far left never brings him side-on)
               wolf: { x: 0.8, y: 0.92, s: 0.31, face: -0.4, on: 2, headTurn: 0.35, swing: 0.3 },
               // in the lit grass in front of the houses, the near grass over their legs
               // (a phone shows only the right of the painting: one sheep, by the nearest house)
               sheep: [{ x: 0.5, y: 0.775, s: 0.05, face: 0.9, on: 1, tall: { x: 0.75, y: 0.81, s: 0.045 } },
                       { x: 0.62, y: 0.79, s: 0.055, face: -0.5, on: 1, flip: true, phase: 0.9, tall: { hide: true } }] },
    moral:   { layers: ['hillBack', 'hillMid', 'hillFront'], dust: 0.5, dim: 0.5, swing: 1.7,   // the flock gone
               boy: { x: 0.28, y: 0.97, s: 0.42, face: BACK, on: 2 } },
    // the coda: a hillside of stone mounds, the boy and his three friends each up on one, crying
    // out toward us; the village comes running in from both sides and lines up along the bottom, backs
    // to us, looking up at them. The friends are the boy's own model in other colours (skin)
    friends: { layers: ['moundsBack', 'moundsMid', 'moundsFront'], dust: 0.6, swing: 1.4,
               boy: BOYS,
               farmer: crowd('farmer', true), woman: crowd('woman', true), miller: crowd('miller', true),
               sheep: [{ x: 0.6, y: 0.63, s: 0.05, face: -0.4, on: 1, flip: true, phase: 1.1 }, { x: 0.2, y: 0.7, s: 0.045, face: 0.7, on: 1, phase: 0.3, tall: { hide: true } }] },
    // the same, later: the flocks gone, a bigger crowd standing by
    crowds:  { layers: ['moundsBack', 'moundsMid', 'moundsFront'], dust: 0.5, swing: 1.4, dim: 0.3,
               boy: BOYS,
               farmer: crowd('farmer'), woman: crowd('woman'), miller: crowd('miller') },
};

const DEPTH = { hillBack: 0.4, stumpBack: 0.4, cryBack: 0.4, villageBack: 0.4, forestBack: 0.4, nightBack: 0.35,
                nightMid: 0.6, nightFront: 1.1,
                hillMid: 0.6, hillFront: 1.1, stumpMid: 0.6, stumpFront: 1.1, cryMid: 0.9,
                villageMid: 0.6, villageFront: 1.1, forestMid: 0.6, forestFront: 1.0,
                climbBack: 0.4, climbMid: 0.6, climbFront: 1.1, supperBack: 0.2, supperMid: 0.5, supperFront: 1.0,
                moundsBack: 0.3, moundsMid: 0.6, moundsFront: 1.1 };

// The cries on page 3: each sends the villagers up the steps, fewer and slower every time,
// until no one comes (half the old numbers, 9/6/3, to keep the page quick). n: how many come; gap: seconds between one setting out and the next;
// pace: seconds each takes to climb. PLACEHOLDER: the `came` lines aren't in the script
const ALARMS = [
    { n: 5, gap: 0.25, pace: 3.2, came: 'Up came the whole village, as fast as their legs would bear them.' },
    { n: 3, gap: 0.6, pace: 4.6, came: 'Up came the village again, though not so many, nor so quickly.' },
    { n: 2, gap: 1.4, pace: 7, came: 'A few came, slowly, grumbling as they climbed.' },
    { n: 0, gap: 0, pace: 0, came: 'No one came at all.' },
];

const PAL = { night: '#0c1a1f' };

// ── Canvas ──────────────────────────────────────────────────────────────────

const canvas = document.getElementById('aiCanvas');
const ctx = canvas.getContext('2d');
const PAD = 0.05;                       // layer overscan for parallax, each side
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
if (new URLSearchParams(location.search).has('og')) document.documentElement.classList.add('og');
let W = 0, H = 0, LW = 0, LH = 0, DPR = 1, LDPR = 1;

function resize() {
    W = innerWidth; H = innerHeight;
    DPR = Math.min(devicePixelRatio || 1, 2);
    LDPR = Math.min(DPR, 1.5);
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    LW = W * (1 + PAD * 2);
    LH = H * (1 + PAD * 2);
    layerCache.clear();
    grain = makeGrain();
}

const TAU = Math.PI * 2;

/** a soft radial light (or shadow, with 'multiply') */
function light(c, x, y, r, color, a = 1, op = 'screen') {
    c.save();
    c.globalCompositeOperation = op;
    c.globalAlpha *= a;
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, color.replace(/[\d.]+\)$/, '0)'));
    c.fillStyle = g;
    c.fillRect(x - r, y - r, r * 2, r * 2);
    c.restore();
}

// Placeholder for a layer whose art hasn't loaded: dusk sky over a dark hill
function paintPlaceholder(c, w, h) {
    // one flat colour, the palette's darker brown (--umber-deep), until the painting arrives
    c.fillStyle = '#371700'; c.fillRect(0, 0, w, h);
}

// ── Art ─────────────────────────────────────────────────────────────────────

const ART = new Map();      // layer name → HTMLImageElement
const ART_AT = new Map();   // layer name → when its painting arrived: it fades in from then
const ARTFADE = 900;
// The fade moves by frames drawn, not by the clock: a slow frame while the art decodes holds
// the fade where it is instead of skipping it ahead. Art that arrived long before it is first drawn shows at once.
const ART_K = new Map();
const artIn = (name) => {
    const at = ART_AT.get(name);
    if (at === undefined) return 1;
    const now = performance.now();
    let p = ART_K.get(name);
    if (!p) ART_K.set(name, p = { k: now - at > 4000 ? 1 : 0, at: now });
    p.k = Math.min(1, p.k + Math.min(34, now - p.at) / ARTFADE); p.at = now;
    return p.k * p.k * (3 - 2 * p.k);
};
// a trimmed layer (manifest crop: [x, y, full width, full height]) keeps its place in the full frame
// (img.sc: a phone's smaller copy is 1/sc the size of the painting the crop was measured on)
const fullSize = (img) => img.crop ? [img.crop[2], img.crop[3]] : [img.width * img.sc, img.height * img.sc];
function drawArt(c, img, f) {
    if (!img.crop) return c.drawImage(img, f.x, f.y, f.w, f.h);
    const k = f.w / img.crop[2];
    c.drawImage(img, f.x + img.crop[0] * k, f.y + img.crop[1] * k, img.width * img.sc * k, img.height * img.sc * k);
}
// the placeholder under a painting still on its way, small and kept
const ghosts = new Map();
function ghost(name) {
    let g = ghosts.get(name);
    if (!g) { g = document.createElement('canvas'); g.width = g.height = 64; paintPlaceholder(g.getContext('2d'), 64, 64, name); ghosts.set(name, g); }
    return g;
}
let artFocus = {};
const SCENE_LIGHT = {};     // layer name → light sampled from the painting

// The light on the models, sampled from each backdrop (as in Chapter I): sky
// and ground for the ambient, the brightest patch for the key, the coolest for the rim.
function sampleLight(img) {
    const w = 48, h = 27, c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, 0, w, h);
    const d = g.getImageData(0, 0, w, h).data, px = [];
    for (let i = 0; i < d.length; i += 4) px.push([d[i] / 255, d[i + 1] / 255, d[i + 2] / 255, (i / 4 / w | 0) / h]);
    const avg = (list) => list.reduce((a, p) => [a[0] + p[0], a[1] + p[1], a[2] + p[2]], [0, 0, 0]).map((v) => v / Math.max(1, list.length));
    const lum = (p) => 0.2126 * p[0] + 0.7152 * p[1] + 0.0722 * p[2];
    const norm = (c, top) => { const m = Math.max(...c, 1e-3); return c.map((v) => Math.min(1, v / m * top)); };
    const top = (key, frac) => [...px].sort((a, b) => key(b) - key(a)).slice(0, Math.max(1, px.length * frac | 0));
    return {
        key: norm(avg(top(lum, 0.06)), 1),
        sky: norm(avg(px.filter((p) => p[3] < 0.5)), 0.85),
        ground: norm(avg(px.filter((p) => p[3] >= 0.5)), 0.3),
        rim: norm(avg(top((p) => p[2] - p[0], 0.15)), 0.8),
    };
}

async function loadArt() {
    try {
        const res = await fetch('art/ch2/manifest.json', { cache: 'no-cache' });
        if (!res.ok) return;
        const m = await res.json();
        artFocus = m.focus || {};
        // (the light is sampled ahead of time and kept in the manifest, by file and version: sampling here
        // meant decoding every painting on the main thread as it arrived; a file not listed is sampled as before)
        const light = m.light || {};
        const crop = m.crop || {};
        const small = window.__fablesSmall;   // set by preload.js on phones
        await Promise.all(Object.entries(m.layers || {}).map(([name, file]) => new Promise((done) => {
            const img = new Image();
            img.onload = () => { img.crop = crop[name]; img.sc = small ? small.scale : 1; ART.set(name, img); ART_AT.set(name, performance.now()); layerCache.delete(name); SCENE_LIGHT[name] = light[file] || sampleLight(img); done(); };
            img.onerror = done;
            img.src = 'art/ch2/' + (small ? small.dir : '') + file;
        })));
    } catch { /* no manifest: placeholders */ }
}

// ── Layer cache ─────────────────────────────────────────────────────────────

const layerCache = new Map();

// The far plates, softened as if the eye were on the near ground. The softening is in the
// files themselves (each drawn once sharp, then again blurred by this fraction of its full
// height, as this code used to do on every scene change: redo that if a plate is replaced;
// the sharp ones are in art/ch2/src/replaced/sharp-backs). Soft, they keep at half
// resolution: half the pixels to hold and draw.
const BLUR = { hillBack: 0.003, stumpBack: 0.003, cryBack: 0.002, villageBack: 0.003, forestBack: 0.003, nightBack: 0.002, climbBack: 0.002, supperBack: 0.003, moundsBack: 0.002 };

function layer(name) {
    let cv = layerCache.get(name);
    if (cv) return cv;
    const blur = ART.has(name) ? BLUR[name] || 0 : 0, res = LDPR * (blur ? 0.5 : 1);
    cv = document.createElement('canvas');
    cv.width = Math.round(LW * res);
    cv.height = Math.round(LH * res);
    const c = cv.getContext('2d');
    c.scale(res, res);
    if (ART.has(name)) {
        const f = artFit(name), img = ART.get(name), lift = (LIFT[name] || 0) * LH;
        // (a trimmed layer lifts only if it still reaches the bottom, full width)
        if (lift && (!img.crop || (!img.crop[0] && Math.abs(img.width * img.sc - img.crop[2]) <= (img.sc - 1) * 4 && Math.abs(img.crop[1] + img.height * img.sc - img.crop[3]) <= (img.sc - 1) * 4))) {
            // raised, with its bottom row drawn on down to the edge, so it still meets the ground
            f.y -= lift;
            c.drawImage(img, 0, img.height - 3, img.width, 3, f.x, f.y + f.h - 1, f.w, lift + 1);
        }
        drawArt(c, img, f);
    }
    else paintPlaceholder(c, LW, LH);
    // only keep the painting once it has loaded
    if (ART.has(name)) layerCache.set(name, cv);
    return cv;
}

/** Cover-fit, anchored to the bottom, shifted to keep its focus centred when cropped. */
function artFit(name) {
    const img = ART.get(name), [FW, FH] = fullSize(img);
    // most cover the layer; a WIDE one shows its whole width instead (both of the stump's bushes)
    const s = WIDE.has(name) ? LW / FW : Math.max(LW / FW, LH / FH);
    const w = FW * s, h = FH * s;
    const fx = artFocus[name] ?? 0.5;
    const x = Math.min(0, Math.max(LW - w, LW / 2 - fx * w));
    const drop = DROP[name];
    if (!drop) return { x, y: LH - h, w, h };
    // grown from its top edge, so what stands at drop.at comes down by drop.by (screen heights)
    const g = 1 + drop.by / drop.at, top = LH - h;
    return { x: x - (g - 1) * w * fx, y: top, w: w * g, h: h * g };
}

// Layers lowered in place: by, how far (a fraction of the screen's height) the ground
// line at at (a fraction of the image, from the top) comes down; the top stays put.
const DROP = {};

// Layers raised in place, by a fraction of the screen's height (the stump's near bushes)
const LIFT = { stumpFront: 0.08 };
const WIDE = new Set(['stumpFront']);

/** Where a character stands, as layer fractions: image fractions mapped through the fit. */
function place(name, spec, halfW = 0.2) {
    const back = SCENES[name].layers[0];
    if (!ART.has(back)) return spec;
    const f = artFit(back);
    // a narrow screen crops the art: keep the character in frame, still on its ground, even at
    // the far ends of its layer's slide (a near layer on a swinging scene slides much further)
    const S = SCENES[name], depth = DEPTH[S.layers[spec.on || 0]] ?? 0.4;
    const reach = S.swing ? S.swing + 0.7 : 1;
    const slide = PAD * depth * (0.85 * reach + (S.swing ? 0.45 * (S.swing - 1) : 0));
    const m = Math.max(PAD, slide) + 0.03 + halfW * spec.s * LH / LW;
    return { ...spec, x: Math.min(1 - m, Math.max(m, (f.x + spec.x * f.w) / LW)), y: (f.y + spec.y * f.h) / LH };
}

/** The scene's lamp as seen from one character: its direction and how strongly it reaches them. */
function lampFor(name, S, c, one) {
    if (!S.lamp || !ART.has(S.layers[0])) return null;
    const L = place(name, { ...S.lamp, s: 0 });
    // from the middle of the figure to the lamp, in screen heights (y up)
    const dx = (L.x - c.x) * LW / LH, dy = (c.y - c.s * 0.5) - L.y;
    const d = Math.hypot(dx, dy);
    const power = S.lamp.power / (1 + (d / S.lamp.reach) ** 2);
    // a mirrored figure sees its light mirrored too
    return { dir: [(c.flip ? -dx : dx), dy, one.lampZ ?? 0.15], colour: S.lamp.colour, power };
}

function keepLayers(...scenes) {
    const keep = new Set([...scenes, nextScene()].filter(Boolean).flatMap((s) => SCENES[s].layers));
    for (const k of layerCache.keys()) if (!keep.has(k)) layerCache.delete(k);
}
// The scene after this one has its layers built ahead of time, one in each idle moment, and
// kept: built on the frame the scene changes, they held that frame up (50 to 190 ms).
function nextScene() {
    for (let i = beat + 1; i < BEATS.length; i++) if (BEATS[i].scene !== scene) return BEATS[i].scene;
    return null;
}
const idle = window.requestIdleCallback ? (fn) => requestIdleCallback(fn, { timeout: 1500 }) : (fn) => setTimeout(fn, 250);
let warming = null;
function warm() {
    const s = nextScene();
    if (!s || s === warming) return;
    warming = s;
    const todo = [s].flatMap((s) => SCENES[s].layers).filter((n) => !layerCache.has(n));
    const step = () => {
        if (warming !== s) return;
        const n = todo.shift();
        if (!n) return;
        if (ART.has(n)) layer(n);
        idle(step);
    };
    idle(step);
}

let grain = null;
function makeGrain() {
    const g = document.createElement('canvas');
    g.width = g.height = 160;
    const c = g.getContext('2d');
    const d = c.createImageData(160, 160);
    for (let i = 0; i < d.data.length; i += 4) {
        const v = Math.random() * 255;
        d.data[i] = d.data[i + 1] = d.data[i + 2] = v;
        d.data[i + 3] = 255;
    }
    c.putImageData(d, 0, 0);
    return ctx.createPattern(g, 'repeat');
}

// ── Characters ──────────────────────────────────────────────────────────────

// The wolf's rig, measured from the model (height 1, feet at 0): his eyes, his
// head on its neck, and the tail curled round his feet, swung from its root
// behind the haunch. It moves as the fox does: the head drifts, the eyes
// follow the pointer and blink, the tail sways.
const WOLF_RIG = {
    eyes: [[0.162, 0.8, 0.3], [0.278, 0.799, 0.302]], eyeR: 0.014,
    neck: [0.6, 0.72, -0.05, 0.12], pivot: [0.17, 0.66, 0.12],
    tail: { pivot: [-0.36, 0.05, -0.26], cut: [-1, 0, -0.1], y: 0.11, r: [0.06, 0.24] },
    iris: { r: [0.014, 0.009], colour: [0.86, 0.6, 0.22] },
    scowl: 0.85,         // brows pressed down at the inner corners: an angry V
    habit: 'mammal',    // a slow drifting head, slow blinks (model3d.js HABITS)
};

// The ram (Meshy "Curly Horned Ram", turned square in its file): no skeleton, so its head
// drifts on its neck and it blinks, each of the flock on its own beat (model3d.js poses)
const RAM_RIG = {
    eyes: [[-0.2, 0.868, 0.434], [0.055, 0.868, 0.43]], eyeR: 0.024,
    neck: [0.62, 0.74, 0.16, 0.3], pivot: [-0.08, 0.76, 0.2],
    habit: 'mammal',
};

const MODELS = {
    // the shepherd boy (Meshy "Ragged Wanderer", low-poly, rigged in Meshy, playing its Look Around clip, or Shouting Angrily where he cries wolf;
    // colour baked from the textured high-poly): seen from behind, so no eye rig
    boy: createModel('art/ch2/boy.glb?v=9', { follow: 0.3, breath: 0, grade: [1.5, 0.9, 0.78], unlit: 0.55,
        // he stands at rest and, every few seconds, does one thing. On watch it is a clip made for
        // him with Meshy's text-to-motion ("Scan Horizon": a hand shading his eyes, peering into the
        // distance, turning along the horizon), cut in two, or the turn from the Look Around preset.
        // Where he cries wolf it is "Urgent Shout": beckoning them up the hill, then both arms swept
        // overhead and out wide; the clip keeps his feet down, so the hop is added here
        moves: { rest: ['LookAround', 0],
                 parts: { scan: ['Scan', 0.2, 3.9], scan2: ['Scan', 3.9, 7.3], turn: ['LookAround', 3.5, 5.7],
                          urgent: ['Urgent', 1.6, 4.1, { hop: [0.07, 2.6, 1.0, 2.25] }] },
                 sets: { idle: ['scan', 'scan2', 'turn'], shout: ['urgent'] },
                 gap: { idle: [1.5, 4.5], shout: [0.6, 1.6] } },
        reach: { x: 0.66, top: 1.32 },
        // his friends (the coda) are him again in other colours: his colour bake repainted by body
        // region (hair, cloak, trousers; art/ch2/src/skins), so one mesh, one rig and one set of clips
        skins: { red: 'art/ch2/boy-red.webp?v=2', fair: 'art/ch2/boy-fair.webp?v=2', dark: 'art/ch2/boy-dark.webp?v=2' } }),
    // the villagers (Midjourney T-pose sheets → Meshy, low-poly, rigged there; colour baked from the
    // textured high-poly): they run, then stand (drawScene turns one clip up and the other down)
    farmer: createModel('art/ch2/farmer.glb?v=2', { follow: 0, breath: 0, anim: ['Running', 'Idle'], grade: [1.05, 0.8, 0.7], unlit: 0.3,
        skins: { b: 'art/ch2/farmer-b.webp?v=2', c: 'art/ch2/farmer-c.webp?v=2' } }),
    woman: createModel('art/ch2/woman.glb?v=2', { follow: 0, breath: 0, anim: ['Running', 'Idle'], grade: [1.05, 0.8, 0.7], unlit: 0.3,
        skins: { b: 'art/ch2/woman-b.webp?v=2', c: 'art/ch2/woman-c.webp?v=2' } }),
    miller: createModel('art/ch2/miller.glb?v=2', { follow: 0, breath: 0, anim: ['Running', 'Idle'], grade: [1.05, 0.8, 0.7], unlit: 0.3,
        skins: { b: 'art/ch2/miller-b.webp?v=2', c: 'art/ch2/miller-c.webp?v=2' } }),
    wolf: createModel('art/ch2/wolf.glb?v=2', { follow: 0.2, breath: 0.012, rig: WOLF_RIG }),
    // the rams: one model, drawn as a small flock (see drawScene)
    // the stump's lantern: its glass glows (the emission map) and blooms like the jay's blue
    lantern: createModel('art/ch2/lantern.glb?v=2', { follow: 0, breath: 0, envAmt: 0.08, sheenAmt: 0.35, grade: [1.25, 0.9, 0.62] }),
    sheep: createModel('art/ch2/ram.glb?v=7', { follow: 0.1, breath: 0.006, rig: RAM_RIG, grade: [0.7, 0.71, 0.7], unlit: 0.12 }),
};

/** Draws a rendered model with its feet at the origin, height 1 (already scaled). */
function drawModel(img, b, flip) {
    // a soft shadow on the ground under it
    ctx.save();
    ctx.scale(1, 0.18);
    light(ctx, 0, 0, (b.x1 - b.x0) * 0.32, 'rgba(6,12,14,0.55)', 1, 'multiply');
    ctx.restore();
    if (flip) ctx.scale(-1, 1);
    ctx.drawImage(img, b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
}

// ── Particles: motes drifting up through the light (fireflies after dark) ──

const motes = [];
function seedParticles() {
    motes.length = 0;
    const n = reduceMotion ? 30 : 110;
    for (let i = 0; i < n; i++) motes.push({ x: Math.random(), y: Math.random(), r: 0.6 + Math.random() * 1.6, v: 0.004 + Math.random() * 0.01, p: Math.random() * TAU });
}
function drawParticles(dt, t, amount, ox, oy) {
    if (amount <= 0) return;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (const m of motes) {
        m.y -= m.v * dt * 0.4; m.x += Math.sin(t * 0.3 + m.p) * 0.0002;
        if (m.y < -0.02) { m.y = 1.02; m.x = Math.random(); }
        const a = amount * (0.2 + 0.35 * Math.sin(t * 0.8 + m.p) ** 2);
        ctx.fillStyle = `rgba(255,222,160,${a})`;
        ctx.beginPath(); ctx.arc(m.x * W + ox * 0.8, m.y * H + oy * 0.8, m.r, 0, TAU); ctx.fill();
    }
    ctx.restore();
}

// ── UI ──────────────────────────────────────────────────────────────────────

const $ = (id) => document.getElementById(id);
const lineEl = $('aiLine');
const numEl = $('aiNum');
const inkCtx = document.createElement('canvas').getContext('2d');
// Fell's old-style figures sit at different heights: centre the digit's ink in its ring
function centreInk(el) {
    if (!el.textContent) return;
    const cs = getComputedStyle(el);
    inkCtx.font = `${cs.fontSize} ${cs.fontFamily}`;
    inkCtx.textBaseline = 'middle';
    const m = inkCtx.measureText(el.textContent);
    el.style.transform = `translateY(${((m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2).toFixed(1)}px)`;
}
document.fonts.ready.then(() => centreInk(numEl));
const veil = $('aiVeil');
const progressEl = $('aiProgress').firstElementChild;
const nextBtn = $('aiNext');
const backBtn = $('aiBack');
const titleCard = $('aiTitle');
const moralCard = $('aiMoral');
const startBtn = $('aiStart');

// ── Sound (off by default) ──────────────────────────────────────────────────
// Chapter I's music bed, crossfaded into itself; a chime on each page; a bell.

const sound = (() => {
    const FADE = 5, AHEAD = 2;
    let ac = null, master = null, bed = null, on = false, off = 0, buf = null, next = 0;
    // the coda's bed: a dark, discordant take on the same music, run in step with it, silent until the coda
    let dbuf = null, light = null, dark = null, gloom = false;
    const curve = (up) => Float32Array.from({ length: 64 }, (_, i) => Math.sin((up ? i : 63 - i) / 63 * Math.PI / 2));
    // the dark pass's own gain, with the same fades as its light twin
    function twin(at, fadeIn) {
        const t = ac.createGain();
        t.gain.value = fadeIn ? 0 : 1;
        if (fadeIn) t.gain.setValueCurveAtTime(curve(true), at, FADE);
        t.gain.setValueCurveAtTime(curve(false), at + buf.duration - FADE, FADE);
        return t;
    }
    function pass(at, fadeIn) {
        const src = ac.createBufferSource(), g = ac.createGain();
        src.buffer = buf;
        g.gain.value = fadeIn ? 0 : 1;
        if (fadeIn) g.gain.setValueCurveAtTime(curve(true), at, FADE);
        g.gain.setValueCurveAtTime(curve(false), at + buf.duration - FADE, FADE);
        src.connect(g).connect(light);
        src.start(at); src.stop(at + buf.duration);
        if (dbuf) {
            const d = ac.createBufferSource();
            d.buffer = dbuf; d.connect(twin(at, fadeIn)).connect(dark);
            d.start(at); d.stop(at + buf.duration);
        }
        live = live.filter((p) => p.at + buf.duration > ac.currentTime);
        live.push({ at, fadeIn });
        next = at + buf.duration - FADE;
    }
    // The dark bed loads after the light one is playing, so it never holds up the music (or
    // Begin). When it lands it joins the passes already running, in step, part-way through.
    let live = [];
    function join() {
        const now = ac.currentTime + 0.05;
        for (const p of live) {
            const end = p.at + buf.duration, from = Math.max(now, p.at);
            if (from >= end - FADE) continue;          // nearly over: the next pass carries it
            const t = ac.createGain();
            if (p.fadeIn && from < p.at + FADE) {
                t.gain.setValueAtTime(Math.sin((from - p.at) / FADE * Math.PI / 2), from);
                t.gain.linearRampToValueAtTime(1, p.at + FADE);
            } else t.gain.value = 1;
            t.gain.setValueCurveAtTime(curve(false), end - FADE, FADE);
            const d = ac.createBufferSource();
            d.buffer = dbuf; d.connect(t).connect(dark);
            d.start(from, from - p.at); d.stop(end);
        }
    }
    function start() {
        ac = new AudioContext();
        master = ac.createGain(); master.gain.value = 0; master.connect(ac.destination);
        bed = ac.createGain(); bed.gain.value = 0.25; bed.connect(master);
        light = ac.createGain(); light.gain.value = gloom ? 0 : 1; light.connect(bed);
        dark = ac.createGain(); dark.gain.value = gloom ? 1 : 0; dark.connect(bed);
        const load = (url) => fetch(url).then(r => r.arrayBuffer()).then(a => ac.decodeAudioData(a));
        load('audio/fables-bed.mp3?v=1')
            .then(b => { buf = b; pass(ac.currentTime + 0.05, false); setInterval(() => { if (next - ac.currentTime < AHEAD) pass(next, true); }, 500); })
            .then(() => load('audio/fables-bed-dark.mp3?v=1'))
            .then(d => { dbuf = d; join(); })
            .catch(() => {});
    }
    function tone(freq, dur, vol, type = 'sine', at = 0) {
        if (!on) return;
        const o = ac.createOscillator(), g = ac.createGain(), t0 = ac.currentTime + at;
        o.type = type; o.frequency.value = freq;
        g.gain.setValueAtTime(0, t0);
        g.gain.linearRampToValueAtTime(vol, t0 + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        o.connect(g).connect(master); o.start(t0); o.stop(t0 + dur + 0.05);
    }
    // a soft tone with no strike: it swells up over its first half and fades over its second
    // and a short room behind it: the reverb's tail carries it on to about 0.66 s
    let room = null;
    function reverb() {
        if (room) return room;
        const len = Math.round(ac.sampleRate * 0.3), ir = ac.createBuffer(2, len, ac.sampleRate);
        for (let c = 0; c < 2; c++) {
            const d = ir.getChannelData(c);
            for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
        }
        const conv = ac.createConvolver(), wet = ac.createGain();
        conv.buffer = ir; wet.gain.value = 0.6;
        conv.connect(wet).connect(master);
        return (room = conv);
    }
    function swell(freq, dur, vol) {
        if (!on) return;
        const o = ac.createOscillator(), g = ac.createGain(), t0 = ac.currentTime;
        o.frequency.value = freq;
        g.gain.setValueCurveAtTime(Float32Array.from({ length: 64 }, (_, i) => vol * Math.sin(i / 63 * Math.PI) ** 2), t0, dur);
        o.connect(g);
        g.connect(master); g.connect(reverb());
        o.start(t0); o.stop(t0 + dur + 0.05);
    }
    // a tick: a few milliseconds of noise through a narrow band, like a dial's click
    function tick(freq, vol) {
        if (!on) return;
        const t0 = ac.currentTime, len = Math.round(ac.sampleRate * 0.03);
        const b = ac.createBuffer(1, len, ac.sampleRate), d = b.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 6);
        const src = ac.createBufferSource(), bp = ac.createBiquadFilter(), g = ac.createGain();
        src.buffer = b; bp.type = 'bandpass'; bp.frequency.value = freq; bp.Q.value = 4;
        g.gain.value = vol * 4.3;     // so vol is roughly the click's peak
        src.connect(bp).connect(g).connect(master); src.start(t0);
    }
    return {
        // the coda: crossfade to the dark bed over a couple of seconds, and back after
        dark(to) {
            gloom = to;
            if (!ac) return;
            const t = ac.currentTime;
            for (const [g, v] of [[light, to ? 0 : 1], [dark, to ? 1 : 0]]) { g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(v, t, 0.9); }
        },
        toggle() {
            if (!ac) start();
            on = !on;
            clearTimeout(off);
            if (on) ac.resume(); else off = setTimeout(() => ac.suspend(), 1500);
            master.gain.cancelScheduledValues(ac.currentTime);
            master.gain.setTargetAtTime(on ? 0.6 : 0, ac.currentTime, 0.3);
            return on;
        },
        chime() { swell(784, 0.44, 0.015); swell(1175, 0.36, 0.00875); },
        // a village bell: a struck partial series, three strokes
        bell() { for (let k = 0; k < 3; k++) for (const [f, v] of [[392, 0.05], [784, 0.03], [941, 0.02], [1568, 0.01]]) tone(f, 2.6, v, 'sine', k * 0.55); },
        // the scope: a quiet click for each cry, a softer, lower tick as it opens
        cry() { tick(2600, 0.02); },
        lens() { tick(1700, 0.013); },
    };
})();

// (Begin and Continue's underline on hover: underline.js, shared by every underlined button and link)

$('aiHome').addEventListener('click', () => { location.href = '/fables/'; });   // Fables in the header goes to the landing page

const soundBtn = $('aiSound');
const SOUND_OFF = 'aislop-sound-off';     // shared by every chapter
const soundOff = () => { try { return localStorage.getItem(SOUND_OFF) === '1'; } catch { return false; } };
soundBtn.addEventListener('click', () => {
    const on = sound.toggle();
    // remember a sound-off across chapters and visits; turning it back on forgets it
    try { on ? localStorage.removeItem(SOUND_OFF) : localStorage.setItem(SOUND_OFF, '1'); } catch {}
    soundBtn.setAttribute('aria-pressed', String(on));
    soundBtn.setAttribute('aria-label', on ? 'Sound off' : 'Sound on');
    soundBtn.querySelector('.label').textContent = on ? 'Sound on' : 'Sound off';
});

// ── The alarm (page 3) ──────────────────────────────────────────────────────

const alarmEl = $('wfAlarm'), cryEl = $('wfCry'), countEl = $('wfCount'), resultEl = $('wfResult');
const crowdEl = $('wfCrowd');
// the step through the alarms: one per alarm, the cry and what it really was, in a fresh glass
let step = 0;
let cryAt = -1e9;   // when the last cry went up (seconds): the villagers set out from it
let crying = 0;     // 1 → 0 after each cry: the boy's shout (the stage pulses)
const STEPS = ALARMS.length;


function showStep(sounds = true) {
    const a = ALARMS[step];
    countEl.textContent = `${step + 1} of ${ALARMS.length}`;
    resultEl.textContent = a.came;
    resultEl.classList.add('on');
    cryEl.classList.remove('shout'); void cryEl.offsetWidth; cryEl.classList.add('shout');
    // the villagers who came, each arriving a little after the last
    crowdEl.textContent = '';
    cryAt = performance.now() / 1000;
    if (sounds) { crying = 1; sound.cry(); MODELS.boy.move('urgent'); }
    nextBtn.classList.toggle('ready', step === STEPS - 1);
}

function resetAlarms() {
    step = 0;
}
resetAlarms();

function showAlarm(on) {
    alarmEl.hidden = !on;
    if (!on) return;
    showStep();
}

// ── Pages ───────────────────────────────────────────────────────────────────

let beat = -1;
let phase = 'read';
let more = false;
let scene = 'title', prevScene = null;
let fade = 1;
let sceneT = 0;
const MORAL = BEATS.findIndex((b) => b.card === 'moral');
const STORY = BEATS.filter((b, k) => !b.card && k < MORAL).length;    // the coda isn't counted

function setMore(on) {
    more = on;
    lineEl.classList.toggle('more', on);
}

function setPhase(p) {
    phase = p;
    document.body.classList.toggle('reading', p === 'read');
    const b = BEATS[beat];
    if (p === 'watch' && fade >= 1) sceneT = 0;
    const last = beat === MORAL - 1 || beat === BEATS.length - 1;    // the coda's last page goes back to the moral
    nextBtn.querySelector('span').firstChild.nodeValue = p === 'watch' && last ? 'The moral' : 'Continue';
    backBtn.disabled = beat <= 1 && p === 'read' && !more;
    if (!b.card && !b.coda) progressEl.style.width = `${((beat - 1) * 2 + (p === 'watch' ? 2 : more ? 1.5 : 1)) / (STORY * 2) * 100}%`;
    showAlarm(!!b.alarm && p === 'watch');
}

function show(i, startPhase = 'read') {
    i = Math.max(0, Math.min(BEATS.length - 1, i));
    if (i === beat) return;
    window.fablesTrack?.(BEATS, i, beat);      // analytics (/analytics.js): begin, pages, moral, coda
    const b = BEATS[i];
    const was = beat;
    beat = i;
    if (b.scene !== scene || was < 0) {
        prevScene = was < 0 ? null : scene;
        scene = b.scene;
        fade = was < 0 ? 1 : 0;
        sceneT = 0;
        keepLayers(scene, prevScene); warm();
    }
    document.body.classList.toggle('on-card', !!b.card);
    // (leaving a card, its contents stay as they are while it fades: hiding them at once shrank the card to a small empty box)
    if (b.card) { titleCard.hidden = b.card !== 'title'; moralCard.hidden = b.card !== 'moral'; }
    startBtn.querySelector('span').firstChild.nodeValue = b.card === 'moral' ? 'Read it again' : 'Begin';
    numEl.textContent = b.card || b.coda ? '' : String(i);
    document.body.classList.toggle('coda', !!b.coda);
    sound.dark(!!b.coda);
    // once the coda has been read, the moral card shows its third part, the caution
    if (b.coda) document.body.classList.add('coda-seen');
    centreInk(numEl);
    lineEl.innerHTML = (b.line || '') + (b.sub ? ` <span class="sub">${b.sub}</span>` : '');
    setMore(startPhase === 'watch' && !!b.sub);
    nextBtn.classList.remove('ready');
    setPhase(b.card ? 'watch' : startPhase);
    if (was >= 0) sound.chime();
}

// skip: the Continue button, which on page 3 leaves the cries and goes on (a click on the scene,
// or a key, is the next cry)
function advance(skip) {
    const b = BEATS[beat];
    if (b.card) return startBtn.click();
    if (phase === 'read' && b.sub && !more) { setMore(true); setPhase('read'); }
    else if (phase === 'read') { setPhase('watch'); sound.chime(); }
    else if (b.alarm && step < STEPS - 1 && skip !== true) { step++; showStep(); }
    else show(beat === BEATS.length - 1 ? MORAL : beat + 1);
}
function retreat() {
    const b = BEATS[beat];
    if (b.card) return;
    if (b.alarm && phase === 'watch' && step > 0) { step--; showStep(false); }
    else if (phase === 'watch') setPhase('read');
    else if (more && b.sub) { setMore(false); setPhase('read'); }
    else if (beat > 1) show(beat - 1, 'watch');
}

// the moral's round restart button: Read it again
$('aiRestart').addEventListener('click', () => startBtn.click());
$('aiCoda').addEventListener('click', () => show(MORAL + 1));
startBtn.addEventListener('click', () => {
    if (beat === 0 && !soundOff() && soundBtn.getAttribute('aria-pressed') !== 'true') soundBtn.click();
    if (BEATS[beat].card === 'moral') resetAlarms();
    show(1);
});
nextBtn.addEventListener('click', () => advance(true));
backBtn.addEventListener('click', retreat);
veil.addEventListener('click', () => advance());
// a click on the scene moves on too (through the alarms as well)
canvas.addEventListener('click', () => { if (!BEATS[beat].card) advance(); });
addEventListener('keydown', (e) => {
    if (aboutOpen) { if (e.key === 'Escape') closeAbout(); return; }
    if (e.target.closest('input, button, a')) return;
    if (e.key === 'ArrowRight' || e.key === 'Enter' || e.key === ' ') { e.preventDefault(); advance(); }
    if (e.key === 'ArrowLeft') retreat();
});

// ── About ───────────────────────────────────────────────────────────────────

const aboutEl = $('aiAbout'), aboutOpenBtn = $('aiAboutOpen');
let aboutOpen = false, aboutCovered = false;
function openAbout() {
    aboutOpen = true;
    aboutEl.hidden = false;
    document.body.classList.add('about');
    requestAnimationFrame(() => aboutEl.classList.add('open'));
    playRadical();
    setTimeout(() => { if (aboutOpen) aboutCovered = true; }, 650);
    aboutOpenBtn.setAttribute('aria-label', 'Close');
}
function closeAbout() {
    aboutOpen = false;
    aboutCovered = false;
    aboutEl.classList.remove('open');
    document.body.classList.remove('about');
    setTimeout(() => { if (!aboutOpen) { aboutEl.hidden = true; radical?.pause(); } }, 600);
    aboutOpenBtn.setAttribute('aria-label', 'About');
}
let radical = null, radicalLoading = false;
async function playRadical() {
    if (radical) { radical.goToAndPlay(0, true); return; }
    if (radicalLoading) return;
    radicalLoading = true;
    try {
        await import('https://cdn.jsdelivr.net/npm/lottie-web@5.12.2/build/player/lottie_light.min.js');
        radical = window.lottie.loadAnimation({
            container: $('aiRadical'), renderer: 'svg', loop: false, autoplay: aboutOpen,
            path: 'art/radical-logo.json?v=5',
            rendererSettings: { preserveAspectRatio: 'xMinYMid meet' },
        });
        radical.addEventListener('complete', () => radical.goToAndPlay(120, true));
        radical.addEventListener('DOMLoaded', () => radical.renderer.svgElement.setAttribute('viewBox', '191 271 1607 452'));
    } catch (e) { radicalLoading = false; }
}
// one button: About when the sheet is shut, Close when it is open, so it never moves or re-fades
aboutOpenBtn.addEventListener('click', () => (aboutOpen ? closeAbout() : openAbout()));
aboutEl.addEventListener('click', (e) => { if (!e.target.closest('a, button')) closeAbout(); });

// ── Pointer parallax ────────────────────────────────────────────────────────

let mx = 0, my = 0, px = 0, py = 0;
addEventListener('pointermove', (e) => {
    mx = (e.clientX / W) * 2 - 1;
    my = (e.clientY / H) * 2 - 1;
});
addEventListener('deviceorientation', (e) => {
    if (e.gamma == null) return;
    mx = Math.max(-1, Math.min(1, e.gamma / 25));
    my = Math.max(-1, Math.min(1, (e.beta - 40) / 25));
});

// ── Frame ───────────────────────────────────────────────────────────────────

const ease = (t) => 1 - Math.pow(1 - t, 3);

/** How much larger a layer is drawn so that, slid the furthest the swing turns it, its edges stay off screen. */
function overscan(depth, sw) {
    const reach = PAD * depth * 0.85 * sw;   // the slide each side, as a fraction of the screen
    return Math.max(0, (1 + 2 * reach) / (1 + 2 * PAD) - 1 - depth * 0.004);
}

function planeTransform(depth, zoom, sx = px, sy = py, grow = 0) {
    const ox = -sx * PAD * W * depth * 0.85;
    const oy = -sy * PAD * H * depth * 0.6;
    // grow: a layer that slides further is drawn larger, so its edges never show
    const z = zoom * (1 + depth * 0.004 + grow);
    return { z, x: W / 2 + ox - (LW / 2) * z, y: H / 2 + oy - (LH / 2) * z, ox, oy };
}

const CAST = ['lantern', 'sheep', 'wolf', 'farmer', 'woman', 'miller', 'boy'];
const RUNS = new Set(['farmer', 'woman', 'miller']);

function drawScene(name, alpha, t, st, scale = 1) {
    const S = SCENES[name];
    const zoom = (reduceMotion || S.still ? 1 : 1.045 - 0.045 * ease(Math.min(1, st / 14))) * scale;
    const back = S.layers[0];
    const main = name === scene;
    const lightOf = SCENE_LIGHT[back];
    // swing: the view turns further than the pointer alone moves it, and drifts slowly on its own
    const sw = S.swing || 1;
    // (pointer and drift together never turn it past the swing, so the overscan below always covers it)
    const sx = S.swing ? Math.max(-sw, Math.min(sw, px * sw + (reduceMotion ? 0 : Math.sin(t * 0.11) * 0.7))) : px;
    const sy = S.swing ? py * 1.2 : py;
    // everyone standing in the scene, each on a layer (the back one unless said)
    const cast = [];
    for (const who of CAST) {
        for (const one of [S[who]].flat()) if (one && MODELS[who].ready()) cast.push([who, one]);
    }
    // on each layer, whoever stands lower on the ground is nearer, so is drawn later, over the rest
    const feet = (one) => (H > W && one.tall?.y) || one.y;
    cast.sort((a, b) => feet(a[1]) - feet(b[1]));
    S.layers.forEach((ln, i) => {
        const depth = DEPTH[ln];
        const tr = planeTransform(depth, zoom, sx, sy, S.swing ? overscan(depth, sw) : 0);
        ctx.save();
        ctx.setTransform(DPR * tr.z, 0, 0, DPR * tr.z, DPR * tr.x, DPR * tr.y);
        ctx.globalAlpha = alpha;
        const k = ART.has(ln) ? artIn(ln) : 0;
        if (i === 0 && k < 1) ctx.drawImage(ghost(ln), 0, 0, LW, LH);
        if (k > 0) { ctx.globalAlpha = alpha * k; ctx.drawImage(layer(ln), 0, 0, LW, LH); ctx.globalAlpha = alpha; }
        const rendered = new Map();
        for (const [who, one] of cast) {
            if ((one.on || 0) !== i) continue;
            const m = MODELS[who];
            // the boy looks about the hill, and shouts where he cries wolf (shout: dusk, the cries, the coda)
            if (who === 'boy' && main) m.setMoves(one.shout ? 'shout' : 'idle');
            // tall: where a portrait screen puts him instead (under the alarm card, say)
            const spec = H > W && one.tall ? { ...one, ...one.tall } : one;
            if (spec.hide) continue;
            let c = place(name, spec, m.box.body ?? m.box.x1);
            // a runner: nowhere until he sets out, then from `from` to his place, then standing
            let running = false;
            if (one.from) {
                const a = S.cry ? ALARMS[step] : null;
                if (a && one.k >= a.n) continue;
                const [wait, len] = a ? [0.5 + one.k * a.gap, a.pace] : one.go;
                const p = ((S.cry ? t - cryAt : st) - wait) / len;
                if (p < 0) continue;
                running = p < 1;
                if (running) {
                    // (the far end of a climb passes more slowly on the screen than the near end)
                    const f = place(name, { ...spec, ...(spec.from || one.from) }, 0), e = S.cry ? 1 - (1 - p) ** 1.7 : p;
                    c = { ...c, x: f.x + (c.x - f.x) * e, y: f.y + (c.y - f.y) * e, s: f.s + (c.s - f.s) * e, face: c.x < f.x ? -1.9 : 1.9 };
                }
            }
            if (RUNS.has(who)) { m.setClip('Running', running); m.setClip('Idle', !running); }
            const b = m.box;
            // a flock shares one model: each member renders it with its own turn and its own
            // point in the clip, at one size (the largest), and is drawn straight away
            const n = rendered.get(who) ?? 0;
            rendered.set(who, n + 1);
            const big = Math.max(...[S[who]].flat().map((e) => Math.max(e.s, e.from?.s || 0)));
            const img = m.render(t, { face: c.face + (S.swing ? (sx - px) * 0.25 * (one.swing ?? 1) : 0), px, py, light: lightOf, dim: one.dim ?? (S.dim || 0), main,
                inst: one.inst ?? n, phase: one.phase || 0, skin: one.skin, look: RUNS.has(who) && !running ? 1 : 0, headTurn: one.headTurn, delay: one.delay, pace: one.pace, gap: one.gap, rest: one.rest, pixels: big * LH * tr.z * DPR * (b.y1 - b.y0), lamp: one.lit === false ? null : lampFor(name, S, c, one) });
            ctx.save();
            ctx.translate(c.x * LW, c.y * LH);
            ctx.scale(c.s * LH, c.s * LH);    // a fixed size: nothing pulses him on a cry
            ctx.globalAlpha *= m.shown;
            drawModel(img, b, !!c.flip);
            ctx.restore();
        }
        ctx.restore();
    });

    if (S.dim) {
        ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
        ctx.fillStyle = `rgba(6,12,14,${S.dim * alpha})`;
        ctx.fillRect(0, 0, W, H);
    }
}

let last = performance.now();

function frame(now) {
    if (aboutCovered) { last = now; requestAnimationFrame(frame); return; }
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const t = now / 1000;
    // the scene's clock holds while the line is being read, so what plays in it (a walk-in, the
    // push-in) starts when the text lifts and is never seen part-done behind the text, then restarted
    if (phase !== 'read' || BEATS[beat]?.card) sceneT += dt;
    const k = reduceMotion ? 0.2 : 0.045;
    px += (mx - px) * k;
    py += (my - py) * k;
    fade = Math.min(1, fade + dt / 0.6);
    crying *= 0.93;

    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.fillStyle = PAL.night;
    ctx.fillRect(0, 0, W, H);

    // page turn: the new scene rises underneath while the old one rushes out and fades
    if (prevScene && fade < 1 && !reduceMotion) {
        const e = 1 - (1 - fade) ** 5;
        drawScene(scene, 1, t, sceneT, 0.86 + 0.14 * e);
        drawScene(prevScene, 1 - e, t, sceneT + 14, 1 + 0.45 * e);
    } else {
        if (prevScene && fade < 1) drawScene(prevScene, 1, t, sceneT + 14);
        drawScene(scene, prevScene ? ease(fade) : 1, t, sceneT);
    }
    if (fade >= 1 && prevScene) { prevScene = null; keepLayers(scene); warming = null; warm(); }

    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    drawParticles(reduceMotion ? dt * 0.3 : dt, t, SCENES[scene].dust * ease(fade), -px * PAD * W, -py * PAD * H);

    // the boy's cry: a warm flash across the stage, fading
    if (crying > 0.02) {
        ctx.fillStyle = `rgba(255,214,150,${crying * 0.07})`;
        ctx.fillRect(0, 0, W, H);
    }

    if (grain) {
        ctx.save();
        ctx.globalAlpha = 0.05;
        ctx.globalCompositeOperation = 'overlay';
        ctx.translate((Math.random() * 160) | 0, (Math.random() * 160) | 0);
        ctx.fillStyle = grain;
        ctx.fillRect(-160, -160, W + 320, H + 320);
        ctx.restore();
    }
    requestAnimationFrame(frame);
}

addEventListener('resize', resize);
resize();
seedParticles();
loadArt();
show(0);
requestAnimationFrame(frame);

window.aislop = { show, SCENES, ART, SCENE_LIGHT, MODELS, place };
