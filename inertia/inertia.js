// Inertia — radical.graphics/inertia
//
// A brush of a few ribbons, each a damped spring chasing the pointer. Each step
// a ribbon lays down one filled shape, bounded by curved edges either side of
// its path; the faster it moves the wider that shape. The shape is filled flat
// with the color of a single pixel of the source image under the paper, so
// layered strokes rebuild the image loosely, in blocks. Everything drawn is
// kept as vector segments, so the painting can be replayed at any size: the
// live canvases, a huge PNG, or SVG split across as many files as it needs.

// ── Document ────────────────────────────────────────────────────────────────

const DOC_LONG = 2000;         // long edge of the document, in document units
const SAMPLE_LONG = 2048;      // long edge of the color-sampling bitmap
// One segment: left edge (x0 y0 cx cy x1 y1), right edge (same), fill rgba,
// edge-line rgba, edge-line width.
const STRIDE = 21;
const FIXED_DT = 1000 / 60;    // physics runs at 60 Hz regardless of display rate

const doc = { w: DOC_LONG, h: Math.round(DOC_LONG * 2 / 3) };

// ── Settings ────────────────────────────────────────────────────────────────

const BRUSH_SLIDERS = [
    { key: 'bristles', label: 'Ribbons', min: 1, max: 12, step: 1 },
    { key: 'stiffness', label: 'Pull', min: 0.01, max: 0.5, step: 0.005 },
    { key: 'inertia', label: 'Inertia', min: 0.5, max: 0.985, step: 0.005 },
];

// Ribbon scale multiplies each preset's slow and fast widths and its spread.
const SCALES = { xs: 0.25, s: 0.5, m: 1, l: 2, xl: 4 };
const SCALE_ORDER = ['xs', 's', 'm', 'l', 'xl'];
// Edge lines: always a thin, faint, darker trace of each shape's sides.
const EDGE_ALPHA = 0.3;
const EDGE_DARK = 0.5;
const EDGE_WIDTH = 0.3;
const RANDOM_CURL = 0.2;   // the '+random' checkbox next to Inertia
const SOURCE_VIEW = 0.15;  // the source image shows faintly under the paint
const BACKGROUNDS = { white: '#ffffff', gray: '#808080', black: '#000000' };

const COLOR_SLIDERS = [
    { key: 'alpha', label: 'Opacity', min: 0, max: 1, step: 0.01 },
];

const LAYER_SLIDERS = [
    { key: 'opacity', label: 'Layer opacity', min: 0, max: 1, step: 0.01 },
];

const EXPORT_SLIDERS = [
    { key: 'weight', label: 'Outline weight', values: [0, 0.5, 1, 2] },
];

const PRESETS = {
    bands:  { bristles: 3,  spread: 90,  stiffness: 0.05, inertia: 0.92, variance: 0.5,  minWidth: 1,   maxWidth: 160, speedRef: 45, random: false, alpha: 0.75, hold: 3 },
    glass:  { bristles: 6,  spread: 140, stiffness: 0.03, inertia: 0.94, variance: 0.7,  minWidth: 0,   maxWidth: 260, speedRef: 60, random: false, alpha: 0.18, hold: 8 },
    loops:  { bristles: 4,  spread: 40,  stiffness: 0.04, inertia: 0.95, variance: 0.6,  minWidth: 0.5, maxWidth: 70,  speedRef: 35, random: true,  alpha: 0.7,  hold: 2 },
    hair:   { bristles: 12, spread: 60,  stiffness: 0.03, inertia: 0.94, variance: 0.9,  minWidth: 0.1, maxWidth: 3,   speedRef: 50, random: false, alpha: 0.6,  hold: 1 },
};

const settings = {
    preset: 'bands',
    ...PRESETS.bands,
    paper: '#ffffff',
    scale: 'm',
    weight: 1,
};

const SETTINGS_KEY = 'ib.settings.v4';
try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null');
    if (saved && typeof saved === 'object') Object.assign(settings, saved);
} catch (e) { /* storage unavailable: defaults */ }
settings.bristles = Math.min(12, settings.bristles);
if (!SCALES[settings.scale]) settings.scale = 'm';

const scale = () => SCALES[settings.scale];

let saveTimer = 0;
function saveSettings() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
        try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch (e) { /* ignore */ }
    }, 300);
}

// ── Elements ────────────────────────────────────────────────────────────────

const $ = (id) => document.getElementById(id);
const stage = $('ibStage');
const sheet = $('ibSheet');
const sourceCanvas = $('ibSource');
const layersEl = $('ibLayers');
const cursorCanvas = $('ibCursor');
const cursorCtx = cursorCanvas.getContext('2d');

let view = { scale: 1, cssW: 0, cssH: 0, dpr: 1 };

// ── Segment storage ─────────────────────────────────────────────────────────

class SegBuffer {
    constructor(cap = 4096) { this.data = new Float32Array(cap * STRIDE); this.count = 0; }
    push(seg) {
        if ((this.count + 1) * STRIDE > this.data.length) {
            const next = new Float32Array(this.data.length * 2);
            next.set(this.data);
            this.data = next;
        }
        this.data.set(seg, this.count * STRIDE);
        this.count++;
    }
    truncate(n) { this.count = Math.min(this.count, n); }
    slice(from, to) { return this.data.slice(from * STRIDE, to * STRIDE); }
    append(arr) {
        const n = arr.length / STRIDE;
        while ((this.count + n) * STRIDE > this.data.length) {
            const next = new Float32Array(this.data.length * 2);
            next.set(this.data);
            this.data = next;
        }
        this.data.set(arr, this.count * STRIDE);
        this.count += n;
    }
}

// Each segment is a closed shape: along the left edge, across, back along the
// right edge. Edge lines, when on, trace the two curved sides only.
function drawSegments(ctx, buf, from, to, weight = 1) {
    const d = buf.data;
    for (let i = from; i < to; i++) {
        const o = i * STRIDE;
        if (d[o + 15] > 0) {
            ctx.fillStyle = `rgba(${d[o + 12] | 0},${d[o + 13] | 0},${d[o + 14] | 0},${d[o + 15]})`;
            ctx.beginPath();
            ctx.moveTo(d[o], d[o + 1]);
            ctx.quadraticCurveTo(d[o + 2], d[o + 3], d[o + 4], d[o + 5]);
            ctx.lineTo(d[o + 10], d[o + 11]);
            ctx.quadraticCurveTo(d[o + 8], d[o + 9], d[o + 6], d[o + 7]);
            ctx.closePath();
            ctx.fill();
        }
        if (d[o + 19] > 0 && weight > 0) {
            ctx.strokeStyle = `rgba(${d[o + 16] | 0},${d[o + 17] | 0},${d[o + 18] | 0},${d[o + 19]})`;
            ctx.lineWidth = d[o + 20] * weight;
            ctx.beginPath();
            ctx.moveTo(d[o], d[o + 1]);
            ctx.quadraticCurveTo(d[o + 2], d[o + 3], d[o + 4], d[o + 5]);
            ctx.moveTo(d[o + 6], d[o + 7]);
            ctx.quadraticCurveTo(d[o + 8], d[o + 9], d[o + 10], d[o + 11]);
            ctx.stroke();
        }
    }
}

