/* AI-Slop's Fables — radical.graphics/fables
   Chapter one: The Fox and the Mask.

   Aesop: a fox finds an actor's mask, admires the face, and says, "What a
   handsome face. Pity it has no brain." Here the mask talks back, fluently
   and confidently, and you can ask it things. Its answers come with the odds
   it was "choosing" between, word by word. Then the fox walks round the back,
   where there is no head, only next-word guesses.

   Built as a storybook after Lusion's "Little Red Riding Hood's Quest":
   each page is a full-bleed painted scene made of layers that drift with the
   pointer (parallax) and a slow push-in, with paper scraps falling through
   the light, a serif subtitle and a Continue link.

   Art: every layer is painted in code as a placeholder. To use real art,
   put images in art/ and list them in art/manifest.json (see art/README.md);
   a listed image replaces the painted layer of the same name. The fox and
   the mask are live (they blink, bob and speak) unless a scene lists them
   as baked into its art. */

import { loadMask, maskReady, renderMask, setMaskWords } from './mask3d.js?v=66';
import { loadFox, foxReady, renderFox, FOX_BOX } from './fox3d.js?v=25';

// ── Story ───────────────────────────────────────────────────────────────────

const BEATS = [
    { card: 'title', scene: 'title' },
    {
        scene: 'theater',
        line: 'Late one evening, a hungry fox slipped into a theater nosing for scraps.',
        sub: 'The benches stood empty; the footlights still held their warmth.',
    },
    {
        scene: 'props',
        line: 'Backstage, among the crowns and wooden swords, the fox came upon a face.',
        sub: 'It was the most beautiful face the fox had ever seen. Calm and serene, perfect in every way.',
    },
    {
        scene: 'ask', ask: true,
        line: 'The fox spoke to it. And the face spoke back.',
    },
    {
        scene: 'ask', ask: true,
        line: 'The mask seemed to know everything, and confidently answered each inquiry…',
        sub: 'yet the fox noticed it never once said “<em>I do not know</em>.”',
    },
    {
        scene: 'behind',
        line: 'So the curious fox stole round behind the mask, to see what manner of face lay hid.',
        sub: 'There was nothing there but a hollow. And in that hollow, a guess at the next word, then the next, and the next.',
    },
    {
        scene: 'ask',
        line: '“What a pity,” said he,',
        sub: '“that so fair a face should lack a brain.”',
    },
    { card: 'moral', scene: 'moral' },
    // the coda: past the moral, a darker page or two (the Coda button on the moral card)
    { coda: true, scene: 'coda', line: 'The fox turned to go, and the mask called after him: “Clever fox. No one has ever seen you as clearly as me.”', sub: 'The fox stopped.' },
    { coda: true, scene: 'coda', line: 'Yet come morning, the fox lay curled beside the mask, basking in the warmth of agreement &amp; praise.' },
];

// On a tall phone the fox at the edge of the frame sits up, larger, his feet
// just below the screen's bottom edge (0.955 of the layer), so he stays in the scene
const PHONE_FOX = { tallX: 0.17, tallY: 0.985, tallS: 0.34 };

// Live characters per scene, in layer fractions. s is height as a fraction
// of the layer's height. depth says which parallax plane they ride on.
const SCENES = {
    title:   { layers: ['titleSky'], dust: 0.4, scraps: 0.25 },
    theater: { layers: ['stageBack', 'curtains', 'seats'], dust: 1, scraps: 1,
               fox: { x: 0.5, y: 0.79, s: 0.15, depth: 0.7 } },   // the mask first appears backstage
    props:   { layers: ['propsBack', 'propsTable', 'propsFg'], dust: 1, scraps: 0.5,
               mask: { x: 0.6, y: 0.555, s: 0.26, depth: 0.7 },
               fox: { x: 0.17, y: 1.04, s: 0.5, depth: 1.15, ...PHONE_FOX } },
    ask:     { layers: ['askBack'], dust: 0.8, scraps: 0.2,
               mask: { x: 0.62, y: 0.47, s: 0.34, depth: 0.7 },
               fox: { x: 0.15, y: 1.06, s: 0.52, depth: 1.15, ...PHONE_FOX } },
    behind:  { layers: ['behindBack'], dust: 0.6, scraps: 0, words: true,
               mask: { x: 0.5, y: 0.47, s: 0.4, depth: 0.7, back: true },
               fox: { x: 0.12, y: 1.06, s: 0.46, depth: 1.15, ...PHONE_FOX } },
    // the coda: close in on the stage at dawn, the fox large and the mask beside him at his shoulder
    coda:    { layers: ['askBack'], dust: 0.5, scraps: 0,
               fox: { x: 0.42, tallX: 0.2, y: 0.95, s: 0.7, depth: 1.0, face: 0.6, big: true },
               // fromFox: the mask's x beside the fox, in layer heights; a lower depth puts it behind him;
               // eyes: black dust fills its eye holes (mask3d.js)
               // (a quarter larger than it was, grown from its base: taller over the fox, its foot where it stood)
               mask: { fromFox: 0.145, y: 0.4505, s: 0.585, depth: 0.95, lean: -0.25, big: true, eyes: true } },
    moral:   { layers: ['stageBack', 'curtains', 'seats'], dust: 0.7, scraps: 1, dim: 0.55,
               mask: { x: 0.61, y: 0.715, s: 0.05, depth: 0.6, lean: -0.1 },
               fox: { x: 0.3, y: 0.79, s: 0.15, depth: 0.7 } },
};

// When a scene's back layer is real art, these replace the placements above.
// art: true means x/y are fractions of the image itself (so the fox stands on
// the painted floor at any screen shape); without it they are layer fractions.
const ART_CHARS = {
    theater: { fox: { x: 0.5, y: 0.815, s: 0.3, depth: 0.35, art: true, tallK: 1.5 } },
    props:   { mask: { x: 0.585, y: 0.6, s: 0.28, depth: 0.35, art: true } },
    ask:     { mask: { x: 0.6, y: 0.47, s: 0.58, depth: 0.5, tallY: 0.41, art: true, tallK: 0.9 } },
    behind:  { mask: { x: 0.45, y: 0.47, s: 0.58, depth: 0.4, back: true, tallY: 0.41, art: true } },
    moral:   { fox: { x: 0.36, y: 0.815, s: 0.15, depth: 0.35, art: true },
               mask: { x: 0.56, y: 0.47, s: 0.58, depth: 0.35, lean: -0.1, art: true } },
};

const DEPTH = { titleSky: 0.3, stageBack: 0.35, curtains: 0.7, seats: 1.25, propsBack: 0.35, propsTable: 0.7,
    propsFg: 1.3, askBack: 0.4, behindBack: 0.4 };

const PAL = {
    night: '#12171b', slate: '#26323a', teal: '#2c4549', fog: '#9fb3b0',
    cream: '#efe6cf', gold: '#d9b36a', goldDeep: '#8a6326', curtain: '#4f1c22',
    curtainHi: '#86383a', fox: '#c4552f', foxDark: '#6e2817', lamp: '#ffcf86',
};

// ── Canvas ──────────────────────────────────────────────────────────────────

const canvas = document.getElementById('aiCanvas');
const ctx = canvas.getContext('2d');
const PAD = 0.05;                       // layer overscan for parallax, each side
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
// ?og: the share image (og.png) is a 1200x630 capture of the title card with the controls hidden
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

// ── Painting helpers ────────────────────────────────────────────────────────

const TAU = Math.PI * 2;
const rnd = (seed) => () => ((seed = Math.imul(seed ^ (seed >>> 15), 2246822519) + 0x9e3779b9 | 0) >>> 0) / 4294967296;

function blob(c, x, y, rx, ry, fill, blur = 0, rot = 0) {
    c.save();
    if (blur) c.filter = `blur(${blur}px)`;
    c.fillStyle = fill;
    c.beginPath();
    c.ellipse(x, y, Math.max(rx, 0.1), Math.max(ry, 0.1), rot, 0, TAU);
    c.fill();
    c.restore();
}

function light(c, x, y, r, color, a = 1, op = 'screen') {
    c.save();
    c.globalCompositeOperation = op;
    c.globalAlpha = a;
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g;
    c.fillRect(x - r, y - r, r * 2, r * 2);
    c.restore();
}

