/* AI-Slop's Fables — radical.graphics/fables/goose
   Chapter five: The Goose That Laid the Golden Eggs.

   Aesop: a farmer's goose lays a golden egg each day; greedy for all of it at
   once, he kills her and finds nothing inside. Told straight here: the goose is the
   living source of human data, made a little each day; the farmer is the AI rush that
   scrapes it all at once. The coda is the flood after: a golden goose in every yard.

   The same stage as Chapter IV: each painting cut by its depth map into a back,
   a middle and a front layer that slide apart as the view swings. Art is listed in
   art/ch5/manifest.json; prompts are in art/ch5/prompts.md. The script lives in
   https://claude.ai/artifact/GfvPFs6tEtTNFxtn8Wb3mW (keep BEATS in step). The paintings are
   an earlier draft's: the scenes below borrow the nearest of them until new art.
   The goose and the farmer are Meshy community models (art/ch5/goose.glb, farmer.glb). */

import { createModel } from './model3d.js?v=64';

// ── Story ───────────────────────────────────────────────────────────────────

const BEATS = [
    { card: 'title', scene: 'title' },
    {
        scene: 'nest',      // script: the farmyard at dawn, the goose on her nest
        line: 'A farmer had a goose that laid an egg of gold each morn.',
        sub: 'One egg each day, and it was enough.',
    },
    {
        scene: 'stall',     // script: the market square
        line: 'He sold the eggs at market, and grew rich.',
        sub: 'Yet the richer the farmer grew, the slower the goose seemed to lay.',
    },
    // the script's page 3 is an interactive (collect one egg a day while a counter climbs; a second
    // button tempts the reader to take it all at once): not built, as in Chapters I–IV; its line shows as a page
    {
        scene: 'daily',     // script: the nest, day after day
        line: 'Each morn the farmer hastened to the nest to see what riches the golden goose had laid.',
    },
    {
        scene: 'yard',      // script: the barn by lamplight, the farmer with his knife
        line: '“Why wait upon one egg a day,” said the farmer, “when all the gold lies within her?”',
        sub: 'So he took up his knife.',
    },
    {
        scene: 'floor',     // script: the barn floor, the goose laid open
        line: 'He cut the goose open, and found no gold at all.',
        sub: 'Within, she was a goose like any other, but now she was dead.',
    },
    {
        scene: 'empty',     // script: the empty nest at dawn
        line: 'Next morn the nest lay empty.',
        sub: 'And remained empty every morn thereafter.',
    },
    { card: 'moral', scene: 'moral' },
    // the coda: the flood that follows
    { coda: true, scene: 'dusk', line: 'The next spring, every farmer had a golden goose.', sub: 'And they laid all day and all night.' },
    { coda: true, scene: 'dusk2', line: 'Soon every barn overflowed with gold.', sub: 'By autumn, a single golden egg could not buy a bale of straw.' },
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
// The engine stands on the back layer, so the middle's grass is over its legs too.
// walk { to, speed } walks it from x to to (image widths a second), or with in, from off the
// left edge to where that share of it is still past it,
// then it stands; arm: false holds its arm still too (the frost: it has stopped).
// Each scene's planes, far to near, with how far each drifts with the pointer (the sky
// least, the near grass most). The meadow is cut by hand into four: sky, field, rye, clover.
const PLANES = Object.fromEntries(['fence', 'market', 'henwife']
    .map((n) => [n, [['Back', 0.35], ['Mid', 0.6], ['Front', 1.1]]]));
// the yard by the fence in two: the barn wall, fence and boards, and the straw heaped in front (the geese stand in the gap between the heaps)
PLANES.fence = [['Back', 0.35], ['Front', 0.9]];
// the hen-wife's corner pulled further apart, and swung further: her table and the gold cart
// stand well out from the tall queue behind them
PLANES.henwife = [['Back', 0.2], ['Mid', 1.0], ['Front', 1.7]];
// the barn is painted in parts: the yard through the door, the barn, its lantern (hung on the
// barn, so it moves with it, and swings), the ladder, the near grass
PLANES.nest = [['Outside', 0.2], ['Barn', 0.4], ['Lantern', 0.4], ['Ladder', 0.8], ['Front', 1.1]];
// the market street in three: the city beyond, the street, his stall (and the near cobbles)
PLANES.cloth = [['City', 0.2], ['Street', 0.45], ['Stall', 0.7], ['Front', 1.1]];
// the block in the barn: the barn wall, its lantern (swinging), the block and the straw, the near straw
PLANES.block = [['Barn', 0.35], ['Lantern', 0.35], ['Ground', 0.6], ['Front', 1.1]];
/** Layers that hang and swing: the point they hang from (image fractions), how far (radians) and how slow (seconds a swing). */
const HANG = { nestLantern: { at: [907 / 2600, 333 / 1457], amp: 0.05, period: 5.5 },
               blockLantern: { at: [1065 / 2600, 0], amp: 0.035, period: 6.5 } };
const L = (n) => PLANES[n].map(([p]) => n + p);
// A back layer that is trimmed, and so does not fill the frame, gets a flat colour of its own (the sky's
// teal through the barn door) across the whole frame: the brown placeholder shows first as everywhere,
// the teal fades in over it, and the painting fades in over the teal only once every layer in front of it
// is fully in, so no edge of the painting ever shows.
const UNDER = { nestOutside: '#19737c' };
/** Marks painted over a layer and locked to it (same frame, same drift): the knife on the block and the blood down its
 *  side. A scene's marks say when each shows: true from the start, 'watch' fading in once the page's words have gone. */
const MARK_ON = { blockKnife: 'blockGround', blockBlood: 'blockGround' };
const MARK_FADE = 1.4;      // seconds
/** Layers whose painted bottom edge is pinned to the bottom of the screen: they slide sideways with the view but never
 *  rise (nothing is painted beneath them) or sink. */
const PIN_BOTTOM = new Set(['blockFront']);
/** Chapter V's palette (script doc): barnyard straw and gilded yellow: a soft-light wash over the stage; a scene may set its own grade (or null). */
const GRADE = { c: '#e6b24a', a: 0.34 };

// the regret clip opens on about a second of plain standing: the market and the yard sway in that, the barn floor loops the rest
const REGRET_IDLE = 1.0;
const SCENES = {
    // no characters on the title: the models load once the title is up (see preload.js)
    title:    { layers: L('nest'), dust: 0.6, swing: 2 },
    // the goose's nest in the barn at dawn, the first golden egg sitting in it (the
    // painting's own egg is painted out: src/nest-back-with-egg.webp has it); the farmer, from behind
    nest:     { layers: L('nest'), dust: 0.8, swing: 2,
              goose: { x: 0.665, y: 0.85, s: 0.21, face: -0.6, on: 2, tall: { x: 0.6, ph: 0.26 } },     // on the barn floor, right of the nest
              egg: { x: 0.49, y: 0.735, s: 0.2925, face: 0.3, on: 2, tall: { x: 0.49, y: 0.735, ph: 0.3705 } },
              farmer: { x: 0.33, y: 0.95, s: 0.55, face: 1.75, on: 2, clip: 'lucky', loop: true, tall: { left: 0.15, y: 0.98 } } },
    // market day: the one golden egg on the bare cloth of his stall
    stall:    { layers: L('cloth'), dust: 0.7, swing: 2,
              farmer: { x: 0.8, y: 0.99, s: 0.55, face: -2.05, on: 2, clip: 'regret', part: [0, REGRET_IDLE], loop: 'sway', tall: { off: true } },
              egg: { x: 0.509, y: 0.72, s: 0.165, face: 0.3, on: 2, tall: { x: 0.519, y: 0.72, ph: 0.225 } } },
    // the nest, day after day: the goose and the morning's egg, nobody else
    daily:    { layers: L('nest'), dust: 0.8, swing: 2,
              goose: { x: 0.665, y: 0.85, s: 0.21, face: -0.6, on: 2, tall: { x: 0.6, ph: 0.26 } },     // on the barn floor, right of the nest
              egg: { x: 0.49, y: 0.735, s: 0.2925, face: 0.3, on: 2, tall: { x: 0.49, y: 0.735, ph: 0.3705 } } },
    // the barn by lamplight: the chopping block, the hatchet in it; the goose on the straw, the farmer over her
    yard:     { layers: L('block'), dust: 0.5, swing: 2, marks: { blockKnife: 'watch' },
              goose: { x: 0.456, y: 0.86, s: 0.221, face: 0.5, on: 2, tall: { x: 0.5, y: 0.9, ph: 0.338 } },
              farmer: { x: 0.8, y: 0.99, s: 0.6, face: -2.05, on: 2, clip: 'regret', part: [0, REGRET_IDLE], loop: 'sway', tall: { off: true } } },
    // after: the same barn, the farmer alone (the goose is not shown)
    floor:    { layers: L('block'), dust: 0.4, dim: 0.2, swing: 2, marks: { blockKnife: true, blockBlood: 'watch' },
              farmer: { x: 0.8, y: 0.99, s: 0.6, face: -2.05, on: 2, clip: 'regret', part: [3.3, 5.9], loop: true, tall: { off: true } } },
    // the empty nest at dawn: no goose, no egg, nobody
    empty:    { layers: L('nest'), dust: 0.5, dim: 0.25, swing: 2 },
    // the block, and nobody
    moral:    { layers: L('block'), dust: 0.4, dim: 0.5, swing: 2, marks: { blockKnife: true, blockBlood: true } },
    // next spring, a golden goose in every yard: the goose and her goslings by the fence, the neighbours looking on (painted)
    dusk:     { layers: L('fence'), dust: 0.9, swing: 3,
              goose: [{ x: 0.5, y: 0.88, s: 0.2, face: -0.5, on: 1, tall: { ph: 0.22 } },
                      { x: 0.42, y: 0.9, s: 0.09, face: 0.6, on: 1, phase: 1.3, tall: { x: 0.36, ph: 0.1 } },
                      { x: 0.59, y: 0.91, s: 0.08, face: -1.1, on: 1, phase: 2.1, tall: { x: 0.66, ph: 0.09 } }] },
    // gold heaped in every stall (painted), worth less than straw. (No falling heap of eggs: its physics froze
    // phones. With no scene carrying a pile, Rapier is never fetched; the pile code below is dormant.)
    dusk2:    { layers: L('market'), dust: 0.4, dim: 0.3, swing: 3 },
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
// a fade of its own, from the first frame it is asked for (the teal under a trimmed back layer, and that layer's painting)
const FADES = new Map();
const stepFade = (key, ms = ARTFADE) => {
    const now = performance.now();
    let p = FADES.get(key);
    if (!p) FADES.set(key, p = { k: 0, at: now });
    p.k = Math.min(1, p.k + Math.min(34, now - p.at) / ms); p.at = now;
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
        const res = await fetch('art/ch5/manifest.json', { cache: 'no-cache' });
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
            img.src = 'art/ch5/' + file;
        })));
    } catch { /* no manifest: placeholders */ }
}

