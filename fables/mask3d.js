/* The mask as a real 3D model (art/mask.glb, a CC0 Meshy model), rendered
   offscreen with three.js and drawn into the 2D scene at the mask's plane, so
   the fox and the paper scraps still pass in front of it. If three.js or the
   model fails to load, aislop.js keeps drawing the painted mask. */

// three.js resolves through the import map in index.html (pinned 0.170.0)
const THREE_URL = 'three';
const LOADER_URL = 'three/addons/loaders/GLTFLoader.js';

let ready = false;
let THREE, renderer, scene, camera, pivot, model, key, rim, inner, hemi, mats = [], halos = null;
let turn = 0, leanX = 0, leanY = 0, size = 0;

// Handling wear for the glaze, painted once with a fixed seed so every mask
// matches: dull fingerprint smudges, fine scratches that catch the light as
// thin lines, polished rubs, and pin-prick pits. Grey 128 means untouched.
function wear(w, h) {
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.fillStyle = 'rgb(128,128,128)'; g.fillRect(0, 0, w, h);
    const k = w / 2048;
    // smudges and rubs: soft blobs, some duller, some glossier
    g.filter = `blur(${18 * k}px)`;
    for (let i = 0; i < 70; i++) {
        const v = rnd() < 0.6 ? 128 + 30 + rnd() * 50 : 128 - 25 - rnd() * 40;
        g.fillStyle = `rgba(${v},${v},${v},${0.35 + rnd() * 0.4})`;
        g.beginPath();
        g.ellipse(rnd() * w, rnd() * h, (20 + rnd() * 90) * k, (10 + rnd() * 50) * k, rnd() * Math.PI, 0, Math.PI * 2);
        g.fill();
    }
    g.filter = 'none';
    // scratches: short hairlines in loose clusters, mostly sharing a direction
    for (let cl = 0; cl < 40; cl++) {
        const cx = rnd() * w, cy = rnd() * h, dir = rnd() * Math.PI;
        const n = 3 + Math.floor(rnd() * 9);
        for (let i = 0; i < n; i++) {
            const a = dir + (rnd() - 0.5) * 0.5, len = (15 + rnd() * 110) * k;
            const x = cx + (rnd() - 0.5) * 80 * k, y = cy + (rnd() - 0.5) * 80 * k;
            const v = rnd() < 0.75 ? 230 : 40;
            g.strokeStyle = `rgba(${v},${v},${v},${0.35 + rnd() * 0.5})`;
            g.lineWidth = (0.6 + rnd() * 1.4) * k;
            g.beginPath();
            g.moveTo(x, y);
            g.quadraticCurveTo(x + Math.cos(a) * len / 2 + (rnd() - 0.5) * 8 * k, y + Math.sin(a) * len / 2 + (rnd() - 0.5) * 8 * k,
                x + Math.cos(a) * len, y + Math.sin(a) * len);
            g.stroke();
        }
    }
    // pits
    for (let i = 0; i < 1800; i++) {
        const v = 180 + rnd() * 75;
        g.fillStyle = `rgba(${v},${v},${v},${0.4 + rnd() * 0.5})`;
        g.beginPath();
        g.arc(rnd() * w, rnd() * h, (0.6 + rnd() * 1.8) * k, 0, Math.PI * 2);
        g.fill();
    }
    return g.getImageData(0, 0, w, h).data;
}

// The cracks: the painted texture's dark lines become a bump map (they sink
// into the surface) and a roughness map (matte in the cracks, glossy on the
// glaze), so the light catches the edges of each crack as the mask turns.
// Both maps are made ahead of time and kept in one image, art/mask-maps.webp (red: the
// cracks' height, green: the roughness; lossless), because making them here took over half
// a second on the main thread as the page loaded. Made by running the code below on
// art/mask.glb's texture: if that texture changes, make the image again. Without the image
// the maps are made here as before.
const MAPS_URL = 'art/mask-maps.webp?v=1';
function crackMaps(mat, baked) {
    const img = mat.map?.image;
    if (!img) return;
    if (baked) {
        baked.flipY = mat.map.flipY; baked.channel = mat.map.channel;
        baked.wrapS = mat.map.wrapS; baked.wrapT = mat.map.wrapT;
        mat.bumpMap = baked; mat.bumpScale = 0.165;
        mat.roughnessMap = baked; mat.roughness = 1;
        mat.needsUpdate = true;
        return;
    }
    const w = Math.min(2048, img.width), h = Math.round(img.height * w / img.width);
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, 0, w, h);
    const src = g.getImageData(0, 0, w, h), d = src.data;
    // local contrast: a crack is darker than the glaze around it
    const lum = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) lum[i] = (0.2126 * d[i * 4] + 0.7152 * d[i * 4 + 1] + 0.0722 * d[i * 4 + 2]) / 255;
    g.filter = 'blur(6px)'; g.drawImage(c, 0, 0); g.filter = 'none';
    const blur = g.getImageData(0, 0, w, h).data;
    const wr = wear(w, h);
    const bump = g.createImageData(w, h), rough = g.createImageData(w, h);
    for (let i = 0; i < w * h; i++) {
        const around = (0.2126 * blur[i * 4] + 0.7152 * blur[i * 4 + 1] + 0.0722 * blur[i * 4 + 2]) / 255;
        const crack = Math.min(1, Math.max(0, (around - lum[i]) * 6));
        // wear: 128 is untouched glaze; brighter is duller, darker is polished
        const scuff = (wr[i * 4] - 128) / 128;
        const hgt = 255 * (1 - crack), r = 255 * Math.min(1, Math.max(0.08, 0.37 + crack * 0.04 + scuff * 0.36));
        bump.data.set([hgt, hgt, hgt, 255], i * 4);
        rough.data.set([r, r, r, 255], i * 4);
    }
    const tex = (data) => {
        const cv = document.createElement('canvas');
        cv.width = w; cv.height = h;
        cv.getContext('2d').putImageData(data, 0, 0);
        const t = new THREE.CanvasTexture(cv);
        t.flipY = mat.map.flipY; t.channel = mat.map.channel;
        t.wrapS = mat.map.wrapS; t.wrapT = mat.map.wrapT;
        return t;
    };
    mat.bumpMap = tex(bump); mat.bumpScale = 0.165;
    mat.roughnessMap = tex(rough); mat.roughness = 1;
    mat.needsUpdate = true;
}

