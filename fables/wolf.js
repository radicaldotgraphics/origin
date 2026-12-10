/* AI-Slop's Fables — radical.graphics/fables/wolf
   Chapter two: The Boy Who Cried Wolf.

   Aesop: a shepherd boy cries wolf for fun until the village stops coming,
   and when a wolf really comes, no one does. Here the boy never lies. He sees
   wolves in stumps and shadows and is just as sure every time, as a model can
   be confidently wrong in the same voice it is right in. On page 3 he cries
   wolf four times; each Continue brings his blurred wolf into focus as what it really was.

   The same stage as Chapter I (aislop.js): full-bleed painted layers that
   drift with the pointer, a slow push-in, each page read first and then
   watched. The boy and the wolf are 3D models (model3d.js). Art is listed in
   art/ch2/manifest.json; prompts and picks are in art/ch2/prompts.md. */

import { createModel } from './model3d.js?v=48';

// ── Story ───────────────────────────────────────────────────────────────────

const BEATS = [
    { card: 'title', scene: 'title' },
    {
        scene: 'hill',
        line: 'Just beyond the village, a young shepherd kept his lonely watch upon the hill.',
        sub: 'He was charged to watch the flock, and sound the alarm should a wolf draw near.',
    },
    {
        scene: 'stump',
        line: 'And so it happened that one night the boy cried out, “Wolf!” and the whole village rushed to his aid.',
        sub: 'Yet no wolf was to be found, only a tree stump which the shadows had made fearsome.',
    },
    {
        scene: 'cry', alarm: true,
        line: 'Time and again he sounded the warning, each cry delivered with confidence and fervor.',
    },
    {
        scene: 'village',
        line: 'In time, the villagers grew weary of answering his cries.',
        sub: '“He sees wolves in every shadow,” they said, and paid the boy no further heed.',
    },
    {
        scene: 'forest',
        line: 'Yet on a certain evening, at last a wolf crept forth from the wood.',
        sub: 'The boy raised his voice, as certain as ever that danger stood before him.',
    },
    {
        scene: 'night',
        line: 'His cries carried through the village, but no one answered.',
        sub: 'And the wolf made a fine meal of the flock.',
    },
    { card: 'moral', scene: 'moral' },
    // the coda: past the moral, a darker page or two (the Coda button on the moral card)
    { coda: true, scene: 'hill', line: 'On the morrow, the villagers gathered a new flock and sent the boy once more to watch over it.' },
    { coda: true, scene: 'hill', line: 'They knew well enough he could not be trusted. Yet none wished to take his place upon the hill.' },
];

