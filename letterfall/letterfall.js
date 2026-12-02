/* Letterfall — radical.graphics/letterfall
   Words are set in the chosen font exactly as they'd wrap on the poster;
   every letter (or word) then becomes its own rigid body built from the
   glyph's real outline, falls under gravity and settles into a pile.
   Physics: planck.js (Box2D). Outlines: opentype.js. Color: Poline. */

import { Poline, positionFunctions, randomHSLPair, randomHSLTriple } from './vendor/poline.mjs';
import { convexPieces } from './glyphs.js?v=1';
import { FONTS, fontUrl, previewCssUrl } from './fonts.js?v=1';

const { World, Vec2, Polygon, Box, Edge, MouseJoint } = globalThis.planck;
const opentype = globalThis.opentype;

/* ── constants ─────────────────────────────────────────────────────── */

const STORE_KEY = 'lf-settings';
const W = 1000;                 // poster width in poster units; height follows the format
const PPM = 100;                // poster units per physics metre
const STEP = 1 / 60;
const GRAVITY = 22;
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
        for (const w of para) {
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

/** The size at which the set text fills a share of the poster that its pile will fit. */
function autoSize(font) {
    const m = margin();
    const maxW = W - m * 2;
    const H = posterH();
    // A pile packs to about half the height of the set text, so the words start
    // out filling most of the poster and settle into its lower half.
    const target = (H - m * 2) * 0.9;
    let lo = 8;
    let hi = 600;
    for (let i = 0; i < 24; i++) {
        const mid = (lo + hi) / 2;
        const lines = wrap(font, mid, maxW);
        const tooWide = lines.some((l) => l.width > maxW * 1.001);
        if (lines.length * lineHeight(font, mid) > target || tooWide) hi = mid; else lo = mid;
    }
    return lo;
}

/* ── scene ─────────────────────────────────────────────────────────── */

let world = null;
let ground = null;
let detailBodies = [];
let items = [];        // { body, parts: [{ path, d, dx, dy, letter, word, line }], at, line }
let totalLetters = 0;
let font = null;
let detailFont = null;
let fontSize = 100;
let phase = 'composed'; // composed → falling → settled
let simTime = 0;
let quiet = 0;
let lastRelease = 0;
let shapeCache = new Map();
let buildToken = 0;

function fixtureDef() {
    return { density: 1, friction: FRICTION[state.friction], restitution: BOUNCE[state.bounce] };
}

function makeWorld() {
    world = new World({ gravity: Vec2(0, GRAVITY) });
    ground = world.createBody();
    const H = posterH() / PPM;
    const inset = state.bleed ? 0 : margin() / PPM;
    const w = W / PPM;
    const def = { friction: FRICTION[state.friction], restitution: BOUNCE[state.bounce] * 0.5 };
    ground.createFixture(new Edge(Vec2(-1, H - inset), Vec2(w + 1, H - inset)), def);
    ground.createFixture(new Edge(Vec2(inset, H - inset), Vec2(inset, -3 * H)), def);
    ground.createFixture(new Edge(Vec2(w - inset, H - inset), Vec2(w - inset, -3 * H)), def);
    detailBodies = [];
}

/** Outline and collision pieces for one glyph at the current size, cached. */
function glyphShape(glyph, coarse) {
    const key = `${glyph.index}|${fontSize.toFixed(2)}|${coarse.toFixed(2)}`;
    let s = shapeCache.get(key);
    if (!s) {
        const path = glyph.getPath(0, 0, fontSize);
        const d = path.toPathData(2);
        s = { d, path: new Path2D(d), pieces: d ? convexPieces(path.commands, fontSize, coarse) : [] };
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
    makeWorld();
    phase = 'composed';
    simTime = 0;
    quiet = 0;
    items = [];

    const m = margin();
    const maxW = W - m * 2;
    fontSize = autoSize(font) * (state.size / 100);
    const lines = wrap(font, fontSize, maxW);
    const lh = lineHeight(font, fontSize);
    const asc = (font.ascender / font.unitsPerEm) * fontSize;

    // Long texts get coarser collision shapes so the pile stays smooth.
    const count = lines.reduce((n, l) => n + l.words.reduce((k, w) => k + w.text.length, 0), 0);
    const coarse = clamp(count / 160, 1, 2.5);
    const space = font.getAdvanceWidth(' ', fontSize);
    const missing = new Set();

    let letter = 0;
    let wordIdx = 0;
    lines.forEach((line, li) => {
        const y = m + asc + li * lh;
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
    if (count > 600) notes.push('That\'s a lot of letters; the fall may run slowly.');
    el.textNote.textContent = notes.join(' ');

    updateButtons();
    draw();
}

function makeItem(parts, line) {
    const ox = parts[0].gx;
    const oy = parts[0].gy;
    const body = world.createBody({
        type: 'static',
        position: Vec2(ox / PPM, oy / PPM),
        linearDamping: 0.05,
        angularDamping: 0.35,
    });
    const def = fixtureDef();
    const out = [];
    for (const p of parts) {
        const dx = p.gx - ox;
        const dy = p.gy - oy;
        for (const piece of p.shape.pieces) {
            try {
                body.createFixture(new Polygon(piece.map(([px, py]) => Vec2((px + dx) / PPM, (py + dy) / PPM))), def);
            } catch { /* degenerate sliver */ }
        }
        out.push({ path: p.shape.path, d: p.shape.d, dx, dy, letter: p.letter, word: p.word, line: p.line });
    }
    return { body, parts: out, line, at: 0 };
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
        else if (state.release === 'cascade') it.at = (lines - 1 - it.line) * 0.16 + (i % 7) * 0.012;
        else it.at = Math.random() * Math.min(2.2, 0.6 + items.length * 0.012);
    });
    lastRelease = items.reduce((t, it) => Math.max(t, it.at), 0);
    makeDetailBodies();
    updateButtons();
    startLoop();
}

function release(it) {
    const b = it.body;
    if (b.isDynamic()) return;
    b.setType('dynamic');
    b.setAwake(true);
    // A nudge so identical letters don't fall in lockstep.
    b.setAngularVelocity((Math.random() - 0.5) * 0.8);
    b.setLinearVelocity(Vec2((Math.random() - 0.5) * 0.3, 0));
}

function shake() {
    if (phase === 'composed') { drop(); return; }
    for (const it of items) {
        const b = it.body;
        if (!b.isDynamic()) release(it);
        b.setAwake(true);
        const m = b.getMass();
        b.applyLinearImpulse(Vec2((Math.random() - 0.5) * 6 * m, -(4 + Math.random() * 6) * m), b.getWorldCenter(), true);
        b.applyAngularImpulse((Math.random() - 0.5) * 2 * b.getInertia(), true);
    }
    phase = 'falling';
    quiet = 0;
    simTime = Math.max(simTime, lastRelease);
    updateButtons();
    startLoop();
}

/** Static boxes under the details, when letters should land on them. */
function makeDetailBodies() {
    for (const b of detailBodies) world.destroyBody(b);
    detailBodies = [];
    if (!state.solid || phase === 'composed') return;
    for (const key of Object.keys(DETAIL_BASE)) {
        const box = detailBox(key);
        if (!box) continue;
        const b = world.createBody({ type: 'static', position: Vec2((box.x + box.w / 2) / PPM, (box.y + box.h / 2) / PPM) });
        b.createFixture(new Box(box.w / 2 / PPM, box.h / 2 / PPM), { friction: FRICTION[state.friction] });
        detailBodies.push(b);
        // Wake anything resting nearby so it notices the change.
        world.queryAABB({ lowerBound: Vec2(box.x / PPM - 0.5, box.y / PPM - 0.5), upperBound: Vec2((box.x + box.w) / PPM + 0.5, (box.y + box.h) / PPM + 0.5) }, (fx) => {
            fx.getBody().setAwake(true);
            return true;
        });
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
    draw();
    if (phase === 'falling' || drag) raf = requestAnimationFrame(frame);
}

function step() {
    simTime += STEP;
    for (const it of items) if (it.at <= simTime && !it.body.isDynamic()) release(it);
    world.step(STEP, 8, 3);
    if (drag && drag.joint) drag.joint.setTarget(drag.target);

    // Big piles never fall asleep on their own in Box2D — one jittering letter
    // keeps its whole island awake — so call it settled once everything is slow.
    if (phase !== 'falling' || drag || simTime < lastRelease + 0.3) return;
    let maxV = 0;
    for (const it of items) {
        const b = it.body;
        if (!b.isAwake() || !b.isDynamic()) continue;
        maxV = Math.max(maxV, b.getLinearVelocity().length() + Math.abs(b.getAngularVelocity()) * 0.3);
    }
    const since = simTime - lastRelease;
    if (maxV < 0.06 || (since > 10 && maxV < 0.25) || since > 20) quiet += STEP; else quiet = 0;
    if (quiet > 0.6) settle();
}

function settle() {
    for (const it of items) {
        it.body.setLinearVelocity(Vec2(0, 0));
        it.body.setAngularVelocity(0);
        it.body.setAwake(false);
    }
    phase = 'settled';
    updateButtons();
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
        const p = it.body.getPosition();
        const a = it.body.getAngle();
        c.save();
        c.translate(p.x * PPM, p.y * PPM);
        c.rotate(a);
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

let drag = null; // { kind: 'body', joint, target } | { kind: 'detail', key, ox, oy }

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

function hitBody(pt) {
    const v = Vec2(pt.x / PPM, pt.y / PPM);
    const d = 0.02;
    let found = null;
    world.queryAABB({ lowerBound: Vec2(v.x - d, v.y - d), upperBound: Vec2(v.x + d, v.y + d) }, (fx) => {
        const b = fx.getBody();
        if (b === ground || detailBodies.includes(b)) return true;
        if (fx.testPoint(v)) { found = b; return false; }
        return true;
    });
    return found;
}

el.canvas.addEventListener('pointerdown', (e) => {
    if (!world) return;
    const pt = toPoster(e);
    const key = hitDetail(pt);
    if (key) {
        const d = state.details[key];
        drag = { kind: 'detail', key, ox: pt.x - d.x, oy: pt.y - d.y };
    } else {
        const body = hitBody(pt);
        if (!body) return;
        const it = items.find((x) => x.body === body);
        clearTimeout(autoDropTimer);
        if (phase === 'composed') {
            // Grabbing a letter before the drop lets it go on its own.
            phase = 'falling';
            lastRelease = simTime = 0;
            for (const x of items) x.at = Infinity;
            updateButtons();
        }
        if (it) release(it);
        const target = Vec2(pt.x / PPM, pt.y / PPM);
        const joint = world.createJoint(new MouseJoint({ maxForce: 600 * body.getMass(), frequencyHz: 6, dampingRatio: 0.8 }, ground, body, target));
        drag = { kind: 'body', joint, target };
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
        drag.target = Vec2(pt.x / PPM, pt.y / PPM);
    } else {
        moveDetail(drag.key, pt.x - drag.ox, pt.y - drag.oy);
        draw();
    }
});

function endDrag() {
    if (!drag) return;
    if (drag.kind === 'body') {
        world.destroyJoint(drag.joint);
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
        const p = it.body.getPosition();
        const deg = (it.body.getAngle() * 180) / Math.PI;
        out.push(`<g transform="translate(${n2(p.x * PPM)} ${n2(p.y * PPM)}) rotate(${n2(deg)})">`);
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
        for (let fx = it.body.getFixtureList(); fx; fx = fx.getNext()) {
            fx.setFriction(FRICTION[state.friction]);
            fx.setRestitution(BOUNCE[state.bounce]);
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
window.letterfall = { state, get phase() { return phase; }, get items() { return items; }, drop, shake, compose };
