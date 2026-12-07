/* The Pile — radical.graphics/pile

   Every grain of sand is $1,000. The pile pours a ladder of fortunes into one
   box at the same speed: a year's income in Burundi, a year at the US federal
   minimum wage, the median US household, you, a typical family in the top
   10%, a $100 million fortune, Taylor Swift. Then it pours a billionaire, which does not
   stop: each time the box fills, the floor opens, the sand drains, and the
   pouring goes on. At the end every pile is drawn again at one scale, where
   most of them are a single pixel next to the billionaire's stacks.

   Sand: a falling-sand cellular automaton on a W×H grid, one cell per grain.
   Each step, from the bottom row up, a grain falls straight down if it can,
   otherwise slides one cell diagonally. The canvas is the grid at 1:1 and
   CSS scales it up with nearest-neighbour sampling. */

// ── Palette (poline) ────────────────────────────────────────────────────────

// Teal → sky blue → indigo → violet → pink → coral → gold, poorest to
// richest. Sampled evenly so the ladder always spans the whole ramp.
const ANCHORS = [[170, 0.85, 0.48], [225, 0.9, 0.62], [290, 0.8, 0.64], [340, 0.9, 0.6], [42, 0.98, 0.55]];

let poline = null;
try {
    const m = await import('./vendor/poline.mjs');
    poline = new m.Poline({
        anchorColors: ANCHORS,
        numPoints: 1,
        positionFunction: m.positionFunctions.linearPosition,
        invertedLightness: true,
    });
} catch (e) {
    poline = null;   // offline: fall back to a straight HSL ramp between the anchors
}

function hslToRgb(h, s, l) {
    h = ((h % 360) + 360) % 360;
    const c = (1 - Math.abs(2 * l - 1)) * s;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = l - c / 2;
    const [r, g, b] =
        h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] :
        h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
    return [r, g, b].map((v) => Math.round(Math.min(1, Math.max(0, v + m)) * 255));
}