// The inside of the mask is a mind made of guesses. On the back faces:
// a cloud of dust streams through a curl-noise field inside the hollow
// (after the particle hero pen), a loose net of synapses fires pulses along its links, and every word
// of the story flickers on and off with its odds, painted onto the shell so it
// bends with the hollow. uDigital fades it in as the mask turns.
const DIGITAL = { uTime: { value: 0 }, uDigital: { value: 0 }, uWords: { value: null } };
export const maskDigital = DIGITAL;   // debug

const NOISE_GLSL = `
vec3 dgMod(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 dgMod(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 dgPerm(vec4 x) { return dgMod(((x * 34.0) + 1.0) * x); }
float dgSnoise(vec3 v) {
    const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
    const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
    vec3 i = floor(v + dot(v, C.yyy)), x0 = v - i + dot(i, C.xxx);
    vec3 g = step(x0.yzx, x0.xyz), l = 1.0 - g;
    vec3 i1 = min(g.xyz, l.zxy), i2 = max(g.xyz, l.zxy);
    vec3 x1 = x0 - i1 + C.xxx, x2 = x0 - i2 + C.yyy, x3 = x0 - D.yyy;
    i = dgMod(i);
    vec4 p = dgPerm(dgPerm(dgPerm(i.z + vec4(0.0, i1.z, i2.z, 1.0)) + i.y + vec4(0.0, i1.y, i2.y, 1.0)) + i.x + vec4(0.0, i1.x, i2.x, 1.0));
    vec3 ns = 0.142857142857 * D.wyz - D.xzx;
    vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
    vec4 x_ = floor(j * ns.z), y_ = floor(j - 7.0 * x_);
    vec4 x = x_ * ns.x + ns.yyyy, y = y_ * ns.x + ns.yyyy, h = 1.0 - abs(x) - abs(y);
    vec4 b0 = vec4(x.xy, y.xy), b1 = vec4(x.zw, y.zw);
    vec4 s0 = floor(b0) * 2.0 + 1.0, s1 = floor(b1) * 2.0 + 1.0, sh = -step(h, vec4(0.0));
    vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy, a1 = b1.xzyw + s1.xzyw * sh.zzww;
    vec3 p0 = vec3(a0.xy, h.x), p1 = vec3(a0.zw, h.y), p2 = vec3(a1.xy, h.z), p3 = vec3(a1.zw, h.w);
    vec4 nr = 1.79284291400159 - 0.85373472095314 * vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3));
    p0 *= nr.x; p1 *= nr.y; p2 *= nr.z; p3 *= nr.w;
    vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
    m = m * m;
    return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
}
// 2D curl of a noise field that slowly evolves: divergence-free, so the dust
// swirls and streams instead of bunching up
vec2 dgCurl(vec2 p, float t) {
    const float e = 0.08;
    float n1 = dgSnoise(vec3(p + vec2(0.0, e), t)), n2 = dgSnoise(vec3(p - vec2(0.0, e), t));
    float n3 = dgSnoise(vec3(p + vec2(e, 0.0), t)), n4 = dgSnoise(vec3(p - vec2(e, 0.0), t));
    return vec2(n1 - n2, n4 - n3) / (2.0 * e);
}
vec3 dgSnoise3(vec3 x) {
    return vec3(dgSnoise(x), dgSnoise(vec3(x.y - 19.1, x.z + 33.4, x.x + 47.2)), dgSnoise(vec3(x.z + 74.2, x.x - 124.5, x.y + 99.4)));
}
// 3D curl, as in the particle pen: the flow runs along the shell's real surface
vec3 dgCurl3(vec3 p) {
    const float e = 0.1;
    vec3 dx = vec3(e, 0.0, 0.0), dy = vec3(0.0, e, 0.0), dz = vec3(0.0, 0.0, e);
    vec3 x0 = dgSnoise3(p - dx), x1 = dgSnoise3(p + dx);
    vec3 y0 = dgSnoise3(p - dy), y1 = dgSnoise3(p + dy);
    vec3 z0 = dgSnoise3(p - dz), z1 = dgSnoise3(p + dz);
    return normalize(vec3(y1.z - y0.z - z1.y + z0.y, z1.x - z0.x - x1.z + x0.z, x1.y - x0.y - y1.x + y0.x));
}
float dgHash3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
// soft dots scattered through space, so they keep their size on any slope
float dgDots(vec3 p, float k) {
    vec3 c = floor(p);
    vec3 o = 0.15 + 0.7 * vec3(dgHash3(c), dgHash3(c + 17.3), dgHash3(c + 31.9));
    vec3 d = o - fract(p);
    return exp(-dot(d, d) * k) * step(0.45, dgHash3(c + 9.1)) * (0.3 + 0.7 * dgHash3(c + 2.3));
}
float dgHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec2 dgHash2(vec2 p) { return vec2(dgHash(p), dgHash(p + 17.31)); }
// a synapse node per cell, wandering slowly inside it
vec2 dgNode(vec2 c, float t) {
    vec2 h = dgHash2(c);
    return c + 0.5 + 0.34 * vec2(sin(t * (2.7 + h.x * 3.9) + h.y * 6.28), cos(t * (2.4 + h.y * 3.9) + h.x * 6.28));
}
// each node fires now and then: a fast rise and a long, soft fall
float dgFire(vec2 c, float t) {
    float h = dgHash(c + 3.7), period = (2.5 + h * 4.0) / 3.0;
    float ph = fract(t / period + h);
    return exp(-ph * 9.0) * smoothstep(0.0, 0.02, ph);
}
`;