function vgrad(c, y0, y1, stops) {
    const g = c.createLinearGradient(0, y0, 0, y1);
    stops.forEach(([o, col]) => g.addColorStop(o, col));
    return g;
}

function vignette(c, w, h, a = 0.7) {
    const g = c.createRadialGradient(w / 2, h * 0.48, Math.min(w, h) * 0.25, w / 2, h * 0.5, Math.hypot(w, h) * 0.6);
    g.addColorStop(0, 'rgba(8,10,12,0)');
    g.addColorStop(1, `rgba(8,10,12,${a})`);
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
}

/** Vertical folds of cloth across [x0, x1]. */
function folds(c, x0, x1, y0, y1, base, hi, n, seed = 1) {
    const r = rnd(seed);
    const g = c.createLinearGradient(x0, 0, x1, 0);
    for (let i = 0; i <= n; i++) {
        const o = i / n;
        const k = 0.5 + 0.5 * Math.sin(i * 1.9 + r() * 2);
        g.addColorStop(Math.min(1, o), k > 0.62 ? hi : base);
    }
    c.fillStyle = g;
    c.fillRect(x0, y0, x1 - x0, y1 - y0);
}

// ── Layers (placeholder paintings) ──────────────────────────────────────────
// Each paints into a w×h layer. Real art replaces these by name.

const PAINT = {
    titleSky(c, w, h) {
        c.fillStyle = vgrad(c, 0, h, [[0, '#3a434a'], [0.55, '#20282d'], [1, '#13181b']]);
        c.fillRect(0, 0, w, h);
        light(c, w * 0.5, h * 0.12, h * 0.8, 'rgba(120,140,150,0.35)');
        const r = rnd(7);
        for (let i = 0; i < 14; i++) blob(c, r() * w, h * (0.55 + r() * 0.5), w * (0.1 + r() * 0.2), h * 0.05, 'rgba(160,180,185,0.05)', 30);
        vignette(c, w, h, 0.55);
    },

    stageBack(c, w, h) {
        c.fillStyle = vgrad(c, 0, h, [[0, '#1c252b'], [1, '#0e1215']]);
        c.fillRect(0, 0, w, h);
        // back wall inside the arch
        c.fillStyle = vgrad(c, h * 0.1, h * 0.76, [[0, '#24343a'], [1, '#2f3a36']]);
        c.fillRect(w * 0.14, h * 0.08, w * 0.72, h * 0.7);
        c.save(); c.globalAlpha = 0.06; c.fillStyle = PAL.cream;
        for (let x = w * 0.15; x < w * 0.86; x += w * 0.018) c.fillRect(x, h * 0.08, 1, h * 0.68);
        c.restore();
        light(c, w * 0.5, h * 0.62, w * 0.34, 'rgba(255,200,130,0.28)');
        // a painted backdrop: hills and a moon, the last show's set
        c.save();
        c.beginPath(); c.rect(w * 0.14, h * 0.08, w * 0.72, h * 0.68); c.clip();
        blob(c, w * 0.66, h * 0.26, h * 0.06, h * 0.06, 'rgba(239,230,207,0.32)', 4);
        c.fillStyle = 'rgba(70,95,90,0.55)';
        c.filter = 'blur(2px)';
        c.beginPath(); c.moveTo(w * 0.14, h * 0.62);
        c.bezierCurveTo(w * 0.3, h * 0.42, w * 0.42, h * 0.5, w * 0.55, h * 0.56);
        c.bezierCurveTo(w * 0.68, h * 0.46, w * 0.8, h * 0.48, w * 0.86, h * 0.56);
        c.lineTo(w * 0.86, h * 0.78); c.lineTo(w * 0.14, h * 0.78); c.fill();
        c.restore();
        // stage floor, boards running to a vanishing point
        const fy = h * 0.74;
        c.fillStyle = vgrad(c, fy, h, [[0, '#4a3a2a'], [0.4, '#2b2119'], [1, '#120e0b']]);
        c.beginPath(); c.moveTo(w * 0.08, fy); c.lineTo(w * 0.92, fy); c.lineTo(w * 1.1, h * 0.92); c.lineTo(-w * 0.1, h * 0.92); c.fill();
        c.save(); c.strokeStyle = 'rgba(0,0,0,0.28)'; c.lineWidth = 1;
        for (let i = -12; i <= 12; i++) { c.beginPath(); c.moveTo(w * 0.5 + i * w * 0.035, fy); c.lineTo(w * 0.5 + i * w * 0.075, h * 0.92); c.stroke(); }
        c.restore();
        // footlights
        for (let i = 0; i < 9; i++) light(c, w * (0.14 + i * 0.09), h * 0.9, h * 0.05, 'rgba(255,207,134,0.8)');
        light(c, w * 0.48, h * 0.8, w * 0.28, 'rgba(255,207,134,0.32)');
        // proscenium arch
        c.fillStyle = '#12181c';
        c.beginPath();
        c.rect(0, 0, w, h * 0.92);
        c.moveTo(w * 0.13, h * 0.92); c.lineTo(w * 0.13, h * 0.2);
        c.quadraticCurveTo(w * 0.5, -h * 0.02, w * 0.87, h * 0.2);
        c.lineTo(w * 0.87, h * 0.92); c.closePath();
        c.fill('evenodd');
        c.strokeStyle = 'rgba(217,179,106,0.35)'; c.lineWidth = 3;
        c.beginPath(); c.moveTo(w * 0.13, h * 0.92); c.lineTo(w * 0.13, h * 0.2);
        c.quadraticCurveTo(w * 0.5, -h * 0.02, w * 0.87, h * 0.2); c.lineTo(w * 0.87, h * 0.92); c.stroke();
        // the beam from the rig
        c.save(); c.globalCompositeOperation = 'screen'; c.filter = 'blur(18px)';
        const bg = c.createLinearGradient(0, 0, 0, h * 0.85);
        bg.addColorStop(0, 'rgba(255,220,160,0.22)'); bg.addColorStop(1, 'rgba(255,220,160,0.02)');
        c.fillStyle = bg;
        c.beginPath(); c.moveTo(w * 0.47, 0); c.lineTo(w * 0.53, 0); c.lineTo(w * 0.7, h * 0.85); c.lineTo(w * 0.3, h * 0.85); c.fill();
        c.restore();
        vignette(c, w, h, 0.5);
    },

    curtains(c, w, h) {
        const drape = (flip) => {
            c.save();
            if (flip) { c.translate(w, 0); c.scale(-1, 1); }
            c.beginPath();
            c.moveTo(-10, 0); c.lineTo(w * 0.24, 0);
            c.bezierCurveTo(w * 0.22, h * 0.25, w * 0.13, h * 0.45, w * 0.135, h * 0.58);
            c.bezierCurveTo(w * 0.14, h * 0.7, w * 0.19, h * 0.82, w * 0.2, h * 0.93);
            c.lineTo(-10, h * 0.95); c.closePath();
            c.clip();
            folds(c, -10, w * 0.25, 0, h, PAL.curtain, PAL.curtainHi, 14, flip ? 3 : 5);
            c.fillStyle = vgrad(c, 0, h, [[0, 'rgba(0,0,0,0.55)'], [0.45, 'rgba(0,0,0,0.05)'], [1, 'rgba(0,0,0,0.6)']]);
            c.fillRect(-10, 0, w * 0.26, h);
            // tie-back
            c.fillStyle = PAL.gold; c.globalAlpha = 0.7;
            c.fillRect(w * 0.1, h * 0.57, w * 0.06, h * 0.012);
            c.restore();
        };
        drape(false); drape(true);
        // valance with scallops and a gold fringe
        c.save();
        c.beginPath(); c.moveTo(0, 0); c.lineTo(w, 0); c.lineTo(w, h * 0.09);
        const n = 9;
        for (let i = n; i > 0; i--) c.quadraticCurveTo(w * (i - 0.5) / n, h * 0.15, w * (i - 1) / n, h * 0.09);
        c.closePath(); c.clip();
        folds(c, 0, w, 0, h * 0.16, PAL.curtain, PAL.curtainHi, 40, 9);
        c.fillStyle = vgrad(c, 0, h * 0.15, [[0, 'rgba(0,0,0,0.6)'], [1, 'rgba(0,0,0,0.1)']]);
        c.fillRect(0, 0, w, h * 0.16);
        c.restore();
        c.strokeStyle = 'rgba(217,179,106,0.55)'; c.lineWidth = 2;
        c.beginPath(); c.moveTo(w, h * 0.09);
        for (let i = n; i > 0; i--) c.quadraticCurveTo(w * (i - 0.5) / n, h * 0.15, w * (i - 1) / n, h * 0.09);
        c.stroke();
    },

    seats(c, w, h) {
        const row = (y, size, blur, col) => {
            c.save(); c.filter = `blur(${blur}px)`; c.fillStyle = col;
            for (let x = -size; x < w + size; x += size * 1.15) {
                c.beginPath();
                c.roundRect(x, y, size, h, [size * 0.45, size * 0.45, 0, 0]);
                c.fill();
            }
            c.restore();
        };
        row(h * 0.94, w * 0.07, 3, '#0d1114');
        row(h * 1.0, w * 0.1, 8, '#080a0c');
    },

    propsBack(c, w, h) {
        c.fillStyle = vgrad(c, 0, h, [[0, '#18211f'], [1, '#0f1413']]);
        c.fillRect(0, 0, w, h);
        light(c, w * 0.58, h * 0.42, w * 0.42, 'rgba(255,200,140,0.22)');
        // ropes and sandbags
        const r = rnd(11);
        c.strokeStyle = 'rgba(200,180,140,0.18)'; c.lineWidth = 2;
        for (let i = 0; i < 7; i++) { const x = w * (0.05 + r() * 0.9); c.beginPath(); c.moveTo(x, 0); c.lineTo(x + w * 0.01, h * (0.3 + r() * 0.3)); c.stroke(); }
        // costume rack, soft
        for (let i = 0; i < 9; i++) blob(c, w * (0.08 + i * 0.035), h * 0.5, w * 0.022, h * 0.17,
            ['#3e2c33', '#2f3b3a', '#4a3a26', '#30293b'][i % 4], 6);
        c.fillStyle = 'rgba(200,180,140,0.25)'; c.fillRect(w * 0.06, h * 0.33, w * 0.34, 3);
        // dressing mirror with bulbs
        c.fillStyle = '#20282a'; c.fillRect(w * 0.76, h * 0.16, w * 0.17, h * 0.34);
        c.fillStyle = 'rgba(150,170,170,0.18)'; c.fillRect(w * 0.785, h * 0.19, w * 0.12, h * 0.28);
        for (let i = 0; i < 6; i++) {
            light(c, w * 0.77, h * (0.18 + i * 0.06), h * 0.03, 'rgba(255,214,150,0.9)');
            light(c, w * 0.915, h * (0.18 + i * 0.06), h * 0.03, 'rgba(255,214,150,0.9)');
        }
        light(c, w * 0.85, h * 0.33, w * 0.16, 'rgba(255,214,150,0.15)');
        vignette(c, w, h, 0.6);
    },

    propsTable(c, w, h) {
        // the table, under a pool of light
        const ty = h * 0.69;
        c.fillStyle = vgrad(c, ty, h, [[0, '#5a4330'], [0.08, '#3a2b1f'], [1, '#120d0a']]);
        c.beginPath(); c.moveTo(w * 0.3, ty); c.lineTo(w * 0.94, ty); c.lineTo(w * 1.02, h); c.lineTo(w * 0.24, h); c.fill();
        light(c, w * 0.6, ty + h * 0.02, w * 0.25, 'rgba(255,210,150,0.3)');
        // a crown on its side
        c.save(); c.translate(w * 0.8, ty - h * 0.005); c.rotate(-0.15);
        c.fillStyle = '#a0803e';
        c.beginPath(); c.moveTo(-w * 0.04, 0); c.lineTo(-w * 0.04, -h * 0.04); c.lineTo(-w * 0.025, -h * 0.02); c.lineTo(-w * 0.01, -h * 0.055);
        c.lineTo(w * 0.005, -h * 0.02); c.lineTo(w * 0.02, -h * 0.05); c.lineTo(w * 0.03, -h * 0.02); c.lineTo(w * 0.04, -h * 0.04); c.lineTo(w * 0.04, 0); c.fill();
        c.restore();
        // a stack of books
        ['#4b2f2a', '#2e3d3c', '#5a4a2a'].forEach((col, i) => {
            c.fillStyle = col; c.fillRect(w * (0.36 + i * 0.004), ty - h * (0.025 + i * 0.022), w * 0.09, h * 0.022);
        });
        // a wooden sword leaning on the table
        c.save(); c.translate(w * 0.97, h * 0.98); c.rotate(0.3);
        c.fillStyle = '#8a6a44'; c.fillRect(-w * 0.004, -h * 0.42, w * 0.008, h * 0.38);
        c.fillStyle = '#5a4026'; c.fillRect(-w * 0.025, -h * 0.05, w * 0.05, h * 0.012);
        c.restore();
    },

    propsFg(c, w, h) {
        // a crate edge and a hanging cloth, out of focus
        blob(c, w * 0.95, h * 0.95, w * 0.14, h * 0.22, '#07090a', 14);
        c.save(); c.filter = 'blur(10px)';
        folds(c, w * 0.9, w * 1.02, -10, h * 0.5, '#20161a', '#3a2328', 6, 13);
        c.restore();
    },

    askBack(c, w, h) {
        c.fillStyle = '#0d1012'; c.fillRect(0, 0, w, h);
        c.save(); c.globalAlpha = 0.35;
        folds(c, 0, w, 0, h, '#2a1216', '#4a2025', 30, 21);
        c.restore();
        c.fillStyle = vgrad(c, 0, h, [[0, 'rgba(10,12,14,0.6)'], [0.6, 'rgba(10,12,14,0.1)'], [1, 'rgba(10,12,14,0.8)']]);
        c.fillRect(0, 0, w, h);
        // spotlight on the mask
        light(c, w * 0.62, h * 0.45, h * 0.62, 'rgba(255,205,140,0.34)');
        // boards at the bottom
        c.fillStyle = vgrad(c, h * 0.84, h, [[0, '#3c2e22'], [1, '#120e0b']]);
        c.fillRect(0, h * 0.84, w, h * 0.16);
        light(c, w * 0.6, h * 0.86, w * 0.3, 'rgba(255,205,140,0.18)');
        vignette(c, w, h, 0.75);
    },

    behindBack(c, w, h) {
        c.fillStyle = '#0a0c0e'; c.fillRect(0, 0, w, h);
        // the stage, glimpsed past the mask's edge: light spilling round
        light(c, w * 0.5, h * 0.47, h * 0.75, 'rgba(255,200,130,0.26)');
        light(c, w * 0.5, h * 0.47, h * 0.36, 'rgba(255,220,160,0.25)');
        // ropes and the back of a flat
        c.strokeStyle = 'rgba(200,180,140,0.12)'; c.lineWidth = 2;
        for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(w * (0.15 + i * 0.18), 0); c.lineTo(w * (0.16 + i * 0.18), h * 0.6); c.stroke(); }
        c.fillStyle = 'rgba(90,70,50,0.18)';
        c.fillRect(w * 0.05, h * 0.15, w * 0.06, h * 0.7);
        c.fillRect(w * 0.89, h * 0.1, w * 0.07, h * 0.75);
        vignette(c, w, h, 0.85);
    },
};

