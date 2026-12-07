/* Everyone — shared data, palette and formatting, for the page (everyone.js)
   and the share image (og.html).

   Numbers: Population Reference Bureau, "How Many People Have Ever Lived on
   Earth?" (Kaneda & Haub, Nov 2022), Table 1. 2026 is carried forward from
   its 2022 row with the 2022–2035 births and population it projects. Inside
   each benchmark span the population grows geometrically and births follow
   it, so cumulative births track population growth. */

// ── Palette (poline) ────────────────────────────────────────────────────────

// Petrol → sage → ochre → vermilion. No purples.
const ANCHORS = [[188, 0.5, 0.5], [95, 0.35, 0.6], [40, 0.85, 0.6], [10, 0.75, 0.6]];
let poline = null;
try {
    const m = await import('./vendor/poline.mjs');
    poline = new m.Poline({
        anchorColors: ANCHORS,
        numPoints: 1,
        positionFunction: m.positionFunctions.linearPosition,
        invertedLightness: false,
    });
} catch {
    poline = null;   // offline: a straight HSL ramp between the anchors
}

function hslAt(t) {
    if (poline) return poline.getColorAt(t).hsl;
    const n = ANCHORS.length - 1;
    const i = Math.min(n - 1, Math.floor(t * n));
    const f = t * n - i;
    return ANCHORS[i].map((v, k) => v + (ANCHORS[i + 1][k] - v) * f);
}

const css = (t) => {
    const [h, s, l] = hslAt(t);
    return `hsl(${h.toFixed(1)} ${(s * 100).toFixed(1)}% ${(l * 100).toFixed(1)}%)`;
};

export const COLORS = {
    new: css(0.02),
    born: css(0.6),
    alive: css(0.86),
    hero0: css(0.68),
    hero1: css(0.96),
};

export function withAlpha(hsl, a) {
    return hsl.replace(')', ` / ${a})`);
}

// ── Data ────────────────────────────────────────────────────────────────────

// year (negative = BCE), population, people ever born by then
export const BENCH = [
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

export const SEGS = BENCH.length - 1;
export const TOTAL_BORN = BENCH[SEGS].born;

/** State at timeline position u (0..SEGS): year, alive, born per year, ever born. */
export function at(u) {
    const i = Math.min(SEGS - 1, Math.max(0, Math.floor(u)));
    const f = Math.min(1, Math.max(0, u - i));
    const a = BENCH[i], b = BENCH[i + 1];
    const pop = a.pop * Math.pow(b.pop / a.pop, f);
    const share = (pop - a.pop) / (b.pop - a.pop);
    // d(born)/d(year) = (Δborn / Δpop) · d(pop)/d(year), with geometric growth
    const growth = Math.log(b.pop / a.pop) / (b.year - a.year);
    return {
        seg: i,
        year: a.year + f * (b.year - a.year),
        pop,
        births: ((b.born - a.born) / (b.pop - a.pop)) * pop * growth,
        born: a.born + share * (b.born - a.born),
    };
}

/** Timeline position of a calendar year. */
export function uOfYear(year) {
    for (let i = 0; i < SEGS; i++) {
        const a = BENCH[i], b = BENCH[i + 1];
        if (year <= b.year) return i + Math.max(0, (year - a.year) / (b.year - a.year));
    }
    return SEGS;
}

// ── Formatting ──────────────────────────────────────────────────────────────

const nf = new Intl.NumberFormat('en-US');

export function yearText(y) {
    if (y < 1) {
        const a = -y;
        const step = a > 10000 ? 1000 : a > 1000 ? 100 : a > 100 ? 10 : 1;
        return nf.format(Math.max(1, Math.round(a / step) * step)) + ' BCE';
    }
    const r = Math.max(1, Math.round(y));
    return r < 1000 ? r + ' CE' : String(r);
}

export function people(n) {
    if (n >= 1e9) return (n / 1e9).toFixed(n >= 1e11 ? 1 : 2).replace(/\.?0+$/, '') + ' billion';
    if (n >= 1e6) return (Math.round(n / 1e5) / 10) + ' million';
    if (n >= 1e4) return nf.format(Math.round(n / 1000) * 1000);
    return nf.format(Math.round(n));
}

/** Short scale label: 2B, 500M, 20K. */
export function short(n) {
    if (n >= 1e9) return +(n / 1e9).toPrecision(3) + 'B';
    if (n >= 1e6) return +(n / 1e6).toPrecision(3) + 'M';
    if (n >= 1e3) return +(n / 1e3).toPrecision(3) + 'K';
    return String(+n.toPrecision(3));
}
