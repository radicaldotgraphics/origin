/* Everyone — radical.graphics/everyone

   A dashboard timeline of everyone ever born, 190,000 BCE to today. Scrolling
   slides the chart left past a fixed playhead that carries the year. Three
   series share the time axis:

     Alive           people alive that year           line with a soft fill
     Born that year  people born that year            bars
     Ever born       everyone born up to that year    line

   Alive and ever born share one people scale; births per year get their own.
   Both scales fit the slice of history on screen, so early eras read too; the
   panel on the right gives the real numbers. Past today the chart zooms out
   until all of history fits. Data, palette and formatting live in data.js,
   shared with og.html (the share image).

   Numbers: Population Reference Bureau, "How Many People Have Ever Lived on
   Earth?" (Kaneda & Haub, Nov 2022), Table 1. 2026 is carried forward from
   its 2022 row with the 2022–2035 births and population it projects. Inside
   each benchmark span the population grows geometrically and births follow
   it, so cumulative births track population growth. Each span between
   benchmarks gets the same width on screen, so the axis is not linear in
   years: the tick labels say where you are. */

import {
    COLORS, BENCH, SEGS, TOTAL_BORN, at, uOfYear, yearText, people, short, withAlpha,
} from './data.js';

for (const [k, v] of Object.entries(COLORS)) document.documentElement.style.setProperty('--c-' + k, v);

// What to say once the playhead has reached BENCH[i] (and until the next one),
// so each fact matches the year on the marker. The arrival at today writes
// its own ending.
const CAPTIONS = [
    'The first modern humans. For tens of thousands of years there are only a few thousand of them.',
    'By 50,000 BCE nearly <b>8 billion</b> people have been born. Hunter-gatherers reach every continent but Antarctica.',
    'The first farms. <b>9 billion</b> people have already lived and died.',
    'Farms, then cities, then writing. By the year 1, <b>55 billion</b> people have been born. That’s almost half of everyone, ever.',
    'Empires rise and fall. Most of these people died young and left no name. <b>82 billion</b> so far.',
    'Plague kills a third of Europe and the population barely grows. Births never stop: <b>94 billion</b>.',
    'Close to <b>800 million</b> people alive at once, still well under a billion.',
    'Coal, steam and vaccines. More babies survive, and the world passes a billion people.',
    '<b>1.7 billion</b> alive. Your great-great-grandparents are in here somewhere.',
    'Two world wars, and still <b>2.5 billion</b> people by 1950.',
    'The population has more than doubled in fifty years, to <b>6.1 billion</b>.',
    '<b>1.4 billion</b> people born in ten years.',
    'Eight billion people alive at once.',
];

const FINAL = at(SEGS);
const SERIES = ['pop', 'births', 'born'];

// ── DOM ─────────────────────────────────────────────────────────────────────

const $ = (id) => document.getElementById(id);
const canvas = $('evCanvas');
const ctx = canvas.getContext('2d');
const plotEl = $('evPlot');
const tagEl = $('evTag');
const moreEl = $('evMore');
const captionEl = $('evCaption');
const introEl = $('evIntro');
const yearInput = $('evYear');
const meters = ['alive', 'new', 'born'].map((c) => document.querySelector(`.tile.${c} .meter em`));
const arc = document.querySelector('#evRing .arc');

let youYear = null;
let youU = -1;

yearInput.addEventListener('input', () => {
    const y = parseInt(yearInput.value, 10);
    if (y >= 1900 && y <= 2026) {
        youYear = y;
        youU = uOfYear(y);
    } else {
        youYear = null;
        youU = -1;
    }
    lastCaptionKey = '';
    dirty = true;
});

let lastCaptionKey = '';

function setCaption(key, html) {
    if (key === lastCaptionKey) return;
    lastCaptionKey = key;
    captionEl.classList.add('fade');
    clearTimeout(setCaption.t);
    setCaption.t = setTimeout(() => {
        captionEl.innerHTML = html;
        captionEl.classList.remove('fade');
    }, 220);
}