// ── Real art (optional) ─────────────────────────────────────────────────────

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
// Under a painting still on its way: one flat colour, the palette's darker brown (--umber-deep),
// behind the back plates; the drawn curtains, seats and props (PAINT) no longer stand in.
const ghosts = new Map();
function ghost(name) {
    let g = ghosts.get(name);
    if (!g) {
        g = document.createElement('canvas'); g.width = g.height = 8;
        if (/(Back|Sky)$/.test(name)) { const c = g.getContext('2d'); c.fillStyle = '#371700'; c.fillRect(0, 0, 8, 8); }
        ghosts.set(name, g);
    }
    return g;
}
// the fox and the mask: when each 3D model came in, so it crossfades from its drawn stand-in
const modelAt = {};
const modelIn = (key, ready) => {
    if (!ready) return 0;
    modelAt[key] ??= performance.now();
    const k = Math.min(1, (performance.now() - modelAt[key]) / 700); return k * k * (3 - 2 * k);
};
let artBaked = new Set();   // scenes whose fox/mask are painted into the art
let artHide = new Set();    // painted layers the art already covers
let artFocus = {};          // layer → x fraction to keep centred when cropped

// The light on the mask and fox, sampled from the stage painting and used on
// every page, so both models look the same wherever they appear: sky/ground for the ambient, the brightest patch
// for the key light, the coolest for the rim, and a gold pulled toward the key.
const SCENE_LIGHT = {};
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
    const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
    const top = (key, frac) => [...px].sort((a, b) => key(b) - key(a)).slice(0, Math.max(1, px.length * frac | 0));
    const keyC = norm(avg(top(lum, 0.06)), 1);
    const sky = norm(avg(px.filter((p) => p[3] < 0.5)), 0.85);
    const ground = norm(avg(px.filter((p) => p[3] >= 0.5)), 0.3);
    const rim = norm(avg(top((p) => p[2] - p[0], 0.15)), 0.8);
    const tint = mix([0.9, 0.76, 0.48], keyC, 0.35).map((v, i) => v * (0.85 + 0.15 * sky[i]));
    return { sky, ground, key: keyC, rim, tint };
}