// Characters per scene. With real art, x/y are fractions of the image (feet on
// the painted ground); s is height as a fraction of the layer's height; face is
// the model's turn (0 faces us, + turns to its left). depth is the parallax
// plane: the same as the backdrop, so they stay on its ground.
const SCENES = {
    title:   { layers: ['nightBack', 'nightMid', 'nightFront'], dust: 0.5, swing: 2.2 },
    // layered like the night: the far hills, the village and its slope, the near grass
    hill:    { layers: ['hillBack', 'hillMid', 'hillFront'], dust: 0.6, swing: 1.7,
               boy: { x: 0.25, y: 0.97, s: 0.5, face: 0.55, on: 2 },
               // grazing the sunlit slope below the houses, the near grass at their feet
               sheep: [{ x: 0.43, y: 0.86, s: 0.06, face: 0.9, on: 2, tall: { x: 0.62, y: 0.85, s: 0.05 } },
                       { x: 0.58, y: 0.83, s: 0.055, face: -0.4, on: 2, flip: true, phase: 1.1, tall: { hide: true } },
                       { x: 0.34, y: 0.9, s: 0.065, face: 0.2, on: 2, phase: 0.4, tall: { hide: true } }] },
    // lamp: a light in the painting (image fractions) that warms whoever stands near it;
    // its strength falls off past reach (screen heights). lampZ: + lights the side facing us, - only rims it
    stump:   { layers: ['stumpBack', 'stumpMid', 'stumpFront'], dust: 0.8, swing: 1.7,
               lamp: { x: 0.56, y: 0.65, colour: [1, 0.6, 0.26], power: 8, reach: 0.38 },
               // the lantern on the ground in front of the big root, where the light in the painting falls from
               lantern: { x: 0.56, y: 0.71, s: 0.1, face: 0.5, on: 1, lampZ: 0.8 },
               boy: { x: 0.26, y: 0.96, s: 0.44, face: 0.75, lampZ: 0.5, on: 2 },
               // the flock grazing up the lit hill (the same ram, each at its own point in its idle)
               sheep: [{ x: 0.44, y: 0.79, s: 0.2, face: 0.8, on: 1, tall: { hide: true } },
                       { x: 0.64, y: 0.84, s: 0.24, face: -0.6, on: 1, flip: true, phase: 0.7 },
                       { x: 0.88, y: 0.77, s: 0.17, face: 0.3, on: 1, phase: 1.3, tall: { hide: true } }] },
    cry:     { layers: ['cryBack', 'cryMid'], dust: 0.5, still: true, swing: 1.8,   // still: no slow settling zoom, he holds his size
               boy: { x: 0.2, y: 1.62, s: 1.25, face: 0.95, on: 1,   // close up: cut off at the waist
                      tall: { x: 0.5, y: 1.45, s: 0.88 } } },   // on a phone, below the lens and card
    // the hills behind, the square and its houses, the well and the near cobbles
    village: { layers: ['villageBack', 'villageMid', 'villageFront'], dust: 0.7, swing: 2.2 },
    // the far clearing, the middle trunks, the nearest trunks and the dark ground
    // the trees stand on the meadow, so they're drawn over it, nearest of all
    forest:  { layers: ['forestBack', 'forestFront', 'forestMid'], dust: 0.5, swing: 2.2,
               wolf: { x: 0.5, y: 0.8, s: 0.28, face: 0.15, on: 1 } },
    // layered: the painting cut into depths (sky, the plain, the near grass) that slide apart
    // as the view swings; on: the layer a character stands on, drawn before the nearer ones
    night:   { layers: ['nightBack', 'nightMid', 'nightFront'], dust: 0.4, swing: 2.6,
               wolf: { x: 0.8, y: 0.92, s: 0.31, face: -0.7, on: 2 },
               // in the lit grass in front of the houses, the near grass over their legs
               // (a phone shows only the right of the painting: one sheep, by the nearest house)
               sheep: [{ x: 0.5, y: 0.775, s: 0.05, face: 0.9, on: 1, tall: { x: 0.75, y: 0.81, s: 0.045 } },
                       { x: 0.62, y: 0.79, s: 0.055, face: -0.5, on: 1, flip: true, phase: 0.9, tall: { hide: true } }] },
    moral:   { layers: ['hillBack', 'hillMid', 'hillFront'], dust: 0.5, dim: 0.5, swing: 1.7,   // the flock gone
               boy: { x: 0.28, y: 0.97, s: 0.42, face: 0.55, on: 2 } },
};

const DEPTH = { hillBack: 0.4, stumpBack: 0.4, cryBack: 0.4, villageBack: 0.4, forestBack: 0.4, nightBack: 0.35,
                nightMid: 0.6, nightFront: 1.1,
                hillMid: 0.6, hillFront: 1.1, stumpMid: 0.6, stumpFront: 1.1, cryMid: 0.9,
                villageMid: 0.6, villageFront: 1.1, forestFront: 0.75, forestMid: 1.0 };

// The alarms on page 3: each a cry, then (on Continue) what was really there.
const ALARMS = [
    { img: 'spy1-stump', was: 'Once more the old stump in the shadows.' },
    { img: 'spy2-dog', was: 'It was the miller’s sheepdog, sleeping among the flock.' },
    { img: 'spy3-clouds', was: 'Alas, only cloud shadows, racing over the ridge.' },
    { img: 'spy5-mud', was: 'This time, a sheep that had fallen into the mud.' },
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
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#0e2a31'); g.addColorStop(0.55, '#2c5b5e'); g.addColorStop(0.62, '#c99a5a'); g.addColorStop(0.64, '#1d3a37'); g.addColorStop(1, '#0c1a1a');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
}

// ── Art ─────────────────────────────────────────────────────────────────────

