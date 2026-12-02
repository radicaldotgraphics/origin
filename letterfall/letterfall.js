/* Letterfall — radical.graphics/letterfall
   Words are set in the chosen font exactly as they'd wrap on the poster;
   every letter (or word) then becomes its own rigid body built from the
   glyph's real outline, falls under gravity and settles into a pile.
   Physics: Rapier (WebAssembly). Outlines: opentype.js. Color: Poline. */

import { Poline, positionFunctions, randomHSLPair, randomHSLTriple } from './vendor/poline.mjs';
import { convexPieces, hullPieces, piecesArea } from './glyphs.js?v=3';
import { FONTS, fontUrl, previewCssUrl } from './fonts.js?v=1';
import * as RAPIER from './vendor/rapier2d.mjs';

const physicsReady = RAPIER.init();
const opentype = globalThis.opentype;

/* ── constants ─────────────────────────────────────────────────────── */

const STORE_KEY = 'lf-settings';
const W = 1000;                 // poster width in poster units; height follows the format
const STEP = 1 / 60;
const GRAVITY = 2200;           // poster units / s²
// Share of the area inside the margins the settled pile should cover.
const FILL = 0.9;
// Collision area of the letters ÷ area of the pile they settle into, measured
// from drops: loose letters pack tighter than whole words.
const PACK = { letters: 0.5, words: 0.4 };
// Beyond this many letters each one collides as a single convex hull.
const HULL_ONLY = 1500;
// Most letters moving at once. Long texts are let go as earlier ones come to
// rest and freeze, so a pile of thousands builds up like sand instead of
// stalling the page.
const LIVE_CAP = 1200;
const FORMATS = { '2:3': 1.5, A: Math.SQRT2, '4:5': 1.25, '1:1': 1, '9:16': 16 / 9 };
const BOUNCE = { none: 0, some: 0.22, lots: 0.5 };
const FRICTION = { slick: 0.12, normal: 0.5, grippy: 0.95 };
const DETAIL_BASE = { title: 64, date: 22, note: 22 };

const today = new Date();
const defaults = {
    text: 'Row, row, row your boat\nGently down the stream\nMerrily, merrily, merrily, merrily\nLife is but a dream',
    upper: true,
    split: 'letters',
    font: 'anton',
    size: 100,
    align: 'left',
    release: 'cascade',
    bounce: 'some',
    friction: 'normal',
    auto: true,
    format: '2:3',
    bleed: false,
    anchors: [[18, 0.85, 0.55], [48, 0.95, 0.62], [205, 0.7, 0.32]],
    steps: 3,
    hue: 0,
    curve: 'sinusoidalPosition',
    colorBy: 'letter',
    bg: 'light',
    details: {
        title: { text: 'Row Your Boat', x: 60, y: 60, anchor: 'left' },
        date: { text: today.toLocaleDateString(undefined, { day: '2-digit', month: '2-digit', year: 'numeric' }), x: 940, y: 66, anchor: 'right' },
        note: { text: 'Traditional', x: 60, y: 140, anchor: 'left' },
    },
    detailFont: 'space-grotesk',
    detailSize: 100,
    solid: false,
};

const state = mergeSettings(defaults, loadSettings());

/* ── dom ───────────────────────────────────────────────────────────── */

const $ = (id) => document.getElementById(id);
const el = {
    stage: $('lfStage'),
    canvas: $('lfCanvas'),
    loading: $('lfLoading'),
    text: $('lfText'),
    textNote: $('lfTextNote'),
    upper: $('lfUpper'),
    fonts: $('lfFonts'),
    upload: $('lfUpload'),
    size: $('lfSize'),
    sizeOut: $('lfSizeOut'),
    auto: $('lfAuto'),
    bleed: $('lfBleed'),
    anchors: $('lfAnchors'),
    anchorAdd: $('lfAnchorAdd'),
    anchorDel: $('lfAnchorDel'),
    palette: $('lfPalette'),
    steps: $('lfSteps'),
    stepsOut: $('lfStepsOut'),
    hue: $('lfHue'),
    hueOut: $('lfHueOut'),
    detTitle: $('lfDetTitle'),
    detDate: $('lfDetDate'),
    detNote: $('lfDetNote'),
    detFont: $('lfDetFont'),
    detSize: $('lfDetSize'),
    detSizeOut: $('lfDetSizeOut'),
    solid: $('lfSolid'),
    drop: $('lfDrop'),
    shake: $('lfShake'),
    reset: $('lfReset'),
    shuffle: $('lfShuffle'),
    svg: $('lfSvg'),
    png: $('lfPng'),
};
const ctx = el.canvas.getContext('2d');

/* ── settings ──────────────────────────────────────────────────────── */

function loadSettings() {
    try { return JSON.parse(localStorage.getItem(STORE_KEY)) || {}; } catch { return {}; }
}

function saveSettings() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify({ ...state, font: state.font === 'user' ? defaults.font : state.font, detailFont: state.detailFont === 'user' ? defaults.detailFont : state.detailFont })); } catch { /* private mode */ }
}

function mergeSettings(base, saved) {
    const out = structuredClone(base);
    for (const k of Object.keys(base)) {
        if (!(k in saved)) continue;
        if (k === 'details') {
            for (const d of Object.keys(base.details)) {
                if (saved.details && saved.details[d]) out.details[d] = { ...base.details[d], ...saved.details[d] };
            }
        } else if (typeof saved[k] === typeof base[k]) {
            out[k] = saved[k];
        }
    }
    if (!Array.isArray(out.anchors) || out.anchors.length < 2) out.anchors = structuredClone(base.anchors);
    if (!FORMATS[out.format]) out.format = base.format;
    return out;
}

const posterH = () => Math.round(W * FORMATS[state.format]);
const margin = () => Math.round(W * 0.06);

/* ── fonts ─────────────────────────────────────────────────────────── */

const fontCache = new Map(); // id → Promise<opentype.Font>
let userFont = null;         // { name, font }

function getFont(id) {
    if (id === 'user' && userFont) return Promise.resolve(userFont.font);
    const f = FONTS.find((x) => x.id === id) || FONTS[0];
    if (!fontCache.has(f.id)) {
        const p = fetch(fontUrl(f))
            .then((r) => { if (!r.ok) throw new Error(`Font ${r.status}`); return r.arrayBuffer(); })
            .then((buf) => opentype.parse(buf));
        p.catch(() => fontCache.delete(f.id));
        fontCache.set(f.id, p);
    }
    return fontCache.get(f.id);
}

