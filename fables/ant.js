/* AI-Slop's Fables — radical.graphics/fables/ant
   Chapter four: The Ant and the Grasshopper.

   Aesop: the ant stores grain all summer while the grasshopper sings, and in
   winter he begs at its door. Here the grasshopper has a clever little brass
   engine that gathers his grain for him, decides the work was never worth the
   sweat, and in winter, when the engine is gone, learns what the work was doing for him.

   The same stage as Chapter II: each painting cut by its depth map into a back,
   a middle and a front layer that slide apart as the view swings. A scene whose painting hasn't loaded draws its season's colours. Art is listed in
   art/ch4/manifest.json; prompts are in art/ch4/prompts.md. */

import { createModel } from './model3d.js?v=48';

// ── Story ───────────────────────────────────────────────────────────────────

const BEATS = [
    { card: 'title', scene: 'title' },
    {
        scene: 'meadow',
        line: 'Through the long days of summer, the ant toiled from dawn till dusk, hauling grain to its store.',
        sub: 'It learned where the seeds fell thickest, which stalks would rot, and how the wind smelled ere a frost.',
    },
    {
        scene: 'stalk',
        line: 'The grasshopper had no wish to toil. He had come by a clever little engine that gathered grain whilst he played.',
        sub: 'It whirred through the stalks and filled his barn by noon, never once tiring.',
    },
    {
        scene: 'call',
        line: '“Why do you labour so?” asked the grasshopper to the ant. “My engine does in an hour what costs you a week.”',
        sub: '“Aught so easily done,” laughed he, “could never have been worth the sweat.”',
    },
    {
        scene: 'frost',
        line: 'Then came winter, and with the first hard frost the engine went away.',
        sub: 'The grasshopper stood alone in the meadow, hungry, knowing not where the grain lay hid.',
    },
    {
        scene: 'door',
        line: 'Cold and desperate, he came to the ant’s door and begged a little grain.',
        sub: '“You played all summer,” said the ant. “Now you may dance all winter.”',
    },
    { card: 'moral', scene: 'moral' },
    // the coda: the next summer, the same meadow, an engine whirring by every ant hill
    { coda: true, scene: 'hum', line: 'The next summer, the ant too bought engines.' },
    { coda: true, scene: 'hum', line: 'And the meadow fell quiet. No hauling, no progress. Only the hum, and none left who remembered the smell of frost.' },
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
// walk { to, speed } walks it from x to to (image widths a second),
// then it stands; arm: false holds its arm still too (the frost: it has stopped).
const L = (n) => [n + 'Back', n + 'Mid', n + 'Front'];
const SCENES = {
    title:  { layers: L('meadow'), dust: 0.6, swing: 2 },
    // the ant at its hill in the sunlit path, hauling
    meadow: { layers: L('meadow'), dust: 0.8, swing: 2,
              ant: { x: 0.47, y: 0.84, s: 0.055, face: 1.35, on: 1 } },
    // the engine, huge, strides off through the stalks; he lounges in the grass
    stalk:  { layers: L('stalk'), dust: 0.8, swing: 2,
              machine: { x: 0.3, y: 0.86, s: 0.675, face: 1.35, on: 0, free: true, walk: { to: 0.62, speed: 0.04 } },
              grasshopper: { x: 0.84, y: 0.93, s: 0.1, face: -0.95, on: 1 } },
    call:   { layers: L('stalk'), dust: 0.7, swing: 2,
              machine: { x: 0.8, y: 0.82, s: 0.5, face: -0.5, on: 0, free: true },
              grasshopper: { x: 0.3, y: 0.92, s: 0.12, face: 1.15, on: 1, tall: { x: 0.45, y: 0.92 } },
              ant: { x: 0.56, y: 0.91, s: 0.06, face: -1.2, on: 1, tall: { x: 0.62, y: 0.95 } } },
    // the engine gone: he stands alone in the frosted meadow
    frost:  { layers: L('frost'), dust: 0.6, snow: true, swing: 2,
              grasshopper: { x: 0.36, y: 0.85, s: 0.13, face: 0.5, on: 1 } },
    // at the ant's door, the ant on its step
    door:   { layers: L('door'), dust: 0.8, snow: true, swing: 2,
              grasshopper: { x: 0.36, y: 0.81, s: 0.11, face: 0.85, on: 1 },
              ant: { x: 0.5, y: 0.7, s: 0.055, face: -0.9, on: 1 } },
    moral:  { layers: L('door'), dust: 0.5, snow: true, dim: 0.5, swing: 2,
              grasshopper: { x: 0.36, y: 0.81, s: 0.11, face: 0.85, on: 1 } },
    // an engine by every hill, and an ant with nothing to do
    hum:    { layers: L('hum'), dust: 0.5, swing: 2,
              machine: [{ x: 0.62, y: 0.76, s: 0.375, face: -0.9, on: 0, free: true },
                        { x: 0.88, y: 0.79, s: 0.425, face: -1.3, phase: 2.7, on: 0, free: true }],
              ant: { x: 0.44, y: 0.86, s: 0.045, face: 0.6, on: 1 } },
};

// how far each plane drifts with the pointer: the sky least, the near grass most
const DEPTH = Object.fromEntries(['meadow', 'stalk', 'frost', 'door', 'hum'].flatMap((n) =>
    [[n + 'Back', 0.35], [n + 'Mid', 0.6], [n + 'Front', 1.1]]));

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


// Placeholder for a layer whose painting hasn't arrived: its season's colours
const PLACE = {
    meadowBack: ['#2a3a1c', '#8a7a2e', '#e2b85a', '#5d5a22', '#22260f'],
    stalkBack: ['#25351d', '#6d7a32', '#d9b15a', '#4a5320', '#1c210e'],
    frostBack: ['#16242c', '#4c6670', '#c9d4d4', '#3a4a50', '#10181c'],
    doorBack: ['#0f1a22', '#2f4652', '#e8b56a', '#2a3a40', '#0b1216'],
    humBack: ['#2e3418', '#9a8a34', '#f0c464', '#6a6024', '#262410'],
};
function paintPlaceholder(c, w, h, name) {
    const p = PLACE[name.replace(/(Mid|Front)$/, 'Back')] || PLACE.meadowBack;
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, p[0]); g.addColorStop(0.5, p[1]); g.addColorStop(0.62, p[2]); g.addColorStop(0.66, p[3]); g.addColorStop(1, p[4]);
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
        const res = await fetch('art/ch4/manifest.json', { cache: 'no-cache' });
        if (!res.ok) return;
        const m = await res.json();
        artFocus = m.focus || {};
        await Promise.all(Object.entries(m.layers || {}).map(([name, file]) => new Promise((done) => {
            const img = new Image();
            img.onload = () => {
                ART.set(name, img); layerCache.delete(name); SCENE_LIGHT[name] = sampleLight(img);
                done();
            };
            img.onerror = done;
            img.src = 'art/ch4/' + file;
        })));
    } catch { /* no manifest: placeholders */ }
}

