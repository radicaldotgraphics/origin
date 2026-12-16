/* AI-Slop's Fables — radical.graphics/fables/jay
   Chapter three: The Jay in Borrowed Feathers.

   Aesop: a plain jay dresses in other birds' feathers, hoping to be crowned
   the finest bird, until the birds take back what is theirs. Here he creeps
   into their nests for feathers they worked to grow, and every one still
   glows with its owner's colour, as a model's
   dazzle is made of other people's work. On page 4 the jay comes in close:
   tap each feather lying on him to see whose it is, and it's gone. When the
   last has gone, nothing about him shines. The value was in the work, never
   in the gathering of it.

   The same stage as Chapters I and II (aislop.js, wolf.js). The jay is a 3D
   model (model3d.js) perched on his log, grown out into a branch that runs
   off the page; the feathers are painted sprites laid over him. Art is listed
   in art/ch3/manifest.json; prompts and picks are in art/ch3/prompts.md. */

import { createModel } from './model3d.js?v=61';

// ── Story ───────────────────────────────────────────────────────────────────

const BEATS = [
    { card: 'title', scene: 'title' },
    {
        scene: 'glade',
        line: 'Word spread through the forest that on the first day of spring, one bird would be crowned the finest among them.',
        sub: 'The jay looked at his own plain gray feathers and sighed.',
    },
    {
        scene: 'work',
        line: 'Every other bird in the wood wore colors hard-fought &amp; won.',
        // a list: each Continue adds the next bird
        sub: ['The oriole carried its gold all the way from Africa.', 'The peacock spent years growing its hundred eyes.', 'The kingfisher fished the cold river before dawn for its blue.'],
    },
    {
        scene: 'work',      // the same place as page 2, all eight feathers still in their row (each one names itself)
        line: 'So while the birds were out, the jay crept from nest to nest and took the feathers they had grown.',
        sub: 'He took without asking, and no one thought to suspect a thing.',
    },
    {
        scene: 'preen',
        line: 'He wove them into a coat so bright, every passing bird stopped to stare.',
        sub: 'He showed every bird’s color at once, none of them his.',
    },
    {
        scene: 'oak', feathers: true,
        line: 'On crowning day, the birds gathered in the branches of the Great Oak. Each bird looked closely at the jay.',
    },
    {
        scene: 'oak', after: true,
        line: 'When the last feather was gone, the jay stood naked and plain before them all.',
        sub: 'The birds laughed, and the crown went to another.',
    },
    {
        scene: 'dusk',
        line: 'That evening the jay sat alone on a bare branch, as plain as the day he began.',
        sub: 'He had mistaken the gathering for the making, and had nothing of his own to show.',
    },
    { card: 'moral', scene: 'moral' },
    // the coda: past the moral, a darker page or two (the Coda button on the moral card)
    { coda: true, scene: 'preen', line: 'Next spring, borrowed coats were all the fashion.', sub: 'The birds wore collected feathers rather than grow their own.' },
    { coda: true, scene: 'preen', line: 'The oriole stopped returning from Africa, and the kingfisher no longer fished the cold dawn.', sub: 'And slowly, the wood went grey.' },
];

// The jay per scene, on his branch: x/y are fractions of the image (where the
// branch sits under his feet), s is his height as a fraction of the layer's
// height. He faces right with the branch running off to the right; flip
// mirrors both. coat is how many borrowed feathers lie on him; on the oak he
// comes in close (close) once the reader is looking at him. row floats the
// birds' feathers in a line (x, y its centre in the image; len a feather's
// height); left: only the ones he hasn't taken yet; tall: on a tall screen
// it wraps into two rows centred at that height. A scene's tall moves the jay
// on a tall screen; span runs his branch right across the frame.
const SCENES = {
    title:  { layers: ['duskBack'], dust: 0.5 },
    glade:  { layers: ['gladeBack'], dust: 0.8,
              jay: { x: 0.6, y: 0.42, s: 0.26 } },
    work:   { layers: ['mossBack'], dust: 0.7, row: { x: 0.6, y: 0.66, len: 0.3, tall: 0.7 },
              jay: { x: 0.74, y: 0.44, s: 0.22 } },
    hollow: { layers: ['hollowBack'], dust: 0.5, coat: 3, row: { x: 0.46, y: 0.6, len: 0.3, left: true },
              jay: { x: 0.72, y: 0.5, s: 0.3 } },
    preen:  { layers: ['gladeBack'], dust: 0.8, coat: 8,
              jay: { x: 0.52, y: 0.5, s: 0.34 } },
    oak:    { layers: ['oakBack'], dust: 0.6, coat: 8,
              jay: { x: 0.72, y: 0.58, s: 0.3, flip: true },
              close: { x: 0.6, y: 0.82, s: 0.64, flip: true } },
    dusk:   { layers: ['duskBack'], dust: 0.5,
              jay: { x: 0.56, y: 0.54, s: 0.2, flip: true }, tall: { x: 0.5, y: 0.66, span: true } },
    moral:  { layers: ['duskBack'], dust: 0.5, dim: 0.5,
              jay: { x: 0.56, y: 0.54, s: 0.2, flip: true }, tall: { x: 0.5, y: 0.66, span: true } },
};

const DEPTH = { gladeBack: 0.4, mossBack: 0.4, hollowBack: 0.4, oakBack: 0.4, duskBack: 0.35 };