// Font names in their own faces.
{
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = previewCssUrl();
    document.head.append(link);
}

function buildFontPicker() {
    el.fonts.replaceChildren();
    const list = userFont ? [{ id: 'user', name: userFont.name, family: 'lf-user', w: 400 }, ...FONTS] : FONTS;
    for (const f of list) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'opt pill';
        b.dataset.val = f.id;
        b.setAttribute('role', 'radio');
        b.textContent = f.name;
        b.style.fontFamily = `'${f.family || f.name}', sans-serif`;
        b.style.fontWeight = f.w;
        el.fonts.append(b);
    }
    syncFontPicker();

    const cur = state.detailFont;
    el.detFont.replaceChildren();
    const same = new Option('Same as the letters', 'same');
    el.detFont.append(same);
    for (const f of list) el.detFont.append(new Option(f.name, f.id));
    el.detFont.value = list.some((f) => f.id === cur) || cur === 'same' ? cur : defaults.detailFont;
}

function syncFontPicker() {
    for (const b of el.fonts.children) b.setAttribute('aria-checked', String(b.dataset.val === state.font));
}

el.fonts.addEventListener('click', (e) => {
    const b = e.target.closest('.opt');
    if (!b) return;
    state.font = b.dataset.val;
    syncFontPicker();
    saveSettings();
    rebuild();
});

el.upload.addEventListener('change', async () => {
    const file = el.upload.files[0];
    if (!file) return;
    try {
        const buf = await file.arrayBuffer();
        const font = opentype.parse(buf);
        const name = (font.names.fullName && (font.names.fullName.en || Object.values(font.names.fullName)[0])) || file.name.replace(/\.\w+$/, '');
        try {
            const face = new FontFace('lf-user', buf);
            await face.load();
            document.fonts.add(face);
        } catch { /* preview label just falls back */ }
        userFont = { name, font };
        state.font = 'user';
        buildFontPicker();
        rebuild();
    } catch (err) {
        el.textNote.textContent = `Couldn't read that font (${err.message}). Try a TTF or OTF.`;
    }
    el.upload.value = '';
});

/* ── color ─────────────────────────────────────────────────────────── */

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

function hslToRgb(h, s, l) {
    h = ((h % 360) + 360) % 360;
    const a = s * Math.min(l, 1 - l);
    const f = (n) => {
        const k = (n + h / 30) % 12;
        return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    };
    return [f(0), f(8), f(4)];
}

function hex([r, g, b]) {
    return '#' + [r, g, b].map((v) => Math.round(clamp(v, 0, 1) * 255).toString(16).padStart(2, '0')).join('');
}

function hexToHsl(h) {
    const n = parseInt(h.slice(1), 16);
    const r = ((n >> 16) & 255) / 255;
    const g = ((n >> 8) & 255) / 255;
    const b = (n & 255) / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const l = (max + min) / 2;
    if (max === min) return [0, 0, l];
    const d = max - min;
    const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    let hh;
    if (max === r) hh = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) hh = (b - r) / d + 2;
    else hh = (r - g) / d + 4;
    return [hh * 60, s, l];
}

function luminance(hx) {
    const n = parseInt(hx.slice(1), 16);
    const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
        v /= 255;
        return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}