const ART = new Map();      // layer name → HTMLImageElement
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
        await Promise.all(Object.entries(m.layers || {}).map(([name, file]) => new Promise((done) => {
            const img = new Image();
            img.onload = () => { ART.set(name, img); layerCache.delete(name); SCENE_LIGHT[name] = sampleLight(img); done(); };
            img.onerror = done;
            img.src = 'art/ch2/' + file;
        })));
    } catch { /* no manifest: placeholders */ }
}

// ── Layer cache ─────────────────────────────────────────────────────────────

const layerCache = new Map();

// The far plates, softened as if the eye were on the near ground (blur as a fraction of
// the screen's height). Soft, they keep at half resolution: half the pixels to hold and draw.
const BLUR = { hillBack: 0.003, stumpBack: 0.003, cryBack: 0.002, villageBack: 0.003, forestBack: 0.003, nightBack: 0.002 };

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
        if (lift) {
            // raised, with its bottom row drawn on down to the edge, so it still meets the ground
            f.y -= lift;
            c.drawImage(img, 0, img.height - 3, img.width, 3, f.x, f.y + f.h - 1, f.w, lift + 1);
        }
        c.drawImage(img, f.x, f.y, f.w, f.h);
        // blurred over the sharp copy, so its edges don't fade to nothing
        if (blur) { c.filter = `blur(${(blur * LH * res).toFixed(2)}px)`; c.drawImage(img, f.x, f.y, f.w, f.h); c.filter = 'none'; }
    }
    else paintPlaceholder(c, LW, LH);
    // only keep the painting once it has loaded
    if (ART.has(name)) layerCache.set(name, cv);
    return cv;
}