// ── Layers ──────────────────────────────────────────────────────────────────

let layers = [];
let active = 0;
let layerSeq = 0;

function makeLayer(props = {}) {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const layer = {
        id: ++layerSeq,
        name: props.name || `Layer ${layerSeq}`,
        visible: props.visible ?? true,
        opacity: props.opacity ?? 1,
        blend: props.blend || 'normal',
        segs: new SegBuffer(),
        canvas, ctx,
    };
    sizeLayerCanvas(layer);
    applyLayerStyle(layer);
    return layer;
}

function sizeLayerCanvas(layer) {
    layer.canvas.width = Math.max(1, Math.round(view.cssW * view.dpr));
    layer.canvas.height = Math.max(1, Math.round(view.cssH * view.dpr));
    prepCtx(layer.ctx);
}

function prepCtx(ctx) {
    const s = (ctx.canvas.width / doc.w);
    ctx.setTransform(s, 0, 0, s, 0, 0);
    ctx.lineCap = 'butt';
    ctx.lineJoin = 'round';
}

function applyLayerStyle(layer) {
    layer.canvas.style.opacity = layer.visible ? layer.opacity : 0;
    layer.canvas.style.mixBlendMode = layer.blend;
}

function redrawLayer(layer) {
    const c = layer.canvas;
    layer.ctx.save();
    layer.ctx.setTransform(1, 0, 0, 1, 0, 0);
    layer.ctx.clearRect(0, 0, c.width, c.height);
    layer.ctx.restore();
    drawSegments(layer.ctx, layer.segs, 0, layer.segs.count);
}

function mountLayers() {
    layersEl.replaceChildren(...layers.map((l) => l.canvas));
}

// Switching layers closes the open stroke; autopilot carries on in the new layer.
function switchActive(fn) {
    const resume = auto.on;
    if (brush.painting) endStroke();
    fn();
    if (resume) beginStroke();
    renderLayerList();
}

const MAX_LAYERS = 4;

function addLayer(props) {
    if (layers.length >= MAX_LAYERS) { notify(`${MAX_LAYERS} layers is the most a painting can have.`); return null; }
    const layer = makeLayer(props);
    switchActive(() => {
        layers.splice(active + 1, 0, layer);
        active = layers.indexOf(layer);
        mountLayers();
    });
    return layer;
}

// ── Color source ───────────────────────────────────────────────────────────

const sample = { w: 0, h: 0, data: null, image: null };

function buildSampleMap(img) {
    // Cover-fit the image to the document, kept at SAMPLE_LONG for sampling.
    const s = SAMPLE_LONG / Math.max(doc.w, doc.h);
    const w = Math.round(doc.w * s), h = Math.round(doc.h * s);
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    const iw = img.width, ih = img.height;
    const k = Math.max(w / iw, h / ih);
    ctx.drawImage(img, (w - iw * k) / 2, (h - ih * k) / 2, iw * k, ih * k);
    sample.w = w; sample.h = h;
    sample.data = ctx.getImageData(0, 0, w, h).data;
    sample.image = img;
    drawSourceView();
    drawThumb();
}

// The Color section shows the image colors come from, cropped like the canvas.
function drawThumb() {
    const c = $('ibThumb');
    const h = 48, w = Math.round(Math.min(96, Math.max(32, h * doc.w / doc.h)));
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    c.width = w * dpr; c.height = h * dpr;
    c.style.width = w + 'px'; c.style.height = h + 'px';
    const img = sample.image;
    if (!img) return;
    const ctx = c.getContext('2d');
    const k = Math.max(c.width / img.width, c.height / img.height);
    ctx.drawImage(img, (c.width - img.width * k) / 2, (c.height - img.height * k) / 2, img.width * k, img.height * k);
}

function drawSourceView() {
    if (!sample.image) return;
    const c = sourceCanvas;
    c.width = Math.max(1, Math.round(view.cssW * view.dpr));
    c.height = Math.max(1, Math.round(view.cssH * view.dpr));
    const ctx = c.getContext('2d');
    const img = sample.image;
    const k = Math.max(c.width / img.width, c.height / img.height);
    ctx.drawImage(img, (c.width - img.width * k) / 2, (c.height - img.height * k) / 2, img.width * k, img.height * k);
}

function sampleAt(x, y, out) {
    if (!sample.data) { out[0] = out[1] = out[2] = 0; return; }
    const sx = Math.min(sample.w - 1, Math.max(0, (x / doc.w * sample.w) | 0));
    const sy = Math.min(sample.h - 1, Math.max(0, (y / doc.h * sample.h) | 0));
    const o = (sy * sample.w + sx) * 4;
    out[0] = sample.data[o]; out[1] = sample.data[o + 1]; out[2] = sample.data[o + 2];
}

// A generated color field so there is something to paint from straight away.
function colorField() {
    const c = document.createElement('canvas');
    c.width = 1200; c.height = Math.round(1200 * doc.h / doc.w);
    const ctx = c.getContext('2d');
    const hue = Math.random() * 360;
    const g = ctx.createLinearGradient(0, 0, c.width, c.height);
    g.addColorStop(0, `hsl(${hue},70%,45%)`);
    g.addColorStop(1, `hsl(${(hue + 140) % 360},65%,35%)`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, c.width, c.height);
    for (let i = 0; i < 14; i++) {
        const x = Math.random() * c.width, y = Math.random() * c.height;
        const r = (0.15 + Math.random() * 0.45) * c.width;
        const h = (hue + (Math.random() - 0.5) * 200 + 360) % 360;
        const l = 22 + Math.random() * 46;
        const rg = ctx.createRadialGradient(x, y, 0, x, y, r);
        rg.addColorStop(0, `hsla(${h},${60 + Math.random() * 35}%,${l}%,0.85)`);
        rg.addColorStop(1, `hsla(${h},70%,${l}%,0)`);
        ctx.fillStyle = rg;
        ctx.fillRect(0, 0, c.width, c.height);
    }
    return c;
}

// HEIC: Safari decodes it itself; elsewhere a decoder (~3 MB) loads the first
// time one is opened. The CSP build avoids eval, which some hosts block.
const HEIC_DECODER = 'https://cdn.jsdelivr.net/npm/heic-to@1.6.7/dist/csp/heic-to.js';
const isHeic = (f) => /^image\/hei[cf]/.test(f.type) || /\.hei[cf]$/i.test(f.name);
const isImageFile = (f) => f && (f.type.startsWith('image/') || isHeic(f));

