/* The Pile — radical.graphics/pile

   Every grain of sand is $1,000. The pile pours a ladder of fortunes into one
   box at the same speed: a year's pay in Sri Lanka, a year at the US federal
   minimum wage, the median US household, you, a typical family in the top
   10%, a $100 million fortune. Then it pours a billionaire, which does not
   stop: each time the box fills, the floor opens, the sand drains, and the
   pouring goes on.

   Sand: a falling-sand cellular automaton on a W×H grid, one cell per grain.
   Each step, from the bottom row up, a grain falls straight down if it can,
   otherwise slides one cell diagonally. The canvas is the grid at 1:1 and
   CSS scales it up with nearest-neighbour sampling. */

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
const REST = 1.9;                // seconds between one pour and the next
const CALLOUT_MAX = 60000;       // piles smaller than this get a pin

const BG = [18, 19, 24];

// ── People ──────────────────────────────────────────────────────────────────

const LADDER = [
    {
        id: 'lk', short: 'Sri Lanka, a year of pay',
        name: 'A year of average pay in Sri Lanka',
        value: 2200, color: [94, 210, 170],
        note: 'Rs 55,000 a month, about $184.',
    },
    {
        id: 'min', short: 'US minimum wage, a year',
        name: 'A year at the US federal minimum wage',
        value: 15080, color: [255, 154, 82],
        note: '$7.25 an hour, 40 hours a week, every week of the year.',
    },
    {
        id: 'median', short: 'Median US household',
        name: 'The median US household',
        value: 215900, color: [233, 216, 166],
        note: 'Everything it owns minus everything it owes. Half of US households have less.',
    },
    {
        id: 'top10', short: 'A family in the top 10%',
        name: 'A typical family in the richest 10% of the US',
        value: 3600000, color: [138, 160, 255],
        note: 'The median net worth of the top tenth of US families.',
    },
    {
        id: 'm100', short: 'A $100 million fortune',
        name: 'A $100 million fortune',
        value: 100000000, color: [196, 140, 255],
        note: 'Famous-person money. At 5% a year it pays $5 million without anyone working.',
    },
];

const YOU_COLOR = [255, 77, 109];
const BILLIONAIRE_COLOR = [242, 193, 78];

// Forbes real-time estimates, Dec 1, 2026.
const BILLIONAIRES = [
    { id: 'musk', name: 'Elon Musk', value: 890e9, source: 'Tesla, SpaceX' },
    { id: 'bezos', name: 'Jeff Bezos', value: 377e9, source: 'Amazon' },
    { id: 'page', name: 'Larry Page', value: 244e9, source: 'Google' },
    { id: 'brin', name: 'Sergey Brin', value: 225e9, source: 'Google' },
    { id: 'zuckerberg', name: 'Mark Zuckerberg', value: 218e9, source: 'Meta' },
    { id: 'dell', name: 'Michael Dell', value: 194e9, source: 'Dell' },
    { id: 'buffett', name: 'Warren Buffett', value: 158e9, source: 'Berkshire Hathaway' },
    { id: 'ballmer', name: 'Steve Ballmer', value: 153e9, source: 'Microsoft' },
    { id: 'walton', name: 'Rob Walton', value: 152e9, source: 'Walmart' },
    { id: 'ellison', name: 'Larry Ellison', value: 150e9, source: 'Oracle' },
];

// ── Formatting ──────────────────────────────────────────────────────────────

const nf = new Intl.NumberFormat('en-US');

function words(v) {
    const a = Math.abs(v);
    if (a >= 1e12) return trim(v / 1e12) + ' trillion';
    if (a >= 1e9) return trim(v / 1e9) + ' billion';
    if (a >= 1e6) return trim(v / 1e6) + ' million';
    return nf.format(Math.round(v));
}

function trim(x) {
    return x >= 100 ? nf.format(Math.round(x)) : String(Math.round(x * 10) / 10);
}

const money = (v) => (v < 0 ? '−$' : '$') + words(Math.abs(v));
const moneyFull = (v) => (v < 0 ? '−$' : '$') + nf.format(Math.round(Math.abs(v)));
const grainsText = (g) => (g === 1 ? '1 grain' : words(g) + ' grains');

function duration(s) {
    if (s <= 0) return 'no time at all';
    if (s < 1) return (+s.toPrecision(2)) + ' seconds';
    if (s < 60) return Math.round(s) + (Math.round(s) === 1 ? ' second' : ' seconds');
    const m = Math.floor(s / 60);
    if (s < 3600) return m + ' min ' + Math.round(s % 60) + ' s';
    const h = Math.floor(s / 3600);
    if (s < 86400) return h + ' h ' + Math.floor((s % 3600) / 60) + ' min';
    const d = Math.floor(s / 86400);
    return d + (d === 1 ? ' day ' : ' days ') + Math.floor((s % 86400) / 3600) + ' h';
}