// The eight borrowed feathers. tint names its colour for the reader (the box over a
// feather in the row); colour is the owner's glow; tilt straightens a
// feather painted on a slant. Each lies on the jay at its slot in COAT.
const FEATHERS = [
    { file: 'f8_nightingale', owner: 'The nightingale', tint: 'Warm Brown', line: 'Warm brown, like the warm notes of its song, earned through countless nights of practice.', colour: '214,170,120' },
    { file: 'f4_pheasant', owner: 'The pheasant', tint: 'Burnished Copper', line: 'Many summers of molting to bring forth feathers of burnished copper.', colour: '240,128,60' },
    { file: 'f1_peacock', owner: 'The peacock', tint: 'Turquoise, Green &amp; Gold', line: 'Years of patient growth resulting in brilliant eyes of green and gold.', colour: '120,210,130' },
    { file: 'f6_woodpecker', owner: 'The green woodpecker', tint: 'Crimson Red', line: 'Its crown was the reward from years of hammering oak from dawn to dusk.', colour: '245,70,55' },
    { file: 'f2_kingfisher', owner: 'The kingfisher', tint: 'Electric Blue', line: 'Each dawn it fished the icy river until its feathers shone with the frozen waters’ deep blue.', colour: '70,165,255' },
    { file: 'f5_oriole', owner: 'The golden oriole', tint: 'Bright Yellow', line: 'The bright gold was carried across seas from far away Africa.', colour: '255,214,60' },
    { file: 'f3_goldfinch', owner: 'The goldfinch', tint: 'Golden bars', line: 'Through a hard winter among the thistles the gold upon its wings emerged.', colour: '255,200,80' },
    { file: 'f7_bullfinch', owner: 'The bullfinch', tint: 'Rose Pink', line: 'It grew its rose-pink breast for its mate, and was chosen above all others.', colour: '255,150,175' },
];
// Where each lies on him, in the model's units (height 1, feet at 0, facing
// right): the quill at x, y, the tip along a (0 points up), lying back over
// his shoulder, wing and breast toward the tail, as his own feathers do.
const COAT = [
    { x: -0.13, y: 0.52, a: Math.PI + 0.58, len: 0.28 },   // low on the wing
    { x: 0.08, y: 0.76, a: Math.PI + 0.7, len: 0.25 },     // nape
    { x: -0.05, y: 0.64, a: Math.PI + 0.62, len: 0.31 },   // wing
    { x: 0.05, y: 0.7, a: Math.PI + 0.66, len: 0.28 },     // shoulder
    { x: 0.04, y: 0.52, a: Math.PI + 0.45, len: 0.27 },    // flank
    { x: 0.21, y: 0.66, a: Math.PI + 0.28, len: 0.25 },    // breast
    { x: 0.13, y: 0.58, a: Math.PI + 0.38, len: 0.27 },    // breast, lower
    { x: 0.2, y: 0.5, a: Math.PI + 0.2, len: 0.22 },       // belly
];
// page 2's few: the peacock, the kingfisher and the goldfinch
const GATHERED = [2, 4, 6];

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
// The fade moves by frames drawn, not by the clock: a slow frame while the art decodes holds
// the fade where it is instead of skipping it ahead. Art that arrived long before it is first drawn shows at once.
const ART_K = new Map();
const artIn = (name) => {
    const at = ART_AT.get(name);
    if (at === undefined) return 1;
    const now = performance.now();
    let p = ART_K.get(name);
    if (!p) ART_K.set(name, p = { k: now - at > 4000 ? 1 : 0, at: now });
    p.k = Math.min(1, p.k + Math.min(34, now - p.at) / 900); p.at = now;
    return p.k * p.k * (3 - 2 * p.k);
};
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

// The jay's branch is barked like each painting's own trees: dark, mid and
// light, measured from a patch of trunk in each (sky left out).
const SCENE_BARK = {
    gladeBack: [[3, 12, 16], [12, 32, 38], [44, 84, 86]],
    mossBack: [[15, 53, 48], [33, 82, 71], [74, 109, 84]],
    hollowBack: [[14, 21, 23], [30, 42, 44], [64, 84, 84]],
    oakBack: [[79, 50, 24], [161, 97, 32], [220, 150, 60]],
    duskBack: [[26, 25, 24], [54, 47, 40], [150, 100, 55]],
};