function endingCaption() {
    let s = `Today. <b>${people(TOTAL_BORN)}</b> people have been born, and ` +
        `<b>${people(FINAL.pop)}</b> of them are alive right now, ` +
        `about ${Math.round((FINAL.pop / TOTAL_BORN) * 100)}% of everyone.`;
    if (youYear) s += ` <em>About ${people(at(youU).born)} people were born before you.</em>`;
    return s;
}

// ── Scroll → time ───────────────────────────────────────────────────────────

const END_HOLD = 0.6;   // extra scroll past today, where the chart zooms out

function scrollPos() {
    const max = document.documentElement.scrollHeight - innerHeight;
    return (max > 0 ? scrollY / max : 0) * (SEGS + END_HOLD);
}

const targetU = () => Math.min(SEGS, scrollPos());
const targetZoom = () => Math.min(1, Math.max(0, (scrollPos() - SEGS) / (END_HOLD * 0.8)));

let u = targetU();
let zoom = targetZoom();
let dirty = true;
addEventListener('scroll', () => { dirty = true; }, { passive: true });

// A sideways swipe on a trackpad moves time too.
addEventListener('wheel', (e) => {
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
        scrollBy(0, e.deltaX);
        e.preventDefault();
    }
}, { passive: false });

// ── Fit: shrink a number until it fits its box ──────────────────────────────

const fitted = ['evDate', 'evAlive', 'evNew', 'evBorn'].map((id) => document.getElementById(id));

function fit(el) {
    el.style.fontSize = '';
    if (el.scrollWidth <= el.clientWidth) return;
    const size = parseFloat(getComputedStyle(el).fontSize);
    el.style.fontSize = Math.floor(size * (el.clientWidth / el.scrollWidth) * 0.98) + 'px';
}

/** Set a number's text, refitting only when its length changes. */
function setFitted(el, text) {
    if (el.textContent === text) return;
    const relen = el.textContent.length !== text.length;
    el.textContent = text;
    if (relen) fit(el);
}

// ── Layout ──────────────────────────────────────────────────────────────────

const BARS = 48;          // bars per span at full zoom
const AXIS = 30;          // room under the chart for the axis

let w = 0, h = 0, dpr = 1;
let C = { x: 0, y: 0, w: 1, h: 1 };   // the chart, in CSS px
let px = 0;                           // the playhead
let spanW0 = 400, spanW = 400;

function resize() {
    dpr = Math.min(devicePixelRatio || 1, 2);
    w = innerWidth;
    h = innerHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const r = plotEl.getBoundingClientRect();
    C = { x: r.left, y: r.top + 22, w: r.width, h: Math.max(60, r.height - AXIS - 22) };
    px = Math.round(C.x + C.w * 0.84);
    spanW0 = Math.max(w < 760 ? 260 : 360, C.w * 0.5);
    tagEl.style.left = px + 'px';
    tagEl.style.top = (C.y - 6) + 'px';
    moreEl.style.left = (px + 14) + 'px';
    moreEl.style.top = (C.y + 12) + 'px';
    for (const el of fitted) fit(el);
    dirty = true;
}


addEventListener('resize', resize);
new ResizeObserver(resize).observe(plotEl);
resize();

// ── Scales ──────────────────────────────────────────────────────────────────

const shown = SERIES.map(() => 0);   // eased maxima

/** The largest value each series has in the past that's on screen. */
function targets() {
    const from = Math.max(0, u - (px - C.x) / spanW);
    const max = SERIES.map(() => 0);
    const n = 60;
    for (let k = 0; k <= n; k++) {
        const s = at(from + (u - from) * (k / n));
        SERIES.forEach((key, i) => { if (s[key] > max[i]) max[i] = s[key]; });
    }
    return max.map((m) => Math.max(m * 1.08, 1));
}

// ── Frame ───────────────────────────────────────────────────────────────────