function digital(mat, box) {
    const own = {
        uBoxMin: { value: box.min.clone() },
        uBoxSize: { value: box.getSize(new THREE.Vector3()) },
    };
    mat.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, DIGITAL, own);
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vObj;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position;');
        sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', `#include <common>
                uniform float uTime, uDigital;
                uniform vec3 uBoxMin, uBoxSize;
                uniform sampler2D uWords;
                varying vec3 vObj;
                ${NOISE_GLSL}`)
            .replace('#include <opaque_fragment>', `
                if (uDigital > 0.001) {
                    vec3 nb = (vObj - uBoxMin) / uBoxSize;
                    vec2 uv = vec2(1.0 - nb.x, nb.y);                // read from behind
                    vec2 p = vec2(uv.x * uBoxSize.x / uBoxSize.y, uv.y);
                    float t = uTime;

                    // a slow glow over the shell; the dust itself is a 3D cloud of
                    // points inside the hollow (see dustCloud)
                    vec3 P = (vObj - uBoxMin) / uBoxSize.y;
                    float cloud = smoothstep(-0.35, 0.65, dgSnoise(P * 2.2 + vec3(t * 0.25, -t * 0.2, t * 0.1)));
                    float haze = cloud * 0.10;

                    // synapses: nodes linked to their neighbours, pulses travel the links
                    vec2 g = p * 26.0, id = floor(g);
                    float nodes = 0.0, links = 0.0, pulses = 0.0;
                    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
                        vec2 c = id + vec2(x, y);
                        vec2 a = dgNode(c, t) - g;
                        float fa = dgFire(c, t);
                        nodes += exp(-dot(a, a) * 4500.0) * (0.4 + fa * 1.4) + exp(-dot(a, a) * 500.0) * (0.1 + fa * 0.45) + exp(-dot(a, a) * 90.0) * fa * 0.15;
                        for (int k = 0; k < 3; k++) {
                            vec2 e = k == 0 ? vec2(1.0, 0.0) : (k == 1 ? vec2(0.0, 1.0) : vec2(1.0, 1.0));
                            // links come and go: each pair rewires on its own quick clock
                            float epoch = floor(t * 6.6 + dgHash(c + e * 3.1) * 4.0);
                            if (dgHash(c * 1.3 + e * 7.7 + epoch * 0.371) < 0.7) continue;
                            vec2 b = dgNode(c + e, t) - g;
                            vec2 ab = b - a;
                            float h = clamp(dot(-a, ab) / dot(ab, ab), 0.0, 1.0);
                            vec2 d = a + ab * h;
                            float dd = dot(d, d);
                            float core = exp(-dd * 65000.0);
                            float line = core + exp(-dd * 8000.0) * 0.25 + exp(-dd * 1200.0) * 0.07;   // core + bloom
                            links += line * (0.08 + 0.3 * cloud);
                            // a pulse leaves a firing node and runs down the link
                            float ph = fract(t * (3.6 + dgHash(c + e) * 4.2) + dgHash(c - e));
                            float s = h - ph;
                            pulses += (core + exp(-dd * 3000.0) * 0.4) * exp(-s * s * 120.0) * (0.6 + fa);
                        }
                    }

                    // the story's words and their odds, flickering on the shell
                    vec4 word = texture2D(uWords, uv);           // pale words, gold odds

                    vec3 gold = vec3(1.0, 0.74, 0.4), pale = vec3(1.0, 0.92, 0.76), cyan = vec3(0.5, 0.92, 1.0);
                    vec3 col = gold * haze
                             + gold * links * 0.75
                             + mix(gold, pale, 0.5) * pulses * 1.1
                             + mix(gold, pale, 0.4) * nodes * 0.9
                             + word.rgb * word.a * 0.95;
                    outgoingLight = mix(outgoingLight, outgoingLight * 0.3, uDigital) + col * uDigital;
                }
                #include <opaque_fragment>`);
    };
    mat.needsUpdate = true;
}