function contrast(a, b) {
    const la = luminance(a);
    const lb = luminance(b);
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Everything the poster needs from the palette, worked out once per change. */
let colors = { palette: [], bg: '#fff', letters: ['#000'], solid: '#000', detail: '#000' };

function computeColors() {
    const p = new Poline({
        anchorColors: state.anchors.map((a) => [...a]),
        numPoints: state.steps,
        positionFunction: positionFunctions[state.curve] || positionFunctions.linearPosition,
    });
    if (state.hue) p.shiftHue(state.hue);
    const hsl = p.colors;
    const palette = hsl.map(([h, s, l]) => hex(hslToRgb(h, s, l)));

    let bg;
    let letters = palette;
    if (state.bg === 'palette') {
        bg = palette[0];
        letters = palette.slice(1);
    } else {
        // A near-white or near-black tinted by the palette's lightest / darkest color.
        const pick = hsl.reduce((best, c) => ((state.bg === 'light' ? c[2] > best[2] : c[2] < best[2]) ? c : best), hsl[0]);
        bg = state.bg === 'light'
            ? hex(hslToRgb(pick[0], Math.min(pick[1], 0.4), 0.95))
            : hex(hslToRgb(pick[0], Math.min(pick[1], 0.45), 0.08));
    }
    // Letters that would vanish into the background sit out.
    const visible = letters.filter((c) => contrast(c, bg) >= 1.35);
    if (visible.length) letters = visible;
    const best = [...letters].sort((a, b) => contrast(b, bg) - contrast(a, bg))[0];
    const ink = luminance(bg) > 0.4 ? '#111111' : '#f5f5f5';
    const detail = contrast(best, bg) >= 4.5 ? best : ink;
    colors = { palette, bg, letters, solid: best, detail };
}

function letterColor(part, total) {
    const L = colors.letters;
    switch (state.colorBy) {
        case 'word': return L[part.word % L.length];
        case 'line': return L[part.line % L.length];
        case 'sweep': return L[Math.min(L.length - 1, Math.floor((part.letter / Math.max(1, total)) * L.length))];
        case 'solid': return colors.solid;
        default: return L[part.letter % L.length];
    }
}

function renderSwatches() {
    el.anchors.replaceChildren();
    state.anchors.forEach((a, k) => {
        const label = document.createElement('label');
        label.className = 'swatch';
        const c = hex(hslToRgb(a[0] + state.hue, a[1], a[2]));
        label.style.background = c;
        const input = document.createElement('input');
        input.type = 'color';
        input.value = c;
        input.setAttribute('aria-label', `Anchor color ${k + 1}`);
        input.addEventListener('input', () => {
            const [h, s, l] = hexToHsl(input.value);
            state.anchors[k] = [((h - state.hue) % 360 + 360) % 360, s, l];
            label.style.background = input.value;
            colorsChanged(false);
        });
        input.addEventListener('change', saveSettings);
        label.append(input);
        el.anchors.append(label);
    });
    el.anchorAdd.disabled = state.anchors.length >= 5;
    el.anchorDel.disabled = state.anchors.length <= 2;
}

function renderPalette() {
    el.palette.replaceChildren(...colors.palette.map((c) => {
        const s = document.createElement('span');
        s.className = 'swatch';
        s.style.background = c;
        return s;
    }));
}

function colorsChanged(swatches = true) {
    computeColors();
    if (swatches) renderSwatches();
    renderPalette();
    draw();
}

function shuffleColors() {
    const n = state.anchors.length;
    const hue = Math.random() * 360;
    let a = n === 2 ? randomHSLPair(hue) : randomHSLTriple(hue);
    while (a.length < n) a.push([Math.random() * 360, 0.5 + Math.random() * 0.5, 0.25 + Math.random() * 0.55]);
    state.anchors = a.slice(0, n).map((c) => [c[0], c[1], c[2]]);
    state.hue = 0;
    el.hue.value = 0;
    el.hueOut.textContent = '0°';
    colorsChanged();
    saveSettings();
}

/* ── layout ────────────────────────────────────────────────────────── */

function words() {
    const t = state.upper ? state.text.toUpperCase() : state.text;
    return t.replace(/\r/g, '').split('\n').map((p) => p.split(/[ \t]+/).filter(Boolean));
}

const lineHeight = (font, size) => size * clamp(((font.ascender - font.descender) / font.unitsPerEm) * 0.86, 0.95, 1.3);

/** Greedy word wrap; returns lines of words with their widths. */
function wrap(font, size, maxW) {
    const space = font.getAdvanceWidth(' ', size);
    const lines = [];
    for (const para of words()) {
        if (!para.length) { lines.push({ words: [], width: 0 }); continue; }
        let line = { words: [], width: 0 };
        for (const w of breakLong(font, para, size, maxW)) {
            const ww = font.getAdvanceWidth(w, size, { kerning: true });
            const next = line.words.length ? line.width + space + ww : ww;
            if (line.words.length && next > maxW) {
                lines.push(line);
                line = { words: [], width: 0 };
            }
            line.width = line.words.length ? line.width + space + ww : ww;
            line.words.push({ text: w, width: ww });
        }
        lines.push(line);
    }
    // Trailing blank lines do nothing on a poster.
    while (lines.length && !lines[lines.length - 1].words.length) lines.pop();
    return lines;
}

/**
 * Falling as letters, a word wider than the poster is split across lines —
 * the letters part ways anyway. Falling as words, it has to stay whole.
 */
function breakLong(font, para, size, maxW) {
    if (state.split === 'words') return para;
    const out = [];
    for (const w of para) {
        if (font.getAdvanceWidth(w, size, { kerning: true }) <= maxW) { out.push(w); continue; }
        let chunk = '';
        for (const ch of w) {
            if (chunk && font.getAdvanceWidth(chunk + ch, size, { kerning: true }) > maxW) { out.push(chunk); chunk = ''; }
            chunk += ch;
        }
        if (chunk) out.push(chunk);
    }
    return out;
}

/** Inside the walls: where the pile can lie. */
function pileArea() {
    const m = margin();
    const inset = state.bleed ? 0 : m;
    return { w: W - inset * 2, h: posterH() - inset - m };
}

const areaCache = new WeakMap(); // font → Map(glyph index → collision area at size 100)

function glyphArea100(f, g) {
    let map = areaCache.get(f);
    if (!map) { map = new Map(); areaCache.set(f, map); }
    let a = map.get(g.index);
    if (a === undefined) {
        a = piecesArea(convexPieces(g.getPath(0, 0, 100).commands, 100));
        map.set(g.index, a);
    }
    return a;
}

/**
 * The size at which the settled pile covers FILL of the poster: add up the
 * letters' collision area at size 100, then scale it (area goes with size²)
 * to the pile area that much text packs into. 9 letters come out huge,
 * 9000 tiny.
 */
function autoSize(f) {
    const { w, h } = pileArea();
    const maxW = W - margin() * 2;
    let ink = 0;
    let widest = 0;     // widest unbreakable unit at size 100
    for (const para of words()) {
        for (const word of para) {
            for (const ch of word) {
                const g = f.charToGlyph(ch);
                if (g.index !== 0) ink += glyphArea100(f, g);
            }
            widest = Math.max(widest, state.split === 'words'
                ? f.getAdvanceWidth(word, 100, { kerning: true })
                : Math.max(...[...word].map((ch) => f.getAdvanceWidth(ch, 100))));
        }
    }
    if (!ink) return 100;
    let size = 100 * Math.sqrt((PACK[state.split] * FILL * w * h) / ink);
    // Every unit still has to fit across, and a lone letter shouldn't be taller than half the poster.
    if (widest) size = Math.min(size, (100 * maxW) / widest);
    return clamp(size, 4, h * 0.5 / (f.ascender / f.unitsPerEm));
}

/* ── scene ─────────────────────────────────────────────────────────── */

let world = null;
let detailBodies = [];
let items = [];        // { body, parts: [{ path, d, dx, dy, letter, word, line }], pts, at, line, live }
let byHandle = new Map(); // rigid-body handle → item
let totalLetters = 0;
let font = null;
let detailFont = null;
let fontSize = 100;
let ppm = 100;          // poster units per physics metre, set per layout
let hullOnly = false;
let phase = 'composed'; // composed → falling → settled
let simTime = 0;
let quiet = 0;
let lastRelease = 0;
let shapeCache = new Map();
let buildToken = 0;

function makeWorld() {
    // Keep letters near a metre in the physics world whatever their size on
    // the poster: Box2D is tuned for objects 0.1–10 m.
    ppm = clamp(fontSize * 0.9, 12, 160);
    if (world) world.free();
    world = new RAPIER.World({ x: 0, y: GRAVITY / ppm });
    world.timestep = STEP;
    // Fewer solver passes for huge piles: a touch softer, a lot quicker.
    if (hullOnly) world.numSolverIterations = 2;
    const H = posterH() / ppm;
    const inset = state.bleed ? 0 : margin() / ppm;
    const w = W / ppm;
    // Thick walls and floor: fast, small letters can't tunnel through them.
    const T = 600 / ppm;
    const tall = 12 * H;
    const ground = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    const wall = (hx, hy, x, y) => world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy).setTranslation(x, y)
        .setFriction(FRICTION[state.friction]).setRestitution(BOUNCE[state.bounce] * 0.5), ground);
    wall(w / 2 + T, T / 2, w / 2, H - inset + T / 2);
    wall(T / 2, tall / 2, inset - T / 2, H - inset - tall / 2);
    wall(T / 2, tall / 2, w - inset + T / 2, H - inset - tall / 2);
    detailBodies = [];
    byHandle = new Map();
}