async function loadArt() {
    try {
        const res = await fetch('art/ch3/manifest.json', { cache: 'no-cache' });
        if (!res.ok) return;
        const m = await res.json();
        artFocus = m.focus || {};
        // (the light is sampled ahead of time and kept in the manifest, by file and version: sampling here
        // meant decoding every painting on the main thread as it arrived; a file not listed is sampled as before)
        const light = m.light || {};
        await Promise.all(Object.entries(m.layers || {}).map(([name, file]) => new Promise((done) => {
            const img = new Image();
            img.onload = () => {
                ART.set(name, img); ART_AT.set(name, performance.now()); layerCache.delete(name); SCENE_LIGHT[name] = light[file] || sampleLight(img);
                done();
            };
            img.onerror = done;
            img.src = 'art/ch3/' + file;
        })));
        // the depth maps (art/depth): the paintings turn a little in depth with the pointer
        await Promise.all(Object.entries(m.depth || {}).map(([name, file]) => new Promise((done) => {
            const img = new Image();
            img.onload = () => { DEPTHMAP.set(name, img); done(); };
            img.onerror = done;
            img.src = 'art/' + file + '?v=1';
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
    else paintPlaceholder(c, LW, LH);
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
    const m = PAD + 0.03 + halfW * spec.s * LH / LW;
    return { ...spec, x: Math.min(1 - m, Math.max(m, (f.x + spec.x * f.w) / LW)), y: (f.y + spec.y * f.h) / LH };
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
        if (ART.has(n)) { layer(n); if (depthGL && !reduceMotion) depthGL.warm(n); }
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

// ── Depth: the art layers move in 3D ──────────────────────────────────────
// Each back painting has a depth map (art/depth, from Depth Anything V2; white
// is near). A WebGL pass pushes near pixels further than far ones as the
// pointer moves, so the wood turns a little in depth instead of sliding flat.
// ZERO is the depth that stays put. Without WebGL or a map, the flat layer is drawn as before.
const DEPTHMAP = new Map();     // layer name → depth image
// the jay perches on his own modelled branch in front of the painting: ZERO sits
// a little in front of the wood behind him, so the far trees slide behind him
const ZERO = { gladeBack: 0.3, mossBack: 0.3, hollowBack: 0.35, oakBack: 0.35, duskBack: 0.2 };
const DEPTH_PUSH = 0.022;       // how far the nearest pixels move, as a fraction of the image
const depthGL = (() => {
    const cv = document.createElement('canvas');
    const gl = cv.getContext('webgl', { premultipliedAlpha: false, antialias: false });
    if (!gl) return null;
    const sh = (type, src) => { const o = gl.createShader(type); gl.shaderSource(o, src); gl.compileShader(o); return o; };
    const prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, `attribute vec2 p; varying vec2 v;
        void main() { v = p * 0.5 + 0.5; v.y = 1.0 - v.y; gl_Position = vec4(p, 0.0, 1.0); }`));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, `precision highp float;
        varying vec2 v; uniform sampler2D col, dep; uniform vec4 fit; uniform vec2 push; uniform float zero;
        void main() {
            vec2 uv = (v - fit.xy) / fit.zw;              // layer → image
            // step toward the displaced spot a few times, so near edges cover far ones
            vec2 q = uv;
            for (int i = 0; i < 4; i++) q = uv - push * (texture2D(dep, clamp(q, 0.0, 1.0)).r - zero);
            gl_FragColor = texture2D(col, clamp(q, 0.001, 0.999));
        }`));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const U = (n) => gl.getUniformLocation(prog, n);
    const u = { col: U('col'), dep: U('dep'), fit: U('fit'), push: U('push'), zero: U('zero') };
    gl.uniform1i(u.col, 0); gl.uniform1i(u.dep, 1);
    const tex = new Map();      // image → texture
    const texOf = (img) => {
        let t = tex.get(img);
        if (t) return t;
        t = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        tex.set(img, t);
        return t;
    };
    return { cv,
        // sends a backdrop and its depth map to the graphics card ahead of the scene that needs them
        warm(name) { const img = ART.get(name), dm = DEPTHMAP.get(name); if (img && dm) { texOf(img); texOf(dm); } },
        draw(name, dx, dy) {
        const img = ART.get(name), dm = DEPTHMAP.get(name);
        const w = Math.round(LW * LDPR), h = Math.round(LH * LDPR);
        if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
        gl.viewport(0, 0, w, h);
        const f = artFit(name);
        gl.uniform4f(u.fit, f.x / LW, f.y / LH, f.w / LW, f.h / LH);
        gl.uniform2f(u.push, -dx * DEPTH_PUSH, -dy * DEPTH_PUSH * 0.6);    // near moves the way the planes do, further
        gl.uniform1f(u.zero, ZERO[name] ?? 0.5);
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texOf(img));
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, texOf(dm));
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        return cv;
    } };
})();
/** A back layer, turned in depth by the pointer (dx, dy in -1..1) when it has a depth map. */
function depthLayer(name, dx, dy) {
    if (!depthGL || reduceMotion || !ART.has(name) || !DEPTHMAP.has(name)) return layer(name);
    return depthGL.draw(name, dx, dy);
}

// ── Characters ──────────────────────────────────────────────────────────────

// The jay's log, measured from the model: it runs along this axis under his
// feet; the model grows it into a limb toward a trunk off the page. FACE
// turns him so the log lies straight across the screen.
const BRANCH = { axis: [0.602, 0.798], centre: [0.01, 0.1, 0.233], ends: [-0.31, 0.29], r: 0.095,
    // his toes and talons come off too (below y, within along/side of the log's middle)
    talons: { y: 0.24, along: 0.3, side: 0.25 },
    // the limb itself, modelled (art/ch3/branch.glb, its trunk cut away): where he perches on it
    // (out toward its tip), the turn that levels it there, its scale to his height, and how
    // strongly its normal map shapes the bark
    model: 'art/ch3/branch.glb?v=5', fit: { perch: [-0.52, 0.017, 0.025], level: 0, scale: 5, normal: 12, bright: 1.7, run: [3, 14] } };
const FACE = 0.924;
const LOG_Y = 0.1;      // the branch's centre line, above his feet's origin

// His rig, measured from the model: his eyes, and where his head turns on his neck.
const RIG = {
    eyes: [[-0.088, 0.882, 0.414], [0.073, 0.877, 0.41]], eyeR: 0.022,
    neck: [0.72, 0.82, 0.0, 0.18], pivot: [0, 0.78, 0.2],
    habit: 'bird',      // quick snaps of the head, double blinks (model3d.js HABITS)
};

const MODELS = {
    jay: createModel('art/ch3/jay.glb?v=6', { follow: 0, breath: 0.01, reflect: true, branch: BRANCH, rig: RIG }),
};

const FIMG = FEATHERS.map((f) => { const i = new Image(); i.src = `art/ch3/feathers/${f.file}.webp?v=3`; return i; });

// Each feather graded to a painting's light (cached per layer), and a soft
// blurred copy of it for its glow: the emission, bloomed.
const GRADED = new Map(), GLOWS = [];
const hasFilter = typeof document.createElement('canvas').getContext('2d').filter === 'string';
function graded(i, back) {
    const img = FIMG[i], L = SCENE_LIGHT[back];
    if (!L) return img;
    const key = back + i;
    let cv = GRADED.get(key);
    if (cv) return cv;
    const h = Math.min(512, img.naturalHeight), w = Math.round(h * img.naturalWidth / img.naturalHeight);
    cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const g = cv.getContext('2d');
    g.drawImage(img, 0, 0, w, h);
    const rgb = (c, a) => `rgba(${c.map((v) => Math.round(v * 255)).join(',')},${a})`;
    // a little less saturated, then lit as the painting is: its key light, its shadows' colour
    g.globalCompositeOperation = 'saturation'; g.fillStyle = 'rgba(128,128,128,0.32)'; g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'multiply'; g.fillStyle = rgb(L.key, 0.55); g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'soft-light'; g.fillStyle = rgb(L.sky, 0.35); g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'destination-in'; g.drawImage(img, 0, 0, w, h);
    GRADED.set(key, cv);
    return cv;
}
function glowOf(i) {
    if (GLOWS[i] !== undefined) return GLOWS[i];
    const img = FIMG[i];
    if (!hasFilter) return (GLOWS[i] = null);
    const h = 160, w = Math.round(h * img.naturalWidth / img.naturalHeight), p = 24;
    const cv = document.createElement('canvas'); cv.width = w + p * 2; cv.height = h + p * 2;
    const g = cv.getContext('2d');
    g.filter = 'blur(9px)';
    g.drawImage(img, p, p, w, h);
    g.filter = 'none';
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = `rgba(${FEATHERS[i].colour},0.55)`; g.fillRect(0, 0, cv.width, cv.height);
    return (GLOWS[i] = { cv, pad: p / h });
}