function parseWorth(str) {
    const s = String(str).trim().toLowerCase().replace(/[$,\s]/g, '').replace('−', '-');
    if (!s) return null;
    const m = s.match(/^(-?\d*\.?\d+)([kmb])?$/);
    if (!m) return null;
    const mult = { k: 1e3, m: 1e6, b: 1e9 }[m[2]] || 1;
    return parseFloat(m[1]) * mult;
}

const grainsOf = (v) => Math.max(0, Math.round(v / GRAIN));

// ── DOM ─────────────────────────────────────────────────────────────────────

const $ = (id) => document.getElementById(id);
const stage = $('plStage');
const canvas = $('plCanvas');
const ctx = canvas.getContext('2d');
const capName = $('plCapName');
const capLine = $('plCapLine');
const capMore = $('plCapMore');
const callouts = $('plCallouts');
const flash = $('plFlash');
const worthInput = $('plWorth');
const select = $('plBillionaire');
const legend = $('plLegend');
const pourBtn = $('plPour');
const pauseBtn = $('plPause');
const skipBtn = $('plSkip');

let image, pixels;

const rgba = (r, g, b) => (255 << 24) | (b << 16) | (g << 8) | r;   // little-endian
const BG32 = rgba(...BG);

for (const b of BILLIONAIRES) {
    const o = document.createElement('option');
    o.value = b.id;
    o.textContent = `${b.name} · ${money(b.value)}`;
    select.append(o);
}

$('plScale').innerHTML =
    `One grain is $1,000. The box holds about ${words(CELLS)} grains, roughly ${money(CELLS * GRAIN)}.<br>` +
    `Everyone pours at the same speed: ${money(RATE * GRAIN)} a second.`;

// ── The sequence ────────────────────────────────────────────────────────────

function buildSequence() {
    const seq = LADDER.map((p) => ({ ...p }));
    const worth = parseWorth(worthInput.value);
    if (worth !== null) {
        seq.push({
            id: 'you', short: 'You', name: 'You', value: worth, color: YOU_COLOR,
            note: worth <= 0 ? 'Below zero. No sand at all, just a hole you can’t see.' : 'Your net worth.',
        });
    }
    seq.sort((a, b) => a.value - b.value);
    const b = BILLIONAIRES.find((x) => x.id === select.value) || BILLIONAIRES[0];
    seq.push({
        id: 'billionaire', short: b.name, name: b.name, value: b.value, color: BILLIONAIRE_COLOR,
        note: `Forbes estimate, Dec 1, 2026. Mostly ${b.source}.`, billionaire: true,
    });
    seq.forEach((p, i) => { p.slot = i + 1; p.grains = grainsOf(p.value); });
    return seq;
}

function renderLegend(seq, cur = -1) {
    legend.textContent = '';
    seq.forEach((p, i) => {
        const li = document.createElement('li');
        if (i < cur) li.className = 'done';
        else if (i === cur) li.className = 'now';
        li.innerHTML =
            `<span class="chip" style="background:rgb(${p.color.join(',')})"></span>` +
            `<span class="who"></span><span class="amt">${money(p.value)}</span>`;
        li.querySelector('.who').textContent = p.short;
        legend.append(li);
    });
    const b = seq[seq.length - 1];
    $('plBillionaireNote').textContent =
        `Forbes estimate, Dec 1, 2026. At ${money(RATE * GRAIN)} a second, pouring it takes ${duration(b.grains / RATE)}.`;
}

// ── Sand ────────────────────────────────────────────────────────────────────

let owner = new Uint8Array(N);       // 0 = empty, else the person's slot
let shade = new Uint8Array(N);       // 0..3, a little grain-to-grain variation

/** Shape the box to the space under the caption, keeping CELLS grains. */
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
    count = 0;
    minY = H;
    floorOpen = false;
    layout();
}
let palette = new Uint32Array(4 * 16);
let count = 0;                       // grains in the box
let minY = H;                        // highest occupied row
let floorOpen = false;

// xorshift: cheaper than Math.random in the inner loop
let seed = 0x9e3779b9;
function rand() {
    seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
    return (seed >>> 0) / 4294967296;
}

function setPalette(seq) {
    palette = new Uint32Array(4 * (seq.length + 2));
    const k = [0.78, 0.9, 1, 1.1];
    for (const p of seq) {
        for (let s = 0; s < 4; s++) {
            const [r, g, b] = p.color.map((c) => Math.min(255, Math.round(c * k[s])));
            palette[p.slot * 4 + s] = rgba(r, g, b);
        }
    }
}