function decodeImage(blob) {
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(blob);
        const img = new Image();
        img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
        img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('decode failed')); };
        img.src = url;
    });
}

async function loadImageFile(file) {
    if (!isImageFile(file)) return;
    let img;
    try {
        img = await decodeImage(file);
    } catch {
        if (!isHeic(file)) { notify('That image could not be opened.'); return; }
        notify('Converting HEIC image…');
        try {
            const { heicTo } = await import(HEIC_DECODER);
            img = await decodeImage(await heicTo({ blob: file, type: 'image/jpeg', quality: 0.95 }));
            notify('');
        } catch {
            notify('That HEIC image could not be converted.');
            return;
        }
    }
    // On an empty painting, the document takes the image's proportions.
    if (totalSegments() === 0) {
        const a = img.width / img.height;
        if (a >= 1) { doc.w = DOC_LONG; doc.h = Math.round(DOC_LONG / a); }
        else { doc.h = DOC_LONG; doc.w = Math.round(DOC_LONG * a); }
        layout();
    }
    buildSampleMap(img);
}

// ── Brush ───────────────────────────────────────────────────────────────────

const pointer = { x: 0, y: 0, inside: false, down: false, pressure: 0.5, id: null };
const brush = {
    painting: false,   // laying down paint: pointer held, or autopilot on
    bristles: [],
    target: { x: 0, y: 0 },
    dir: { x: 1, y: 0 },
    time: 0,
};

const auto = { on: false, t: Math.random() * 1000, seed: Math.random() * 100 };

function makeBristles() {
    const n = settings.bristles | 0;
    const v = settings.variance;
    brush.bristles = [];
    for (let i = 0; i < n; i++) {
        // u places the bristle across the ribbon; r scatters it off the line.
        const u = n === 1 ? 0 : (i / (n - 1)) * 2 - 1;
        const ang = Math.random() * Math.PI * 2;
        const rad = Math.sqrt(Math.random());
        brush.bristles.push({
            u,
            ox: Math.cos(ang) * rad, oy: Math.sin(ang) * rad,
            k: settings.stiffness * (1 + (Math.random() * 2 - 1) * v * 0.8),
            d: Math.min(0.995, settings.inertia * (1 + (Math.random() * 2 - 1) * v * 0.06)),
            phase: Math.random() * Math.PI * 2,
            freq: 0.03 + Math.random() * 0.05,
            // Ribbons differ in width, so a stroke has broad bands and thin ones.
            ws: n === 1 ? 1 : 1 - v * 0.85 * Math.random(),
            x: 0, y: 0, vx: 0, vy: 0, dx: 1, dy: 0,
            hist: [NaN, NaN, NaN, NaN, NaN, NaN, NaN, NaN], // L1 R1 L2 R2 (x, y each)
            hold: 0, cr: 0, cg: 0, cb: 0,
            w: settings.minWidth * scale(),
        });
    }
}

function bristleTarget(b, out) {
    const s = settings.spread * scale();
    const v = settings.variance;
    // Across the direction of travel (a ribbon) blended with a round scatter.
    const px = -brush.dir.y, py = brush.dir.x;
    out.x = brush.target.x + px * b.u * s * (1 - v * 0.6) + b.ox * s * v * 0.6;
    out.y = brush.target.y + py * b.u * s * (1 - v * 0.6) + b.oy * s * v * 0.6;
}

const tmpT = { x: 0, y: 0 };
const rgb = [0, 0, 0];
const seg = new Float32Array(STRIDE);

function resetBristles() {
    for (const b of brush.bristles) {
        bristleTarget(b, tmpT);
        b.x = tmpT.x; b.y = tmpT.y; b.vx = 0; b.vy = 0;
        b.dx = brush.dir.x; b.dy = brush.dir.y;
        b.hist.fill(NaN);
        b.hold = 0;
        b.w = settings.minWidth * scale() * b.ws;
    }
}

let strokeStart = null; // { layer, start } while a stroke is open

function beginStroke() {
    const layer = layers[active];
    if (!layer) return;
    strokeStart = { layer, start: layer.segs.count };
    redoStack.length = 0;
    brush.painting = true;
    resetBristles();
    updateButtons();
}

function endStroke() {
    brush.painting = false;
    if (strokeStart && strokeStart.layer.segs.count > strokeStart.start) {
        undoStack.push(strokeStart);
        if (undoStack.length > 200) undoStack.shift();
    }
    strokeStart = null;
    renderLayerList();
    updateButtons();
    updateExportNote();
}

