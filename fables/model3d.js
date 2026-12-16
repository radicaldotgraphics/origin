/* A 3D character for the 2D stage: Chapter II's boy, wolf and sheep (CC0
   Meshy models, simplified to 20–30k triangles, 1K WebP textures, meshopt).
   Each model renders offscreen with three.js into its own canvas, which the
   page draws at the character's plane, as the fox does in Chapter I. None is
   rigged, so each moves as a whole: breathing, a turn toward the pointer, a
   lean, a little bob. The light comes from the backdrop (sampled by the page),
   with the same warm-key / cool-rim sheen as the fox.

   Chapter IV's ant and grasshopper are rigged the same way, with feelers (their
   antennae) and the 'insect' habit; Chapter II's ram too, a pose per flock member.

   createModel(url, { follow, breath, bob, hover }) → { ready(), box, render(t, o) }
   Units: height 1, feet at y = 0; `box` is the area the render covers. */

let THREE = null, Loader = null;

async function three() {
    if (THREE) return;
    THREE = await import('three');
    const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
    // the models are meshopt-compressed (gltf-transform meshopt), so the loader needs the decoder
    const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js');
    Loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
}

// rim sheen: edges pick up the warm key on the lit side and the backdrop's
// cool fill on the other (the fox's reflective layer). Where the model is
// metal (only the jay's blue wing patch), it also gets the fox's glitter:
// specks that each catch the light on their own beat, when facing us.
// uGlowOnly renders just the light-giving parts (emission, metal sheen,
// glitter) on black, which render() blurs into a bloom.
function sheen(mat, U) {
    mat.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, U);
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', `#include <common>
                varying vec3 vMdP;`)
            .replace('#include <begin_vertex>', `#include <begin_vertex>
                vMdP = position;`);
        mat.userData.rig?.(sh);
        sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', `#include <common>
                uniform float uSheen, uTime, uCell, uGlowOnly, uGlitter, uUnlit, uUnlitGain;
                uniform vec3 uSheenKey, uSheenRim;
                varying vec3 vMdP;
                float mdHash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }`)
            .replace('#include <opaque_fragment>', `
                vec3 mdN = normalize(normal);
                float mdFr = pow(1. - clamp(abs(dot(mdN, normalize(-vViewPosition))), 0., 1.), 2.6);
                vec3 mdSheen = mix(uSheenRim, uSheenKey, smoothstep(-0.5, 0.5, mdN.x * 0.8 + mdN.y * 0.4));
                // metal only (the jay's blue): a glassy reflection tinted by its own
                // colour, brightest at the edges, with a faint white glint; 0 wherever metalness is
                vec3 mdMetal = (diffuseColor.rgb * 1.3 + mdSheen * 0.08) * metalnessFactor * (mdFr * 1.3 + 0.12) * uSheen;
                // glitter, as on the fox: a speck per cell, about one cell in six on the metal
                vec3 mdCellP = vMdP * uCell;
                float mdR = mdHash(floor(mdCellP));
                float mdTw = pow(max(0., sin(uTime * (1.5 + mdR * 2.5) + mdR * 60.)), 6.);
                float mdFace = smoothstep(0.05, 0.5, abs(dot(mdN, vec3(0., 0., 1.))));
                float mdDot = 1. - smoothstep(0.05, 0.42, length(fract(mdCellP) - 0.5));
                vec3 mdGlit = mix(vec3(1.), diffuseColor.rgb, 0.25) * step(0.7, mdR) * mdTw * mdFace * mdDot
                            * smoothstep(0.2, 0.6, metalnessFactor) * 7. * uGlitter;
                if (uGlowOnly > 0.5) {
                    outgoingLight = totalEmissiveRadiance * 0.55 + mdMetal * 0.4 + mdGlit * 1.6;
                } else {
                    outgoingLight += mdSheen * (mdFr * 0.4 + 0.02) * uSheen + mdMetal + mdGlit;
                    // unlit: part of the colour shown as painted, so the lights tint and shade it less
                    outgoingLight = mix(outgoingLight, diffuseColor.rgb * uUnlitGain, uUnlit);
                }
                #include <opaque_fragment>
                // glow pass: alpha follows brightness, so dark is clear and the blur
                // can't smear a shadow (after opaque_fragment, which forces alpha to 1)
                if (uGlowOnly > 0.5) gl_FragColor.a = clamp(max(gl_FragColor.r, max(gl_FragColor.g, gl_FragColor.b)), 0., 1.);`);
    };
    mat.needsUpdate = true;
}

// Bloom: the glow-only render, shrunk twice (each shrink a blur) and added
// back over the model, a tight halo and a wide one.
function makeBloom() {
    const out = document.createElement('canvas'), a = document.createElement('canvas'), b = document.createElement('canvas');
    const o = out.getContext('2d'), ga = a.getContext('2d'), gb = b.getContext('2d');
    const blur = 'filter' in o;
    // grab() takes the glow-only render (before the main render reuses the canvas)
    const grab = (glow) => {
        const w = glow.width, h = glow.height;
        if (out.width !== w || out.height !== h) {
            out.width = w; out.height = h;
            a.width = Math.max(8, w >> 2); a.height = Math.max(8, h >> 2);
            b.width = Math.max(4, w >> 4); b.height = Math.max(4, h >> 4);
        }
        ga.clearRect(0, 0, a.width, a.height);
        if (blur) ga.filter = 'blur(1.5px)';
        ga.drawImage(glow, 0, 0, a.width, a.height);
        gb.clearRect(0, 0, b.width, b.height);
        if (blur) gb.filter = 'blur(1px)';
        gb.drawImage(a, 0, 0, b.width, b.height);
    };
    const compose = (main, amt) => {
        const w = out.width, h = out.height;
        o.clearRect(0, 0, w, h);
        o.globalCompositeOperation = 'source-over'; o.globalAlpha = 1;
        o.drawImage(main, 0, 0);
        o.globalCompositeOperation = 'lighter';
        o.globalAlpha = Math.min(1, 0.6 * amt); o.drawImage(a, 0, 0, w, h);
        o.globalAlpha = Math.min(1, 0.55 * amt); o.drawImage(b, 0, 0, w, h);
        o.globalAlpha = 1; o.globalCompositeOperation = 'source-over';
        return out;
    };
    return { grab, compose };
}

// ── The branch: the jay's log grown out into a limb ─────────────────────────
// spec (in the model's own units: height 1, feet at y = 0, centred):
//   axis [x, z] the log's direction, centre [x, y, z] a point on its centre
//   line, ends [back, front] how far the log runs along the axis from there,
//   r its radius. Bark covers the log and grows out of the front end, crooked
//   and knotted, toward a trunk far off the page, with twigs off it; a short
//   twig crooks out of the back. Its colours are the painted trees' (o.bark,
//   per scene), shaded by hand rather than lit, so they match the painting.

let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
/** A smooth wobble: a few sines at seeded phases, roughly −1..1. */
function wobble(n = 3) {
    const w = Array.from({ length: n }, (_, k) => [1.3 + k * 1.9 + rnd(), rnd() * 6.3, 1 / (k + 1)]);
    const sum = w.reduce((a, q) => a + q[2], 0);
    return (t) => w.reduce((a, [f, p, m]) => a + Math.sin(t * f + p) * m, 0) / sum;
}

/** A tube along path(t), radius(t, angle), for t from t0 to t1 (denser near t0 if dense).
    Vertex colours carry its shading: lit from above, dark underneath. */
function tube(path, radius, t0, t1, steps, seg, vPerUnit, dense = true) {
    const pos = [], uv = [], col = [], idx = [];
    const up = new THREE.Vector3(0, 1, 0), T = new THREE.Vector3(), S = new THREE.Vector3(), N = new THREE.Vector3();
    let along = 0, prev = null;
    for (let i = 0; i <= steps; i++) {
        const t = t0 + (t1 - t0) * (dense ? (i / steps) ** 2 : i / steps);
        const P = new THREE.Vector3(...path(t));
        T.subVectors(new THREE.Vector3(...path(t + (t1 > t0 ? 1e-3 : -1e-3))), P).normalize();
        S.crossVectors(T, up).normalize(); N.crossVectors(S, T).normalize();
        if (prev) along += P.distanceTo(prev);
        prev = P;
        for (let j = 0; j <= seg; j++) {
            const a = j / seg * Math.PI * 2, r = radius(t, a);
            const nx = N.x * Math.cos(a) + S.x * Math.sin(a), ny = N.y * Math.cos(a) + S.y * Math.sin(a), nz = N.z * Math.cos(a) + S.z * Math.sin(a);
            pos.push(P.x + nx * r, P.y + ny * r, P.z + nz * r);
            uv.push(j / seg, along * vPerUnit);
            // top lit (the painted branches catch the light along their upper edge), underside in shadow
            const sh = 0.42 + 0.5 * Math.max(0, ny) ** 0.7 + 0.18 * Math.max(0, nz) - 0.12 * Math.max(0, -ny);
            col.push(sh, sh, sh);
        }
        if (i) for (let j = 0; j < seg; j++) {
            const a = (i - 1) * (seg + 1) + j, b = a + seg + 1;
            if (t1 > t0) idx.push(a, a + 1, b, b, a + 1, b + 1); else idx.push(a, b, a + 1, b, b + 1, a + 1);
        }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    return g;
}

/** Painted bark in a scene's tree colours (dark, mid, light; 0–255): deep
    furrows and ridges along the grain, lighter where they catch the light. */
const BARKS = new Map();
function barkTexture(cols) {
    const key = JSON.stringify(cols);
    if (BARKS.has(key)) return BARKS.get(key);
    const [dark, mid, lite] = cols;
    const w = 256, h = 1024, cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const g = cv.getContext('2d');
    g.fillStyle = `rgb(${mid})`;
    g.fillRect(0, 0, w, h);
    let sd = 11;
    const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    const stroke = (c, a, lw, x, y, len, wig) => {
        g.strokeStyle = `rgba(${c},${a})`; g.lineWidth = lw; g.lineCap = 'round';
        for (const [ox, oy] of [[0, 0], [w, 0], [-w, 0], [0, -h], [w, -h], [-w, -h]]) {   // wrap both ways: no seams
            g.beginPath();
            for (let q = 0; q <= 16; q++) {
                const yy = y + len * q / 16, xx = x + Math.sin(yy * 0.02 + x) * wig + Math.sin(yy * 0.07 + y) * wig * 0.3;
                q ? g.lineTo(xx + ox, yy + oy) : g.moveTo(xx + ox, yy + oy);
            }
            g.stroke();
        }
    };
    for (let k = 0; k < 260; k++) stroke(dark, (0.35 + r() * 0.5).toFixed(2), 2 + r() * 7, r() * w, r() * h, 80 + r() * 600, 3 + r() * 6);   // furrows
    for (let k = 0; k < 220; k++) stroke(lite, (0.15 + r() * 0.45).toFixed(2), 1 + r() * 3, r() * w, r() * h, 40 + r() * 300, 2 + r() * 4);   // ridges
    for (let k = 0; k < 40; k++) {     // knots
        const x = r() * w, y = r() * h, rr = 3 + r() * 9;
        g.fillStyle = `rgba(${dark},0.7)`; g.beginPath(); g.ellipse(x, y, rr * 0.7, rr * 1.6, 0, 0, Math.PI * 2); g.fill();
        g.strokeStyle = `rgba(${lite},0.4)`; g.lineWidth = 1.5; g.stroke();
    }
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
    BARKS.set(key, t);
    return t;
}
const DEFAULT_BARK = [[40, 34, 30], [78, 64, 52], [140, 110, 80]];

function makeBranch(spec, both = false) {
    const { axis: [ux, uz], centre: [cx, cy, cz], ends: [back, front], r } = spec;
    seed = 7;
    // both: the limb runs on behind him too, off the frame both ways, instead of thinning to a point
    const out = (t) => Math.max(0, t - front, both ? back - t : 0);
    const mat = new THREE.MeshBasicMaterial({ map: barkTexture(DEFAULT_BARK), vertexColors: true });
    const vPer = 1 / (6 * Math.PI * r);
    const px = -uz, pz = ux;            // across the branch, level
    const wy = wobble(4), wz = wobble(3), wr = wobble(5), wa = wobble(3);
    const knots = Array.from({ length: 9 }, () => [front + 0.3 + rnd() * 6, 0.05 + rnd() * 0.12, 0.08 + rnd() * 0.2]);
    if (both) knots.push(...Array.from({ length: 6 }, () => [back - 0.3 - rnd() * 5, 0.05 + rnd() * 0.12, 0.08 + rnd() * 0.2]));
    // the limb: over the log, then out toward the trunk, crooking up and down and thickening
    const lift = (t) => { const d = out(t); return d * 0.035 + wy(t * 0.9) * Math.min(1, d * 0.6) * 0.16; };
    const side = (t) => { const d = out(t); return wz(t * 0.7) * Math.min(1, d * 0.5) * 0.2; };
    const limbAt = (t) => [cx + ux * t + px * side(t), cy + lift(t), cz + uz * t + pz * side(t)];
    const limbR = (t, a) => {
        const d = out(t);
        let k = 1 + 0.08 * d + 0.06 * wr(t * 3);
        for (const [kt, kr, kw] of knots) k += kr * Math.exp(-(((t - kt) / kw) ** 2)) * (0.6 + 0.4 * Math.cos(a - kt * 3));
        return r * 1.1 * k * (1 + 0.07 * Math.sin(a * 3 + t * 2) + 0.05 * wa(a * 2 + t));   // never quite round
    };
    const parts = [tube(limbAt, limbR, both ? back - 12 : back + 0.06, front + 14, both ? 260 : 160, 28, vPer)];
    // the back: crooking up and thinning to a point
    if (!both) {
    const backAt = (t) => { const k = Math.max(0, back + 0.06 - t); return [cx + ux * t + px * wz(t * 4) * k * 0.15, cy + 0.32 * k * k + wy(t * 5) * k * 0.08, cz + uz * t + pz * wz(t * 4) * k * 0.15]; };
    parts.push(tube(backAt, (t, a) => r * 1.1 * Math.max(0.1, 1 - 1.5 * Math.max(0, back + 0.06 - t)) * (1 + 0.08 * Math.sin(a * 3 + t * 5)),
        back + 0.08, back - 0.6, 36, 18, vPer));
    }
    // twigs off the limb: thin, crooked, mostly reaching up and onward, kept below the frame's top
    const twig = (t0, ang, len, r0, depth) => {
        const P = limbAt(t0), dirU = Math.cos(ang), dirY = Math.sin(ang), tw = wobble(3), sideK = (rnd() - 0.5) * 0.6;
        const at = (s) => {
            const bend = s * s * 0.18 / len, wig = tw(s * 6) * s * 0.06;
            return [P[0] + ux * dirU * s + px * (sideK * s + wig), Math.min(1.25, P[1] + dirY * s + bend), P[2] + uz * dirU * s + pz * (sideK * s + wig)];
        };
        parts.push(tube(at, (s, a) => r0 * Math.max(0.08, 1 - s / len) * (1 + 0.1 * Math.sin(a * 3 + s * 9)), 0, len, 24, 10, vPer, false));
        return at;
    };
    const fork = (at, s0, ang, len, r0) => {
        const P = at(s0), dirU = Math.cos(ang), dirY = Math.sin(ang), tw = wobble(2);
        parts.push(tube((s) => [P[0] + ux * dirU * s + px * tw(s * 7) * s * 0.05, Math.min(1.25, P[1] + dirY * s), P[2] + uz * dirU * s],
            (s, a) => r0 * Math.max(0.08, 1 - s / len), 0, len, 14, 8, vPer, false));
    };
    for (const [d, ang, len] of [[0.75, 0.75, 0.7], [1.5, -0.45, 0.5], [2.1, 0.95, 0.95], [3.2, 0.55, 1.1], [4.1, -0.3, 0.6], [5.2, 0.8, 1.2], [6.8, 0.4, 1.3], [8.5, 0.9, 1.4]]) {
        const t0 = front + d, base = limbR(t0, 0) * 0.42;
        const at = twig(t0, ang, len, base, 0);
        if (len > 0.65) fork(at, len * (0.35 + rnd() * 0.3), ang + (rnd() < 0.5 ? 0.6 : -0.5), len * 0.45, base * 0.45);
    }
    // behind him, twigs reaching back the other way
    if (both) for (const [d, ang, len] of [[1.1, 0.8, 0.8], [2.4, -0.4, 0.5], [3.6, 0.6, 1.1], [5.5, 0.9, 1.2]]) {
        const t0 = back - d, base = limbR(t0, 0) * 0.42;
        const at = twig(t0, Math.PI - ang, len, base, 0);
        if (len > 0.65) fork(at, len * 0.45, Math.PI - ang - 0.5, len * 0.45, base * 0.45);
    }
    const group = new THREE.Group();
    for (const g of parts) { const m = new THREE.Mesh(g, mat); m.frustumCulled = false; group.add(m); }
    group.userData.setBark = (cols) => {
        const t = barkTexture(cols || DEFAULT_BARK);
        if (mat.map !== t) { mat.map = t; mat.needsUpdate = true; }
    };
    return group;
}

/** The branch from a modelled limb (spec.model: a loaded glTF scene; spec.fit:
    perch [x, y, z] the limb's centre where he sits, in the file's units, level
    the angle that levels it there, scale to the jay's units). It's laid along
    the log's axis with the perch on the log's centre, and lit like him, its
    own bark and normal map the same on every page (normal: the map's strength). */
function modelBranch(spec, src) {
    const { axis: [ux, uz], centre: [cx, cy, cz], fit: { perch: [ax, ay, az], level, scale, run } } = spec;
    // run [from, to]: past `from` (his units, ahead of him) the limb is drawn out so its cut
    // end lands `to` ahead, far off any screen, as if it carried on to a trunk out of frame
    let front = 0;
    src.updateMatrixWorld(true);
    src.traverse((o) => {
        if (!o.isMesh) return;
        const P = o.geometry.getAttribute('position'), w = new THREE.Vector3();
        for (let i = 0; i < P.count; i++) {
            w.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld);
            front = Math.max(front, ((w.x - ax) * Math.cos(level) - (w.y - ay) * Math.sin(level)) * scale);
        }
    });
    const [r0, r1] = run || [front, front];
    const m = front > r0 ? (r1 - r0) / (front - r0) : 1;
    const draw = (x) => (x > r0 ? r0 + (x - r0) * m : x);
    const px = -uz, pz = ux;
    const cl = Math.cos(level), sl = Math.sin(level);
    const pos = [], nor = [], uv = [], idx = [];
    let map = null, normalMap = null, back = 0;     // back: how far the limb runs on behind him, to its tip
    src.updateMatrixWorld(true);
    const v = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3();
    src.traverse((o) => {
        if (!o.isMesh) return;
        map = map || o.material.map; normalMap = normalMap || o.material.normalMap;
        const g = o.geometry, P = g.getAttribute('position'), N = g.getAttribute('normal'), T = g.getAttribute('uv');
        nm.getNormalMatrix(o.matrixWorld);
        const base = pos.length / 3;
        for (let i = 0; i < P.count; i++) {
            v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld);
            // level it about the perch, then scale: x runs along the log, y up, z across
            let x = v.x - ax, y = v.y - ay; const z = (v.z - az) * scale;
            [x, y] = [(x * cl - y * sl) * scale, (x * sl + y * cl) * scale];
            x = draw(x);
            pos.push(cx + ux * x + px * z, cy + y, cz + uz * x + pz * z);
            back = Math.max(back, -x);
            n.fromBufferAttribute(N, i).applyMatrix3(nm);
            // drawn out along the limb, its normals lean back toward square to it
            const nx = (n.x * cl - n.y * sl) / (x > r0 ? m : 1), ny = n.x * sl + n.y * cl, nz = n.z;
            const wx = ux * nx + px * nz, wz = uz * nx + pz * nz, len = Math.hypot(wx, ny, wz) || 1;
            nor.push(wx / len, ny / len, wz / len);
            uv.push(T.getX(i), T.getY(i));
        }
        const I = g.index;
        for (let k = 0; k < I.count; k++) idx.push(base + I.getX(k));
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setIndex(idx);
    g.computeBoundingBox();
    const k = spec.fit.normal ?? 2.5;
    // a matcap rather than the scene's lights, so the bark looks the same on every page:
    // warm light from above, dark underneath, the normal map carving the bark
    const mc = document.createElement('canvas'); mc.width = mc.height = 128;
    // a hard, high key light so the bark's normal map reads as deep ridges
    const x = mc.getContext('2d'), grad = x.createRadialGradient(56, 34, 2, 64, 64, 64);
    grad.addColorStop(0, '#fff6e6'); grad.addColorStop(0.3, '#d8c4a8'); grad.addColorStop(0.62, '#6e5c4c'); grad.addColorStop(0.88, '#2a211b'); grad.addColorStop(1, '#100c0a');
    x.fillStyle = grad; x.fillRect(0, 0, 128, 128);
    const matcap = new THREE.CanvasTexture(mc); matcap.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshMatcapMaterial({ map, normalMap, normalScale: new THREE.Vector2(k, k), matcap, side: THREE.DoubleSide });
    mat.color.setScalar(spec.fit.bright ?? 1);      // the bark texture is dark: lift it so the light can show the ridges
    const mesh = new THREE.Mesh(g, mat);
    mesh.frustumCulled = false;
    const group = new THREE.Group();
    group.add(mesh);
    group.userData.setBark = () => {};     // one bark everywhere
    group.userData.bbox = g.boundingBox;
    group.userData.back = back;
    return group;
}

/** The bone of that name under a model (glTF names may come through sanitised). */
function model3dBone(root, name) { let b = null; root.traverse((n) => { if (!b && n.isBone && n.name === name) b = n; }); return b; }

// ── The rig: a blink and a turn of the head ────────────────
// The model has no skeleton, so its vertices are moved in the shader, in the
// model's own units (height 1, feet at 0, facing +z). rig: eyes [[x,y,z]×2]
// and their radius, the neck (y0, y1, z0, z1: where the head's weight fades
// in) and the head's pivot. Optional: tail { pivot, cut: [a, b, c] (kept
// where a·x + b·z + c > 0), y (the tail lies below it), r: [r0, r1] (its
// weight grows with distance from the pivot) }, swung round the vertical;
// iris { r: [half-width, half-height], colour }, a painted-over eyeball that
// looks toward the pointer, as the fox's does.
// Each model opts in to its own character; nothing here is shared by default:
//   habit: 'bird' (quick snaps of the head, now and then a double blink: the jay)
//        | 'mammal' (a slow drifting head, slow single blinks: the wolf)
//        | 'person' (looks left, then right, holding each, and blinks: the boy on watch)
//        | 'insect' (small quick twitches of the head, cartoon blinks, now and then twice: Chapter IV)
//   scowl: n  brows pressed into an angry V (the wolf; compiled out when absent)
//   feelers: [{ root, lo: [x, y, z], hi: [x, y, z], r: [r0, r1], amp: [yaw, pitch], speed }]
//        up to four antennae: what lies inside lo..hi bends round root, more the further
//        it is from it (weight grows from r0 to r1), so each sways like a whip, not a stick;
//        they idle on their own beats, flick now and then and lean toward the pointer
//        (compiled out when absent). jaw: true makes one a mandible instead: still, until
//        at random it opens (by amp) and snaps shut, now and then twice
//   notHead: [{ lo, hi }] boxes kept out of the head's turn (a leg that reaches up beside it)
function rigShader(sh, U, rig) {
    Object.assign(sh.uniforms, U);
    const fl = (a) => a.map((k) => (+k).toFixed(4));
    if (rig.notHead) rig = { ...rig, notHead: rig.notHead.map((b) => ({ lo: fl(b.lo), hi: fl(b.hi) })) };
    const head = `
        uniform mat4 uToN, uFromN;
        uniform vec3 uHeadRot, uEyeA, uEyeB, uHeadPivot;
        uniform float uBlink, uEyeR;
        uniform vec4 uNeck;
        uniform vec2 uFeel[4];
        mat3 rdRot(vec3 a) {     // yaw, roll, pitch
            float cy = cos(a.x), sy = sin(a.x), cz = cos(a.y), sz = sin(a.y), cx = cos(a.z), sx = sin(a.z);
            return mat3(cy, 0., -sy, 0., 1., 0., sy, 0., cy) * mat3(cz, sz, 0., -sz, cz, 0., 0., 0., 1.) * mat3(1., 0., 0., 0., cx, sx, 0., -sx, cx);
        }
        float rdHead(vec3 p) {
            float w = smoothstep(uNeck.x, uNeck.y, p.y) * smoothstep(uNeck.z, uNeck.w, p.z);${(rig.notHead || []).map((b) => `
            { vec3 i = smoothstep(vec3(${b.lo.join(', ')}) - 0.02, vec3(${b.lo.join(', ')}) + 0.02, p) * (1. - smoothstep(vec3(${b.hi.join(', ')}) - 0.02, vec3(${b.hi.join(', ')}) + 0.02, p));
              w *= 1. - i.x * i.y * i.z; }`).join('')}
            return w;
        }
        uniform float uTail;
        uniform vec3 uTailPivot, uTailCut;
        uniform vec3 uTailY;     // below y, r0, r1
        varying vec3 vRdN;
        float rdTail(vec3 p) {
            return (1. - smoothstep(uTailY.x - 0.03, uTailY.x + 0.03, p.y))
                 * smoothstep(-0.03, 0.03, uTailCut.x * p.x + uTailCut.y * p.z + uTailCut.z)
                 * smoothstep(uTailY.y, uTailY.z, length(p.xz - uTailPivot.xz));
        }
        mat3 rdYaw(float a) { float c = cos(a), s = sin(a); return mat3(c, 0., -s, 0., 1., 0., s, 0., c); }`;
    sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\n' + head)
        .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
            { vec3 pN = (uToN * vec4(position, 1.)).xyz;
              objectNormal = normalize(mix(objectNormal, rdRot(uHeadRot) * objectNormal, rdHead(pN))); }`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
            { vec3 p = (uToN * vec4(transformed, 1.)).xyz;
              vRdN = p;
              // the tail sways round its root
              float tw = rdTail(p) * step(0.0001, abs(uTail) + uTailY.z);
              if (tw > 0.) p = mix(p, uTailPivot + rdYaw(uTail) * (p - uTailPivot), tw);
              // the blink: each eye squeezed shut toward its middle
              for (int e = 0; e < 2; e++) {
                  vec3 E = e == 0 ? uEyeA : uEyeB;
                  float w = 1. - smoothstep(uEyeR, uEyeR * 1.9, length(p - E));
                  p.y = mix(p.y, E.y + (p.y - E.y) * 0.06, w * uBlink * ${(rig.squeeze ?? 1).toFixed(3)});
              }
${rig?.feelers ? rig.feelers.map((f, i) => {
        const v = (a) => `vec3(${a.map((k) => k.toFixed(4)).join(', ')})`;
        return `
              // feeler ${i}: bends round its root, more toward its tip
              { vec3 R = ${v(f.root)}, lo = ${v(f.lo)}, hi = ${v(f.hi)}, d = p - R;
                vec3 inB = smoothstep(lo - 0.015, lo + 0.015, p) * (1. - smoothstep(hi - 0.015, hi + 0.015, p));
                float w = inB.x * inB.y * inB.z * smoothstep(${f.r[0].toFixed(4)}, ${f.r[1].toFixed(4)}, length(d));
                if (w > 0.) p = mix(p, R + rdRot(vec3(uFeel[${i}].x, 0., uFeel[${i}].y)) * d, w); }`;
    }).join('') : ''}
${rig?.scowl ? `
              // the scowl: each upper lid and brow pressed down toward the eye, hardest at the
              // inner corner, so the eyes slant into a V (squeezed, never folded, so no tearing)
              { vec3 M = (uEyeA + uEyeB) * 0.5;
                for (int e = 0; e < 2; e++) {
                    vec3 E = e == 0 ? uEyeA : uEyeB, d = p - E;
                    float inner = clamp(0.5 + d.x * sign(M.x - E.x) / (uEyeR * 3.), 0., 1.);
                    // the whole eye tilts, its inner corner dropping toward the nose
                    float wt = 1. - smoothstep(uEyeR * 1.6, uEyeR * 4.5, length(d));
                    p.y -= ${(rig.scowl * 1.5).toFixed(3)} * uEyeR * (inner - 0.35) * wt;
                    d = p - E;
                    if (d.y <= 0.) continue;
                    // and the upper lid and brow press down onto it
                    float w = 1. - smoothstep(uEyeR * 1.4, uEyeR * 5., length(d));
                    p.y = E.y + d.y * (1. - ${Math.min(0.85, rig.scowl).toFixed(3)} * mix(0.3, 1., inner) * w);
                } }` : ''}
              // the head turns on the neck
              p = mix(p, uHeadPivot + rdRot(uHeadRot) * (p - uHeadPivot), rdHead(p));
              transformed = (uFromN * vec4(p, 1.)).xyz; }`);
    if (!rig?.iris) return;
    // the eyeball: inside each eye the painted eye gives way to an iris and pupil
    // that slide with uGaze; the lid's shadow and the catchlight stay put
    const [ir, ic] = [rig.iris.r, rig.iris.colour.map((v) => v.toFixed(3)).join(', ')];
    // iris.sclera [r, g, b]: a white around a smaller iris (iris.size, a fraction of the eye), as a person's eye
    const sc = rig.iris.sclera, size = (rig.iris.size ?? 1).toFixed(3);
    // iris.lid: painted lids that close over the eye on a blink, for a person (needs the colour map)
    const lid = rig.iris.lid && U.uLidUvA;
    // iris.recess: 0..1, how deep the eye sits in its socket (a shadow round its rim)
    // iris.shrink: draws the eye smaller than the painted one, filling the gap with skin (needs lid)
    const shrink = lid ? (rig.iris.shrink ?? 1) : 1;
    const rec = rig.iris.recess ? Math.min(0.95, rig.iris.recess).toFixed(3) : null;
    sh.fragmentShader = sh.fragmentShader
        .replace('#include <map_pars_fragment>', `#include <map_pars_fragment>
            uniform vec3 uEyeA, uEyeB;
            uniform vec2 uGaze, uLidUvA, uLidUvB;
            vec3 rdLidColour(vec2 uv) {
            #ifdef USE_MAP
                return diffuse * texture2D(map, uv).rgb;
            #else
                return diffuse;
            #endif
            }
            uniform float uBlink;
            varying vec3 vRdN;
            vec3 rdEyeBall(vec3 base, vec3 n, vec3 c, vec2 lidUv) {
                vec2 d = vec2((n.x - c.x) / ${(ir[0] * shrink).toFixed(5)}, (n.y - c.y) / ${(ir[1] * shrink).toFixed(5)});
                float near = 1. - smoothstep(0.04, 0.06, abs(n.z - c.z));
                float m = (1. - smoothstep(0.82, 1.0, length(d))) * near;
${lid ? `
                // the lids: skin from just above the eye, the upper lid sweeping down and the lower
                // rising a little, meeting below the middle; a dark line of lashes on the upper edge
                float upY = mix(1.35, -0.12, uBlink), loY = mix(-1.3, -0.12, uBlink);
                float cover = max(smoothstep(upY - 0.06, upY + 0.04, d.y), 1. - smoothstep(loY - 0.04, loY + 0.06, d.y));
                float lidM = (1. - smoothstep(1.0, 1.3, length(d * vec2(1., 0.8)))) * near * step(0.001, uBlink);
                vec3 lidC = rdLidColour(lidUv) * mix(0.78, 1., smoothstep(0., 0.9, d.y - upY));   // shaded toward its edge
                float lash = (1. - smoothstep(0., 0.16, abs(d.y - upY))) * smoothstep(0.05, 0.35, uBlink);` : ''}
${rec ? `
                // recessed: a socket shadow fixed to the eye, not the gaze: it darkens the white
                // toward its rim, deepest at the corners and under the brow, then eases out over
                // the skin around it, so the eyeball sits back in the face
                float rr = length(d * vec2(0.9, 1.)) + max(0., d.y) * 0.2;
                float sock = smoothstep(0.0, 0.9, rr) * (1. - 0.6 * smoothstep(0.95, 1.35, rr)) * (1. - smoothstep(1.35, 1.85, rr)) * near;
                sock = sock * (1.6 - 0.6 * sock);` : ''}
                if (m <= 0.${lid ? ' && lidM <= 0.' : ''}${rec ? ' && sock <= 0.' : ''}) return base;
                vec2 q = (d - uGaze * vec2(0.42, 0.3)) * vec2(1., 0.62);
                float r = length(q) / ${size};
                vec3 iris = vec3(${ic});
                vec3 eye = mix(iris, iris * 0.45, smoothstep(0.08, 0.6, r));
                eye = mix(eye, iris * 0.06, smoothstep(0.52, 0.68, r));
                eye = mix(eye, vec3(0.01, 0.006, 0.004), 1. - smoothstep(0.17, 0.23, r));
                ${sc ? `eye = mix(eye, vec3(${sc.map((v) => v.toFixed(3)).join(', ')}), smoothstep(0.64, 0.74, r));` : ''}
                eye *= mix(0.45, 1., smoothstep(0.95, 0.1, d.y));

                float cl = 1. - smoothstep(0.07, 0.13, length((d - vec2(0.28, 0.34)) * vec2(1., 0.62)));
                eye = mix(eye, vec3(1., 0.95, 0.85), cl * 0.9);
                vec3 o = mix(base, eye, m);
${shrink < 1 ? `                // the painted eye ran wider than this one: skin over the rest of it
                float fill = smoothstep(0.86, 1.02, length(d)) * (1. - smoothstep(${(1.05 / shrink).toFixed(3)}, ${(1.3 / shrink).toFixed(3)}, length(d * vec2(1., 0.85)))) * near;
                o = mix(o, rdLidColour(lidUv), fill);` : ''}
${lid ? `                o = mix(o, lidC, cover * lidM);
                o = mix(o, lidC * 0.3, lash * lidM * 0.85);` : ''}
${rec ? `                o *= 1. - ${rec} * sock${lid ? ' * (1. - 0.6 * cover * lidM)' : ''};   // a lid over it sits forward, less shadowed` : ''}
                return o;
            }`)
        .replace('#include <map_fragment>', `#include <map_fragment>
            diffuseColor.rgb = rdEyeBall(diffuseColor.rgb, vRdN, uEyeA, uLidUvA);
            diffuseColor.rgb = rdEyeBall(diffuseColor.rgb, vRdN, uEyeB, uLidUvB);`);
}

export function createModel(url, opt = {}) {
    // reflect: keep the model's own metalness map and give it something to
    // reflect (a soft studio room, tinted by the backdrop's light). The jay's
    // blue wing patch is the only metal, so only it really shines.
    const { follow = 0.25, breath = 0.008, bob = 0, hover = 0, sheenAmt = 1, reflect = false, envAmt = 0.18, branch = null, rig = null, grade = null, unlit = 0, anim = null, room = 1, moves = null, reach = null, skins = null, env: envSrc = null, span = false } = opt;
    // skins: { name: url } other colour textures for the same mesh, picked per draw (o.skin), so one
    // model can stand in for several people: one mesh, one rig, one set of clips
    // grade: [r, g, b] multiplied into the model's colour (warms a model the night lights turn blue)
    // unlit: 0..1, how far the colour shows as painted rather than as the scene's lights make it
    let readyAt = 0, ready = false, renderer, scene, camera, pivot, hemi, key, rim, lamp, U, w = 0, h = 0;
    let yaw = null, lean = 0, lit = false, litKey;
    let mixer = null, clip = null, lookBones = null, headBones = null;
    // moves: the model stands in a rest pose and now and then plays one part of a clip, picked at
    // random from the current set, after a random wait (see the moves option where it's read)
    const mv = moves && { set: moves.set || Object.keys(moves.sets)[0], acts: new Map(), rest: null, each: new Map(), hop: 0 };
    // (each instance keeps its own clock: what it is playing, when it next moves, its weights)
    const mvOf = (inst) => { let e = mv.each.get(inst); if (!e) mv.each.set(inst, e = { cur: null, last: null, nextAt: null, t: null, w: new Map() }); return e; };
    const skinMats = [], skinTex = {};      // the materials whose colour map a skin replaces, and the skins loaded so far
    let baseMap = null;
    const actions = new Map();      // name -> AnimationAction (setClip turns one on or off)
    // instances: one model drawn several times a frame (a flock), each with its own turn
    // and its own point in the clip (o.inst, o.phase); the mesh and textures are shared
    const yaws = new Map();
    let yaw0 = 0;           // the turn the first instance was last drawn at
    const emissive = [];        // materials with an emission map (the jay's blue)
    const mats = [];            // materials that get the reflection map
    let bloom = null;           // made on the first frame that needs one
    const box = { x0: -0.6, x1: 0.6, y0: -1.06, y1: 0.05 };
    let barkOf = null, branchOne = null, branchBoth = null;
    // a branch's twigs reach above his head and below his feet: a taller box
    if (branch) { box.y0 = -1.32; box.y1 = 0.28; }
    // hover: it floats that far (in heights) off the ground, rising and falling, rocking a little
    if (hover) box.y0 -= hover * 1.1;
    let half = 0.6;             // the box's half-width for the model alone; a branch reaches further right

    (async () => {
        try {
            // preload.js holds the models back until the title screen's art is in (or Begin is clicked)
            await (window.__fablesModels || Promise.resolve());
            await three();
            const gltf = await Loader.loadAsync(url), model = gltf.scene;
            // a skinned mesh's vertices are in its skin's own (quantized) space: how that space sits in
            // the model as it is bound, read before any clip moves a bone (for the shader rig, below)
            let skinM = null;
            model.updateMatrixWorld(true);
            model.traverse((m) => { if (m.isSkinnedMesh && !skinM) skinM = new THREE.Matrix4().multiplyMatrices(m.skeleton.bones[0].matrixWorld, m.skeleton.boneInverses[0]); });
            // anim: play the model's own clips, looping: a name, true for the first, or a list of
            // names played together (the harvester's walk and arm, each on its own length)
            if (anim && gltf.animations.length) {
                const want = Array.isArray(anim) ? anim : [anim];
                const clips = want.map((n) => gltf.animations.find((c) => c.name === n)).filter(Boolean);
                if (!clips.length) clips.push(gltf.animations[0]);
                mixer = new THREE.AnimationMixer(model);
                for (const c of clips) actions.set(c.name, mixer.clipAction(c));
                for (const c of clips) actions.get(c.name).play();
                clip = clips.length === 1 ? clips[0] : null;
                mixer.setTime(0);
            }
            // moves: { rest: [clip, time], parts: { name: [clip, from, to] }, sets: { name: [parts] },
            //          gap: { set: [least, most] seconds between moves }, set: the one to start in }
            // Every action is held still (paused) and given its time and weight each frame: the rest
            // pose and one part at a time, cross-faded, so a part needn't start or end at the rest pose
            if (mv && gltf.animations.length) {
                mixer = new THREE.AnimationMixer(model);
                const find = (n) => gltf.animations.find((c) => c.name === n) || gltf.animations[0];
                const hold = (c) => { const a = mixer.clipAction(c); a.play(); a.paused = true; a.setEffectiveWeight(0); return a; };
                mv.rest = hold(find(moves.rest[0]).clone());
                mv.rest.time = moves.rest[1]; mv.rest.setEffectiveWeight(1);
                for (const [, [cn]] of Object.entries(moves.parts)) if (!mv.acts.has(cn)) mv.acts.set(cn, hold(find(cn)));
                mixer.update(0);
            }
            U = { uSheen: { value: sheenAmt }, uSheenKey: { value: new THREE.Color('#ffd49a') }, uSheenRim: { value: new THREE.Color('#7fc7c4') },
                  uTime: { value: 0 }, uCell: { value: 70 }, uGlowOnly: { value: 0 }, uGlitter: { value: 1 },
                  uUnlit: { value: unlit }, uUnlitGain: { value: 1.5 } };
            model.traverse((m) => {
                if (!m.isMesh) return;
                m.frustumCulled = false;
                if (!(reflect && m.material.metalnessMap)) m.material.metalness = 0;
                if (grade) m.material.color.multiply(new THREE.Color().setRGB(...grade));
                if (skins && m.material.map) { skinMats.push(m.material); baseMap = baseMap || m.material.map; }
                if (reflect) mats.push(m.material);
                if (m.material.emissiveMap) emissive.push(m.material);
                // glitter cells: 70 across the mesh's height, in its own (quantized) units
                m.geometry.computeBoundingBox();
                const gb = m.geometry.boundingBox;
                U.uCell.value = 70 / Math.max(1e-6, gb.max.y - gb.min.y);
                sheen(m.material, U);
            });
            // feet on the floor, height 1, centred over the origin
            // a rigged model is measured as it stands in its clip, not in its bind pose
            if (mixer) { model.updateMatrixWorld(true); model.traverse((m) => m.isSkinnedMesh && m.skeleton.update()); }
            const bb = new THREE.Box3().setFromObject(model, !!mixer);
            const s = bb.getSize(new THREE.Vector3()), c = bb.getCenter(new THREE.Vector3());
            // span: measure every clip right through, one at a time, so the render box holds the figure
            // wherever its clips take it (arms thrown up, a step to the side), not just as it stands
            let spanOf = null;
            if (span && mixer && actions.size) {
                let rx = 0, top = 0;
                const b2 = new THREE.Box3();
                for (const [, act] of actions) {
                    for (const [, o] of actions) o.setEffectiveWeight(o === act ? 1 : 0);
                    const dur = act.getClip().duration;
                    for (let k = 0; k <= 30; k++) {
                        mixer.setTime(dur * k / 30);
                        model.updateMatrixWorld(true); model.traverse((m) => m.isSkinnedMesh && m.skeleton.update());
                        b2.setFromObject(model, true);
                        rx = Math.max(rx, Math.hypot(Math.max(c.x - b2.min.x, b2.max.x - c.x), Math.max(c.z - b2.min.z, b2.max.z - c.z)));
                        top = Math.max(top, b2.max.y - bb.min.y);
                    }
                }
                for (const [, o] of actions) o.setEffectiveWeight(1);
                mixer.setTime(0);
                spanOf = { x: rx / s.y * 1.04, top: top / s.y + 0.06 };
            }
            // a modelled limb if there is one, otherwise the drawn one
            const limb = branch?.model ? (await Loader.loadAsync(branch.model)).scene : null;
            const branchMesh = branch && (limb ? modelBranch(branch, limb) : makeBranch(branch));
            if (branch) {
                // the bark replaces his stripped log: drop the log's triangles from the model
                model.position.set(-c.x, -bb.min.y, -c.z);
                const fitM = new THREE.Matrix4().makeScale(1 / s.y, 1 / s.y, 1 / s.y);
                model.updateMatrixWorld(true);
                const { axis: [ux, uz], centre: [lx, ly, lz], ends: [back, front], r: lr } = branch;
                const v = new THREE.Vector3();
                const inLog = (m, a, i) => {
                    v.fromBufferAttribute(a, i).applyMatrix4(m);
                    const dx = v.x - lx, dz = v.z - lz, along = dx * ux + dz * uz;
                    const ax = dx - along * ux, az = dz - along * uz, dy = v.y - ly;
                    const rad = Math.hypot(ax, az, dy);
                    // the toes curl over its top: up there, take only what's close to the wood
                    if (along > back - 0.1 && along < front + 0.1 && (rad < lr * 1.34 || (rad < lr * 1.6 && dy < lr * 0.45))) return true;
                    // branch.talons: his feet too, below that height and near the middle, so his legs
                    // run down into the bark and the limb hides where they end
                    const tl = branch.talons;
                    return !!tl && v.y < tl.y && Math.abs(along) < tl.along && Math.abs(-dx * uz + dz * ux) < tl.side;
                };
                model.traverse((o) => {
                    if (!o.isMesh || !o.geometry.index) return;
                    const m = fitM.clone().multiply(o.matrixWorld), a = o.geometry.getAttribute('position');
                    const src = o.geometry.index.array, keep = [];
                    for (let k = 0; k < src.length; k += 3)
                        if (!(inLog(m, a, src[k]) && inLog(m, a, src[k + 1]) && inLog(m, a, src[k + 2]))) keep.push(src[k], src[k + 1], src[k + 2]);
                    o.geometry.setIndex(keep);
                });
            }
            model.position.set(-c.x, -bb.min.y, -c.z);
            if (rig) {
                model.updateMatrixWorld(true);
                let mesh = null;
                model.traverse((o) => { if (o.isMesh && !mesh) mesh = o; });
                const toN = new THREE.Matrix4().makeScale(1 / s.y, 1 / s.y, 1 / s.y).multiply(mesh.isSkinnedMesh && skinM ? model.matrixWorld.clone().multiply(skinM) : mesh.matrixWorld);
                const R = {
                    uToN: { value: toN }, uFromN: { value: toN.clone().invert() },
                    uHeadRot: { value: new THREE.Vector3() }, uHeadPivot: { value: new THREE.Vector3(...rig.pivot) },
                    uEyeA: { value: new THREE.Vector3(...rig.eyes[0]) }, uEyeB: { value: new THREE.Vector3(...rig.eyes[1]) },
                    uEyeR: { value: rig.eyeR }, uBlink: { value: 0 },
                    uNeck: { value: new THREE.Vector4(...rig.neck) },
                    uTail: { value: 0 }, uTailPivot: { value: new THREE.Vector3(...(rig.tail?.pivot || [0, 0, 0])) },
                    uTailCut: { value: new THREE.Vector3(...(rig.tail?.cut || [0, 0, -1])) },
                    uTailY: { value: new THREE.Vector3(rig.tail?.y ?? -1, ...(rig.tail?.r || [0, 0])) },
                    uGaze: { value: new THREE.Vector2() },
                    uFeel: { value: [0, 1, 2, 3].map(() => new THREE.Vector2()) },
                };
                if (rig.iris?.lid) {
                    const a = mesh.geometry.getAttribute('position'), uv = mesh.geometry.getAttribute('uv'), v = new THREE.Vector3();
                    const above = (e) => {
                        const t = new THREE.Vector3(e[0], e[1] + rig.eyeR * 1.6, e[2]);
                        let best = Infinity, k = 0;
                        for (let i = 0; i < a.count; i++) {
                            const dd = v.fromBufferAttribute(a, i).applyMatrix4(toN).distanceToSquared(t);
                            if (dd < best) { best = dd; k = i; }
                        }
                        return new THREE.Vector2(uv.getX(k), uv.getY(k));
                    };
                    if (uv) { R.uLidUvA = { value: above(rig.eyes[0]) }; R.uLidUvB = { value: above(rig.eyes[1]) }; }
                }
                Object.assign(U, R);
                model.traverse((o) => { if (o.isMesh) o.material.userData.rig = (sh) => rigShader(sh, U, rig); });
            }
            const fit = new THREE.Group();
            fit.scale.setScalar(1 / s.y);
            fit.add(model);
            pivot = new THREE.Group();
            pivot.add(fit);
            if (branchMesh) {
                pivot.add(branchMesh);
                // the same limb running on behind him too, for screens where it should cross the whole frame
                // (a modelled limb already runs on behind him, thinning to its tip)
                branchBoth = limb ? branchMesh : makeBranch(branch, true); if (!limb) { branchBoth.visible = false; pivot.add(branchBoth); }
                // its twigs may reach further up or down than the drawn limb's
                if (limb) { const bb = branchMesh.userData.bbox; box.y0 = Math.min(box.y0, -Math.min(1.6, bb.max.y)); box.y1 = Math.max(box.y1, Math.min(0.6, -bb.min.y)); }
                barkOf = (c) => { branchMesh.userData.setBark(c); branchBoth.userData.setBark(c); };
                branchOne = branchMesh;
            }
            // the render box: wide enough for the model at any turn
            // room: more, for a model whose clips reach past its resting shape (the harvester's arm)
            const r = Math.hypot(s.x, s.z) / 2 / s.y * 1.04 * room;
            box.x0 = -r; box.x1 = r; half = r;
            if (room !== 1) box.y0 = -1.06 - (room - 1) * 0.6;
            // reach: how far its clips throw its arms, in heights: { x: to either side, top: above its feet }
            box.body = r;     // its width at rest, for keeping it in frame
            if (spanOf) { const rx = Math.max(r, spanOf.x); box.x0 = -rx; box.x1 = rx; half = rx; box.y0 = Math.min(box.y0, -spanOf.top); }
            if (reach) { const rx = Math.max(r, reach.x || 0); box.x0 = -rx; box.x1 = rx; half = rx; if (reach.top) box.y0 = -reach.top; }

            scene = new THREE.Scene();
            scene.add(pivot);
            hemi = new THREE.HemisphereLight('#bcd6d4', '#2a1d12', 1.1);
            key = new THREE.DirectionalLight('#ffd49a', 2.6);
            key.position.set(2, 2.5, 3);
            rim = new THREE.DirectionalLight('#7fc7c4', 1.6);
            rim.position.set(-2.5, 1, -2);
            // lamp: a warm light from something in the painting (a lantern), aimed per render
            lamp = new THREE.DirectionalLight('#ffa850', 0);
            scene.add(hemi, key, rim, lamp);
            camera = new THREE.OrthographicCamera(box.x0, box.x1, -box.y0, -box.y1, 0.1, 20);
            camera.position.set(0, 0, 5);

            renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
            renderer.outputColorSpace = THREE.SRGBColorSpace;
            renderer.toneMapping = THREE.ACESFilmicToneMapping;
            renderer.setClearColor(0x000000, 0);
            if (reflect) {
                const pm = new THREE.PMREMGenerator(renderer);
                // per material, not scene.environment: only a material's own
                // envMap honours envMapIntensity, so the body stays as lit
                // env: a 2:1 picture to reflect in place of the studio room (the story's own painting, wrapped right round)
                let env = null;
                if (envSrc) {
                    try {
                        const tx = await new THREE.TextureLoader().loadAsync(envSrc);
                        tx.mapping = THREE.EquirectangularReflectionMapping; tx.colorSpace = THREE.SRGBColorSpace;
                        env = pm.fromEquirectangular(tx).texture; tx.dispose();
                    } catch { /* falls back to the room */ }
                }
                if (!env) {
                    const { RoomEnvironment } = await import('three/addons/environments/RoomEnvironment.js');
                    env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
                }
                pm.dispose();
                for (const mat of mats) { mat.envMap = env; mat.envMapIntensity = envAmt; mat.needsUpdate = true; }
            }
            // the skins: loaded like the model's own map (a glTF texture isn't flipped)
            if (baseMap && skins) await Promise.all(Object.entries(skins).map(async ([name, src]) => {
                const tx = await new THREE.TextureLoader().loadAsync(src);
                tx.flipY = false; tx.colorSpace = THREE.SRGBColorSpace; tx.channel = baseMap.channel;
                tx.wrapS = baseMap.wrapS; tx.wrapT = baseMap.wrapT; tx.anisotropy = baseMap.anisotropy;
                skinTex[name] = tx;
            }));
            ready = true; readyAt = performance.now();
            // Its textures go to the graphics card, and its shaders are built, now, one in each idle
            // moment, not on the first frame it is drawn: there they held a scene change up.
            const early = new Set(Object.values(skinTex));
            scene.traverse((m) => { for (const mat of [].concat(m.material || [])) for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap', 'matcap']) if (mat[k]?.isTexture && mat[k].image) early.add(mat[k]); });
            const todo = [...early];
            const idle = window.requestIdleCallback ? (fn) => requestIdleCallback(fn, { timeout: 2000 }) : (fn) => setTimeout(fn, 250);
            const step = () => {
                const t = todo.shift();
                try { if (t) renderer.initTexture(t); else renderer.compile(scene, camera); } catch { /* drawn the usual way instead */ }
                if (t) idle(step);
            };
            idle(step);
        } catch (err) {
            console.warn('3D model unavailable:', url, err);
        }
    })();

    /** o: { face (yaw), px, py (eased pointer), pixels (height on screen), light, dim, main,
     *       glow (emission, 0 = off), bloom (halo strength), glitter (0 = off) } */
    function render(t, o) {
        let ph = Math.min(o.cap ?? (branch ? 1440 : 1024), Math.max(64, Math.round(o.pixels / 32) * 32));
        // with a branch, the box reaches right as far as o.reach (model units)
        // and, with o.behind, left as far as that too (the limb then runs on behind him)
        if (branch) {
            // a modelled limb always shows behind him, out to its tip
            const behind = o.behind || branchOne?.userData.back || 0;
            const x0 = behind ? -Math.max(half, Math.ceil(behind * 4) / 4) : -half;
            const x1 = Math.max(half, Math.ceil((o.reach ?? half) * 4) / 4);
            if (x1 !== box.x1 || x0 !== box.x0) { box.x0 = x0; box.x1 = x1; camera.left = x0; camera.right = x1; camera.updateProjectionMatrix(); }
            if (branchBoth && branchBoth !== branchOne) { branchBoth.visible = !!o.behind; branchOne.visible = !o.behind; }
        }
        // a long branch would pass 4096 px across: render it a little softer rather than cut it short
        ph = Math.min(ph, Math.floor(4096 * (box.y1 - box.y0) / (box.x1 - box.x0) / 32) * 32);
        const pw = Math.round(ph * (box.x1 - box.x0) / (box.y1 - box.y0));
        if (ph !== h || pw !== w) { renderer.setSize(pw, ph, false); w = pw; h = ph; }
        const face = o.face ?? 0, inst = o.inst ?? 0;
        // o.key (the scene it stands in): each scene keeps its own turn, so a new scene starts
        // it already facing its way there, not swinging round from where the last one left it
        const id = o.key == null ? inst : o.key + '|' + inst;
        yaw = yaws.get(id) ?? (o.key == null ? face : face + (o.main !== false ? (o.px || 0) * follow : 0));
        if (o.snap) yaw = face;      // o.snap: no easing round, it faces that way now (something flying past)
        else if (o.main !== false) {
            yaw += (face + o.px * follow - yaw) * 0.05;
            if (!inst) lean += (o.py * 0.04 - lean) * 0.05;
        }
        yaws.set(id, yaw);
        if (!inst) yaw0 = yaw;
        // (the mixer rewrites a bone only when its clip's value changes, so last frame's head turn is taken off first)
        if (headBones) for (const [bone] of headBones) if (bone.userData.clipQ) bone.quaternion.copy(bone.userData.clipQ);
        if (mv && mixer) stepMoves(t, inst, o);
        // o.clipTime: this frame's place in the clip, given by the scene (played once, or held), not the running clock
        else if (mixer) mixer.setTime(o.clipTime != null ? o.clipTime : clip ? (t + (o.phase || 0)) % clip.duration : t + (o.phase || 0));
        if (baseMap) { const tex = skinTex[o.skin] || baseMap; for (const mat of skinMats) if (mat.map !== tex) mat.map = tex; }
        // o.look (0..1): a standing figure looks about, slowly and each in its own time: the head
        // turns and tips, the neck and chest following a little (laid over the clip's own pose)
        if (o.look && mixer) {
            if (!lookBones) lookBones = [[/Head$/, 1], [/Neck$/, 0.5], [/Spine2$/, 0.25]].map(([re, k]) => { let b = null; pivot.traverse((n) => { if (!b && n.isBone && re.test(n.name)) b = n; }); return [b, k]; }).filter((e) => e[0]);
            const ph = t * 0.5 + (o.phase || 0) * 7 + inst * 3.1;
            // (two slow sines, pushed toward their ends so it reads as look, hold, look away)
            const w = Math.sin(ph) * 0.65 + Math.sin(ph * 0.61 + 1.7) * 0.35, turn = Math.sign(w) * Math.abs(w) ** 0.6 * 0.55 * o.look;
            const tip = Math.sin(ph * 0.83 + 0.6) * 0.09 * o.look;
            for (const [bone, k] of lookBones) { bone.rotateY(turn * k); bone.rotateX(tip * k); }
        }
        // o.bank: rolled about its own length (a flying thing dropping one wing, then the other)
        pivot.rotation.set(branch ? 0 : lean, yaw, branch ? 0 : Math.sin(t * 0.47) * 0.01 + (o.bank || 0));
        pivot.position.y = bob ? Math.abs(Math.sin(t * 1.7)) * bob : 0;
        if (hover) {
            const ph = t + (o.phase || 0);
            pivot.position.y = hover * (0.75 + 0.25 * Math.sin(ph * 1.3));
            pivot.rotation.x += Math.sin(ph * 0.9) * 0.025;
            pivot.rotation.z += Math.sin(ph * 1.1 + 1) * 0.03;
        }
        if (mv) pivot.position.y += mv.hop;
        pivot.scale.set(1, 1 + Math.sin(t * 1.6) * breath, 1);    // breathing
        if (o.light) {
            // a new scene (o.key) takes its light at once; within a scene the light eases
            const fresh = o.key != null && o.main !== false && o.key !== litKey;
            const k = lit && !fresh ? (o.main !== false ? 0.05 : 0) : 1;
            if (o.main !== false) litKey = o.key;
            const c = (v) => new THREE.Color().setRGB(v[0], v[1], v[2], THREE.SRGBColorSpace);
            hemi.color.lerp(c(o.light.sky), k); hemi.groundColor.lerp(c(o.light.ground), k);
            key.color.lerp(c(o.light.key), k); rim.color.lerp(c(o.light.rim), k);
            U.uSheenKey.value.lerp(c(o.light.key), k); U.uSheenRim.value.lerp(c(o.light.rim), k);
            lit = true;
        }
        key.intensity = 2.6 * (1 - (o.dim || 0) * 0.5);
        // o.lamp: { dir: [x, y, z] toward the light (y up, z toward us), colour: [r, g, b], power }
        if (o.lamp) {
            lamp.position.set(...o.lamp.dir);
            lamp.color.setRGB(...o.lamp.colour, THREE.SRGBColorSpace);
            lamp.intensity = o.lamp.power;
        } else lamp.intensity = 0;
        if (rig && U.uBlink && o.main !== false) animate(t, o);
        // rig.headBones: [[bone name, share]]: the head's turn is given to bones (each its share of it,
        // laid over the clip's pose) instead of bending the mesh, for a model with a skeleton
        if (rig?.headBones && mixer) {
            if (!headBones) headBones = rig.headBones.map(([n, k]) => [model3dBone(pivot, n), k]).filter((e) => e[0]);
            const [hy, hr, hp] = poseOf(o.inst ?? 0).head;
            for (const [bone, k] of headBones) { (bone.userData.clipQ ??= new THREE.Quaternion()).copy(bone.quaternion); bone.rotateY(hy * k); bone.rotateZ(hr * k); bone.rotateX(hp * k); }
        }
        if (barkOf) barkOf(o.bark);
        // glow: the emission's strength, gently breathing; o.glow overrides (0 = off)
        const glow = o.glow ?? 1;
        for (const mat of emissive) mat.emissiveIntensity = glow * (0.85 + 0.25 * Math.sin(t * 1.3));
        U.uTime.value = t;
        U.uGlitter.value = o.glitter ?? 1;
        // bloom (models with an emission map): render the glowing parts alone,
        // keep a blurred copy, then render the model and add the halo over it
        const amt = emissive.length ? (o.bloom ?? 1) * glow : 0;
        if (amt > 0) {
            bloom ??= makeBloom();
            U.uGlowOnly.value = 1;
            renderer.render(scene, camera);
            bloom.grab(renderer.domElement);
            U.uGlowOnly.value = 0;
            renderer.render(scene, camera);
            return bloom.compose(renderer.domElement, amt);
        }
        renderer.render(scene, camera);
        return renderer.domElement;
    }

    // the rig's habits, one per kind of animal (rig.habit): how often it blinks and how its head moves
    const HABITS = {
        bird: {
            nextBlink: () => 2.2 + Math.random() * 3.6, twice: () => Math.random() < 0.25,
            // quick turns and cocks of the head, in snaps, then held
            head(t, dt) {
                if (t >= A.headAt) {
                    const back = Math.random() < 0.3;
                    A.goal = back ? [0, 0, 0] : [-0.55 + Math.random() * 0.95, (Math.random() - 0.5) * 0.5, (Math.random() - 0.4) * 0.22];
                    A.headAt = t + 1.2 + Math.random() * 3.4;
                }
                return A.goal.map((g, k) => A.head[k] + (g - A.head[k]) * Math.min(1, dt * 11));
            },
        },
        person: {
            nextBlink: () => 2.5 + Math.random() * 3, twice: () => Math.random() < 0.1,
            // a lookout: he turns his head to one side, holds, then the other, easing each way
            head(t, dt, o) {
                if (t >= A.headAt) {
                    A.side = A.side === 1 ? -1 : 1;
                    A.goal = [A.side * (0.35 + Math.random() * 0.25), A.side * 0.04, (Math.random() - 0.5) * 0.1];
                    A.headAt = t + 2.2 + Math.random() * 2.5;
                }
                return A.goal.map((g, k) => A.head[k] + (g + (k === 0 ? (o.px || 0) * 0.15 : 0) - A.head[k]) * Math.min(1, dt * 2.4));
            },
        },
        mammal: {
            nextBlink: () => 4 + Math.random() * 3, twice: () => false,
            // the head drifts: it looks about, toward the pointer, tilting when curious
            head(t, dt, o) {
                // (o.headTurn: how far it turns, as a fraction; a model already turned well to one side
                // reads badly with its head turned as far again, into a flat profile)
                const k = o.headTurn ?? 1;
                const goal = [((o.px || 0) * 0.35 + Math.sin(t * 0.41) * 0.18) * k, Math.sin(t * 0.29) * 0.09 * k, Math.sin(t * 0.53) * 0.05 + (o.py || 0) * 0.08];
                return A.head.map((v, k) => v + (goal[k] - v) * Math.min(1, dt * 3));
            },
        },
        insect: {
            nextBlink: () => 2 + Math.random() * 3.5, twice: () => Math.random() < 0.35,
            // small, quick twitches of the head, held a moment, with a lean toward the pointer
            head(t, dt, o) {
                if (t >= A.headAt) {
                    const back = Math.random() < 0.35;
                    A.goal = back ? [0, 0, 0] : [(Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 0.2, (Math.random() - 0.45) * 0.16];
                    A.headAt = t + 0.7 + Math.random() * 2.2;
                }
                return A.goal.map((g, k) => A.head[k] + (g + (k === 0 ? (o.px || 0) * 0.18 : k === 2 ? (o.py || 0) * 0.08 : 0) - A.head[k]) * Math.min(1, dt * 9));
            },
        },
    };
    // (tortoise: everything slowly. The head swings toward the pointer and wanders, in no hurry;
    // the eyes close and open over most of a second)
    HABITS.tortoise = {
        nextBlink: () => 3.5 + Math.random() * 4.5, twice: () => false, blinkLen: 0.9,
        head(t, dt, o) {
            const k = o.headTurn ?? 1;
            const goal = [((o.px || 0) * 0.45 + Math.sin(t * 0.23) * 0.3 + Math.sin(t * 0.097 + 1) * 0.15) * k, Math.sin(t * 0.17) * 0.06 * k, Math.sin(t * 0.31) * 0.06 + (o.py || 0) * 0.1];
            return A.head.map((v, i) => v + (goal[i] - v) * Math.min(1, dt * 1.1));
        },
    };
    const habit = HABITS[rig?.habit ?? 'bird'];
    // feelers: each idles on its own beat (two sines), leans toward the pointer and now and
    // then flicks (a quick out-and-back), at its own random times
    const FEEL = (rig?.feelers || []).map((f, i) => ({ ph: i * 2.1 + Math.random(), flickAt: 1 + Math.random() * 3, flickT: -1, dir: 1 }));
    // the jaws, both together: shut, then at random a quick open and snap (now and then twice)
    const J = { at: 1.5 + Math.random() * 2, t: -1, n: 1, v: 0, last: -1 };
    function chomp(t, dt) {
        if (J.last === t) return J.v;
        J.last = t;
        if (t >= J.at && J.t < 0) { J.t = 0; J.n = Math.random() < 0.3 ? 2 : 1; J.hold = 0.05 + Math.random() * 0.35; J.at = t + 1.8 + Math.random() * 4.5; }
        if (J.t >= 0) {
            J.t += dt;
            const one = 0.2 + J.hold + 0.14, u = J.t % one, k = Math.floor(J.t / one);
            if (k >= J.n) { J.t = -1; J.v = 0; }
            else J.v = u < 0.2 ? Math.sin(u / 0.2 * Math.PI / 2) : u < 0.2 + J.hold ? 1 : Math.cos((u - 0.2 - J.hold) / 0.14 * Math.PI / 2);
        }
        return J.v;
    }
    function feel(t, dt, o) {
        (rig.feelers || []).forEach((f, i) => {
            const F = FEEL[i], sp = f.speed ?? 1;
            if (f.jaw) { U.uFeel.value[i].set(f.amp[0] * chomp(t, dt), f.amp[1] * chomp(t, 0)); return; }
            if (t >= F.flickAt) { F.flickT = 0; F.flickAt = t + 1.5 + Math.random() * 4; F.dir = Math.random() < 0.5 ? -1 : 1; }
            let fl = 0;
            if (F.flickT >= 0) { F.flickT += dt; const u = F.flickT / 0.35; if (u < 1) fl = Math.sin(u * Math.PI) * F.dir; else F.flickT = -1; }
            const yaw = f.amp[0] * (Math.sin(t * 1.3 * sp + F.ph) * 0.6 + Math.sin(t * 3.1 * sp + F.ph * 1.7) * 0.25 + fl * 0.9 + (o.px || 0) * 0.5);
            const pitch = f.amp[1] * (Math.sin(t * 1.1 * sp + F.ph * 0.7) * 0.6 + Math.sin(t * 2.7 * sp + F.ph) * 0.25 + fl * 0.6 - (o.py || 0) * 0.4);
            U.uFeel.value[i].set(yaw, pitch);
        });
    }
    // a pose per instance (o.inst), so each of a flock blinks and looks about on its own;
    // the habits read and write A, which animate() points at the instance being drawn
    const POSES = new Map();
    const poseOf = (i) => {
        if (!POSES.has(i)) POSES.set(i, { last: null, blinkAt: 2 + i * 1.3 + Math.random() * 1.5, blinkT: -1, twice: false, headAt: 1.5 + i * 0.7, head: [0, 0, 0], goal: [0, 0, 0] });
        return POSES.get(i);
    };
    let A = poseOf(0);
    function animate(t, o) {
        A = poseOf(o.inst ?? 0);
        // a flock's members drift on their own beats too (habits that follow the clock)
        t += (o.inst ? (o.phase || 0) * 7 + o.inst * 3.1 : 0);
        const dt = A.last === null ? 0 : Math.min(0.1, Math.max(0, t - A.last));
        A.last = t;
        if (A.hold) {      // a pose held still, for checking: [blink, [yaw, roll, pitch], tail, [gaze x, y], jaws open]
            U.uBlink.value = A.hold[0]; U.uHeadRot.value.set(...A.hold[1]);
            U.uTail.value = A.hold[2] || 0; U.uGaze.value.set(...(A.hold[3] || [0, 0]));
            // [4]: the jaws held open by this much (0..1)
            if (A.hold[4] != null) (rig.feelers || []).forEach((f, i) => f.jaw && U.uFeel.value[i].set(f.amp[0] * A.hold[4], f.amp[1] * A.hold[4]));
            return;
        }
        // the tail sways; the eyes go to the pointer well ahead of the head
        if (rig.tail) U.uTail.value = Math.sin(t * 1.1) * 0.16 + Math.sin(t * 0.37) * 0.07;
        if (rig.iris) {
            const g = U.uGaze.value;
            g.x += (Math.max(-1, Math.min(1, (o.px || 0) * 1.4)) - g.x) * 0.35;
            g.y += (Math.max(-1, Math.min(1, -(o.py || 0) * 1.4)) - g.y) * 0.35;
        }
        if (t >= A.blinkAt) { A.blinkT = 0; A.blinkAt = t + habit.nextBlink(); A.twice = habit.twice(); }
        let bl = 0;
        if (A.blinkT >= 0) {
            A.blinkT += dt;
            const len = habit.blinkLen ?? 0.16, u = A.blinkT / len;
            if (u < 1) bl = Math.sin(u * Math.PI);
            else if (A.twice && u < 2.4) bl = u > 1.4 ? Math.sin((u - 1.4) * Math.PI) : 0;
            else A.blinkT = -1;
        }
        U.uBlink.value = bl;
        if (rig.feelers) feel(t, dt, o);
        A.head = habit.head(t, dt, o);
        if (rig.headBones) U.uHeadRot.value.set(0, 0, 0); else U.uHeadRot.value.set(...A.head);
    }

    /** Debug: the model point (its own normalised units) under u, v (0..1 across the last render). */
    function pick(u, v) {
        pivot.updateMatrixWorld(true);
        const x = box.x0 + u * (box.x1 - box.x0), y = -(box.y0 + v * (box.y1 - box.y0));
        const ray = new THREE.Raycaster(new THREE.Vector3(x, y, 5), new THREE.Vector3(0, 0, -1));
        const hit = ray.intersectObject(pivot, true)[0];
        return hit ? pivot.worldToLocal(hit.point.clone()).toArray().map((k) => +k.toFixed(3)) : null;
    }

    // the moves' clock: start a part when its wait is up, run it, and ease the weights between
    // the rest pose and whichever part is playing
    // o.delay: seconds before this instance's first move; o.pace: how fast it plays them; o.gap: its
    // waits, as a multiple; o.rest: how far into the rest clip it stands (so a row of the same
    // model neither stands nor moves alike)
    function stepMoves(t, inst = 0, o = {}) {
        const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
        const e = mvOf(inst), pace = o.pace || 1;
        e.delay = o.delay;
        const dt = e.t == null || t < e.t ? 0 : Math.min(0.1, t - e.t);
        e.t = t;
        const wait = () => { const [a, b] = moves.gap?.[mv.set] || [2, 6]; return (a + Math.random() * (b - a)) * (o.gap || 1); };
        if (e.nextAt == null) e.nextAt = t + (o.delay ?? wait() * (inst ? Math.random() : 0.5));
        if (e.cur && t - e.cur.t0 >= e.cur.len) { e.last = e.cur.name; e.cur = null; e.nextAt = t + wait(); }
        if (!e.cur && t >= e.nextAt && !reduce) {
            const names = moves.sets[mv.set] || [];
            const pick = names.length > 1 ? names.filter((n) => n !== e.last) : names;
            const name = pick[Math.floor(Math.random() * pick.length)];
            if (name) { const [cn, from, to, more] = moves.parts[name]; e.cur = { name, cn, from, len: (to - from) / pace, t0: t, more }; }
        }
        const k = 1 - Math.exp(-dt / 0.14);
        let sum = 0;
        for (const [cn, a] of mv.acts) {
            const on = e.cur?.cn === cn;
            // in over its first moments, and out again just before its end
            const el = on ? t - e.cur.t0 : 0;
            const target = on && el < e.cur.len - 0.3 ? 1 : 0;
            const w0 = e.w.get(cn) || 0, w = w0 + (target - w0) * k;
            e.w.set(cn, w);
            if (on) a.time = e.cur.from + Math.min(el, e.cur.len) * pace;
            a.setEffectiveWeight(w);
            sum += w;
        }
        mv.rest.time = moves.rest[1] + (o.rest || 0);
        mv.rest.setEffectiveWeight(Math.max(0, 1 - sum));
        // a part may hop: { hop: [height, hops a second, from, to] } (seconds into the part), for a
        // clip that waves its arms but keeps its feet on the ground
        const hp = e.cur?.more?.hop;
        let hop = 0;
        if (hp) { const el = (t - e.cur.t0) * pace, a = hp[2] ?? 0, b = hp[3] ?? e.cur.len * pace;
            if (el > a && el < b) hop = hp[0] * Math.abs(Math.sin((el - a) * hp[1] * Math.PI)) * Math.min(1, (b - el) * 6); }
        mv.hop = hop;
        mixer.update(0);
    }

    // shown: 0 → 1 over its first 0.7 s, so a chapter can fade it in as it arrives
    return { ready: () => ready, get shown() { const k = Math.min(1, (performance.now() - readyAt) / 700); return k * k * (3 - 2 * k); }, box, render, pick, get yaw() { return yaw0; }, get pose() { return poseOf(0); },
        /** Turn one of the playing clips on or off (weight), e.g. stop the walk while it works the arm. */
        setClip(name, on) { const a = actions.get(name); if (a) a.setEffectiveWeight(typeof on === 'number' ? on : on ? 1 : 0); },   // (or a weight, 0..1, to ease it in and out)
        /** Which set of moves it picks from; a new set plays its first move soon after. */
        setMoves(name) { if (mv && mv.set !== name) { mv.set = name; for (const [i, e] of mv.each) e.nextAt = (e.t ?? 0) + (e.delay ?? 0.5 + (i ? Math.random() * 1.5 : 0)); } },
        /** Play a move now (one of the current set, unless named), cutting short whatever it was doing. */
        move(name) { const e = mv && mvOf(0); if (e && !(e.cur && (e.t ?? 0) - e.cur.t0 < e.cur.len * 0.6)) { e.cur = null; e.last = name ? null : e.last; e.nextAt = e.t ?? 0; if (name) { const [cn, from, to, more] = moves.parts[name]; e.cur = { name, cn, from, len: to - from, t0: e.t ?? 0, more }; } } } };
}
