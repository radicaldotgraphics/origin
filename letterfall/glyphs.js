/* Letterfall — glyph outlines to physics shapes.
   A glyph's outline (opentype.js path commands, y down) is flattened to
   polygons; holes are dropped (an O lands like a disc), and each outer
   contour is cut into small convex pieces the physics engine can collide. */

const decomp = globalThis.decomp;

/** Flatten path commands into closed contours of [x, y] points. */
export function flatten(commands, size, coarse = 1) {
    const contours = [];
    let cur = null;
    let px = 0;
    let py = 0;
    // About one segment per 3% of the em: smooth enough to land on, cheap to collide.
    const step = Math.max(1, size * 0.06 * coarse);
    const segs = (len) => Math.min(12, Math.max(2, Math.ceil(len / step)));

    for (const c of commands) {
        if (c.type === 'M') {
            if (cur && cur.length > 2) contours.push(cur);
            cur = [[c.x, c.y]];
        } else if (c.type === 'L') {
            cur.push([c.x, c.y]);
        } else if (c.type === 'Q') {
            const n = segs(Math.hypot(c.x1 - px, c.y1 - py) + Math.hypot(c.x - c.x1, c.y - c.y1));
            for (let i = 1; i <= n; i++) {
                const t = i / n;
                const u = 1 - t;
                cur.push([u * u * px + 2 * u * t * c.x1 + t * t * c.x, u * u * py + 2 * u * t * c.y1 + t * t * c.y]);
            }
        } else if (c.type === 'C') {
            const n = segs(Math.hypot(c.x1 - px, c.y1 - py) + Math.hypot(c.x2 - c.x1, c.y2 - c.y1) + Math.hypot(c.x - c.x2, c.y - c.y2));
            for (let i = 1; i <= n; i++) {
                const t = i / n;
                const u = 1 - t;
                cur.push([
                    u * u * u * px + 3 * u * u * t * c.x1 + 3 * u * t * t * c.x2 + t * t * t * c.x,
                    u * u * u * py + 3 * u * u * t * c.y1 + 3 * u * t * t * c.y2 + t * t * t * c.y,
                ]);
            }
        } else if (c.type === 'Z') {
            if (cur && cur.length > 2) contours.push(cur);
            cur = null;
        }
        if (c.x !== undefined) { px = c.x; py = c.y; }
    }
    if (cur && cur.length > 2) contours.push(cur);
    return contours.map(dedupe).filter((p) => p.length > 2);
}

/** Drop repeated points, including a closing point equal to the first. */
function dedupe(poly) {
    const out = [];
    for (const p of poly) {
        const q = out[out.length - 1];
        if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-6) out.push(p);
    }
    while (out.length > 1) {
        const a = out[0];
        const b = out[out.length - 1];
        if (Math.hypot(a[0] - b[0], a[1] - b[1]) > 1e-6) break;
        out.pop();
    }
    return out;
}

export function area(poly) {
    let a = 0;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        a += (poly[j][0] - poly[i][0]) * (poly[j][1] + poly[i][1]);
    }
    return a / 2;
}

function inside(pt, poly) {
    let hit = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const [xi, yi] = poly[i];
        const [xj, yj] = poly[j];
        if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) hit = !hit;
    }
    return hit;
}

/** Ramer–Douglas–Peucker on a closed ring. */
function simplify(poly, tol) {
    if (poly.length < 5) return poly;
    // Split the ring at its two most distant points and simplify each half.
    let far = 0;
    let best = -1;
    for (let i = 1; i < poly.length; i++) {
        const d = (poly[i][0] - poly[0][0]) ** 2 + (poly[i][1] - poly[0][1]) ** 2;
        if (d > best) { best = d; far = i; }
    }
    const a = rdp(poly.slice(0, far + 1), tol);
    const b = rdp(poly.slice(far).concat([poly[0]]), tol);
    return a.slice(0, -1).concat(b.slice(0, -1));
}