function step() {
    brush.time++;

    // Target: the pointer, or the autopilot's wandering point.
    let tx, ty;
    if (auto.on) {
        auto.t += 0.004;
        const t = auto.t, s = auto.seed;
        tx = doc.w * (0.5 + 0.32 * Math.sin(t * 1.7 + s) + 0.12 * Math.sin(t * 4.3 + s * 2) + 0.05 * Math.sin(t * 11.1));
        ty = doc.h * (0.5 + 0.32 * Math.cos(t * 1.3 + s * 3) + 0.12 * Math.sin(t * 3.7 + s) + 0.05 * Math.cos(t * 9.3));
    } else {
        tx = pointer.x; ty = pointer.y;
    }

    const dx = tx - brush.target.x, dy = ty - brush.target.y;
    const dl = Math.hypot(dx, dy);
    if (dl > 0.5) {
        // Smoothed direction of travel, so the ribbon turns rather than flips.
        brush.dir.x += (dx / dl - brush.dir.x) * 0.2;
        brush.dir.y += (dy / dl - brush.dir.y) * 0.2;
        const n = Math.hypot(brush.dir.x, brush.dir.y) || 1;
        brush.dir.x /= n; brush.dir.y /= n;
    }
    brush.target.x = tx; brush.target.y = ty;

    const layer = layers[active];
    const paint = brush.painting && layer;
    const from = layer ? layer.segs.count : 0;
    const curl = settings.random ? RANDOM_CURL : 0;
    const sc = scale();

    let maxSpeed = 0;
    for (const b of brush.bristles) {
        bristleTarget(b, tmpT);
        let ax = (tmpT.x - b.x) * b.k;
        let ay = (tmpT.y - b.y) * b.k;
        if (curl > 0) {
            const c = curl * Math.sin(brush.time * b.freq + b.phase);
            ax += -b.vy * c; ay += b.vx * c;
        }
        b.vx = (b.vx + ax) * b.d;
        b.vy = (b.vy + ay) * b.d;
        b.x += b.vx; b.y += b.vy;

        const speed = Math.hypot(b.vx, b.vy);
        if (speed > maxSpeed) maxSpeed = speed;
        const f = Math.min(1, speed / settings.speedRef);
        const ease = f * f * (3 - 2 * f);
        const press = pointer.pressure > 0 && pointer.pressure !== 0.5 ? 0.4 + pointer.pressure * 1.2 : 1;
        const wt = (settings.minWidth + (settings.maxWidth - settings.minWidth) * ease) * sc * press * b.ws;
        b.w += (wt - b.w) * 0.25;

        // The ribbon's edges sit either side of its own smoothed direction
        // of travel, so the shape turns with the stroke.
        if (speed > 0.15) {
            b.dx += (b.vx / speed - b.dx) * 0.35;
            b.dy += (b.vy / speed - b.dy) * 0.35;
            const n = Math.hypot(b.dx, b.dy) || 1;
            b.dx /= n; b.dy /= n;
        }
        const nx = -b.dy, ny = b.dx;
        const hw = b.w / 2;
        const lx = b.x + nx * hw, ly = b.y + ny * hw;
        const rx = b.x - nx * hw, ry = b.y - ny * hw;
        const h = b.hist; // [L1x L1y R1x R1y L2x L2y R2x R2y]

        if (paint && !isNaN(h[4])) {
            // Each edge runs from the midpoint of its last two points to the
            // midpoint of the next two, bent through the middle one, so
            // neighbouring shapes meet edge to edge along a smooth curve.
            const cx = (h[4] + h[0] + h[2] + h[6]) / 4, cy = (h[5] + h[1] + h[3] + h[7]) / 4;
            if (--b.hold <= 0) {
                // A new color block: one pixel, held flat for the next few shapes.
                sampleAt(cx, cy, rgb);
                b.cr = rgb[0]; b.cg = rgb[1]; b.cb = rgb[2];
                b.hold = settings.hold | 0;
            }
            const a = settings.alpha;
            {
                seg[0] = (h[4] + h[0]) / 2; seg[1] = (h[5] + h[1]) / 2;
                seg[2] = h[0]; seg[3] = h[1];
                seg[4] = (h[0] + lx) / 2; seg[5] = (h[1] + ly) / 2;
                seg[6] = (h[6] + h[2]) / 2; seg[7] = (h[7] + h[3]) / 2;
                seg[8] = h[2]; seg[9] = h[3];
                seg[10] = (h[2] + rx) / 2; seg[11] = (h[3] + ry) / 2;
                seg[12] = b.cr; seg[13] = b.cg; seg[14] = b.cb; seg[15] = a > 0.003 ? a : 0;
                const k = 1 - EDGE_DARK;
                seg[16] = b.cr * k; seg[17] = b.cg * k; seg[18] = b.cb * k; seg[19] = EDGE_ALPHA;
                seg[20] = EDGE_WIDTH;
                layer.segs.push(seg);
            }
        }
        h[4] = h[0]; h[5] = h[1]; h[6] = h[2]; h[7] = h[3];
        h[0] = lx; h[1] = ly; h[2] = rx; h[3] = ry;
    }

    if (paint) drawSegments(layer.ctx, layer.segs, from, layer.segs.count);
}

function clamp255(v) { return v < 0 ? 0 : v > 255 ? 255 : v; }

// ── Cursor ──────────────────────────────────────────────────────────────────

function drawCursor() {
    const c = cursorCanvas;
    const ctx = cursorCtx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, c.width, c.height);
    if (!pointer.inside && !auto.on && !brush.painting) return;
    const s = c.width / doc.w;
    ctx.setTransform(s, 0, 0, s, 0, 0);
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    const r = 1.6 / s;
    for (const b of brush.bristles) {
        if (!brush.painting && !auto.on) bristleTarget(b, tmpT); else { tmpT.x = b.x; tmpT.y = b.y; }
        ctx.beginPath();
        ctx.arc(tmpT.x, tmpT.y, r, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.lineWidth = 1 / s;
    ctx.beginPath();
    ctx.arc(brush.target.x, brush.target.y, Math.max(6 / s, settings.spread * scale() * 0.15), 0, Math.PI * 2);
    ctx.stroke();
}

// ── Loop ────────────────────────────────────────────────────────────────────

let last = performance.now();
let acc = 0;
function frame(now) {
    acc += Math.min(100, now - last);
    last = now;
    while (acc >= FIXED_DT) { step(); acc -= FIXED_DT; }
    drawCursor();
    syncMark();
    requestAnimationFrame(frame);
}

// ── Logo ────────────────────────────────────────────────────────────────────

// The same Lottie the main site and /qrcode run (/data.json, one source for the
// mark), loaded last so it never delays painting. The inline SVG stays until the
// animation is on screen, so any failure leaves the static mark. It pauses while
// paint is going down or an export is running, so it never competes with them.
let markAnim = null;
const isBusy = () => brush.painting || $('ibSvg').disabled || $('ibPng').disabled;

function syncMark() {
    if (!markAnim) return;
    const busy = isBusy();
    if (busy && !markAnim.isPaused) markAnim.pause();
    else if (!busy && markAnim.isPaused) markAnim.play();
}

// True when a layer paints with the lavender accent rather than the ink color.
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

function initMarkAnimation() {
    const host = $('ibMarkAnim');
    const mark = $('ibMark');
    if (!host || !mark) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    Promise.all([
        import('../qrcode/vendor/lottie-light.js'),
        fetch('/data.json').then((r) => {
            if (!r.ok) throw new Error(`data.json ${r.status}`);
            return r.json();
        }),
    ])
        .then(([{ default: lottie }, data]) => {
            // Mono mark only: drop the accent layer the main site shows.
            data.layers = data.layers.filter((l) => !isAccentLayer(l));
            const anim = lottie.loadAnimation({
                container: host,
                renderer: 'svg',
                loop: true,
                autoplay: true,
                animationData: data,
                // Crop to the artwork's bounds so it matches the static mark.
                rendererSettings: { viewBoxSize: '191 271 1607 452', preserveAspectRatio: 'xMidYMid meet' },
            });
            anim.addEventListener('DOMLoaded', () => { mark.classList.add('animated'); markAnim = anim; });
        })
        .catch(() => { /* static mark stands in */ });
}

// ── Layout ──────────────────────────────────────────────────────────────────

function layout() {
    const r = stage.getBoundingClientRect();
    const k = Math.min(r.width / doc.w, r.height / doc.h);
    view.cssW = Math.max(1, Math.floor(doc.w * k));
    view.cssH = Math.max(1, Math.floor(doc.h * k));
    view.dpr = Math.min(window.devicePixelRatio || 1, 3);
    sheet.style.width = view.cssW + 'px';
    sheet.style.height = view.cssH + 'px';
    cursorCanvas.width = Math.round(view.cssW * view.dpr);
    cursorCanvas.height = Math.round(view.cssH * view.dpr);
    for (const l of layers) { sizeLayerCanvas(l); redrawLayer(l); }
    drawSourceView();
}

let resizeTimer = 0;
new ResizeObserver(() => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(layout, 120);
}).observe(stage);

// ── Pointer ─────────────────────────────────────────────────────────────────