/** Outline and collision pieces for one glyph at the current size, cached. */
function glyphShape(glyph, coarse) {
    const key = `${glyph.index}|${fontSize.toFixed(2)}|${hullOnly ? 'hull' : coarse.toFixed(2)}`;
    let s = shapeCache.get(key);
    if (!s) {
        const path = glyph.getPath(0, 0, fontSize);
        const d = path.toPathData(2);
        const pieces = !d ? [] : hullOnly ? hullPieces(path.commands, fontSize) : convexPieces(path.commands, fontSize, coarse);
        s = { d, path: new Path2D(d), pieces };
        shapeCache.set(key, s);
    }
    return s;
}

async function rebuild() {
    const token = ++buildToken;
    clearTimeout(autoDropTimer);
    const slow = setTimeout(() => { el.loading.hidden = false; }, 150);
    let f;
    let df;
    try {
        [f, df] = await Promise.all([getFont(state.font), getFont(state.detailFont === 'same' ? state.font : state.detailFont)]);
    } catch {
        clearTimeout(slow);
        el.loading.hidden = true;
        el.textNote.textContent = 'That font didn\'t load. Check your connection, or pick another.';
        return;
    }
    clearTimeout(slow);
    el.loading.hidden = true;
    await physicsReady;
    if (token !== buildToken) return;
    if (font !== f) shapeCache = new Map();
    font = f;
    detailFont = df;
    compose();
    if (state.auto) autoDropTimer = setTimeout(drop, 650);
}

/** Set the words on the poster as still bodies, ready to drop. */
function compose() {
    stopLoop();
    const m = margin();
    const maxW = W - m * 2;
    fontSize = autoSize(font) * (state.size / 100);
    hullOnly = words().flat().join('').length > HULL_ONLY;
    makeWorld();
    phase = 'composed';
    simTime = 0;
    quiet = 0;
    items = [];

    const lines = wrap(font, fontSize, maxW);
    const lh = lineHeight(font, fontSize);
    const asc = (font.ascender / font.unitsPerEm) * fontSize;
    const desc = (-font.descender / font.unitsPerEm) * fontSize;
    // Set text is looser than a pile, so a poster-filling amount of it may not
    // fit before the drop: then it sits on the floor and runs up off the top,
    // and the opening lines fall in from above.
    const floor = posterH() - (state.bleed ? 0 : m);
    const blockH = (lines.length - 1) * lh + asc + desc;
    const top = m + blockH > floor ? floor - blockH : m;

    // Long texts get coarser collision shapes so the pile stays smooth.
    const count = lines.reduce((n, l) => n + l.words.reduce((k, w) => k + w.text.length, 0), 0);
    const coarse = clamp(count / 160, 1, 2.5);
    const space = font.getAdvanceWidth(' ', fontSize);
    const missing = new Set();

    let letter = 0;
    let wordIdx = 0;
    lines.forEach((line, li) => {
        const y = top + asc + li * lh;
        let x = m;
        if (state.align === 'center') x = m + (maxW - line.width) / 2;
        if (state.align === 'right') x = m + maxW - line.width;
        for (const w of line.words) {
            const glyphs = [];
            font.forEachGlyph(w.text, x, y, fontSize, { kerning: true }, (g, gx, gy) => {
                if (g.index === 0) { missing.add(g.unicode ? String.fromCodePoint(g.unicode) : '?'); return; }
                glyphs.push({ g, gx, gy });
            });
            const parts = glyphs.map(({ g, gx, gy }) => ({ g, gx, gy, shape: glyphShape(g, coarse), letter: letter++, word: wordIdx, line: li }))
                .filter((p) => p.shape.d);
            if (state.split === 'words') {
                if (parts.length) items.push(makeItem(parts, li));
            } else {
                for (const p of parts) items.push(makeItem([p], li));
            }
            wordIdx++;
            x += w.width + space;
        }
    });
    totalLetters = letter;

    const notes = [];
    if (missing.size) notes.push(`This font has no ${[...missing].slice(0, 8).join(' ')} — left out.`);
    if (count > 2500) notes.push('That\'s a lot of letters; the fall may run slowly.');
    el.textNote.textContent = notes.join(' ');

    updateButtons();
    draw();
}

function makeItem(parts, line) {
    const ox = parts[0].gx;
    const oy = parts[0].gy;
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed()
        .setTranslation(ox / ppm, oy / ppm)
        .setLinearDamping(0.05)
        .setAngularDamping(0.35));
    const out = [];
    const pts = []; // every collision vertex, in poster units relative to the origin
    const shapes = []; // the same, per convex piece
    for (const p of parts) {
        const dx = p.gx - ox;
        const dy = p.gy - oy;
        for (const piece of p.shape.pieces) {
            const flat = new Float32Array(piece.length * 2);
            shapes.push(piece.map(([px, py]) => [px + dx, py + dy]));
            piece.forEach(([px, py], i) => {
                flat[i * 2] = (px + dx) / ppm;
                flat[i * 2 + 1] = (py + dy) / ppm;
                pts.push([px + dx, py + dy]);
            });
            const desc = RAPIER.ColliderDesc.convexHull(flat);
            if (!desc) continue; // degenerate sliver
            world.createCollider(desc.setDensity(1).setFriction(FRICTION[state.friction]).setRestitution(BOUNCE[state.bounce]), body);
        }
        out.push({ path: p.shape.path, d: p.shape.d, dx, dy, letter: p.letter, word: p.word, line: p.line });
    }
    // Squared reach from the origin, for cheap hit-test rejection.
    const r2 = pts.reduce((m, [x, y]) => Math.max(m, x * x + y * y), 0) + fontSize * fontSize * 0.05;
    const it = { body, parts: out, pts, shapes, r2, line, at: 0, live: false, frozen: false, still: 0 };
    byHandle.set(body.handle, it);
    return it;
}

/** A body's position and angle in poster units. */
function pose(it) {
    const t = it.body.translation();
    return { x: t.x * ppm, y: t.y * ppm, a: it.body.rotation() };
}

/* ── falling ───────────────────────────────────────────────────────── */

let autoDropTimer = 0;