function frame() {
    const goal = targetU();
    let moving = Math.abs(goal - u) > 1e-5;
    if (moving) u += (goal - u) * 0.14;

    const zGoal = targetZoom();
    if (Math.abs(zGoal - zoom) > 1e-4) { zoom += (zGoal - zoom) * 0.14; moving = true; }
    else zoom = zGoal;
    // ease the zoom in log space so it doesn't rush the last stretch
    const fit = (px - C.x - 10) / SEGS;
    const e = zoom * zoom * (3 - 2 * zoom);
    spanW = Math.exp(Math.log(spanW0) * (1 - e) + Math.log(fit) * e);

    targets().forEach((t, i) => {
        if (!shown[i]) shown[i] = t;
        const d = t - shown[i];
        if (Math.abs(d) > t * 0.002) { shown[i] += d * 0.12; moving = true; }
        else shown[i] = t;
    });

    if (moving || dirty) {
        dirty = false;
        draw();
    }
    motion(moving);
    requestAnimationFrame(frame);
}

const font = (size, weight = 400) => `${weight} ${size}px field-gothic-wide, sans-serif`;

function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const xOf = (uu) => px + (uu - u) * spanW;
    const uOf = (x) => u + (x - px) / spanW;
    const base = C.y + C.h;
    const first = Math.max(0, Math.floor(uOf(C.x)));
    const last = Math.min(SEGS - 1, Math.floor(uOf(C.x + C.w)));
    // alive and ever born share one scale (both are head counts), so the gap
    // between them is real; births per year get their own, on the right
    const maxPeople = Math.max(shown[0], shown[2]);
    const maxBirths = shown[1];
    const lineH = C.h * 0.94;
    const barH = C.h * 0.36;
    const peopleTicks = ticks(maxPeople, lineH);
    const birthTicks = ticks(maxBirths, barH);

    // gridlines, at round numbers of people
    ctx.fillStyle = 'rgba(255, 255, 255, 0.07)';
    for (const [, y] of peopleTicks) ctx.fillRect(C.x, Math.round(base - y), C.w, 1);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.fillRect(C.x, base, C.w, 1);

    ctx.save();
    ctx.beginPath();
    ctx.rect(C.x, C.y - 4, C.w, C.h + 4);
    ctx.clip();

    // born that year: bars along the bottom half
    const bars = Math.max(4, Math.min(BARS, Math.floor(spanW / 6)));
    const bw = spanW / bars;
    const gap = bw > 5 ? 2 : bw > 3 ? 1 : 0;
    ctx.fillStyle = COLORS.new;
    for (let i = first; i <= last; i++) {
        for (let k = 0; k < bars; k++) {
            const u0 = i + k / bars;
            if (u0 >= u) break;
            const u1 = Math.min(u, u0 + 1 / bars);
            const x0 = xOf(u0);
            const x1 = Math.min(px, xOf(u1) - gap);
            if (x1 < C.x || x1 <= x0) continue;
            const bh = (at((u0 + u1) / 2).births / maxBirths) * barH;
            if (bh < 0.5) continue;
            ctx.globalAlpha = 0.25 + 0.25 * Math.max(zoom, 1 - (px - x1) / (px - C.x));
            ctx.fillRect(x0, base - bh, x1 - x0, bh);
        }
    }
    ctx.globalAlpha = 1;

    // the two lines, sampled every couple of pixels up to the playhead
    const start = Math.max(C.x, xOf(0));
    const pts = (key, max) => {
        const out = [];
        for (let x = start; x < px; x += 2) out.push([x, base - (at(uOf(x))[key] / max) * lineH]);
        out.push([px, base - (at(u)[key] / max) * lineH]);
        return out;
    };
    const line = (p) => {
        ctx.beginPath();
        p.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    };

    if (px > start + 1) {
        const alive = pts('pop', maxPeople);
        const born = pts('born', maxPeople);

        // alive: soft fill under the line
        const grad = ctx.createLinearGradient(0, C.y, 0, base);
        grad.addColorStop(0, withAlpha(COLORS.alive, 0.42));
        grad.addColorStop(1, withAlpha(COLORS.alive, 0));
        line(alive);
        ctx.lineTo(px, base);
        ctx.lineTo(start, base);
        ctx.closePath();
        ctx.fillStyle = grad;
        ctx.fill();

        ctx.lineJoin = 'round';
        ctx.shadowBlur = 12;
        for (const [p, c] of [[born, COLORS.born], [alive, COLORS.alive]]) {
            ctx.shadowColor = c;
            ctx.strokeStyle = c;
            ctx.lineWidth = 2.2;
            line(p);
            ctx.stroke();
        }
        ctx.shadowBlur = 0;

        // where each series meets the playhead
        for (const [p, c] of [[born, COLORS.born], [alive, COLORS.alive]]) {
            const [x, y] = p[p.length - 1];
            ctx.fillStyle = '#0e0f11';
            ctx.beginPath(); ctx.arc(x, y, 5.5, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = c;
            ctx.beginPath(); ctx.arc(x, y, 3.5, 0, Math.PI * 2); ctx.fill();
        }
    }
    ctx.restore();

    // scale labels: people at the left, births per year at the right
    ctx.font = font(10);
    ctx.textBaseline = 'middle';
    const scaleTag = (text, x, y, color, align) => {
        const tw = ctx.measureText(text).width;
        const x0 = align === 'right' ? x - tw - 8 : x;
        ctx.fillStyle = 'rgba(14, 15, 17, 0.8)';
        ctx.fillRect(x0, y - 8, tw + 8, 16);
        ctx.fillStyle = color;
        ctx.fillText(text, x0 + 4, y + 0.5);
    };
    for (const [v, y] of peopleTicks) scaleTag(short(v), C.x + 4, base - y, 'rgba(244, 241, 234, 0.6)', 'left');
    for (const [v, y] of birthTicks) scaleTag(short(v) + ' a year', C.x + C.w - 4, base - y, COLORS.new, 'right');

    // axis: a major tick at every benchmark year, minor ticks between
    ctx.font = font(10);
    ctx.textBaseline = 'top';
    ctx.textAlign = 'center';
    let lastLabel = C.x + C.w + 1;   // labels go right to left, so today always shows
    for (let i = last + 1; i >= first; i--) {
        const x = xOf(i);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
        for (let k = 1; k < 10 && i < SEGS && spanW > 120; k++) {
            const mx = xOf(i + k / 10);
            if (mx >= C.x && mx <= C.x + C.w) ctx.fillRect(Math.round(mx), base, 1, 4);
        }
        if (x < C.x - 1 || x > C.x + C.w + 1) continue;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
        ctx.fillRect(Math.round(x), base, 1, 8);
        const label = yearText(BENCH[i].year);
        const tw = ctx.measureText(label).width;
        const lx = Math.min(C.x + C.w - tw / 2, Math.max(x, C.x + tw / 2));
        if (lx + tw / 2 + 8 < lastLabel) {
            ctx.fillText(label, lx, base + 12);
            lastLabel = lx - tw / 2;
        }
    }
    ctx.textAlign = 'left';

    // you: a mark at your birth year
    if (youU >= 0) {
        const x = Math.round(xOf(youU)) + 0.5;
        if (x > C.x && x < C.x + C.w) {
            ctx.strokeStyle = '#f4f1ea';
            ctx.globalAlpha = youU <= u ? 1 : 0.45;
            ctx.setLineDash([3, 3]);
            ctx.beginPath();
            ctx.moveTo(x, C.y);
            ctx.lineTo(x, base + 6);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.font = font(10);
            ctx.fillStyle = '#f4f1ea';
            ctx.textBaseline = 'top';
            const label = `You, ${youYear}`;
            const tw = ctx.measureText(label).width;
            ctx.fillText(label, x + 6 + tw > px - 8 ? x - 6 - tw : x + 6, C.y + 4);
            ctx.globalAlpha = 1;
        }
    }

    // the playhead
    ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.fillRect(px, C.y - 4, 1, C.h + 10);

    // panel
    const s = at(u);
    const tag = yearText(s.year);
    tagEl.textContent = tag;
    setFitted(fitted[0], tag);
    setFitted(fitted[1], people(s.pop));
    setFitted(fitted[2], people(s.births));
    setFitted(fitted[3], people(s.born));
    meters[0].style.width = (s.pop / FINAL.pop) * 100 + '%';
    meters[1].style.width = Math.min(100, (s.births / FINAL.births) * 100) + '%';
    meters[2].style.width = (s.born / TOTAL_BORN) * 100 + '%';
    const pct = (s.born / TOTAL_BORN) * 100;
    $('evPct').textContent = (pct < 10 && pct > 0 ? pct.toFixed(1) : Math.round(pct)) + '%';
    arc.style.strokeDasharray = `${pct} 100`;

    introEl.style.opacity = String(Math.max(0, 1 - u * 6));
    introEl.style.visibility = u > 0.2 ? 'hidden' : '';
    document.body.classList.toggle('quiet', u < 0.08);
    document.body.classList.toggle('done', u >= SEGS - 1e-3);

    const reached = u >= SEGS - 1e-3 ? SEGS : Math.floor(u);
    if (reached >= SEGS) setCaption('end' + youYear, endingCaption());
    else setCaption('at' + reached, CAPTIONS[reached]);
}