function toDoc(e) {
    const r = sheet.getBoundingClientRect();
    pointer.x = (e.clientX - r.left) / r.width * doc.w;
    pointer.y = (e.clientY - r.top) / r.height * doc.h;
    pointer.pressure = e.pointerType === 'mouse' ? 0.5 : (e.pressure || 0.5);
}

sheet.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    if (auto.on) { toggleAuto(); return; } // a click on the canvas takes back control
    sheet.setPointerCapture(e.pointerId);
    pointer.id = e.pointerId;
    pointer.down = true;
    toDoc(e);
    brush.target.x = pointer.x; brush.target.y = pointer.y;
    if (brush.painting) endStroke();
    beginStroke();
});

sheet.addEventListener('pointermove', (e) => { pointer.inside = true; toDoc(e); });
sheet.addEventListener('pointerenter', () => { pointer.inside = true; });
sheet.addEventListener('pointerleave', () => { pointer.inside = false; });

function release(e) {
    if (e.pointerId !== pointer.id || !pointer.down) return;
    pointer.down = false;
    pointer.id = null;
    endStroke(); // painting stops the moment the button comes up
}
sheet.addEventListener('pointerup', release);
sheet.addEventListener('pointercancel', release);

// ── Undo ────────────────────────────────────────────────────────────────────

const undoStack = [];   // { layer, start }
const redoStack = []; // { layer, data }

function undo() {
    if (brush.painting) return;
    const h = undoStack.pop();
    if (!h || !layers.includes(h.layer)) return updateButtons();
    redoStack.push({ layer: h.layer, start: h.start, data: h.layer.segs.slice(h.start, h.layer.segs.count) });
    h.layer.segs.truncate(h.start);
    redrawLayer(h.layer);
    afterEdit();
}

function redo() {
    if (brush.painting) return;
    const r = redoStack.pop();
    if (!r || !layers.includes(r.layer)) return updateButtons();
    const start = r.layer.segs.count;
    r.layer.segs.append(r.data);
    drawSegments(r.layer.ctx, r.layer.segs, start, r.layer.segs.count);
    undoStack.push({ layer: r.layer, start });
    afterEdit();
}

function afterEdit() { renderLayerList(); updateButtons(); updateExportNote(); }

// ── UI: sliders and options ─────────────────────────────────────────────────

function buildSliders(container, defs, get, set) {
    container.replaceChildren();
    const inputs = {};
    for (const def of defs) {
        const wrap = document.createElement('div');
        wrap.className = 'slider';
        const name = document.createElement('span');
        name.textContent = def.label;
        const out = document.createElement('output');
        const input = document.createElement('input');
        input.type = 'range';
        // A slider with `values` snaps between those stops; its position is the index.
        const vals = def.values;
        if (vals) { input.min = 0; input.max = vals.length - 1; input.step = 1; }
        else { input.min = def.min; input.max = def.max; input.step = def.step; }
        const value = () => (vals ? vals[+input.value] : +input.value);
        const show = () => { out.textContent = vals ? String(value()) : fmtNum(value(), def.step); };
        input.addEventListener('input', () => { set(def.key, value()); show(); });
        wrap.append(name, out, input);
        container.append(wrap);
        const place = (v) => {
            if (!vals) return v;
            let best = 0;
            vals.forEach((x, i) => { if (Math.abs(x - v) < Math.abs(vals[best] - v)) best = i; });
            return best;
        };
        inputs[def.key] = { input, name, wrap, sync: () => { input.value = place(get(def.key)); show(); } };
        inputs[def.key].sync();
    }
    return inputs;
}

function fmtNum(v, step) {
    const dp = step >= 1 ? 0 : Math.min(3, Math.ceil(-Math.log10(step)));
    return v.toFixed(dp);
}

function bindOpts(id, get, set) {
    const row = $(id);
    const btns = [...row.querySelectorAll('.opt')];
    const sync = () => btns.forEach((b) => b.setAttribute('aria-checked', String(b.dataset.val === get())));
    btns.forEach((b) => b.addEventListener('click', () => { set(b.dataset.val); sync(); }));
    sync();
    return sync;
}

const brushInputs = buildSliders($('ibBrushSliders'), BRUSH_SLIDERS, (k) => settings[k], (k, v) => {
    settings[k] = v;
    settings.preset = '';
    syncPreset();
    if (k === 'bristles' || k === 'stiffness' || k === 'inertia') {
        makeBristles();
        if (!brush.painting) resetBristles();
        else for (const b of brush.bristles) { b.x = brush.target.x; b.y = brush.target.y; }
    }
    saveSettings();
});

// '+random' sits beside Inertia: it adds a wandering curl to every ribbon.
const randomBox = document.createElement('label');
randomBox.className = 'inlineCheck';
randomBox.innerHTML = '<input type="checkbox"><span>+random</span>';
brushInputs.inertia.name.append(randomBox);
const randomInput = randomBox.querySelector('input');
const syncRandom = () => { randomInput.checked = !!settings.random; };
randomInput.addEventListener('change', () => {
    settings.random = randomInput.checked;
    settings.preset = '';
    syncPreset();
    saveSettings();
});
syncRandom();

const colorInputs = buildSliders($('ibColorSliders'), COLOR_SLIDERS, (k) => settings[k], (k, v) => {
    settings[k] = v;
    settings.preset = ''; syncPreset();
    saveSettings();
});

const layerInputs = buildSliders($('ibLayerSliders'), LAYER_SLIDERS, (k) => layers[active]?.[k] ?? 1, (k, v) => {
    const l = layers[active];
    if (!l) return;
    l[k] = v;
    applyLayerStyle(l);
});

buildSliders($('ibExportSliders'), EXPORT_SLIDERS, (k) => settings[k], (k, v) => {
    settings[k] = v;
    saveSettings();
    updateExportNote();   // a heavier outline reaches farther, so it can keep a shape
});

const syncPreset = bindOpts('optPreset', () => settings.preset, (v) => {
    Object.assign(settings, PRESETS[v]);
    settings.preset = v;
    Object.values(brushInputs).forEach((i) => i.sync());
    Object.values(colorInputs).forEach((i) => i.sync());
    syncRandom();
    makeBristles();
    resetBristles();
    saveSettings();
});

const syncScale = bindOpts('optScale', () => settings.scale, (v) => {
    settings.scale = v;
    saveSettings();
});

// Background: white, gray or black.
function bgMode() {
    const p = settings.paper.toLowerCase();
    return Object.keys(BACKGROUNDS).find((k) => BACKGROUNDS[k] === p) || 'white';
}
function applyPaper() {
    settings.paper = BACKGROUNDS[bgMode()];
    sheet.style.background = settings.paper;
    syncBg();
}
const syncBg = bindOpts('optBg', bgMode, (v) => {
    settings.paper = BACKGROUNDS[v];
    applyPaper();
    saveSettings();
});