function step() {
    if (floorOpen) {
        const base = (H - 1) * W;
        for (let x = 0; x < W; x++) {
            if (owner[base + x] && rand() < 0.85) { owner[base + x] = 0; count--; }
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
                continue;
            }
            const d = rand() < 0.5 ? 1 : -1;
            const x1 = x + d;
            if (x1 >= 0 && x1 < W && !owner[b + d]) {
                owner[b + d] = o; shade[b + d] = shade[p]; owner[p] = 0;
                continue;
            }
            const x2 = x - d;
            if (x2 >= 0 && x2 < W && !owner[b - d]) {
                owner[b - d] = o; shade[b - d] = shade[p]; owner[p] = 0;
                continue;
            }
            any = true;
        }
        if (any) top = y;
    }
    // grains that moved this step sit one row lower at most; keep one row of slack
    minY = Math.min(top, minY + 1);
    if (count === 0) minY = H;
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
    if (placed) { count += placed; minY = 0; }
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

/** The part of the stage below the caption. */
function avail() {
    const r = stage.getBoundingClientRect();
    const pad = r.width < 500 ? 10 : 18;
    const capH = r.width < 500 ? 150 : 128;
    return { w: Math.max(100, r.width - pad * 2), h: Math.max(100, r.height - capH - pad), pad, r };
}

function layout() {
    const { w, h, pad, r } = avail();
    scale = Math.min(w / W, h / H);
    const cw = Math.round(W * scale), ch = Math.round(H * scale);
    canvas.style.width = cw + 'px';
    canvas.style.height = ch + 'px';
    canvas.style.position = 'absolute';
    canvasLeft = Math.round((r.width - cw) / 2);
    canvasTop = Math.round(r.height - ch - pad);
    canvas.style.left = canvasLeft + 'px';
    canvas.style.top = canvasTop + 'px';
}

new ResizeObserver(() => { if (phase === 'idle') allocGrid(); else layout(); }).observe(stage);

// ── Callouts: pins on piles too small to see ────────────────────────────────

const pins = new Map();   // slot -> element

function updateCallouts(seq, upto) {
    const want = seq.filter((p, i) => i <= upto && !p.billionaire && p.grains > 0 && p.grains < CALLOUT_MAX && !p.drained);
    if (!want.length) {
        for (const el of pins.values()) el.remove();
        pins.clear();
        return;
    }
    const n = seq.length + 1;
    const sx = new Float64Array(n), cnt = new Uint32Array(n), top = new Int32Array(n).fill(H);
    for (let y = Math.max(0, minY); y < H; y++) {
        const row = y * W;
        for (let x = 0; x < W; x++) {
            const o = owner[row + x];
            if (!o) continue;
            sx[o] += x; cnt[o]++;
            if (y < top[o]) top[o] = y;
        }
    }
    want.forEach((p, i) => {
        if (!cnt[p.slot]) return;
        let el = pins.get(p.slot);
        if (!el) {
            el = document.createElement('div');
            el.className = 'callout';
            el.innerHTML = '<span></span><i></i>';
            el.querySelector('span').textContent = `${p.short} · ${grainsText(p.grains)}`;
            callouts.append(el);
            pins.set(p.slot, el);
        }
        // stagger stems so labels on one mound don't sit on each other
        const stem = Math.min(28 + i * 30, Math.max(28, top[p.slot] * scale - 20));
        el.style.setProperty('--stem', stem + 'px');
        el.style.left = (canvasLeft + (sx[p.slot] / cnt[p.slot] + 0.5) * scale) + 'px';
        el.style.top = (canvasTop + top[p.slot] * scale - 2) + 'px';
    });
    for (const [slot, el] of pins) {
        if (!want.some((p) => p.slot === slot)) { el.remove(); pins.delete(slot); }
    }
}

// ── Run state ───────────────────────────────────────────────────────────────

let seq = buildSequence();
let phase = 'idle';      // idle | pour | rest | end
let cur = -1;
let left = 0;            // grains still to pour for seq[cur]
let carry = 0;           // fractional grains owed from the last frame
let restLeft = 0;
let paused = false;
let screens = 0;
let poured = 0;          // billionaire grains poured so far
let lastCaption = 0;

renderLegend(seq);
setPalette(seq);

function refreshPreview() {
    if (phase !== 'idle' && phase !== 'end') return;
    seq = buildSequence();
    renderLegend(seq);
}

worthInput.addEventListener('input', refreshPreview);
worthInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') start(); });
select.addEventListener('change', refreshPreview);

function caption(name, line, more = '') {
    capName.textContent = name;
    capLine.textContent = line;
    capMore.innerHTML = more;
}

function start() {
    seq = buildSequence();
    setPalette(seq);
    allocGrid();
    for (const el of pins.values()) el.remove();
    pins.clear();
    screens = 0;
    poured = 0;
    paused = false;
    pauseBtn.textContent = 'Pause';
    pourBtn.textContent = 'Pour again';
    pauseBtn.disabled = false;
    skipBtn.disabled = false;
    begin(0);
}

