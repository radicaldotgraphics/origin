/* Everyone — radical.graphics/everyone

   One dot for every 100,000 people ever born, laid out in birth order on a
   sunflower spiral (phyllotaxis: dot i sits at radius √i, turned by the
   golden angle), so the oldest are at the centre and the newest at the rim.
   Scrolling moves time from 190,000 BCE to today. The people alive at the
   moment shown, roughly the most recently born, glow at the edge.

   Numbers: Population Reference Bureau, "How Many People Have Ever Lived on
   Earth?" (Kaneda & Haub, Nov 2022), Table 1. 2026 is carried forward from
   its 2022 row with the 2022–2035 births and population it projects. Inside
   each benchmark span the population grows geometrically and births follow
   it, so cumulative births track population growth. Each span gets an equal
   share of the scroll. */

import * as THREE from './vendor/three.module.min.js';

// ── Data ────────────────────────────────────────────────────────────────────

const PER_DOT = 100000;

// year (negative = BCE), population, people ever born by then
const BENCH = [
    [-190000, 2, 0],
    [-50000, 2e6, 7856100002],
    [-8000, 5e6, 8993889771],
    [1, 300e6, 55019222125],
    [1200, 450e6, 81610565125],
    [1650, 500e6, 94392567578],
    [1750, 795e6, 97564499091],
    [1850, 1265e6, 101610739100],
    [1900, 1656e6, 104510976956],
    [1950, 2499e6, 107901175171],
    [2000, 6149e6, 113966170055],
    [2010, 6986e6, 115330173460],
    [2022, 7963.5e6, 117020448575],
    [2026, 8240e6, 117561549772],
].map(([year, pop, born]) => ({ year, pop, born }));

const SEGS = BENCH.length - 1;
const TOTAL_BORN = BENCH[SEGS].born;
const TOTAL = Math.ceil(TOTAL_BORN / PER_DOT);

// What to say while scrolling through each span (it ends at BENCH[i + 1]).
const CAPTIONS = [
    'The first modern humans. For most of this time there are only a few thousand of them, too few to make a single dot. Still, nearly <b>8 billion</b> are born before it ends.',
    'Hunter-gatherers reach every continent but Antarctica. When the first farms appear, <b>9 billion</b> people have already lived and died.',
    'Farms, then cities, then writing. By the year 1, <b>55 billion</b> people have been born. That’s almost half of everyone, ever.',
    'Empires rise and fall. Most of these people died young and left no name. <b>82 billion</b> so far.',
    'Plague kills a third of Europe and the population barely grows. Births never stop: <b>94 billion</b>.',
    'Close to <b>800 million</b> people alive at once now, still well under a billion.',
    'Coal, steam and vaccines. More babies survive, and the world passes a billion people.',
    '<b>1.7 billion</b> alive. Your great-great-grandparents are in here somewhere.',
    'Two world wars, and still <b>2.5 billion</b> people by 1950.',
    'The population more than doubles in fifty years. Watch the rim.',
    '<b>1.4 billion</b> people born in ten years.',
    'Eight billion people alive at once.',
    null,   // the last span writes its own ending
];

/** People ever born at scroll position u (0..SEGS), and the year. */
function at(u) {
    const i = Math.min(SEGS - 1, Math.max(0, Math.floor(u)));
    const f = Math.min(1, Math.max(0, u - i));
    const a = BENCH[i], b = BENCH[i + 1];
    const pop = a.pop * Math.pow(b.pop / a.pop, f);
    const share = (pop - a.pop) / (b.pop - a.pop);
    return {
        seg: i,
        year: a.year + f * (b.year - a.year),
        pop,
        born: a.born + share * (b.born - a.born),
    };
}

/** People ever born by the start of a calendar year. */
function bornBy(year) {
    for (let i = 0; i < SEGS; i++) {
        const a = BENCH[i], b = BENCH[i + 1];
        if (year <= b.year) {
            const f = Math.max(0, (year - a.year) / (b.year - a.year));
            return at(i + f).born;
        }
    }
    return TOTAL_BORN;
}

// ── Formatting ──────────────────────────────────────────────────────────────

const nf = new Intl.NumberFormat('en-US');

function yearText(y) {
    if (y < 1) {
        const a = -y;
        const step = a > 10000 ? 1000 : a > 1000 ? 100 : a > 100 ? 10 : 1;
        return nf.format(Math.max(1, Math.round(a / step) * step)) + ' BCE';
    }
    const r = Math.max(1, Math.round(y));
    return r < 1000 ? r + ' CE' : String(r);
}

