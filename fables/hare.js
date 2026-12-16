/* AI-Slop's Fables — radical.graphics/fables/hare
   Chapter six: The Tortoise & the Hare.

   Aesop, as he told it: the hare boasts, naps under an oak, and the slow,
   steady tortoise wins. The dark turn: the next spring the hare brings an
   engine that never tires, never boasts and never stops to sleep.

   The same stage as Chapters IV and V: each painting cut by its depth map into a
   back, a middle and a front layer that slide apart as the view swings. Art is
   listed in art/ch6/manifest.json; prompts are in art/ch6/prompts.md. The
   script lives in https://claude.ai/artifact/8iZUT4xzS9Ab9SqN5E9hV6 (this chapter's own doc, the only set since
   14 Dec). BEATS below still follow the archived combined doc (C48Sip5KAx62QKQdaJYpii): not yet rebuilt. */

import { createModel } from './model3d.js?v=68';

// ── Story ───────────────────────────────────────────────────────────────────

const BEATS = [
    { card: 'title', scene: 'title' },
    {
        scene: 'meadow',
        line: 'The hare laughed at the tortoise’s small stature.',
        sub: 'The tortoise said quietly, “Then we shall race.”',
    },
    {
        scene: 'accept',
        line: 'The hare had no mind to run. He devised a clever machine to carry him, faster than any hare could run.',
        sub: '“I shall be home before you reach the first hill,” said he.',
    },
    {
        scene: 'road',
        line: 'The hare and his machine were off in an instant. The tortoise set out behind, step after step.',
        sub: 'At the first hill the contraption paused to update its firmware. The hare waited.',
    },
    {
        scene: 'oak',
        line: 'Under the oak another pause: the hare’s tokens had been all but spent; the machine would not go a yard before another purchase.',
        sub: 'The tortoise walked by the scene as the hare looked for a solution.',
    },
    {
        scene: 'finish',
        line: 'The tortoise crossed the line at dusk, slow and steady.',
        sub: 'The hare was still under the oak, waiting for his machine to resume.',
    },
    { card: 'moral', scene: 'moral' },
    // the dark turn: the next spring, the same starting line, and a machine that does not stop
    { coda: true, scene: 'line', line: 'Come spring, the hare was back with a newer machine; it never tired nor slept.', sub: 'It darted from the line while the hare had yet to board.' },
    { coda: true, scene: 'line2', line: 'The machine crossed the finish without the hare, and even then did not stop.', sub: 'It ran where it chose now, and the hare could only watch it go.' },
];

// Each scene's painting (art/ch4/manifest.json), cut by its depth map into a back
// (sky and far field), a middle (the ground they stand on) and a front (the nearest
// grass and flowers), which slide apart as the view swings, like Chapter II.
// dust is the drifting motes, snow turns them to falling snow, dim darkens the moral.
// Characters: x/y are fractions of the painting (feet on its ground), s is height
// as a fraction of the screen's height, face the model's turn (0 faces us, + turns
// it to its right on screen), on the layer it stands on (drawn before the nearer
// ones, so the front grass is over it), phase offsets one of several drawn from one
// model, tall where a phone's narrow crop puts it instead.
// The racer in the coda stands beside the hare, on the same plane.
// walk { to, speed } walks it from x to to (image widths a second), or with in, from off the
// left edge to where that share of it is still past it,
// then it stands; arm: false holds its arm still too (the frost: it has stopped).
// Each scene's planes, far to near, with how far each drifts with the pointer (the sky
// least, the near grass most).
const PLANES = Object.fromEntries(['dew', 'road', 'ribbon', 'start', 'open']
    .map((n) => [n, [['Back', 0.35], ['Mid', 0.6], ['Front', 1.1]]]));
// the oak in parts: the field and sky, the oak, the sleeping hare under it, the near grass
PLANES.shade = [['Field', 0.3], ['Oak', 0.6], ['Hare', 0.6], ['Front', 1.1]];
const L = (n) => PLANES[n].map(([p]) => n + p);
/** Chapter VI's palette: dewy morning meadow, soft green and pale sky: a soft-light wash over the stage; a scene may set its own grade (or null). */
const GRADE = { c: '#d4ecc8', a: 0.26 };

