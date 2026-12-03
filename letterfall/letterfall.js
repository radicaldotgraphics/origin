/* Letterfall — radical.graphics/letterfall
   Words are set in the chosen font exactly as they'd wrap on the poster;
   every letter (or word) then becomes its own rigid body built from the
   glyph's real outline, falls under gravity and settles into a pile.
   Physics: Rapier (WebAssembly). Outlines: opentype.js. Color: Poline. */

import { Poline, positionFunctions, randomHSLPair, randomHSLTriple } from './vendor/poline.mjs';
import { convexPieces, hullPieces, piecesArea } from './glyphs.js?v=3';
import { FONTS, fontUrl, previewCssUrl } from './fonts.js?v=2';
import { PRESETS } from './presets.js?v=6';
import * as RAPIER from './vendor/rapier2d.mjs';

const physicsReady = RAPIER.init();
const opentype = globalThis.opentype;

/* ── constants ─────────────────────────────────────────────────────── */

const STORE_KEY = 'lf-settings';
const W = 1000;                 // poster width in poster units
const H_POSTER = Math.round(W * 16 / 9); // 9:16
const STEP = 1 / 60;
const GRAVITY = 2200;           // poster units / s²
// Share of the area inside the margins the settled pile should cover.
const FILL = 0.9;
// Collision area of the letters ÷ area of the pile they settle into, fitted
// to test drops. Up to a few hundred letters a pile settles fairly tight;
// thousands are let go in batches and freeze as they land, so the pile stays
// looser. Whole words pack looser when few, tighter when many.
function pack(n) {
    const l = Math.log10(Math.max(1, n));
    if (state.split === 'words') return l <= 3.3 ? clamp(0.5 + 0.18 * (l - 1.95), 0.45, 0.75) : clamp(0.74 - 0.33 * (l - 3.3), 0.45, 0.75);
    return l <= 2.6 ? 0.72 : clamp(0.72 - 0.4 * (l - 2.6), 0.4, 0.72);
}
// Beyond this many letters each one collides as a single convex hull.
const HULL_ONLY = 1500;
// Most letters moving at once. Long texts are let go as earlier ones come to
// rest and freeze, so a pile of thousands builds up like sand instead of
// stalling the page.
const LIVE_CAP = 1200;
const BOUNCE = { none: 0, some: 0.22, lots: 0.5 };
const FRICTION = { slick: 0.12, normal: 0.5, grippy: 0.95 };
// Detail lines, top to bottom: title, author, date.
const DETAIL_BASE = [64, 24, 24];
const SIZES = { xs: 0.6, s: 0.8, m: 1, l: 1.25, xl: 1.55 };
const DETAIL_SIZES = { s: 1, m: 1.3, l: 1.7 };

const defaults = {
    text: PRESETS[0].text,
    preset: PRESETS[0].id,   // or 'last' for the person's own words
    lastInput: 'One Two Three Four Five Six Seven Eight Nine Ten',
    upper: true,
    split: 'letters',
    font: 'anton',
    size: 'm',
    bounce: 'some',
    friction: 'normal',
    anchors: [[18, 0.85, 0.55], [48, 0.95, 0.62], [205, 0.7, 0.32]],
    hue: 0,
    colorBy: 'letter',
    bg: 'light',
    lines: [...PRESETS[0].lines],
    detailFont: 'space-grotesk',
    detailScale: 's',
    showDetails: true,
    open: { words: true, type: true, fall: true, color: true, details: false },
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
    presets: $('lfPresets'),
    uploadDlg: $('lfUploadDlg'),
    uploadNote: $('lfUploadNote'),
    showDet: $('lfShowDet'),
    anchors: $('lfAnchors'),
    anchorAdd: $('lfAnchorAdd'),
    anchorDel: $('lfAnchorDel'),
    hue: $('lfHue'),
    hueOut: $('lfHueOut'),
    lines: [$('lfLine1'), $('lfLine2'), $('lfLine3')],
    detFont: $('lfDetFont'),
    drop: $('lfDrop'),
    shake: $('lfShake'),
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
        if (k === 'open') {
            if (saved.open && typeof saved.open === 'object') Object.assign(out.open, saved.open);
        } else if (typeof saved[k] === typeof base[k]) {
            out[k] = saved[k];
        }
    }
    if (!Array.isArray(out.anchors) || out.anchors.length < 2) out.anchors = structuredClone(base.anchors);
    // A font that has left the list (or a saved upload) falls back to the default.
    if (!FONTS.some((f) => f.id === out.font)) out.font = base.font;
    if (out.detailFont !== 'same' && !FONTS.some((f) => f.id === out.detailFont)) out.detailFont = base.detailFont;
    if (!String(out.lastInput || '').trim()) out.lastInput = base.lastInput;
    // A preset that has gone keeps its words as Custom.
    if (out.preset !== 'last' && !PRESETS.some((p) => p.id === out.preset)) { out.preset = 'last'; out.lastInput = out.text; }
    if (!SIZES[out.size]) out.size = base.size;
    if (!DETAIL_SIZES[out.detailScale]) out.detailScale = base.detailScale;
    if (!Array.isArray(out.lines) || out.lines.length !== 3) out.lines = [...base.lines];
    return out;
}