/** A feather with its quill at (x, y), pointing along angle a (0 = up), graded
    to the scene's painting and glowing its owner's colour. */
function drawFeather(i, x, y, a, len, glow, alpha = 1, flip = false, back = null) {
    const img = FIMG[i];
    if (!img.naturalWidth || alpha <= 0) return;
    const f = FEATHERS[i];
    const w = len * img.naturalWidth / img.naturalHeight;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a);
    if (glow > 0) light(ctx, 0, -len * 0.5, len * 0.8, `rgba(${f.colour},0.4)`, glow * alpha, 'screen');
    ctx.rotate((f.tilt || 0) * (flip ? -1 : 1));
    ctx.globalAlpha *= alpha;
    ctx.drawImage(back ? graded(i, back) : img, -w / 2, -len, w, len);
    const gl = glow > 0 && glowOf(i);
    if (gl) {
        // the bloom: the feather's own light, blurred, over itself
        const pw = gl.pad * len;
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha *= Math.min(1, glow * 0.75);    // already holds alpha and the scene's fade
        ctx.drawImage(gl.cv, -w / 2 - pw, -len - pw, w + pw * 2, len + pw * 2);
    }
    ctx.restore();
}

// Sparkles shed by the feathers (screen space): glints that twinkle and drift up.
const glints = [];
function shed(x, y, len, colour, n = 1, burst = 0) {
    for (let k = 0; k < n; k++) {
        const ang = Math.random() * TAU, v = burst * (0.3 + Math.random());
        glints.push({ x, y, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v - len * (0.08 + Math.random() * 0.12),
            r: Math.max(0.7, len * (0.01 + Math.random() * 0.015)), life: 0, max: 0.9 + Math.random() * 0.9, colour, p: Math.random() * TAU });
    }
}
/** Sparkles along a feather on screen, from quill (x0, y0) to tip (x1, y1); rate per second. */
function shedAlong(x0, y0, x1, y1, colour, rate) {
    if (reduceMotion || Math.random() > rate * frameDt) return;
    const u = 0.2 + Math.random() * 0.8;
    shed(x0 + (x1 - x0) * u + (Math.random() - 0.5) * 6, y0 + (y1 - y0) * u, Math.hypot(x1 - x0, y1 - y0), colour);
}
function drawGlints(dt) {
    if (!glints.length) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let k = glints.length - 1; k >= 0; k--) {
        const g = glints[k];
        g.life += dt;
        if (g.life >= g.max) { glints.splice(k, 1); continue; }
        g.x += g.vx * dt; g.y += g.vy * dt; g.vx *= 0.96; g.vy = g.vy * 0.96 - 6 * dt;
        const u = g.life / g.max, a = Math.sin(u * Math.PI) * (0.55 + 0.45 * Math.sin(g.life * 14 + g.p));
        const r = g.r * (0.6 + 0.4 * Math.sin(u * Math.PI));
        // a four-pointed glint: a bright dot and two thin rays
        ctx.globalAlpha = a;
        ctx.fillStyle = `rgba(${g.colour},0.9)`;
        ctx.beginPath(); ctx.arc(g.x, g.y, r * 0.55, 0, TAU); ctx.fill();
        ctx.fillStyle = 'rgba(255,250,235,0.95)';
        ctx.fillRect(g.x - r * 2.4, g.y - 0.5, r * 4.8, 1);
        ctx.fillRect(g.x - 0.5, g.y - r * 2.4, 1, r * 4.8);
    }
    ctx.restore();
}

/** Feather i where it lies on the jay (layer units); flip mirrors it. */
function coatSpot(i, jx, jy, sz, flip, t) {
    const c = COAT[i], m = flip ? -1 : 1;
    const a = (c.a + Math.sin(t * 1.2 + i * 1.7) * 0.02) * m;
    return { x: jx + c.x * sz * m, y: jy - c.y * sz, a, len: c.len * sz * COAT_SCALE };
}

// The full coat: each owner's feather is worn several times over, larger than life,
// every copy glowing. The copies are scattered over his wing, shoulder and breast,
// each at another feather's place, nudged and turned a little (fixed, so the coat
// is the same each visit); they lie under the eight that can be given back.
const COAT_SCALE = 1.35;
const COPIES = 4;
const SCATTER = (() => {
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const out = [];
    for (let i = 0; i < COAT.length; i++) for (let k = 0; k < COPIES; k++) {
        const slot = (i + 1 + k * 2 + Math.floor(rnd() * 2)) % COAT.length;
        out.push({ i, slot, dx: (rnd() - 0.5) * 0.12, dy: (rnd() - 0.5) * 0.1, da: (rnd() - 0.5) * 0.6, s: 0.72 + rnd() * 0.22, p: rnd() * TAU });
    }
    // shuffled, so no colour sits in one layer
    for (let k = out.length - 1; k > 0; k--) { const j = Math.floor(rnd() * (k + 1)); [out[k], out[j]] = [out[j], out[k]]; }
    return out;
})();