const SCENES = {
    // no characters on the title: the models load once the title is up (see preload.js)
    title:    { layers: L('open'), dust: 0.6, swing: 2 },
    // the meadow at morning, the beasts gathered: the hare boasting in the middle
    meadow:   { layers: L('open'), dust: 0.6, swing: 2,
              hare: { x: 0.5, y: 0.9, s: 0.32, face: -0.3, on: 2, tall: { x: 0.5, y: 0.92 } },
              tortoise: { x: 0.33, y: 0.92, s: 0.11, face: 0.9, on: 2, tall: { off: true } } },
    // the hare shows off the machine that will carry him; the tortoise looks on
    accept:   { layers: L('open'), dust: 0.6, swing: 2,
              tortoise: { x: 0.3, y: 0.92, s: 0.11, face: 0.8, on: 2, tall: { x: 0.3, y: 0.95, ph: 0.12 } },
              racer: { x: 0.52, y: 0.9, s: 0.32, face: -0.7, on: 2, fly: { from: 1.2, dur: 2.3, rise: 0.07, yaw: -1.55, roll: 0.5, past: 2.0 }, tall: { x: 0.55, y: 0.88, ph: 0.26 } } },
    // the machine stopped far down the road, the hare waiting beside it; the tortoise plodding
    road:     { layers: L('road'), dust: 0.6, swing: 2,
              racer: { x: 0.385, y: 0.6, s: 0.07, face: 2.4, on: 2, tall: { x: 0.39, ph: 0.07 } },
              tortoise: { x: 0.4, y: 0.86, s: 0.13, face: 2.6, on: 2, plod: { dist: 0.09 }, tall: { x: 0.42, y: 0.86, ph: 0.15 } } },
    // under the oak the machine has stopped again, the hare beside it (the painting's sleeping hare
    // is left out); the tortoise passing
    oak:      { layers: ['shadeField', 'shadeOak', 'shadeFront'], dust: 0.6, swing: 2,
              racer: { x: 0.56, y: 0.82, s: 0.3, face: -0.6, on: 1, tall: { x: 0.52, y: 0.82, ph: 0.26 } },
              tortoise: { x: 0.32, y: 0.9, s: 0.12, face: 1.45, on: 1, cross: { walk: 6, rest: 4 }, tall: { x: 0.55, y: 0.95, ph: 0.13 } } },
    // the finish: the tortoise over the line, alone
    finish:   { layers: L('start'), dust: 0.6, swing: 2,
              tortoise: { x: 0.46, y: 0.88, s: 0.13, face: 0.4, on: 2, plod: { dist: 0.035 }, tall: { x: 0.5, y: 0.9, ph: 0.15 } } },
    moral:    { layers: L('start'), dust: 0.4, dim: 0.5, swing: 2,
              tortoise: { x: 0.46, y: 0.88, s: 0.13, face: 0.4, on: 2, tall: { x: 0.5, y: 0.9, ph: 0.15 } } },
    // the next spring at the line: the hare, and beside him his engine, a hover racer
    line:     { layers: L('road'), dust: 0.5, swing: 2,
              rocket: { x: 0.64, y: 0.84, s: 0.3, face: -0.7, on: 2, dart: { delay: 1.4, dur: 1.5, to: [0.37, 0.2], face: -3.9 }, tall: { x: 0.6, y: 0.84, ph: 0.26 } },
              hare: { x: 0.56, y: 0.9, s: 0.22, face: -0.3, on: 2, tall: { x: 0.52, y: 0.9, ph: 0.2 } },
              tortoise: { x: 0.26, y: 0.92, s: 0.1, face: 0.9, on: 2, tall: { off: true } } },
    // the machine gone on alone, far down the road; the hare left watching it go
    line2:    { layers: L('road'), dust: 0.4, dim: 0.3, swing: 2,
              rocket: { x: 0.375, y: 0.6, s: 0.06, face: 2.4, on: 1, zip: true },
              hare: { x: 0.45, y: 0.89, s: 0.18, face: 2.6, on: 2, tall: { x: 0.42, y: 0.86, ph: 0.2 } } },
};


const DEPTH = Object.fromEntries(Object.entries(PLANES).flatMap(([n, ps]) => ps.map(([p, d]) => [n + p, d])));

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


function paintPlaceholder(c, w, h, name) {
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
const fullSize = (img) => img.crop ? [img.crop[2], img.crop[3]] : [img.width, img.height];
function drawArt(c, img, f) {
    if (!img.crop) return c.drawImage(img, f.x, f.y, f.w, f.h);
    const k = f.w / img.crop[2];
    c.drawImage(img, f.x + img.crop[0] * k, f.y + img.crop[1] * k, img.width * k, img.height * k);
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
        const res = await fetch('art/ch6/manifest.json', { cache: 'no-cache' });
        if (!res.ok) return;
        const m = await res.json();
        artFocus = m.focus || {};
        const crop = m.crop || {};
        await Promise.all(Object.entries(m.layers || {}).map(([name, file]) => new Promise((done) => {
            const img = new Image();
            img.onload = () => {
                img.crop = crop[name]; ART.set(name, img); ART_AT.set(name, performance.now()); layerCache.delete(name); SCENE_LIGHT[name] = sampleLight(img);
                done();
            };
            img.onerror = done;
            img.src = 'art/ch6/' + file;
        })));
    } catch { /* no manifest: placeholders */ }
}