// ── Layer cache ─────────────────────────────────────────────────────────────

const layerCache = new Map();

// The far plates, softened as if the eye were on the near ground (blur as a fraction of
// the screen's height), as in Chapter II. Soft, they keep at half resolution.
const BLUR = {};

/** A layer with its colour drained by amt (0..1), made once: a grey laid over it in the
 *  saturation blend, then cut back to the layer's own shape. */
/** A canvas drained of its colour by amt, in place (the same saturation blend, its shape kept). */
function drain(cv, amt) {
    const copy = document.createElement('canvas');
    copy.width = cv.width; copy.height = cv.height;
    copy.getContext('2d').drawImage(cv, 0, 0);
    const c = cv.getContext('2d');
    c.save();
    c.globalCompositeOperation = 'saturation'; c.globalAlpha = amt; c.fillStyle = '#808080';
    c.fillRect(0, 0, cv.width, cv.height);
    c.globalCompositeOperation = 'destination-in'; c.globalAlpha = 1;
    c.drawImage(copy, 0, 0);
    c.restore();
    return cv;
}

const greyCache = new Map();
function greyLayer(name, amt) {
    const src = layer(name), key = name + '~' + amt;
    let cv = greyCache.get(key);
    if (cv && cv.width === src.width && cv.height === src.height && cv.from === src) return cv;
    cv = document.createElement('canvas');
    cv.width = src.width; cv.height = src.height; cv.from = src;
    const c = cv.getContext('2d');
    c.drawImage(src, 0, 0);
    c.globalCompositeOperation = 'saturation';
    c.globalAlpha = amt;
    c.fillStyle = '#808080';
    c.fillRect(0, 0, cv.width, cv.height);
    c.globalCompositeOperation = 'destination-in';
    c.globalAlpha = 1;
    c.drawImage(src, 0, 0);
    greyCache.set(key, cv);
    return cv;
}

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