/** Cover-fit, anchored to the bottom, shifted to keep its focus centred when cropped. */
function artFit(name) {
    const img = ART.get(name);
    // most cover the layer; a WIDE one shows its whole width instead (both of the stump's bushes)
    const s = WIDE.has(name) ? LW / img.width : Math.max(LW / img.width, LH / img.height);
    const w = img.width * s, h = img.height * s;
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
const DROP = { forestMid: { by: 0.05, at: 0.78 } };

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

// The boy's rig, measured from the model: his eyes (a white, and an iris that looks
// toward the pointer ahead of his head), and the neck his head turns on.
const BOY_RIG = {
    eyes: [[-0.0287, 0.9055, 0.053], [0.018, 0.909, 0.051]], eyeR: 0.011,
    neck: [0.795, 0.835, -1, -0.9], pivot: [0, 0.82, 0],     // below the jaw, so his face keeps its shape
    iris: { r: [0.0105, 0.0052], colour: [0.3, 0.19, 0.11], sclera: [0.5, 0.43, 0.38], size: 0.72, lid: true, recess: 0.75, shrink: 0.875 },
    squeeze: 0.3,      // the painted lids do the blink; the eye barely narrows
    habit: 'person',    // looks left and right, holding each, and blinks (model3d.js HABITS)
};

// The ram (Meshy "Curly Horned Ram", turned square in its file): no skeleton, so its head
// drifts on its neck and it blinks, each of the flock on its own beat (model3d.js poses)
const RAM_RIG = {
    eyes: [[-0.2, 0.868, 0.434], [0.055, 0.868, 0.43]], eyeR: 0.024,
    neck: [0.62, 0.74, 0.16, 0.3], pivot: [-0.08, 0.76, 0.2],
    habit: 'mammal',
};

const MODELS = {
    boy: createModel('art/ch2/boy.glb?v=2', { follow: 0.3, breath: 0.007, grade: [1.5, 0.9, 0.78], unlit: 0.55, rig: BOY_RIG }),
    wolf: createModel('art/ch2/wolf.glb?v=1', { follow: 0.2, breath: 0.012, rig: WOLF_RIG }),
    // the rams: one model, drawn as a small flock (see drawScene)
    // the stump's lantern: its glass glows (the emission map) and blooms like the jay's blue
    lantern: createModel('art/ch2/lantern.glb?v=2', { follow: 0, breath: 0, envAmt: 0.08, sheenAmt: 0.35, grade: [1.25, 0.9, 0.62] }),
    sheep: createModel('art/ch2/ram.glb?v=6', { follow: 0.1, breath: 0.006, rig: RAM_RIG, grade: [0.7, 0.71, 0.7], unlit: 0.12 }),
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
    const curve = (up) => Float32Array.from({ length: 64 }, (_, i) => Math.sin((up ? i : 63 - i) / 63 * Math.PI / 2));
    function pass(at, fadeIn) {
        const src = ac.createBufferSource(), g = ac.createGain();
        src.buffer = buf;
        g.gain.value = fadeIn ? 0 : 1;
        if (fadeIn) g.gain.setValueCurveAtTime(curve(true), at, FADE);
        g.gain.setValueCurveAtTime(curve(false), at + buf.duration - FADE, FADE);
        src.connect(g).connect(bed);
        src.start(at); src.stop(at + buf.duration);
        next = at + buf.duration - FADE;
    }
    function start() {
        ac = new AudioContext();
        master = ac.createGain(); master.gain.value = 0; master.connect(ac.destination);
        bed = ac.createGain(); bed.gain.value = 0.25; bed.connect(master);
        fetch('audio/little-warning.mp3?v=2').then(r => r.arrayBuffer()).then(a => ac.decodeAudioData(a))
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

// Begin and Continue: hovering stops the underline's pulse where it is and eases it in to full width
for (const btn of [startBtn, nextBtn]) {
    const line = btn.querySelector('.line');
    let anim = null;
    const ease = (to, ms, easing, done) => {
        const from = new DOMMatrix(getComputedStyle(line).transform).a;
        anim?.cancel();
        line.classList.add('held');
        anim = line.animate([{ transform: `scaleX(${from})` }, { transform: `scaleX(${to})` }], { duration: ms, easing, fill: 'forwards' });
        if (done) anim.onfinish = done;
    };
    btn.addEventListener('pointerenter', () => ease(1, 450, 'cubic-bezier(0.55, 0, 1, 0.45)'));
    btn.addEventListener('pointerleave', () => ease(0.03, 600, 'ease-in-out', () => { anim.cancel(); anim = null; line.classList.remove('held'); }));
}

$('aiHome').addEventListener('click', () => { if (aboutOpen) closeAbout(); show(0); });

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
const lensEl = $('wfLens'), lensImg = lensEl.querySelector('img');
// the step through the alarms: 2 per alarm, the cry (lens blurred) and then what it was
let step = 0;
let crying = 0;     // 1 → 0 after each cry: the boy's shout (the stage pulses)
const STEPS = ALARMS.length * 2;

// preload the views
for (const a of ALARMS) { const i = new Image(); i.src = `art/ch2/${a.img}.webp`; }

function showStep(sounds = true) {
    const a = ALARMS[step >> 1], seen = step % 2 === 1;
    countEl.textContent = `${(step >> 1) + 1} of ${ALARMS.length}`;
    if (!seen) {
        // blur at once, with no transition, before the next picture goes in: it's never seen sharp early
        lensEl.classList.add('snap');
        lensEl.classList.remove('open');
        void lensEl.offsetWidth;
    }
    if (lensImg.dataset.img !== a.img) { lensImg.src = `art/ch2/${a.img}.webp`; lensImg.dataset.img = a.img; }
    lensEl.hidden = false;
    resultEl.textContent = seen ? a.was : '';
    resultEl.classList.toggle('on', seen);
    if (!seen) {
        requestAnimationFrame(() => lensEl.classList.remove('snap'));
        cryEl.classList.remove('shout'); void cryEl.offsetWidth; cryEl.classList.add('shout');
        if (sounds) { crying = 1; sound.cry(); }
    } else {
        requestAnimationFrame(() => lensEl.classList.add('open'));
        if (sounds) sound.lens();
    }
    requestAnimationFrame(() => lensEl.classList.add('seen'));
    nextBtn.classList.toggle('ready', step === STEPS - 1);
}

function resetAlarms() {
    step = 0;
    lensEl.classList.remove('open', 'seen');
}
resetAlarms();

function showAlarm(on) {
    alarmEl.hidden = !on;
    if (!on) { lensEl.classList.remove('open', 'seen'); return; }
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
    const b = BEATS[i];
    const was = beat;
    beat = i;
    if (b.scene !== scene || was < 0) {
        prevScene = was < 0 ? null : scene;
        scene = b.scene;
        fade = was < 0 ? 1 : 0;
        sceneT = 0;
        keepLayers(scene, prevScene);
    }
    document.body.classList.toggle('on-card', !!b.card);
    titleCard.hidden = b.card !== 'title';
    moralCard.hidden = b.card !== 'moral';
    startBtn.querySelector('span').firstChild.nodeValue = b.card === 'moral' ? 'Read it again' : 'Begin';
    numEl.textContent = b.card || b.coda ? '' : String(i);
    document.body.classList.toggle('coda', !!b.coda);
    // once the coda has been read, the moral card shows its third part, the caution
    if (b.coda) document.body.classList.add('coda-seen');
    centreInk(numEl);
    lineEl.innerHTML = (b.line || '') + (b.sub ? ` <span class="sub">${b.sub}</span>` : '');
    setMore(startPhase === 'watch' && !!b.sub);
    nextBtn.classList.remove('ready');
    setPhase(b.card ? 'watch' : startPhase);
    if (was >= 0) sound.chime();
}

function advance() {
    const b = BEATS[beat];
    if (b.card) return startBtn.click();
    if (phase === 'read' && b.sub && !more) { setMore(true); setPhase('read'); }
    else if (phase === 'read') { setPhase('watch'); sound.chime(); }
    else if (b.alarm && step < STEPS - 1) { step++; showStep(); }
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
nextBtn.addEventListener('click', advance);
backBtn.addEventListener('click', retreat);
veil.addEventListener('click', advance);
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
    $('aiAboutClose').focus();
}
function closeAbout() {
    aboutOpen = false;
    aboutCovered = false;
    aboutEl.classList.remove('open');
    document.body.classList.remove('about');
    setTimeout(() => { if (!aboutOpen) { aboutEl.hidden = true; radical?.pause(); } }, 600);
    aboutOpenBtn.focus();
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
            path: 'art/radical-logo.json?v=2',
            rendererSettings: { preserveAspectRatio: 'xMinYMid meet' },
        });
        radical.addEventListener('complete', () => radical.goToAndPlay(120, true));
        radical.addEventListener('DOMLoaded', () => radical.renderer.svgElement.setAttribute('viewBox', '191 271 1607 452'));
    } catch (e) { radicalLoading = false; }
}
aboutOpenBtn.addEventListener('click', openAbout);
$('aiAboutClose').addEventListener('click', closeAbout);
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
    for (const who of ['lantern', 'sheep', 'wolf', 'boy']) {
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
        if (i === 0 || ART.has(ln)) ctx.drawImage(layer(ln), 0, 0, LW, LH);
        const rendered = new Map();
        for (const [who, one] of cast) {
            if ((one.on || 0) !== i) continue;
            const m = MODELS[who];
            // tall: where a portrait screen puts him instead (under the alarm card, say)
            const spec = H > W && one.tall ? { ...one, ...one.tall } : one;
            if (spec.hide) continue;
            const c = place(name, spec, m.box.x1);
            const b = m.box;
            // a flock shares one model: each member renders it with its own turn and its own
            // point in the clip, at one size (the largest), and is drawn straight away
            const n = rendered.get(who) ?? 0;
            rendered.set(who, n + 1);
            const big = Math.max(...[S[who]].flat().map((e) => e.s));
            const img = m.render(t, { face: c.face + (S.swing ? (sx - px) * 0.25 : 0), px, py, light: lightOf, dim: S.dim || 0, main,
                inst: n, phase: one.phase || 0, pixels: big * LH * tr.z * DPR * (b.y1 - b.y0), lamp: one.lit === false ? null : lampFor(name, S, c, one) });
            ctx.save();
            ctx.translate(c.x * LW, c.y * LH);
            ctx.scale(c.s * LH, c.s * LH);    // a fixed size: nothing pulses him on a cry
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
    sceneT += dt;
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
    if (fade >= 1 && prevScene) { prevScene = null; keepLayers(scene); }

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