function drop() {
    clearTimeout(autoDropTimer);
    if (!world || !items.length) return;
    if (phase !== 'composed') compose();
    phase = 'falling';
    simTime = 0;
    quiet = 0;
    const lines = items.reduce((n, it) => Math.max(n, it.line + 1), 0);
    items.forEach((it, i) => {
        if (state.release === 'together') it.at = 0;
        // Line by line from the bottom, over no more than ~2.5 s however long the text.
        else if (state.release === 'cascade') it.at = (lines - 1 - it.line) * Math.min(0.16, 2.5 / lines) + (i % 7) * 0.012;
        else it.at = Math.random() * Math.min(2.2, 0.6 + items.length * 0.012);
    });
    lastRelease = items.reduce((t, it) => Math.max(t, it.at), 0);
    waiting = items.length;
    moving = 0;
    makeDetailBodies();
    updateButtons();
    startLoop();
}

function release(it) {
    if (it.frozen) thaw(it);
    if (it.live) return;
    it.live = true;
    const b = it.body;
    b.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
    // A nudge so identical letters don't fall in lockstep.
    b.setAngvel((Math.random() - 0.5) * 0.8, true);
    b.setLinvel({ x: ((Math.random() - 0.5) * 30) / ppm, y: 0 }, true);
}

function shake() {
    if (phase === 'composed') { drop(); return; }
    for (const it of items) {
        const b = it.body;
        release(it);
        b.wakeUp();
        const m = b.mass();
        b.applyImpulse({ x: ((Math.random() - 0.5) * 600 * m) / ppm, y: (-(400 + Math.random() * 600) * m) / ppm }, true);
        b.applyTorqueImpulse((Math.random() - 0.5) * 2 * b.principalInertia(), true);
    }
    phase = 'falling';
    quiet = 0;
    simTime = Math.max(simTime, lastRelease);
    updateButtons();
    startLoop();
}

/** Static boxes under the details, when letters should land on them. */
function makeDetailBodies() {
    for (const b of detailBodies) world.removeRigidBody(b);
    const had = detailBodies.length;
    detailBodies = [];
    if (state.solid && phase !== 'composed') {
        for (const key of Object.keys(DETAIL_BASE)) {
            const box = detailBox(key);
            if (!box) continue;
            const b = world.createRigidBody(RAPIER.RigidBodyDesc.fixed()
                .setTranslation((box.x + box.w / 2) / ppm, (box.y + box.h / 2) / ppm));
            world.createCollider(RAPIER.ColliderDesc.cuboid(box.w / 2 / ppm, box.h / 2 / ppm).setFriction(FRICTION[state.friction]), b);
            detailBodies.push(b);
        }
    }
    // Anything resting on (or under) a moved detail has to notice.
    if (had || detailBodies.length) {
        thawAll();
        for (const it of items) if (it.live) it.body.wakeUp();
    }
}

let raf = 0;
let lastT = 0;
let acc = 0;

function startLoop() {
    if (raf) return;
    lastT = performance.now();
    acc = 0;
    raf = requestAnimationFrame(frame);
}

function stopLoop() {
    cancelAnimationFrame(raf);
    raf = 0;
}

function frame(now) {
    raf = 0;
    acc += Math.min(0.1, (now - lastT) / 1000);
    lastT = now;
    let n = 0;
    while (acc >= STEP && n < 3) {
        step();
        acc -= STEP;
        n++;
    }
    if (acc > STEP) acc = 0; // too slow to keep up: let the fall run slow rather than stutter
    const t0 = performance.now();
    draw();
    perf.draw += performance.now() - t0;
    perf.frames++;
    if (phase === 'falling' || drag) raf = requestAnimationFrame(frame);
}

let stepCount = 0;
let waiting = 0;   // letters not yet let go
let moving = 0;    // letters live and not frozen (refreshed every few steps)
const perf = { step: 0, steps: 0, draw: 0, frames: 0 };

function step() {
    simTime += STEP;
    stepCount++;
    if (waiting) {
        let room = LIVE_CAP - moving;
        waiting = 0;
        for (const it of items) {
            if (it.live) continue;
            if (it.at <= simTime && room > 0) { release(it); room--; moving++; } else waiting++;
        }
        // Held back by the cap: the settle clock starts once the last one goes.
        if (!waiting) lastRelease = Math.max(lastRelease, simTime);
    }
    if (drag && drag.kind === 'body') pull(drag);
    const t0 = performance.now();
    world.step();
    perf.step += performance.now() - t0;
    perf.steps++;

    // Checked a few times a second: reading thousands of velocities every step adds up.
    if (phase !== 'falling' || stepCount % 6) return;
    const dt = STEP * 6;
    let maxV = 0;
    moving = 0;
    for (const it of items) {
        const b = it.body;
        if (!it.live || it.frozen || b.isSleeping()) continue;
        const v = b.linvel();
        // Poster units per second, so the bar is the same at any letter size.
        const speed = Math.hypot(v.x, v.y) * ppm + Math.abs(b.angvel()) * fontSize * 0.3;
        maxV = Math.max(maxV, speed);
        // A letter that has kept still a while is frozen in place: the pile
        // under the surface stops costing anything, so thousands of letters
        // stay quick. It still holds up whatever lands on it.
        // "Still" is relative to the letter: a tenth of its size per second... or less.
        it.still = speed < Math.max(5, fontSize * 0.6) ? it.still + dt : 0;
        if (it.still > 0.4 && !(drag && drag.item === it)) freeze(it); else moving++;
    }
    // A big pile can keep one letter jittering for ever, so call it settled
    // once everything is slow.
    if (drag || waiting || simTime < lastRelease + 0.3) return;
    const since = simTime - lastRelease;
    if (!moving || maxV < 6 || (since > 10 && maxV < 25) || since > 20) quiet += dt; else quiet = 0;
    if (quiet > 0.6 || !moving) settle();
}

function freeze(it) {
    it.frozen = true;
    it.body.setBodyType(RAPIER.RigidBodyType.Fixed, false);
}

function thaw(it) {
    it.frozen = false;
    it.still = 0;
    it.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
}

/** Bring a frozen pile back to life (shake, drag, moved details). */
function thawAll() {
    for (const it of items) if (it.frozen) thaw(it);
}

function settle() {
    for (const it of items) {
        if (!it.live || it.frozen) continue;
        it.body.setLinvel({ x: 0, y: 0 }, false);
        it.body.setAngvel(0, false);
        it.body.sleep();
    }
    phase = 'settled';
    updateButtons();
}