// the goose and the farmer: Meshy community models (CC0), slimmed to 60k triangles
// and 1K WebP textures (art/ch5/src has the downloads)
const MODELS = {
    goose: createModel('art/ch5/goose.glb?v=6', { follow: 0.2, breath: 0, anim: 'idle', span: true, reflect: true, env: 'art/ch5/egg-env.webp?v=2', envAmt: 1.3, unlit: 0.3 }),
    // the farmer is only ever seen from behind: no face, no follow turning it to us
    // (and the neighbours and the queue are drawn from him too)
    farmer: createModel('art/ch5/farmer.glb?v=4', { follow: 0, breath: 0, anim: ['lucky', 'regret'], span: true, unlit: 0.5 }),   // unlit: half his own painted colours, or the teal light turns all of him green
    // the golden egg: the ornate all-gold filigree egg Jared generated in Meshy (art/ch5/src/egg-meshy-gold-src.glb,
    // 5.5M faces; src/egg-bake.py bakes its relief to a normal map on 24k faces; the earlier hammered egg is in src/replaced), the
    // heaps of it in the market (sprites of it, a shade duller)
    // follow 2.8: the pointer (or a phone's tilt) across the screen turns it nearly all the way round (±160°)
    egg: createModel('art/ch5/egg.glb?v=5', { follow: 2.8, breath: 0, reflect: true, env: 'art/ch5/egg-env.webp?v=2', envAmt: 1.6, sheenAmt: 0.45, grade: [1.0, 0.8, 0.48] }),
    copy: createModel('art/ch5/egg.glb?v=5', { follow: 0, breath: 0, reflect: true, env: 'art/ch5/egg-env.webp?v=2', envAmt: 1.6, sheenAmt: 0.3, grade: [0.8, 0.78, 0.7] }),
};