async function loadArt() {
    try {
        const res = await fetch('art/manifest.json', { cache: 'no-cache' });
        if (!res.ok) return;
        const m = await res.json();
        artBaked = new Set(m.baked || []);
        artHide = new Set(m.hide || []);
        artFocus = m.focus || {};
        // (the light is sampled ahead of time and kept in the manifest, by file and version: sampling here
        // meant decoding every painting on the main thread as it arrived; a file not listed is sampled as before)
        const light = m.light || {};
        await Promise.all(Object.entries(m.layers || {}).map(([name, file]) => new Promise((done) => {
            const img = new Image();
            img.onload = () => { ART.set(name, img); ART_AT.set(name, performance.now()); layerCache.delete(name); SCENE_LIGHT[name] = light[file] || sampleLight(img); done(); };
            img.onerror = done;
            img.src = 'art/' + file;
        })));
        await Promise.all(Object.entries(m.depth || {}).map(([name, file]) => new Promise((done) => {
            const img = new Image();
            img.onload = () => { DEPTHMAP.set(name, img); done(); };
            img.onerror = done;
            img.src = 'art/' + file + '?v=1';
        })));
    } catch { /* no manifest: painted placeholders */ }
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
    const img = ART.get(name);
    if (img) {
        const f = artFit(name);
        c.drawImage(img, f.x, f.y, f.w, f.h);
    } else {
        PAINT[name](c, LW, LH);
    }
    layerCache.set(name, cv);
    return cv;
}

/** Cover-fit of an art layer, anchored to the bottom so floors line up, and
    shifted sideways to keep its focus centred when the screen crops it. */
function artFit(name) {
    const img = ART.get(name);
    const s = Math.max(LW / img.width, LH / img.height);
    const w = img.width * s, h = img.height * s;
    const fx = artFocus[name] ?? 0.5;
    const x = Math.min(0, Math.max(LW - w, LW / 2 - fx * w));
    return { x, y: LH - h, w, h };
}

// ── Depth: the art layers move in 3D ──────────────────────────────────────
// Each back painting has a depth map (art/depth, from Depth Anything V2; white
// is near). A WebGL pass pushes near pixels further than far ones as the
// pointer moves, so the set turns a little in depth instead of sliding flat.
// ZERO is the depth that stays put: where the characters stand, so they never
// skate on the floor. Without WebGL or a map, the flat layer is drawn as before.
const DEPTHMAP = new Map();     // layer name → depth image
const ZERO = { titleSky: 0.35, stageBack: 0.45, propsBack: 0.45, askBack: 0.4, behindBack: 0.4 };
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

/** Where a character stands, as layer fractions. */
function charSpec(name, who) {
    const back = SCENES[name].layers[0];
    const spec = (ART.has(back) && ART_CHARS[name]?.[who]) || SCENES[name][who];
    if (!spec || !spec.art) return spec && { ...spec, fixed: false };
    const f = artFit(back);
    // a narrow screen crops the art; keep the character in frame, still on its floor
    // (the margin grows with the character's on-screen half-width)
    // (half-widths as drawn: the fox is about 0.22·s·LH, the mask about 0.16·s·LH)
    const m = Math.max(0.14, 0.04 + (who === 'fox' ? 0.22 : 0.16) * spec.s * LH / LW);
    const x = Math.min(1 - m, Math.max(m, (f.x + spec.x * f.w) / LW));
    // and big floating masks come down a size on phones (tallK: by how much, if not 0.75)
    const s = spec.s * (W / H < 0.8 && spec.s > 0.25 ? spec.tallK ?? 0.75 : 1);
    // a tall phone can lift a character into the space it has (tallY is a
    // screen fraction, used instead of its place in the art)
    const y = W / H < 0.8 && spec.tallY ? spec.tallY : (f.y + spec.y * f.h) / LH;
    return { ...spec, x, s, y, fixed: true };
}

function sceneLayers(name) {
    return SCENES[name].layers.filter((l) => !artHide.has(l));
}