const posterH = () => H_POSTER;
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

let fontsOpen = false;

function buildFontPicker() {
    el.fonts.replaceChildren();
    const list = userFont ? [{ id: 'user', name: userFont.name, family: 'lf-user', w: 400 }, ...FONTS] : FONTS;
    // Half the list sits behind "More" until it is opened (or the chosen font is in that half).
    const half = Math.ceil(list.length / 2);
    if (list.findIndex((f) => f.id === state.font) >= half) fontsOpen = true;
    list.forEach((f, i) => {
        if (!fontsOpen && i >= half) return;
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'opt pill';
        b.dataset.val = f.id;
        b.setAttribute('role', 'radio');
        b.textContent = f.name;
        b.style.fontFamily = `'${f.family || f.name}', sans-serif`;
        b.style.fontWeight = f.w;
        el.fonts.append(b);
    });
    if (!fontsOpen) {
        const more = document.createElement('button');
        more.type = 'button';
        more.className = 'opt pill moreFonts';
        more.textContent = 'More';
        more.addEventListener('click', () => { fontsOpen = true; buildFontPicker(); });
        el.fonts.append(more);
    }
    // Last in the list: "+" opens the upload dialog.
    const add = document.createElement('button');
    add.type = 'button';
    add.className = 'opt pill addFont';
    add.textContent = '+';
    add.title = 'Upload a font';
    add.setAttribute('aria-label', 'Upload a font');
    add.addEventListener('click', () => {
        el.uploadNote.textContent = '';
        el.uploadDlg.showModal();
    });
    el.fonts.append(add);
    syncFontPicker();

    const cur = state.detailFont;
    el.detFont.replaceChildren();
    const same = new Option('Same as the letters', 'same');
    el.detFont.append(same);
    for (const f of list) el.detFont.append(new Option(f.name, f.id));
    el.detFont.value = list.some((f) => f.id === cur) || cur === 'same' ? cur : defaults.detailFont;
}

function syncFontPicker() {
    for (const b of el.fonts.children) if (b.dataset.val) b.setAttribute('aria-checked', String(b.dataset.val === state.font));
}