// The jewels: six stones set along the sides of the verdigris mask (three a side), found in
// mask units (height -1..1, measured in Blender from the model's dark outward faces). In
// the shader a spot is jewel if it is near one of them and dark, non-metal in the texture, so each
// stone keeps its painted outline. They glow a dark ruby, deep wine at the base to a ruby glint at the top,
// are cut into facets that catch the room's reflections, and wear a soft halo.
const GEMS = [
    [0.562, 0.686, -0.226, 0.16, 0.80, 0.58, 0.18], [-0.558, 0.690, -0.218, 0.16, -0.71, 0.67, 0.23],
    [0.687, -0.042, -0.334, 0.14, 0.96, -0.07, 0.27], [-0.680, -0.042, -0.336, 0.14, -0.97, 0.0, 0.25],
    [0.480, -0.466, 0.002, 0.14, 0.96, -0.09, 0.27], [-0.508, -0.327, -0.076, 0.15, -0.99, -0.02, 0.15],
];
// the model's half extents in mask units, to map the mesh's own box onto them
const HALF = [0.7176, 1, 0.564];
const GEM_GLSL = `
    uniform vec4 uGems[6];
    uniform vec3 uHalf;
    uniform float uGemTime;
    vec3 gmHash(vec3 p) {
        p = fract(p * vec3(0.1031, 0.1030, 0.0973));
        p += dot(p, p.yxz + 33.33);
        return fract((p.xxy + p.yxx) * p.zyx);
    }
    // which gem (and where in it) a point in mask units is
    float gemAt(vec3 q, out vec3 local, out float id) {
        float best = 0.0; local = vec3(0.0); id = 0.0;
        for (int i = 0; i < 6; i++) {
            vec3 d = (q - uGems[i].xyz) / uGems[i].w;
            float w = 1.0 - smoothstep(0.7, 1.0, length(d));
            if (w > best) { best = w; local = d; id = float(i); }
        }
        return best;
    }
    // dark ruby: deep wine at the base, through burgundy, to a ruby glint at the top
    vec3 gemOmbre(float y) {
        float t = clamp(y * 0.5 + 0.5, 0.0, 1.0);
        vec3 wine = vec3(0.22, 0.0, 0.05), burgundy = vec3(0.5, 0.01, 0.1), ruby = vec3(0.85, 0.04, 0.18);
        return t < 0.5 ? mix(wine, burgundy, t * 2.0) : mix(burgundy, ruby, t * 2.0 - 1.0);
    }
    // facets: the nearest of a few jittered points in the stone decides the face's tilt
    vec3 gemFacet(vec3 local, float id) {
        vec3 g = local * 2.2 + id * 7.0, c = floor(g), best = vec3(0.0);
        float bd = 1e9;
        for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
            vec3 cell = c + vec3(x, y, z);
            vec3 o = cell + gmHash(cell) - g;
            float dd = dot(o, o);
            if (dd < bd) { bd = dd; best = cell; }
        }
        return gmHash(best + 17.0) * 2.0 - 1.0;
    }
`;
function jewels(mat) {
    const own = {
        uGems: { value: GEMS.map((g) => new THREE.Vector4(g[0], g[1], g[2], g[3])) },
        uHalf: { value: new THREE.Vector3(...HALF) },
        uGemTime: DIGITAL.uTime,
    };
    const prev = mat.onBeforeCompile;
    mat.onBeforeCompile = (sh, r) => {
        prev?.(sh, r);
        Object.assign(sh.uniforms, own);
        sh.fragmentShader = sh.fragmentShader
            .replace('varying vec3 vObj;', 'varying vec3 vObj;\n' + GEM_GLSL)
            .replace('#include <map_fragment>', `#include <map_fragment>
                vec3 gemQ = ((vObj - uBoxMin) / uBoxSize * 2.0 - 1.0) * uHalf;
                vec3 gemLocal; float gemId;
                float gemNear = gemAt(gemQ, gemLocal, gemId);
                float gemDark = 1.0 - smoothstep(0.07, 0.2, dot(sampledDiffuseColor.rgb, vec3(0.299, 0.587, 0.114)));   // the stones are painted dark
                float gem = gemNear * gemDark;
                #ifdef USE_METALNESSMAP
                    gem *= 1.0 - smoothstep(0.3, 0.6, texture2D(metalnessMap, vMetalnessMapUv).b);   // not the gold settings
                #endif
                vec3 gemCol = gemOmbre(gemLocal.y);
                diffuseColor.rgb = mix(diffuseColor.rgb, gemCol * 0.12, gem);
                // the mask has no inner layer: its back is the front's own faces seen from behind, and
                // their UVs point at the front's paint. Seen from behind it is plain dark lacquer instead, as the old inner layer was
                if (!gl_FrontFacing) { gem = 0.0; diffuseColor.rgb = diffuse * vec3(0.05, 0.04, 0.03); }`)
            .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
                roughnessFactor = mix(roughnessFactor, 0.04, gem);
                if (!gl_FrontFacing) roughnessFactor = 0.4;`)
            .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
                metalnessFactor = mix(metalnessFactor, 0.0, gem);
                if (!gl_FrontFacing) metalnessFactor = 1.0;`)
            .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
                if (gem > 0.01) normal = normalize(normal + gemFacet(gemLocal, gemId) * 0.55 * gem);`)
            .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
                // the glow: brighter at the heart, each facet its own shade, breathing slowly
                float gemFace = 0.75 + 0.25 * gmHash(floor(gemLocal * 2.2 + gemId * 7.0)).x;
                float gemPulse = 0.85 + 0.15 * sin(uGemTime * 1.7 + gemId * 1.3);
                totalEmissiveRadiance += gemCol * gem * gemFace * gemPulse * (0.6 + 0.8 * (1.0 - length(gemLocal)));`)
            .replace('#include <opaque_fragment>', `
                // coloured glass: the facets' reflections take the stone's colour, not the room's white
                outgoingLight = mix(outgoingLight, outgoingLight * mix(vec3(1.0), gemCol * 1.3, 0.85), gem);
                #include <opaque_fragment>`);
    };
    mat.needsUpdate = true;
}
// a soft halo just off each stone, so the glow spills onto the gold around it
function gemHalos(box) {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(200,30,70,0.7)'); r.addColorStop(0.4, 'rgba(130,10,40,0.3)'); r.addColorStop(1, 'rgba(70,0,20,0)');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    const size = box.getSize(new THREE.Vector3()), min = box.min;
    const group = new THREE.Group();
    for (const [x, y, z, rad, nx, ny, nz] of GEMS) {
        const mat = new THREE.SpriteMaterial({ map: tex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.4 });
        const sp = new THREE.Sprite(mat);
        // mask units back to the mesh's own box, set a little off the stone along its normal
        const q = [x + nx * rad * 0.3, y + ny * rad * 0.3, z + nz * rad * 0.3];
        sp.position.set(...q.map((v, i) => min.getComponent(i) + (v / HALF[i] * 0.5 + 0.5) * size.getComponent(i)));
        const s = rad * 2.0 * size.y / 2;
        sp.scale.set(s, s, 1);
        group.add(sp);
    }
    return group;
}