/** Draws a rendered model with its feet at the origin, height 1 (already scaled). */
function drawModel(img, b) {
    ctx.save();
    ctx.scale(1, 0.18);
    light(ctx, 0, 0, (b.x1 - b.x0) * 0.3, 'rgba(6,12,14,0.5)', 1, 'multiply');
    ctx.restore();
    ctx.drawImage(img, b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
}

const CLIPS = { farmer: ['lucky', 'regret'] }, CLIP_LEN = { lucky: 5.96, regret: 5.96 };
const PORTRAIT = 0.6;       // characters' size on a portrait screen
// on a portrait screen the cast is the subject: each one's height as a share of
// the screen (a character's ph, or its scene's tall.ph, overrides)
const PH = { goose: 0.3, farmer: 0.84, egg: 0.2, copy: 0.14 };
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
        if (who === 'machine') { m.setClip('walk', walking); m.setClip('arm', one.arm !== false); }
        // a phone's tall screen would make them huge against its narrow crop: smaller there
        if (H > W) spec = { ...spec, s: phOf(who, spec) ? phOf(who, spec) * H / LH : spec.s * PORTRAIT };
        // tall.left: pinned to the screen's left edge instead, its middle that many of its own
        // heights in from the edge (the farmer, his left side just past it), whatever the crop
        if (H > W && spec.left != null && ART.has(S.layers[0])) {
            const f = artFit(S.layers[0]);
            spec = { ...spec, free: true, x: ((LW - W) / 2 + spec.left * spec.s * LH - f.x) / f.w };
        }
        const c = place(name, spec, b.x1);
        const big = Math.max(spec.s, ...[S[who]].flat().map((e) => e.s * (H > W ? PORTRAIT : 1)));
        // a rigged figure's clip (the farmer: lucky, regret): played once from when the page's words go, then held at its
        // end; hold: a still from it instead (seconds in)
        let clipTime;
        if (one.clip && m.setClip) {
            for (const cn of CLIPS[who] || []) m.setClip(cn, cn === one.clip);
            const end = (CLIP_LEN[one.clip] || 6) - 0.05;
            // part: [from, to] seconds of the clip to use; loop: over and over while the page is watched;
            // loop 'sway': forward then back, all the time (a standing idle with no seam)
            const [a, b] = one.part || [0, end], d = b - a, e = Math.max(0, sceneT - clipFrom);
            if (one.hold != null) clipTime = one.hold;
            else if (one.loop === 'sway') { const u = t % (2 * d); clipTime = a + (u < d ? u : 2 * d - u); }
            else if (one.loop) clipTime = main && phase !== 'watch' ? a : a + e % d;
            else clipTime = !main ? b : phase === 'watch' ? Math.min(a + e, b) : a;
        }
        const img = m.render(t, { key: name, face: c.face + turn, px, py, light: lightOf, dim: S.dim || 0, main, clipTime,
            inst: n, phase: one.phase || 0, pixels: Math.min(2400, big * LH * tr.z * DPR * (b.y1 - b.y0)) });
        ctx.save();
        ctx.translate(c.x * LW, c.y * LH);
        ctx.scale(c.s * LH, c.s * LH);
        ctx.globalAlpha *= m.shown;
        drawModel(img, b);
        ctx.restore();
    }
}