el.fonts.addEventListener('click', (e) => {
    const b = e.target.closest('.opt');
    if (!b || !b.dataset.val) return;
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
        el.uploadDlg.close();
        rebuild();
    } catch (err) {
        el.uploadNote.textContent = `Couldn't read that font (${err.message}). Try a TTF or OTF.`;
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
let lineCount = 1;
let colors = { palette: [], row: [], bg: '#fff', letters: ['#000'], solid: '#000', detail: '#000' };

/** Steps between anchors: a few for cycling, more when a sweep or many lines want a smooth run. */
function steps() {
    const n = state.anchors.length;
    if (state.colorBy === 'sweep') return 8;
    // Enough for every line to get its own color, top to bottom.
    if (state.colorBy === 'line') return Math.min(8, Math.max(2, Math.ceil((lineCount - n) / (n - 1)) + 1));
    return 2;
}

/** The steps the palette row shows between anchors, whatever the poster uses. */
const SHOW_STEPS = 3;

function polineHex(numPoints) {
    const p = new Poline({
        anchorColors: state.anchors.map((a) => [...a]),
        numPoints,
        positionFunction: positionFunctions.linearPosition,
    });
    if (state.hue) p.shiftHue(state.hue);
    return p.colors;
}

function computeColors() {
    const hsl = polineHex(steps());
    const palette = hsl.map(([h, s, l]) => hex(hslToRgb(h, s, l)));
    const row = polineHex(SHOW_STEPS).map(([h, s, l]) => hex(hslToRgb(h, s, l)));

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
    colors = { palette, row, bg, letters, solid: best, detail };
}

function letterColor(part, total) {
    const L = colors.letters;
    switch (state.colorBy) {
        case 'word': return L[part.word % L.length];
        case 'line': return L[Math.min(L.length - 1, Math.floor((part.line / lineCount) * L.length))];
        case 'sweep': return L[Math.min(L.length - 1, Math.floor((part.letter / Math.max(1, total)) * L.length))];
        case 'solid': return colors.solid;
        default: return L[part.letter % L.length];
    }
}

/* The palette as a row: anchors are big, editable dots; Poline's steps between
   them are small ones. Rebuilt only when the count changes, so a color picker
   that is open stays open while its anchor is dragged. */
function renderSwatches(force = true) {
    // Always SHOW_STEPS small dots between anchors, from a palette of its own.
    const pal = colors.row;
    const n = state.anchors.length;
    const per = (pal.length - 1) / (n - 1);
    const shown = Number.isInteger(per) ? pal.map((c, i) => (i % per === 0 ? { c, anchor: i / per } : { c })) : [];
    if (!force && el.anchors.children.length === shown.length) {
        shown.forEach((d, i) => { el.anchors.children[i].style.background = d.c; });
        return;
    }
    el.anchors.replaceChildren();
    for (const d of shown) {
        if (d.anchor !== undefined) { el.anchors.append(anchorDot(d.anchor, d.c)); continue; }
        const s = document.createElement('span');
        s.className = 'dot step';
        s.style.background = d.c;
        el.anchors.append(s);
    }
    // Should the palette ever not line up with the anchors, still offer every anchor.
    if (!Number.isInteger(per)) {
        el.anchors.replaceChildren(...state.anchors.map((a, k) => anchorDot(k, hex(hslToRgb(a[0] + state.hue, a[1], a[2])))));
    }
    el.anchorAdd.disabled = n >= 5;
    el.anchorDel.disabled = n <= 2;
}

function anchorDot(k, c) {
        const label = document.createElement('label');
        label.className = 'dot anchor';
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
        return label;
}

function colorsChanged(swatches = true) {
    computeColors();
    renderSwatches(swatches);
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
    // Leave the details their room at the top.
    const det = detailsHeight();
    return { w: W - inset * 2, h: posterH() - inset - m - (det ? det + m * 0.5 : 0) };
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
/** Size that fills the poster, times `mult` (the XS–XL choice), never wider than the stage. */
function autoSize(f, mult = 1) {
    const { w, h } = pileArea();
    const maxW = W - margin() * 2;
    let ink = 0;
    let count = 0;
    let widest = 0;     // widest unbreakable unit at size 100
    for (const para of words()) {
        for (const word of para) {
            for (const ch of word) {
                const g = f.charToGlyph(ch);
                if (g.index !== 0) { ink += glyphArea100(f, g); count++; }
            }
            // The widest thing that falls on its own: a whole word, or a single letter.
            widest = Math.max(widest, state.split === 'words'
                ? f.getAdvanceWidth(word, 100, { kerning: true })
                : Math.max(...[...word].map((ch) => f.getAdvanceWidth(ch, 100))));
        }
    }
    if (!ink) return 100;
    let size = 100 * Math.sqrt((pack(count) * FILL * w * h) / ink) * mult;
    // Whatever the size picked, every unit still has to fit across, and a lone letter shouldn't be taller than half the poster.
    if (widest) size = Math.min(size, (100 * maxW * 0.94) / widest);
    return clamp(size, 4, h * 0.5 / (f.ascender / f.unitsPerEm));
}

/* ── scene ─────────────────────────────────────────────────────────── */

let world = null;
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
    autoDropTimer = setTimeout(drop, 650);
}

/** Set the words on the poster as still bodies, ready to drop. */
function compose() {
    stopLoop();
    const m = margin();
    const maxW = W - m * 2;
    fontSize = autoSize(font, SIZES[state.size]);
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
    lineCount = Math.max(1, items.reduce((k, it) => Math.max(k, it.line + 1), 0));
    if (state.colorBy === 'line') { computeColors(); renderSwatches(false); } // the steps follow the line count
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
    // Everything lets go at once (streamed past LIVE_CAP for long texts).
    for (const it of items) it.at = 0;
    lastRelease = 0;
    waiting = items.length;
    moving = 0;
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

let raf = 0;
let lastT = 0;
let acc = 0;

function startLoop() {
    if (raf) return;
    lastT = performance.now();
    acc = 0;
    raf = requestAnimationFrame(frame);
    logoSync();
}

function stopLoop() {
    cancelAnimationFrame(raf);
    raf = 0;
    logoSync();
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
    else logoSync();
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
    keepUpright();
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
        // A letter past the tilt limit is still being leant back: give it longer before it sets.
        if (it.still > (it.tilted ? 0.8 : 0.4) && !(drag && drag.item === it)) freeze(it); else moving++;
    }
    // A big pile can keep one letter jittering for ever, so call it settled
    // once everything is slow.
    if (drag || waiting || simTime < lastRelease + 0.3) return;
    const since = simTime - lastRelease;
    if (!moving || maxV < 6 || (since > 10 && maxV < 25) || since > 20) quiet += dt; else quiet = 0;
    if (quiet > 0.6 || !moving) settle();
}

/* Letters tip freely up to TILT either way from upright. Past it, turning
   further gets harder the further they go (spin away from upright is damped
   and a gentle torque leans them back), so most land readable, yet a hard
   enough knock can still lay one on its side. */
const TILT = (65 * Math.PI) / 180;
const TILT_RAMP = (10 * Math.PI) / 180; // over this much more, resistance reaches full
const upright = { damp: 0.5, lean: 4, ramp: TILT_RAMP };

function keepUpright() {
    // Torque that would tip a letter-sized block over, as an angular acceleration: ~6g/h.
    const tip = (6 * GRAVITY / ppm) / (fontSize * 0.75 / ppm);
    for (const it of items) {
        if (!it.live || it.frozen) continue;
        const b = it.body;
        let a = b.rotation() % (2 * Math.PI);
        if (a > Math.PI) a -= 2 * Math.PI;
        if (a < -Math.PI) a += 2 * Math.PI;
        const over = Math.abs(a) - TILT;
        it.tilted = over > 0;
        if (over <= 0) { it.overT = 0; continue; }
        // A letter wedged past the limit for a while is let be, rather than fought for ever.
        it.overT = (it.overT || 0) + STEP;
        const giveUp = Math.max(0, 1 - Math.max(0, it.overT - 1) / 1);
        if (!giveUp) { it.tilted = false; continue; }
        const r = Math.min(1, over / upright.ramp) * giveUp; // 0 at the limit, 1 once well past it
        const away = Math.sign(a);
        const w = b.angvel();
        // Turning further over: damp hard. Turning back: leave it be.
        if (w * away > 0) b.setAngvel(w * (1 - upright.damp * r), false);
        // And a lean back toward upright, growing with the overshoot.
        b.applyTorqueImpulse(-away * b.principalInertia() * upright.lean * tip * r * STEP, true);
    }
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
}

/* ── details ───────────────────────────────────────────────────────── */

/** The detail lines stacked top left: each line's size, top and baseline. */
function detailLayout() {
    if (!detailFont || !state.showDetails) return [];
    const f = detailFont;
    const k = DETAIL_SIZES[state.detailScale];
    const out = [];
    let y = margin();
    state.lines.forEach((text, i) => {
        if (!text.trim()) return;
        const size = DETAIL_BASE[i] * k;
        const asc = (f.ascender / f.unitsPerEm) * size;
        const desc = (-f.descender / f.unitsPerEm) * size;
        if (out.length) y += size * 0.15;
        out.push({ i, text, size, top: y, baseline: y + asc });
        y += asc + desc;
    });
    return out;
}

function detailsHeight() {
    const L = detailLayout();
    if (!L.length) return 0;
    const last = L[L.length - 1];
    return last.baseline + (-detailFont.descender / detailFont.unitsPerEm) * last.size - margin();
}

const detailPaths = new Map(); // cache key → { d, path }

function detailPaths_() {
    return detailLayout().map((l) => {
        const ck = `${l.i}|${l.text}|${l.size}|${state.detailFont}|${state.font}`;
        let p = detailPaths.get(ck);
        if (!p) {
            const d = detailFont.getPath(l.text, 0, 0, l.size, { kerning: true }).toPathData(2);
            p = { d, path: new Path2D(d) };
            for (const key of detailPaths.keys()) if (key.startsWith(`${l.i}|`)) detailPaths.delete(key);
            detailPaths.set(ck, p);
        }
        return { ...p, x: margin(), y: l.baseline, i: l.i };
    });
}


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

    {
        c.fillStyle = colors.detail;
        for (const p of detailPaths_()) {
            c.save();
            c.translate(p.x, p.y);
            c.fill(p.path);
            c.restore();
        }
    }
    c.restore();
}

/* ── pointer: drag letters and details ─────────────────────────────── */

let drag = null; // { kind: 'body', item, lx, ly, tx, ty }

function toPoster(e) {
    const r = el.canvas.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * posterH() };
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
    {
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
        el.canvas.classList.toggle('grab', !!hitBody(pt));
        return;
    }
    drag.tx = pt.x / ppm;
    drag.ty = pt.y / ppm;
});