/** Round-number ticks up to max, as [value, height in px] for a scale of span px. */
function ticks(max, span) {
    if (!(max > 0)) return [];
    const raw = max / 4;
    const p = Math.pow(10, Math.floor(Math.log10(raw)));
    const step = [1, 2, 5, 10].map((m) => m * p).find((v) => v >= raw);
    const out = [];
    for (let v = step; v <= max * 0.98; v += step) out.push([v, (v / max) * span]);
    return out;
}


// ── Motion events ───────────────────────────────────────────────────────────

/* The timeline says when it starts moving ('timeline:move') and when it has
   come to rest ('timeline:pause', after a short quiet spell, so a slow scroll
   doesn't flicker between the two). The logo listens, and body.paused shows a
   cue that there's more to scroll. */
const SETTLE = 350;   // ms of stillness before the timeline counts as paused
let timelineMoving = true;
let lastMove = performance.now();

function motion(moving) {
    const now = performance.now();
    if (moving) lastMove = now;
    const next = now - lastMove < SETTLE;
    if (next === timelineMoving) return;
    timelineMoving = next;
    document.body.classList.toggle('paused', !next);
    dispatchEvent(new CustomEvent(next ? 'timeline:move' : 'timeline:pause', { detail: { u, year: at(u).year } }));
}

// ── Logo ────────────────────────────────────────────────────────────────────

/* The site's Lottie mark, as on /letterfall. Loaded last so it never delays
   the chart, and the static mark stays until the animation is on screen. It
   holds still while the timeline is moving and plays on once it settles. */
let logoAnim = null;

function logoSync() {
    if (!logoAnim) return;
    const busy = timelineMoving || document.hidden;
    if (busy && !logoAnim.isPaused) logoAnim.pause();
    else if (!busy && logoAnim.isPaused) logoAnim.play();
}

addEventListener('timeline:move', logoSync);
addEventListener('timeline:pause', logoSync);
document.addEventListener('visibilitychange', logoSync);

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
    const host = $('evMarkAnim');
    const mark = $('evMark');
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

// for poking at in the console
window.everyone = { get logo() { return logoAnim; }, get moving() { return timelineMoving; } };

// draw again once the web font arrives, so canvas text picks it up
document.fonts?.ready.then(() => { for (const el of fitted) fit(el); dirty = true; });

requestAnimationFrame(frame);