/**
 * Drag: a stiff spring from the grabbed point to the pointer, applied as an
 * impulse at that point so the letter swings and hangs as it's carried.
 */
function pull(d) {
    const b = d.item.body;
    const t = b.translation();
    const a = b.rotation();
    const c = Math.cos(a);
    const s = Math.sin(a);
    const px = t.x + c * d.lx - s * d.ly;
    const py = t.y + s * d.lx + c * d.ly;
    const com = b.worldCom ? b.worldCom() : t;
    const v = b.linvel();
    const w = b.angvel();
    // Current velocity of the grabbed point.
    const vx = v.x - w * (py - com.y);
    const vy = v.y + w * (px - com.x);
    const k = 18;
    const m = b.mass();
    const gain = 0.35;
    b.applyImpulseAtPoint({
        x: m * gain * ((d.tx - px) * k - vx),
        y: m * gain * ((d.ty - py) * k - vy) - m * (GRAVITY / ppm) * STEP,
    }, { x: px, y: py }, true);
    b.setAngvel(w * 0.97, true);
}

function updateButtons() {
    el.drop.textContent = phase === 'composed' ? 'Drop' : 'Drop again';
    el.shake.disabled = phase === 'composed';
    el.reset.disabled = phase === 'composed';
}

/* ── details ───────────────────────────────────────────────────────── */

function detailSize(key) {
    return DETAIL_BASE[key] * (state.detailSize / 100);
}

/** Where a detail sits, in poster units, or null if it's empty. */
function detailBox(key) {
    const d = state.details[key];
    if (!d.text.trim() || !detailFont) return null;
    const size = detailSize(key);
    const f = detailFont;
    const w = f.getAdvanceWidth(d.text, size, { kerning: true });
    const asc = (f.ascender / f.unitsPerEm) * size;
    const desc = (-f.descender / f.unitsPerEm) * size;
    const x = d.anchor === 'right' ? d.x - w : d.x;
    return { x, y: d.y, w, h: asc + desc, baseline: d.y + asc, size };
}

const detailPaths = new Map(); // cache key → { d, path }

function detailPath(key) {
    const box = detailBox(key);
    if (!box) return null;
    const text = state.details[key].text;
    const ck = `${key}|${text}|${box.size}|${state.detailFont}|${state.font}`;
    let p = detailPaths.get(ck);
    if (!p) {
        const d = detailFont.getPath(text, 0, 0, box.size, { kerning: true }).toPathData(2);
        p = { d, path: new Path2D(d) };
        for (const k of detailPaths.keys()) if (k.startsWith(`${key}|`)) detailPaths.delete(k);
        detailPaths.set(ck, p);
    }
    return { ...p, x: box.x, y: box.baseline };
}

const showDetails = () => phase !== 'composed';

/* ── drawing ───────────────────────────────────────────────────────── */

let view = { k: 1, w: 0, h: 0 };

function fit() {
    const H = posterH();
    const r = el.stage.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const k = Math.min(r.width / W, r.height / H);
    const cw = Math.floor(W * k);
    const ch = Math.floor(H * k);
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    el.canvas.style.width = `${cw}px`;
    el.canvas.style.height = `${ch}px`;
    el.canvas.width = Math.round(cw * dpr);
    el.canvas.height = Math.round(ch * dpr);
    view = { k: k * dpr, cssK: k, w: cw, h: ch };
    draw();
}

function draw() {
    if (!view.w) return;
    paint(ctx, view.k);
}

function paint(c, k) {
    const H = posterH();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = colors.bg;
    c.fillRect(0, 0, c.canvas.width, c.canvas.height);
    c.setTransform(k, 0, 0, k, 0, 0);
    c.save();
    c.beginPath();
    c.rect(0, 0, W, H);
    c.clip();

    for (const it of items) {
        const p = pose(it);
        if (p.y < -fontSize * 2) continue; // still above the poster
        c.save();
        c.translate(p.x, p.y);
        c.rotate(p.a);
        for (const part of it.parts) {
            c.fillStyle = letterColor(part, totalLetters);
            if (part.dx || part.dy) {
                c.save();
                c.translate(part.dx, part.dy);
                c.fill(part.path);
                c.restore();
            } else {
                c.fill(part.path);
            }
        }
        c.restore();
    }

    if (showDetails()) {
        c.fillStyle = colors.detail;
        for (const key of Object.keys(DETAIL_BASE)) {
            const p = detailPath(key);
            if (!p) continue;
            c.save();
            c.translate(p.x, p.y);
            c.fill(p.path);
            c.restore();
        }
    }
    c.restore();
}

/* ── pointer: drag letters and details ─────────────────────────────── */

let drag = null; // { kind: 'body', item, lx, ly, tx, ty } | { kind: 'detail', key, ox, oy }

function toPoster(e) {
    const r = el.canvas.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * posterH() };
}

function hitDetail(pt) {
    if (!showDetails()) return null;
    const pad = 8;
    for (const key of Object.keys(DETAIL_BASE).reverse()) {
        const b = detailBox(key);
        if (b && pt.x >= b.x - pad && pt.x <= b.x + b.w + pad && pt.y >= b.y - pad && pt.y <= b.y + b.h + pad) return key;
    }
    return null;
}

const hitCtx = document.createElement('canvas').getContext('2d');

/** The letter under a poster point, tested against its drawn outline. */
function hitBody(pt) {
    const slop = Math.max(3, fontSize * 0.04);
    for (let i = items.length - 1; i >= 0; i--) {
        const it = items[i];
        const p = pose(it);
        const dx = pt.x - p.x;
        const dy = pt.y - p.y;
        if (dx * dx + dy * dy > it.r2) continue;
        // Into the body's own frame.
        const c = Math.cos(-p.a);
        const s = Math.sin(-p.a);
        const lx = c * dx - s * dy;
        const ly = s * dx + c * dy;
        for (const part of it.parts) {
            const x = lx - part.dx;
            const y = ly - part.dy;
            if (hitCtx.isPointInPath(part.path, x, y)
                || hitCtx.isPointInPath(part.path, x + slop, y) || hitCtx.isPointInPath(part.path, x - slop, y)
                || hitCtx.isPointInPath(part.path, x, y + slop) || hitCtx.isPointInPath(part.path, x, y - slop)) return { it, lx, ly };
        }
    }
    return null;
}