// ── The pile: eggs down a chute and heaped up on the floor (Rapier 2D) ─────
// Rapier (vendor/rapier2d.mjs, ~580 KB gzipped) loads once the title is up,
// alongside the models, so it never weighs on the first screen. Each egg is a
// rigid body shaped like the egg (a hull traced from its sprite), so it rolls
// lopsided and settles on its side. The sprites are the egg model rendered once,
// at three turns, in the scene's light, then turned with the body.
// pile: { model, n eggs, every (s between them), drift (a pull to the right: they
//         roll off the screen and come round again down the chute), chute { top, lip } where they
//         slide in and drop off (painting fractions), y the floor, s egg height,
//         on, tall (a phone's chute, ph) }
const piles = new Map();          // scene → { world, eggs, sprites, … }
const STEP = 1 / 60;
let RAPIER = null, physicsLoad = null;
function physics() {
    physicsLoad ??= import('./vendor/rapier2d.mjs').then(async (R) => { await R.init(); RAPIER = R; }).catch(() => {});
    return physicsLoad;
}
// not loaded up front any more: no scene has a pile (it froze phones); a scene given one would fetch it then

function pileSprites(m, lightOf, px = 220) {
    const b = m.box;
    return [0.2, 1.3, -0.9].map((face, k) => {
        const img = m.render(0, { face, px: 0, py: 0, light: lightOf, main: false, inst: 40 + k, pixels: px });
        // crop the egg (x ±0.45, y −1.03…0.03 in model units) out of the model's box
        const sx = (v) => (v - b.x0) / (b.x1 - b.x0) * img.width, sy = (v) => (v - b.y0) / (b.y1 - b.y0) * img.height;
        const c = document.createElement('canvas');
        c.width = Math.round(sx(0.45) - sx(-0.45)); c.height = Math.round(sy(0.03) - sy(-1.03));
        c.getContext('2d').drawImage(img, sx(-0.45), sy(-1.03), c.width, c.height, 0, 0, c.width, c.height);
        return c;
    });
}

/** The egg's outline, traced from a sprite: points round its middle, in egg heights. */
function eggHull(sp) {
    const { width: w, height: h } = sp, d = sp.getContext('2d').getImageData(0, 0, w, h).data;
    const pts = [], cx = w / 2, cy = h * 0.53 / 1.06, k = 1.06 / h;
    for (let r = 0; r <= 16; r++) {
        const y = Math.min(h - 1, Math.round(r / 16 * (h - 1)));
        let a = -1, z = -1;
        for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 128) { if (a < 0) a = x; z = x; }
        if (a >= 0) pts.push((a - cx) * k, (y - cy) * k, (z - cx) * k, (y - cy) * k);
    }
    return new Float32Array(pts);
}

// How a pile's eggs behave. gold: heavy, slippery, rolling and slumping, as eggs do.
const FEELS = {
    gold: { g: 34, rot: () => Math.PI / 2 + (Math.random() - 0.5) * 0.8, spin: 2, lin: 0.05, ang: 0.8,
            density: 3, friction: 0.22, bounce: 0.02, floor: 0.3, lock: false },
    // heaped: the same eggs, but they hold a mound instead of running flat
    heap: { g: 34, rot: () => Math.PI / 2 + (Math.random() - 0.5) * 0.8, spin: 1, lin: 0.3, ang: 3,
            density: 3, friction: 0.9, bounce: 0, floor: 0.9, lock: false },
};

function makePile(name, spec, m, st, key, old) {
    const F = FEELS[spec.feel || 'gold'];
    const S = SCENES[name];
    const h = H > W && spec.ph ? spec.ph * H : spec.s * LH;
    const at = (xy) => { const c = place(name, { ...spec, x: xy[0], y: xy[1], s: 0, free: true }); return [c.x * LW, c.y * LH]; };
    const floor = place(name, { ...spec, x: spec.chute.lip[0], s: 0, free: true }).y * LH;
    const top = at(spec.chute.top), lip = at(spec.chute.lip);
    // sharp at the size they're drawn (a phone's eggs are big, and its screen dense)
    const px = Math.min(1024, Math.round(h * 0.98 * DPR * 1.15 / 32) * 32);
    // in a drained scene the eggs are drained with it
    const sprites = old?.sprites && old.spritePx === px ? old.sprites
        : pileSprites(m, SCENE_LIGHT[S.layers[0]], px).map((c) => (S.grey ? drain(c, S.grey) : c));
    // the world, in egg heights, its origin at the chute's lip, y down like the canvas
    // drift: a little pull to the right, so the heap keeps creeping off the screen
    const world = new RAPIER.World({ x: spec.drift || 0, y: F.g });
    world.timestep = STEP;
    const W2 = (p) => ({ x: (p[0] - lip[0]) / h, y: (p[1] - lip[1]) / h });
    const ground = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    world.createCollider(RAPIER.ColliderDesc.cuboid(80, 1).setTranslation(0, (floor - lip[1]) / h + 1).setFriction(F.floor), ground);
    const t0 = W2(top), l0 = W2(lip);
    // the chute stays slick whatever the eggs are (its grip, not theirs, decides)
    world.createCollider(RAPIER.ColliderDesc.segment(t0, l0).setFriction(0.02)
        .setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min), ground);
    // the screen's edges, in world units: an egg past either is taken back to the chute
    const edges = [((LW - W) / 2 - lip[0]) / h - 1, ((LW + W) / 2 - lip[0]) / h + 1];
    // a back stop at the chute's top, so nothing tumbles out behind it
    world.createCollider(RAPIER.ColliderDesc.segment({ x: t0.x, y: t0.y - 1.4 }, t0), ground);
    return { world, eggs: [], sprites, hulls: sprites.map(eggHull), clock: 0, acc: 0, last: st, seen: st, made: 0, key, spritePx: px,
             h, floor, top, lip, spec, edges, waiting: [], nextAt: 0.5, F };
}