// The dust: a cloud of points filling the hollow, each one carried along a
// 3D curl field for a short life and then reborn where it started (as in the
// particle hero pen), so the cloud keeps streaming without drifting away.
// Additive, so where it thickens it glows; the shell hides it from the front.
function dustCloud(box) {
    const N = 7000, size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
    const pos = new Float32Array(N * 3), rnd = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
        // inside an ellipsoid that sits in the hollow, behind the face
        let x, y, z;
        do { x = Math.random() * 2 - 1; y = Math.random() * 2 - 1; z = Math.random() * 2 - 1; } while (x * x + y * y + z * z > 1);
        pos.set([c.x + x * size.x * 0.36, c.y + y * size.y * 0.4, box.min.z + size.z * 0.42 + z * size.z * 0.34], i * 3);
        rnd.set([Math.random(), Math.random(), Math.random()], i * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aRandom', new THREE.BufferAttribute(rnd, 3));
    const mat = new THREE.ShaderMaterial({
        uniforms: { uTime: DIGITAL.uTime, uDigital: DIGITAL.uDigital, uPx: { value: 512 },
            uH: { value: size.y } },
        vertexShader: `
            uniform float uTime, uPx, uH;
            attribute vec3 aRandom;
            varying float vLife, vBright;
            ${NOISE_GLSL}
            void main() {
                float life = fract(uTime * (0.35 + aRandom.x * 0.4) + aRandom.y);
                vec3 q = position / uH;                      // units of mask height
                // two short steps along the field, the second from where the first landed
                vec3 f1 = dgCurl3(q * 2.2 + vec3(0.0, 0.0, uTime * 0.12));
                vec3 q1 = q + f1 * life * 0.09;
                vec3 f2 = dgCurl3(q1 * 2.2 + vec3(0.0, 0.0, uTime * 0.12));
                vec3 p = (q1 + f2 * life * 0.09) * uH;
                vLife = sin(life * 3.14159);
                vBright = 0.4 + 0.6 * aRandom.z;
                vec4 mv = modelViewMatrix * vec4(p, 1.0);
                float scale = length(modelViewMatrix[0].xyz);
                float world = uH * (0.0035 + 0.006 * aRandom.z) * 3.0 * scale;   // room for the halo
                gl_PointSize = max(1.0, world * projectionMatrix[1][1] * uPx * 0.5 / -mv.z);
                gl_Position = projectionMatrix * mv;
            }`,
        fragmentShader: `
            uniform float uDigital;
            varying float vLife, vBright;
            void main() {
                vec2 d = gl_PointCoord - 0.5;
                float r2 = dot(d, d);
                float a = exp(-r2 * 160.0) + exp(-r2 * 28.0) * 0.35 + exp(-r2 * 8.0) * 0.12;   // core + bloom
                gl_FragColor = vec4(vec3(1.0, 0.8, 0.5), a * vLife * vBright * uDigital * 0.9);   // additive: rgb × alpha
            }`,
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    pts.renderOrder = 2;
    return pts;
}

// The eyes (the coda): a dense cloud of black dust behind each eye hole,
// streaming through the same curl field as the gold dust inside, so the mask
// looks back at us with eyes of moving dark. Found by casting rays at the
// face: the misses ringed by hits are the holes.
let eyes = null, eyesOn = 0;
function findEyes() {
    // the face's depth on a grid, as seen from the front: each triangle is
    // rasterised onto the grid keeping the nearest z (raycasting every cell
    // took seconds on a phone and froze the page while it loaded)
    pivot.updateMatrixWorld(true);
    const st = 0.025, xs = [], ys = [];
    for (let x = -0.9; x <= 0.9001; x += st) xs.push(x);
    for (let y = -0.5; y <= 0.95; y += st) ys.push(y);
    const grid = ys.map(() => xs.map(() => null));
    const v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    model.traverse((m) => {
        if (!m.isMesh) return;
        const pos = m.geometry.attributes.position, idx = m.geometry.index;
        const n = idx ? idx.count : pos.count;
        for (let t = 0; t < n; t += 3) {
            for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(pos, idx ? idx.getX(t + k) : t + k).applyMatrix4(m.matrixWorld);
            const [A, B, C] = v;
            const d = (B.y - C.y) * (A.x - C.x) + (C.x - B.x) * (A.y - C.y);
            if (Math.abs(d) < 1e-12) continue;
            const i0 = Math.max(0, Math.ceil((Math.min(A.x, B.x, C.x) - xs[0]) / st)), i1 = Math.min(xs.length - 1, Math.floor((Math.max(A.x, B.x, C.x) - xs[0]) / st));
            const j0 = Math.max(0, Math.ceil((Math.min(A.y, B.y, C.y) - ys[0]) / st)), j1 = Math.min(ys.length - 1, Math.floor((Math.max(A.y, B.y, C.y) - ys[0]) / st));
            for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
                const x = xs[i], y = ys[j];
                const a = ((B.y - C.y) * (x - C.x) + (C.x - B.x) * (y - C.y)) / d;
                const b = ((C.y - A.y) * (x - C.x) + (A.x - C.x) * (y - C.y)) / d;
                const c = 1 - a - b;
                if (a < 0 || b < 0 || c < 0) continue;
                const z = a * A.z + b * B.z + c * C.z;
                if (grid[j][i] === null || z > grid[j][i]) grid[j][i] = z;
            }
        }
    });
    const hole = ys.map(() => xs.map(() => false));
    grid.forEach((row, j) => row.forEach((z, i) => {
        if (z !== null) return;
        // a hole: the face on both sides of it, along its row and its column
        const hitL = row.slice(0, i).some((v) => v !== null), hitR = row.slice(i + 1).some((v) => v !== null);
        const col = grid.map((r) => r[i]);
        const hitU = col.slice(j + 1).some((v) => v !== null), hitD = col.slice(0, j).some((v) => v !== null);
        if (hitL && hitR && hitU && hitD) hole[j][i] = true;
    }));
    // each opening on its own (the two eyes and the third, in the brow), traced cell by cell;
    // the largest three are the sockets, and smaller ones (the nostrils) are left alone
    const seen = ys.map(() => xs.map(() => false)), openings = [];
    hole.forEach((row, j) => row.forEach((h, i) => {
        if (!h || seen[j][i]) return;
        const cells = [], stack = [[j, i]];
        seen[j][i] = true;
        while (stack.length) {
            const [b, a] = stack.pop();
            const rim = [grid[b][a - 1], grid[b][a + 1], grid[b - 1]?.[a], grid[b + 1]?.[a]].filter((v) => v != null);
            cells.push({ x: xs[a], y: ys[b], z: rim.length ? Math.max(...rim) : null });
            for (const [db, da] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                const nb = b + db, na = a + da;
                if (hole[nb]?.[na] && !seen[nb][na]) { seen[nb][na] = true; stack.push([nb, na]); }
            }
        }
        openings.push(cells);
    }));
    openings.sort((a, b) => b.length - a.length);
    const sockets = openings.slice(0, 3).filter((s) => s.length > 3);
    // a dot may sit at (x, y, z) if everywhere near it (a dot's width, plus its drift)
    // is either a hole or face in front of it, so none shows past the edge or over the temples
    const behind = (x, y, z) => {
        const i0 = Math.round((x - xs[0]) / st), j0 = Math.round((y - ys[0]) / st);
        for (let j = j0 - 2; j <= j0 + 2; j++) for (let i = i0 - 2; i <= i0 + 2; i++) {
            if (!grid[j] || i < 0 || i >= xs.length) return false;
            if (!hole[j][i] && (grid[j][i] === null || z > grid[j][i] - 0.035)) return false;
        }
        return true;
    };
    // inside a socket, the corners too
    const inHole = (x, y) => !!hole[Math.round((y - ys[0]) / st)]?.[Math.round((x - xs[0]) / st)];
    return { behind, inHole, eyes: sockets.map((s) => {
        const b = (k) => [Math.min(...s.map((p) => p[k])), Math.max(...s.map((p) => p[k]))];
        const [x0, x1] = b('x'), [y0, y1] = b('y');
        const zs = s.map((p) => p.z).filter((z) => z != null);
        return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0 + st, h: y1 - y0 + st,
            z: zs.length ? zs.reduce((a, b) => a + b) / zs.length : 0.3, cells: s.length };
    }) };
}
function eyeCloud({ eyes: found, behind, inHole }) {
    // the same 9,600 dots the two-eyed mask had, shared among the sockets by their size
    const TOTAL = 9600, area = found.reduce((a, e) => a + e.cells, 0), pos = [], rnd = [];
    for (const e of found) for (let i = 0, tries = 0, N = Math.round(TOTAL * e.cells / area); i < N && tries < N * 20; tries++) {
        const x = Math.random() * 2 - 1, y = Math.random() * 2 - 1, z = Math.random() * 2 - 1;
        if (x * x + y * y + z * z > 1) continue;
        // most sit just behind the socket, barely larger than it; one in five
        // slips through it and hangs a little in front of the face
        const through = i % 5 === 0;
        const p = through
            ? [e.x + x * e.w * 0.6, e.y + y * e.h * 0.6, e.z - 0.03 + (z * 0.5 + 0.5) * 0.09]
            : [e.x + x * e.w * 0.8, e.y + y * e.h * 0.75, e.z - 0.075 + z * 0.05];
        if (through ? !inHole(p[0], p[1]) : !behind(...p)) continue;
        pos.push(...p);
        rnd.push(Math.random(), Math.random(), Math.random());
        i++;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('aRandom', new THREE.Float32BufferAttribute(rnd, 3));
    const mat = new THREE.ShaderMaterial({
        uniforms: { uTime: DIGITAL.uTime, uEyes: { value: 0 }, uPx: { value: 512 } },
        vertexShader: `
            uniform float uTime, uPx;
            attribute vec3 aRandom;
            varying float vLife;
            ${NOISE_GLSL}
            void main() {
                float life = fract(uTime * (0.3 + aRandom.x * 0.35) + aRandom.y);
                vec3 q = position * 0.5;                     // units of mask height
                // turbulent: the broad curl plus a finer, faster one on top,
                // followed in three short steps so the paths twist
                vec3 p = q;
                for (int k = 0; k < 3; k++) {
                    vec3 f = dgCurl3(p * 4.0 + vec3(0.0, 0.0, uTime * 0.15))
                           + dgCurl3(p * 11.0 + vec3(uTime * 0.2, -uTime * 0.3, uTime * 0.25)) * 0.8;
                    p += f * life * 0.012;
                }
                p *= 2.0;
                vLife = sin(life * 3.14159);
                vec4 mv = modelViewMatrix * vec4(p, 1.0);
                // each dot swells as it's born and shrinks to nothing as it dies
                float grow = smoothstep(0.0, 0.12, life) * (1.0 - smoothstep(0.45, 1.0, life));
                float world = 2.0 * (0.012 + 0.016 * aRandom.z) * grow;
                gl_PointSize = world * projectionMatrix[1][1] * uPx * 0.5 / -mv.z;
                gl_Position = projectionMatrix * mv;
            }`,
        fragmentShader: `
            uniform float uEyes;
            varying float vLife;
            void main() {
                vec2 d = gl_PointCoord - 0.5;
                float a = exp(-dot(d, d) * 12.0) * uEyes;   // size does the fading
                if (a < 0.01) discard;
                gl_FragColor = vec4(0.0, 0.0, 0.0, a);
            }`,
        transparent: true, depthWrite: false,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    pts.visible = false;
    return pts;
}
export const maskEyes = () => eyes;   // debug
export const maskDebug = () => ({ model, mats, halos, renderer });   // debug

// The words: every word of the story on a canvas the size of the mask's back,
// scattered and overlapping. Each guess appears once with its odds and is gone
// within two thirds of a second; then another lands somewhere else.
let dust = null;
export const maskDust = () => ({ dust, model });   // debug
let wordPool = ['the', 'next', 'word'], wordSlots = [], wordCanvas, wordTex, wordsAt = -1;
export function setMaskWords(list) { if (list.length) { wordPool = list; wordSlots = []; } }
function layoutWords(cw, ch) {
    wordSlots = Array.from({ length: 112 }, () => ({ on: false, until: Math.random() * 1.8 }));
}
// a lit word lands anywhere, at any of a wide range of sizes, over the others
function placeWord(s, cw, ch) {
    s.word = wordPool[Math.floor(Math.random() * wordPool.length)];
    s.size = Math.round(ch * (0.026 + Math.pow(Math.random(), 1.6) * 0.03));
    s.x = Math.random() * cw * 1.1 - cw * 0.25;
    s.y = ch * (0.04 + Math.random() * 0.92);
}
function drawWords(t) {
    if (wordsAt >= 0 && t - wordsAt < 1 / 30) return;      // 30 updates a second
    wordsAt = t;
    const cw = wordCanvas.width, ch = wordCanvas.height;
    if (!wordSlots.length) layoutWords(cw, ch);
    const g = wordCanvas.getContext('2d');
    g.clearRect(0, 0, cw, ch);
    g.textBaseline = 'middle';
    for (const s of wordSlots) {
        if (t >= s.until) {
            s.on = !s.on;
            if (s.on) {
                placeWord(s, cw, ch);
                s.pct = 2 + Math.floor(Math.random() * 96);
                s.until = t + 0.2 + Math.random() * 0.42;    // with the 30/s redraw, never lit past 0.66s
            } else {
                s.until = t + 0.3 + Math.random() * 1.6;
            }
        }
        if (!s.on) continue;
        g.font = `${s.size}px 'IM Fell English SC', Georgia, serif`;
        g.globalAlpha = 0.3 + 0.45 * (s.pct / 100);
        g.fillStyle = '#fff3dc';
        g.fillText(s.word, s.x, s.y);
        const w = g.measureText(s.word + ' ').width;
        g.font = `${Math.round(s.size * 0.72)}px 'IM Fell English SC', Georgia, serif`;
        g.globalAlpha = Math.min(1, g.globalAlpha * 1.1);
        g.fillStyle = '#e8b45c';
        g.fillText(`${s.pct}%`, s.x + w, s.y + s.size * 0.06);
    }
    g.globalAlpha = 1;
    wordTex.needsUpdate = true;
}

export function maskReady() { return ready; }
export function maskTurn() { return turn; }

export async function loadMask(url) {
    try {
        THREE = await import(THREE_URL);
        const { GLTFLoader } = await import(LOADER_URL);
        // the model is meshopt-compressed (gltf-transform meshopt), so the loader needs the decoder
        const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js');
        const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url);
        model = gltf.scene;

        // centre it and scale so its height spans -1..1, like the painted mask
        const box = new THREE.Box3().setFromObject(model);
        const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
        model.position.sub(c);
        pivot = new THREE.Group();
        const fit = new THREE.Group();
        fit.scale.setScalar(2 / s.y);
        fit.add(model);
        pivot.add(fit);

        // a calm, golden face: tint the porcelain and let it catch the light
        // shell is in the mesh's own (quantized) coordinates, which the shaders use;
        // the dust lives on the mesh too, so it shares them
        const shell = new THREE.Box3();
        let shellMesh = null;
        model.traverse((m) => {
            if (!m.isMesh) return;
            m.geometry.computeBoundingBox();
            shell.union(m.geometry.boundingBox);
            shellMesh ??= m;
        });
        const ss = shell.getSize(new THREE.Vector3());
        wordCanvas = document.createElement('canvas');
        wordCanvas.height = 1024;
        wordCanvas.width = Math.round(1024 * ss.x / ss.y);
        wordTex = new THREE.CanvasTexture(wordCanvas);
        wordTex.anisotropy = 4;
        wordTex.colorSpace = THREE.SRGBColorSpace;
        DIGITAL.uWords.value = wordTex;
        dust = dustCloud(shell);
        const baked = await new THREE.TextureLoader().loadAsync(MAPS_URL).catch(() => null);
        (shellMesh || model).add(dust);
        model.traverse((m) => {
            if (!m.isMesh) return;
            const mat = m.material.clone();
            mat.color = new THREE.Color('#e6c27a');
            // the gold vines are metal in the model's own map: make them fully so, and polished
            mat.metalness = 1.0;
            mat.roughness = 0.75;
            mat.envMapIntensity = 0.85;
            mat.emissive = new THREE.Color('#ffb860');
            mat.emissiveIntensity = 0;
            mat.side = THREE.DoubleSide;    // the hollow back is the point
            crackMaps(mat, baked);
            digital(mat, shell);
            jewels(mat);
            m.material = mat;
            mats.push(mat);
        });

        halos = gemHalos(shell);
        (shellMesh || model).add(halos);
        const found = findEyes();
        if (found.eyes.length) { eyes = eyeCloud(found); pivot.add(eyes); }

        scene = new THREE.Scene();
        scene.add(pivot);
        hemi = new THREE.HemisphereLight('#bcd6d4', '#2a1d12', 0.9);
        scene.add(hemi);
        key = new THREE.DirectionalLight('#ffd49a', 3.2);
        key.position.set(1.5, 1.6, 3);
        rim = new THREE.DirectionalLight('#7fc7c4', 1.4);
        rim.position.set(-2.5, 0.5, -1);
        inner = new THREE.PointLight('#ffc27a', 0, 3, 1.5);   // lights the hollow on the back view
        inner.position.set(0, 0, -0.15);
        Object.assign(LIGHT, { sky: hemi.color.clone(), ground: hemi.groundColor.clone(),
            key: key.color.clone(), rim: rim.color.clone(), tint: mats[0].color.clone() });
        scene.add(key, rim, inner);

        camera = new THREE.PerspectiveCamera(22, 1, 0.1, 20);
        camera.position.set(0, 0, 6.4);   // frames -1.2..1.2

    
        renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        // a studio to reflect: the gold and the stones' facets need something to catch
        const { RoomEnvironment } = await import('three/addons/environments/RoomEnvironment.js');
        const pm = new THREE.PMREMGenerator(renderer);
        scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
        pm.dispose();
        renderer.setClearColor(0x000000, 0);
        ready = true;
    } catch (err) {
        console.warn('3D mask unavailable, using the painted one', err);
    }
}

// Scene light: aislop.js samples each painted backdrop and passes its colours
// ({ sky, ground, key, rim, tint } as sRGB 0..1 triples); the lights and the
// gold drift toward them so the mask sits in each stage's light.
const LIGHT = {};
function easeLight(o) {
    if (!o.light || !LIGHT.key) return;
    const k = o.main ? 0.05 : 0;
    for (const [name, c] of Object.entries(o.light)) {
        if (!LIGHT[name]) continue;
        const target = new THREE.Color().setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace);
        LIGHT[name].lerp(target, LIGHT[name].ready ? k : 1);
        LIGHT[name].ready = true;
    }
    hemi.color.copy(LIGHT.sky);
    hemi.groundColor.copy(LIGHT.ground);
    key.color.copy(LIGHT.key);
    rim.color.copy(LIGHT.rim);
    for (const m of mats) m.color.copy(LIGHT.tint);
}

/** Render the mask; returns a canvas covering -1.2..1.2 in mask units. */
export function renderMask(t, o) {
    const px = Math.min(1024, Math.max(128, Math.round(o.pixels / 64) * 64));
    if (px !== size) { renderer.setSize(px, px, false); size = px; }

    // swing round to the back, lean toward the pointer, breathe (only the
    // current scene steers; a scene fading out reuses the same pose)
    if (o.main) {
        turn += ((o.back ? Math.PI : 0) - turn) * 0.04;
        leanX += (o.px * 0.32 - leanX) * 0.06;
        leanY += (o.py * 0.16 - leanY) * 0.06;
    }
    // lean: a mask left lying on the stage tips back toward the ceiling
    pivot.rotation.set(leanY - o.lean * 1.1 + Math.sin(t * 0.5) * 0.03, turn + leanX + Math.sin(t * 0.37) * 0.05, Math.sin(t * 0.31) * 0.03);

    // speaking: the face warms with each word; the back glows from inside
    // turned round, the outside light falls away and the hollow is lit dimly
    // from within, so the next-word guesses drawn over it stay readable
    const away = Math.min(1, Math.abs(turn) / Math.PI);
    easeLight(o);
    for (const m of mats) m.emissiveIntensity = 0;
    inner.intensity = o.glow * 0.4;
    DIGITAL.uTime.value = t;
    DIGITAL.uDigital.value = Math.min(1, o.glow) * away;
    if (DIGITAL.uDigital.value > 0.001) drawWords(t);
    // the coda's black eyes ease in and out with the scene
    if (o.main) eyesOn += ((o.eyes ? 1 : 0) - eyesOn) * 0.03;
    if (eyes) { eyes.visible = eyesOn > 0.005; eyes.material.uniforms.uEyes.value = eyesOn; eyes.material.uniforms.uPx.value = size; }
    if (dust) { dust.visible = DIGITAL.uDigital.value > 0.001; dust.material.uniforms.uPx.value = size; }
    hemi.intensity = 0.5 * (1 - away * 0.75);   // the room environment lights it too
    key.intensity = 3.2 * (1 - o.dim * 0.5) * (1 - away * 0.92);
    rim.intensity = 1.4 * (1 - away * 0.3);

    renderer.render(scene, camera);
    return renderer.domElement;
}