el.canvas.addEventListener('pointerdown', (e) => {
    if (!world) return;
    const pt = toPoster(e);
    const key = hitDetail(pt);
    if (key) {
        const d = state.details[key];
        drag = { kind: 'detail', key, ox: pt.x - d.x, oy: pt.y - d.y };
    } else {
        const hit = hitBody(pt);
        if (!hit) return;
        const { it } = hit;
        clearTimeout(autoDropTimer);
        if (phase === 'composed') {
            // Grabbing a letter before the drop lets it go on its own.
            phase = 'falling';
            lastRelease = simTime = 0;
            for (const x of items) x.at = Infinity;
            updateButtons();
        }
        thawAll();
        release(it);
        // Hold it by the point that was grabbed (body frame, metres).
        drag = { kind: 'body', item: it, lx: hit.lx / ppm, ly: hit.ly / ppm, tx: pt.x / ppm, ty: pt.y / ppm };
        phase = 'falling';
        quiet = 0;
        startLoop();
    }
    el.canvas.setPointerCapture(e.pointerId);
    el.canvas.classList.add('grabbing');
    e.preventDefault();
});

el.canvas.addEventListener('pointermove', (e) => {
    if (!world) return;
    const pt = toPoster(e);
    if (!drag) {
        el.canvas.classList.toggle('grab', !!(hitDetail(pt) || hitBody(pt)));
        return;
    }
    if (drag.kind === 'body') {
        drag.tx = pt.x / ppm;
        drag.ty = pt.y / ppm;
    } else {
        moveDetail(drag.key, pt.x - drag.ox, pt.y - drag.oy);
        draw();
    }
});

function endDrag() {
    if (!drag) return;
    if (drag.kind === 'body') {
        quiet = 0;
        startLoop();
    } else {
        saveSettings();
        if (state.solid) { makeDetailBodies(); phase = 'falling'; quiet = 0; startLoop(); updateButtons(); }
    }
    drag = null;
    el.canvas.classList.remove('grabbing');
}

el.canvas.addEventListener('pointerup', endDrag);
el.canvas.addEventListener('pointercancel', endDrag);

/** Move a detail, snapping to the margins and the centre line. */
function moveDetail(key, x, y) {
    const d = state.details[key];
    const box = detailBox(key);
    if (!box) return;
    const m = margin();
    const H = posterH();
    const snap = 12;
    // Work in left-edge terms, then re-anchor to whichever side it's nearer.
    let left = d.anchor === 'right' ? x - box.w : x;
    if (Math.abs(left - m) < snap) left = m;
    if (Math.abs(left + box.w - (W - m)) < snap) left = W - m - box.w;
    if (Math.abs(left + box.w / 2 - W / 2) < snap) left = W / 2 - box.w / 2;
    if (Math.abs(y - m) < snap) y = m;
    if (Math.abs(y + box.h - (H - m)) < snap) y = H - m - box.h;
    // Never off the poster.
    left = clamp(left, 0, Math.max(0, W - box.w));
    y = clamp(y, 0, Math.max(0, H - box.h));
    d.anchor = left + box.w / 2 > W / 2 ? 'right' : 'left';
    d.x = d.anchor === 'right' ? left + box.w : left;
    d.y = y;
}

/* ── export ────────────────────────────────────────────────────────── */

function fileName(ext) {
    const base = (state.details.title.text || words().flat().slice(0, 4).join(' ') || 'letterfall')
        .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'letterfall';
    return `${base}.${ext}`;
}