// The plume behind him (model units, as COAT): each feather twice more, fanned up
// and back out of his back, and once again, short, behind his head like a crest.
const PLUME = (() => {
    let seed = 11;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const out = [], n = COAT.length;
    const order = [5, 2, 7, 4, 0, 3, 6, 1];    // colours spread round the fan
    // the back: two rings of eight, from straight up to well back over the tail
    for (let r = 0; r < 2; r++) order.forEach((i, k) => {
        const u = (k + (r ? 0.5 : 0) + (rnd() - 0.5) * 0.4) / n;
        out.push({ i: order[(k + r * 3) % n], x: 0.06 - u * 0.07 + (rnd() - 0.5) * 0.02, y: 0.44 + (1 - u) * 0.08,
            a: -0.25 - u * 1.25 + (rnd() - 0.5) * 0.15, len: (r ? 0.27 : 0.32) * (0.85 + rnd() * 0.25), p: rnd() * TAU });
    });
    // behind the head: a small crest, up and back
    order.forEach((i, k) => {
        const u = (k + (rnd() - 0.5) * 0.4) / n;
        out.push({ i, x: 0.12 - u * 0.1, y: 0.76 - u * 0.04 + (rnd() - 0.5) * 0.02, a: 0.1 - u * 1.1, len: 0.2 * (0.85 + rnd() * 0.3), p: rnd() * TAU });
    });
    return out;
})();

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
// Chapter I's music bed, crossfaded into itself; a chime on each page; a note per feather.

const NOTES = [523, 587, 659, 784, 880, 1047, 1175, 1319];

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
        // a feather given back (its own note, rising), and the jay left plain: a low, open fifth
        lift(i) { const f = NOTES[i]; tone(f, 0.9, 0.02); tone(f * 2, 1.2, 0.008, 'sine', 0.12); },
        plain() { tone(196, 3.4, 0.03); tone(294, 3.0, 0.016, 'sine', 0.1); },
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

// ── The feathers (page 4) ───────────────────────────────────────────────────

const panelEl = $('jyPanel'), sayEl = $('jyLine'), keysEl = $('jyKeys'), tipEl = $('jyTip');
// each feather: on him, or gone (k: 0 → 1 as it fades away; below 0 while it waits its turn)
const fs = FEATHERS.map(() => ({ gone: false, k: 0, sparks: [] }));
let taken = 0, hover = -1;
let hits = [];          // the coat's feathers on screen, last frame: { i, x0, y0, x1, y1, r }
// The feathers held up in a row (pages 2 and 3): the one under the pointer, or tapped, shows
// whose it is and its colour in a small glass box above it.
let rowHits = [], rowHover = -1;
const rowTipEl = $('jyRowTip');
function pickRow(x, y) {
    for (const h of rowHits) {
        const dx = h.x1 - h.x0, dy = h.y1 - h.y0;
        const u = Math.max(0, Math.min(1, ((x - h.x0) * dx + (y - h.y0) * dy) / (dx * dx + dy * dy || 1)));
        if (Math.hypot(x - h.x0 - u * dx, y - h.y0 - u * dy) < h.r) return h.i;
    }
    return -1;
}
function rowTip(i) {
    if (i === rowHover) return;
    rowHover = i;
    rowTipEl.classList.toggle('on', i >= 0);
    if (i < 0) return;
    const f = FEATHERS[i];
    rowTipEl.innerHTML = `<b>${f.owner}</b>${f.tint}`;
    rowTipEl.style.setProperty('--c', f.colour);
    placeRowTip();
}
/** Above the feather's tip, kept inside the screen. */
function placeRowTip() {
    const h = rowHits.find((q) => q.i === rowHover);
    if (!h) return;
    const w = rowTipEl.offsetWidth / 2 + 8;
    const x = Math.max(w, Math.min(innerWidth - w, (h.x0 + h.x1) / 2));
    rowTipEl.style.transform = `translate(${x}px, ${Math.max(70, Math.min(h.y0, h.y1) - 14)}px) translate(-50%, -100%)`;
}

function say(html) {
    sayEl.innerHTML = html;
    sayEl.classList.remove('new'); void sayEl.offsetWidth; sayEl.classList.add('new');
}

// keyboard and screen readers: a button per feather
FEATHERS.forEach((f, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = `Give back ${f.owner.toLowerCase()}’s feather`;
    b.addEventListener('click', () => take(i));
    keysEl.append(b);
});

/** A feather goes back to its owner: it brightens, lifts and is gone. delay (s)
    staggers the ones that go on their own on page 5. */
function take(i, delay = 0) {
    const f = fs[i];
    if (f.gone) return;
    Object.assign(f, { gone: true, k: -delay, sparks: [] });
    taken++;
    keysEl.children[i].disabled = true;
    if (hover === i) { hover = -1; tipEl.hidden = true; canvas.style.cursor = ''; }
    const h = hits.find((q) => q.i === i);
    if (h && !delay) shed(h.x0 + (h.x1 - h.x0) * 0.5, h.y0 + (h.y1 - h.y0) * 0.5, Math.hypot(h.x1 - h.x0, h.y1 - h.y0), FEATHERS[i].colour, 22, 70);
    if (!delay) {
        say(`<b>${FEATHERS[i].owner}</b>${FEATHERS[i].line}`);
        openLens(i);
        sound.lift(i);
    }
    // the last one stays up, its owner in the glass, until the reader goes on
    if (taken === FEATHERS.length && BEATS[beat].feathers) setTimeout(() => {
        if (!BEATS[beat].feathers) return;
        clearTimeout(openLens.t);
        nextBtn.classList.add('ready');
        sound.plain();
    }, 1100);
}
function takeAll() {
    let d = 0;
    fs.forEach((f, i) => { if (!f.gone) { take(i, d); d += 0.35; } });
}
function resetFeathers() {
    for (const f of fs) Object.assign(f, { gone: false, k: 0, sparks: [] });
    taken = 0;
    for (const b of keysEl.children) b.disabled = false;
    say('');     // no prompt: the panel stays out of sight until a feather is taken
}
resetFeathers();