function people(n) {
    if (n >= 1e9) return (n / 1e9).toFixed(n >= 1e11 ? 1 : 2).replace(/\.?0+$/, '') + ' billion';
    if (n >= 1e6) return (Math.round(n / 1e5) / 10) + ' million';
    if (n >= 1e4) return nf.format(Math.round(n / 1000) * 1000);
    return nf.format(Math.round(n));
}

// ── Dots ────────────────────────────────────────────────────────────────────

const GOLDEN = Math.PI * (3 - Math.sqrt(5));

function dotPos(i) {
    const r = Math.sqrt(i + 0.5);
    const t = i * GOLDEN;
    return [r * Math.cos(t), r * Math.sin(t)];
}

const canvas = document.getElementById('evCanvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setClearColor(0x07080c, 1);
const scene = new THREE.Scene();
const camera = new THREE.Camera();   // the shader places points itself

const pos = new Float32Array(TOTAL * 2);
const idx = new Float32Array(TOTAL);
// A little jitter breaks up the moiré the perfect spiral makes when its dots
// get smaller than a pixel. Seeded, so everyone sees the same disc.
let jseed = 7;
const jitter = () => ((jseed = (jseed * 16807) % 2147483647) / 2147483647 - 0.5) * 0.7;
for (let i = 0; i < TOTAL; i++) {
    const [x, y] = dotPos(i);
    pos[i * 2] = x + jitter();
    pos[i * 2 + 1] = y + jitter();
    idx[i] = i;
}

const geometry = new THREE.BufferGeometry();
geometry.setAttribute('position', new THREE.BufferAttribute(pos, 2));
geometry.setAttribute('aIdx', new THREE.BufferAttribute(idx, 1));
geometry.setDrawRange(0, 0);
// positions are 2D; give three a bounding sphere so it doesn't compute one
geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Math.sqrt(TOTAL) + 2);

const material = new THREE.ShaderMaterial({
    uniforms: {
        uScale: { value: new THREE.Vector2(1, 1) },
        uOffset: { value: new THREE.Vector2(0, 0) },
        uBorn: { value: 0 },
        uAlive0: { value: 0 },
        uPt: { value: 2 },
        uDeadA: { value: 0.8 },
        uLiveA: { value: 1 },
        uRound: { value: 1 },
        uTotal: { value: TOTAL },
    },
    vertexShader: /* glsl */`
        attribute float aIdx;
        uniform vec2 uScale;
        uniform vec2 uOffset;
        uniform float uBorn;
        uniform float uAlive0;
        uniform float uPt;
        uniform float uDeadA;
        uniform float uLiveA;
        uniform float uTotal;
        varying vec3 vCol;
        varying float vA;
        void main() {
            gl_Position = vec4(position.xy * uScale + uOffset, 0.0, 1.0);
            float fresh = clamp(uBorn - aIdx, 0.0, 1.0);
            float alive = step(uAlive0, aIdx);
            float t = aIdx / uTotal;
            // the dead shade from deep blue at the centre to slate at the rim,
            // so the eras read as faint rings
            vec3 dead = mix(vec3(0.16, 0.20, 0.42), vec3(0.46, 0.52, 0.66), sqrt(t));
            vec3 live = vec3(1.0, 0.66, 0.30);
            vCol = mix(dead, live, alive);
            vA = fresh * mix(uDeadA, uLiveA, alive);
            gl_PointSize = uPt * mix(1.0, 1.3, alive);
        }
    `,
    fragmentShader: /* glsl */`
        uniform float uRound;
        varying vec3 vCol;
        varying float vA;
        void main() {
            float d = length(gl_PointCoord - 0.5);
            float a = mix(1.0, smoothstep(0.5, 0.2, d), uRound);
            gl_FragColor = vec4(vCol * vA * a, 1.0);
        }
    `,
    blending: THREE.AdditiveBlending,
    depthTest: false,
    depthWrite: false,
    transparent: true,
});

const points = new THREE.Points(geometry, material);
points.frustumCulled = false;
scene.add(points);

// ── HUD ─────────────────────────────────────────────────────────────────────

const $ = (id) => document.getElementById(id);
const dateEl = $('evDate');
const captionEl = $('evCaption');
const bornEl = $('evBorn');
const aliveEl = $('evAlive');
const shareEl = $('evShare');
const introEl = $('evIntro');
const youEl = $('evYou');
const yearInput = $('evYear');

let youIndex = -1;
let youYear = null;