// ── Layer cache ─────────────────────────────────────────────────────────────

const layerCache = new Map();

// The far plates, softened as if the eye were on the near ground (blur as a fraction of
// the screen's height), as in Chapter II. Soft, they keep at half resolution.
const BLUR = {};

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
        const f = artFit(name), img = ART.get(name);
        drawArt(c, img, f);
        // blurred over the sharp copy, so its edges don't fade to nothing
        if (blur) { c.filter = `blur(${(blur * LH * res).toFixed(2)}px)`; drawArt(c, img, f); c.filter = 'none'; }
    }
    else paintPlaceholder(c, LW, LH, name);
    // only keep the painting once it has loaded
    if (ART.has(name)) layerCache.set(name, cv);
    return cv;
}

/** Cover-fit, anchored to the bottom, shifted to keep its focus centred when cropped. */
function artFit(name) {
    const img = ART.get(name), [FW, FH] = fullSize(img);
    const s = Math.max(LW / FW, LH / FH);
    const w = FW * s, h = FH * s;
    const fx = artFocus[name] ?? 0.5;
    const x = Math.min(0, Math.max(LW - w, LW / 2 - fx * w));
    return { x, y: LH - h, w, h };
}

/** Where a character stands, as layer fractions: image fractions mapped through the fit. */
function place(name, spec, halfW = 0.2) {
    const back = SCENES[name].layers[0];
    if (!ART.has(back)) return spec;
    const f = artFit(back);
    // a narrow screen crops the art: keep the character in frame, still on its ground
    const m = PAD + 0.03 + halfW * spec.s * LH / LW, x = (f.x + spec.x * f.w) / LW;
    // free: too big to keep in frame (the engine); it stands where it's put
    return { ...spec, x: spec.free ? x : Math.min(1 - m, Math.max(m, x)), y: (f.y + spec.y * f.h) / LH };
}