// The lens (as Chapter II's spyglass): the owner in a round glass, their
// feather behind it, glowing their colour.
// the owners' portraits, art/ch3/birds/<name>.webp
const BIRD_ART = true;
const lensEl = $('jyLens'), lensBird = $('jyLensBird'), lensFeather = $('jyLensFeather');
function openLens(i) {
    const f = FEATHERS[i];
    // snap back to closed with no transition, so every tap plays the scale-up from the start
    lensEl.classList.add('reset');
    lensEl.classList.remove('open');
    lensEl.style.setProperty('--c', f.colour);
    lensEl.style.setProperty('--tilt', `${-28 + (f.tilt || 0) * 57}deg`);
    lensFeather.src = `art/ch3/feathers/${f.file}.webp?v=3`;
    lensEl.classList.toggle('nobird', true);
    if (BIRD_ART) {
        lensBird.onload = () => lensEl.classList.remove('nobird');
        lensBird.onerror = () => lensEl.classList.add('nobird');
        lensBird.src = `art/ch3/birds/${f.file.replace(/^f\d_/, '')}.webp`;
    }
    lensBird.alt = f.owner;
    lensEl.hidden = false;
    void lensEl.offsetWidth;
    lensEl.classList.remove('reset');
    void lensEl.offsetWidth;
    lensEl.classList.add('open');
    clearTimeout(openLens.t);
    openLens.t = setTimeout(closeLens, 4200);
}
function closeLens() { clearTimeout(openLens.t); lensEl.classList.remove('open'); }

function showPanel(on) {
    panelEl.hidden = !on;
    if (!on) closeLens();
    if (!on) { hover = -1; tipEl.hidden = true; canvas.style.cursor = ''; return; }
    if (taken === FEATHERS.length) nextBtn.classList.add('ready');
}

/** The coat feather under a point on screen, or -1. A feather's own (widened) shape wins,
    the topmost first; failing that, a tap anywhere on his plumage (the fan behind, the gaps
    between) takes the nearest feather still on him, within half a feather's length. */
function pick(x, y) {
    let best = -1, bestD = Infinity;
    for (let k = hits.length - 1; k >= 0; k--) {
        const h = hits[k], dx = h.x1 - h.x0, dy = h.y1 - h.y0;
        const u = Math.max(0, Math.min(1, ((x - h.x0) * dx + (y - h.y0) * dy) / (dx * dx + dy * dy || 1)));
        const d = Math.hypot(x - h.x0 - u * dx, y - h.y0 - u * dy);
        if (d < h.r * 1.6) return h.i;
        const reach = Math.hypot(dx, dy) * 0.5;
        if (d < reach && d < bestD) { bestD = d; best = h.i; }
    }
    return best;
}

addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse' && rowHits.length && phase === 'watch' && !aboutOpen) {
        const r = e.target === canvas ? pickRow(e.clientX, e.clientY) : -1;
        rowTip(r);
        canvas.style.cursor = r >= 0 ? 'pointer' : '';
    }
    if (panelEl.hidden || phase !== 'watch') return;
    const i = pick(e.clientX, e.clientY);
    hover = i;
    canvas.style.cursor = i >= 0 ? 'pointer' : '';
    tipEl.hidden = i < 0;
    if (i < 0) return;
    tipEl.textContent = FEATHERS[i].owner;
    tipEl.style.setProperty('--c', FEATHERS[i].colour);
    tipEl.style.transform = `translate(${e.clientX + 16}px, ${e.clientY - 38}px)`;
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
    rowTip(-1);
    document.body.classList.toggle('reading', p === 'read');
    const b = BEATS[beat];
    if (p === 'watch' && fade >= 1) sceneT = 0;
    const last = beat === MORAL - 1 || beat === BEATS.length - 1;    // the coda's last page goes back to the moral
    nextBtn.querySelector('span').firstChild.nodeValue = p === 'watch' && last ? 'The moral' : 'Continue';
    backBtn.disabled = beat <= 1 && p === 'read' && !more;
    const n = subs(b).length;
    if (!b.card && !b.coda) progressEl.style.width = `${((beat - 1) * 2 + (p === 'watch' ? 2 : 1 + (n ? more / n : 0) * 0.5)) / (STORY * 2) * 100}%`;
    showPanel(!!b.feathers && p === 'watch');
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
    lineEl.innerHTML = (b.line || '') + subs(b).map((t) => ` <span class="sub">${t}</span>`).join('');
    setMore(startPhase === 'watch' && !!b.sub);
    nextBtn.classList.remove('ready');
    setPhase(b.card ? 'watch' : startPhase);
    if (b.after) takeAll();
    glints.length = 0;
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
    if (BEATS[beat].card === 'moral') resetFeathers();
    show(1);
});
nextBtn.addEventListener('click', advance);
backBtn.addEventListener('click', retreat);
veil.addEventListener('click', advance);
// a click on the scene moves on too; on page 4 it gives back the feather under it
canvas.addEventListener('click', (e) => {
    const b = BEATS[beat];
    if (b.feathers && phase === 'watch') { const i = pick(e.clientX, e.clientY); if (i >= 0) take(i); return; }
    // a feather in the row: show whose it is (a tap elsewhere puts the box away and moves on)
    if (rowHits.length && phase === 'watch') { const i = pickRow(e.clientX, e.clientY); if (i >= 0) { rowTip(i); return; } }
    if (!b.card) advance();
});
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

function planeTransform(depth, zoom) {
    const ox = -px * PAD * W * depth * 0.85;
    const oy = -py * PAD * H * depth * 0.6;
    const z = zoom * (1 + depth * 0.004);
    return { z, x: W / 2 + ox - (LW / 2) * z, y: H / 2 + oy - (LH / 2) * z, ox, oy };
}

/** The jay's placement this frame: on the oak he comes in close while he's being looked at. */
let closeK = 0;
function jaySpec(name, S) {
    let spec = S.jay;
    if (S.tall && W < H) spec = { ...spec, ...S.tall };
    if (S.close && closeK > 0) {
        const e = ease(closeK), a = S.jay, b = S.close;
        spec = { x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e, s: a.s + (b.s - a.s) * e, flip: b.flip };
    }
    // smaller on a tall screen; where even that can't fit, he's centred
    spec = { ...spec, s: spec.s * Math.min(1, 0.45 + 0.55 * W / H) };
    const c = place(name, spec, 0.5);
    if (PAD + 0.03 + 0.5 * spec.s * LH / LW > 0.5) c.x = 0.5;
    return c;
}