function download(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

const n2 = (v) => Math.round(v * 100) / 100;

function exportSvg() {
    const H = posterH();
    const out = [
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">`,
        `<rect width="${W}" height="${H}" fill="${colors.bg}"/>`,
        '<g id="letters">',
    ];
    for (const it of items) {
        const p = pose(it);
        if (p.y < -fontSize * 2) continue;
        const deg = (p.a * 180) / Math.PI;
        out.push(`<g transform="translate(${n2(p.x)} ${n2(p.y)}) rotate(${n2(deg)})">`);
        for (const part of it.parts) {
            const t = part.dx || part.dy ? ` transform="translate(${n2(part.dx)} ${n2(part.dy)})"` : '';
            out.push(`<path fill="${letterColor(part, totalLetters)}"${t} d="${part.d}"/>`);
        }
        out.push('</g>');
    }
    out.push('</g>');
    if (showDetails()) {
        out.push(`<g id="details" fill="${colors.detail}">`);
        for (const key of Object.keys(DETAIL_BASE)) {
            const p = detailPath(key);
            if (p) out.push(`<path id="${key}" transform="translate(${n2(p.x)} ${n2(p.y)})" d="${p.d}"/>`);
        }
        out.push('</g>');
    }
    out.push('</svg>');
    download(new Blob([out.join('\n')], { type: 'image/svg+xml' }), fileName('svg'));
}

function exportPng() {
    const H = posterH();
    // As large as phones will allocate (~16 megapixels), up to 4000px wide.
    const k = Math.min(4, Math.sqrt(16e6 / (W * H)));
    const c = document.createElement('canvas');
    c.width = Math.round(W * k);
    c.height = Math.round(H * k);
    paint(c.getContext('2d'), k);
    c.toBlob((b) => b && download(b, fileName('png')), 'image/png');
}

/* ── controls ──────────────────────────────────────────────────────── */

function wireOptions(id, key, after) {
    const row = $(id);
    const sync = () => {
        for (const b of row.querySelectorAll('.opt')) b.setAttribute('aria-checked', String(b.dataset.val === state[key]));
    };
    row.addEventListener('click', (e) => {
        const b = e.target.closest('.opt');
        if (!b) return;
        state[key] = b.dataset.val;
        sync();
        saveSettings();
        after();
    });
    sync();
}

function wireCheck(input, key, after) {
    input.checked = state[key];
    input.addEventListener('change', () => {
        state[key] = input.checked;
        saveSettings();
        after();
    });
}

function wireRange(input, out, key, fmt, after, live = after) {
    input.value = state[key];
    out.textContent = fmt(state[key]);
    input.addEventListener('input', () => {
        state[key] = Number(input.value);
        out.textContent = fmt(state[key]);
        live();
    });
    input.addEventListener('change', () => { saveSettings(); after(); });
}

function physicsChanged() {
    if (!world) return;
    for (const it of items) {
        for (let i = 0; i < it.body.numColliders(); i++) {
            const c = it.body.collider(i);
            c.setFriction(FRICTION[state.friction]);
            c.setRestitution(BOUNCE[state.bounce]);
        }
    }
}

let textTimer = 0;
el.text.value = state.text;
el.text.addEventListener('input', () => {
    state.text = el.text.value;
    clearTimeout(textTimer);
    textTimer = setTimeout(() => { saveSettings(); rebuild(); }, 350);
});

wireCheck(el.upper, 'upper', rebuild);
wireOptions('optSplit', 'split', rebuild);
wireRange(el.size, el.sizeOut, 'size', (v) => `${v}%`, rebuild, () => {});
wireOptions('optAlign', 'align', rebuild);
wireOptions('optRelease', 'release', () => {});
wireOptions('optBounce', 'bounce', physicsChanged);
wireOptions('optFriction', 'friction', physicsChanged);
wireCheck(el.auto, 'auto', () => {});
wireOptions('optFormat', 'format', () => { clampDetails(); fit(); rebuild(); });
wireCheck(el.bleed, 'bleed', rebuild);

wireRange(el.steps, el.stepsOut, 'steps', (v) => String(v), () => {}, () => colorsChanged(false));
wireRange(el.hue, el.hueOut, 'hue', (v) => `${v}°`, () => {}, () => colorsChanged());
wireOptions('optCurve', 'curve', () => colorsChanged(false));
wireOptions('optColorBy', 'colorBy', draw);
wireOptions('optBg', 'bg', () => colorsChanged(false));

el.anchorAdd.addEventListener('click', () => {
    if (state.anchors.length >= 5) return;
    const last = state.anchors[state.anchors.length - 1];
    state.anchors.push([(last[0] + 60 + Math.random() * 120) % 360, 0.6 + Math.random() * 0.35, 0.3 + Math.random() * 0.45]);
    colorsChanged();
    saveSettings();
});
el.anchorDel.addEventListener('click', () => {
    if (state.anchors.length <= 2) return;
    state.anchors.pop();
    colorsChanged();
    saveSettings();
});

for (const [input, key] of [[el.detTitle, 'title'], [el.detDate, 'date'], [el.detNote, 'note']]) {
    input.value = state.details[key].text;
    input.addEventListener('input', () => {
        state.details[key].text = input.value;
        draw();
    });
    input.addEventListener('change', () => {
        saveSettings();
        if (state.solid && phase !== 'composed') { makeDetailBodies(); shakeAwake(); }
    });
}

el.detFont.addEventListener('change', async () => {
    state.detailFont = el.detFont.value;
    saveSettings();
    try {
        detailFont = await getFont(state.detailFont === 'same' ? state.font : state.detailFont);
    } catch { return; }
    draw();
    if (state.solid && phase !== 'composed') { makeDetailBodies(); shakeAwake(); }
});

wireRange(el.detSize, el.detSizeOut, 'detailSize', (v) => `${v}%`, () => {
    if (state.solid && phase !== 'composed') { makeDetailBodies(); shakeAwake(); }
}, draw);

wireCheck(el.solid, 'solid', () => {
    if (phase !== 'composed') { makeDetailBodies(); shakeAwake(); }
});

/** Let the pile react to a change in the details. */
function shakeAwake() {
    phase = 'falling';
    quiet = 0;
    updateButtons();
    startLoop();
}

/** Keep details on the poster when the format gets shorter. */
function clampDetails() {
    const H = posterH();
    for (const d of Object.values(state.details)) {
        d.y = clamp(d.y, 0, H - 30);
        d.x = clamp(d.x, 0, W);
    }
}

el.drop.addEventListener('click', drop);
el.shake.addEventListener('click', shake);
el.reset.addEventListener('click', () => { clearTimeout(autoDropTimer); compose(); });
el.shuffle.addEventListener('click', shuffleColors);
el.svg.addEventListener('click', exportSvg);
el.png.addEventListener('click', exportPng);

window.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const tag = e.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (e.code === 'Space' && tag !== 'BUTTON') { e.preventDefault(); shuffleColors(); }
    else if (e.key === 'd' || e.key === 'D') drop();
    else if (e.key === 's' || e.key === 'S') shake();
    else if (e.key === 'r' || e.key === 'R') { clearTimeout(autoDropTimer); compose(); }
});

new ResizeObserver(fit).observe(el.stage);

/* ── start ─────────────────────────────────────────────────────────── */

buildFontPicker();
computeColors();
renderSwatches();
renderPalette();
fit();
rebuild();

// For checking the page from the console or a test.
window.letterfall = { state, get phase() { return phase; }, get items() { return items; }, get fontSize() { return fontSize; }, drop, shake, compose, measure, perf: () => { const r = { stepMs: (perf.step / perf.steps).toFixed(1), drawMs: (perf.draw / perf.frames).toFixed(1), steps: perf.steps, simTime: simTime.toFixed(1), live: items.filter((i) => i.live && !i.frozen).length, frozen: items.filter((i) => i.frozen).length, asleep: items.filter((i) => i.live && !i.frozen && i.body.isSleeping()).length, waiting: items.filter((i) => !i.live).length, lastRelease: lastRelease.toFixed(1), colliders: world.colliders.len() }; perf.step = perf.steps = perf.draw = perf.frames = 0; return r; } };

/** Share of the pile area the settled letters cover, by column heights. */
function measure() {
    const { w, h } = pileArea();
    const inset = state.bleed ? 0 : margin();
    const floor = posterH() - inset;
    const cols = new Array(100).fill(floor);
    for (const it of items) {
        const p = pose(it);
        const c = Math.cos(p.a);
        const s = Math.sin(p.a);
        for (const piece of it.shapes) {
            let x0 = Infinity;
            let x1 = -Infinity;
            let top = Infinity;
            for (const [x, y] of piece) {
                const px = p.x + c * x - s * y;
                x0 = Math.min(x0, px);
                x1 = Math.max(x1, px);
                top = Math.min(top, p.y + s * x + c * y);
            }
            const a = Math.max(0, Math.floor(((x0 - inset) / w) * 100));
            const b = Math.min(99, Math.floor(((x1 - inset) / w) * 100));
            for (let k = a; k <= b; k++) cols[k] = Math.min(cols[k], top);
        }
    }
    return cols.reduce((a, y) => a + (floor - y), 0) / 100 / h;
}