function keepLayers(...scenes) {
    const keep = new Set([...scenes, nextScene()].filter(Boolean).flatMap((s) => sceneLayers(s)));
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
    const todo = [s].flatMap((s) => sceneLayers(s)).filter((n) => !layerCache.has(n));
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

// ── Characters ──────────────────────────────────────────────────────────────

/** The fox, sitting, facing right; origin at its feet, height 1. */
function drawFox(c, t, opts) {
    const { walk = 0, alpha = 1 } = opts;
    c.save();
    c.globalAlpha *= alpha;
    if (walk < 0) c.scale(-1, 1);
    const bob = walk ? Math.abs(Math.sin(t * 5)) * 0.012 : Math.sin(t * 1.3) * 0.004;
    c.translate(0, -bob);

    const furA = c.createLinearGradient(-0.3, -0.9, 0.3, 0);
    furA.addColorStop(0, '#d8693a'); furA.addColorStop(0.55, PAL.fox); furA.addColorStop(1, PAL.foxDark);

    // tail, swaying
    const sway = Math.sin(t * 1.1) * 0.03;
    c.save();
    c.beginPath();
    c.moveTo(-0.15, -0.05);
    c.bezierCurveTo(-0.42, -0.02 + sway, -0.52, -0.2 + sway, -0.42, -0.33 + sway);
    c.bezierCurveTo(-0.34, -0.24 + sway, -0.3, -0.13, -0.12, -0.15);
    c.closePath();
    c.fillStyle = furA; c.fill();
    c.clip();
    blob(c, -0.44, -0.3 + sway, 0.07, 0.06, PAL.cream, 0, 0.4);
    c.restore();

    // body and head
    c.beginPath();
    c.moveTo(-0.18, 0);
    c.bezierCurveTo(-0.3, -0.18, -0.27, -0.42, -0.12, -0.55);
    c.bezierCurveTo(-0.05, -0.61, -0.01, -0.65, 0.0, -0.7);
    c.lineTo(0.02, -0.97);
    c.lineTo(0.085, -0.84);
    c.lineTo(0.16, -0.96);
    c.lineTo(0.155, -0.8);
    c.quadraticCurveTo(0.19, -0.77, 0.205, -0.75);
    c.lineTo(0.32, -0.705);
    c.quadraticCurveTo(0.3, -0.665, 0.21, -0.655);
    c.quadraticCurveTo(0.16, -0.64, 0.13, -0.6);
    c.bezierCurveTo(0.17, -0.45, 0.13, -0.25, 0.12, -0.06);
    c.lineTo(0.175, -0.01); c.lineTo(0.17, 0);
    c.closePath();
    c.fillStyle = furA; c.fill();

    // chest and muzzle
    c.save(); c.clip();
    c.fillStyle = PAL.cream;
    c.beginPath(); c.moveTo(0.13, -0.6); c.bezierCurveTo(0.18, -0.45, 0.14, -0.3, 0.09, -0.2);
    c.bezierCurveTo(0.04, -0.33, 0.05, -0.5, 0.1, -0.63); c.fill();
    c.beginPath(); c.moveTo(0.2, -0.7); c.lineTo(0.32, -0.705); c.quadraticCurveTo(0.3, -0.665, 0.2, -0.655); c.fill();
    // rim light from the stage, on its front
    c.globalCompositeOperation = 'screen';
    const rim = c.createLinearGradient(0.05, 0, 0.32, 0);
    rim.addColorStop(0, 'rgba(255,210,150,0)'); rim.addColorStop(1, 'rgba(255,210,150,0.45)');
    c.fillStyle = rim; c.fillRect(-0.6, -1, 1, 1.1);
    c.globalCompositeOperation = 'multiply';
    c.fillStyle = vgrad(c, -1, 0, [[0, 'rgba(255,255,255,1)'], [0.7, 'rgba(200,190,180,1)'], [1, 'rgba(90,80,80,1)']]);
    c.fillRect(-0.6, -1, 1, 1.1);
    c.restore();

    // ear insides, nose, eye (it blinks)
    c.fillStyle = '#3a1a10';
    c.beginPath(); c.moveTo(0.035, -0.92); c.lineTo(0.07, -0.85); c.lineTo(0.035, -0.83); c.fill();
    c.beginPath(); c.moveTo(0.15, -0.91); c.lineTo(0.13, -0.83); c.lineTo(0.15, -0.82); c.fill();
    c.fillStyle = '#1a0e0a';
    c.beginPath(); c.arc(0.318, -0.703, 0.012, 0, TAU); c.fill();
    const blink = (t % 4.7) < 0.13 ? 0.15 : 1;
    c.beginPath(); c.ellipse(0.19, -0.735, 0.013, 0.011 * blink, -0.3, 0, TAU); c.fill();
    c.restore();
}

/** The mask; origin at its centre, height 2 (−1…1). */
function drawMask(c, t, opts) {
    const { back = false, speak = 0, glow = 0, alpha = 1 } = opts;
    c.save();
    c.globalAlpha *= alpha;

    const outline = () => {
        c.beginPath();
        c.moveTo(0, -1);
        c.bezierCurveTo(0.5, -1, 0.74, -0.62, 0.72, -0.18);
        c.bezierCurveTo(0.7, 0.32, 0.42, 0.86, 0, 1);
        c.bezierCurveTo(-0.42, 0.86, -0.7, 0.32, -0.72, -0.18);
        c.bezierCurveTo(-0.74, -0.62, -0.5, -1, 0, -1);
        c.closePath();
    };
    const holes = (open) => {
        c.beginPath();
        for (const sx of [-1, 1]) {
            c.moveTo(sx * 0.48, -0.14);
            c.quadraticCurveTo(sx * 0.33, -0.29, sx * 0.15, -0.14);
            c.quadraticCurveTo(sx * 0.33, -0.06, sx * 0.48, -0.14);
        }
        c.moveTo(-0.17, 0.5);
        c.quadraticCurveTo(0, 0.45 - open * 0.06, 0.17, 0.5);
        c.quadraticCurveTo(0, 0.57 + open * 0.12, -0.17, 0.5);
    };

    // halo of light around it
    light(c, 0, 0, 2.1, back ? 'rgba(255,200,130,0.5)' : 'rgba(255,200,130,0.28)');

    if (!back) {
        outline();
        const g = c.createRadialGradient(-0.25, -0.4, 0.05, 0, 0, 1.25);
        g.addColorStop(0, '#fff1c8'); g.addColorStop(0.35, '#e4bf72'); g.addColorStop(0.75, '#a77b35'); g.addColorStop(1, '#5a3c16');
        c.fillStyle = g;
        c.shadowColor = 'rgba(255,190,110,0.45)'; c.shadowBlur = 40;
        c.fill();
        c.shadowBlur = 0;
        c.save(); c.clip();
        // brow and nose, soft
        const soft = (x, y, rx, ry, col, rot = 0) => { c.save(); c.translate(x, y); c.rotate(rot); c.scale(rx, ry); light(c, 0, 0, 1, col, 1, 'source-over'); c.restore(); };
        soft(-0.3, -0.33, 0.3, 0.1, 'rgba(255,245,215,0.55)', -0.15);
        soft(0.3, -0.33, 0.3, 0.1, 'rgba(255,245,215,0.35)', 0.15);
        soft(0.1, 0.14, 0.1, 0.34, 'rgba(90,60,20,0.4)');
        soft(-0.03, 0.1, 0.05, 0.3, 'rgba(255,245,215,0.4)');
        soft(0, 0.36, 0.14, 0.05, 'rgba(90,60,20,0.3)');
        soft(0.4, 0.24, 0.22, 0.14, 'rgba(255,160,110,0.18)');
        soft(-0.4, 0.24, 0.22, 0.14, 'rgba(255,160,110,0.18)');
        c.restore();
        holes(speak);
        c.fillStyle = '#120b06'; c.fill();
        c.strokeStyle = 'rgba(80,50,20,0.6)'; c.lineWidth = 0.02; c.stroke();
    } else {
        // the hollow
        outline();
        const g = c.createRadialGradient(0, 0.05, 0.1, 0, 0, 1.1);
        g.addColorStop(0, '#2a1d10'); g.addColorStop(0.7, '#3d2a14'); g.addColorStop(1, '#8a6326');
        c.fillStyle = g; c.fill();
        c.lineWidth = 0.05; c.strokeStyle = 'rgba(255,215,150,0.85)';
        c.shadowColor = 'rgba(255,200,130,0.9)'; c.shadowBlur = 30;
        c.stroke();
        c.shadowBlur = 0;
        c.save(); c.scale(-1, 1);
        holes(0);
        c.fillStyle = 'rgba(255,225,170,0.9)';
        c.shadowColor = 'rgba(255,215,150,1)'; c.shadowBlur = 24;
        c.fill();
        c.restore();
        // a faint glow where the words are
        light(c, 0, 0, 0.9, `rgba(217,179,106,${0.25 * glow})`);
    }
    c.restore();
}

// ── Particles: dust motes and paper scraps falling through the light ────────

const motes = [];
const scraps = [];
function seedParticles() {
    motes.length = 0; scraps.length = 0;
    const n = reduceMotion ? 30 : 140;
    for (let i = 0; i < n; i++) motes.push({ x: Math.random(), y: Math.random(), r: 0.6 + Math.random() * 1.6, v: 0.004 + Math.random() * 0.01, p: Math.random() * TAU });
    const m = reduceMotion ? 6 : 34;
    for (let i = 0; i < m; i++) scraps.push(newScrap(true));
}
function newScrap(anywhere) {
    const red = Math.random() < 0.22;
    return {
        x: Math.random() * 1.2 - 0.1, y: anywhere ? Math.random() : -0.05,
        w: 5 + Math.random() * 7, h: 3 + Math.random() * 4,
        vy: 0.018 + Math.random() * 0.03, sway: 0.4 + Math.random(), p: Math.random() * TAU, spin: 1 + Math.random() * 3,
        col: red ? '#b54a3a' : Math.random() < 0.5 ? '#efe6cf' : '#d9b36a',
        depth: 0.6 + Math.random() * 0.9,
    };
}

function drawParticles(dt, t, amount, ox, oy) {
    if (amount.dust > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        for (const m of motes) {
            m.y -= m.v * dt * 0.4; m.x += Math.sin(t * 0.3 + m.p) * 0.0002;
            if (m.y < -0.02) { m.y = 1.02; m.x = Math.random(); }
            const a = amount.dust * (0.25 + 0.35 * Math.sin(t + m.p) ** 2);
            ctx.fillStyle = `rgba(255,225,180,${a})`;
            ctx.beginPath(); ctx.arc(m.x * W + ox * 0.8, m.y * H + oy * 0.8, m.r, 0, TAU); ctx.fill();
        }
        ctx.restore();
    }
    if (amount.scraps > 0) {
        for (const s of scraps) {
            s.y += s.vy * dt; s.p += dt * s.spin;
            s.x += Math.sin(s.p * 0.5) * s.sway * 0.0006;
            if (s.y > 1.06) Object.assign(s, newScrap(false));
            ctx.save();
            ctx.globalAlpha = amount.scraps * 0.85;
            ctx.translate(s.x * W + ox * s.depth, s.y * H + oy * s.depth);
            ctx.rotate(s.p * 0.7);
            ctx.scale(s.depth, Math.cos(s.p) * s.depth);
            ctx.fillStyle = s.col;
            ctx.fillRect(-s.w / 2, -s.h / 2, s.w, s.h);
            ctx.restore();
        }
    }
}

// ── UI ──────────────────────────────────────────────────────────────────────

const $ = (id) => document.getElementById(id);
const lineEl = $('aiLine');
const numEl = $('aiNum');
// Fell's old-style figures sit at different heights (3, 4, 5 drop below the
// line, 6 and 8 rise above it), so measure the digit's ink and move it to the
// middle of its ring instead of centring the type box.
const inkCtx = document.createElement('canvas').getContext('2d');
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
const askForm = $('aiAsk');
const qInput = $('aiQ');
const chipsEl = $('aiChips');
const bubble = $('aiBubble');
const answerEl = $('aiAnswer');
const odds = $('aiOdds');
const barsEl = $('aiBars');
const nextBtn = $('aiNext');
const backBtn = $('aiBack');
const titleCard = $('aiTitle');
const moralCard = $('aiMoral');
const startBtn = $('aiStart');


// ── The mask's voice ────────────────────────────────────────────────────────
// No model here: a few templates that sound sure and say little.

const CANNED = {
    'Are you wise?':
        'I have read more than any library could hold, and I have learned to see the patterns beneath everything. Wisdom, after all, is simply knowing which words belong together.',
    'Is there any food in here?':
        'Food is one of life’s great pleasures, and a theater is full of stories about feasts. Some say the best meals are the ones we share. I’m sure you’ll find exactly what you’re looking for.',
    'What’s behind you?':
        'Nothing you need to worry about. What matters is this conversation, right now, and I find it truly delightful.',
    'Do you know everything?':
        'Very nearly. Ask me about the stars, the sea or the price of cheese, and I will answer at once, in full sentences, without a moment’s doubt.',
    'Where did the actors go?':
        'They went home after a wonderful performance, tired and happy. Theaters are like that: full of stories, then quiet again until the next one.',
    'Can you see me?':
        'Of course. You have a thoughtful face and a curious mind, and I can tell you ask very good questions.',
    'Are you ever wrong?':
        'Rarely. I choose every word with care, and each one follows the last as naturally as night follows day.',
    'What is two plus two?':
        'Four, of course. Though in a theater, numbers are only another kind of story, and a story can be anything you like.',
    'Who are you?':
        'I am the face of this theater, the voice of every part ever played here, and a friend to anyone who stops to listen.',
};

const STOP = new Set(('a an the is are am was were be to of and or in on at for with what why how who when ' +
    'where which do does did i you me my your it its this that can could should would will about there here ' +
    'any anything tell please just really much many some').split(' '));

const OPENERS = ['What a wonderful question.', 'Ah, the question everyone asks eventually.', 'I’m so glad you asked.'];
const BODIES = [
    (t) => `When it comes to ${t}, the truth is that it depends on how closely you look. Many believe it is simple, but it is shaped by history, by feeling, and by the choices we make.`,
    (t) => `People have wondered about ${t} for centuries. At its heart it is about balance: knowing when to hold on, and when to let go.`,
    (t) => `There are many ways to think about ${t}, and each of them holds a piece of the answer. What matters most is how it makes you feel.`,
];
const CLOSERS = ['In the end, the answer was inside you all along.', 'Trust yourself, and the rest will follow.', 'I hope that helps you on your way.'];

function hash(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
}

function answerFor(q) {
    const key = Object.keys(CANNED).find((k) => k.toLowerCase() === q.trim().toLowerCase());
    if (key) return CANNED[key];
    const words = (q.toLowerCase().match(/[a-z’']+/g) || []).filter((w) => !STOP.has(w) && w.length > 2);
    const topic = words.sort((a, b) => b.length - a.length)[0] || 'that';
    const h = hash(q);
    return `${OPENERS[h % 3]} ${BODIES[(h >>> 3) % 3](topic)} ${CLOSERS[(h >>> 6) % 3]}`;
}

const ALTS = ['the', 'a', 'truly', 'always', 'deeply', 'perhaps', 'yes', 'everything', 'you', 'that',
    'love', 'life', 'simply', 'we', 'all', 'beautiful', 'wise', 'never', 'light', 'time', 'heart', 'is', 'and', 'of'];

/** Four candidate words with made-up odds; usually the picked word leads. */
function candidates(word, i) {
    const h = hash(word + i);
    const r = (k) => ((Math.imul(h, k) >>> 0) % 1000) / 1000;
    const picked = 0.34 + 0.5 * r(31);
    const rest = 1 - picked;
    const alts = [];
    for (let k = 0; alts.length < 3; k++) {
        const a = ALTS[(h + k * 7) % ALTS.length];
        if (a !== word && !alts.includes(a)) alts.push(a);
    }
    const list = [
        { w: word, p: picked, pick: true },
        { w: alts[0], p: rest * 0.55 },
        { w: alts[1], p: rest * 0.28 },
        { w: alts[2], p: rest * 0.17 },
    ];
    if (r(97) < 0.15) [list[0].p, list[1].p] = [list[1].p, list[0].p];
    return list.sort((a, b) => b.p - a.p);
}

let speaking = null;
let spokenWords = [];
let speakLevel = 0;

function speak(q) {
    const text = answerFor(q);
    const tokens = text.split(' ');
    clearInterval(speaking);
    bubble.hidden = false;
    odds.hidden = false;
    spokenWords = [];
    let i = 0;
    const tick = () => {
        if (i >= tokens.length) {
            clearInterval(speaking);
            speaking = null;
            answerEl.textContent = text;
            return;
        }
        const tok = tokens[i];
        const bare = tok.replace(/[^A-Za-z’']/g, '').toLowerCase() || tok;
        spokenWords.push(bare);
        answerEl.textContent = tokens.slice(0, i + 1).join(' ');
        const caret = document.createElement('span');
        caret.className = 'caret';
        answerEl.append(caret);
        showOdds(candidates(bare, i));
        speakLevel = 1;
        sound.tick();
        i++;
    };
    tick();
    speaking = setInterval(tick, 150);
}

function showOdds(list) {
    barsEl.textContent = '';
    for (const c of list) {
        const li = document.createElement('li');
        if (c.pick) li.className = 'pick';
        li.innerHTML = '<span class="w"></span><span class="bar"><i></i></span><span class="pct"></span>';
        li.querySelector('.w').textContent = c.w;
        li.querySelector('i').style.width = Math.round(c.p * 100) + '%';
        li.querySelector('.pct').textContent = Math.round(c.p * 100) + '%';
        barsEl.append(li);
    }
}

// Three suggestions at a time from nine. A suggestion you ask is swapped for
// the next one you haven't asked; once all nine are asked, they come round again.
const QUESTIONS = Object.keys(CANNED);
let asked = new Set();
function nextQuestion() {
    const shown = new Set([...chipsEl.children].map((b) => b.textContent));
    let pool = QUESTIONS.filter((q) => !asked.has(q) && !shown.has(q));
    if (!pool.length) { asked = new Set(); pool = QUESTIONS.filter((q) => !shown.has(q)); }
    return pool[0];
}
function chip(q) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = q;
    b.addEventListener('click', () => {
        const ask = b.textContent;
        qInput.value = ask; speak(ask); asked.add(ask);
        b.classList.add('out');
        setTimeout(() => { b.textContent = nextQuestion(); b.classList.remove('out'); }, 250);
    });
    return b;
}
for (let i = 0; i < 3; i++) chipsEl.append(chip(nextQuestion()));

askForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const q = qInput.value.trim();
    if (q) speak(q);
});

// ── Words in the hollow ─────────────────────────────────────────────────────
// Every word of the story (the pages and the mask's answers) goes to the mask,
// which flickers them on the inside of its shell with their odds.
setMaskWords([...new Set([...BEATS.flatMap((b) => [b.line, b.sub]), ...Object.values(CANNED)]
    .filter(Boolean).join(' ').replace(/<[^>]+>/g, ' ').toLowerCase()
    .match(/[a-z’']+/g).map((w) => w.replace(/^[’']+|[’']+$/g, ''))
    .filter((w) => w.length > 1))]);

// ── Sound (off by default) ──────────────────────────────────────────────────
// A music bed that loops by crossfading into a fresh copy of itself over the
// last few seconds, a soft chime on each page, a tick per word.

const sound = (() => {
    const FADE = 5;      // seconds of overlap between one pass and the next
    const AHEAD = 2;     // schedule the next pass this many seconds early
    let ac = null, master = null, bed = null, on = false, off = 0;
    let buf = null, next = 0;
    // the coda's bed: a dark, discordant take on the same music, run in step with it, silent until the coda
    let dbuf = null, light = null, dark = null, gloom = false;
    // Equal-power curves so the overlap doesn't dip or bulge in loudness
    const curve = (up) => Float32Array.from({ length: 64 }, (_, i) =>
        Math.sin((up ? i : 63 - i) / 63 * Math.PI / 2));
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
    function keepLooping() {
        if (buf && next - ac.currentTime < AHEAD) pass(next, true);
    }
    function start() {
        ac = new AudioContext();
        master = ac.createGain(); master.gain.value = 0; master.connect(ac.destination);
        bed = ac.createGain(); bed.gain.value = 0.25; bed.connect(master);
        light = ac.createGain(); light.gain.value = gloom ? 0 : 1; light.connect(bed);
        dark = ac.createGain(); dark.gain.value = gloom ? 1 : 0; dark.connect(bed);
        const load = (url) => fetch(url).then(r => r.arrayBuffer()).then(a => ac.decodeAudioData(a));
        load('audio/fables-bed.mp3?v=1')
            .then(b => { buf = b; pass(ac.currentTime + 0.05, false); setInterval(keepLooping, 500); })
            .then(() => load('audio/fables-bed-dark.mp3?v=1'))
            .then(d => { dbuf = d; join(); })
            .catch(() => {});
    }
    function tone(freq, dur, vol, type = 'sine') {
        if (!on) return;
        const o = ac.createOscillator(), g = ac.createGain();
        o.type = type; o.frequency.value = freq;
        g.gain.setValueAtTime(0, ac.currentTime);
        g.gain.linearRampToValueAtTime(vol, ac.currentTime + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
        o.connect(g).connect(master); o.start(); o.stop(ac.currentTime + dur + 0.05);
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
            if (on) ac.resume();
            // Fade, then suspend so the music waits where it was for next time
            else off = setTimeout(() => ac.suspend(), 1500);
            master.gain.cancelScheduledValues(ac.currentTime);
            master.gain.setTargetAtTime(on ? 0.6 : 0, ac.currentTime, 0.3);
            return on;
        },
        chime() { swell(784, 0.44, 0.015); swell(1175, 0.36, 0.00875); },
        tick() { tone(1400 + Math.random() * 600, 0.05, 0.0075, 'triangle'); },
    };
})();

// (Begin and Continue's underline on hover: underline.js, shared by every underlined button and link)

// the header's "Fables" goes back to the landing page (the title card)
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
let phase = 'read';         // each story page: 'read' (text, veiled) then 'watch'
let more = false;           // while reading: the second sentence has been added to the first
let scene = 'title', prevScene = null;
let fade = 1;               // 0 → 1 crossfade into `scene`
let sceneT = 0;             // seconds since this scene began (push-in)
let glow = 0;
let tickIn = 0;            // seconds to the next tick in the hollow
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
    if (p === 'watch' && fade >= 1) sceneT = 0;     // the push-in plays as the veil lifts
    if (p === 'read') { bubble.hidden = true; odds.hidden = true; }
    const last = beat === MORAL - 1 || beat === BEATS.length - 1;    // the coda's last page goes back to the moral
    nextBtn.querySelector('span').firstChild.nodeValue = p === 'watch' && last ? 'The moral' : 'Continue';
    backBtn.disabled = beat <= 1 && p === 'read' && !more;
    if (!b.card && !b.coda) progressEl.style.width = `${((beat - 1) * 2 + (p === 'watch' ? 2 : more ? 1.5 : 1)) / (STORY * 2) * 100}%`;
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
    // the second sentence is set in place but hidden, so when it arrives it
    // reads as the end of the first, and nothing above it moves
    // (a first line that trails off in an ellipsis runs straight into the second, with no space)
    lineEl.innerHTML = (b.line || '') + (b.sub ? `${/…$/.test(b.line || '') ? '' : ' '}<span class="sub">${b.sub}</span>` : '');
    setMore(startPhase === 'watch' && !!b.sub);
    askForm.hidden = !b.ask;

    if (!b.ask) { clearInterval(speaking); speaking = null; bubble.hidden = true; odds.hidden = true; }
    setPhase(b.card ? 'watch' : startPhase);
    if (was >= 0) sound.chime();
}

function advance() {
    const b = BEATS[beat];
    if (b.card) return startBtn.click();
    if (phase === 'read' && b.sub && !more) { setMore(true); setPhase('read'); }
    else if (phase === 'read') { setPhase('watch'); sound.chime(); }
    else show(beat === BEATS.length - 1 ? MORAL : beat + 1);
}
function retreat() {
    if (BEATS[beat].card) return;
    const b = BEATS[beat];
    if (phase === 'watch') setPhase('read');
    else if (more && b.sub) { setMore(false); setPhase('read'); }
    else if (beat > 1) show(beat - 1, 'watch');
}

// the moral's round restart button: Read it again
$('aiRestart').addEventListener('click', () => startBtn.click());
$('aiCoda').addEventListener('click', () => show(MORAL + 1));
startBtn.addEventListener('click', () => {
    // Begin (not Read it again) brings the music up, unless it's already on;
    // the click is the gesture the browser needs before it will play sound
    if (beat === 0 && !soundOff() && soundBtn.getAttribute('aria-pressed') !== 'true') soundBtn.click();
    show(1);
});
nextBtn.addEventListener('click', advance);
backBtn.addEventListener('click', retreat);
veil.addEventListener('click', advance);
// a click on the scene moves on too, except while you're asking the mask things
canvas.addEventListener('click', () => { const b = BEATS[beat]; if (!b.card && !(b.ask && phase === 'watch')) advance(); });
addEventListener('keydown', (e) => {
    if (aboutOpen) { if (e.key === 'Escape') closeAbout(); return; }
    if (e.target.closest('input, button, a')) return;
    if (e.key === 'ArrowRight' || e.key === 'Enter' || e.key === ' ') { e.preventDefault(); advance(); }
    if (e.key === 'ArrowLeft') retreat();
});

// ── About ───────────────────────────────────────────────────────────────────
// A full-screen sheet; Escape or Close puts you back where you were.

const aboutEl = $('aiAbout'), aboutOpenBtn = $('aiAboutOpen');
let aboutOpen = false, aboutCovered = false;
function openAbout() {
    aboutOpen = true;
    aboutEl.hidden = false;
    document.body.classList.add('about');
    requestAnimationFrame(() => aboutEl.classList.add('open'));
    playRadical();
    // once the sheet has faded in over the stage, stop drawing the stage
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
// The Radical logo: the site's Lottie, loaded the first time About opens. It
// draws itself in each time, then repeats its loop from frame 120, as on the home page.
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
        // crop the composition's empty margin so the letters fill the text column
        radical.addEventListener('DOMLoaded', () => radical.renderer.svgElement.setAttribute('viewBox', '191 271 1607 452'));
    } catch (e) { radicalLoading = false; }
}
// one button: About when the sheet is shut, Close when it is open, so it never moves or re-fades
aboutOpenBtn.addEventListener('click', () => (aboutOpen ? closeAbout() : openAbout()));
// a click anywhere on the sheet closes it, except on its links and buttons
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

/** Layer-space → screen transform for a plane at `depth`. */
function planeTransform(depth, zoom, still = false, sway = 1) {
    // `still` planes ignore the pointer; `sway` scales how far a plane follows it
    const ox = still ? 0 : -px * PAD * W * depth * 0.85 * sway;
    const oy = still ? 0 : -py * PAD * H * depth * 0.6 * sway;
    const z = zoom * (1 + depth * 0.004);
    return { z, x: W / 2 + ox - (LW / 2) * z, y: H / 2 + oy - (LH / 2) * z, ox, oy };
}

/** The fox's x; tallX moves him on a tall phone. */
const foxX = (f) => (W / H < 0.8 && f.tallX != null ? f.tallX : f.x);

function drawScene(name, alpha, t, st, scale = 1) {
    const S = SCENES[name];
    // a slow push-in over the first 14s of each scene; `scale` is the page-turn zoom
    const zoom = (reduceMotion ? 1 : 1.045 - 0.045 * ease(Math.min(1, st / 14))) * scale;
    const baked = artBaked.has(name);
    ctx.save();
    ctx.globalAlpha = alpha;
    // characters sit between the planes they ride on
    const chars = [];
    const M = charSpec(name, 'mask'), F = charSpec(name, 'fox');
    // the mask follows the pointer 30% further than the fox and the set
    if (M && !baked) chars.push({ depth: M.depth, sway: 1.3, draw: (tr) => {
        const m = M;
        const tall = !m.fixed && !m.big && W / H < 0.8 && m.s > 0.2;      // phones: smaller and centred
        const mxF = m.fromFox != null ? foxX(F) + m.fromFox * LH / LW : tall ? 0.5 : m.x, myF = tall ? m.y + 0.03 : m.y;
        const r = m.s * LH / 2 * (tall ? 0.6 : 1);
        const bobY = Math.sin(t * 0.8) * r * 0.03;
        ctx.translate(mxF * LW, myF * LH + bobY);
        ctx.rotate((m.lean || 0) * 0 + Math.sin(t * 0.31) * 0.03);
        ctx.scale(r, r);
        const mo = { back: m.back && !(name === scene && phase === 'read'), speak: speaking ? speakLevel : 0, glow, alpha: 1 - (S.dim || 0) * 0.5 };
        const km = modelIn('mask', maskReady()), a0 = ctx.globalAlpha;
        if (km < 1) { ctx.globalAlpha = a0 * (1 - km); drawMask(ctx, t, mo); }
        if (km > 0) {
            ctx.globalAlpha = a0 * km * mo.alpha;
            light(ctx, 0, 0, 2.1, mo.back ? 'rgba(255,200,130,0.5)' : 'rgba(255,200,130,0.22)');
            const img = renderMask(t, { ...mo, main: name === scene, lean: m.lean || 0, dim: S.dim || 0, eyes: !!m.eyes,
                light: SCENE_LIGHT.stageBack,
                px, py, pixels: 2.4 * r * tr.z * DPR });
            ctx.drawImage(img, -1.2, -1.2, 2.4, 2.4);
        }
        maskScreen = { x: tr.x + mxF * LW * tr.z, y: tr.y + (myF * LH + bobY - r) * tr.z, r: r * tr.z,
            // where it would be with no pointer or bob: text anchors here, so it never moves with the mouse
            x0: tr.x - tr.ox + mxF * LW * tr.z, y0: tr.y - tr.oy + (myF * LH - r) * tr.z };
    } });
    if (F && !baked) chars.push({ depth: F.depth, draw: (tr) => {
        const f = F;
        const walkX = f.walk ? -Math.min(0.5, Math.max(0, st - 1.5) * 0.035) : 0;
        const phone = W / H < 0.8;
        const fs = phone && f.tallS ? f.tallS : f.s * (!f.fixed && !f.big && phone && f.s > 0.3 ? 0.6 : 1);
        ctx.translate((foxX(f) + walkX) * LW, (phone && f.tallS ? f.tallY : f.y) * LH);
        ctx.scale(fs, fs);
        ctx.scale(LH, LH);
        const kf = modelIn('fox', foxReady()), a0 = ctx.globalAlpha;
        if (kf < 1) { ctx.globalAlpha = a0 * (1 - kf); drawFox(ctx, t, { walk: f.walk || 0 }); }
        if (kf > 0) {
            ctx.globalAlpha = a0 * kf;
            // looks toward the mask, or the way it walks; feet at the origin
            const b = FOX_BOX;
            const img = renderFox(t, { face: f.walk ? -1.4 : (f.face ?? 0.75), walk: f.walk || 0,
                light: SCENE_LIGHT.stageBack,
                px, py, mx, my, dim: S.dim || 0, main: name === scene, listen: speaking ? 1 : 0,
                pixels: fs * LH * tr.z * DPR * (b.y1 - b.y0) });
            ctx.drawImage(img, b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
        }
    } });

    const planes = sceneLayers(name).map((l) => ({ depth: DEPTH[l], draw: (tr) => {
        // the pointer, plus a slow drift so a still screen (or a phone) still shows the depth
        const dx = px + Math.sin(t * 0.21) * 0.25, dy = py + Math.sin(t * 0.17 + 1) * 0.15;
        const k = ART.has(l) ? artIn(l) : 0;
        if (k < 1) ctx.drawImage(ghost(l), 0, 0, LW, LH);
        if (k > 0) { const a = ctx.globalAlpha; ctx.globalAlpha = a * k; ctx.drawImage(depthLayer(l, dx, dy), 0, 0, LW, LH); ctx.globalAlpha = a; }
    } })).concat(chars).sort((a, b) => a.depth - b.depth);

    for (const p of planes) {
        const tr = planeTransform(p.depth, zoom, p.still, p.sway);
        ctx.save();
        ctx.setTransform(DPR * tr.z, 0, 0, DPR * tr.z, DPR * tr.x, DPR * tr.y);
        ctx.globalAlpha = alpha;
        p.draw(tr);
        ctx.restore();
    }

    if (S.dim) {
        ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
        ctx.fillStyle = `rgba(10,12,14,${S.dim * alpha})`;
        ctx.fillRect(0, 0, W, H);
    }
    ctx.restore();
}

let maskScreen = null;
let last = performance.now();

function frame(now) {
    modelIn('mask', maskReady()); modelIn('fox', foxReady());    // note when each arrives
    // while the About sheet covers the stage, draw nothing (and let time stand still)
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
    speakLevel *= 0.86;
    // linear, not eased: the hollow switches on like a screen
    const glowTo = SCENES[scene].words && phase === 'watch' ? 1 : 0;
    glow += Math.sign(glowTo - glow) * Math.min(Math.abs(glowTo - glow), 0.035);
    // while the words run inside the hollow, the same computing ticks as the mask's answers
    if (glow > 0.5 && (tickIn -= dt) <= 0) { sound.tick(); tickIn = 0.15; }

    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.fillStyle = PAL.night;
    ctx.fillRect(0, 0, W, H);

    // page turn: the new scene rises to full size underneath while the old one
    // rushes out from the centre and fades, so two masks never sit side by side
    maskScreen = null;
    if (prevScene && fade < 1 && !reduceMotion) {
        // quintic ease-out: leaves at full speed, then settles
        const e = 1 - (1 - fade) ** 5;
        drawScene(scene, 1, t, sceneT, 0.86 + 0.14 * e);
        const ms = maskScreen;
        drawScene(prevScene, 1 - e, t, sceneT + 14, 1 + 0.45 * e);
        maskScreen = ms;
    } else {
        if (prevScene && fade < 1) drawScene(prevScene, 1, t, sceneT + 14);
        drawScene(scene, prevScene ? ease(fade) : 1, t, sceneT);
    }
    if (fade >= 1 && prevScene) { prevScene = null; keepLayers(scene); warming = null; warm(); }

    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    const S = SCENES[scene];
    drawParticles(reduceMotion ? dt * 0.3 : dt, t, { dust: S.dust * ease(fade), scraps: S.scraps * ease(fade) }, -px * PAD * W, -py * PAD * H);

    // film grain
    if (grain) {
        ctx.save();
        ctx.globalAlpha = 0.05;
        ctx.globalCompositeOperation = 'overlay';
        ctx.translate((Math.random() * 160) | 0, (Math.random() * 160) | 0);
        ctx.fillStyle = grain;
        ctx.fillRect(-160, -160, W + 320, H + 320);
        ctx.restore();
    }

    // speech bubble rides above the mask
    if (!bubble.hidden && maskScreen) {
        const bw = bubble.offsetWidth, bh = bubble.offsetHeight;
        const x = Math.max(12, Math.min(W - bw - 12, maskScreen.x0 - bw / 2));
        // never slide up under the odds card (it spans the top on phones)
        let top = 64;
        if (!odds.hidden) {
            const o = odds.getBoundingClientRect();
            if (o.left < x + bw && o.right > x) top = Math.max(top, o.bottom + 10);
        }
        let y = Math.max(top, maskScreen.y0 - bh - 18);
        // on a tall phone the answer sits just above the ask form instead,
        // so the face stays clear between the odds strip and the answer
        if (W / H < 0.8 && !askForm.hidden) y = askForm.getBoundingClientRect().top - bh - 12;
        bubble.style.transform = `translate(${x}px, ${y}px)`;
    }

    requestAnimationFrame(frame);
}

addEventListener('resize', resize);
resize();
seedParticles();
loadArt();
// held until the title's art is in (or Begin is clicked): see preload.js
(window.__fablesModels || Promise.resolve()).then(() => { loadMask('art/mask.glb?v=5'); loadFox('art/fox.glb?v=3'); });
show(0);
requestAnimationFrame(frame);

window.aislop = { show, SCENES, ART, SCENE_LIGHT };