function drawScene(name, alpha, t, st, scale = 1) {
    const S = SCENES[name];
    const zoom = (reduceMotion ? 1 : 1.045 - 0.045 * ease(Math.min(1, st / 14))) * scale;
    const back = S.layers[0];
    const depth = DEPTH[back];
    const main = name === scene;
    const lightOf = SCENE_LIGHT[back];
    const tr = planeTransform(depth, zoom);
    ctx.save();
    ctx.setTransform(DPR * tr.z, 0, 0, DPR * tr.z, DPR * tr.x, DPR * tr.y);
    ctx.globalAlpha = alpha;
    // the pointer, plus a slow drift so a still screen (or a phone) still shows the depth
    const k = ART.has(back) ? artIn(back) : 0;
    if (k < 1) ctx.drawImage(ghost(back), 0, 0, LW, LH);
    if (k > 0) { ctx.globalAlpha = alpha * k; ctx.drawImage(depthLayer(back, px + Math.sin(t * 0.21) * 0.25, py + Math.sin(t * 0.17 + 1) * 0.15), 0, 0, LW, LH); ctx.globalAlpha = alpha; }
    const T = ctx.getTransform();
    const toScreen = (x, y) => [(T.a * x + T.c * y + T.e) / DPR, (T.b * x + T.d * y + T.f) / DPR];

    if (S.jay) {
        const m = MODELS.jay;
        const c = jaySpec(name, S);
        const flip = !!c.flip;
        // his feet are LOG_Y above the branch's centre line, which sits on the painting's spot
        const sz = c.s * LH, jx = c.x * LW, jy = c.y * LH + LOG_Y * sz;
        const live = main && BEATS[beat].feathers && phase === 'watch';
        if (main) hits = [];

        // the borrowed feathers, lying on him, each glowing its owner's colour
        const coat = !S.coat ? [] : S.coat === GATHERED.length ? GATHERED : FEATHERS.map((_, i) => i);
        const shine = (sp, i, rate) => {
            if (!main || fade < 1) return;
            const [x0, y0] = toScreen(sp.x, sp.y);
            const [x1, y1] = toScreen(sp.x + Math.sin(sp.a) * sp.len, sp.y - Math.cos(sp.a) * sp.len);
            shedAlong(x0, y0, x1, y1, FEATHERS[i].colour, rate);
        };
        const mine = S.coat === FEATHERS.length && (S.close || false);    // the oak: feathers can be given back
        const fan = S.coat === FEATHERS.length;    // the finished coat, worn in full
        // how a feather is showing: glow, alpha and lift (lift > 0 as it's given back)
        const state = (i) => {
            const f = fs[i];
            if (mine && f.gone) {
                const k = Math.max(0, f.k);
                if (k >= 1) return null;
                const e = ease(k);
                return { glow: 0.9 + Math.sin(Math.min(1, k * 2) * Math.PI) * 1.2, alpha: 1 - e, e };
            }
            const up = live && hover === i ? 1 : 0;
            return { glow: (fan ? 0.85 : 0.6) + 0.25 * Math.sin(t * 1.3 + i * 1.9) + up * 0.7, alpha: 1, e: 0, up };
        };
        // the plume: more of each feather standing up out of his back, and smaller
        // ones behind his head, drawn first so his body hides their quills
        if (fan) for (const c of PLUME) {
            if (!coat.includes(c.i)) continue;
            const st = state(c.i);
            if (!st) continue;
            const m = flip ? -1 : 1, sw = Math.sin(t * 1.1 + c.p) * 0.05;
            drawFeather(c.i, jx + (c.x * sz + st.e * 0.04 * sz) * m, jy - c.y * sz - st.e * 0.16 * sz, (c.a + sw) * m,
                c.len * sz * COAT_SCALE * (1 + st.e * 0.12 + (st.up || 0) * 0.06), st.glow * 0.5, st.alpha, flip, back);
        }

        if (m.ready()) {
            const b = m.box;
            // the branch runs out to the edge of the layer on its side
            const reach = (flip ? jx : LW - jx) / sz + 0.3;
            // a spanning branch also runs on behind him to the other edge
            const behind = c.span ? (flip ? LW - jx : jx) / sz + 0.3 : 0;
            const img = m.render(t, { face: FACE, px, py, light: lightOf, dim: S.dim || 0, main, reach, behind, bark: SCENE_BARK[back],
                pixels: sz * tr.z * DPR * (b.y1 - b.y0), glow: 0, glitter: 0 });
            ctx.save();
            ctx.translate(jx, jy);
            ctx.scale(flip ? -sz : sz, sz);
            ctx.globalAlpha *= m.shown;
            ctx.drawImage(img, b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
            ctx.restore();
        }

        if (fan) for (const c of SCATTER) {
            if (!coat.includes(c.i)) continue;
            const st = state(c.i);
            if (!st) continue;
            const sp = coatSpot(c.slot, jx, jy, sz, flip, t), m = flip ? -1 : 1;
            const sw = Math.sin(t * 1.1 + c.p) * 0.035;
            drawFeather(c.i, sp.x + (c.dx * sz + st.e * 0.04 * sz) * m, sp.y + c.dy * sz - st.e * 0.16 * sz, sp.a + (c.da + sw) * m,
                sp.len * c.s * (1 + st.e * 0.12 + (st.up || 0) * 0.06), st.glow * 0.4, st.alpha, flip, back);
        }
        for (const i of coat) {
            const f = fs[i], sp = coatSpot(i, jx, jy, sz, flip, t);
            if (mine && f.gone) {
                // given back: it brightens, lifts and fades
                if (main && f.k < 1) f.k += frameDt / 1.1;
                const k = Math.max(0, f.k);
                if (k >= 1) continue;
                const e = ease(k);
                drawFeather(i, sp.x + (flip ? -1 : 1) * e * 0.04 * sz, sp.y - e * 0.16 * sz, sp.a, sp.len * (1 + e * 0.12),
                    0.9 + Math.sin(Math.min(1, k * 2) * Math.PI) * 1.2, 1 - e, flip, back);
                continue;
            }
            const up = live && hover === i ? 1 : 0;
            drawFeather(i, sp.x, sp.y, sp.a, sp.len * (1 + up * 0.06), (fan ? 0.85 : 0.6) + 0.25 * Math.sin(t * 1.3 + i * 1.9) + up * 0.7, 1, flip, back);
            shine(sp, i, 1.6 + up * 4);
            if (live) {
                const [x0, y0] = toScreen(sp.x, sp.y);
                const [x1, y1] = toScreen(sp.x + Math.sin(sp.a) * sp.len, sp.y - Math.cos(sp.a) * sp.len);
                hits.push({ i, x0, y0, x1, y1, r: sp.len * 0.2 * T.a / DPR });
            }
        }
    }
    // the birds' own feathers, held up in a row (on page 3 only the ones he hasn't taken yet)
    if (main) rowHits = [];
    if (S.row) {
        const row = FEATHERS.map((_, i) => i).filter((i) => !S.row.left || !GATHERED.includes(i));
        // on a tall screen a long row wraps in two, lower down, so each feather stays big
        const rows = S.row.tall && W < H && row.length > 5 ? 2 : 1, per = Math.ceil(row.length / rows);
        const c = place(name, { x: S.row.x, y: rows > 1 ? S.row.tall : S.row.y, s: 0 }, 0);
        const spread = rows > 1 ? 0.56 : 0.42;
        const len = Math.min(S.row.len * LH, (W * 0.84) / per / spread) * (rows > 1 ? 1 : Math.min(1, 0.55 + 0.45 * W / H));
        const gap = len * spread, half = gap * per / 2;
        // two rows sit in the middle of the screen itself
        const cx = rows > 1 ? (W / 2 - tr.x) / tr.z : Math.min(Math.max(c.x * LW, (PAD + 0.03) * LW + half), (1 - PAD - 0.03) * LW - half);
        row.forEach((i, k) => {
            const f = FEATHERS[i], r = Math.floor(k / per), inRow = Math.min(per, row.length - r * per);
            const u = (k - r * per) - (inRow - 1) / 2 ;
            const cy = c.y * LH + (r - (rows - 1) / 2) * len * 1.08;
            const bob = Math.sin(t * 0.9 + i * 1.4) * len * 0.025;
            // its own sway in place of the painting's shift (screen px back into the layer)
            const sw = SWAY[i], dx = (sw.x - tr.ox) / tr.z, dy = (sw.y - tr.oy) / tr.z;
            const sp = { x: cx + u * gap + dx, y: cy + len / 2 + bob + dy, a: u * 0.06 + Math.sin(t * 0.7 + i) * 0.03 + sw.vx * 0.0006, len };
            const up = main && rowHover === i ? 1 : 0;
            drawFeather(i, sp.x, sp.y, sp.a, sp.len * (1 + up * 0.06), 0.55 + 0.2 * Math.sin(t * 1.2 + i) + up * 0.7, 1, false, back);
            if (main && fade >= 1) {
                const [x0, y0] = toScreen(sp.x, sp.y);
                const [x1, y1] = toScreen(sp.x + Math.sin(sp.a) * sp.len, sp.y - Math.cos(sp.a) * sp.len);
                rowHits.push({ i, x0, y0, x1, y1, r: sp.len * 0.21 * T.a / DPR });
                shedAlong(x0, y0, x1, y1, f.colour, 1.6);
            }
        });
    }
    ctx.restore();
    if (main && rowHover >= 0) placeRowTip();

    if (S.dim) {
        ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
        ctx.fillStyle = `rgba(6,12,14,${S.dim * alpha})`;
        ctx.fillRect(0, 0, W, H);
    }
}

let last = performance.now(), frameDt = 0;

// The floating feathers answer the pointer on their own: each on a loose spring,
// travelling less than the painting behind (k of its shift) but slower to settle,
// and each at its own stiffness, so they drift out of step with one another.
const SWAY = FEATHERS.map((_, i) => {
    const r = (n) => { const v = Math.sin(i * 12.9898 + n * 78.233) * 43758.5453; return v - Math.floor(v); };
    return { x: 0, y: 0, vx: 0, vy: 0, k: 0.35 + 0.3 * r(1), stiff: 4 + 5 * r(2), damp: 1.4 + 1.2 * r(3) };
});
function swayFeathers(dt) {
    const tx = -mx * PAD * W * 0.4 * 0.85, ty = -my * PAD * H * 0.4 * 0.6;
    for (const s of SWAY) {
        if (reduceMotion) { s.x = tx * s.k; s.y = ty * s.k; continue; }
        s.vx += (tx * s.k - s.x) * s.stiff * dt; s.vy += (ty * s.k - s.y) * s.stiff * dt;
        const d = Math.exp(-s.damp * dt);
        s.vx *= d; s.vy *= d;
        s.x += s.vx * dt; s.y += s.vy * dt;
    }
}

function frame(now) {
    if (aboutCovered) { last = now; requestAnimationFrame(frame); return; }
    const dt = Math.min(0.05, (now - last) / 1000);
    frameDt = dt;
    last = now;
    const t = now / 1000;
    // the scene's clock holds while the line is being read, so what plays in it (a walk-in, the
    // push-in) starts when the text lifts and is never seen part-done behind the text, then restarted
    if (phase !== 'read' || BEATS[beat]?.card) sceneT += dt;
    const k = reduceMotion ? 0.2 : 0.045;
    px += (mx - px) * k;
    py += (my - py) * k;
    swayFeathers(dt);
    fade = Math.min(1, fade + dt / 0.6);

    // on the oak, the jay comes in close while the birds look him over, and stays there
    const B = BEATS[beat];
    const near = B.after || B.feathers && phase === 'watch' ? 1 : 0;
    closeK += (near - closeK) * Math.min(1, dt * (reduceMotion ? 6 : 1.6));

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
    drawGlints(dt);
    drawParticles(reduceMotion ? dt * 0.3 : dt, t, SCENES[scene].dust * ease(fade), -px * PAD * W, -py * PAD * H);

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

window.aislop = { show, SCENES, ART, SCENE_LIGHT, SCENE_BARK, MODELS, FEATHERS, fs, take, place };