/** start: that many eggs already heaped when the scene opens, dropped and settled at once. */
function prefill(P) {
    const floorW = (P.floor - P.lip[1]) / P.h;
    for (let k = 0; k < (P.spec.start || 0); k++) {
        // past the lip, within what the screen shows
        // (spread: heaped either side of the drop, not only past it)
        const reach = Math.max(1, Math.min(3.5, P.edges[1] - 2.2)), sp = P.spec.spread || 0;
        addEgg(P, { x: sp ? (Math.random() * 2 - 1) * sp : 0.5 + Math.random() * reach, y: floorW - 1.2 - Math.random() * 1.5 });
        for (let j = 0; j < 25; j++) P.world.step();
    }
    for (let j = 0; j < 120; j++) P.world.step();
}

const dropAt = (P) => ({ x: (P.top[0] - P.lip[0]) / P.h + 0.3, y: (P.top[1] - P.lip[1]) / P.h - 0.75 });

function addEgg(P, at = null) {
    // no two quite alike: from half the golden egg to nearly its size
    const F = P.F, k = P.made++, size = 0.5 + Math.random() ** 1.4 * 0.48, v = k % 3, t = at || dropAt(P);
    const desc0 = RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(t.x, t.y).setRotation(F.rot())
        .setLinvel(at ? 0 : 0.6, at ? 0 : 0.5).setAngvel((Math.random() - 0.5) * F.spin)
        .setLinearDamping(F.lin).setAngularDamping(F.ang).setCcdEnabled(true);
    const body = P.world.createRigidBody(F.lock ? desc0.lockRotations() : desc0);
    const hull = P.hulls[v].map((c) => c * size);
    const desc = RAPIER.ColliderDesc.convexHull(hull) || RAPIER.ColliderDesc.ball(0.37 * size);
    P.world.createCollider(desc.setDensity(F.density).setFriction(F.friction).setRestitution(F.bounce), body);
    P.eggs.push({ body, v, size });
}

/** An egg gone off the screen waits, switched off, until the chute's top is clear. */
function recycle(P) {
    for (const e of P.eggs) {
        if (!e.body.isEnabled()) continue;
        const t = e.body.translation();
        if (t.x < P.edges[0] || t.x > P.edges[1] || t.y > 60) { e.body.setEnabled(false); P.waiting.push(e); }
    }
    if (!P.waiting.length || P.clock < P.nextAt || P.made < P.spec.n) return;
    if (!dropClear(P)) return;
    const d = dropAt(P);
    const e = P.waiting.shift();
    e.body.setTranslation(d, true); e.body.setRotation(P.F.rot(), true);
    e.body.setLinvel({ x: 0.6, y: 0.5 }, true); e.body.setAngvel((Math.random() - 0.5) * P.F.spin, true);
    e.body.setEnabled(true);
    P.nextAt = nextDrop(P);
}

/** Nothing sitting where the next egg drops in. */
function dropClear(P) {
    const d = dropAt(P);
    return P.eggs.every((e) => !e.body.isEnabled() || Math.hypot(e.body.translation().x - d.x, e.body.translation().y - d.y) > 0.8);
}

/** The next egg's time: every seconds on, give or take half the jitter. */
const nextDrop = (P) => P.clock + P.spec.every + (Math.random() - 0.5) * (P.spec.jitter || 0);