// ── Layer cache ─────────────────────────────────────────────────────────────

const layerCache = new Map();

function layer(name) {
    let cv = layerCache.get(name);
    if (cv) return cv;
    cv = document.createElement('canvas');
    cv.width = Math.round(LW * LDPR);
    cv.height = Math.round(LH * LDPR);
    const c = cv.getContext('2d');
    c.scale(LDPR, LDPR);
    if (ART.has(name)) { const f = artFit(name); c.drawImage(ART.get(name), f.x, f.y, f.w, f.h); }
    else paintPlaceholder(c, LW, LH, name);
    // only keep the painting once it has loaded
    if (ART.has(name)) layerCache.set(name, cv);
    return cv;
}

/** Cover-fit, anchored to the bottom, shifted to keep its focus centred when cropped. */
function artFit(name) {
    const img = ART.get(name);
    const s = Math.max(LW / img.width, LH / img.height);
    const w = img.width * s, h = img.height * s;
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

// Measured from the models (height 1, feet at 0, facing +z): eyes, the head on its
// neck, the feelers swung from their roots. The ant's jaws are feelers too, that
// snap open and shut now and then; its front legs stay out of the head's turn.
const ANT_RIG = {
    eyes: [[-0.276, 0.826, 0.56], [0.276, 0.826, 0.56]], eyeR: 0.045,
    neck: [0.38, 0.5, 0.36, 0.46], pivot: [0, 0.8, 0.38], habit: 'insect',
    feelers: [
        { root: [-0.185, 0.815, 0.68], lo: [-3, 0.68, 0.62], hi: [-0.01, 3, 3], r: [0.04, 0.9], amp: [0.22, 0.16], speed: 1 },
        { root: [0.185, 0.815, 0.68], lo: [0.01, 0.68, 0.62], hi: [3, 3, 3], r: [0.04, 0.9], amp: [0.22, 0.16], speed: 1.13 },
        { root: [-0.09, 0.64, 0.7], lo: [-0.4, 0.48, 0.7], hi: [-0.02, 0.69, 1.25], r: [0.03, 0.16], amp: [-0.38, 0], jaw: true },
        { root: [0.09, 0.64, 0.7], lo: [0.02, 0.48, 0.7], hi: [0.4, 0.69, 1.25], r: [0.03, 0.16], amp: [0.38, 0], jaw: true },
    ],
    notHead: [{ lo: [0.33, -1, 0.2], hi: [2, 0.78, 0.66] }, { lo: [-2, -1, 0.2], hi: [-0.33, 0.78, 0.66] }],
};
const GRASSHOPPER_RIG = {
    eyes: [[-0.128, 0.739, 0.845], [0.128, 0.739, 0.845]], eyeR: 0.05,
    neck: [0.4, 0.5, 0.7, 0.78], pivot: [0, 0.68, 0.74], habit: 'insect',
    feelers: [
        { root: [-0.03, 0.785, 0.914], lo: [-3, 0.79, 0.87], hi: [0, 3, 3], r: [0.03, 0.4], amp: [0.2, 0.18], speed: 0.9 },
        { root: [0.03, 0.785, 0.914], lo: [0, 0.79, 0.87], hi: [3, 3, 3], r: [0.03, 0.4], amp: [0.2, 0.18], speed: 1.07 },
    ],
};

const MODELS = {
    ant: createModel('art/ch4/ant.glb?v=1', { follow: 0.15, breath: 0.008, rig: ANT_RIG }),
    grasshopper: createModel('art/ch4/grasshopper.glb?v=1', { follow: 0.2, breath: 0.006, rig: GRASSHOPPER_RIG }),
    // the engine has a skeleton: its walk and its arm are clips in the file, played together
    machine: createModel('art/ch4/machine.glb?v=1', { follow: 0, breath: 0, anim: ['walk', 'arm'], room: 1.35 }),
};

/** Draws a rendered model with its feet at the origin, height 1 (already scaled). */
function drawModel(img, b) {
    ctx.save();
    ctx.scale(1, 0.18);
    light(ctx, 0, 0, (b.x1 - b.x0) * 0.3, 'rgba(6,12,14,0.5)', 1, 'multiply');
    ctx.restore();
    ctx.drawImage(img, b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
}

const PORTRAIT = 0.6;       // characters' size on a portrait screen

/** Everyone standing on one of a scene's layers, the nearer (lower) over the further. */
function drawCast(name, i, t, st, tr, main, turn) {
    const S = SCENES[name], lightOf = SCENE_LIGHT[S.layers[0]];
    const cast = [];
    for (const who of ['machine', 'grasshopper', 'ant']) {
        if (!MODELS[who].ready()) continue;
        [S[who]].flat().forEach((one, n) => one && (one.on || 0) === i && cast.push([who, one, n]));
    }
    const feet = (one) => (H > W && one.tall?.y) || one.y;
    cast.sort((a, b) => feet(a[1]) - feet(b[1]));
    for (const [who, one, n] of cast) {
        const m = MODELS[who], b = m.box;
        // tall: where a phone's narrow crop puts it instead
        let spec = H > W && one.tall ? { ...one, ...one.tall } : one, walking = false;
        if (one.walk) {
            // walks from x toward to, then stands and keeps working its arm
            const d = one.walk.to - spec.x, go = Math.min(Math.abs(d), (reduceMotion ? 0 : st) * one.walk.speed);
            walking = go < Math.abs(d);
            spec = { ...spec, x: spec.x + Math.sign(d) * go };
        }
        if (who === 'machine') { m.setClip('walk', walking); m.setClip('arm', one.arm !== false); }
        // a phone's tall screen would make them huge against its narrow crop: smaller there
        if (H > W) spec = { ...spec, s: spec.s * PORTRAIT };
        const c = place(name, spec, b.x1);
        const big = Math.max(...[S[who]].flat().map((e) => e.s)) * (H > W ? PORTRAIT : 1);
        const img = m.render(t, { face: c.face + turn, px, py, light: lightOf, dim: S.dim || 0, main,
            inst: n, phase: one.phase || 0, pixels: Math.min(2400, big * LH * tr.z * DPR * (b.y1 - b.y0)) });
        ctx.save();
        ctx.translate(c.x * LW, c.y * LH);
        ctx.scale(c.s * LH, c.s * LH);
        drawModel(img, b);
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
        // the frost: a low, open fifth
        frost() { tone(196, 3.4, 0.03); tone(294, 3.0, 0.016, 'sine', 0.1); },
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

// ── Pages ───────────────────────────────────────────────────────────────────

let beat = -1;
let phase = 'read';
let more = 0;            // how many of the page's later sentences are showing
/** A page's later sentences: sub is one, or a list that arrives one per Continue. */
const subs = (b) => (!b.sub ? [] : Array.isArray(b.sub) ? b.sub : [b.sub]);
let scene = 'title', prevScene = null;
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
    if (p === 'watch' && fade >= 1) sceneT = 0;
    const last = beat === MORAL - 1 || beat === BEATS.length - 1;    // the coda's last page goes back to the moral
    nextBtn.querySelector('span').firstChild.nodeValue = p === 'watch' && last ? 'The moral' : 'Continue';
    backBtn.disabled = beat <= 1 && p === 'read' && !more;
    const n = subs(b).length;
    if (!b.card && !b.coda) progressEl.style.width = `${((beat - 1) * 2 + (p === 'watch' ? 2 : 1 + (n ? more / n : 0) * 0.5)) / (STORY * 2) * 100}%`;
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
    lineEl.innerHTML = (b.line || '') + subs(b).map((t) => ` <span class="sub">${t}</span>`).join('');
    setMore(startPhase === 'watch' && !!b.sub);
    nextBtn.classList.remove('ready');
    setPhase(b.card ? 'watch' : startPhase);
    if (b.scene === 'frost' && was >= 0 && was < i) sound.frost();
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
        if (i === 0 || ART.has(ln)) ctx.drawImage(layer(ln), 0, 0, LW, LH);
        drawCast(name, i, t, st, tr, name === scene, (sx - px) * 0.25);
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