yearInput.addEventListener('input', () => {
    const y = parseInt(yearInput.value, 10);
    if (y >= 1900 && y <= 2026) {
        youYear = y;
        youIndex = Math.floor(bornBy(y) / PER_DOT);
    } else {
        youYear = null;
        youIndex = -1;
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
        `<b>${people(BENCH[SEGS].pop)}</b> of them are alive right now: the bright rim, ` +
        `about ${Math.round((BENCH[SEGS].pop / TOTAL_BORN) * 100)}% of everyone.`;
    if (youIndex >= 0) {
        s += ` <em>You’re dot ${nf.format(youIndex + 1)} of ${nf.format(TOTAL)}.</em>`;
    } else {
        s += ' Everyone else is the quiet disc behind them.';
    }
    return s;
}

// ── Scroll → time ───────────────────────────────────────────────────────────

const END_HOLD = 0.6;   // extra scroll past today, to sit on the ending

function targetU() {
    const max = document.documentElement.scrollHeight - innerHeight;
    const p = max > 0 ? scrollY / max : 0;
    return Math.min(SEGS, p * (SEGS + END_HOLD));
}

let u = targetU();
let dirty = true;
addEventListener('scroll', () => { dirty = true; }, { passive: true });

// ── Frame ───────────────────────────────────────────────────────────────────

let w = 0, h = 0, dpr = 1;

function resize() {
    dpr = Math.min(devicePixelRatio || 1, 2);
    w = innerWidth;
    h = innerHeight;
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    dirty = true;
}

addEventListener('resize', resize);
resize();

function frame() {
    const goal = targetU();
    const moving = Math.abs(goal - u) > 1e-5;
    if (moving) u += (goal - u) * 0.14;
    if (moving || dirty) {
        dirty = false;
        draw();
    }
    requestAnimationFrame(frame);
}

function draw() {
    const s = at(u);
    const bornDots = s.born / PER_DOT;
    const aliveDots = s.pop / PER_DOT;

    // Fit the disc. The spiral's radius is √n, so the view grows with √born,
    // never zooming in past a few hundred dots' worth.
    const R = Math.sqrt(Math.max(bornDots, 260));
    const half = R * 1.12;
    const portrait = h > w;
    const scale = material.uniforms.uScale.value;
    if (portrait) {
        scale.set(1 / half, (1 / half) * (w / h));
    } else {
        scale.set((1 / half) * (h / w), 1 / half);
    }
    material.uniforms.uOffset.value.set(0, portrait ? 0.12 : 0.04);

    // device pixels per spiral unit, and point size to match the spacing
    const ppw = (Math.min(w, h) * dpr) / 2 / half;
    const pt = Math.max(1, Math.min(16 * dpr, ppw * 1.55));
    material.uniforms.uPt.value = pt;
    material.uniforms.uRound.value = pt > 3 ? 1 : 0;
    // dots overlap once they're under a pixel apart; dim them to match so the
    // additive blend keeps its colour instead of burning to white
    const density = ppw * ppw;
    material.uniforms.uDeadA.value = Math.min(0.85, Math.max(0.14, density * 0.9));
    material.uniforms.uLiveA.value = Math.min(1, Math.max(0.22, density * 1.1));
    material.uniforms.uBorn.value = bornDots;
    material.uniforms.uAlive0.value = bornDots - aliveDots;
    geometry.setDrawRange(0, Math.min(TOTAL, Math.ceil(bornDots)));

    renderer.render(scene, camera);

    // HUD
    dateEl.textContent = yearText(s.year);
    bornEl.textContent = people(s.born);
    aliveEl.textContent = people(s.pop);
    shareEl.textContent = s.born > 1e6 ? ((s.pop / s.born) * 100).toFixed(1) + '%' : '–';
    introEl.style.opacity = String(Math.max(0, 1 - u * 6));
    document.body.classList.toggle('quiet', u < 0.08);

    const last = u >= SEGS - 1e-3 || s.seg === SEGS - 1;
    if (last) setCaption('end' + youIndex, endingCaption());
    else setCaption('seg' + s.seg, CAPTIONS[s.seg]);

    // the You ring, once your dot has been born
    if (youIndex >= 0 && youIndex < bornDots) {
        const [x, y] = dotPos(youIndex);
        const cx = (x * scale.x + material.uniforms.uOffset.value.x + 1) / 2 * w;
        const cy = (1 - (y * scale.y + material.uniforms.uOffset.value.y)) / 2 * h;
        youEl.hidden = false;
        youEl.style.transform = `translate(${cx}px, ${cy}px)`;
        youEl.querySelector('span').textContent = `You, ${youYear}`;
    } else {
        youEl.hidden = true;
    }
}

requestAnimationFrame(frame);