function keepLayers(...scenes) {
    const keep = new Set(scenes.filter(Boolean).flatMap((s) => SCENES[s].layers));
    for (const k of layerCache.keys()) if (!keep.has(k)) layerCache.delete(k);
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

// Measured from the models (height 1, feet at 0, facing +z; model3d.js rig): the head on its neck for
// the slow turn, and three "feelers": each ear, which flicks now and then, and the nose, which twitches.
// He wears goggles, so there is no blink (the eyes are given no size).
const EARS = (y, z) => [
    { root: [-0.045, y, z], lo: [-3, y, -3], hi: [-0.004, 3, 3], r: [0.02, 0.5], amp: [0.1, 0.08], speed: 0.8 },
    { root: [0.045, y, z], lo: [0.004, y, -3], hi: [3, 3, 3], r: [0.02, 0.5], amp: [0.1, 0.08], speed: 0.93 },
];
const HARE_RIG = {
    eyes: [[-0.05, 0.6, 0.22], [0.05, 0.6, 0.22]], eyeR: 0.0005,
    neck: [0.45, 0.52, -1, -0.9], pivot: [0, 0.5, 0.03], habit: 'mammal',
    feelers: [...EARS(0.73, -0.03),
        { root: [0, 0.52, 0.2], lo: [-0.04, 0.48, 0.19], hi: [0.04, 0.56, 1], r: [0.004, 0.04], amp: [0.05, 0.22], speed: 3.1 }],
};
// the pilot: the same, in the craft's units; the craft round him stays out of the head's turn
const PILOT_RIG = {
    eyes: [[-0.05, 0.63, 0.27], [0.05, 0.63, 0.27]], eyeR: 0.0005,
    neck: [0.52, 0.57, -1, -0.9], pivot: [0, 0.55, 0.1], habit: 'mammal',
    feelers: [...EARS(0.75, 0.05),
        { root: [0, 0.58, 0.27], lo: [-0.04, 0.54, 0.26], hi: [0.04, 0.62, 0.32], r: [0.004, 0.04], amp: [0.05, 0.22], speed: 3.1 }],   // (stops short of the windscreen)
    notHead: [{ lo: [-2, -1, 0.33], hi: [2, 0.64, 3] }, { lo: [-2, -1, -3], hi: [2, 0.64, -0.14] },
              { lo: [0.2, -1, -3], hi: [3, 0.64, 3] }, { lo: [-3, -1, -3], hi: [-0.2, 0.64, 3] }],
};

// the tortoise: his head turns on bones (the neck's two and the skull's, each its share), slowly, and
// his eyes close and open slowly; the shader only shuts the eyes (its own head turn is given no reach)
const TORTOISE_RIG = {
    eyes: [[-0.094, 0.804, 0.933], [0.094, 0.804, 0.933]], eyeR: 0.028,
    neck: [9, 9.1, 9, 9.1], pivot: [0, 0, 0], habit: 'tortoise',
    headBones: [['head', 0.5], ['neck2', 0.3], ['neck1', 0.2]],
};
// his walk covers this much ground a second, in his own heights (the clip's stride over its stance),
// so his feet don't slide; and how far along he is in each scene he walks in
const PACE = 0.167, PLOD = new Map();
let plodW = 0;
const ZIP = new Map();        // the loose machine's current pass, per scene

// All three are from one Meshy set (art/ch5/src/rocket-rabbit.blend, built by art/ch6/src/rocket-rabbit-build.py):
// the rabbits decimated, the ship and its boosters remeshed with their colour baked on; colour maps only, 512px.
const MODELS = {
    // the tortoise in his red headband (Meshy; rigged in Blender, source/ch6/src/tortoise): a skeleton with
    // two clips that play together, `walk` (2 s, on the spot: the scene moves him along, see plod) and
    // `neck` (12 s: out it comes, holds, draws in toward the shell, and back)
    tortoise: createModel('art/ch6/tortoise.glb?v=3', { follow: 0.1, breath: 0.004, anim: ['walk', 'neck'], rig: TORTOISE_RIG }),
    // the hare on foot, in his flying goggles
    hare: createModel('art/ch6/rabbit.glb?v=1', { follow: 0.25, breath: 0.012, rig: HARE_RIG }),
    // the machine that carries him, the hare at the stick; it floats, rising, falling and rocking a little (hover)
    racer: createModel('art/ch6/ship.glb?v=1', { follow: 0, breath: 0, hover: 0.12, rig: PILOT_RIG }),
    // the coda's newer machine: the same ship with rocket boosters, and nobody aboard
    rocket: createModel('art/ch6/ship-boost.glb?v=2', { follow: 0, breath: 0, hover: 0.12 }),
};

/** Draws a rendered model with its feet at the origin, height 1 (already scaled). */
function drawModel(img, b, aloft) {
    if (!aloft) {
        ctx.save();
        ctx.scale(1, 0.18);
        light(ctx, 0, 0, (b.x1 - b.x0) * 0.3, 'rgba(6,12,14,0.5)', 1, 'multiply');
        ctx.restore();
    }
    ctx.drawImage(img, b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
}

const PORTRAIT = 0.6;       // characters' size on a portrait screen
// on a portrait screen the cast is the subject: each one's height as a share of
// the screen (a character's ph, or its scene's tall.ph, overrides)
const PH = { tortoise: 0.22, hare: 0.36, racer: 0.3, rocket: 0.3 };
const phOf = (who, spec) => spec.ph ?? PH[who];

/** Everyone standing on one of a scene's layers, the nearer (lower) over the further. */
function drawCast(name, i, t, st, tr, main, turn) {
    const S = SCENES[name], lightOf = SCENE_LIGHT[S.layers[0]];
    const cast = [];
    for (const who of Object.keys(MODELS)) {
        if (!MODELS[who].ready()) continue;
        // tall.off: left out on a portrait screen, where the crop has no room for it
        [S[who]].flat().forEach((one, n) => one && (one.on || 0) === i && !(H > W && one.tall?.off) && cast.push([who, one, n]));
    }
    const feet = (one) => (H > W && one.tall?.y) || one.y;
    cast.sort((a, b) => feet(a[1]) - feet(b[1]));
    for (const [who, one, n] of cast) {
        const m = MODELS[who], b = m.box;
        // tall: where a phone's narrow crop puts it instead
        let spec = H > W && one.tall ? { ...one, ...one.tall } : one, walking = false;
        if (one.walk) {
            // walks from x toward to, then stands and keeps working its arm
            let to = one.walk.to;
            if (one.walk.in != null && ART.has(S.layers[0])) {
                // in: from just past the screen's left edge, walking right until only that share
                // of it is still past the edge, whatever the screen's width (half: its half-length,
                // in its own heights)
                const f = artFit(S.layers[0]), sz = one.s * (H > W ? PORTRAIT : 1) * LH, h = one.walk.half;
                const at = (px) => ((LW - W) / 2 + px * sz - f.x) / f.w;
                spec = { ...spec, x: at(-h - 0.05) };
                to = at(h - 2 * h * one.walk.in);
            }
            const d = to - spec.x, go = Math.min(Math.abs(d), (reduceMotion ? 0 : st) * one.walk.speed);
            walking = go < Math.abs(d);
            spec = { ...spec, x: spec.x + Math.sign(d) * go };
        }
        // plod: he walks to his place from that far short of it (dist, in art widths), at his clip's own
        // pace, then stands. On the wall clock, so he keeps coming while the page is read.
        let plod = null;
        if ((one.plod || one.cross) && ART.has(S.layers[0])) {
            let e = PLOD.get(name);
            if (!e || t - e.last > 0.5) PLOD.set(name, e = { t0: t });
            e.last = t;
            plod = { e };
        }
        let skidFace = 0, skidRoll = 0, fly = null;
        if (one.fly) {
            // fly: it comes in fast from wholly past the viewport's right edge (from: how far past, in its
            // own heights), a little high (rise), and brakes like a hovercraft thrown sideways: it swings
            // broadside (yaw) and banks (roll) as it slides past its place, then eases back and down.
            // Every curve comes to rest with no speed left, so nothing jolts as it arrives.
            const f = one.fly, k = reduceMotion || !main ? 1 : Math.min(1, castT / f.dur);
            const c1 = f.past, e = 1 + (c1 + 1) * (k - 1) ** 3 + c1 * (k - 1) ** 2;    // out, past its place, and back
            const s = Math.sin(Math.PI * k ** 1.5) ** 2;                               // the skid: up late, eased away
            const d = Math.max(0, (k - 0.5) / 0.5), drop = d * d * d * (d * (6 * d - 15) + 10);
            fly = { e, up: f.rise * (1 - drop), from: f.from };
            skidFace = f.yaw * s; skidRoll = f.roll * s;
        }
        // a phone's tall screen would make them huge against its narrow crop: smaller there
        if (H > W) spec = { ...spec, s: phOf(who, spec) ? phOf(who, spec) * H / LH : spec.s * PORTRAIT };
        if (plod && one.plod) {
            const v = PACE * spec.s * LH / artFit(S.layers[0]).w * Math.sin(spec.face);
            const left = reduceMotion ? 0 : Math.max(0, one.plod.dist - (t - plod.e.t0) * Math.abs(v));
            walking = left > 0;
            spec = { ...spec, x: spec.x - Math.sign(v) * left };
        }
        // cross: he walks right across the screen, over and over: from the middle off the right edge, in
        // again at once from the left. He walks for a few strides (walk, seconds), stops to look about
        // (rest), and goes on. Worked out on the screen, so a narrow one is simply a shorter road.
        let cross = null;
        if (plod && one.cross && !reduceMotion) {
            const { walk: on, rest } = one.cross, el = t - plod.e.t0, n = Math.floor(el / (on + rest)), ph = el - n * (on + rest);
            walking = ph < on;
            cross = (n * on + Math.min(ph, on)) * PACE * spec.s * LH * Math.abs(Math.sin(spec.face));     // px walked so far
        }
        if (who === 'tortoise' && main) { plodW += ((walking ? 1 : 0) - plodW) * 0.06; m.setClip('walk', plodW); }
        // dart: after a beat it turns and shoots away down the road, shrinking to nothing where the road
        // goes over the hill (to: x, y in the art), gathering speed all the way; then it is gone
        let aloft = false;
        if (one.dart) {
            if (!main) continue;      // (gone already as the page turns: it doesn't flash back to its place)
            const d = one.dart, k = reduceMotion ? 0 : Math.max(0, Math.min(1, (castT - d.delay) / d.dur));
            if (k >= 1) continue;
            aloft = k > 0.2;
            // (it covers ground sooner than it shrinks, so it is seen going up the road, not dwindling on the spot)
            const e = k * k, es = k ** 3.2, tn = Math.min(1, k / 0.45), te = tn * tn * (3 - 2 * tn);
            spec = { ...spec, x: spec.x + (d.to[0] - spec.x) * e, y: spec.y + (d.to[1] - spec.y) * e, s: spec.s * (0.012 / spec.s) ** es,
                     face: spec.face + (d.face - spec.face) * te, free: true };
        }
        // zip: the machine on the loose. It crosses the screen edge to edge, left to right, then right to
        // left, each pass at its own speed, height and distance, with its own wait before it: no pattern to it.
        let zip = null;
        if (one.zip) {
            if (reduceMotion) continue;
            let z = ZIP.get(name);
            if (!z || t - z.last > 0.5) ZIP.set(name, z = { dir: -1, t0: t + 0.8, dur: 0 });
            z.last = t;
            if (t > z.t0 + z.dur) {      // the next pass: the other way
                const near = Math.random();
                // (up in the sky, small; it shows again 3 to 5 seconds after the last pass began)
                Object.assign(z, { dir: -z.dir, t0: z.dur ? Math.max(t, z.t0 + 3 + Math.random() * 2) : t, dur: 1.7 + Math.random() * 0.6, sway: 4 + Math.random() * 4, ph: Math.random() * 6.3,
                                   y: 0.16 + Math.random() * 0.3, s: 0.05 + near * 0.06, tilt: (Math.random() - 0.5) * 0.24 });
            }
            if (t < z.t0) continue;
            zip = z; aloft = true;
            spec = { ...spec, y: z.y, s: z.s * (H > W ? PORTRAIT : 1), face: z.dir * 1.45, free: true };
        }
        const c = place(name, spec, b.x1);
        if (zip) {
            const hw = b.x1 * spec.s * LH, k = (t - zip.t0) / zip.dur;
            c.x = ((LW - W) / 2 + (zip.dir > 0 ? -hw + k * (W + 2 * hw) : W + hw - k * (W + 2 * hw))) / LW;
            skidRoll = zip.tilt * 0.4 + Math.sin(k * zip.sway * 0.7 + zip.ph + 1) * 0.05;      // (a little nose up and down)
        }
        if (cross != null) {
            const hw = Math.min(b.x1, 1.1) * spec.s * LH, track = W + 2 * hw;      // (his half-length, nose to tail: no wait off-screen)
            c.x = ((LW - W) / 2 - hw + (W / 2 + hw + cross) % track) / LW;
        } else if (one.cross) c.x = 0.5;
        if (fly) {
            // (after place: the fly-in is worked out on the screen, from where it will come to rest)
            const x0 = ((LW + W) / 2 + fly.from * spec.s * LH) / LW;
            c.x = x0 + (c.x - x0) * fly.e; c.y -= fly.up;
        }
        const big = Math.max(spec.s, ...[S[who]].flat().map((e) => e.s * (H > W ? PORTRAIT : 1)));
        const img = m.render(t, { key: name, face: c.face + turn + skidFace, px, py, light: lightOf, dim: S.dim || 0, main, snap: !!zip, bank: zip ? Math.sin((t - zip.t0) / zip.dur * zip.sway + zip.ph) * 0.5 : 0,     // it rolls: one wing tip drops, then the other
            
            inst: n, phase: one.phase || 0, pixels: Math.min(2400, big * LH * tr.z * DPR * (b.y1 - b.y0)) });
        ctx.save();
        ctx.translate(c.x * LW, c.y * LH);
        if (skidRoll) { ctx.translate(0, -0.4 * c.s * LH); ctx.rotate(skidRoll); ctx.translate(0, 0.4 * c.s * LH); }    // banked about its middle
        ctx.scale(c.s * LH, c.s * LH);
        ctx.globalAlpha *= m.shown;
        drawModel(img, b, aloft);      // (no shadow on the ground under something up in the sky)
        ctx.restore();
    }
}

// ── Particles: motes drifting up through the light (snow, in winter) ────────

const motes = [];
function seedParticles() {
    motes.length = 0;
    const n = reduceMotion ? 30 : 110;
    for (let i = 0; i < n; i++) motes.push({ x: Math.random(), y: Math.random(), r: 0.6 + Math.random() * 1.6, v: 0.004 + Math.random() * 0.01, p: Math.random() * TAU });
}
function drawParticles(dt, t, amount, ox, oy, snow) {
    if (amount <= 0) return;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (const m of motes) {
        // motes rise through the summer light; snow falls, faster and drifting
        if (snow) { m.y += m.v * dt * 3; m.x += Math.sin(t * 0.6 + m.p) * 0.0006; }
        else { m.y -= m.v * dt * 0.4; m.x += Math.sin(t * 0.3 + m.p) * 0.0002; }
        if (m.y < -0.02) { m.y = 1.02; m.x = Math.random(); }
        if (m.y > 1.02) { m.y = -0.02; m.x = Math.random(); }
        const a = amount * (snow ? 0.55 : 0.2 + 0.35 * Math.sin(t * 0.8 + m.p) ** 2);
        ctx.fillStyle = snow ? `rgba(235,242,245,${a})` : `rgba(255,222,160,${a})`;
        ctx.beginPath(); ctx.arc(m.x * W + ox * 0.8, m.y * H + oy * 0.8, m.r * (snow ? 1.3 : 1), 0, TAU); ctx.fill();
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
// Chapter I's music bed, crossfaded into itself; a chime on each page; a note per feather.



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
        next = at + buf.duration - FADE;
    }
    function start() {
        ac = new AudioContext();
        master = ac.createGain(); master.gain.value = 0; master.connect(ac.destination);
        bed = ac.createGain(); bed.gain.value = 0.25; bed.connect(master);
        light = ac.createGain(); light.gain.value = gloom ? 0 : 1; light.connect(bed);
        dark = ac.createGain(); dark.gain.value = gloom ? 1 : 0; dark.connect(bed);
        const load = (url) => fetch(url).then(r => r.arrayBuffer()).then(a => ac.decodeAudioData(a));
        Promise.all([load('audio/fables-bed.mp3?v=1'), load('audio/fables-bed-dark.mp3?v=1').catch(() => null)])
            .then(([b, d]) => { dbuf = d; return b; })
            .then(b => { buf = b; pass(ac.currentTime + 0.05, false); setInterval(() => { if (next - ac.currentTime < AHEAD) pass(next, true); }, 500); })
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
        // the frost: a low, open fifth
        frost() { tone(196, 3.4, 0.03); tone(294, 3.0, 0.016, 'sine', 0.1); },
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

// ── Pages ───────────────────────────────────────────────────────────────────

let beat = -1;
let phase = 'read';
let more = 0;            // how many of the page's later sentences are showing
/** A page's later sentences: sub is one, or a list that arrives one per Continue. */
const subs = (b) => (!b.sub ? [] : Array.isArray(b.sub) ? b.sub : [b.sub]);
let scene = 'title', prevScene = null;
// prevT: the old scene's clock when the page turned, so it leaves from where it was (no snap);
// samePic: the new page is the same painting (a coda's second page), so it doesn't turn
let prevT = 0, samePic = false;
let fade = 1;
let sceneT = 0;
let castT = 0;      // seconds this page has been watched (a fly-in runs on it): unlike sceneT it starts afresh on every page
const MORAL = BEATS.findIndex((b) => b.card === 'moral');
const STORY = BEATS.filter((b, k) => !b.card && k < MORAL).length;    // the coda isn't counted

function setMore(n) {
    more = n === true ? subs(BEATS[beat]).length : n === false ? 0 : n;
    lineEl.classList.toggle('more', more > 0);
    lineEl.querySelectorAll('.sub').forEach((el, k) => el.classList.toggle('on', k < more));
}

function setPhase(p) {
    phase = p;
    document.body.classList.toggle('reading', p === 'read');
    const b = BEATS[beat];
    // the clock stands still while the page is read, so the push-in starts as the veil lifts
    // (no jump behind it); the same painting runs on from where it was
    if (p === 'watch' && fade >= 1 && !samePic) sceneT = 0;
    if (p === 'watch') castT = 0;
    const last = beat === MORAL - 1 || beat === BEATS.length - 1;    // the coda's last page goes back to the moral
    nextBtn.querySelector('span').firstChild.nodeValue = p === 'watch' && last ? 'The moral' : 'Continue';
    backBtn.disabled = beat <= 1 && p === 'read' && !more;
    const n = subs(b).length;
    if (!b.card && !b.coda) progressEl.style.width = `${((beat - 1) * 2 + (p === 'watch' ? 2 : 1 + (n ? more / n : 0) * 0.5)) / (STORY * 2) * 100}%`;
}

function show(i, startPhase = 'read') {
    i = Math.max(0, Math.min(BEATS.length - 1, i));
    if (i === beat) return;
    window.fablesTrack?.(BEATS, i, beat);      // analytics (/analytics.js): begin, pages, moral, coda
    const b = BEATS[i];
    const was = beat;
    beat = i;
    castT = 0;      // a fly-in waits off the screen while the page is read, and starts as the veil lifts
    if (b.scene !== scene || was < 0) {
        samePic = was >= 0 && SCENES[b.scene].layers[0] === SCENES[scene].layers[0];
        prevT = sceneT;
        prevScene = was < 0 ? null : scene;
        scene = b.scene;
        fade = was < 0 ? 1 : 0;
        if (!samePic) sceneT = 0;
        keepLayers(scene, prevScene);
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
    lineEl.innerHTML = (b.line || '') + subs(b).map((t) => ` <span class="sub">${t}</span>`).join('');
    setMore(startPhase === 'watch' && !!b.sub);
    nextBtn.classList.remove('ready');
    setPhase(b.card ? 'watch' : startPhase);
    
    if (was >= 0) sound.chime();
}

function advance() {
    const b = BEATS[beat];
    if (b.card) return startBtn.click();
    if (phase === 'read' && more < subs(b).length) { setMore(more + 1); setPhase('read'); }
    else if (phase === 'read') { setPhase('watch'); sound.chime(); }
    else show(beat === BEATS.length - 1 ? MORAL : beat + 1);
}
function retreat() {
    const b = BEATS[beat];
    if (b.card) return;
    if (phase === 'watch') setPhase('read');
    else if (more > 0) { setMore(more - 1); setPhase('read'); }
    else if (beat > 1) show(beat - 1, 'watch');
}

// the moral's round restart button: Read it again
$('aiRestart').addEventListener('click', () => startBtn.click());
$('aiCoda').addEventListener('click', () => show(MORAL + 1));
startBtn.addEventListener('click', () => {
    if (beat === 0 && !soundOff() && soundBtn.getAttribute('aria-pressed') !== 'true') soundBtn.click();
    show(1);
});
nextBtn.addEventListener('click', advance);
backBtn.addEventListener('click', retreat);
veil.addEventListener('click', advance);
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

function drawScene(name, alpha, t, st, scale = 1) {
    const S = SCENES[name];
    const zoom = (reduceMotion ? 1 : 1.045 - 0.045 * ease(Math.min(1, st / 14))) * scale;
    // swing: the view turns further than the pointer alone moves it, and drifts slowly on its own
    // (pointer and drift together never pass the swing, so the overscan always covers it)
    const sw = S.swing || 1;
    const sx = Math.max(-sw, Math.min(sw, px * sw + (reduceMotion ? 0 : Math.sin(t * 0.11) * 0.7)));
    const sy = py * 1.2;
    S.layers.forEach((ln, i) => {
        const depth = DEPTH[ln];
        const tr = planeTransform(depth, zoom, sx, sy, overscan(depth, sw));
        ctx.save();
        ctx.setTransform(DPR * tr.z, 0, 0, DPR * tr.z, DPR * tr.x, DPR * tr.y);
        ctx.globalAlpha = alpha;
        const k = ART.has(ln) ? artIn(ln) : 0;
        if (i === 0 && k < 1) ctx.drawImage(ghost(ln), 0, 0, LW, LH);
        if (k > 0) { ctx.globalAlpha = alpha * k; ctx.drawImage(layer(ln), 0, 0, LW, LH); ctx.globalAlpha = alpha; }
        drawCast(name, i, t, st, tr, name === scene, (sx - px) * 0.25);
        ctx.restore();
    });
    if (S.dim) {
        ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
        ctx.fillStyle = `rgba(6,12,14,${S.dim * alpha})`;
        ctx.fillRect(0, 0, W, H);
    }
    // the chapter's colour grade over the whole stage, painting and cast alike
    const G = S.grade !== undefined ? S.grade : GRADE;
    if (G) {
        ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
        ctx.globalCompositeOperation = G.op || 'soft-light';
        ctx.globalAlpha = G.a * alpha;
        ctx.fillStyle = G.c;
        ctx.fillRect(0, 0, W, H);
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
    }
}

let last = performance.now();

function frame(now) {
    if (aboutCovered) { last = now; requestAnimationFrame(frame); return; }
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const t = now / 1000;
    if (phase !== 'read' || BEATS[beat]?.card) { sceneT += dt; castT += dt; }
    const k = reduceMotion ? 0.2 : 0.045;
    px += (mx - px) * k;
    py += (my - py) * k;
    fade = Math.min(1, fade + dt / 0.6);

    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.fillStyle = PAL.night;
    ctx.fillRect(0, 0, W, H);

    // page turn: the new scene rises underneath while the old one rushes out and fades
    if (prevScene && fade < 1 && !reduceMotion && !samePic) {
        const e = 1 - (1 - fade) ** 5;
        drawScene(scene, 1, t, sceneT, 0.86 + 0.14 * e);
        drawScene(prevScene, 1 - e, t, prevT + sceneT, 1 + 0.45 * e);
    } else {
        if (prevScene && fade < 1) drawScene(prevScene, 1, t, samePic ? sceneT : prevT + sceneT);
        drawScene(scene, prevScene ? ease(fade) : 1, t, sceneT);
    }
    if (fade >= 1 && prevScene) { prevScene = null; keepLayers(scene); }

    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    const S = SCENES[scene];
    drawParticles(reduceMotion ? dt * 0.3 : dt, t, S.dust * ease(fade), -px * PAD * W, -py * PAD * H, !!S.snow);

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

window.aislop = { show, SCENES, ART, SCENE_LIGHT, MODELS };