function rampAt(t) {
    if (poline) return poline.getColorAt(t).hsl;
    const seg = Math.min(ANCHORS.length - 2, Math.floor(t * (ANCHORS.length - 1)));
    const u = t * (ANCHORS.length - 1) - seg;
    const a = ANCHORS[seg], b = ANCHORS[seg + 1];
    let dh = b[0] - a[0];
    if (dh < 0) dh += 360;
    return [a[0] + dh * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
}

function paletteFor(n) {
    return Array.from({ length: n }, (_, i) => hslToRgb(...rampAt(n === 1 ? 1 : i / (n - 1))));
}

// ── Scale ───────────────────────────────────────────────────────────────────

// The box always holds CELLS grains; its shape follows the stage (wide on a
// desktop, tall on a phone), picked fresh each time a pour starts.
const CELLS = 129600;
let W = 360;
let H = 360;
let N = W * H;
const GRAIN = 1000;              // dollars per grain
const RATE = 9000;               // grains poured per second, for everyone
const SUBSTEPS = 3;              // sand steps per frame
const FALL = 4;                  // cells a grain can drop in one step
const SPAWN_ROWS = 4;            // grains appear somewhere in the top rows
const FULL_ROW = 8;              // when this row is mostly sand, the box is full
const LABEL_STEP = 48;           // label height plus a margin, so labels never touch
const GROW = 1.8;                // seconds for the end chart's stacks to rise

const BG = [18, 19, 24];

// ── People ──────────────────────────────────────────────────────────────────

const LADDER = [
    // GNI per person, World Bank Atlas method, 2025: the lowest of any country
    { id: 'poor', short: 'Burundi, a year of income', value: 240 },
    { id: 'min', short: 'US minimum wage, a year', value: 15080 },
    { id: 'median', short: 'Median US household', value: 215900 },
    { id: 'top10', short: 'A family in the top 10%', value: 3600000 },
    { id: 'm100', short: 'A $100 million fortune', value: 100000000 },
    // Forbes, June 2026: the first musician to reach a billion from songs and shows
    { id: 'swift', short: 'Taylor Swift', value: 2e9 },
];

// Forbes real-time estimates, Dec 1, 2026.
const BILLIONAIRES = [
    { id: 'musk', name: 'Elon Musk', value: 890e9 },
    { id: 'bezos', name: 'Jeff Bezos', value: 377e9 },
    { id: 'page', name: 'Larry Page', value: 244e9 },
    { id: 'brin', name: 'Sergey Brin', value: 225e9 },
    { id: 'zuckerberg', name: 'Mark Zuckerberg', value: 218e9 },
    { id: 'dell', name: 'Michael Dell', value: 194e9 },
    { id: 'buffett', name: 'Warren Buffett', value: 158e9 },
    { id: 'ballmer', name: 'Steve Ballmer', value: 153e9 },
    { id: 'walton', name: 'Rob Walton', value: 152e9 },
    { id: 'ellison', name: 'Larry Ellison', value: 150e9 },
];

// ── Formatting ──────────────────────────────────────────────────────────────

const nf = new Intl.NumberFormat('en-US');

function sig(x) {
    if (x >= 100) return nf.format(Math.round(x));
    if (x >= 10) return String(Math.round(x * 10) / 10);
    return String(Math.round(x * 100) / 100);
}

/** $2,200 · $215,900 · $3.6M · $100M · $890B */
function money(v) {
    const a = Math.abs(v), s = v < 0 ? '−$' : '$';
    if (a >= 1e12) return s + sig(a / 1e12) + 'T';
    if (a >= 1e9) return s + sig(a / 1e9) + 'B';
    if (a >= 1e6) return s + sig(a / 1e6) + 'M';
    return s + nf.format(Math.round(a));
}

function count(n) {
    if (n >= 1e9) return sig(n / 1e9) + 'B';
    if (n >= 1e6) return sig(n / 1e6) + 'M';
    return nf.format(Math.round(n));
}

/** 0.02s · 14s · 4m 2s · 3h 10m · 1d 3h */
function dur(s) {
    if (s <= 0) return '0s';
    if (s < 0.01) return '<0.01s';
    if (s < 1) return (+s.toPrecision(2)) + 's';
    if (s < 60) return Math.round(s) + 's';
    if (s < 3600) return Math.floor(s / 60) + 'm ' + Math.floor(s % 60) + 's';
    if (s < 86400) return Math.floor(s / 3600) + 'h ' + Math.floor((s % 3600) / 60) + 'm';
    return Math.floor(s / 86400) + 'd ' + Math.floor((s % 86400) / 3600) + 'h';
}

// Net worth presets for "you" (no free text).
const WORTHS = [
    { label: '$5k', value: 5e3 },
    { label: '$50k', value: 5e4 },
    { label: '$500k', value: 5e5 },
    { label: '$5mm', value: 5e6 },
    { label: '$50mm', value: 5e7 },
];
let worth = 5e5;

const grainsOf = (v) => (v > 0 ? Math.max(1, Math.round(v / GRAIN)) : 0);
const css = (c) => `rgb(${c.join(',')})`;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ── DOM ─────────────────────────────────────────────────────────────────────

const $ = (id) => document.getElementById(id);
const stage = $('plStage');
const canvas = $('plCanvas');
const ctx = canvas.getContext('2d');
const endCanvas = $('plEnd');
const ectx = endCanvas.getContext('2d');
const dashDot = $('plDashDot');
const dashName = $('plDashName');
const tiles = $('plTiles');
const layer = $('plCallouts');
const flash = $('plFlash');
const nextBtn = $('plNext');
const worthPick = $('plWorthPick');
const select = $('plBillionaire');
const legend = $('plLegend');
const skipBtn = $('plSkip');

const ARROW = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6"/></svg>';
const REPLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3M4.5 4.5v4h4"/></svg>';

const SVGNS = 'http://www.w3.org/2000/svg';
const leaders = document.createElementNS(SVGNS, 'svg');
leaders.id = 'plLeaders';
layer.append(leaders);

let image, pixels;

const rgba = (r, g, b) => (255 << 24) | (b << 16) | (g << 8) | r;   // little-endian
const BG32 = rgba(...BG);

for (const b of BILLIONAIRES) {
    const o = document.createElement('option');
    o.value = b.id;
    o.textContent = `${b.name} · ${money(b.value)}`;
    select.append(o);
}

// one box of sand, drawn as one square of the billionaire's stack at the end
$('plScale').innerHTML =
    `<span class="sq" aria-hidden="true"></span><span>= ${Math.round(CELLS / 1000)}k grains or ${money(CELLS * GRAIN)}</span>`;

// ── Dashboard ───────────────────────────────────────────────────────────────

function dash(title, color, items) {
    dashName.textContent = title;
    dashDot.style.background = color ? css(color) : 'transparent';
    dashDot.hidden = !color;
    // a tile may carry a third value: how much of its countdown bar is left (0..1)
    tiles.innerHTML = items.map(([label, value, bar]) =>
        `<div class="tile"><div class="tl">${esc(label)}</div><div class="tv">${esc(value)}</div>` +
        (bar === undefined ? '' :
            `<div class="bar"><i style="width:${(Math.max(0, Math.min(1, bar)) * 100).toFixed(2)}%;background:${color ? css(color) : '#fff'}"></i></div>`) +
        `</div>`).join('');
}

// ── The sequence ────────────────────────────────────────────────────────────

function buildSequence() {
    const seq = LADDER.map((p) => ({ ...p }));
    if (worth !== null) seq.push({ id: 'you', short: 'You', value: worth });
    seq.sort((a, b) => a.value - b.value);
    const b = BILLIONAIRES.find((x) => x.id === select.value) || BILLIONAIRES[0];
    seq.push({ id: 'billionaire', short: b.name, value: b.value, billionaire: true });
    const colors = paletteFor(seq.length);
    seq.forEach((p, i) => {
        p.slot = i + 1;
        p.grains = grainsOf(p.value);
        p.color = colors[i];
        p.big = p.grains > CELLS * 0.8;   // more than a box: pours wide and the floor opens
    });
    return seq;
}

function renderLegend(seq, cur = -1) {
    legend.textContent = '';
    // the key reads like the pile: what was poured last sits on top
    seq.forEach((p, i) => {
        const li = document.createElement('li');
        if (i < cur) li.className = 'done';
        else if (i === cur) li.className = 'now';
        li.innerHTML =
            `<span class="chip" style="background:${css(p.color)}"></span>` +
            `<span class="who"></span><span class="amt">${money(p.value)}</span>`;
        // the key and every pile label say "US" with a flag; the dashboard keeps the letters
        li.querySelector('.who').textContent = flagName(p.short);
        legend.prepend(li);
    });
    const b = seq[seq.length - 1];
    $('plScale').querySelector('.sq').style.background = css(b.color);
    $('plBillionaireNote').textContent =
        `${dur(b.grains / RATE)} at ${money(RATE * GRAIN)}/s`;
}

// ── Sand ────────────────────────────────────────────────────────────────────

let owner = new Uint8Array(N);       // 0 = empty, else the person's slot
let shade = new Uint8Array(N);       // 0..3, a little grain-to-grain variation
let palette = new Uint32Array(4 * 16);
let grains = 0;                      // grains in the box
let minY = H;                        // highest occupied row
let floorOpen = false;

/** Shape the box to the space under the dashboard, keeping CELLS grains. */
function allocGrid() {
    const a = Math.min(2.4, Math.max(0.45, avail().w / avail().h));
    W = Math.round(Math.sqrt(CELLS * a));
    H = Math.round(CELLS / W);
    N = W * H;
    owner = new Uint8Array(N);
    shade = new Uint8Array(N);
    canvas.width = W;
    canvas.height = H;
    image = ctx.createImageData(W, H);
    pixels = new Uint32Array(image.data.buffer);
    grains = 0;
    minY = H;
    floorOpen = false;
    layout();
}

// xorshift: cheaper than Math.random in the inner loop
let seed = 0x9e3779b9;
function rand() {
    seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
    return (seed >>> 0) / 4294967296;
}

function setPalette(seq) {
    palette = new Uint32Array(4 * (seq.length + 2));
    const k = [0.8, 0.9, 1, 1.08];
    for (const p of seq) {
        for (let s = 0; s < 4; s++) {
            const [r, g, b] = p.color.map((c) => Math.min(255, Math.round(c * k[s])));
            palette[p.slot * 4 + s] = rgba(r, g, b);
        }
    }
}

let sandMoved = false;   // set by step() whenever a grain moves; read by the logo

function step() {
    if (floorOpen) {
        const base = (H - 1) * W;
        for (let x = 0; x < W; x++) {
            if (owner[base + x] && rand() < 0.85) { owner[base + x] = 0; grains--; sandMoved = true; }
        }
    }
    let top = H;
    const from = Math.max(0, minY);
    for (let y = H - 2; y >= from; y--) {
        const row = y * W;
        const ltr = rand() < 0.5;
        let any = false;
        for (let i = 0; i < W; i++) {
            const x = ltr ? i : W - 1 - i;
            const p = row + x;
            const o = owner[p];
            if (!o) continue;
            const b = p + W;
            if (!owner[b]) {
                let q = b;
                for (let k = 1; k < FALL && q + W < N && !owner[q + W]; k++) q += W;
                owner[q] = o; shade[q] = shade[p]; owner[p] = 0;
                sandMoved = true;
                continue;
            }
            const d = rand() < 0.5 ? 1 : -1;
            const x1 = x + d;
            if (x1 >= 0 && x1 < W && !owner[b + d]) {
                owner[b + d] = o; shade[b + d] = shade[p]; owner[p] = 0;
                sandMoved = true;
                continue;
            }
            const x2 = x - d;
            if (x2 >= 0 && x2 < W && !owner[b - d]) {
                owner[b - d] = o; shade[b - d] = shade[p]; owner[p] = 0;
                sandMoved = true;
                continue;
            }
            any = true;
        }
        if (any) top = y;
    }
    // grains that moved this step sit one row lower at most; keep one row of slack
    minY = Math.min(top, minY + 1);
    if (grains === 0) minY = H;
}

/** Drop up to n grains for `slot`. Returns how many landed in the spawn rows. */
function spawn(n, slot, spread) {
    let placed = 0;
    const wide = spread >= W * 0.3;
    for (let k = 0; k < n; k++) {
        let ok = false;
        for (let tries = 0; tries < 4 && !ok; tries++) {
            let x;
            if (wide) x = Math.floor(rand() * W);
            else {
                // a gaussian stream from the spout at the centre
                const g = Math.sqrt(-2 * Math.log(rand() + 1e-9)) * Math.cos(6.2832 * rand());
                x = Math.round(W / 2 + g * spread);
                if (x < 0 || x >= W) continue;
            }
            const y = Math.floor(rand() * SPAWN_ROWS);
            const p = y * W + x;
            if (!owner[p]) {
                owner[p] = slot;
                shade[p] = (rand() * 4) | 0;
                ok = true;
            }
        }
        if (!ok) break;
        placed++;
    }
    if (placed) { grains += placed; minY = 0; }
    return placed;
}

function boxIsFull() {
    const row = FULL_ROW * W;
    let n = 0;
    for (let x = 0; x < W; x++) if (owner[row + x]) n++;
    return n > W * 0.6;
}

function draw() {
    pixels.fill(BG32);
    for (let p = Math.max(0, minY) * W; p < N; p++) {
        const o = owner[p];
        if (o) pixels[p] = palette[o * 4 + shade[p]];
    }
    ctx.putImageData(image, 0, 0);
}

// ── Layout ──────────────────────────────────────────────────────────────────

let scale = 1;            // CSS pixels per grain
let canvasLeft = 0;
let canvasTop = 0;

/** The part of the stage below the dashboard. */
function avail() {
    const r = stage.getBoundingClientRect();
    const pad = r.width < 500 ? 10 : 18;
    const capH = r.width < 500 ? 150 : 132;
    return { w: Math.max(100, r.width - pad * 2), h: Math.max(100, r.height - capH - pad), pad, capH, r };
}

function layout() {
    const { w, h, pad, r } = avail();
    scale = Math.min(w / W, h / H);
    const cw = Math.round(W * scale), ch = Math.round(H * scale);
    canvas.style.width = cw + 'px';
    canvas.style.height = ch + 'px';
    canvasLeft = Math.round((r.width - cw) / 2);
    canvasTop = Math.round(r.height - ch - pad);
    canvas.style.left = canvasLeft + 'px';
    canvas.style.top = canvasTop + 'px';
    leaders.setAttribute('width', r.width);
    leaders.setAttribute('height', r.height);
    if (phase === 'end') endLayout();
}

// ── Labels: a name beside each pile, with a leader line ─────────────────────

const labels = new Map();   // key -> { el, line, dot }

/** items: { key, html, color, align: 'r'|'l'|'up', lx, ly, pts: [[x,y], …] } */
function syncLabels(items) {
    const keep = new Set(items.map((it) => it.key));
    for (const [key, l] of labels) {
        if (keep.has(key) || l.dying) continue;
        l.dying = true;
        l.el.classList.remove('on');
        l.line.classList.remove('on');
        l.dot.classList.remove('on');
        setTimeout(() => {
            l.el.remove(); l.line.remove(); l.dot.remove();
            if (labels.get(key) === l) labels.delete(key);
        }, 600);
    }
    for (const it of items) {
        let l = labels.get(it.key);
        if (l && l.dying) { l.el.remove(); l.line.remove(); l.dot.remove(); labels.delete(it.key); l = null; }
        if (!l) {
            const el = document.createElement('div');
            el.className = 'lbl';
            el.innerHTML = it.html;
            const line = document.createElementNS(SVGNS, 'polyline');
            const dot = document.createElementNS(SVGNS, 'circle');
            dot.setAttribute('r', 2.5);
            leaders.append(line, dot);
            layer.append(el);
            l = { el, line, dot };
            labels.set(it.key, l);
            requestAnimationFrame(() => requestAnimationFrame(() => {
                el.classList.add('on'); line.classList.add('on'); dot.classList.add('on');
            }));
        }
        l.el.dataset.align = it.align;
        l.el.style.left = it.lx + 'px';
        l.el.style.top = it.ly + 'px';
        l.el.style.width = it.width ? it.width + 'px' : '';
        l.line.setAttribute('points', it.pts.map((p) => p.join(',')).join(' '));
        l.line.style.stroke = css(it.color);
        const [dx, dy] = it.pts[0] || [-99, -99];
        l.dot.setAttribute('cx', dx);
        l.dot.setAttribute('cy', dy);
        l.dot.style.fill = css(it.color);
        // at the end the pixel itself is the point; a dot would hide it
        l.dot.style.display = it.pts.length && it.align !== 'end' ? '' : 'none';
    }
}

function clearLabels() {
    for (const l of labels.values()) { l.el.remove(); l.line.remove(); l.dot.remove(); }
    labels.clear();
}

/** Name with the 🇺🇸 flag for "US", as the key and the end chart show it. */
const flagName = (s) => s.replace(/\bUS\b/, '🇺🇸');

const labelHtml = (p) =>
    `<span class="sw" style="background:${css(p.color)}"></span>` +
    `<span class="nm">${esc(flagName(p.short))}</span><b>${money(p.value)}</b>`;

/* A pile's label appears only once its sand has come to rest, fading in where
   it will stay: its place is fixed then (in grid units, so a resize keeps it)
   and later labels are fitted around the ones already shown. */
function pourLabels() {
    const now = performance.now();
    const settled = phase === 'rest' && now - lastMove > 250;
    const want = seq.filter((p, i) => !p.big && p.grains > 0 && !p.drained &&
        (i < cur || (i === cur && settled) || p.label));
    if (!want.length) return syncLabels([]);

    const { capH, r } = avail();
    const toX = (gx) => canvasLeft + gx * scale, toY = (gy) => canvasTop + gy * scale;
    const fromY = (y) => (y - canvasTop) / scale;
    const fromX = (x) => (x - canvasLeft) / scale;

    const fresh = want.filter((p) => !p.label);
    if (fresh.length) {
        // per owner: centroid of its resting cells in each half; per row: mound extent
        const n = seq.length + 1, half = W / 2;
        const sx = [new Float64Array(n), new Float64Array(n)];
        const sy = [new Float64Array(n), new Float64Array(n)];
        const cnt = [new Uint32Array(n), new Uint32Array(n)];
        const rowL = new Int32Array(H).fill(-1), rowR = new Int32Array(H).fill(-1);
        for (let y = Math.max(0, minY); y < H; y++) {
            const row = y * W;
            for (let x = 0; x < W; x++) {
                const o = owner[row + x];
                if (!o) continue;
                if (rowL[y] < 0) rowL[y] = x;
                rowR[y] = x;
                const s = x < half ? 0 : 1;
                sx[s][o] += x; sy[s][o] += y; cnt[s][o]++;
            }
        }

        const topLimit = capH + 26, botLimit = r.height - 30;
        const cx = canvasLeft + (W * scale) / 2;
        const reach = Math.min(120, r.width * 0.18);   // never far from the spout

        for (const p of fresh.sort((a, b) => a.slot - b.slot)) {
            const side = p.slot % 2 ? 'r' : 'l';
            let h = side === 'r' ? 1 : 0;
            if (!cnt[h][p.slot]) h = 1 - h;
            const c = cnt[h][p.slot];
            if (!c) continue;
            const ax = toX(sx[h][p.slot] / c + 0.5), ay = toY(sy[h][p.slot] / c + 0.5);

            // beside its own sand, clear of the corner buttons, and never
            // within LABEL_STEP of a label already on this side
            let ly = Math.min(botLimit, ay, side === 'r' ? r.height - 80 : Infinity);
            const taken = seq.filter((q) => q.label && q.label.side === side).map((q) => toY(q.label.gy));
            for (let guard = 0; guard < 12; guard++) {
                const hit = taken.find((t) => Math.abs(t - ly) < LABEL_STEP);
                if (hit === undefined) break;
                ly = hit - LABEL_STEP;
            }
            ly = Math.max(topLimit, ly);

            const gy = Math.min(H - 1, Math.max(0, Math.round(fromY(ly) - 0.5)));
            let lx;
            if (side === 'r') {
                const edge = rowR[gy] >= 0 ? toX(rowR[gy] + 1) : ax;
                lx = Math.min(r.width - 190, cx + reach, Math.max(edge, ax) + 16);
            } else {
                const edge = rowL[gy] >= 0 ? toX(rowL[gy]) : ax;
                lx = Math.max(190, cx - reach, Math.min(edge, ax) - 16);
            }
            p.label = { side, gx: fromX(lx), gy: fromY(ly), ax: fromX(ax), ay: fromY(ay) };
        }
    }

    const items = [];
    for (const p of want) {
        const L = p.label;
        if (!L) continue;
        const lx = toX(L.gx), ly = toY(L.gy), ax = toX(L.ax), ay = toY(L.ay);
        items.push({
            key: 'p' + p.slot, html: labelHtml(p), color: p.color, align: L.side,
            lx, ly, pts: [[ax, ay], [L.side === 'r' ? lx - 4 : lx + 4, ly]],
        });
    }
    syncLabels(items);
}

// ── End chart: every pile at one scale ──────────────────────────────────────

let endT0 = 0;
let endGeo = null;

function endLayout() {
    const dpr = window.devicePixelRatio || 1;
    const r = stage.getBoundingClientRect();
    endCanvas.width = Math.round(r.width * dpr);
    endCanvas.height = Math.round(r.height * dpr);
    endCanvas.style.width = r.width + 'px';
    endCanvas.style.height = r.height + 'px';

    const { w, pad, capH } = avail();
    const narrow = r.width < 600;
    const others = seq.filter((p) => !p.billionaire);
    const small = others.filter((p) => !p.big);     // squares sized to their sand
    const boxed = others.filter((p) => p.big);      // more than a box: stacks of box squares
    const b = seq[seq.length - 1];
    const x0 = pad + 6;
    const base = r.height - pad - 76;               // room for the note and the corner controls
    const labelW = narrow ? 128 : 178;
    const sp = narrow ? 10 : 14;
    const BOXW = narrow ? 12 : 16;                  // room for each boxed pile's stack
    const itemsX = x0 + labelW + 10;
    const boxedX = itemsX + small.length * sp + 4;
    const bx0 = boxedX + boxed.length * BOXW + (narrow ? 12 : 22);
    const bx1 = pad + w - 6;
    const top = capH + 44;                          // room for the billionaire's label
    const bh = Math.max(40, base - top);

    // The billionaire is drawn as the boxes of sand the pour filled, one square
    // each, with a one-pixel spacer, stacked bottom-up in columns. Squares are
    // sized in device pixels: the biggest that still fits every box in the zone.
    const nBoxes = Math.ceil(b.grains / CELLS);
    const gapD = Math.max(1, Math.round(dpr));
    const zwD = Math.floor((bx1 - bx0) * dpr), zhD = Math.floor(bh * dpr);
    let sD = 1;
    for (let t = 2; t < 400; t++) {
        const fit = Math.floor((zwD + gapD) / (t + gapD)) * Math.floor((zhD + gapD) / (t + gapD));
        if (fit < nBoxes) break;
        sD = t;
    }
    const rows = Math.max(1, Math.floor((zhD + gapD) / (sD + gapD)));
    const pitch = (sD + gapD) / dpr;                // CSS px from one box to the next
    const g = CELLS / Math.pow(sD / dpr, 2);        // grains per CSS pixel
    const stackH = (p) => Math.min(Math.ceil(p.grains / CELLS), rows) * pitch;

    // every stacked pile, the billionaire last: x is where its first column sits
    const stacks = boxed.map((p, j) => ({ p, x: boxedX + j * BOXW })).concat([{ p: b, x: bx0 }]);
    const usedCols = Math.ceil(nBoxes / rows);
    endGeo = { dpr, base, itemsX, sp, g, small, stacks, sD, gapD, rows, pitch, right: bx0 + usedCols * pitch };

    // labels: biggest on top, each to its own pile; the top one to the rightmost
    const placed = small.map((p, i) => {
        const side = p.grains > 0 ? Math.max(1, Math.round(Math.sqrt(p.grains / g))) : 0;
        return { p, px: itemsX + i * sp + Math.max(side, 1) / 2, top: base - side };
    }).concat(boxed.map((p, j) => ({ p, px: boxedX + j * BOXW + pitch / 2, top: base - stackH(p) })));
    const ordered = placed.reverse();
    const rowH = Math.max(30, Math.min(narrow ? 46 : 40, (base - capH - 60) / Math.max(1, ordered.length - 1)));
    const items = ordered.map((o, k) => {
        const ly = base - 18 - (ordered.length - 1 - k) * rowH;
        return {
            key: 'e' + o.p.slot, html: labelHtml(o.p), color: o.p.color, align: 'end',
            lx: x0, ly, width: labelW - 6,
            pts: [[o.px, o.top - 3], [o.px, ly], [x0 + labelW, ly]],
        };
    });
    items.push({
        key: 'eb', html: labelHtml(b), color: b.color, align: 'up',
        lx: bx0, ly: base - stackH(b) - 8, pts: [],
    });
    syncLabels(items);

    $('plNote').innerHTML =
        `<span class="sq" style="background:${css(b.color)}"></span> = one box of sand (${money(CELLS * GRAIN)})`;
    $('plNote').style.left = (narrow ? x0 : bx0) + 'px';
    $('plNote').style.right = (pad + 6) + 'px';
    $('plNote').style.top = (base + 10) + 'px';
}

function drawEnd(now) {
    const e = endGeo;
    if (!e) return;
    const t = Math.min(1, (now - endT0) / (GROW * 1000));
    const k = 1 - Math.pow(1 - t, 3);
    const d = e.dpr;
    ectx.setTransform(d, 0, 0, d, 0, 0);
    ectx.clearRect(0, 0, endCanvas.width, endCanvas.height);

    // baseline
    ectx.fillStyle = 'rgba(255,255,255,0.18)';
    ectx.fillRect(e.itemsX - 6, e.base, e.right - e.itemsX + 4, 1 / d);

    // the small piles: squares on the baseline, never smaller than one pixel
    e.small.forEach((p, i) => {
        if (p.grains <= 0) return;
        const s = Math.max(1, Math.round(Math.sqrt(p.grains / e.g)));
        ectx.fillStyle = css(p.color);
        ectx.fillRect(Math.round(e.itemsX + i * e.sp), e.base - s, s, s);
    });

    // the big piles: one square per box of sand, bottom-up, column by column
    ectx.setTransform(1, 0, 0, 1, 0, 0);
    const baseD = Math.round(e.base * d);
    const stepD = e.sD + e.gapD;
    for (const st of e.stacks) {
        const boxes = st.p.grains / CELLS;
        const shown = boxes * k;
        const x0D = Math.round(st.x * d);
        ectx.fillStyle = css(st.p.color);
        for (let i = 0; i < Math.ceil(boxes); i++) {
            const f = Math.min(1, shown - i);       // the last box may be part-full
            if (f <= 0) break;
            const c = Math.floor(i / e.rows), rI = i % e.rows;
            const hD = Math.max(1, Math.round(e.sD * f));
            ectx.fillRect(x0D + c * stepD, baseD - rI * stepD - hD, e.sD, hD);
        }
    }
    return t < 1;
}

// ── Run state ───────────────────────────────────────────────────────────────

let seq = buildSequence();
let phase = 'rest';      // pour | rest | end
let cur = -1;
let left = 0;            // grains still to pour for seq[cur]
let carry = 0;           // fractional grains owed from the last frame
let nextTimer = 0;
let screens = 0;         // boxes filled by the current big pour
let lastDash = 0;
let ending = false;      // the end chart is still growing
let fresh = true;        // still on the opening view; a resize rebuilds it

// ── Controls ────────────────────────────────────────────────────────────────

for (const w of WORTHS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = w.label;
    b.setAttribute('role', 'radio');
    b.addEventListener('click', () => { worth = w.value; markWorth(); restart(); });
    w.el = b;
    worthPick.append(b);
}
function markWorth() {
    for (const w of WORTHS) w.el.setAttribute('aria-checked', String(w.value === worth));
}
markWorth();

/** Corner controls: Skip while pouring or waiting; the circle is Next, or replay at the end. */
function corner() {
    skipBtn.classList.toggle('on', phase === 'pour' || phase === 'rest');
    const showNext = phase === 'end' || phase === 'rest' || canCutShort();
    nextBtn.innerHTML = phase === 'end' ? REPLAY : ARROW;
    nextBtn.setAttribute('aria-label', phase === 'end' ? 'Pour again' :
        (seq[cur + 1] ? `Next: ${seq[cur + 1].short}` : 'Next'));
    clearTimeout(nextTimer);
    if (!showNext) nextBtn.classList.remove('on');
    else nextTimer = setTimeout(() => nextBtn.classList.add('on'), phase === 'rest' && !fresh ? 500 : 0);
}

// ── The run ─────────────────────────────────────────────────────────────────

const OPEN_AT = 3;       // the page opens with the first three piles already poured

/** Pour the first OPEN_AT piles instantly, let them settle, and wait on Next. */
function restart() {
    // leave 'end' first: allocGrid() → layout() would otherwise redraw the end chart's labels and note
    phase = 'rest';
    seq = buildSequence();
    setPalette(seq);
    stage.classList.remove('ended');
    endGeo = null;
    $('plNote').textContent = '';
    clearLabels();
    allocGrid();
    screens = 0;
    fresh = true;
    const shown = seq.slice(0, OPEN_AT);
    for (const p of shown) {
        let rest = p.grains;
        const spread = Math.max(1.2, Math.sqrt(p.grains) * 0.55);
        for (let guard = 0; rest > 0 && guard < 2000; guard++) {
            rest -= spawn(Math.min(rest, 400), p.slot, spread);
            for (let k = 0; k < SUBSTEPS; k++) step();
        }
    }
    for (let k = 0; k < 260; k++) step();        // let it settle
    cur = OPEN_AT - 1;
    left = 0;
    phase = 'rest';
    renderLegend(seq, cur);
    pourDash();
    draw();
    pourLabels();
    corner();
}

function begin(i) {
    cur = i;
    left = seq[i].grains;
    carry = 0;
    screens = 0;
    phase = 'pour';
    fresh = false;
    renderLegend(seq, cur);
    pourDash();
    corner();
}

function pourDash() {
    const p = seq[cur];
    if (p.big) return bigDash(p);
    dash(p.short, p.color, [
        ['Net worth', money(p.value)],
        ['Grains', p.value < GRAIN ? sig(Math.max(0, p.value) / GRAIN) : count(p.grains - left)],
        ['Pour time', dur(p.grains / RATE), p.grains ? left / p.grains : 0],
    ]);
}

// After each pour the sand settles and Next waits in the corner.
function finishOne() {
    pourDash();
    phase = 'rest';
    corner();
}

/** A big pour that isn't the last (Taylor Swift) runs minutes; Next can cut it short. */
function canCutShort() {
    const p = seq[cur];
    return phase === 'pour' && p && p.big && !p.billionaire;
}

function next() {
    if (phase === 'end') return restart();
    if (canCutShort()) { floorOpen = false; return begin(cur + 1); }
    if (phase !== 'rest') return;
    begin(cur + 1);
}

/** For pours bigger than the box: how much is through, and how long is left. */
function bigDash(b) {
    const poured = b.grains - left;
    const pct = (poured / b.grains) * 100;
    dash(b.short, b.color, [
        ['Poured', money(poured * GRAIN)],
        ['Boxes filled', nf.format(screens)],
        ['Done', (pct < 0.01 ? pct.toFixed(4) : pct.toFixed(2)) + '%'],
        ['Time left', dur(left / RATE), left / b.grains],
    ]);
}

function end() {
    phase = 'end';
    cur = seq.length;
    fresh = false;
    renderLegend(seq, cur);
    const b = seq[seq.length - 1];
    const ref = seq.find((p) => p.id === 'you' && p.value > 0) || seq.find((p) => p.id === 'median');
    dash('That’s the pile', null, [
        ['Boxes of sand', nf.format(Math.round(b.grains / CELLS))],
        ['Pour time', dur(b.grains / RATE)],
        [`${b.short.split(' ').pop()} ÷ ${ref.id === 'you' ? 'you' : 'median'}`, count(b.value / ref.value) + '×'],
    ]);
    clearLabels();
    stage.classList.add('ended');
    endLayout();
    endT0 = performance.now();
    ending = true;
    corner();
}

nextBtn.addEventListener('click', next);
skipBtn.addEventListener('click', () => { if (phase === 'pour' || phase === 'rest') end(); });
select.addEventListener('change', restart);

document.addEventListener('keydown', (e) => {
    if (e.target !== document.body) return;
    if ((e.key === 'Enter' || e.key === 'ArrowRight') && (phase !== 'pour' || canCutShort())) {
        e.preventDefault();
        next();
    }
});

let resizeTimer = 0;
new ResizeObserver(() => {
    if (fresh) { clearTimeout(resizeTimer); resizeTimer = setTimeout(restart, 150); return; }
    layout();
    if (phase === 'end') drawEnd(performance.now());
}).observe(stage);

// ── Loop ────────────────────────────────────────────────────────────────────

let last = performance.now();
let frame = 0;

function tick(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    frame++;

    if (phase === 'end') {
        if (ending) { ending = drawEnd(now); lastMove = now; }
        logoSync();
        requestAnimationFrame(tick);
        return;
    }

    if (phase === 'pour') {
        const p = seq[cur];
        const want = RATE * dt + carry;
        const n = Math.min(left, Math.floor(want));
        carry = want - Math.floor(want);
        if (n > 0) {
            const spread = p.big ? W : Math.max(1.2, Math.sqrt(p.grains) * 0.55);
            left -= spawn(n, p.slot, spread);
        }
        if (p.big) {
            if (!floorOpen && boxIsFull()) {
                floorOpen = true;
                screens++;
                for (const q of seq) q.drained = true;
                flash.classList.remove('on');
                void flash.offsetWidth;
                flash.classList.add('on');
            }
            if (floorOpen && grains < N * 0.06) floorOpen = false;
            if (left <= 0) {
                if (p.billionaire) end();
                else { floorOpen = false; finishOne(); }
            }
        } else if (left <= 0) {
            finishOne();
        }
        if (phase === 'pour' && now - lastDash > 120) { pourDash(); lastDash = now; }
    }

    if (phase !== 'end') {
        sandMoved = false;
        for (let s = 0; s < SUBSTEPS; s++) step();
        if (sandMoved || phase === 'pour') lastMove = now;
        draw();
        if (frame % 8 === 0) pourLabels();
    }
    logoSync();
    requestAnimationFrame(tick);
}

// ── Logo ────────────────────────────────────────────────────────────────────

/* The site's Lottie mark, as on /letterfall and /everyone. Loaded last so it
   never delays the sand, and the static mark stays until the animation is on
   screen. It holds still while sand pours or settles (or the end chart grows)
   and plays once everything has been still for a moment. */
let logoAnim = null;
let lastMove = 0;

function logoSync() {
    if (!logoAnim) return;
    const busy = performance.now() - lastMove < 350;
    if ((busy || document.hidden) && !logoAnim.isPaused) logoAnim.pause();
    else if (!busy && !document.hidden && logoAnim.isPaused) logoAnim.play();
}

/** True when a layer paints with the light accent rather than the ink colour. */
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
    const host = $('plMarkAnim');
    const mark = $('plMark');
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

document.addEventListener('visibilitychange', logoSync);

// ?og renders the bare end chart at the window's size, already grown: it is
// how og.png (the share image) is made, with headless Chrome at 1200×630.
const OG = new URLSearchParams(location.search).has('og');
if (OG) document.documentElement.classList.add('og');

restart();
if (OG) { end(); endT0 = -1e9; }
requestAnimationFrame(tick);
if (!OG) initLogo();

// for poking at in the console
window.pile = { get logo() { return logoAnim; } };