function stepPile(P, dt) {
    P.clock += dt;
    // one at a time, new ones first, then the ones gone round come back down
    if (P.made < P.spec.n && P.clock >= P.nextAt && dropClear(P)) { addEgg(P); P.nextAt = nextDrop(P); }
    recycle(P);
    P.acc = Math.min(P.acc + dt, STEP * 4);
    while (P.acc >= STEP) { P.world.step(); P.acc -= STEP; }
}

function drawChute(P, grey = 0) {
    if (grey) { ctx.save(); ctx.filter = `saturate(${1 - grey})`; drawChute(P); ctx.restore(); return; }
    // a plain wooden chute for now: a plank, its rail, and a post under the lip
    const [x0, y0] = P.top, [x1, y1] = P.lip, w = P.h * 0.3;
    ctx.save();
    ctx.lineCap = 'butt';
    // the post under the lip
    ctx.strokeStyle = '#2a1b0f'; ctx.lineWidth = w * 0.45;
    ctx.beginPath(); ctx.moveTo(x1 - P.h * 0.25, y1 + w); ctx.lineTo(x1 - P.h * 0.25, P.floor); ctx.stroke();
    // the trough's far side, its bed, then its near side (lower, so the eggs show above it)
    ctx.strokeStyle = '#3d2814'; ctx.lineWidth = w * 0.5;
    ctx.beginPath(); ctx.moveTo(x0, y0 - P.h * 0.35); ctx.lineTo(x1, y1 - P.h * 0.35); ctx.stroke();
    ctx.strokeStyle = '#6b4728'; ctx.lineWidth = w;
    ctx.beginPath(); ctx.moveTo(x0, y0 + w / 2); ctx.lineTo(x1, y1 + w / 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(240,190,120,0.6)'; ctx.lineWidth = w * 0.15;
    ctx.beginPath(); ctx.moveTo(x0, y0 + w * 0.08); ctx.lineTo(x1, y1 + w * 0.08); ctx.stroke();
    // the back stop at the top
    ctx.strokeStyle = '#3d2814'; ctx.lineWidth = w * 0.5;
    ctx.beginPath(); ctx.moveTo(x0, y0 - P.h * 1.4); ctx.lineTo(x0, y0 + w); ctx.stroke();
    ctx.restore();
}

function drawPile(name, i, t, main) {
    const S = SCENES[name];
    if (!S.pile) return;
    const spec = H > W && S.pile.tall ? { ...S.pile, ...S.pile.tall } : S.pile;
    if ((spec.on || 0) !== i) return;
    const m = MODELS[spec.model];
    if (!RAPIER || !m.ready() || !ART.has(S.layers[0])) { physics(); return; }
    let P = piles.get(name);
    // a scene come back to after a while starts its pour again; so does a turned phone.
    // Timed by the clock, not the scene's own time (that restarts when the text clears),
    // so the pour seen behind the text runs straight on into the scene
    const key = `${W}x${H}`, st = t;
    if (!P || st - P.seen > 0.5 || P.key !== key) {
        P?.world.free();
        P = makePile(name, spec, m, st, key, P);
        piles.set(name, P);
        prefill(P);
        if (reduceMotion) for (let k = 0; k < Math.min(spec.n, 30) * spec.every / STEP + 300; k++) stepPile(P, STEP);
    }
    P.seen = st;
    if (main) {
        const dt = Math.min(0.1, Math.max(0, st - P.last));
        P.last = st;
        if (!reduceMotion) stepPile(P, dt);
    }
    if (spec.chute.draw !== false) drawChute(P, S.grey);
    const eggs = P.eggs.filter((e) => e.body.isEnabled()).map((e) => { const t = e.body.translation(); return { e, x: P.lip[0] + t.x * P.h, y: P.lip[1] + t.y * P.h, a: e.body.rotation() }; });
    // their shadows on the floor, then the eggs, the nearer (lower) over the further
    for (const g of eggs) {
        const r = 0.4 * g.e.size * P.h, lift = P.floor - (g.y + r);
        if (lift > r * 2) continue;
        ctx.save();
        ctx.translate(g.x, P.floor);
        ctx.scale(1, 0.22);
        light(ctx, 0, 0, r * 1.5, 'rgba(6,12,14,0.45)', 1 - Math.max(0, lift) / (r * 2), 'multiply');
        ctx.restore();
    }
    eggs.sort((a, b) => a.y - b.y);
    for (const g of eggs) {
        const hh = g.e.size * P.h;
        ctx.save();
        ctx.translate(g.x, g.y);
        ctx.rotate(g.a);
        ctx.drawImage(P.sprites[g.e.v], -0.45 * hh, -0.53 * hh, 0.9 * hh, 1.06 * hh);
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
let clipFrom = 0;
let more = 0;            // how many of the page's later sentences are showing
/** A page's later sentences: sub is one, or a list that arrives one per Continue. */
const subs = (b) => (!b.sub ? [] : Array.isArray(b.sub) ? b.sub : [b.sub]);
let scene = 'title', prevScene = null;
// prevT: the old scene's clock when the page turned, so it leaves from where it was (no snap);
// samePic: the new page is the same painting (a coda's second page), so it doesn't turn
let prevT = 0, samePic = false;
let fade = 1;
let sceneT = 0;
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
    if (p === 'watch') clipFrom = sceneT;     // a figure's clip starts as the words go (the same painting's clock runs on)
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
    // turned back to a page already seen: its marks are there already
    if (startPhase === 'watch') for (const mk of Object.keys(SCENES[scene].marks || {})) markK.set(scene + mk, 1);
    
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
        if (PIN_BOTTOM.has(ln)) tr.y = H - LH * tr.z;
        ctx.save();
        ctx.setTransform(DPR * tr.z, 0, 0, DPR * tr.z, DPR * tr.x, DPR * tr.y);
        ctx.globalAlpha = alpha;
        let k = ART.has(ln) ? artIn(ln) : 0;
        if (i === 0 && UNDER[ln]) {
            const tk = stepFade('under:' + ln);
            if (tk < 1) ctx.drawImage(ghost(ln), 0, 0, LW, LH);
            ctx.globalAlpha = alpha * tk; ctx.fillStyle = UNDER[ln]; ctx.fillRect(0, 0, LW, LH); ctx.globalAlpha = alpha;
            // the painting waits for the layers in front of it
            const front = S.layers.every((l, j) => j === 0 || (ART.has(l) && artIn(l) >= 1));
            k = ART.has(ln) && (front || FADES.has('art:' + ln)) ? stepFade('art:' + ln, 300) : 0;   // quick: the scene is already standing
        }
        else if (i === 0 && k < 1) ctx.drawImage(ghost(ln), 0, 0, LW, LH);
        if (k > 0) {
            ctx.globalAlpha = alpha * k;
            const hang = HANG[ln];
            ctx.save();
            if (hang && !reduceMotion) {
                // swung about the point it hangs from
                const f = artFit(ln), hx = f.x + hang.at[0] * f.w, hy = f.y + hang.at[1] * f.h;
                ctx.translate(hx, hy); ctx.rotate(Math.sin(t * 2 * Math.PI / hang.period) * hang.amp); ctx.translate(-hx, -hy);
            }
            ctx.drawImage(S.grey ? greyLayer(ln, S.grey) : layer(ln), 0, 0, LW, LH);
            ctx.restore();   // the swing is the lantern's alone, not the cast drawn on its plane
            // the marks on this layer, in its own frame
            for (const [mk, when] of Object.entries(S.marks || {})) {
                if (MARK_ON[mk] !== ln || !ART.has(mk)) continue;
                const a = when === true ? 1 : markK.get(name + mk) || 0;
                if (a > 0) { ctx.globalAlpha = alpha * k * a; drawArt(ctx, ART.get(mk), artFit(mk)); }
            }
            ctx.globalAlpha = alpha;
        }
        // the heap behind the cast: the farmer and the golden egg stand in front of it
        drawPile(name, i, t, name === scene);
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
const markK = new Map();    // scene + mark → how far a 'watch' mark has faded in

function frame(now) {
    if (aboutCovered) { last = now; requestAnimationFrame(frame); return; }
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const t = now / 1000;
    if (phase !== 'read' || BEATS[beat]?.card) sceneT += dt;
    const k = reduceMotion ? 0.2 : 0.045;
    px += (mx - px) * k;
    py += (my - py) * k;
    fade = Math.min(1, fade + dt / 0.6);
    // a 'watch' mark fades in once its page's words have gone, and out again if the page is turned back to them
    for (const [sn, S] of Object.entries(SCENES)) for (const [mk, when] of Object.entries(S.marks || {})) {
        if (when !== 'watch') continue;
        const on = sn === scene && phase === 'watch', v = markK.get(sn + mk) || 0;
        markK.set(sn + mk, reduceMotion ? +on : Math.max(0, Math.min(1, v + (on ? dt : -dt * 3) / MARK_FADE)));
    }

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

window.aislop = { show, SCENES, ART, SCENE_LIGHT, MODELS, piles };