// Dock: Layers and Export open above their buttons, one at a time.
const dockBtns = [...document.querySelectorAll('.dockBtn')];
dockBtns.forEach((btn) => btn.addEventListener('click', () => {
    const open = btn.getAttribute('aria-expanded') !== 'true';
    dockBtns.forEach((b) => {
        const on = b === btn && open;
        b.setAttribute('aria-expanded', String(on));
        $(b.getAttribute('aria-controls')).hidden = !on;
    });
}));

const syncBlend = bindOpts('optBlend', () => layers[active]?.blend, (v) => {
    const l = layers[active];
    if (!l) return;
    l.blend = v;
    applyLayerStyle(l);
});

function hexToRgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

// ── UI: layers ──────────────────────────────────────────────────────────────

function renderLayerList() {
    const list = $('ibLayerList');
    list.replaceChildren();
    // Top layer first, as in every paint program.
    for (let i = layers.length - 1; i >= 0; i--) {
        const l = layers[i];
        const li = document.createElement('li');
        li.setAttribute('aria-selected', String(i === active));
        const eye = document.createElement('input');
        eye.type = 'checkbox';
        eye.checked = l.visible;
        eye.title = 'Show layer';
        eye.addEventListener('click', (e) => e.stopPropagation());
        eye.addEventListener('change', () => { l.visible = eye.checked; applyLayerStyle(l); });
        const name = document.createElement('span');
        name.className = 'name';
        name.textContent = l.name;
        name.title = 'Double-click to rename';
        name.addEventListener('dblclick', () => {
            name.contentEditable = 'plaintext-only';
            name.focus();
            document.getSelection().selectAllChildren(name);
            const done = () => { l.name = name.textContent.trim() || l.name; renderLayerList(); };
            name.addEventListener('blur', done, { once: true });
            name.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); name.blur(); }
            });
        });
        const count = document.createElement('span');
        count.className = 'count';
        count.textContent = l.segs.count.toLocaleString();
        // Trash shows on hover; the first click darkens the row under a
        // "Click again" cover, and a click on the cover deletes the layer.
        const trash = document.createElement('button');
        trash.type = 'button';
        trash.className = 'trash';
        trash.title = 'Delete layer';
        trash.setAttribute('aria-label', `Delete ${l.name}`);
        trash.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M5.5 7l1 12.5a1.5 1.5 0 0 0 1.5 1.5h8a1.5 1.5 0 0 0 1.5-1.5L18.5 7M9 7V4.5A1.5 1.5 0 0 1 10.5 3h3A1.5 1.5 0 0 1 15 4.5V7" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
        const confirm = document.createElement('button');
        confirm.type = 'button';
        confirm.className = 'confirmDelete';
        confirm.textContent = 'Click again';
        confirm.setAttribute('aria-label', `Click again to delete ${l.name}`);
        let timer = 0;
        trash.addEventListener('click', (e) => {
            e.stopPropagation();
            li.classList.add('confirming');
            confirm.focus();
            timer = setTimeout(() => li.classList.remove('confirming'), 2500);
        });
        confirm.addEventListener('click', (e) => {
            e.stopPropagation();
            clearTimeout(timer);
            deleteLayer(l);
        });
        li.append(eye, name, count, trash, confirm);
        li.addEventListener('click', () => selectLayer(i));
        list.append(li);
    }
    syncLayerControls();
}

function selectLayer(i) {
    if (i === active) return;
    switchActive(() => { active = Math.max(0, Math.min(layers.length - 1, i)); });
}

function syncLayerControls() {
    const l = layers[active];
    if (!l) return;
    layerInputs.opacity.sync();
    syncBlend();
    $('ibLayerAdd').disabled = layers.length >= MAX_LAYERS;
}

$('ibLayerAdd').addEventListener('click', () => addLayer());
$('ibLayerUp').addEventListener('click', () => moveLayer(1));
$('ibLayerDown').addEventListener('click', () => moveLayer(-1));
// Pop-up dialogs are blocked in some embeds, so risky buttons ask for a second click.
function armed(btn, test, fn) {
    const label = btn.textContent;
    let timer = 0;
    btn.addEventListener('click', () => {
        if (!test()) return fn();
        if (btn.dataset.armed) {
            clearTimeout(timer);
            delete btn.dataset.armed;
            btn.textContent = label;
            return fn();
        }
        btn.dataset.armed = '1';
        btn.textContent = 'Click again';
        timer = setTimeout(() => { delete btn.dataset.armed; btn.textContent = label; }, 2500);
    });
}

function notify(msg) {
    const el = $('ibStatus');
    el.textContent = msg;
    clearTimeout(notify.t);
    notify.t = setTimeout(() => { el.textContent = ''; }, 6000);
}

armed($('ibLayerClear'), () => layers[active]?.segs.count > 0, () => {
    const l = layers[active];
    if (!l || !l.segs.count) return;
    l.segs = new SegBuffer();
    dropHistory(l);
    redrawLayer(l);
    afterEdit();
});
// Reset: a blank painting with one empty layer. Brush settings, paper and
// source image stay as they are.
armed($('ibReset'), () => layers.length > 1 || layers.some((l) => l.segs.count > 0), () => {
    if (auto.on) toggleAuto();
    if (brush.painting) endStroke();
    layerSeq = 0;
    layers = [makeLayer()];
    active = 0;
    mountLayers();
    undoStack.length = 0;
    redoStack.length = 0;
    afterEdit();
});

// Delete a layer; the last one left is cleared instead, so there is always one.
function deleteLayer(l) {
    switchActive(() => {
        const i = layers.indexOf(l);
        if (i < 0) return;
        if (layers.length === 1) { l.segs = new SegBuffer(); redrawLayer(l); return; }
        layers.splice(i, 1);
        if (i < active || active >= layers.length) active = Math.max(0, active - 1);
        mountLayers();
    });
    dropHistory(l);
    afterEdit();
}

function dropHistory(layer) {
    for (const stack of [undoStack, redoStack]) {
        for (let i = stack.length - 1; i >= 0; i--) if (stack[i].layer === layer) stack.splice(i, 1);
    }
}

function moveLayer(d) {
    const j = active + d;
    if (j < 0 || j >= layers.length) return;
    [layers[active], layers[j]] = [layers[j], layers[active]];
    active = j;
    mountLayers();
    renderLayerList();
}

// ── UI: actions ─────────────────────────────────────────────────────────────

$('ibAuto').addEventListener('click', toggleAuto);
$('ibAddImage').addEventListener('click', () => $('ibImageFile').click());
$('ibImageFile').addEventListener('change', (e) => { loadImageFile(e.target.files[0]); e.target.value = ''; });

function toggleAuto() {
    auto.on = !auto.on;
    $('ibAuto').setAttribute('aria-pressed', String(auto.on));
    $('ibAuto').textContent = auto.on ? 'Stop autopilot' : 'Autopilot';
    if (auto.on) {
        pointer.down = false;
        if (brush.painting) endStroke();
        auto.seed = Math.random() * 100;
        step(); // place the target before the first stroke
        beginStroke();
    } else {
        endStroke();
    }
}