function endDrag() {
    if (!drag) return;
    quiet = 0;
    startLoop();
    drag = null;
    el.canvas.classList.remove('grabbing');
}

el.canvas.addEventListener('pointerup', endDrag);
el.canvas.addEventListener('pointercancel', endDrag);

/* ── export ────────────────────────────────────────────────────────── */

function fileName(ext) {
    const base = (state.lines[0] || words().flat().slice(0, 4).join(' ') || 'letterfall')
        .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'letterfall';
    return `radical_graphics_${base}.${ext}`;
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
    // Always 1x: one poster unit to one pixel (1000 wide), whatever the screen or PNG size.
    const H = posterH();
    const out = [
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}px" height="${H}px">`,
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
    if (detailLayout().length) {
        out.push(`<g id="details" fill="${colors.detail}">`);
        for (const p of detailPaths_()) {
            out.push(`<path id="line${p.i + 1}" transform="translate(${n2(p.x)} ${n2(p.y)})" d="${p.d}"/>`);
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
    // Anything typed is kept as Custom.
    state.lastInput = state.text;
    state.preset = 'last';
    syncPresets();
    clearTimeout(textTimer);
    textTimer = setTimeout(() => { saveSettings(); rebuild(); }, 350);
});

wireCheck(el.upper, 'upper', rebuild);
wireOptions('optSplit', 'split', rebuild);
wireOptions('optSize', 'size', rebuild);
wireOptions('optBounce', 'bounce', physicsChanged);
wireOptions('optFriction', 'friction', physicsChanged);

wireRange(el.hue, el.hueOut, 'hue', (v) => `${v}°`, () => {}, () => colorsChanged());
wireOptions('optColorBy', 'colorBy', () => colorsChanged(false));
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

el.lines.forEach((input, i) => {
    input.value = state.lines[i];
    input.addEventListener('input', () => {
        state.lines[i] = input.value;
        draw();
    });
    input.addEventListener('change', saveSettings);
});

// Detail changes only redraw the details; the pile is left where it lies.
el.detFont.addEventListener('change', async () => {
    state.detailFont = el.detFont.value;
    saveSettings();
    try {
        detailFont = await getFont(state.detailFont === 'same' ? state.font : state.detailFont);
    } catch { return; }
    draw();
});

wireOptions('optDetSize', 'detailScale', draw);

function syncShowDet() {
    const label = state.showDetails ? 'Hide details' : 'Show details';
    el.showDet.setAttribute('aria-pressed', String(state.showDetails));
    el.showDet.setAttribute('aria-label', label);
    el.showDet.title = label;
}
syncShowDet();
el.showDet.addEventListener('click', (e) => {
    e.preventDefault(); // inside the summary: don't fold the section
    state.showDetails = !state.showDetails;
    syncShowDet();
    saveSettings();
    draw();
});

/* ── presets ───────────────────────────────────────────────────────── */

function buildPresets() {
    const list = [...PRESETS.map((p) => ({ id: p.id, name: p.name })), { id: 'last', name: 'Custom' }];
    el.presets.replaceChildren(...list.map((p) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'opt pill';
        b.dataset.val = p.id;
        b.setAttribute('role', 'radio');
        b.textContent = p.name;
        return b;
    }));
    syncPresets();
}