function rdp(pts, tol) {
    if (pts.length < 3) return pts;
    const [x1, y1] = pts[0];
    const [x2, y2] = pts[pts.length - 1];
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1e-9;
    let idx = 0;
    let max = 0;
    for (let i = 1; i < pts.length - 1; i++) {
        const d = Math.abs(dy * pts[i][0] - dx * pts[i][1] + x2 * y1 - y2 * x1) / len;
        if (d > max) { max = d; idx = i; }
    }
    if (max <= tol) return [pts[0], pts[pts.length - 1]];
    const l = rdp(pts.slice(0, idx + 1), tol);
    const r = rdp(pts.slice(idx), tol);
    return l.slice(0, -1).concat(r);
}

/** Monotone-chain convex hull. */
export function hull(points) {
    const p = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    if (p.length < 3) return p;
    const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lower = [];
    for (const q of p) {
        while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop();
        lower.push(q);
    }
    const upper = [];
    for (let i = p.length - 1; i >= 0; i--) {
        const q = p[i];
        while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop();
        upper.push(q);
    }
    return lower.slice(0, -1).concat(upper.slice(0, -1));
}

/** Split a convex polygon into fans of at most `max` vertices (Rapier hulls take any number; this only guards extremes). */
function capVertices(poly, max = 32) {
    if (poly.length <= max) return [poly];
    const out = [];
    let start = 1;
    while (start < poly.length - 1) {
        const end = Math.min(start + max - 2, poly.length - 1);
        out.push([poly[0], ...poly.slice(start, end + 1)]);
        start = end;
    }
    return out;
}

/**
 * Convex pieces for one glyph outline, in the outline's own coordinates.
 * `size` is the font size the outline was drawn at; tolerances follow it.
 * `coarse` loosens them for long texts, where piece count is the cost.
 */
export function convexPieces(commands, size, coarse = 1) {
    const contours = flatten(commands, size, coarse);
    const minArea = (size * 0.012) ** 2;
    const outers = contours.filter((c, i) => {
        if (Math.abs(area(c)) < minArea) return false;
        // A contour inside an odd number of others is a hole.
        let depth = 0;
        contours.forEach((o, j) => { if (j !== i && inside(c[0], o)) depth++; });
        return depth % 2 === 0;
    });

    const pieces = [];
    const tol = size * 0.014 * coarse;
    for (const raw of outers) {
        let poly = simplify(raw, tol).map((p) => [p[0], p[1]]);
        if (poly.length < 3) continue;
        let parts = null;
        if (decomp) {
            try {
                decomp.makeCCW(poly);
                decomp.removeCollinearPoints(poly, 0.02);
                if (poly.length >= 3) {
                    parts = decomp.isSimple(poly) ? decomp.quickDecomp(poly) : null;
                }
            } catch { parts = null; }
        }
        if (!parts || !parts.length) parts = [hull(poly)];
        for (const part of parts) {
            for (const piece of capVertices(hull(part))) {
                if (piece.length >= 3 && Math.abs(area(piece)) > minArea * 0.25) pieces.push(piece);
            }
        }
    }
    // Nothing usable (a hairline glyph): fall back to the hull of everything.
    if (!pieces.length && contours.length) {
        const h = hull(contours.flat());
        if (h.length >= 3 && Math.abs(area(h)) > 1e-3) pieces.push(...capVertices(h));
    }
    return pieces;
}

/** One convex hull per glyph: the cheap shape for very long texts. */
export function hullPieces(commands, size) {
    const pts = flatten(commands, size, 2).flat();
    const h = hull(pts);
    return h.length >= 3 && Math.abs(area(h)) > 1e-3 ? capVertices(h) : [];
}

/** Collision area of a set of pieces. */
export const piecesArea = (pieces) => pieces.reduce((a, p) => a + Math.abs(area(p)), 0);