function updateButtons() { /* undo and redo live on the keyboard only */ }

// Drag and drop: an image becomes the color source.
['dragenter', 'dragover'].forEach((t) => sheet.addEventListener(t, (e) => { e.preventDefault(); sheet.classList.add('dragging'); }));
['dragleave', 'drop'].forEach((t) => sheet.addEventListener(t, () => sheet.classList.remove('dragging')));
sheet.addEventListener('drop', (e) => {
    e.preventDefault();
    const f = e.dataTransfer.files[0];
    if (!f) return;
    loadImageFile(f);
});

document.addEventListener('keydown', (e) => {
    if (e.target.closest('input, select, textarea')) return;
    const mod = e.metaKey || e.ctrlKey;
    if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
    if (mod) return;
    const k = e.key.toLowerCase();
    if (k === 'a') toggleAuto();
    else if (k === 'h') { sourceCanvas.style.opacity = sourceCanvas.style.opacity === '0' ? SOURCE_VIEW : 0; }
    else if (k === 'n') addLayer();
    else if (k === '[' || k === ']') {
        const i = SCALE_ORDER.indexOf(settings.scale) + (k === ']' ? 1 : -1);
        settings.scale = SCALE_ORDER[Math.max(0, Math.min(SCALE_ORDER.length - 1, i))];
        syncScale();
        saveSettings();
    }
});

// ── Export ──────────────────────────────────────────────────────────────────

function totalSegments() { return layers.reduce((n, l) => n + (l.visible ? l.segs.count : 0), 0); }

// True when a shape, outline included, lies wholly outside the canvas. The
// curves stay inside their control points, so those bound the whole shape.
function offCanvas(d, o, pad) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let k = 0; k < 12; k += 2) {
        const x = d[o + k], y = d[o + k + 1];
        if (x < x0) x0 = x; if (x > x1) x1 = x;
        if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    return x1 < -pad || y1 < -pad || x0 > doc.w + pad || y0 > doc.h + pad;
}

// Shapes the SVG will hold: visible layers, less anything off the canvas.
function exportedSegments() {
    let n = 0;
    for (const l of layers) {
        if (!l.visible) continue;
        const d = l.segs.data;
        for (let i = 0; i < l.segs.count; i++) {
            const o = i * STRIDE;
            if (!offCanvas(d, o, d[o + 20] * settings.weight)) n++;
        }
    }
    return n;
}

function exportPlan() {
    const scale = +$('ibScale').value;
    const per = +$('ibPerFile').value || Infinity;
    const total = exportedSegments();
    const files = Math.max(1, Math.ceil(total / per));
    return { scale, per, total, files, w: Math.round(doc.w * scale), h: Math.round(doc.h * scale) };
}

function updateExportNote() {
    const p = exportPlan();
    $('ibSizeNote').textContent = `${p.w.toLocaleString()} × ${p.h.toLocaleString()} px`;
    const files = p.files > 1 ? ` · ${p.files} SVG files, stacked in order` : '';
    $('ibFilesNote').textContent = `${p.total.toLocaleString()} total paths${files}` +
        (p.files > 1 && layers.some((l) => l.visible && l.blend !== 'normal') ? '. Blend modes only mix within a file.' : '');
}
['ibScale', 'ibPerFile'].forEach((id) => $(id).addEventListener('change', updateExportNote));

// Curves meet tangent to tangent, so butt caps join cleanly; round caps would
// stack translucent dots at every joint.
const n2 = (v) => String(Math.round(v * 100) / 100);
const n3 = (v) => String(Math.round(v * 1000) / 1000);
const hex2 = (v) => (v | 0).toString(16).padStart(2, '0');

// Every download's name starts with this.
const BRAND = 'radical_graphics_';

// SVGs are vectors, so they always export at 1×; the size setting is for PNGs.
async function exportSVG() {
    const p = exportPlan();
    if (!p.total) return notify('Nothing painted yet.');
    const btn = $('ibSvg');
    btn.disabled = true;
    const enc = new TextEncoder();
    const weight = settings.weight;
    const visible = layers.filter((l) => l.visible && l.segs.count);
    const stamp = timestamp();
    const files = [];

    let flushes = 0, fileIdx = 0, inFile = 0, chunks = null, parts = null, openLayer = null;

    const openFile = () => {
        parts = [];
        chunks = [];
        // Everything sits in one group clipped to the canvas; an id unique to
        // this export and part keeps files placed side by side from clashing.
        // Release the clipping mask in Illustrator or Figma to see past the edge.
        const clip = `inertia-${stamp}-clip${p.files > 1 ? `-part${String(fileIdx + 1).padStart(3, '0')}` : ''}`;
        parts.push(`<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${doc.w}" height="${doc.h}" viewBox="0 0 ${doc.w} ${doc.h}">\n`,
            `<defs><clipPath id="${clip}"><rect width="${doc.w}" height="${doc.h}"/></clipPath></defs>\n<g clip-path="url(#${clip})">\n`);
        openLayer = null;
    };
    const flush = () => { if (parts.length) { chunks.push(enc.encode(parts.join(''))); parts = []; } };
    const closeFile = () => {
        if (openLayer) parts.push('</g>\n');
        parts.push('</g>\n</svg>\n');
        flush();
        const name = p.files > 1 ? `${BRAND}inertia-${stamp}-part${String(fileIdx + 1).padStart(3, '0')}.svg` : `${BRAND}inertia-${stamp}.svg`;
        files.push({ name, chunks });
        fileIdx++;
        inFile = 0;
    };

    openFile();
    for (const l of visible) {
        const d = l.segs.data;
        for (let i = 0; i < l.segs.count; i++) {
            if (offCanvas(d, i * STRIDE, d[i * STRIDE + 20] * weight)) continue;
            if (inFile >= p.per) { closeFile(); openFile(); }
            if (openLayer !== l) {
                if (openLayer) parts.push('</g>\n');
                const blend = l.blend !== 'normal' ? ` style="mix-blend-mode:${l.blend}"` : '';
                const op = l.opacity < 1 ? ` opacity="${n2(l.opacity)}"` : '';
                parts.push(`<g${op}${blend}>\n`);
                openLayer = l;
            }
            const o = i * STRIDE;
            const L = `M${n2(d[o])} ${n2(d[o + 1])}Q${n2(d[o + 2])} ${n2(d[o + 3])} ${n2(d[o + 4])} ${n2(d[o + 5])}`;
            if (d[o + 15] > 0) {
                parts.push(`<path d="${L}L${n2(d[o + 10])} ${n2(d[o + 11])}Q${n2(d[o + 8])} ${n2(d[o + 9])} ${n2(d[o + 6])} ${n2(d[o + 7])}Z" fill="#${hex2(d[o + 12])}${hex2(d[o + 13])}${hex2(d[o + 14])}" fill-opacity="${n3(d[o + 15])}"/>\n`);
            }
            if (d[o + 19] > 0 && weight > 0) {
                parts.push(`<path d="${L}M${n2(d[o + 6])} ${n2(d[o + 7])}Q${n2(d[o + 8])} ${n2(d[o + 9])} ${n2(d[o + 10])} ${n2(d[o + 11])}" fill="none" stroke="#${hex2(d[o + 16])}${hex2(d[o + 17])}${hex2(d[o + 18])}" stroke-opacity="${n3(d[o + 19])}" stroke-width="${n3(d[o + 20] * weight)}"/>\n`);
            }
            inFile++;
            if (parts.length >= 4000) {
                flush();
                if (++flushes % 10 === 0) { btn.textContent = `Writing ${fileIdx + 1}/${p.files}…`; await idle(); }
            }
        }
    }
    closeFile();

    if (files.length === 1) download(new Blob(files[0].chunks, { type: 'image/svg+xml' }), files[0].name);
    else download(makeZip(files), `${BRAND}inertia-${stamp}-svg.zip`);
    btn.textContent = 'Export SVG';
    btn.disabled = false;
}