function syncPresets() {
    for (const b of el.presets.children) {
        b.setAttribute('aria-checked', String(b.dataset.val === state.preset));
    }
    // The text box is only for Custom; a preset's words aren't for editing.
    el.text.hidden = state.preset !== 'last';
}

el.presets.addEventListener('click', (e) => {
    const b = e.target.closest('.opt');
    if (!b) return;
    if (b.dataset.val === 'last') {
        state.text = state.lastInput;
    } else {
        const p = PRESETS.find((x) => x.id === b.dataset.val);
        state.text = p.text;
        state.lines = [...p.lines];
        el.lines.forEach((input, i) => { input.value = state.lines[i]; });
    }
    state.preset = b.dataset.val;
    el.text.value = state.text;
    syncPresets();
    if (state.preset === 'last') el.text.focus();
    saveSettings();
    rebuild();
});

/* ── sections ──────────────────────────────────────────────────────── */

for (const d of document.querySelectorAll('#lfControls details[data-sec]')) {
    const key = d.dataset.sec;
    if (key in state.open) d.open = state.open[key];
    d.addEventListener('toggle', () => {
        state.open[key] = d.open;
        saveSettings();
    });
}

el.drop.addEventListener('click', drop);
el.shake.addEventListener('click', shake);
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
});

new ResizeObserver(fit).observe(el.stage);