function begin(i) {
    cur = i;
    const p = seq[i];
    left = p.grains;
    carry = 0;
    phase = 'pour';
    renderLegend(seq, cur);
    caption(p.name, `${moneyFull(p.value)} · ${grainsText(p.grains)}`, escapeHtml(p.note));
}

function finishOne() {
    const p = seq[cur];
    caption(p.name, `${moneyFull(p.value)} · ${grainsText(p.grains)}`,
        `${escapeHtml(p.note)}<br>Poured in <b>${duration(p.grains / RATE)}</b>.`);
    phase = 'rest';
    restLeft = REST + Math.min(1.2, p.grains / 50000);
}

function you() { return seq.find((p) => p.id === 'you'); }

function billionaireCaption() {
    const b = seq[seq.length - 1];
    const pct = (poured / b.grains) * 100;
    const y = you();
    const rest = (b.grains - poured) / RATE;
    caption(b.name, `${moneyFull(b.value)} · ${grainsText(b.grains)}`,
        `Poured so far: <b>${money(poured * GRAIN)}</b> (${pct < 0.01 ? pct.toFixed(4) : pct.toFixed(2)}%). ` +
        `Boxes filled: <b>${nf.format(screens)}</b>.<br>` +
        `At this speed the rest takes <b>${duration(rest)}</b>.` +
        (y && y.grains > 0 ? ` Your pile took ${duration(y.grains / RATE)}.` : ''));
}

function end() {
    phase = 'end';
    cur = seq.length;
    renderLegend(seq, cur);
    pauseBtn.disabled = true;
    skipBtn.disabled = true;
    const b = seq[seq.length - 1];
    const boxes = b.grains / N;
    const y = you();
    const m100 = seq.find((p) => p.id === 'm100');
    const lk = seq.find((p) => p.id === 'lk');
    caption('That’s the pile.',
        `${b.name}: ${grainsText(b.grains)}, about ${nf.format(Math.round(boxes))} boxes of sand.`,
        `Poured at ${money(RATE * GRAIN)} a second, it takes <b>${duration(b.grains / RATE)}</b>.<br>` +
        (y && y.grains > 0 ? `Your ${money(y.value)} took ${duration(y.grains / RATE)}. ` : '') +
        `The $100 million fortune took ${duration(m100.grains / RATE)}. ` +
        `A year of pay in Sri Lanka took ${duration(lk.grains / RATE)}.<br>` +
        `${b.name} could hand $${nf.format(lk.value)} to every one of Sri Lanka’s ~23 million people ` +
        `and still have ${money(b.value - lk.value * 23e6)}.`);
}

function escapeHtml(s) {
    return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

pourBtn.addEventListener('click', start);

pauseBtn.addEventListener('click', () => {
    paused = !paused;
    pauseBtn.textContent = paused ? 'Resume' : 'Pause';
});

skipBtn.addEventListener('click', () => {
    if (phase === 'idle' || phase === 'end') return;
    end();
});

document.addEventListener('keydown', (e) => {
    if (e.target === worthInput || e.target === select) return;
    if (e.code === 'Space' && phase !== 'idle' && phase !== 'end') {
        e.preventDefault();
        pauseBtn.click();
    }
});

// ── Loop ────────────────────────────────────────────────────────────────────

let last = performance.now();
let frame = 0;

function tick(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    frame++;

    if (!paused) {
        if (phase === 'pour') {
            const p = seq[cur];
            const want = RATE * dt + carry;
            let n = Math.min(left, Math.floor(want));
            carry = want - Math.floor(want);
            if (n > 0) {
                const spread = p.billionaire ? W : Math.max(1.2, Math.sqrt(p.grains) * 0.55);
                const placed = spawn(n, p.slot, spread);
                left -= placed;
                if (p.billionaire) poured += placed;
            }
            if (p.billionaire) {
                if (!floorOpen && boxIsFull()) {
                    floorOpen = true;
                    screens++;
                    for (const q of seq) q.drained = true;
                    flash.classList.remove('on');
                    void flash.offsetWidth;
                    flash.classList.add('on');
                }
                if (floorOpen && count < N * 0.06) floorOpen = false;
                if (now - lastCaption > 250) { billionaireCaption(); lastCaption = now; }
                if (left <= 0) end();
            } else if (left <= 0) {
                finishOne();
            }
        } else if (phase === 'rest') {
            restLeft -= dt;
            if (restLeft <= 0) begin(cur + 1);
        }

        for (let s = 0; s < SUBSTEPS; s++) step();
    }

    draw();
    if (frame % 8 === 0) updateCallouts(seq, phase === 'end' ? seq.length : cur);
    requestAnimationFrame(tick);
}

allocGrid();
requestAnimationFrame(tick);