async function exportPNG() {
    const p = exportPlan();
    if (!p.total) return notify('Nothing painted yet.');
    // Canvases top out around 16k on a side and ~250M pixels in most browsers.
    let scale = p.scale;
    scale = Math.min(scale, 16384 / Math.max(doc.w, doc.h), Math.sqrt(200e6 / (doc.w * doc.h)));
    const w = Math.round(doc.w * scale), h = Math.round(doc.h * scale);
    const btn = $('ibPng');
    btn.disabled = true;
    btn.textContent = 'Rendering…';
    await idle();
    try {
        const c = document.createElement('canvas');
        c.width = w; c.height = h;
        const ctx = c.getContext('2d');
        ctx.setTransform(scale, 0, 0, scale, 0, 0);
        ctx.lineCap = 'butt';
        ctx.lineJoin = 'round';
        for (const l of layers) {
            if (!l.visible || !l.segs.count) continue;
            // Layer opacity is applied per curve here (the live view applies it per layer).
            ctx.globalAlpha = l.opacity;
            ctx.globalCompositeOperation = l.blend === 'normal' ? 'source-over' : l.blend;
            for (let i = 0; i < l.segs.count; i += 20000) {
                drawSegments(ctx, l.segs, i, Math.min(l.segs.count, i + 20000), settings.weight);
                await idle();
            }
        }
        const blob = await new Promise((res) => c.toBlob(res, 'image/png'));
        if (!blob) throw new Error('The browser could not encode a PNG this large.');
        download(blob, `${BRAND}inertia-${timestamp()}-${w}x${h}.png`);
        c.width = c.height = 1;
    } catch (err) {
        notify(err.message || String(err));
    }
    btn.textContent = 'Export PNG';
    btn.disabled = false;
}

$('ibSvg').addEventListener('click', exportSVG);
$('ibPng').addEventListener('click', exportPNG);

function idle() { return new Promise((r) => setTimeout(r, 0)); }

function timestamp() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
}

// Inside a claude.ai artifact, files go out through the downloads capability;
// anywhere else, through an ordinary link.
let downloadsCap = null;
function downloads() {
    if (!downloadsCap) downloadsCap = window.claude?.use ? Promise.resolve(window.claude.use('downloads')).catch(() => null) : null;
    return downloadsCap;
}

async function download(blob, name) {
    const dl = await downloads();
    if (dl) {
        try { await dl.save({ filename: name, data: blob }); }
        catch (err) { if (err?.code !== 'declined') notify(`Could not save ${name}: ${err?.message || err?.code}`); }
        return;
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}

// ── Zip (stored, no compression) ────────────────────────────────────────────

const CRC_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        t[n] = c >>> 0;
    }
    return t;
})();

function crc32(chunks) {
    let c = 0xffffffff;
    for (const u of chunks) for (let i = 0; i < u.length; i++) c = CRC_TABLE[(c ^ u[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
}

function makeZip(files) {
    const enc = new TextEncoder();
    const out = [];
    const central = [];
    let offset = 0;
    const d = new Date();
    const dosTime = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
    const dosDate = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();

    for (const f of files) {
        const name = enc.encode(f.name);
        const size = f.chunks.reduce((n, c) => n + c.length, 0);
        const crc = crc32(f.chunks);
        const local = new DataView(new ArrayBuffer(30));
        local.setUint32(0, 0x04034b50, true);
        local.setUint16(4, 20, true);
        local.setUint16(6, 0x0800, true); // UTF-8 names
        local.setUint16(8, 0, true);
        local.setUint16(10, dosTime, true);
        local.setUint16(12, dosDate, true);
        local.setUint32(14, crc, true);
        local.setUint32(18, size, true);
        local.setUint32(22, size, true);
        local.setUint16(26, name.length, true);
        local.setUint16(28, 0, true);
        out.push(local, name, ...f.chunks);

        const cd = new DataView(new ArrayBuffer(46));
        cd.setUint32(0, 0x02014b50, true);
        cd.setUint16(4, 20, true);
        cd.setUint16(6, 20, true);
        cd.setUint16(8, 0x0800, true);
        cd.setUint16(10, 0, true);
        cd.setUint16(12, dosTime, true);
        cd.setUint16(14, dosDate, true);
        cd.setUint32(16, crc, true);
        cd.setUint32(20, size, true);
        cd.setUint32(24, size, true);
        cd.setUint16(28, name.length, true);
        cd.setUint32(42, offset, true);
        central.push(cd, name);
        offset += 30 + name.length + size;
    }
    const cdSize = central.reduce((n, c) => n + c.byteLength, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, files.length, true);
    end.setUint16(10, files.length, true);
    end.setUint32(12, cdSize, true);
    end.setUint32(16, offset, true);
    return new Blob([...out, ...central, end], { type: 'application/zip' });
}

window.addEventListener('beforeunload', (e) => {
    if (undoStack.length) { e.preventDefault(); e.returnValue = ''; }
});

// ── Start ───────────────────────────────────────────────────────────────────

{
    const r = stage.getBoundingClientRect();
    if (r.height > r.width * 1.1) { doc.w = Math.round(DOC_LONG * 2 / 3); doc.h = DOC_LONG; }
}
applyPaper();
sourceCanvas.style.opacity = SOURCE_VIEW;
layout();
layers.push(makeLayer());
mountLayers();
buildSampleMap(colorField());
makeBristles();
brush.target.x = doc.w / 2; brush.target.y = doc.h / 2;
resetBristles();
renderLayerList();
updateButtons();
updateExportNote();
requestAnimationFrame(frame);
initMarkAnimation();