/* ── start ─────────────────────────────────────────────────────────── */

buildFontPicker();
buildPresets();
computeColors();
renderSwatches();
fit();
rebuild();

// For checking the page from the console or a test.
/* ── logo ──────────────────────────────────────────────────────────── */

/* The site's Lottie mark, as on /qrcode. Loaded last so it never delays the
   poster, and the static mark stays until the animation is on screen. It holds
   still while the letters fall, so the physics has the main thread to itself,
   and plays on once they settle. */
let logoAnim = null;
let logoForce = false; // debug: keep it playing through the fall

function logoSync() {
    if (!logoAnim) return;
    const busy = !!raf && !logoForce;
    if (busy && !logoAnim.isPaused) logoAnim.pause();
    else if (!busy && logoAnim.isPaused && !document.hidden) logoAnim.play();
}

document.addEventListener('visibilitychange', () => {
    if (!logoAnim) return;
    if (document.hidden) logoAnim.pause(); else logoSync();
});

/** True when a layer paints with the lavender accent rather than the ink colour. */
function isAccentLayer(layer) {
    let accent = false;
    (function walk(node) {
        if (accent || !node || typeof node !== 'object') return;
        if (Array.isArray(node)) { node.forEach(walk); return; }
        if (node.ty === 'fl' && node.c && Array.isArray(node.c.k)) {
            const [r, g, b] = node.c.k;
            if (r + g + b > 1.5) accent = true;
        }
        Object.values(node).forEach(walk);
    })(layer);
    return accent;
}

function initLogo() {
    const host = $('lfMarkAnim');
    const mark = $('lfMark');
    if (!host || !mark || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    Promise.all([
        import('./vendor/lottie-light.js'),
        fetch(new URL('../data.json', import.meta.url)).then((r) => {
            if (!r.ok) throw new Error(`data.json ${r.status}`);
            return r.json();
        }),
    ]).then(([{ default: lottie }, data]) => {
        data.layers = data.layers.filter((l) => !isAccentLayer(l));
        const anim = lottie.loadAnimation({
            container: host,
            renderer: 'svg',
            loop: true,
            autoplay: false,
            animationData: data,
            rendererSettings: { viewBoxSize: '191 271 1607 452', preserveAspectRatio: 'xMidYMid meet' },
        });
        anim.addEventListener('DOMLoaded', () => {
            mark.classList.add('animated');
            logoAnim = anim;
            logoSync();
        });
    }).catch(() => { /* the static mark stands in */ });
}
initLogo();

window.letterfall = { upright, logo: { get anim() { return logoAnim; }, set force(v) { logoForce = v; logoSync(); } }, state, get phase() { return phase; }, get items() { return items; }, get fontSize() { return fontSize; }, drop, shake, compose, measure, perf: () => { const r = { stepMs: (perf.step / perf.steps).toFixed(1), drawMs: (perf.draw / perf.frames).toFixed(1), steps: perf.steps, simTime: simTime.toFixed(1), live: items.filter((i) => i.live && !i.frozen).length, frozen: items.filter((i) => i.frozen).length, asleep: items.filter((i) => i.live && !i.frozen && i.body.isSleeping()).length, waiting: items.filter((i) => !i.live).length, lastRelease: lastRelease.toFixed(1), colliders: world.colliders.len() }; perf.step = perf.steps = perf.draw = perf.frames = 0; return r; } };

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
